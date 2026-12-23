import { graftBody } from './archive.js';

// A ParticleGAN fitted to the strands of one scene (training/graft.py). Its
// outputs weigh 64 patterns measured on that scene, so one row of the prior
// paints a whole strand: koi skin, a groove, the edge of a petal.
export const strands = 32,
  along = 48,
  across = 16;
const cues = 8;
// PGN7: numbers 0-54 weigh fields, the last nine are three colours.
const inks = 9;
const unit = (x) => 1 / (1 + Math.exp(-x));

export class Graft {
  constructor(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(0) === 0x50474e37) return this.crisp(bytes, view);
    const [h, n, z, c, m, a, b] = Array.from({ length: 7 }, (_, i) => view.getUint16(4 + 2 * i, true));
    const tiles = (m + 1) * a * b * 1.5;
    const floats = m + 1 + n * z + h * (z + c + 1) + h * (h + 1) + m * (h + 1);
    if (view.getUint32(0) !== 0x50474e35 || c !== cues || a !== along || b !== across || m % 4 || h > 128)
      throw Error('Invalid PGN5 graft');
    if (bytes.length !== 4 * Math.ceil((20 + 4 * floats + tiles) / 4)) throw Error('Invalid PGN5 length');
    const v = new Float32Array(bytes.slice(20, 20 + 4 * floats).buffer);
    if (!v.every(Number.isFinite)) throw Error('Invalid PGN5 weights');
    Object.assign(this, { h, n, z, m });
    this.scale = v.subarray(0, m + 1);
    this.prior = v.subarray(m + 1, m + 1 + n * z);
    this.net = v.subarray(m + 1 + n * z);
    this.input = new Float32Array(z + c);
    this.a = new Float32Array(h);
    this.b = new Float32Array(h);
    // Unpack light and the half-size colour planes into texels.
    const raw = new Int8Array(bytes.buffer, bytes.byteOffset + 20 + 4 * floats, tiles);
    this.tiles = new Int8Array((m + 1) * a * b * 4);
    this.light = new Float32Array(m + 1);
    for (let k = 0; k <= m; k++) {
      const at = k * a * b * 1.5;
      let sum = 0;
      for (let i = 0; i < a * b; i++) {
        const half = ((i / b) >> 1) * (b / 2) + ((i % b) >> 1);
        const out = 4 * (k * a * b + i);
        sum += this.tiles[out] = raw[at + i];
        this.tiles[out + 1] = raw[at + a * b + half];
        this.tiles[out + 2] = raw[at + a * b * 1.25 + half];
      }
      this.light[k] = ((sum / (a * b)) * this.scale[k]) / 127;
    }
  }
  // PGN7 (training/strands.py) can paint an edge. Its patterns blend into four
  // smooth fields: three choose between three colours, the fourth is shading.
  crisp(bytes, view) {
    const [h, n, z, c, m, a, b, fine] = Array.from({ length: 8 }, (_, i) => view.getUint16(4 + 2 * i, true));
    const wide = z + (fine ? 5 * c : c),
      tiles = (m - inks) * a * b * 4,
      floats = m - inks + n * z + h * (wide + 1) + h * (h + 1) + m * (h + 1);
    const whole = (a === along && b === across) || (2 * a === along && 2 * b === across);
    if (c !== cues || !whole || fine > 1 || m % 4 || m <= inks || m > 128 || h > 128) throw Error('Invalid PGN7 graft');
    if (bytes.length !== 20 + 4 * floats + tiles) throw Error('Invalid PGN7 length');
    const v = new Float32Array(bytes.slice(20, 20 + 4 * floats).buffer);
    if (!v.every(Number.isFinite)) throw Error('Invalid PGN7 weights');
    const fields = m - inks;
    Object.assign(this, { h, n, z, m, fields, fine, rows: a, columns: b });
    this.scale = v.subarray(0, fields);
    this.prior = v.subarray(fields, fields + n * z);
    this.net = v.subarray(fields + n * z);
    this.input = new Float32Array(wide);
    this.a = new Float32Array(h);
    this.b = new Float32Array(h);
    this.tiles = new Int8Array(bytes.slice(20 + 4 * floats).buffer);
    this.light = new Float32Array(4 * fields);
    for (let i = 0; i < tiles; i++) {
      const k = Math.floor(i / (4 * a * b));
      this.light[4 * k + (i % 4)] += (this.tiles[i] * this.scale[k]) / (127 * a * b);
    }
  }
  // About how bright a strand is: its colours, shared out by the mean fields.
  glow(out, at) {
    const f = [0, 0, 0, 0];
    for (let k = 0; k < this.fields; k++) for (let j = 0; j < 4; j++) f[j] += this.light[4 * k + j] * out[at + k];
    let sum = 0,
      light = 0;
    for (let j = 0; j < 3; j++) {
      const share = Math.exp(4 * (f[j] - Math.max(f[0], f[1], f[2])));
      const ink = at + this.fields + 3 * j;
      sum += share;
      light += share * (0.25 * unit(out[ink]) + 0.59 * unit(out[ink + 1]) + 0.16 * unit(out[ink + 2]));
    }
    return light / sum + 0.5 * f[3];
  }
  // One strand between two rows of the prior, under the light of the scene.
  run(i, j, q, cue, out, at) {
    const { h, z, m, net: v, input, a, b, prior } = this;
    for (let k = 0; k < z; k++) input[k] = (1 - q) * prior[i * z + k] + q * prior[j * z + k];
    for (let k = 0; k < cues; k++) {
      const x = (input[z + k] = cue[k] * 0.7);
      // Waves of the light let a small network tell close lights apart.
      if (this.fine) {
        input[z + 8 + k] = Math.sin(3 * x);
        input[z + 16 + k] = Math.cos(3 * x);
        input[z + 24 + k] = Math.sin(7 * x);
        input[z + 32 + k] = Math.cos(7 * x);
      }
    }
    let start = 0;
    const layer = (from, wide, to, tall, last) => {
      // Locals only: a number shared with the outer function is slow to update.
      const w = v,
        shift = last ? at : 0;
      let p = start,
        bias = p + wide * tall;
      for (let r = 0; r < tall; r++) {
        let y = w[bias++];
        for (let k = 0; k < wide; k++) y += w[p++] * from[k];
        to[shift + r] = last || y > 0 ? y : 0.2 * y;
      }
      start = bias;
    };
    layer(input, input.length, a, h);
    layer(a, h, b, h);
    layer(b, h, out, m, true);
    if (this.fields) return this.glow(out, at);
    let light = this.light[0];
    for (let k = 0; k < m; k++) light += this.light[k + 1] * out[at + k];
    return light;
  }
}

const cache = new Map();
export function graft(name) {
  if (!cache.has(name)) {
    const body = graftBody(name);
    if (!body) return null;
    if (cache.size > 5) cache.delete(cache.keys().next().value);
    cache.set(name, new Graft(body));
  }
  return cache.get(name);
}

// The same two colours that the trainer reads from a frame (context()).
export function context(rgb, out = new Float32Array(cues)) {
  const ink = [0, 0, 0],
    bed = [0, 0, 0];
  let p = 0,
    q = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const lum = (0.25 * rgb[i] + 0.59 * rgb[i + 1] + 0.16 * rgb[i + 2]) / 255;
    const a = lum ** 3 + 1e-6,
      b = (1 - lum) ** 3 + 1e-6;
    p += a;
    q += b;
    for (let k = 0; k < 3; k++) {
      ink[k] += (a * rgb[i + k]) / 255;
      bed[k] += (b * rgb[i + k]) / 255;
    }
  }
  for (let k = 0; k < 3; k++) {
    out[k] = (2 * ink[k]) / p - 1;
    out[3 + k] = (2 * bed[k]) / q - 1;
  }
  return out;
}

// 32 strands that keep wandering through the prior. Each one rests on a row,
// then drifts to another, so the material of a letter is always alive.
export function weave(net, seed) {
  const codes = new Float32Array(strands * net.m);
  const spare = new Float32Array(net.m);
  const cue = new Float32Array(cues);
  let draw = (seed >>> 0) + 1;
  const random = () => {
    draw = (Math.imul(draw, 1664525) + 1013904223) >>> 0;
    return draw / 2 ** 32;
  };
  // Of a few draws keep the strand that is easiest to read.
  const pick = () => {
    let best = -Infinity,
      row = 0;
    for (let i = 0; i < 4; i++) {
      const j = Math.floor(random() * net.n);
      const light = net.run(j, j, 0, cue, spare, 0) + 0.12 * random();
      if (light > best) {
        best = light;
        row = j;
      }
    }
    return row;
  };
  const rows = [];
  let turn = 0;
  function set(colours, k) {
    cue.set(colours.subarray(0, 6));
    cue[6] = (k % 3) - 1;
    cue[7] = k % 4 === 3 ? 0 : 1;
  }
  return {
    codes,
    step(dt, colours, all = false) {
      const count = all || !rows.length ? strands : 8;
      for (let i = 0; i < count; i++) {
        const k = (turn + i) % strands;
        set(colours, k);
        const row = (rows[k] ??= { a: pick(), b: pick(), q: random(), rate: 0.1 + 0.13 * random() });
        row.q += (dt * row.rate * strands) / count;
        if (row.q >= 1) {
          row.a = row.b;
          row.b = pick();
          row.q = 0;
        }
        const q = Math.min(1, Math.max(0, (row.q - 0.35) / 0.65));
        net.run(row.a, row.b, q * q * (3 - 2 * q), cue, codes, k * net.m);
      }
      turn = (turn + count) % strands;
    },
  };
}
