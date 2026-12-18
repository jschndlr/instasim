// When a ball escapes the boundary, spawn new balls. (The classic "1 escapes, 3 spawn" reel.)
export default {
  id: 'spawnOnEscape',
  label: 'Spawn balls on escape',
  params: {
    count: { type: 'number', label: 'Balls to spawn', min: 0, max: 10, step: 1, default: 3 },
    where: { type: 'select', label: 'Spawn at', options: ['center', 'random inside'], default: 'center' },
    inheritColor: { type: 'bool', label: 'Keep parent color', default: false },
  },
  create(p, sim) {
    return {
      onEscape(ball) {
        for (let i = 0; i < p.count; i++) {
          sim.spawnBall({
            at: p.where === 'center' ? 'center' : 'random',
            hue: p.inheritColor ? ball.hue : undefined,
          });
        }
      },
    };
  },
};
