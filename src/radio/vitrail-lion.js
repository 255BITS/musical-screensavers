// The lion of the window, full face, cut the way a glazier would cut it: along the brow, the
// long nose and the cheekbones, with locks of the mane that grow out of the face itself.
import { mix } from '../random.js';

const { cos, sin, PI } = Math;
export const lead = '#000000';

// The slit of its left eye: a lens that rises toward the ear. The iris is drawn by the light.
export const eye = { at: [0.158, 0.122], slant: 0.36, long: 0.094, up: 0.05, down: 0.036 };
const lens = (n = 9) => {
  const { at, slant, long, up, down } = eye,
    points = [];
  for (let i = 0; i < 2 * n; i++) {
    const top = i < n,
      u = top ? -1 + (2 * i) / n : 1 - (2 * (i - n)) / n,
      v = (top ? up : -down) * (1 - u * u);
    points.push([
      at[0] + cos(slant) * u * long - sin(slant) * v,
      at[1] + sin(slant) * u * long + cos(slant) * v,
    ]);
  }
  return points;
};

export function* lion({ c, trace, pane, both, wire }) {
  const amber = '#f79a1c',
    gold = '#ffbe3c',
    straw = '#ffe3a0',
    pale = '#ffd272',
    honey = '#ee7d14',
    rust = '#c9480f',
    wine = '#8e1c1e';
  const mirror = (points) => points.map(([x, y]) => [-x, y]);
  // A lock that bends twice and ends in a point.
  const lock = (x, y, a, long, wide, bend, tint, vein) => {
    const left = [],
      right = [],
      spine = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 6,
        s = bend * (sin(PI * 1.25 * u) * 0.16 + 0.05 * u) * long,
        w = wide * (1 - u) ** 0.8 * (0.66 + 1.2 * u);
      const px = x + cos(a) * long * u - sin(a) * s,
        py = y + sin(a) * long * u + cos(a) * s;
      spine.push([px, py]);
      left.push([px - sin(a) * w, py + cos(a) * w]);
      right.push([px + sin(a) * w, py - cos(a) * w]);
    }
    pane([...left, ...right.reverse().slice(1)], tint, 0.012);
    // A lighter heart painted down the middle of it.
    c.strokeStyle = vein;
    c.lineWidth = wide * 0.42;
    c.globalAlpha = 0.55;
    c.beginPath();
    spine.slice(1, 5).forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.stroke();
    c.globalAlpha = 1;
  };
  // Three rows of them, the outer ones first. They part on the crown and meet under the chin.
  const row = function* (n, rx, ry, cy, long, wide, tints, off) {
    for (let i = 0; i < n; i++) {
      if (i % 5 === 4) yield;
      for (const s of [1, -1]) {
        const k = (i + off) / n,
          a = PI / 2 - PI * k,
          low = 0.5 - 0.5 * sin(a),
          x = rx * cos(a),
          y = cy + ry * sin(a);
        const out = a - 0.42 * cos(a) * (0.3 + low),
          tint = tints[(i * 2 + (i % 3)) % tints.length];
        lock(
          s * x,
          y,
          s > 0 ? out : PI - out,
          long * (0.86 + 0.24 * ((i * 0.618) % 1) + 0.12 * low),
          wide,
          s * (0.7 + 0.5 * ((i * 0.37) % 1)),
          tint,
          i % 2 ? gold : pale,
        );
      }
    }
    yield;
  };
  yield* row(17, 0.29, 0.34, 0.02, 0.33, 0.052, [wine, rust, '#b0300f'], 0.5);
  yield* row(16, 0.28, 0.33, 0.0, 0.27, 0.048, [rust, honey, '#d95a10'], 0.3);

  // Ears, low and round, half in the mane.
  both(
    [
      [0.215, 0.36],
      [0.225, 0.47],
      [0.29, 0.525],
      [0.365, 0.495],
      [0.385, 0.4],
      [0.33, 0.3],
    ],
    honey,
    0.016,
  );
  both(
    [
      [0.255, 0.375],
      [0.265, 0.45],
      [0.31, 0.482],
      [0.348, 0.45],
      [0.348, 0.39],
      [0.31, 0.33],
    ],
    '#7a1f16',
    0.01,
  );
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++)
      lock(
        s * (0.25 + 0.03 * i),
        0.345 - 0.012 * i,
        PI / 2 - s * (0.35 + 0.16 * i),
        0.12,
        0.018,
        0.5 * s,
        pale,
        straw,
      );

  // Cheeks that run down to the jaw.
  both(
    [
      [0.235, 0.235],
      [0.3, 0.27],
      [0.335, 0.16],
      [0.335, 0.02],
      [0.29, -0.14],
      [0.215, -0.25],
      [0.225, -0.13],
      [0.25, 0.0],
      [0.262, 0.13],
    ],
    '#dd6410',
    0.013,
  );
  both(
    [
      [0.215, -0.25],
      [0.29, -0.14],
      [0.272, -0.285],
      [0.19, -0.41],
      [0.11, -0.44],
      [0.13, -0.35],
      [0.19, -0.3],
    ],
    rust,
    0.013,
  );
  both(
    [
      [0.074, 0.05],
      [0.13, 0.068],
      [0.21, 0.108],
      [0.262, 0.15],
      [0.25, 0.0],
      [0.222, -0.13],
      [0.15, -0.085],
      [0.098, -0.075],
    ],
    amber,
    0.013,
  );
  both(
    [
      [0.074, 0.05],
      [0.13, 0.068],
      [0.185, 0.095],
      [0.17, 0.0],
      [0.135, -0.075],
      [0.098, -0.075],
    ],
    gold,
    0.01,
  );
  // The crown of the head.
  both(
    [
      [0, 0.47],
      [0.11, 0.465],
      [0.2, 0.42],
      [0.285, 0.31],
      [0.215, 0.305],
      [0.13, 0.275],
      [0.07, 0.3],
    ],
    honey,
    0.013,
  );
  both(
    [
      [0, 0.47],
      [0.075, 0.45],
      [0.105, 0.37],
      [0.085, 0.275],
      [0.05, 0.235],
      [0.02, 0.33],
    ],
    amber,
    0.011,
  );
  pane(
    [
      [0, 0.47],
      [0.04, 0.38],
      [0.045, 0.27],
      [0, 0.19],
      [-0.045, 0.27],
      [-0.04, 0.38],
    ],
    pale,
    0.012,
  );
  yield* row(13, 0.262, 0.345, 0.03, 0.17, 0.04, [amber, honey, '#e0640f', gold], 0.5);
  // The brow hangs over the eyes like a roof. It is what makes it a king.
  both(
    [
      [0.03, 0.165],
      [0.055, 0.235],
      [0.12, 0.278],
      [0.21, 0.302],
      [0.3, 0.29],
      [0.258, 0.225],
      [0.17, 0.188],
      [0.085, 0.128],
      [0.05, 0.1],
    ],
    straw,
    0.014,
  );
  // The nose, long and broad and nearly straight.
  both(
    [
      [0.03, 0.165],
      [0.05, 0.1],
      [0.074, 0.05],
      [0.098, -0.075],
      [0.05, -0.07],
      [0.034, 0.04],
    ],
    '#e8780f',
    0.011,
  );
  pane(
    [
      [0, 0.2],
      [0.034, 0.15],
      [0.036, 0.04],
      [0.056, -0.068],
      [0, -0.058],
      [-0.056, -0.068],
      [-0.036, 0.04],
      [-0.034, 0.15],
    ],
    straw,
    0.011,
  );
  for (const s of [1, -1]) {
    const slit = s > 0 ? lens() : mirror(lens());
    pane(slit, '#f7b32a', 0.024, true);
    // The dark tear that runs from the corner of the eye down to the lip.
    c.fillStyle = lead;
    trace(
      [
        [0.078, 0.104],
        [0.098, 0.082],
        [0.082, 0.04],
        [0.088, -0.03],
        [0.07, 0.03],
        [0.066, 0.078],
      ].map(([x, y]) => [s * x, y]),
    );
    c.fill();
  }
  yield;
  // Chin and beard, in locks as well.
  for (let i = 0; i < 4; i++)
    for (const s of [1, -1])
      lock(
        s * (0.125 - 0.04 * i),
        -0.4 - 0.022 * i,
        -PI / 2 + s * (0.42 - 0.13 * i),
        0.15 + 0.012 * i,
        0.03,
        0.5 * s * (i % 2 ? -1 : 1),
        i % 2 ? pale : amber,
        straw,
      );
  pane(
    [
      [0, -0.325],
      [0.075, -0.345],
      [0.135, -0.335],
      [0.125, -0.41],
      [0.07, -0.465],
      [0, -0.485],
      [-0.07, -0.465],
      [-0.125, -0.41],
      [-0.135, -0.335],
      [-0.075, -0.345],
    ],
    '#c97a2e',
    0.01,
  );
  // A mouth that is shut, a dark line with the corners drawn down.
  pane(
    [
      [0, -0.262],
      [0.075, -0.312],
      [0.15, -0.318],
      [0.2, -0.29],
      [0.16, -0.345],
      [0.075, -0.356],
      [0, -0.332],
      [-0.075, -0.356],
      [-0.16, -0.345],
      [-0.2, -0.29],
      [-0.15, -0.318],
      [-0.075, -0.312],
    ],
    '#5a1016',
    0.01,
  );
  // Two long teeth over the lip.
  both(
    [
      [0.083, -0.305],
      [0.122, -0.312],
      [0.112, -0.352],
      [0.096, -0.398],
      [0.088, -0.352],
    ],
    '#f6dfa8',
    0.007,
  );
  // The muzzle in flat facets that fall away from the nose, like the planes of a helmet.
  both(
    [
      [0, -0.262],
      [0.07, -0.25],
      [0.14, -0.2],
      [0.212, -0.3],
      [0.14, -0.326],
      [0.07, -0.313],
    ],
    '#b0521c',
    0.008,
    true,
  );
  both(
    [
      [0.15, -0.1],
      [0.21, -0.118],
      [0.236, -0.205],
      [0.212, -0.3],
      [0.14, -0.2],
    ],
    '#cf7a26',
    0.008,
    true,
  );
  both(
    [
      [0, -0.178],
      [0.05, -0.158],
      [0.1, -0.115],
      [0.15, -0.1],
      [0.14, -0.2],
      [0.07, -0.25],
      [0, -0.262],
    ],
    '#eab35a',
    0.008,
    true,
  );
  pane(
    [
      [0, -0.056],
      [0.06, -0.066],
      [0.108, -0.072],
      [0.104, -0.112],
      [0.05, -0.155],
      [0, -0.182],
      [-0.05, -0.155],
      [-0.104, -0.112],
      [-0.108, -0.072],
      [-0.06, -0.066],
    ],
    '#a63a2c',
    0.015,
  );
  pane(
    [
      [0, -0.066],
      [0.055, -0.076],
      [0.05, -0.096],
      [0, -0.104],
      [-0.05, -0.096],
      [-0.055, -0.076],
    ],
    '#e07a5a',
    0,
  );
  c.fillStyle = lead;
  for (const s of [1, -1]) {
    trace(
      [
        [0.04, -0.128],
        [0.062, -0.108],
        [0.094, -0.102],
        [0.082, -0.122],
        [0.058, -0.138],
      ].map(([x, y]) => [s * x, y]),
    );
    c.fill();
  }
  wire(
    [
      [0, -0.176],
      [0, -0.266],
    ],
    0.011,
  );
  // Hairs scratched and painted on the glass before it was fired.
  c.strokeStyle = 'rgba(96,30,8,0.62)';
  const hair = (x, y, a, long, width = 0.0036) => {
    for (const s of [1, -1]) {
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(s * x, y);
      c.quadraticCurveTo(
        s * (x + 0.5 * long * cos(a) + 0.12 * long),
        y + 0.5 * long * sin(a),
        s * (x + long * cos(a)),
        y + long * sin(a),
      );
      c.stroke();
    }
  };
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    hair(0.215 + 0.03 * sin(2 * k), 0.08 - 0.28 * k, -0.35 - 0.7 * k, 0.06);
    hair(0.02 + 0.2 * k, 0.4 - 0.075 * k * k, mix(1.4, 0.6, k), 0.05);
    hair(0.07 + 0.2 * k, 0.232 + 0.05 * k, mix(1.1, 0.35, k), 0.034);
    hair(0.13 + 0.1 * k, 0.045 + 0.05 * k, -0.75, 0.045);
  }
  for (let i = 0; i < 5; i++) hair(0.012 + 0.009 * i, -0.36 - 0.012 * (i % 2), -1.45 + 0.12 * i, 0.07);
  // The short coat of the muzzle, laid back from the nose with a fine brush.
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      hair(0.045 + 0.13 * k + 0.008 * j, -0.17 - 0.034 * j + 0.03 * k, -0.62 - 0.12 * j, 0.034, 0.003);
    }
}
