// The first time, a goat turns up, steals his lunch and moves in for good. After that it gets up to
// things: climbing the rock, or butting him from behind.

import { drawSandwich, GOAT_W } from '../minerArt.js';

const SIT_BACK = 24; // how far from the rock he sits

const scripts = {
  arrive(ev, w) {
    const { state, fx, face } = w;
    const seat = face - SIT_BACK;
    const spot = seat - GOAT_W + 1;
    if (ev.cue(0)) fx.goat = null;
    if (ev.t < 6.2) fx.act = { goal: seat, pose: 'sit', dir: 1, bubble: ev.t > 5 ? '!' : null };
    else fx.act = { goal: seat, pose: 'stand', dir: -1, bubble: ev.t < 7.6 ? '?!' : ev.t > 9.2 ? 'heart' : null };
    for (const t of [1.5, 2.4]) if (ev.cue(t)) { ev.data.bites++; w.sound('pop', 500, 0.4); }
    if (ev.cue(2.6)) fx.goat = { x: -GOAT_W, dir: 1, wait: 0, goal: spot };
    if (ev.t > 2.6) fx.goatAct = { goal: spot, speed: 13, dir: 1 };
    if (ev.cue(4.8)) {
      ev.data.bites = 6;
      w.sound('pop', 240, 1);
    }
    if (ev.cue(6)) w.emit({ type: 'bleat' });
    if (ev.cue(8.8)) {
      moveIn(state);
      w.emit({ type: 'goatStays' });
    }
  },

  climb(ev, w) {
    const { state, fx } = w;
    const top = w.colX(state.left + 17);
    if (ev.t < 6.5) fx.goatAct = { goal: top, speed: 24, dir: -1 };
    else if (ev.t < 10) fx.goatAct = { goal: 2, speed: 26 };
    else fx.goatAct = null;
    if (ev.cue(4)) w.emit({ type: 'bleat' });
    if (ev.cue(4.5)) ev.data.pebble = { x: top, y: w.surfaceY(top) - 2, vx: -24, vy: -10 };
    const p = ev.data.pebble;
    if (p) {
      p.vy += 160 * w.dt;
      p.x += p.vx * w.dt;
      p.y += p.vy * w.dt;
      const head = fx.minerX + 5;
      if (p.x <= head + 3 && !p.hit) {
        p.hit = true;
        p.y = w.ground - 18;
        p.vx = -12;
        p.vy = -45;
        ev.data.bonk = ev.t;
        w.sound('pop', 700, 1);
      }
      const floor = p.hit ? w.ground - 1 : Math.min(w.surfaceY(p.x) - 1, w.ground - 17);
      if (p.y > floor) {
        p.y = floor;
        p.vy *= -0.4;
        if (p.hit) p.vx *= 0.8;
      }
    }
    const since = ev.data.bonk == null ? -1 : ev.t - ev.data.bonk;
    fx.act = since >= 0 && since < 2.4 ? { goal: fx.minerX, pose: 'stand', dir: 1, bubble: since < 1.2 ? '!' : '?' } : null;
  },

  butt(ev, w) {
    const { fx, face } = w;
    const back = face - 16;
    if (ev.t < 2.2) fx.goatAct = { goal: 0, speed: 22, dir: 1 };
    else if (ev.t < 2.9) fx.goatAct = { goal: 0, dir: 1, stomp: true };
    else if (ev.t < 5.2) fx.goatAct = { goal: back - GOAT_W + 2, speed: 48, dir: 1 };
    else fx.goatAct = { goal: 2, speed: 14 };
    if (!ev.data.hitAt && ev.t > 2.9 && fx.goat.x >= back - GOAT_W + 1) {
      ev.data.hitAt = ev.t;
      w.sound('boom', 130, 0.8);
      w.dust(back + 4, 6);
      fx.shake = 1;
    }
    const since = ev.data.hitAt ? ev.t - ev.data.hitAt : -1;
    if (since > 0.25) fx.shake = 0;
    if (since < 0) fx.act = null;
    else if (since < 2) fx.act = { goal: back + 3, speed: 40, pose: 'sit', dir: 1, bubble: since > 0.3 ? '!' : null };
    else if (since < 3.6) fx.act = { goal: back, pose: 'stand', dir: -1, bubble: '?!' };
    else fx.act = null;
    if (ev.cue(6.6)) w.emit({ type: 'bleat' });
  },
};

function moveIn(state) {
  state.story.goat ??= { since: state.hours };
}

export default {
  id: 'goat',
  label: 'Goat (moves in, then causes trouble)',
  seconds: 11,

  start: ({ state, rng }) => ({ script: state.story.goat ? rng.pick(['climb', 'butt']) : 'arrive', bites: 0 }),

  step: (ev, w) => scripts[ev.data.script](ev, w),

  finish(ev, w) {
    w.fx.shake = 0;
    if (ev.data.script === 'arrive') moveIn(w.state);
  },

  draw(ev, g, w) {
    if (ev.data.script === 'arrive' && ev.t < 4.8) drawSandwich(g, w.fx.minerX + 8, w.ground - 8, ev.data.bites);
    const p = ev.data.pebble;
    if (p && ev.t < 9) {
      g.fillStyle = '#4c4e56';
      g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 2, 2);
    }
  },
};
