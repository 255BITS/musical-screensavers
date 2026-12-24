// The ParticleGAN of the reliquary (PGNA, training/dark/reliquary). A direction
// on a sphere and a figure go in, a place on carved stone and its normal come
// out. The particles of the prior are spread over the sphere, 25,600 for each
// figure; a grain reads the four nearest and a small network makes stone of it.
export const [SIDE, FINE, LOW, COARSE, OWN, WIDE] = [160, 6, 48, 8, 7, 96];
export const inputs = FINE + COARSE + 3 + OWN;
const leak = (x) => (x > 0 ? x : 0.2 * x);
const { abs, sqrt, atan2, min, max, floor, PI } = Math;

export class Carver {
  constructor(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const sizes = Array.from({ length: 7 }, (_, i) => view.getUint16(4 + 2 * i, true));
    if (
      view.getUint32(0) !== 0x50474e41 ||
      String(sizes.slice(1)) !== String([SIDE, FINE, LOW, COARSE, OWN, WIDE])
    )
      throw Error('Invalid PGNA generator');
    const count = (this.count = sizes[0]);
    let at = 20;
    const floats = (n) => Float32Array.from({ length: n }, () => view.getFloat32((at += 4) - 4, true));
    const small = (n) => new Int8Array(bytes.buffer, bytes.byteOffset + (at += n) - n, n);
    this.own = floats(count * OWN);
    // One scale for each figure and channel.
    const sheet = (side, c) => ({ side, c, scale: floats(count * c), data: small(count * side * side * c) });
    this.fine = sheet(SIDE, FINE);
    this.low = sheet(LOW, COARSE);
    this.layers = [
      [inputs, WIDE],
      [WIDE, WIDE],
      [WIDE, WIDE],
      [WIDE, 7],
    ].map(([i, o]) => {
      const scale = floats(o),
        bias = floats(o);
      const w = Float32Array.from(
        { length: i * o },
        (_, k) => view.getInt16((at += 2) - 2, true) * scale[floor(k / i)],
      );
      return { i, o, w, bias };
    });
    // Left, right, foot, top, back and front of each figure.
    this.reach = Array.from({ length: count }, () => floats(6));
    if (at > bytes.length || at < bytes.length - 3 || !this.own.every(Number.isFinite))
      throw Error('Invalid PGNA weights');
  }
  // On the processor, for the drawn edition and the tests: place, normal and how far it is to be trusted.
  carve(k, x, out, to = 0) {
    const h = new Float32Array(inputs),
      [u, v] = unfold(x);
    let n = 0;
    for (const { side, c, scale, data } of [this.fine, this.low]) {
      const p = min(side - 1.0001, max(0, u * side - 0.5)),
        q = min(side - 1.0001, max(0, v * side - 0.5)),
        i = floor(p),
        j = floor(q),
        base = k * side * side;
      for (let m = 0; m < c; m++, n++) {
        const read = (a, b) => data[(base + b * side + a) * c + m];
        h[n] =
          scale[k * c + m] *
          ((read(i, j) * (1 - p + i) + read(i + 1, j) * (p - i)) * (1 - q + j) +
            (read(i, j + 1) * (1 - p + i) + read(i + 1, j + 1) * (p - i)) * (q - j));
      }
    }
    for (let m = 0; m < 3; m++) h[n++] = x[m];
    for (let m = 0; m < OWN; m++) h[n++] = this.own[k * OWN + m];
    const y = this.layers.reduce((x, { i, o, w, bias }, l) => {
      const y = new Float32Array(o);
      for (let r = 0; r < o; r++) {
        let s = bias[r];
        for (let c = 0, at = r * i; c < i; c++) s += w[at + c] * x[c];
        y[r] = l === 3 ? s : leak(s) + (l ? x[r] : 0);
      }
      return y;
    }, h);
    const size = 1 / max(1e-5, Math.hypot(y[3], y[4], y[5]));
    for (let m = 0; m < 7; m++) out[to + m] = y[m] * (m > 2 && m < 6 ? size : 1);
    return out;
  }
}

// The sphere as a square in which every bit keeps its area. The edges meet below.
export function unfold([x, y, z]) {
  const a = abs(x),
    b = abs(z),
    r = sqrt(max(0, 1 - abs(y)));
  let v = (r * atan2(min(a, b), max(a, b)) * 2) / PI,
    u = r - v;
  if (a < b) [u, v] = [v, u];
  if (y < 0) [u, v] = [1 - v, 1 - u];
  return [(x < 0 ? -u : u) * 0.5 + 0.5, (z < 0 ? -v : v) * 0.5 + 0.5];
}

// Grain i of n lives at this direction (x, y, z, 0). Neighbors on the sphere are neighbors in stone.
export function sphere(n, data = new Float32Array(4 * n)) {
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i + 1) / n,
      a = (i + 0.5) * PI * (3 - sqrt(5)),
      r = sqrt(1 - y * y);
    data[4 * i] = r * Math.cos(a);
    data[4 * i + 1] = y;
    data[4 * i + 2] = r * Math.sin(a);
  }
  return data;
}
