import { triggerParams, targetParam, newCondition } from './events.js';
import { objectParams } from './objects.js';

// Settings that every simulation has, grouped into panel sections.
// Boundaries and rules declare their own settings in their files.
export const sections = {
  world: {
    label: 'Physics',
    params: {
      gravity: { type: 'number', label: 'Gravity', min: -2000, max: 3000, step: 10, randomMin: 0, randomMax: 1500, default: 900 },
      restitution: { type: 'number', label: 'Bounciness', min: 0.5, max: 1.1, step: 0.01, randomMin: 0.95, randomMax: 1.02, default: 1 },
      drag: { type: 'number', label: 'Air drag', min: 0, max: 2, step: 0.01, randomMax: 0.2, default: 0 },
      maxSpeed: { type: 'number', label: 'Max speed', min: 200, max: 6000, step: 50, noRandom: true, default: 3000 },
      maxBalls: { type: 'number', label: 'Max balls', min: 1, max: 1500, step: 1, noRandom: true, default: 600 },
      substeps: { type: 'number', label: 'Physics substeps', min: 1, max: 16, step: 1, noRandom: true, default: 6 },
    },
  },
  balls: {
    label: 'Balls',
    params: {
      count: { type: 'number', label: 'Starting balls', min: 1, max: 200, step: 1, randomMax: 4, default: 1, showIf: (b) => !b.racers?.length },
      racers: { type: 'racers', label: 'Racers (named balls)', default: [] },
      health: { type: 'number', label: 'Health', min: 1, max: 1000, step: 1, noRandom: true, default: 100 },
      armor: { type: 'number', label: 'Armor (blocks damage)', min: 0, max: 100, step: 1, noRandom: true, default: 0 },
      damage: { type: 'number', label: 'Damage (when it hits)', min: 0, max: 200, step: 1, noRandom: true, default: 10 },
      radius: { type: 'number', label: 'Radius (half the width)', min: 2, max: 400, step: 1, randomMin: 8, randomMax: 40, default: 22 },
      speed: { type: 'number', label: 'Launch speed', min: 0, max: 3000, step: 10, randomMin: 300, randomMax: 1500, default: 700 },
      spawn: { type: 'select', label: 'Start at', options: ['center', 'random inside'], default: 'center' },
      look: { type: 'select', label: 'Draw balls as', options: ['circle', 'sprite'], noRandom: true, default: 'circle' },
      sprite: { type: 'sprite', label: 'Sprite', default: 'builtin:retroLogo' },
      spriteAspect: { type: 'hidden', default: 184 / 569 },
      spriteTint: { type: 'bool', label: 'Tint sprite with ball color', noRandom: true, default: true },
      colorMode: { type: 'select', label: 'Coloring', options: ['rainbow', 'single'], default: 'rainbow' },
      color: { type: 'color', label: 'Ball color', default: '#ff3d7f' },
      contact: {
        type: 'select', label: 'When balls touch',
        options: ['pass through', 'bounce', 'merge', 'pop both', 'pop smaller'], default: 'pass through',
      },
      contactGrace: { type: 'number', label: 'New-ball grace (s)', min: 0, max: 3, step: 0.1, noRandom: true, default: 0.5 },
      outline: { type: 'number', label: 'Outline width', min: 0, max: 12, step: 1, noRandom: true, default: 0 },
      outlineColor: { type: 'color', label: 'Outline color', noRandom: true, default: '#ffffff' },
    },
  },
  visuals: {
    label: 'Look',
    params: {
      background: { type: 'color', label: 'Background', noRandom: true, default: '#0b0b14' },
      trail: { type: 'number', label: 'Trails', min: 0, max: 0.98, step: 0.01, randomMax: 0.9, default: 0.75 },
      glow: { type: 'number', label: 'Glow', min: 0, max: 60, step: 1, default: 18 },
      title: { type: 'text', label: 'Title text', default: '1 escapes = 3 more' },
      counter: { type: 'text', label: 'Counter text ({balls} {escapes} {bounces} {corners} {time} {leader} {winner})', default: 'Balls: {balls}' },
      textSize: { type: 'number', label: 'Text size', min: 20, max: 140, step: 1, noRandom: true, default: 72 },
      textColor: { type: 'color', label: 'Text color', noRandom: true, default: '#ffffff' },
      showNames: { type: 'bool', label: 'Show ball names', noRandom: true, default: true },
      showHealth: { type: 'bool', label: 'Show health bars', noRandom: true, default: false },
      showDamage: { type: 'bool', label: 'Show damage numbers', noRandom: true, default: true },
      nameSize: { type: 'number', label: 'Name size', min: 16, max: 120, step: 1, noRandom: true, default: 48 },
    },
  },
  audio: {
    label: 'Sound',
    params: {
      bounceSound: { type: 'select', label: 'Bounce sound', options: ['melody', 'custom notes', 'by size', 'random', 'off'], default: 'melody' },
      instrument: { type: 'select', label: 'Instrument', options: ['pluck', 'bell', 'marimba', 'beep'], default: 'bell' },
      scale: { type: 'select', label: 'Scale', options: ['major pentatonic', 'minor pentatonic', 'major', 'minor', 'chromatic'], default: 'major pentatonic' },
      root: { type: 'select', label: 'Key', options: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], default: 'C' },
      notes: { type: 'text', label: 'Custom notes (e.g. E5 D5 C5 D5 E5 E5 E5)', default: 'E5 D5 C5 D5 E5 E5 E5 D5 D5 D5 E5 G5 G5' },
      contactSound: { type: 'select', label: 'Ball-touch sound', options: ['note', 'pop', 'chime', 'off'], default: 'note' },
      escapeSound: { type: 'select', label: 'Escape sound', options: ['chime', 'pop', 'off'], default: 'chime' },
      volume: { type: 'number', label: 'Volume', min: 0, max: 1, step: 0.01, noRandom: true, default: 0.6 },
      maxNotesPerFrame: { type: 'number', label: 'Max notes per frame', min: 1, max: 16, step: 1, noRandom: true, default: 4 },
    },
  },
};

export function defaultsFor(params) {
  return Object.fromEntries(Object.entries(params).map(([k, v]) => [k, v.default]));
}

// Fill in any settings missing from a saved config, so old presets keep working.
// Rules from before events existed were a single fixed "when + do" each. Convert them.
const OLD_RULES = {
  spawnOnEscape: (r) => ({ when: 'escape', actions: [{ type: 'spawnBalls', count: r.count, where: r.where, inheritColor: r.inheritColor }] }),
  sizeOnBounce: (r) => ({ when: 'bounce', actions: [{ type: 'grow', amount: r.amount, minRadius: r.minRadius, maxRadius: r.maxRadius }] }),
  speedOnBounce: (r) => ({ when: 'bounce', actions: [{ type: 'speed', factor: r.factor }] }),
  hueOnBounce: (r) => ({ when: 'bounce', actions: [{ type: 'color', mode: 'shift hue', degrees: r.degrees }] }),
  splitOnBounce: (r) => ({ when: 'bounce', every: r.everyN, countPer: 'per ball', actions: [{ type: 'split', pieces: r.pieces, shrink: r.shrink, minRadius: r.minRadius }] }),
  gapOnEscape: (r) => ({ when: 'escape', actions: [{ type: 'gap', amount: r.amount }] }),
  spawnTimer: (r) => ({ when: 'timer', interval: r.every, actions: [{ type: 'spawnBalls', count: 1, where: r.where }] }),
};

const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export function normalizeRule(rule, actions) {
  let r = rule;
  if (OLD_RULES[r.type]) r = { enabled: r.enabled, ...OLD_RULES[r.type](r) };
  r = strip(r);
  return {
    enabled: true,
    when: 'bounce',
    ...defaultsFor(triggerParams),
    ...r,
    conditions: (r.conditions ?? []).map((c) => ({ ...newCondition(), ...c })),
    actions: (r.actions ?? [])
      .filter((a) => actions[a.type])
      .map((a) => normalizeAction(strip(a), actions)),
  };
}

export function normalizeAction(a, actions) {
  const def = actions[a.type];
  return {
    enabled: true,
    ...(def.perBall ? { target: targetParam.default } : {}),
    ...defaultsFor(def.params),
    ...a,
  };
}

// Fill in any settings missing from a saved config, so old presets keep working.
export function normalizeConfig(cfg, boundaries, actions) {
  const out = {
    name: cfg.name ?? 'Untitled',
    seed: cfg.seed ?? 1,
    duration: cfg.duration ?? 30,
  };
  for (const [key, sec] of Object.entries(sections)) {
    out[key] = { ...defaultsFor(sec.params), ...(cfg[key] ?? {}) };
  }
  // Older configs had a single on/off switch for ball collisions.
  if (cfg.world?.ballCollisions && !cfg.balls?.contact) out.balls.contact = 'bounce';
  delete out.world.ballCollisions;

  const bType = boundaries[cfg.boundary?.type] ? cfg.boundary.type : 'ringGap';
  const bCfg = { ...(cfg.boundary ?? {}) };
  // Older screen boxes were sized by a margin from the screen edge.
  if (bType === 'box' && bCfg.margin !== undefined && bCfg.width === undefined) {
    const th = bCfg.thickness ?? 10;
    bCfg.width = 1080 - 2 * bCfg.margin + th;
    bCfg.height = 1920 - 2 * bCfg.margin + th;
  }
  delete bCfg.margin;
  out.boundary = { type: bType, ...defaultsFor(boundaries[bType].params), ...bCfg, type: bType };
  out.objects = (cfg.objects ?? []).map((o) => ({ enabled: true, ...defaultsFor(objectParams), ...o }));
  out.rules = (cfg.rules ?? []).map((r) => normalizeRule(r, actions));
  return out;
}
