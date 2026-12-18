// Grow (or shrink, with a negative amount) every time a ball hits a wall.
export default {
  id: 'sizeOnBounce',
  label: 'Grow on bounce',
  params: {
    amount: { type: 'number', label: 'Size change per bounce', min: -10, max: 20, step: 0.5, default: 2 },
    minRadius: { type: 'number', label: 'Min radius', min: 2, max: 100, step: 1, default: 6 },
    maxRadius: { type: 'number', label: 'Max radius', min: 10, max: 500, step: 1, default: 300 },
  },
  create(p) {
    return {
      onBounce(ball) {
        ball.r = Math.max(p.minRadius, Math.min(p.maxRadius, ball.r + p.amount));
      },
    };
  },
};
