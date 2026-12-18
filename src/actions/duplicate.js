// Copy the ball: same size, color and name, heading off at an angle.
export default {
  id: 'duplicate',
  label: 'Duplicate',
  perBall: true,
  params: {
    copies: { type: 'number', label: 'Copies', min: 1, max: 10, step: 1, default: 1 },
    spread: { type: 'number', label: 'Spread (°)', min: 0, max: 180, step: 1, default: 30 },
    size: { type: 'number', label: 'Copy size (%)', min: 20, max: 150, step: 1, default: 100 },
  },
  run(p, { sim, ball }) {
    if (ball.dead || ball.escaped) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    const base = Math.atan2(ball.vy, ball.vx);
    for (let k = 1; k <= p.copies; k++) {
      // Alternate sides: +spread, -spread, +2*spread, ...
      const side = k % 2 ? 1 : -1;
      const a = base + side * Math.ceil(k / 2) * (p.spread * Math.PI) / 180;
      sim.spawnBall({
        x: ball.x, y: ball.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        r: ball.r * (p.size / 100), hue: ball.hue, sat: ball.sat, light: ball.light, name: ball.name,
        stats: { hp: ball.hp, maxHp: ball.maxHp, armor: ball.armor, damage: ball.damage },
      });
    }
  },
};
