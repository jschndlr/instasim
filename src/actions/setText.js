export default {
  id: 'setText',
  label: 'Change title / counter',
  params: {
    which: { type: 'select', label: 'Text', options: ['title', 'counter'], default: 'title' },
    text: { type: 'text', label: 'New text', default: 'It happened!' },
  },
  run(p, { sim }) {
    // Tokens stay live here, like in the normal title and counter.
    if (p.which === 'title') sim.titleText = p.text;
    else sim.counterText = p.text;
  },
};
