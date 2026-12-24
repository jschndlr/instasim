// The pond's shape and its stones. Units are metres; x goes right, z goes down the screen, y is up
// and the water surface is y = 0. The camera frames about 2.7 x 4.8 m.
import { createRng } from '../../engine/rng.js';

export const VIEW_W = 2.7;
export const VIEW_H = 4.8;

const A = 1.2;
const B = 2.23;
const N = 3;

// 0 at the centre, 1 on the shoreline, more than 1 on land.
export function pondF(x, z) {
  const e = Math.pow(Math.pow(Math.abs(x) / A, N) + Math.pow(Math.abs(z) / B, N), 1 / N);
  const a = Math.atan2(z / B, x / A);
  return e * (1 + 0.045 * Math.sin(a * 3 + 0.7) + 0.035 * Math.sin(a * 5 + 2.1) + 0.02 * Math.sin(a * 9));
}

// How far down the pond floor is (a negative y).
export function floorY(x, z) {
  const f = Math.min(1.1, pondF(x, z));
  return -0.1 - 0.68 * (1 - Math.pow(f, 3.2)) + (f > 1 ? (f - 1) * 1.2 : 0);
}

// The point on the ray from the centre at angle a where pondF equals f.
export function shorePoint(a, f = 1) {
  const dx = Math.cos(a) * A;
  const dz = Math.sin(a) * B;
  const k = f / pondF(dx, dz);
  return { x: dx * k, z: dz * k };
}

// The stones the pond starts with. After that they live in state.rocks, where they can be moved.
export function makeRocks() {
  const rng = createRng('pond-stones');
  const rocks = [];
  let a = 0;
  while (a < Math.PI * 2) {
    // Big stones gather in two corners, so the edge has a composition instead of an even ring.
    const big = 0.5 + 0.5 * Math.cos((a - 0.9) * 2);
    const r = rng.range(0.1, 0.17) + big * rng.range(0.02, 0.13);
    const p = shorePoint(a, 1.03 + r * 0.22);
    rocks.push({ x: p.x, y: rng.range(-0.05, 0), z: p.z, r, squash: rng.range(0.5, 0.75), stretch: rng.range(0.85, 1.35), rot: rng.angle(), shape: rng.int(0, 4), tone: rng.next() });
    if (rng.next() < 0.6) {
      const q = shorePoint(a + rng.range(-0.05, 0.05), 0.95);
      const s = rng.range(0.04, 0.085);
      rocks.push({ x: q.x, y: -0.05, z: q.z, r: s, squash: 0.7, stretch: rng.range(0.9, 1.3), rot: rng.angle(), shape: rng.int(0, 4), tone: rng.next() });
    }
    a += (r * 1.45) / Math.hypot(p.x, p.z);
  }
  return rocks;
}
