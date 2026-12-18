export default {
  id: 'heal',
  label: 'Heal',
  perBall: true,
  params: {
    amount: { type: 'number', label: 'Amount (0 = full)', min: 0, max: 500, step: 1, default: 20 },
  },
  run(p, { sim, ball }) {
    const amount = p.amount > 0 ? Math.min(p.amount, ball.maxHp - ball.hp) : ball.maxHp - ball.hp;
    if (amount > 0) sim.hurt(ball, -amount);
  },
};
