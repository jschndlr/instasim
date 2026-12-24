// The pond's sound for reels: running water, rain, crickets, birds, drops and, if wanted, a slow tune.
// The same code plays the preview (a live AudioContext) and the export (an offline one).
import { createRng } from '../../engine/rng.js';
import { FPS } from './reel.js';

const TUNE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33]; // A minor pentatonic, calm either way it moves

function noise(ac) {
  const buffer = ac.createBuffer(1, ac.sampleRate * 5, ac.sampleRate);
  const data = buffer.getChannelData(0);
  const rng = createRng('pond-noise');
  for (let i = 0; i < data.length; i++) data[i] = rng.next() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

export function createPondSound(ac, dest, volume = 0.8, seed = 0) {
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(dest);
  const rng = createRng(`pond-tune-${seed}`);
  const running = [];
  const start = (node) => (node.start(), running.push(node), node);
  const gain = (v, to = out) => {
    const g = ac.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  };
  const filter = (type, freq, q, to) => {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const osc = (type, freq) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    return o;
  };

  const hiss = start(noise(ac));
  const water = gain(0);
  hiss.connect(filter('lowpass', 420, 0.4, water));
  const rain = gain(0);
  hiss.connect(filter('bandpass', 2600, 0.35, rain));
  // Crickets: a high tone that is chopped quickly, in slow swells.
  const crickets = gain(0);
  const chop = gain(0.5, crickets);
  start(osc('square', 21)).connect(gain(0.5, chop.gain));
  const swell = gain(0.5, chop);
  start(osc('sine', 0.43)).connect(gain(0.5, swell.gain));
  start(osc('sine', 4300)).connect(swell);

  const ring = (time, freq, v, length, partials) => partials.forEach(([m, a, l]) => {
    const g = gain(0);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(v * a, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + length * l);
    const o = osc('sine', freq * m);
    o.connect(g);
    o.start(time);
    o.stop(time + length * l + 0.05);
  });
  const slide = (time, from, to, length, v) => {
    const g = gain(0);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(v, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + length);
    const o = osc('sine', from);
    o.frequency.setValueAtTime(from, time);
    o.frequency.exponentialRampToValueAtTime(to, time + length * 0.6);
    o.connect(g);
    o.start(time);
    o.stop(time + length + 0.05);
  };

  let nextNote = 0.6;
  let nextBird = 2;
  let step = 3;
  let quiet = -1; // the last drop, so a busy moment does not rattle
  let faded = false;
  return {
    // Call once per frame of the reel, after reel.step().
    play(time, notes, reel) {
      const at = reel.frame / FPS;
      const { light, season, ice, rain: wet } = reel.state.fx;
      if (reel.frame % 12 === 1) {
        const to = (g, v) => g.gain.setTargetAtTime(v, time, 0.35);
        to(water, 0.16 * (1 - 0.75 * ice));
        to(rain, 0.2 * wet);
        to(crickets, 0.012 * light.night * (1 - wet) * Math.max(0, 1 - season.winter - 0.5 * season.spring));
      }
      for (const n of notes) {
        if (n.type === 'drop') {
          if (at - quiet < 0.07) continue;
          quiet = at;
          slide(time, n.freq, n.freq * 1.9, 0.16, 0.16 * n.gain);
        } else if (n.type === 'boom') ring(time, 196, 0.22, 4.5, [[1, 1, 1], [2.01, 0.35, 0.7], [2.98, 0.16, 0.45]]); // the time-lapse ends
        // The day counter's beeps are left out: a pond should not beep.
      }
      if (reel.music && at >= nextNote) {
        nextNote = at + rng.pick([0.9, 1.4, 1.4, 1.9, 2.8]);
        step = Math.min(TUNE.length - 1, Math.max(0, step + rng.pick([-2, -1, -1, 1, 1, 2])));
        const v = rng.range(0.045, 0.085);
        ring(time, TUNE[step], v, 3.2, [[1, 1, 1], [2, 0.4, 0.45], [3.01, 0.14, 0.2]]);
        if (rng.next() < 0.22) ring(time, TUNE[step] / 2, v * 0.9, 4.5, [[1, 1, 1], [2, 0.2, 0.5]]);
      }
      if (at >= nextBird) {
        nextBird = at + rng.range(3, 8);
        const loud = light.day * (1 - wet) * (1 - 0.8 * season.winter);
        const base = rng.range(2300, 3300);
        const n = rng.int(2, 4);
        if (loud > 0.3) for (let i = 0; i < n; i++) slide(time + i * 0.13, base * rng.range(0.95, 1.1), base * rng.range(1.1, 1.35), 0.09, 0.012 * loud);
      }
      if (!faded && reel.totalFrames - reel.frame < 0.9 * FPS) {
        faded = true;
        out.gain.setTargetAtTime(0, time, 0.25);
      }
    },
    stop() {
      out.disconnect();
      running.forEach((n) => n.stop());
    },
  };
}
