export default {
  id: 'gap',
  label: 'Change gap size',
  params: {
    amount: { type: 'number', label: 'Change', min: -20, max: 20, step: 0.5, default: -2 },
  },
  run(p, { sim }) {
    sim.boundary.adjustGap?.(p.amount);
  },
};
