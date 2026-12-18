// Take health away from a ball. Armor is subtracted from each hit (it can block a hit completely).
export default {
  id: 'damage',
  label: 'Damage',
  perBall: true,
  params: {
    source: { type: 'select', label: 'How much', options: ['the other ball’s damage', 'fixed amount'], noRandom: true, default: 'the other ball’s damage' },
    amount: { type: 'number', label: 'Amount', min: 0, max: 500, step: 1, default: 10, showIf: (p) => p.source === 'fixed amount' },
    multiplier: { type: 'number', label: 'Multiplier', min: 0, max: 10, step: 0.1, default: 1 },
    useArmor: { type: 'bool', label: 'Armor blocks it', noRandom: true, default: true },
  },
  run(p, { sim, ball, other }) {
    let amount = p.source === 'fixed amount' || !other ? p.amount : other.damage;
    amount *= p.multiplier;
    if (p.useArmor) amount = Math.max(0, amount - ball.armor);
    if (amount > 0) sim.hurt(ball, amount, other);
  },
};
