// Turning the pond into plain data and back, for autosave, checkpoints, backups and reels.
// Everything lives in the state except fx (on-screen extras), which pond.prepare() makes again.
import pond from './pond.js';
import { VARIETIES } from './koi.js';
import { newMind } from './swim.js';
import { createRng } from '../../engine/rng.js';

// Seven digits is far finer than anyone can see and halves the size. The clock keeps every digit.
export function pack(state) {
  const { fx, ...life } = state;
  return JSON.parse(JSON.stringify(life, (k, v) => (typeof v === 'number' && k !== 'hours' ? Number(v.toPrecision(7)) : v)));
}

const KOI_NUMBERS = ['ageDays', 'maxLength', 'sizeDays', 'lifespanDays', 'look', 'x', 'y', 'z', 'heading', 'speed', 'turn', 'phase', 'amp', 'thrust', 'beat', 'fin'];
const numbers = (o, keys) => o && keys.every((k) => Number.isFinite(o[k]));
const every = (list, keys) => Array.isArray(list) && list.every((o) => numbers(o, keys));

// Throws when the data is not a pond. A pond saved by an older version gains whatever is new.
export function unpack(data) {
  const bad = (what) => {
    throw new Error(`This is not a koi pond save (${what})`);
  };
  if (!data || typeof data !== 'object' || !Number.isFinite(data.hours) || data.hours < 0) bad('no clock');
  if (!Array.isArray(data.koi) || !data.koi.length || data.koi.length > 40) bad('no koi');
  for (const k of data.koi) {
    if (!Object.hasOwn(VARIETIES, k?.variety) || typeof k.name !== 'string' || typeof k.id !== 'string' || !numbers(k, KOI_NUMBERS)) bad('a koi is damaged');
    if (!Array.isArray(k.patches) || !k.patches.every((p) => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite))) bad('a pattern is damaged');
  }
  const rng = createRng(`load|${data.hours}`);
  const fresh = pond.create({}, createRng('pond-1'));
  const life = JSON.parse(JSON.stringify(data));
  delete life.fx;
  const state = { ...fresh, ...life, plants: { ...fresh.plants, ...life.plants } };
  const p = state.plants;
  if (!every(p.pads, ['x', 'z', 'r', 'rot', 'grown', 'tone']) || !every(p.weed, ['x', 'z', 'r', 'rot', 'tone'])) bad('the plants are damaged');
  if (!every(p.grass, ['x', 'y', 'z', 'h', 'w', 'a', 'tone']) || !every(p.reeds, ['x', 'y', 'z', 'h', 'w', 'a', 'tone'])) bad('the grass is damaged');
  if (!every(state.litter, ['x', 'z', 'a', 'tone', 'size']) || !Number.isFinite(state.murk) || !Array.isArray(state.names)) bad('the water is damaged');
  if (!pond.loadLayout(state, { rocks: state.rocks, decor: state.decor, pads: [] })) bad('the stones are damaged');
  state.koi = state.koi.map((k) => ({ ...newMind(rng), parents: null, ...k }));
  return state;
}
