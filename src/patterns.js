// PGN6: a conditional ParticleGAN that weighs patterns measured on real data
// (training/patterns.py). A pattern is any block of steps x width x channels:
// a path (width 1), the joints of a body over time, or a tile of colour or
// flow. The network runs once per block, so its cost is known in advance and
// does not grow with how hard the data was to describe.
//
//   const net = new Patterns(bytes);
//   const codes = new Float32Array(net.m);
//   net.run(i, j, q, cue, codes);        // between two rows of the prior
//   net.at(codes, 0.4, point);           // one step of it, 0..1 along the block
//   net.block(codes, whole);             // or all of it
const head = 28;

export class Patterns {
  constructor(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < head || view.getUint32(0) !== 0x50474e36) throw Error('Invalid PGN6 model');
    const [h, n, z, c, m, steps, width, channels, depth] = Array.from({ length: 9 }, (_, i) =>
      view.getUint16(4 + 2 * i, true)
    );
    // The factor applied to a cue before the network, as in training.
    const scale = view.getFloat32(24, true);
    const size = steps * width * channels;
    const floats = m + 1 + n * z + h * (z + c + 1) + h * (h + 1) + m * (h + 1);
    const length = head + 4 * floats + (m + 1) * size * (depth / 8);
    if (!h || h > 512 || n < 2 || !z || !m || !size || (depth !== 8 && depth !== 16) || !(scale > 0))
      throw Error('Invalid PGN6 header');
    if (bytes.length !== 4 * Math.ceil(length / 4)) throw Error('Invalid PGN6 length');
    // Copy, because an archive may not keep the four byte alignment.
    const v = new Float32Array(bytes.slice(head, head + 4 * floats).buffer);
    if (!v.every(Number.isFinite)) throw Error('Invalid PGN6 weights');
    const raw = bytes.slice(head + 4 * floats, length).buffer;
    // Layer 0 is the mean. Layers 1..m are the patterns.
    this.tiles = depth === 8 ? new Int8Array(raw) : new Int16Array(raw);
    this.peak = depth === 8 ? 127 : 32767;
    Object.assign(this, { h, n, z, c, m, steps, width, channels, size, scale });
    this.count = n;
    this.scales = v.subarray(0, m + 1);
    this.prior = v.subarray(m + 1, m + 1 + n * z);
    this.net = v.subarray(m + 1 + n * z);
    this.input = new Float32Array(z + c);
    this.a = new Float32Array(h);
    this.b = new Float32Array(h);
  }
  // The weights of one block, between rows i and j of the learned prior.
  run(i, j, q, cue, out = new Float32Array(this.m), at = 0) {
    const { h, z, c, m, net: v, input, a, b, prior } = this;
    if ((cue?.length ?? 0) !== c) throw Error('Missing model condition');
    for (let k = 0; k < z; k++) input[k] = (1 - q) * prior[i * z + k] + q * prior[j * z + k];
    for (let k = 0; k < c; k++) input[z + k] = cue[k] * this.scale;
    let p = 0;
    const layer = (from, wide, to, tall, start, last) => {
      let bias = p + wide * tall;
      for (let r = 0; r < tall; r++) {
        let y = v[bias++];
        for (let k = 0; k < wide; k++) y += v[p++] * from[k];
        to[start + r] = last || y > 0 ? y : 0.2 * y;
      }
      p = bias;
    };
    layer(input, z + c, a, h, 0, false);
    layer(a, h, b, h, 0, false);
    layer(b, h, out, m, at, true);
    return out;
  }
  // Read width x channels values at a moment t in 0..1, between two steps.
  at(codes, t, out = new Float32Array(this.width * this.channels), from = 0) {
    const { m, steps, size, tiles, scales, peak } = this;
    const row = this.width * this.channels;
    const x = Math.min(1, Math.max(0, t)) * (steps - 1),
      s = Math.min(Math.floor(x), Math.max(0, steps - 2)),
      f = x - s,
      next = steps > 1 ? row : 0;
    out.fill(0, 0, row);
    for (let k = 0; k <= m; k++) {
      const gain = ((k ? codes[from + k - 1] : 1) * scales[k]) / peak,
        base = k * size + s * row;
      for (let i = 0; i < row; i++) out[i] += gain * ((1 - f) * tiles[base + i] + f * tiles[base + next + i]);
    }
    return out;
  }
  block(codes, out = new Float32Array(this.size), from = 0) {
    const { m, size, tiles, scales, peak } = this;
    out.fill(0, 0, size);
    for (let k = 0; k <= m; k++) {
      const gain = ((k ? codes[from + k - 1] : 1) * scales[k]) / peak,
        base = k * size;
      for (let i = 0; i < size; i++) out[i] += gain * tiles[base + i];
    }
    return out;
  }
}
