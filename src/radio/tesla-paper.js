import { resonators } from './encounters.js';
import { random } from '../random.js';
import { Cat, LEGS, TAIL, HEAD, EYES, FANGS } from './tesla-cat.js';
import { Wire, N } from './tesla-line.js';
import { Play, LENGTH } from './tesla-play.js';
import { arm, fingers, giantLines } from './tesla-giant.js';

const unit = 128,
  high = 0.2,
  floor = -2.9;

// The same wire and the same cat, for screens without WebGL2.
export function tesla({
  c,
  clock,
  meter,
  w,
  h,
  m,
  a,
  colors,
  design,
  mass,
  punch,
  cache,
  gradient,
  rect,
  oval,
  spot,
}) {
  if (!cache.cat) {
    const span = 2.95 + 0.22 * (resonators(design).span - 3);
    const omen = { value: { x: 0, y: -1, z: 0 } };
    const wire = new Wire(span, high),
      cat = new Cat();
    cache.play = new Play({
      wire,
      cat,
      omen,
      rng: random(1 + Math.floor(1e4 * (1 + design[3]))),
      crown: high - 0.33,
    });
    Object.assign(cache, { span, omen, wire, cat, giant: giantLines(span), at: clock - 1 / 30, low: 0 });
  }
  const { play, wire, cat, omen, span } = cache;
  let ticks = Math.min(6, Math.floor((clock - cache.at) * 30));
  if (clock - cache.at > 0.3) cache.at = clock - ticks / 30;
  while (ticks-- > 0) {
    cache.at += 1 / 30;
    cache.music = (cache.music ?? 0) + meter.activity / 30;
    const age = (cache.music % 64) - 24;
    omen.value.y = age >= 0 && age < 14.6 ? age : -1;
    omen.value.z = Math.floor((cache.music + 40) / 64);
    const justBeat = punch[0] - cache.low > 0.2;
    cache.low += (punch[0] - cache.low) * 0.12;
    play.step(1 / 30, { justBeat, level: m[2] }, punch, meter.activity);
  }
  const X = (x) => x * unit,
    Y = (y) => (0.75 - y) * unit;
  const lit = 1 - wire.gap;
  // Step back for the great face.
  c.save();
  c.scale(1 - 0.26 * play.giant, 1 - 0.26 * play.giant);
  c.translate(0, 110 * play.giant);
  // Boards, a window and the bulbs.
  w = 1.6 * w;
  h = 1.6 * h;
  rect(-w, -1.3 * h, 2 * w, 2.3 * h, gradient(0, -h, 0, h, '#0a0710', '#1a1018', '#0d080c'));
  for (let x = Math.ceil(-w / 74) * 74; x < w; x += 74) rect(x, -1.3 * h, 2, 2.3 * h, '#00000080');
  c.fillStyle = '#101b46';
  c.beginPath();
  c.arc(0, -190, 150, Math.PI, 0);
  c.lineTo(150, 40);
  c.lineTo(-150, 40);
  c.fill();
  // There is a full moon in the window. Then it looks in.
  {
    const e = play.moon ** 2 * (3 - 2 * play.moon),
      mx = 62 * (1 - e),
      my = -232 + 72 * e,
      r = 42 + 74 * e;
    c.save();
    c.beginPath();
    c.arc(0, -190, 150, Math.PI, 0);
    c.lineTo(150, 40);
    c.lineTo(-150, 40);
    c.clip();
    spot(mx, my, 2.1 * r, '#ffce7a50');
    if (e > 0.4) {
      c.fillStyle = '#1b1238';
      c.fillRect(-150, -345, 300, 385);
      c.beginPath();
      c.ellipse(0, my, 150, Math.max(3, r * play.lid), 0, 0, 7);
      c.clip();
    }
    oval(mx, my, r, r, e > 0.4 ? '#f2b52c' : '#ffe2a6');
    if (e > 0.4) {
      const gx = 30 * (play.x / span);
      oval(gx, my, 0.72 * r, 0.8 * r, '#b8dd4a');
      oval(gx, my, 14 * e, 0.74 * r, '#07050f');
      oval(gx - 32, my - 38, 9, 9, '#ffffff');
    }
    c.restore();
  }
  for (let i = -2; i <= 2; i++) {
    rect(i * 60 - 2, -345, 4, 385, '#120b10');
    rect(-152, -190 + i * 60, 304, 4, '#120b10');
  }
  rect(-w, Y(floor + 0.5), 2 * w, h, '#1b0f14');
  // A shelf on the left, a bench on the right, and tubes that glow with the notes.
  for (const side of [-1, 1]) {
    const x = side < 0 ? -760 : 470;
    for (let i = 0; i < (side < 0 ? 4 : 1); i++) {
      const y = side < 0 ? -190 + 120 * i : 150;
      rect(x, y, 300, 12, '#4a2c1e');
      for (let j = 0; j < 7; j++) {
        const tall = 40 + 22 * Math.abs(a[(i * 7 + j) % a.length][1]);
        if (j % 3 === 2)
          spot(
            x + 30 + 40 * j,
            y - 24,
            30,
            (j % 2 ? '#ff9a3c' : colors[1]) + (m[(i + j) % 12] > 0.3 ? 'd0' : '40'),
          );
        rect(x + 20 + 40 * j, y - tall, 20, tall, ['#6b2a22', '#22505c', '#5c4620', '#2c5236'][(i + j) % 4]);
      }
    }
  }
  spot(0, Y(high), 620, colors[1] + (lit > 0.5 ? '38' : '10'));
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1,
      x = side * (120 + 98 * (i >> 1) + 20 * a[i][0]),
      y = -330 + 44 * (i >> 1) + 34 * a[i][1];
    rect(x - 1, -h, 2, y + h - 24, '#2a1d22');
    spot(x, y, 34, '#ffb452' + (lit > 0.5 && m[i] > 0.35 ? 'c0' : '28'));
    oval(x, y, 15, 15, '#ffdcaa70', 2);
  }
  // The coils go out of sight behind the great head.
  c.globalAlpha = 1 - play.giant;
  for (const side of [-1, 1]) {
    const x = X(side * span),
      copper = gradient(x - 60, 0, x + 60, 0, '#3a1310', '#d8733a', '#f7c38a', '#8a3a20', '#2c0f0e');
    for (let i = 0; i < 6; i++) oval(x, Y(floor + 0.46 + 0.125 * i), 103 - 4 * i, 20, copper, 11);
    rect(x - 52, Y(-0.55), 104, 246, copper);
    for (let i = 0; i < 24; i++) rect(x - 52, Y(-0.55) + 10 * i, 104, 2, '#2c0f0e90');
    oval(x, Y(high - 0.33), 80, 27, gradient(x - 80, 0, x + 80, 0, '#4a4352', '#f2ecf4', '#6a6274'));
    oval(x, Y(high), 12, 12, '#f2ecf4');
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'lighter';
  const trace = (points, color, width) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  const glowing = (points, k = 1) => {
    trace(points, colors[1] + '30', 24 * k);
    trace(points, colors[0] + '90', 9 * k);
    trace(points, '#f2faff', 3.4 * k);
  };
  if (play.giant > 0.02) {
    const e = play.giant ** 2 * (3 - 2 * play.giant);
    const drop = (x, y) => (y < -2 ? 1.4 * play.maw * Math.max(0, 1 - (x / 1.9) ** 2) : 0);
    // Its head hides the room behind it.
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = e;
    c.fillStyle = '#0b0716';
    c.beginPath();
    for (const n of [0, 1])
      for (const [i, [x, y]] of (n ? cache.giant[1].toReversed() : cache.giant[0]).entries())
        c[n || i ? 'lineTo' : 'moveTo'](X(x * (0.5 + 0.5 * e)), Y(high + (y - high) * e * 0.8 - drop(x, y)));
    c.fill();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      spot(X(side * span), Y(high), 190 * e, '#ffb437d0');
      oval(X(side * span), Y(high), 11, 44 * e, '#0a0710');
    }
    const fed = play.gold > 0.4;
    for (const [n, line] of cache.giant.entries()) {
      const at = line.map(([x, y]) => [
        x * (0.5 + 0.5 * e),
        high + (y - high) * e * 0.8 - (n < 2 ? drop(x, y) : 0),
      ]);
      glowing(at, 0.9);
      if (fed) trace(at, '#ff9a3cb0', 12);
      // Hair along the outline.
      for (let i = 3; n < 2 && i < at.length - 1; i += 3) {
        const [x, y] = at[i];
        trace(
          [
            [x, y],
            [x + 0.09 * x, y + 0.09 * (y - high)],
          ],
          (fed ? '#ffb45a' : colors[0]) + 'c0',
          3,
        );
      }
    }
    if (play.maw > 0.05) {
      oval(0, Y(-2.05 - 0.6 * play.maw), 175, 75 * play.maw, '#c8402cff');
      spot(0, Y(-2.1 - 0.6 * play.maw), 160 * play.maw, '#ffb45ae0');
    }
    const [px, py, turned, shown] = play.claw;
    if (shown) {
      // Long bones in a dark hide, and a hook on every finger.
      const flip = px < 0 ? -1 : 1;
      const hand = (x, y) => [
        px + 1.25 * (Math.cos(turned) * flip * x - Math.sin(turned) * y),
        py + 1.25 * (Math.sin(turned) * flip * x + Math.cos(turned) * y),
      ];
      const parts = [...arm, ...fingers].map(([ax, ay, bx, by, r0, r1]) => [[hand(ax, ay), hand(bx, by)], r0 + r1]);
      c.lineCap = 'round';
      c.globalCompositeOperation = 'source-over';
      for (const [bone, r] of parts) trace(bone, '#6a3aa8', 1.25 * unit * r + 5);
      for (const [bone, r] of parts) trace(bone, '#0b0716', 1.25 * unit * r);
      for (const i of [1, 3, 5, 7, 8]) {
        const [ax, ay, bx, by] = fingers[i],
          l = Math.hypot(bx - ax, by - ay) * (i === 8 ? 1.7 : 1),
          u = (bx - ax) / l,
          v = (by - ay) / l;
        const hook = [hand(bx, by), hand(bx + 0.35 * u, by + 0.35 * v), hand(bx + 0.62 * u - 0.12 * v, by + 0.62 * v + 0.12 * u)];
        trace(hook, '#c89a5c', 11);
      }
      c.globalCompositeOperation = 'lighter';
      for (const [bone] of parts) glowing(bone, 0.5);
    }
  }
  const points = [];
  let run = [];
  for (let i = 0; i < N; i += 2) {
    const [x, y, , power] = wire.data.subarray(4 * i, 4 * i + 4);
    if (power > 0.3) run.push([x, y]);
    else if (run.length) (points.push(run), (run = []));
  }
  if (run.length) points.push(run);
  for (const line of points) glowing(line, wire.power + 0.22 * mass[0]);
  c.globalCompositeOperation = 'source-over';
  // The beast: a black hide with a torn rim of light, its bones lit from within.
  c.globalAlpha = play.seen;
  // The great head is drawn a little lower than it is, and so is who sits on it.
  const stands = play.y - 0.2 * play.giant * Math.max(0, play.y - high);
  spot(X(play.x), Y(stands + 0.9), 260, colors[1] + '38');
  const at = (x, y) => [X(play.x + LENGTH * x), Y(stands + LENGTH * y)];
  const near = cat.near > 0 ? LEGS : LEGS + 4,
    away = cat.near > 0 ? LEGS + 4 : LEGS;
  const line = (i, color, width) => {
    const [x0, y0, x1, y1] = cat.bones.subarray(4 * i, 4 * i + 4);
    c.strokeStyle = color;
    c.lineWidth = Math.max(1, width);
    c.beginPath();
    c.moveTo(...at(x0, y0));
    c.lineTo(...at(x1, y1));
    c.stroke();
  };
  const thick = (i) => (cat.girth[4 * i] + cat.girth[4 * i + 1]) * LENGTH * unit;
  for (const group of [
    [[away, 4], [away + 8, 4]],
    [[0, LEGS], [near, 4], [near + 8, 4], [TAIL, EYES - TAIL]],
  ])
    for (const [grow, color] of [
      [3, colors[1]],
      [-1, '#0b0716'],
    ])
      for (const [from, n] of group) for (let i = from; i < from + n; i++) line(i, color, thick(i) + grow);
  for (let i = 0; i < HEAD; i++) line(i, colors[1] + 'c0', 4), line(i, '#f2faff', 1.6);
  for (let i = EYES; i < FANGS; i++) if (cat.girth[4 * i + 2] > 0.1) line(i, '#ffb45a', 5), line(i, '#fff0c8', 2.4);
  c.restore();
}
