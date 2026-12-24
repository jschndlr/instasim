import { smooth } from '../light.js';

export default {
  id: 'rain',
  label: 'Rain',
  perDay: 0.12,
  can: (state) => state.fx.season.winter < 0.4 && state.fx.ice < 0.05, // it snows instead
  start: (state, rng) => ({ length: rng.range(32, 50) }),
  update(ev, dt, { state }) {
    state.fx.rain = smooth(0, 7, ev.t) * smooth(ev.length, ev.length - 9, ev.t);
    return ev.t < ev.length;
  },
};
