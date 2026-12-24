// The buried hand moves behind his back.

export default {
  id: 'twitch',
  label: 'The finger moves (after the CLANG)',
  seconds: 9,

  can: (state) => state.story.robot.found,

  step(ev, w) {
    const { fx, face, ground, state } = w;
    if (ev.cue(0)) state.story.sinceStory = 0;
    const away = face - 24;
    if (ev.t < 5) fx.act = { goal: away, pose: 'stand', dir: -1 };
    else fx.act = { goal: away, pose: 'stand', dir: 1, bubble: ev.t < 6 ? '!' : ev.t > 6.6 ? '?' : null };
    fx.finger = (ev.t > 2 && ev.t < 2.3) || (ev.t > 2.6 && ev.t < 2.9) || (ev.t > 3.4 && ev.t < 4.8) ? 2 : 0;
    for (const t of [2, 2.6, 3.4]) if (ev.cue(t)) w.sound('beep', 190, 0.6);
    if (ev.cue(4.1)) {
      w.steam(state.story.robot.tip, ground - 10);
      w.sound('steam', 3000, 0.5);
    }
  },

  finish: (ev, w) => { w.fx.finger = 0; },
};
