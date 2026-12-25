// A pair that waltzes: how far each sinks and rises in a bar, which way each
// leans, and how the turn hurries and waits. Every bar is painted by a
// ParticleGAN fitted to bars of a couple filmed dancing (training/gait.md).
//
//   const pair = waltz(w.gaits.model('waltz'), { style: 'standard', seed });
//   // each frame, with the angle the scene has the pair turn by:
//   angle += step + pair.turn(step);   // the extra evens out over a bar
//   const { he, she } = pair.pose();   // { rise, on, out } of each
//
// The bar goes by how far the pair has turned, never by time or music: a pair
// that does not turn does not dance. Meters, with a dancer as tall as in life:
// `rise` is of the shoulders over their middle height, `on` (from him to her) and
// `out` (the way she goes round him) how far the shoulders are from over the hips.
import { Patterns } from '../patterns.js';

const STEPS = 32,
  WIDTH = 7,
  TURN = 0;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function hash(n) {
  n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

const nets = new WeakMap();
export function waltz({ bytes, record }, options) {
  let net = nets.get(record);
  if (!net) nets.set(record, (net = new Patterns(bytes)));
  if (net.width !== 1 || net.steps !== STEPS || net.channels !== WIDTH) throw Error('Not a waltz model');
  return new Waltz(net, record, options);
}

export class Waltz {
  // bar: where in which bar it begins; turn: radians a bar.
  constructor(net, record, { style = 'standard', seed = 0, bar = 0, turn } = {}) {
    if (!record.styles[style]) throw Error('No filmed waltz ' + style);
    Object.assign(this, { net, record, style, seed, bar });
    this.radians = turn ?? record.styles[style].turn;
    this.number = Math.floor(bar);
    this.block = this.paint(this.number);
    this.left = new Float32Array(WIDTH); // what the bar before left over
  }

  paint(number) {
    const { net, record, seed } = this,
      cue = [...Object.keys(record.styles).map((s) => +(s === this.style)), number % 2 ? 1 : -1],
      k = seed + 53 * number;
    return net.block(net.run(hash(k) % net.n, hash(k + 7919) % net.n, record.blend, cue));
  }

  // One channel at u of a bar. The last thirty-second goes on as it was going.
  read(block, channel, u) {
    const x = clamp(u, 0, 1) * STEPS,
      k = Math.min(Math.floor(x), STEPS - 2),
      a = block[k * WIDTH + channel];
    return a + (x - k) * (block[(k + 1) * WIDTH + channel] - a);
  }

  value(channel) {
    const u = this.bar - this.number,
      w = Math.max(0, 1 - u / 0.75);
    return this.read(this.block, channel, u) + this.left[channel] * w * w * (3 - 2 * w);
  }

  // The scene turns the pair by `step` radians. Returns what the dancers add. A
  // pace over 1 dances ahead of the turning, to catch up with others.
  turn(step, pace = 1) {
    const before = this.value(TURN);
    this.bar += (pace * Math.abs(step)) / this.radians;
    if (Math.floor(this.bar) !== this.number) {
      const end = Array.from(this.left, (_, c) => this.read(this.block, c, 1));
      this.number = Math.floor(this.bar);
      this.block = this.paint(this.number);
      for (let c = 0; c < WIDTH; c++) this.left[c] = end[c] - this.read(this.block, c, 0);
    }
    return Math.sign(step) * (this.value(TURN) - before);
  }

  pose() {
    const [, his, hers, hisOn, hisOut, herOn, herOut] = Array.from({ length: WIDTH }, (_, c) => this.value(c));
    return { he: { rise: his, on: hisOn, out: hisOut }, she: { rise: hers, on: herOn, out: herOut } };
  }
}
