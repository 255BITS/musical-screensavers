import { clamp } from '../random.js';
import { weights } from './mycelium-weights.js';

// A ParticleGAN that learned from photographs of real mycelium how one vein goes
// on: how it turns away from its mother, thins out, forks, and how far it gets.
// training/dark/mycelium.py trained it and says what the numbers mean.
const points = 32,
  kinds = 3;

const bell = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.2831853 * rng());

export class Veins {
  constructor() {
    const bytes = Uint8Array.from(atob(weights), (c) => c.charCodeAt(0)),
      head = new DataView(bytes.buffer);
    const [rows, latent, cues, width, out] = [4, 6, 8, 10, 12].map((i) => head.getUint16(i, true));
    let at = 16;
    const floats = (n) => new Float32Array(bytes.buffer, (at += 4 * n) - 4 * n, n);
    this.latent = latent;
    this.each = rows / kinds;
    const span = floats(latent);
    this.layers = [latent + cues, width, width, width].map((n, i) => {
      const m = i === 3 ? out : width;
      return { n, m, size: floats(m), bias: floats(m) };
    });
    const whole = (n) => new Int8Array(bytes.buffer, (at += n) - n, n);
    this.rows = Float32Array.from(whole(rows * latent), (v, i) => v * span[i % latent]);
    for (const layer of this.layers) layer.table = whole(layer.n * layer.m);
  }
  run(x) {
    for (const { n, m, size, bias, table } of this.layers) {
      const y = new Float32Array(m);
      for (let j = 0; j < m; j++) {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += table[j * n + i] * x[i];
        sum = sum * size[j] + bias[j];
        y[j] = sum < 0 && m !== 3 * points + 1 ? 0.2 * sum : sum;
      }
      x = y;
    }
    return x;
  }
  // `kind` is one of three fungi, `width` how wide the vein is among its like, -1 to 1.
  // Two neighbouring particles are blended, so no two veins are the same.
  vein(kind, width, rng) {
    const { each, latent, rows } = this,
      rank = 0.5 + 0.5 * Math.tanh(1.7 * width);
    const pick = (i) => clamp(Math.floor(i), 0, each - 1),
      a = pick(rank * each + 90 * (rng() - 0.5)),
      b = pick(a + 60 * (rng() - 0.5)),
      share = 0.5 * rng();
    const x = new Float32Array(latent + kinds + 1);
    for (let i = 0; i < latent; i++)
      x[i] =
        rows[(kind * each + a) * latent + i] * (1 - share) + rows[(kind * each + b) * latent + i] * share;
    x[latent + kind] = 1;
    x[latent + kinds] = clamp(width + 0.03 * bell(rng), -1.2, 1.2);
    const y = this.run(x),
      turn = Array.from(y.subarray(0, points), (v) => 1.4 * v),
      wide = Array.from(y.subarray(points, 2 * points), (v) => Math.exp(0.6 * v)),
      hill = y.subarray(2 * points, 3 * points);
    // Others leave where the hills have their tops.
    const bud = Array.from(hill, (v, i) => {
      const s = Math.sign(v);
      return Math.abs(v) > 0.3 && s * v > s * (hill[i - 1] ?? 0) && s * v >= s * (hill[i + 1] ?? 0) ? v : 0;
    });
    return { turn, wide, bud, length: Math.exp(2 * (y[3 * points] + 1)) };
  }
}
