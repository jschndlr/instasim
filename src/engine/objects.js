import { collideSegment, collidePoint } from './geometry.js';

// Extra objects placed in the scene: lines, circles and boxes. Each is either solid (balls bounce
// off it) or a zone (balls pass through). Either way, a ball touching it fires the
// "Ball hits an object" event, once per contact, with the object's name, so rules can do
// anything with it: destroy the ball, duplicate it, and so on.

const rad = (deg) => (deg * Math.PI) / 180;
const isShape = (...shapes) => (o) => shapes.includes(o.shape);

export const objectParams = {
  name: { type: 'text', label: 'Name', default: 'Object 1' },
  shape: { type: 'select', label: 'Shape', options: ['line', 'circle', 'box'], noRandom: true, default: 'line' },
  solid: { type: 'bool', label: 'Solid (balls bounce off)', noRandom: true, default: false },
  x: { type: 'number', label: 'X', min: 0, max: 1080, step: 1, default: 540 },
  y: { type: 'number', label: 'Y', min: 0, max: 1920, step: 1, default: 1300 },
  length: { type: 'number', label: 'Length', min: 20, max: 1200, step: 1, default: 400, showIf: isShape('line') },
  radius: { type: 'number', label: 'Radius', min: 5, max: 500, step: 1, default: 80, showIf: isShape('circle') },
  width: { type: 'number', label: 'Width', min: 10, max: 1080, step: 1, default: 300, showIf: isShape('box') },
  height: { type: 'number', label: 'Height', min: 10, max: 1920, step: 1, default: 120, showIf: isShape('box') },
  angle: { type: 'number', label: 'Angle (°)', min: -180, max: 180, step: 1, default: 0, showIf: isShape('line', 'box') },
  spin: { type: 'number', label: 'Spin (°/s)', min: -360, max: 360, step: 1, default: 0, showIf: isShape('line', 'box') },
  thickness: { type: 'number', label: 'Thickness', min: 1, max: 60, step: 1, default: 10, showIf: isShape('line') },
  color: { type: 'color', label: 'Color', default: '#ff4040' },
  visible: { type: 'bool', label: 'Visible', noRandom: true, default: true },
};

export function createObject(p, sim) {
  let angle = rad(p.angle);
  const omega = rad(p.spin);
  const cx = p.x, cy = p.y;

  // Line segments making up the shape (lines and boxes), for the current angle.
  function segments() {
    const c = Math.cos(angle), s = Math.sin(angle);
    const pt = (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];
    if (p.shape === 'line') {
      const [ax, ay] = pt(-p.length / 2, 0), [bx, by] = pt(p.length / 2, 0);
      return [[ax, ay, bx, by]];
    }
    const w = p.width / 2, h = p.height / 2;
    const corners = [pt(-w, -h), pt(w, -h), pt(w, h), pt(-w, h)];
    return corners.map((a, i) => [...a, ...corners[(i + 1) % 4]]);
  }
  const lineThickness = () => (p.shape === 'line' ? p.thickness : 2);

  // Is the ball touching (or inside) the object?
  function overlaps(ball) {
    if (p.shape === 'circle') return Math.hypot(ball.x - cx, ball.y - cy) < p.radius + ball.r;
    if (p.shape === 'box') {
      // Rotate the ball into the box's frame and test against the rectangle.
      const c = Math.cos(-angle), s = Math.sin(-angle);
      const dx = ball.x - cx, dy = ball.y - cy;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      const qx = Math.max(Math.abs(lx) - p.width / 2, 0), qy = Math.max(Math.abs(ly) - p.height / 2, 0);
      return Math.hypot(qx, qy) < ball.r;
    }
    const [ax, ay, bx, by] = segments()[0];
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((ball.x - ax) * ex + (ball.y - ay) * ey) / (ex * ex + ey * ey)));
    return Math.hypot(ball.x - (ax + ex * t), ball.y - (ay + ey * t)) < ball.r + p.thickness / 2;
  }

  // Push the ball out and bounce it. Returns true on a hit.
  function bounce(ball, restitution) {
    if (p.shape === 'circle') return collidePoint(ball, cx, cy, p.radius, restitution);
    let hit = false;
    const th = lineThickness();
    for (const [ax, ay, bx, by] of segments()) {
      const wvx = -(ball.y - cy) * omega, wvy = (ball.x - cx) * omega;
      hit = collideSegment(ball, ax, ay, bx, by, th, restitution, wvx, wvy) || hit;
    }
    return hit;
  }

  return {
    name: p.name,
    solid: p.solid,
    overlaps,
    update(dt) {
      angle += omega * dt;
    },
    // Called for every ball each physics step.
    interact(ball, restitution) {
      const touching = p.solid ? bounce(ball, restitution) || overlaps(ball) : overlaps(ball);
      ball.inObjects ??= new Set();
      if (touching && !ball.inObjects.has(p.name)) {
        ball.inObjects.add(p.name);
        sim.emit({ type: 'object', ball, object: p.name });
      } else if (!touching) {
        ball.inObjects.delete(p.name);
      }
    },
    draw(ctx, visuals) {
      if (!p.visible) return;
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = p.color;
      ctx.lineCap = 'round';
      if (visuals.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = visuals.glow;
      }
      if (!p.solid) ctx.setLineDash([18, 12]);
      ctx.lineWidth = p.shape === 'line' ? p.thickness : 6;
      ctx.beginPath();
      if (p.shape === 'circle') ctx.arc(cx, cy, p.radius, 0, Math.PI * 2);
      else {
        const segs = segments();
        ctx.moveTo(segs[0][0], segs[0][1]);
        for (const [, , bx, by] of segs) ctx.lineTo(bx, by);
        if (p.shape === 'box') ctx.closePath();
      }
      if (p.shape !== 'line') {
        ctx.globalAlpha = p.solid ? 0.9 : 0.18;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.stroke();
      ctx.restore();
    },
  };
}
