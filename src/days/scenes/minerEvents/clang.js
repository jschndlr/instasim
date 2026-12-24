// His pickaxe hits metal. Two hits later, a bronze fingertip is showing. When he turns away, it moves.

import { FINGER } from '../minerArt.js';

function reveal(ev, w) {
  const { robot } = w.state.story;
  if (robot.found) return;
  robot.found = true;
  robot.reveal = FINGER - 3;
  w.state.story.sinceStory = 0;
}

export default {
  id: 'clang',
  label: 'CLANG! Uncovers a fingertip',
  seconds: 15,

  can: (state) => !state.story.robot.found,

  step(ev, w) {
    const { state, fx, face, ground } = w;
    const hit = (strength) => {
      w.sound('clang', 520, 1);
      w.sparks(face, ground - 5, 26 * strength);
      fx.shake = 1.5 * strength;
    };
    fx.shake = Math.max(0, (fx.shake ?? 0) - w.dt * 5);
    if (ev.cue(0)) {
      hit(1);
      w.emit({ type: 'clang' });
    }
    if (ev.cue(4.2)) {
      hit(1.3);
      reveal(ev, w);
      w.dust(face + 4, 14);
      w.emit({ type: 'fingertip' });
    }
    // Swing arm: `swing` 0.45 to 1 is one raise and strike.
    if (ev.t < 0.5) fx.act = { goal: face - 21, speed: 40, pose: 'stand', dir: 1 };
    else if (ev.t < 2.6) fx.act = { goal: face - 21, pose: 'stand', dir: 1, bubble: ev.t > 0.9 ? '?!' : null };
    else if (ev.t < 4.2) fx.act = { goal: face - 16, pose: 'swing', swing: Math.min(1, 0.3 + (ev.t - 2.6) * 0.45), dir: 1 };
    else if (ev.t < 8.6) fx.act = { goal: face - 23, speed: 30, pose: 'stand', dir: 1, bubble: ev.t > 6 ? '?' : ev.t > 4.8 ? '!' : null };
    else if (ev.t < 12) fx.act = { goal: face - 23, pose: 'stand', dir: -1, bubble: ev.t < 9.8 ? '...' : null };
    else fx.act = { goal: face - 23, pose: 'stand', dir: 1, bubble: ev.t > 12.6 ? '?' : null };
    // While his back is turned.
    fx.finger = (ev.t > 10 && ev.t < 10.35) || (ev.t > 10.8 && ev.t < 11.5) ? 2 : 0;
    if (ev.cue(10) || ev.cue(10.8)) w.sound('beep', 190, 0.6);
    if (ev.cue(11.5)) w.steam(state.story.robot.tip, ground - 10);
  },

  finish(ev, w) {
    reveal(ev, w);
    w.fx.shake = 0;
    w.fx.finger = 0;
  },
};
