# InstaSim

A tiny 2D physics playground for making Instagram Reels. Pick a boundary, stack some rules,
tweak everything live, then export a 1080×1920, 60fps MP4 with sound.

![Every escape spawns 3 more balls](docs/screenshot.png)

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

That opens the editor in your browser. Use a recent Chrome, Edge or Safari (export uses WebCodecs).

## Using the editor

- **Space** plays and pauses, **R** restarts.
- Every setting change restarts the sim from the beginning so you see its effect right away.
- **Seed**: the same settings plus the same seed always play out identically, so the export matches the preview.
  **New seed** keeps your settings and rolls a different start.
- **🎲 Randomize** rerolls every unlocked setting. Click the 🔓 next to a setting to lock it.
- **Presets**: ★ presets are built in. **Save as…** stores your own in the browser; **Download JSON / Import JSON** to back them up or share them.
- **Export MP4** renders the full length offline (faster than real time on most machines) and downloads the file.

## Building blocks

**Boundaries** (`src/boundaries/`)

| Boundary | What it does |
| --- | --- |
| Ring with gap | One spinning ring with an opening. Balls that leave through the gap "escape". |
| Nested rings | Several rings with offset gaps, each spinning; optionally a ring breaks once a ball gets past it. |
| Spinning polygon | Any regular polygon, with an optional gap in one side. |
| Screen box | Walls around the screen, no exit. Counts corner hits. |

**Rules** (`src/rules/`)

| Rule | What it does |
| --- | --- |
| Spawn balls on escape | When a ball escapes, N new balls appear (the "1 escapes, 3 spawn" reel). |
| Grow on bounce | Ball grows (or shrinks) on each wall hit. |
| Speed up on bounce | Multiplies speed on each wall hit. |
| Change color on bounce | Shifts the ball's hue on each wall hit. |
| Split on bounce | Every N bounces the ball splits into pieces. |
| Gap changes on escape | The boundary's gap widens or narrows each escape. |
| Spawn on a timer | Drops in a new ball every few seconds. |

**Sprites** (Balls section): set *Draw balls as* to *sprite* to draw each ball as an image, either the built-in retro logo (an original design) or your own upload (PNG with transparency works best; it's shrunk to 512px and saved inside the preset). *Tint sprite with ball color* recolors it, so rules like *Change color on bounce* still work. The ball's radius is half the sprite's width. In the screen box the hitbox is a rectangle matching the image, so edges and corners line up; other boundaries still use a circle. The box counts corner hits for the `{corners}` counter.

**When balls touch** (Balls section): pass through, bounce off each other, merge (the bigger one absorbs the smaller and keeps the combined size), pop both, or pop the smaller one. New balls get a short grace period so balls spawned on top of each other don't instantly merge or pop.

**Sound**: each bounce plays a note, either walking a scale, following your own note list
(e.g. `E5 D5 C5 D5 E5 E5 E5`), pitched by ball size, or random. Escapes play a chime or pop.

## Adding a rule

Create a file in `src/rules/`, then add it to `src/rules/index.js`. The panel builds its controls from `params`.

```js
// src/rules/bounceLimit.js
export default {
  id: 'bounceLimit',
  label: 'Pop after N bounces',
  params: {
    n: { type: 'number', label: 'Bounces', min: 1, max: 50, step: 1, default: 10 },
  },
  create(p, sim) {
    return {
      onBounce(ball) {
        if (ball.bounces >= p.n) ball.escaped = true; // leaves the play area
      },
    };
  },
};
```

Hooks: `onBounce(ball)`, `onEscape(ball)`, `onHit(a, b)` (ball-to-ball), `onStep(dt)`.
Use `sim.spawnBall({...})`, `sim.emit({type})` and `sim.rng` (never `Math.random`, so seeds stay repeatable).
Boundaries work the same way; see `src/boundaries/ringGap.js`.

Param types: `number` (`min`, `max`, `step`), `color`, `select` (`options`), `bool`, `text`.
Add `noRandom: true` to keep a setting out of Randomize, or `randomMin`/`randomMax` to narrow it.

## Tests

```bash
npm test
```

Runs every built-in preset headlessly and checks determinism and the escape/spawn rule.
