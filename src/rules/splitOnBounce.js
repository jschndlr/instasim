// Every N bounces a ball splits into smaller pieces.
export default {
  id: 'splitOnBounce',
  label: 'Split on bounce',
  params: {
    everyN: { type: 'number', label: 'Every N bounces', min: 1, max: 20, step: 1, default: 4 },
    pieces: { type: 'number', label: 'Pieces', min: 2, max: 6, step: 1, default: 2 },
    shrink: { type: 'number', label: 'Child size (%)', min: 30, max: 100, step: 1, default: 75 },
    minRadius: { type: 'number', label: 'Stop splitting below radius', min: 2, max: 60, step: 1, default: 8 },
  },
  create(p, sim) {
    return {
      onBounce(ball) {
        if (ball.bounces % p.everyN !== 0 || ball.r * (p.shrink / 100) < p.minRadius) return;
        const r = ball.r * (p.shrink / 100);
        const speed = Math.hypot(ball.vx, ball.vy);
        const base = Math.atan2(ball.vy, ball.vx);
        // Fan the pieces out evenly around the ball's direction (the parent becomes piece 0).
        const spread = 0.9;
        const angleOf = (k) => base + (k - (p.pieces - 1) / 2) * spread;
        ball.r = r;
        ball.vx = Math.cos(angleOf(0)) * speed;
        ball.vy = Math.sin(angleOf(0)) * speed;
        for (let k = 1; k < p.pieces; k++) {
          const a = angleOf(k);
          sim.spawnBall({ x: ball.x, y: ball.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, hue: ball.hue + k * 30 });
        }
        sim.emit({ type: 'split', ball });
      },
    };
  },
};
