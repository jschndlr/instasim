// Shift a ball's color every time it hits a wall.
export default {
  id: 'hueOnBounce',
  label: 'Change color on bounce',
  params: {
    degrees: { type: 'number', label: 'Hue shift (°)', min: -180, max: 180, step: 1, default: 25 },
  },
  create(p) {
    return {
      onBounce(ball) {
        ball.hue += p.degrees;
        ball.sat = Math.max(ball.sat, 70);
      },
    };
  },
};
