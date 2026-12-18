// Pop up a line of text. Tokens like {balls} or {time} show the value at that moment.
export default {
  id: 'message',
  label: 'Show message',
  params: {
    text: { type: 'text', label: 'Text', default: 'CORNER!' },
    position: { type: 'select', label: 'Position', options: ['center', 'top', 'bottom'], default: 'center' },
    size: { type: 'number', label: 'Text size', min: 20, max: 260, step: 1, noRandom: true, default: 140 },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
    seconds: { type: 'number', label: 'Show for (s, 0 = stays)', min: 0, max: 30, step: 0.1, default: 1.5 },
    pop: { type: 'bool', label: 'Pop-in animation', default: true },
  },
  run(p, { sim }) {
    sim.showMessage({ ...p, text: sim.formatText(p.text) });
  },
};
