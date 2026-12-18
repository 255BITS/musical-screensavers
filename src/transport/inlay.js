import { materials } from './materials.js';
import { generator } from './nibs.js';
import { mix, unit } from './setting.js';

// Slopes of the two incident waves along and across the type. The local
// generator decides how much light returns and how it splits between
// the two pigments. All positions share one hand throughout the take.
const waves = {
  nacre: [4.5, 1.2, -5.7, 2.6],
  kiln: [6.2, 2.7, -4.2, -1.7],
  dichroic: [-6.1, 2.2, 5.6, -2.7],
  mica: [7.6, -1.3, -3.9, -2.3],
  lacquer: [1.5, 3.5, 4.2, -2.3],
  brass: [3.9, 1.9, -2.4, 1.4],
};

export const columns = 9;
export const rows = 5;
const patch = () => new Float32Array(columns * rows * 8);

function light(state, spot, style, name, out) {
  const { input: x, clock } = state;
  const [ax, ay, bx, by] = waves[name];
  const pen = generator(name);
  const phase = spot.features[7] * 3.4 + 5.2 * spot.origin.x;
  const front = 1.26 * clock + phase;
  const back = -0.84 * clock - 1.3 * phase;
  for (let j = 0; j < columns; j++) {
    const u = (j - 4) / 4;
    const k = 12 * j;
    x[0] = u;
    x[8] = style.curve[k + 7];
    x[9] = style.curve[k + 8];
    x[10] = style.curve[k + 9];
    for (let r = 0; r < rows; r++) {
      const v = (r - 2) / 2;
      const a = front + u * ax + v * ay;
      const b = back + u * bx + v * by;
      x[1] = v;
      x[2] = Math.sin(a);
      x[3] = Math.cos(a);
      x[4] = Math.sin(b);
      x[5] = Math.cos(b);
      x[6] = Math.sin(a - b);
      x[7] = Math.cos(a - b);
      pen.run(x, spot.seed + 547, out, (r * columns + j) * 8);
    }
  }
}

// Only the two visible surfaces run during a crossing. The edge meets the
// baseline at nine different times. Both endpoints match the solo case.
const bands = [4, 5, 6, 3, 15];
export function inlay(spot, frame, sound, style) {
  const state = (spot.inlay ??= {
    input: new Float32Array(16),
    current: patch(),
    other: patch(),
    clock: null,
    sample: new Float32Array(8),
  });
  for (let i = 0; i < bands.length; i++) {
    const q = state.clock == null ? 1 : -Math.expm1(-sound.dt * (i === 3 ? 21 : 9));
    const target = sound.memory[bands[i]];
    state.input[11 + i] += q * (target - state.input[11 + i]);
  }
  state.clock = sound.clock;
  const { current, other } = state;
  const a = materials[frame.a.name][3],
    b = materials[frame.b.name][3];
  light(state, spot, style, frame.mix === 1 ? b : a, current);
  if (a === b || frame.mix <= 0 || frame.mix >= 1) return current;
  light(state, spot, style, b, other);
  const inside = Math.min(1, 8 * frame.mix, 8 * (1 - frame.mix));
  for (let j = 0; j < columns; j++) {
    const q = mix(frame.mix, style.cover?.[j] ?? frame.mix, inside);
    for (let r = 0; r < rows; r++) {
      const k = (r * columns + j) * 8;
      for (let i = k; i < k + 8; i++) current[i] += q * (other[i] - current[i]);
    }
  }
  return current;
}

// Sample the same patch as the vertex shader. Tint the particles *before*
// accumulation, so glints, shadows and their reflections stay registered.
const signed = (v) => Math.min(1, Math.max(-1, v));
export function dip(state, u, v, nx, ny, tip, edge, core, tint, specular) {
  const { current, sample: z } = state;
  v = signed(2.13 * v + 0.14 * ny + 0.056 * nx);
  const x = u * 8,
    y = 2 + 2 * v;
  const j = Math.min(7, Math.floor(x)),
    i = Math.min(3, Math.floor(y));
  const low = 8 * (i * columns + j),
    high = low + 8 * columns;
  for (let k = 0; k < 8; k++) {
    const a = mix(current[low + k], current[low + 8 + k], x - j);
    const b = mix(current[high + k], current[high + 8 + k], x - j);
    z[k] = mix(a, b, y - i);
  }
  const seam = v - 0.76 * z[3] + 0.092 * nx;
  const lip = unit(1.08 - 4.46 * Math.abs(seam));
  const crest = lip * lip * (3 - 2 * lip) * (0.58 + 0.42 * z[4]);
  const shadow = unit(1 - 4.8 * Math.abs(seam - 0.206)) * (0.5 - 0.5 * z[7]);
  const edgeLight = signed(0.84 * tip + 0.29 * edge - 0.52 * core + 0.14 * Math.abs(ny)) * z[5];
  const value = z[1];
  z[0] = unit(tint + 0.61 * z[0] + 0.25 * seam * z[6]);
  z[1] = unit(0.79 * specular + 0.37 * z[2] + 0.48 * crest + 0.21 * edgeLight);
  z[2] = Math.min(
    1.24,
    Math.max(0.54, 0.925 + 0.31 * value + 0.17 * edgeLight - 0.23 * shadow + 0.082 * crest)
  );
  z[3] = 0.2 * z[6] + 0.057 * seam * z[7];
  return z;
}
