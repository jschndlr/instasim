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

const play = (state, rng, seconds, emit = nop) => {
  for (let i = 0; i < seconds * 60; i++) pond.animate(state, 1 / 60, rng, emit, {});
};

test('pond hand: a poke sends a koi away, then it calms down', () => {
  const { state, rng } = world('poke');
  play(state, rng, 5);
  const k = state.koi[0];
  k.trust = 0.2;
  const at = { x: k.x, z: k.z };
  const seen = [];
  pond.setHand(state, { tool: 'touch', ...at, down: true });
  play(state, rng, 1.5, (e) => seen.push(e.type));
  assert.ok(seen.includes('touched') && seen.includes('poke'));
  assert.ok(k.speed > 0.15, `darts at ${k.speed}`);
  pond.setHand(state, null);
  play(state, rng, 12);
  assert.ok(k.speed < 0.14 && k.fright === 0, `calm again at ${k.speed}`);
  assert.ok(Math.hypot(k.x - at.x, k.z - at.z) > 0.25);
});

test('pond hand: koi come to a still finger, and feeding builds trust', () => {
  const { state, rng } = world('friend');
  state.fx.nextFood = 1e9;
  for (const k of state.koi) k.trust = 0.7;
  pond.setHand(state, { tool: 'touch', x: 0, z: 0, down: true });
  let nearest = 9;
  for (let i = 0; i < 40; i++) {
    play(state, rng, 1);
    nearest = Math.min(nearest, ...state.koi.map((k) => Math.hypot(k.x, k.z) - koiLength(k) * 0.28));
  }
  assert.ok(nearest < 0.12, `closest ${nearest}`);
  const before = state.koi.map((k) => k.trust);
  pond.setHand(state, { tool: 'feed', x: 0, z: 0, down: true });
  play(state, rng, 3);
  assert.ok(state.fx.food.length > 5); // the koi already there eat some as it lands
  pond.setHand(state, null);
  play(state, rng, 40);
  assert.ok(state.koi.some((k, i) => k.trust > before[i] + 0.01));
});

test('pond hand: the net clears leaves and the water', () => {
  const { state, rng } = world('net');
  pond.skipTo(state, 320, rng, nop, {});
  const had = state.litter.length;
  const murk = state.murk;
  assert.ok(had > 25 && murk > 0.12, `${had} leaves, murk ${murk}`);
  for (let z = -2.2; z <= 2.2; z += 0.15) for (let x = -1.3; x <= 1.3; x += 0.1) {
    pond.setHand(state, { tool: 'net', x, z, down: true });
    play(state, rng, 1 / 60);
  }
  assert.ok(state.litter.length < had / 5, `${state.litter.length} left of ${had}`);
  assert.ok(state.murk < murk * 0.6, `murk ${murk} to ${state.murk}`);
  finite(state);
  // Nothing to scoop or feed through ice.
  pond.skipTo(state, 19, rng, nop, {});
  const seen = [];
  pond.setHand(state, null);
  pond.setHand(state, { tool: 'net', x: 0, z: 0, down: true });
  play(state, rng, 0.1, (e) => seen.push(e.type));
  assert.deepEqual(seen.filter((t) => t === 'frozen'), ['frozen']);
});

test('pond hand: a tap shorter than a frame and one fast stroke both count', () => {
  const { state, rng } = world('quick');
  const seen = [];
  pond.setHand(state, { tool: 'touch', x: 0, z: 0, down: true });
  pond.setHand(state, null);
  play(state, rng, 0.1, (e) => seen.push(e.type));
  assert.equal(seen.filter((t) => t === 'poke').length, 1);
  assert.equal(state.fx.hand, null);
  state.litter = [-1, -0.5, 0, 0.5, 1].map((z) => ({ kind: 'leaf', x: 0, z, a: 0, tone: 0.5, size: 1 }));
  pond.setHand(state, { tool: 'net', x: 0, z: -1.2, down: true });
  play(state, rng, 1 / 60);
  pond.setHand(state, { tool: 'net', x: 0, z: 1.2, down: true });
  pond.setHand(state, { tool: 'net', x: 0, z: 1.2, down: false });
  play(state, rng, 0.1, (e) => seen.push(e.type));
  assert.equal(state.litter.length, 0);
  assert.equal(seen.filter((t) => t === 'netted').length, 1);
});

const drag = (state, rng, from, to, emit = nop) => {
  pond.setHand(state, { tool: 'decor', ...from, down: true });
  play(state, rng, 1 / 60, emit);
  for (let i = 1; i <= 20; i++) {
    pond.setHand(state, { tool: 'decor', x: from.x + ((to.x - from.x) * i) / 20, z: from.z + ((to.z - from.z) * i) / 20, down: true });
    play(state, rng, 1 / 60, emit);
  }
  pond.setHand(state, { tool: 'decor', ...to, down: false });
  play(state, rng, 1 / 30, emit);
};

test('pond decor: stones, pads and decorations can be dragged, changed and removed', () => {
  const { state, rng } = world('drag');
  const seen = [];
  const rock = state.rocks.find((r) => r.r > 0.2);
  drag(state, rng, { x: rock.x, z: rock.z }, { x: 0.1, z: 0.2 }, (e) => seen.push(e.type));
  assert.ok(Math.hypot(rock.x - 0.1, rock.z - 0.2) < 1e-6 && seen.includes('placed'));
  assert.equal(state.fx.selected.id, rock.id);
  const pad = state.plants.pads.find((p) => p.grown > 0.8);
  drag(state, rng, { x: pad.x, z: pad.z }, { x: 5, z: 0 });
  assert.ok(pondF(pad.x, pad.z) < 0.96, 'pads stay in the water');
  for (const kind of ['stone', 'lantern', 'bridge', 'spout', 'lamp']) {
    assert.ok(pond.add(state, kind));
    const size = JSON.stringify(state.fx.selected);
    assert.ok(pond.change(state, 'turn', 1) && pond.change(state, 'size', 1.2), size);
  }
  assert.equal(state.decor.length, 4);
  assert.ok(pond.change(state, 'remove'));
  assert.equal(state.decor.length, 3);
  assert.equal(state.fx.selected, null);
  finite(state);
});

test('pond decor: a drag that fits in one frame still moves the thing that was pressed', () => {
  const { state, rng } = world('flick');
  const rock = state.rocks.find((r) => r.r > 0.2);
  pond.setHand(state, { tool: 'decor', x: rock.x, z: rock.z, down: true });
  pond.setHand(state, { tool: 'decor', x: 0, z: 0, down: true });
  pond.setHand(state, null);
  play(state, rng, 1 / 60);
  assert.ok(Math.hypot(rock.x, rock.z) < 1e-6);
});

test('pond decor: a layout survives a restart, and a broken one does no harm', () => {
  const a = world('one').state;
  pond.add(a, 'lantern');
  a.rocks[3].x = 0.3;
  a.plants.pads[2].moved = true;
  a.plants.pads[2].x *= 0.9; // towards the middle, where a pad may be
  const saved = JSON.parse(JSON.stringify(pond.saveLayout(a)));
  const b = world('one').state;
  assert.ok(pond.loadLayout(b, saved));
  assert.deepEqual(JSON.parse(JSON.stringify(pond.saveLayout(b))), saved);
  for (const bad of [null, 3, {}, { rocks: 1 }]) assert.equal(pond.loadLayout(b, bad), false);
  const { state, rng } = world('odd');
  pond.loadLayout(state, { rocks: [null, { x: 'a' }], decor: [{ kind: 'toString' }, null], pads: [{ i: 99, x: 0, z: 0, rot: 0 }] });
  play(state, rng, 1);
  assert.equal(state.rocks.length + state.decor.length, 0);
});

test('pond decor: koi swim around stones in the water, without jumping', () => {
  const { state, rng } = world('around');
  for (const [x, z] of [[0, 0], [0.45, 0.9], [-0.4, -0.9]]) {
    pond.add(state, 'stone');
    Object.assign(state.rocks.at(-1), { x, z, r: 0.2 });
  }
  let inside = 0;
  let last = state.koi.map((k) => ({ x: k.x, z: k.z }));
  for (let i = 0; i < 60 * 400; i++) {
    pond.animate(state, 1 / 60, rng, nop, {});
    state.koi.forEach((k, j) => {
      assert.ok(Math.hypot(k.x - last[j].x, k.z - last[j].z) < 0.012, 'no jumps');
      last[j] = { x: k.x, z: k.z };
      if (i > 300 && state.rocks.slice(-3).some((r) => Math.hypot(r.x - k.x, r.z - k.z) < r.r)) inside++;
    });
  }
  assert.ok(inside < 60, `${inside} frames inside a stone`);
  assert.ok(state.koi.some((k) => k.speed > 0.01));
});
