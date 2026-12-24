import { scenes } from './scenes/index.js';
import { Episode, planEpisode, autoLapseSeconds, FPS } from './episode.js';
import { loadDb, saveDb, createSeries, normalizeSeries, effectiveDraft, daysSinceLock, lockIn, undoLock, newWorld } from './store.js';
import { exportEpisode } from './exportClip.js';
import { playNote, createMaster } from '../engine/audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');

const db = loadDb();
const ui = { episode: null, cache: {}, playing: false, muted: false, exporting: false, cancel: false };
let audioCtx = null;
let master = null;

const series = () => db.series.find((s) => s.id === db.currentId);
const sceneOf = (s) => scenes[s.scene];
const persist = () => {
  if (!saveDb(db)) setStatusNote('⚠ Could not save in this browser (storage full?). Download a backup now.');
};

// ---------- episode lifecycle ----------

function makeEpisode() {
  const s = series();
  return new Episode(sceneOf(s), s, planEpisode(s, effectiveDraft(s)));
}

function rebuild() {
  const s = series();
  if (!s) return;
  ui.cache = ui.cache.scene === s.id ? ui.cache : { scene: s.id };
  ui.episode = makeEpisode();
  ui.episode.step();
  draw();
  renderStatus();
}

function draw() {
  ui.episode.draw(ctx, ui.cache);
  const ep = ui.episode;
  $('progress-bar').style.width = `${(ep.frame / ep.totalFrames) * 100}%`;
  $('clock').textContent = `${(ep.frame / FPS).toFixed(1)}s`;
}

function setPlaying(on) {
  ui.playing = on;
  $('play').textContent = on ? '❚❚' : '▶';
  if (on) {
    if (!audioCtx) {
      audioCtx = new AudioContext();
      master = createMaster(audioCtx);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (ui.playing && !ui.exporting && ui.episode) {
    acc += dt;
    let steps = 0;
    while (acc >= 1 / FPS && steps < 4) {
      acc -= 1 / FPS;
      steps++;
      if (ui.episode.done) {
        if ($('loop').checked) rebuild();
        else { setPlaying(false); break; }
      }
      const notes = ui.episode.step();
      if (!ui.muted && audioCtx) for (const n of notes) playNote(audioCtx, master, audioCtx.currentTime + 0.01, n, 0.8);
    }
    if (steps >= 4) acc = 0;
    draw();
  }
  requestAnimationFrame(frame);
}

// ---------- status + buttons ----------

let statusNote = '';
function setStatusNote(t) {
  statusNote = t;
  renderStatus();
}

function renderStatus() {
  const s = series();
  const el = $('status');
  if (!s) {
    el.innerHTML = '<div class="big">No series yet</div><div class="muted">Click “New series” to start a miner or a fish tank.</div>';
    $('lock').textContent = 'Lock in';
    return;
  }
  const ep = ui.episode;
  const plan = ep.plan;
  const since = s.lastLockedAt ? new Date(s.lastLockedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null;
  const sim = plan.simDays > 0 ? `skips ${+plan.simDays.toFixed(2)} simulated day${plan.simDays === 1 ? '' : 's'}` : 'no time skip';
  el.innerHTML = `
    <div class="big">This clip: Day ${plan.day}</div>
    <div class="muted">${ep.seconds.toFixed(1)} s · ${sim} · ${since ? `last locked in ${since} (Day ${s.day})` : 'first clip of this series'}</div>
    <div class="muted">${(sceneOf(s).stats?.(s.state) ?? '')}</div>
    ${statusNote ? `<div class="muted">${statusNote}</div>` : ''}`;
  $('lock').textContent = `✓ Lock in`;
  $('lock').title = `Save where Day ${plan.day} ends, so the next clip continues from there`;
  $('lock').classList.remove('armed');
}

// Buttons that do something big need a second click within 4 seconds.
function twoClick(btn, label, fn) {
  if (btn.dataset.armed) {
    delete btn.dataset.armed;
    btn.classList.remove('armed');
    fn();
    return;
  }
  const old = btn.textContent;
  btn.dataset.armed = '1';
  btn.classList.add('armed');
  btn.textContent = label;
  setTimeout(() => {
    if (btn.dataset.armed) {
      delete btn.dataset.armed;
      btn.classList.remove('armed');
      btn.textContent = old;
    }
  }, 4000);
}

// ---------- panel ----------

function row(label, input, hint) {
  const r = document.createElement('div');
  r.className = input.tagName === 'TEXTAREA' || input.type === 'text' || input.tagName === 'SELECT' ? 'drow wide' : 'drow';
  const l = document.createElement('label');
  l.textContent = label;
  r.append(l, input);
  if (hint) {
    const h = document.createElement('div');
    h.className = 'hint';
    h.textContent = hint;
    h.style.gridColumn = '1 / -1';
    r.append(h);
  }
  return r;
}

function numberInput(value, { min, max, step, placeholder } = {}, onChange) {
  const i = document.createElement('input');
  i.type = 'number';
  if (min != null) i.min = min;
  if (max != null) i.max = max;
  if (step != null) i.step = step;
  if (placeholder != null) i.placeholder = placeholder;
  i.value = value ?? '';
  i.addEventListener('change', () => onChange(i.value === '' ? null : Number(i.value)));
  return i;
}

function textInput(value, onChange, { area = false, placeholder = '' } = {}) {
  const i = document.createElement(area ? 'textarea' : 'input');
  if (!area) i.type = 'text';
  i.placeholder = placeholder;
  i.value = value ?? '';
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

function checkbox(value, onChange) {
  const i = document.createElement('input');
  i.type = 'checkbox';
  i.checked = !!value;
  i.addEventListener('change', () => onChange(i.checked));
  return i;
}

function selectInput(value, choices, onChange) {
  const i = document.createElement('select');
  for (const [v, label] of choices) i.add(new Option(label, v));
  i.value = value;
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

function paramInput(p, value, onChange) {
  if (p.type === 'checkbox') return checkbox(value, onChange);
  if (p.type === 'text') return textInput(value, onChange, { placeholder: p.placeholder });
  if (p.type === 'select') return selectInput(value, p.choices, onChange);
  return numberInput(value, p, (v) => onChange(v ?? p.default));
}

function section(title, open, build) {
  const d = document.createElement('details');
  d.open = open;
  const sum = document.createElement('summary');
  sum.textContent = title;
  d.append(sum);
  build(d);
  $('sections').append(d);
  return d;
}

function changed() {
  persist();
  rebuild();
}

function renderPanel() {
  const root = $('sections');
  root.innerHTML = '';
  const s = series();
  renderSeriesSelect();
  if (!s) return;
  const scene = sceneOf(s);
  const d = s.draft;
  const eff = effectiveDraft(s);

  section("Today's clip", true, (el) => {
    const auto = daysSinceLock(s);
    el.append(row('Days since last clip', numberInput(d.daysPassed, { min: 0, step: 1, placeholder: String(auto) }, (v) => { d.daysPassed = v; d.simDays = null; changed(); renderPanel(); }),
      `Blank = ${auto} (counted from your last lock-in). The day number goes up by this much.`));
    el.append(row('Simulated days to skip', numberInput(d.simDays, { min: 0, step: 0.5, placeholder: String(eff.daysPassed * s.timeScale) }, (v) => { d.simDays = v; changed(); }),
      `Blank = days since last clip × ${s.timeScale} (the series time speed).`));
    el.append(row('Time-lapse length (s)', numberInput(d.lapseSeconds, { min: 1, max: 30, step: 0.5, placeholder: autoLapseSeconds(eff.simDays).toFixed(1) }, (v) => { d.lapseSeconds = v; changed(); }), 'Blank = automatic.'));
    el.append(row('Live part length (s)', numberInput(d.liveSeconds, { min: 3, max: 60, step: 1 }, (v) => { d.liveSeconds = v ?? 25; changed(); }), 'Clips are best at 20–40 s in total.'));
    el.append(row('Caption', textInput(d.caption, (v) => { d.caption = v; changed(); }, { area: true, placeholder: 'Shown under the title after the time-lapse' })));
    el.append(row('Day label override', numberInput(d.dayLabel || null, { min: 0, step: 1, placeholder: 'auto' }, (v) => { d.dayLabel = v ?? ''; changed(); })));
    for (const p of scene.options ?? []) el.append(row(p.label, paramInput(p, d.options[p.key], (v) => { d.options[p.key] = v; changed(); }), p.hint));
    el.append(row('Show title', checkbox(d.overlay.title, (v) => { d.overlay.title = v; changed(); })));
    el.append(row('Show stats', checkbox(d.overlay.stats, (v) => { d.overlay.stats = v; changed(); })));
    el.append(row('Show event pop-ups', checkbox(d.overlay.toasts, (v) => { d.overlay.toasts = v; changed(); })));
  });

  section('Series settings', false, (el) => {
    el.append(row('Name', textInput(s.name, (v) => { s.name = v || s.name; persist(); renderSeriesSelect(); })));
    el.append(row('Subtitle', textInput(s.subtitle, (v) => { s.subtitle = v; changed(); }, { placeholder: scene.defaultSubtitle })));
    el.append(row('Time speed', numberInput(s.timeScale, { min: 0.1, step: 0.5 }, (v) => { s.timeScale = v || 1; changed(); renderPanel(); }),
      'Simulated days per real day. 7 = each daily clip skips a week, so things happen faster.'));
    for (const p of scene.settings) el.append(row(p.label, paramInput(p, s.settings[p.key], (v) => { s.settings[p.key] = v; changed(); })));
    const btns = document.createElement('div');
    btns.className = 'btns';
    const reroll = document.createElement('button');
    reroll.className = 'danger';
    reroll.textContent = '🎲 New world, back to Day 1';
    reroll.title = 'Makes a fresh world from these settings and clears the history';
    reroll.onclick = () => twoClick(reroll, 'Click again: erases this series', () => {
      s.seed = Math.random().toString(36).slice(2, 10);
      s.state = newWorld(scene, s.settings, s.seed);
      s.day = 1;
      s.history = [];
      s.lastLockedAt = null;
      s.draft.daysPassed = null;
      s.draft.simDays = null;
      changed();
      renderPanel();
    });
    const del = document.createElement('button');
    del.className = 'danger';
    del.textContent = 'Delete series';
    del.onclick = () => twoClick(del, 'Click again to delete', () => {
      db.series = db.series.filter((x) => x !== s);
      db.currentId = db.series[0]?.id ?? null;
      persist();
      renderPanel();
      if (series()) rebuild(); else { ui.episode = null; ctx.clearRect(0, 0, canvas.width, canvas.height); renderStatus(); }
    });
    btns.append(reroll, del);
    el.append(btns);
  });

  section('History & backup', false, (el) => {
    const h = document.createElement('div');
    h.className = 'history';
    h.innerHTML = s.history.length
      ? s.history.slice().reverse().map((x) => `<div>Day ${x.day}${x.lockedAt ? ` · locked in ${new Date(x.lockedAt).toLocaleDateString()}` : ''}</div>`).join('')
      : '<div>Nothing locked in yet.</div>';
    el.append(h);
    const btns = document.createElement('div');
    btns.className = 'btns';
    const undo = document.createElement('button');
    undo.textContent = `↶ Undo last lock-in`;
    undo.disabled = !s.history.length;
    undo.onclick = () => twoClick(undo, 'Click again to undo', () => {
      undoLock(s);
      s.draft.daysPassed = null;
      changed();
      renderPanel();
    });
    const dl = document.createElement('button');
    dl.textContent = 'Download backup';
    dl.onclick = () => download(new Blob([JSON.stringify(s)], { type: 'application/json' }), `${slug(s.name)}-day-${s.day}.json`);
    const up = document.createElement('button');
    up.textContent = 'Import backup';
    up.onclick = () => importBackup();
    btns.append(undo, dl, up);
    el.append(btns);
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'Series are saved in this browser. Download a backup every week or so, in case browser data gets cleared.';
    el.append(hint);
  });
}

function renderSeriesSelect() {
  const sel = $('series-select');
  sel.innerHTML = '';
  for (const s of db.series) {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = `${s.name} · at Day ${s.day}`;
    sel.append(o);
  }
  if (!db.series.length) {
    const o = document.createElement('option');
    o.textContent = 'No series yet';
    sel.append(o);
  }
  sel.value = db.currentId ?? '';
}

const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'series';

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    try {
      const s = normalizeSeries(JSON.parse(await input.files[0].text()));
      const existing = db.series.findIndex((x) => x.id === s.id);
      if (existing >= 0) db.series[existing] = s;
      else db.series.push(s);
      db.currentId = s.id;
      persist();
      renderPanel();
      rebuild();
      setStatusNote(`Imported “${s.name}” at Day ${s.day}.`);
    } catch (e) {
      setStatusNote(`⚠ Could not import: ${e.message}`);
    }
  };
  input.click();
}

// ---------- wiring ----------

for (const sc of Object.values(scenes)) {
  const o = document.createElement('option');
  o.value = sc.id;
  o.textContent = sc.label;
  $('new-scene').append(o);
}

$('series-new').onclick = () => {
  $('new-form').hidden = false;
  $('new-name').focus();
};
$('new-cancel').onclick = () => { $('new-form').hidden = true; };
$('new-create').onclick = () => {
  const sc = $('new-scene').value;
  const s = createSeries(sc, $('new-name').value.trim() || (sc === 'miner' ? 'Giant rock' : 'Fish tank'));
  db.series.push(s);
  db.currentId = s.id;
  $('new-form').hidden = true;
  $('new-name').value = '';
  persist();
  renderPanel();
  rebuild();
};
$('series-select').onchange = (e) => {
  db.currentId = e.target.value;
  statusNote = '';
  persist();
  renderPanel();
  rebuild();
};

$('play').onclick = () => setPlaying(!ui.playing);
$('restart').onclick = () => { rebuild(); };
$('mute').onclick = () => {
  ui.muted = !ui.muted;
  $('mute').textContent = ui.muted ? '🔇' : '🔊';
};
$('take').onclick = () => {
  const s = series();
  if (!s) return;
  s.draft.take = (s.draft.take ?? 0) + 1;
  changed();
};

$('lock').onclick = () => {
  const s = series();
  if (!s) return;
  const day = ui.episode.plan.day;
  twoClick($('lock'), `Click again: Day ${day} becomes the new start`, () => {
    const ep = makeEpisode();
    const final = ep.runToEnd();
    lockIn(s, final, ep.plan);
    persist();
    renderPanel();
    rebuild();
    setStatusNote(`✓ Day ${day} locked in. Tomorrow's clip starts from here.`);
  });
};

$('export').onclick = async () => {
  const s = series();
  if (!s || ui.exporting) return;
  ui.exporting = true;
  ui.cancel = false;
  $('export-status').hidden = false;
  $('export').disabled = true;
  const day = ui.episode.plan.day;
  try {
    const blob = await exportEpisode(makeEpisode, {
      onProgress: (p, label) => {
        $('export-label').textContent = `${label}… ${Math.round(p * 100)}%`;
        $('export-bar').style.width = `${p * 100}%`;
      },
      shouldContinue: () => !ui.cancel,
    });
    if (blob) {
      download(blob, `${slug(s.name)}-day-${day}.mp4`);
      setStatusNote(`Exported Day ${day}. Happy with it? Click “Lock in Day ${day}” so tomorrow continues from here.`);
    }
  } catch (e) {
    console.error(e);
    setStatusNote(`⚠ Export failed: ${e.message}`);
  } finally {
    ui.exporting = false;
    $('export-status').hidden = true;
    $('export').disabled = false;
  }
};
$('export-cancel').onclick = () => { ui.cancel = true; };

window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!ui.playing); }
  if (e.key === 'r' || e.key === 'R') rebuild();
});

if (!db.series.length) {
  // Start with one of each so there is something to look at.
  for (const [sc, name] of [['miner', 'Giant rock'], ['fishTank', 'Fish tank']]) db.series.push(createSeries(sc, name));
  db.currentId = db.series[0].id;
  persist();
}
if (!series()) db.currentId = db.series[0]?.id ?? null;
renderPanel();
rebuild();
requestAnimationFrame(frame);
