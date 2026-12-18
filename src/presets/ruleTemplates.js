// Ready-made rules for the "+ Add rule" menu. They're ordinary rules; edit them freely after adding.
export const ruleTemplates = [
  { label: 'Empty rule', rule: { when: 'bounce', actions: [] } },
  { label: 'Escape → spawn 3 balls', rule: { when: 'escape', actions: [{ type: 'spawnBalls', count: 3 }] } },
  { label: 'Wall hit → grow', rule: { when: 'bounce', actions: [{ type: 'grow', amount: 2 }] } },
  { label: 'Wall hit → speed up', rule: { when: 'bounce', actions: [{ type: 'speed', factor: 1.03 }] } },
  { label: 'Wall hit → change color', rule: { when: 'bounce', actions: [{ type: 'color', degrees: 40 }] } },
  { label: 'Every 4th wall hit → split', rule: { when: 'bounce', every: 4, countPer: 'per ball', actions: [{ type: 'split' }] } },
  { label: 'Escape → gap shrinks', rule: { when: 'escape', actions: [{ type: 'gap', amount: -2 }] } },
  { label: 'Every second → spawn a ball', rule: { when: 'timer', interval: 1, actions: [{ type: 'spawnBalls', count: 1 }] } },
  {
    label: 'Corner → explode + message + slow-mo',
    rule: {
      when: 'corner',
      actions: [
        { type: 'explode', remove: false },
        { type: 'message', text: 'CORNER!' },
        { type: 'slowMotion', speed: 0.25, seconds: 1 },
        { type: 'background', mode: 'flash' },
      ],
    },
  },
  {
    label: 'First corner → that ball wins',
    rule: { when: 'corner', once: true, actions: [{ type: 'declareWinner' }] },
  },
  {
    label: 'Win → explode everyone else + "{winner} WINS!"',
    rule: {
      when: 'win',
      once: true,
      actions: [
        { type: 'explode', target: 'all other balls', particles: 30 },
        { type: 'background', mode: 'flash' },
        { type: 'endScreen', text: '{winner} WINS!', colorFromBall: true, freeze: true, endAfter: 3 },
      ],
    },
  },
  {
    label: 'First corner → end screen',
    rule: { when: 'corner', once: true, actions: [{ type: 'endScreen', text: 'IT HIT THE CORNER!' }] },
  },
  {
    label: '500 balls → end screen',
    rule: { when: 'ballCount', threshold: 500, actions: [{ type: 'endScreen', text: '{balls} BALLS!', subtext: 'in {time} seconds' }] },
  },
  {
    label: 'Touch → bigger ball eats the smaller one',
    rule: {
      when: 'touch',
      conditions: [{ what: 'sizeVsOther', op: 'is bigger' }],
      actions: [{ type: 'grow', amount: 4, maxRadius: 300 }, { type: 'explode', target: 'the other ball', particles: 20 }],
    },
  },
  {
    label: 'Touch → smaller ball shrinks',
    rule: { when: 'touch', conditions: [{ what: 'sizeVsOther', op: 'is smaller' }], actions: [{ type: 'grow', amount: -3, minRadius: 4 }] },
  },
  { label: 'Touch → both take damage (armor blocks)', rule: { when: 'touch', actions: [{ type: 'damage' }] } },
  { label: 'Health runs out → explode', rule: { when: 'ko', actions: [{ type: 'explode', particles: 40 }] } },
  { label: 'Knockout → the attacker heals 20', rule: { when: 'ko', actions: [{ type: 'heal', target: 'the other ball', amount: 20 }] } },
  { label: 'Only one ball left → it wins', rule: { when: 'lastBall', actions: [{ type: 'declareWinner' }] } },
  { label: 'Touch → both explode', rule: { when: 'touch', actions: [{ type: 'explode', particles: 20 }] } },
];
