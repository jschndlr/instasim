// A turtle glides out from under the stones, comes up for a breath and paddles off the other side.
import { shorePoint } from '../shape.js';
import { smooth } from '../light.js';

export default {
  id: 'turtle',
  label: 'Turtle',
  perDay: 0.05,
  can: (state) => state.fx.season.winter < 0.4 && state.fx.ice < 0.05,
  start(state, rng) {
    const a = rng.angle();
    const from = shorePoint(a, 1.12);
    const to = shorePoint(a + Math.PI + rng.range(-0.7, 0.7), 1.12);
    const bend = { x: rng.range(-0.6, 0.6), z: rng.range(-0.9, 0.9) };
    return { from, to, bend, x: from.x, y: -0.2, z: from.z, heading: 0, size: 0.3, paddle: 0, length: rng.range(30, 38), breathed: false };
  },
  update(ev, dt, { emit }) {
    const p = ev.t / ev.length;
    const at = (q) => ({
      x: (1 - q) ** 2 * ev.from.x + 2 * q * (1 - q) * ev.bend.x + q * q * ev.to.x,
      z: (1 - q) ** 2 * ev.from.z + 2 * q * (1 - q) * ev.bend.z + q * q * ev.to.z,
    });
    const c = at(p);
    const n = at(p + 0.01);
    ev.x = c.x;
    ev.z = c.z;
    ev.heading = Math.atan2(n.z - c.z, n.x - c.x);
    ev.paddle += dt * 2.1;
    const up = smooth(0.32, 0.46, p) * smooth(0.68, 0.56, p);
    ev.y = -0.2 + 0.17 * up;
    if (!ev.breathed && p > 0.47) {
      ev.breathed = true;
      emit({ type: 'kiss', x: ev.x + Math.cos(ev.heading) * 0.15, z: ev.z + Math.sin(ev.heading) * 0.15, power: 0.7 });
    }
    return p < 1;
  },
};
