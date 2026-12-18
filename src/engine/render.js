import { ballColor } from './color.js';
import { getSprite, tinted } from './sprites.js';

// Draws a simulation onto a 1080x1920 canvas. Ball trails are kept on a separate
// layer so the walls and text stay crisp.
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.trail = document.createElement('canvas');
    this.trail.width = canvas.width;
    this.trail.height = canvas.height;
    this.tctx = this.trail.getContext('2d');
  }

  reset() {
    this.tctx.clearRect(0, 0, this.trail.width, this.trail.height);
  }

  draw(sim) {
    const { ctx, tctx } = this;
    const v = sim.config.visuals;
    const b = sim.config.balls;
    const W = this.canvas.width, H = this.canvas.height;

    // Fade the trail layer, then draw balls on it.
    tctx.save();
    tctx.globalCompositeOperation = 'destination-out';
    tctx.fillStyle = `rgba(0,0,0,${1 - v.trail})`;
    tctx.fillRect(0, 0, W, H);
    tctx.restore();

    const glow = v.glow && sim.balls.length < 150 ? v.glow : 0;
    const sprite = b.look === 'sprite' ? getSprite(b.sprite) : null;
    for (const ball of sim.balls) {
      const color = ballColor(ball);
      if (sprite) {
        // Round the hue so tinted copies can be cached.
        const img = b.spriteTint ? tinted(sprite, ballColor({ ...ball, hue: Math.round(ball.hue) })) : sprite.img;
        const w = ball.r * 2, h = w * sprite.aspect;
        tctx.save();
        if (glow) {
          tctx.shadowColor = color;
          tctx.shadowBlur = glow;
        }
        tctx.drawImage(img, ball.x - w / 2, ball.y - h / 2, w, h);
        tctx.restore();
        continue;
      }
      tctx.save();
      if (glow) {
        tctx.shadowColor = color;
        tctx.shadowBlur = glow;
      }
      tctx.fillStyle = color;
      tctx.beginPath();
      tctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      tctx.fill();
      tctx.restore();
      if (b.outline > 0) {
        tctx.lineWidth = b.outline;
        tctx.strokeStyle = b.outlineColor;
        tctx.stroke();
      }
    }

    ctx.fillStyle = v.background;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.trail, 0, 0);
    sim.boundary.draw(ctx, v);
    this.drawText(sim);
  }

  drawText(sim) {
    const { ctx } = this;
    const v = sim.config.visuals;
    const W = this.canvas.width;
    ctx.save();
    ctx.fillStyle = v.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    const font = (size) => `800 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    if (v.title) {
      ctx.font = font(v.textSize);
      wrapText(ctx, v.title, W / 2, 260, W - 120, v.textSize * 1.15);
    }
    if (v.counter) {
      const text = v.counter
        .replaceAll('{balls}', sim.stats.balls)
        .replaceAll('{escapes}', sim.stats.escapes)
        .replaceAll('{bounces}', sim.stats.bounces)
        .replaceAll('{corners}', sim.stats.corners)
        .replaceAll('{time}', sim.time.toFixed(1));
      ctx.font = font(Math.round(v.textSize * 0.85));
      ctx.fillText(text, W / 2, this.canvas.height - 300);
    }
    ctx.restore();
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * lineHeight));
}
