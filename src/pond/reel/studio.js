// The "Make a reel" side of the page: choose what happens, play it, export it, and lock in its ending.
import { $, note, twice } from '../ui.js';
import { createMaster } from '../../engine/audio.js';
import { unpack } from '../sim/save.js';
import { checkpoints, checkpoint } from '../store.js';
import { saveFile, inApp } from '../files.js';
import { makeReel, defaultDraft, SKIPS, TIMES, EVENTS, FPS, W, H, dayOf } from './reel.js';
import { createPondSound } from './sound.js';

const KEY = 'instasim.pond.reel';
const FIELDS = [
  { key: 'from', label: 'Start from', type: 'select', choices: () => [['now', 'The pond as it is now'], ...checkpoints().slice().reverse().map((c) => [c.id, `${c.name} (Day ${dayOf(c.state.hours)})`])] },
  { key: 'skip', label: 'Time-lapse', type: 'select', choices: () => SKIPS },
  { key: 'days', label: 'Days to skip', type: 'number', min: 0, max: 18250, step: 1, when: (d) => d.skip === 'custom' },
  { key: 'time', label: 'End at', type: 'select', choices: () => TIMES },
  { key: 'event', label: 'Then', type: 'select', choices: () => EVENTS },
  { key: 'lapseSeconds', label: 'Time-lapse seconds', type: 'number', min: 1, max: 30, step: 0.5, blank: (p) => p.lapseSeconds.toFixed(1), when: (d) => d.skip !== '0' },
  { key: 'liveSeconds', label: 'Live seconds', type: 'number', min: 3, max: 60, step: 1, blank: () => '20' },
  { key: 'caption', label: 'Caption', type: 'area', hint: 'Shown after the time-lapse' },
  { key: 'title', label: 'Show the day', type: 'check' },
  { key: 'subtitle', label: 'Line under the day', type: 'text', hint: 'in the life of my koi pond', when: (d) => d.title },
  { key: 'day', label: 'Day number', type: 'number', min: 1, max: 99999, step: 1, blank: (p) => String(p.day), when: (d) => d.title },
  { key: 'stats', label: 'Show the koi’s names and sizes', type: 'check' },
  { key: 'toasts', label: 'Show what happens', type: 'check' },
  { key: 'music', label: 'Soft music', type: 'check' },
];

function loadDraft() {
  const draft = defaultDraft();
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  for (const f of FIELDS) {
    const v = saved?.[f.key];
    if (f.type === 'number' ? Number.isFinite(v) && v >= f.min && v <= f.max : typeof v === typeof draft[f.key]) draft[f.key] = v;
    if (f.type === 'select' && !f.choices().some(([id]) => id === draft[f.key])) draft[f.key] = defaultDraft()[f.key];
  }
  if (Number.isFinite(saved?.take)) draft.take = saved.take;
  return draft;
}

// page: { life(), sliders(), look() the style on screen, lookDef() its entry in the list, canvas, before(what), lock(life) }
export function createStudio(page) {
  const draft = loadDraft();
  const ctx = $('reel').getContext('2d');
  $('reel').width = W;
  $('reel').height = H;
  let open = false;
  let reel = null;
  let playing = false;
  let muted = false;
  let exporting = false;
  let cancel = false;
  let told = false;
  let owed = 0; // seconds of playback not shown yet
  let dt = 1 / FPS; // how much the picture moves on at the next draw
  let ac = null;
  let out = null;
  let sound = null;
  let film = null; // the last export: { blob, name, url }

  const base = () => unpack((draft.from !== 'now' && checkpoint(draft.from)?.state) || page.life());
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(draft));
    } catch {}
  };

  // ---------- playing ----------
  function rebuild() {
    if (!open) return;
    if (!FIELDS[0].choices().some(([id]) => id === draft.from)) draft.from = 'now';
    try {
      reel = makeReel(base(), draft, page.sliders(), { onEvent: (e) => page.look().onEvent(e), paint: (s) => (page.look().render(s, dt), page.canvas) });
    } catch (e) {
      note(e.message, 5);
      draft.from = 'now';
      return rebuild();
    }
    told = false;
    owed = 0;
    page.look().reset();
    sound?.stop();
    sound = null;
    reel.step();
    dt = 1 / FPS;
    draw();
    status();
  }

  function draw() {
    reel.draw(ctx, {});
    $('played').value = reel.frame / reel.totalFrames;
    $('clock').textContent = `${(reel.frame / FPS).toFixed(1)} / ${reel.seconds.toFixed(1)} s`;
  }

  function play(on) {
    playing = on;
    $('play').textContent = on ? 'Pause' : 'Play';
    if (on && !ac) {
      ac = new AudioContext();
      out = ac.createGain();
      out.gain.value = muted ? 0 : 1;
      out.connect(ac.destination);
      ac.master = createMaster(ac);
      ac.master.disconnect();
      ac.master.connect(out);
    }
    if (on) ac.resume();
    else ac?.suspend(); // holds long notes and the water until it plays on
  }

  // Called for every screen frame while the reel is open.
  function frame(real) {
    if (!playing || exporting) return;
    owed = Math.min(owed + real, 4 / FPS);
    let steps = 0;
    for (; owed >= 1 / FPS; owed -= 1 / FPS, steps++) {
      if (reel.done) {
        rebuild();
        if (!$('loop').checked) play(false);
        return;
      }
      sound ??= createPondSound(ac, ac.master, 0.8, draft.take);
      sound.play(ac.currentTime + 0.02, reel.step(), reel);
    }
    if (reel.missed && !told) {
      told = true;
      status();
    }
    if (!steps) return;
    dt = steps / FPS;
    draw();
  }

  // ---------- the panel ----------
  function status() {
    const p = reel.plan;
    $('reel-day').textContent = p.day === p.fromDay ? `Day ${p.day}` : `Day ${p.fromDay} to Day ${p.day}`;
    const parts = [`${reel.seconds.toFixed(0)} seconds`];
    if (reel.seconds > 60) parts.push('long for a reel');
    if (reel.missed) parts.push({ feed: 'the pond is frozen, so there is no feeding', frog: 'the frog can’t come this time', turtle: 'the turtle can’t come this time' }[reel.missed] ?? 'nothing could visit this time');
    $('reel-facts').textContent = parts.join(' · ');
  }

  const rows = FIELDS.map((f) => {
    const label = document.createElement('label');
    label.className = f.type === 'check' ? 'field tick' : ['text', 'area', 'select'].includes(f.type) ? 'field wide' : 'field';
    const input = document.createElement({ select: 'select', area: 'textarea' }[f.type] ?? 'input');
    input.id = `make-${f.key}`;
    if (f.type === 'check') input.type = 'checkbox';
    if (f.type === 'text') input.setAttribute('type', 'text');
    if (f.type === 'number') Object.assign(input, { type: 'number', min: f.min, max: f.max, step: f.step });
    if (f.type === 'area') input.rows = 2;
    if (f.hint) input.placeholder = f.hint;
    if (f.type === 'text' || f.type === 'area') input.maxLength = 160;
    const name = document.createElement('span');
    name.textContent = f.label;
    label.append(...(f.type === 'check' ? [input, name] : [name, input]));
    input.onchange = () => {
      let v = f.type === 'check' ? input.checked : input.value;
      if (f.type === 'number') v = input.value === '' ? defaultDraft()[f.key] : Math.min(f.max, Math.max(f.min, Number(input.value)));
      draft[f.key] = v;
      keep();
      rebuild();
      showFields();
    };
    $('reel-fields').append(label);
    return { f, label, input };
  });
  function showFields() {
    for (const { f, label, input } of rows) {
      label.hidden = f.when ? !f.when(draft) : false;
      if (f.type === 'select') input.replaceChildren(...f.choices().map(([id, text]) => new Option(text, id)));
      if (f.type === 'check') input.checked = draft[f.key];
      else input.value = draft[f.key] ?? '';
      if (f.blank && reel) input.placeholder = f.blank(reel.plan);
    }
  }

  $('play').onclick = () => play(!playing);
  $('again').onclick = rebuild;
  $('mute').onclick = () => {
    muted = !muted;
    $('mute').textContent = muted ? 'Sound on' : 'Mute';
    if (out) out.gain.value = muted ? 0 : 1;
  };
  $('take').onclick = () => {
    draft.take++;
    keep();
    rebuild();
  };
  twice($('lock'), 'Press again: the pond moves on', () => {
    const run = makeReel(base(), draft, page.sliders());
    if (!page.before(`the reel to Day ${run.plan.day}`)) return;
    page.lock(run.runToEnd());
    Object.assign(draft, { from: 'now', caption: '', day: null, take: 0 });
    keep();
    rebuild();
    showFields();
    note('Locked in. The next reel starts from here', 5);
  });

  // ---------- exporting ----------
  const busy = (on) => {
    exporting = on;
    $('reel-form').disabled = on;
    $('modes').querySelectorAll('button').forEach((b) => (b.disabled = on));
    $('styles').querySelectorAll('button').forEach((b) => (b.disabled = on));
    $('transport').querySelectorAll('button').forEach((b) => (b.disabled = on));
    $('progress').hidden = !on;
  };
  async function save() {
    try {
      await saveFile(film.blob, film.name);
    } catch (e) {
      note(e.message, 6);
    }
  }
  $('save-film').onclick = save;
  $('cancel').onclick = () => (cancel = true);
  $('export').onclick = async () => {
    if (exporting) return;
    play(false);
    cancel = false;
    busy(true);
    const day = reel.plan.day;
    const from = performance.now();
    try {
      const { exportReel } = await import('./exportReel.js');
      const blob = await exportReel({
        base: base(), draft: { ...draft }, sliders: page.sliders(), style: page.lookDef(),
        shouldContinue: () => !cancel,
        onProgress(p, what) {
          const left = p > 0.05 ? Math.ceil(((performance.now() - from) / p) * (1 - p) / 1000) : null;
          $('progress-text').textContent = `${what} ${Math.round(p * 100)}%${left ? `, about ${left > 90 ? `${Math.round(left / 60)} min` : `${left} s`} left` : ''}`;
          $('progress-bar').value = p;
        },
      });
      if (!blob) return note('Export cancelled');
      if (film) URL.revokeObjectURL(film.url);
      film = { blob, name: `koi-pond-day-${day}.mp4`, url: URL.createObjectURL(blob) };
      $('film').src = film.url;
      $('film-size').textContent = `${film.name}, ${(blob.size / 1e6).toFixed(1)} MB`;
      $('done').hidden = false;
      if (!inApp()) save(); // on claude.ai saving needs its own press
      note('Your reel is ready');
    } catch (e) {
      console.error(e);
      note(`The export did not work: ${e.message}`, 8);
    } finally {
      busy(false);
    }
  };

  addEventListener('keydown', (e) => {
    if (!open || exporting || e.code !== 'Space' || e.target.closest?.('input, textarea, select, button, summary, video')) return;
    e.preventDefault();
    play(!playing);
  });

  return {
    frame,
    get open() { return open; },
    show(on) {
      open = on;
      if (!on) {
        play(false);
        sound?.stop();
        sound = null;
        page.look().reset();
        return;
      }
      rebuild();
      showFields();
    },
    redraw: () => open && !exporting && reel && draw(),
    refresh: showFields,
  };
}
