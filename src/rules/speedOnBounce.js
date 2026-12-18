// Speed up (or slow down) every time a ball hits a wall.
export default {
  id: 'speedOnBounce',
  label: 'Speed up on bounce',
  params: {
    factor: { type: 'number', label: 'Speed multiplier', min: 0.8, max: 1.3, step: 0.01, default: 1.03 },
  },
  create(p) {
    return {
      onBounce(ball) {
        ball.vx *= p.factor;
        ball.vy *= p.factor;
      },
    };
  },
};
