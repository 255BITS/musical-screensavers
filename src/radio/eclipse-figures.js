import { TAU, clamp, mix, smooth } from '../random.js';
import { curve, even } from './curve.js';

// The corona is a bundle of threads. Each of these pictures says where every
// thread goes: 24 points of x, y, light and width.
export const THREADS = 2600,
  POINTS = 24;
export const R = 1.54;
const { sin, cos, PI, hypot, atan2, abs, sqrt, max, min } = Math;

// The lids of the great eye at x, upper and lower. The shader has the same.
export const lids = (x) => {
  const u = min(1, abs(x) / 4.5),
    k = 1 - u ** 2.1;
  return [2.12 * k ** 0.85 - 0.05 * x * k - 0.2 * u, -1.92 * k ** 1.1 - 0.05 * x * k - 0.2 * u];
};
export const lidGLSL = /* glsl */ `
  vec2 lids(float x){
    float u=min(1.,abs(x)/4.5),k=max(1e-4,1.-pow(u,2.1));
    return vec2(2.12*pow(k,.85),-1.92*pow(k,1.1))-.05*x*k-.2*u;
  }
`;

class Strands {
  constructor(rng) {
    this.rng = rng;
    this.list = [];
  }
  // Points [x, y, light], drawn as one thread.
  add(points, wide = 1, part = 0) {
    this.list.push({ points, wide, part });
  }
  // Follow a formula from 0 to 1.
  run(at, wide, part) {
    this.add(
      Array.from({ length: POINTS }, (_, i) => at(i / (POINTS - 1))),
      wide,
      part,
    );
  }
  // Through a few points; light is one number or a function of the way along.
  line(points, light, wide, part) {
    const way = even(curve(points, 8), POINTS);
    this.add(
      Array.from({ length: POINTS }, (_, i) => [
        way[2 * i],
        way[2 * i + 1],
        typeof light === 'function' ? light(i / (POINTS - 1)) : light,
      ]),
      wide,
      part,
    );
  }
  // In order around the sun, so that a loop becomes what is nearest to it.
  *pack() {
    const { list } = this;
    const from = list.length;
    for (let i = 0; list.length < THREADS; i++) {
      const s = list[(i * 7) % from];
      list.push({ ...s, points: s.points.map(([x, y]) => [x, y, 0]) });
    }
    const angle = (s) => {
      const [x, y] = s.points[POINTS >> 1];
      return (atan2(y, x) + TAU) % TAU;
    };
    list.length = THREADS;
    for (const s of list) s.angle = angle(s);
    list.sort((a, b) => a.angle - b.angle);
    yield;
    const data = new Float32Array(THREADS * POINTS * 4);
    list.forEach(({ points, wide, part }, i) =>
      points.forEach(([x, y, light], j) => {
        data.set([x, y, light, wide + 10 * part], 4 * (i * POINTS + j));
      }),
    );
    return data;
  }
}

// 1: the disc is a pupil.
export function* eye(rng) {
  const s = new Strands(rng);
  for (let i = 0; i < 1250; i++) {
    // The fibers of the iris, tied together in a ragged ring.
    const a = (TAU * (i + 0.6 * rng())) / 1250,
      inner = rng() < 0.45;
    const r0 = inner ? 1.57 : 1.86 + 0.1 * sin(9 * a) + 0.12 * rng(),
      r1 = inner ? 1.95 + 0.1 * sin(9 * a) + 0.1 * rng() : 2.5 + 0.13 * rng();
    const bend = 0.05 * (rng() - 0.5),
      wave = rng() * TAU,
      glow = 0.45 + 0.75 * rng() ** 2;
    s.run(
      (t) => {
        const r = mix(r0, r1, t),
          q = a + bend * sin(PI * t) + 0.012 * sin(9 * t + wave);
        const light = glow * (inner ? 0.75 + 0.5 * t : 1.15 - 0.75 * t * t) * smooth(0, 0.08, t);
        return [r * cos(q), r * sin(q), light];
      },
      0.8 + 0.6 * rng(),
    );
  }
  yield;
  for (let i = 0; i < 90; i++) {
    const a = (TAU * i) / 90;
    s.run((t) => {
      const q = a + (t - 0.5) * 0.35,
        r = 2.58 + 0.06 * rng();
      return [r * cos(q), r * sin(q), 0.3];
    }, 0.8);
  }
  // Fine veins in the white, from both corners.
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1,
      y = (rng() - 0.5) * 1.4,
      wave = rng() * 9;
    s.run(
      (t) => [side * mix(4.2, 2.75, t), -0.2 + y * t + 0.05 * sin(8 * t + wave), 0.4 * sin(PI * t) * (1 - t)],
      0.6,
    );
  }
  // Both lids: a bright edge, the crease and the skin around it in long lines.
  for (let i = 0; i < 620; i++) {
    const up = i % 3 ? 1 : 0,
      row = (i / 620) ** 1.5,
      far = i < 60 ? 0.02 * rng() : 0.06 + 2.2 * row;
    const from = mix(-4.75 - far * 0.5, 2.5, rng() * (i < 60 ? 0.03 : 0.85)),
      long = i < 60 ? 9.3 : 1.2 + 2.6 * rng();
    const crease = up && abs(far - 0.42) < 0.06 ? 0.9 : 0;
    s.run(
      (t) => {
        const x = min(4.75 + far * 0.5, from + long * t),
          k = 4.5 + far * 0.7,
          q = lids((x * 4.5) / k);
        const y = up
          ? q[0] + far * (0.55 + 0.45 * (1 - (x / k) ** 2))
          : q[1] - far * 0.75 * (0.5 + 0.5 * (1 - (x / k) ** 2));
        const light = i < 60 ? 1.1 : crease + 0.42 * Math.exp(-1.1 * far) * (0.5 + 0.8 * rng() * 0.3);
        return [x, y, light * sin(PI * clamp(t * 0.98 + 0.01)) ** 0.5];
      },
      i < 60 ? 1.5 : 0.9,
      up ? 1 : 2,
    );
  }
  yield;
  for (let i = 0; i < 330; i++) {
    const up = i < 220 ? 1 : 0,
      n = up ? 220 : 110,
      u = ((up ? i : i - 220) + rng() * 0.7) / n;
    const x = mix(-3.9, 4.35, u),
      y = lids(x)[up ? 0 : 1];
    const lean = (x + 0.4) / 4.6 + 0.12 * (rng() - 0.5),
      long = (up ? 0.95 : 0.42) * (0.55 + 0.45 * rng()) * (0.6 + 0.55 * u);
    s.run(
      (t) => {
        const way = up ? 1 : -1;
        return [
          x + long * (0.95 * lean * t + 0.35 * lean * t * t),
          y + way * long * (0.25 * t + 0.75 * t * t),
          1.0 * (1 - t) ** 0.5 + 0.1,
        ];
      },
      1.3,
      up ? 3 : 2,
    );
  }
  yield;
  return yield* s.pack();
}

// Shading for the head of a lion, one half of it, in units of the scene.
function* portrait() {
  const size = 384,
    reach = 2.4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#000';
  c.fillRect(0, 0, size, size);
  const soft = (x, y, rx, ry, turn, light, core = 0.35) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, core, 0, 0, 1);
    const ink = light < 0 ? '0,0,0' : '255,255,255';
    g.addColorStop(0, `rgba(${ink},${abs(light)})`);
    g.addColorStop(1, `rgba(${ink},0)`);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  for (const side of [1, -1]) {
    c.setTransform((side * size) / (2 * reach), 0, 0, -size / (2 * reach), size / 2, size / 2);
    soft(0, 0.1, 1.45, 1.75, 0, 0.2, 0.5);
    // Forehead, cheek, the two planes of the long nose, brow.
    soft(0.42, 1.05, 0.62, 0.72, 0.2, 0.42, 0.2);
    soft(0.98, 0.0, 0.52, 0.85, -0.12, 0.44, 0.1);
    soft(0.62, 0.7, 0.42, 0.17, 0.42, 0.55, 0.2);
    soft(0.3, 0.12, 0.16, 0.72, -0.05, 0.75, 0.3);
    soft(0, 0.2, 0.16, 0.7, 0, 0.35, 0.2);
    soft(0.7, 0.03, 0.42, 0.17, 0.3, 0.7, 0.2);
    soft(0.95, -0.55, 0.42, 0.5, 0.2, 0.35, 0.1);
    // Muzzle and chin.
    soft(0.4, -0.72, 0.46, 0.36, -0.15, 1, 0.45);
    soft(0.12, -1.38, 0.42, 0.26, 0, 0.9, 0.35);
    // The dark places.
    soft(0.27, 0.42, 0.13, 0.3, 0.25, -0.8, 0.2);
    soft(0.52, 0.32, 0.34, 0.17, 0.32, -1, 0.75);
    soft(0.36, -0.12, 0.07, 0.42, -0.25, -0.85, 0.3);
    soft(0, 0.95, 0.09, 0.45, 0, -0.55, 0.2);
    soft(0, -0.4, 0.3, 0.13, 0, -1, 0.7);
    soft(0.02, -0.75, 0.035, 0.22, 0, -1, 0.6);
    soft(0.4, -1.1, 0.42, 0.075, -0.2, -1, 0.6);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) soft(0.3 + 0.13 * i, -0.62 - 0.1 * j - 0.02 * i, 0.03, 0.025, 0, -0.9, 0.4);
  }
  yield;
  const data = c.getImageData(0, 0, size, size).data;
  return (x, y) => {
    const i = Math.round((x / reach / 2 + 0.5) * size),
      j = Math.round((0.5 - y / reach / 2) * size);
    return i < 0 || j < 0 || i >= size || j >= size ? 0 : data[4 * (j * size + i)] / 255;
  };
}

// 2: the disc is the face of a lion, and the corona its mane.
export function* lion(rng) {
  const s = new Strands(rng);
  const lit = yield* portrait();
  // Which way the hair lies: up the nose, out over the cheeks, down the chin.
  const flow = (x, y) => {
    const nose = Math.exp(-((x / 0.32) ** 2)) * smooth(-0.35, -0.1, y);
    const vx = x * (1 - nose) * 1.2,
      vy = y + 0.45 + nose * 1.5 - 0.35 * abs(x) * smooth(0.6, -0.6, y);
    const l = hypot(vx, vy) + 1e-3;
    return [vx / l, vy / l];
  };
  let n = 0;
  for (let i = 0; i < 40000 && n < 1400; i++) {
    let x = (rng() - 0.5) * 2.9,
      y = -1.7 + 3.4 * rng();
    if (lit(x, y) + 0.12 < rng() * 0.8 || hypot(x / 1.45, (y - 0.05) / 1.68) > 1) continue;
    const long = 0.2 + 0.16 * rng() + 0.12 * abs(x),
      sway = (rng() - 0.5) * 0.5;
    const points = [];
    for (let j = 0; j < POINTS; j++) {
      points.push([x, y, (0.07 + 1.1 * lit(x, y) ** 1.1) * sin(PI * clamp((j + 0.6) / POINTS)) ** 0.8]);
      const [u, v] = flow(x, y);
      x += ((u - v * sway) * long) / POINTS;
      y += ((v + u * sway) * long) / POINTS;
    }
    // No hair grows across the mouth.
    if (points.some(([u, v]) => abs(u) < 0.62 && v < -0.97 && v > -1.14)) continue;
    s.add(points, 1.05);
    n++;
    if (n % 300 === 0) yield;
  }
  for (const side of [1, -1]) {
    const both = (points, light, wide = 1.1, times = 3, part = 3) => {
      for (let k = 0; k < times; k++)
        s.line(
          points.map((v, i) => (i % 2 ? v + 0.012 * (k - 1) : side * v)),
          light,
          wide,
          part,
        );
    };
    // The eye: a heavy upper lid, a lower one, the round iris.
    both([0.3, 0.2, 0.4, 0.33, 0.56, 0.42, 0.72, 0.42, 0.83, 0.38], 1.25, 1.5);
    both([0.3, 0.2, 0.42, 0.22, 0.58, 0.24, 0.72, 0.31, 0.83, 0.38], 0.9, 1.1, 2);
    for (let i = 0; i < 26; i++) {
      const a = (TAU * i) / 26;
      s.run(
        (t) => [
          side * 0.57 + (0.034 + 0.066 * t) * cos(a),
          0.322 + (0.034 + 0.066 * t) * sin(a),
          a > 0.6 && a < 2.5 ? 0.6 : 1.7,
        ],
        1.3,
        3,
      );
    }
    // Nose and mouth.
    for (let i = 0; i < 14; i++) {
      const y = -0.29 - 0.018 * i,
        x = 0.27 * sqrt(1 - i / 15);
      s.line([side * 0.01, y - 0.01, side * x * 0.5, y + 0.012, side * x, y], (t) => 0.32 + 0.3 * t, 1.2, 5);
    }
    both([0.31, -0.32, 0.27, -0.41, 0.17, -0.42], 0.8, 0.9, 1, 5);
    s.line([0, -0.56, 0, -0.68, 0, -0.84], 0.6, 1, 5);
    const lip = [0, -0.84, 0.07, -0.95, 0.2, -1.03, 0.42, -1.06, 0.62, -1.04];
    const mouth = (points, light, wide, part) => {
      s.line(
        points.map((v, i) => (i % 2 ? v : side * v)),
        light,
        wide,
        part,
      );
    };
    for (let k = 0; k < 3; k++) {
      mouth(
        lip.map((v, i) => v + (i % 2 ? 0.012 * k : 0)),
        0.85,
        1.1,
        8,
      );
      mouth(
        [0, -1.1, 0.16, -1.1, 0.34, -1.07, 0.52, -1.07, 0.62, -1.05].map(
          (v, i) => v - (i % 2 ? 0.012 * k : 0),
        ),
        0.6,
        1.1,
        9,
      );
    }
    // Teeth, upper and lower; the long ones first.
    for (const [x, l, w] of [
      [0.28, 0.27, 0.05],
      [0.17, 0.09, 0.03],
      [0.1, 0.08, 0.03],
      [0.035, 0.08, 0.03],
    ])
      for (let k = -2; k <= 2; k++) {
        mouth([x + 0.4 * w * k, -0.99, x + 0.3 * w * k, -0.99 - l * 0.6, x - 0.01, -0.99 - l], 1.3, 0.9, 7);
        mouth(
          [x + 0.4 * w * k - 0.03, -1.1, x + 0.3 * w * k - 0.03, -1.1 + l * 0.5, x - 0.03, -1.1 + l * 0.8],
          1.2,
          0.9,
          6,
        );
      }
    for (let i = 0; i < 13; i++) {
      const y = -0.62 - 0.1 * (i % 3),
        x = 0.34 + 0.035 * i;
      s.line(
        [
          side * x,
          y,
          side * (x + 0.55),
          y - 0.02 + 0.04 * (6 - i) * 0.5,
          side * (x + 1.0 + 0.25 * rng()),
          y - 0.22 + 0.05 * (6 - i),
        ],
        (t) => 0.95 * (1 - t) ** 0.6,
        0.9,
      );
    }
    // Round ears in the mane.
    for (let i = 0; i < 44; i++) {
      const a = -0.5 + 2.9 * (i / 44),
        x = 1.16 + 0.34 * cos(a),
        y = 1.3 + 0.36 * sin(a);
      s.line(
        [
          side * (1.1 + 0.2 * cos(a)),
          1.22 + 0.2 * sin(a),
          side * x,
          y,
          side * (x + 0.1 * cos(a + 0.4)),
          y + 0.12 * sin(a + 0.4),
        ],
        (t) => 0.75 * sin(PI * t),
        1.1,
      );
    }
  }
  yield;
  const mane = THREADS - s.list.length;
  for (let i = 0; i < mane; i++) {
    const a = TAU * ((i * 0.61803) % 1),
      row = rng(),
      wide = abs(cos(a));
    const x0 = (1.24 + 0.8 * row) * cos(a),
      y0 = (1.52 + 0.55 * row) * sin(a) - 0.05;
    // Hair hangs. It parts above the brow and meets under the chin.
    const long = (0.8 + 0.75 * rng()) * (1 + 1.05 * wide),
      lock = Math.round(a * 11) / 11,
      wave = 3 * lock * 7 + rng();
    const glow = 0.3 + 0.75 * rng() ** 2;
    s.run(
      (t) => {
        const out = long * t,
          swing = 0.16 * t * sin(4.4 * t + wave) + 0.5 * (lock - a) * t;
        const fall = 0.42 * long * t * t * (0.4 + wide);
        return [
          x0 + out * cos(a) - swing * sin(a),
          y0 + out * sin(a) * 0.9 + swing * cos(a) - fall + 0.35 * wide * out,
          glow * smooth(0, 0.15, t) * (1.15 - 0.9 * t),
        ];
      },
      1.1 + 0.7 * rng(),
      4,
    );
  }
  yield;
  return yield* s.pack();
}

// 3: wings, feather by feather, with the sun for a body.
export function* phoenix(rng) {
  const s = new Strands(rng);
  const feather = (root, angle, long, wide, barbs, bend, glow, part) => {
    const spine = (t) => {
      const a = angle + bend * t;
      return [root[0] + long * t * cos(a), root[1] + long * t * sin(a), a];
    };
    s.run((t) => [...spine(t).slice(0, 2), glow * 1.25 * (1 - 0.4 * t)], 1.5, part);
    for (let i = 0; i < barbs; i++) {
      const side = i % 2 ? 1 : -1,
        t0 = 0.1 + (0.88 * (i + 0.6 * rng())) / barbs;
      const [x, y, a] = spine(t0);
      // Barbs leave the shaft at a slant and close up into a smooth edge.
      const w = wide * sqrt(max(0.02, sin(PI * min(1, 0.12 + 0.86 * t0)))) * (side > 0 ? 1 : 0.62),
        slant = 0.34;
      s.run(
        (t) => {
          const q = a + side * slant * (1 - 0.55 * t),
            l = min((w / sin(slant)) * 1.5, long * (1 - t0) * 1.08 + 0.05) * t;
          return [
            x + l * cos(q),
            y + l * sin(q),
            glow * (0.32 + 0.6 * t * t) * (0.75 + 0.5 * (i % 4 === 0)) * (1 - t ** 8),
          ];
        },
        1.7,
        part,
      );
    }
  };
  for (const side of [1, -1]) {
    const mirror = (from) => {
      for (const strand of s.list.slice(from))
        if (side < 0) strand.points = strand.points.map(([x, y, l]) => [-x, y, l]);
    };
    const from = s.list.length;
    const arm = (t) =>
      t < 0.5
        ? [mix(1.38, 2.35, t * 2), mix(0.3, 1.45, smooth(0, 1, t * 2))]
        : [mix(2.35, 3.55, t * 2 - 1), mix(1.45, 1.75, t * 2 - 1)];
    for (let i = 0; i < 20; i++) {
      const t = i / 19,
        tip = smooth(0.45, 1, t);
      feather(
        arm(t),
        mix(-1.5, 0.42, t ** 1.7),
        mix(1.2, 2.5, sin(PI * (0.1 + 0.62 * t))) - 0.2 * tip * t,
        0.21 - 0.04 * tip,
        24,
        0.22,
        0.75,
        5,
      );
    }
    yield;
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      feather(arm(t), mix(-1.35, 0.35, t ** 1.6), 1.2 + 0.2 * sin(PI * t), 0.19, 16, 0.2, 0.95, 5);
    }
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      feather(arm(t), mix(-1.1, 0.4, t ** 1.4), 0.6, 0.15, 10, 0.2, 1.15, 5);
    }
    mirror(from);
    yield;
  }
  // The tail streams down behind the sun.
  for (let i = 0; i < 7; i++) {
    const k = i - 3;
    feather(
      [0.34 * k, -1.42 + 0.03 * k * k],
      -PI / 2 + 0.17 * k,
      1.5 - 0.09 * k * k,
      0.13,
      26,
      0.1 * k,
      0.8,
      6,
    );
    for (let j = 0; j < 9; j++) {
      const a = -PI / 2 + 0.27 * k,
        l = 1.37 - 0.09 * k * k,
        x = 0.34 * k + l * cos(a),
        y = -1.42 + 0.03 * k * k + l * sin(a);
      s.run(
        (t) => [x + 0.017 * j * cos(TAU * t), y + 0.026 * j * sin(TAU * t), j < 3 || j > 6 ? 1.2 : 0.2],
        1.2,
        6,
      );
    }
  }
  // Neck and head look to one side; the crest stands up in the wind.
  for (let i = 0; i < 90; i++) {
    const u = i / 89 - 0.5,
      cut = 0.06 + rng() * 0.44;
    s.run(
      (t0) => {
        const t = cut + t0 * 0.5,
          y = 1.42 + 1.02 * t,
          w = mix(0.62, 0.17, smooth(0, 0.8, t));
        return [
          0.13 * sin(PI * t * 1.3) + w * u * 2,
          y - 0.22 * u * u * 4 * (1 - t),
          (0.4 + 0.7 * abs(u) * 2) * sin(PI * clamp(t0 + 0.05)) ** 0.5,
        ];
      },
      1.1,
      7,
    );
  }
  const face = (points, light, wide = 1.4) => {
    for (let k = 0; k < 2; k++)
      s.line(
        points.map((v, i) => v + (i % 2 ? 0.01 * k : 0)),
        light,
        wide,
        7,
      );
  };
  face([-0.15, 2.32, -0.13, 2.5, -0.02, 2.62, 0.13, 2.62, 0.25, 2.54, 0.3, 2.47], 1.2);
  face([0.25, 2.54, 0.42, 2.52, 0.56, 2.42, 0.6, 2.31, 0.6, 2.31, 0.48, 2.38, 0.3, 2.4], 1.4);
  face([0.3, 2.4, 0.22, 2.32, 0.1, 2.27], 1.1);
  for (let j = 0; j < 5; j++)
    s.run((t) => [0.12 + 0.01 * j * cos(TAU * t), 2.49 + 0.01 * j * sin(TAU * t), 1.8], 1.4, 7);
  for (let i = 0; i < 7; i++) {
    const a = 1.75 + 0.17 * i,
      l = 0.72 - 0.05 * abs(i - 2);
    s.line(
      [
        -0.02 - 0.02 * i,
        2.58 - 0.025 * i,
        -0.05 + 0.55 * l * cos(a),
        2.58 + 0.55 * l * sin(a),
        -0.12 + l * cos(a + 0.35),
        2.5 + l * sin(a + 0.35),
      ],
      (t) => 0.6 + 0.8 * t,
      1.5,
      7,
    );
  }
  yield;
  return yield* s.pack();
}

// The outline of a raven from behind, as a radius for each angle of the disc.
export function raven(steps) {
  const half = [
    0, 1.28, 0.035, 1.18, 0.085, 1.06, 0.17, 0.98, 0.21, 0.85, 0.2, 0.7, 0.3, 0.5, 0.4, 0.28, 0.4, 0, 0.33,
    -0.35, 0.22, -0.68, 0.24, -0.95, 0.38, -1.5, 0.38, -1.5, 0.3, -1.6, 0.25, -1.57, 0.2, -1.68, 0.13, -1.66,
    0.08, -1.74, 0, -1.72,
  ];
  const line = curve(half, 10);
  const list = [];
  for (let i = 0; i <= steps; i++) {
    const a = (TAU * i) / steps,
      want = a <= PI ? a : TAU - a;
    let best = line[0],
      off = 9;
    for (const q of line) {
      const d = abs(atan2(q[0], q[1]) - want);
      if (d < off) [best, off] = [q, d];
    }
    const r = hypot(...best);
    list.push([r * sin(a), r * cos(a)]);
  }
  return list;
}
