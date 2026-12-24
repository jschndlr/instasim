// Koi: how they look (as data), how they grow, and how they swim. Nothing here draws.
import { smooth } from './light.js';
import { newMind } from './swim.js';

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

export function makeKoi(rng, { id, name, variety, ageDays, maxLength, x = 0, z = 0, patches, parents = null }) {
  return {
    id, name, variety, ageDays, maxLength, parents,
    sizeDays: ageDays, // age as far as growth goes; the growth slider makes this run faster or slower
    patches: patches ?? makePatches(variety, rng), look: rng.range(0, 100),
    lifespanDays: Math.round(rng.range(40, 60) * 365),
    x, z, y: -0.25, heading: rng.angle(), speed: 0.03, turn: 0,
    phase: rng.angle(), amp: 0.15, thrust: 0, beat: rng.range(0, 6), fin: 0.5,
    ...newMind(rng),
  };
}

// Metres. Quick for the first years, then slower, but a koi keeps growing for decades.
export const koiLength = (k) => k.maxLength * (1 - 0.58 * Math.exp(-k.sizeDays / 800) - 0.38 * Math.exp(-k.sizeDays / 4400));
// 0 = plain baby, 1 = full pattern.
export const patternAmount = (k) => smooth(60, 900, k.sizeDays);
// 0 = baby proportions (big head and eyes, short fins), 1 = adult.
export const grownness = (k) => smooth(0.05, 0.8, koiLength(k) / k.maxLength);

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
