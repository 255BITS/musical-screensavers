import { incident } from './light.js';
import { generator } from './nibs.js';
import { mix, unit } from './setting.js';

const { sin, cos } = Math;

// Every point on a name sees the same hand. Change the conditioning
// along the line, never its learned row. Filter incident light more
// slowly than a musical attack. Neither can reflow a word.
function palette(spot) {
  return (spot.contour ??= {
    tint: new Float32Array(72),
    next: new Float32Array(72),
    gesture: new Float32Array(72),
    input: new Float32Array(16),
    response: new Float32Array(8),
    samples: new Float32Array(108),
  });
}

export function contour(spot, sound, style, reduced) {
  const state = palette(spot);
  const { tint, next, gesture, input: x, response: y, samples } = state;
  if (reduced) return samples.fill(0);
  const { light, seed, features, origin, width, height: em, start, zone } = spot;
  const { dt, memory, clock } = sound;
  const { arch, incline } = style;
  if (light && state.light !== light) {
    const glaze = generator('glaze');
    for (let j = 0; j <= 8; j++) {
      const d = j / 8 - 0.5;
      const v = spot.y + (d * incline + arch * (0.52 - 4 * d * d)) / spot.stage.height;
      incident(light, spot.x + d * spot.span, v, x);
      glaze.run(x, seed + 29, next, 8 * j);
    }
    if (!state.light) tint.set(next);
    state.light = light;
  }
  const q = -Math.expm1(-dt * 3.41);
  const hand = generator('swash');
  const flow = ['waterline', 'anemone', 'auroral'].includes(start);
  const lyric = flow ? 1 : zone === 'card' || zone === 'bridge' ? -0.85 : 0.08;
  const curve = flow ? 0.15 : lyric < 0 ? 0.064 : 0.109;
  const length = Math.min(1, (0.27 * width) / em);
  const play = state.ready ? -Math.expm1(-dt * 6.6) : 1;
  x[5] = features[1];
  x[6] = features[2];
  x[7] = lyric;
  x[8] = 2 * spot.sourcePower - 1;
  x[9] = spot.span * 2.72 - 1;
  x[10] = memory[4];
  x[11] = memory[5];
  x[12] = memory[6];
  x[13] = memory[3];
  x[14] = memory[7];
  x[15] = memory[15];
  for (let j = 0; j <= 8; j++) {
    const k = j * 8,
      p = j * 12;
    const u = j / 4 - 1;
    const phase = clock * 1.08 + 2 * u + features[7] + origin.x * 3.4;
    x[0] = u;
    x[1] = 2 * u * u - 1;
    x[2] = sin(phase);
    x[3] = cos(phase);
    x[4] = sin(phase + u);
    hand.run(x, seed + 211, y);
    for (let i = 0; i < 8; i++) {
      tint[k + i] += q * (next[k + i] - tint[k + i]);
      gesture[k + i] += play * (y[i] - gesture[k + i]);
    }
    const a = gesture.subarray(k, k + 8);
    // Lift, foreshortening, angle (filled below), and a travelling glint.
    samples[p] = length * (curve * a[0] + 0.069 * a[4] + 0.029 * a[6]);
    samples[p + 1] = length * (0.079 * a[1] + 0.032 * a[5]);
    samples[p + 3] = 0.21 * a[2] + 0.18 * a[7];
    // Incident colour, key strength, light direction, grazing highlight
    // and the amount of ink still close to the luminous edge.
    const gain = 0.24 + 0.14 * tint[k + 3] + 0.071 * tint[k + 6];
    for (let i = 0; i < 3; i++) samples[p + 4 + i] = gain * tint[k + i];
    samples[p + 7] = tint[k + 3];
    samples[p + 8] = tint[k + 4];
    samples[p + 9] = tint[k + 5];
    samples[p + 10] = 0.21 * tint[k + 6] + 0.22 * a[3];
    samples[p + 11] = 0.15 * tint[k + 7] + 0.33 * a[6];
  }
  for (let j = 0; j <= 8; j++) {
    const a = Math.max(0, j - 1),
      b = Math.min(8, j + 1);
    const grade = ((samples[12 * b] - samples[12 * a]) * em * 8) / (b - a);
    samples[12 * j + 2] = Math.min(0.22, Math.max(-0.22, (incline + arch * (4 - j) + grade) / width));
  }
  state.ready = true;
  return samples;
}

// Ink and the little ornaments share the same registration. Linear
// interpolation avoids eight stationary points in the travelling wave.
export function sampleAt(row, u) {
  const pos = unit(u) * 8;
  const j = Math.min(7, Math.floor(pos));
  return (i) => mix(row[j * 12 + i], row[j * 12 + i + 12], pos - j);
}
