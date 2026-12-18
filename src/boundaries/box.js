import { reflect } from '../engine/geometry.js';

export default {
  id: 'box',
  label: 'Screen box (no exit)',
  params: {
    margin: { type: 'number', label: 'Margin', min: 0, max: 300, step: 1, default: 60 },
    thickness: { type: 'number', label: 'Thickness', min: 0, max: 40, step: 1, default: 10 },
    color: { type: 'color', label: 'Color', default: '#ffffff' },
  },

  create(p, sim) {
    const half = p.thickness / 2;
    const left = p.margin + half, right = sim.width - p.margin - half;
    const top = p.margin + half, bottom = sim.height - p.margin - half;
    return {
      center: { x: sim.width / 2, y: sim.height / 2 },
      innerRadius: Math.min(right - left, bottom - top) / 2,
      update() {},
      collide(ball, e) {
        let hit = false;
        if (ball.x - ball.r < left) { ball.x = left + ball.r; hit = reflect(ball, 1, 0, e) || hit; }
        if (ball.x + ball.r > right) { ball.x = right - ball.r; hit = reflect(ball, -1, 0, e) || hit; }
        if (ball.y - ball.r < top) { ball.y = top + ball.r; hit = reflect(ball, 0, 1, e) || hit; }
        if (ball.y + ball.r > bottom) { ball.y = bottom - ball.r; hit = reflect(ball, 0, -1, e) || hit; }
        return hit;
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
