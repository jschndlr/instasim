// Burst of particles at the ball, optionally removing it.
export default {
  id: 'explode',
  label: 'Explode',
  perBall: true,
  params: {
    particles: { type: 'number', label: 'Particles', min: 0, max: 200, step: 1, default: 40 },
    power: { type: 'number', label: 'Blast speed', min: 50, max: 3000, step: 10, default: 900 },
    size: { type: 'number', label: 'Particle size', min: 1, max: 30, step: 1, default: 6 },
    life: { type: 'number', label: 'Particle life (s)', min: 0.1, max: 5, step: 0.1, default: 1.2 },
    remove: { type: 'bool', label: 'Remove the ball', default: true },
  },
  run(p, { sim, ball }) {
    if (ball.dead) return;
    sim.burst(ball.x, ball.y, ball.hue, p);
    sim.emit({ type: 'explode', ball });
    if (p.remove) ball.dead = true;
  },
};
