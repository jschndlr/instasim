import { test } from 'node:test';
import assert from 'node:assert/strict';
import pond from '../src/pond/sim/pond.js';
import { koiLength, patternAmount, spinePoints } from '../src/pond/sim/koi.js';
import { withDefaults } from '../src/pond/sim/settings.js';
import { pondF } from '../src/pond/sim/shape.js';
import { lightFacts } from '../src/pond/sim/light.js';
import { pondEvents } from '../src/pond/sim/events/index.js';
import { Episode, planEpisode } from '../src/days/episode.js';
import { createRng } from '../src/engine/rng.js';

const world = (seed = 'a') => {
  const rng = createRng(seed);
  const state = pond.create({}, rng);
  pond.prepare(state, {}, rng);
  return { rng, state };
};
const nop = () => {};
const finite = (o) => JSON.stringify(o, (k, v) => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} is not finite`);
  return v;
});

test('pond: works in a daily clip and is deterministic', () => {
  const series = { seed: 's', day: 1, settings: {}, state: pond.create({}, createRng('w')) };
  const run = () => new Episode(pond, series, planEpisode(series, { daysPassed: 7, liveSeconds: 5 })).runToEnd();
  const a = run();
  assert.equal(JSON.stringify(a), JSON.stringify(run()));
  assert.equal(a.hours, series.state.hours + 168);
  finite(a);
});

test('pond: babies grow slowly into large, patterned koi', () => {
  const { state, rng } = world();
  const baby = state.koi[2];
  const sizes = [koiLength(baby)];
  assert.ok(sizes[0] < 0.16 && patternAmount(baby) < 0.01, 'starts small and plain');
  for (let y = 0; y < 5; y++) {
    pond.tick(state, 365 * 24, rng, nop);
    state.hours += 365 * 24;
    sizes.push(koiLength(baby));
  }
  assert.ok(sizes[1] < 0.4 && sizes[2] < 0.55 && sizes[5] > 0.55, sizes.join());
  const at5 = sizes[5];
  for (let y = 0; y < 10; y++) pond.tick(state, 365 * 24, rng, nop, { births: 0 });
  assert.ok(koiLength(baby) > at5 + 0.08, 'still growing after five years');
  assert.equal(patternAmount(baby), 1);
  assert.ok(state.koi.every((k) => k.lifespanDays > 30 * 365));
  assert.ok(state.plants.pads.length > 17, 'pads spread');
});

test('pond: koi swim smoothly and stay in the water', () => {
  const { state, rng } = world('swim');
  let last = state.koi.map((k) => ({ x: k.x, z: k.z }));
  for (let i = 0; i < 60 * 180; i++) {
    pond.animate(state, 1 / 60, rng, nop, {}, { hoursPerSecond: 1 });
    state.koi.forEach((k, j) => {
      assert.ok(pondF(k.x, k.z) < 0.94 && k.y < 0);
      assert.ok(Math.hypot(k.x - last[j].x, k.z - last[j].z) < 0.012, 'no jumps');
      last[j] = { x: k.x, z: k.z };
    });
  }
  assert.equal(spinePoints(state.koi[0]).length, 24);
  finite(state);
});

test('pond: every rare event starts, runs and ends', () => {
  for (const id of Object.keys(pondEvents)) {
    const { state, rng } = world(id);
    const seen = [];
    assert.ok(pond.trigger(state, id, rng, (e) => seen.push(e)));
    let frames = 0;
    while (state.fx.events.length && frames++ < 60 * 120) {
      pond.animate(state, 1 / 60, rng, nop, {});
      finite(state.fx.events);
    }
    assert.equal(state.fx.events.length, 0, `${id} ends`);
    assert.equal(state.seen[id], 1);
  }
});

test('pond: rare events are rare', () => {
  const { state, rng } = world('rare');
  let visits = 0;
  for (let d = 0; d < 365; d++) {
    pond.tick(state, 24, rng, (e) => (visits += e.type === 'visit'));
    state.hours += 24;
    state.fx.events = [];
    state.fx.quietUntil = 0;
  }
  assert.ok(visits > 30 && visits < 160, `${visits} a year`);
});

test('pond: the sun and moon take turns, and light never jumps', () => {
  assert.ok(lightFacts(12, 118).day > 0.99);
  assert.ok(lightFacts(24, 118).night > 0.99 && lightFacts(24, 118).moonPower > 0.5);
  let prev = lightFacts(0, 118);
  for (let h = 0.02; h < 48; h += 0.02) {
    const l = lightFacts(h, 118);
    assert.ok(Math.abs(l.power - prev.power) < 0.05 && Math.abs(l.day - prev.day) < 0.05, `at ${h}`);
    prev = l;
  }
});

test('pond: calm swimming, with every mood and shared time', () => {
  const { state, rng } = world('moods');
  const moods = {};
  let top = 0;
  let spin = 0;
  let close = 0;
  for (let i = 0; i < 60 * 600; i++) {
    pond.animate(state, 1 / 60, rng, nop, {});
    for (const k of state.koi) {
      moods[k.mood] = (moods[k.mood] ?? 0) + 1;
      top = Math.max(top, k.speed);
      spin = Math.max(spin, Math.abs(k.turn));
    }
    const [a, b] = state.koi;
    if (Math.hypot(a.x - b.x, a.z - b.z) < 0.12) close++;
  }
  assert.ok(top < 0.17, `top speed ${top}`);
  assert.ok(spin < 0.8, `sharpest turn ${spin}`);
  for (const m of ['drift', 'hover', 'follow', 'nibble']) assert.ok(moods[m] > 60 * 20, `${m} ${moods[m]}`);
  assert.ok(close < 60 * 20, `on top of each other for ${close / 60} s of 600`);
  console.log(`  top speed ${top.toFixed(3)} m/s, sharpest turn ${spin.toFixed(2)} rad/s, overlapping ${(close / 60).toFixed(0)} s of 600`, moods);
});

test('pond: koi find food that is dropped for them', () => {
  const { state, rng } = world('food');
  pond.feed(state, rng);
  let kisses = 0;
  const n = state.fx.food.length;
  state.fx.nextFood = 1e9;
  for (let i = 0; i < 60 * 80; i++) pond.animate(state, 1 / 60, rng, (e) => (kisses += e.type === 'kiss'), {});
  assert.ok(kisses >= n / 2, `${kisses} bites of ${n}`);
  assert.equal(state.fx.food.length, 0);
});

test('pond: babies are born, the pond never overfills or empties, and life goes on for a century', () => {
  const { state, rng } = world('family');
  const set = withDefaults({});
  const seen = { born: 0, passed: 0 };
  for (let m = 0; m < 1200; m++) {
    pond.tick(state, 730, rng, (e) => (seen[e.type] !== undefined && seen[e.type]++), {});
    state.hours += 730;
    assert.ok(state.koi.length >= 3 && state.koi.length <= set.maxKoi, `${state.koi.length} koi`);
    if (m === 60) assert.ok(seen.born >= 2, `${seen.born} born in 5 years`);
  }
  assert.ok(seen.passed > 3 && seen.born > 8, JSON.stringify(seen));
  assert.equal(new Set(state.koi.map((k) => k.name)).size, state.koi.length, 'names are unique');
  finite(state);
});

test('pond: it freezes in winter, leaves fall in autumn, and nobody eats through the ice', () => {
  const { state, rng } = world('winter');
  assert.equal(state.fx.ice, 0);
  pond.skipTo(state, 293, rng, nop, {});
  assert.ok(state.fx.floaters.filter((f) => f.kind === 'leaf').length > 30 && state.fx.ice === 0);
  pond.skipTo(state, 19, rng, nop, {});
  assert.ok(state.fx.ice > 0.6 && state.fx.snow > 0.7 && state.fx.floaters.some((f) => f.kind === 'snow'));
  assert.equal(pond.feed(state, rng), false);
  assert.equal(pond.trigger(state, 'frog', rng, nop), false);
  let kisses = 0;
  for (let i = 0; i < 60 * 120; i++) pond.animate(state, 1 / 60, rng, (e) => (kisses += e.type === 'kiss'), {});
  assert.equal(kisses, 0);
  let ice = state.fx.ice;
  for (let d = 0; d < 330 * 4; d++) {
    state.hours += 6;
    pond.animate(state, 1 / 60, rng, nop, {}, { hoursPerSecond: 360 });
    assert.ok(Math.abs(state.fx.ice - ice) < 0.05, 'ice never jumps');
    ice = state.fx.ice;
  }
});
