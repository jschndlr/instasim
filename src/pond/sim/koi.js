// Koi: how they look (as data), how they grow, and how they swim. Nothing here draws.
import { pondF, floorY } from './shape.js';
import { smooth } from './light.js';

// Colours are names; every style turns them into its own paint. Patch = [along body 0..1, across -1..1, radius, ink].
export const VARIETIES = {
  kohaku: { label: 'Kohaku', base: 'white', inks: ['red'] },
  sanke: { label: 'Sanke', base: 'white', inks: ['red', 'black'] },
  showa: { label: 'Showa', base: 'black', inks: ['red', 'white'] },
  tancho: { label: 'Tancho', base: 'white', inks: ['red'] },
  ogon: { label: 'Ogon', base: 'gold', inks: ['amber'] },
};

export function makePatches(variety, rng) {
  const p = [];
  if (variety === 'tancho') return [[0.13, 0, 0.075, 0]];
  const big = variety === 'ogon' ? 2 : rng.int(3, 4);
  let s = rng.range(0.1, 0.15);
  for (let i = 0; i < big; i++) {
    const v = rng.range(-0.55, 0.55);
    const r = rng.range(0.075, 0.115);
    p.push([s, v, r, 0], [s + rng.range(0.03, 0.07), v + rng.range(-0.6, 0.6), r * rng.range(0.5, 0.8), 0]);
    s += r + rng.range(0.13, 0.19);
  }
  if (variety === 'sanke' || variety === 'showa') {
    for (let i = 0; i < 6; i++) p.push([rng.range(0.25, 0.88), rng.range(-0.9, 0.9), rng.range(0.022, 0.05), 1]);
  }
  return p.slice(0, 14);
}

export function makeKoi(rng, { id, name, variety, ageDays, maxLength, x = 0, z = 0 }) {
  return {
    id, name, variety, ageDays, maxLength,
    patches: makePatches(variety, rng), look: rng.range(0, 100),
    lifespanDays: Math.round(rng.range(35, 60) * 365),
    x, z, y: -0.25, heading: rng.angle(), speed: 0.05, turn: 0,
    phase: rng.angle(), amp: 0.2, thrust: 0, beat: rng.range(0, 6), fin: 0.5,
    target: { x: 0, z: 0, y: -0.25, left: 0 }, kiss: rng.range(10, 40),
  };
}

// Metres. About half size after a year, nearly full size after five, like real koi.
export const koiLength = (k) => k.maxLength * (1 - 0.93 * Math.exp(-k.ageDays / 620));
// 0 = plain baby, 1 = full pattern.
export const patternAmount = (k) => smooth(60, 900, k.ageDays);
// 0 = baby proportions (big head and eyes, short fins), 1 = adult.
export const grownness = (k) => smooth(0.05, 0.85, koiLength(k) / k.maxLength);

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function pickTarget(k, len, rng, light) {
  for (let i = 0; i < 20; i++) {
    const x = rng.range(-1, 1);
    const z = rng.range(-1.95, 1.95);
    if (pondF(x, z) > 0.82 - len * 0.25) continue;
    if (Math.hypot(x - k.x, z - k.z) < 0.7) continue;
    const deep = floorY(x, z) + 0.07 + len * 0.1;
    k.target = { x, z, y: Math.max(deep, rng.range(-0.42, -0.1) - 0.12 * light.night), left: rng.range(7, 15) };
    return;
  }
  k.target = { x: 0, z: 0, y: -0.3, left: 5 };
}

// One on-screen step. info.calm: 0 at night .. 1 by day. info.hurry: a bit above 1 in a time-lapse.
export function swim(k, all, dt, rng, emit, { light, rain, hurry = 1 }) {
  const len = koiLength(k);
  const young = 1 - grownness(k);
  const t = k.target;
  t.left -= dt;
  const dx = t.x - k.x;
  const dz = t.z - k.z;
  if (t.left <= 0 || Math.hypot(dx, dz) < 0.25 + len * 0.3) pickTarget(k, len, rng, light);

  // Steer: to the target, away from the edge, around each other.
  let want = wrap(Math.atan2(dz, dx) - k.heading);
  const look = 0.18 + len * 0.7;
  const f = pondF(k.x + Math.cos(k.heading) * look, k.z + Math.sin(k.heading) * look);
  if (f > 0.84) {
    const home = wrap(Math.atan2(-k.z * 0.6, -k.x) - k.heading);
    want += (home - want) * smooth(0.84, 1.0, f);
  }
  let lift = 0;
  for (const o of all) {
    if (o === k) continue;
    const ox = o.x - k.x;
    const oz = o.z - k.z;
    const d = Math.hypot(ox, oz);
    const near = (len + koiLength(o)) * 0.6;
    if (d < near) {
      const side = Math.sign(wrap(Math.atan2(oz, ox) - k.heading)) || 1;
      want -= side * 0.9 * (1 - d / near);
      lift += (k.y >= o.y ? 1 : -1) * (1 - d / near) * 0.12; // pass over or under
    }
  }
  const nimble = 0.55 + young * 1.1;
  const turnTo = Math.max(-nimble, Math.min(nimble, want * 0.8));
  k.turn += (turnTo - k.turn) * Math.min(1, dt * 1.5);
  k.heading = wrap(k.heading + k.turn * dt * hurry);

  // A few tail beats, then a long glide.
  k.beat -= dt * hurry;
  if (k.beat < 0) k.beat = rng.range(3.5, 7) * (1 - 0.45 * young);
  const active = 0.4 + 0.6 * light.day + 0.25 * rain;
  const push = smooth(2.6, 1.7, k.beat) * smooth(0, 0.5, k.beat) * active + 0.12;
  k.thrust += (push - k.thrust) * Math.min(1, dt * 2.5);
  const cruise = (0.11 + 0.2 * len + 0.05 * young) * hurry;
  k.speed += (k.thrust * 1.5 * cruise - k.speed) * dt * 0.7;
  k.phase += dt * hurry * (1.6 + 5.5 * k.thrust + 3 * young);
  k.amp += (0.16 + 0.62 * k.thrust - k.amp) * Math.min(1, dt * 2);
  k.fin += (1 - Math.min(1, k.thrust * 1.2) - k.fin) * Math.min(1, dt * 1.5);
  k.x += Math.cos(k.heading) * k.speed * dt;
  k.z += Math.sin(k.heading) * k.speed * dt;
  const edge = pondF(k.x, k.z);
  if (edge > 0.93) {
    k.x *= 0.93 / edge;
    k.z *= 0.93 / edge;
  }

  // Now and then one comes up and kisses the surface.
  k.kiss -= dt;
  let wantY = t.y + lift;
  if (k.kiss < 3) wantY = -0.035 - len * 0.03;
  if (k.kiss < 0) {
    k.kiss = rng.range(25, 70);
    const s = spinePoints(k)[0];
    emit({ type: 'kiss', x: s.x, z: s.z, power: 0.35 + len * 0.7, koi: k.id });
  }
  wantY = Math.max(wantY, floorY(k.x, k.z) + 0.05 + len * 0.09);
  k.y += (Math.min(-0.03, wantY) - k.y) * Math.min(1, dt * 0.5);
}

export const SPINE = 24;
export const SPINE_END = 1.4; // the last part is the flowing tail fin
const PIVOT = 6;

// The bent body as points from nose (0) to tail tip: position on the water plane and direction.
export function spinePoints(k) {
  const len = koiLength(k);
  const ds = (SPINE_END / (SPINE - 1)) * len;
  const pts = [];
  for (let i = 0; i < SPINE; i++) {
    const s = (i / (SPINE - 1)) * SPINE_END;
    const wave = k.amp * (0.1 + 0.95 * Math.pow(s, 1.7)) * Math.sin(k.phase - s * 4.6);
    pts.push({ x: 0, z: 0, a: k.heading - k.turn * (s - 0.3) * 1.15 + wave });
  }
  pts[PIVOT].x = k.x;
  pts[PIVOT].z = k.z;
  for (let i = PIVOT + 1; i < SPINE; i++) {
    const a = (pts[i].a + pts[i - 1].a) / 2;
    pts[i].x = pts[i - 1].x - Math.cos(a) * ds;
    pts[i].z = pts[i - 1].z - Math.sin(a) * ds;
  }
  for (let i = PIVOT - 1; i >= 0; i--) {
    const a = (pts[i].a + pts[i + 1].a) / 2;
    pts[i].x = pts[i + 1].x + Math.cos(a) * ds;
    pts[i].z = pts[i + 1].z + Math.sin(a) * ds;
  }
  return pts;
}
