// Seahorse valley on paper: a curled tail, small ones on its coil, and then
// the animal that the tail belongs to.
import { mix, smooth, TAU } from '../random.js';
import { apply, bones, cols, compose, perch, pose, seats } from './seahorse.js';

const choir = 12;
const poses = new Float32Array((choir + 1) * cols * 4);
const inks = [
  ['#4a230c', '#b9803c', '#ffe0a8'],
  ['#25164f', '#7d62b8', '#e6d8ff'],
];

function animal(c, place, row, generation, px) {
  const from = row * cols * 4,
    ink = inks[generation & 1],
    step = px > 260 ? 1 : px > 60 ? 4 : px > 20 ? 9 : 16;
  const at = (i, side) => {
    const k = from + 4 * i,
      b = bones[i],
      ring = 1 + 0.1 * Math.cos(TAU * (b.ring - 0.5));
    const r = (side > 0 ? b.back : -b.front) * poses[k + 3] * ring;
    return apply(place, poses[k] - r * Math.sin(poses[k + 2]), poses[k + 1] + r * Math.cos(poses[k + 2]));
  };
  c.beginPath();
  for (let i = 0; i < cols; i += step) c.lineTo(...at(i, 1));
  for (let i = cols - 1; i >= 0; i -= step) c.lineTo(...at(i, -1));
  c.closePath();
  c.fillStyle = ink[1];
  c.fill();
  const [x, y] = apply(place, poses[from], poses[from + 1]);
  const open = (poses[from + 3] - 0.42) / 0.58,
    s = mix(0.3, 1, open),
    a = poses[from + 2] + Math.PI + mix(1.2, 0.2, open);
  // Along the snout and up from it.
  const head = (u, v) => {
    const p = s * (u + 0.02),
      q = s * v;
    return apply(
      place,
      poses[from] + p * Math.cos(a) + q * Math.sin(a),
      poses[from + 1] + p * Math.sin(a) - q * Math.cos(a),
    );
  };
  c.beginPath();
  for (const [u, v] of [
    [-0.08, -0.02],
    [-0.06, 0.06],
    [-0.045, 0.14],
    [-0.02, 0.09],
    [0.03, 0.08],
    [0.09, 0.035],
    [0.26, 0.022],
    [0.29, 0.038],
    [0.29, -0.024],
    [0.26, -0.014],
    [0.1, -0.03],
    [0.04, -0.07],
    [-0.03, -0.07],
  ])
    c.lineTo(...head(u, v));
  c.closePath();
  c.fill();
  if (px < 34) return;
  // The rings of the armor.
  c.beginPath();
  let last = 0;
  for (let i = 1; i < cols; i++) {
    const n = Math.floor(bones[i].ring);
    if (n === last) continue;
    last = n;
    c.moveTo(...at(i, 1));
    c.lineTo(...at(i, -1));
  }
  c.strokeStyle = ink[0];
  c.lineWidth = Math.max(0.7, px * 0.011);
  c.stroke();
  c.beginPath();
  for (let i = 0; i < cols; i += step) c.lineTo(...at(i, 1));
  c.lineWidth *= 1.6;
  c.stroke();
  // Fronds of skin on the nape, the back and the brow.
  c.beginPath();
  for (const i of [9, 25, 41, 80]) {
    const k = from + 4 * i,
      a = poses[k + 2] + 1.05,
      r = bones[i].back * poses[k + 3],
      l = (i & 1 ? 0.13 : 0.09) * open;
    const x = poses[k] - r * Math.sin(poses[k + 2]),
      y = poses[k + 1] + r * Math.cos(poses[k + 2]);
    c.moveTo(...apply(place, x, y));
    c.lineTo(...apply(place, x + l * Math.cos(a), y + l * Math.sin(a)));
  }
  for (const [u, v] of [
    [-0.12, 0.19],
    [0.0, 0.18],
  ]) {
    c.moveTo(...head(-0.03, 0.07));
    c.lineTo(...head(u, v));
  }
  c.strokeStyle = ink[1];
  c.stroke();
  // A small dark eye with one light in it.
  const [ex, ey] = head(0.043, 0.021);
  c.beginPath();
  c.arc(ex, ey, 0.018 * s * px, 0, TAU);
  c.fillStyle = '#07060f';
  c.fill();
  c.beginPath();
  c.arc(ex - 0.005 * s * px, ey - 0.006 * s * px, 0.004 * s * px, 0, TAU);
  c.fillStyle = ink[2];
  c.fill();
}

export function julia({ stroke: touch, c, t, v, a, d, lightLevel, wash, w, h }) {
  const g = c.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, '#33238a');
  g.addColorStop(1, '#04030f');
  c.fillStyle = g;
  c.fillRect(-w, -h, 2 * w, 2 * h);
  // In to the coil, whose little ones unroll, and out to the whole animal.
  const time = 0.062 * t + 0.1 * a[0][2],
    n = Math.floor(time),
    k = time - n;
  const out = smooth(0.4, 0.58, k) * (1 - smooth(0.9, 1, k));
  for (let i = 0; i <= choir; i++) {
    const own = i === choir;
    const open = own ? 1 : smooth(0, 1, 26 * k - 0.6 * (choir - 1 - i) - 1) * (1 - smooth(0.93, 0.99, k));
    pose(poses, i * cols * 4, {
      open: Math.max(0, open - 0.16 * touch.part(1, i / choir, i / choir)),
      sway: 0.12 * Math.sin(t + i + d[i][1]) + 0.1 * wash[1],
      grip: 0.08 * Math.sin(0.7 * t + 2 * i),
    });
  }
  const from = choir * cols * 4,
    end = from + (cols - 1) * 4;
  const scale =
    Math.min(h, w) * Math.exp(mix(Math.log(3.4), Math.log(1.42), out)) * (1 + 0.03 * lightLevel[0]);
  const x = mix(poses[end], -0.08, out),
    y = mix(poses[end + 1], 0.48, out),
    lean = 0.09 * Math.sin(0.2 * t + v[4]);
  // The paper's y runs down, so the place is a mirrored one.
  const place = { mx: scale * Math.cos(lean), my: scale * Math.sin(lean), tx: 0, ty: 0, flip: -1 };
  const [cx, cy] = apply(place, x, y);
  place.tx = -cx;
  place.ty = -cy;
  for (let i = 0; i < seats.length; i++) {
    const one = compose(place, perch(poses, from, i)),
      size = Math.hypot(one.mx, one.my);
    if (size < 9) break;
    if (Math.hypot(one.tx, one.ty) > Math.hypot(w, h) + size) continue;
    const row = i % choir;
    if (size > 84)
      for (let j = 0; j < seats.length; j++) {
        const small = compose(one, perch(poses, row * cols * 4, j)),
          px = Math.hypot(small.mx, small.my);
        if (px < 11) break;
        animal(c, small, j % choir, n, px);
      }
    animal(c, one, row, n + 1, size);
  }
  animal(c, place, choir, n, scale);
}
