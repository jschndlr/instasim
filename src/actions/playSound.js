export default {
  id: 'playSound',
  label: 'Play sound',
  params: {
    sound: { type: 'select', label: 'Sound', options: ['chime', 'pop', 'boom', 'bell', 'pluck', 'marimba', 'beep'], default: 'chime' },
    note: { type: 'number', label: 'Pitch (semitones from key)', min: -24, max: 36, step: 1, default: 12 },
  },
  run(p, { sim }) {
    sim.emit({ type: 'sound', sound: p.sound, note: p.note });
  },
};
