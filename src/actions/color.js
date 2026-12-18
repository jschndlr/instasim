export default {
  id: 'color',
  label: 'Change color',
  perBall: true,
  params: {
    mode: { type: 'select', label: 'How', options: ['shift hue', 'random color'], default: 'shift hue' },
    degrees: { type: 'number', label: 'Hue shift (°)', min: -180, max: 180, step: 1, default: 25, showIf: (p) => p.mode === 'shift hue' },
  },
  run(p, { sim, ball }) {
    if (p.mode === 'random color') ball.hue = sim.rng.range(0, 360);
    else ball.hue += p.degrees;
    ball.sat = Math.max(ball.sat, 70);
    ball.light = Math.min(Math.max(ball.light, 45), 70);
  },
};
