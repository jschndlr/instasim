// Turns simulation events into sound. The same code drives the live preview
// (a real AudioContext) and the export (an OfflineAudioContext), so they sound the same.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = {
  'major pentatonic': [0, 2, 4, 7, 9],
  'minor pentatonic': [0, 3, 5, 7, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

function parseNote(str) {
  const m = /^([A-Ga-g])(#|b)?(-?\d)$/.exec(str.trim());
  if (!m) return null;
  let idx = NOTE_NAMES.indexOf(m[1].toUpperCase());
  if (m[2] === '#') idx += 1;
  if (m[2] === 'b') idx -= 1;
  return (Number(m[3]) + 1) * 12 + idx;
}

export class SoundDesigner {
  constructor(settings) {
    this.s = settings;
    this.noteIndex = 0;
    this.custom = (settings.notes || '').split(/[\s,]+/).map(parseNote).filter((n) => n !== null);
    this.scale = SCALES[settings.scale] ?? SCALES['major pentatonic'];
    this.rootMidi = 60 + NOTE_NAMES.indexOf(settings.root);
  }

  scaleNote(step) {
    const len = this.scale.length;
    const octave = Math.floor(step / len);
    return this.rootMidi + octave * 12 + this.scale[((step % len) + len) % len];
  }

  // Decide which notes to play for one frame's events. Returns [{type, freq, gain}].
  notesFor(events, rng) {
    const s = this.s;
    const out = [];
    const fromRules = []; // sounds asked for by rules always play
    let bounceCount = 0;
    for (const e of events) {
      if (e.type === 'sound') {
        fromRules.push({ type: e.sound, freq: midiToFreq(this.rootMidi + e.note), gain: 1 });
        continue;
      }
      if (e.type === 'explode') {
        if (fromRules.filter((n) => n.type === 'boom').length < 2) fromRules.push({ type: 'boom', freq: 110, gain: 1 });
        continue;
      }
      if (e.type === 'bounce' && s.bounceSound !== 'off') {
        if (bounceCount++ >= s.maxNotesPerFrame) continue;
        let midi;
        if (s.bounceSound === 'melody') {
          // Walk up and down two octaves of the scale.
          const span = this.scale.length * 2;
          const i = this.noteIndex++ % (span * 2);
          midi = this.scaleNote(i < span ? i : span * 2 - i);
        } else if (s.bounceSound === 'custom notes' && this.custom.length) {
          midi = this.custom[this.noteIndex++ % this.custom.length];
        } else if (s.bounceSound === 'by size') {
          const step = Math.round(12 - Math.log2(Math.max(2, e.ball.r)) * 2.5);
          midi = this.scaleNote(step + 5);
        } else {
          midi = this.scaleNote(Math.floor(rng() * this.scale.length * 2));
        }
        out.push({ type: s.instrument, freq: midiToFreq(midi), gain: 1 });
      } else if (e.type === 'touch' && e.kind !== 'pass through' && s.contactSound !== 'off') {
        if (bounceCount++ >= s.maxNotesPerFrame) continue;
        if (s.contactSound === 'note') {
          const span = this.scale.length * 2;
          const i = this.noteIndex++ % (span * 2);
          out.push({ type: s.instrument, freq: midiToFreq(this.scaleNote(i < span ? i : span * 2 - i)), gain: 0.8 });
        } else {
          out.push({ type: s.contactSound, freq: midiToFreq(this.rootMidi + (e.kind.startsWith('pop') ? 12 : 19)), gain: 0.7 });
        }
      } else if ((e.type === 'escape' || e.type === 'ringBreak' || e.type === 'corner') && s.escapeSound !== 'off') {
        out.push({ type: s.escapeSound, freq: midiToFreq(this.rootMidi + 24), gain: 0.8 });
      }
    }
    return [...fromRules, ...out.slice(0, s.maxNotesPerFrame + 2)];
  }
}

// Schedule one note on any AudioContext (live or offline).
export function playNote(ac, dest, time, note, volume) {
  const g = ac.createGain();
  g.connect(dest);
  const v = volume * note.gain * 0.35;
  const osc = (type, freq, start = time) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    return o;
  };

  switch (note.type) {
    case 'pluck': {
      const o = osc('triangle', note.freq);
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.35);
      o.connect(g); o.start(time); o.stop(time + 0.4);
      break;
    }
    case 'bell': {
      const o1 = osc('sine', note.freq), o2 = osc('sine', note.freq * 2.01), o3 = osc('sine', note.freq * 3.0);
      const g2 = ac.createGain(); g2.gain.value = 0.3; g2.connect(g);
      const g3 = ac.createGain(); g3.gain.value = 0.12; g3.connect(g);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 1.2);
      o1.connect(g); o2.connect(g2); o3.connect(g3);
      for (const o of [o1, o2, o3]) { o.start(time); o.stop(time + 1.25); }
      break;
    }
    case 'marimba': {
      const o1 = osc('sine', note.freq), o2 = osc('sine', note.freq * 4);
      const g2 = ac.createGain(); g2.connect(g);
      g2.gain.setValueAtTime(0.25, time);
      g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.5);
      o1.connect(g); o2.connect(g2);
      for (const o of [o1, o2]) { o.start(time); o.stop(time + 0.55); }
      break;
    }
    case 'beep': {
      const o = osc('square', note.freq);
      g.gain.setValueAtTime(v * 0.4, time);
      g.gain.setValueAtTime(0.0001, time + 0.08);
      o.connect(g); o.start(time); o.stop(time + 0.1);
      break;
    }
    case 'chime': {
      [1, 1.25, 1.5].forEach((m, i) => {
        const t = time + i * 0.06;
        const o = osc('sine', note.freq * m, t);
        const gi = ac.createGain(); gi.connect(g);
        gi.gain.setValueAtTime(0.0001, t);
        gi.gain.exponentialRampToValueAtTime(v * 0.6, t + 0.01);
        gi.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.connect(gi); o.start(t); o.stop(t + 0.65);
      });
      g.gain.value = 1;
      break;
    }
    case 'boom': {
      // Low thump plus a burst of filtered noise.
      const o = osc('sine', note.freq);
      o.frequency.exponentialRampToValueAtTime(35, time + 0.4);
      g.gain.setValueAtTime(v * 1.6, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.6);
      o.connect(g); o.start(time); o.stop(time + 0.65);
      const len = Math.floor(ac.sampleRate * 0.4);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = ((seed / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / len, 3);
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      const ng = ac.createGain();
      ng.gain.value = v * 1.2;
      src.connect(lp); lp.connect(ng); ng.connect(dest);
      src.start(time);
      break;
    }
    case 'clang': {
      // Struck metal: partials that don't line up, ringing out at different speeds.
      [[1, 1, 1.6], [1.48, 0.7, 1.1], [2.09, 0.6, 0.8], [2.76, 0.5, 0.5], [4.07, 0.4, 0.25]].forEach(([m, a, len]) => {
        const o = osc('triangle', note.freq * m);
        const gi = ac.createGain(); gi.connect(g);
        gi.gain.setValueAtTime(v * a, time);
        gi.gain.exponentialRampToValueAtTime(0.0001, time + len);
        o.connect(gi); o.start(time); o.stop(time + len + 0.05);
      });
      g.gain.value = 1;
      break;
    }
    case 'bleat': {
      const o = osc('sawtooth', note.freq);
      const wobble = osc('sine', 13);
      const depth = ac.createGain(); depth.gain.value = note.freq * 0.09;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.8;
      wobble.connect(depth); depth.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v, time + 0.05);
      g.gain.setValueAtTime(v, time + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.8);
      o.connect(bp); bp.connect(g);
      for (const n of [o, wobble]) { n.start(time); n.stop(time + 0.85); }
      break;
    }
    case 'steam': {
      const len = Math.floor(ac.sampleRate * 0.7);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      let seed = 54321;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = ((seed / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / len, 2);
      }
      const src = ac.createBufferSource(); src.buffer = buf;
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = note.freq;
      g.gain.value = v;
      src.connect(hp); hp.connect(g); src.start(time);
      break;
    }
    case 'pop': {
      const o = osc('sine', note.freq);
      o.frequency.exponentialRampToValueAtTime(note.freq / 4, time + 0.12);
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
      o.connect(g); o.start(time); o.stop(time + 0.16);
      break;
    }
  }
}

// Master chain: a gentle compressor so many notes at once don't clip.
export function createMaster(ac) {
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 6;
  comp.connect(ac.destination);
  return comp;
}
