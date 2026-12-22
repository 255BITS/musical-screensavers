// Where the petals of a flower go when it has a face: the skin lies like a dahlia round the nose, and each feature is a
// petal or two of the second color. Units: 1 is half the height of the frame.
import { clamp, mix, smooth, TAU } from '../random.js';

export const petals = 356;
// How many of them, from the middle out, take part in the face.
export const inner = 262;
const golden = TAU * 0.381966;
const least = 0.03,
  growth = Math.log(2.7 / least) / petals;
export const stride = 16;
const { abs, cos, exp, hypot, max, min, sin, sqrt } = Math;

// Layout of one petal: foot and length, direction and half width, normal and
// cup, then curl, bend, point and shade. Hue is packed with the shade: below 1
// the first color, above 1 the second.
export function put(
  out,
  i,
  [x, y, z],
  long,
  [dx, dy, dz],
  wide,
  [nx, ny, nz],
  cup,
  curl,
  bend,
  sharp,
  shade,
) {
  const k = i * stride;
  out[k] = x;
  out[k + 1] = y;
  out[k + 2] = z;
  out[k + 3] = long;
  out[k + 4] = dx;
  out[k + 5] = dy;
  out[k + 6] = dz;
  out[k + 7] = wide;
  out[k + 8] = nx;
  out[k + 9] = ny;
  out[k + 10] = nz;
  out[k + 11] = cup;
  out[k + 12] = curl;
  out[k + 13] = bend;
  out[k + 14] = sharp;
  out[k + 15] = shade;
}

// The flower. Petals are born in the middle and move outward for ever. ranks
// receives how far out each one is.
export function flower(out, ranks, { phase, open, hand, flutter }) {
  for (let i = 0; i < petals; i++) {
    const n = i + petals * Math.floor((phase - i) / petals);
    const rank = phase - n;
    ranks[i] = rank;
    const r = least * exp(rank * growth),
      far = smooth(0.02, 1.1, r);
    const a = hand * n * golden,
      c = cos(a),
      s = sin(a);
    const shut = 1 - open * (0.25 + 0.75 * smooth(0, 0.75, open * 1.7 - 0.7 * (1 - far)));
    const rise = mix(1.32 - 1.08 * far, 1.5, shut) + flutter * sin(n * 1.7 + 0.1 * phase) * 0.08;
    const reach = r * mix(1, 0.3, shut),
      grow = smooth(0, 9, rank);
    const cr = cos(rise),
      sr = sin(rise);
    put(
      out,
      i,
      [reach * c * 0.72, reach * s * 0.72, 0.3 - 0.42 * min(r, 1.5) - 0.0006 * rank],
      0.68 * r * grow,
      [c * cr, s * cr, sr],
      0.235 * r * grow,
      [-c * sr, -s * sr, cr],
      0.5 + 0.4 * shut,
      mix(-0.75 * far + 0.25, 1.15, shut),
      0,
      0.5,
      // The mane is of the second color, the heart of the first.
      0.35 + 0.6 * smooth(0.1, 0.7, r) + smooth(0.62, 0.72, r) * 0.3,
    );
  }
}

export const eyeAt = { x: 0.205, y: 0.115, r: 0.088 };
const bump = (x, y, cx, cy, rx, ry) => exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
// The relief that the petals lie on.
export function relief(x, y) {
  const u = abs(x);
  const dome = 0.46 * sqrt(max(0.02, 1 - (x / 0.66) ** 2 - ((y + 0.02) / 0.84) ** 2));
  const ridge = 0.11 * exp(-((x / 0.06) ** 2)) * smooth(0.3, 0.05, y) * smooth(-0.2, -0.1, y);
  return (
    dome +
    ridge +
    0.05 * bump(x, y, 0, -0.1, 0.07, 0.06) -
    0.085 * bump(u, y, eyeAt.x, eyeAt.y, 0.13, 0.09) +
    0.05 * bump(u, y, 0.2, 0.28, 0.16, 0.06) +
    0.065 * bump(u, y, 0.29, -0.1, 0.13, 0.12) +
    0.05 * bump(x, y, 0, -0.31, 0.15, 0.09) +
    0.05 * bump(x, y, 0, -0.52, 0.11, 0.09)
  );
}
const unit = ([x, y, z]) => {
  const l = hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
export function normalAt(x, y) {
  const e = 0.02;
  return unit([
    (relief(x - e, y) - relief(x + e, y)) / (2 * e),
    (relief(x, y - e) - relief(x, y + e)) / (2 * e),
    1,
  ]);
}
// A direction in the picture, laid flat on the relief and raised a little.
const along = ([dx, dy], n, lift) => {
  const d = dx * n[0] + dy * n[1];
  const v = unit([dx - d * n[0], dy - d * n[1], -d * n[2]]);
  return unit(v.map((k, i) => k + lift * n[i]));
};

// The skin does not change: worked out once.
const skin = [];
const rows = [
  [0.09, 9, 0.11],
  [0.15, 13, 0.12],
  [0.22, 17, 0.125],
  [0.3, 20, 0.14],
  [0.38, 23, 0.155],
  [0.46, 25, 0.18],
  [0.54, 25, 0.22],
  [0.6, 25, 0.29],
];
rows.forEach(([r, count, long], row) => {
  for (let j = 0; j < count; j++) {
    const a = (TAU * (j + 0.5 * (row & 1))) / count + 0.02,
      x = 0.8 * r * cos(a),
      y = r * 1.02 * sin(a) - 0.01;
    // Leave the eyes, the nose and the mouth free.
    const eye = hypot((abs(x) - eyeAt.x) / 0.085, (y - eyeAt.y) / 0.07),
      mouth = hypot(x / 0.13, (y + 0.31) / 0.05);
    const nose = abs(x) < 0.045 && y > -0.13 && y < 0.17;
    if (eye < 1 || mouth < 1 || nose) continue;
    const l = hypot(x, y - 0.02);
    skin.push({ x, y, d: [x / l, (y - 0.02) / l], long, wide: long * (0.44 - 0.013 * row), row });
  }
});

// Whose face it is. lids: color of the eyelids, whiskers and beard: petals.
export const people = [
  { name: 'flora', lashes: 1, whiskers: 0, beard: 0, brow: 0.8, cheeks: 1, eye: 1 },
  { name: 'king', lashes: 0, whiskers: 1, beard: 1, brow: 1.35, cheeks: 0.85, eye: 0.92 },
  { name: 'child', lashes: 0.6, whiskers: 0, beard: 0, brow: 0.62, cheeks: 1.28, eye: 1.14 },
  { name: 'cook', lashes: 0, whiskers: 1.25, beard: 0, brow: 1.1, cheeks: 1.15, eye: 0.95 },
];

// Every petal of the face for one moment. lid: 0 shut, 1 wide awake. mouth: 0
// closed, 1 a round o. Returns how many there are.
export function face(out, who, { lid, squint = 0, mouth, brow, smile, puff = 0 }) {
  let i = 0;
  const jaw = 0.13 * mouth;
  // Skin near the mouth makes way for it.
  const place = (x, y) => {
    const below = smooth(-0.14, -0.42, y);
    const dy = y + 0.31 + 0.5 * jaw,
      near = exp(-((x / 0.2) ** 2) - (dy / 0.2) ** 2);
    return [
      x * (1 + 0.24 * mouth * near),
      y - jaw * below + 0.05 * mouth * near * Math.sign(dy) * (1 - below),
      near,
    ];
  };
  for (const { x, y, d, long, wide, row } of skin) {
    const [px, py, near] = place(x, y),
      n = normalAt(x, y);
    const cheek = 1 + 0.16 * puff * bump(abs(x), y, 0.27, -0.14, 0.14, 0.14);
    put(
      out,
      i++,
      [px, py, relief(x, y) * cheek - 0.007 * row - 0.012],
      long * (1 + 0.5 * mouth * near),
      along(d, n, 0.17),
      wide,
      n,
      -0.22,
      -0.24,
      0,
      0.3,
      0.66 + 0.035 * row,
    );
  }
  // Cheeks: a rose on each.
  for (const s of [1, -1])
    for (let k = 0; k < 8; k++) {
      const a = k * 2.4 + 0.5,
        r = 0.0045 * k,
        cx = 0.3 + 0.012 * smile,
        cy = -0.12 + 0.035 * smile + 0.02 * mouth;
      const n = normalAt(cx, cy),
        size = who.cheeks * (0.05 + 0.0088 * k) * (1 + 0.35 * puff);
      const dir = [cos(a), sin(a)],
        lift = 0.8 - 0.09 * k;
      const d = along(dir, n, lift);
      put(
        out,
        i++,
        [s * (cx + r * dir[0]), cy + r * dir[1], relief(cx, cy) + 0.035 + 0.05 * puff - 0.004 * k],
        size,
        [s * d[0], d[1], d[2]],
        size * 0.8,
        unit([s * (n[0] - lift * dir[0]), n[1] - lift * dir[1], n[2]]),
        0.35,
        0.5,
        0,
        0.24,
        1.022 + 0.004 * (k & 1),
      );
    }
  // Eyes. Each lid is one petal that is wrapped round the ball.
  const { x: ex, y: ey } = eyeAt,
    er = eyeAt.r * who.eye;
  const ez = eyeDepth();
  const shut = 1 - lid;
  for (const s of [1, -1]) {
    const top = 1.02 + 0.98 * clamp(shut + 0.5 * squint - 0.2 * brow * lid, -0.3, 1),
      low = 0.62 + 0.4 * squint + 0.3 * smile;
    const r = er * 1.1;
    put(
      out,
      i++,
      [s * ex, ey + r * cos(0.55), ez - r * sin(0.55)],
      r * (top + 0.55),
      [0, sin(0.55), cos(0.55)],
      er * 1.32,
      [0, cos(0.55), -sin(0.55)],
      -0.42,
      -(top + 0.55),
      0,
      0.16,
      1.62,
    );
    put(
      out,
      i++,
      [s * ex, ey - r * cos(0.5), ez - r * sin(0.5)],
      r * (low + 0.5),
      [0, -sin(0.5), cos(0.5)],
      er * 1.28,
      [0, -cos(0.5), -sin(0.5)],
      -0.42,
      -(low + 0.5),
      0,
      0.16,
      0.9,
    );
    // Lashes stand on the edge of the lid.
    for (let k = 0; k < 5; k++) {
      const f = (k - 2) / 2,
        a = top,
        y = ey + r * cos(a) * (1 - 0.18 * f * f) - 0.01 * f * f,
        z = ez + r * sin(a) * (1 - 0.3 * f * f) + 0.006;
      const up = mix(-0.55, 0.55, lid);
      put(
        out,
        i++,
        [s * ex + 0.92 * f * er, y, z],
        who.lashes * 0.075,
        unit([0.75 * f, up, 0.75]),
        0.011,
        unit([0, 0.8, -up + 0.2]),
        0,
        0.9 * (lid > 0.5 ? 1 : -1),
        0,
        0.8,
        1.95,
      );
    }
    // Brows.
    for (let k = 0; k < 4; k++) {
      const u = 0.075 + k * 0.073,
        arch = 0.265 + 0.05 * sin((u / 0.36) * 2.6) + brow * 0.055 + 0.02 * squint * (k - 2);
      const n = normalAt(u, arch - 0.02);
      const d = along([1, 0.5 - 0.34 * k], n, 0.12);
      put(
        out,
        i++,
        [s * u, arch, relief(u, arch - 0.02) + 0.035 + 0.006 * k],
        0.135,
        [s * d[0], d[1], d[2]],
        0.021 * who.brow,
        [s * n[0], n[1], n[2]],
        -0.4,
        -0.3,
        0,
        0.62,
        1.86,
      );
    }
  }
  // The nose: one long petal folded over the ridge, and the wings.
  put(
    out,
    i++,
    [0, 0.21, relief(0, 0.21) + 0.022],
    0.335,
    unit([0, -1, 0.3]),
    0.056,
    unit([0, 0.3, 1]),
    -0.5,
    -0.32,
    0,
    0.12,
    0.98,
  );
  for (const s of [1, -1])
    put(
      out,
      i++,
      [s * 0.012, -0.075, relief(0.02, -0.09) + 0.012],
      0.085,
      unit([s * 0.85, -0.5, -0.1]),
      0.036,
      unit([s * 0.3, -0.1, 1]),
      -0.7,
      -0.9,
      0,
      0.18,
      0.92,
    );
  put(
    out,
    i++,
    [0, -0.075, relief(0, -0.09) + 0.03],
    0.074,
    unit([0, -0.7, 0.25]),
    0.04,
    unit([0, 0.3, 1]),
    -0.7,
    -1.3,
    0,
    0.14,
    1,
  );
  // Lips. Two petals above and two below reach from the middle to the corner.
  const corner = [0.135 * (1 - 0.18 * mouth) + 0.035 * smile, -0.31 - 0.45 * jaw + 0.028 * smile],
    upper = -0.292 + 0.03 * mouth,
    lower = -0.33 - 1.05 * jaw;
  const lz = 0.53;
  for (const s of [1, -1]) {
    const reach = (y, wide, bend, z) => {
      const dx = corner[0] + 0.012,
        dy = corner[1] - y;
      put(
        out,
        i++,
        [-s * 0.012, y, z],
        hypot(dx, dy) * 1.06,
        unit([s * dx, dy, -0.42 * dx]),
        wide,
        unit([0, 0, 1]),
        -0.7,
        -0.35,
        s * bend,
        0.5,
        1.4,
      );
    };
    reach(upper, 0.034, 0.012 + 0.036 * mouth, lz + 0.012);
    reach(lower, 0.044, -0.016 - 0.042 * mouth, lz);
  }
  // Chin.
  for (let k = 0; k < 3; k++)
    put(
      out,
      i++,
      [0.05 * (k - 1), -0.45 - jaw - 0.01 * (k % 2), relief(0, -0.47) + 0.02 + 0.01 * (k % 2)],
      0.13,
      unit([0.35 * (k - 1), -1, -0.12]),
      0.062,
      unit([0.2 * (k - 1), -0.1, 1]),
      -0.45,
      -0.8,
      0,
      0.2,
      0.96,
    );
  // Whiskers and beard.
  for (const s of [1, -1])
    for (let k = 0; k < 4; k++) {
      const w = who.whiskers;
      put(
        out,
        i++,
        [s * (0.02 + 0.012 * k), -0.2 - 0.014 * k, 0.585 - 0.008 * k],
        w * (0.25 - 0.03 * k),
        unit([s, -0.2 - 0.24 * k + 0.25 * smile, -0.3]),
        0.03 * w,
        unit([s * 0.3, 0.1, 1]),
        -0.4,
        -0.4,
        s * (0.06 + 0.01 * k),
        0.68,
        1.8,
      );
    }
  for (let k = 0; k < 11; k++) {
    const f = (k - 5) / 5,
      lay = k & 1;
    put(
      out,
      i++,
      [0.3 * f, -0.43 - jaw + 0.17 * f * f - 0.03 * lay, relief(0.3 * f, -0.46) + 0.035 - 0.02 * lay],
      who.beard * (0.36 - 0.1 * f * f),
      unit([0.55 * f, -1, -0.05]),
      0.055 * who.beard,
      unit([0.3 * f, -0.05, 1]),
      -0.3,
      0.35 * (lay ? 1 : -1),
      0.03 * f,
      0.7,
      1.72 + 0.1 * lay,
    );
  }
  return i;
}
export const eyeDepth = () => relief(eyeAt.x, eyeAt.y) - 0.012;
