import { TAU, clamp, mix, smooth } from '../random.js';
import { blend, bodies, formAt, limbs, names, visits } from './kin.js';

const { sin, cos, abs, max, min, PI, hypot } = Math;
const size = 150,
  count = 72;
const black = [1, 3, 6, 8, 10];
// First the long climb, then the recital, and some time for the strand alone.
const plan = [
  ['climb', 2],
  ['recital', 32],
];
const round = 58;

function along(line, t) {
  const k = clamp(t) * 8,
    i = min(7, Math.floor(k));
  return line[i].map((x, j) => mix(x, line[i + 1][j], k - i));
}

// Where key i has its root in each form, where it points and how long it is.
const keys = [
  (i, line, joints, phase) => {
    if (i < 26)
      return [-0.88, (i / 25 - 0.5) * 0.2, PI + 1.05 * (1 - (2 * i) / 25) + 0.08 * sin(phase), 1.15];
    if (i < 52) {
      const j = (i - 26) / 25,
        [x, y, r] = along(line, mix(0.24, 0.74, j));
      return [x, y + 0.85 * r, 1.9 + 0.55 * j, 0.36 + 0.38 * sin(PI * (0.1 + 0.75 * j))];
    }
    const j = (i - 52) / 19;
    return [
      0.5 - 0.1 * j,
      -0.1,
      PI + mix(0.2, 1.05, j) + 0.16 * sin(0.9 * phase + j),
      0.5 + 0.3 * sin(PI * j),
    ];
  },
  (i, line) => {
    const j = i / (count - 1),
      [x, y, r] = along(line, mix(0.4, 0.96, j ** 1.3));
    return [x, y + 0.8 * r, mix(1.2, 2.2, j), 0.1 + max(0, sin(PI * min(1, 1.35 * j + 0.06)))];
  },
  (i, line, joints, phase) => {
    if (i < 12) return [-0.6, 0.03, PI + 0.05 * (i - 5.5), 0.62];
    const s = i % 2,
      j = Math.floor((i - 12) / 2) / 29;
    const [shoulder, wrist, tip] = joints.slice(s * 3, s * 3 + 3);
    // The far wing is seen above the back, the near one below it.
    const at = (p) => [p[0], p[1] + (s ? 0.55 : -1.25) * abs(p[2])];
    const a = at(j < 0.55 ? shoulder : wrist),
      b = at(j < 0.55 ? wrist : tip),
      f = j < 0.55 ? j / 0.55 : (j - 0.55) / 0.45;
    const out = Math.atan2(at(tip)[1] - at(wrist)[1], at(tip)[0] - at(wrist)[0] - 0.4);
    const back = s ? PI : -PI,
      way = s ? out : out > 0 ? out - TAU : out;
    return [
      mix(a[0], b[0], f),
      mix(a[1], b[1], f),
      mix(back, way, smooth(0.45, 1, j)),
      0.7 + 0.4 * sin(PI * j),
    ];
  },
  (i) => {
    const a = PI / 2 + ((i + 0.5) / count - 0.5) * 3.9;
    return [0.4 * cos(a), 0.5 + 0.4 * sin(a), a, i % 2 ? 1.05 : 0.8];
  },
];

export function guest({ c, clock, colors, meter, punch, gradient }) {
  const now = clock % round;
  const [name, start] = plan.findLast(([, at]) => now >= at) ?? plan[0];
  const visit = visits[name],
    t = now - start;
  if (t < 0 || t > visit.end) return;
  const { weight, change } = formAt(visit, t);
  const [fish, beast, bird, ape] = weight,
    phase = 3.6 * t;
  const here = smooth(0, 2.4, t) * smooth(visit.end, visit.end - 2.4, t);
  const away = visit.away ? smooth(visit.away, visit.away + 4, t) : 0;
  const hands = [0, 1].map((s) => ({
    env: punch[0] * (0.5 + 0.5 * cos(5 * t + s * PI)),
    reach: sin(2 * t + s),
  }));
  const joints = weight.map((f, k) => f && limbs(names[k], phase, hands));
  const line = bodies[0].map((_, i) => [0, 1, 2, 3].map((j) => blend(weight, (k) => bodies[k][i][j])));
  const bones = Array.from({ length: 12 }, (_, i) =>
    [0, 1, 2, 3].map((j) => blend(weight, (k) => joints[k][i][j])),
  );
  // The ape turns to face us.
  const flat = (x, z) => size * (x * (1 - ape) + z * ape);

  c.save();
  c.globalAlpha = here;
  c.translate(-40 + 420 * away, 60 - 20 * sin(0.9 * t) - 380 * away);
  c.scale(1 - 0.5 * away, -(1 - 0.5 * away));
  c.rotate(0.25 * bird + 0.05 * sin(t) * fish);
  c.lineJoin = c.lineCap = 'round';
  const [one, two, three] = colors;

  const fold = smooth(0, 0.35, change) * smooth(1, 0.65, change) * Number(change > 0);
  for (let i = 0; i < count; i++) {
    const spots = weight.map((f, k) => f && keys[k](i, line, joints[k], phase));
    const [x, y, angle, long] = [0, 1, 2, 3].map((j) => blend(weight, (k) => spots[k][j]));
    const [bx, by, br] = along(line, 0.2 + 0.66 * ((i * 0.618) % 1));
    const note = i % 12,
      dark = black.includes(note),
      loud = meter.ago(note, 0);
    c.save();
    c.translate(size * mix(x, bx, fold), size * mix(y, by + br * (((i * 0.755) % 1) * 2 - 1), fold));
    c.rotate(mix(angle, PI + 0.3 * sin(i), fold));
    const reach = size * mix(long * (1 + 0.2 * ape * loud), 0.42, fold) * (dark ? 0.8 : 1);
    c.fillStyle = dark ? '#1c1726' : loud > 0.6 ? (i % 2 ? one : three) : '#f6ead6';
    c.strokeStyle = '#3a2a3c';
    c.lineWidth = 1.2;
    c.beginPath();
    c.rect(0, -5, reach, 10);
    c.fill();
    c.stroke();
    c.restore();
  }

  const hide = ape > 0.5 ? '#15121c' : bird > 0.5 ? '#fff6e6' : gradient(0, 60, 0, -60, one, two, '#fff0d8');
  const limb = (i) => {
    const [a, b, d] = [0, 1, 2].map((j) => bones[3 * i + j]);
    c.strokeStyle = bird > 0.5 && i > 1 ? '#2a2230' : hide;
    c.lineWidth = max(3, 1.7 * size * b[3]);
    c.beginPath();
    c.moveTo(flat(a[0], a[2]), size * a[1]);
    c.quadraticCurveTo(flat(b[0], b[2]), size * b[1], flat(d[0], d[2]), size * d[1]);
    c.stroke();
  };
  const oval = (x, y, rx, ry, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(size * x, size * y, size * rx, size * ry, 0, 0, TAU);
    c.fill();
  };
  if (bird < 0.5) for (const i of [1, 3]) limb(i);
  c.fillStyle = hide;
  c.beginPath();
  for (const s of [1, -1])
    for (let i = 0; i <= 32; i++) {
      const u = s > 0 ? i / 32 : 1 - i / 32;
      const [x, y, r, w] = along(line, u),
        [x2, y2] = along(line, u + 0.03),
        [x1, y1] = along(line, u - 0.03);
      const dx = flat(x2 - x1, 0),
        dy = size * (y2 - y1),
        n = (s * size * mix(r, w, ape)) / (hypot(dx, dy) || 1);
      c.lineTo(flat(x, 0) + dy * n, size * y - dx * n);
    }
  c.closePath();
  c.fill();
  if (bird < 0.5) for (const i of [0, 2]) limb(i);
  if (ape < 0.5) {
    const [x, y] = along(line, fish > 0.5 ? 0.19 : beast > 0.5 ? 0.17 : 0.23);
    if (bird > 0.5) oval(x, y + 0.05, 0.08, 0.035, '#d8323c');
    const r = bird > 0.5 ? 0.02 : 0.05;
    oval(x, y + 0.02, r, r, '#fff');
    oval(x + 0.3 * r, y + 0.02, 0.6 * r, 0.6 * r, '#100c14');
  } else {
    oval(0, 0.45, 0.17, 0.42, '#fff4e2');
    for (const s of [-1, 1]) {
      oval(0.09 * s, 0.86, 0.09, 0.065, two);
      oval(0.35 * s, 1.24, 0.13, 0.14, '#5a3420');
      oval(0.35 * s, 1.24, 0.08, 0.09, '#f2bd90');
    }
    oval(0, 1.24, 0.33, 0.34, '#5a3420');
    for (const s of [-1, 1]) oval(0.1 * s, 1.24, 0.15, 0.17, '#f2bd90');
    oval(0, 1.08, 0.21, 0.14, '#f2bd90');
    oval(0, 1.03, 0.1, 0.012 + 0.03 * punch[0], '#3a1a18');
    for (const s of [-1, 1]) {
      oval(0.1 * s, 1.25, 0.06, 0.07, '#fff');
      oval(0.1 * s + 0.02 * sin(t), 1.23, 0.035, 0.042, '#100c14');
      oval(0.035 * s, 1.12, 0.014, 0.012, '#3a1a18');
    }
    // What it plays on.
    for (let i = 0; i < 22; i++) {
      const x = (i - 11) * 0.15,
        down = 0.05 * (punch[i % 4] > 0.5 ? 1 : 0);
      c.fillStyle = down ? (i % 2 ? one : three) : '#fff6e6';
      c.fillRect(size * x, size * (-0.35 - down), size * 0.14, size * 0.36);
      if (![2, 6].includes(i % 7)) {
        c.fillStyle = '#1c1726';
        c.fillRect(size * (x + 0.1), size * -0.17, size * 0.09, size * 0.18);
      }
    }
    for (const [i, s] of [
      [2, 1],
      [5, -1],
    ]) {
      const [, y, z] = bones[i];
      for (let k = -1; k < 2; k++) oval(z + 0.05 * k * s, y - 0.12, 0.028, 0.09, '#f2bd90');
      oval(z, y - 0.03, 0.09, 0.065, '#f2bd90');
    }
  }
  c.restore();
}
