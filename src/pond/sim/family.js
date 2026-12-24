// Births and old age.
import { makeKoi, makePatches, VARIETIES } from './koi.js';
import { shorePoint } from './shape.js';

const ADULT_DAYS = 2 * 365;
const NAMES = ['Hana', 'Sora', 'Yuki', 'Kiku', 'Umi', 'Ren', 'Momo', 'Nami', 'Haru', 'Suzu', 'Kaze', 'Aki', 'Tama', 'Hoshi', 'Ume', 'Riku', 'Koto', 'Maru', 'Sumi', 'Fuji', 'Asa', 'Nori', 'Sachi', 'Tomo', 'Mika', 'Kumo'];

function newName(state) {
  const used = new Set([...state.koi.map((k) => k.name), ...state.names]);
  for (let round = 1; ; round++) for (const n of NAMES) {
    const name = round === 1 ? n : `${n} ${round}`;
    if (!used.has(name)) return name;
  }
}

function child(state, a, b, rng) {
  const variety = rng.next() < 0.14 ? rng.pick(Object.keys(VARIETIES)) : rng.pick([a, b]).variety;
  // Each patch comes from one parent or the other, moved a little. A surprise variety starts afresh.
  let patches = makePatches(variety, rng);
  const like = [a, b].filter((p) => p.variety === variety);
  if (like.length) {
    const [p, q] = like.length === 2 ? like : [like[0], like[0]];
    patches = p.patches.map((x, i) => {
      const [s, v, r, ink] = rng.next() < 0.5 && q.patches[i]?.[3] === x[3] ? q.patches[i] : x;
      return variety === 'tancho' ? x : [s + rng.range(-0.05, 0.05), v + rng.range(-0.35, 0.35), r * rng.range(0.75, 1.25), ink];
    });
  }
  const at = shorePoint(rng.angle(), 0.8);
  state.born++;
  const name = newName(state);
  state.names.push(name);
  const maxLength = Math.min(0.94, Math.max(0.7, (a.maxLength + b.maxLength) / 2 + rng.range(-0.08, 0.08)));
  return makeKoi(rng, { id: `b${state.born}`, name, variety, ageDays: 25, maxLength, x: at.x, z: at.z, patches, parents: [a.name, b.name] });
}

export function liveOn(state, days, season, rng, emit, settings) {
  // Old age, but never the last three: the pond is not left empty.
  const old = state.koi.find((k) => k.ageDays > k.lifespanDays * (settings.lifespan / 50));
  if (old && state.koi.length > 3) {
    state.koi.splice(state.koi.indexOf(old), 1);
    emit({ type: 'passed', name: old.name, years: Math.floor(old.ageDays / 365) });
  }
  // Babies come in the warm half of the year, so births per year are packed into those months.
  const warm = season.spring + season.summer;
  if (state.koi.length >= settings.maxKoi || rng.next() >= 1 - Math.exp((-days / 365) * settings.births * 2 * warm)) return;
  const adults = state.koi.filter((k) => k.ageDays > ADULT_DAYS);
  if (adults.length < 2) return;
  const a = rng.pick(adults);
  const b = rng.pick(adults.filter((k) => k !== a));
  const baby = child(state, a, b, rng);
  state.koi.push(baby);
  emit({ type: 'born', name: baby.name, parents: baby.parents });
}
