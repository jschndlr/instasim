import { test } from 'node:test';
import assert from 'node:assert/strict';
import pond from '../src/pond/sim/pond.js';
import { koiLength, patternAmount, spinePoints } from '../src/pond/sim/koi.js';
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
  assert.ok(sizes[1] < 0.45 && sizes[2] < 0.6 && sizes[5] > 0.68, sizes.join());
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
