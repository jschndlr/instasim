// A small moment: he sits down for a sandwich. If the goat lives here, it gets the last bite.

import { drawSandwich, GOAT_W } from '../minerArt.js';

export default {
  id: 'lunch',
  label: 'Lunch break',
  seconds: 10,

  start: () => ({ bites: 0 }),

  step(ev, w) {
    const { state, fx, face } = w;
    const seat = face - 24;
    const shares = !!state.story.goat;
    const done = ev.t > 7;
    fx.act = ev.t > 9 ? null : { goal: seat, pose: 'sit', dir: 1, bubble: done ? 'heart' : null };
    for (const t of shares ? [1.6, 2.6, 3.6] : [1.6, 2.8, 4, 5.2, 6]) if (ev.cue(t)) { ev.data.bites++; w.sound('pop', 500, 0.4); }
    if (shares) {
      if (ev.t < 9) fx.goatAct = { goal: seat - GOAT_W + 1, speed: 16, dir: 1 };
      if (ev.cue(5)) w.emit({ type: 'bleat' });
    }
    if (ev.cue(6.8)) {
      ev.data.bites = 6;
      w.sound('pop', 240, 0.8);
    }
  },

  draw(ev, g, w) {
    if (ev.t > 0.6) drawSandwich(g, w.fx.minerX + 8, w.ground - 8, ev.data.bites);
  },
};
