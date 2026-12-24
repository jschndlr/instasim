// "Day N of mining a giant rock": an 8-bit miner chips at a huge rock, one block at a time.
//
// The world is drawn on a 135x240 pixel grid and scaled up 8x. The rock is a list of columns; each
// column is a string of block types from the ground up. Mining removes the block at pickaxe height in
// the leftmost column, the blocks above drop down, and steep slopes slide, so the rock wears away
// from the left like a real pile.

import { drawPixelText } from '../pixelFont.js';
import { px, line, disc, makeCanvas } from './pixelDraw.js';
import { LW, LH, S, GROUND, ROCK_X0, COLS, BLOCKS } from './minerWorld.js';
import { drawGoat, drawBubble, drawSignPost, drawSignText, drawRobot, drawFingertip, drawItem, GOAT_W } from './minerArt.js';
import { minerEvents, eventChoices, surprise } from './minerEvents/index.js';

const MAX_SLOPE = 2;
const STRIKE_ROW = 4;
const ORE_ORDER = ['k', 'i', 'g', 'e', 'r', 'd'];
const RARE = new Set(['e', 'r', 'd']);

// Pickaxe tiers unlock as the rock gets mined (fraction of blocks), each one faster.
const TIERS = [
  { name: 'WOOD', at: 0, speed: 1, head: '#9a6b3f', tip: '#c08a55' },
  { name: 'STONE', at: 0.04, speed: 1.35, head: '#8d8d93', tip: '#b8b8c0' },
  { name: 'IRON', at: 0.12, speed: 1.8, head: '#cfd3da', tip: '#ffffff' },
  { name: 'GOLD', at: 0.3, speed: 2.4, head: '#ffcf33', tip: '#fff2a8' },
  { name: 'DIAMOND', at: 0.55, speed: 3.2, head: '#5fe8f0', tip: '#d8ffff' },
];

const MINER = [
  '...HHHH...',
  '..HHHHHHL.',
  '.HHHHHHHHH',
  '...SSSES..',
  '...SSSSSS.',
  '...BBBBB..',
  '..RRBBBR..',
  '.RRRRRRRR.',
  '.RRPRRPRR.',
  '.RRPPPPRR.',
  '..bbbbbb..',
  '..PPPPPP..',
  '..PP..PP..',
  '..PP..PP..',
  '.KKK..KKK.',
  '.KKK..KKK.',
];
const WALK_LEGS = ['..PP.PP...', '.PP...PP..', 'KKK...KKK.', 'KK.....KK.'];
const MINER_COLORS = { H: '#f2c230', L: '#fff6a0', S: '#f1b38a', E: '#1a1a1a', B: '#8a5a32', R: '#d8453b', P: '#3b5bab', K: '#3a2a1f', b: '#222' };

const SKY = [
  // hour, top color, horizon color
  [0, '#070a1f', '#141a3d'],
  [5, '#0c1230', '#2a2f5c'],
  [6.3, '#3a3f7a', '#f59e6b'],
  [7.5, '#4aa6ef', '#bfe6ff'],
  [17, '#4aa6ef', '#bfe6ff'],
  [18.8, '#3b5aa8', '#f2874f'],
  [20, '#151a45', '#3a2f5c'],
  [24, '#070a1f', '#141a3d'],
];

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a, b, t) => {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
};
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const hash = (x, y) => {
  let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  h ^= h >>> 13;
  return ((h >>> 0) % 1000) / 1000;
};

function skyAt(hod) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const [h0, t0, b0] = SKY[i];
    const [h1, t1, b1] = SKY[i + 1];
    if (hod >= h0 && hod <= h1) {
      const t = (hod - h0) / (h1 - h0);
      return [mix(t0, t1, t), mix(b0, b1, t)];
    }
  }
  return [SKY[0][1], SKY[0][2]];
}

// 0 at midday, 1 at night.
const darkness = (hod) => 1 - smooth(5.6, 7.4, hod) + smooth(18.6, 20.4, hod);

function tierFor(fraction) {
  let t = 0;
  TIERS.forEach((tier, i) => { if (fraction >= tier.at) t = i; });
  return t;
}

const isWorking = (state, settings) => {
  const hod = state.hours % 24;
  return !state.cleared && hod >= settings.workStart && hod < settings.workEnd;
};

// ---------- rock ----------

function generateRock(rng) {
  const ph = [rng.angle(), rng.angle(), rng.angle()];
  const heights = [];
  for (let i = 0; i < COLS; i++) {
    const t = i / (COLS - 1);
    let h = 22 + 104 * smooth(0, 0.62, t) - 14 * smooth(0.78, 1, t);
    h += 4 * Math.sin(i * 0.15 + ph[0]) + 2 * Math.sin(i * 0.36 + ph[1]) + 1.5 * Math.sin(i * 0.8 + ph[2]);
    heights.push(Math.max(4, Math.min(132, Math.round(h))));
  }
  for (let pass = 0; pass < 200; pass++) {
    let changed = false;
    for (let i = 0; i < COLS - 1; i++) {
      if (heights[i + 1] - heights[i] > MAX_SLOPE) { heights[i + 1] = heights[i] + MAX_SLOPE; changed = true; }
      if (heights[i] - heights[i + 1] > MAX_SLOPE * 3) { heights[i] = heights[i + 1] + MAX_SLOPE * 3; changed = true; }
    }
    if (!changed) break;
  }
  const strataPh = rng.angle();
  const grid = heights.map((h, i) =>
    Array.from({ length: h }, (_, r) => {
      if (r === h - 1) return 'm';
      const band = Math.floor((r + 4 * Math.sin(i * 0.07 + strataPh)) / 9);
      return 'abc'[((band % 3) + 3) % 3];
    }),
  );
  // Ore veins: random walks through the stone. Rarer ores sit deeper inside the rock.
  const veins = [
    ['k', 20, 5, 13, 0],
    ['i', 14, 4, 9, 3],
    ['g', 8, 3, 7, 10],
    ['e', 4, 3, 5, 18],
    ['r', 4, 3, 5, 18],
    ['d', 3, 2, 4, 28],
  ];
  for (const [type, count, minSize, maxSize, minDepth] of veins) {
    for (let v = 0; v < count; v++) {
      let x, y, tries = 0;
      do {
        x = rng.int(4, COLS - 2);
        y = rng.int(1, heights[x] - 2);
        tries++;
      } while (heights[x] - y < minDepth && tries < 60);
      if (heights[x] - y < minDepth) continue;
      const size = rng.int(minSize, maxSize);
      for (let n = 0; n < size; n++) {
        if (grid[x]?.[y] && grid[x][y] !== 'm') grid[x][y] = type;
        x += rng.int(-1, 1);
        y += rng.int(-1, 1);
        if (x < 0 || x >= COLS || y < 0) break;
      }
    }
  }
  return grid.map((col) => col.join(''));
}

const leftCol = (state) => {
  while (state.left < COLS && !state.cols[state.left].length) state.left++;
  return state.left;
};

function targetCell(state) {
  const L = leftCol(state);
  if (L >= COLS) return null;
  const col = state.cols[L];
  const row = Math.min(col.length - 1, STRIKE_ROW);
  return { col: L, row, type: col[row] };
}

function removeCell(state, col, row) {
  const s = state.cols[col];
  state.cols[col] = s.slice(0, row) + s.slice(row + 1);
  // Let steep slopes slide down to the left.
  for (let i = col; i < COLS - 1; i++) {
    let moved = false;
    while (state.cols[i + 1].length - state.cols[i].length > MAX_SLOPE) {
      const next = state.cols[i + 1];
      // The top block slides over; keep moss on the top of both columns.
      const top = next[next.length - 1];
      state.cols[i + 1] = next.slice(0, -1);
      state.cols[i] += top;
      moved = true;
    }
    if (!moved && i > col + 1) break;
  }
}

function applyDamage(state, amount, rng, emit, settings) {
  state.dmg += amount;
  let guard = 0;
  while (guard++ < 10000) {
    const t = targetCell(state);
    if (!t) {
      if (!state.cleared) {
        state.cleared = true;
        emit({ type: 'cleared' });
      }
      return;
    }
    const hp = BLOCKS[t.type]?.hp ?? 1;
    if (state.dmg < hp) return;
    state.dmg -= hp;
    removeCell(state, t.col, t.row);
    state.mined++;
    state.version++;
    emit({ type: 'block' });
    const ore = BLOCKS[t.type]?.ore;
    if (ore) {
      state.found[t.type] = (state.found[t.type] ?? 0) + 1;
      emit({ type: 'ore', ore: t.type });
    }
    state.cart++;
    if (state.cart >= settings.cartSize) {
      state.cart = 0;
      state.trips++;
    }
    const tier = tierFor(state.mined / state.total);
    if (tier > state.tier) {
      state.tier = tier;
      emit({ type: 'upgrade', tier });
    }
    const fx = state.fx;
    if (fx?.parts && fx.parts.length < 160) {
      const x = ROCK_X0 + t.col, y = GROUND - 1 - t.row;
      for (let n = 0; n < 3; n++) {
        fx.parts.push({ x, y, vx: -rng.range(10, 40), vy: -rng.range(10, 45), life: rng.range(0.4, 0.9), color: BLOCKS[t.type].color, size: 1 });
      }
    }
  }
}

// Average pickaxe speed over the whole rock, so `targetDays` comes out about right.
function slowdown() {
  let sum = 0;
  TIERS.forEach((t, i) => {
    const end = TIERS[i + 1]?.at ?? 1;
    sum += (end - t.at) / t.speed;
  });
  return sum;
}

// ---------- drawing helpers (low-res canvas) ----------

function staticLayers(cache, seed) {
  if (cache.minerStatic?.seed === seed) return cache.minerStatic;
  // Far hills (drawn per frame with sky-tinted color) and the ground.
  const hills = [[], []];
  for (let x = 0; x < LW; x++) {
    hills[0][x] = Math.round(GROUND - 36 - 12 * Math.sin(x * 0.045 + 1) - 6 * Math.sin(x * 0.12 + 2));
    hills[1][x] = Math.round(GROUND - 17 - 7 * Math.sin(x * 0.07 + 4) - 4 * Math.sin(x * 0.17));
  }
  const ground = makeCanvas(LW, LH - GROUND);
  const g = ground.getContext('2d');
  g.fillStyle = '#6b4a2f';
  g.fillRect(0, 0, LW, LH - GROUND);
  for (let y = 0; y < LH - GROUND; y++) {
    for (let x = 0; x < LW; x++) {
      const r = hash(x + 7, y + 13);
      if (r < 0.12) px(g, x, y, '#5a3d26');
      else if (r > 0.95) px(g, x, y, '#87623f');
      else if (r > 0.935 && y > 6) px(g, x, y, '#8d8d93');
    }
  }
  g.fillStyle = '#4caf3f';
  g.fillRect(0, 0, LW, 2);
  for (let x = 0; x < LW; x++) if (hash(x, 3) > 0.5) px(g, x, 2, '#3f8f35');
  const stars = [];
  for (let i = 0; i < 55; i++) stars.push([Math.floor(hash(i, 1) * LW), Math.floor(hash(i, 2) * 150), hash(i, 3)]);
  cache.minerStatic = { seed, hills, ground, stars };
  return cache.minerStatic;
}

const SIT_LEGS = ['..PPPPPPKK', '..PPPPPPKK'];

function drawMiner(ctx, state, x, settings, view) {
  const fx = state.fx;
  const act = fx.act;
  const pose = fx.walking && act?.pose !== 'panic' ? 'walk' : (act?.pose ?? 'work');
  const sitting = pose === 'sit';
  const flip = fx.dir < 0;
  const at = (v) => (flip ? x + 9 - (v - x) : v); // mirror when he faces left
  const top = GROUND - MINER.length + (sitting ? 3 : 0);
  const legFrame = Math.floor(view.t * (pose === 'panic' ? 14 : 8)) % 2;
  const body = sitting ? [...MINER.slice(0, 11), ...SIT_LEGS] : MINER;
  body.forEach((row, y) => {
    let r = row;
    if (fx.walking && !sitting && y >= 12 && legFrame) r = WALK_LEGS[y - 12];
    [...r].forEach((c, i) => {
      if (c !== '.') px(ctx, at(x + i), top + y, MINER_COLORS[c]);
    });
  });
  const pivX = x + 6, pivY = top + 7;
  if (sitting) {
    line(ctx, at(pivX - 1), pivY, at(pivX + 3), pivY + 1, MINER_COLORS.R);
    px(ctx, at(pivX + 3), pivY + 1, MINER_COLORS.S);
    return;
  }
  if (pose === 'panic' || pose === 'hold') {
    // Both arms up: waving in a panic, or holding something over his head.
    const wave = pose === 'panic' ? legFrame : 0;
    for (const [from, to] of [[1, 0], [8, 9]]) {
      line(ctx, at(x + from), pivY, at(x + to), pivY - 7 - wave, MINER_COLORS.R);
      px(ctx, at(x + to), pivY - 8 - wave, MINER_COLORS.S);
    }
    return;
  }
  // Arm and pickaxe.
  const tier = TIERS[state.tier];
  const raised = -2.1, strike = 0.5;
  let a = -1.2;
  if (pose === 'swing' || (pose === 'work' && isWorking(state, settings))) {
    const s = pose === 'swing' ? act.swing : fx.swing % 1;
    if (s < 0.7) a = strike + (raised - strike) * (1 - (1 - s / 0.7) ** 2);
    else a = raised + (strike - raised) * ((s - 0.7) / 0.3) ** 2;
  }
  const cos = Math.cos(a), sin = Math.sin(a);
  const hx = pivX + cos * 4, hy = pivY + sin * 4;
  line(ctx, at(pivX - 1), pivY, at(hx), hy, MINER_COLORS.R);
  const ex = pivX + cos * 10, ey = pivY + sin * 10;
  line(ctx, at(pivX + cos * 2), pivY + sin * 2, at(ex), ey, '#7a4b25');
  px(ctx, at(hx), hy, MINER_COLORS.S);
  line(ctx, at(ex + sin * 4), ey - cos * 4, at(ex - sin * 4), ey + cos * 4, tier.head);
  px(ctx, at(ex - sin * 4), ey + cos * 4, tier.tip);
  px(ctx, at(ex + sin * 4), ey - cos * 4, tier.tip);
}

function drawTent(ctx, hod, view) {
  const x0 = 4, base = GROUND;
  for (let y = 0; y < 18; y++) {
    const w = Math.round((y / 18) * 11);
    ctx.fillStyle = '#c96f3b';
    ctx.fillRect(x0 + 11 - w, base - 18 + y, w * 2 + 1, 1);
    ctx.fillStyle = '#7d3f1e';
    const dw = Math.max(0, Math.round(((y - 7) / 11) * 4));
    if (y > 7) ctx.fillRect(x0 + 11 - dw, base - 18 + y, dw * 2 + 1, 1);
  }
  px(ctx, x0 + 11, base - 19, '#5a3a22');
  const night = darkness(hod) > 0.5;
  if (night) {
    // Campfire and a sleepy "Z".
    const fx0 = 30;
    line(ctx, fx0 - 3, base - 1, fx0 + 3, base - 1, '#5a3a22');
    const flick = Math.floor(view.t * 10) % 3;
    const flame = ['#ffcf3f', '#ff8a2a', '#ffe680'];
    for (let y = 0; y < 5 + flick; y++) {
      const w = Math.max(0, 2 - Math.floor(y / 2));
      ctx.fillStyle = flame[(y + flick) % 3];
      ctx.fillRect(fx0 - w, base - 2 - y, w * 2 + 1, 1);
    }
    const zt = (view.t * 0.6) % 1;
    ctx.globalAlpha = 1 - zt;
    drawPixelText(ctx, 'Z', x0 + 15 + zt * 6, base - 26 - zt * 12, 1, '#fff', { shadow: null });
    ctx.globalAlpha = 1;
  }
}

function drawCart(ctx, x, fill) {
  const y = GROUND - 8;
  ctx.fillStyle = '#5b3d24';
  ctx.fillRect(x, y, 12, 6);
  ctx.fillStyle = '#7a5434';
  ctx.fillRect(x + 1, y + 1, 10, 1);
  const rows = Math.round(fill * 5);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < 10; i++) px(ctx, x + 1 + i, y + 4 - r, hash(i, r) > 0.5 ? '#7d7f86' : '#6c6e76');
  }
  disc(ctx, x + 3, GROUND - 1, 1, '#222');
  disc(ctx, x + 9, GROUND - 1, 1, '#222');
}

function rockCanvas(cache, state) {
  if (cache.rock && cache.rockVersion === state.version && cache.rockKey === state.cols.length) return cache.rock;
  const c = cache.rock ?? makeCanvas(LW, GROUND);
  const g = c.getContext('2d');
  const img = g.createImageData(LW, GROUND);
  const rgb = {};
  for (const [k, b] of Object.entries(BLOCKS)) rgb[k] = hex(b.color);
  state.cols.forEach((col, i) => {
    const x = ROCK_X0 + i;
    const prev = i > 0 ? state.cols[i - 1].length : 0;
    for (let r = 0; r < col.length; r++) {
      const y = GROUND - 1 - r;
      if (y < 0) continue;
      let [R, G, B] = rgb[col[r]] ?? rgb.a;
      let shade = 1 + (hash(i, r) - 0.5) * 0.12;
      if (r === col.length - 1) shade += 0.18; // lit top edge
      else if (r >= prev) shade -= 0.14; // exposed left face
      const o = (y * LW + x) * 4;
      img.data[o] = Math.min(255, R * shade);
      img.data[o + 1] = Math.min(255, G * shade);
      img.data[o + 2] = Math.min(255, B * shade);
      img.data[o + 3] = 255;
    }
  });
  g.putImageData(img, 0, 0);
  cache.rock = c;
  cache.rockVersion = state.version;
  cache.rockKey = state.cols.length;
  return c;
}

// ---------- story and events ----------

// The parts of the world that events change. Worlds saved before events existed get them here, so
// they carry on from where they were.
function upgrade(state) {
  state.story ??= {
    clips: 0, // live parts so far
    sinceStory: 0, // clips since the last step of the robot story
    sinceSlide: 0,
    slides: 0,
    slideAt: null, // world hour of the last landslide
    goat: null, // { since } once it has moved in
    gears: 0, // bronze parts found
    robot: null,
  };
  // The robot sits inside the rock with its fingertip just behind the face he is working on.
  state.story.robot ??= { tip: ROCK_X0 + Math.min(leftCol(state) + 1, COLS - 45), found: false, reveal: 0 };
}

const colX = (col) => ROCK_X0 + col;
// Ground or rock height (as a y) at a screen x.
const surfaceY = (state, x) => GROUND - (state.cols[Math.round(x) - ROCK_X0]?.length ?? 0);

function eventWorld(state, dt, rng, emit, settings) {
  const fx = state.fx;
  const part = (p) => { if (fx.parts.length < 220) fx.parts.push({ size: 1, ...p }); };
  const times = (n, fn) => { for (let i = 0; i < n; i++) fn(); };
  return {
    state, fx, rng, emit, settings, dt, colX,
    ground: GROUND,
    face: colX(leftCol(state)),
    surfaceY: (x) => surfaceY(state, x),
    sound: (type, freq, gain) => emit({ type: 'sound', sound: { type, freq, gain } }),
    sparks: (x, y, n) => times(n, () => part({ x, y, vx: -rng.range(10, 80), vy: -rng.range(5, 75), life: rng.range(0.2, 0.7), color: rng.pick(['#fff3b0', '#ffcf3f', '#ff9a3a']) })),
    dust: (x, n) => times(n, () => part({ x: x + rng.range(-4, 4), y: surfaceY(state, x) - 1, vx: rng.range(-12, 6), vy: -rng.range(6, 18), life: rng.range(0.5, 1.2), size: rng.int(2, 4), color: rng.pick(['#a9a59c', '#c2beb4', '#8f8b83']), float: true })),
    steam: (x, y) => times(16, () => part({ x: x + rng.range(0, 6), y, vx: rng.range(-8, 4), vy: -rng.range(10, 26), life: rng.range(0.5, 1.3), size: rng.int(1, 3), color: '#eef3f5', float: true })),
  };
}

const withCue = (ev) => Object.assign(ev, { cue: (t) => ev.prev < t && ev.t >= t });

function startEvent(state, rng, settings, options, plan) {
  const s = state.story;
  s.clips++;
  s.sinceStory++;
  s.sinceSlide++;
  const choice = options.event ?? 'surprise';
  if (choice === 'none' || !isWorking(state, settings)) return;
  let id = choice;
  // A pick that can't happen right now (no hand to move yet, say) becomes a surprise.
  if (!minerEvents[id] || minerEvents[id].can?.(state) === false) id = surprise(state, rng);
  const at = Math.max(0.5, Math.min(4, plan.liveSeconds - minerEvents[id].seconds - 1));
  state.fx.event = { id, at, t: 0, prev: -1, data: null };
}

function runEvent(state, dt, rng, emit, settings, liveT) {
  const fx = state.fx;
  const ev = fx.event;
  if (!ev || liveT < ev.at) return;
  const mod = minerEvents[ev.id];
  const w = eventWorld(state, dt, rng, emit, settings);
  if (!ev.data) {
    // Wait for the pickaxe to land, so the event starts on a hit.
    if (fx.walking || fx.swing % 1 > 0.08) return;
    ev.data = mod.start?.(w) ?? {};
    withCue(ev);
  } else {
    ev.prev = ev.t;
    ev.t += dt;
  }
  mod.step(ev, w);
  if (ev.t >= mod.seconds) {
    mod.finish?.(ev, w);
    endEvent(fx);
  }
}

function endEvent(fx) {
  fx.event = null;
  fx.act = null;
  fx.goatAct = null;
  fx.shake = 0;
}

// ---------- goat ----------

function animateGoat(state, dt, rng, settings, mode) {
  const fx = state.fx;
  if (!fx.goat && state.story.goat) fx.goat = { x: 2, dir: 1, wait: 1, goal: 2 };
  const goat = fx.goat;
  if (!goat) return;
  const act = fx.goatAct;
  goat.asleep = !act && !isWorking(state, settings);
  if (goat.asleep) {
    goat.x = 1;
    goat.dir = 1;
    return;
  }
  if (!act && !mode.lapse) {
    goat.wait -= dt;
    if (goat.wait <= 0) {
      goat.goal = rng.range(0, Math.max(6, fx.minerX - GOAT_W - 4));
      goat.wait = rng.range(2.5, 6);
    }
  }
  const goal = act?.goal ?? goat.goal;
  const d = goal - goat.x;
  goat.walking = Math.abs(d) > 0.5;
  goat.stomp = !!act?.stomp;
  if (goat.walking) goat.dir = Math.sign(d);
  else if (act?.dir) goat.dir = act.dir;
  goat.x += Math.sign(d) * Math.min(Math.abs(d), (act?.speed ?? 9) * dt);
}

// ---------- scene ----------

export default {
  id: 'miner',
  label: '8-bit miner vs a giant rock',
  font: 'pixel',
  defaultSubtitle: 'OF MINING A GIANT ROCK',

  settings: [
    { key: 'targetDays', label: 'Days to clear the rock (about)', type: 'number', min: 7, max: 3650, step: 1, default: 365 },
    { key: 'workStart', label: 'Starts work at (hour)', type: 'number', min: 0, max: 23, step: 0.5, default: 7 },
    { key: 'workEnd', label: 'Stops work at (hour)', type: 'number', min: 1, max: 24, step: 0.5, default: 19 },
    { key: 'liveStrike', label: 'Damage per swing in live part (blocks)', type: 'number', min: 0, max: 2, step: 0.05, default: 0.2 },
    { key: 'goatName', label: "Goat's name", type: 'text', default: '', placeholder: 'THE GOAT' },
    { key: 'cartSize', label: 'Blocks per cart load', type: 'number', min: 5, max: 200, step: 1, default: 40 },
  ],
  options: [
    { key: 'event', label: "Today's event", type: 'select', choices: eventChoices, default: 'surprise', hint: 'Happens a few seconds into the live part, in daylight. “New take” rolls the surprise again. Something that can’t happen yet becomes a surprise.' },
  ],

  create(settings, rng) {
    const cols = generateRock(rng);
    let total = 0, totalHp = 0;
    for (const col of cols) for (const ch of col) { total++; totalHp += BLOCKS[ch].hp; }
    const state = {
      hours: 10,
      cols,
      left: 0,
      total,
      totalHp,
      mined: 0,
      dmg: 0,
      version: 0,
      found: {},
      tier: 0,
      cart: 0,
      trips: 0,
      cleared: false,
    };
    upgrade(state);
    return state;
  },

  upgrade,

  prepare(state, settings) {
    const target = targetCell(state);
    const face = target ? ROCK_X0 + target.col : LW;
    state.fx = { parts: [], swing: 0, minerX: isWorking(state, settings) ? face - 16 : 12, walking: false, dir: 1, cartX: face - 31 };
  },

  startLive(state, rng, emit, settings, options, plan) {
    startEvent(state, rng, settings, options, plan);
  },

  // A clip can end in the middle of an event; settle what it was going to change.
  cleanup(state, settings) {
    const ev = state.fx?.event;
    if (ev?.data) minerEvents[ev.id].finish?.(withCue(ev), eventWorld(state, 0, null, () => {}, settings));
  },

  // Advance world time by `hours`. Work only happens during working hours.
  tick(state, hours, rng, emit, settings) {
    const perHour = (state.totalHp * slowdown()) / (settings.targetDays * Math.max(0.5, settings.workEnd - settings.workStart));
    let left = hours;
    while (left > 1e-9) {
      const step = Math.min(left, 0.25);
      if (isWorking(state, settings)) applyDamage(state, perHour * TIERS[state.tier].speed * step, rng, emit, settings);
      // Long skips turn up a few bronze parts too, once he has found the first.
      const { gears, robot } = state.story;
      if (hours > 1e-3 && gears > 0 && gears < 3 && !robot.found && rng.next() < step / (24 * 12)) {
        state.story.gears++;
        emit({ type: 'part', kind: 'gear' });
      }
      state.hours += step;
      left -= step;
    }
  },

  animate(state, dt, rng, emit, settings, mode) {
    const fx = state.fx;
    if (!mode.lapse) runEvent(state, dt, rng, emit, settings, mode.t);
    const act = fx.act;
    const target = targetCell(state);
    const face = target ? ROCK_X0 + target.col : LW;
    const working = isWorking(state, settings);
    const goal = act?.goal ?? (working ? face - 16 : 12);
    const walkSpeed = mode.lapse ? 160 : (act?.speed ?? 14);
    const d = goal - fx.minerX;
    fx.walking = Math.abs(d) > 0.5;
    fx.minerX += Math.sign(d) * Math.min(Math.abs(d), walkSpeed * dt);
    fx.dir = fx.walking ? Math.sign(d) : (act?.dir ?? 1);
    if (working && !act) {
      const dc = face - 31 - fx.cartX;
      fx.cartX += Math.sign(dc) * Math.min(Math.abs(dc), (mode.lapse ? 160 : 12) * dt);
    }
    animateGoat(state, dt, rng, settings, mode);

    if (working && !fx.walking && !act) {
      const rate = mode.lapse ? Math.min(7, 1.3 + mode.hoursPerSecond * 0.6) : 1.3;
      const before = fx.swing;
      fx.swing += dt * rate;
      if (Math.floor(fx.swing) !== Math.floor(before) && target) {
        const sx = face, sy = GROUND - 1 - target.row;
        for (let n = 0; n < 4; n++) {
          fx.parts.push({ x: sx, y: sy, vx: -rng.range(15, 50), vy: -rng.range(5, 50), life: rng.range(0.15, 0.4), color: n % 2 ? '#fff3b0' : BLOCKS[target.type]?.color ?? '#999', size: 1 });
        }
        if (!mode.lapse) {
          emit({ type: 'strike', ore: target.type });
          applyDamage(state, settings.liveStrike, rng, emit, settings);
        }
      }
    }
    for (const p of fx.parts) {
      p.vy += (p.float ? 8 : 140) * dt;
      p.x += p.vx * dt;
      p.y = Math.min(GROUND - 1, p.y + p.vy * dt);
      p.life -= dt;
    }
    fx.parts = fx.parts.filter((p) => p.life > 0);
  },

  describe(e, state, mode, settings) {
    const goat = settings.goatName || 'THE GOAT';
    switch (e.type) {
      case 'sound':
        return { sound: e.sound };
      case 'landslide':
        return { text: 'LANDSLIDE!', color: '#ff8a5c', important: true };
      case 'slideOver':
        return { text: `${e.blocks} BLOCKS CAME DOWN`, color: '#ffd9a0', important: true };
      case 'bleat':
        return { text: `${goat}: BAAAA`, color: '#ffffff', sound: { type: 'bleat', freq: 430, gain: 0.9 } };
      case 'goatStays':
        return { text: `${goat} MOVED IN`, color: '#ffb3c1', important: true, sound: { type: 'chime', freq: 659, gain: 0.8 } };
      case 'part':
        return { text: `+1 BRONZE ${e.kind.toUpperCase()}?`, color: '#f0b765', important: true, sound: { type: 'bell', freq: 587, gain: 0.7 } };
      case 'clang':
        return { text: 'CLANG!', color: '#fff3b0', important: true };
      case 'fingertip':
        return { text: "THAT'S NOT ROCK", color: '#f0b765', important: true };
      case 'strike':
        return { sound: { type: 'beep', freq: 1600 + ((state.mined * 37) % 400), gain: 0.18 } };
      case 'block':
        return mode.lapse ? null : { sound: { type: 'pop', freq: 260, gain: 0.25 } };
      case 'ore': {
        const b = BLOCKS[e.ore];
        const rare = RARE.has(e.ore);
        return { text: `+1 ${b.ore}${rare ? '!' : ''}`, color: b.color, important: rare, sound: { type: rare ? 'chime' : 'pluck', freq: rare ? 1046 : 784, gain: rare ? 0.8 : 0.4 } };
      }
      case 'upgrade':
        return { text: `NEW PICKAXE: ${TIERS[e.tier].name}!`, color: TIERS[e.tier].tip, important: true, sound: { type: 'chime', freq: 523, gain: 1 } };
      case 'cleared':
        return { text: 'THE ROCK IS GONE!', color: '#fff2a8', important: true, sound: { type: 'chime', freq: 659, gain: 1 } };
    }
    return null;
  },

  lapseLabel(plan) {
    const d = plan.simDays;
    return d === 1 ? '1 DAY LATER' : `${Math.round(d * 10) / 10} DAYS LATER`;
  },

  summary(counts) {
    const parts = [`+${counts.block ?? 0} BLOCKS`];
    if (counts.ore) parts.push(`+${counts.ore} ORE`);
    return `SINCE LAST TIME: ${parts.join(' · ')}`;
  },

  draw(ctx, state, view, settings) {
    const cache = view.cache;
    cache.low ??= makeCanvas(LW, LH);
    const g = cache.low.getContext('2d');
    const st = staticLayers(cache, 1);
    const hod = state.hours % 24;
    const dark = darkness(hod);
    const [top, horizon] = skyAt(hod);

    const grad = g.createLinearGradient(0, 0, 0, GROUND);
    grad.addColorStop(0, top);
    grad.addColorStop(1, horizon);
    g.fillStyle = grad;
    g.fillRect(0, 0, LW, GROUND);

    if (dark > 0.05) {
      for (const [x, y, b] of st.stars) {
        const tw = 0.6 + 0.4 * Math.sin(view.t * 3 + b * 20);
        g.globalAlpha = dark * tw * (0.4 + b * 0.6);
        px(g, x, y, '#fff');
      }
      g.globalAlpha = 1;
    }
    // Sun by day, moon by night, moving across the sky.
    if (hod > 5.5 && hod < 20.5) {
      const t = (hod - 5.5) / 15;
      disc(g, 10 + t * 115, 160 - Math.sin(t * Math.PI) * 120, 6, '#ffe27a');
    } else {
      const t = ((hod + 24 - 20.5) % 24) / 9;
      disc(g, 10 + t * 115, 160 - Math.sin(t * Math.PI) * 120, 5, '#e9ecf5');
      disc(g, 13 + t * 115, 158 - Math.sin(t * Math.PI) * 120, 4, top);
    }
    // Clouds drift with world time.
    for (let i = 0; i < 4; i++) {
      const x = ((hash(i, 9) * 200 + state.hours * (2 + i)) % 200) - 40;
      const y = 50 + i * 20 + hash(i, 4) * 8;
      g.fillStyle = mix('#ffffff', '#3a4170', dark);
      g.fillRect(Math.round(x), Math.round(y), 22, 4);
      g.fillRect(Math.round(x) + 4, Math.round(y) - 3, 12, 3);
    }
    st.hills.forEach((hl, layer) => {
      g.fillStyle = layer === 0 ? mix('#7aa6c9', '#1a2246', dark) : mix('#5c8f6a', '#141c33', dark);
      for (let x = 0; x < LW; x++) g.fillRect(x, hl[x], 1, GROUND - hl[x]);
    });

    const { robot, slideAt } = state.story;
    if (robot.found) drawRobot(g, cache, robot, GROUND, LW, state.fx.finger);
    g.drawImage(rockCanvas(cache, state), 0, 0);
    if (robot.found) drawFingertip(g, cache, robot, GROUND, LW, colX(leftCol(state)), state.fx.finger);
    // Cracks on the block being mined.
    const target = targetCell(state);
    if (target && state.dmg > 0) {
      const hp = BLOCKS[target.type]?.hp ?? 1;
      g.globalAlpha = Math.min(0.8, (state.dmg / hp) * 0.8);
      px(g, ROCK_X0 + target.col, GROUND - 1 - target.row, '#000');
      g.globalAlpha = 1;
    }

    g.drawImage(st.ground, 0, GROUND);
    if (slideAt != null) drawSignPost(g, GROUND);
    drawTent(g, hod, view);
    const fx = state.fx;
    drawCart(g, Math.round(fx.cartX), state.cart / settings.cartSize);
    if (isWorking(state, settings) || fx.walking) drawMiner(g, state, Math.round(fx.minerX), settings, view);
    if (fx.goat) {
      const gx = fx.goat.x;
      drawGoat(g, gx, surfaceY(state, gx + GOAT_W / 2), { ...fx.goat, walking: fx.goat.walking || fx.goat.stomp, t: view.t });
    }
    const ev = fx.event;
    if (ev?.data) minerEvents[ev.id].draw?.(ev, g, eventWorld(state, 0, null, () => {}, settings));
    for (const p of fx.parts) {
      g.globalAlpha = p.float ? Math.min(0.7, p.life) : 1;
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    g.globalAlpha = 1;
    if (fx.act?.bubble) drawBubble(g, fx.act.bubble, Math.round(fx.minerX) + 5, GROUND - (fx.act.pose === 'sit' ? 14 : 17) - (fx.act.bubbleLift ?? 0));

    if (dark > 0.02) {
      g.fillStyle = `rgba(6,8,30,${dark * 0.55})`;
      g.fillRect(0, 0, LW, LH);
      if (dark > 0.5) {
        const glow = g.createRadialGradient(30, GROUND - 4, 1, 30, GROUND - 4, 26);
        glow.addColorStop(0, `rgba(255,170,70,${0.45 * dark})`);
        glow.addColorStop(1, 'rgba(255,170,70,0)');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = glow;
        g.fillRect(0, GROUND - 40, 70, 60);
        g.globalCompositeOperation = 'source-over';
      }
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cache.low, 0, 0, LW * S, LH * S);
    if (fx.shake > 0.1) {
      const sway = (f) => Math.round(Math.sin(view.t * f) * fx.shake) * S;
      ctx.drawImage(cache.low, sway(71), sway(53), LW * S, LH * S);
    }
    if (slideAt != null) drawSignText(ctx, Math.floor((state.hours - slideAt) / 24 + 0.01), GROUND, S);
  },

  drawHud(ctx, state) {
    // Bottom panel on the dirt: progress bar, pickaxe and ore found.
    const y0 = (GROUND + 10) * S;
    const pct = (state.mined / state.total) * 100;
    drawPixelText(ctx, `ROCK MINED: ${pct < 10 ? pct.toFixed(2) : pct.toFixed(1)}%`, 540, y0, 6, '#fff', { align: 'center' });
    const bx = 90, by = y0 + 66, bw = 900, bh = 36;
    ctx.fillStyle = '#000';
    ctx.fillRect(bx - 6, by - 6, bw + 12, bh + 12);
    ctx.fillStyle = '#3a2a1f';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(bx, by, Math.round((bw * pct) / 100 / 8) * 8, bh);
    drawPixelText(ctx, `PICKAXE: ${TIERS[state.tier].name}`, 540, by + 66, 5, TIERS[state.tier].tip, { align: 'center' });
    // Ore counts with a colored block icon each.
    const { gears } = state.story;
    const shown = gears ? [...ORE_ORDER, 'bronze'] : ORE_ORDER;
    const slot = gears ? 142 : 160;
    const sx = 540 - (shown.length * slot) / 2;
    shown.forEach((k, i) => {
      const x = sx + i * slot + 20;
      const y = by + 150;
      if (k === 'bronze') {
        ctx.save();
        ctx.translate(x - 4, y - 4);
        ctx.scale(9, 9);
        drawItem(ctx, 'gear', 0, 0);
        ctx.restore();
        drawPixelText(ctx, String(gears), x + 54, y + 4, 4, '#f0b765');
        return;
      }
      ctx.fillStyle = '#000';
      ctx.fillRect(x - 6, y - 6, 48, 48);
      ctx.fillStyle = BLOCKS[k].color;
      ctx.fillRect(x, y, 36, 36);
      ctx.fillStyle = '#ffffff55';
      ctx.fillRect(x, y, 12, 12);
      drawPixelText(ctx, String(state.found[k] ?? 0), x + 54, y + 4, 4, '#fff');
    });
  },
};

export { LW, LH, COLS, ROCK_X0, BLOCKS, TIERS };
