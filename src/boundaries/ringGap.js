import { createArc } from './arc.js';

const rad = (deg) => (deg * Math.PI) / 180;

export default {
  id: 'ringGap',
  label: 'Ring with gap',
  params: {
    radius: { type: 'number', label: 'Radius', min: 100, max: 520, step: 1, default: 420 },
    thickness: { type: 'number', label: 'Thickness', min: 2, max: 60, step: 1, default: 14 },
    gapSize: { type: 'number', label: 'Gap size (°)', min: 0, max: 180, step: 1, default: 40 },
    gapAngle: { type: 'number', label: 'Gap position (°)', min: 0, max: 360, step: 1, default: 270 },
    spin: { type: 'number', label: 'Spin (°/s)', min: -360, max: 360, step: 1, default: 60 },
    offsetY: { type: 'number', label: 'Vertical offset', min: -600, max: 600, step: 1, noRandom: true, default: 0 },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
  },

  create(p, sim) {
    const cx = sim.width / 2, cy = sim.height / 2 + p.offsetY;
    const arc = createArc({
      cx, cy,
      radius: p.radius,
      thickness: p.thickness,
      gapCenter: rad(p.gapAngle),
      gapSpan: rad(p.gapSize),
      omega: rad(p.spin),
    });
    return {
      center: { x: cx, y: cy },
      innerRadius: p.radius - p.thickness / 2,
      update: (dt) => arc.update(dt),
      collide: (ball, e) => arc.collide(ball, e),
      isEscaped: (ball) => Math.hypot(ball.x - cx, ball.y - cy) - ball.r > p.radius + p.thickness / 2 + 1,
      adjustGap: (deltaDeg) => {
        arc.gapSpan = Math.max(0, Math.min(rad(350), arc.gapSpan + rad(deltaDeg)));
      },
      draw: (ctx, visuals) => arc.draw(ctx, p.color, visuals.glow),
    };
  },
};
