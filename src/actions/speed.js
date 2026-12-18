export default {
  id: 'speed',
  label: 'Change speed',
  perBall: true,
  params: {
    factor: { type: 'number', label: 'Speed multiplier', min: 0, max: 2, step: 0.01, default: 1.03 },
  },
  run(p, { ball }) {
    ball.vx *= p.factor;
    ball.vy *= p.factor;
  },
};
