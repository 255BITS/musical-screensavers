// A strip of film in ink, every picture from another film, with a hare a little further on
// in its bound. One of them leaves its picture, and takes the moon of the silent film along.
import { clamp, mix, smooth, TAU, wrap } from '../random.js';
import { concourse } from './encounters.js';
import { gallop } from './redshift-hare.js';

const { cos, floor, min, PI, sin } = Math;
const apart = 640,
  cycle = 26;
// Sky, light and ground of the films. The first is the silent one, with the moon.
const films = [
  ['#1c1c20', '#e8e4d8', '#77746e'],
  ['#8a2430', '#ffd27a', '#b8451c'],
  ['#0b5a70', '#5fd8d8', '#bfae72'],
  ['#101a4a', '#5fe0b0', '#c9dcff'],
  ['#3a1350', '#ff86b4', '#241238'],
];
const orders = [
  [0, 1, 2, 3, 4],
  [0, 2, 4, 1, 3],
  [0, 3, 1, 4, 2],
];
// It is not pleased. specs: how far down its paper glasses are.
function moon(c, x, y, r, specs) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = '#e8e4d8';
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.fill();
  c.strokeStyle = c.fillStyle = '#2a2826';
  c.lineWidth = 0.07;
  c.lineCap = 'round';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(0.34 * s - 0.05, -0.16, 0.08, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(0.54 * s, -0.46);
    c.lineTo(0.16 * s, -0.34);
    c.stroke();
  }
  c.beginPath();
  c.arc(0, 0.12, 0.42, 0.18 * PI, 0.82 * PI);
  c.stroke();
  if (specs > 0) {
    c.globalAlpha *= specs;
    c.translate(0, -0.18 - 1.2 * (1 - specs));
    c.fillStyle = '#fff8ea';
    c.fillRect(-0.88, -0.3, 1.76, 0.6);
    c.fillStyle = '#e8402f';
    c.fillRect(-0.74, -0.2, 0.62, 0.4);
    c.fillStyle = '#2f9fe8';
    c.fillRect(0.12, -0.2, 0.62, 0.4);
  }
  c.restore();
}

// Limbs as strokes that get thinner. One unit is the radius of its head.
function hare(c, phase, size, [coat, pale, dark], fast) {
  const { spine, legs, skull } = gallop(phase);
  c.save();
  c.scale(size, -size);
  c.lineCap = c.lineJoin = 'round';
  const limb = (points, wide, color) => {
    c.strokeStyle = color;
    for (let i = 0; i < points.length - 1; i++)
      for (let k = 0; k < 6; k++) {
        const a = k / 6,
          b = (k + 1) / 6,
          at = (t, j) => mix(points[i][j], points[i + 1][j], t);
        c.lineWidth = 2 * mix(wide[i], wide[i + 1], a);
        c.beginPath();
        c.moveTo(at(a, 2), at(a, 1));
        c.lineTo(at(b, 2), at(b, 1));
        c.stroke();
      }
  };
  const ear = (back) => {
    const a = 0.25 + 0.85 * fast + back,
      [, y, z] = skull;
    limb(
      [
        [0, y + 0.6, z - 0.35],
        [0, y + 0.6 + 1.5 * cos(a), z - 0.35 - 1.5 * sin(a)],
        [0, y + 0.6 + 2.9 * cos(a + 0.1), z - 0.35 - 2.9 * sin(a + 0.1)],
      ],
      [0.24, 0.4, 0.1],
      back ? dark : coat,
    );
  };
  ear(0.22);
  limb(legs[1], [0.5, 0.36, 0.2, 0.26], dark);
  limb(legs[3], [0.95, 0.5, 0.22, 0.28], dark);
  c.fillStyle = pale;
  c.beginPath();
  c.arc(spine[0][2] - 0.35, spine[0][1] + 0.7, 0.55, 0, TAU);
  c.fill();
  limb(spine, [0.75, 1.3, 1.15, 1.05, 0.75, 0.6], coat);
  // Its pale belly.
  limb(
    spine.slice(1, 4).map(([x, y, z]) => [x, y - 0.72, z]),
    [0.35, 0.4, 0.35],
    pale,
  );
  limb(legs[2], [1.05, 0.55, 0.24, 0.3], coat);
  limb(legs[0], [0.5, 0.36, 0.2, 0.26], coat);
  const [, y, z] = skull;
  limb(
    [
      [0, y, z],
      [0, y - 0.35, z + 1.25],
    ],
    [1.05, 0.42],
    coat,
  );
  ear(0);
  c.fillStyle = '#120a0a';
  c.beginPath();
  c.arc(z + 0.5, y + 0.2, 0.26, 0, TAU);
  c.arc(z + 1.6, y - 0.32, 0.13, 0, TAU);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(z + 0.57, y + 0.3, 0.09, 0, TAU);
  c.fill();
  c.restore();
}

export function redshift({ stroke: touch, c, w, h, t, m, d, rect, spot, colors, design, punch }) {
  const { hall, side, tilt } = concourse(design),
    s = t % cycle,
    round = floor(t / cycle);
  const order = orders[(hall + round) % 3],
    filmOf = (n) => order[wrap(n, 6) % 5];
  // The strip goes by as pictures, stands still, and the hares on it start to run.
  const slide = (1 - smooth(0, 4, s)) * -2.4 * apart,
    alive = smooth(3.5, 5, s) * smooth(25, 23.5, s),
    out = smooth(7, 8.3, s) * smooth(22.5, 21, s);
  // Six pictures further on the next one waits for him, empty too.
  const k = clamp((s - 8) / 14),
    move = slide - 6 * apart * k * k * (3 - 2 * k);
  c.save();
  c.rotate(0.05 * side + 0.06 * tilt);
  const high = 210,
    half = apart / 2 - 28;
  rect(-1.5 * w, -high - 92, 3 * w, 2 * high + 184, '#17110f');
  const first = floor((-w - move) / apart);
  for (let n = first; n < first + Math.ceil((2.2 * w) / apart) + 2; n++) {
    const x = n * apart + move,
      f = wrap(n, 1000),
      kind = filmOf(n),
      [sky, light, land] = films[kind];
    c.save();
    c.translate(x, 0);
    c.save();
    c.beginPath();
    c.roundRect(-half, -high, 2 * half, 2 * high, 26);
    c.clip();
    rect(-half, -high, 2 * half, 2 * high, sky);
    spot(150, -70, 330, light + '66');
    if (kind === 0) {
      // Where it hung there is only its outline.
      if (n < 0 || out < 0.05) moon(c, 150, -70, 92, 0);
      else {
        c.strokeStyle = light + '88';
        c.lineWidth = 3;
        c.setLineDash([12, 12]);
        c.beginPath();
        c.arc(150, -70, 92, 0, TAU);
        c.stroke();
        c.setLineDash([]);
      }
    } else {
      c.fillStyle = light;
      c.beginPath();
      c.arc(150, -70, 88 + 14 * m[f % 12], 0, TAU);
      c.fill();
    }
    for (let i = 0; i < 40; i++)
      rect(half * d[(i * 7 + f) & 511][0], -high * Math.abs(d[(i * 7 + f) & 511][1]), 3, 3, '#ffffffaa');
    c.fillStyle = land;
    c.beginPath();
    c.moveTo(-half, high);
    for (let i = 0; i <= 24; i++) {
      const u = i / 24,
        far = u * 6 + n * 2.1 + 1.4 * alive * t;
      c.lineTo(-half + 2 * half * u, 118 + 14 * sin(far) + 9 * sin(2.3 * far) + 10 * touch.part(0, u, 0.3));
    }
    c.lineTo(half, high);
    c.fill();
    // Picture 0 is the one that he leaves.
    if (n !== 0 && n !== 6) {
      c.translate(-10, 158);
      hare(
        c,
        wrap(0.1 + n / 12 + floor(12 * 1.5 * t * alive) / 12, 1),
        34,
        ['#a85a24', '#f0ddbc', '#6f3614'],
        alive,
      );
    }
    c.restore();
    for (let i = 0; i < 6; i++)
      for (const y of [-1, 1]) {
        c.fillStyle = '#05060f';
        c.beginPath();
        c.roundRect(-apart / 2 + ((i + 0.5) * apart) / 6 - 18, y * (high + 46) - 15, 36, 30, 8);
        c.fill();
        rect(-apart / 2 + (i * apart) / 6 + 20, y * (high + 80) - 3, 40, 6, colors[i % 3] + 'aa');
      }
    c.restore();
  }
  c.restore();
  // The hare that got out: larger, and nothing in front of him.
  const hop = Math.abs(sin(2.2 * t)) * 40 * out,
    x = mix(slide, 40, out),
    arc = 190 * sin(PI * clamp(min(out, 1)));
  c.save();
  c.translate(x, mix(158, 330, out) - hop - arc);
  c.fillStyle = '#00000055';
  c.beginPath();
  c.ellipse(20, 14 + hop + arc, 200 * mix(0.7, 1, out), 16, 0, 0, TAU);
  c.fill();
  hare(
    c,
    wrap(0.1 + floor(12 * 1.5 * t * alive) / 12, 1),
    mix(34, 60, out) * (1 + 0.02 * punch[0]),
    ['#c8702c', '#ffeccb', '#87441a'],
    alive,
  );
  c.restore();
  // The moon, still without color, on its thread behind him.
  const full = smooth(15, 17.5, s) * smooth(25.6, 24, s);
  if (out >= 0.05) {
    const mx = mix(150 + move, x - 330, out) + 14 * sin(1.7 * t),
      my = mix(-70, -130, out) - 0.5 * hop;
    c.strokeStyle = '#e8e4d8';
    c.lineWidth = 3;
    c.globalAlpha = out;
    c.beginPath();
    c.moveTo(mx, my + 84);
    c.quadraticCurveTo(mix(mx, x, 0.4), 130, x + 150 * out, mix(100, 60, out) - hop - arc);
    c.stroke();
    c.globalAlpha = 1;
    moon(c, mx, my, 88, full);
  }
  // It was a matinee: long ears in front of us, that prick up at the notes.
  const light = films[filmOf(6)][1];
  if (full > 0)
    for (let i = 0; i < 9; i++) {
      const own = Math.abs(d[(i * 5 + round) & 511][0]);
      c.save();
      c.translate(((i - 4) / 9) * w * 2.2 + 30 * own, h + 300 - full * (330 + 24 * m[i % 12]));
      c.scale(1.6, 1.6);
      c.fillStyle = ['#2a1712', '#35231c', '#241a20'][i % 3];
      c.strokeStyle = light + 'aa';
      c.lineWidth = 3;
      for (const e of [-1, 1]) {
        c.save();
        c.rotate(e * (0.16 + 0.12 * own));
        c.beginPath();
        c.ellipse(0, -118, 24, 92, 0, 0, TAU);
        c.fill();
        c.stroke();
        c.restore();
      }
      c.beginPath();
      c.arc(0, 20, 66, PI, TAU);
      c.fill();
      c.stroke();
      c.fillRect(-66, 20, 132, 200);
      c.restore();
    }
}
