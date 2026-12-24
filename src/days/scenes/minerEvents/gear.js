// He digs up a bronze part that has no business being in a rock, shrugs, and throws it in the cart.

import { drawItem, ITEM_KINDS } from '../minerArt.js';

function collect(ev, w) {
  if (ev.data.kept) return;
  ev.data.kept = true;
  w.state.story.gears++;
  w.state.story.sinceStory = 0;
  w.emit({ type: 'part', kind: ev.data.kind });
}

export default {
  id: 'gear',
  label: 'Finds a bronze part',
  seconds: 9,

  start: ({ state, rng }) => ({ kind: state.story.gears === 0 ? 'gear' : rng.pick(ITEM_KINDS), x: 0, y: 0 }),

  step(ev, w) {
    const { fx, face, ground } = w;
    const d = ev.data;
    const stand = face - 20;
    const rest = { x: face - 9, y: ground - 5 };
    if (ev.cue(0)) {
      w.sound('clang', 1300, 0.5);
      w.sparks(face, ground - 5, 10);
    }
    if (ev.t < 0.8) {
      // Pops out of the rock and lands at his feet.
      const t = ev.t / 0.8;
      d.x = face - 2 + (rest.x - face + 2) * t;
      d.y = rest.y - Math.sin(t * Math.PI) * 13;
      fx.act = { goal: stand, speed: 20, pose: 'stand', dir: 1, bubble: '!' };
    } else if (ev.t < 2.6) {
      d.x = rest.x;
      d.y = rest.y;
      fx.act = { goal: stand, pose: 'stand', dir: 1, bubble: ev.t > 1.2 ? '?' : null };
    } else if (ev.t < 5.6) {
      fx.act = { goal: stand, pose: 'hold', dir: 1, bubble: ev.t < 4.4 ? '?' : '...' };
      d.x = fx.minerX + 3;
      d.y = ground - 25;
      fx.act.bubbleLift = 9;
    } else if (ev.t < 6.4) {
      const t = (ev.t - 5.6) / 0.8;
      const x0 = fx.minerX + 3, y0 = ground - 25;
      fx.act = { goal: stand, pose: 'stand', dir: -1 };
      d.x = x0 + (fx.cartX + 4 - x0) * t;
      d.y = y0 + 17 * t - Math.sin(t * Math.PI) * 8;
    } else fx.act = ev.t < 7.2 ? { goal: stand, pose: 'stand', dir: -1 } : null;
    if (ev.cue(2.6)) collect(ev, w);
    if (ev.cue(6.4)) w.sound('clang', 900, 0.35);
  },

  finish: collect,

  draw(ev, g) {
    if (ev.t < 6.4) drawItem(g, ev.data.kind, ev.data.x, ev.data.y);
  },
};
