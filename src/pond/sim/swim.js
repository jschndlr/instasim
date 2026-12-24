// How koi move. Each one is always in some mood for a while:
//   drift   wander along a slowly curving path, no destination
//   hover   hang almost still, fins fanning
//   follow  swim beside another koi
//   nibble  pick at the edge of a lily pad
// Food on the water interrupts any mood. All of them steer around each other and the shore, slowly.
import { pondF, floorY, shorePoint } from './shape.js';
import { smooth } from './light.js';
import { koiLength, grownness } from './koi.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const newMind = (rng) => ({
  mood: 'drift', moodLeft: rng.range(3, 20), friend: null, side: 1, spot: null,
  wander: 0, depth: rng.range(0.25, 0.8), kiss: rng.range(15, 60),
  fright: 0, away: 0, trust: rng.range(0.15, 0.4), // trust grows when it is fed and when a hand stays still
  temper: rng.range(0.8, 1.2), shy: rng.range(0.7, 1.3), // each koi is a little different
});

function newMood(k, all, rng, { light, ice, pads, settings }) {
  const friends = all.filter((o) => {
    // No going round in circles: skip anyone who is, directly or not, following this koi.
    for (let q = o, i = 0; q && i <= all.length; i++) {
      if (q === k) return false;
      q = q.mood === 'follow' ? all.find((a) => a.id === q.friend) : null;
    }
    return true;
  });
  const taken = (p) => all.some((o) => o !== k && o.spot && Math.hypot(o.spot.x - p.x, o.spot.z - p.z) < 0.4);
  const reachable = pads.filter((p) => p.r * p.grown > 0.05 && pondF(p.x, p.z) < 0.85 && !taken(p));
  const weights = {
    drift: 3,
    hover: 1.2 + 2 * light.night + 3 * ice,
    follow: friends.length ? 5 * settings.together : 0,
    nibble: reachable.length ? 2.2 * settings.appetite * (1 - ice) * light.day : 0,
  };
  let pick = rng.next() * Object.values(weights).reduce((a, b) => a + b);
  k.mood = Object.keys(weights).find((m) => (pick -= weights[m]) < 0) ?? 'drift';
  k.moodLeft = { drift: rng.range(12, 32), hover: rng.range(7, 18), follow: rng.range(22, 55), nibble: rng.range(16, 30) }[k.mood];
  k.depth = rng.range(0.1, 0.85);
  k.friend = null;
  k.spot = null;
  if (k.mood === 'follow') {
    // Mostly someone close by; the young keep to bigger fish.
    const near = friends.sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - koiLength(a) - (Math.hypot(b.x - k.x, b.z - k.z) - koiLength(b)));
    k.friend = near[rng.next() < 0.7 ? 0 : rng.int(0, near.length - 1)].id;
    k.side = rng.next() < 0.5 ? -1 : 1;
  }
  if (k.mood === 'nibble') {
    const p = reachable.sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - Math.hypot(b.x - k.x, b.z - k.z))[rng.int(0, Math.min(3, reachable.length - 1))];
    const a = Math.atan2(-p.z, -p.x) + rng.range(-0.9, 0.9); // the side that faces open water
    k.spot = { x: p.x + Math.cos(a) * p.r * p.grown, z: p.z + Math.sin(a) * p.r * p.grown };
  }
}

// One on-screen step. ctx: { light, rain, ice, food, hand, solid, pads, settings, hurry }
export function swim(k, all, dt, rng, emit, ctx) {
  const { light, rain, ice, food, hand, solid = [], settings, hurry = 1 } = ctx;
  const len = koiLength(k);
  const young = 1 - grownness(k);
  k.moodLeft -= dt;
  let friend = k.friend && all.find((o) => o.id === k.friend);
  if (k.moodLeft <= 0 || (k.mood === 'follow' && !friend)) {
    newMood(k, all, rng, ctx);
    friend = k.friend && all.find((o) => o.id === k.friend);
  }

  const cos = Math.cos(k.heading);
  const sin = Math.sin(k.heading);
  const nose = { x: k.x + cos * len * 0.28, z: k.z + sin * len * 0.28 };
  const cruise = (0.045 + 0.055 * len) * settings.swimSpeed * k.temper * (0.6 + 0.4 * light.day) * (1 - 0.6 * ice);

  // A path that keeps bending a little, never the same way for long.
  k.wander += -k.wander * 0.16 * dt + rng.range(-1, 1) * Math.sqrt(dt) * 0.5;
  let want = clamp(k.wander, -1, 1) * 0.8;
  let pace = 1;
  let goalY = null;

  // Food that floats nearby comes first.
  let bite = null;
  let best = 1.7 * settings.appetite ** 0.5;
  if (ice < 0.4) for (const f of food) {
    const d = Math.hypot(f.x - nose.x, f.z - nose.z);
    if (f.y <= 0 && d < best) {
      best = d;
      bite = f;
    }
  }
  // A finger held still in the water: the bolder ones come and look.
  const finger = hand?.tool === 'touch' && hand.still > 1.2 && ice < 0.4 ? Math.hypot(hand.x - nose.x, hand.z - nose.z) : Infinity;
  const curious = !bite && finger < 0.5 + 1.6 * k.trust;
  if (curious) {
    const off = wrap(Math.atan2(hand.z - nose.z, hand.x - nose.x) - k.heading);
    want = off * 1.2;
    pace = finger < 0.05 ? 0.03 : 1.2 * Math.max(0.12, Math.cos(off)) * smooth(0, 0.3, finger + 0.05);
    goalY = finger < 0.5 ? -0.05 - len * 0.03 : null;
    if (finger < 0.12) {
      k.trust = Math.min(1, k.trust + dt * 0.004);
      k.kiss -= dt * 12;
    }
  } else if (bite) {
    const off = wrap(Math.atan2(bite.z - nose.z, bite.x - nose.x) - k.heading);
    want = off * 1.3;
    pace = 1.35 * Math.max(0.12, Math.cos(off));
    goalY = best < 0.45 ? -0.03 - len * 0.03 : null;
    if (best < 0.035 + len * 0.045 && k.y > -0.2) {
      bite.eaten = true;
      k.trust = Math.min(1, k.trust + 0.006);
      emit({ type: 'kiss', x: bite.x, z: bite.z, power: 0.2 + len * 0.3, koi: k.id });
    }
  } else if (k.mood === 'hover') {
    pace = 0.16;
    want *= 0.6;
  } else if (k.mood === 'follow') {
    const fl = koiLength(friend);
    const fc = Math.cos(friend.heading);
    const fs = Math.sin(friend.heading);
    const gap = k.side * (0.1 + (len + fl) * 0.17) * settings.space;
    const dx = friend.x - fc * fl * 0.3 - fs * gap - k.x;
    const dz = friend.z - fs * fl * 0.3 + fc * gap - k.z;
    const d = Math.hypot(dx, dz);
    const chase = smooth(0.1, 0.6, d);
    want = wrap(Math.atan2(dz, dx) - k.heading) * chase + (wrap(friend.heading - k.heading) + want * 0.3) * (1 - chase);
    const along = dx * cos + dz * sin;
    pace = clamp((friend.speed + along * 0.16) / cruise, 0.1, 1.5);
    goalY = friend.y - 0.03;
  } else if (k.mood === 'nibble') {
    const d = Math.hypot(k.spot.x - nose.x, k.spot.z - nose.z);
    const off = wrap(Math.atan2(k.spot.z - nose.z, k.spot.x - nose.x) - k.heading);
    want = off;
    pace = d < 0.05 ? 0.03 : Math.max(0.15, Math.cos(off)) * smooth(0, 0.35, d + 0.08);
    goalY = d < 0.5 ? -0.05 - len * 0.04 : null;
    if (d < 0.09) k.kiss -= dt * 14;
  }

  // Curve away from the shore in good time.
  const look = 0.16 + len * 0.6;
  const f = pondF(k.x + cos * look, k.z + sin * look);
  const shore = smooth(0.74, 0.97, f);
  if (shore > 0) {
    const home = wrap(Math.atan2(-k.z * 0.7, -k.x) - k.heading);
    want += (clamp(home * 1.2, -1.4, 1.4) - want) * shore;
    pace *= 1 - 0.45 * shore;
  }
  // Give way to others: turn aside, ease off, and pass above or below.
  let lift = 0;
  let slipX = 0;
  let slipZ = 0;
  for (const o of all) {
    if (o === k) continue;
    const ox = o.x - k.x;
    const oz = o.z - k.z;
    const d = Math.hypot(ox, oz);
    const together = o === friend || o.friend === k.id;
    const near = (len + koiLength(o)) * (together ? 0.3 : 0.62 * k.shy) * settings.space + 0.03;
    if (d >= near) continue;
    const close = 1 - d / near;
    const at = wrap(Math.atan2(oz, ox) - k.heading);
    const ahead = 0.35 + 0.65 * smooth(-0.3, 0.6, Math.cos(at));
    want -= (Math.sign(at) || 1) * 1.5 * close * ahead;
    if (!bite) pace *= 1 - 0.4 * close * smooth(0.2, 0.9, Math.cos(at));
    // A little side-slip keeps two from resting on top of each other.
    const touching = smooth(0.32, 0.1, d / (len + koiLength(o)));
    slipX -= (ox / (d + 0.02)) * touching * 0.035;
    slipZ -= (oz / (d + 0.02)) * touching * 0.035;
    lift += (k.y === o.y ? k.id > o.id : k.y > o.y) ? close * 0.14 : -close * 0.14;
  }

  // Swim around stones and lanterns that stand in the water.
  for (const o of solid) {
    const ox = o.x - k.x;
    const oz = o.z - k.z;
    const d = Math.hypot(ox, oz);
    const wall = o.r + len * 0.13;
    const near = wall + 0.1 + len * 0.42;
    if (d >= near) continue;
    const close = Math.min(1, (near - d) / (near - wall));
    const at = wrap(Math.atan2(oz, ox) - k.heading);
    const ahead = smooth(-0.25, 0.7, Math.cos(at));
    want -= (Math.sign(at) || 1) * 2.4 * close * ahead * (bite || curious ? 0.4 : 1);
    pace *= 1 - 0.55 * close * ahead * (bite ? 0.4 : 1);
    if (d < wall) { // eased out, never jumped, also when a stone is put down on top of it
      const out = Math.min(0.3, 0.06 + (wall - d) * 4);
      slipX -= (d ? ox / d : 1) * out;
      slipZ -= (d ? oz / d : 0) * out;
    }
  }

  // Startled: a quick turn and a burst away, that soon fades into a glide.
  if (k.fright > 0) {
    want += (wrap(k.away - k.heading) * 2 - want) * (1 - shore) * Math.min(1, k.fright * 2);
    pace = Math.max(pace, 1 + 3.6 * k.fright);
    goalY = -0.45;
    k.fright = Math.max(0, k.fright - dt * 0.55);
  }
  const nimble = (0.3 + 0.22 * young + 1.5 * k.fright) * (bite || curious ? 1.4 : 1) * Math.sqrt(settings.swimSpeed);
  k.turn += (clamp(want * 0.4, -nimble, nimble) - k.turn) * Math.min(1, dt * (0.9 + 4 * k.fright));
  k.heading = wrap(k.heading + k.turn * dt * hurry);

  // One or two soft tail beats, then a long glide.
  k.beat -= dt * hurry;
  if (k.beat < 0) k.beat = rng.range(5, 11) * k.temper;
  const push = Math.max(k.fright, smooth(3.4, 2.2, k.beat) * smooth(0, 1, k.beat));
  k.thrust += ((0.12 + 0.6 * push) * Math.min(1.2, 0.3 + pace * 0.7) - k.thrust) * Math.min(1, dt * (1.4 + 5 * k.fright));
  k.speed += (cruise * pace * (0.75 + 0.5 * push + 0.1 * rain) - k.speed) * Math.min(1, dt * (0.55 + 4 * k.fright));
  k.phase += dt * hurry * (1 + 3.4 * k.thrust + 1.1 * young);
  k.amp += (0.11 + 0.5 * k.thrust - k.amp) * Math.min(1, dt * 1.2);
  k.fin += (1 - Math.min(1, k.thrust * 1.3) - k.fin) * Math.min(1, dt);
  k.x += (Math.cos(k.heading) * k.speed + slipX) * dt * hurry;
  k.z += (Math.sin(k.heading) * k.speed + slipZ) * dt * hurry;
  const edge = pondF(k.x, k.z);
  if (edge > 0.93) {
    k.x *= 0.93 / edge;
    k.z *= 0.93 / edge;
  }

  // Now and then one comes up and kisses the surface, unless there is ice on it.
  k.kiss -= dt;
  const deepest = floorY(k.x, k.z) + 0.05 + len * 0.09;
  let y = goalY ?? -0.07 + (deepest + 0.07) * clamp(k.depth + 0.25 * light.night + 0.4 * ice, 0, 1);
  if (k.kiss < 4 && ice < 0.3 && !k.fright) y = -0.035 - len * 0.03;
  if (k.kiss < 0) {
    k.kiss = rng.range(35, 100);
    if ((k.mood === 'nibble' && !bite) || curious) k.kiss = rng.range(24, 50);
    if (ice < 0.3) emit({ type: 'kiss', x: nose.x, z: nose.z, power: (k.mood === 'nibble' || curious ? 0.15 : 0.3) + len * 0.4, koi: k.id });
  }
  y = Math.max(y + lift, deepest);
  k.y += (Math.min(-0.03 - 0.05 * ice, y) - k.y) * Math.min(1, dt * (0.4 + k.fright));
}

// A handful of food, floating in one place for a while.
export function dropFood(food, rng, spot) {
  const p = spot ?? shorePoint(rng.angle(), rng.range(0.1, 0.6));
  const n = rng.int(9, 15);
  for (let i = 0; i < n; i++) {
    const a = rng.angle();
    const d = Math.sqrt(rng.next()) * 0.3;
    food.push({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, y: rng.range(0.3, 0.9), a: rng.angle(), left: rng.range(45, 75), tone: rng.next() });
  }
}

export function moveFood(food, dt, emit) {
  for (const f of food) {
    if (f.y > 0 && (f.y -= dt * 0.7) <= 0) {
      f.y = 0;
      emit({ type: 'touch', x: f.x, z: f.z, power: 0.12 });
    }
    f.left -= dt;
  }
  return food.filter((f) => !f.eaten && f.left > 0);
}
