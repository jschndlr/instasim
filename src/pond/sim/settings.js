// Everything the sliders can change. The page builds its sliders from this list.
const s = (group, key, label, min, max, step, value, unit = '') => ({ group, key, label, type: 'number', min, max, step, default: value, unit });

export const SETTINGS = [
  s('Movement', 'swimSpeed', 'Swimming speed', 0.3, 2.5, 0.1, 1, '×'),
  s('Movement', 'together', 'Swimming together', 0, 1, 0.05, 0.5),
  s('Movement', 'space', 'Personal space', 0.3, 2, 0.1, 1, '×'),
  s('Movement', 'appetite', 'Appetite', 0, 1, 0.05, 0.5),
  s('Life', 'growth', 'Growth speed', 0.2, 4, 0.1, 1, '×'),
  s('Life', 'births', 'Babies per year', 0, 4, 0.25, 1),
  s('Life', 'maxKoi', 'Most koi in the pond', 3, 14, 1, 8),
  s('Life', 'lifespan', 'Lifespan', 20, 100, 5, 50, ' years'),
  s('Seasons', 'leaves', 'Falling leaves', 0, 2, 0.1, 1, '×'),
  s('Seasons', 'snow', 'Snow', 0, 2, 0.1, 1, '×'),
  s('Seasons', 'ice', 'Freeze-over', 0, 1, 0.05, 0.9),
  s('Seasons', 'dirt', 'Pond gets dirty', 0, 2, 0.1, 1, '×'),
  s('Seasons', 'visits', 'Rare events', 0, 4, 0.25, 1, '×'),
];

const DEFAULTS = Object.fromEntries(SETTINGS.map((x) => [x.key, x.default]));
export const withDefaults = (settings) => ({ ...DEFAULTS, ...settings });
