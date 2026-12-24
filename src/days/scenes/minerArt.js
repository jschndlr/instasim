// Pixel art for the miner scene's characters and props: goat, bird, buried robot, camp sign, bubbles.
// Everything here only draws; behaviour lives in miner.js and minerEvents/.

import { drawPixelText } from '../pixelFont.js';
import { px, line, disc, makeCanvas, sprite } from './pixelDraw.js';

// ---------- goat ----------

const GOAT = [
  '.........h.h.',
  '.........WWW.',
  'W.......WWEW.',
  '.WWWWWWWWWWWp',
  '.WWWWwWWWWWg.',
  '.WWwwwWWWW.g.',
  '.WWWWWWWWW...',
];
const GOAT_LEGS = [
  ['.W.W...W.W...', '.W.W...W.W...', '.K.K...K.K...'],
  ['.WW.....WW...', 'W..W...W..W..', 'K..K...K..K..'],
];
const GOAT_COLORS = { W: '#f4efe4', w: '#c9a27a', h: '#8a7a66', E: '#1a1a1a', p: '#e79a9a', g: '#cfc4ae', K: '#4a3a2c' };
export const GOAT_W = 13;

// `feet` is the y of the ground under the goat.
export function drawGoat(ctx, x, feet, { dir = 1, walking = false, asleep = false, t = 0 } = {}) {
  if (asleep) {
    sprite(ctx, GOAT.map((r) => r.replace('E', 'w')), GOAT_COLORS, x, feet - GOAT.length, dir < 0);
    return;
  }
  const legs = GOAT_LEGS[walking ? Math.floor(t * 10) % 2 : 0];
  sprite(ctx, [...GOAT, ...legs], GOAT_COLORS, x, feet - GOAT.length - legs.length, dir < 0);
}

// ---------- bird ----------

const BIRD_SIT = ['..BB.', '..BEo', 'BBBB.', '.LLB.', '..k..'];
const BIRD_UP = ['.D...', '.DDBB', '..BBE', 'BBBL.'];
const BIRD_DOWN = ['...BB', '.BBBE', 'BDDL.', '.D...'];

export function drawBird(ctx, x, y, { color = '#4d8fe0', dir = 1, flying = false, t = 0 } = {}) {
  const colors = { B: color, D: '#2c3f6b', L: '#f3e3c0', E: '#111', o: '#f2a63a', k: '#7a4b25' };
  const rows = !flying ? BIRD_SIT : Math.floor(t * 9) % 2 ? BIRD_UP : BIRD_DOWN;
  sprite(ctx, rows, colors, x, y, dir < 0);
}

// ---------- found items ----------

const ITEMS = {
  gear: ['.b.b.', 'bBhBb', '.h.h.', 'bBhBb', '.b.b.'],
  rivet: ['.hhB.', 'hBBBb', '..B..', '..B..', '..b..'],
  spring: ['.hBb.', 'b....', '.hBb.', '....b', '.hBb.'],
  valve: ['b.h.b', '.bBb.', 'hB.Bh', '.bBb.', 'b.h.b'],
};
const BRONZE = { b: '#8a5326', B: '#c07c35', h: '#f0b765' };
export const ITEM_KINDS = Object.keys(ITEMS);
export const drawItem = (ctx, kind, x, y) => sprite(ctx, ITEMS[kind] ?? ITEMS.gear, BRONZE, x, y);

export function drawSandwich(ctx, x, y, bites) {
  const w = 6 - bites;
  if (w <= 0) return;
  ctx.fillStyle = '#e2b26a';
  ctx.fillRect(Math.round(x), Math.round(y), w, 3);
  ctx.fillStyle = '#6cbf4a';
  ctx.fillRect(Math.round(x), Math.round(y) + 1, w, 1);
}

// ---------- bubbles ----------

const HEART = ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'];

// A small speech bubble whose tail points down at (x, y).
export function drawBubble(ctx, text, x, y) {
  const heart = text === 'heart';
  const w = heart ? 9 : text.length * 6 + 3;
  const h = heart ? 9 : 11;
  const left = Math.max(1, Math.round(x - w / 2)), top = Math.round(y - h - 2);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(left - 1, top, w + 2, h);
  ctx.fillRect(left, top - 1, w, h + 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(left, top, w, h);
  px(ctx, x, top + h, '#fff');
  px(ctx, x, top + h + 1, '#1a1a1a');
  if (heart) sprite(ctx, HEART, { r: '#ff3b5c' }, left + 2, top + 2);
  else drawPixelText(ctx, text, left + 2, top + 2, 1, '#1a1a1a', { shadow: null });
}

// ---------- "days since landslide" sign ----------

export const SIGN = { x: 3, w: 30, h: 21, up: 61 };

export function drawSignPost(ctx, ground) {
  const { x, w, h, up } = SIGN;
  ctx.fillStyle = '#5b3d24';
  ctx.fillRect(x + w / 2 - 1, ground - up + h, 2, up - h);
  ctx.fillStyle = '#4a3019';
  ctx.fillRect(x, ground - up, w, h);
  ctx.fillStyle = '#d9b277';
  ctx.fillRect(x + 1, ground - up + 1, w - 2, h - 2);
}

// The lettering is too small for the low-res grid, so it goes straight on the full-size canvas.
export function drawSignText(ctx, days, ground, scale) {
  const { x, w, up } = SIGN;
  const cx = (x + w / 2) * scale, y = (ground - up + 2) * scale;
  const opts = { align: 'center', shadow: null };
  drawPixelText(ctx, String(days), cx, y + 2, 9, days === 0 ? '#c22a2a' : '#3a2410', opts);
  drawPixelText(ctx, days === 1 ? 'DAY SINCE' : 'DAYS SINCE', cx, y + 78, 3, '#3a2410', opts);
  drawPixelText(ctx, 'LANDSLIDE', cx, y + 106, 3, '#3a2410', opts);
}

// ---------- the buried robot ----------
//
// A huge bronze machine sitting inside the rock, facing left with one hand flat on the ground. It is
// drawn behind the rock, so it comes into view as the rock is mined away. Only the fingertip's
// position varies: the forearm stretches to reach it.

const C = { line: '#3d2210', dark: '#6e4019', mid: '#a5672b', lite: '#cf9145', hi: '#f3c878', green: '#4f9a83', hole: '#1d1410' };
export const FINGER = 17; // length of the finger that can move

function plate(g, x, y, w, h) {
  g.fillStyle = C.line;
  g.fillRect(x, y, w, h);
  g.fillStyle = C.mid;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = C.lite;
  g.fillRect(x + 1, y + 1, w - 2, Math.max(1, Math.floor(h / 4)));
  g.fillStyle = C.dark;
  g.fillRect(x + 1, y + h - 2, w - 2, 1);
}

function joint(g, x, y, r) {
  disc(g, x, y, r, C.line);
  disc(g, x, y, r - 1, C.mid);
  if (r > 3) {
    disc(g, x, y, r - 3, C.lite);
    disc(g, x, y, Math.max(1, r - 5), C.dark);
    for (let i = 0; i < 6; i++) px(g, x + Math.cos((i * Math.PI) / 3) * (r - 2), y + Math.sin((i * Math.PI) / 3) * (r - 2), C.hi);
  }
}

function limb(g, x0, y0, x1, y1, r) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  for (const [rad, color, off] of [[r, C.line, 0], [r - 1, C.mid, 0], [Math.max(1, r - 4), C.lite, -2]]) {
    for (let i = 0; i <= n; i++) disc(g, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + off, rad, color);
  }
  for (let i = 8; i < n - 4; i += 9) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    line(g, x, y - r + 1, x, y + r - 1, C.dark);
    px(g, x + 2, y - r + 3, C.hi);
    px(g, x + 2, y + r - 3, C.hi);
  }
}

// One finger pointing left: a round tip with a bright nail plate, then a knuckle ring.
function drawFinger(g, x, bottom, len, shade = false) {
  const h = 8, top = bottom - h;
  const [mid, lite, hi] = shade ? [C.dark, C.mid, C.lite] : [C.mid, C.lite, C.hi];
  const inset = [3, 1, 0, 0, 0, 0, 1, 3]; // rounds off the tip
  for (let r = 0; r < h; r++) {
    const edge = r === 0 || r === h - 1;
    g.fillStyle = C.line;
    g.fillRect(x + inset[r], top + r, len - inset[r], 1);
    if (edge) continue;
    g.fillStyle = r < 3 ? lite : r < h - 2 ? mid : shade ? C.line : C.dark;
    g.fillRect(x + inset[r] + 1, top + r, len - inset[r] - 1, 1);
  }
  g.fillStyle = hi;
  g.fillRect(x + 2, top + 1, 4, 2);
  g.fillRect(x + 1, top + 2, 1, 2);
  for (const k of [8, 14]) {
    if (k + 2 > len) break;
    g.fillStyle = C.line;
    g.fillRect(x + k, top - 1, 3, h + 1);
    g.fillStyle = hi;
    g.fillRect(x + k + 1, top, 1, h - 1);
  }
}

function robotLayers(tip, ground, width) {
  const body = makeCanvas(width, ground);
  const g = body.getContext('2d');
  const elbow = [Math.max(104, tip + 40), ground - 13];
  const shoulder = [122, ground - 42];
  // Torso, seated.
  plate(g, 108, ground - 46, 40, 46);
  for (let y = ground - 34; y < ground - 4; y += 9) {
    g.fillStyle = C.dark;
    g.fillRect(109, y, 40, 1);
    for (let x = 111; x < width; x += 6) px(g, x, y + 2, C.hi);
  }
  for (let i = 0; i < 4; i++) {
    g.fillStyle = C.hole;
    g.fillRect(126, ground - 30 + i * 3, 9, 1);
  }
  // Head: a dome with one round glass eye and a grille.
  disc(g, 125, ground - 58, 12, C.line);
  disc(g, 125, ground - 58, 11, C.mid);
  disc(g, 123, ground - 61, 6, C.lite);
  plate(g, 113, ground - 54, 24, 8);
  for (let x = 116; x < 134; x += 3) line(g, x, ground - 52, x, ground - 49, C.hole);
  disc(g, 118, ground - 59, 5, C.line);
  disc(g, 118, ground - 59, 4, C.lite);
  disc(g, 118, ground - 59, 3, C.hole);
  px(g, 117, ground - 61, '#6f8f8c');
  // Arm.
  limb(g, shoulder[0], shoulder[1], elbow[0], elbow[1], 7);
  joint(g, shoulder[0], shoulder[1], 10);
  const wrist = tip + 31;
  limb(g, elbow[0], elbow[1], wrist, ground - 8, 6);
  joint(g, elbow[0], elbow[1], 9);
  plate(g, wrist - 2, ground - 15, 4, 15);
  // The finger behind, then the palm.
  drawFinger(g, tip + 4, ground - 6, FINGER - 3, true);
  plate(g, tip + FINGER, ground - 15, 14, 15);
  joint(g, tip + FINGER + 6, ground - 8, 5);
  // Verdigris stains.
  for (let i = 0; i < 90; i++) {
    const x = (i * 37 + 11) % (width - tip) + tip, y = ground - 1 - ((i * 53) % 66);
    if (g.getImageData(x, y, 1, 1).data[3]) px(g, x, y, C.green);
  }
  const finger = makeCanvas(width, ground);
  drawFinger(finger.getContext('2d'), tip, ground, FINGER);
  return { tip, body, finger };
}

const robotCache = (cache, robot, ground, width) => {
  if (cache.robot?.tip !== robot.tip) cache.robot = robotLayers(robot.tip, ground, width);
  return cache.robot;
};

// Behind the rock.
export function drawRobot(ctx, cache, robot, ground, width, lift = 0) {
  const r = robotCache(cache, robot, ground, width);
  ctx.drawImage(r.body, 0, 0);
  ctx.drawImage(r.finger, 0, -lift);
}

// The bit of hand he chipped free, showing through a hole in the rock. `face` is the x where the rock
// starts; once it has receded past the hole there is nothing left to draw.
export function drawFingertip(ctx, cache, robot, ground, width, face, lift = 0) {
  const x0 = robot.tip - 1, x1 = robot.tip + robot.reveal;
  if (face >= x1) return;
  const r = robotCache(cache, robot, ground, width);
  const hole = (cache.hole ??= makeCanvas(width, ground));
  const g = hole.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, width, ground);
  g.fillStyle = '#2b2622';
  for (let x = Math.max(face, x0); x < x1; x++) {
    const t = (x - x0) / (x1 - x0);
    const h = Math.round(17 - 9 * t * t + ((x * 7) % 3) - 1); // ragged, lower toward the back
    g.fillRect(x, ground - h, 1, h);
  }
  g.globalCompositeOperation = 'source-atop';
  g.drawImage(r.body, 0, 0);
  g.drawImage(r.finger, 0, -lift);
  ctx.drawImage(hole, 0, 0);
}
