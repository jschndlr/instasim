import { Sim, FPS } from './engine/sim.js';
import { Renderer } from './engine/render.js';
import { SoundDesigner, playNote, createMaster } from './engine/audio.js';
import { sections, normalizeConfig, defaultsFor } from './engine/schema.js';
import { createRng } from './engine/rng.js';
import { boundaries } from './boundaries/index.js';
import { rules } from './rules/index.js';
import { allPresets, loadUserPresets, saveUserPresets } from './presets/store.js';
import { control, randomValue } from './ui/controls.js';
import { loadSprite } from './engine/sprites.js';

const $ = (id) => document.getElementById(id);
const CURRENT_KEY = 'instasim.current.v1';

const canvas = $('view');
const renderer = new Renderer(canvas);

const state = {
  config: null,
  presetName: null, // name of the preset the config came from
  sim: null,
  sound: null,
  audioRng: null,
  playing: false,
  muted: false,
  locks: new Set(),
  exporting: false,
};

let audioCtx = null;
let master = null;

const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- simulation lifecycle ----------

function restart() {
  state.sim = new Sim(state.config, boundaries, rules);
  resetSound();
  renderer.reset();
  renderer.draw(state.sim);
  updateClock();
  persistCurrent();
}

function resetSound() {
  state.sound = new SoundDesigner(state.config.audio);
  state.audioRng = createRng(`${state.config.seed}-audio`).next;
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    master = createMaster(audioCtx);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function setPlaying(on) {
  state.playing = on;
  $('play').textContent = on ? '❚❚' : '▶';
  if (on) ensureAudio();
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.playing && !state.exporting) {
    acc += dt;
    let steps = 0;
    while (acc >= 1 / FPS && steps < 4) {
      state.sim.step(1 / FPS);
      const notes = state.sound.notesFor(state.sim.drainEvents(), state.audioRng);
      if (!state.muted && audioCtx) {
        for (const n of notes) playNote(audioCtx, master, audioCtx.currentTime + 0.01, n, state.config.audio.volume);
      }
      acc -= 1 / FPS;
      steps++;
      if (state.sim.time >= state.config.duration) {
        if ($('loop').checked) restart();
        else setPlaying(false);
        break;
      }
    }
    if (steps === 4) acc = 0; // too slow to keep up; don't spiral
    renderer.draw(state.sim);
    updateClock();
  } else {
    acc = 0;
  }
  requestAnimationFrame(frame);
}

function updateClock() {
  const t = state.sim.time;
  $('clock').textContent = `${t.toFixed(1)}s`;
  $('progress-bar').style.width = `${Math.min(100, (t / state.config.duration) * 100)}%`;
}

// ---------- settings panel ----------

async function onSetting(section, key, value) {
  if (section === 'balls' && key === 'sprite') {
    // The hitbox follows the image's shape, so learn its aspect ratio before restarting.
    const sprite = await loadSprite(value);
    if (!sprite) return alert('Could not load that image.');
    state.config.balls.spriteAspect = sprite.aspect;
    state.config[section][key] = value;
    markDirty();
    renderPanel();
    restart();
    return;
  }
  state.config[section][key] = value;
  markDirty();
  if (section === 'visuals') {
    renderer.draw(state.sim);
    persistCurrent();
  } else if (section === 'audio') {
    resetSound();
    persistCurrent();
  } else {
    restart();
  }
}

function lockOpts(path) {
  return {
    locked: state.locks.has(path),
    onToggleLock: () => {
      if (state.locks.has(path)) state.locks.delete(path);
      else state.locks.add(path);
      return state.locks.has(path);
    },
  };
}

function section(title, open = true) {
  const d = document.createElement('details');
  d.open = open;
  const s = document.createElement('summary');
  s.textContent = title;
  d.append(s);
  return d;
}

function renderPanel() {
  const root = $('sections');
  const openState = {};
  for (const d of root.querySelectorAll('details')) openState[d.dataset.key] = d.open;
  root.innerHTML = '';
  const add = (key, el) => {
    el.dataset.key = key;
    if (key in openState) el.open = openState[key];
    root.append(el);
  };
  const cfg = state.config;

  // Run
  const run = section('Run');
  run.append(
    control('duration', { type: 'number', label: 'Length (seconds)', min: 5, max: 90, step: 1 }, cfg.duration, (v) => {
      cfg.duration = v;
      markDirty();
      updateClock();
      persistCurrent();
    }),
    control('seed', { type: 'text', label: 'Seed (same seed = same video)' }, String(cfg.seed), (v) => {
      cfg.seed = v;
      markDirty();
      restart();
    }),
  );
  add('run', run);

  // Boundary
  const bnd = section('Boundary');
  const bDef = boundaries[cfg.boundary.type];
  bnd.append(
    control('type', { type: 'select', label: 'Shape', options: Object.keys(boundaries), labels: Object.fromEntries(Object.values(boundaries).map((b) => [b.id, b.label])) }, cfg.boundary.type, (v) => {
      cfg.boundary = { type: v, ...defaultsFor(boundaries[v].params) };
      markDirty();
      restart();
      renderPanel();
    }),
  );
  for (const [k, def] of Object.entries(bDef.params)) {
    bnd.append(control(k, def, cfg.boundary[k], (v) => onSetting('boundary', k, v), lockOpts(`boundary.${k}`)));
  }
  add('boundary', bnd);

  // Rules
  const rl = section('Rules');
  cfg.rules.forEach((rule, i) => {
    const def = rules[rule.type];
    const card = document.createElement('div');
    card.className = 'rule';
    const head = document.createElement('div');
    head.className = 'rule-head';
    const en = document.createElement('input');
    en.type = 'checkbox';
    en.checked = rule.enabled !== false;
    en.title = 'Turn this rule on or off';
    en.addEventListener('change', () => {
      rule.enabled = en.checked;
      markDirty();
      restart();
    });
    const name = document.createElement('span');
    name.textContent = def.label;
    const rm = document.createElement('button');
    rm.textContent = '✕';
    rm.title = 'Remove rule';
    rm.addEventListener('click', () => {
      cfg.rules.splice(i, 1);
      markDirty();
      restart();
      renderPanel();
    });
    head.append(en, name, rm);
    card.append(head);
    for (const [k, pdef] of Object.entries(def.params)) {
      card.append(
        control(k, pdef, rule[k], (v) => {
          rule[k] = v;
          markDirty();
          restart();
        }, lockOpts(`rules.${i}.${k}`)),
      );
    }
    rl.append(card);
  });
  const addRow = document.createElement('div');
  addRow.className = 'add-rule';
  const pick = document.createElement('select');
  for (const r of Object.values(rules)) {
    const o = document.createElement('option');
    o.value = r.id;
    o.textContent = r.label;
    pick.append(o);
  }
  const addBtn = document.createElement('button');
  addBtn.textContent = '+ Add rule';
  addBtn.addEventListener('click', () => {
    cfg.rules.push({ type: pick.value, enabled: true, ...defaultsFor(rules[pick.value].params) });
    markDirty();
    restart();
    renderPanel();
  });
  addRow.append(pick, addBtn);
  rl.append(addRow);
  add('rules', rl);

  // Shared sections
  for (const [key, sec] of Object.entries(sections)) {
    const d = section(sec.label, key !== 'world');
    for (const [k, def] of Object.entries(sec.params)) {
      const el = control(k, def, cfg[key][k], (v) => onSetting(key, k, v), lockOpts(`${key}.${k}`));
      if (el) d.append(el);
    }
    add(key, d);
  }
}

// ---------- presets ----------

function refreshPresetSelect() {
  const sel = $('preset-select');
  sel.innerHTML = '';
  for (const p of allPresets()) {
    const o = document.createElement('option');
    o.value = p.name;
    o.textContent = p.builtin ? `★ ${p.name}` : p.name;
    sel.append(o);
  }
  if (state.presetName) sel.value = state.presetName;
}

function loadConfig(raw, presetName) {
  state.config = normalizeConfig(clone(raw), boundaries, rules);
  state.presetName = presetName;
  state.locks.clear();
  setDirty(false);
  refreshPresetSelect();
  renderPanel();
  restart();
  if (state.config.balls.look === 'sprite') loadSprite(state.config.balls.sprite).then(() => renderer.draw(state.sim));
}

function markDirty() {
  setDirty(true);
}

function setDirty(on) {
  state.dirty = on;
  $('preset-save').textContent = on ? 'Save •' : 'Save';
}

function isBuiltin(name) {
  return allPresets().some((p) => p.builtin && p.name === name);
}

function saveAs(name) {
  const list = loadUserPresets().filter((p) => p.name !== name);
  const cfg = clone(state.config);
  cfg.name = name;
  list.push(cfg);
  saveUserPresets(list);
  state.config.name = name;
  state.presetName = name;
  setDirty(false);
  refreshPresetSelect();
  persistCurrent();
}

function promptName(suggestion) {
  let name = prompt('Preset name:', suggestion);
  if (!name) return null;
  name = name.trim();
  if (isBuiltin(name)) name += ' (copy)';
  return name;
}

function persistCurrent() {
  localStorage.setItem(CURRENT_KEY, JSON.stringify({ config: state.config, presetName: state.presetName }));
}

// ---------- randomize ----------

function randomize() {
  const rnd = Math.random;
  const cfg = state.config;
  const roll = (obj, params, prefix) => {
    for (const [k, def] of Object.entries(params)) {
      if (def.noRandom || state.locks.has(`${prefix}.${k}`)) continue;
      const v = randomValue(def, rnd);
      if (v !== undefined) obj[k] = v;
    }
  };
  roll(cfg.boundary, boundaries[cfg.boundary.type].params, 'boundary');
  cfg.rules.forEach((r, i) => roll(r, rules[r.type].params, `rules.${i}`));
  roll(cfg.balls, sections.balls.params, 'balls');
  roll(cfg.world, sections.world.params, 'world');
  roll(cfg.visuals, sections.visuals.params, 'visuals');
  roll(cfg.audio, sections.audio.params, 'audio');
  if (!state.locks.has('seed')) cfg.seed = Math.floor(Math.random() * 1e6);
  markDirty();
  renderPanel();
  restart();
}

// ---------- export ----------

async function doExport() {
  if (state.exporting) return;
  state.exporting = true;
  const wasPlaying = state.playing;
  setPlaying(false);
  let cancelled = false;
  $('export-status').hidden = false;
  $('export').disabled = true;
  $('export-cancel').onclick = () => (cancelled = true);
  try {
    const { exportMp4 } = await import('./engine/export.js');
    const blob = await exportMp4(clone(state.config), boundaries, rules, {
      onProgress: (p, label) => {
        $('export-label').textContent = `${label}… ${Math.round(p * 100)}%`;
        $('export-bar').style.width = `${p * 100}%`;
      },
      shouldContinue: () => !cancelled,
    });
    if (blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const slug = (state.config.name || 'instasim').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.download = `${slug}-seed${state.config.seed}.mp4`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }
  } catch (err) {
    console.error(err);
    alert(`Export failed: ${err.message}`);
  } finally {
    state.exporting = false;
    $('export-status').hidden = true;
    $('export').disabled = false;
    $('export-bar').style.width = '0';
    if (wasPlaying) setPlaying(true);
  }
}

// ---------- wiring ----------

$('play').addEventListener('click', () => {
  if (!state.playing && state.sim.time >= state.config.duration) restart();
  setPlaying(!state.playing);
});
$('restart').addEventListener('click', () => {
  restart();
  setPlaying(true);
});
$('mute').addEventListener('click', () => {
  state.muted = !state.muted;
  $('mute').textContent = state.muted ? '🔇' : '🔊';
});
$('new-seed').addEventListener('click', () => {
  state.config.seed = Math.floor(Math.random() * 1e6);
  markDirty();
  renderPanel();
  restart();
});
$('randomize').addEventListener('click', randomize);
$('export').addEventListener('click', doExport);

$('preset-select').addEventListener('change', (e) => {
  const p = allPresets().find((x) => x.name === e.target.value);
  if (p) loadConfig(p, p.name);
});
$('preset-save').addEventListener('click', () => {
  if (!state.presetName || isBuiltin(state.presetName)) {
    const name = promptName(state.config.name);
    if (name) saveAs(name);
  } else saveAs(state.presetName);
});
$('preset-saveas').addEventListener('click', () => {
  const name = promptName(`${state.config.name} 2`);
  if (name) saveAs(name);
});
$('preset-delete').addEventListener('click', () => {
  if (!state.presetName || isBuiltin(state.presetName)) return alert('Built-in presets can’t be deleted.');
  if (!confirm(`Delete preset "${state.presetName}"?`)) return;
  saveUserPresets(loadUserPresets().filter((p) => p.name !== state.presetName));
  const first = allPresets()[0];
  loadConfig(first, first.name);
});
$('json-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state.config, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(state.config.name || 'preset').replace(/[^\w-]+/g, '-')}.json`;
  a.click();
});
$('json-import').addEventListener('click', () => $('json-file').click());
$('json-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const cfg = JSON.parse(await file.text());
    loadConfig(cfg, null);
    markDirty();
  } catch (err) {
    alert(`Couldn't read that file: ${err.message}`);
  }
  e.target.value = '';
});

window.addEventListener('keydown', (e) => {
  if (e.target.matches('input[type=text], input[type=number], select')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    $('play').click();
  } else if (e.key === 'r') {
    $('restart').click();
  }
});

// Start with whatever was open last time, or the first preset.
try {
  const saved = JSON.parse(localStorage.getItem(CURRENT_KEY));
  if (saved?.config) {
    loadConfig(saved.config, saved.presetName);
  } else throw new Error();
} catch {
  const first = allPresets()[0];
  loadConfig(first, first.name);
}
requestAnimationFrame(frame);

// Handy for poking at things from the browser console.
window.instasim = { state, restart };
