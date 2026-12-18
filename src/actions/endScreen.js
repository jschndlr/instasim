// Freeze (optionally), dim the scene and show a big message. The video can end a few seconds later.
export default {
  id: 'endScreen',
  label: 'End screen',
  params: {
    text: { type: 'text', label: 'Text', default: 'IT HIT THE CORNER!' },
    subtext: { type: 'text', label: 'Small text', default: 'Follow for more' },
    size: { type: 'number', label: 'Text size', min: 40, max: 260, step: 1, noRandom: true, default: 120 },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
    dim: { type: 'number', label: 'Dim background', min: 0, max: 1, step: 0.05, default: 0.6 },
    freeze: { type: 'bool', label: 'Freeze the action', default: true },
    endAfter: { type: 'number', label: 'End video after (s, 0 = full length)', min: 0, max: 15, step: 0.5, default: 3 },
  },
  run(p, { sim }) {
    if (sim.endScreen) return;
    // Numbers like {time} are captured at the moment it happened.
    sim.endScreen = { ...p, text: sim.formatText(p.text), subtext: sim.formatText(p.subtext), at: sim.time };
    if (p.freeze) sim.frozen = true;
    if (p.endAfter > 0) sim.endTime = sim.time + p.endAfter;
  },
};
