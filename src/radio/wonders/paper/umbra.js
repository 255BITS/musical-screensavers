import { mix, random, smooth, TAU } from '../../../random.js';
import { Pen } from '../../umbra-pen.js';
import { deal, hang, Ink } from '../../umbra-shards.js';
import { tales } from '../../umbra-tales.js';

const { sin, cos, floor, hypot } = Math;
const far = 8,
  wide = 1.7,
  long = 14,
  count = 420;
const names = ['dance', 'hunt', 'mouse', 'howl'];

function hangUp({ a, design }) {
  let i = 0;
  const rng = random(1 + floor(1e4 * (1 + design[3])));
  const shards = deal(count, rng, () => a[i++ % a.length]);
  const first = floor(rng() * names.length);
  return { shards, first, pen: new Pen(), inks: [new Ink(), new Ink()], seats: new Float32Array(6 * count) };
}

// The triangles of one picture, all of the same ink, as one path.
function* pieces(data, from, to) {
  let path = null,
    ink = -1,
    stain = 0;
  for (let o = 4 * from; o < 4 * to; o += 12) {
    if (data[o + 2] !== ink || data[o + 3] !== stain) {
      if (path) yield [path, ink, stain];
      path = new Path2D();
      ink = data[o + 2];
      stain = data[o + 3];
    }
    const [x, y, , , p, q, , , r, s] = data.subarray(o, o + 10);
    path.moveTo(x, y);
    // Always the same way round, or two that overlap would cancel out.
    if ((p - x) * (s - y) > (q - y) * (r - x)) {
      path.lineTo(p, q);
      path.lineTo(r, s);
    } else {
      path.lineTo(r, s);
      path.lineTo(p, q);
    }
    path.closePath();
  }
  if (path) yield [path, ink, stain];
}

// The same tales and the same heap as in the full scene.
export function umbra({
  c,
  t,
  clock,
  w,
  h,
  a,
  b,
  d,
  m,
  v,
  punch,
  lightBands,
  cache,
  spot,
  oval,
  gradient,
  rect,
}) {
  const play = (cache.umbra ??= hangUp({ a, design: v }));
  const { shards, pen, inks, seats } = play;
  const act = floor(clock / long),
    age = clock % long;
  const { cues, draw } = tales[names[(play.first + act) % names.length]];
  const s = {
    t,
    age,
    since: (name) => age - cues[name],
    beats: 2 * t,
    steps: floor(age / 1.1),
    stepAge: age % 1.1,
    hit: punch[0],
    hop: 0,
  };
  pen.clear();
  draw(pen, 0, s);
  const split = pen.count;
  draw(pen, 1, s);
  inks[0].read(pen.data, 0, split, wide);
  inks[1].read(pen.data, split, pen.count, wide);
  hang(shards, inks[0], inks[1], far, seats);
  const shown = smooth(0, 1.2, age) * (1 - smooth(long - 0.9, long, age));

  const floorAt = 300;
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, h, '#24100d', '#4a2219', '#150907'));
  const niches = [
    { x: 520, tint: '#ffd9a8', edge: '#c98f55', from: 0, to: split },
    { x: -520, tint: '#c3d2ff', edge: '#7f93cf', from: split, to: pen.count },
  ];
  for (const { x, tint, edge, from, to } of niches) {
    const arch = (r) => {
      c.beginPath();
      c.moveTo(x - r, floorAt);
      c.lineTo(x - r, -80);
      c.arc(x, -80, r, Math.PI, 0);
      c.lineTo(x + r, floorAt);
      c.closePath();
    };
    spot(x, -60, 620, tint + '30');
    arch(326);
    c.fillStyle = gradient(0, -400, 0, floorAt, '#d79a4e', '#8a5527');
    c.fill();
    const g = c.createRadialGradient(x, -40, 60, x, -40, 430);
    g.addColorStop(0, tint);
    g.addColorStop(1, edge);
    arch(300);
    c.fillStyle = g;
    c.fill();
    c.save();
    arch(300);
    c.clip();
    c.translate(x, 80);
    c.scale(212, -212);
    for (const [path, ink, stain] of pieces(pen.data, from, to)) {
      c.globalAlpha = (ink || 1) * shown * 0.95;
      c.fillStyle = ink ? (stain ? '#d8321c' : '#25131f') : tint;
      c.fill(path);
    }
    c.restore();
    c.globalAlpha = 1;
  }
  // A curtain in the corner, behind the heap.
  for (let i = 0; i < 9; i++) {
    const x = 40 * i - 180;
    c.fillStyle = gradient(x, 0, x + 40, 0, '#2c0a12', '#7a1a2a', '#2c0a12');
    c.fillRect(x, -1.4 * h, 41, 1.4 * h + floorAt);
  }
  rect(-1.4 * w, floorAt, 2.8 * w, 1.4 * h, gradient(0, floorAt, 0, h, '#23100a', '#0a0504'));
  for (const { x, tint } of niches) oval(x, floorAt + 130, 300, 90, tint + '14');
  oval(0, floorAt + 64, 150, 40, '#120b0c');
  oval(0, floorAt + 44, 150, 40, '#3a2a24');

  const heap = [];
  for (let i = 0; i < count; i++) {
    const o = 6 * i;
    // Between two tales the shards go round, like a flock.
    const away = 1 - shown,
      turned = 2.4 * away * (0.6 + shards[i].rank);
    const grow = 1 + 0.6 * away * shards[i].a;
    const x = grow * (seats[o] * cos(turned) + seats[o + 2] * sin(turned)),
      z = grow * (seats[o + 2] * cos(turned) - seats[o] * sin(turned));
    if (hypot(x, z) > 2.2 || !seats[o + 4]) continue;
    heap.push([(x + z) * 0.7071, (x - z) * 0.7071, seats[o + 1], i]);
  }
  heap.sort((p, q) => p[0] - q[0]);
  for (const [near, across, up, i] of heap) {
    const f = d[i % 512],
      e = b[i % 512],
      k = 205 / (1 - near / 8.5),
      size = k * shards[i].size * 1.15,
      spin = 3 * f[2] + 0.2 * t * e[2];
    const light = 0.4 + 0.3 * f[1] + 0.1 * near + 0.7 * lightBands[i % 12] * +(i % 7 === 0);
    c.beginPath();
    for (let j = 0; j < 5; j++) {
      const q = spin + (j * TAU) / 5,
        r = size * (0.75 + 0.3 * e[j % 4]);
      c.lineTo(across * k + r * cos(q), 20 - up * k + r * sin(q) * mix(0.45, 1, shards[i].flat));
    }
    c.closePath();
    c.fillStyle =
      i % 9 === 0
        ? ['#ffd9a8', '#c3d2ff', '#d8321c'][i % 3]
        : i % 6 === 0
          ? `hsl(${300 * light} 28% 78%)`
          : `hsl(${31 + 10 * f[0]} 72% ${16 + 58 * light}%)`;
    c.fill();
  }
  for (let i = 0; i < 90; i++) {
    const x = ((a[i][3] * 900 + 14 * t * (1 + b[i][0]) + 4000) % 1700) - 850,
      y = 300 * b[i][2] + 20 * sin(0.4 * t + i);
    oval(x, y, 1 + 1.4 * m[i % 12], 1 + 1.4 * m[i % 12], '#ffe2b866', 0, 0, TAU);
  }
}
