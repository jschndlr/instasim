// One daily clip ("episode") of a long-running series.
//
// A clip has two parts:
//   1. Time-lapse: the world fast-forwards through the simulated days since the last clip,
//      with the day counter ticking up. Skipped when no time passes.
//   2. Live: a real-time look at the world as it is today, with the "DAY N" title.
//
// The same Episode class drives the preview, the MP4 export and "Lock in": all three run the exact
// same steps with the same seed, so the saved world is exactly what the clip showed.

import { createRng } from '../engine/rng.js';
import { drawPixelText, wrapChars } from './pixelFont.js';

export const FPS = 60;
export const W = 1080;
export const H = 1920;

const clone = (o) => JSON.parse(JSON.stringify(o));
const easeInOut = (t) => 0.5 - Math.cos(Math.PI * t) / 2;

// Default time-lapse length: longer skips get a bit more time, capped at 10 s.
export const autoLapseSeconds = (simDays) => (simDays > 0 ? Math.min(10, 3 + Math.sqrt(simDays) * 1.5) : 0);

export function planEpisode(series, draft) {
  const daysPassed = Math.max(0, Math.round(draft.daysPassed ?? 1));
  const simDays = Math.max(0, Number(draft.simDays ?? daysPassed * (series.timeScale ?? 1)));
  const lapseSeconds = simDays > 0 ? Number(draft.lapseSeconds || autoLapseSeconds(simDays)) : 0;
  return {
    fromDay: series.day,
    day: draft.dayLabel ? Number(draft.dayLabel) : series.day + daysPassed,
    daysPassed,
    simDays,
    lapseSeconds,
    liveSeconds: Math.max(3, Number(draft.liveSeconds ?? 25)),
    caption: draft.caption ?? '',
    take: draft.take ?? 0,
    options: { ...(draft.options ?? {}) },
    overlay: { title: true, stats: true, toasts: true, ...(draft.overlay ?? {}) },
  };
}

export class Episode {
  constructor(scene, series, plan) {
    this.scene = scene;
    this.series = series;
    this.settings = series.settings;
    this.plan = plan;
    this.state = clone(series.state);
    scene.upgrade?.(this.state); // worlds saved by an older version gain whatever is new
    this.rng = createRng(`${series.seed}|${this.state.hours.toFixed(4)}|${plan.simDays}|${plan.take}`);
    this.startHours = this.state.hours;
    this.endHours = this.startHours + plan.simDays * 24;
    this.lapseFrames = plan.simDays > 0 ? Math.max(1, Math.round(plan.lapseSeconds * FPS)) : 0;
    this.liveFrames = Math.round(plan.liveSeconds * FPS);
    this.totalFrames = this.lapseFrames + this.liveFrames;
    this.frame = 0;
    this.toasts = [];
    this.hiddenToasts = 0;
    this.counts = {}; // events counted during the time-lapse, for the "since last time" line
    this.punchFrame = this.lapseFrames; // when the big title lands
    this.dayShown = plan.fromDay;
    this.state.fx = this.state.fx ?? {};
    scene.prepare?.(this.state, this.settings, this.rng);
  }

  get done() {
    return this.frame >= this.totalFrames;
  }

  get seconds() {
    return this.totalFrames / FPS;
  }

  get inLapse() {
    return this.frame < this.lapseFrames;
  }

  // Advance one frame. Returns the notes to play for this frame ([{type, freq, gain}]).
  step() {
    const { scene, state, rng, settings } = this;
    const f = this.frame;
    const dt = 1 / FPS;
    const events = [];
    const emit = (e) => events.push(e);
    const notes = [];

    if (f < this.lapseFrames) {
      const before = state.hours;
      const target = f === this.lapseFrames - 1
        ? this.endHours
        : this.startHours + (this.endHours - this.startHours) * easeInOut((f + 1) / this.lapseFrames);
      scene.tick(state, target - state.hours, rng, emit, settings);
      state.hours = target;
      const progress = (target - this.startHours) / (this.endHours - this.startHours);
      const day = this.plan.fromDay + Math.floor(progress * (this.plan.day - this.plan.fromDay) + 1e-9);
      if (day !== this.dayShown) {
        this.dayShown = day;
        notes.push({ type: 'beep', freq: 880, gain: 0.5 });
      }
      scene.animate(state, dt, rng, emit, settings, { lapse: true, hoursPerSecond: (target - before) / dt, t: f / FPS });
      for (const e of events) this.counts[e.type] = (this.counts[e.type] ?? 0) + (e.amount ?? 1);
    } else {
      const liveF = f - this.lapseFrames;
      if (liveF === 0) {
        this.dayShown = this.plan.day;
        if (this.lapseFrames > 0) notes.push({ type: 'boom', freq: 110, gain: 0.6 });
        scene.startLive?.(state, rng, emit, settings, this.plan.options, this.plan);
      }
      scene.tick(state, dt / 3600, rng, emit, settings);
      scene.animate(state, dt, rng, emit, settings, { lapse: false, hoursPerSecond: 1 / 3600, t: liveF / FPS });
    }

    for (const e of events) {
      const d = scene.describe?.(e, state, { lapse: f < this.lapseFrames }, settings);
      if (!d) continue;
      if (d.sound) notes.push(d.sound);
      if (d.text) this.addToast(d);
    }
    this.toasts = this.toasts.filter((t) => f - t.frame < t.life);
    this.frame++;
    return notes;
  }

  addToast(d) {
    const active = this.toasts.filter((t) => this.frame - t.frame < t.life);
    // During a fast time-lapse only a few toasts fit; drop routine ones when the screen is busy.
    if (active.length >= 4 && !d.important) {
      this.hiddenToasts++;
      return;
    }
    if (active.length >= 6) this.toasts.shift();
    this.toasts.push({ text: d.text, color: d.color ?? '#fff', frame: this.frame, life: Math.round((d.important ? 2.6 : 1.6) * FPS) });
  }

  // Run to the end without drawing (used by Lock in and by tests). Returns the final world state.
  runToEnd() {
    while (!this.done) this.step();
    return this.finalState();
  }

  finalState() {
    const s = clone(this.state);
    s.hours = this.endHours; // the live part's few seconds don't shift the time of day over months
    this.scene.cleanup?.(s, this.settings);
    delete s.fx; // cosmetic only: particles, bubbles, swimming paths are rebuilt next time
    return s;
  }

  // ---------- drawing ----------

  draw(ctx, cache) {
    const view = { cache, t: this.frame / FPS, lapse: this.inLapse, frame: this.frame };
    this.scene.draw(ctx, this.state, view, this.settings);
    if (this.plan.overlay.stats) this.scene.drawHud?.(ctx, this.state, view, this.settings);
    this.drawOverlay(ctx);
  }

  text(ctx, str, x, y, size, color, align = 'center') {
    if (this.scene.font === 'pixel') {
      const px = Math.max(2, Math.round(size / 7));
      drawPixelText(ctx, str, x, y, px, color, { align, shadow: '#000a' });
      return;
    }
    ctx.save();
    ctx.font = `800 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, size / 7);
    ctx.strokeStyle = '#000b';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  // Split text into lines that fit the 1080 px width at this size.
  lines(str, size) {
    if (this.scene.font === 'pixel') return wrapChars(str, Math.floor(1020 / (6 * Math.max(2, Math.round(size / 7)))));
    return wrapChars(str, Math.floor(1700 / size));
  }

  drawOverlay(ctx) {
    const { plan, scene } = this;
    const f = this.frame;
    const pixel = scene.font === 'pixel';
    let y = 80;

    if (plan.overlay.title) {
      // Big "DAY N". It punches in when the time-lapse ends.
      const sincePunch = f - this.punchFrame;
      let size = 140;
      if (this.lapseFrames > 0 && sincePunch >= 0 && sincePunch < 12) size = 140 * (1 + 0.35 * (1 - sincePunch / 12));
      if (pixel) size = Math.round(size / 7 / 3) * 3 * 7; // keep pixel font on a clean grid
      const dayText = `DAY ${this.dayShown}`;
      this.text(ctx, pixel ? dayText : `Day ${this.dayShown}`, W / 2, y + (140 - size) / 2, size, '#fff');
      y += 170;
      const sub = this.series.subtitle || scene.defaultSubtitle || '';
      for (const line of this.lines(sub, 46)) {
        this.text(ctx, line, W / 2, y, 46, '#ffe9a8');
        y += 60;
      }
    }

    if (this.inLapse) {
      if (Math.floor(f / 20) % 2 === 0) this.text(ctx, `>> ${scene.lapseLabel?.(plan) ?? 'TIME-LAPSE'}`, W / 2, y + 6, 40, '#9fe7ff');
      y += 64;
    } else if (this.lapseFrames > 0) {
      const line = scene.summary?.(this.counts, plan);
      if (line) {
        for (const l of this.lines(line, 36)) {
          this.text(ctx, l, W / 2, y + 6, 36, '#b8ffb0');
          y += 50;
        }
      }
    }

    if (!this.inLapse && plan.caption) {
      y += 16;
      for (const l of this.lines(plan.caption, 46)) {
        this.text(ctx, l, W / 2, y, 46, '#fff');
        y += 62;
      }
    }

    if (plan.overlay.toasts) {
      y += 24;
      for (const t of this.toasts) {
        const age = (f - t.frame) / t.life;
        ctx.globalAlpha = age > 0.8 ? (1 - age) / 0.2 : 1;
        this.text(ctx, t.text, W / 2, y, 38, t.color);
        ctx.globalAlpha = 1;
        y += 54;
      }
    }
  }
}
