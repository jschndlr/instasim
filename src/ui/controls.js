// Builds a form control for one setting from its description in a params list.
// Returns the element; calls onChange(value) on every edit.
import { builtinSprites, fileToSprite } from '../engine/sprites.js';

export function control(key, def, value, onChange, { locked, onToggleLock } = {}) {
  if (def.type === 'hidden') return null;
  const row = document.createElement('div');
  row.className = `row row-${def.type}`;

  const label = document.createElement('label');
  label.textContent = def.label ?? key;
  row.append(label);

  let input;
  let readout;
  switch (def.type) {
    case 'number': {
      input = document.createElement('input');
      input.type = 'range';
      input.min = def.min;
      input.max = def.max;
      input.step = def.step ?? 1;
      input.value = value;
      readout = document.createElement('input');
      readout.type = 'number';
      readout.className = 'readout';
      readout.step = def.step ?? 1;
      readout.value = value;
      input.addEventListener('input', () => {
        readout.value = input.value;
        onChange(Number(input.value));
      });
      readout.addEventListener('change', () => {
        input.value = readout.value;
        onChange(Number(readout.value));
      });
      break;
    }
    case 'color':
      input = document.createElement('input');
      input.type = 'color';
      input.value = value;
      input.addEventListener('input', () => onChange(input.value));
      break;
    case 'select':
      input = document.createElement('select');
      for (const opt of def.options) {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = def.labels?.[opt] ?? opt;
        input.append(o);
      }
      input.value = value;
      input.addEventListener('change', () => onChange(input.value));
      break;
    case 'bool':
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = value;
      input.addEventListener('change', () => onChange(input.checked));
      break;
    case 'sprite': {
      // Pick a built-in sprite or upload your own image (PNG with transparency works best).
      input = document.createElement('select');
      for (const [id, s] of Object.entries(builtinSprites)) {
        const o = document.createElement('option');
        o.value = id;
        o.textContent = s.label;
        input.append(o);
      }
      if (!builtinSprites[value]) {
        const o = document.createElement('option');
        o.value = value;
        o.textContent = 'Uploaded image';
        input.append(o);
      }
      input.value = value;
      input.addEventListener('change', () => onChange(input.value));
      readout = document.createElement('button');
      readout.textContent = 'Upload…';
      readout.title = 'Use your own image (PNG, SVG, JPG)';
      const file = document.createElement('input');
      file.type = 'file';
      file.accept = 'image/*';
      file.hidden = true;
      readout.addEventListener('click', () => file.click());
      file.addEventListener('change', async () => {
        if (!file.files[0]) return;
        try {
          const { src } = await fileToSprite(file.files[0]);
          onChange(src);
        } catch (err) {
          alert(err.message);
        }
      });
      readout.append(file);
      break;
    }
    case 'text':
      input = document.createElement('input');
      input.type = 'text';
      input.value = value;
      input.addEventListener('input', () => onChange(input.value));
      break;
  }
  const field = document.createElement('div');
  field.className = 'field';
  field.append(input);
  if (readout) field.append(readout);
  row.append(field);

  if (onToggleLock && def.type !== 'text' && !def.noRandom) {
    const lock = document.createElement('button');
    lock.className = `lock ${locked ? 'on' : ''}`;
    lock.title = 'Lock: keep this value when randomizing';
    lock.textContent = locked ? '🔒' : '🔓';
    lock.addEventListener('click', () => {
      const on = onToggleLock();
      lock.classList.toggle('on', on);
      lock.textContent = on ? '🔒' : '🔓';
    });
    row.append(lock);
  }
  return row;
}

// Roll a random value for a setting, within its slider range.
export function randomValue(def, rnd = Math.random) {
  switch (def.type) {
    case 'number': {
      const lo = def.randomMin ?? def.min, hi = def.randomMax ?? def.max;
      const step = def.step ?? 1;
      const v = lo + rnd() * (hi - lo);
      return Number((Math.round(v / step) * step).toFixed(4));
    }
    case 'color': {
      const h = Math.floor(rnd() * 360);
      return hslToHex(h, 85, 60);
    }
    case 'select':
      return def.options[Math.floor(rnd() * def.options.length)];
    case 'bool':
      return rnd() < 0.5;
    default:
      return undefined;
  }
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
