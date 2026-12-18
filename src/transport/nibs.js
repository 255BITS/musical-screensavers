import { ParticleGAN } from './network.js';
import { decode } from './press.js';
import { pressure, grains } from './pressure.js';
import { quills } from './quills.js';

const clamp = (x) => Math.max(-1, Math.min(1, x));
const bank = new Map();
const cache = new WeakMap();

// The conditioning scale belongs to the training run. Keep it separate
// from the exact PGN3 bytes and the learned latent coordinates.
export function hasGenerator(name) {
  return Object.hasOwn(quills, name);
}
export function generator(name) {
  if (!bank.has(name)) {
    const [scale, bytes] = quills[name];
    const net = new ParticleGAN(decode(bytes));
    const cue = new Float32Array(16);
    bank.set(name, {
      net,
      scale,
      run(x, row, result, offset = 0) {
        for (let j = 0; j < 16; j++) cue[j] = scale * clamp(x[j]);
        const k = (row >>> 0) % net.count;
        net.between(k, k, 0, result, offset, cue);
        for (let j = offset; j < offset + 8; j++) result[j] = clamp(result[j]);
        return result;
      },
    });
  }
  return bank.get(name);
}

// All cells of a glyph see the same stroke shape every time it returns.
// Inference changes the nib and reflected light, never a mark's positions.
function prepare(mark, count) {
  if (cache.get(mark)?.count === count) return cache.get(mark);
  const patch = pressure(mark, count);
  const values = new Float32Array(8 * patch.size);
  const cue = new Float32Array(16);
  const pen = generator('hairline');
  for (const k of patch.sites) pen.run(patch.inputs(k, cue), k * 167 + count, values, 8 * k);
  const table = { address: patch.address, values, count };
  cache.set(mark, table);
  return table;
}

export function precache(line, end) {
  let at = line.prepared ?? 0;
  while (at < line.spans.length) {
    const { mark } = line.spans[at];
    const count = grains(line.em, mark);
    if (cache.get(mark)?.count !== count) {
      if (performance.now() >= end) return false;
      prepare(mark, count);
    }
    line.prepared = ++at;
  }
  return true;
}

export function nibs(line) {
  if (line.nibs) return line.nibs;
  const result = new Float32Array(2 * line.dots.length);
  let i = 0;
  for (const { mark } of line.spans) {
    const { address, values } = prepare(mark, grains(line.em, mark));
    for (const cell of address) {
      for (let k = 0; k < 8; k++) result[i++] = values[8 * cell + k];
    }
  }
  return (line.nibs = result);
}

// One generator follows all 16 fast, sustained and background voices of
// the actual score, including the difference between a hit and its bed.
export function phrasing() {
  const memory = new Float32Array(16);
  memory.fill(-1, 0, 12);
  const voice = new Float32Array(8),
    raw = new Float32Array(8);
  let row;
  return (frame, dt, reduced) => {
    if (frame.memory) {
      if (row == null) row = 173 + (frame.direction?.[3] ?? 0) * 71 + (frame.script?.[12] ?? 0) * 23;
      for (let i = 0; i < 16; i++) memory[i] = clamp(frame.memory[i] / 127);
      generator('rubato').run(memory, row, raw);
    } else raw.fill(0);
    for (let i = 0; i < 8; i++) {
      const response = i === 6 ? 18 : i === 4 ? 11 : 5.1;
      voice[i] = reduced ? 0 : voice[i] + (raw[i] - voice[i]) * -Math.expm1(-dt * response);
    }
    return { memory, voice };
  };
}

const columns = 24;
export const lanes = 5;
const tau = 2 * Math.PI;
const codes = Array.from({ length: columns + 1 }, (_, i) => {
  const t = i / columns;
  return Float32Array.of(
    2 * t - 1,
    2 * Math.sin(Math.PI * t) - 1,
    Math.sin(tau * t),
    Math.cos(tau * t),
    Math.sin(tau * 2 * t),
    Math.cos(tau * 2 * t)
  );
});

// Evaluate a complete flight at five positions in the fan. The learned
// row stays fixed for a strand. Steps are sampled in distance along the
// flight, so the front may slow, stop and reverse without changing the path.
export function plume(name, seed, hand, out, light, heading, memory) {
  const pen = generator(name);
  const cue = new Float32Array(16);
  const data = new Float32Array((columns + 1) * lanes * 8);
  cue[8] = heading;
  cue[9] = out ? 1 : -1;
  cue[10] = 2 * light - 1;
  cue[11] = memory[4];
  cue[12] = memory[5];
  cue[13] = memory[6];
  cue[14] = memory[3];
  cue[15] = memory[15];
  for (let j = 0; j < lanes; j++) {
    const strand = (2 * j) / (lanes - 1) - 1;
    cue[6] = strand;
    cue[7] = hand * strand;
    const row = (seed + 103 * j) >>> 0;
    for (let i = 0; i <= columns; i++) {
      cue.set(codes[i]);
      pen.run(cue, row, data, 8 * ((columns + 1) * j + i));
    }
  }
  const sample = (lane, t, attributes) => {
    const u = columns * t;
    const i = Math.min(columns - 1, Math.floor(u));
    const at = 8 * ((columns + 1) * lane + i);
    for (let j = 0; j < 8; j++) {
      const p = at + j;
      attributes[j] = data[p] + (data[p + 8] - data[p]) * (u - i);
    }
    return attributes;
  };
  sample.data = data;
  return sample;
}

// The GPU has room for the entire stroke. Keep an identical sample of
// the pen's local field on both paths, then look up that nib for the
// extra positions from G. Each vertex comes from one actual prior row.
export function vertices(line) {
  const { em, offset, spans } = line;
  const budget = (mark) => Math.min(mark.xy.length >> 1, Math.ceil(2.82 * grains(em, mark)));
  const n = spans.reduce((v, { mark }) => v + budget(mark), 0);
  const packed = new Float32Array(n * 13);
  let p = 0,
    id = 0;
  for (const { mark, left } of spans) {
    const {
      xy,
      dims: [advance, x, y, w, h],
      shaped,
    } = mark;
    const count = budget(mark);
    const { values } = prepare(mark, grains(em, mark));
    const width = 6 + Math.ceil(advance * 9);
    for (let i = 0; i < count; i++) {
      const j = shaped ? 2 * Math.floor((i * (xy.length / 2)) / count) : 2 * i;
      const u = x + w * xy[j],
        v = y + h * xy[j + 1];
      const cell =
        Math.min(width - 2, Math.max(1, Math.floor(3 + u * 9))) +
        width * Math.min(16, Math.max(1, Math.floor(12 + v * 9)));
      const k = p / 13;
      packed[p++] = em * (left - offset + u);
      packed[p++] = em * (0.338 + v);
      packed[p++] = (k * 0.61803398875) % 1;
      packed[p++] = (k * 0.41421356237) % 1;
      for (let a = 0; a < 8; a++) packed[p++] = values[8 * cell + a];
      packed[p++] = id;
    }
    id++;
  }
  return packed;
}
