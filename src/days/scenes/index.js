// Every "Day N of" scene. To add one, write a module like miner.js and list it here.
import miner from './miner.js';
import fishTank from './fishTank.js';

export const scenes = { [miner.id]: miner, [fishTank.id]: fishTank };

export const sceneDefaults = (scene) => Object.fromEntries(scene.settings.map((s) => [s.key, s.default]));
export const optionDefaults = (scene) => Object.fromEntries((scene.options ?? []).map((s) => [s.key, s.default]));
