// Power-ups and penalties: add to (or take from) a ball's stats.
export default {
  id: 'changeStat',
  label: 'Change stat',
  perBall: true,
  params: {
    stat: { type: 'select', label: 'Stat', options: ['damage', 'armor', 'max health'], noRandom: true, default: 'damage' },
    amount: { type: 'number', label: 'Add', min: -100, max: 100, step: 1, default: 5 },
  },
  run(p, { ball }) {
    if (p.stat === 'damage') ball.damage = Math.max(0, ball.damage + p.amount);
    else if (p.stat === 'armor') ball.armor = Math.max(0, ball.armor + p.amount);
    else {
      ball.maxHp = Math.max(1, ball.maxHp + p.amount);
      ball.hp = Math.min(ball.maxHp, Math.max(ball.hp, ball.hp + Math.max(0, p.amount)));
    }
  },
};
