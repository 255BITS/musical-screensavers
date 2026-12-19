// Audio and meter data shared by the training fixtures and the offline listening test.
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
