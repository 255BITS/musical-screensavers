import { graftBody } from './archive.js';

// A ParticleGAN fitted to the strands of one scene (training/graft.py). Its
// outputs weigh 64 patterns measured on that scene, so one row of the prior
// paints a whole strand: koi skin, a groove, the edge of a petal.
export const strands = 32,
  along = 48,
  across = 16;
const cues = 8;

export class Graft {
  constructor(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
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
  // One strand between two rows of the prior, under the light of the scene.
  run(i, j, q, cue, out, at) {
    const { h, z, m, net: v, input, a, b, prior } = this;
    for (let k = 0; k < z; k++) input[k] = (1 - q) * prior[i * z + k] + q * prior[j * z + k];
    for (let k = 0; k < cues; k++) input[z + k] = cue[k] * 0.7;
    let p = 0;
    const layer = (from, wide, to, tall, last) => {
      let bias = p + wide * tall;
      for (let r = 0; r < tall; r++) {
        let y = v[bias++];
        for (let k = 0; k < wide; k++) y += v[p++] * from[k];
        to[(last ? at : 0) + r] = last || y > 0 ? y : 0.2 * y;
      }
      p = bias;
    };
    layer(input, z + cues, a, h);
    layer(a, h, b, h);
    layer(b, h, out, m, true);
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
