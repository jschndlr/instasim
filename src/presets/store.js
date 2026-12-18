import { builtinPresets } from './builtin.js';

const KEY = 'instasim.presets.v1';

export function loadUserPresets() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? [];
  } catch {
    return [];
  }
}

export function saveUserPresets(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function allPresets() {
  return [
    ...builtinPresets.map((p) => ({ ...p, builtin: true })),
    ...loadUserPresets(),
  ];
}
