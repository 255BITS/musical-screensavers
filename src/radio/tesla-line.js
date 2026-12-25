import { TAU, clamp, mix, smooth } from '../random.js';
import { curve, even } from './curve.js';
import { pictures } from './tesla-prey.js';

// One wire of lightning between two coils. Whatever it draws, it stays that one
// wire: it comes in from the left, goes round the picture and leaves on the right.
export const N = 480;
// Where the great cat has its mouth, seen on the plane of the wire.
const mouth = -2.95;

const rough = (() => {
  const table = new Float32Array(4096);
  let s = 77;
  for (let i = 0; i < 4096; i++) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    table[i] = (s >> 8) / 0x400000 - 1;
  }
  return (x, row) => {
    const a = Math.floor(x),
      f = x - a,
      t = f * f * (3 - 2 * f),
      r = 673 * row;
    return mix(table[(a + r) & 4095], table[(a + 1 + r) & 4095], t);
  };
})();
// Noise along the wire that also boils in time.
export function crackle(x, t, row) {
  const a = Math.floor(t),
    f = smooth(0, 1, t - a);
  let sum = 0,
    weight = 0.52;
  for (let k = 0; k < 5; k++) {
    sum += weight * mix(rough(x, row + a + 31 * k), rough(x, row + a + 1 + 31 * k), f);
    x = 2.13 * x + 7.7;
    weight *= 0.62;
  }
  return sum;
}

export class Wire {
  constructor(span, high) {
    this.span = span;
    this.high = high;
    this.data = new Float32Array(4 * N);
    this.shape = new Float32Array(2 * N);
    this.next = new Float32Array(2 * N);
    this.faint = new Float32Array(N).fill(1);
    this.drawn = 0;
    this.sag = [0, 0];
    this.ring = 0;
    this.rough = 0.1;
    this.power = 1;
    this.time = 0;
    this.eye = null;
    this.ball = { x: 0, y: 0, r: 0.5, roll: 0, on: 0 };
    this.gap = 0;
    this.swallow = 0;
  }
  // Where the wire hangs when it draws nothing: a tightrope with somebody on it.
  rest(x) {
    const u = clamp(x / this.span, -1, 1),
      [at, weight] = this.sag;
    const c = clamp(at / this.span, -0.95, 0.95);
    const tent = u < c ? (u + 1) / (c + 1) : (1 - u) / (1 - c);
    const wave = this.ring * Math.sin(17 * this.time) * Math.sin(Math.PI * tent * 0.5);
    return (
      this.high - 0.13 * (1 - u * u) - 0.3 * weight * tent ** 1.2 * (1 - c * c) - 0.24 * wave * (1 - u * u)
    );
  }
  // what: the name of a picture, or one of its own: { line, eye }, flat pairs.
  draw(what, x, scale, flip = 1) {
    const { span, shape, faint } = this;
    const { line, eye } = pictures[what] ?? { eye: null, line: curve(what.line).map(([a, b]) => [a, b, 1]) };
    const path = line.map(([a, b, light]) => [
      x + flip * scale * a,
      this.rest(x + flip * scale * a) + scale * b,
      light,
    ]);
    if (flip < 0) path.reverse();
    const points = [];
    for (let i = 0; i <= 12; i++) points.push([mix(-span, path[0][0], i / 12), 0, 1]);
    points.push(...path);
    for (let i = 0; i <= 12; i++) points.push([mix(path.at(-1)[0], span, i / 12), 0, 1]);
    for (const [i, p] of points.entries()) if (i <= 12 || i >= points.length - 13) p[1] = this.rest(p[0]);
    even(points, N, shape);
    // How bright each place is, found by the same steps along the line.
    const far = [0];
    for (let i = 1; i < points.length; i++)
      far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    for (let i = 0, j = 0; i < N; i++) {
      const want = (far.at(-1) * i) / (N - 1);
      while (j < points.length - 2 && far[j + 1] < want) j++;
      faint[i] = mix(points[j][2], points[j + 1][2], clamp((want - far[j]) / Math.max(1e-6, far[j + 1] - far[j])));
    }
    this.eye = eye && [x + flip * scale * eye[0], this.rest(x) + scale * eye[1]];
  }
  // It winds itself up like wool. The loops lie on a ball that rolls.
  wind() {
    const { span, next, ball } = this,
      n = 60,
      y = this.rest(ball.x) + ball.r + ball.y;
    const c = Math.cos(ball.roll),
      s = Math.sin(ball.roll);
    for (let i = 0; i < N; i++) {
      let x, h;
      if (i < n || i >= N - n) {
        const f = i < n ? i / n : (i - N + n + 1) / n;
        x = i < n ? mix(-span, ball.x, f) : mix(ball.x, span, f);
        h = this.rest(x) + ball.y * (i < n ? f : 1 - f) ** 3;
      } else {
        const f = (i - n) / (N - 2 * n - 1),
          a = TAU * 7 * f - Math.PI / 2,
          lean = 2.6 * Math.sin(5.1 * f + 0.4),
          tilt = 0.25 + 1.15 * Math.abs(Math.sin(7.3 * f));
        // A loop on a sphere, seen flat.
        const px = Math.cos(a),
          py = Math.sin(a) * Math.cos(tilt * smooth(0, 0.06, f) * smooth(1, 0.94, f));
        const cl = Math.cos(lean * smooth(0, 0.1, f)),
          sl = Math.sin(lean * smooth(0, 0.1, f));
        const qx = px * cl - py * sl,
          qy = px * sl + py * cl;
        x = ball.x + ball.r * (qx * c + qy * s);
        h = y + ball.r * (-qx * s + qy * c);
      }
      next[2 * i] = x;
      next[2 * i + 1] = h;
    }
  }
  step(dt, hit) {
    this.time += dt;
    this.ring *= Math.exp(-2.6 * dt);
    const { span, data, shape, next, time: t, ball } = this;
    if (ball.on > 0) this.wind();
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1),
        ends = Math.min(1, 14 * s * (1 - s));
      let x = mix(-span, span, s),
        y = this.rest(x);
      // The picture is drawn from left to right.
      const e = smooth(0, 1, 1.7 * this.drawn - 0.7 * s),
        b = smooth(0, 1, ball.on);
      x = mix(x, shape[2 * i], e);
      y = mix(y, shape[2 * i + 1], e);
      x = mix(x, next[2 * i], b);
      y = mix(y, next[2 * i + 1], b);
      const near = Math.exp(-(((x - this.sag[0]) / 0.75) ** 2)) * this.sag[1];
      const shaky = this.rough * mix(1, 0.3, Math.max(e, b)) * (1 - 0.7 * near) * ends * (1 + 0.8 * hit);
      // Something eats it: the middle goes first, then both ends let go.
      let left = 1;
      if (this.swallow > 0) {
        const drop = smooth(0, 0.4, this.swallow),
          far = Math.abs(2 * s - 1) * (1 - smooth(0.36, 1, this.swallow)),
          wave = 0.5 * far * (1 - far) * drop;
        x = mix(x, Math.sign(s - 0.5) * span * far ** 0.8 + 0.7 * wave * Math.sin(13 * far - 11 * t), drop);
        y = mix(y, mix(mouth, this.high, far ** 1.5) + wave * Math.sin(17 * far + 9 * t), drop);
        left = mix(1, smooth(0, 0.07, far), drop);
      }
      const k = 4 * i;
      data[k] = x + 0.45 * shaky * crackle(13 * s + 40, 9 * t, 300);
      data[k + 1] = y + shaky * crackle(11 * s + 1.4 * t, 8 * t, 0);
      data[k + 2] = 0.5 * shaky * crackle(9 * s, 5 * t, 200);
      // When the wire breaks the light runs back into the coils.
      const alive = smooth(0, 0.12, Math.abs(s - 0.5) * 2 - this.gap * 1.15 + 0.1);
      data[k + 3] = this.power * mix(1, this.faint[i], e) * left * (this.gap > 0 ? alive : 1);
    }
  }
}
