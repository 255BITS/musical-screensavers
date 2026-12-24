// A nebula that a ParticleGAN dreams up. It learned from pictures by the Hubble
// telescope (training/dark/freighter) and paints three planes of eight numbers each. A
// place in space finds itself on all three, and the last two layers turn that into gas and
// light. So the nebula has a front, a back and an inside, and never ends: it repeats.
const low = 24,
  widths = [128, 112, 72, 40, 24];
export const side = 128,
  features = 24;

export class Nebula {
  constructor(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [n, z, s, count] = [4, 6, 8, 10].map((at) => view.getUint16(at, true));
    if (view.getUint32(0) !== 0x4e454231 || !n || !z || z > 128 || s > 512)
      throw Error('Invalid NEB1 nebula');
    const shapes = [
      ['in', s, z],
      ['style', s, s],
      ['seed', low * 64, s],
      ['open', widths[0], low],
    ];
    for (let i = 0; i < widths.length; i++) {
      const a = widths[Math.max(0, i - 1)],
        b = widths[i];
      shapes.push([i + 'a', b, a * 9], [i + 'g', 2 * b, s], [i + 'b', b, b * 9], [i + 'h', 2 * b, s]);
      if (a !== b) shapes.push([i + 'k', b, a]);
    }
    shapes.push(['out', features, widths[4] * 9], ['near', 24, features], ['far', 4, 24]);
    const known = n * z,
      floats = known + shapes.reduce((sum, [, rows]) => sum + 2 * rows, 0),
      weights = shapes.reduce((sum, [, rows, cols]) => sum + rows * cols, 0);
    if (count !== shapes.length || bytes.length !== 16 + 4 * floats + weights)
      throw Error('Invalid NEB1 length');
    const v = new Float32Array(bytes.slice(16, 16 + 4 * floats).buffer);
    if (!v.every(Number.isFinite)) throw Error('Invalid NEB1 weights');
    const raw = new Int8Array(bytes.buffer, bytes.byteOffset + 16 + 4 * floats, weights);
    this.layers = {};
    let at = known,
      from = 0;
    for (const [name, rows, cols] of shapes) {
      const w = new Float32Array(rows * cols);
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) w[r * cols + k] = raw[from++] * v[at + r];
      this.layers[name] = { rows, cols, w, bias: v.subarray(at + rows, at + 2 * rows) };
      at += 2 * rows;
    }
    Object.assign(this, { n, z, prior: v.subarray(0, known) });
  }
  // A place on the way from one particle to another.
  between(i, j, a) {
    const { z, prior } = this;
    return Float32Array.from({ length: z }, (_, k) => prior[i * z + k] * (1 - a) + prior[j * z + k] * a);
  }
  // Thickness of the gas, how much that varies, its light, and how much its color varies
  // where it is thick, from a few hundred places.
  usual(planes) {
    const { near, far } = this.layers,
      size = side * side,
      count = 600,
      f = new Float32Array(features);
    let sum = 0,
      square = 0,
      light = 0;
    const tint = [0, 0, 0];
    let tints = 0;
    for (let i = 1; i <= count; i++) {
      // A lattice without order: every place counts as much as any other.
      const at = [0.8191725, 0.6710436, 0.5497005].map((x) => Math.floor(((i * x) % 1) * side)),
        spots = [at[1] * side + at[0], at[2] * side + at[0], at[1] * side + at[2]];
      for (let k = 0; k < features; k++)
        f[k] = planes[((k >> 2) * size + spots[Math.floor(k / 8)]) * 4 + (k & 3)] / 127.5 - 1;
      const [a, ...color] = dense(
        far,
        dense(near, f).map((x) => (x < 0 ? 0.2 * x : x)),
      ).map((x, k) => 1 / (1 + Math.exp(k ? -x : 2 - x)));
      const v = (16 * a) / (3 + 16 * a);
      sum += v / count;
      square += (v * v) / count;
      const all = color[0] + color[1] + color[2];
      for (let k = 0; k < 3; k++) {
        tint[k] += (v * color[k]) / all;
        tints += v * (color[k] / all) ** 2;
      }
      light += (0.3 * color[0] + 0.5 * color[1] + 0.2 * color[2]) / count;
    }
    const thick = sum * count,
      same = tint.reduce((a, x) => a + (x / thick) ** 2, 0);
    return [
      sum,
      Math.max(0.03, Math.sqrt(square - sum * sum)),
      light,
      Math.sqrt(Math.max(0, tints / thick - same)),
    ];
  }
  // Yields often, so that a caller can stop when its share of the frame is used. Returns
  // the planes as bytes: six pictures of 128 x 128 with four numbers in each pixel.
  *paint(latent) {
    const { layers } = this,
      bent = (v) => v.map((x) => (x < 0 ? 0.2 * x : x));
    const style = bent(dense(layers.style, bent(dense(layers.in, latent))));
    yield;
    let h = 8,
      field = yield* mixed(layers.open, dense(layers.seed, style), 64);
    for (let i = 0; i < widths.length; i++) {
      const a = widths[Math.max(0, i - 1)],
        b = widths[i];
      if (i) {
        field = yield* twice(field, a, h);
        h *= 2;
      }
      const first = yield* convolved(layers[i + 'a'], framed(field, a, h), h);
      yield* bend(first, b, h * h, dense(layers[i + 'g'], style));
      const next = yield* convolved(layers[i + 'b'], framed(first, b, h), h);
      const short = layers[i + 'k'] ? yield* mixed(layers[i + 'k'], field, h * h) : field;
      for (let k = 0; k < next.length; k++) next[k] += short[k];
      yield* bend(next, b, h * h, dense(layers[i + 'h'], style));
      field = next;
    }
    const out = yield* convolved(layers.out, framed(field, widths[4], h), h),
      size = h * h,
      bytes = new Uint8Array(out.length);
    for (let k = 0; k < features; k++) {
      const to = (k >> 2) * 4 * size + (k & 3);
      for (let p = 0; p < size; p++)
        bytes[to + 4 * p] = Math.round(127.5 + 127.5 * Math.tanh(out[k * size + p]));
      if (k % 4 === 3) yield;
    }
    return bytes;
  }
}

function dense({ rows, cols, w, bias }, input) {
  const out = new Float32Array(rows);
  for (let r = 0, p = 0; r < rows; r++) {
    let y = bias[r];
    for (let k = 0; k < cols; k++) y += w[p++] * input[k];
    out[r] = y;
  }
  return out;
}

// Every pixel by itself: a mixture of its channels.
function* mixed({ rows, cols, w, bias }, field, size) {
  const out = new Float32Array(rows * size);
  for (let r = 0; r < rows; r++) {
    const to = out.subarray(r * size, (r + 1) * size).fill(bias[r]);
    for (let k = 0; k < cols; k++) {
      const g = w[r * cols + k],
        at = k * size;
      for (let p = 0; p < size; p++) to[p] += g * field[at + p];
    }
    if (size > 2000 || r % 16 === 15) yield;
  }
  return out;
}

// A frame of one pixel that holds what comes in from the other side.
function framed(from, count, h) {
  const b = h + 2,
    out = new Float32Array(count * b * b);
  for (let k = 0; k < count; k++)
    for (let y = 0; y < b; y++) {
      const to = (k * b + y) * b,
        at = (k * h + ((y + h - 1) % h)) * h;
      out.set(from.subarray(at, at + h), to + 1);
      out[to] = from[at + h - 1];
      out[to + b - 1] = from[at];
    }
  return out;
}

function* twice(from, count, h) {
  const out = new Float32Array(count * 4 * h * h),
    wide = 2 * h;
  for (let k = 0, to = 0; k < count; k++) {
    for (let y = 0; y < wide; y++) {
      const y0 = (((y + 1) >> 1) - 1 + h) % h,
        y1 = (y0 + 1) % h,
        v = y & 1 ? 0.25 : 0.75;
      const a = (k * h + y0) * h,
        b = (k * h + y1) * h;
      for (let x = 0; x < wide; x++) {
        const x0 = (((x + 1) >> 1) - 1 + h) % h,
          x1 = (x0 + 1) % h,
          u = x & 1 ? 0.25 : 0.75;
        out[to++] =
          (from[a + x0] * (1 - u) + from[a + x1] * u) * (1 - v) +
          (from[b + x0] * (1 - u) + from[b + x1] * u) * v;
      }
    }
    if (h > 20 || k % 8 === 7) yield;
  }
  return out;
}

function* convolved({ rows, cols, w: weights, bias }, planes, h) {
  const out = new Float32Array(rows * h * h),
    b = h + 2,
    size = b * b;
  for (let k = 0; k < rows; k++) {
    const base = k * h * h;
    out.fill(bias[k], base, base + h * h);
    for (let i = 0; i < cols / 9; i++) {
      const q = k * cols + 9 * i;
      const w0 = weights[q],
        w1 = weights[q + 1],
        w2 = weights[q + 2],
        w3 = weights[q + 3],
        w4 = weights[q + 4],
        w5 = weights[q + 5],
        w6 = weights[q + 6],
        w7 = weights[q + 7],
        w8 = weights[q + 8];
      let to = base,
        p = i * size;
      for (let y = 0; y < h; y++, p += 2)
        for (let x = 0; x < h; x++, p++, to++)
          out[to] +=
            w0 * planes[p] +
            w1 * planes[p + 1] +
            w2 * planes[p + 2] +
            (w3 * planes[p + b] + w4 * planes[p + b + 1] + w5 * planes[p + b + 2]) +
            (w6 * planes[p + 2 * b] + w7 * planes[p + 2 * b + 1] + w8 * planes[p + 2 * b + 2]);
      if (h > 50 && i % 12 === 11) yield;
    }
    yield;
  }
  return out;
}

function* bend(v, count, size, shift) {
  for (let from = 0; from < size; from += 1024) {
    const to = Math.min(size, from + 1024);
    for (let p = from; p < to; p++) {
      let sum = 0;
      for (let k = 0; k < count; k++) sum += v[k * size + p] ** 2;
      const gain = 1 / Math.sqrt(sum / count + 1e-3);
      for (let k = 0; k < count; k++) {
        const y = v[k * size + p] * gain * (1 + shift[count + k]) + shift[k];
        v[k * size + p] = y > 0 ? y : 0.2 * y;
      }
    }
    yield;
  }
}
