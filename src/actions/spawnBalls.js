export default {
  id: 'spawnBalls',
  label: 'Spawn balls',
  params: {
    count: { type: 'number', label: 'How many', min: 0, max: 10, step: 1, default: 3 },
    where: { type: 'select', label: 'Spawn at', options: ['center', 'random inside', 'at the ball'], default: 'center' },
    inheritColor: { type: 'bool', label: 'Keep the ball’s color', default: false },
  },
  run(p, { sim, ball }) {
    for (let i = 0; i < p.count; i++) {
      const atBall = p.where === 'at the ball' && ball && !ball.escaped;
      sim.spawnBall({
        at: p.where === 'random inside' ? 'random' : 'center',
        x: atBall ? ball.x : undefined,
        y: atBall ? ball.y : undefined,
        hue: p.inheritColor && ball ? ball.hue : undefined,
        sat: p.inheritColor && ball ? ball.sat : undefined,
        light: p.inheritColor && ball ? ball.light : undefined,
        name: p.inheritColor && ball ? ball.name : undefined,
      });
    }
  },
};
