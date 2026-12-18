// Ready-made objects for the "+ Add object" menu. Each comes with a rule that gives it a job.
// The {name} placeholder is replaced with the new object's (unique) name.
export const objectTemplates = [
  {
    label: 'Finish line (first ball across wins)',
    object: { name: 'Finish', shape: 'line', x: 540, y: 300, length: 500, thickness: 14, solid: false, color: '#ffffff' },
    rules: [
      { when: 'object', actions: [{ type: 'declareWinner' }] },
      {
        when: 'win',
        once: true,
        actions: [
          { type: 'explode', target: 'all other balls', particles: 30 },
          { type: 'endScreen', text: '{winner} WINS!', colorFromBall: true, freeze: true, endAfter: 3 },
        ],
      },
    ],
  },
  {
    label: 'Goal circle (first ball in wins)',
    object: { name: 'Goal', shape: 'circle', x: 540, y: 420, radius: 70, solid: false, color: '#ffd23f' },
    rules: [
      { when: 'object', actions: [{ type: 'declareWinner' }] },
      {
        when: 'win',
        once: true,
        actions: [
          { type: 'explode', target: 'that ball', remove: false, particles: 80, power: 1200 },
          { type: 'endScreen', text: '{winner} WINS!', colorFromBall: true, freeze: true, endAfter: 3 },
        ],
      },
    ],
  },
  {
    label: 'Kill line (destroys balls)',
    object: { name: 'Kill line', shape: 'line', x: 540, y: 1500, length: 600, thickness: 12, solid: false, color: '#ff4040' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'explode', remove: true, particles: 25 }] },
  },
  {
    label: 'Duplicator circle',
    object: { name: 'Duplicator', shape: 'circle', x: 540, y: 700, radius: 90, solid: false, color: '#5cff7a' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'duplicate', copies: 1, spread: 30 }] },
  },
  {
    label: 'Speed-up zone',
    object: { name: 'Boost', shape: 'box', x: 540, y: 960, width: 360, height: 160, solid: false, color: '#ffd23f' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'speed', factor: 1.4 }] },
  },
  {
    label: 'Shrink ring',
    object: { name: 'Shrinker', shape: 'circle', x: 540, y: 1200, radius: 120, solid: false, color: '#b06bff' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'grow', amount: -6, minRadius: 4 }] },
  },
  {
    label: 'Heal zone',
    object: { name: 'Heal zone', shape: 'circle', x: 540, y: 960, radius: 90, solid: false, color: '#5cff7a' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'heal', amount: 25 }] },
  },
  {
    label: 'Spikes (damage on touch)',
    object: { name: 'Spikes', shape: 'line', x: 540, y: 1600, length: 500, thickness: 16, solid: true, color: '#ff4040' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'damage', source: 'fixed amount', amount: 15 }] },
  },
  {
    label: 'Power-up (+5 damage)',
    object: { name: 'Power-up', shape: 'circle', x: 540, y: 700, radius: 50, solid: false, color: '#ffd23f' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'changeStat', stat: 'damage', amount: 5 }] },
  },
  {
    label: 'Spinning paddle (solid)',
    object: { name: 'Paddle', shape: 'line', x: 540, y: 960, length: 420, thickness: 18, spin: 90, solid: true, color: '#ffffff' },
    rule: null,
  },
  {
    label: 'Solid bumper (changes color)',
    object: { name: 'Bumper', shape: 'circle', x: 540, y: 1100, radius: 70, solid: true, color: '#3fd0ff' },
    rule: { when: 'object', object: '{name}', actions: [{ type: 'color', degrees: 60 }] },
  },
  {
    label: 'Empty object',
    object: { name: 'Object', shape: 'line' },
    rule: null,
  },
];
