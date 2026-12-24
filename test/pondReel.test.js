import { test } from 'node:test';
import assert from 'node:assert/strict';
import pond, { dayOfYear } from '../src/pond/sim/pond.js';
import { pack, unpack } from '../src/pond/sim/save.js';
import { makeReel, planReel, defaultDraft, lightSpan, SEASONS, EVENTS, dayOf } from '../src/pond/reel/reel.js';
import { lightFacts } from '../src/pond/sim/light.js';
import { createRng } from '../src/engine/rng.js';

const world = (days = 0) => {
  const rng = createRng('a');
  const state = pond.create({}, rng);
  pond.prepare(state, {}, rng);
  if (days) {
    pond.tick(state, days * 24, rng, () => {}, {});
    state.hours += days * 24;
  }
  return state;
};
const base = (days) => unpack(pack(world(days)));
const draft = (d) => ({ ...defaultDraft(), liveSeconds: 4, lapseSeconds: 2, ...d });

test('pond save: a saved pond comes back the same and can live on', () => {
  const state = world(900);
  pond.add(state, 'lantern');
  const saved = pack(state);
  assert.equal(saved.fx, undefined);
  const back = unpack(JSON.parse(JSON.stringify(saved)));
  back.decor[0].id = saved.decor[0].id; // things are numbered again
  assert.deepEqual(pack(back), saved);
  const rng = createRng('b');
  pond.prepare(back, {}, rng);
  for (let i = 0; i < 120; i++) pond.animate(back, 1 / 60, rng, () => {}, {});
  assert.ok(JSON.stringify(saved).length < 200000, `a checkpoint is ${JSON.stringify(saved).length} characters`);
});

test('pond save: an older save gains what is new, and other files are refused', () => {
  const old = pack(world());
  for (const k of ['seen', 'placed', 'decor']) delete old[k];
  for (const k of old.koi) delete k.trust;
  const back = unpack(old);
  assert.deepEqual(back.decor, []);
  assert.ok(Number.isFinite(back.koi[0].trust));
  const broken = (change) => {
    const s = pack(world());
    change(s);
    return s;
  };
  for (const bad of [null, {}, { hours: 1 }, { hours: 1, koi: [{}] }, broken((s) => (s.koi[0].x = 'no')), broken((s) => (s.koi[0].variety = 'constructor')), broken((s) => (s.plants.pads = 3)), broken((s) => (s.murk = null))]) {
    assert.throws(() => unpack(bad), /not a koi pond save/);
  }
});

test('pond reel: every run of a reel is the same, and locking in gives a pond to carry on from', () => {
  const b = base();
  const before = JSON.stringify(b);
  for (const [event] of EVENTS) {
    const run = () => makeReel(b, draft({ event }), {}).runToEnd();
    const a = run();
    assert.equal(JSON.stringify(a), JSON.stringify(run()), event);
    assert.equal(dayOf(a.hours), 31);
    unpack(pack(a));
  }
  assert.equal(JSON.stringify(b), before, 'the pond it starts from is left alone');
  const other = makeReel(b, draft({ take: 1 }), {}).runToEnd();
  assert.notEqual(JSON.stringify(other), JSON.stringify(makeReel(b, draft(), {}).runToEnd()));
});

test('pond reel: the plan reaches the season, the time of day and the day number', () => {
  const b = base();
  for (const [season, doy] of Object.entries(SEASONS)) {
    const p = planReel(b, draft({ skip: season }));
    const d = Math.abs(dayOfYear(b.hours + p.simDays * 24) - doy);
    assert.ok(Math.min(d, 365 - d) <= 1.5, season);
  }
  for (const [time, low] of [['sunrise', true], ['sunset', true], ['noon', false]]) {
    const p = planReel(b, draft({ skip: '7', time }));
    const h = b.hours + p.simDays * 24;
    const { sun } = lightFacts(h, dayOfYear(h));
    assert.ok(low ? sun.elev > 0.05 && sun.elev < 0.3 : sun.elev > 0.8, `${time} ${sun.elev}`);
  }
  const p = planReel(b, draft({ skip: '30', day: 100 }));
  assert.deepEqual([p.fromDay, p.day], [70, 100]);
  assert.equal(planReel(b, draft({ skip: '0' })).simDays, 0);
  assert.equal(planReel(b, draft({ skip: '0' })).lapseSeconds, 0);
});

test('pond reel: the event happens in the live part, or the reel says it could not', () => {
  const kinds = (b, event) => {
    const seen = [];
    const reel = makeReel(b, draft({ event, skip: '1' }), {}, { onEvent: (e) => e.type === 'visit' && seen.push([e.kind, reel.inLapse]) });
    let food = 0;
    while (!reel.done) {
      reel.step();
      food = Math.max(food, reel.state.fx.food.length);
    }
    return { seen, food, missed: reel.missed };
  };
  const b = base(60);
  assert.deepEqual(kinds(b, 'rain').seen, [['rain', false]]);
  assert.ok(kinds(b, 'feed').food > 0);
  const none = kinds(b, 'none');
  assert.equal(none.food + none.seen.length, 0);
  assert.equal(kinds(base(266), 'feed').missed, 'feed'); // mid January, frozen
});

test('pond reel: the light ends at the right hour without strobing', () => {
  for (const [hours, seconds] of [[12, 3], [720, 5], [43800, 8], [731.5, 5]]) {
    const span = lightSpan(hours, seconds);
    assert.ok(Math.abs(((hours - span) % 24 + 24) % 24) < 1e-6);
    assert.ok(span <= Math.max(24, seconds * 3) + 1e-9);
  }
});
