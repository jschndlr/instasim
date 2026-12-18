import { collideSegment, collidePoint } from '../engine/geometry.js';

const rad = (deg) => (deg * Math.PI) / 180;

export default {
  id: 'polygon',
  label: 'Spinning polygon',
  params: {
    sides: { type: 'number', label: 'Sides', min: 3, max: 12, step: 1, default: 6 },
    radius: { type: 'number', label: 'Radius', min: 100, max: 520, step: 1, default: 420 },
    thickness: { type: 'number', label: 'Thickness', min: 2, max: 60, step: 1, default: 14 },
    gapSize: { type: 'number', label: 'Gap (% of a side)', min: 0, max: 100, step: 1, default: 45 },
    spin: { type: 'number', label: 'Spin (°/s)', min: -360, max: 360, step: 1, default: 40 },
    offsetY: { type: 'number', label: 'Vertical offset', min: -600, max: 600, step: 1, noRandom: true, default: 0 },
    color: { type: 'color', label: 'Color', default: '#7cf7ff' },
  },

  create(p, sim) {
    const cx = sim.width / 2, cy = sim.height / 2 + p.offsetY;
    const omega = rad(p.spin);
    let rotation = rad(-90);
    let gapFrac = p.gapSize / 100;

    // Build the wall segments for the current rotation. Side 0 has the gap in its middle.
    function segments() {
      const pts = [];
      for (let i = 0; i < p.sides; i++) {
        const a = rotation + (i / p.sides) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * p.radius, cy + Math.sin(a) * p.radius]);
      }
      const segs = [];
      for (let i = 0; i < p.sides; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % p.sides];
        if (i === 0 && gapFrac > 0) {
          const t1 = 0.5 - gapFrac / 2, t2 = 0.5 + gapFrac / 2;
          if (t1 > 0) segs.push([ax, ay, ax + (bx - ax) * t1, ay + (by - ay) * t1]);
          if (t2 < 1) segs.push([ax + (bx - ax) * t2, ay + (by - ay) * t2, bx, by]);
        } else {
          segs.push([ax, ay, bx, by]);
        }
      }
      return segs;
    }

    return {
      center: { x: cx, y: cy },
      innerRadius: p.radius * Math.cos(Math.PI / p.sides) - p.thickness / 2,
      update(dt) {
        rotation += omega * dt;
      },
      collide(ball, e) {
        let hit = false;
        for (const [ax, ay, bx, by] of segments()) {
          // Wall velocity at the ball's position from spinning.
          const wvx = -(ball.y - cy) * omega, wvy = (ball.x - cx) * omega;
          hit = collideSegment(ball, ax, ay, bx, by, p.thickness, e, wvx, wvy) || hit;
          hit = collidePoint(ball, ax, ay, p.thickness / 2, e) || hit;
        }
        return hit;
      },
      isEscaped: (ball) => Math.hypot(ball.x - cx, ball.y - cy) - ball.r > p.radius + p.thickness,
      adjustGap(deltaDeg) {
        gapFrac = Math.max(0, Math.min(1, gapFrac + deltaDeg / 100));
      },
      draw(ctx, visuals) {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.thickness;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (visuals.glow) {
          ctx.shadowColor = p.color;
          ctx.shadowBlur = visuals.glow;
        }
        ctx.beginPath();
        for (const [ax, ay, bx, by] of segments()) {
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
        ctx.restore();
      },
    };
  },
};
