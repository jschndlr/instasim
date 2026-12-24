// Water plants. Lily pads grow, spread and rest in winter; grass on the pond floor and reeds on the
// shore follow the seasons.
import { pondF, floorY, shorePoint } from './shape.js';

export const MAX_PADS = 34;
const CLUSTERS = [[-0.72, -1.45], [0.78, 1.25], [0.85, -0.55], [-0.85, 0.95]];

function fits(pads, rocks, x, z, r) {
  const f = pondF(x, z);
  if (f > 0.93 - r * 0.45 || f < 0.55) return false;
  if (rocks.some((k) => Math.hypot(k.x - x, k.z - z) < k.r * 0.8 + r)) return false;
  return pads.every((p) => Math.hypot(p.x - x, p.z - z) > (p.r + r) * 0.93);
}

function addPad(pads, rocks, rng, near, grown) {
  for (let i = 0; i < 40; i++) {
    const r = rng.range(0.07, 0.165);
    const a = rng.angle();
    const d = Math.sqrt(rng.next()) * 0.5;
    const x = near[0] + Math.cos(a) * d;
    const z = near[1] + Math.sin(a) * d;
    if (!fits(pads, rocks, x, z, r)) continue;
    const flower = r > 0.09 && rng.next() < 0.33 ? { color: rng.pick(['pink', 'pink', 'white']), size: rng.range(0.055, 0.08), a: rng.angle() } : null;
    pads.push({ x, z, r, rot: rng.angle(), grown, tone: rng.next(), flower });
    return true;
  }
  return false;
}

export function createPlants(rng, rocks) {
  const pads = [];
  for (let i = 0; i < 17; i++) addPad(pads, rocks, rng, CLUSTERS[i % CLUSTERS.length], rng.range(0.55, 1));
  const grass = [];
  for (let c = 0; c < 11; c++) {
    const a = rng.angle();
    const p = shorePoint(a, rng.range(0.6, 0.88));
    for (let i = 0; i < 26; i++) {
      const x = p.x + rng.range(-0.15, 0.15);
      const z = p.z + rng.range(-0.15, 0.15);
      grass.push({ x, z, y: floorY(x, z), h: rng.range(0.16, 0.42), w: rng.range(0.008, 0.015), a: rng.angle(), tone: rng.next() });
    }
  }
  const reeds = [];
  for (let c = 0; c < 30; c++) {
    const a = rng.angle();
    const p = shorePoint(a, rng.range(1.08, 1.24));
    const n = rng.int(9, 20);
    for (let i = 0; i < n; i++) {
      reeds.push({ x: p.x + rng.range(-0.05, 0.05), z: p.z + rng.range(-0.05, 0.05), y: 0, h: rng.range(0.14, 0.36), w: rng.range(0.007, 0.014), a: rng.angle(), tone: rng.next() });
    }
  }
  const weed = [];
  for (let c = 0; c < 9; c++) {
    const p = shorePoint(rng.angle(), rng.range(0.82, 0.93));
    for (let i = 0; i < 26; i++) {
      const x = p.x + rng.range(-0.17, 0.17) * rng.next();
      const z = p.z + rng.range(-0.17, 0.17) * rng.next();
      if (pondF(x, z) < 0.96) weed.push({ x, z, r: rng.range(0.008, 0.018), rot: rng.angle(), tone: rng.next() });
    }
  }
  return { pads, grass, reeds, weed, weedMost: weed.length, firstPads: pads.length };
}

export function growPlants(plants, days, season, rng, rocks) {
  // Duckweed that was netted out grows back.
  if (plants.weed.length < plants.weedMost && rng.next() < 1 - Math.exp(-days * 1.5 * (season.summer + season.spring))) {
    const from = plants.weed.length && rng.next() < 0.8 ? rng.pick(plants.weed) : shorePoint(rng.angle(), 0.88);
    const x = from.x + rng.range(-0.05, 0.05);
    const z = from.z + rng.range(-0.05, 0.05);
    if (pondF(x, z) < 0.96) plants.weed.push({ x, z, r: rng.range(0.008, 0.018), rot: rng.angle(), tone: rng.next() });
  }
  const vigour = season.summer + season.spring * 0.8 + season.autumn * 0.25;
  const goal = 1 - 0.55 * season.winter;
  for (const p of plants.pads) p.grown += (goal - p.grown) * (1 - Math.exp(-days * (p.grown < goal ? 0.05 * vigour : 0.03)));
  if (plants.pads.length < MAX_PADS && rng.next() < 1 - Math.exp(-days * 0.035 * vigour)) {
    const from = rng.pick(plants.pads);
    addPad(plants.pads, rocks, rng, from ? [from.x, from.z] : CLUSTERS[0], 0.05);
  }
}

// Pads rock gently on the water; anything sitting on one uses this too.
export function padPosition(p, t) {
  return {
    x: p.x + Math.sin(t * 0.31 + p.rot * 3) * 0.008,
    z: p.z + Math.cos(t * 0.27 + p.rot * 5) * 0.008,
    rot: p.rot + Math.sin(t * 0.2 + p.tone * 9) * 0.05,
  };
}
