// A frog hops from the shore to a lily pad, sits a while, maybe hops again, then dives in.
import { shorePoint, pondF, floorY } from '../shape.js';
import { padPosition } from '../plants.js';

const landing = (state, i) => {
  const p = padPosition(state.plants.pads[i], state.fx.t);
  return { x: p.x, z: p.z, y: 0.012 };
};

function choosePad(state, x, z, rng, not = -1) {
  const list = state.plants.pads
    .map((p, i) => ({ i, d: Math.hypot(p.x - x, p.z - z), r: p.r * p.grown, flower: p.flower }))
    .filter((p) => p.i !== not && p.r > 0.085 && !p.flower)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  return list.length ? rng.pick(list).i : -1;
}

function hop(ev, to, pose) {
  ev.from = { x: ev.x, y: ev.y, z: ev.z };
  ev.to = to;
  ev.pose = pose;
  ev.p = 0;
  ev.heading = Math.atan2(to.z - ev.z, to.x - ev.x);
  ev.hopTime = 0.42 + Math.hypot(to.x - ev.x, to.z - ev.z) * 0.35;
}

export default {
  id: 'frog',
  label: 'Frog',
  perDay: 0.09,
  can: (state) => state.fx.season.winter < 0.4 && state.fx.ice < 0.05,
  start(state, rng) {
    const size = (i) => state.plants.pads[i].r * state.plants.pads[i].grown;
    const pads = state.plants.pads.map((p, i) => i).filter((i) => !state.plants.pads[i].flower && size(i) > 0.075).sort((a, b) => size(b) - size(a)).slice(0, 5);
    if (!pads.length) return null;
    const pad = rng.pick(pads);
    const p = state.plants.pads[pad];
    const s = shorePoint(Math.atan2(p.z / 2.23, p.x / 1.2), 1.1);
    const ev = { x: s.x, y: 0.1, z: s.z, size: 0.125, kick: 0, breath: 0, hops: rng.int(0, 1), pad };
    hop(ev, landing(state, pad), 'hop');
    return ev;
  },
  update(ev, dt, { state, rng, emit }) {
    ev.breath += dt;
    if (ev.pose === 'hop' || ev.pose === 'dive') {
      ev.p = Math.min(1, ev.p + dt / ev.hopTime);
      const { from, to, p } = ev;
      ev.x = from.x + (to.x - from.x) * p;
      ev.z = from.z + (to.z - from.z) * p;
      ev.y = from.y + (to.y - from.y) * p + Math.sin(Math.PI * p) * 0.24;
      ev.kick = Math.sin(Math.PI * Math.min(1, p * 1.15));
      if (p >= 1) {
        emit({ type: 'splash', x: ev.x, z: ev.z, power: ev.pose === 'dive' ? 1.6 : 0.5 });
        if (ev.pose === 'dive') {
          ev.pose = 'swim';
          ev.left = 7;
        } else {
          ev.pose = 'sit';
          ev.left = rng.range(8, 15);
        }
      }
      return true;
    }
    ev.left -= dt;
    if (ev.pose === 'sit') {
      const pad = landing(state, ev.pad);
      ev.x = pad.x;
      ev.z = pad.z;
      ev.y = pad.y;
      ev.kick = 0;
      if (ev.left > 0) return true;
      const next = ev.hops-- > 0 ? choosePad(state, ev.x, ev.z, rng, ev.pad) : -1;
      if (next >= 0) {
        ev.pad = next;
        hop(ev, landing(state, next), 'hop');
      } else {
        const l = Math.hypot(ev.x, ev.z) || 1;
        const r = Math.min(0.55, l);
        hop(ev, { x: ev.x - (ev.x / l) * r, y: -0.05, z: ev.z - (ev.z / l) * r }, 'dive');
      }
      return true;
    }
    // Swimming away under water: kick, glide, and sink out of sight.
    const c = (ev.breath % 1.3) / 1.3;
    ev.kick = c < 0.35 ? c / 0.35 : Math.max(0, 1 - (c - 0.35) / 0.65);
    const v = 0.1 + 0.28 * ev.kick;
    ev.x += Math.cos(ev.heading) * v * dt;
    ev.z += Math.sin(ev.heading) * v * dt;
    if (pondF(ev.x, ev.z) > 0.8) ev.heading += dt * 1.6;
    ev.y = Math.max(floorY(ev.x, ev.z) + 0.03, ev.y - dt * 0.07);
    ev.fade = Math.min(1, ev.left / 2);
    return ev.left > 0;
  },
};
