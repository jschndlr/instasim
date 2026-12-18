export default {
  id: 'slowMotion',
  label: 'Slow motion',
  params: {
    speed: { type: 'number', label: 'Speed', min: 0.05, max: 1, step: 0.05, default: 0.25 },
    seconds: { type: 'number', label: 'For (s)', min: 0.1, max: 10, step: 0.1, default: 1.5 },
  },
  run(p, { sim }) {
    sim.timeScale = p.speed;
    sim.slowUntil = sim.time + p.seconds;
  },
};
