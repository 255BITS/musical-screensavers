import { random, smooth } from '../../../random.js';
import { heap, herd } from '../cumulus-herd.js';
import { Sky, sculpt } from '../cumulus-puffs.js';

const { sin, cos, abs, sign, floor, PI } = Math;
const unit = 430;
const zoo = ['whale', 'elephant', 'cat', 'rabbit', 'ship'];

// Noon, golden hour, dusk: top, middle and foot of the sky, lit and shaded cloud,
// hills, grass.
const hours = [
  ['#1652b8', '#4f9fe8', '#cfe9f8', '#ffffff', '#93acd4', '#6f9f55', '#2f6d22'],
  ['#2b5aa6', '#93b4d4', '#ffd48a', '#ffe9bd', '#a493b4', '#8f8c45', '#56631c'],
  ['#2a2f80', '#8a63b4', '#ff9a94', '#ffb7ae', '#7a68ac', '#5d5570', '#2c3a3c'],
];

export function cumulus({
  c,
  w,
  h,
  t,
  clock,
  a,
  b,
  d,
  m,
  cache,
  design,
  gradient,
  rect,
  oval,
  spot,
  punch,
  colors,
}) {
  const trace = (points, ink, width, alpha) => {
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.globalAlpha = alpha;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
    c.globalAlpha = 1;
  };
  const hand = design[3] > 0 ? 1 : -1;
  // The scene in few balls: the same clouds, springs and animals.
  const room = (cache.room ??= (() => {
    const rng = random(floor(1e6 * abs(design[1])) + 3);
    const sky = new Sky(
      [
        [60, 56, 40],
        [14, 14, 6],
        [14, 14, 6],
      ],
      0,
      rng,
    );
    const seats = [
      [0, 0.16, 0.92],
      [-1.15 * hand, -0.12, 0.42],
      [1.2 * hand, -0.2, 0.46],
    ];
    sky.clouds.forEach((cloud, i) => {
      cloud.start(sculpt(heap(floor(1e9 * rng())), cloud.sizes, rng));
      Object.assign(cloud.seat, {
        x: seats[i][0],
        y: seats[i][1],
        scale: seats[i][2],
        dir: rng() < 0.5 ? -1 : 1,
      });
    });
    sky.rest();
    return { rng, sky, at: 0, turn: -1, first: floor(6 * rng()), balls: new Float32Array(4 * sky.count) };
  })());
  const { sky, rng, balls } = room;
  const hero = sky.clouds[0];
  const turn = floor(clock / 7);
  if (turn !== room.turn) {
    room.turn = turn;
    const name = zoo[(room.first + (turn >> 1)) % zoo.length];
    hero.become(sculpt(turn % 2 ? heap(floor(1e9 * rng())) : herd[name], hero.sizes, rng), 2.4);
  }
  for (let n = 0; room.at < clock && n < 4; n++) {
    room.at += 1 / 30;
    sky.step(1 / 30, room.at, punch[0]);
  }
  if (room.at < clock) room.at = clock;
  sky.read(balls, 1);

  const day = clock / 45,
    hour = hours[floor(day) % 3];
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, 0.62 * h, ...hour.slice(0, 3)));
  const sx = 0.72 * w * hand,
    sy = -0.68 * h + 0.24 * h * (day % 3);
  spot(sx, sy, 330, hour[3] + 'a0');
  oval(sx, sy, 34 + 2 * m[0], 34 + 2 * m[0], '#fffdf0');
  // High ice.
  for (let i = 0; i < 26; i++) {
    const x = w * a[i][0] * 1.3 + 12 * sin(0.1 * t + i),
      y = -0.45 * h + 0.42 * h * b[i][1];
    trace([x - 120, y + 26, x, y + 4 * d[i][0], x + 130, y - 30], hour[3], 1.4 + 2 * abs(b[i][2]), 0.13);
  }
  const order = Array.from({ length: sky.count }, (_, i) => i).sort(
    (i, j) => balls[4 * i + 2] - balls[4 * j + 2],
  );
  const lx = sign(sx) * 0.2,
    ly = -0.22;
  // First the shaded rim of the whole heap, then each ball with its lit side.
  for (const rim of [true, false])
    for (const i of order) {
      const x = unit * balls[4 * i],
        y = -unit * balls[4 * i + 1],
        r = unit * balls[4 * i + 3] * (1 + 0.06 * m[i % 12]);
      if (r < 0.5) continue;
      if (rim) oval(x, y + 4, 1.04 * r, 1.04 * r, hour[4]);
      else if (r < 13) oval(x, y - 1, r, r, hour[3]);
      else {
        const u = 4 * r * lx,
          v = 4 * r * ly;
        oval(x, y, r, r, gradient(x + u, y + v, x - u, y - v, hour[3], hour[3], hour[4]));
      }
    }
  // Eyes and folds of the animal.
  if (hero.q > 0.85) {
    for (const [x, y, r, part] of hero.shape.eyes ?? []) {
      const [u, v] = hero.at(x, y, part);
      oval(
        unit * u,
        -unit * v,
        1.1 * unit * r * hero.seat.scale,
        1.1 * unit * r * hero.seat.scale,
        '#3f568c',
      );
    }
    for (const fold of hero.shape.folds ?? [])
      trace(
        fold.flatMap(([x, y]) => hero.at(x, y).map((v, k) => v * (k ? -unit : unit))),
        '#5f78aa',
        5,
        0.7,
      );
  }
  // Hills, then grass that leans in from both sides.
  for (let k = 0; k < 3; k++) {
    c.beginPath();
    c.moveTo(-1.4 * w, 1.4 * h);
    for (let i = 0; i <= 48; i++) {
      const x = 1.4 * w * (i / 24 - 1);
      c.lineTo(
        x,
        (0.6 + 0.1 * k) * h -
          16 * sin(x * 0.005 * (1 + 0.3 * k) + 2.3 * k + 5 * design[5]) -
          7 * sin(x * 0.014 + k),
      );
    }
    c.lineTo(1.4 * w, 1.4 * h);
    c.closePath();
    c.fillStyle = hour[5];
    c.globalAlpha = 0.55 + 0.2 * k;
    c.fill();
  }
  c.globalAlpha = 1;
  c.strokeStyle = hour[6];
  for (let i = 0; i < 210; i++) {
    const x = 1.15 * w * (((i * 0.61803) % 1) * 2 - 1),
      side = smooth(0.25, 1, abs(x) / w);
    const tall = (50 + 60 * ((i * 0.7548) % 1) + 190 * side * ((i * 0.327) % 1)) * (1 + 0.1 * a[i][1]),
      lean = -0.25 * tall * (x / w) + 10 * sin(0.9 * t + x * 0.01) + 6 * d[i][1];
    c.lineWidth = 3 + 3 * ((i * 0.41) % 1);
    c.beginPath();
    c.moveTo(x, 1.15 * h);
    c.quadraticCurveTo(x, h - 0.6 * tall, x + lean, h - tall);
    c.stroke();
    if (i % 13) continue;
    // A poppy or a daisy at the tip.
    const r = 11 + 5 * m[i % 12];
    if (i % 2) oval(x + lean, h - tall, r * 1.2, r, '#e8321f');
    else
      for (let k = 0; k < 9; k++) {
        const u = (k * 2 * PI) / 9;
        oval(x + lean + 0.7 * r * cos(u), h - tall + 0.6 * r * sin(u), 0.5 * r, 0.36 * r, '#fbfaff');
      }
    oval(x + lean, h - tall, 0.34 * r, 0.3 * r, i % 2 ? '#2a1420' : colors[2]);
  }
}
