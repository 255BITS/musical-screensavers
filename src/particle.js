import { unpackModel } from './weights.js';

// CPU inference keeps the small generative models independent of the drawing
// engine. The learned latent table, biases and all kernels are in the bundle.
export class ParticleGAN {
  constructor(bytes) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = data.getUint32(0);
    const conditional = magic === 0x50474e33;
    const motion = conditional || magic === 0x50474e32;
    this.conditions = conditional ? 16 : 0;
    const h = (this.width = data.getUint16(4, true));
    const n = (this.count = data.getUint16(6, true));
    const z = (this.latent = motion ? data.getUint16(8, true) : 2);
    const out = (this.outputs = motion ? data.getUint16(10, true) : 2);
    const inputs = (this.inputs = z + this.conditions);
    const header = motion ? 12 : 8;
    const valid = motion
      ? (h === 48 || (conditional && h === 32 && n === 384)) &&
        (n === 1536 || (conditional && n === 384)) &&
        (out === 8 || (!conditional && out === 12)) &&
        (z === 6 || z === 8)
      : magic === 0x50474e31 && h === 32 && n === 2048;
    if (!valid || bytes.length !== header + 4 * (n * z + h * (inputs + 1) + h * (h + 1) + out * (h + 1))) {
      throw new Error('Invalid Midwinter ParticleGAN model');
    }
    const v = (this.weights = new Float32Array(
      bytes.buffer,
      bytes.byteOffset + header,
      (bytes.length - header) / 4
    ));
    this.prior = v.subarray(0, n * z);
    this.code = new Float32Array(inputs);
    this.left = new Float32Array(h);
    this.right = new Float32Array(h);
    this.evaluations = 0;
  }
  run(code, offset, output, index) {
    const h = this.width,
      z = this.inputs,
      m = this.outputs,
      v = this.weights;
    const a = this.left,
      b = this.right;
    let kernel = this.prior.length,
      bias = kernel + h * z;
    for (let j = 0; j < h; j++) {
      let y = v[bias + j];
      for (let k = 0; k < z; k++) y += v[kernel++] * code[offset + k];
      a[j] = y < 0 ? y * 0.2 : y;
    }
    kernel = bias + h;
    bias = kernel + h * h;
    for (let j = 0; j < h; j++) {
      let y = v[bias + j];
      for (let k = 0; k < h; k += 4) {
        y +=
          a[k] * v[kernel] + a[k + 1] * v[kernel + 1] + a[k + 2] * v[kernel + 2] + a[k + 3] * v[kernel + 3];
        kernel += 4;
      }
      b[j] = y < 0 ? y * 0.2 : y;
    }
    kernel = bias + h;
    bias = kernel + h * m;
    for (let j = 0; j < m; j++) {
      let y = v[bias + j];
      for (let k = 0; k < h; k++) y += v[kernel++] * b[k];
      output[index + j] = y;
    }
    this.evaluations++;
    return output;
  }
  table(condition) {
    const out = new Float32Array(this.count * this.outputs);
    for (let i = 0; i < this.count; i++) {
      if (this.conditions) this.between(i, i, 0, out, i * this.outputs, condition);
      else this.run(this.prior, i * this.latent, out, i * this.outputs);
    }
    return out;
  }
  // Interpolate *latent codes*, then evaluate the nonlinear network.
  // We keep the influence of a second code small for sparse fine structures.
  sample(rng, blend = 0.18, target = new Float32Array(this.outputs), at = 0) {
    return this.between(
      Math.floor(rng() * this.count),
      Math.floor(rng() * this.count),
      rng() * blend,
      target,
      at
    );
  }
  between(i, j, amount, target, at = 0, condition) {
    const z = this.latent;
    // PGN3 takes a spectrum or a complete scene cue after the latent code.
    // Only the learned style interpolates between rows of the prior.
    if (this.conditions) {
      if (condition?.length !== this.conditions) throw Error('Missing model condition');
      this.code.set(condition, z);
    }
    for (let k = 0; k < z; k++) {
      this.code[k] = (1 - amount) * this.prior[i * z + k] + amount * this.prior[j * z + k];
    }
    return this.run(this.code, 0, target, at);
  }
}
export function generate(bytes, condition) {
  return new ParticleGAN(bytes).table(condition);
}

// A visit uses a small subset of the collection. Decode each weight
// table on demand, then make subsequent reads ordinary property accesses.
function defer(object, name, load) {
  Object.defineProperty(object, name, {
    enumerable: true,
    configurable: true,
    get() {
      const value = load();
      Object.defineProperty(object, name, { value, enumerable: true });
      return value;
    },
  });
}

export function infer(models) {
  const nets = {};
  const result = { nets };
  for (const [key, encoded] of Object.entries(models)) {
    defer(nets, key, () => {
      const net = new ParticleGAN(unpackModel(encoded));
      // Directors match incoming sound to rows of a learned joint law.
      if (net.outputs === 12 && key !== 'flight' && key !== 'cadence') net.context = net.table();
      return net;
    });
  }
  for (const key of ['cadence', 'frost', 'ribbon', 'crystal', 'lace']) {
    if (Object.hasOwn(nets, key)) defer(result, key, () => nets[key].table());
  }
  return result;
}
