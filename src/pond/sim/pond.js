// The pond's life: the back end. It only keeps facts (JSON), never draws, and never reads the style.
// It follows the same contract as the "Day 1 of" scenes in src/days/scenes: tick() moves pond time on
// by any number of hours, animate() moves things on screen by dt seconds, rng is the seeded one.
import { makeKoi, swim, koiLength, VARIETIES } from './koi.js';
import { createPlants, growPlants } from './plants.js';
import { lightFacts, seasonOf } from './light.js';
import { pondF } from './shape.js';
import { rollEvents, updateEvents, startEvent, pondEvents } from './events/index.js';

const FIRST_DAY = 118; // late April, so the first weeks have blossom petals
const LIGHT_SPEED = 2.4; // most hours of daylight shown per on-screen second (a full day takes 10 s)

const mod = (a, n) => ((a % n) + n) % n;
export const dayOfYear = (hours) => mod(FIRST_DAY + hours / 24, 365);

export default {
  id: 'koiPond',
  label: 'Koi pond',

  create(settings, rng) {
    return {
      hours: 9.5,
      koi: [
        makeKoi(rng, { id: 'k1', name: 'Taro', variety: 'sanke', ageDays: 11 * 365, maxLength: 0.78, x: -0.1, z: 0.5 }),
        makeKoi(rng, { id: 'k2', name: 'Kin', variety: 'ogon', ageDays: 700, maxLength: 0.68, x: 0.3, z: -0.8 }),
        makeKoi(rng, { id: 'k3', name: 'Mochi', variety: 'kohaku', ageDays: 75, maxLength: 0.74, x: -0.35, z: -0.2 }),
      ],
      plants: createPlants(rng),
      seen: {},
    };
  },

  // Rebuilds the on-screen extras that are not saved.
  prepare(state, settings, rng) {
    state.fx = { t: 0, lightHours: state.hours, rain: 0, events: [], quietUntil: 0, floaters: [], fireflies: [] };
    refresh(state);
    for (let i = 0; i < 26; i++) state.fx.floaters.push(newFloater(state, rng, true));
    for (let i = 0; i < 16; i++) state.fx.fireflies.push({ x: rng.range(-1.2, 1.2), y: rng.range(0.1, 0.4), z: rng.range(-2.2, 2.2), a: rng.angle(), blink: rng.range(0, 9), glow: 0 });
  },

  tick(state, hours, rng, emit) {
    // Steps of at most a day, so a year in one go ends up like a year in small steps.
    let left = hours;
    while (left > 1e-12) {
      const h = Math.min(24, left);
      const days = h / 24;
      const season = seasonOf(dayOfYear(state.hours + hours - left));
      for (const k of state.koi) {
        const before = Math.floor(koiLength(k) * 10);
        k.ageDays += days;
        if (Math.floor(koiLength(k) * 10) > before) emit({ type: 'grew', koi: k.id, name: k.name, cm: Math.round(koiLength(k) * 100) });
      }
      growPlants(state.plants, days, season, rng);
      if (state.fx) rollEvents(state, days, rng, emit);
      left -= h;
    }
  },

  animate(state, dt, rng, emit, settings, info = {}) {
    const fx = state.fx;
    fx.t += dt;
    // The light follows the clock, but never faster than LIGHT_SPEED: in a fast time-lapse days would
    // otherwise strobe. When time slows down again the light catches up.
    const rate = info.hoursPerSecond ?? 1 / 3600;
    let gap = state.hours - fx.lightHours;
    if (rate > LIGHT_SPEED) fx.lightHours += LIGHT_SPEED * dt;
    else {
      if (gap > 24 || gap < 0) gap = mod(gap, 24);
      fx.lightHours = state.hours - gap + Math.min(gap, LIGHT_SPEED * dt);
    }
    updateEvents(state, dt, rng, emit);
    refresh(state);
    const hurry = 1 + 0.5 * Math.min(1, rate / 3);
    for (const k of state.koi) swim(k, state.koi, dt, rng, emit, { light: fx.light, rain: fx.rain, hurry });
    moveFloaters(state, dt, rng, hurry);
    const wake = fx.light.night * (1 - fx.season.winter) * (1 - fx.rain);
    for (const f of fx.fireflies) {
      f.a += rng.range(-1, 1) * dt * 3;
      f.x += Math.cos(f.a) * dt * 0.06;
      f.z += Math.sin(f.a) * dt * 0.06;
      if (Math.abs(f.x) > 1.3 || Math.abs(f.z) > 2.35) f.a = Math.atan2(-f.z, -f.x);
      f.glow = wake * Math.max(0, Math.sin(fx.t * 0.9 + f.blink)) ** 2;
    }
  },

  // A bigger, on-demand version of what tick() rolls by chance.
  trigger: startEvent,

  describe(e) {
    if (e.type === 'grew') return { text: `${e.name} is now ${e.cm} cm` };
    if (e.type === 'visit') return { text: { frog: 'A frog came to visit', turtle: 'A turtle passed through', rain: 'It started to rain' }[e.kind] ?? pondEvents[e.kind].label, important: true };
    if (e.type === 'splash') return { sound: { type: 'pop', freq: 300, gain: 0.3 } };
    return null;
  },
  varieties: VARIETIES,
};

function refresh(state) {
  const fx = state.fx;
  const doy = dayOfYear(state.hours);
  fx.season = seasonOf(doy);
  fx.light = lightFacts(fx.lightHours, doy, fx.rain);
}

function newFloater(state, rng, settled) {
  const s = state.fx.season;
  const kind = s.name === 'winter' ? 'snow' : s.name === 'autumn' ? 'leaf' : 'petal';
  let x, z;
  do {
    x = rng.range(-1.2, 1.2);
    z = rng.range(-2.2, 2.2);
  } while (pondF(x, z) > 0.9);
  return { kind, x, z, y: settled ? 0 : rng.range(0.6, 1.8), a: rng.angle(), spin: rng.range(-0.5, 0.5), size: rng.range(0.7, 1.2), age: settled ? rng.range(0, 40) : 0, life: rng.range(30, 70), tone: rng.next() };
}

function moveFloaters(state, dt, rng, hurry) {
  const { fx } = state;
  for (let i = 0; i < fx.floaters.length; i++) {
    const f = fx.floaters[i];
    f.age += dt * hurry;
    const falling = f.y > 0;
    f.y = Math.max(0, f.y - dt * 0.16);
    const drift = falling ? 0.06 : 0.012;
    f.x += Math.sin(fx.t * 0.4 + f.tone * 20) * drift * dt + 0.004 * dt;
    f.z += Math.cos(fx.t * 0.33 + f.tone * 30) * drift * dt + 0.006 * dt;
    f.a += f.spin * dt * (falling ? 2 : 0.25);
    if (f.age > f.life || pondF(f.x, f.z) > 0.97) fx.floaters[i] = newFloater(state, rng, false);
    else if (f.kind === 'snow' && !falling) f.age += dt * 12; // snow melts on the water
  }
}
