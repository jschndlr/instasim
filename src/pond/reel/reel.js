// A reel of the pond: a time-lapse, then a calm live part. It is an Episode, the same class the
// "Day 1 of" clips use, so preview, export and "keep this ending" all play out exactly the same.
import { Episode, planEpisode, FPS, W, H } from '../../days/episode.js';
import pond, { dayOfYear } from '../sim/pond.js';
import { koiLength } from '../sim/koi.js';
import { lightFacts } from '../sim/light.js';

export { FPS, W, H };
const mod = (a, n) => ((a % n) + n) % n;
export const dayOf = (hours) => Math.floor(hours / 24 + 1e-9) + 1;

export const SEASONS = { spring: 110, summer: 201, autumn: 293, winter: 19 };
export const SKIPS = [['0', 'No days'], ['1', '1 day'], ['7', '1 week'], ['30', '1 month'], ['91', '3 months'], ['365', '1 year'], ['1825', '5 years'],
  ['spring', 'Until spring'], ['summer', 'Until summer'], ['autumn', 'Until autumn'], ['winter', 'Until winter'], ['custom', 'Other']];
export const TIMES = [['same', 'As it comes'], ['sunrise', 'Sunrise'], ['noon', 'Midday'], ['sunset', 'Sunset'], ['night', 'Night']];
export const EVENTS = [['none', 'Just the koi'], ['feed', 'Feeding time'], ['frog', 'Frog'], ['turtle', 'Turtle'], ['rain', 'Rain'], ['surprise', 'Surprise me'], ['natural', 'Whatever comes']];

export const defaultDraft = () => ({
  from: 'now', skip: '30', days: 10, time: 'same', lapseSeconds: null, liveSeconds: 20, event: 'feed',
  subtitle: '', caption: '', day: null, take: 0, title: true, stats: true, toasts: true, music: true,
});

// The hour for a time of day. The sun rises and sets at a different hour through the year.
export function hourFor(time, doy) {
  if (time === 'noon') return 12;
  if (time === 'night') return 22.5;
  const from = time === 'sunrise' ? 3 : 12;
  let best = from;
  for (let h = from; h < from + 11; h += 0.1) {
    const f = lightFacts(h, doy);
    // Low sun, but still up, so there is colour and long light.
    if (Math.abs(f.sun.elev - 0.16) < Math.abs(lightFacts(best, doy).sun.elev - 0.16)) best = h;
  }
  return best;
}

export function planReel(state, draft) {
  const start = state.hours;
  const season = SEASONS[draft.skip];
  const days = season ? Math.ceil(mod(season - dayOfYear(start), 365)) || 365 : Math.max(0, Math.round(Number(draft.skip === 'custom' ? draft.days : draft.skip) || 0));
  let end = start + days * 24;
  if (draft.time !== 'same') {
    end = Math.floor(end / 24) * 24 + hourFor(draft.time, dayOfYear(end));
    if (end < start - 0.05) end += 24;
  }
  const simDays = end - start < 0.05 ? 0 : (end - start) / 24;
  const passed = dayOf(start + simDays * 24) - dayOf(start);
  const from = draft.day ? Math.max(1, draft.day - passed) : dayOf(start);
  const plan = planEpisode({ day: from, timeScale: 1 }, {
    daysPassed: passed, simDays, lapseSeconds: draft.lapseSeconds, liveSeconds: draft.liveSeconds, dayLabel: draft.day || '',
    caption: draft.caption, take: draft.take, overlay: { title: draft.title, stats: draft.stats, toasts: draft.toasts },
  });
  return plan;
}

const span = (days) => {
  const [n, unit] = days >= 700 ? [days / 365, 'year'] : days >= 360 ? [1, 'year'] : days >= 56 ? [days / 30.4, 'month'] : days >= 28 ? [1, 'month'] : days >= 1 ? [days, 'day'] : [days * 24, 'hour'];
  const r = Math.max(1, Math.round(n));
  return `${r} ${unit}${r === 1 ? '' : 's'}`;
};

function softText(ctx, str, x, y, size, color, align = 'center') {
  ctx.save();
  ctx.font = `650 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(0,20,25,.75)';
  for (const blur of [size * 0.45, size * 0.12]) { // a wide haze and a tight edge, so it reads on snow too
    ctx.shadowBlur = blur;
    ctx.fillText(str, x, y);
  }
  ctx.restore();
}

class PondReel extends Episode {
  text(...args) {
    softText(...args);
  }
}

// How far the sun moves in the time-lapse. Whole days are left out when they would strobe.
export function lightSpan(hours, seconds) {
  if (hours <= 24 || hours <= seconds * 3) return hours;
  const rest = mod(hours, 24);
  return rest + 24 * Math.max(0, Math.floor((seconds * 3 - rest) / 24));
}

// Food lands between the two biggest koi and away from the edges, so the feeding is soon under way and in view.
function between(koi) {
  const [a, b = a] = koi.slice().sort((p, q) => koiLength(q) - koiLength(p));
  const mid = (k, most) => Math.min(most, Math.max(-most, (a[k] + b[k]) / 2));
  return { x: mid('x', 0.5), z: mid('z', 1) };
}

// base: a packed pond. onEvent and paint belong to the picture; leave them out to only play it through.
export function makeReel(base, draft, sliders, { onEvent, paint } = {}) {
  const plan = planReel(base, draft);
  const natural = draft.event === 'natural';
  const settings = natural ? sliders : { ...sliders, visits: 0 };
  const start = base.hours;
  const end = start + plan.simDays * 24;
  const light = lightSpan(end - start, plan.lapseSeconds);
  let waiting = !natural && draft.event !== 'none';
  let reel = null;

  const scene = {
    ...pond,
    defaultSubtitle: 'in the life of my koi pond',
    animate(state, dt, rng, emit, set, info) {
      if (!natural) state.fx.nextFood = 1e9;
      if (info.lapse) info = { ...info, lightHours: end - light * (1 - (state.hours - start) / (end - start)) };
      else if (waiting && info.t >= 1.5) {
        waiting = false;
        const run = (id) => (id === 'feed' ? pond.feed(state, rng, between(state.koi)) : pond.trigger(state, id, rng, emit));
        let ids = [draft.event];
        if (draft.event === 'surprise') ids = ['feed', 'frog', 'turtle', 'rain'].map((id) => [rng.next(), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
        if (!ids.some(run)) reel.missed = draft.event;
      }
      pond.animate(state, dt, rng, emit, set, info);
    },
    describe(e, state) {
      onEvent?.(e);
      const said = pond.describe(e, state);
      const note = { kiss: ['drop', 520, 0.5], touch: ['drop', 900, 0.16], splash: ['drop', 260, 1] }[e.type];
      if (!note) return said;
      return { ...said, sound: { type: note[0], freq: note[1] * (1 + 0.25 * Math.sin((e.x ?? 0) * 40 + (e.z ?? 0) * 25)), gain: note[2] * Math.min(1, 0.4 + (e.power ?? 0.3)) } };
    },
    draw(ctx, state) {
      const canvas = paint?.(state);
      if (canvas) ctx.drawImage(canvas, 0, 0, W, H);
    },
    drawHud(ctx, state) {
      const { season } = state.fx;
      const names = state.koi.map((k) => `${k.name} ${Math.round(koiLength(k) * 100)} cm`);
      const lines = [];
      while (names.length) lines.push(names.splice(0, 3).join('   '));
      let y = H - 340 - lines.length * 46;
      softText(ctx, `${season.name[0].toUpperCase()}${season.name.slice(1)} · ${state.koi.length} koi`, W / 2, y, 40, '#ffe9b8');
      for (const l of lines) softText(ctx, l, W / 2, (y += 50), 34, '#fff');
    },
    lapseLabel: (p) => span(p.simDays),
    summary(counts) {
      const parts = [counts.born && `${counts.born} koi born`, counts.passed && `${counts.passed} passed away`].filter(Boolean);
      return `${span(plan.simDays)} later${parts.length ? `: ${parts.join(', ')}` : ''}`;
    },
  };
  reel = new PondReel(scene, { seed: 'pond-reel', day: plan.fromDay, settings, state: base, subtitle: draft.subtitle }, plan);
  reel.music = draft.music;
  reel.missed = null;
  return reel;
}
