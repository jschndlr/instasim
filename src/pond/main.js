// The koi pond page: runs the pond (back end) and shows it through the chosen style (front end).
import * as THREE from 'three';
import pond, { dayOfYear } from './sim/pond.js';
import { pondEvents } from './sim/events/index.js';
import { koiLength, VARIETIES } from './sim/koi.js';
import { VIEW_W, VIEW_H } from './sim/shape.js';
import { createRng } from '../engine/rng.js';
import { SETTINGS } from './sim/settings.js';
import { DECOR } from './sim/decor.js';
import { styles } from './styles/index.js';
import { $, press, buttons, twice, note } from './ui.js';
import { pack, unpack } from './sim/save.js';
import { loadNow, saveNow, setAside } from './store.js';
import { createCheckpoints } from './checkpoints.js';
import { createStudio } from './reel/studio.js';
import { dayOf } from './reel/reel.js';

const W = 1080;
const H = 1920;
const SPEEDS = [
  ['Live', 1 / 3600],
  ['1 hour / s', 1],
  ['1 day / s', 24],
  ['1 week / s', 168],
  ['1 month / s', 730],
];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
} catch {
  $('note').textContent = 'This browser can’t show 3D graphics (WebGL 2). Try a recent Chrome, Edge or Safari.';
  $('note').classList.add('on');
  throw new Error('WebGL is not available');
}

let state, rng;
let speed = SPEEDS[0][1];
let style = null;
let quality = 1;
const made = {};

const KEY = 'instasim.pond.sliders';
const settings = Object.fromEntries(SETTINGS.map((s) => [s.key, s.default]));
function takeSettings(saved) {
  for (const s of SETTINGS) if (Number.isFinite(saved?.[s.key])) settings[s.key] = Math.min(s.max, Math.max(s.min, saved[s.key]));
}
try {
  takeSettings(JSON.parse(localStorage.getItem(KEY)));
} catch {}
const keepSettings = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
};

// ---------- the pond's life, and keeping it ----------
function live(life) {
  state = life;
  rng = createRng(`pond|${state.hours}`);
  pond.prepare(state, settings, rng);
}
const keepPond = () => saveNow(pack(state));

// A new pond keeps the stones and decorations.
function fresh(layout) {
  const start = pond.create(settings, createRng('pond-1'));
  if (layout) pond.loadLayout(start, layout);
  live(start);
}

function begin() {
  const saved = loadNow();
  if (saved) {
    try {
      return live(unpack(saved));
    } catch (e) {
      console.error(e);
      setAside(saved);
      note('The saved pond could not be read, so this is a new one', 6);
    }
  }
  let layout = null; // the first version of this page kept only the layout
  try {
    layout = JSON.parse(localStorage.getItem('instasim.pond.layout'));
  } catch {}
  fresh(layout);
}

function resize() {
  renderer.setSize(Math.round(W * quality), Math.round(H * quality), false);
  for (const s of Object.values(made)) s.setSize(Math.round(W * quality), Math.round(H * quality));
}

function setStyle(id) {
  if (!made[id]) {
    made[id] = styles.find((s) => s.id === id).create(renderer);
    resize();
  }
  style = made[id];
  press('styles', id);
  studio?.redraw();
}

function onPondEvent(e) {
  style.onEvent(e);
  if (e.type === 'placed') keepPond();
  const d = pond.describe(e, state);
  if (d?.text && (d.important || speed > 1)) note(d.text);
}

function setSpeed(v) {
  speed = Number(v);
  press('speeds', v);
}

buttons('styles', styles.map((s) => [s.id, s.label]), setStyle);
buttons('speeds', SPEEDS.map(([label, v]) => [v, label]), setSpeed);
buttons('events', Object.values(pondEvents).map((e) => [e.id, e.label]), (id) => {
  if (!pond.trigger(state, id, rng, onPondEvent) && !state.fx.events.some((e) => e.kind === id)) note(state.fx.season.winter > 0.4 ? 'Not in winter' : 'No lily pad is big enough for the frog right now');
}, false);
buttons('seasons', [[110, 'Spring'], [201, 'Summer'], [293, 'Autumn'], [19, 'Winter']], (doy) => {
  // The koi live through the days in between.
  pond.skipTo(state, doy, rng, () => {}, settings);
  showFacts();
}, false);
// ---------- your hand ----------
let tool = 'touch';
let scrolls = true; // until a tool is picked, swiping up on a phone still scrolls the page
function setTool(id) {
  tool = tool === id && !scrolls ? null : id;
  scrolls = false;
  pond.setHand(state, null);
  state.fx.selected = null;
  showDecor();
  showTool();
}
function showTool() {
  press('tools', tool);
  $('view').style.touchAction = !tool ? 'auto' : scrolls ? 'pan-y' : 'none';
  $('view').style.cursor = { touch: 'pointer', feed: 'copy', net: 'none', decor: 'grab' }[tool] ?? 'default';
}
buttons('tools', [['touch', 'Touch'], ['feed', 'Feed'], ['net', 'Net'], ['decor', 'Decorate']], setTool);
// Under Decorate: things to add or, when something is selected, what to do with it.
let shown = '';
function showDecor() {
  const chosen = tool === 'decor' ? state.fx.selected : null;
  const now = tool !== 'decor' || $('tools').hidden ? '' : chosen ? chosen.type : 'add';
  if (now === shown) return;
  shown = now;
  $('decor').hidden = !now;
  $('decor').replaceChildren();
  if (now === 'add') {
    buttons('decor', [['stone', '+ Stone'], ...Object.entries(DECOR).map(([id, d]) => [id, `+ ${d.label}`])], (kind) => {
      if (!pond.add(state, kind)) return note('The pond is full of decorations');
      keepPond();
      showDecor();
    }, false);
  } else if (now) {
    const edits = { turn: ['turn', Math.PI / 8], smaller: ['size', 1 / 1.15], bigger: ['size', 1.15], remove: ['remove'] };
    const list = [['turn', 'Turn'], ...(now === 'pad' ? [] : [['smaller', 'Smaller'], ['bigger', 'Bigger'], ['remove', 'Remove']]), ['done', 'Done']];
    buttons('decor', list, (id) => {
      if (id === 'done') state.fx.selected = null;
      else {
        pond.change(state, ...edits[id]);
        keepPond();
      }
      showDecor();
    }, false);
  }
}
showTool();
let finger = null; // the one pointer that is pressed
function hand(e, down) {
  if (!tool) return;
  const r = $('view').getBoundingClientRect();
  pond.setHand(state, { tool, x: ((e.clientX - r.left) / r.width - 0.5) * VIEW_W, z: ((e.clientY - r.top) / r.height - 0.5) * VIEW_H, down });
}
function letGo(e, stay) {
  if (finger !== e.pointerId) return;
  finger = null;
  if (stay && e.pointerType === 'mouse') hand(e, false);
  else pond.setHand(state, null);
}
$('view').onpointerdown = (e) => {
  if (finger !== null || !tool || e.button) return;
  finger = e.pointerId;
  $('view').setPointerCapture(e.pointerId);
  hand(e, true);
};
$('view').onpointermove = (e) => {
  if (finger === e.pointerId) hand(e, true);
  else if (finger === null && e.pointerType === 'mouse') hand(e, false);
};
$('view').onpointerup = (e) => letGo(e, true);
$('view').onpointercancel = (e) => letGo(e, false);
$('view').onpointerleave = () => finger === null && pond.setHand(state, null);
$('view').oncontextmenu = (e) => e.preventDefault();

$('feed').onclick = () => {
  if (!pond.feed(state, rng)) note('The pond is frozen');
};
const sliders = [];
for (const group of new Set(SETTINGS.map((s) => s.group))) {
  const box = document.createElement('details');
  box.open = group === 'Movement';
  const title = document.createElement('summary');
  title.textContent = group;
  box.append(title);
  for (const s of SETTINGS.filter((x) => x.group === group)) {
    const label = document.createElement('label');
    label.className = 'slide';
    const value = document.createElement('b');
    const input = Object.assign(document.createElement('input'), { type: 'range', id: `set-${s.key}`, min: s.min, max: s.max, step: s.step });
    const show = () => {
      input.value = settings[s.key];
      value.textContent = s.max <= 1 ? `${Math.round(settings[s.key] * 100)}%` : `${settings[s.key]}${s.unit}`;
    };
    input.oninput = () => {
      settings[s.key] = Number(input.value);
      show();
      keepSettings();
    };
    const name = document.createElement('span');
    name.append(s.label, value);
    label.append(name, input);
    box.append(label);
    sliders.push(show);
    show();
  }
  $('sliders').append(box);
}
$('reset').onclick = () => {
  for (const s of SETTINGS) settings[s.key] = s.default;
  sliders.forEach((show) => show());
  keepSettings();
};
twice($('relayout'), 'Press again to reset layout', () => {
  const first = pond.create(settings, createRng('pond-1'));
  pond.loadLayout(state, pond.saveLayout(first));
  first.plants.pads.forEach((p, i) => Object.assign(state.plants.pads[i], { x: p.x, z: p.z, rot: p.rot, moved: false }));
  state.fx.selected = null;
  showDecor();
  keepPond();
});
$('restart').onclick = () => {
  if (!points.before('starting over')) return;
  fresh(pond.saveLayout(state));
  keepPond();
  note('A new pond. The old one is under Checkpoints');
};
const controls = (on) => {
  $('panel').hidden = !on;
  $('tools').hidden = !on || studio.open; // the chosen tool still works, for clean recordings
  state.fx.selected = null;
  showDecor();
  $('show').hidden = on;
};
$('hide').onclick = () => controls(false);
$('show').onclick = () => controls(true);
$('hour').oninput = (e) => {
  // Move the clock within today, and take the light along at once.
  const h = Math.min(23.99, Number(e.target.value));
  state.hours += h - (state.hours % 24);
  state.fx.lightHours = state.hours;
};

function age(days) {
  if (days < 60) return `${Math.floor(days / 7)} weeks`;
  if (days < 730) return `${Math.floor(days / 30.4)} months`;
  return `${Math.floor(days / 365)} years`;
}

function showFacts() {
  const { fx } = state;
  const h = fx.light.hour;
  const clock = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  const day = dayOf(state.hours);
  $('when').textContent = `Day ${day.toLocaleString('en')} · ${fx.season.name}${speed > 2.4 ? '' : ` · ${clock}`}`;
  if (document.activeElement !== $('hour') || speed > 0.01) $('hour').value = h;
  const m = state.murk;
  $('water').textContent = `Water: ${m < 0.08 ? 'crystal clear' : m < 0.2 ? 'clear' : m < 0.38 ? 'a little cloudy' : 'green, needs a clean'}`;
  $('koi').replaceChildren(...state.koi.map((k) => {
    const li = document.createElement('li');
    const info = document.createElement('span');
    info.textContent = `${VARIETIES[k.variety].label}, ${age(k.ageDays)}, ${Math.round(koiLength(k) * 100)} cm, ${k.trust < 0.3 ? 'shy' : k.trust < 0.6 ? 'curious' : 'friendly'}`;
    li.append(k.name, info);
    return li;
  }));
}

function advance(dt) {
  const hours = speed * dt;
  pond.tick(state, hours, rng, onPondEvent, settings);
  state.hours += hours;
  pond.animate(state, dt, rng, onPondEvent, settings, { hoursPerSecond: speed, lapse: speed > 0.01 });
}

let studio = null;
begin();
const wanted = new URLSearchParams(location.search).get('style');
setStyle(styles.some((s) => s.id === wanted) ? wanted : styles[0].id);
setSpeed(speed);

const life = () => pack(state);
function load(next) {
  live(next);
  style.reset();
  shown = '';
  showDecor();
  showFacts();
  keepPond();
}
const points = createCheckpoints({
  life,
  load,
  picture() {
    style.render(state, 1 / 60);
    const small = Object.assign(document.createElement('canvas'), { width: 90, height: 160 });
    small.getContext('2d').drawImage($('view'), 0, 0, 90, 160);
    return small.toDataURL('image/jpeg', 0.75);
  },
  sliders: () => ({ ...settings }),
  setSliders(values) {
    takeSettings(values);
    sliders.forEach((show) => show());
    keepSettings();
  },
  onChange: () => studio?.refresh(),
});
studio = createStudio({
  life,
  sliders: () => ({ ...settings }),
  look: () => style,
  lookDef: () => styles.find((s) => made[s.id] === style),
  canvas: $('view'),
  before: points.before,
  lock: load,
});

// The page has two sides: the living pond, which waits while a reel is being made, and the reel.
function setMode(id) {
  const reel = id === 'reel';
  press('modes', id);
  pond.setHand(state, null);
  state.fx.selected = null;
  $('pond-side').hidden = reel;
  $('reel-side').hidden = !reel;
  $('reel').hidden = !reel;
  $('transport').hidden = !reel;
  $('when').hidden = reel;
  $('tools').hidden = reel;
  showDecor();
  if (studio.open !== reel) studio.show(reel);
}
buttons('modes', [['pond', 'Pond'], ['reel', 'Make a reel']], setMode);
setMode('pond');

setInterval(keepPond, 10000);
addEventListener('pagehide', keepPond);
document.addEventListener('visibilitychange', () => document.hidden && keepPond());

let last = performance.now();
let slow = 0;
let frames = 0;
let tick = 0;
let paused = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return;
  const real = (now - last) / 1000;
  last = now;
  if (studio.open) studio.frame(real);
  else {
    const dt = Math.min(0.05, Math.max(0.001, real));
    advance(dt);
    showDecor();
    style.render(state, dt);
  }
  // Drop the resolution a step on devices that can't keep up.
  if (!document.hidden && ++frames > 30 && real < 0.5) slow = slow * 0.97 + real * 0.03;
  if (frames > 150 && slow > 0.04 && quality > 0.5) {
    quality = quality > 0.7 ? 0.7 : 0.5;
    frames = 0;
    slow = 0;
    resize();
  }
  if (tick++ % 12 === 0 && !studio.open) showFacts();
}
requestAnimationFrame(frame);

// For checking the look: run ahead by seconds of screen time without waiting.
// Dev server only.
if (import.meta.env.DEV) window.pondDebug = {
  get state() { return state; },
  get quality() { return quality; },
  get fps() { return 1 / slow; },
  setStyle, setSpeed, settings,
  pause: (on = true) => { paused = on; last = performance.now(); },
  run(seconds) {
    for (let i = 0; i < seconds * 60; i++) advance(1 / 60);
    for (let i = 0; i < 20; i++) { advance(1 / 60); style.render(state, 1 / 60); }
    showFacts();
  },
  day: dayOfYear,
};
