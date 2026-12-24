# InstaSim

Vanilla JS + Vite browser app. No framework.

- `src/engine/sim.js` is the deterministic physics core. Never use `Math.random` inside the sim, boundaries or rules; use `sim.rng`.
- Rules are "when event → actions". Events and trigger settings: `src/engine/events.js`. Actions (`src/actions/`) and boundaries (`src/boundaries/`) are one file each and registered in that folder's `index.js`. The settings panel is generated from each module's `params`.
- Old configs (single-type rules, box margin) are converted in `normalizeConfig` (`src/engine/schema.js`); keep that working.
- Rule templates for the + Add rule menu: `src/presets/ruleTemplates.js`. Object templates: `src/presets/objectTemplates.js`.
- Rules can have conditions (`conditionKinds` in events.js). Touch events run each rule once per ball in the pair (ball/other swapped).
- Balls have hp/maxHp/armor/damage; `sim.hurt(ball, amount, attacker)` fires `damage` and `ko`. Racers can override size, speed and stats.
- Walls use the ball's previous position (`ball.px/py`) to decide its side, so balls shoved by other balls don't tunnel through.
- Placed objects (lines, circles, boxes; solid or zone) are in `src/engine/objects.js`; they emit `object` events.
- Shared settings (physics, balls, look, sound) live in `src/engine/schema.js`.
- Built-in presets: `src/presets/builtin.js`.
- Export (`src/engine/export.js`) runs the sim twice: once to collect notes for the audio, once to render frames. Uses mediabunny (H.264 + AAC MP4).
- Coordinates are pixels on a 1080x1920 canvas; the sim steps at 60fps with `world.substeps` substeps.
- Run `npm test` after changing physics; it runs every built-in preset headlessly.
- Koi pond look test: `pond.html` + `src/pond/`. `sim/` is the back end: facts only (JSON state), no drawing, same contract as a "Day 1 of" scene (`create`, `prepare`, `tick`, `animate`, `describe`), so it can be registered there later. `styles/` is the front end: a style gets the facts and must not change them. The two 3D styles share `render/rig.js` and supply GLSL paint per element. Units are metres, the water surface is y = 0. Koi movement is `sim/swim.js` (moods), births and old age `sim/family.js`, what the pointer does `sim/hand.js` (the page only calls `pond.setHand`), leaves and murky water `sim/litter.js`, stones and decorations `sim/decor.js` (add a kind there, its shape in `render/creatures.js` and its colours in each style's `skins`), sliders `sim/settings.js` (always read through `withDefaults`).
- Pond reels: `src/pond/reel/reel.js` wraps the pond as an `Episode` (from `src/days/episode.js`), so preview, export and lock in play out the same; `studio.js` is the panel (add a control to `FIELDS`), `sound.js` the water, drops and music, `exportReel.js` the MP4 (own canvas, fresh style, then `src/days/exportClip.js`). Saving is `sim/save.js`: `pack` drops `fx`, `unpack` checks the data and fills in what older saves lack, so new state needs a default there. Checkpoints are `store.js` + `checkpoints.js`. Files are handed over by `files.js`, which uses the `downloads` capability on claude.ai.
- Rare pond events: one file each in `src/pond/sim/events/`, listed in its `index.js`. If one has a body, add its mesh in `render/creatures.js`.
- "Day 1 of…" series: `days.html` + `src/days/`. Scenes in `src/days/scenes/` (registered in its `index.js`) export `create`, `tick(state, hours)` (world time, must work for any length), `animate` (on-screen motion), `draw`, `describe(event)`. `Episode` (`src/days/episode.js`) runs time-lapse + live part; preview, export and Lock in all use it with the same seed, so the locked-in world matches the clip. Use the episode's `rng`, never `Math.random`, in scenes. `npm test` covers them (`test/days.test.js`).
