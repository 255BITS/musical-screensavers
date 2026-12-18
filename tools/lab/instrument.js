// An offline call and response. The word first plays the accompaniment.
// Two performances of the same type answer it. Only the completed stereo
// mix drives the pictures, through the meter for local music.
import { instrument, resonance } from '../voices.mjs';
import { Features } from '../../src/radio/features.js';
import { Memory } from '../../src/radio/memory.js';
import { readScene } from '../../src/transport/art.js';
import { massOf, move, movement } from '../../src/transport/inertia.js';
import { cloud, scoreLines } from '../../src/transport/phrase.js';
import { prepareType } from '../../src/transport/press.js';
import { setting, stageSize } from '../../src/transport/setting.js';
import { shore } from '../../src/transport/cue.js';
import { excerpt, readings } from './excerpt.js';

const rate = 24000,
  start = 4 * rate;
const stage = stageSize(1280, 720, false);
const tau = Math.PI * 2;
const still = new Float32Array(8);
const cache = new WeakMap();

function lineFor(text) {
  prepareType(text, true, Infinity);
  const [line] = scoreLines(text, stage.length, false);
  if (line) {
    cloud(line);
    if (line.dots.length && line.width) return line;
  }
}

function conduct(song, line, from, to, seed) {
  const memory = new Memory(),
    features = new Features();
  const dt = 1 / 30;
  const script = new Float32Array(72);
  const curve = [];
  const take = { line, figure: seed % 3, start: (seed % 7919) / 12 };
  let body, spot, frame;
  for (const [i, row] of readings(song, start).entries()) {
    const [bass, mid, high, beat, level, edge, ...detail] = row;
    const signal = memory.read(dt, features.read(dt, { bass, mid, high, beat, level, edge, detail }));
    if (i < 120) continue;
    const out = i >= 165,
      name = out ? to : from;
    const sound = { dt, memory: signal };
    take.enter = out ? 1 : (i - 120) / 45;
    take.exit = out ? (i - 165) / 45 : 0;
    if (i === 120 || i === 165) {
      frame = readScene({ type: 'midwinter-scene', from: name, to: name, phase: 1, shore: shore(name) });
      spot = { ...setting(frame, stage, take, script), stage, line };
      body = movement(spot, frame, sound, take, out, name);
    }
    move(spot, body, sound, frame, take);
    curve.push(resonance(body, spot, dt));
  }
  return curve;
}

// Keep the fundamental in tune. Turn each pair of signed stroke
// projections into the sine and cosine parts of an overtone. A letter
// under tension opens up the top of the spectrum and rings longer.
function strike(song, voice, at, key, gain, pan, duration, signal = still) {
  const { left, right } = song;
  const [lean, bend, lift, pressure, bloom, color, pull, trail] = signal;
  const a = Math.round(at * rate);
  const hz = 440 * 2 ** ((key - 69) / 12);
  const pitch = (tau * hz) / rate;
  const b = Math.min(left.length, a + Math.ceil(3.8 * duration * rate));
  const place = Math.min(0.84, Math.max(-0.84, pan + 0.29 * lean));
  const l = gain * Math.sqrt(1 - place),
    r = gain * Math.sqrt(1 + place);
  const decay = 1 / (rate * duration * (1 + 0.37 * trail));
  const rise = 1 / (rate * (0.0049 - 0.0034 * pressure));
  // An exponentially decaying oscillator satisfies a two-sample recurrence.
  // Rotate each partial once, then run a tight loop over one voice. The
  // partials need no per-sample transcendental functions or allocations.
  const mono = new Float32Array(b - a);
  function partial(h, fall, real, imag = 0) {
    const theta = pitch * h;
    if (theta >= Math.PI * 0.94) return;
    const d = Math.exp(-decay * fall);
    const lag = d * d,
      now = 2 * d * Math.cos(theta);
    let last = imag,
      next = d * (real * Math.sin(theta) + imag * Math.cos(theta));
    for (let i = 0; i < mono.length; i++) {
      mono[i] += last;
      const value = now * next - lag * last;
      last = next;
      next = value;
    }
  }
  partial(1, 1, 1);
  partial(1.0027 + 0.0018 * pull, 1, 0.23 + 0.14 * bloom);
  for (const [j, [s, c]] of voice.entries()) {
    const level = (0.98 * (0.92 + 0.52 * lift)) / (j + 1) ** (0.39 - 0.18 * color);
    const hzRatio = j + 2 + (0.00014 + 0.00012 * bend) * j * j;
    partial(hzRatio, 1 + 0.38 * j, level * s, level * c);
  }
  let rest = 1;
  const fraction = Math.exp(-rise);
  for (let k = a; k < b; k++) {
    const value = mono[k - a] * (1 - rest) * Math.min(1, (b - k) / 840);
    rest *= fraction;
    left[k] += l * value;
    right[k] += r * value;
  }
}

function finish({ left, right }) {
  // A single cross-channel repeat. The final window gets the same
  // short de-click ramps as any file dropped into the lab.
  const delay = Math.round(rate * 0.375);
  let energy = 0;
  for (let k = left.length - 1; k >= 0; k--) {
    if (k >= delay) {
      left[k] += 0.21 * right[k - delay];
      right[k] += 0.21 * left[k - delay];
    }
    if (k >= start) energy += left[k] ** 2 + right[k] ** 2;
  }
  const amplitude = Math.min(2.3, 0.163 / Math.sqrt(energy / (rate * 6)));
  for (let k = 0; k < left.length; k++) {
    left[k] = 0.76 * Math.tanh(amplitude * left[k]);
    right[k] = 0.76 * Math.tanh(amplitude * right[k]);
  }
}

export function duet(text, fallback, from, to, seed) {
  const input = lineFor(text),
    line = input ?? lineFor(fallback);
  const masses = massOf(line);
  const voices = [];
  for (const [i, span] of line.spans.entries()) {
    if (!span.mark.xy.length) continue;
    if (!cache.has(span.mark)) cache.set(span.mark, instrument(span));
    voices.push({ spectrum: cache.get(span.mark), mass: masses[i].mass });
  }
  const song = { name: 'Title music', left: new Float32Array(7 * rate), right: new Float32Array(7 * rate) };
  // A six-beat ground in E minor. Play the real stroke spectra quietly
  // into the guide, before any motion-controlled notes can be heard.
  const at = (i) => voices[i % voices.length];
  for (let j = 0; j < 14; j++) {
    const t = j * 0.5,
      chord = [40, 47, 52, 55, 59, 64, 66];
    const bass = [40, 47, 40, 35, 36, 43, 35, 47, 40, 47, 52, 36, 47, 40][j];
    strike(song, at(j).spectrum, t, bass, 0.132, 0, 0.247);
    strike(song, at(j + 1).spectrum, t + 0.125, chord[3 + (j % 4)], 0.041, -0.46, 0.34);
    strike(song, at(j + 3).spectrum, t + 0.25, chord[1 + (j % 3)], 0.047, 0.46, 0.29);
  }
  const curve = conduct(song, line, from, to, seed);
  const scale = [59, 62, 64, 67, 69, 71, 74, 76];
  const melody = [2, 4, 5, 6, 3, 2];
  // Pair each stroke with its answer on the opposite side. Letter
  // weight nudges the line by a scale degree, keeping the cadence.
  for (let j = 0; j < 12; j++) {
    const reply = j >= 6;
    const k = reply ? 11 - j : j;
    const voice = at(Math.floor(k * Math.max(1, voices.length / 6)));
    const index = melody[k] + (k === 0 ? 0 : Math.round(1.45 * (voice.mass - 0.5)));
    const q = curve[Math.round(j * 7.5)];
    const time = 4.018 + j * 0.25 + (j % 2) * 0.012 + 0.012 * q[6];
    strike(
      song,
      voice.spectrum,
      time,
      scale[index],
      (j % 3 ? 0.128 : 0.169) * (1 + 0.21 * q[1]),
      reply ? 0.31 : -0.31,
      j === 11 ? 0.25 : 0.197,
      q
    );
    if (j % 3 === 0)
      strike(song, at(k + 1).spectrum, time + 0.012, scale[index] - 12, 0.067, reply ? -0.53 : 0.53, 0.36, q);
  }
  finish(song);
  return { ...excerpt(song, 40), voices: voices.length, sample: !input };
}
