// Real 24 kHz mixes through the player meter. The validation and test
// clips use different arrangements, pitches, levels and placements.
// For every frame retain the live/held pair and the previous live cue.
import { readFileSync, writeFileSync } from 'node:fs';
import { Attacks } from '../src/radio/attack.js';
import { random } from '../src/random.js';
import { musicMeter } from '../examples/meter.mjs';

const rate = 24000;
const tau = 2 * Math.PI;

// Short rhythmic phrases. A pitched kick, a mallet, brush and sustained
// chord overlap. Unstruck notes, held chords and rests matter too.
export function phrase(seed, seconds = 14, bed = 1) {
  const rng = random(seed);
  const x = new Float32Array(seconds * rate);
  const ticks = [];
  const eighth = 30 / (70 + 110 * rng());
  const root = 43 + 31 * rng();
  const mode = seed % 5;
  for (let i = 0; i < x.length; i++) {
    const t = i / rate;
    const gain =
      bed * 0.029 * (1 - Math.exp(-3 * Math.max(0, t - 0.3))) * Math.min(1, Math.max(0, seconds - t - 1));
    x[i] =
      gain *
      (0.45 * Math.sin(tau * root * 2 * t) +
        Math.sin(tau * root * 6 * t) +
        0.52 * Math.sin(tau * root * 9 * t));
  }
  for (let at = 1, k = 0; at < seconds - 2; at += eighth, k++) {
    for (let lane = 0; lane < 3; lane++) {
      if (mode < 3 && lane !== mode) continue;
      if (rng() > (lane === 0 ? (k % 2 ? 0.27 : 0.92) : lane === 1 ? 0.46 : 0.83)) continue;
      const start = at + (lane ? 0.024 * rng() : 0);
      const amp = (0.016 + 0.23 * rng() ** 1.81) * (lane === 2 ? 0.46 : 1);
      const pitch = lane === 0 ? root : lane === 1 ? 238 + 1080 * rng() : 3700 + 2430 * rng();
      const tail = [10 + 12 * rng(), 6 + 12 * rng(), 22 + 63 * rng()][lane];
      const phase = rng() * tau;
      const n = Math.round(start * rate);
      ticks.push({ at: start, lane, pitch, amp });
      for (let j = 0; j < rate * Math.min(1, 8 / tail); j++) {
        const dt = j / rate;
        const a = dt * tau * pitch;
        const y =
          lane === 0
            ? Math.sin(a + 5.7 * (1 - Math.exp(-49 * dt)))
            : lane === 1
              ? Math.sin(a) + 0.46 * Math.sin(1.51 * a + phase) + 0.11 * Math.sin(2.13 * a)
              : (0.85 + 0.34 * rng()) *
                (Math.cos(a + phase) + 0.61 * Math.sin(a * 1.226) + 0.8 * Math.sin(a * 1.56));
        x[n + j] += amp * y * Math.exp(-dt * tail) * (1 - Math.exp(-1200 * dt));
      }
    }
  }
  const meter = musicMeter(rate);
  const frames = [];
  for (let j = meter.hop; j <= x.length; j += meter.hop) frames.push(Array.from(meter.read(x, x, j)));
  return { x, frames, ticks };
}

export const record = (row, quantize = false) => {
  const [bass, mid, high, beat, level, edge, ...detail] = row;
  return {
    bass,
    mid,
    high,
    beat,
    level,
    edge,
    detail: quantize ? detail.map((x) => Math.round(255 * x) / 255) : detail,
  };
};
// Display times do not line up with the 512-sample hops of the mixer.
// A slow frame may skip a packet. A fast frame may see one twice. Keep
// the regular stream exactly reproducible when there is no jitter source.
export function* displayTicks(count, fps, phase, jitter) {
  const hop = 512 / rate;
  if (!jitter) {
    for (let f = 0; ; f++) {
      const t = (f + phase) / fps;
      const k = Math.floor((t * rate) / 512) - 1;
      if (k < 0) continue;
      if (k >= count) break;
      yield { k, t, dt: 1 / fps };
    }
    return;
  }
  let k = -1,
    t = phase / fps,
    previous = t - 1 / fps;
  // The jitter range is shorter than one hop, so delivery stays in order.
  let arrival = hop + 0.018 * jitter();
  while (k < count - 1) {
    while (k + 1 < count && t >= arrival) {
      k++;
      arrival = (k + 2) * hop + 0.018 * jitter();
    }
    if (k >= 0) yield { k, t, dt: t - previous };
    previous = t;
    t += (0.62 + 0.76 * jitter() + (jitter() < 0.028 ? 1 : 0)) / fps;
  }
}

export function readings(frames, fps, quantize = true) {
  const readings = [];
  for (let j = 0; ; j++) {
    const i = Math.floor((j * rate) / (512 * fps));
    if (i >= frames.length) break;
    readings.push(record(frames[i], quantize));
  }
  return readings;
}

function save(split, tracks, seed, count) {
  const all = [];
  const take = (frames, fps, quantize) => {
    const detect = new Attacks();
    let prev;
    for (const sample of readings(frames, fps, quantize)) {
      const now = detect.read(1 / fps, sample);
      all.push(...now, ...detect.held, ...(prev ?? now));
      prev = now.slice();
    }
  };
  for (let j = 0; j < count; j++) {
    const { frames } = phrase(seed + j);
    take(frames, 30, true);
    take(frames, j % 2 ? 24 : 60, false);
  }
  for (const name of tracks) {
    const folder = process.argv.includes('--recorded') && name !== 'waltz' ? 'build/recorded/' : 'build/';
    const frames = JSON.parse(readFileSync(folder + name + '.json'));
    for (const fps of [30, 60]) take(frames, fps, fps === 30);
  }
  const vector = Float32Array.from(all);
  if (!vector.every((x) => Math.abs(x) <= 1)) throw Error('Non-finite or unscaled attack');
  writeFileSync('build/attacks-' + split + '.bin', new Uint8Array(vector.buffer));
  console.log(split, all.length / 48, 'three-way attacks');
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  save('train', ['night-drive', 'waltz', 'crossings'], 8500, 24);
  save('valid', [], 5000, 8);
  save('holdout', [], 1000, 8);
  for (const name of ['gravity', 'lightwriting', 'afterimages', 'electric-reef'])
    save(name === 'electric-reef' ? 'reef' : name, [name], 0, 0);
}
