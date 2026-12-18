import { hsl } from '../engine/color.js';

// Freeze (optionally), dim the scene and show a big message. The video can end a few seconds later.
export default {
  id: 'endScreen',
  label: 'End screen',
  params: {
    text: { type: 'text', label: 'Text', default: 'IT HIT THE CORNER!' },
    subtext: { type: 'text', label: 'Small text', default: 'Follow for more' },
    size: { type: 'number', label: 'Text size', min: 40, max: 260, step: 1, noRandom: true, default: 120 },
    colorFromBall: { type: 'bool', label: 'Use the ball’s color', default: false },
    color: { type: 'color', label: 'Color', default: '#ffffff', showIf: (p) => !p.colorFromBall },
    dim: { type: 'number', label: 'Dim background', min: 0, max: 1, step: 0.05, default: 0.6 },
    freeze: { type: 'bool', label: 'Freeze the action', default: true },
    endAfter: { type: 'number', label: 'End video after (s, 0 = full length)', min: 0, max: 15, step: 0.5, default: 3 },
  },
  run(p, { sim, ball }) {
    if (sim.endScreen) return;
    // Numbers like {time} are captured at the moment it happened.
    const color = p.colorFromBall && ball ? hsl(ball.hue, ball.sat, Math.max(ball.light, 55)) : p.color;
    sim.endScreen = { ...p, color, text: sim.formatText(p.text, ball), subtext: sim.formatText(p.subtext, ball), at: sim.time };
    if (p.freeze) sim.frozen = true;
    if (p.endAfter > 0) sim.endTime = sim.time + p.endAfter;
  },
};
