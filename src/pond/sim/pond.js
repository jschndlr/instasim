// The pond's life: the back end. It only keeps facts (JSON), never draws, and never reads the style.
// It follows the same contract as the "Day 1 of" scenes in src/days/scenes: tick() moves pond time on
// by any number of hours, animate() moves things on screen by dt seconds, rng is the seeded one.
import { makeKoi, koiLength, VARIETIES } from './koi.js';
import { swim, dropFood, moveFood } from './swim.js';
import { liveOn } from './family.js';
import { gather, newLitter } from './litter.js';
import { useHand } from './hand.js';
import { startRocks, obstacles, floatAround, trickle, add, change, saveLayout, loadLayout } from './decor.js';
import { SETTINGS, withDefaults } from './settings.js';
import { createRng } from '../../engine/rng.js';
import { createPlants, growPlants } from './plants.js';
import { lightFacts, seasonOf, smooth } from './light.js';
import { pondF } from './shape.js';
import { rollEvents, updateEvents, startEvent, pondEvents } from './events/index.js';

const FIRST_DAY = 118; // late April, so the first weeks have blossom petals
const LIGHT_SPEED = 2.4; // most hours of daylight shown per on-screen second (a full day takes 10 s)

const mod = (a, n) => ((a % n) + n) % n;
export const dayOfYear = (hours) => mod(FIRST_DAY + hours / 24, 365);

export default {
  id: 'koiPond',
  label: 'Koi pond',
  settings: SETTINGS,

  create(settings, rng) {
    const rocks = startRocks();
    return {
      hours: 9.5,
      koi: [
        makeKoi(rng, { id: 'k1', name: 'Taro', variety: 'sanke', ageDays: 6 * 365, maxLength: 0.92, x: -0.1, z: 0.5 }),
        makeKoi(rng, { id: 'k2', name: 'Kin', variety: 'ogon', ageDays: 850, maxLength: 0.8, x: 0.3, z: -0.8 }),
        makeKoi(rng, { id: 'k3', name: 'Mochi', variety: 'kohaku', ageDays: 75, maxLength: 0.86, x: -0.35, z: -0.2 }),
      ],
      plants: createPlants(rng, rocks),
      rocks,
      decor: [],
      placed: 0, // things added by hand so far
      litter: Array.from({ length: 12 }, () => newLitter(rng, rng.next() < 0.6 ? 'petal' : 'leaf')),
      murk: 0.1, // 0 clear .. 1 green
      seen: {},
      born: 0,
      names: ['Taro', 'Kin', 'Mochi'], // never used twice
    };
  },

  // Rebuilds the on-screen extras that are not saved.
  prepare(state, settings, rng) {
    state.fx = { t: 0, lightHours: state.hours, rain: 0, selected: null, events: [], quietUntil: 0, floaters: [], fireflies: [], food: [], hand: null, nextFood: rng.range(20, 45) };
    settle(state, rng, withDefaults(settings));
    for (let i = 0; i < 16; i++) state.fx.fireflies.push({ x: rng.range(-1.2, 1.2), y: rng.range(0.1, 0.4), z: rng.range(-2.2, 2.2), a: rng.angle(), blink: rng.range(0, 9), glow: 0 });
  },

  tick(state, hours, rng, emit, settings) {
    const set = withDefaults(settings);
    // Steps of at most a day, so a year in one go ends up like a year in small steps.
    let left = hours;
    while (left > 1e-12) {
      const h = Math.min(24, left);
      const days = h / 24;
      const season = seasonOf(dayOfYear(state.hours + hours - left));
      for (const k of state.koi) {
        const before = Math.floor(koiLength(k) * 10);
        k.ageDays += days;
        k.sizeDays += days * set.growth;
        if (Math.floor(koiLength(k) * 10) > before) emit({ type: 'grew', koi: k.id, name: k.name, cm: Math.round(koiLength(k) * 100) });
      }
      growPlants(state.plants, days, season, rng, state.rocks);
      gather(state, days, season, rng, set);
      liveOn(state, days, season, rng, emit, set);
      if (state.fx) rollEvents(state, days * set.visits, rng, emit);
      left -= h;
    }
  },

  animate(state, dt, rng, emit, settings, info = {}) {
    const fx = state.fx;
    const set = withDefaults(settings);
    fx.t += dt;
    // The light follows the clock, but never faster than LIGHT_SPEED: in a fast time-lapse days would
    // otherwise strobe. When time slows down again the light catches up.
    const rate = info.hoursPerSecond ?? 1 / 3600;
    let gap = state.hours - fx.lightHours;
    if (info.lightHours != null) fx.lightHours = info.lightHours; // a reel plans its own light
    else if (rate > LIGHT_SPEED) fx.lightHours += LIGHT_SPEED * dt;
    else {
      if (gap > 24 || gap < 0) gap = mod(gap, 24);
      fx.lightHours = state.hours - gap + Math.min(gap, LIGHT_SPEED * dt);
    }
    updateEvents(state, dt, rng, emit);
    refresh(state, set);
    // Someone feeds them now and then, by day and when there is no ice.
    fx.nextFood -= dt * set.appetite * 2 * fx.light.day * (fx.ice < 0.2 ? 1 : 0);
    if (fx.nextFood < 0) this.feed(state, rng);
    useHand(state, dt, rng, emit);
    fx.food = moveFood(fx.food, dt, emit);
    const solid = obstacles(state);
    floatAround(fx.food, solid);
    floatAround(fx.floaters, solid);
    floatAround(state.litter, solid);
    trickle(state, dt, emit);
    const hurry = 1 + 0.2 * Math.min(1, rate / 3);
    const around = { light: fx.light, rain: fx.rain, ice: fx.ice, food: fx.food, hand: fx.hand, solid, pads: state.plants.pads, settings: set, hurry };
    for (const k of state.koi) swim(k, state.koi, dt, rng, emit, around);
    // Leaves and snow keep up with a fast time-lapse, or a whole autumn would pass before one lands.
    moveFloaters(state, dt, rng, emit, set, 1 + Math.min(6, rate / 100));
    const wake = fx.light.night * (1 - fx.season.winter) * (1 - fx.rain);
    for (const f of fx.fireflies) {
      f.a += rng.range(-1, 1) * dt * 3;
      f.x += Math.cos(f.a) * dt * 0.06;
      f.z += Math.sin(f.a) * dt * 0.06;
      if (Math.abs(f.x) > 1.3 || Math.abs(f.z) > 2.35) f.a = Math.atan2(-f.z, -f.x);
      f.glow = wake * Math.max(0, Math.sin(fx.t * 0.9 + f.blink)) ** 2;
    }
  },

  // An on-demand version of what tick() rolls by chance.
  trigger: startEvent,

  // Where the person's hand is: { tool: 'touch' | 'feed' | 'net' | 'decor', x, z, down }, or null when it is away.
  setHand(state, hand) {
    const old = state.fx.hand;
    if (!hand) {
      if (old?.held) Object.assign(old, { down: false, gone: true }); // let the last step finish first
      else state.fx.hand = null;
    }
    else if (!old || old.tool !== hand.tool || (hand.down && !old.down)) state.fx.hand = { px: hand.x, pz: hand.z, still: 0, trail: 0, grab: null, next: 0, caught: [], count: 0, weed: 0, ...hand, fresh: hand.down, held: hand.down };
    else Object.assign(old, hand, { gone: false });
  },

  // Decorating (see decor.js). Dragging goes through setHand with the 'decor' tool.
  add(state, kind) {
    const ref = add(state, kind);
    if (ref) state.fx.selected = ref;
    return !!ref;
  },
  change(state, how, by) {
    const done = change(state, state.fx.selected, how, by);
    if (done && how === 'remove') state.fx.selected = null;
    return done;
  },
  saveLayout,
  loadLayout,

  feed(state, rng, spot) {
    if (state.fx.ice > 0.4) return false;
    dropFood(state.fx.food, rng, spot);
    state.fx.nextFood = rng.range(70, 150);
    return true;
  },

  // Live through the days up to the next time it is this day of the year.
  skipTo(state, doy, rng, emit, settings) {
    const days = Math.ceil(mod(doy - dayOfYear(state.hours), 365)) || 365;
    const { fx } = state;
    state.fx = null; // no visits on the way
    this.tick(state, days * 24, rng, emit, settings);
    state.fx = fx;
    state.hours += days * 24;
    fx.lightHours += days * 24;
    fx.events = [];
    fx.food = [];
    settle(state, rng, withDefaults(settings));
  },

  describe(e) {
    if (e.type === 'born') return { text: `${e.name} was born to ${e.parents[0]} and ${e.parents[1]}`, important: true };
    if (e.type === 'frozen') return { text: 'The pond is frozen', important: true };
    if (e.type === 'netted') {
      const bits = [e.count && `${e.count} ${e.count === 1 ? 'thing' : 'things'}`, e.weed && 'some duckweed'].filter(Boolean).join(' and ');
      return { text: `You netted ${bits}`, important: true };
    }
    if (e.type === 'touched') return { text: `You touched ${e.name}`, important: true };
    if (e.type === 'passed') return { text: `${e.name} passed away at ${e.years}`, important: true };
    if (e.type === 'grew') return { text: `${e.name} is now ${e.cm} cm` };
    if (e.type === 'visit') return { text: { frog: 'A frog came to visit', turtle: 'A turtle passed through', rain: 'It started to rain' }[e.kind] ?? pondEvents[e.kind].label, important: true };
    if (e.type === 'splash') return { sound: { type: 'pop', freq: 300, gain: 0.3 } };
    return null;
  },
  varieties: VARIETIES,
};

function refresh(state, set) {
  const fx = state.fx;
  const doy = dayOfYear(state.hours);
  fx.season = seasonOf(doy);
  fx.light = lightFacts(fx.lightHours, doy, fx.rain);
  // Some winters are harder than others. The year is counted from summer to summer.
  const winterNo = Math.floor((FIRST_DAY + state.hours / 24 + 165) / 365);
  if (fx.winterNo !== winterNo) {
    fx.winterNo = winterNo;
    fx.cold = createRng(`winter-${winterNo}`).range(0.75, 1.1);
  }
  const deep = fx.season.winter;
  fx.ice = Math.min(1, smooth(0.5, 0.97, deep) * set.ice * fx.cold);
  fx.snow = Math.min(1, smooth(0.35, 0.85, deep) * set.snow * fx.cold); // lying snow
}

// What is in the air and on the water, for this season.
function wantedFloaters({ season }, set) {
  return { snow: 110 * set.snow * smooth(0.35, 0.8, season.winter), leaf: 55 * set.leaves * smooth(0.25, 0.8, season.autumn), petal: 26 * smooth(0.2, 0.7, season.spring) + 7 * season.summer };
}

function settle(state, rng, set) {
  refresh(state, set);
  state.fx.floaters = [];
  for (const [kind, n] of Object.entries(wantedFloaters(state.fx, set))) for (let i = 0; i < Math.round(n); i++) state.fx.floaters.push(newFloater(kind, rng, true));
}

function newFloater(kind, rng, settled) {
  let x, z;
  do {
    x = rng.range(-1.2, 1.2);
    z = rng.range(-2.2, 2.2);
  } while (pondF(x, z) > 0.9);
  const y = kind === 'snow' ? rng.range(settled ? 0 : 0.8, 2.2) : settled && rng.next() < 0.8 ? 0 : rng.range(0.6, 2);
  return { kind, x, z, y, a: rng.angle(), spin: rng.range(-0.5, 0.5), size: rng.range(0.7, 1.25), age: settled ? rng.range(1, 30) : 0, life: rng.range(40, 90), tone: rng.next() };
}

function moveFloaters(state, dt, rng, emit, set, flow) {
  const { fx } = state;
  const want = wantedFloaters(fx, set);
  const have = { snow: 0, leaf: 0, petal: 0 };
  fx.floaters = fx.floaters.filter((f) => {
    f.age += dt * flow;
    const sway = { snow: 0.05, leaf: 0.13, petal: 0.07 }[f.kind];
    if (f.y > 0) {
      f.y -= dt * flow * { snow: 0.24, leaf: 0.17, petal: 0.16 }[f.kind];
      f.x += Math.sin(fx.t * 0.9 + f.tone * 20) * sway * dt;
      f.z += Math.cos(fx.t * 0.7 + f.tone * 30) * sway * dt;
      f.a += f.spin * dt * 2;
      if (f.y <= 0) {
        f.y = 0;
        if (f.kind === 'leaf' && fx.ice < 0.5) emit({ type: 'touch', x: f.x, z: f.z, power: 0.16 });
        if (f.kind === 'snow') f.life = f.age + 2; // melts, or joins the snow on the ice
      }
    } else {
      const loose = 1 - fx.ice; // what lies on ice stays put
      f.x += (Math.sin(fx.t * 0.4 + f.tone * 20) * 0.012 + 0.004) * dt * loose;
      f.z += (Math.cos(fx.t * 0.33 + f.tone * 30) * 0.012 + 0.006) * dt * loose;
      f.a += f.spin * dt * 0.25 * loose;
    }
    if (f.age > f.life || pondF(f.x, f.z) > 0.97) return false;
    have[f.kind]++;
    return true;
  });
  // New ones appear a few at a time, so they do not all fall at once.
  for (const kind in want) if (have[kind] < want[kind] && rng.next() < dt * flow * (kind === 'snow' ? 14 : 1.6)) fx.floaters.push(newFloater(kind, rng, false));
}
