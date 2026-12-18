// Drop in a new ball on a timer.
export default {
  id: 'spawnTimer',
  label: 'Spawn on a timer',
  params: {
    every: { type: 'number', label: 'Every (seconds)', min: 0.1, max: 10, step: 0.1, default: 1 },
    where: { type: 'select', label: 'Spawn at', options: ['center', 'random inside'], default: 'center' },
  },
  create(p, sim) {
    let t = 0;
    return {
      onStep(dt) {
        t += dt;
        while (t >= p.every) {
          t -= p.every;
          sim.spawnBall({ at: p.where === 'center' ? 'center' : 'random' });
        }
      },
    };
  },
};
