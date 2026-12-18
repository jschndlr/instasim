import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import { Sim, WIDTH, HEIGHT, FPS } from './sim.js';
import { Renderer } from './render.js';
import { SoundDesigner, playNote, createMaster } from './audio.js';
import { createRng } from './rng.js';
import { loadSprite } from './sprites.js';

const SAMPLE_RATE = 48000;
let aacReady = null;

async function ensureAac() {
  aacReady ??= (async () => {
    if (!(await canEncodeAudio('aac'))) registerAacEncoder();
  })();
  return aacReady;
}

// Run the simulation once without drawing, just to collect the notes it plays.
function collectNotes(config, boundaries, rules, frames) {
  const sim = new Sim(config, boundaries, rules);
  const sound = new SoundDesigner(config.audio);
  const rng = createRng(`${config.seed}-audio`).next;
  const notes = [];
  for (let i = 0; i < frames; i++) {
    sim.step(1 / FPS);
    for (const n of sound.notesFor(sim.drainEvents(), rng)) notes.push({ ...n, time: (i + 1) / FPS });
  }
  return notes;
}

async function renderAudio(notes, config, seconds) {
  const ac = new OfflineAudioContext(2, Math.ceil(SAMPLE_RATE * (seconds + 0.1)), SAMPLE_RATE);
  const master = createMaster(ac);
  for (const n of notes) playNote(ac, master, n.time, n, config.audio.volume);
  return ac.startRendering();
}

// Render the config to an MP4 (H.264 + AAC, 1080x1920 @ 60fps), faster than real time where the
// computer allows. onProgress gets a 0..1 value; return false from shouldContinue to cancel.
export async function exportMp4(config, boundaries, rules, { onProgress, shouldContinue } = {}) {
  if (!(await canEncodeVideo('avc', { width: WIDTH, height: HEIGHT }))) {
    throw new Error('This browser cannot encode H.264 video. Use a recent Chrome, Edge or Safari.');
  }
  await ensureAac();
  if (config.balls.look === 'sprite') await loadSprite(config.balls.sprite);

  const frames = Math.round(config.duration * FPS);
  onProgress?.(0, 'Rendering sound');
  const notes = collectNotes(config, boundaries, rules, frames);
  const audioBuffer = await renderAudio(notes, config, config.duration);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const renderer = new Renderer(canvas);
  const sim = new Sim(config, boundaries, rules);

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH, keyFrameInterval: 1 });
  const audio = new AudioBufferSource({ codec: 'aac', bitrate: 192_000 });
  output.addVideoTrack(video, { frameRate: FPS });
  output.addAudioTrack(audio);
  await output.start();

  await audio.add(audioBuffer);
  audio.close();

  renderer.draw(sim);
  for (let i = 0; i < frames; i++) {
    if (shouldContinue && !shouldContinue()) {
      await output.cancel();
      return null;
    }
    await video.add(i / FPS, 1 / FPS);
    sim.step(1 / FPS);
    sim.drainEvents();
    renderer.draw(sim);
    if (i % 15 === 0) {
      onProgress?.(i / frames, 'Rendering video');
      await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
    }
  }
  video.close();
  onProgress?.(1, 'Finishing');
  await output.finalize();
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}
