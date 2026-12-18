import { grazing } from './light.js';
import { generator, hasGenerator } from './nibs.js';
import { smooth, unit } from './setting.js';

// Sample adjacent, unmodified poses. Normalised gaps include natural
// kerning, spaces and the actual pigment centroids of these two letters.
// The adversarial recorder uses this exact observation function.
export function contactCue(motion, i, em, input) {
  const { pose: z, mass, cue } = motion;
  const a = i * 16,
    b = a + 16;
  const dx = z[b] - z[a],
    dy = z[b + 1] - z[a + 1];
  const d = Math.max(0.46 * em, dx);
  input[0] = (z[b + 8] - z[a + 8] - dx) / d;
  input[1] = (z[b + 9] - z[a + 9] - dy) / em;
  input[2] = mass[i + 1].mass - mass[i].mass;
  input[3] = z[a + 2] + z[b + 2] - 1;
  input[4] = 3.1 * (z[b + 2] - z[a + 2]);
  input[5] = z[b + 6] - z[a + 6];
  input[6] = z[a + 11] + z[b + 11] - 1.46;
  input[7] = z[b + 11] - z[a + 11];
  input[8] = 0.54 * (z[a + 6] + z[b + 6]);
  input[9] = 0.5 * (z[a + 10] + z[b + 10]);
  input[10] = (2 * dx) / em - 1;
  input.set(cue.subarray(11), 11);
  for (let j = 0; j < 11; j++) input[j] = Math.min(1, Math.max(-1, input[j]));
  return input;
}

// A second generator reads the proposed motion of the two neighbours.
// Accumulate all exchanges before applying any of them. Traversal order
// never changes the observation, and an impulse conserves the centre
// of mass of the pair even when the glyphs have very different weights.
export function neighbours(motion, em) {
  const { pose: z, mass, row } = motion;
  if (mass.length < 2 || !hasGenerator('ligature')) return;
  const { pen, input, force, fields } = (motion.links ??= {
    pen: generator('ligature'),
    input: new Float32Array(16),
    force: new Float32Array(6 * mass.length),
    fields: new Float32Array(8 * (mass.length - 1)),
  });
  force.fill(0);
  let strain = 0;
  for (let i = 0; i < mass.length - 1; i++) {
    const k = 16 * i,
      r = 8 * i;
    const lo = Math.min(z[k + 2], z[k + 18]),
      hi = Math.max(z[k + 2], z[k + 18]);
    const active = smooth((lo - 0.08) * 3.3) * smooth((1 - hi) * 6.6);
    if (!active) continue;
    contactCue(motion, i, em, input);
    pen.run(input, row + 239, fields, r);
    const a = 0.42 + mass[i].mass,
      b = 0.42 + mass[i + 1].mass;
    const gain = active * (0.71 + 0.21 * fields[r + 5]);
    const x = em * 0.84 * gain * fields[r],
      y = em * 0.55 * gain * fields[r + 1];
    for (let j = 0; j <= 1; j++) {
      const index = 6 * (i + j);
      const fraction = (j ? a : -b) / (a + b);
      force[index] += x * fraction;
      force[index + 1] += y * fraction;
      force[index + 2] += 0.32 * fraction * gain * fields[r + 2];
      force[index + 3] += 0.13 * gain * fields[r + 3];
      force[index + 4] += 0.26 * gain * fields[r + 4];
      force[index + 5] += 0.13 * gain * fields[r + 6];
    }
    strain += gain * unit(0.56 + 0.41 * fields[r + 7]);
  }
  for (let i = 0; i < mass.length; i++) {
    const k = i * 16,
      j = i * 6;
    const angle = force[j + 2],
      stretch = 1 + force[j + 3];
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const a = z[k + 4],
      b = z[k + 5],
      d = z[k + 6],
      e = z[k + 7];
    z[k + 4] = (c * a - s * d) * stretch;
    z[k + 5] = (c * b - s * e) / stretch;
    z[k + 6] = (s * a + c * d) * stretch;
    z[k + 7] = (s * b + c * e) / stretch;
    z[k + 8] += force[j];
    z[k + 9] += force[j + 1];
    z[k + 10] += force[j + 4];
    z[k + 3] += force[j + 5];
  }
  motion.impulse = unit(motion.impulse + (0.58 * strain) / (mass.length - 1));
}

// Each cluster has a second, larger scale of motion. Remove translation
// of the entire word from the observations so it can still be thrown
// across the picture. The recording pass sees these same live forces.
export function words(motion, em, sample) {
  const { mass, pose: z, cue } = motion;
  const input = (motion.wordCue ??= new Float32Array(16));
  input.set(cue.subarray(11), 11);
  for (let start = 0, end; start < mass.length; start = end) {
    end = start + 1;
    while (end < mass.length && mass[end].word === mass[start].word) end++;
    if (end - start < 3) continue;
    let x = 0,
      y = 0,
      total = 0,
      phase = 0;
    for (let i = start; i < end; i++) {
      const k = 16 * i,
        m = mass[i].mass + 0.42;
      x += m * (z[k + 8] - z[k]);
      y += m * (z[k + 9] - z[k + 1]);
      phase += m * z[k + 2];
      total += m;
    }
    const half = Math.max(em, 0.5 * (z[16 * (end - 1)] - z[16 * start]));
    for (let i = start; i < end; i++) {
      const k = 16 * i;
      input[0] = (z[k + 8] - z[k] - x / total) / (1.85 * em);
      input[1] = (z[k + 9] - z[k + 1] - y / total) / (1.85 * em);
      input[2] = 2 * mass[i].mass - 1;
      input[3] = 2 * z[k + 2] - 1;
      input[4] = (2 * (i - start)) / (end - start - 1) - 1;
      input[5] = z[k + 6];
      input[6] = 2 * z[k + 11] - 1.42;
      input[7] = z[k + 3];
      input[8] = 4.6 * (z[k + 2] - phase / total);
      input[9] = z[k + 10];
      input[10] = (0.57 * half) / em - 0.94;
      for (let j = 0; j < 11; j++) input[j] = Math.min(1, Math.max(-1, input[j]));
      sample(input, i, start, end);
    }
  }
}

// The third generator sees the result of all the pairwise exchanges.
// Subtracting the mean impulse keeps the whole word's centre of mass
// on its original flight. A settled glyph contributes no further impulse.
export function bind(motion, em) {
  if (!hasGenerator('binding')) return;
  const { pose: z, mass, row } = motion;
  const { pen, forces } = (motion.binding ??= {
    pen: generator('binding'),
    forces: new Float32Array(8 * mass.length),
  });
  let sx = 0,
    sy = 0,
    total = 0;
  words(motion, em, (input, i, start, end) => {
    const p = z[16 * i + 2],
      k = 8 * i;
    const gain = smooth((p - 0.09) * 3.6) * smooth((1 - p) * 5.6);
    if (gain > 0) {
      pen.run(input, row + 353, forces, k);
      const scale = gain * (0.91 + 0.22 * forces[k + 5]);
      const m = 0.42 + mass[i].mass;
      sx += scale * m * forces[k];
      sy += scale * m * forces[k + 1];
      total += scale * m;
      forces[k + 5] = scale;
    } else forces[k + 5] = 0;
    if (i + 1 !== end || !total) return;
    for (let a = start; a < end; a++) {
      const j = 16 * a,
        v = 8 * a;
      const g = forces[v + 5];
      if (!g) continue;
      z[j + 8] += 1.02 * em * g * (forces[v] - sx / total);
      z[j + 9] += 0.49 * em * g * (forces[v + 1] - sy / total);
      const turn = 0.28 * g * forces[v + 2],
        size = 1 + 0.12 * g * forces[v + 3];
      const ax = z[j + 4],
        ay = z[j + 6],
        bx = z[j + 5],
        by = z[j + 7];
      const c = Math.cos(turn) * size,
        s = Math.sin(turn) * size;
      z[j + 4] = ax * c - ay * s;
      z[j + 6] = ax * s + ay * c;
      z[j + 5] = bx * c - by * s;
      z[j + 7] = bx * s + by * c;
      z[j + 3] += 0.29 * g * forces[v + 4];
      z[j + 10] += 0.28 * g * forces[v + 6];
      motion.impulse = unit(motion.impulse + (g * 0.16 * forces[v + 7]) / mass.length);
    }
    sx = sy = total = 0;
  });
}

export function exchange(motion, em) {
  neighbours(motion, em);
  bind(motion, em);
}

// The two renderers share a fine light estimate sampled at each moving
// centroid. Only infer the cells visited by the trajectory. Changing a
// meter frame clears this tiny cache, never the learned row or the filter.
export function graze(motion, field, stage, dt) {
  if (!field || !hasGenerator('meniscus')) return null;
  const { mass, pose, row } = motion;
  const brush = (motion.caustic ??= {
    pen: generator('meniscus'),
    cue: new Float32Array(16),
    light: new Float32Array(8 * mass.length),
    sample: new Float32Array(8),
    seen: new Uint8Array(mass.length),
    cells: [],
    count: 0,
  });
  if (brush.field !== field) {
    brush.cells.length = 0;
    brush.field = field;
  }
  const { cells, pen, cue, light, sample, seen } = brush;
  for (let i = 0; i < mass.length; i++) {
    const at = 16 * i,
      phase = pose[at + 2];
    if (phase <= 0 || phase >= 0.85) continue;
    const x = unit(pose[at + 8] / stage.width) * 32 - 0.5;
    const y = unit(pose[at + 9] / stage.height) * 18 - 0.5;
    const a = Math.floor(x),
      b = Math.floor(y);
    sample.fill(0);
    for (let j = 0; j < 4; j++) {
      const u = a + (j & 1),
        v = b + (j >> 1);
      const k = Math.max(0, Math.min(31, u)) + 32 * Math.max(0, Math.min(17, v));
      const point = (cells[k] ??= pen.run(grazing(field, k, cue), row + 613, new Float32Array(8)));
      const weight = (1 - Math.abs(u - x)) * (1 - Math.abs(v - y));
      for (let m = 0; m < 8; m++) sample[m] += weight * point[m];
    }
    const w = seen[i] ? -Math.expm1(-dt * 14.1) : 1;
    seen[i] = 1;
    for (let j = 0; j < 8; j++) light[8 * i + j] += w * (sample[j] - light[8 * i + j]);
  }
  return light;
}
