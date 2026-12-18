export default {
  id: 'split',
  label: 'Split',
  perBall: true,
  params: {
    pieces: { type: 'number', label: 'Pieces', min: 2, max: 6, step: 1, default: 2 },
    shrink: { type: 'number', label: 'Piece size (%)', min: 30, max: 100, step: 1, default: 75 },
    minRadius: { type: 'number', label: 'Stop below radius', min: 2, max: 60, step: 1, default: 8 },
  },
  run(p, { sim, ball }) {
    const r = ball.r * (p.shrink / 100);
    if (ball.escaped || r < p.minRadius) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    const base = Math.atan2(ball.vy, ball.vx);
    // Fan the pieces out evenly around the ball's direction (the ball itself becomes piece 0).
    const spread = 0.9;
    const angleOf = (k) => base + (k - (p.pieces - 1) / 2) * spread;
    ball.r = r;
    ball.vx = Math.cos(angleOf(0)) * speed;
    ball.vy = Math.sin(angleOf(0)) * speed;
    for (let k = 1; k < p.pieces; k++) {
      const a = angleOf(k);
      sim.spawnBall({ x: ball.x, y: ball.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, hue: ball.hue + (ball.name ? 0 : k * 30), sat: ball.sat, light: ball.light, name: ball.name,
        stats: { hp: ball.hp, maxHp: ball.maxHp, armor: ball.armor, damage: ball.damage } });
    }
  },
};
