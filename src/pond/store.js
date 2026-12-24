// What this browser remembers: the pond as it is now, and the checkpoints to go back to.
// Browser storage is small (about 5 MB) and can be cleared, so the page also offers a backup file.
const NOW = 'instasim.pond.save';
const POINTS = 'instasim.pond.checkpoints';
const AUTOS = 4; // checkpoints made for you, before something big; the oldest make room

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const sound = (c) => c && typeof c.id === 'string' && typeof c.name === 'string' && Number.isFinite(c.at) && c.state && typeof c.state === 'object';
export const cleanPoints = (list) => (Array.isArray(list) ? list.filter(sound) : [])
  .map(({ id, name, at, auto, thumb, state }) => ({ id, name, at, auto: !!auto, thumb: /^data:image\/jpeg;base64,[\w+/=]+$/.test(thumb) ? thumb : '', state }));

export const loadNow = () => read(NOW);
export const setAside = (life) => write(`${NOW}.unread`, life); // kept in case it can be repaired
export const saveNow = (life) => write(NOW, life);

// Some browsers and private windows keep nothing. Checkpoints then last until the page is closed.
export const kept = write('instasim.pond.test', 1);

let points = cleanPoints(read(POINTS));
export const checkpoints = () => points;
export const checkpoint = (id) => points.find((c) => c.id === id);

// Keeps the old list when the browser has no room for the new one.
export function setPoints(list) {
  if (!write(POINTS, list) && kept) return false;
  points = list;
  return true;
}
export function addPoint({ name, auto = false, thumb = '', state }) {
  const at = Date.now();
  let list = [...points, { id: `c${at.toString(36)}${points.length}`, name, at, auto, thumb, state }];
  const autos = list.filter((c) => c.auto);
  if (autos.length > AUTOS) list = list.filter((c) => !autos.slice(0, autos.length - AUTOS).includes(c));
  return setPoints(list);
}
export const removePoint = (id) => setPoints(points.filter((c) => c.id !== id));
