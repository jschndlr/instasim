import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenes } from '../src/days/scenes/index.js';
import { Episode, planEpisode } from '../src/days/episode.js';
import { createSeries, effectiveDraft, lockIn, undoLock } from '../src/days/store.js';

const runDay = (s, draft = {}) => {
  Object.assign(s.draft, draft);
  const ep = new Episode(scenes[s.scene], s, planEpisode(s, effectiveDraft(s)));
  const final = ep.runToEnd();
  return { ep, final };
};

const finite = (o) => JSON.stringify(o, (k, v) => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} is not finite`);
  return v;
});

for (const id of Object.keys(scenes)) {
  test(`${id}: a week of daily clips is deterministic and sane`, () => {
    const s = createSeries(id, 'test');
    s.seed = 'fixed';
    const copy = structuredClone(s);
    const startHours = s.state.hours;
    for (let day = 0; day < 7; day++) {
      const a = runDay(s, { daysPassed: day === 0 ? 0 : 1 });
      const b = runDay(copy, { daysPassed: day === 0 ? 0 : 1 });
      assert.equal(JSON.stringify(a.final), JSON.stringify(b.final), 'same seed, same result');
      finite(a.final);
      assert.ok(a.ep.seconds >= 20 && a.ep.seconds <= 40, `clip length ${a.ep.seconds}`);
      lockIn(s, a.final, a.ep.plan);
      lockIn(copy, b.final, b.ep.plan);
    }
    assert.equal(s.day, 7);
    assert.ok(Math.abs(s.state.hours - (startHours + 6 * 24)) < 1e-6, 'time of day stays put');
    assert.ok(undoLock(s));
    assert.equal(s.day, 6);
  });
}

test('miner: the rock is about gone after the target number of days', () => {
  const s = createSeries('miner', 'test');
  s.seed = 'rock';
  s.settings.targetDays = 100;
  const { final } = runDay(s, { daysPassed: 1, simDays: 60, liveSeconds: 5 });
  const half = final.mined / final.total;
  assert.ok(half > 0.35 && half < 0.85, `60% of the time mines ${half}`);
  const s2 = createSeries('miner', 'test');
  s2.seed = 'rock';
  s2.settings.targetDays = 100;
  const { final: done } = runDay(s2, { daysPassed: 1, simDays: 110, liveSeconds: 5 });
  assert.ok(done.cleared, `cleared after 110 of 100 days (${done.mined}/${done.total})`);
  assert.ok(done.found.d > 0, 'found a diamond');
});

test('fish tank: fish breed, die, and the population stays bounded over a year', () => {
  const s = createSeries('fishTank', 'test');
  s.seed = 'tank';
  let maxPop = 0;
  for (let m = 0; m < 12; m++) {
    const { ep, final } = runDay(s, { daysPassed: 1, simDays: 30, liveSeconds: 5 });
    maxPop = Math.max(maxPop, final.fish.length);
    finite(final);
    lockIn(s, final, ep.plan);
  }
  const st = s.state;
  assert.ok(st.stats.born > 10, `born ${st.stats.born}`);
  assert.ok(st.stats.died > 3, `died ${st.stats.died}`);
  assert.ok(st.fish.length > 0, 'tank is not empty');
  assert.ok(maxPop <= 40, `population ${maxPop}`);
  assert.ok(st.stats.maxGen >= 3, `generations ${st.stats.maxGen}`);
  assert.ok(st.plants.length > 3, 'plants spread');
});
