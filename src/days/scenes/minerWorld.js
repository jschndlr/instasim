// Sizes and block types shared by the miner scene and its events. Low-res pixels unless noted.

export const LW = 135;
export const LH = 240;
export const S = 8;
export const GROUND = 186; // y of the ground line (low-res)
export const ROCK_X0 = 50;
export const COLS = LW - ROCK_X0;

// Block types. Stone shades: a b c, moss on top: m. Ores have a name and take longer to break.
export const BLOCKS = {
  a: { color: '#7d7f86', hp: 1 },
  b: { color: '#6c6e76', hp: 1 },
  c: { color: '#8b8a8f', hp: 1 },
  m: { color: '#5f8a3a', hp: 1 },
  k: { color: '#2a2a2e', hp: 1.5, ore: 'COAL' },
  i: { color: '#d9a47a', hp: 2, ore: 'IRON' },
  g: { color: '#ffd23f', hp: 2.5, ore: 'GOLD' },
  e: { color: '#36e07c', hp: 3, ore: 'EMERALD' },
  r: { color: '#ff3b5c', hp: 3, ore: 'RUBY' },
  d: { color: '#8ff7ff', hp: 4, ore: 'DIAMOND' },
};
