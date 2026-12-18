import { createRng } from './rng.js';
import { hexToHsl } from './color.js';
import { createTrigger } from './events.js';
import { createObject } from './objects.js';

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 60;

// A deterministic simulation: the same config and seed always plays out the same way,
// so the live preview and the exported video match.
//
// `time` is video time. Physics can run slower than video time during slow motion, and stops
// while frozen (end screen).
export class Sim {
  constructor(config, boundaries, actions) {
    this.config = config;
    this.width = WIDTH;
    this.height = HEIGHT;
    this.rng = createRng(config.seed);
    this.time = 0;
    this.balls = [];
    this.particles = [];
    this.messages = [];
    this.floaters = []; // floating damage numbers
    this.events = [];
    this.nextId = 0;
    this.depth = 0;
    this.stats = { balls: 0, escapes: 0, bounces: 0, corners: 0 };

    // State that actions can change.
    this.timeScale = 1;
    this.slowUntil = 0;
    this.frozen = false;
    this.endScreen = null;
    this.endTime = null;
    this.background = null;
    this.flash = null;
    this.titleText = null;
    this.counterText = null;
    this.winner = null;

    const bDef = boundaries[config.boundary.type];
    this.boundary = bDef.create(config.boundary, this);
    this.objects = (config.objects ?? []).filter((o) => o.enabled !== false).map((o) => createObject(o, this));
    this.touchingBefore = new Set();
    this.listensForTouch = config.rules.some((r) => r.enabled !== false && r.when === 'touch');
    this.triggers = config.rules
      .filter((r) => r.enabled !== false)
      .map((r) => createTrigger(r, this, actions));

    const b = config.balls;
    const at = b.spawn === 'center' ? 'center' : 'random';
    if (b.racers?.length) {
      // Racers: one named, colored ball each.
      // Each racer can override size, speed and stats; blank means "use the Balls defaults".
      const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? undefined : Number(v));
      for (const racer of b.racers) {
        this.spawnBall({
          at, silent: true, name: racer.name, color: racer.color,
          r: num(racer.radius), speed: num(racer.speed),
          stats: { hp: num(racer.health), armor: num(racer.armor), damage: num(racer.damage) },
        });
      }
    } else {
      for (let i = 0; i < b.count; i++) this.spawnBall({ at, silent: true });
    }
    this.stats.balls = this.liveBalls().length;
  }

  liveBalls() {
    return this.balls.filter((b) => !b.escaped && !b.dead);
  }

  // Record an event (for sound) and run any rules listening for it.
  emit(event) {
    const e = { ...event, time: this.time };
    this.events.push(e);
    if (this.depth > 4) return; // stop runaway chains (e.g. "on spawn → spawn")
    this.depth++;
    for (const t of this.triggers) t.handle(e);
    this.depth--;
  }

  // Take the events since the last call (used for sound).
  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get ended() {
    return this.time >= Math.min(this.config.duration, this.endTime ?? Infinity) - 1e-9;
  }

  spawnBall(opts = {}) {
    const { balls: b, world } = this.config;
    if (this.liveBalls().length >= world.maxBalls) return null;
    const rng = this.rng;
    const c = this.boundary.center;
    const r = opts.r ?? b.radius;
    let x = opts.x, y = opts.y;
    if (x === undefined) {
      if (opts.at === 'random') {
        const maxD = Math.max(0, this.boundary.innerRadius - r) * 0.8;
        const d = Math.sqrt(rng.next()) * maxD, a = rng.angle();
        x = c.x + Math.cos(a) * d;
        y = c.y + Math.sin(a) * d;
      } else {
        x = c.x + rng.range(-2, 2);
        y = c.y + rng.range(-2, 2);
      }
    }
    let vx = opts.vx, vy = opts.vy;
    if (vx === undefined) {
      const a = rng.angle();
      const s = (opts.speed ?? b.speed) * rng.range(0.85, 1.15);
      vx = Math.cos(a) * s;
      vy = Math.sin(a) * s;
    }
    const id = this.nextId++;
    let hue, sat, light;
    if (opts.color) {
      ({ h: hue, s: sat, l: light } = hexToHsl(opts.color));
    } else if (opts.hue !== undefined) {
      hue = opts.hue; sat = opts.sat ?? 90; light = opts.light ?? 62;
    } else if (b.colorMode === 'single') {
      ({ h: hue, s: sat, l: light } = hexToHsl(b.color));
    } else {
      hue = (id * 47 + rng.range(0, 20)) % 360; sat = 90; light = 62;
    }
    // aspect = height / width of the ball's hitbox (only the screen box uses non-round hitboxes).
    const aspect = b.look === 'sprite' ? b.spriteAspect : 1;
    const name = opts.name ?? '';
    // Stats: copies and pieces pass theirs on (opts.stats); everyone else starts from the Balls defaults.
    const st = opts.stats ?? {};
    const maxHp = st.maxHp ?? st.hp ?? b.health;
    const ball = {
      id, name, x, y, vx, vy, r, aspect, hue, sat, light, bounces: 0, corners: 0, escaped: false, age: 0,
      hp: st.hp ?? maxHp, maxHp, armor: st.armor ?? b.armor, damage: st.damage ?? b.damage,
    };
    // A ball born inside an object doesn't count as hitting it (otherwise "duplicate on touch" never stops).
    ball.inObjects = new Set(this.objects.filter((o) => o.overlaps(ball)).map((o) => o.name));
    this.balls.push(ball);
    if (!opts.silent) this.emit({ type: 'spawn', ball });
    return ball;
  }

  // Particles for explosions. They only look nice; they never touch anything.
  burst(x, y, hue, { particles, power, size, life }) {
    for (let i = 0; i < particles; i++) {
      const a = this.rng.angle();
      const s = power * this.rng.range(0.3, 1);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        r: size * this.rng.range(0.5, 1.2), hue: hue + this.rng.range(-25, 25),
        life, age: 0,
      });
    }
  }

  // Fill in {balls}, {time}, ... with the current values.
  // {name} is the name of the ball that caused the event (when there is one).
  formatText(text, ball) {
    return String(text ?? '')
      .replaceAll('{name}', ball?.name || (ball ? `Ball ${ball.id + 1}` : ''))
      .replaceAll('{leader}', this.leader())
      .replaceAll('{hp}', ball ? Math.round(ball.hp) : '')
      .replaceAll('{winner}', this.winner ? this.winner.name || `Ball ${this.winner.id + 1}` : '')
      .replaceAll('{balls}', this.stats.balls)
      .replaceAll('{escapes}', this.stats.escapes)
      .replaceAll('{bounces}', this.stats.bounces)
      .replaceAll('{corners}', this.stats.corners)
      .replaceAll('{time}', this.time.toFixed(1));
  }

  // Name of the racer with the most corner hits, then wall hits.
  leader() {
    let best = null;
    for (const b of this.balls) {
      if (!b.name || b.dead) continue;
      if (!best || b.corners > best.corners || (b.corners === best.corners && b.bounces > best.bounces)) best = b;
    }
    return best?.name ?? '';
  }

  // Lower (or raise, with a negative amount) a ball's health. Fires "damage" and, at zero, "ko".
  hurt(ball, amount, other) {
    if (ball.dead || ball.ko) return;
    ball.hp = Math.min(ball.maxHp, ball.hp - amount);
    if (this.config.visuals.showDamage && amount) {
      this.floaters.push({ x: ball.x, y: ball.y - ball.r, at: this.time, text: amount > 0 ? `-${Math.round(amount)}` : `+${Math.round(-amount)}`, heal: amount < 0 });
    }
    if (amount > 0) this.emit({ type: 'damage', ball, other, amount });
    if (ball.hp <= 0) {
      ball.hp = 0;
      ball.ko = true;
      this.emit({ type: 'ko', ball, other });
    }
  }

  showMessage(p) {
    this.messages.push({ ...p, at: this.time });
  }

  step(dt) {
    if (this.slowUntil && this.time >= this.slowUntil) {
      this.timeScale = 1;
      this.slowUntil = 0;
    }
    if (!this.frozen) {
      const physDt = dt * this.timeScale;
      const n = this.config.world.substeps;
      for (let s = 0; s < n; s++) this.substep(physDt / n);
      this.stepParticles(physDt);
    }
    this.time += dt;
    for (const t of this.triggers) t.tick(dt);

    // Remove popped balls and escaped balls that have left the screen.
    const pad = 300;
    this.balls = this.balls.filter(
      (b) => !b.dead && !(b.escaped && (b.x < -pad || b.x > this.width + pad || b.y < -pad || b.y > this.height + pad)),
    );
    this.messages = this.messages.filter((m) => !m.seconds || this.time < m.at + m.seconds);
    this.floaters = this.floaters.filter((f) => this.time < f.at + 0.9);
    const before = this.stats.balls;
    this.stats.balls = this.liveBalls().length;
    if (before > 1 && this.stats.balls === 1 && !this.lastBallFired) {
      this.lastBallFired = true;
      this.emit({ type: 'lastBall', ball: this.liveBalls()[0] });
    }
  }

  stepParticles(dt) {
    const g = this.config.world.gravity * 0.5;
    for (const p of this.particles) {
      p.vy += g * dt;
      p.vx *= 1 - 1.5 * dt;
      p.vy *= 1 - 1.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.age += dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  substep(h) {
    const { world } = this.config;
    this.boundary.update(h, this.time);
    for (const o of this.objects) o.update(h);
    const dragK = Math.max(0, 1 - world.drag * h);

    for (const ball of this.balls) {
      ball.vy += world.gravity * h;
      ball.vx *= dragK;
      ball.vy *= dragK;
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > world.maxSpeed) {
        ball.vx *= world.maxSpeed / sp;
        ball.vy *= world.maxSpeed / sp;
      }
      // Where the ball was before this step: walls use it to tell which side the ball belongs on.
      ball.px = ball.x;
      ball.py = ball.y;
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;
      ball.age += h;
    }

    // Balls only need checking against each other if they react, or a rule listens for touches.
    if (this.config.balls.contact !== 'pass through' || this.listensForTouch) {
      this.touchingNow = new Set();
      this.collideBalls(world.restitution);
      this.touchingBefore = this.touchingNow;
    }

    // Copy, because rules may spawn balls while we loop.
    for (const ball of this.balls.slice()) {
      if (ball.escaped || ball.dead) continue;
      if (this.boundary.collide(ball, world.restitution)) {
        ball.bounces++;
        this.stats.bounces++;
        this.emit({ type: 'bounce', ball });
      }
      for (const o of this.objects) {
        if (ball.dead) break;
        o.interact(ball, world.restitution);
      }
      if (!ball.dead && this.boundary.isEscaped(ball)) {
        ball.escaped = true;
        this.stats.escapes++;
        this.emit({ type: 'escape', ball });
      }
    }
    if (this.balls.some((b) => b.dead)) this.balls = this.balls.filter((b) => !b.dead);
  }

  // Ball-to-ball contact using a grid so hundreds of balls stay fast.
  collideBalls(restitution) {
    const live = this.liveBalls();
    if (live.length < 2) return;
    let maxR = 0;
    for (const b of live) maxR = Math.max(maxR, b.r);
    const cell = maxR * 2;
    const grid = new Map();
    for (const b of live) {
      const key = Math.floor(b.x / cell) * 73856093 ^ Math.floor(b.y / cell) * 19349663;
      let list = grid.get(key);
      if (!list) grid.set(key, (list = []));
      list.push(b);
    }
    for (const a of live) {
      const gx = Math.floor(a.x / cell), gy = Math.floor(a.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const list = grid.get((gx + ox) * 73856093 ^ (gy + oy) * 19349663);
          if (!list) continue;
          for (const b of list) {
            if (b.id <= a.id || a.dead || b.dead) continue;
            this.resolvePair(a, b, restitution);
          }
        }
      }
    }
  }

  // Two balls overlap. Order of things:
  //   1. a "touch" event goes to the rules (once when the balls first meet), with both balls'
  //      sizes still as they were, so conditions like "smaller than the other ball" are fair;
  //   2. then the "When balls touch" setting does its thing (bounce, merge, pop).
  resolvePair(a, b, restitution) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (dist >= min || dist === 0) return;

    const { contact, contactGrace } = this.config.balls;
    const key = `${a.id}:${b.id}`;
    this.touchingNow.add(key);
    // Freshly spawned balls start on top of each other; give them a moment to spread out.
    const settled = a.age >= contactGrace && b.age >= contactGrace;
    if (settled && !this.touchingBefore.has(key)) {
      this.emit({ type: 'touch', ball: a, other: b, kind: contact });
    }
    if (a.dead || b.dead || contact === 'pass through') return;

    if (contact !== 'bounce') {
      if (!settled) return;
      const sameSize = Math.abs(a.r - b.r) < 0.5;
      // Older ball counts as bigger on a tie (only matters for merge).
      const [big, small] = a.r >= b.r ? [a, b] : [b, a];
      if (contact === 'merge') {
        const ma = big.r * big.r, mb = small.r * small.r;
        big.vx = (big.vx * ma + small.vx * mb) / (ma + mb);
        big.vy = (big.vy * ma + small.vy * mb) / (ma + mb);
        big.r = Math.sqrt(ma + mb);
        small.dead = true;
        return;
      }
      if (contact === 'pop both') {
        a.dead = b.dead = true;
        return;
      }
      if (contact === 'pop smaller' && !sameSize) {
        small.dead = true;
        return;
      }
      // pop smaller with two equal balls: nobody loses, they bounce instead.
    }

    const nx = dx / dist, ny = dy / dist;
    const ma = a.r * a.r, mb = b.r * b.r;
    const overlap = min - dist;
    a.x -= nx * overlap * (mb / (ma + mb));
    a.y -= ny * overlap * (mb / (ma + mb));
    b.x += nx * overlap * (ma / (ma + mb));
    b.y += ny * overlap * (ma / (ma + mb));
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv > 0) return;
    const j = (-(1 + restitution) * rv) / (1 / ma + 1 / mb);
    a.vx -= (j / ma) * nx;
    a.vy -= (j / ma) * ny;
    b.vx += (j / mb) * nx;
    b.vy += (j / mb) * ny;
  }
}
