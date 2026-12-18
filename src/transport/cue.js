import { catalog } from '../holidays/catalog.js';
import { emblems } from '../radio/catalog.js';
import { Response } from '../radio/response.js';
import { counterpoint } from './counterpoint.js';
import { grid, trace } from '../transitions/paper.js';

// Sample the same learned transition that draws the scene. Two scan lines
// pass through the controls and the song's progress ribbon. This lets a lens
// change the middle first, or a wave travel from either side. No GPU readback.
const width = 64;
function scanLines() {
  const mask = { data: new Uint8ClampedArray(width * 8) };
  const rim = { data: new Uint8ClampedArray(width * 8) };
  let field, serial, aspect;
  return (pass, ratio) => {
    if (serial !== pass.serial || aspect !== ratio) {
      serial = pass.serial;
      aspect = ratio;
      field = grid(pass, width, 10, ratio).subarray(8 * width * 5);
    }
    trace(pass, field, mask, rim, ratio);
    return Uint8Array.from({ length: width * 2 }, (_, i) => 255 - mask.data[i * 4 + 3]);
  };
}

// Reuse each scene's actual ParticleGAN drawing in miniature. Quantize a
// subset of its learned points to the size of a 64-pixel seal. No image URL,
// markup or path commands pass to the parent.
function drawings(nets) {
  const cache = new Map();
  return (name) => {
    const key = catalog[name]?.motif ?? emblems[name] ?? { illumination: 'fir', wishes: 'crystal' }[name];
    if (!key) return null;
    if (!cache.has(key)) {
      const net = nets[key];
      const points = new Float32Array(1536);
      for (let i = 0; i < 768; i++) {
        const row = (i * 53) % net.count;
        net.between(row, row, 0, points, i * 2);
      }
      cache.set(
        key,
        Int8Array.from(points, (v) => Math.max(-127, Math.min(127, Math.round(v * 100))))
      );
    }
    return cache.get(key);
  };
}

// One continuous voice for the instruments, including during preloads,
// Christmas scenes and handoffs between two different playback worlds.
export function sceneCues(send, nets, seed) {
  const sound = new Response(nets, seed ^ 0x95e22a41);
  const scan = scanLines();
  const drawing = drawings(nets);
  const perform = counterpoint(nets.counterpoint, seed);
  const write = counterpoint(nets.calligraphy, seed ^ 0x76b4535e);
  let last = -Infinity,
    step,
    previous,
    moving = false,
    ticks = 0;
  // Follow the director actually on screen. Keep its last twelve outputs
  // on the outgoing side so the smaller silhouettes cross on the same cue.
  let direction, source;
  const sent = new Float32Array(4);
  return (time, name, pass, music, ratio, pose) => {
    const tick = Math.floor(time * 30);
    if (step == null || tick < step || tick - step > 6) step = tick - 1;
    while (step < tick) {
      sound.step(1 / 30, music);
      step++;
      ticks++;
    }
    // Park at half rate during a held note. A new attack can use the
    // intervening analysis tick so it reaches the glass on the first beat.
    if (!pass && !moving && previous === name && time >= last && time - last < 0.064) {
      if (!ticks || !sound.punch.some((v, i) => v - sent[i] > 0.16)) return;
    }
    sent.set(sound.punch);
    if (previous !== name) source = direction;
    const phase = pass?.controls[0] ?? 1;
    direction = Int8Array.from({ length: 12 }, (_, i) => {
      const to = 127 * Math.min(1, Math.max(-1, pose?.[i] ?? 0));
      return Math.round(to * phase + (source?.[i] ?? to) * (1 - phase));
    });
    previous = name;
    last = time;
    moving = !!pass;
    send({
      type: 'midwinter-scene',
      from: pass?.source ?? name,
      to: name,
      phase,
      direction,
      reveal: pass ? scan(pass, ratio) : null,
      notes: perform(ticks, name, pass, sound.memory.data),
      script: write(ticks, name, pass, sound.memory.data),
      strike: sound.punch[3],
      sparkle: sound.punch[2],
      before: pass ? drawing(pass.source) : null,
      motif: drawing(name),
      bend: pass?.controls[5] ?? 0,
      level: 0.3 * music.level + 0.46 * sound.mass[3] + 0.24 * sound.mass[1],
      bass: 0.59 * sound.mass[0] + 0.41 * sound.punch[0],
      high: 0.35 * sound.punch[2] + 0.38 * sound.mass[2] + 0.27 * music.high,
      wash: 0.81 * sound.wash[1] + 0.19 * sound.tideOut[1],
    });
    ticks = 0;
  };
}

// Optional for offline players. Accept just the normalized meter channels
// used by Midwinter, never a media stream or an AudioContext.
export function localSpectrum(read, fallback) {
  if (!read) return fallback;
  const record = read();
  if (!record || (record.length !== 6 && record.length !== 18)) return fallback;
  const levels = [];
  for (let i = 0; i < record.length; i++) {
    if (!Number.isFinite(record[i])) return fallback;
    levels.push(Math.max(0, Math.min(1, record[i])));
  }
  const [bass, mid, high, beat, level, edge] = levels;
  return { bass, mid, high, beat, level, edge, detail: levels.length === 18 ? levels.slice(6) : undefined };
}
