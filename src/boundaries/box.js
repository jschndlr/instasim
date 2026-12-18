import { reflect } from '../engine/geometry.js';

export default {
  id: 'box',
  label: 'Screen box (no exit)',
  params: {
    margin: { type: 'number', label: 'Margin', min: 0, max: 300, step: 1, default: 60 },
    thickness: { type: 'number', label: 'Thickness', min: 0, max: 40, step: 1, default: 10 },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
    cornerWindow: { type: 'number', label: 'Corner hit window (s)', min: 0, max: 0.5, step: 0.01, noRandom: true, default: 0.08 },
  },

  create(p, sim) {
    const half = p.thickness / 2;
    const left = p.margin + half, right = sim.width - p.margin - half;
    const top = p.margin + half, bottom = sim.height - p.margin - half;
    return {
      center: { x: sim.width / 2, y: sim.height / 2 },
      innerRadius: Math.min(right - left, bottom - top) / 2,
      update() {},
      // Uses a rectangle hitbox (r wide by r * aspect tall, from the center), so sprites like a
      // logo touch the walls with their edges. For round balls aspect is 1.
      collide(ball, e) {
        const hw = ball.r, hh = ball.r * (ball.aspect ?? 1);
        let hitX = false, hitY = false;
        if (ball.x - hw < left) { ball.x = left + hw; hitX = reflect(ball, 1, 0, e) || hitX; }
        if (ball.x + hw > right) { ball.x = right - hw; hitX = reflect(ball, -1, 0, e) || hitX; }
        if (ball.y - hh < top) { ball.y = top + hh; hitY = reflect(ball, 0, 1, e) || hitY; }
        if (ball.y + hh > bottom) { ball.y = bottom - hh; hitY = reflect(ball, 0, -1, e) || hitY; }

        // A corner hit: both a side wall and a top/bottom wall within a few frames.
        if (hitX) ball.lastXHit = sim.time;
        if (hitY) ball.lastYHit = sim.time;
        if ((hitX || hitY) && Math.abs((ball.lastXHit ?? -9) - (ball.lastYHit ?? -9)) < p.cornerWindow) {
          ball.lastXHit = ball.lastYHit = undefined;
          sim.stats.corners++;
          sim.emit({ type: 'corner', ball });
        }
        return hitX || hitY;
      },
      isEscaped: () => false,
      draw(ctx, visuals) {
        if (!p.thickness) return;
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.thickness;
        if (visuals.glow) {
          ctx.shadowColor = p.color;
          ctx.shadowBlur = visuals.glow;
        }
        ctx.strokeRect(p.margin, p.margin, sim.width - 2 * p.margin, sim.height - 2 * p.margin);
        ctx.restore();
      },
    };
  },
};
