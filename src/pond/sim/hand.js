// The person's hand in the pond. The page says where the pointer is and which tool it holds
// (pond.setHand); this works out what that does to the water, the koi and the litter.
//   touch  a tap ripples the water and startles koi close by; a still finger makes them curious
//   feed   sprinkles food for as long as it is held
//   decor  picks up a stone, lily pad or decoration and moves it
//   net    scoops up leaves, petals, duckweed and old food, and clears the water
import { pondF } from './shape.js';
import { spinePoints, koiLength } from './koi.js';
import { pickAt, thing, moveTo } from './decor.js';

export const NET_R = 0.17;
const FROZEN = 0.4;

export function startle(k, x, z, power) {
  const force = power * (1 - 0.65 * k.trust);
  if (force < 0.12) return;
  k.fright = Math.max(k.fright, Math.min(1, force));
  k.away = Math.atan2(k.z - z, k.x - x);
  k.mood = 'drift'; // forget what it was doing
  k.friend = null;
  k.spot = null;
}

// The koi under the finger, if any.
export function koiAt(state, x, z) {
  return state.koi.find((k) => {
    const len = koiLength(k);
    return spinePoints(k).slice(0, 18).some((p) => Math.hypot(p.x - x, p.z - z) < 0.03 + len * 0.09);
  });
}

// How far a thing is from the path the hand took since the last step, so quick strokes miss nothing.
function fromPath(h, ox, oz, o) {
  const dx = h.x - ox;
  const dz = h.z - oz;
  const t = Math.min(1, Math.max(0, ((o.x - ox) * dx + (o.z - oz) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(o.x - ox - dx * t, o.z - oz - dz * t);
}

export function useHand(state, dt, rng, emit) {
  const h = state.fx.hand;
  if (!h) return;
  // `held` outlasts `down` by one step, so a tap shorter than a frame still counts.
  if (h.held) act(state, h, dt, rng, emit);
  if (!h.down && h.held) {
    h.held = false;
    const put = thing(state, h.grab);
    if (put) {
      const wet = pondF(put.x, put.z) < 0.98 && state.fx.ice < FROZEN;
      emit({ type: 'placed', x: put.x, z: put.z, power: wet && h.carried > 0.03 ? (h.grab.type === 'pad' ? 0.15 : 0.45) : 0 });
    }
    h.grab = null;
    if (h.count + h.weed) emit({ type: 'netted', count: h.count, weed: h.weed });
    h.caught = [];
    h.count = h.weed = 0;
  }
  if (h.gone) state.fx.hand = null;
}

function act(state, h, dt, rng, emit) {
  const { fx } = state;
  const ox = h.px;
  const oz = h.pz;
  const moved = Math.hypot(h.x - h.px, h.z - h.pz);
  const speed = moved / dt;
  h.px = h.x;
  h.pz = h.z;
  h.still = h.down && speed < 0.12 ? h.still + dt : 0;
  const inWater = pondF(h.x, h.z) < 0.98 || (h.tool === 'net' && pondF(ox, oz) < 0.98);
  const frozen = fx.ice > FROZEN;
  const fresh = h.fresh;
  h.fresh = false;
  if (h.tool === 'decor') {
    if (fresh) {
      // Where it was pressed, which on a slow frame is not where it is now.
      h.grab = fx.selected = pickAt(state, ox, oz);
      const o = thing(state, h.grab);
      h.carried = 0;
      if (o) Object.assign(h, { dx: o.x - ox, dz: o.z - oz });
    }
    if (h.grab && moved) {
      h.carried += moved;
      moveTo(state, h.grab, h.x + h.dx, h.z + h.dz);
      // Koi make way for something big coming through.
      if (h.grab.type !== 'pad') for (const k of state.koi) if (k.fright < 0.1 && Math.hypot(k.x - h.x, k.z - h.z) < 0.3) startle(k, h.x, h.z, 0.4);
    }
    return;
  }
  if (!inWater) return;
  if (h.tool !== 'touch' && frozen) {
    if (fresh) emit({ type: 'frozen' });
    return;
  }

  if (h.tool === 'touch') {
    if (fresh) {
      const hit = koiAt(state, h.x, h.z);
      if (!frozen) emit({ type: 'poke', x: h.x, z: h.z, power: 0.6 });
      for (const k of state.koi) {
        const d = Math.hypot(k.x - h.x, k.z - h.z);
        if (k === hit) {
          startle(k, h.x - Math.cos(k.heading) * 0.1, h.z - Math.sin(k.heading) * 0.1, 1.5);
          k.trust = Math.max(0, k.trust - 0.03);
          emit({ type: 'touched', koi: k.id, name: k.name });
        } else if (d < 0.6) startle(k, h.x, h.z, (frozen ? 0.4 : 0.9) * (1 - d / 0.6));
      }
      // A frog that gets poked jumps in.
      for (const ev of fx.events) if (ev.kind === 'frog' && ev.pose === 'sit' && Math.hypot(ev.x - h.x, ev.z - h.z) < 0.16) {
        ev.left = 0;
        ev.hops = 0;
      }
    } else if (!frozen && (h.trail += moved) > 0.045) {
      h.trail = 0;
      emit({ type: 'touch', x: h.x, z: h.z, power: Math.min(0.3, 0.08 + speed * 0.12) });
      if (speed > 0.9) for (const k of state.koi) if (Math.hypot(k.x - h.x, k.z - h.z) < 0.28) startle(k, h.x, h.z, 0.45);
    }
  }

  if (h.tool === 'feed') {
    h.next -= dt;
    if ((fresh || h.next <= 0) && fx.food.length < 90) {
      h.next = 0.13;
      for (let i = fresh ? 4 : 1; i > 0; i--) {
        const a = rng.angle();
        const d = Math.sqrt(rng.next()) * 0.12;
        const f = { x: h.x + Math.cos(a) * d, z: h.z + Math.sin(a) * d, y: rng.range(0.15, 0.4), a: rng.angle(), left: rng.range(45, 75), tone: rng.next() };
        if (pondF(f.x, f.z) < 0.93) fx.food.push(f);
      }
    }
  }

  if (h.tool === 'net') {
    const caught = [];
    const scoop = (list) => list.filter((o) => {
      if ((o.y ?? 0) > 0 || o.kind === 'snow' || fromPath(h, ox, oz, o) > NET_R) return true;
      caught.push(o);
      return false;
    });
    state.litter = scoop(state.litter);
    fx.floaters = scoop(fx.floaters);
    fx.food = scoop(fx.food);
    const before = caught.length;
    state.plants.weed = scoop(state.plants.weed);
    const weed = caught.length - before;
    if (caught.length) {
      state.murk = Math.max(0, state.murk - 0.004 * before - 0.001 * weed);
      for (const o of caught.slice(0, before)) if (h.caught.length < 26) { // duckweed is too small to show
        const a = rng.angle();
        const d = Math.sqrt(rng.next()) * NET_R * 0.72;
        h.caught.push({ kind: o.kind ?? 'food', dx: Math.cos(a) * d, dz: Math.sin(a) * d, a: rng.angle(), tone: o.tone, size: o.size ?? 1 });
      }
      h.count += before;
      h.weed += weed;
    }
    // Sweeping lifts out some of the green as well.
    state.murk = Math.max(0, state.murk - 0.035 * Math.min(1, speed) * dt);
    if ((h.trail += moved) > 0.05) {
      h.trail = 0;
      emit({ type: 'touch', x: h.x, z: h.z, power: Math.min(0.28, 0.1 + speed * 0.1) });
    }
    for (const k of state.koi) if (speed > 0.25 && k.fright < 0.1 && Math.hypot(k.x - h.x, k.z - h.z) < NET_R + 0.14) startle(k, h.x, h.z, 0.4);
  }
}
