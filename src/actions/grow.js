export default {
  id: 'grow',
  label: 'Grow / shrink',
  perBall: true,
  params: {
    amount: { type: 'number', label: 'Size change', min: -20, max: 40, step: 0.5, default: 2 },
    minRadius: { type: 'number', label: 'Min radius', min: 2, max: 100, step: 1, default: 6 },
    maxRadius: { type: 'number', label: 'Max radius', min: 10, max: 500, step: 1, default: 300 },
  },
  run(p, { ball }) {
    ball.r = Math.max(p.minRadius, Math.min(p.maxRadius, ball.r + p.amount));
  },
};
