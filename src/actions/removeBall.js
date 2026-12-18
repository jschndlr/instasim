export default {
  id: 'removeBall',
  label: 'Remove ball',
  perBall: true,
  params: {},
  run(p, { ball }) {
    ball.dead = true;
  },
};
