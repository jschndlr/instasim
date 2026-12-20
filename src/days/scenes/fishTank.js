// "Day N of my simulated fish tank": fish swim, grow up, pair up, have babies that mix their
// parents' looks (with the odd rare mutation), get old and die. Plants grow and spread.
//
// World time is in hours. `tick` runs the life cycle (ages, births, deaths, plant growth) and works
// for any length of time; `animate` is the swimming, bubbles and feeding you see on screen.

const W = 1080;
const H = 1920;
const TANK = { left: 36, right: 1044, rim: 236, water: 290, sand: 1470, bottom: 1690 };
const SWIM = { x0: 100, x1: 980, y0: 350, y1: 1420 };
const FRY_DAYS = 2;
const ADULT_DAYS = 8;
const MAX_FISH = 80;

const NAMES = ['Bubbles', 'Finn', 'Coral', 'Pebble', 'Mango', 'Kiwi', 'Dot', 'Ziggy', 'Luna', 'Bean', 'Pip', 'Olive',
  'Mochi', 'Nori', 'Tango', 'Sunny', 'Gilly', 'Biscuit', 'Waffles', 'Peaches', 'Noodle', 'Pickles', 'Taco', 'Sprout',
  'Comet', 'Marble', 'Ginger', 'Pepper', 'Socks', 'Wasabi', 'Bubba', 'Juno', 'Ollie', 'Rosie', 'Indigo', 'Saffron',
  'Splash', 'Ripple', 'Skipper', 'Dory', 'Goby', 'Minnow', 'Neptune', 'Shelly', 'Captain', 'Blue', 'Rusty', 'Zippy'];
const SYL_A = ['Bu', 'Fi', 'Glo', 'Pi', 'Mo', 'Ki', 'Lu', 'Zo', 'Ta', 'Ne', 'Ru', 'Si', 'Ba', 'Co', 'Wi', 'Ju', 'Po', 'Da'];
const SYL_B = ['bble', 'nn', 'p', 'chi', 'ko', 'lu', 'zy', 'go', 'ri', 'ni', 'mo', 'sh', 'ppy', 'do', 'li', 'x', 'ffy', 'ra'];
const FOUNDER_HUES = [12, 28, 45, 200, 215, 330, 350, 280, 175, 120];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const ageDays = (f) => f.ageH / 24;
const isAdult = (f) => ageDays(f) >= ADULT_DAYS;
const isFry = (f) => ageDays(f) < FRY_DAYS;
const growth = (f) => (ageDays(f) >= ADULT_DAYS ? 1 : 0.28 + 0.72 * (ageDays(f) / ADULT_DAYS));
const fishLen = (f) => 118 * f.genes.size * growth(f);

function nameFor(state, rng) {
  const used = new Set(state.fish.map((f) => f.name));
  for (let i = 0; i < 20; i++) {
    const n = rng.next() < 0.5 ? rng.pick(NAMES) : rng.pick(SYL_A) + rng.pick(SYL_B);
    if (!used.has(n)) return n;
  }
  return `${rng.pick(NAMES)} ${state.nextId}`;
}

function founderGenes(rng) {
  const hue = rng.pick(FOUNDER_HUES) + rng.range(-8, 8);
  return {
    hue,
    hue2: rng.next() < 0.35 ? (hue + 180 + rng.range(-30, 30)) % 360 : (hue + rng.range(-40, 40) + 360) % 360,
    sat: rng.range(70, 95),
    lit: rng.range(50, 60),
    pattern: rng.int(0, 2),
    pAmt: rng.range(0.3, 1),
    size: rng.range(0.85, 1.15),
    tail: rng.int(0, 2),
    fin: rng.range(0.7, 1.3),
    speed: rng.range(0.8, 1.2),
  };
}

function hueMix(a, b, t) {
  let d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
}

// Each trait comes from mom, dad or a blend, plus a little drift. Now and then a big mutation.
function mixGenes(a, b, rng, mutationRate) {
  const pick = () => {
    const r = rng.next();
    return r < 0.4 ? 0 : r < 0.8 ? 1 : 0.5;
  };
  const num = (k, lo, hi, drift) => clamp(a[k] + (b[k] - a[k]) * pick() + rng.range(-drift, drift), lo, hi);
  const g = {
    hue: (hueMix(a.hue, b.hue, pick()) + rng.range(-10, 10) + 360) % 360,
    hue2: (hueMix(a.hue2, b.hue2, pick()) + rng.range(-10, 10) + 360) % 360,
    sat: num('sat', 45, 100, 4),
    lit: num('lit', 40, 68, 2),
    pattern: rng.next() < 0.5 ? a.pattern : b.pattern,
    pAmt: num('pAmt', 0.15, 1, 0.08),
    size: num('size', 0.7, 1.4, 0.04),
    tail: rng.next() < 0.5 ? a.tail : b.tail,
    fin: num('fin', 0.5, 1.7, 0.06),
    speed: num('speed', 0.6, 1.4, 0.04),
  };
  let mutant = false;
  if (rng.next() < mutationRate) {
    mutant = true;
    const which = rng.int(0, 3);
    if (which === 0) g.hue = rng.range(0, 360);
    if (which === 1) { g.hue2 = rng.range(0, 360); g.pattern = rng.int(1, 2); g.pAmt = 1; }
    if (which === 2) { g.tail = 2; g.fin = rng.range(1.4, 1.7); }
    if (which === 3) { g.size = rng.range(1.25, 1.4); g.lit = rng.range(58, 68); }
  }
  return { genes: g, mutant };
}

function makeFish(state, rng, settings, genes, { x, y, gen = 1, ageH = 0, sex } = {}) {
  const f = {
    id: state.nextId++,
    name: nameFor(state, rng),
    sex: sex ?? (rng.next() < 0.5 ? 'f' : 'm'),
    genes,
    gen,
    ageH,
    lifeH: 24 * settings.lifespan * rng.range(0.75, 1.25),
    cool: 24 * rng.range(1, 4),
    x: x ?? rng.range(SWIM.x0, SWIM.x1),
    y: y ?? rng.range(SWIM.y0, SWIM.y1),
    vx: 0,
    vy: 0,
    tx: rng.range(SWIM.x0, SWIM.x1),
    ty: rng.range(SWIM.y0, SWIM.y1),
    face: rng.next() < 0.5 ? -1 : 1,
    phase: rng.range(0, 6.28),
    retarget: rng.range(1, 6),
  };
  state.fish.push(f);
  state.stats.maxGen = Math.max(state.stats.maxGen, gen);
  return f;
}

function makePlant(state, rng, x, h = 12) {
  const red = rng.next() < 0.18;
  const p = {
    id: state.nextId++,
    x: clamp(x, TANK.left + 40, TANK.right - 40),
    kind: rng.int(0, 2),
    hue: red ? rng.range(350, 370) % 360 : rng.range(85, 145),
    h,
    maxH: rng.range(380, 1000),
    seed: rng.range(0, 100),
    ageH: 0,
  };
  if (p.kind === 1) p.maxH *= 0.45;
  state.plants.push(p);
  return p;
}

function die(state, f, cause, emit) {
  state.fish.splice(state.fish.indexOf(f), 1);
  state.stats.died++;
  const day = Math.floor(state.hours / 24) + 1;
  state.graveyard.push({ name: f.name, ageDays: Math.round(ageDays(f)), day, cause });
  if (state.graveyard.length > 30) state.graveyard.shift();
  emit({ type: 'death', name: f.name, cause, ageDays: Math.round(ageDays(f)), adult: isAdult(f) });
  state.fx?.ghosts?.push({ x: f.x, y: f.y, face: f.face, genes: f.genes, len: fishLen(f), t: 0, phase: f.phase });
}

const lightLevel = (state, settings) => {
  const hod = state.hours % 24;
  const on = settings.lightsOn, off = settings.lightsOff;
  return smooth(on - 0.5, on + 0.5, hod) * (1 - smooth(off - 0.5, off + 0.5, hod));
};

// ---------- drawing ----------

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function drawFish(ctx, f, { alpha = 1, dead = false, len } = {}) {
  const g = f.genes;
  const L = len ?? fishLen(f);
  const Hh = L * 0.42;
  const wag = Math.sin(f.phase) * 0.3;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(f.x, f.y);
  ctx.scale(f.face, dead ? -1 : 1);
  const col = dead ? (l) => hsl(g.hue, 8, l) : (l, h = g.hue, s = g.sat) => hsl(h, s, l);

  // Tail
  ctx.fillStyle = dead ? col(60) : hsl(g.hue2, g.sat, g.lit + 5, 0.92);
  const tx = -L * 0.42;
  const tl = L * (g.tail === 2 ? 0.55 : 0.32) * (0.8 + g.fin * 0.2);
  const th = Hh * (g.tail === 2 ? 0.9 : 0.6) * g.fin;
  ctx.beginPath();
  ctx.moveTo(tx + L * 0.06, 0);
  if (g.tail === 0) {
    ctx.quadraticCurveTo(tx - tl * 0.5, -th * 0.3 + wag * 10, tx - tl, -th + wag * L * 0.2);
    ctx.quadraticCurveTo(tx - tl * 0.8, wag * L * 0.2, tx - tl, th + wag * L * 0.2);
    ctx.quadraticCurveTo(tx - tl * 0.5, th * 0.3 + wag * 10, tx + L * 0.06, 0);
  } else if (g.tail === 1) {
    ctx.lineTo(tx - tl, -th + wag * L * 0.2);
    ctx.lineTo(tx - tl * 0.55, wag * L * 0.15);
    ctx.lineTo(tx - tl, th + wag * L * 0.2);
    ctx.closePath();
  } else {
    const w2 = Math.sin(f.phase - 1) * L * 0.12;
    ctx.bezierCurveTo(tx - tl * 0.4, -th, tx - tl * 0.8, -th * 0.8 + w2, tx - tl, -th * 0.2 + w2 + wag * 20);
    ctx.bezierCurveTo(tx - tl * 0.9, th * 0.3 + w2, tx - tl * 0.6, th * 1.1, tx + L * 0.06, 0);
  }
  ctx.fill();

  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.2, -Hh * 0.38);
  ctx.quadraticCurveTo(-L * 0.05, -Hh * (0.5 + 0.55 * g.fin), L * 0.16, -Hh * 0.36);
  ctx.fill();

  // Body with a soft top-to-belly gradient
  const grad = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  grad.addColorStop(0, col(g.lit + 14));
  grad.addColorStop(0.55, col(g.lit));
  grad.addColorStop(1, col(g.lit - 14));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, L / 2, Hh / 2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (g.pattern && !dead) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = hsl(g.hue2, g.sat, Math.max(15, g.lit - 18), 0.4 + 0.5 * g.pAmt);
    if (g.pattern === 1) {
      for (const sx of [-0.22, 0, 0.2]) {
        ctx.beginPath();
        ctx.ellipse(L * sx, 0, L * 0.035 * (0.6 + g.pAmt), Hh * 0.6, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(L * (-0.3 + ((i * 0.37) % 0.6)), Hh * (-0.25 + ((i * 0.29) % 0.45)), L * 0.035 * (0.6 + g.pAmt * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Pectoral fin
  ctx.fillStyle = dead ? col(70) : hsl(g.hue2, g.sat, g.lit + 12, 0.75);
  ctx.beginPath();
  ctx.ellipse(L * 0.04, Hh * 0.12, L * 0.11, Hh * 0.1, 0.6 + wag, 0, Math.PI * 2);
  ctx.fill();

  // Eye
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(L * 0.3, -Hh * 0.08, Math.max(2.5, L * 0.065), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  if (dead) {
    ctx.fillRect(L * 0.3 - L * 0.04, -Hh * 0.08 - 1.5, L * 0.08, 3);
  } else {
    ctx.arc(L * 0.315, -Hh * 0.08, Math.max(1.5, L * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlant(ctx, p, t) {
  const base = TANK.sand + 18;
  const sway = (k) => Math.sin(t * 0.9 + p.seed + k) * p.h * 0.05;
  const leaf = (l) => hsl(p.hue % 360, 52, l);
  ctx.save();
  if (p.kind === 0) {
    // Stem plant with pairs of leaves.
    const tipX = p.x + sway(0) * 2;
    ctx.strokeStyle = leaf(28);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(p.x, base);
    ctx.quadraticCurveTo(p.x + sway(1), base - p.h * 0.5, tipX, base - p.h);
    ctx.stroke();
    for (let y = 26, i = 0; y < p.h; y += 30, i++) {
      const k = y / p.h;
      const x = p.x + (tipX - p.x) * k * k;
      ctx.fillStyle = leaf(32 + (i % 3) * 5);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(x, base - y);
        ctx.rotate(side * (0.9 - k * 0.3) + sway(i) * 0.004);
        ctx.beginPath();
        ctx.ellipse(0, -18, 7, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (p.kind === 1) {
    // Grass tuft.
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.12;
      const hh = p.h * (0.6 + ((i * 0.37 + p.seed) % 0.4));
      ctx.strokeStyle = leaf(30 + (i % 3) * 6);
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x + i * 6 - 18, base);
      ctx.quadraticCurveTo(p.x + a * hh * 0.6 + i * 6 - 18, base - hh * 0.6, p.x + a * hh + sway(i) * 1.5 + i * 6 - 18, base - hh);
      ctx.stroke();
    }
  } else {
    // Sword plant: broad leaves fanning out.
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.2 + sway(i) * 0.002;
      const hh = p.h * (0.55 + ((i * 0.53 + p.seed) % 0.45));
      ctx.save();
      ctx.translate(p.x, base);
      ctx.rotate(a);
      ctx.fillStyle = leaf(30 + (i % 3) * 5);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-hh * 0.12, -hh * 0.5, 0, -hh);
      ctx.quadraticCurveTo(hh * 0.12, -hh * 0.5, 0, 0);
      ctx.fill();
      ctx.strokeStyle = leaf(45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -hh * 0.95);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function backdrop(cache) {
  if (cache.tankBg) return cache.tankBg;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // Room wall
  const wall = g.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#1d1a24');
  wall.addColorStop(1, '#0f0d14');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H);
  // Water
  const water = g.createLinearGradient(0, TANK.water, 0, TANK.sand);
  water.addColorStop(0, '#5fc3e4');
  water.addColorStop(0.5, '#2b86b8');
  water.addColorStop(1, '#1b4f7a');
  g.fillStyle = water;
  g.fillRect(TANK.left, TANK.water, TANK.right - TANK.left, TANK.bottom - TANK.water);
  // Air gap above the water
  g.fillStyle = '#9fd6e833';
  g.fillRect(TANK.left, TANK.rim, TANK.right - TANK.left, TANK.water - TANK.rim);
  // Sand with a wavy top and speckles
  g.fillStyle = '#d8c08a';
  g.beginPath();
  g.moveTo(TANK.left, TANK.bottom);
  for (let x = TANK.left; x <= TANK.right; x += 10) g.lineTo(x, TANK.sand + 10 * Math.sin(x * 0.012) + 6 * Math.sin(x * 0.031));
  g.lineTo(TANK.right, TANK.bottom);
  g.fill();
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? '#bfa46e' : '#ecd9a8';
    g.fillRect(TANK.left + r() * (TANK.right - TANK.left), TANK.sand + 18 + r() * (TANK.bottom - TANK.sand - 20), 3, 3);
  }
  // Rocks and a piece of driftwood
  const rock = (x, y, rw, rh, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rw, rh, 0, Math.PI, 0);
    g.fill();
  };
  rock(200, TANK.sand + 40, 110, 70, '#6d6a72');
  rock(260, TANK.sand + 44, 70, 40, '#85818b');
  rock(820, TANK.sand + 40, 90, 55, '#5e5b63');
  g.save();
  g.translate(560, TANK.sand + 20);
  g.rotate(-0.12);
  g.fillStyle = '#6b4a30';
  g.fillRect(-170, -22, 340, 38);
  g.fillStyle = '#8a6343';
  g.fillRect(-160, -18, 320, 8);
  g.restore();
  // Airstone
  g.fillStyle = '#444';
  g.fillRect(912, TANK.sand + 6, 46, 18);
  // Stand under the tank
  const wood = g.createLinearGradient(0, TANK.bottom, 0, H);
  wood.addColorStop(0, '#3a2618');
  wood.addColorStop(1, '#22160d');
  g.fillStyle = wood;
  g.fillRect(0, TANK.bottom + 14, W, H - TANK.bottom);
  // Lamp hood on top of the tank
  g.fillStyle = '#26232d';
  g.fillRect(TANK.left - 6, TANK.rim - 40, TANK.right - TANK.left + 12, 40);
  cache.tankBg = c;
  return c;
}

function drawFrame(ctx) {
  ctx.strokeStyle = '#11141a';
  ctx.lineWidth = 14;
  ctx.strokeRect(TANK.left, TANK.rim, TANK.right - TANK.left, TANK.bottom - TANK.rim + 7);
  // Glass reflections
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(TANK.left + 60, TANK.rim + 10);
  ctx.lineTo(TANK.left + 150, TANK.rim + 10);
  ctx.lineTo(TANK.left + 20, TANK.bottom - 200);
  ctx.lineTo(TANK.left + 10, TANK.bottom - 380);
  ctx.fill();
}

// ---------- scene ----------

export default {
  id: 'fishTank',
  label: 'Fish tank: breeding, growing, plants',
  font: 'clean',
  defaultSubtitle: 'of my simulated fish tank',

  settings: [
    { key: 'startFish', label: 'Starting fish', type: 'number', min: 1, max: 20, step: 1, default: 4 },
    { key: 'startPlants', label: 'Starting plants', type: 'number', min: 0, max: 12, step: 1, default: 3 },
    { key: 'capacity', label: 'Tank capacity (fish)', type: 'number', min: 4, max: 60, step: 1, default: 16 },
    { key: 'lifespan', label: 'Average lifespan (days)', type: 'number', min: 5, max: 1000, step: 1, default: 70 },
    { key: 'breedRate', label: 'Breeding chance per hour', type: 'number', min: 0, max: 0.2, step: 0.001, default: 0.012 },
    { key: 'maxClutch', label: 'Max babies per birth', type: 'number', min: 1, max: 10, step: 1, default: 3 },
    { key: 'mutation', label: 'Rare mutation chance', type: 'number', min: 0, max: 1, step: 0.01, default: 0.06 },
    { key: 'plantGrowth', label: 'Plant growth (px per day)', type: 'number', min: 0, max: 300, step: 1, default: 28 },
    { key: 'maxPlants', label: 'Max plants', type: 'number', min: 0, max: 30, step: 1, default: 14 },
    { key: 'lightsOn', label: 'Lights on (hour)', type: 'number', min: 0, max: 23, step: 0.5, default: 8 },
    { key: 'lightsOff', label: 'Lights off (hour)', type: 'number', min: 1, max: 24, step: 0.5, default: 21.5 },
  ],
  // Things you can do to the tank at the start of a clip's live part.
  options: [
    { key: 'feed', label: 'Feed the fish in the clip', type: 'checkbox', default: true },
    { key: 'names', label: 'Show fish names', type: 'checkbox', default: false },
    { key: 'addFish', label: 'Add new fish', type: 'number', min: 0, max: 10, step: 1, default: 0 },
    { key: 'addPlants', label: 'Add plants', type: 'number', min: 0, max: 10, step: 1, default: 0 },
  ],

  create(settings, rng) {
    const state = { hours: 12, nextId: 1, fish: [], plants: [], stats: { born: 0, died: 0, added: 0, maxGen: 1 }, graveyard: [] };
    for (let i = 0; i < settings.startFish; i++) {
      makeFish(state, rng, settings, founderGenes(rng), { ageH: 24 * rng.range(ADULT_DAYS, ADULT_DAYS + 10), sex: i % 2 ? 'm' : 'f' });
    }
    for (let i = 0; i < settings.startPlants; i++) {
      const p = makePlant(state, rng, TANK.left + 120 + ((i + 0.5) / settings.startPlants) * 760 + rng.range(-60, 60));
      p.h = rng.range(120, 260);
    }
    return state;
  },

  prepare(state) {
    state.fx = { bubbles: [], flakes: [], ghosts: [], sparkles: [], bubbleAcc: 0, feedAt: null, newcomers: [] };
  },

  startLive(state, rng, emit, settings, options) {
    for (let i = 0; i < (options.addFish ?? 0); i++) {
      const f = makeFish(state, rng, settings, founderGenes(rng), { x: rng.range(250, 830), y: TANK.water + 30, ageH: 24 * rng.range(ADULT_DAYS, ADULT_DAYS + 6) });
      state.stats.added++;
      emit({ type: 'added', name: f.name });
    }
    for (let i = 0; i < (options.addPlants ?? 0); i++) {
      makePlant(state, rng, rng.range(TANK.left + 60, TANK.right - 60), 40);
      emit({ type: 'plantAdded' });
    }
    if (options.feed) state.fx.feedAt = 2.5;
    state.fx.names = !!options.names;
  },

  tick(state, hours, rng, emit, settings) {
    let left = hours;
    while (left > 1e-9) {
      const dt = Math.min(left, 0.5);
      const cap = settings.capacity + state.plants.length * 0.5;
      const crowd = state.fish.length / cap;
      for (const f of [...state.fish]) {
        f.ageH += dt;
        f.cool -= dt;
        if (f.ageH >= f.lifeH) {
          die(state, f, 'old age', emit);
          continue;
        }
        const risk = 0.0003 + (crowd > 1 ? (crowd - 1) * 0.012 * (isFry(f) ? 3 : 1) : 0);
        if (rng.next() < risk * dt) die(state, f, crowd > 1 ? 'crowding' : 'illness', emit);
      }
      const males = state.fish.filter((f) => f.sex === 'm' && isAdult(f));
      if (males.length) {
        for (const mom of state.fish.filter((f) => f.sex === 'f' && isAdult(f) && f.cool <= 0)) {
          const p = settings.breedRate * Math.max(0, 1.15 - crowd) * dt;
          if (rng.next() >= p || state.fish.length >= MAX_FISH) continue;
          const dad = rng.pick(males);
          const clutch = rng.int(1, settings.maxClutch);
          for (let i = 0; i < clutch && state.fish.length < MAX_FISH; i++) {
            const { genes, mutant } = mixGenes(mom.genes, dad.genes, rng, settings.mutation);
            const baby = makeFish(state, rng, settings, genes, { x: mom.x + rng.range(-30, 30), y: clamp(mom.y + rng.range(-20, 20), SWIM.y0, SWIM.y1), gen: Math.max(mom.gen, dad.gen) + 1 });
            state.stats.born++;
            emit({ type: 'birth', name: baby.name, mom: mom.name, dad: dad.name, gen: baby.gen, mutant });
            state.fx?.sparkles?.push({ x: baby.x, y: baby.y, t: 0 });
          }
          mom.cool = 24 * rng.range(5, 9);
        }
      }
      for (const p of [...state.plants]) {
        p.ageH += dt;
        p.h = Math.min(p.maxH, p.h + (settings.plantGrowth / 24) * dt * (1 - (p.h / p.maxH) * 0.6));
        if (p.h > p.maxH * 0.6 && state.plants.length < settings.maxPlants && rng.next() < 0.0025 * dt) {
          makePlant(state, rng, p.x + (rng.next() < 0.5 ? -1 : 1) * rng.range(70, 170));
          emit({ type: 'sprout' });
        }
      }
      state.hours += dt;
      left -= dt;
    }
  },

  animate(state, dt, rng, emit, settings, mode) {
    const fx = state.fx;
    const light = lightLevel(state, settings);
    const pace = (mode.lapse ? 2.4 : 1) * (0.35 + 0.65 * light);

    if (!mode.lapse && fx.feedAt != null && mode.t >= fx.feedAt) {
      fx.feedAt = null;
      const cx = rng.range(350, 730);
      for (let i = 0; i < 28; i++) fx.flakes.push({ x: cx + rng.range(-160, 160), y: TANK.water + rng.range(-10, 10), vy: rng.range(25, 55), ph: rng.range(0, 6), rest: 0, hue: rng.pick([20, 35, 0, 90]) });
      emit({ type: 'feed' });
    }

    for (const f of state.fish) {
      const speed = 75 * f.genes.speed * (isFry(f) ? 0.7 : 1) * pace;
      let tx = f.tx, ty = f.ty;
      let chasing = null;
      if (fx.flakes.length && !isFry(f)) {
        let best = 700 * 700;
        for (const fl of fx.flakes) {
          const d = (fl.x - f.x) ** 2 + (fl.y - f.y) ** 2;
          if (d < best) { best = d; chasing = fl; }
        }
        if (chasing) {
          tx = chasing.x; ty = chasing.y;
          if (best < 22 * 22) {
            fx.flakes.splice(fx.flakes.indexOf(chasing), 1);
            chasing = null;
          }
        }
      }
      f.retarget -= dt * (mode.lapse ? 2.4 : 1);
      if (!chasing && (f.retarget <= 0 || Math.hypot(tx - f.x, ty - f.y) < 30)) {
        f.tx = rng.range(SWIM.x0, SWIM.x1);
        f.ty = isFry(f) ? rng.range(SWIM.y1 - 380, SWIM.y1) : light < 0.3 ? rng.range(SWIM.y1 - 600, SWIM.y1) : rng.range(SWIM.y0, SWIM.y1);
        f.retarget = rng.range(3, 9);
        tx = f.tx; ty = f.ty;
      }
      const dx = tx - f.x, dy = ty - f.y;
      const dist = Math.hypot(dx, dy) || 1;
      const want = chasing ? speed * 1.8 : speed * Math.min(1, dist / 80);
      const k = Math.min(1, dt * 1.6);
      f.vx += ((dx / dist) * want - f.vx) * k;
      f.vy += ((dy / dist) * want * 0.6 - f.vy) * k;
      f.x = clamp(f.x + f.vx * dt, SWIM.x0, SWIM.x1);
      f.y = clamp(f.y + f.vy * dt, SWIM.y0, SWIM.y1);
      if (Math.abs(f.vx) > 10) f.face = Math.sign(f.vx);
      f.phase += dt * (5 + Math.hypot(f.vx, f.vy) / 12);
    }

    fx.bubbleAcc += dt * (mode.lapse ? 14 : 9);
    while (fx.bubbleAcc >= 1) {
      fx.bubbleAcc--;
      fx.bubbles.push({ x: 935 + rng.range(-12, 12), y: TANK.sand, r: rng.range(3, 9), vy: rng.range(110, 190), ph: rng.range(0, 6) });
    }
    for (const b of fx.bubbles) {
      b.y -= b.vy * dt * (mode.lapse ? 1.6 : 1);
      b.ph += dt * 6;
    }
    fx.bubbles = fx.bubbles.filter((b) => b.y > TANK.water + 6);

    for (const fl of fx.flakes) {
      if (fl.y < TANK.sand) {
        fl.y += fl.vy * dt;
        fl.ph += dt * 3;
        fl.x += Math.sin(fl.ph) * 20 * dt;
      } else fl.rest += dt;
    }
    fx.flakes = fx.flakes.filter((fl) => fl.rest < 6);
    for (const gh of fx.ghosts) {
      gh.t += dt;
      gh.y = Math.max(TANK.water + 20, gh.y - 40 * dt);
    }
    fx.ghosts = fx.ghosts.filter((gh) => gh.t < 3.5);
    for (const s of fx.sparkles) s.t += dt;
    fx.sparkles = fx.sparkles.filter((s) => s.t < 1);
  },

  describe(e, state, mode) {
    switch (e.type) {
      case 'birth':
        return e.mutant
          ? { text: `${e.name} was born with a rare look!`, color: '#ffd6ff', important: true, sound: { type: 'chime', freq: 880, gain: 0.7 } }
          : { text: `${e.name} was born (gen ${e.gen})`, color: '#bff4ff', sound: { type: 'pop', freq: 900, gain: mode.lapse ? 0.25 : 0.5 } };
      case 'death':
        return { text: `RIP ${e.name} (${e.ageDays} days)`, color: '#d0d0d8', important: e.adult, sound: { type: 'bell', freq: 220, gain: 0.35 } };
      case 'added':
        return { text: `${e.name} joined the tank!`, color: '#fff2a8', important: true, sound: { type: 'chime', freq: 660, gain: 0.7 } };
      case 'plantAdded':
        return { text: 'New plant added', color: '#b8ffb0', sound: { type: 'pluck', freq: 523, gain: 0.4 } };
      case 'sprout':
        return { text: 'A new plant sprouted', color: '#b8ffb0' };
      case 'feed':
        return { sound: { type: 'marimba', freq: 784, gain: 0.5 } };
    }
    return null;
  },

  lapseLabel(plan) {
    const d = Math.round(plan.simDays * 10) / 10;
    return d === 1 ? '1 day later' : `${d} days later`;
  },

  summary(counts) {
    const parts = [`${counts.birth ?? 0} born`, `${counts.death ?? 0} died`];
    if (counts.sprout) parts.push(`${counts.sprout} new plant${counts.sprout > 1 ? 's' : ''}`);
    return `Since last time: ${parts.join(' · ')}`;
  },

  draw(ctx, state, view, settings) {
    const t = view.t;
    const fx = state.fx;
    const light = lightLevel(state, settings);
    ctx.drawImage(backdrop(view.cache), 0, 0);

    // Light rays from the lamp
    if (light > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const x = 150 + i * 200 + Math.sin(t * 0.3 + i) * 40;
        const grad = ctx.createLinearGradient(0, TANK.water, 0, TANK.sand);
        grad.addColorStop(0, `rgba(255,255,230,${0.07 * light})`);
        grad.addColorStop(1, 'rgba(255,255,230,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x - 40, TANK.water);
        ctx.lineTo(x + 40, TANK.water);
        ctx.lineTo(x + 160, TANK.sand);
        ctx.lineTo(x - 20, TANK.sand);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const p of state.plants) drawPlant(ctx, p, t);
    for (const fl of fx.flakes) {
      ctx.fillStyle = hsl(fl.hue, 70, 55);
      ctx.fillRect(fl.x - 4, fl.y - 3, 8, 6);
    }
    for (const gh of fx.ghosts) drawFish(ctx, gh, { alpha: Math.max(0, 1 - gh.t / 3.5), dead: true, len: gh.len });
    const order = [...state.fish].sort((a, b) => fishLen(a) - fishLen(b));
    for (const f of order) drawFish(ctx, f);
    if (fx.names) {
      ctx.font = '600 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const f of order) {
        if (isFry(f)) continue;
        ctx.fillStyle = '#0008';
        ctx.fillText(f.name, f.x + 2, f.y + fishLen(f) * 0.38 + 30);
        ctx.fillStyle = '#fff';
        ctx.fillText(f.name, f.x, f.y + fishLen(f) * 0.38 + 28);
      }
    }
    for (const s of fx.sparkles) {
      ctx.strokeStyle = `rgba(255,255,255,${1 - s.t})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 10 + s.t * 50, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2.5;
    for (const b of fx.bubbles) {
      ctx.beginPath();
      ctx.arc(b.x + Math.sin(b.ph) * 6, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Lights off: the tank goes dark blue.
    if (light < 0.98) {
      ctx.fillStyle = `rgba(2,8,30,${(1 - light) * 0.6})`;
      ctx.fillRect(TANK.left, TANK.rim, TANK.right - TANK.left, TANK.bottom - TANK.rim);
    }
    drawFrame(ctx);
  },

  drawHud(ctx, state) {
    const fish = state.fish;
    const adults = fish.filter(isAdult).length;
    const oldest = fish.reduce((a, b) => (!a || b.ageH > a.ageH ? b : a), null);
    const tankDay = Math.floor(state.hours / 24) + 1;
    const age = `Tank age ${tankDay} day${tankDay === 1 ? '' : 's'}`;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fff';
    ctx.font = '800 46px system-ui, sans-serif';
    ctx.fillText(`${fish.length} fish  ·  ${adults} adults  ·  ${state.plants.length} plants`, W / 2, TANK.bottom + 44);
    ctx.font = '600 34px system-ui, sans-serif';
    ctx.fillStyle = '#e6d3bf';
    ctx.fillText(`Born ${state.stats.born}  ·  Died ${state.stats.died}  ·  Generation ${state.stats.maxGen}`, W / 2, TANK.bottom + 108);
    const line3 = oldest ? `Oldest: ${oldest.name}, ${Math.floor(ageDays(oldest))} days  ·  ${age}` : `The tank is empty  ·  ${age}`;
    ctx.fillStyle = '#bfae9c';
    ctx.fillText(line3, W / 2, TANK.bottom + 158);
    ctx.restore();
  },
};

export { mixGenes, founderGenes };
