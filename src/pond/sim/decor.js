// Decorating: what can be placed, picking things up, and the layout the page remembers.
// A thing is a rock (state.rocks), a lily pad (state.plants.pads, never removed, so its index is its id)
// or a decoration (state.decor). state.fx.selected = { type, id } is the one being worked on.
import { pondF, makeRocks } from './shape.js';

export const MAX_ROCKS = 130;
export const MAX_DECOR = 16;
// size in metres; solid = how much of it koi must swim around; water = it floats, so it stays in the pond.
export const DECOR = {
  lantern: { label: 'Lantern', size: 0.36, min: 0.22, max: 0.6, solid: 0.42, spots: [[0.62, -1.62], [-0.72, 1.72]], rot: 0.3 },
  bridge: { label: 'Bridge', size: 1.7, min: 0.7, max: 3, solid: 0, spots: [[0, -0.9], [0, 0.9]], rot: 0.12 },
  spout: { label: 'Spout', size: 0.5, min: 0.3, max: 0.9, solid: 0, spots: [[-1.02, 0.25], [-1.0, -0.8]], rot: 0 },
  lamp: { label: 'Lamp', size: 0.17, min: 0.1, max: 0.3, solid: 0, water: true, spots: [[0.2, 0.75], [-0.3, 0.2]], rot: 0.5 },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Dragged things stay in view; some of the first stones lie a little outside it (`room`).
const inView = (o, room = 0) => {
  o.x = clamp(o.x, -1.28 - room, 1.28 + room);
  o.z = clamp(o.z, -2.32 - room, 2.32 + room);
};
const inWater = (o, f) => {
  const at = pondF(o.x, o.z);
  if (at > f) {
    o.x *= f / at;
    o.z *= f / at;
  }
};

export function thing(state, ref) {
  if (!ref) return null;
  if (ref.type === 'pad') return state.plants.pads[ref.id] ?? null;
  return state[ref.type === 'rock' ? 'rocks' : 'decor'].find((o) => o.id === ref.id) ?? null;
}

// Half the width of a thing, for the selection ring.
export const reach = (type, o) => (type === 'rock' ? o.r * 1.15 : type === 'pad' ? o.r * o.grown : o.size * { lantern: 0.5, bridge: 0.5, spout: 0.5, lamp: 0.55 }[o.kind]);

function over(type, o, x, z) {
  const dx = x - o.x;
  const dz = z - o.z;
  if (type !== 'decor' || o.kind === 'lantern' || o.kind === 'lamp') return Math.hypot(dx, dz) < reach(type, o) + 0.02;
  const c = Math.cos(o.rot);
  const s = Math.sin(o.rot);
  return Math.abs(dx * c + dz * s) < o.size * 0.5 + 0.03 && Math.abs(dz * c - dx * s) < (o.kind === 'bridge' ? o.size * 0.13 : 0.06) + 0.03;
}

export function pickAt(state, x, z) {
  for (const [type, list] of [['decor', state.decor], ['rock', state.rocks], ['pad', state.plants.pads]]) {
    const found = list.map((o, i) => ({ o, id: type === 'pad' ? i : o.id }))
      .filter(({ o }) => over(type, o, x, z))
      // The one whose middle is nearest; a bridge covers a lot, so smaller things win.
      .sort((a, b) => Math.hypot(a.o.x - x, a.o.z - z) + reach(type, a.o) - Math.hypot(b.o.x - x, b.o.z - z) - reach(type, b.o))[0];
    if (found) return { type, id: found.id };
  }
  return null;
}

function settleDown(type, o) {
  inView(o);
  if (type === 'pad') inWater(o, 0.95 - o.r * 0.45);
  if (type === 'decor' && DECOR[o.kind].water) inWater(o, 0.88);
}

export function moveTo(state, ref, x, z) {
  const o = thing(state, ref);
  if (!o) return;
  o.x = x;
  o.z = z;
  settleDown(ref.type, o);
  if (ref.type !== 'pad') return;
  o.moved = true;
  for (const k of state.koi) if (k.mood === 'nibble') k.moodLeft = 0; // the leaf it was at may be gone
}

export function add(state, kind) {
  const no = (state.placed = state.placed + 1);
  if (kind === 'stone') {
    if (state.rocks.length >= MAX_ROCKS) return null;
    const o = { id: `s${no}`, x: ((no * 0.37) % 0.9) - 0.45, y: -0.03, z: ((no * 0.61) % 1.4) - 0.7, r: 0.13 + ((no * 0.29) % 1) * 0.08, squash: 0.62, stretch: 0.9 + ((no * 0.43) % 1) * 0.4, rot: no * 1.7, shape: no % 5, tone: (no * 0.31) % 1 };
    state.rocks.push(o);
    return { type: 'rock', id: o.id };
  }
  const def = DECOR[kind];
  if (!def || state.decor.length >= MAX_DECOR) return null;
  const same = state.decor.filter((d) => d.kind === kind).length;
  const [x, z] = def.spots[same % def.spots.length];
  const step = Math.floor(same / def.spots.length) * 0.2;
  const o = { id: `d${no}`, kind, x: x * (1 - step * 0.5), z: z + step, rot: def.rot, size: def.size, tone: (no * 0.31) % 1 };
  settleDown('decor', o);
  state.decor.push(o);
  return { type: 'decor', id: o.id };
}

// how: turn (by an angle), size (by a factor) or remove. False when it can't be done.
export function change(state, ref, how, by) {
  const o = thing(state, ref);
  if (!o) return false;
  if (how === 'turn') {
    o.rot += by;
    if (ref.type === 'pad') o.moved = true;
    return true;
  }
  if (ref.type === 'pad') return false; // pads grow by themselves
  if (how === 'size') {
    if (ref.type === 'rock') o.r = clamp(o.r * by, 0.04, 0.34);
    else o.size = clamp(o.size * by, DECOR[o.kind].min, DECOR[o.kind].max);
    return true;
  }
  const list = ref.type === 'rock' ? state.rocks : state.decor;
  list.splice(list.indexOf(o), 1);
  return true;
}

// Solid things standing in open water. The stones along the shore don't count: koi keep off the shore anyway.
export function obstacles(state) {
  const list = [];
  for (const r of state.rocks) if (pondF(r.x, r.z) < 0.9) list.push({ x: r.x, z: r.z, r: r.r });
  for (const d of state.decor) if (DECOR[d.kind].solid && pondF(d.x, d.z) < 0.95) list.push({ x: d.x, z: d.z, r: d.size * DECOR[d.kind].solid });
  return list;
}

// Food and leaves float around solid things, not through them.
export function floatAround(list, solid) {
  for (const s of solid) for (const o of list) {
    if (o.y > 0) continue;
    const dx = o.x - s.x;
    const dz = o.z - s.z;
    const d = Math.hypot(dx, dz);
    const edge = s.r + 0.03;
    if (d >= edge) continue;
    o.x = s.x + (d ? dx / d : 1) * edge;
    o.z = s.z + (d ? dz / d : 0) * edge;
  }
}

// ---------- the layout, kept apart from the pond's life ----------
const ROCK_KEYS = ['x', 'y', 'z', 'r', 'squash', 'stretch', 'rot', 'shape', 'tone'];
const DECOR_KEYS = ['x', 'z', 'rot', 'size', 'tone'];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const sound = (o, keys) => o && keys.every((k) => Number.isFinite(o[k]));

export const saveLayout = (state) => ({
  rocks: state.rocks.map((r) => pick(r, ROCK_KEYS)),
  decor: state.decor.map((d) => ({ kind: d.kind, ...pick(d, DECOR_KEYS) })),
  // Only the pads the pond starts with: later ones grow in a different place every time.
  pads: state.plants.pads.slice(0, state.plants.firstPads).flatMap((p, i) => (p.moved ? [{ i, ...pick(p, ['x', 'z', 'rot']) }] : [])),
});

export function loadLayout(state, layout) {
  if (!Array.isArray(layout?.rocks) || !Array.isArray(layout.decor) || !Array.isArray(layout.pads)) return false;
  state.rocks = layout.rocks.filter((r) => sound(r, ROCK_KEYS)).slice(0, MAX_ROCKS)
    .map((r, i) => ({ id: `r${i}`, ...pick(r, ROCK_KEYS), r: clamp(r.r, 0.04, 0.34), shape: clamp(Math.floor(r.shape), 0, 4) }));
  state.decor = layout.decor.filter((d) => Object.hasOwn(DECOR, d?.kind) && sound(d, DECOR_KEYS)).slice(0, MAX_DECOR)
    .map((d, i) => ({ id: `l${i}`, kind: d.kind, ...pick(d, DECOR_KEYS), size: clamp(d.size, DECOR[d.kind].min, DECOR[d.kind].max) }));
  for (const r of state.rocks) inView(r, 0.6);
  for (const d of state.decor) settleDown('decor', d);
  for (const p of layout.pads) if (sound(p, ['i', 'x', 'z', 'rot']) && p.i < state.plants.firstPads && state.plants.pads[p.i]) {
    Object.assign(state.plants.pads[p.i], { rot: p.rot });
    moveTo(state, { type: 'pad', id: p.i }, p.x, p.z);
  }
  return true;
}

export const startRocks = () => makeRocks().map((r, i) => ({ id: `r${i}`, ...r }));

// Bamboo spouts keep trickling.
export function trickle(state, dt, emit) {
  const { fx } = state;
  fx.drip = (fx.drip ?? 0) - dt;
  if (fx.drip > 0 || fx.ice > 0.4) return;
  fx.drip = 0.32;
  for (const d of state.decor) if (d.kind === 'spout') {
    const x = d.x + Math.cos(d.rot) * d.size * 0.52;
    const z = d.z + Math.sin(d.rot) * d.size * 0.52;
    if (pondF(x, z) < 1) emit({ type: 'touch', x, z, power: 0.2 });
  }
}

