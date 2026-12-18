import { TAU, angleInArc, collidePoint, reflect } from '../engine/geometry.js';

// A circular wall with an optional opening. Shared by the ring boundaries.
// gapCenter and gapSpan are in radians; omega is the spin speed in rad/s.
export function createArc({ cx, cy, radius, thickness, gapCenter, gapSpan, omega }) {
  const arc = {
    cx, cy, radius, thickness, gapSpan, omega,
    rotation: 0,
    baseGapCenter: gapCenter,
    alive: true,

    get gapStart() {
      return this.baseGapCenter + this.rotation - this.gapSpan / 2;
    },

    // Is the ball lined up with the opening? `slack` widens the check by the ball's size.
    inGap(ball, slack = true) {
      if (this.gapSpan <= 0) return false;
      const angle = Math.atan2(ball.y - this.cy, ball.x - this.cx);
      const extra = slack ? Math.asin(Math.min(1, ball.r / this.radius)) : 0;
      return angleInArc(angle, this.gapStart - extra, this.gapSpan + 2 * extra);
    },

    update(dt) {
      this.rotation += this.omega * dt;
    },

    // Returns true if the ball bounced off this arc.
    collide(ball, restitution) {
      if (!this.alive) return false;
      const dx = ball.x - this.cx, dy = ball.y - this.cy;
      const d = Math.hypot(dx, dy) || 1e-6;
      const half = this.thickness / 2;
      if (Math.abs(d - this.radius) > ball.r + half) return false;

      const ux = dx / d, uy = dy / d;
      const angle = Math.atan2(dy, dx);
      const gapStart = this.gapStart;

      if (this.gapSpan > 0 && angleInArc(angle, gapStart, this.gapSpan)) {
        // Inside the opening: only the two end caps can be hit.
        let hit = false;
        for (const a of [gapStart, gapStart + this.gapSpan]) {
          const px = this.cx + Math.cos(a) * this.radius;
          const py = this.cy + Math.sin(a) * this.radius;
          hit = collidePoint(ball, px, py, half, restitution) || hit;
        }
        return hit;
      }

      // Wall velocity at the contact point (from spinning).
      const wvx = -uy * this.radius * this.omega;
      const wvy = ux * this.radius * this.omega;

      // Which side of the wall the ball belongs on: where it was before this step, so a ball shoved
      // across the wall (by another ball) is put back instead of slipping through.
      const pd = ball.px !== undefined ? Math.hypot(ball.px - this.cx, ball.py - this.cy) : d;
      const wasInside = Math.abs(pd - this.radius) < half ? d < this.radius : pd < this.radius;
      if (wasInside) {
        // Ball is inside: push it back in.
        const target = this.radius - half - ball.r;
        ball.x = this.cx + ux * target;
        ball.y = this.cy + uy * target;
        return reflect(ball, -ux, -uy, restitution, wvx, wvy);
      }
      const target = this.radius + half + ball.r;
      ball.x = this.cx + ux * target;
      ball.y = this.cy + uy * target;
      return reflect(ball, ux, uy, restitution, wvx, wvy);
    },

    draw(ctx, color, glow) {
      if (!this.alive) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = this.thickness;
      ctx.lineCap = 'round';
      if (glow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = glow;
      }
      ctx.beginPath();
      if (this.gapSpan > 0) {
        const start = this.gapStart + this.gapSpan;
        ctx.arc(this.cx, this.cy, this.radius, start, start + (TAU - this.gapSpan));
      } else {
        ctx.arc(this.cx, this.cy, this.radius, 0, TAU);
      }
      ctx.stroke();
      ctx.restore();
    },
  };
  return arc;
}
