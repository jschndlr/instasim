// Render an episode to MP4 (H.264 + AAC, 1080x1920 @ 60fps). Runs the episode twice: once to
// collect the sounds, once to draw the frames. Both runs are identical because the episode is seeded.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import { playNote, createMaster } from '../engine/audio.js';
import { FPS, W, H } from './episode.js';

const SAMPLE_RATE = 48000;

// Plays each note as it comes. A scene with its own sounds passes another one of these.
const plainSound = (ac, master, volume) => ({ play: (time, notes) => notes.forEach((n) => playNote(ac, master, time, n, volume)) });

// makeEpisode is called with 'sound' for the first run and 'video' for the second.
export async function exportEpisode(makeEpisode, { volume = 0.8, onProgress, shouldContinue, makeSound = plainSound } = {}) {
  if (!(await canEncodeVideo('avc', { width: W, height: H }))) {
    throw new Error('This browser cannot encode H.264 video. Use a recent Chrome, Edge or Safari.');
  }
  if (!(await canEncodeAudio('aac'))) registerAacEncoder();

  onProgress?.(0, 'Rendering sound');
  const first = makeEpisode('sound');
  const seconds = first.seconds;
  const ac = new OfflineAudioContext(2, Math.ceil(SAMPLE_RATE * seconds), SAMPLE_RATE);
  const master = createMaster(ac);
  const sound = makeSound(ac, master, volume, first);
  while (!first.done) {
    const time = first.frame / FPS;
    sound.play(time, first.step(), first);
  }
  const audioBuffer = await ac.startRendering();

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const cache = {};
  const ep = makeEpisode('video');

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH, keyFrameInterval: 1 });
  const audio = new AudioBufferSource({ codec: 'aac', bitrate: 192_000 });
  output.addVideoTrack(video, { frameRate: FPS });
  output.addAudioTrack(audio);
  await output.start();
  await audio.add(audioBuffer);
  audio.close();

  const frames = ep.totalFrames;
  for (let i = 0; i < frames; i++) {
    if (shouldContinue && !shouldContinue()) {
      await output.cancel();
      return null;
    }
    ep.step();
    ep.draw(ctx, cache);
    await video.add(i / FPS, 1 / FPS);
    if (i % 15 === 0) {
      onProgress?.(i / frames, 'Rendering video');
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  video.close();
  onProgress?.(1, 'Finishing');
  await output.finalize();
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}
