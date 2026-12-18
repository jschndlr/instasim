export default {
  id: 'background',
  label: 'Change background',
  params: {
    mode: { type: 'select', label: 'How', options: ['set color', 'flash'], default: 'flash' },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
    seconds: { type: 'number', label: 'Flash length (s)', min: 0.05, max: 2, step: 0.05, default: 0.25, showIf: (p) => p.mode === 'flash' },
  },
  run(p, { sim }) {
    if (p.mode === 'flash') sim.flash = { color: p.color, at: sim.time, seconds: p.seconds };
    else sim.background = p.color;
  },
};
