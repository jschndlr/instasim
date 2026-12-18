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
