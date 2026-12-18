// The events a rule can listen for ("When ..."). Most come from the simulation;
// start / timer / time / ballCount are checked by the rule itself every frame.
export const events = {
  bounce: { label: 'Ball hits a wall' },
  corner: { label: 'Ball hits a corner' },
  escape: { label: 'Ball escapes' },
  touch: { label: 'Balls touch' },
  object: { label: 'Ball hits an object' },
  win: { label: 'A ball wins' },
  damage: { label: 'Ball takes damage' },
  ko: { label: 'Ball’s health runs out' },
  lastBall: { label: 'Only one ball left' },
  ringBreak: { label: 'A ring breaks' },
  spawn: { label: 'A ball spawns' },
  start: { label: 'Video starts' },
  timer: { label: 'Every few seconds' },
  time: { label: 'At a set time' },
  ballCount: { label: 'Ball count reaches' },
};

// Settings every rule has. showIf hides ones that don't apply to the chosen event.
const ballEvents = ['bounce', 'corner', 'escape', 'touch', 'object', 'win', 'damage', 'ko', 'ringBreak', 'spawn'];
export const triggerParams = {
  object: { type: 'select', label: 'Which object', options: ['any'], noRandom: true, default: 'any', showIf: (r) => r.when === 'object' },
  interval: { type: 'number', label: 'Every (seconds)', min: 0.1, max: 30, step: 0.1, default: 1, showIf: (r) => r.when === 'timer' },
  at: { type: 'number', label: 'At (seconds)', min: 0, max: 90, step: 0.1, default: 10, showIf: (r) => r.when === 'time' },
  threshold: { type: 'number', label: 'Ball count', min: 1, max: 1500, step: 1, default: 100, showIf: (r) => r.when === 'ballCount' },
  every: { type: 'number', label: 'Only every Nth time', min: 1, max: 50, step: 1, noRandom: true, default: 1, showIf: (r) => ballEvents.includes(r.when) || r.when === 'timer' },
  countPer: { type: 'select', label: 'Count', options: ['overall', 'per ball'], noRandom: true, default: 'overall', showIf: (r) => ballEvents.includes(r.when) && r.every > 1 },
  once: { type: 'bool', label: 'Only the first time', noRandom: true, default: false, showIf: (r) => ballEvents.includes(r.when) || r.when === 'timer' },
};

// For actions that act on a ball.
export const targetParam = {
  type: 'select', label: 'Apply to', options: ['that ball', 'the other ball', 'all other balls', 'all balls'], noRandom: true, default: 'that ball',
};

// "If ..." conditions. A rule runs only when all of its conditions are true.
// For "Balls touch" each of the two balls gets a turn as "the ball", with the other as "the other ball".
const NUM_OPS = ['>', '<', '≥', '≤', '=', '≠'];
const speed = (b) => Math.hypot(b.vx, b.vy);
export const conditionKinds = {
  size: { label: 'Ball size (radius)', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.r },
  sizeVsOther: { label: 'Ball size vs the other ball', ops: ['is bigger', 'is smaller', 'is the same size'], value: null },
  speed: { label: 'Ball speed', ops: NUM_OPS, value: 'number', get: (c) => c.ball && speed(c.ball) },
  bounces: { label: 'Ball’s wall hits', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.bounces },
  corners: { label: 'Ball’s corner hits', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.corners },
  age: { label: 'Ball age (seconds)', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.age },
  name: { label: 'Ball name', ops: ['is', 'is not'], value: 'text', get: (c) => c.ball?.name },
  health: { label: 'Ball health', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.hp },
  healthPct: { label: 'Ball health (%)', ops: NUM_OPS, value: 'number', get: (c) => c.ball && (100 * c.ball.hp) / c.ball.maxHp },
  armor: { label: 'Ball armor', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.armor },
  damage: { label: 'Ball damage', ops: NUM_OPS, value: 'number', get: (c) => c.ball?.damage },
  isWinner: { label: 'Ball is the winner', ops: ['yes', 'no'], value: null },
  hasWinner: { label: 'Someone has won', ops: ['yes', 'no'], value: null },
  ballCount: { label: 'Number of balls', ops: NUM_OPS, value: 'number', get: (c) => c.sim.stats.balls },
  time: { label: 'Video time (seconds)', ops: NUM_OPS, value: 'number', get: (c) => c.sim.time },
  chance: { label: 'Random chance (%)', ops: ['≤'], value: 'number', get: (c) => c.sim.rng.next() * 100 },
};

export const newCondition = () => ({ what: 'size', op: '>', value: 30, text: '' });

function compare(a, op, b) {
  switch (op) {
    case '>': return a > b;
    case '<': return a < b;
    case '≥': return a >= b;
    case '≤': return a <= b;
    case '=': return Math.abs(a - b) < 1e-6;
    case '≠': return Math.abs(a - b) >= 1e-6;
    case 'is': return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
    case 'is not': return String(a).trim().toLowerCase() !== String(b).trim().toLowerCase();
  }
  return false;
}

export function checkCondition(cond, c) {
  const kind = conditionKinds[cond.what];
  if (!kind) return true;
  if (cond.what === 'sizeVsOther') {
    if (!c.ball || !c.other) return false;
    const d = c.ball.r - c.other.r;
    if (cond.op === 'is bigger') return d >= 0.5;
    if (cond.op === 'is smaller') return d <= -0.5;
    return Math.abs(d) < 0.5;
  }
  if (cond.what === 'isWinner') return (!!c.ball && c.sim.winner === c.ball) === (cond.op === 'yes');
  if (cond.what === 'hasWinner') return !!c.sim.winner === (cond.op === 'yes');
  const v = kind.get(c);
  if (v === undefined || v === null) return false;
  return compare(v, cond.op, kind.value === 'text' ? cond.text : cond.value);
}

export function createTrigger(cfg, sim, actionDefs) {
  const counts = new Map();
  let fired = false;
  let timer = 0;

  // Run the actions. `who` lists the {ball, other} pairs that passed the conditions
  // (two for a touch, one for most events, an empty pair when the event has no ball).
  function fire(event, who) {
    if (cfg.once && fired) return;
    fired = true;
    for (const a of cfg.actions ?? []) {
      if (a.enabled === false) continue;
      const def = actionDefs[a.type];
      if (!def) continue;
      if (!def.perBall) {
        def.run(a, { sim, ball: who[0].ball, other: who[0].other, event });
        continue;
      }
      if (a.target === 'all balls' || a.target === 'all other balls' || !who[0].ball) {
        // "all other balls" leaves out the ball(s) the rule is about, e.g. the winner.
        const skip = a.target === 'all other balls' ? new Set(who.map((w) => w.ball)) : new Set();
        for (const ball of sim.balls.filter((b) => !b.escaped && !b.dead && !skip.has(b))) def.run(a, { sim, ball, event });
        continue;
      }
      for (const { ball, other } of who) {
        const target = a.target === 'the other ball' ? other : ball;
        if (target) def.run(a, { sim, ball: target, other: target === ball ? other : ball, event });
      }
    }
  }

  const passes = (pair) => (cfg.conditions ?? []).every((cond) => checkCondition(cond, { sim, ...pair }));

  function attempt(event, pairs) {
    const who = pairs.filter(passes);
    if (!who.length) return;
    if (cfg.once && fired) return;
    fire(event, who);
  }

  return {
    handle(event) {
      if (event.type !== cfg.when) return;
      if (cfg.when === 'object' && cfg.object !== 'any' && event.object !== cfg.object) return;
      const key = cfg.countPer === 'per ball' && event.ball ? event.ball.id : 'all';
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      if (n % Math.max(1, cfg.every) !== 0) return;
      // Touches run once for each ball. Other events with a second ball (like damage, where it's the
      // attacker) run once, with that ball as "the other ball".
      const pairs = event.type === 'touch'
        ? [{ ball: event.ball, other: event.other }, { ball: event.other, other: event.ball }]
        : [{ ball: event.ball, other: event.other ?? null }];
      attempt(event, pairs);
    },
    // Called once per frame with the frame's length in video seconds.
    tick(dt) {
      const none = [{ ball: null, other: null }];
      switch (cfg.when) {
        case 'start':
          if (!fired) attempt({ type: 'start' }, none);
          break;
        case 'timer':
          timer += dt;
          while (timer >= cfg.interval - 1e-9) {
            timer -= cfg.interval;
            const n = (counts.get('all') ?? 0) + 1;
            counts.set('all', n);
            if (n % Math.max(1, cfg.every) === 0) attempt({ type: 'timer' }, none);
          }
          break;
        case 'time':
          if (!fired && sim.time >= cfg.at) attempt({ type: 'time' }, none);
          break;
        case 'ballCount':
          if (!fired && sim.stats.balls >= cfg.threshold) attempt({ type: 'ballCount' }, none);
          break;
      }
    },
  };
}
