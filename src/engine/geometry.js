export const TAU = Math.PI * 2;

export const normAngle = (a) => ((a % TAU) + TAU) % TAU;

// Is angle `a` inside the arc that starts at `start` and spans `span` radians (counter-clockwise)?
export function angleInArc(a, start, span) {
  return normAngle(a - start) <= span;
}

// Push a ball out of a point obstacle (used for wall end caps).
export function collidePoint(ball, px, py, pr, restitution) {
  const dx = ball.x - px, dy = ball.y - py;
  const dist = Math.hypot(dx, dy);
  const min = ball.r + pr;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist, ny = dy / dist;
  ball.x = px + nx * min;
  ball.y = py + ny * min;
  return reflect(ball, nx, ny, restitution, 0, 0);
}

// Collide a ball with a line segment. (wvx, wvy) is the wall's velocity at the contact point.
export function collideSegment(ball, ax, ay, bx, by, thickness, restitution, wvx = 0, wvy = 0) {
  const ex = bx - ax, ey = by - ay;
  const len2 = ex * ex + ey * ey;
  let t = ((ball.x - ax) * ex + (ball.y - ay) * ey) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + ex * t, cy = ay + ey * t;
  const dx = ball.x - cx, dy = ball.y - cy;
  const dist = Math.hypot(dx, dy);
  const min = ball.r + thickness / 2;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist, ny = dy / dist;
  ball.x = cx + nx * min;
  ball.y = cy + ny * min;
  return reflect(ball, nx, ny, restitution, wvx, wvy);
}

// Reflect the ball's velocity (relative to a moving wall) along normal n.
export function reflect(ball, nx, ny, restitution, wvx = 0, wvy = 0) {
  const rvx = ball.vx - wvx, rvy = ball.vy - wvy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return false; // already moving away
  ball.vx -= (1 + restitution) * vn * nx;
  ball.vy -= (1 + restitution) * vn * ny;
  return true;
}
