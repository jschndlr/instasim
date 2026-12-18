import { createArc } from './arc.js';
import { hexToHsl, hsl } from '../engine/color.js';

const rad = (deg) => (deg * Math.PI) / 180;

export default {
  id: 'nestedRings',
  label: 'Nested rings',
  params: {
    count: { type: 'number', label: 'Rings', min: 1, max: 30, step: 1, randomMin: 3, randomMax: 14, default: 8 },
    innerRadius: { type: 'number', label: 'Inner radius', min: 40, max: 400, step: 1, default: 120 },
    spacing: { type: 'number', label: 'Spacing', min: 10, max: 120, step: 1, default: 45 },
    thickness: { type: 'number', label: 'Thickness', min: 2, max: 40, step: 1, default: 8 },
    gapSize: { type: 'number', label: 'Gap size (°)', min: 0, max: 180, step: 1, default: 35 },
    gapOffset: { type: 'number', label: 'Gap offset per ring (°)', min: 0, max: 180, step: 1, default: 20 },
    spin: { type: 'number', label: 'Spin (°/s)', min: -360, max: 360, step: 1, default: 45 },
    spinStep: { type: 'number', label: 'Extra spin per ring', min: -60, max: 60, step: 1, default: 8 },
    alternate: { type: 'bool', label: 'Alternate direction', default: true },
    breakOnPass: { type: 'bool', label: 'Ring breaks when passed', default: true },
    color: { type: 'color', label: 'Inner color', default: '#ff4f9a' },
    hueStep: { type: 'number', label: 'Hue shift per ring', min: 0, max: 60, step: 1, default: 18 },
    offsetY: { type: 'number', label: 'Vertical offset', min: -600, max: 600, step: 1, noRandom: true, default: 0 },
  },

  create(p, sim) {
    const cx = sim.width / 2, cy = sim.height / 2 + p.offsetY;
    const base = hexToHsl(p.color);
    const rings = [];
    // Keep the outer ring on screen, squeezing the spacing if needed.
    const spacing = p.count > 1 ? Math.min(p.spacing, (520 - p.innerRadius) / (p.count - 1)) : p.spacing;
    for (let i = 0; i < p.count; i++) {
      const dir = p.alternate && i % 2 ? -1 : 1;
      const arc = createArc({
        cx, cy,
        radius: p.innerRadius + i * spacing,
        thickness: p.thickness,
        gapCenter: rad(270 + i * p.gapOffset),
        gapSpan: rad(p.gapSize),
        omega: rad((p.spin + i * p.spinStep) * dir),
      });
      arc.color = hsl(base.h + i * p.hueStep, base.s, base.l);
      rings.push(arc);
    }
    const outer = rings[rings.length - 1];

    return {
      center: { x: cx, y: cy },
      innerRadius: p.innerRadius - p.thickness / 2,
      update(dt) {
        for (const r of rings) r.update(dt);
      },
      collide(ball, e) {
        let hit = false;
        const d = Math.hypot(ball.x - cx, ball.y - cy);
        for (const r of rings) {
          if (!r.alive) continue;
          // The ball made it past this ring once its center is outside the wall, lined up with the
          // gap. (Waiting for the whole ball to clear the ring fails when the next ring is too close.)
          if (p.breakOnPass && d > r.radius + r.thickness / 2 && r.inGap(ball)) {
            r.alive = false;
            sim.emit({ type: 'ringBreak', ball, ring: r });
            continue;
          }
          hit = r.collide(ball, e) || hit;
        }
        return hit;
      },
      isEscaped: (ball) => Math.hypot(ball.x - cx, ball.y - cy) - ball.r > outer.radius + p.thickness / 2 + 1,
      adjustGap(deltaDeg) {
        for (const r of rings) r.gapSpan = Math.max(0, Math.min(rad(350), r.gapSpan + rad(deltaDeg)));
      },
      draw(ctx, visuals) {
        for (const r of rings) r.draw(ctx, r.color, visuals.glow);
      },
    };
  },
};
