// A small moment: a bird uses his hard hat as a perch while he works.

import { drawBird } from '../minerArt.js';

const COLORS = ['#4d8fe0', '#e0574d', '#f0c33c', '#7bc96b'];

export default {
  id: 'bird',
  label: 'Bird lands on his hat',
  seconds: 11,

  start: ({ rng }) => ({ color: rng.pick(COLORS), x: -8, y: 90 }),

  step(ev, w) {
    const { fx, ground } = w;
    const d = ev.data;
    const perch = { x: fx.minerX + 2, y: ground - 21 };
    if (ev.t < 2.5) {
      const t = ev.t / 2.5;
      d.x = -8 + (perch.x + 8) * t;
      d.y = 90 + (perch.y - 90) * t * t - Math.sin(t * 14) * 2 * (1 - t);
    } else if (ev.t < 8) {
      d.x = perch.x;
      d.y = perch.y - (Math.floor(ev.t * 3) % 5 === 0 ? 1 : 0);
    } else {
      d.x += 30 * w.dt;
      d.y -= 34 * w.dt;
    }
    d.flying = ev.t < 2.5 || ev.t >= 8;
    for (const t of [3.4, 3.6, 3.8, 6, 6.2]) if (ev.cue(t)) w.sound('pluck', t % 0.4 < 0.2 ? 2100 : 2500, 0.5);
    if (ev.t > 4.2 && ev.t < 5.8) fx.act = { goal: fx.minerX, pose: 'stand', dir: 1, bubble: ev.t > 4.6 ? '...' : null, bubbleLift: 6 };
    else fx.act = null;
  },

  draw(ev, g) {
    drawBird(g, ev.data.x, ev.data.y, { color: ev.data.color, flying: ev.data.flying, t: ev.t });
  },
};
