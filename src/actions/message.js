import { hsl } from '../engine/color.js';

// Pop up a line of text. Tokens like {balls} or {time} show the value at that moment.
export default {
  id: 'message',
  label: 'Show message',
  params: {
    text: { type: 'text', label: 'Text', default: 'CORNER!' },
    position: { type: 'select', label: 'Position', options: ['center', 'top', 'bottom'], default: 'center' },
    size: { type: 'number', label: 'Text size', min: 20, max: 260, step: 1, noRandom: true, default: 140 },
    colorFromBall: { type: 'bool', label: 'Use the ball’s color', default: false },
    color: { type: 'color', label: 'Color', default: '#ffffff', showIf: (p) => !p.colorFromBall },
    seconds: { type: 'number', label: 'Show for (s, 0 = stays)', min: 0, max: 30, step: 0.1, default: 1.5 },
    pop: { type: 'bool', label: 'Pop-in animation', default: true },
  },
  run(p, { sim, ball }) {
    const color = p.colorFromBall && ball ? hsl(ball.hue, ball.sat, Math.max(ball.light, 55)) : p.color;
    sim.showMessage({ ...p, color, text: sim.formatText(p.text, ball) });
  },
};
