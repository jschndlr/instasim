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
        ball.r = r;
        for (let i = 1; i < p.pieces; i++) {
          const a = base + ((i / p.pieces) - 0.5) * 1.2;
          sim.spawnBall({ x: ball.x, y: ball.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, hue: ball.hue });
        }
        sim.emit({ type: 'split', ball });
      },
    };
  },
};
