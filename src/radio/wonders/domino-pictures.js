import { TAU, clamp, mix, random, smooth } from '../../random.js';
import { finish } from '../../gradual.js';
import { Relief, cloud, noise, pulse, rows, smoothly } from './domino-relief.js';

// The pictures that lie hidden on the faces of the dominoes: black altarpieces
// in enamel, bone and gold leaf. Every face carries its own piece of the
// painting, FINE x FINE points of it, so the stones show brushwork and engraving
// and not one flat color each. All are drawn in units of one domino.
export const COLS = 120;
export const ROWS = 68;
export const FINE = 8;
const { sin, cos, PI, hypot, abs, atan2, sqrt, exp, floor, min, max } = Math;

const ready = (canvas, fine) => {
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.setTransform(fine, 0, 0, fine, 0, 0);
  c.globalAlpha = 1;
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = '#000';
  c.fillRect(0, 0, COLS, ROWS);
  return c;
};
const sheets = {};
export function sheet(fine = FINE) {
  sheets[fine] ??= Object.assign(document.createElement('canvas'), {
    width: COLS * fine,
    height: ROWS * fine,
  });
  return ready(sheets[fine], fine);
}

// A smooth curve through the points.
function trace(c, p, closed = true) {
  const n = p.length,
    at = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  c.beginPath();
  c.moveTo(...p[0]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    c.bezierCurveTo(
      b[0] + (d[0] - a[0]) / 6,
      b[1] + (d[1] - a[1]) / 6,
      d[0] - (e[0] - b[0]) / 6,
      d[1] - (e[1] - b[1]) / 6,
      d[0],
      d[1],
    );
  }
  if (closed) c.closePath();
}
export const blob = (c, paint, p) => {
  trace(c, p);
  c.fillStyle = paint;
  c.fill();
};
export const line = (c, paint, width, p) => {
  trace(c, p, false);
  c.strokeStyle = paint;
  c.lineWidth = width;
  c.stroke();
};
export const oval = (c, paint, x, y, rx, ry = rx, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fillStyle = paint;
  c.fill();
};
export const wash = (c, stops, x0, y0, x1, y1) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
export const glow = (c, stops, x, y, r, from = 0) => {
  const g = c.createRadialGradient(x, y, from, x, y, r);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
// A long pointed mark: a stripe, a leaf, a lock of hair.
export const wedge = (c, paint, p, width) => {
  const left = [],
    right = [];
  p.forEach(([x, y], i) => {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(p.length - 1, i + 1)];
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = 0.5 * width * sin(PI * Math.pow((i + 0.02) / (p.length - 0.96), 0.7));
    left.push([x - ((b[1] - a[1]) / l) * w, y + ((b[0] - a[0]) / l) * w]);
    right.unshift([x + ((b[1] - a[1]) / l) * w, y - ((b[0] - a[0]) / l) * w]);
  });
  blob(c, paint, [...left, ...right]);
};
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const blend = (list, x) => {
  const k = clamp(x) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(k));
  return rgb(...[0, 1, 2].map((j) => mix(list[i][j], list[i + 1][j], k - i)));
};

export const ramp = (list, x) => {
  const k = clamp(x) * (list.length - 1),
    i = min(list.length - 2, floor(k));
  return [0, 1, 2].map((j) => mix(list[i][j], list[i + 1][j], k - i));
};

// A canvas keeps its strokes until someone looks, and then paints them all in
// one long moment. A look at one point has them painted now.
const dry = (c) => c.getImageData(0, 0, 1, 1);
// Short strokes of paint laid along a stream. This is where the scene's own
// networks hold the brush: they bend the stream and load the color.
export function* strokes(c, rng, list, { n, length, width, flow, tone, alpha = 1, inside = () => true }) {
  c.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    if (i % 120 === 119) {
      dry(c);
      yield;
    }
    let x = COLS * rng(),
      y = ROWS * rng();
    if (!inside(x, y)) continue;
    const p = [[x, y]];
    for (let k = 0; k < 4; k++) {
      const [u, v] = flow(x, y);
      const l = hypot(u, v) || 1;
      x += ((u / l) * length) / 4;
      y += ((v / l) * length) / 4;
      p.push([x, y]);
    }
    line(c, blend(list, tone(p[0][0], p[0][1]) + 0.26 * (rng() - 0.5)), width * (0.5 + 0.8 * rng()), p);
  }
  c.globalAlpha = 1;
}
// Smoke: the networks' own swirls, turned a little by where they are.
export const smoke = (brush, up = 0) => (x, y) => {
  const a =
    2.4 * sin(0.047 * x + 1.3 * brush[0]) + 2.1 * cos(0.071 * y + 0.021 * x + 1.3 * brush[1]) + 0.8 * brush[2];
  return [cos(a), sin(a) - up];
};
export const halo = (c, stops, x, y, r) => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = glow(c, stops, x, y, r);
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
};
// A candle flame: a white heart, amber, and a red hem.
export const flame = (c, x, y, s) => {
  halo(c, ['rgba(255,150,50,.42)', 'rgba(190,60,16,.16)', 'rgba(90,10,0,0)'], x, y, 11 * s);
  const drop = (paint, w, h) =>
    blob(c, paint, [
      [x, y - 2.6 * h * s],
      [x + 0.55 * w * s, y - 0.9 * h * s],
      [x + 0.8 * w * s, y + 0.3 * h * s],
      [x, y + 1.2 * h * s],
      [x - 0.8 * w * s, y + 0.3 * h * s],
      [x - 0.45 * w * s, y - 0.9 * h * s],
    ]);
  drop('#c8480f', 1.25, 1.12);
  drop('#ff9d2b', 0.95, 0.9);
  drop('#fff0b4', 0.55, 0.55);
};
// Put a relief into the painting under the lamp.
function* carve(c, r, light) {
  dry(c);
  yield;
  yield* r.press();
  yield;
  const image = c.getImageData(0, 0, r.wide, r.high);
  yield;
  yield* r.light(image, light);
  c.putImageData(image, 0, 0);
  yield;
}
const relief = () => new Relief(COLS, ROWS, FINE);
const bone = [0.66, 0.56, 0.42],
  horn = [0.17, 0.12, 0.11],
  iron = [0.2, 0.18, 0.2],
  gold = [0.78, 0.5, 0.17];
const sides = [-1, 1];

// A death's-head moth from above, its wings open.
function moth(r, x, y, s, turn, tint) {
  const c = cos(turn),
    q = sin(turn);
  const at = (u, v) => [x + s * (u * c - v * q), y + s * (u * q + v * c)];
  for (const m of sides) {
    const wing = (points, color, z) => {
      const [bx, by] = at(m * 1, 0);
      r.plate(
        points.map(([u, v]) => at(m * u, v)),
        color,
        {
          z,
          h: 0.5,
          rim: 0.6 * s,
          shine: 0.1,
          skin: (px, py) => {
            const d = hypot(px - bx, py - by) / s,
              a = atan2(py - by, px - bx);
            const vein = pulse(sin(9 * a), 0.16);
            const band = 0.55 + 0.45 * sin(1.9 * d + 1.4 * sin(5 * a)) + 0.35 * (noise(px * 3, py * 3) - 0.5);
            const eye = pulse(hypot(d - 6.2, 5 * (a - (m > 0 ? -0.35 : PI + 0.35) - turn)), 1);
            return [0.12 * vein, clamp(0.35 + 0.85 * band + 0.3 * vein, 0.18, 1.5) + 1.3 * eye];
          },
        },
      );
    };
    wing(
      [
        [0.6, 1],
        [4.5, 1.8],
        [7.2, 5],
        [6, 7.4],
        [3, 6.6],
        [0.8, 4],
      ],
      [tint[0] * 1.3, tint[1] * 0.85, tint[2] * 0.5],
      13,
    );
    wing(
      [
        [0.4, -1.4],
        [4, -4],
        [9, -6.2],
        [11.6, -5.6],
        [10, -1.6],
        [6.4, 1.6],
        [2, 2],
      ],
      tint,
      13.8,
    );
  }
  r.tube([at(0, -2.4), at(0, 2), at(0, 7)], (u) => s * (1.35 - 0.9 * u * u), [0.34, 0.2, 0.1], {
    z: 14,
    k: 0.3,
    skin: (w) => [0.25 * abs(sin((3 * w) / s)), 0.6 + 0.6 * abs(sin((3 * w) / s))],
  });
  r.dome(...at(0, -0.6), 1.25 * s, 1.5 * s, [0.5, 0.36, 0.2], { z: 14.6, h: 1.3 * s, k: 0.4, shine: 0.05 });
  for (const m of sides) {
    r.pit(...at(0.42 * m, -0.6), 0.3 * s, 0.42 * s, 0.5, { stain: 0.7 });
    r.tube([at(0.4 * m, -2.6), at(1.4 * m, -4.6), at(3.4 * m, -5.4)], 0.22 * s, [0.5, 0.35, 0.2], { z: 14 });
  }
}

// A crowned skull between candles, and moths that come to the light.
function* vanitas(c, rng, brush) {
  c.fillStyle = glow(c, ['#6d160f', '#360a16', '#12060f', '#050308'], 60, 30, 74);
  c.fillRect(0, 0, COLS, ROWS);
  yield* strokes(
    c,
    rng,
    [
      [8, 4, 12],
      [40, 10, 24],
      [96, 22, 20],
      [28, 34, 52],
    ],
    {
      n: 2600,
      length: 13,
      width: 0.7,
      alpha: 0.3,
      flow: smoke(brush, 0.4),
      tone: (x, y) => 0.95 - 0.017 * hypot(x - 60, y - 28) + 0.3 * sin(0.1 * x + 0.13 * y),
    },
  );
  // A halo of beaten gold.
  for (let i = 0; i < 96; i++) {
    const a = (TAU * i) / 96,
      far = i % 2 ? 31 : i % 4 ? 38 : 47;
    line(c, i % 2 ? 'rgba(196,128,42,.5)' : 'rgba(230,166,70,.7)', i % 2 ? 0.28 : 0.5, [
      [60 + 26 * cos(a), 29 + 25 * sin(a)],
      [60 + far * cos(a), 29 + far * 0.92 * sin(a)],
    ]);
  }
  for (const [r, w] of [
    [25.6, 0.9],
    [27.4, 0.3],
    [32, 0.3],
  ]) {
    c.strokeStyle = 'rgba(216,150,58,.8)';
    c.lineWidth = w;
    c.beginPath();
    c.ellipse(60, 29, r, r * 0.95, 0, 0, TAU);
    c.stroke();
  }
  yield;
  const r = relief();
  const worn = (u, v) => {
    const q = cloud(7 * u + 3, 7 * v + brush[0]),
      soot = smooth(0.42, 0.7, cloud(3.1 * u + 17, 3.1 * v + 5));
    // Sutures wander over the bone.
    const seam = pulse(u - 0.3 * sin(5 * v) - 0.08 * sin(31 * v) - 0.34, 0.016) + pulse(v + 0.42 - 0.06 * sin(27 * u) - 0.1 * u, 0.018);
    return [0.7 * (q - 0.5) - 0.5 * seam, (0.52 + 0.7 * q) * (1 - 0.5 * soot) * (1 - 0.6 * min(1, seam))];
  };
  r.dome(60, 25, 19.5, 18.5, bone, { h: 17, skin: worn, p: 0.5 });
  r.dome(60, 44, 11, 11, bone, { z: 1, h: 13, k: 4, skin: worn });
  // The jaw behind the teeth, gone brown.
  r.dome(60, 56, 12.4, 9, [0.34, 0.24, 0.16], { z: 1, h: 9.4, k: 2, skin: worn });
  yield;
  for (const s of sides) {
    const at = (x) => 60 + s * x;
    r.dome(at(12), 42, 6.4, 3.4, bone, { turn: 0.5 * s, z: 4, h: 9.5, k: 4, skin: worn });
    r.tube(
      [
        [at(17.5), 38],
        [at(15.5), 48],
        [at(13), 55.5],
        [at(7), 62],
        [at(0), 64],
      ],
      (u) => 3 + 1.9 * u,
      (u) => ramp([[0.42, 0.33, 0.23], [0.5, 0.4, 0.28], [0.6, 0.5, 0.36]], u),
      { z: (u) => 1 + 7 * u, k: 2.4, skin: (w, v) => worn(w / 9, v) },
    );
    r.pit(at(18.6), 33, 4.6, 8, 5, { stain: 0.45, color: [0.2, 0.12, 0.09] });
  }
  yield;
  // Nothing looks out of these.
  for (const s of sides) {
    const at = (x) => 60 + s * x;
    r.pit(at(8.2), 35.2, 6.2, 5.5, 16, { turn: 0.3 * s, p: 0.45 });
    r.tube(
      [
        [at(1.4), 34],
        [at(5), 30.4],
        [at(11), 28],
        [at(17), 31.4],
      ],
      (u) => 2.7 - 0.9 * u,
      bone,
      { z: (u) => 13 - 6.4 * u, k: 5, skin: (w, v) => worn(w / 8, v) },
    );
    r.pit(at(1.9), 43.6, 1.9, 4, 9, { turn: -0.28 * s });
    r.pit(at(13), 50.5, 2.2, 5.4, 5, { turn: 0.2 * s, stain: 0.8 });
  }
  r.tube(
    [
      [60, 33],
      [60, 41],
    ],
    (u) => 1.9 - 0.7 * u,
    bone,
    { z: 13, k: 1.6 },
  );
  r.pit(60, 54.6, 9.6, 1.5, 9);
  for (let i = -5; i <= 4; i++) {
    const x = 60 + (i + 0.5) * 1.92,
      z = 11.6 - 0.09 * (i + 0.5) ** 2;
    const old = 0.5 + 0.34 * rng(),
      out = 0.7 * (rng() - 0.5);
    r.dome(x, 51.6 + 0.6 * out, 0.98, 3.1, [0.78 * old, 0.62 * old, 0.38 * old], { z, h: 1.7, k: 0.1, shine: 0.6 });
    if (i !== -3 && i !== 2) r.dome(x, 57.4 - 0.5 * out, 0.94, 2.7, [0.7 * old, 0.54 * old, 0.32 * old], { z: z - 1.2, h: 1.6, k: 0.1, shine: 0.6 });
  }
  yield;
  // Cracks.
  const crack = (p) => {
    for (const [x, y] of smoothly(p, 0.12))
      r.pit(x + 0.3 * (rng() - 0.5), y + 0.3 * (rng() - 0.5), 0.2, 0.2, 0.7, { stain: 0.8 });
  };
  crack([
    [70, 17],
    [68, 21],
    [71, 24],
    [69.6, 28],
  ]);
  crack([
    [68, 21],
    [64.6, 23.6],
    [65, 26],
  ]);
  crack([
    [46, 22],
    [49, 25],
    [48, 28],
  ]);
  // The iron crown.
  const bent = (x) => 17.6 - 0.011 * (x - 60) ** 2 * -1 - 2.6;
  for (let i = -4; i <= 4; i++) {
    const x = 60 + 4.5 * i,
      y = bent(x) - 1,
      tall = i % 2 ? 6.4 : 11.5 - 0.35 * i * i;
    r.plate(
      [
        [x - 2.1, y + 1.6],
        [x - 0.9 + 0.22 * i, y - 0.45 * tall],
        [x + 0.5 * i, y - tall],
        [x + 0.9 + 0.22 * i, y - 0.45 * tall],
        [x + 2.1, y + 1.6],
      ],
      i % 2 ? gold : iron,
      { z: 17.4 - 0.3 * i * i, h: 1.4, rim: 1.1, shine: 1, soft: false },
    );
  }
  r.tube(
    Array.from({ length: 9 }, (_, i) => [40.6 + 4.85 * i, bent(40.6 + 4.85 * i) + 0.6]),
    2.1,
    iron,
    {
      z: (u) => 17 - 9 * (2 * u - 1) ** 2,
      k: 0.2,
      round: 0.7,
      shine: 1,
      skin: (w, v) => [0.35 * pulse(abs(v) - 0.7, 0.16) + 0.2 * abs(sin(2.2 * w)) * (abs(v) < 0.5), 0.8 + 0.5 * noise(3 * w, 5 * v)],
    },
  );
  for (let i = -2; i <= 2; i++)
    r.dome(60 + 7.4 * i, bent(60 + 7.4 * i) + 0.6, 1.35, 1.35, i % 2 ? [0.1, 0.3, 0.26] : [0.62, 0.03, 0.05], {
      z: 18.6 - 1.6 * i * i,
      h: 1.5,
      k: 0,
      shine: 2,
    });
  yield;
  const lights = [
    [9, 38, 3.4],
    [19, 49, 2.8],
    [103, 44, 3.1],
    [112, 34, 3.3],
  ];
  for (const [x, y, w] of lights) {
    r.tube(
      [
        [x, y],
        [x, 73],
      ],
      w,
      [0.62, 0.48, 0.3],
      { k: 0.4, z: 2, skin: (a, v) => [0.25 * noise(2 * a, 4 * v), 0.72 + 0.4 * exp(-0.12 * a)] },
    );
    r.dome(x, y + 0.3, w, 1.1, [0.8, 0.56, 0.28], { z: 4, h: 1.4, k: 0.4 });
    for (let k = 0; k < 6; k++) {
      const u = x + w * (0.34 * k - 0.86),
        l = 3 + 12 * rng();
      r.tube(
        [
          [u, y + 0.6],
          [u + 0.3, y + l],
        ],
        (t) => 0.4 + 0.42 * t,
        [0.7, 0.53, 0.32],
        { z: 4.4 - 2 * abs(0.34 * k - 0.86), k: 0.4 },
      );
    }
    yield;
  }
  moth(r, 28.5, 18, 0.98, 0.42, [0.42, 0.25, 0.12]);
  yield;
  moth(r, 94, 15.5, 1.06, -0.36, [0.36, 0.2, 0.13]);
  moth(r, 88.5, 56, 0.72, 0.9, [0.4, 0.17, 0.1]);
  moth(r, 32, 58, 0.62, -0.7, [0.3, 0.2, 0.16]);
  yield* carve(c, r, { deep: 1.1 });
  for (const [x, y] of lights) flame(c, x, y - 3.4, 1);
  for (const s of sides) halo(c, ['rgba(255,60,18,.6)', 'rgba(140,14,4,.25)', 'rgba(60,0,0,0)'], 60 + 8.6 * s, 36, 3.4);
}

// He sits in his own fire and waits: what is left of a prince, starved down to
// the skull, with roots for a crown.
function* fiend(c, rng, brush) {
  c.fillStyle = glow(c, ['#7a2408', '#3a0a10', '#14060f', '#040308'], 60, 60, 82);
  c.fillRect(0, 0, COLS, ROWS);
  yield* strokes(
    c,
    rng,
    [
      [24, 5, 16],
      [84, 12, 14],
      [150, 34, 12],
      [214, 92, 24],
      [250, 180, 90],
    ],
    {
      n: 3400,
      length: 12,
      width: 0.75,
      alpha: 0.5,
      flow: (x, y) => [
        1.1 * sin(0.17 * x + 0.13 * y + 1.4 * brush[0]) + 0.7 * sin(0.37 * y + 0.1 * x + 1.3 * brush[1]),
        -1.7,
      ],
      tone: (x, y) => {
        const tongue = 0.5 + 0.5 * sin(0.23 * x + 1.6 * sin(0.09 * x + brush[2]));
        return clamp((y - 58 + 40 * tongue) / 76) ** 1.3;
      },
    },
  );
  const r = relief();
  // Hide like old leather over bone: ash on the heights, dried blood in the folds.
  const ash = [0.36, 0.2, 0.165],
    blood = [0.23, 0.05, 0.045],
    root = [0.13, 0.085, 0.075];
  const hideous = (u, v) => {
    const q = cloud(8 * u + 5, 8 * v + 2),
      pore = noise(47 * u + 3, 47 * v),
      split = pulse(noise(11 * u + 20, 6 * v + 7) - 0.5, 0.035);
    return [1.3 * (q - 0.5) + 0.25 * (pore - 0.5) - 0.5 * split, (0.34 + 0.95 * q) * (1 - 0.6 * split) * (0.86 + 0.28 * pore)];
  };
  const sinew = (w, v) => {
    const q = abs(sin(5.5 * v + 0.8 * sin(0.4 * w))),
      n = noise(1.3 * w, 4 * v + 9);
    return [0.4 * q + 0.7 * (n - 0.5), 0.3 + 0.6 * q + 0.7 * n - 0.2];
  };
  const bark = (w, v) => {
    const n = cloud(0.8 * w + 3, 2.4 * v + 7),
      crack = pulse(noise(1.6 * w, 3.1 * v + 4) - 0.5, 0.05);
    return [1.1 * (n - 0.5) - 0.6 * crack, (0.3 + 1.1 * n) * (1 - 0.7 * crack)];
  };
  // The horns grow like roots: they fork, and no two alike.
  const grow = (s, points, w, z) =>
    r.tube(
      points.map(([x, y]) => [60 + s * x, y]),
      (u) => w * (1 - u) ** 0.8 + 0.18,
      (u) => ramp([[0.09, 0.055, 0.055], root, [0.34, 0.25, 0.17]], u),
      { z, k: 0.7, shine: 0.06, skin: bark },
    );
  for (const s of sides) {
    const o = s > 0 ? 1.5 : 0;
    grow(s, [[9, 20], [17, 11], [29 + o, 9], [40, 13 - o], [49, 8], [57, 9 + 2 * o]], 4.6, 4);
    grow(s, [[27, 9.5], [33, 3.4 + o], [41, 2.6]], 2.1, 4.4);
    grow(s, [[39, 12.6], [44, 19], [51 + o, 21.4], [55, 27]], 2.4, 4.2);
    grow(s, [[46, 19.4], [45, 26 + o], [48.5, 32]], 1.3, 4);
    grow(s, [[18, 11.4], [20, 5], [26 - o, 1]], 1.8, 5);
    grow(s, [[5, 16], [8, 8.6], [5.4 + o, 2.6]], 2, 8);
    // An ear, torn long ago.
    r.plate(
      [
        [60 + s * 16.6, 33],
        [60 + s * 25, 30.4],
        [60 + s * 32, 31.4],
        [60 + s * (28 + o), 34],
        [60 + s * 29.4, 36.6],
        [60 + s * 23, 38],
        [60 + s * 17, 41],
      ],
      blood,
      { z: 1, h: 1.4, rim: 1.6, shine: 0.05, skin: (x, y, d) => [-1.6 * smooth(0.8, 3, d) + 0.5 * noise(x, 3 * y), 1 - 0.65 * smooth(0.6, 3, d)] },
    );
    yield;
  }
  // Hair like wet rope.
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? 1 : -1,
      u = (i >> 1) / 17,
      x = 60 + s * (17.4 - 11 * u),
      y = 40 + 19 * u ** 0.7;
    r.tube(
      [
        [x, y - 5],
        [x + s * (2.4 + sin(3 * i)), y + 6],
        [x + s * (1 + 3 * sin(i)), y + 14],
        [x + s * (3 + 3 * cos(2 * i)), y + 25],
      ],
      (t) => 1.25 * (1 - 0.6 * t) + 0.1,
      i % 4 ? [0.06, 0.035, 0.045] : [0.13, 0.035, 0.035],
      { z: 1 + 3 * u, k: 0.3, shine: 0.25, skin: (w, v) => [0.3 * abs(sin(4 * v + w)), 0.7 + 0.5 * abs(sin(4 * v + w))] },
    );
  }
  yield;
  // Skull, long jaw, and nothing between them but skin.
  r.dome(60, 29, 17.4, 17, ash, { h: 14, k: 2, shine: 0.04, skin: hideous });
  r.dome(60, 45, 11.4, 16, ash, { z: 1, h: 12, k: 3, shine: 0.04, skin: hideous });
  r.dome(60, 61, 7.6, 7, ash, { z: 2, h: 12, k: 3, shine: 0.04, skin: hideous });
  yield;
  for (const s of sides) {
    const at = (x) => 60 + s * x;
    // Cheekbones like blades, and the hollows under them.
    r.pit(at(11), 49, 4.6, 9.6, 10, { turn: 0.22 * s, stain: 0.86, color: [0.055, 0.016, 0.02] });
    r.tube([[at(17), 34.5], [at(15.4), 40.6], [at(10), 43], [at(5.4), 42]], (u) => 2.3 - 1.1 * u, ash, { z: 9.4, k: 1.4, shine: 0.04, skin: (w, v) => hideous(w / 11, v / 3) });
    for (let k = 0; k < 4; k++)
      r.tube([[at(13.6 - 1.6 * k), 43.4 + 0.6 * k], [at(11.4 - 0.9 * k), 50], [at(10.6 - 0.8 * k), 57]], 0.5, [0.27, 0.09, 0.075], { z: 6 + 0.9 * k, k: 0.8, shine: 0.04, skin: sinew });
    r.pit(at(17), 27, 4, 7, 5, { stain: 0.6, color: [0.09, 0.03, 0.035] });
    // Eyes far back under the brow.
    r.pit(at(8.2), 33.8, 5.6, 4.3, 15, { turn: 0.34 * s, stain: 1, p: 0.45 });
    for (let k = 0; k < 6; k++) {
      const j = 0.5 * sin(2.7 * k + s);
      r.tube(
        [
          [at(1 + 0.2 * k), 34 - 2.6 * k],
          [at(6), 29.8 - 2.7 * k + j],
          [at(11.6), 27.4 - 2.5 * k],
          [at(16.4 - 0.8 * k), 29.6 - 2.3 * k + j],
        ],
        (u) => (1.7 - 0.2 * k) * (0.55 + 0.6 * sin(PI * u)),
        k ? ash : [0.42, 0.22, 0.17],
        { z: 14 - 0.9 * k, k: 0.9, shine: 0.04, skin: (w, v) => hideous(w / 9, v / 3) },
      );
    }
  }
  yield;
  // The nose is gone but for its bridge.
  r.tube([[60, 31], [60.2, 36], [60, 40.4]], (u) => 1.5 + 0.7 * u, ash, { z: 12.4, k: 1.4, shine: 0.05, skin: (w, v) => hideous(w / 7, v / 3) });
  for (const s of sides) r.pit(60 + 1.75 * s, 42.8, 1.5, 2.8, 10, { turn: -0.24 * s, stain: 1 });
  // The lips have dried away. The mouth is long, and full.
  r.pit(60, 54, 8.6, 6.4, 16, { p: 0.32, color: [0.035, 0.008, 0.01] });
  const tooth = (x, y, dx, l, w, dim = 1) =>
    r.tube(
      [
        [x, y],
        [x + 0.6 * dx, y + 0.5 * l],
        [x + dx, y + l],
      ],
      (u) => w * (1 - u) ** 0.6 + 0.07,
      (u) => ramp([[0.17, 0.07, 0.05], [0.44, 0.31, 0.18], [0.68, 0.56, 0.37]], u).map((v) => v * dim),
      { z: 13.4 - 0.05 * (x - 60) ** 2, k: 0.25, shine: 0.3, skin: (q, v) => [0.2 * abs(sin(4 * v)), 0.6 + 0.6 * noise(3 * q + x, 3 * v)] },
    );
  // Needles, crowded and crooked: some long, some broken off.
  for (let i = 0; i < 15; i++) {
    const u = (i - 7) / 7,
      x = 60 + 8 * u + 0.5 * sin(5.1 * i),
      long = [4.6, 7.4, 3.2, 6, 5.2, 8.2, 2.2][(3 * i + 2) % 7] * (1 - 0.35 * abs(u));
    tooth(x, 48.6 + 2.6 * u * u, 0.7 * sin(3.3 * i), long, 0.62);
    if (i < 14) {
      const v = (i - 6.5) / 7;
      tooth(60 + 7.4 * v, 60 - 2 * v * v, 0.8 * sin(2.1 * i + 1), -[5.4, 2.6, 6.4, 3.6, 4.8, 1.8][(5 * i + 1) % 6] * (1 - 0.3 * abs(v)), 0.58, 0.85);
    }
  }
  yield;
  for (const [y, z, bow] of [
    [47.8, 13.4, 2.8],
    [60.8, 12.6, -2],
  ])
    r.tube([[50.6, y + bow], [55, y + 0.5 * bow * 0.3], [60, y], [65, y + 0.5 * bow * 0.3], [69.4, y + bow]], (u) => 0.3 + 0.35 * sin(PI * u), blood, { z, k: 0.7, shine: 0.12, skin: sinew });
  // A black sun is burnt into the forehead: a hole, and its cracks.
  r.pit(60, 18.6, 2.7, 2.7, 8, { stain: 1, p: 0.35 });
  for (let i = 0; i < 11; i++) {
    const a = (TAU * i) / 11 + 0.3 * sin(4 * i),
      l = 4.4 + 2.2 * abs(sin(2.3 * i));
    r.pit(60 + 0.5 * (2.6 + l) * cos(a), 18.6 + 0.5 * (2.6 + l) * sin(a), 0.5 * l, 0.3, 2.4, { turn: a, stain: 0.95 });
  }
  yield* carve(c, r, { key: [1.3, 0.96, 0.72], rim: [0.75, 0.22, 0.06], ambient: [0.16, 0.085, 0.1], deep: 1.2 });
  c.save();
  c.globalCompositeOperation = 'lighter';
  halo(c, ['rgba(255,120,30,.6)', 'rgba(200,44,6,.34)', 'rgba(110,12,0,0)'], 60, 55, 7.4);
  halo(c, ['rgba(255,140,40,.9)', 'rgba(200,40,6,.4)', 'rgba(90,8,0,0)'], 60, 18.6, 2.8);
  for (const s of sides) {
    // Two coals. They do not look alike.
    const x = 60 + 7.7 * s,
      k = s > 0 ? 1 : 0.72;
    halo(c, ['rgba(255,96,16,.5)', 'rgba(170,22,0,.2)', 'rgba(60,0,0,0)'], x, 34.4, 5.4 * k);
    oval(c, glow(c, ['#ffe6a0', '#ff8a1c', 'rgba(170,30,0,.6)', 'rgba(70,4,0,0)'], x, 34.4, 1.7 * k), x, 34.4, 1.7 * k);
  }
  c.restore();
  for (let i = 0; i < 90; i++) {
    const x = COLS * rng(),
      y = ROWS * rng() ** 0.7;
    if (hypot((x - 60) / 1.1, y - 38) < 24) continue;
    oval(c, blend([[230, 90, 24], [255, 190, 100]], rng()), x, y, 0.12 + 0.18 * rng());
  }
}

// A tower: crocketed spire, corner turrets, tall windows, some of them awake.
export function spire(c, rng, x, foot, w, top, ink, lit) {
  c.fillStyle = ink;
  c.fillRect(x - w, top + 0.5, 2 * w, foot - top);
  for (const [o, s, h] of [
    [0, 1, 7.5],
    [-1, 0.3, 3.4],
    [1, 0.3, 3.4],
  ]) {
    const m = x + o * w * 0.95,
      y = top + (o ? 1 : 0.6);
    c.beginPath();
    c.moveTo(m - w * s, y);
    c.quadraticCurveTo(m - 0.2 * w * s, y - 0.4 * h * w * s, m, y - h * w * s * (o ? 1.4 : 1));
    c.quadraticCurveTo(m + 0.2 * w * s, y - 0.4 * h * w * s, m + w * s, y);
    c.fill();
  }
  // Crockets climb the edges.
  for (let k = 1; k < 7; k++)
    for (const s of sides) oval(c, ink, x + s * w * (1 - k / 7) ** 1.5, top - (k / 7) * 6.4 * w, 0.32 * w ** 0.5);
  // Tall windows, one of them awake.
  for (let y = top + 1.6; y < foot - 4; y += 6.4)
    for (const s of w > 2.4 ? [-0.45, 0.45] : [0]) {
      const on = rng() < lit;
      blob(c, on ? wash(c, ['#ffd27a', '#e0661a'], 0, y - 1, 0, y + 4) : 'rgba(120,40,60,.34)', [
        [x + s * w, y - 1.2],
        [x + s * w + 0.21 * w, y + 0.6],
        [x + s * w + 0.21 * w, y + 3.6],
        [x + s * w - 0.21 * w, y + 3.6],
        [x + s * w - 0.21 * w, y + 0.6],
      ]);
    }
}

// A worm of the old kind, wound about the sun it is eating.
function* wyrm(c, rng, brush) {
  c.fillStyle = wash(c, ['#07050f', '#1b0a1e', '#4a0f1a', '#120509'], 0, 0, 0, ROWS);
  c.fillRect(0, 0, COLS, ROWS);
  halo(c, ['rgba(255,120,30,.75)', 'rgba(180,32,12,.42)', 'rgba(70,6,20,0)'], 68, 31, 58);
  yield* strokes(
    c,
    rng,
    [
      [12, 8, 26],
      [58, 14, 32],
      [140, 30, 24],
      [226, 100, 30],
      [255, 196, 96],
    ],
    {
      n: 3000,
      length: 15,
      width: 0.8,
      alpha: 0.42,
      flow: (x, y) => {
        const [u, v] = smoke(brush)(x, y),
          dx = x - 68,
          dy = y - 31,
          d = hypot(dx, dy) + 1;
        return [0.55 * u - (1.3 * dy) / d, 0.55 * v + (1.3 * dx) / d];
      },
      tone: (x, y) => 0.98 - 0.016 * hypot(x - 68, y - 31) + 0.12 * sin(0.8 * hypot(x - 68, y - 31)),
    },
  );
  oval(c, glow(c, ['#fff0b0', '#ffc04a', '#f0701a', '#a01c0c'], 64, 26, 27), 68, 31, 21);
  for (let i = 0; i < 42; i++) {
    const a = TAU * rng(),
      d = 20 * sqrt(rng());
    oval(c, 'rgba(120,16,6,.32)', 68 + d * cos(a), 31 + d * sin(a), 0.4 + 2.4 * rng(), 0.3 + 0.8 * rng(), a);
  }
  // Towers under it.
  for (let i = 0; i < 15; i++)
    spire(c, rng, 3 + 8.3 * i + 3 * rng(), 72, 1 + 1.5 * rng(), 55 + 6 * rng() - 6 * pulse(i - 8, 4), '#08030b', 0.4);
  yield;
  const r = relief();
  const scaled = (w, v, half) => {
    // Overlapping plates, half a step apart from row to row.
    const round = Math.asin(clamp(v, -0.99, 0.99)) * half,
      size = 0.62 + 0.17 * half;
    const row = floor(w / size),
      b = w / size - row,
      across = round / (1.35 * size) + 0.5 * (row & 1);
    const n = floor(across),
      a = 2 * (across - n) - 1;
    if (v > 0.42) {
      // Broad shields under the belly.
      const q = w / (1.7 * size),
        f = q - floor(q);
      return [0.5 * f ** 0.6 - 0.7 * pulse(f, 0.12), 0.4 + 0.8 * f + 0.3 * noise(3 * w, 4 * v)];
    }
    // Each is a pointed tile: high in front, sunk where the next begins.
    const edge = smooth(1.08, 0.7, abs(a) ** 1.6 + b ** 3);
    return [size * (0.55 * edge * b + 0.12 * edge * (1 - a * a)), 0.18 + (0.55 + 0.9 * noise(row * 1.3, n * 1.7)) * edge * (0.45 + 0.75 * b)];
  };
  const skin = (u, v) =>
    v < 0.42
      ? ramp([[0.05, 0.16, 0.13], [0.07, 0.2, 0.15], [0.24, 0.11, 0.07]], (v + 0.9) / 1.3)
      : ramp([[0.34, 0.16, 0.07], [0.5, 0.29, 0.12]], (v - 0.42) / 0.4);
  // Wings of old leather behind the coils.
  const wing = (root, tips, tint, z) => {
    for (let i = 0; i + 1 < tips.length; i++) {
      const [a, b] = [tips[i], tips[i + 1]];
      const sag = [mix(mix(a[0], b[0], 0.5), root[0], 0.24), mix(mix(a[1], b[1], 0.5), root[1], 0.24)];
      r.plate([root, a, sag, b], tint, {
        z,
        h: 0.8,
        rim: 1.4,
        soft: false,
        shine: 0.15,
        skin: (x, y, d) => [
          0.5 * cloud(0.6 * x, 0.6 * y) - 0.5 * smooth(0, 4, d),
          0.4 + 0.8 * cloud(0.5 * x + 3, 0.5 * y) + 0.5 * pulse(d, 0.6),
        ],
      });
    }
    for (const t of tips)
      r.tube([root, [mix(root[0], t[0], 0.5), mix(root[1], t[1], 0.5) - 2], t], (u) => 1.15 - 0.9 * u, [0.14, 0.07, 0.08], {
        z: z + 0.8,
        k: 0.3,
      });
  };
  wing(
    [84, 34],
    [
      [92, 1],
      [107, 4],
      [118, 16],
      [119, 33],
      [108, 45],
    ],
    [0.36, 0.06, 0.07],
    0,
  );
  yield;
  wing(
    [50, 40],
    [
      [36, 38],
      [20, 44],
      [9, 55],
      [14, 66],
    ],
    [0.3, 0.05, 0.08],
    0,
  );
  yield;
  // The body, from the tip of the tail to the neck.
  const spine = [
    [116, 62],
    [108, 57],
    [98, 61],
    [84, 64],
    [70, 60],
    [56, 60],
    [46, 52],
    [48, 40],
    [60, 38],
    [76, 45],
    [90, 42],
    [96, 28],
    [86, 15],
    [70, 12],
    [58, 18],
    [46, 23],
    [36, 17],
    [28, 14],
  ];
  const girth = (u) => (u < 0.55 ? 0.5 + 6.2 * smooth(0, 0.55, u) : 6.7 - 3 * smooth(0.6, 1, u));
  // It crosses in front of itself.
  const over = (u) => 3 + 9 * u + 3 * sin(9 * u);
  const path = smoothly(spine, 1);
  for (let i = 6; i < path.length - 6; i += 4) {
    const u = i / path.length,
      [x, y] = path[i],
      [a, b] = path[i + 1];
    const l = hypot(a - x, b - y) || 1,
      n = [(b - y) / l, -(a - x) / l],
      w = girth(u);
    r.tube(
      [
        [x + n[0] * w * 0.75, y + n[1] * w * 0.75],
        [x + n[0] * (w + 0.45 * w) + 0.2 * w * (x - a), y + n[1] * 1.45 * w + 0.2 * w * (y - b)],
      ],
      (t) => 0.26 * w * (1 - t) + 0.08,
      [0.5, 0.28, 0.12],
      { z: over(u) + 0.3 * w, k: 0.2, shine: 0.8 },
    );
  }
  yield;
  for (let k = 0; k < 6; k++) {
    // In pieces, so that no one of them takes long.
    const from = floor((k / 6) * (path.length - 1)),
      to = min(path.length - 1, floor(((k + 1) / 6) * (path.length - 1)) + 1);
    const at = (u) => mix(from, to, u) / (path.length - 1);
    const before = from;
    r.tube(
      path.slice(from, to + 1),
      (u) => girth(at(u)),
      (u, v) => skin(at(u), v),
      { z: (u) => over(at(u)), k: 0.25, shine: 0.75, skin: (w, v, half) => scaled(w + before, v, half) },
    );
    yield;
  }
  // The head: long, plated and all teeth.
  const jet = [0.06, 0.17, 0.14];
  const plated = (u, v) => {
    // Knobs and folds of old horn.
    const q = noise(7 * u + 3, 6 * v),
      f = abs(noise(4 * u + 9, 3.4 * v + 2) * 2 - 1);
    return [0.95 * q - 0.7 * pulse(f, 0.16), (0.35 + 1.1 * q) * (1 - 0.6 * pulse(f, 0.16))];
  };
  for (const [p, w] of [
    [
      [
        [30, 11],
        [38, 5],
        [49, 3],
        [58, 5.6],
      ],
      1.8,
    ],
    [
      [
        [31, 15],
        [41, 12],
        [50, 12.4],
      ],
      1.3,
    ],
    [
      [
        [30, 19],
        [37, 25],
        [44, 28],
      ],
      1.2,
    ],
  ])
    r.tube(p, (u) => w * (1 - u) + 0.15, horn, { z: 16, k: 0.4, shine: 0.9, skin: (a) => [0.3 * abs(sin(2.4 * a)), 0.7 + 0.7 * abs(sin(2.4 * a))] });
  r.tube(
    [
      [28, 19],
      [21, 25],
      [13, 28.4],
      [7, 27.6],
    ],
    (u) => 2.9 - 1.5 * u,
    jet,
    { z: 13, k: 0.8, shine: 0.8, skin: (w, v) => plated(w / 5, v) },
  );
  r.dome(29, 14, 7.4, 5.6, jet, { turn: 0.1, z: 14, h: 6, k: 1, shine: 0.8, skin: plated });
  r.tube(
    [
      [27, 13.6],
      [18, 15],
      [10, 16],
      [4.6, 18.4],
    ],
    (u) => 4 - 2 * u,
    jet,
    { z: 15.4, k: 1.2, shine: 0.8, skin: (w, v) => plated(w / 5, v) },
  );
  r.dome(6, 16.4, 2.2, 1.7, jet, { z: 17, h: 2, k: 0.8, shine: 0.9 });
  r.pit(5.4, 16.6, 0.7, 0.5, 3);
  r.tube(
    [
      [19, 11.4],
      [24, 9.4],
      [30, 9.6],
    ],
    1.3,
    [0.13, 0.22, 0.15],
    { z: 19, k: 0.6, shine: 0.8 },
  );
  r.pit(24.4, 13, 1.9, 0.95, 5, { turn: -0.2 });
  for (let i = 0; i < 9; i++) {
    const x = 5.4 + 2.2 * i,
      l = i === 1 || i === 4 ? 4.2 : 2.4;
    r.tube(
      [
        [x, 18.8 - 0.12 * i],
        [x + 0.5, 18.8 - 0.12 * i + l],
      ],
      (u) => 0.72 * (1 - u) + 0.08,
      [0.88, 0.76, 0.54],
      { z: 17, k: 0, shine: 1 },
    );
    r.tube(
      [
        [x + 2, 26.8 - 0.3 * max(0, i - 4) * 1.2],
        [x + 2.2, 26.8 - 0.36 * max(0, i - 4) - 0.8 * l],
      ],
      (u) => 0.62 * (1 - u) + 0.08,
      [0.8, 0.68, 0.46],
      { z: 16, k: 0, shine: 1 },
    );
  }
  yield;
  // One claw on the sun.
  for (const k of [-1, 0, 1]) {
    r.tube(
      [
        [58, 38],
        [61 + k, 33],
        [62.5 + 3.6 * k, 28 + abs(k)],
      ],
      (u) => 1.8 - 0.7 * u,
      jet,
      { z: 14, k: 0.6, shine: 0.8, skin: (w, v) => scaled(w, v, 2) },
    );
    r.tube(
      [
        [62.5 + 3.6 * k, 28.4 + abs(k)],
        [63.4 + 4.4 * k, 25 + abs(k)],
        [62.6 + 4.4 * k, 22 + abs(k)],
      ],
      (u) => 1.1 * (1 - u) + 0.1,
      horn,
      { z: 15, k: 0.2, shine: 1.2 },
    );
  }
  yield* carve(c, r, { rim: [0.95, 0.36, 0.1], ambient: [0.16, 0.13, 0.17], deep: 0.95 });
  halo(c, ['rgba(255,190,60,1)', 'rgba(255,96,10,.6)', 'rgba(120,10,0,0)'], 24.2, 13.2, 2);
  oval(c, '#160404', 24.2, 13.2, 0.18, 0.75);
  // What it breathes.
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 170; i++) {
    const u = rng(),
      spread = (rng() - 0.5) * 2;
    const x = mix(17, -4, u),
      y = mix(22.4, 34, u ** 1.2) + spread * (1 + 11 * u);
    line(c, `rgba(${blend([[255, 190, 90], [255, 96, 18], [130, 16, 8]], u + 0.2 * abs(spread)).slice(4, -1)},.3)`, 0.4 + 1.5 * u * rng(), [
      [x + 2.6, y - 1.8 - 1.2 * spread],
      [x, y],
      [x - 3, y + 2 + 1.8 * spread],
    ]);
  }
  c.restore();
}

// The day the sun went out over the cathedral.
function* umbra(c, rng, brush) {
  const image = c.getImageData(0, 0, COLS * FINE, ROWS * FINE),
    { data, width, height } = image;
  const at = [60, 25.5],
    R = 13;
  const fire = [
    [0.02, 0.01, 0.05],
    [0.13, 0.03, 0.2],
    [0.42, 0.05, 0.2],
    [0.86, 0.22, 0.09],
    [1, 0.62, 0.2],
    [1, 0.95, 0.76],
  ];
  // Rays of its crown: long at the belt, short at the poles, as the networks throw them.
  const crown = new Float32Array(2048);
  for (let i = 0; i < 2048; i++) {
    const a = (TAU * i) / 2048;
    const s = sin(3 * a + 2 * brush[0]) * 0.3 + sin(7 * a + 3 * brush[1]) * 0.22 + sin(17 * a + brush[2]) * 0.14;
    crown[i] = 0.55 + 0.42 * cos(a) ** 2 + s * 0.6 + 0.22 * sin(43 * a + 5 * s) + 0.12 * sin(97 * a + 9 * s);
  }
  for (let j = 0; j < height; j++) {
    if (j % 16 === 0) yield;
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) / FINE - at[0],
        y = (j + 0.5) / FINE - at[1];
      const r = hypot(x, y),
        a = atan2(y, x),
        far = r - R;
      const swirl = a + 0.05 * sin(0.22 * r + brush[0]) + 0.0035 * r * brush[1];
      const k = (((swirl / TAU) * 2048) % 2048) + 2048;
      const ray = crown[floor(k) % 2048];
      let q = far < 0 ? 0 : 1.12 * exp(-far / (3.4 + 12 * max(0, ray))) + 0.5 * exp(-far * 1.1);
      const mist = cloud(0.07 * x + 9 + brush[2], 0.13 * y + 4);
      q += far < 0 ? 0 : 0.2 * mist * exp(-far / 46) + 0.05 * sin(0.62 * far - 5 * ray) * exp(-far / 24);
      const col = ramp(fire, q);
      if (far < 0) {
        const edge = exp(far * 1.7) * 0.5;
        col[0] = 0.008 + edge * 0.6;
        col[1] = 0.006 + edge * 0.16;
        col[2] = 0.018 + edge * 0.08;
      }
      const o = 4 * (j * width + i);
      for (let n = 0; n < 3; n++) data[o + n] = 255 * col[n];
    }
  }
  c.putImageData(image, 0, 0);
  yield;
  // Pearls of light where it comes through the valleys of the rim.
  for (const [a, s] of [
    [-0.72, 1],
    [-0.62, 0.5],
    [2.2, 0.4],
  ])
    halo(c, ['rgba(255,250,226,1)', 'rgba(255,170,70,.5)', 'rgba(120,20,30,0)'], at[0] + R * cos(a), at[1] + R * sin(a), 5.4 * s);
  for (let i = 0; i < 22; i++) {
    const x = 3 + 5.4 * i,
      d = abs(x - 60) / 60;
    spire(c, rng, x + 2 * rng(), 62, 0.9 + rng(), 50 - 12 * d ** 1.5 + 5 * rng(), '#2a0a24', 0.12);
  }
  yield;
  for (const [x, w, top] of [
    [4, 3.4, 26],
    [16, 2.7, 34],
    [25, 2.2, 42],
    [94, 2.3, 41],
    [104, 3, 31],
    [115, 3.6, 23],
  ])
    spire(c, rng, x, 66, w, top, '#0a0410', 0.3);
  // A stair, and those who came to see.
  c.fillStyle = wash(c, ['#2c0a1a', '#0c0410', '#040208'], 0, 55, 0, 68);
  blob(c, wash(c, ['#3a0f1c', '#12060f', '#040208'], 0, 55, 0, 68), [
    [-6, 60],
    [20, 57],
    [60, 55.4],
    [100, 57],
    [126, 60],
    [126, 76],
    [-6, 76],
  ]);
  for (let i = 0; i < 7; i++)
    line(c, `rgba(255,120,50,${0.36 - 0.045 * i})`, 0.22 + 0.05 * i, [
      [60 - 9 - 9 * i, 56.4 + 1.75 * i],
      [60, 56 + 1.7 * i],
      [60 + 9 + 9 * i, 56.4 + 1.75 * i],
    ]);
  const crowd = [];
  for (let i = 0; i < 70; i++) {
    const u = rng();
    crowd.push([mix(-2, 122, rng()), 57 + 12 * u, 0.5 + 1.5 * u]);
  }
  crowd.sort((a, b) => a[1] - b[1]);
  for (const [x, y, s] of crowd) {
    if (abs(x - 60) < 7 * s) continue;
    const side = x < 60 ? 1 : -1;
    blob(c, '#05020a', [
      [x, y - 5.4 * s],
      [x + 0.8 * s, y - 4.5 * s],
      [x + 0.8 * s, y - 3.4 * s],
      [x + 1.6 * s, y - 1.6 * s],
      [x + 2 * s, y + 3 * s],
      [x - 2 * s, y + 3 * s],
      [x - 1.6 * s, y - 1.6 * s],
      [x - 0.8 * s, y - 3.4 * s],
      [x - 0.8 * s, y - 4.5 * s],
    ]);
    line(c, 'rgba(255,128,56,.62)', 0.2 * s, [
      [x + side * 0.7 * s, y - 4.8 * s],
      [x + side * 0.85 * s, y - 3.4 * s],
      [x + side * 1.6 * s, y - 1.5 * s],
      [x + side * 1.9 * s, y + 1.6 * s],
    ]);
    if (rng() < 0.34) flame(c, x + side * 2.1 * s, y - 3 * s, 0.22 * s);
  }
  yield;
  // Crows leave.
  for (let i = 0; i < 15; i++) {
    const a = PI + PI * rng(),
      d = 17 + 27 * rng(),
      x = 60 + 1.3 * d * cos(a),
      y = 30 + d * sin(a) * 0.8,
      s = 0.35 + 0.6 * rng(),
      q = 0.9 * (rng() - 0.5);
    for (const m of sides)
      wedge(
        c,
        '#06020a',
        [
          [x, y],
          [x + m * 1.4 * s, y - (0.9 + q) * s],
          [x + m * 3.2 * s, y + (0.1 + q * m) * s],
        ],
        0.85 * s,
      );
  }
}

// The great window at night, with something burning behind it.
const rosace = (c, rng, brush) => roseWindow(c, brush, FINE);
export function* roseWindow(c, brush, scale) {
  const image = c.getImageData(0, 0, COLS * scale, ROWS * scale),
    { data, width, height } = image;
  const n = 16,
    step = TAU / n,
    R = 32.4;
  const jewels = [
    [0.92, 0.05, 0.06],
    [0.06, 0.13, 0.86],
    [0.98, 0.42, 0.05],
    [0.2, 0.03, 0.42],
    [0.02, 0.42, 0.34],
    [0.99, 0.72, 0.2],
    [0.62, 0.02, 0.2],
  ];
  const turnOf = floor(3 * abs(brush[0]) * 2);
  const jewel = (i) => jewels[(((i + turnOf) % 7) + 7) % 7];
  const ring = (d, w) => abs(d) - w;
  // Distance to the nearest stone, and which pane this is.
  const rose = (x, y) => {
    const r = hypot(x, y);
    let a = atan2(y, x) / step + 0.5;
    const sector = floor(a);
    a = (a - sector - 0.5) * step;
    const px = r * cos(a),
      py = r * sin(a),
      edge = r * abs(sin(step / 2 - abs(a)));
    let d = min(ring(r - R, 1.15), ring(r - 20.4, 0.62), ring(r - 9.6, 0.6), ring(r - 3.5, 0.5)),
      pane = 0,
      heart = 0;
    if (r < 3.5) {
      pane = 5;
      heart = 1 - r / 3.5;
    } else if (r < 9.6) {
      // Eight petals about the heart.
      const b = atan2(y, x) / (TAU / 8) + 0.5,
        f = (b - floor(b) - 0.5) * (TAU / 8),
        qx = r * cos(f) - 6.6,
        qy = r * sin(f),
        e = hypot(qx, qy) - 2.35;
      d = min(d, ring(e, 0.34));
      pane = e < 0 ? 10 + (floor(b) & 1) * 3 : 21;
      heart = clamp(-e / 2.4);
    } else if (r < 20.4) {
      // Lancets that stand on the inner ring, a small round in each head.
      const e = max(edge * 0 + abs(py) - (0.9 + 0.105 * (px - 9.6)), px - 16.6) * 0.9,
        o = hypot(px - 18.1, py) - 1.55;
      d = min(d, ring(e, 0.3), ring(o, 0.34), edge - 0.34);
      pane = e < 0 ? 30 + (sector & 1) * 2 : o < 0 ? 40 : 41 + (sector & 1);
      heart = e < 0 ? 0.6 * clamp((px - 9) / 8) + 0.4 * clamp(-e) : clamp(-o);
    } else if (r < R) {
      // Pointed arches, each around a rose of five.
      const u = px - 25.2,
        e = hypot(u * 0.92, py) - 4.15;
      const b = (atan2(py, u) / TAU) * 5 + 0.5,
        f = ((b - floor(b) - 0.5) * TAU) / 5,
        h = hypot(u, py),
        q = hypot(h * cos(f) - 2.2, h * sin(f)) - 1.28;
      const hub = h - 0.95;
      const s = hypot(px * cos(step / 2) + abs(py) * sin(step / 2) - 30, abs(py) * cos(step / 2) - px * sin(step / 2)) - 1;
      d = min(d, ring(e, 0.42), e < 0 ? min(ring(q, 0.24), ring(hub, 0.2)) : 9, ring(s, 0.3), e > 0 ? edge - 0.3 : 9);
      pane = hub < 0 ? 5 : q < 0 ? 50 + (sector & 1) + (((floor(b) % 5) + 5) % 2) * 3 : e < 0 ? 61 : s < 0 ? 0 : 63 + (sector & 1);
      heart = q < 0 ? clamp(-q / 1.2) : hub < 0 ? 1 : s < 0 ? 0.8 : 0.25;
    } else pane = -1;
    return [d, pane, heart];
  };
  const lancet = (x, y) => {
    // A pointed window: two arcs that meet above the middle.
    const w = 6.2,
      spring = -15;
    let out = y > spring ? abs(x) - w : hypot(abs(x) + w * 0.9, y - spring) - w * 1.9;
    out = max(out, y - 27);
    let d = ring(out, 0.75);
    if (out > 0) return [d, -1, 0];
    const q = ((y + 27) / 9.4) % 1,
      m = floor((y + 27) / 9.4);
    const o = hypot(x, (q - 0.5) * 9.4) - 3.7,
      inner = hypot(x, (q - 0.5) * 9.4) - 1.5;
    d = min(d, ring(o, 0.36), ring(inner, 0.22), o > 0 ? abs(x) - 0.18 : 9, o > 0 ? abs((q - 0.5) * 9.4) - 0.18 : 9, o > 0 ? abs(q) * 9.4 - 0.2 : 9);
    if (o < 0 && inner > 0) d = min(d, abs(abs(x) - abs((q - 0.5) * 9.4)) * 0.7 - 0.14);
    return [d, inner < 0 ? 5 : o < 0 ? 70 + 2 * m + (abs(x) > abs((q - 0.5) * 9.4) ? 1 : 0) : 90 + m + (x > 0 ? 3 : 0), inner < 0 ? 1 : o < 0 ? 0.5 : 0.15];
  };
  const field = (x, y) => {
    if (hypot(x - 60, y - 34) < R + 2.6) return rose(x - 60, y - 34);
    const s = x < 60 ? -1 : 1;
    const [d, pane, heart] = lancet(x - 60 - s * 47.4, y - 37);
    // The wall between: coursed stone and a moulding around each opening.
    return [d, pane, heart];
  };
  const e = 1 / scale;
  for (let j = 0; j < height; j++) {
    if (j % 8 === 0) yield;
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) * e,
        y = (j + 0.5) * e;
      const [d, pane, heart] = field(x, y);
      const o = 4 * (j * width + i);
      let cr, cg, cb;
      if (pane >= 0 && d > 0) {
        // Old glass: streaks, bubbles, and a net of lead.
        const id = jewel(pane * 3 + (pane >> 2));
        const streak = 0.62 + 0.62 * cloud(0.8 * x + 2.2 * noise(0.3 * y, pane), 0.5 * y + pane);
        const u = x * 0.9 + 0.7 * noise(0.5 * x, 0.5 * y + pane),
          v = y * 0.9 + 0.7 * noise(0.5 * x + 9, 0.5 * y);
        const net = min(abs(((((u + v) * 0.5) % 1) + 1) % 1 - 0.5), abs(((((u - v) * 0.5) % 1) + 1) % 1 - 0.5));
        const lead = pane > 60 || (pane >= 30 && pane < 40) ? smooth(0.03, 0.09, net) * 0.7 + 0.3 : 1;
        const fire = 1.22 - 0.014 * hypot(x - 60, y - 44) + 0.24 * (cloud(0.08 * x + brush[1], 0.08 * y) - 0.5);
        const g = streak * lead * fire * (0.62 + 1.15 * heart) * smooth(0, 0.35, d);
        const white = 0.5 * heart ** 3 * fire;
        cr = id[0] * g + white * 0.8 * id[0] + white * 0.22;
        cg = id[1] * g + white * 0.6 * id[1] + white * 0.12;
        cb = id[2] * g + white * 0.5 * id[2] + white * 0.05;
      } else {
        // Where the wall passes from one window to the next it has no edge.
        const slant = (q) => (abs(q - d) > 1.5 * e ? d : q);
        const a = slant(field(x + e, y)[0]),
          b = slant(field(x, y + e)[0]);
        // Round mouldings in the bars, flat courses in the wall.
        const bar = pane >= 0 || d < 0;
        let nx = 0,
          ny = 0,
          tone = 1;
        if (bar) {
          const slope = clamp(1 + d / 0.62);
          nx = ((a - d) / e) * slope;
          ny = ((b - d) / e) * slope;
        } else {
          const row = floor(y / 4.6),
            u = x / 8.4 + 0.5 * (row % 2);
          const f = min((u - floor(u)) * 8.4, (1 - u + floor(u)) * 8.4, (y / 4.6 - row) * 4.6, (1 - y / 4.6 + row) * 4.6);
          tone = (0.34 + 0.5 * noise(floor(u) * 3.1, row * 1.7)) * (0.35 + 0.65 * smooth(0.05, 0.4, f)) * (0.6 + 0.7 * cloud(x, y));
          tone *= 0.35 + 0.65 * smooth(0.2, 2.2, d);
          const mold = pulse(d - 1.5, 0.35);
          nx = ((a - d) / e) * 0.8 * mold;
          ny = ((b - d) / e) * 0.8 * mold;
          tone += 0.4 * mold;
        }
        const lit = max(0, -0.52 * nx - 0.58 * ny + 0.45) * tone * (0.7 + 0.5 * cloud(1.7 * x, 1.7 * y));
        const back = max(0, 0.7 * nx + 0.5 * ny) * tone;
        cr = 0.5 * lit + 0.05 * back + 0.02;
        cg = 0.38 * lit + 0.05 * back + 0.012;
        cb = 0.29 * lit + 0.14 * back + 0.022;
      }
      data[o] = 255 * cr;
      data[o + 1] = 255 * cg;
      data[o + 2] = 255 * cb;
    }
  }
  c.putImageData(image, 0, 0);
  yield;
}

// Something has hold of the ship.
function* maelstrom(c, rng, brush) {
  c.fillStyle = wash(c, ['#050812', '#0d1c2a', '#21414a', '#0b1a22'], 0, 0, 0, 58);
  c.fillRect(0, 0, COLS, ROWS);
  const moon = [80, 19, 11.5];
  halo(c, ['rgba(196,214,150,.7)', 'rgba(70,120,110,.3)', 'rgba(10,30,50,0)'], moon[0], moon[1], 50);
  yield* strokes(
    c,
    rng,
    [
      [5, 10, 22],
      [16, 40, 54],
      [52, 92, 92],
      [148, 168, 126],
      [230, 226, 170],
    ],
    {
      n: 3200,
      length: 15,
      width: 0.85,
      alpha: 0.42,
      inside: (x, y) => y < 52,
      flow: (x, y) => {
        const [u, v] = smoke(brush)(x, y),
          dx = x - moon[0],
          dy = y - moon[1],
          d = hypot(dx, dy) + 1;
        return [1 + 0.5 * u - (1.6 * dy) / d, 0.4 * v + (1.2 * dx) / d];
      },
      tone: (x, y) => 0.94 - 0.026 * hypot(x - moon[0], 1.25 * (y - moon[1])) + 0.16 * sin(0.5 * y + 0.09 * x),
    },
  );
  oval(c, glow(c, ['#fbf4cf', '#e4deaa', '#a9b483'], moon[0] - 3, moon[1] - 4, 17), ...moon);
  for (let i = 0; i < 26; i++) {
    const a = TAU * rng(),
      d = 9.4 * sqrt(rng()),
      s = 0.5 + 1.7 * rng();
    oval(c, 'rgba(92,112,86,.3)', moon[0] + d * cos(a), moon[1] + d * sin(a), s, 0.8 * s);
  }
  // Torn cloud drives across it.
  for (let i = 0; i < 260; i++) {
    const u = rng(),
      band = floor(3 * rng());
    const x = moon[0] - 24 + 46 * u,
      y = [13, 22.5, 29][band] + 2.4 * sin(0.21 * x + 2 * band + brush[1]) + (rng() - 0.5) * (1.2 + 3 * sin(PI * u));
    wedge(
      c,
      `rgba(${7 + 16 * rng()},${18 + 24 * rng()},${28 + 22 * rng()},.34)`,
      [
        [x - 4 - 5 * rng(), y + 0.8],
        [x, y],
        [x + 4 + 5 * rng(), y + 0.3 - rng()],
      ],
      0.6 + 1.6 * rng(),
    );
  }
  // Lightning, a long way off.
  const bolt = (x, y, l, w) => {
    const p = [[x, y]];
    for (let i = 0; i < l; i++) p.push([(x += (rng() - 0.6) * 4), (y += 2 + 2 * rng())]);
    c.lineJoin = 'miter';
    for (const [paint, k] of [
      ['rgba(120,190,220,.24)', 5],
      ['rgba(210,240,240,.85)', 1],
    ]) {
      c.strokeStyle = paint;
      c.lineWidth = w * k;
      c.beginPath();
      p.forEach((q) => c.lineTo(...q));
      c.stroke();
    }
    c.lineJoin = 'round';
  };
  bolt(23, -2, 14, 0.32);
  yield;
  // The ship, heeled over, her sails in rags.
  c.save();
  c.translate(56, 46);
  c.rotate(-0.17);
  const ink = '#07070b';
  blob(c, wash(c, ['#241812', '#0a0709'], 0, -3, 0, 9), [
    [-19, -5.4],
    [-14, -2],
    [6, -1.4],
    [15, -4.6],
    [24, -8],
    [18, 1],
    [12, 9],
    [-13, 9],
    [-18, 2],
  ]);
  for (let i = 0; i < 4; i++)
    line(c, 'rgba(150,92,46,.45)', 0.24, [
      [-17 + i, -2.4 + 2.1 * i],
      [2, 0.4 + 2 * i],
      [18 - 1.7 * i, -2.4 + 2.2 * i],
    ]);
  for (const [x, h] of [
    [-11.5, 26],
    [0, 33],
    [10.5, 27],
  ]) {
    line(c, ink, 0.95, [
      [x, 0],
      [x - 0.4, -h],
    ]);
    for (let k = 0; k < 3; k++) {
      const y = -h + 2.4 + k * (h / 3.6),
        w = 4.4 + 1.5 * k;
      line(c, ink, 0.55, [
        [x - w, y + 0.4],
        [x + w, y - 0.2],
      ]);
      const torn = [];
      for (let q = 0; q <= 8; q++) torn.push([x + w * (0.9 - 0.225 * q) + 1.1, y + (h / 3.6) * (0.5 + 0.5 * rng() * (q % 2 ? 1 : 0.55))]);
      c.fillStyle = wash(c, ['#8a8a68', '#4a4a3e', '#1c1c1e'], x + w, 0, x - w, 0);
      c.beginPath();
      c.moveTo(x - w * 0.94, y);
      c.quadraticCurveTo(x, y + 0.6, x + w * 0.94, y);
      torn.forEach((q) => c.lineTo(...q));
      c.fill();
      for (let q = 1; q < 4; q++)
        line(c, 'rgba(10,10,14,.4)', 0.2, [
          [x - w + 0.5 * w * q, y + 0.4],
          [x - w + 0.5 * w * q + 0.9, y + h / 6],
        ]);
    }
  }
  for (const [a, b] of [
    [[24, -8], [10.2, -26]],
    [[10.2, -26], [-0.3, -32]],
    [[-0.3, -32], [-11.8, -25]],
    [[-11.8, -25], [-19, -5]],
  ])
    line(c, 'rgba(8,8,12,.9)', 0.24, [a, b]);
  for (const x of [-14, -9, -4, 1, 6]) {
    oval(c, '#ffb040', x, 1.6 - 0.02 * x * x, 0.55, 0.7);
    halo(c, ['rgba(255,150,40,.4)', 'rgba(120,30,0,0)'], x, 1.6, 3);
  }
  c.restore();
  yield;
  // The sea climbs from all sides.
  const swell = (y, high, long, at, list, foam) => {
    const crest = (x) =>
      y - high * (0.5 + 0.5 * sin(x / long + at)) ** 1.7 - 0.3 * high * sin((2.3 * x) / long + 2 * at) - (0.0016 * (x - 60) ** 2) * high * 0.35;
    c.fillStyle = wash(c, list, 0, y - high, 0, y + 15);
    c.beginPath();
    c.moveTo(-2, 72);
    for (let x = -2; x <= 122; x += 0.5) c.lineTo(x, crest(x));
    c.lineTo(122, 72);
    c.fill();
    for (let i = 0; i < 90; i++) {
      const x = 124 * rng() - 2,
        l = 3 + 7 * rng(),
        d = 0.6 + 11 * rng() ** 1.6;
      line(c, `rgba(${foam},${0.6 * exp(-0.24 * d)})`, 0.18 + 0.4 * rng() * exp(-0.2 * d), [
        [x - l, crest(x - l) + d],
        [x, crest(x) + 1.1 * d],
        [x + l, crest(x + l) + d],
      ]);
    }
    for (let i = 0; i < 260; i++) {
      const x = 124 * rng() - 2,
        s = rng();
      oval(c, `rgba(${foam},${0.25 + 0.5 * rng()})`, x, crest(x) - 0.3 + 1.6 * s * s - 1.2 * rng() ** 5 * 4, 0.07 + 0.24 * rng() ** 2);
    }
  };
  swell(55, 7, 12, 1 + brush[0], ['#2c5254', '#0e2a34', '#06121c'], '186,206,170');
  yield;
  const r = relief();
  const wet = (w, v, half) => {
    // Two rows of suckers on the inner side.
    const beat = 0.8 * half + 0.35;
    const q = w / beat,
      a = (q - floor(q) - 0.5) * beat;
    let up = 0,
      tone = 0.6 + 0.6 * cloud(0.9 * w, 3 * v);
    for (const o of [0.26, 0.72]) {
      const e = Math.asin(o) - Math.asin(clamp(v, -0.99, 0.99));
      const d = hypot(a, e * half) / (0.27 * half + 0.1);
      if (d < 1.25) {
        up += 0.24 * half * pulse(d - 0.8, 0.26) - 0.12 * half * pulse(d, 0.45);
        tone = mix(tone, d < 0.55 ? 0.3 : 1.75, smooth(1.25, 1, d));
      }
    }
    return [up + 0.12 * abs(sin(3 * w)) * (v < 0.1), tone];
  };
  const flesh = (u, v) => ramp([[0.07, 0.13, 0.13], [0.13, 0.1, 0.12], [0.36, 0.19, 0.15]], (v + 0.7) / 1.5);
  const arm = (p, w, z) =>
    r.tube(p, (u) => w * (1 - u) ** 0.72 + 0.22, flesh, { z, k: 0.3, shine: 1.2, skin: wet });
  arm(
    [
      [8, 74],
      [10, 52],
      [7, 34],
      [12, 17],
      [24, 9],
      [33, 14],
      [32, 23],
      [25, 23],
      [25, 18],
    ],
    5.6,
    6,
  );
  yield;
  arm(
    [
      [112, 74],
      [108, 56],
      [112, 40],
      [109, 24],
      [98, 16],
      [90, 22],
      [92, 31],
      [99, 31],
      [99, 26],
    ],
    5.4,
    6,
  );
  yield;
  arm(
    [
      [33, 76],
      [31, 60],
      [35, 46],
      [46, 36],
      [58, 35],
      [68, 27],
      [68, 18],
      [61, 15],
      [58, 20],
    ],
    4.2,
    9,
  );
  yield;
  arm(
    [
      [90, 76],
      [90, 60],
      [84, 50],
      [73, 46],
      [66, 50],
      [68, 56],
    ],
    4,
    8,
  );
  arm(
    [
      [50, 78],
      [48, 66],
      [42, 58],
      [44, 50],
      [50, 50],
    ],
    2.6,
    10,
  );
  yield* carve(c, r, { key: [0.95, 1.02, 0.78], rim: [0.75, 0.42, 0.16], ambient: [0.13, 0.17, 0.2], deep: 0.8 });
  swell(62, 6, 9, 4 + brush[1], ['#1d4449', '#0a222c', '#040c14'], '206,220,184');
  yield;
  swell(68.5, 6.4, 13, 2 + brush[2], ['#153a42', '#071a24', '#03080f'], '224,232,200');
  for (let i = 0; i < 160; i++) {
    const x = COLS * rng(),
      y = 40 + 26 * rng();
    line(c, 'rgba(200,220,200,.2)', 0.12, [
      [x, y],
      [x - 1.2, y + 2.6],
    ]);
  }
}

const book = { vanitas, fiend, wyrm, umbra, rosace, maelstrom };
export const titles = Object.keys(book);

// A narrow frame of gold leaf holds every picture together.
export function frame(c) {
  for (const [d, w, paint] of [
    [0.7, 1.5, '#0b0507'],
    [1.5, 0.42, '#a8742c'],
    [2.35, 0.16, 'rgba(190,130,54,.7)'],
  ]) {
    c.strokeStyle = paint;
    c.lineWidth = w;
    c.strokeRect(d, d, COLS - 2 * d, ROWS - 2 * d);
  }
  for (const x of [3.6, COLS - 3.6])
    for (const y of [3.6, ROWS - 3.6]) {
      for (const [q, paint] of [
        [2.1, '#0b0507'],
        [1.7, '#a8742c'],
        [1.15, '#140609'],
        [0.62, '#7c0e14'],
      ]) {
        c.fillStyle = paint;
        c.beginPath();
        for (let i = 0; i < 8; i++)
          c.lineTo(x + (i % 2 ? 0.62 : 1) * q * cos((PI * i) / 4), y + (i % 2 ? 0.62 : 1) * q * sin((PI * i) / 4));
        c.fill();
      }
    }
}

// One picture as COLS x ROWS bytes of sRGB, the light each domino gives on the
// whole, and as `art`, the painting itself. The last channel is full where a
// domino has its piece of the painting to show (domino-tiger.js has none).
export function* painting(name, seed, brush, dye) {
  // Two scenes may paint at the same time during a crossing.
  const canvas = Object.assign(document.createElement('canvas'), { width: COLS * FINE, height: ROWS * FINE });
  const c = ready(canvas, FINE);
  yield* book[name](c, random(seed), brush, dye);
  frame(c);
  yield;
  const art = c.getImageData(0, 0, COLS * FINE, ROWS * FINE).data;
  yield* engrave(art);
  const cells = yield* weigh(art, FINE);
  for (let i = 3; i < cells.length; i += 4) cells[i] = 255;
  canvas.width = canvas.height = 0;
  return Object.assign(cells, { art: new Uint8Array(art.buffer) });
}
export const paint = (...picture) => finish(painting(...picture));
// For a moving picture with one color to a domino (domino-tiger.js), shown as an
// old enamel and not in poster paint.
export const grain = (c, scale) => {
  const cells = finish(weigh(c.getImageData(0, 0, COLS * scale, ROWS * scale).data, scale));
  for (let i = 0; i < cells.length; i += 4) cells[i + 3] = min(200, cells[i + 3]);
  return cells;
};

// What the standing field shows: a seal in gold leaf, drawn one point to a
// domino. Bytes from 0, bare, to 255.
export function sealOf(turn) {
  const c = sheet(4);
  const gild = (width, tone = 1) => {
    c.strokeStyle = `rgba(255,255,255,${tone})`;
    c.lineWidth = width;
  };
  const ring = (x, y, r, width, tone) => {
    gild(width, tone);
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
  };
  const [x, y] = [COLS / 2, ROWS / 2];
  ring(x, y, 31, 1.6);
  ring(x, y, 25.4, 1);
  ring(x, y, 9.4, 1.3);
  // A star of seven in one stroke.
  gild(1.5);
  c.beginPath();
  for (let i = 0; i <= 7; i++) {
    const a = -PI / 2 + ((3 * i) % 7) * (TAU / 7);
    c.lineTo(x + 25 * cos(a), y + 25 * sin(a));
  }
  c.stroke();
  oval(c, '#fff', x, y, 4.6);
  oval(c, '#000', x + 1.6 * cos(turn), y + 1.6 * sin(turn), 3.7);
  // Signs between the rings.
  for (let i = 0; i < 28; i++) {
    const a = (TAU * i) / 28 + turn;
    const at = (r, b) => [x + r * cos(a + b), y + r * sin(a + b)];
    if (i % 4 === 0) ring(...at(28.2, 0), 1.5, 0.8);
    else
      line(c, '#fff', 0.9, [at(26.8, 0.03 * ((i % 3) - 1)), at(28.2, 0.05 * ((i % 5) - 2)), at(29.6, -0.03 * ((i % 3) - 1))]);
  }
  for (const s of sides) {
    // The moon at both hands, waxing and waning, and rays from the seal.
    for (const [d, r, k] of [
      [39, 4.4, 0],
      [47.6, 3.2, 1.7],
      [54, 2.2, 1.6],
    ]) {
      oval(c, '#fff', x + s * d, y, r);
      if (k) oval(c, '#000', x + s * (d - k), y, r * 0.86);
    }
    for (const v of sides)
      for (let i = 0; i < 5; i++) {
        const a = 0.34 + 0.115 * i;
        line(c, `rgba(255,255,255,${i % 2 ? 0.55 : 1})`, i % 2 ? 0.8 : 1.3, [
          [x + s * 34 * cos(a), y + v * 34 * sin(a)],
          [x + s * (i % 2 ? 46 : 56) * cos(a), y + v * (i % 2 ? 46 : 56) * sin(a)],
        ]);
      }
  }
  gild(1.3);
  c.strokeRect(1.5, 1.5, COLS - 3, ROWS - 3);
  const fine = c.getImageData(0, 0, 4 * COLS, 4 * ROWS).data,
    out = new Uint8Array(4 * COLS * ROWS);
  for (let j = 0; j < 4 * ROWS; j++)
    for (let i = 0; i < 4 * COLS; i++) out[4 * ((j >> 2) * COLS + (i >> 2))] += fine[4 * (4 * j * COLS + i)] / 16.01;
  return out;
}

// Fine lines follow the light, wide in the dark and gone in the bright, as in
// an old copper plate.
export function* engrave(art, fine = FINE) {
  const wide = COLS * fine,
    high = ROWS * fine;
  // First the steps along the edges of the carved shapes are rubbed down.
  for (const [n, m, step, jump] of [
    [high, wide, 4, 4 * wide],
    [wide, high, 4 * wide, 4],
  ])
    for (let j = 0; j < n; j++) {
      if (j % 48 === 0) yield;
      for (let k = 0; k < 3; k++) {
        let o = j * jump + k,
          before = art[o];
        for (let i = 0; i + 1 < m; i++, o += step) {
          const here = art[o];
          art[o] = (before + 4 * here + art[o + step]) / 6 + 0.5;
          before = here;
        }
      }
    }
  const drift = rows(wide, (0.02 * FINE) / fine),
    dust = rows(wide, 0.9);
  for (let y = 0; y < high; y++) {
    if (y % 16 === 0) yield;
    const slow = drift(y),
      fast = dust(y);
    for (let x = 0; x < wide; x++) {
      const o = 4 * (y * wide + x);
      const l = (0.3 * art[o] + 0.59 * art[o + 1] + 0.11 * art[o + 2]) / 255;
      const bend = 5 * slow[x] + 7 * l;
      const cut = 0.5 + 0.5 * sin(((x * 0.42 + y) * 1.15 * FINE) / fine + bend);
      const k = 1 - 0.34 * smooth(0.25 + 0.9 * l, 0.75 + 0.9 * l, cut);
      const sand = 0.93 + 0.14 * fast[x];
      for (let j = 0; j < 3; j++) art[o + j] = clamp(art[o + j] * k * sand, 0, 255);
      art[o + 3] = 255;
    }
  }
}

function* weigh(fine, scale) {
  const soft = new Float32Array(COLS * ROWS * 3);
  for (let y = 0; y < ROWS * scale; y++) {
    if (y % 68 === 0) yield;
    for (let x = 0; x < COLS * scale; x++) {
      const k = 3 * (((y / scale) | 0) * COLS + ((x / scale) | 0)),
        i = 4 * (y * COLS * scale + x);
      for (let j = 0; j < 3; j++) soft[k + j] += fine[i + j] / (scale * scale);
    }
  }
  yield;
  // A little more bite at the edges, as each pixel is a separate thing.
  const out = new Uint8Array(COLS * ROWS * 4);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const at = (u, v, j) => soft[3 * (clamp(v, 0, ROWS - 1) * COLS + clamp(u, 0, COLS - 1)) + j];
      const o = 4 * (y * COLS + x);
      for (let j = 0; j < 3; j++) {
        const around = (at(x - 1, y, j) + at(x + 1, y, j) + at(x, y - 1, j) + at(x, y + 1, j)) / 4;
        out[o + j] = clamp(at(x, y, j) + 0.42 * (at(x, y, j) - around), 0, 255);
      }
      out[o + 3] = 0.3 * out[o] + 0.59 * out[o + 1] + 0.11 * out[o + 2];
    }
  return out;
}
