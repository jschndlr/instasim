// Every rule lives in its own file. A rule can react to these hooks:
//   onBounce(ball)  a ball hit a wall
//   onEscape(ball)  a ball left the boundary
//   onHit(a, b)     two balls collided
//   onStep(dt)      every physics step
// To add one, copy a file like speedOnBounce.js and add it to this list.
import spawnOnEscape from './spawnOnEscape.js';
import sizeOnBounce from './sizeOnBounce.js';
import speedOnBounce from './speedOnBounce.js';
import hueOnBounce from './hueOnBounce.js';
import splitOnBounce from './splitOnBounce.js';
import gapOnEscape from './gapOnEscape.js';
import spawnTimer from './spawnTimer.js';

export const rules = Object.fromEntries(
  [spawnOnEscape, sizeOnBounce, speedOnBounce, hueOnBounce, splitOnBounce, gapOnEscape, spawnTimer].map((r) => [r.id, r]),
);
