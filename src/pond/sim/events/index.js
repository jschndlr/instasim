// Rare events. To add one, write a module like frog.js and list it here. Each has:
//   id, label, perDay   average visits per pond day (they are rolled as pond time passes)
//   can(state)          optional: only come at the right season or hour
//   start(state, rng)   returns the event's facts, a plain object
//   update(ev, dt, ctx) moves it on by dt on-screen seconds; return false when it is over
// Events add to the pond and never change the koi's lives. A style draws the kinds it knows
// and ignores the rest.
import frog from './frog.js';
import turtle from './turtle.js';
import rain from './rain.js';

export const pondEvents = { frog, turtle, rain };

export function startEvent(state, id, rng, emit) {
  const def = pondEvents[id];
  if (state.fx.events.some((e) => e.kind === id) || (def.can && !def.can(state))) return false;
  const ev = def.start(state, rng);
  if (!ev) return false;
  state.fx.events.push({ kind: id, t: 0, ...ev });
  state.seen[id] = (state.seen[id] ?? 0) + 1;
  emit({ type: 'visit', kind: id });
  return true;
}

// In a time-lapse months go by in seconds, so after a visit the pond stays quiet for a while on screen.
export function rollEvents(state, days, rng, emit) {
  if (state.fx.events.length || state.fx.t < state.fx.quietUntil) return;
  for (const [id, def] of Object.entries(pondEvents)) {
    if (rng.next() < 1 - Math.exp(-days * def.perDay) && startEvent(state, id, rng, emit)) return;
  }
}

export function updateEvents(state, dt, rng, emit) {
  state.fx.rain = 0;
  state.fx.events = state.fx.events.filter((ev) => {
    ev.t += dt;
    if (pondEvents[ev.kind].update(ev, dt, { state, rng, emit }) !== false) return true;
    state.fx.quietUntil = state.fx.t + rng.range(20, 50);
    return false;
  });
}
