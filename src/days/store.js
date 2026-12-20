// Series ("Day N of ...") are saved in the browser. Each one keeps its world, its day number and the
// last few locked-in days so a mistake can be undone. Download a backup now and then: browser storage
// can be cleared.

import { createRng } from '../engine/rng.js';
import { scenes, sceneDefaults, optionDefaults } from './scenes/index.js';

const KEY = 'instasim.days.v1';
const HISTORY = 10;

export function defaultDraft(scene) {
  return { daysPassed: null, simDays: null, lapseSeconds: null, liveSeconds: 25, caption: '', dayLabel: '', take: 0, options: optionDefaults(scene), overlay: { title: true, stats: true, toasts: true } };
}

export function newWorld(scene, settings, seed) {
  return scene.create(settings, createRng(`${seed}-world`));
}

export function createSeries(sceneId, name) {
  const scene = scenes[sceneId];
  const seed = Math.random().toString(36).slice(2, 10); // only picks the seed; the world itself is seeded
  const settings = sceneDefaults(scene);
  return {
    id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    scene: sceneId,
    seed,
    settings,
    subtitle: '',
    timeScale: 1,
    day: 1,
    state: newWorld(scene, settings, seed),
    history: [],
    createdAt: Date.now(),
    lastLockedAt: null,
    draft: defaultDraft(scene),
  };
}

export function loadDb() {
  try {
    const db = JSON.parse(localStorage.getItem(KEY));
    if (db?.series) {
      for (const s of db.series) normalizeSeries(s);
      return db;
    }
  } catch {}
  return { series: [], currentId: null };
}

export function normalizeSeries(s) {
  const scene = scenes[s.scene];
  if (!scene) throw new Error(`Unknown scene "${s.scene}"`);
  s.settings = { ...sceneDefaults(scene), ...s.settings };
  s.draft = { ...defaultDraft(scene), ...s.draft };
  s.draft.options = { ...optionDefaults(scene), ...s.draft.options };
  s.history ??= [];
  s.timeScale ??= 1;
  return s;
}

export function saveDb(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch (e) {
    console.error(e);
    return false;
  }
}

// Calendar days between the last lock-in and today (in local time), at least 1.
export function daysSinceLock(series, now = new Date()) {
  if (!series.lastLockedAt) return 0;
  const a = new Date(series.lastLockedAt);
  const d0 = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((d1 - d0) / 86400000));
}

export function effectiveDraft(series) {
  const d = series.draft;
  const daysPassed = d.daysPassed ?? daysSinceLock(series);
  return { ...d, daysPassed, simDays: d.simDays ?? daysPassed * series.timeScale };
}

export function lockIn(series, finalState, plan) {
  series.history.push({ day: series.day, state: series.state, lockedAt: series.lastLockedAt });
  while (series.history.length > HISTORY) series.history.shift();
  series.state = finalState;
  series.day = plan.day;
  series.lastLockedAt = Date.now();
  const scene = scenes[series.scene];
  const keep = { feed: series.draft.options.feed, names: series.draft.options.names };
  series.draft = { ...defaultDraft(scene), liveSeconds: series.draft.liveSeconds, overlay: series.draft.overlay };
  series.draft.options = { ...series.draft.options, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined)) };
}

export function undoLock(series) {
  const prev = series.history.pop();
  if (!prev) return false;
  series.state = prev.state;
  series.day = prev.day;
  series.lastLockedAt = prev.lockedAt;
  return true;
}
