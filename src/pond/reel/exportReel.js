// Turns a reel into an MP4 file. It gets its own canvas and a fresh style at full size, so the file
// does not depend on what is on screen or how fast this computer is.
import * as THREE from 'three';
import { exportEpisode } from '../../days/exportClip.js';
import { makeReel, FPS, W, H } from './reel.js';
import { createPondSound } from './sound.js';

export async function exportReel({ base, draft, sliders, style, onProgress, shouldContinue }) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  let look;
  try {
    renderer.setSize(W, H, false);
    look = style.create(renderer);
    look.setSize(W, H);
    look.reset();
    const paint = (state) => {
      if (renderer.getContext().isContextLost()) throw new Error('the graphics card stopped. Try again');
      look.render(state, 1 / FPS);
      return canvas;
    };
    return await exportEpisode(
      (run) => makeReel(base, draft, sliders, run === 'video' ? { onEvent: (e) => look.onEvent(e), paint } : {}),
      { onProgress, shouldContinue, makeSound: (ac, master, volume) => createPondSound(ac, master, volume, draft.take) },
    );
  } finally {
    look?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
