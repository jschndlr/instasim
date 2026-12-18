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

    for (const p of sim.particles) {
      const fade = 1 - p.age / p.life;
      tctx.globalAlpha = Math.max(0, fade);
      tctx.fillStyle = ballColor({ hue: p.hue, sat: 90, light: 65 });
      tctx.beginPath();
      tctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * fade), 0, Math.PI * 2);
      tctx.fill();
    }
    tctx.globalAlpha = 1;

    ctx.fillStyle = sim.background ?? v.background;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.trail, 0, 0);
    sim.boundary.draw(ctx, v);
    for (const o of sim.objects) o.draw(ctx, v);
    if (v.showHealth) this.drawHealth(sim);
    if (v.showNames) this.drawNames(sim);
    this.drawFloaters(sim);
    if (sim.flash) {
      const k = 1 - (sim.time - sim.flash.at) / sim.flash.seconds;
      if (k > 0) {
        ctx.save();
        ctx.globalAlpha = k * 0.85;
        ctx.fillStyle = sim.flash.color;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }
    this.drawText(sim);
    this.drawMessages(sim);
    this.drawEndScreen(sim);
  }

  fill(sim, text) {
    return sim.formatText(text);
  }

  drawHealth(sim) {
    const { ctx } = this;
    for (const b of sim.balls) {
      if (b.dead || b.escaped) continue;
      const w = Math.max(60, b.r * 2), h = 12;
      const x = b.x - w / 2, y = b.y - b.r * (b.aspect ?? 1) - h - 10;
      const k = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = `hsl(${k * 120} 85% 50%)`; // green → yellow → red
      ctx.fillRect(x, y, w * k, h);
    }
  }

  drawFloaters(sim) {
    const { ctx } = this;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(44);
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    for (const f of sim.floaters) {
      const t = (sim.time - f.at) / 0.9;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = f.heal ? '#5cff7a' : '#ff5050';
      const y = f.y - 30 - t * 80;
      ctx.strokeText(f.text, f.x, y);
      ctx.fillText(f.text, f.x, y);
    }
    ctx.restore();
  }

  drawNames(sim) {
    const { ctx } = this;
    const v = sim.config.visuals;
    ctx.save();
    ctx.font = font(v.nameSize);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = Math.max(3, v.nameSize / 8);
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineJoin = 'round';
    for (const b of sim.balls) {
      if (!b.name || b.dead) continue;
      const y = b.y + b.r * (b.aspect ?? 1) + 8;
      // Keep the label on screen even when the ball is at the bottom edge.
      const ly = y + v.nameSize > this.canvas.height ? b.y - b.r * (b.aspect ?? 1) - 8 - v.nameSize : y;
      ctx.fillStyle = ballColor({ ...b, light: Math.max(b.light, 60) });
      ctx.strokeText(b.name, b.x, ly);
      ctx.fillText(b.name, b.x, ly);
    }
    ctx.restore();
  }

  drawMessages(sim) {
    const { ctx } = this;
    const W = this.canvas.width, H = this.canvas.height;
    for (const m of sim.messages) {
      const t = sim.time - m.at;
      // Pop in: overshoot a little, then settle.
      const scale = m.pop ? (t < 0.25 ? easeOutBack(t / 0.25) : 1) : 1;
      const fade = m.seconds ? Math.min(1, (m.at + m.seconds - sim.time) / 0.3) : 1;
      const y = m.position === 'top' ? H * 0.2 : m.position === 'bottom' ? H * 0.8 : H / 2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.translate(W / 2, y);
      ctx.scale(scale, scale);
      ctx.font = font(m.size);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(4, m.size / 10);
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.fillStyle = m.color;
      ctx.lineJoin = 'round';
      wrapText(ctx, this.fill(sim, m.text), 0, 0, W - 100, m.size * 1.1, true);
      ctx.restore();
    }
  }

  drawEndScreen(sim) {
    const e = sim.endScreen;
    if (!e) return;
    const { ctx } = this;
    const W = this.canvas.width, H = this.canvas.height;
    const t = Math.min(1, (sim.time - e.at) / 0.4);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${e.dim * t})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = t;
    ctx.translate(W / 2, H / 2);
    const s = easeOutBack(t);
    ctx.scale(s, s);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(e.size);
    ctx.fillStyle = e.color;
    ctx.lineWidth = Math.max(4, e.size / 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineJoin = 'round';
    wrapText(ctx, this.fill(sim, e.text), 0, -e.size * 0.3, W - 100, e.size * 1.1, true);
    if (e.subtext) {
      ctx.font = font(Math.round(e.size * 0.4));
      wrapText(ctx, this.fill(sim, e.subtext), 0, e.size * 1.1, W - 100, e.size * 0.5, true);
    }
    ctx.restore();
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
    const title = sim.titleText ?? v.title;
    const counter = sim.counterText ?? v.counter;
    if (title) {
      ctx.font = font(v.textSize);
      wrapText(ctx, this.fill(sim, title), W / 2, 260, W - 120, v.textSize * 1.15);
    }
    if (counter) {
      const text = this.fill(sim, counter);
      ctx.font = font(Math.round(v.textSize * 0.85));
      ctx.fillText(text, W / 2, this.canvas.height - 300);
    }
    ctx.restore();
  }
}

const font = (size) => `800 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;

function easeOutBack(t) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, outline = false) {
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
  lines.forEach((l, i) => {
    const ly = y + (i - (lines.length - 1) / 2) * lineHeight;
    if (outline) ctx.strokeText(l, x, ly);
    ctx.fillText(l, x, ly);
  });
}
