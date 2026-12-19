// Annotate the meter with the dry note times in the score. A cue sees
// only samples already played. No clock, note labels or future windows
// enter either generator. Omit most resting frames from D's examples.
import { readFileSync, writeFileSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { Attacks, hammering, performer } from '../src/radio/attack.js';
import { random, smooth, clamp } from '../src/random.js';
import { displayTicks, phrase, record } from './attacks.mjs';
const dir = process.argv.slice(2).find((x) => !x.startsWith('--')) || 'models';
const robust = !process.argv.includes('--without-dropout');
const delayed = process.argv.includes('--delivery');
const net = new ParticleGAN(readFileSync(dir + '/hammer.pgn'));
const hear = hammering(performer(net, JSON.parse(readFileSync(dir + '/hammer.json')).condition_scale));
for (const [part, seed, n] of [
  ['train', 11710, 64],
  ['valid', 6100, 14],
  ['holdout', 2600, 14],
]) {
  const original = random(916 + seed);
  const data = [];
  // Some meters return just three broad levels. Drop the auxiliary
  // tags and/or detail for whole performances, including quiet bars.
  // Leave all of the validation and test music untouched.
  const extra = part === 'train' && robust ? 128 : 0;
  // The extra songs have independent clocks and scores. Leave the
  // original examples and the entire validation and test tapes unchanged.
  const rehearsals = delayed && part === 'train' ? 128 : 0;
  for (let j = 0; j < n + extra + rehearsals; j++) {
    const trial = j - n - extra,
      late = trial >= 0;
    const rng = late ? random(14290 + trial) : original;
    const sparse = late ? robust && trial >= 64 : j >= n;
    const score = late ? 31109 + trial : seed + j;
    const { frames, ticks } = phrase(score, 14, sparse && j % 2 ? 0 : 1);
    const clocks = late ? [[24, 30, 45, 60, 75][trial % 5]] : sparse ? [30] : [30, j % 2 ? 24 : 60];
    for (const fps of clocks) {
      const ears = new Attacks(),
        row = Math.floor(net.count * rng()),
        phase = rng();
      const clock = late ? random(65127 + trial) : null;
      for (const { k, dt: elapsed } of displayTicks(frames.length, fps, phase, clock)) {
        const packet = record(frames[k], late || fps === 30);
        if (sparse && j % 3 !== 0) delete packet.detail;
        if (sparse && j % 3 !== 1) packet.beat = packet.edge = 0;
        const now = ears.read(elapsed, packet);
        const { gain } = hear(now, ears.held, row);
        const end = ((k + 1) * 512) / 24000;
        // The analysis window is 42.7 ms wide and strongest halfway through.
        const strikes = [0, 0, 0],
          force = [0, 0, 0];
        for (const { lane, at, amp } of ticks) {
          const dt = end - at;
          if (dt <= 0 || dt >= 0.075) continue;
          const power = smooth(0.002, 0.015, dt) * (1 - smooth(0.038, 0.075, dt));
          strikes[lane] = Math.max(strikes[lane], power);
          force[lane] = power * clamp(Math.sqrt(amp * (lane === 2 ? 10 : 4.6)));
        }
        const tip = Math.max(...strikes);
        if (tip < 0.035 && Math.max(...gain) < 0.11 && rng() > 0.067) continue;
        // Timing, accent, accent density and balance for the three voices.
        data.push(
          ...ears.texture(gain),
          ...strikes.map((v) => 1.44 * v - 0.66),
          ...force.map((v) => 1.33 * v - 0.45),
          1.3 * tip - 0.62,
          clamp(strikes[0] - strikes[2] + 0.24 * strikes[1], -1, 1)
        );
      }
    }
  }
  // Strike a single band in isolation, sometimes in a chord. The same
  // note held on the following ticks is a negative control. Keep these
  // controls a small fraction of the complete performances.
  if (extra) {
    const rng = original;
    for (let i = 0; i < 1400; i++) {
      const ears = new Attacks(),
        row = Math.floor(net.count * rng());
      const rest = Array.from({ length: 3 }, () => rng() * 0.25);
      const lane = i % 3;
      const levels = rest.slice();
      levels[lane] = 0.57 + 0.43 * rng();
      const sum = Math.max(...levels);
      const loud = (0.23 + 0.77 * rng()) * sum;
      const detail =
        rng() < 0.5
          ? undefined
          : Array.from({ length: 12 }, (_, k) => levels[k < 3 ? 0 : k < 8 ? 1 : 2] * rng());
      ears.read(10, { bass: rest[0], mid: rest[1], high: rest[2], level: 0.15, beat: 0, edge: 0 });
      for (let k = 0; k < 3; k++) {
        const x = ears.read(1 / 30, {
          bass: levels[0],
          mid: levels[1],
          high: levels[2],
          beat: 0,
          edge: 0,
          level: loud,
          detail,
        });
        const { gain } = hear(x, ears.held, row);
        const note = [0, 0, 0];
        if (k === 0) note[lane] = 1;
        data.push(
          ...ears.texture(gain),
          ...note.map((v) => 1.44 * v - 0.66),
          ...note.map((v) => 1.33 * v * sum - 0.45),
          1.3 * note[lane] - 0.62,
          note[0] - note[2] + 0.24 * note[1]
        );
      }
    }
  }
  if (!data.every((v) => Math.abs(v) <= 1) || data.length % 24) throw Error('Invalid articulation');
  writeFileSync('build/felt-' + part + '.bin', new Uint8Array(Float32Array.from(data).buffer));
  console.log(part, data.length / 24, 'note windows');
}
