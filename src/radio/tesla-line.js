import { TAU, clamp, mix, smooth } from '../random.js';
import { curve, even } from './curve.js';

// One wire of lightning between two coils. Whatever it draws, it stays that one
// wire: it comes in from the left, goes round the picture and leaves on the right.
export const N = 400;
// Where the great cat has its mouth, seen on the plane of the wire.
const mouth = -2.35;

// Points of a picture on the wire, which runs along y = 0. A point given twice in
// a row is a sharp corner. `eye` is a spark of its own.
const pictures = {
  // The wire itself is the tail.
  mouse: {
    eye: [0.6, 0.53],
    line: [
      -1.15, 0, -0.98, 0.07, -0.84, 0.24, -0.7, 0.2, -0.57, 0.1, -0.44, 0.24, -0.35, 0.5, -0.12, 0.7, 0.14,
      0.71, 0.29, 0.66, 0.22, 0.86, 0.35, 1.0, 0.5, 0.9, 0.48, 0.7, 0.66, 0.62, 0.8, 0.48, 0.92, 0.36, 0.8,
      0.28, 0.6, 0.27, 0.5, 0.2, 0.56, 0.05, 0.68, 0.02, 0.46, 0.02, 0.38, 0.17, 0.12, 0.13, 0, 0.12, -0.02,
      0.03, 0.12, 0.01, -0.2, 0.01, -0.3, 0.14, -0.14, 0.33, 0.02, 0.2, 0.06, -0.02, 0.4, -0.03, 1.15, 0,
    ],
  },
  fish: {
    eye: [-0.62, 0.8],
    line: [
      -1.15, 0, -1.08, 0.2, -1.02, 0.5, -0.92, 0.66, -0.92, 0.66, -0.7, 0.4, -0.35, 0.24, 0.02, 0.24, 0.34,
      0.4, 0.58, 0.6, 0.78, 0.42, 0.98, 0.26, 0.98, 0.26, 0.86, 0.48, 0.84, 0.68, 0.9, 0.9, 1.02, 1.12, 1.02,
      1.12, 0.76, 0.96, 0.58, 0.76, 0.3, 0.98, 0.26, 1.22, 0.02, 1.36, -0.24, 1.32, -0.2, 1.12, -0.5, 1.06,
      -0.76, 0.9, -0.92, 0.7, -0.92, 0.7, -0.74, 0.62, -0.5, 0.6, -0.2, 0.7, 0.1, 0.62, 0.1, 0.62, -0.14,
      0.52, -0.02, 0.38, -0.02, 0.38, -0.32, 0.42, -0.42, 0.2, -0.3, 0.04, -0.1, 0, 0.5, 0, 1.15, 0,
    ],
  },
  bird: {
    eye: [0.52, 1.0],
    line: [
      -1.15, 0, -0.95, 0.12, -0.8, 0.34, -1.0, 0.48, -1.0, 0.48, -0.72, 0.52, -1.04, 0.68, -1.04, 0.68, -0.6,
      0.68, -0.3, 0.78, -0.6, 1.04, -0.82, 1.42, -0.82, 1.42, -0.52, 1.32, -0.62, 1.62, -0.62, 1.62, -0.3,
      1.42, -0.32, 1.74, -0.32, 1.74, -0.02, 1.42, 0.1, 1.1, 0.12, 0.9, 0.24, 1.0, 0.4, 1.14, 0.58, 1.12, 0.7,
      0.98, 0.96, 0.9, 0.96, 0.9, 0.7, 0.82, 0.62, 0.6, 0.42, 0.42, 0.14, 0.32, -0.2, 0.36, -0.5, 0.52, -0.24,
      0.26, 0.2, 0.08, 0.6, 0.02, 1.15, 0,
    ],
  },
  butterfly: {
    eye: null,
    line: [
      -1.15, 0, -0.6, 0, -0.16, 0.1, 0, 0.32, -0.02, 0.62, -0.28, 0.32, -0.6, 0.22, -0.72, 0.44, -0.5, 0.66,
      -0.06, 0.74, -0.5, 0.82, -0.9, 1.06, -1.0, 1.42, -0.74, 1.56, -0.36, 1.32, -0.05, 0.92, -0.06, 1.12,
      -0.2, 1.42, -0.34, 1.5, -0.34, 1.5, -0.16, 1.4, 0, 1.12, 0.16, 1.4, 0.34, 1.5, 0.34, 1.5, 0.2, 1.42,
      0.06, 1.12, 0.05, 0.92, 0.36, 1.32, 0.74, 1.56, 1.0, 1.42, 0.9, 1.06, 0.5, 0.82, 0.06, 0.74, 0.5, 0.66,
      0.72, 0.44, 0.6, 0.22, 0.28, 0.32, 0.02, 0.62, 0, 0.32, 0.16, 0.1, 0.6, 0, 1.15, 0,
    ],
  },
  // How the cat arrives.
  sitter: {
    eye: null,
    line: [
      -1.15, 0, -0.9, 0.02, -0.66, 0.02, -0.52, 0.16, -0.5, 0.42, -0.36, 0.68, -0.12, 0.86, 0.06, 1.0, 0.05,
      1.16, 0.0, 1.32, 0.04, 1.5, 0.02, 1.72, 0.02, 1.72, 0.16, 1.6, 0.3, 1.6, 0.44, 1.72, 0.44, 1.72, 0.43,
      1.5, 0.46, 1.32, 0.38, 1.14, 0.36, 1.0, 0.42, 0.78, 0.38, 0.5, 0.38, 0.2, 0.4, 0.04, 0.52, 0.02, 0.26,
      0.02, 0.26, 0.24, 0.2, 0.44, 0.12, 0.2, 0.0, 0.04, 0.2, -0.01, 0.7, 0, 1.15, 0,
    ],
  },
};
export const prey = ['mouse', 'fish', 'bird', 'butterfly'];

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
  draw(kind, x, scale, flip = 1) {
    const { span, shape } = this;
    const { line, eye } = pictures[kind];
    const path = curve(line).map(([a, b]) => [
      x + flip * scale * a,
      this.rest(x + flip * scale * a) + scale * b,
    ]);
    if (flip < 0) path.reverse();
    const points = [];
    for (let i = 0; i <= 12; i++) points.push([mix(-span, path[0][0], i / 12), 0]);
    points.push(...path);
    for (let i = 0; i <= 12; i++) points.push([mix(path.at(-1)[0], span, i / 12), 0]);
    for (const [i, p] of points.entries()) if (i <= 12 || i >= points.length - 13) p[1] = this.rest(p[0]);
    even(points, N, shape);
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
      const shaky = this.rough * mix(1, 0.2, Math.max(e, b)) * (1 - 0.7 * near) * ends * (1 + 0.8 * hit);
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
      data[k + 3] = this.power * left * (this.gap > 0 ? alive : 1);
    }
  }
}
