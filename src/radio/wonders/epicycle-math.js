import { TAU, clamp, mix, smooth, wrap } from '../../random.js';
import { horseAct } from './epicycle-horse.js';
import { lines } from './epicycle-lines.js';

// The honest part of the drawing machine. A picture is one closed line of 1024
// points in the complex plane. Its Fourier transform is a list of circles, each
// with a radius, a starting angle and a whole number of turns a lap. Laid end to
// end, longest first, they are the arms of the machine, and their tip draws the
// picture again.
export const POINTS = 1024;
export const CIRCLES = 240;

const cosines = Float64Array.from({ length: POINTS / 2 }, (_, i) => Math.cos((TAU * i) / POINTS));
const sines = Float64Array.from({ length: POINTS / 2 }, (_, i) => Math.sin((TAU * i) / POINTS));
// In place. way = -1 takes a line apart into circles, 1 draws it again.
export function transform(re, im, way) {
  for (let i = 1, j = 0; i < POINTS; i++) {
    let bit = POINTS >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= POINTS; size *= 2) {
    const half = size / 2,
      step = POINTS / size;
    for (let from = 0; from < POINTS; from += size)
      for (let k = 0; k < half; k++) {
        const c = cosines[k * step],
          s = way * sines[k * step];
        const a = from + k,
          b = a + half;
        const x = re[b] * c - im[b] * s,
          y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
  }
  if (way < 0)
    for (let i = 0; i < POINTS; i++) {
      re[i] /= POINTS;
      im[i] /= POINTS;
    }
}

// How each picture comes alive. bend(limb, joints) turns a limb about four of its
// joints, move() shifts the whole picture. p is the phase of the movement, which
// steps with the beat; t runs evenly.
const { sin, cos, max, PI } = Math;
const sway = (size, p, lag = 0.8) => [0, 1, 2, 3].map((i) => size * sin(p - lag * i));
const acts = {
  horse: {
    bend(i, p, t) {
      if (i < 5) return sway(0.16, 2 * p + 0.5 * i, 0.9);
      if (i < 7) return sway(0.15, p + i, 1);
      const [lag, rest, knee, fold] = [
        [0, -0.36, 0, -0.75],
        [0.7, 0.16, 0.45, -0.75],
        [2.7, 0.3, 0, 0.7],
        [3.3, 0.05, 0.1, 0.65],
      ][i - 7];
      // Folded while it swings forward.
      const lift = max(0, -sin(p + lag));
      return [rest + 0.46 * cos(p + lag), 0, knee + fold * lift, 0.5 * fold * lift];
    },
    move: (x, y, p) => [x + 0.03 * sin(p), y + 0.055 * sin(p + 1) + x * 0.07 * cos(p + 0.6)],
  },
  clef: {
    move(x, y, p) {
      const lean = 0.11 * sin(p) * (y + 0.9);
      return [x + lean + 0.05 * sin(2.4 * y + 2 * p), y * (1 + 0.035 * cos(2 * p))];
    },
  },
  lady: {
    bend: (i, p) => (i < 3 ? sway(0.17, p + 1.3 * i, 0.9) : sway(0.2, 1.4 * p, 0.7)),
    move(x, y, p) {
      const a = 0.05 * sin(0.5 * p) * smooth(-0.75, -0.1, y);
      const [u, v] = [x * cos(a) - (y + 0.5) * sin(a), (y + 0.5) * cos(a) + x * sin(a) - 0.5];
      // She sings: the jaw drops a little on every other step.
      const jaw = smooth(-0.02, 0.1, u - 0.2) * smooth(-0.15, -0.24, v) * smooth(-0.62, -0.46, v);
      return [u - 0.02 * jaw, v - 0.035 * jaw * (1 - cos(p))];
    },
  },
  cat: {
    bend: (i, p) =>
      i === 2 ? sway(0.24, p, 0.9) : i === 0 ? [0, 0.13 * max(0, sin(2 * p)) ** 6, 0, 0] : null,
    move(x, y, p) {
      const up = smooth(0.05, 0.4, y),
        a = 0.09 * sin(0.5 * p) * up;
      return [x * cos(a) - (y - 0.1) * sin(a), 0.1 + (y - 0.1) * cos(a) + x * sin(a) + 0.02 * up * sin(p)];
    },
  },
  galleon: {
    move(x, y, p, t) {
      const a = 0.075 * sin(p * 0.5);
      if (y < -0.72) return [x + 0.05 * sin(p), y + 0.035 * sin(p + 5 * x)];
      const full = smooth(-0.1, 0.2, y) * 0.02 * sin(p + 6 * y + 2 * x);
      return [x * cos(a) - y * sin(a) + full, y * cos(a) + x * sin(a) + 0.035 * cos(p * 0.5)];
    },
  },
  butterfly: {
    move(x, y, p) {
      const shut = 0.5 - 0.5 * cos(p),
        far = Math.abs(x);
      const k = 1 - 0.62 * shut * smooth(0.02, 0.3, far);
      return [x * k, y + 0.16 * shut * far + 0.05 * sin(p)];
    },
  },
  swan: {
    bend: (i, p) =>
      i === 0
        ? sway(0.11, p, 0.7)
        : [0.13 * sin(p - 0.22 * i) - 0.04 * i * (0.5 - 0.5 * cos(p)), 0, 0.09 * sin(p - 0.3 * i - 0.8), 0],
    move: (x, y, p) => [x, y < -0.86 ? y + 0.03 * sin(p + 5 * x) : y + 0.025 * sin(p) + 0.03 * x * cos(p)],
  },
  elephant: {
    bend(i, p) {
      if (i === 0) return sway(0.26, p, 0.8);
      if (i === 1) return sway(0.25, p, 0.6);
      const lag = [0, PI, PI * 1.1, PI * 0.1][i - 2];
      return [0.2 * sin(p + lag), 0, (i % 2 ? -0.3 : 0.25) * max(0, cos(p + lag)), 0];
    },
    move: (x, y, p) => [x + 0.02 * sin(p), y + 0.022 * sin(2 * p) + 0.02 * x * cos(p)],
  },
};
export const pictures = Object.keys(acts);

export class Picture {
  // A stride of the gait network moves the horse; without one (the paper
  // version) it has the drawn gallop above.
  constructor(name, size, stride) {
    const { ink, limbs } = lines[name];
    const bytes = Uint8Array.from(atob(ink), (c) => c.charCodeAt(0));
    const xy = new Int16Array(bytes.buffer, 0, 2 * POINTS);
    this.name = name;
    this.act = acts[name];
    this.x = Float32Array.from({ length: POINTS }, (_, i) => xy[2 * i] / 12000);
    this.y = Float32Array.from({ length: POINTS }, (_, i) => xy[2 * i + 1] / 12000);
    this.limb = Uint8Array.from({ length: POINTS }, (_, i) => bytes[4 * POINTS + 2 * i]);
    this.along = Float32Array.from({ length: POINTS }, (_, i) => bytes[4 * POINTS + 2 * i + 1] / 255);
    this.limbs = limbs;
    this.size = size;
    if (name === 'horse' && stride) this.act = horseAct(stride, limbs, this.tips());
    this.re = new Float64Array(POINTS);
    this.im = new Float64Array(POINTS);
    this.pose(0, 0, 0);
    // The arms keep their order while the picture moves.
    const long = (k) => Math.hypot(this.re[k], this.im[k]);
    this.order = Array.from({ length: POINTS - 1 }, (_, i) => i + 1)
      .sort((a, b) => long(b) - long(a))
      .slice(0, CIRCLES);
  }
  // The far end of each limb.
  tips() {
    return this.limbs.map((_, l) => {
      let far = 0;
      for (let i = 0; i < POINTS; i++)
        if (this.limb[i] === l + 1 && (this.limb[far] !== l + 1 || this.along[i] > this.along[far])) far = i;
      return [this.x[far], this.y[far]];
    });
  }
  // Move the drawing, then take it apart again: the circles breathe with it.
  pose(life, p, t) {
    const { act, re, im, x, y, limb, along, limbs, size } = this;
    const turns = life > 0 && act.bend ? limbs.map((_, i) => act.bend(i, p, t)) : [];
    for (let i = 0; i < POINTS; i++) {
      let u = x[i],
        v = y[i];
      const angles = limb[i] && turns[limb[i] - 1];
      if (angles)
        for (let j = 3; j >= 0; j--) {
          const a = life * angles[j] * smooth(0.25 * j - 0.02, 0.25 * j + 0.16, along[i]);
          if (!a) continue;
          const [cx, cy] = limbs[limb[i] - 1][j];
          const c = cos(a),
            s = sin(a),
            dx = u - cx,
            dy = v - cy;
          u = cx + c * dx - s * dy;
          v = cy + s * dx + c * dy;
        }
      if (life > 0) {
        const [a, b] = act.move(u, v, p, t);
        u = mix(u, a, life);
        v = mix(v, b, life);
      }
      re[i] = u * size;
      im[i] = v * size;
    }
    transform(re, im, -1);
  }
  // Circle i: how often it turns in one lap, and its arm at the start.
  arm(i) {
    const k = this.order[i];
    return [k > POINTS / 2 ? k - POINTS : k, this.re[k], this.im[k]];
  }
}

// The song as a machine: one circle for each of the twelve bands, the n-th turns
// n times as often, and is as long as its band is loud. The height of the tip is
// the wave.
export const VOICES = 12;
export class Tones {
  constructor(size) {
    this.size = size;
    this.past = new Float32Array(256 * VOICES);
    this.head = 0;
    this.near = new Float32Array(VOICES);
    this.level = new Float32Array(VOICES);
  }
  // Kept by the place of the pen and not by the clock, so that what is drawn stays
  // as it was drawn. An arm grows and shrinks gently, or the line would be ragged.
  step(bands, pen) {
    const head = Math.floor(pen * 64) + 1;
    for (let j = 0; j < VOICES; j++) {
      const arm = (this.size * (0.1 + 1.15 * clamp(bands[j]))) / (1 + j) ** 0.72;
      this.near[j] = mix(this.near[j], arm, 0.22);
      this.level[j] = mix(this.level[j], this.near[j], 0.3);
      for (let n = Math.max(this.head + 1, head - 255); n < head; n++)
        this.past[(n & 255) * VOICES + j] = this.level[j];
      this.past[(head & 255) * VOICES + j] = this.level[j];
    }
    this.head = head;
  }
  // The arm of voice j when the pen was there.
  loud(j, pen) {
    const p = clamp(pen * 64, this.head - 254, this.head),
      i = Math.floor(p);
    const at = (n) => this.past[(Math.min(n, this.head) & 255) * VOICES + j];
    return mix(at(i), at(i + 1), p - i);
  }
}
// Kick, voice and hat start apart, so the wave has a shape of its own.
export const start = (j) => 0.9 * j * j;

// Read a closed line between its points.
export function between(list, s) {
  const p = wrap(s, 1) * POINTS,
    i = Math.floor(p) % POINTS;
  return mix(list[i], list[(i + 1) % POINTS], p - Math.floor(p));
}
