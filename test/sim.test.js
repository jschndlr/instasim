import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, FPS } from '../src/engine/sim.js';
import { normalizeConfig } from '../src/engine/schema.js';
import { boundaries } from '../src/boundaries/index.js';
import { actions } from '../src/actions/index.js';
import { builtinPresets } from '../src/presets/builtin.js';

const escapePreset = builtinPresets.find((p) => p.name === 'Escape = 3 more');

const run = (raw, seconds) => {
  const sim = new Sim(normalizeConfig(structuredClone(raw), boundaries, actions), boundaries, actions);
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
  const merges = events.filter((e) => e.type === 'touch' && e.kind === 'merge').length;
  assert.ok(merges > 0, 'some balls merged');
  assert.equal(sim.balls.length, 40 - merges);
  const area = sim.balls.reduce((s, b) => s + b.r * b.r, 0);
  assert.ok(Math.abs(area - 40 * 30 * 30) < 1, 'total area is kept');
});

test('pop both removes two balls per contact', () => {
  const { sim, events } = run(crowd('pop both'), 10);
  const pops = events.filter((e) => e.type === 'touch' && e.kind === 'pop both').length;
  assert.ok(pops > 0);
  assert.equal(sim.balls.length, 40 - 2 * pops);
});

test('pass through: no touch events unless a rule listens for them', () => {
  const { events } = run(crowd('pass through'), 5);
  assert.equal(events.filter((e) => e.type === 'touch').length, 0);
  const listening = { ...crowd('pass through'), rules: [{ when: 'touch', actions: [] }] };
  const { sim, events: ev2 } = run(listening, 5);
  assert.ok(ev2.filter((e) => e.type === 'touch').length > 0);
  assert.equal(sim.balls.length, 40, 'nobody was removed');
});

test('pop smaller: equal balls never pop each other', () => {
  const { sim } = run(crowd('pop smaller'), 10);
  assert.equal(sim.balls.length, 40);
});

test('touch rule with "smaller than the other" shrinks only the smaller ball', () => {
  const cfg = {
    seed: 1,
    world: { gravity: 0 },
    balls: { count: 1, radius: 40, speed: 0 },
    boundary: { type: 'box', width: 1080, height: 1920 },
    rules: [
      { when: 'start', actions: [{ type: 'spawnBalls', count: 1 }] },
      { when: 'touch', conditions: [{ what: 'sizeVsOther', op: 'is smaller' }], actions: [{ type: 'grow', amount: -5, minRadius: 2 }] },
      { when: 'touch', conditions: [{ what: 'sizeVsOther', op: 'is bigger' }], actions: [{ type: 'color', mode: 'shift hue', degrees: 90 }] },
    ],
  };
  const sim = new Sim(normalizeConfig(cfg, boundaries, actions), boundaries, actions);
  // Place two balls on top of each other by hand: a big one and a small one.
  sim.step(1 / FPS);
  const [big, small] = sim.balls;
  big.r = 60; small.r = 20;
  Object.assign(big, { x: 540, y: 960, vx: 0, vy: 0, age: 5 });
  Object.assign(small, { x: 560, y: 960, vx: 0, vy: 0, age: 5 });
  const hue = big.hue;
  sim.step(1 / FPS);
  assert.equal(big.r, 60);
  assert.equal(small.r, 15);
  assert.equal(big.hue, hue + 90);
});

test('nested rings break when a big ball gets through the gap', () => {
  const raw = structuredClone(builtinPresets.find((p) => p.name === 'Ring breaker'));
  raw.balls.radius = 22; // bigger than the space between rings
  const { events } = run(raw, 40);
  assert.ok(events.filter((e) => e.type === 'ringBreak').length >= 5);
});

const norm = (raw) => normalizeConfig(structuredClone(raw), boundaries, actions);

test('old-style rules and box margins are converted', () => {
  const cfg = norm({
    boundary: { type: 'box', margin: 60, thickness: 10 },
    rules: [
      { type: 'spawnOnEscape', count: 2, where: 'center' },
      { type: 'splitOnBounce', everyN: 3, pieces: 2, shrink: 70, minRadius: 5 },
      { type: 'spawnTimer', every: 2, where: 'center' },
    ],
  });
  assert.equal(cfg.boundary.width, 970);
  assert.equal(cfg.boundary.height, 1810);
  assert.equal(cfg.rules[0].when, 'escape');
  assert.equal(cfg.rules[0].actions[0].type, 'spawnBalls');
  assert.equal(cfg.rules[0].actions[0].count, 2);
  assert.equal(cfg.rules[1].every, 3);
  assert.equal(cfg.rules[1].countPer, 'per ball');
  assert.equal(cfg.rules[2].when, 'timer');
  assert.equal(cfg.rules[2].interval, 2);
});

test('corner hit preset ends the video a few seconds after the first corner', () => {
  const preset = builtinPresets.find((p) => p.name === 'Corner hit');
  const { sim, events } = run(preset, 30);
  const corner = events.find((e) => e.type === 'corner');
  assert.ok(corner, 'it hit a corner');
  assert.ok(sim.endScreen, 'end screen is showing');
  assert.ok(Math.abs(sim.endTime - (corner.time + 3)) < 0.05);
  assert.ok(sim.ended);
});

test('"every Nth time" counts per rule', () => {
  const cfg = {
    seed: 3,
    world: { gravity: 0 },
    balls: { count: 1, radius: 20, speed: 800 },
    boundary: { type: 'box', width: 600, height: 600 },
    rules: [{ when: 'bounce', every: 3, actions: [{ type: 'playSound', sound: 'pop' }] }],
  };
  const { events } = run(cfg, 10);
  const bounces = events.filter((e) => e.type === 'bounce').length;
  const sounds = events.filter((e) => e.type === 'sound').length;
  assert.equal(sounds, Math.floor(bounces / 3));
});

test('timer, time and ball-count events fire', () => {
  const cfg = {
    seed: 3,
    world: { gravity: 0 },
    balls: { count: 1, speed: 500 },
    boundary: { type: 'ringGap', gapSize: 0 },
    rules: [
      { when: 'timer', interval: 0.5, actions: [{ type: 'spawnBalls', count: 1 }] },
      { when: 'time', at: 2, actions: [{ type: 'setText', which: 'title', text: 'two' }] },
      { when: 'ballCount', threshold: 5, actions: [{ type: 'message', text: 'five', seconds: 0 }] },
    ],
  };
  const { sim } = run(cfg, 3);
  assert.equal(sim.stats.balls, 7); // 1 + one every half second for 3s
  assert.equal(sim.titleText, 'two');
  assert.equal(sim.messages[0].text, 'five');
});

test('explode removes the ball and leaves particles', () => {
  const cfg = {
    seed: 3,
    world: { gravity: 0 },
    balls: { count: 1, speed: 800 },
    boundary: { type: 'box', width: 800, height: 800 },
    rules: [{ when: 'bounce', once: true, actions: [{ type: 'explode', particles: 30, life: 5 }] }],
  };
  const { sim } = run(cfg, 2);
  assert.equal(sim.balls.length, 0);
  assert.equal(sim.particles.length, 30);
});

test('box size and position are respected', () => {
  const cfg = {
    seed: 9,
    world: { gravity: 0 },
    balls: { count: 20, radius: 10, speed: 1500, spawn: 'random inside' },
    boundary: { type: 'box', width: 400, height: 300, offsetX: 200, offsetY: -400, thickness: 10 },
  };
  const { sim } = run(cfg, 5);
  for (const b of sim.balls) {
    assert.ok(b.x - b.r >= 540 + 200 - 200 + 10 - 0.01 && b.x + b.r <= 540 + 200 + 200 - 10 + 0.01, `x ${b.x}`);
    assert.ok(b.y - b.r >= 960 - 400 - 150 + 10 - 0.01 && b.y + b.r <= 960 - 400 + 150 - 10 + 0.01, `y ${b.y}`);
  }
});

test('corner race: racers are named and the first corner names the winner', () => {
  const preset = builtinPresets.find((p) => p.name === 'Corner race');
  const { sim, events } = run(preset, 45);
  assert.deepEqual(sim.balls.map((b) => b.name), ['Pink', 'Blue', 'Yellow', 'Green']);
  const first = events.find((e) => e.type === 'corner');
  assert.ok(first, 'someone hit a corner');
  assert.equal(sim.endScreen.text, `${first.ball.name} WINS!`);
  assert.ok(sim.ended);
});

test('conditions: rule only runs when all are true', () => {
  const cfg = {
    seed: 3,
    world: { gravity: 0 },
    balls: { count: 1, speed: 800 },
    boundary: { type: 'box', width: 600, height: 600 },
    rules: [{ when: 'bounce', conditions: [{ what: 'bounces', op: '>', value: 4 }, { what: 'time', op: '<', value: 100 }], actions: [{ type: 'playSound', sound: 'pop' }] }],
  };
  const { events } = run(cfg, 10);
  const bounces = events.filter((e) => e.type === 'bounce').length;
  assert.equal(events.filter((e) => e.type === 'sound').length, bounces - 4);
});

test('objects: a kill line removes balls, a duplicator circle copies them once per pass', () => {
  const kill = {
    seed: 2,
    world: { gravity: 900 },
    balls: { count: 10, radius: 15, speed: 600, spawn: 'random inside' },
    boundary: { type: 'box', width: 1080, height: 1920 },
    objects: [{ name: 'Lava', shape: 'line', x: 540, y: 1700, length: 1080, solid: false }],
    rules: [{ when: 'object', object: 'Lava', actions: [{ type: 'explode' }] }],
  };
  const { sim } = run(kill, 10);
  assert.equal(sim.balls.length, 0, 'everything fell into the lava');

  const dup = {
    seed: 2,
    world: { gravity: 0 },
    balls: { count: 1, radius: 15, speed: 700 },
    boundary: { type: 'box', width: 1080, height: 1920 },
    objects: [{ name: 'Copier', shape: 'circle', x: 540, y: 960, radius: 60, solid: false }],
    rules: [{ when: 'object', object: 'Copier', actions: [{ type: 'duplicate', copies: 1 }] }],
  };
  const { sim: s2, events } = run(dup, 1);
  // The ball starts inside the circle, so it only copies on later passes, and copies don't chain.
  const hits = events.filter((e) => e.type === 'object').length;
  assert.equal(s2.balls.length, 1 + hits);
  assert.ok(s2.balls.length < 20);
});

test('solid objects bounce balls', () => {
  const cfg = {
    seed: 2,
    world: { gravity: 1500 },
    balls: { count: 5, radius: 15, speed: 300 },
    boundary: { type: 'box', width: 1080, height: 1920 },
    objects: [{ name: 'Floor', shape: 'box', x: 540, y: 1300, width: 1080, height: 40, solid: true }],
  };
  const { sim } = run(cfg, 6);
  for (const b of sim.balls) assert.ok(b.y < 1300, `ball stayed above the floor (y=${b.y})`);
});

test('race to the goal: first ball in is the {winner}, the others explode', () => {
  const preset = builtinPresets.find((p) => p.name === 'Race to the goal');
  const { sim, events } = run(preset, 45);
  const wins = events.filter((e) => e.type === 'win');
  assert.equal(wins.length, 1, 'only one winner');
  assert.equal(sim.winner, wins[0].ball);
  assert.equal(sim.endScreen.text, `${wins[0].ball.name} WINS!`);
  assert.deepEqual(sim.balls.map((b) => b.name), [wins[0].ball.name], 'only the winner is left');
  assert.equal(sim.formatText('{winner}'), wins[0].ball.name);
});

test('winner conditions and "only the first winner counts"', () => {
  const cfg = {
    seed: 3,
    world: { gravity: 0 },
    balls: { count: 3, speed: 800, spawn: 'random inside' },
    boundary: { type: 'box', width: 800, height: 800 },
    rules: [
      { when: 'bounce', actions: [{ type: 'declareWinner' }] },
      { when: 'bounce', conditions: [{ what: 'isWinner', op: 'yes' }], actions: [{ type: 'playSound', sound: 'pop' }] },
    ],
  };
  const { sim, events } = run(cfg, 5);
  assert.equal(events.filter((e) => e.type === 'win').length, 1);
  const winnerBounces = events.filter((e) => e.type === 'bounce' && e.ball === sim.winner).length;
  assert.equal(events.filter((e) => e.type === 'sound').length, winnerBounces);
});

test('battle royale: damage uses the attacker’s damage minus armor, last ball standing wins', () => {
  const preset = builtinPresets.find((p) => p.name === 'Battle royale');
  const { sim, events } = run(preset, 45);
  const dmg = events.filter((e) => e.type === 'damage');
  assert.ok(dmg.length > 0);
  for (const e of dmg.slice(0, 20)) assert.equal(e.amount, Math.max(0, e.other.damage - e.ball.armor));
  const kos = events.filter((e) => e.type === 'ko');
  assert.equal(kos.length, 4);
  const win = events.find((e) => e.type === 'win');
  assert.ok(win, 'someone won');
  assert.equal(sim.endScreen.text, `${win.ball.name} WINS!`);
  assert.equal(sim.balls.length, 1);
});

test('racers can override size, speed and stats', () => {
  const cfg = {
    seed: 1,
    world: { gravity: 0 },
    balls: { radius: 20, speed: 500, health: 100, armor: 0, damage: 10, racers: [{ name: 'A', color: '#ff0000', radius: 50, speed: 1000, health: 300, armor: 5, damage: 40 }, { name: 'B', color: '#00ff00' }] },
    boundary: { type: 'box', width: 1080, height: 1920 },
  };
  const sim = new Sim(normalizeConfig(cfg, boundaries, actions), boundaries, actions);
  const [a, b] = sim.balls;
  assert.deepEqual([a.r, a.hp, a.maxHp, a.armor, a.damage], [50, 300, 300, 5, 40]);
  assert.deepEqual([b.r, b.hp, b.armor, b.damage], [20, 100, 0, 10]);
  assert.ok(Math.hypot(a.vx, a.vy) > 800 && Math.hypot(b.vx, b.vy) < 600);
});

test('heal never goes above max health', () => {
  const cfg = {
    seed: 1, world: { gravity: 0 }, balls: { count: 1, speed: 800, health: 50 },
    boundary: { type: 'box', width: 600, height: 600 },
    rules: [
      { when: 'bounce', every: 2, actions: [{ type: 'damage', source: 'fixed amount', amount: 7 }] },
      { when: 'bounce', every: 3, actions: [{ type: 'heal', amount: 20 }] },
    ],
  };
  const { sim } = run(cfg, 10);
  assert.ok(sim.balls[0].hp <= 50 && sim.balls[0].hp > 0);
});
