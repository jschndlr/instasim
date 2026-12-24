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
| Screen box | A rectangle with no exit: set its width, height and position. Counts corner hits. |

**Rules**: every rule is *When [event] → do [actions]*. One event can run any number of actions, and
the **+ Add rule…** menu has ready-made combos to start from.

| Events (`src/engine/events.js`) | |
| --- | --- |
| Ball hits a wall / a corner / escapes | Corners are counted in the screen box. |
| Balls touch, a ring breaks, a ball spawns | |
| Video starts, every few seconds, at a set time, ball count reaches N | |

Each rule can also fire only every Nth time (counted overall or per ball), or only the first time.

**Conditions** ("If …"): a rule only runs when all its conditions are true. You can check the ball's size,
speed, wall hits, corner hits, age or name, its size compared with the other ball (for touches), the
number of balls, the video time, or a random chance.

**Balls touch**: the rule runs once for each of the two balls, as "that ball", with the other one as
"the other ball", using their sizes from just before they touched. So *When balls touch, if ball size vs
the other ball is bigger → grow that ball, explode the other ball* is "bigger eats smaller". Touch rules work
in every "When balls touch" mode, including pass through. In the built-in *pop smaller* mode, two balls of
the same size bounce off each other instead of one popping.

| Actions (`src/actions/`) | |
| --- | --- |
| Spawn balls, grow / shrink, change speed, change color, split, remove ball | Ball actions apply to the ball from the event, the other ball (touches), all other balls, or all balls. |
| Explode | Particle burst with a boom; optionally removes the ball. |
| Show message | Pop-up text, e.g. `CORNER!`, for a few seconds or for good. |
| Change title / counter | Swap the top or bottom text. |
| End screen | Dims the scene, shows big text, optionally freezes, and can end the video N seconds later (the export gets shorter too). |
| Change background, slow motion, play sound, change gap size | |

Text can include `{balls}`, `{escapes}`, `{bounces}`, `{corners}`, `{time}`, `{name}`, `{leader}` and `{winner}`. In messages and end
screens they show the value at the moment the event happened.

**Health, armor, damage**: every ball has health, armor and damage (defaults in the Balls section; each racer
can override its size, speed, health, armor and damage, leave a box blank to use the default).
*Damage* takes away the other ball's damage stat (or a fixed amount) minus armor; *Heal* adds health back;
*Change stat* is for power-ups. Events: *Ball takes damage*, *Ball's health runs out* (with the attacker as
"the other ball") and *Only one ball left*. Conditions can check health, health %, armor and damage.
Turn on health bars and floating damage numbers under Look. `{hp}` shows the ball's health. See ★ Battle royale.

**Winners**: the *Declare winner* action makes a ball the winner (only the first one counts, unless you turn
that off) and fires *A ball wins*. Put what a win does in a *When a ball wins* rule: explode *all other balls*,
flash, show an end screen with `{winner} WINS!`, anything. `{winner}` works in any text, and conditions can check
*Ball is the winner* or *Someone has won*. The *Finish line* and *Goal circle* objects come wired up this way,
and so do the ★ Corner race and ★ Race to the goal presets.

**Objects**: extra lines, circles and boxes you place anywhere. Each one is either solid (balls bounce off
it) or a see-through zone, can spin, and fires *Ball hits an object* (once per touch) for rules, which can pick the
object by name. The **+ Add object…** menu adds ready-made ones with their rule: kill line, duplicator circle,
speed-up zone, shrink ring, spinning paddle, bumper. A ball that starts inside a zone (like a fresh copy) doesn't
count as hitting it until it leaves and comes back.

**Racers** (Balls section): add named balls, each with its own color. They replace *Starting balls*.
Use `{name}` in a message or end screen to show the ball that caused the event, so
*When ball hits a corner (first time only) → End screen "{name} WINS!"* makes a race; turn on
*Use the ball's color* to show it in the winner's color. Names are drawn under each ball (Look → Show ball names),
and `{leader}` in the counter shows the racer with the most corner hits.
See the ★ Corner race preset.

**Sprites** (Balls section): set *Draw balls as* to *sprite* to draw each ball as an image, either the built-in retro logo (an original design) or your own upload (PNG with transparency works best; it's shrunk to 512px and saved inside the preset). *Tint sprite with ball color* recolors it, so rules like *Change color on bounce* still work. The ball's radius is half the sprite's width. In the screen box the hitbox is a rectangle matching the image, so edges and corners line up; other boundaries still use a circle. The box counts corner hits for the `{corners}` counter.

**When balls touch** (Balls section): pass through, bounce off each other, merge (the bigger one absorbs the smaller and keeps the combined size), pop both, or pop the smaller one. New balls get a short grace period so balls spawned on top of each other don't instantly merge or pop.

**Sound**: each bounce plays a note, either walking a scale, following your own note list
(e.g. `E5 D5 C5 D5 E5 E5 E5`), pitched by ball size, or random. Escapes play a chime or pop.

## Adding an action

Create a file in `src/actions/`, then add it to `src/actions/index.js`. The panel builds its controls from `params`.

```js
// src/actions/shake.js
export default {
  id: 'shake',
  label: 'Nudge sideways',
  perBall: true, // acts on the ball from the event (or all balls)
  params: {
    amount: { type: 'number', label: 'Amount', min: 0, max: 1000, step: 10, default: 300 },
  },
  run(p, { sim, ball, event }) {
    ball.vx += sim.rng.range(-p.amount, p.amount);
  },
};
```

Use `sim.spawnBall({...})`, `sim.emit({type})` and `sim.rng` (never `Math.random`, so seeds stay repeatable).
New events are emitted with `sim.emit({ type, ball })` and listed in `src/engine/events.js`.
Boundaries work like actions; see `src/boundaries/ringGap.js`.

Param types: `number` (`min`, `max`, `step`), `color`, `select` (`options`), `bool`, `text`.
Add `noRandom: true` to keep a setting out of Randomize, `randomMin`/`randomMax` to narrow it, or
`showIf: (settings) => ...` to only show it when it applies.

## Tests

```bash
npm test
```

Runs every built-in preset headlessly and checks determinism and the escape/spawn rule.

## "Day 1 of…" series

A second tool for long-running daily series: open `http://localhost:5173/days.html` (or the
**Day 1 of…** link). Each series is one persistent world that you post a short clip of every day.

- **Scenes**: *8-bit miner vs a giant rock* (chips one block at a time, finds coal/iron/gold/gems,
  unlocks better pickaxes, sleeps at night) and *Fish tank* (fish grow up, pair up, have babies that
  mix their parents' looks with rare mutations, get old and die; plants grow and spread).
- **Every clip** = a time-lapse of the simulated days since the last clip (day counter ticking up),
  then a live part with the big "DAY N" title, a "since last time" line, your caption and stats.
- **Days since last clip** defaults to the calendar days since your last lock-in. **Time speed**
  (series settings) makes each real day simulate more, e.g. 7 = a week per clip.
- **Export MP4**, and when you're happy, **Lock in**: the clip's ending becomes the world's new state,
  so tomorrow continues from exactly what you posted. **New take** rerolls today's random events.
- Series live in browser storage. Use **History & backup → Download backup** now and then;
  **Undo last lock-in** keeps the last 10 days.

## Koi pond (look test)

`http://localhost:5173/pond.html`: a top-down pond in Three.js that starts with three koi of different ages. It has
its own page rather than a place in "Day 1 of…", but its reels work the same way.

- **Make a reel**: a time-lapse (days, years or until a season), a time of day to end at, then a live part with an
  event such as feeding time or a frog. Caption, day number, names and music are optional. Play it, try a new take, and
  Export MP4 (1080x1920, 60 fps, with sound). **Lock in** makes the pond carry on from where the reel ends.
- **Checkpoints**: the pond is saved in the browser as you go. Save a named checkpoint and go back to it, or start a reel
  from it. One is made for you before locking in, going back, starting over or opening a backup (the last 4 are kept).
  A backup file holds the pond, its checkpoints and the sliders.
- **Style**: anime or realistic, switched live on the same pond.
- **Time-lapse**: from live up to a month per second. Koi grow, patterns fill in, lily pads spread and seasons
  change. Above about 2 hours per second the daylight moves slower than the clock, so days don't flicker.
- **Koi**: each is always in a mood (drifting, hovering, swimming with a friend, nibbling at a lily pad), comes to food,
  and gives way to others. They have babies that mix their patterns, grow for decades and die of old age.
- **Seasons**: petals in spring, falling leaves in autumn, snow and ice in winter (some winters are harder). The season
  buttons jump ahead; the koi live through the days in between.
- **Your hand**: Touch, Feed and Net buttons on the pond. A poke startles koi; a finger held still draws the curious ones.
  Feeding and patience build trust. Leaves and algae build up over time and the net clears them.
- **Decorate**: drag stones, lily pads and decorations; add stones, lanterns, bridges, bamboo spouts and floating lamps.
  Koi swim around solid things. Starting over keeps the layout.
- **Sliders**: movement, life and seasons. They are listed in `src/pond/sim/settings.js`.
- **Rare events**: frog, turtle and rain come by chance as time passes, or at the press of a button.

The pond (`src/pond/sim/`) never draws, and styles (`src/pond/styles/`) never change the pond. To add a style, list
it in `src/pond/styles/index.js`; to add an event, list it in `src/pond/sim/events/index.js`.
