import { reflect } from '../engine/geometry.js';

export default {
  id: 'box',
  label: 'Screen box (no exit)',
  params: {
    width: { type: 'number', label: 'Width', min: 100, max: 1080, step: 1, default: 960 },
    height: { type: 'number', label: 'Height', min: 100, max: 1920, step: 1, default: 1800 },
    offsetX: { type: 'number', label: 'Move left / right', min: -500, max: 500, step: 1, noRandom: true, default: 0 },
    offsetY: { type: 'number', label: 'Move up / down', min: -900, max: 900, step: 1, noRandom: true, default: 0 },
    thickness: { type: 'number', label: 'Thickness', min: 0, max: 40, step: 1, default: 10 },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
    cornerWindow: { type: 'number', label: 'Corner hit window (s)', min: 0, max: 0.5, step: 0.01, noRandom: true, default: 0.08 },
  },

  create(p, sim) {
    // The box's outer edge is width x height, centered on screen (plus the offsets).
    const half = p.thickness / 2;
    const cx = sim.width / 2 + p.offsetX, cy = sim.height / 2 + p.offsetY;
    const left = cx - p.width / 2 + p.thickness, right = cx + p.width / 2 - p.thickness;
    const top = cy - p.height / 2 + p.thickness, bottom = cy + p.height / 2 - p.thickness;
    return {
      center: { x: cx, y: cy },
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
          ball.corners = (ball.corners ?? 0) + 1;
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
        ctx.strokeRect(cx - p.width / 2 + half, cy - p.height / 2 + half, p.width - p.thickness, p.height - p.thickness);
        ctx.restore();
      },
    };
  },
};
