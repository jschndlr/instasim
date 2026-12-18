import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, FPS } from '../src/engine/sim.js';
import { normalizeConfig } from '../src/engine/schema.js';
import { boundaries } from '../src/boundaries/index.js';
import { rules } from '../src/rules/index.js';
import { builtinPresets } from '../src/presets/builtin.js';

const run = (raw, seconds) => {
  const sim = new Sim(normalizeConfig(structuredClone(raw), boundaries, rules), boundaries, rules);
  const events = [];
  for (let i = 0; i < seconds * FPS; i++) {
    sim.step(1 / FPS);
    events.push(...sim.drainEvents());
  }
  return { sim, events };
};

for (const preset of builtinPresets) {
  test(`preset "${preset.name}" runs and stays sane`, () => {
    const { sim, events } = run(preset, 15);
    assert.ok(events.some((e) => e.type === 'bounce'), 'expected some bounces');
    for (const b of sim.balls) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'ball position is finite');
      if (!b.escaped && preset.boundary.type !== 'nestedRings') {
        const c = sim.boundary.center;
        assert.ok(Math.hypot(b.x - c.x, b.y - c.y) < 1300, 'contained balls stay near the boundary');
      }
    }
  });
}

test('same seed gives the same result', () => {
  const a = run(builtinPresets[0], 10).sim;
  const b = run(builtinPresets[0], 10).sim;
  assert.deepEqual(a.stats, b.stats);
  assert.equal(a.balls[0]?.x, b.balls[0]?.x);
});

test('escaping the ring spawns 3 balls', () => {
  const { sim, events } = run(builtinPresets[0], 20);
  const escapes = events.filter((e) => e.type === 'escape').length;
  const spawns = events.filter((e) => e.type === 'spawn').length;
  assert.ok(escapes > 0, 'something escaped');
  assert.equal(spawns, escapes * 3);
  console.log(`  20s: ${escapes} escapes, ${sim.stats.balls} balls in play`);
});

test('closed ring never leaks', () => {
  const { events } = run({ ...builtinPresets[0], boundary: { type: 'ringGap', gapSize: 0, spin: 120 }, balls: { count: 30, speed: 2000 } }, 20);
  assert.equal(events.filter((e) => e.type === 'escape').length, 0);
});
