// Make the boundary's gap wider (or narrower) every time a ball escapes.
export default {
  id: 'gapOnEscape',
  label: 'Gap changes on escape',
  params: {
    amount: { type: 'number', label: 'Change per escape', min: -20, max: 20, step: 0.5, default: -2 },
  },
  create(p, sim) {
    return {
      onEscape() {
        sim.boundary.adjustGap?.(p.amount);
      },
    };
  },
};
