// The events a rule can listen for ("When ..."). Most come from the simulation;
// start / timer / time / ballCount are checked by the rule itself every frame.
export const events = {
  bounce: { label: 'Ball hits a wall' },
  corner: { label: 'Ball hits a corner' },
  escape: { label: 'Ball escapes' },
  touch: { label: 'Balls touch' },
  ringBreak: { label: 'A ring breaks' },
  spawn: { label: 'A ball spawns' },
  start: { label: 'Video starts' },
  timer: { label: 'Every few seconds' },
  time: { label: 'At a set time' },
  ballCount: { label: 'Ball count reaches' },
};

// Sim event types that count as a rule event.
const ALIASES = { hit: 'touch', merge: 'touch', pop: 'touch' };
export const ruleEventOf = (type) => ALIASES[type] ?? type;

// Settings every rule has. showIf hides ones that don't apply to the chosen event.
const ballEvents = ['bounce', 'corner', 'escape', 'touch', 'ringBreak', 'spawn'];
export const triggerParams = {
  interval: { type: 'number', label: 'Every (seconds)', min: 0.1, max: 30, step: 0.1, default: 1, showIf: (r) => r.when === 'timer' },
  at: { type: 'number', label: 'At (seconds)', min: 0, max: 90, step: 0.1, default: 10, showIf: (r) => r.when === 'time' },
  threshold: { type: 'number', label: 'Ball count', min: 1, max: 1500, step: 1, default: 100, showIf: (r) => r.when === 'ballCount' },
  every: { type: 'number', label: 'Only every Nth time', min: 1, max: 50, step: 1, noRandom: true, default: 1, showIf: (r) => ballEvents.includes(r.when) || r.when === 'timer' },
  countPer: { type: 'select', label: 'Count', options: ['overall', 'per ball'], noRandom: true, default: 'overall', showIf: (r) => ballEvents.includes(r.when) && r.every > 1 },
  once: { type: 'bool', label: 'Only the first time', noRandom: true, default: false, showIf: (r) => ballEvents.includes(r.when) || r.when === 'timer' },
};

// For actions that act on a ball.
export const targetParam = {
  type: 'select', label: 'Apply to', options: ['that ball', 'all balls'], noRandom: true, default: 'that ball',
};

export function createTrigger(cfg, sim, actionDefs) {
  const counts = new Map();
  let fired = false;
  let timer = 0;

  function fire(event) {
    if (cfg.once && fired) return;
    fired = true;
    for (const a of cfg.actions ?? []) {
      if (a.enabled === false) continue;
      const def = actionDefs[a.type];
      if (!def) continue;
      if (def.perBall) {
        const targets = a.target === 'all balls' || !event.ball
          ? sim.balls.filter((b) => !b.escaped && !b.dead)
          : [event.ball];
        for (const ball of targets) def.run(a, { sim, ball, event });
      } else {
        def.run(a, { sim, ball: event.ball, event });
      }
    }
  }

  return {
    handle(event) {
      if (ruleEventOf(event.type) !== cfg.when) return;
      const key = cfg.countPer === 'per ball' && event.ball ? event.ball.id : 'all';
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      if (n % Math.max(1, cfg.every) !== 0) return;
      fire(event);
    },
    // Called once per frame with the frame's length in video seconds.
    tick(dt) {
      switch (cfg.when) {
        case 'start':
          if (!fired) fire({ type: 'start' });
          break;
        case 'timer':
          timer += dt;
          while (timer >= cfg.interval - 1e-9) {
            timer -= cfg.interval;
            const n = (counts.get('all') ?? 0) + 1;
            counts.set('all', n);
            if (n % Math.max(1, cfg.every) === 0) fire({ type: 'timer' });
          }
          break;
        case 'time':
          if (!fired && sim.time >= cfg.at) fire({ type: 'time' });
          break;
        case 'ballCount':
          if (!fired && sim.stats.balls >= cfg.threshold) fire({ type: 'ballCount' });
          break;
      }
    },
  };
}
