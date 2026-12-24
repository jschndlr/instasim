// The look-test page: runs the pond (back end) and shows it through the chosen style (front end).
import * as THREE from 'three';
import pond, { dayOfYear } from './sim/pond.js';
import { pondEvents } from './sim/events/index.js';
import { koiLength, VARIETIES } from './sim/koi.js';
import { createRng } from '../engine/rng.js';
import { styles } from './styles/index.js';

const $ = (id) => document.getElementById(id);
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

let state, rng, startHours;
let speed = SPEEDS[0][1];
let style = null;
let quality = 1;
const made = {};

function restart() {
  rng = createRng('pond-1');
  state = pond.create({}, rng);
  startHours = state.hours;
  pond.prepare(state, {}, rng);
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
}

const press = (group, id) => [...$(group).children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === String(id))));
function buttons(group, list, onClick, toggles = true) {
  for (const [id, label] of list) {
    const b = document.createElement('button');
    b.dataset.id = id;
    b.textContent = label;
    if (toggles) b.setAttribute('aria-pressed', 'false');
    b.onclick = () => onClick(id);
    $(group).append(b);
  }
}

let noteTimer;
function note(text) {
  $('note').textContent = text;
  $('note').classList.add('on');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => $('note').classList.remove('on'), 3500);
}

function onPondEvent(e) {
  style.onEvent(e);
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
  if (!pond.trigger(state, id, rng, onPondEvent) && !state.fx.events.some((e) => e.kind === id)) note('No lily pad is big enough for the frog right now');
}, false);
$('restart').onclick = restart;
const controls = (on) => {
  $('panel').hidden = !on;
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
  const day = Math.floor((state.hours - (startHours - (startHours % 24))) / 24) + 1;
  $('when').textContent = `Day ${day.toLocaleString('en')} · ${fx.season.name}${speed > 2.4 ? '' : ` · ${clock}`}`;
  if (document.activeElement !== $('hour') || speed > 0.01) $('hour').value = h;
  $('koi').replaceChildren(...state.koi.map((k) => {
    const li = document.createElement('li');
    const info = document.createElement('span');
    info.textContent = `${VARIETIES[k.variety].label}, ${age(k.ageDays)}, ${Math.round(koiLength(k) * 100)} cm`;
    li.append(k.name, info);
    return li;
  }));
}

function advance(dt) {
  const hours = speed * dt;
  pond.tick(state, hours, rng, onPondEvent);
  state.hours += hours;
  pond.animate(state, dt, rng, onPondEvent, {}, { hoursPerSecond: speed, lapse: speed > 0.01 });
}

restart();
const wanted = new URLSearchParams(location.search).get('style');
setStyle(styles.some((s) => s.id === wanted) ? wanted : styles[0].id);
setSpeed(speed);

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
  const dt = Math.min(0.05, Math.max(0.001, real));
  advance(dt);
  style.render(state, dt);
  // Drop the resolution a step on devices that can't keep up.
  if (!document.hidden && ++frames > 30 && real < 0.5) slow = slow * 0.97 + real * 0.03;
  if (frames > 150 && slow > 0.028 && quality > 0.5) {
    quality = quality > 0.7 ? 0.7 : 0.5;
    frames = 0;
    slow = 0;
    resize();
  }
  if (tick++ % 12 === 0) showFacts();
}
requestAnimationFrame(frame);

// For checking the look: run ahead by seconds of screen time without waiting.
// Dev server only.
if (import.meta.env.DEV) window.pondDebug = {
  get state() { return state; },
  get quality() { return quality; },
  get fps() { return 1 / slow; },
  setStyle, setSpeed,
  pause: (on = true) => { paused = on; last = performance.now(); },
  run(seconds) {
    for (let i = 0; i < seconds * 60; i++) advance(1 / 60);
    for (let i = 0; i < 20; i++) { advance(1 / 60); style.render(state, 1 / 60); }
    showFacts();
  },
  day: dayOfYear,
};
