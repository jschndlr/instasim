// The slope lets go: he runs for the tent while part of the rock slides down to its foot. The blocks
// really move, so the rock keeps its new shape (and the scar) until he mines it away.

import { BLOCKS, COLS } from '../minerWorld.js';
import { disc } from '../pixelDraw.js';

const REACH = 40; // columns from the face to the top of the scar
const DROP = 15; // how far the scar drops, in blocks
const LOOSE_ORES = 3;

const flowStart = 2, flowSeconds = 3.2;

// Work out which block goes where: the upper part of the slope loses blocks, the foot gains them.
export function planSlide(state, rng) {
  const L = state.left;
  const end = L + REACH;
  const mid = L + Math.round(REACH * 0.45);
  const from = [];
  for (let c = mid; c <= end; c++) {
    const t = (c - mid) / (end - mid);
    const n = Math.round(DROP * Math.sin((Math.min(1, t * 1.25) * Math.PI) / 2) + rng.range(-1, 1));
    for (let i = 0; i < Math.min(n, state.cols[c].length - 6); i++) from.push(c);
  }
  const start = Math.max(0, L - 6);
  const weights = [];
  for (let c = start; c < mid; c++) weights.push(1 - (c - start) / (mid - start) + 0.15);
  const sum = weights.reduce((a, b) => a + b, 0);
  const to = [];
  let acc = 0;
  weights.forEach((w, i) => {
    acc += (w / sum) * from.length;
    while (to.length < Math.round(acc)) to.push(start + i);
  });
  // Higher blocks go first and shuffle a little, so it pours instead of sweeping across.
  from.reverse();
  const order = to.map((c) => [c, rng.next()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return from.map((c, i) => [c, order[i]]);
}

function lift(ev, w, move) {
  const { state } = w;
  const [src] = move;
  const col = state.cols[src];
  let ch = col[col.length - 1];
  if (!ch) return null;
  state.cols[src] = col.slice(0, -1);
  if (ch === 'm') ch = 'a'; // moss gets scraped off
  state.version++;
  // A few ores break loose and he gets to keep them.
  if (BLOCKS[ch].ore && ev.data.loose < LOOSE_ORES) {
    ev.data.loose++;
    state.found[ch] = (state.found[ch] ?? 0) + 1;
    state.mined++;
    w.emit({ type: 'ore', ore: ch });
    return null;
  }
  return ch;
}

function land(state, dest, ch) {
  state.cols[dest] += ch;
  state.left = Math.min(state.left, dest);
  state.version++;
}

export default {
  id: 'landslide',
  label: 'Landslide',
  seconds: 11,

  can: (state) => state.left + REACH < COLS && state.cols[state.left + REACH].length > 45,

  start: ({ state, rng }) => ({ moves: planSlide(state, rng), next: 0, flying: [], boulders: [], loose: 0, count: 0 }),

  step(ev, w) {
    const { state, fx, rng, face, dt } = w;
    const d = ev.data;
    const flowEnd = flowStart + flowSeconds;

    // Rumble builds, peaks while it slides, then dies away.
    fx.shake = ev.t < flowStart ? ev.t * 0.5 : ev.t < flowEnd ? 1.6 : Math.max(0, 1.2 - (ev.t - flowEnd) * 1.2);
    for (const t of [0.1, 0.8, 1.4]) if (ev.cue(t)) w.sound('boom', 60, 0.5);
    for (let t = flowStart; t < flowEnd; t += 0.4) if (ev.cue(t)) w.sound('boom', rng.range(70, 130), 1);

    if (ev.t < 1.1) fx.act = { goal: fx.minerX, pose: 'stand', dir: 1, bubble: ev.t > 0.4 ? '!' : null };
    else if (ev.t < 6.6) fx.act = { goal: 6, speed: 42, pose: 'panic', dir: fx.minerX > 6.5 ? -1 : 1 };
    else if (ev.t < 8.2) fx.act = { goal: 6, pose: 'stand', dir: 1, bubble: '...' };
    else fx.act = { goal: face - 16, speed: 14, pose: 'stand', bubble: ev.t > 9.8 ? '?!' : null };
    if (state.story.goat) fx.goatAct = ev.t > 0.8 && ev.t < 7 ? { goal: 1, speed: 40, dir: 1 } : null;

    if (ev.t < flowStart && rng.next() < 0.3) w.dust(face + rng.range(5, 40), 1);
    if (ev.cue(flowStart)) {
      w.emit({ type: 'landslide' });
      for (let i = 0; i < 9; i++) {
        const c = state.left + Math.round(rng.range(18, REACH));
        d.boulders.push({ x: w.colX(c), y: w.surfaceY(w.colX(c)), vx: -rng.range(16, 34), vy: -rng.range(5, 30), r: rng.int(1, 3), wait: rng.range(0, 1.8), stop: rng.range(26, 46) });
      }
    }

    // Send blocks on their way, keeping pace with the flow.
    const due = Math.min(d.moves.length, Math.ceil(((ev.t - flowStart) / flowSeconds) * d.moves.length));
    while (d.next < due) {
      const move = d.moves[d.next++];
      const x = w.colX(move[0]), y = w.surfaceY(x);
      const ch = lift(ev, w, move);
      d.count++;
      if (ch) d.flying.push({ ch, dest: move[1], x0: x, y0: y, t: 0, dur: rng.range(0.6, 1.1), hop: rng.range(1, 6) });
      if (rng.next() < 0.35) w.dust(x, 1);
    }
    for (const b of d.flying) {
      b.t += dt / b.dur;
      if (b.t >= 1) land(state, b.dest, b.ch);
    }
    d.flying = d.flying.filter((b) => b.t < 1);

    for (const b of d.boulders) {
      if ((b.wait -= dt) > 0) continue;
      b.vy += 160 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const floor = w.surfaceY(b.x) - b.r;
      if (b.y > floor) {
        b.y = floor;
        b.vy = -Math.abs(b.vy) * 0.4;
      }
      if (b.x < b.stop) b.vx *= 0.9;
      // Boulders shove the cart back and spill it.
      if (b.x - b.r < fx.cartX + 12 && Math.abs(b.vx) > 5 && b.y > w.ground - 14 && fx.cartX > 7) {
        fx.cartX -= 0.5;
        if (state.cart) {
          state.cart = 0;
          w.sound('pop', 180, 0.8);
        }
      }
    }
    if (ev.t > flowStart && ev.t < flowEnd + 1) w.dust(face + rng.range(-8, 14), 1);
    if (ev.cue(flowEnd + 0.8)) this.settle(ev, w);
    if (ev.cue(7.4)) w.sound('pop', 320, 0.8);
  },

  // The moment it's over: finish every move and reset the camp sign.
  settle(ev, w) {
    const { state } = w;
    const d = ev.data;
    if (d.settled) return;
    d.settled = true;
    for (const b of d.flying) land(state, b.dest, b.ch);
    d.flying = [];
    while (d.next < d.moves.length) {
      const move = d.moves[d.next++];
      const ch = lift(ev, w, move);
      d.count++;
      if (ch) land(state, move[1], ch);
    }
    state.story.slides++;
    state.story.slideAt = state.hours;
    state.story.sinceSlide = 0;
    w.emit({ type: 'slideOver', blocks: d.count });
  },

  finish(ev, w) {
    this.settle(ev, w);
    w.fx.shake = 0;
  },

  draw(ev, g, w) {
    for (const b of ev.data.flying) {
      const x1 = w.colX(b.dest), y1 = w.surfaceY(x1);
      const e = b.t * b.t;
      g.fillStyle = BLOCKS[b.ch].color;
      const x = b.x0 + (x1 - b.x0) * e;
      const y = Math.min(b.y0 + (y1 - b.y0) * e, w.surfaceY(x)) - Math.abs(Math.sin(b.t * 9)) * b.hop;
      g.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    if (ev.t > 9.5) return;
    g.globalAlpha = Math.min(1, 9.5 - ev.t);
    for (const b of ev.data.boulders) {
      if (b.wait > 0) continue;
      disc(g, b.x, b.y, b.r, '#4c4e56');
      disc(g, b.x, b.y - (b.r > 1 ? 1 : 0), Math.max(0, b.r - 1), '#8b8a8f');
    }
    g.globalAlpha = 1;
  },
};
