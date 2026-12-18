import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, FPS } from '../src/engine/sim.js';
import { normalizeConfig } from '../src/engine/schema.js';
import { boundaries } from '../src/boundaries/index.js';
import { rules } from '../src/rules/index.js';
import { builtinPresets } from '../src/presets/builtin.js';

const escapePreset = builtinPresets.find((p) => p.name === 'Escape = 3 more');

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
  const a = run(escapePreset, 10).sim;
  const b = run(escapePreset, 10).sim;
  assert.deepEqual(a.stats, b.stats);
  assert.equal(a.balls[0]?.x, b.balls[0]?.x);
});

test('escaping the ring spawns 3 balls', () => {
  const { sim, events } = run(escapePreset, 20);
  const escapes = events.filter((e) => e.type === 'escape').length;
  const spawns = events.filter((e) => e.type === 'spawn').length;
  assert.ok(escapes > 0, 'something escaped');
  assert.equal(spawns, escapes * 3);
  console.log(`  20s: ${escapes} escapes, ${sim.stats.balls} balls in play`);
});

test('closed ring never leaks', () => {
  const { events } = run({ ...escapePreset, boundary: { type: 'ringGap', gapSize: 0, spin: 120 }, balls: { count: 30, speed: 2000 } }, 20);
  assert.equal(events.filter((e) => e.type === 'escape').length, 0);
});

const crowd = (contact) => ({
  seed: 4,
  world: { gravity: 0 },
  balls: { count: 40, radius: 30, speed: 900, spawn: 'random inside', contact, contactGrace: 0 },
  boundary: { type: 'ringGap', gapSize: 0, spin: 0 },
});

test('merge combines balls and keeps their total area', () => {
  const { sim, events } = run(crowd('merge'), 10);
  const merges = events.filter((e) => e.type === 'merge').length;
  assert.ok(merges > 0, 'some balls merged');
  assert.equal(sim.balls.length, 40 - merges);
  const area = sim.balls.reduce((s, b) => s + b.r * b.r, 0);
  assert.ok(Math.abs(area - 40 * 30 * 30) < 1, 'total area is kept');
});

test('pop both removes two balls per contact', () => {
  const { sim, events } = run(crowd('pop both'), 10);
  const pops = events.filter((e) => e.type === 'pop').length;
  assert.ok(pops > 0);
  assert.equal(sim.balls.length, 40 - 2 * pops);
});

test('pass through never touches', () => {
  const { events } = run(crowd('pass through'), 5);
  assert.equal(events.filter((e) => ['hit', 'merge', 'pop'].includes(e.type)).length, 0);
});

test('nested rings break when a big ball gets through the gap', () => {
  const raw = structuredClone(builtinPresets.find((p) => p.name === 'Ring breaker'));
  raw.balls.radius = 22; // bigger than the space between rings
  const { events } = run(raw, 40);
  assert.ok(events.filter((e) => e.type === 'ringBreak').length >= 5);
});
