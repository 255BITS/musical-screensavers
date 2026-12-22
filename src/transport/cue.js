import { Vector3 } from 'three';
import { catalog } from '../holidays/catalog.js';
import { emblems } from '../radio/catalog.js';
import { Response } from '../radio/response.js';
import { counterpoint } from './counterpoint.js';
import { grid, trace } from '../transitions/paper.js';

import { veilWidth as width, veilHeight as height } from './light.js';

// Sample the learned transition at the actual height of the ink. The
// bottom two rows also supply the controls and the progress ribbon.
// All ten rows come from the same mask, with no GPU readback.
export function scanLines() {
  const mask = { data: new Uint8ClampedArray(width * height * 4) };
  let field, serial, aspect;
  return (pass, ratio) => {
    if (serial !== pass.serial || aspect !== ratio) {
      serial = pass.serial;
      aspect = ratio;
      field = grid(pass, width, height, ratio);
    }
    trace(pass, field, mask, null, ratio);
    const veil = new Uint8Array(width * height);
    for (let i = 0; i < veil.length; i++) veil[i] = 255 - mask.data[i * 4 + 3];
    return veil;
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

// Send a new 32 x 18 light meter reading at most a few times a second.
// A missing sample never stalls the music or breaks an older host. Once
// the incoming scene has majority coverage, meter its new exposure.
export function sceneLight() {
  let due = -Infinity,
    pending = false,
    scene,
    reading;
  return (sample, time, name, phase) => {
    if (!sample || phase < 0.55) return null;
    if (scene !== name) {
      scene = name;
      due = -Infinity;
      reading = null;
    }
    if (!pending && (time >= due || time < due - 1)) {
      due = time + 0.34;
      try {
        const result = sample();
        if (result?.then) {
          pending = true;
          result.then(
            (data) => {
              pending = false;
              if (scene === name) reading = data;
            },
            () => {
              pending = false;
            }
          );
        } else reading = result;
      } catch {
        // Context loss falls back to paper on the next draw.
        reading = null;
      }
    }
    const value = reading;
    reading = null;
    return value;
  };
}

// Row where the sky ray grazes the lake at the centre of the frame.
// Solve the same camera ray as the backdrop shader. The far shore of the
// flock's lake is 0.035 below the optical horizon. Canvas uses a painted shore instead.
export function shore(name, camera) {
  if (name === 'wishes') return 0.67;
  if (name === 'koi') return 0;
  if (!['polar', 'mirage', 'murmuration'].includes(name)) return null;
  if (!camera) return name === 'polar' ? 0.638 : name === 'mirage' ? 0.589 : 0.76;
  const r = camera.matrixWorld.elements;
  const k = name === 'murmuration' ? 0.035 : 0;
  const y = ((r[9] - k * r[10]) * camera.projectionMatrix.elements[5]) / (r[5] - k * r[6]);
  return Math.min(1, Math.max(0, (1 - y) * 0.5));
}

// A scene can offer an edge for the title to sit on: w.perch(k) returns two
// world positions for k = 0..1 along it, the foot of a letter and its head.
// The player gets 17 projected points and never learns what they belong to.
const foot = new Vector3(),
  head = new Vector3();
export function perch(world) {
  if (!world?.perch || !world.camera) return null;
  const { camera } = world;
  const out = new Int16Array(68);
  const spots = [];
  for (let i = 0; i < 17; i++) {
    const pair = world.perch(i / 16);
    if (!pair) return null;
    foot.copy(pair[0]).project(camera);
    head.copy(pair[1]).project(camera);
    if (foot.z > 1 || head.z > 1 || !Number.isFinite(foot.x + foot.y + head.x + head.y)) return null;
    spots.push([0.5 + 0.5 * foot.x, 0.5 - 0.5 * foot.y, 0.5 * (head.x - foot.x), -0.5 * (head.y - foot.y)]);
  }
  // Readable only: from left to right, the right way up, inside the frame
  // and clear of the controls.
  for (const [i, [x, y, lean, rise]] of spots.entries()) {
    const height = Math.hypot(lean * camera.aspect, rise);
    if (x < -0.05 || x > 1.05 || y < 0.04 || y > 0.87 || rise > -0.008 || height < 0.045 || height > 0.4)
      return null;
    if (i && x - spots[i - 1][0] < 0.002) return null;
    spots[i].forEach((v, j) => (out[4 * i + j] = Math.round(8192 * v)));
  }
  return out;
}

// One continuous voice for the instruments, including during preloads,
// Christmas scenes and handoffs between two different playback worlds.
export function sceneCues(send, nets, seed) {
  const sound = new Response(nets, seed ^ 0x95e22a41);
  const scan = scanLines();
  const light = sceneLight();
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
  let direction, source, note;
  const sent = new Float32Array(4);
  return (time, name, pass, music, ratio, pose, sample, caption, camera, outgoing, strings, world, before) => {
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
      // A note can start while the ordinary meter follower is still
      // catching up. Sample the travelling front on that same tick.
      if (
        (!strings?.active || strings.keys.serial === note) &&
        (!ticks || (!strings?.travelling && !sound.punch.some((v, i) => v - sent[i] > 0.16)))
      )
        return;
    }
    note = strings?.keys.serial;
    sent.set(sound.punch);
    if (previous !== name) source = direction;
    const phase = pass?.controls[0] ?? 1;
    direction = Int8Array.from({ length: 12 }, (_, i) => {
      const to = 127 * Math.min(1, Math.max(-1, pose?.[i] ?? 0));
      return Math.round(to * phase + (source?.[i] ?? to) * (1 - phase));
    });
    const veil = pass ? scan(pass, ratio) : null;
    const a = pass ? shore(pass.source, outgoing) : null;
    const b = shore(name, camera);
    previous = name;
    last = time;
    moving = !!pass;
    send({
      type: 'midwinter-scene',
      refraction: 1,
      from: pass?.source ?? name,
      to: name,
      phase,
      direction,
      light: light(sample, time, name, phase),
      shore: a == null || b == null ? (a ?? b) : a + phase * (b - a),
      // Reserve the holiday message before it arrives. Only the geometry
      // travels to the player, even on a countdown or custom greeting.
      caption: caption
        ? Uint8Array.from([caption.x, 1 - caption.y, caption.width, caption.height], (n) =>
            Math.max(0, Math.min(255, Math.round(n * 255)))
          )
        : null,
      memory: Int8Array.from(sound.memory.data, (v) => Math.round(127 * Math.max(-1, Math.min(1, v)))),
      veil,
      reveal: veil ? veil.subarray(veil.length - width * 2) : null,
      notes: perform(ticks, name, pass, sound.memory.data),
      script: write(ticks, name, pass, sound.memory.data),
      strings: strings?.readout() ?? null,
      perch: perch(world),
      perchBefore: pass ? perch(before) : null,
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
