// Things that happen in the miner's live part. One file per event, listed here.
//
// An event module has:
//   id, label      shown in the "Today's event" menu
//   seconds        how long it runs
//   can(state)     optional: whether it makes sense in this world right now
//   start(w)       optional: returns the event's own data
//   step(ev, w)    called every frame; `ev.t` is seconds since it began, `ev.cue(t)` is true once at t
//   draw(ev, g, w) optional: extra drawing on the low-res canvas
//   finish(ev, w)  optional: runs when it ends, or straight away if the clip ends first. Anything that
//                  must outlast the clip has to be on `w.state` after this, however early it's called.
// `w` is { state, fx, rng, emit, settings, face, dt } plus helpers; see `eventWorld` in miner.js.
// Set `w.fx.act` to direct the miner and `w.fx.goatAct` to direct the goat.

import landslide from './landslide.js';
import goat from './goat.js';
import gear from './gear.js';
import clang from './clang.js';
import twitch from './twitch.js';
import bird from './bird.js';
import lunch from './lunch.js';

const list = [landslide, goat, gear, clang, twitch, bird, lunch];
export const minerEvents = Object.fromEntries(list.map((e) => [e.id, e]));

export const eventChoices = [
  ['surprise', 'Surprise me'],
  ['none', 'Nothing special'],
  ...list.map((e) => [e.id, e.label]),
];

const GEARS_BEFORE_CLANG = 3;

// Pick today's event: mostly small moments, a story step every few clips, and a landslide about once
// in a week or so of clips.
export function surprise(state, rng) {
  const s = state.story;
  const story = !s.gears || (!s.robot.found && s.gears < GEARS_BEFORE_CLANG) ? 'gear' : !s.robot.found ? 'clang' : 'twitch';
  if (!s.gears) return 'gear';
  if (!s.goat && s.clips >= 2 && (s.clips >= 5 || rng.next() < 0.5)) return 'goat';
  if (s.sinceStory >= 5 || (s.sinceStory >= 3 && rng.next() < 0.5)) return story;
  if (s.clips >= 3 && s.sinceSlide >= 4 && rng.next() < 0.25 && landslide.can(state)) return 'landslide';
  return rng.pick(s.goat ? ['bird', 'lunch', 'goat', 'goat'] : ['bird', 'lunch']);
}
