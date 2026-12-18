// Every action lives in its own file. An action looks like:
//   { id, label, params, perBall?, run(params, { sim, ball, event }) }
// perBall actions act on the ball from the event (or on every ball, see the "Apply to" setting).
// To add one, copy a file like speed.js and add it to this list.
import spawnBalls from './spawnBalls.js';
import grow from './grow.js';
import speed from './speed.js';
import color from './color.js';
import split from './split.js';
import duplicate from './duplicate.js';
import declareWinner from './declareWinner.js';
import damage from './damage.js';
import heal from './heal.js';
import changeStat from './changeStat.js';
import explode from './explode.js';
import removeBall from './removeBall.js';
import gap from './gap.js';
import message from './message.js';
import setText from './setText.js';
import endScreen from './endScreen.js';
import background from './background.js';
import slowMotion from './slowMotion.js';
import playSound from './playSound.js';

export const actions = Object.fromEntries(
  [declareWinner, damage, heal, changeStat, spawnBalls, grow, speed, color, split, duplicate, explode, removeBall, gap, message, setText, endScreen, background, slowMotion, playSound].map(
    (a) => [a.id, a],
  ),
);
