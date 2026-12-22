// The flower with a face, cut from paper.
import { clamp, mix, smooth, TAU } from '../random.js';
import { rosette } from './encounters.js';
import { eyeAt, face, flower, inner, people, petals, stride } from './vault-face.js';

const pairs = [
  ['#e0583c', '#ffcfa6', '#7a5be0', '#35187a'],
  ['#d98a22', '#ffe6ac', '#d23a5e', '#6a1030'],
  ['#d8447e', '#ffcfe0', '#2f8fb0', '#0b4668'],
];
const open = new Float32Array(petals * stride),
  mask = new Float32Array(petals * stride),
  ranks = new Float32Array(petals);

// One leaf, seen from the front.
function leaf(c, a, k, q, tint, edge) {
  const at = (j) => mix(a[k * stride + j], mask[k * stride + j] ?? 0, q);
  const x = at(0),
    y = at(1),
    long = at(3),
    wide = at(7) * 1.25;
  const dx = at(4) * long,
    dy = at(5) * long,
    l = Math.hypot(dx, dy) || 1,
    nx = (-dy / l) * wide,
    ny = (dx / l) * wide;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(
    x + 0.3 * dx + nx,
    y + 0.3 * dy + ny,
    x + 0.95 * dx + nx,
    y + 0.95 * dy + ny,
    x + dx,
    y + dy,
  );
  c.bezierCurveTo(x + 0.95 * dx - nx, y + 0.95 * dy - ny, x + 0.3 * dx - nx, y + 0.3 * dy - ny, x, y);
  c.fillStyle = tint;
  c.fill();
  c.strokeStyle = edge;
  c.stroke();
}

export function vault({ stroke: touch, c, t, a, m, design, w, h }) {
  const time = t / 22 + 0.1 * a[9][0],
    lap = Math.floor(time),
    k = time - lap;
  const { hand, sectors } = rosette(design);
  const [deep, pale, second, dark] = pairs[(sectors + lap) % pairs.length],
    who = people[(sectors + lap) % people.length];
  const made = smooth(0.2, 0.34, k),
    awake = smooth(0.38, 0.44, k),
    gulp = smooth(0.86, 0.97, k);
  const phase = 60 * Math.min(k, 0.2) * (1 + touch.part(0, 0.5, 0) * 0.02);
  flower(open, ranks, { phase: 400 + phase, open: smooth(-0.02, 0.1, k), hand, flutter: 1 });
  const voice = clamp(0.2 + 0.9 * m[5] + 0.5 * touch.part(1, 0.3, 0.5));
  const mouth = mix(awake * voice, 1.1, gulp),
    wink = Math.max(0, Math.sin(t * 1.3) * 40 - 39);
  const many = face(mask, who, { lid: awake * (1 - wink), mouth, brow: 0.4 * voice, smile: 0.5 * awake });
  c.fillStyle = dark;
  c.fillRect(-w, -h, 2 * w, 2 * h);
  c.save();
  // At last it falls into the mouth.
  const scale = 0.98 * Math.max(h, 0.62 * w) * Math.exp(2.6 * gulp * gulp);
  c.scale(scale, -scale);
  c.translate(0, 0.4 * gulp);
  c.rotate(0.05 * Math.sin(0.5 * t) * (1 - gulp));
  c.lineWidth = 0.004;
  const order = Array.from({ length: petals }, (_, i) => i).sort((i, j) => ranks[j] - ranks[i]);
  for (const i of order) {
    const heart = ranks[i] < inner;
    if (heart && made > 0.97) break;
    leaf(c, open, i, 0, heart ? pale : second, heart ? deep : dark);
  }
  if (made > 0) {
    c.globalAlpha = made;
    const depth = (i) => mask[i * stride + 2] + 0.02 * (mask[i * stride + 15] > 1);
    const eyes = () => {
      for (const s of [1, -1]) {
        for (const [r, tint] of [
          [0.088, '#fff4e6'],
          [0.066, second],
          [0.036, '#120812'],
        ]) {
          c.beginPath();
          c.arc(s * eyeAt.x + 0.012 * Math.sin(0.6 * t), eyeAt.y, r * who.eye, 0, TAU);
          c.fillStyle = tint;
          c.fill();
        }
      }
      c.beginPath();
      c.ellipse(0, -0.31 - 0.06 * mouth, 0.11, 0.012 + 0.1 * mouth, 0, 0, TAU);
      c.fillStyle = '#12060f';
      c.fill();
    };
    c.beginPath();
    c.ellipse(0, 0, 0.56, 0.68, 0, 0, TAU);
    c.fillStyle = deep;
    c.fill();
    const list = Array.from({ length: many }, (_, i) => i);
    const isSkin = (i) => mask[i * stride + 15] < 0.95 && mask[i * stride + 11] === mask[11];
    const skin = list.filter(isSkin).sort((i, j) => depth(i) - depth(j));
    for (const i of skin) leaf(c, mask, i, 0, pale, deep);
    eyes();
    for (const i of list)
      if (!isSkin(i)) {
        const hue = mask[i * stride + 15];
        leaf(
          c,
          mask,
          i,
          0,
          hue < 1 ? pale : hue < 1.1 ? deep : hue < 1.7 ? second : dark,
          hue < 1 ? deep : dark,
        );
      }
    c.globalAlpha = 1;
  }
  c.restore();
}
