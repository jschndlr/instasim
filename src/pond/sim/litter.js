// What makes the pond need cleaning: leaves that stay on the water, and water that slowly turns green.
import { shorePoint } from './shape.js';

const MOST = 60;

export function newLitter(rng, kind) {
  const p = shorePoint(rng.angle(), 0.93 - 0.5 * rng.next() ** 2); // most of it gathers near the shore
  return { kind, x: p.x, z: p.z, a: rng.angle(), tone: rng.next(), size: rng.range(0.7, 1.2) };
}

export function gather(state, days, season, rng, settings) {
  const chance = (perDay) => rng.next() < 1 - Math.exp(-days * perDay);
  if (state.litter.length < MOST) {
    if (chance(1.1 * season.autumn * settings.leaves * settings.dirt)) state.litter.push(newLitter(rng, 'leaf'));
    if (chance(0.25 * season.spring * settings.dirt)) state.litter.push(newLitter(rng, 'petal'));
  }
  if (state.litter.length && chance(state.litter.length / 90)) state.litter.splice(rng.int(0, state.litter.length - 1), 1); // it rots away
  // Rotting leaves cloud the water, more so in summer. Left alone it stays a haze, never a swamp.
  const goal = Math.min(0.75, settings.dirt * (0.55 * (state.litter.length / MOST) + 0.22 * season.summer));
  state.murk += (goal - state.murk) * (1 - Math.exp(-days / 30));
}
