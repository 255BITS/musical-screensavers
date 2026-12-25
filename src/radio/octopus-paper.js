// The painted octopus on paper: the same tale and the same arms, seen flat.
import { mix, random, smooth, TAU } from '../random.js';
import { visitors } from './encounters.js';
import { Grip } from './octopus-grip.js';
import { knots, print, rows } from './octopus-body.js';
import { radiusAt, tall } from './octopus-pots.js';
import { poseArms } from './octopus.js';
import { Tale } from './octopus-tale.js';
import { Gaits } from './gaits.js';
import { Walk } from './octopus-walk.js';

const wares = [
  { clay: '#8d7350', glaze: '#2a120a', mark: '#a88e66' },
  { clay: '#9a5128', glaze: '#120d0d', mark: '#c2ad86' },
  { clay: '#14131a', glaze: '#93855f', mark: '#0c0b10' },
];
const coats = ['#7a2a1a', '#5c2450', '#1f5a4c', '#7c4818'];
const petals = ['#7a1c30', '#6b2348', '#a89a84', '#472a72'];
const still = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function start(s) {
  const { design, a, stroke } = s;
  const rng = random(Math.floor(1e6 * Math.abs(design[3] + 2 * design[9])));
  const first = Math.floor(3 * rng()),
    hand = visitors(design).side > 0 ? 1 : 2;
  const cords = new Float32Array(knots * 4 * rows);
  const tale = new Tale(rng, [first, (first + hand) % 3, (first + 2 * hand) % 3], false);
  tale.walk = new Walk(new Gaits(s.gaits, Math.floor(100 * Math.abs(design[4]))).octopus());
  return {
    tale,
    arms: new Grip(cords, a.slice(0, 8), poseArms),
    cords,
    stroke,
    clock: null,
    low: 0,
  };
}

export function octopus(s) {
  const { c, w, h, t, m, clock, gradient, rect, spot, oval } = s;
  const show = (s.cache.octopus ??= start(s)),
    { tale, arms, cords } = show;
  show.clock ??= clock;
  for (let n = 0; clock - show.clock > 1 / 30 && n < 6; n++) {
    const beat = m[0] - show.low > 0.1;
    show.low = mix(show.low, m[0], 0.2);
    tale.step(1 / 30, { beat, hit: 0.5 * s.punch[0], low: m[0] }, false);
    show.clock += 1 / 30;
  }
  if (clock - show.clock > 0.3) show.clock = clock;
  const p = tale.read(1),
    here = tale.pots[1],
    off = p.potX;
  arms.write(
    {
      ...p,
      way: tale.way,
      walk: tale.walk,
      k: Array.from({ length: 8 }, (_, i) => p['k' + i]),
      grown: Array.from({ length: 8 }, (_, i) => p['g' + i]),
      kind: here.kind,
      at: [p.x, p.y, p.z],
      turn: still,
      time: t,
      beat: p.pulse,
      reach: 0,
    },
    t,
    s.v,
    { response: s, resonance: m },
    s.stroke,
  );
  rect(
    -1.4 * w,
    -1.4 * h,
    2.8 * w,
    2.8 * h,
    gradient(0, -h, 0, h, '#14545a', '#0a3440', '#041a22', '#020c12'),
  );
  for (let i = 0; i < 7; i++) {
    const x = w * (i / 3 - 1.2) + 40 * Math.sin(0.2 * t + i);
    c.beginPath();
    c.moveTo(x, -1.4 * h);
    c.lineTo(x + 130, -1.4 * h);
    c.lineTo(x + 520, h);
    c.lineTo(x + 250, h);
    c.fillStyle = '#5fd0c40e';
    c.fill();
  }
  const size = 158,
    floor = 300;
  const X = (x) => (x - p.tx) * size,
    Y = (y) => floor - y * size;
  rect(
    -1.4 * w,
    floor - 50,
    2.8 * w,
    2 * h,
    gradient(0, floor - 50, 0, h * 1.2, '#3a3324', '#6a5c40', '#1c1710'),
  );
  const pot = (x, y, kind, far) => {
    const { clay, glaze } = wares[kind],
      k = far ? 0.78 : 1,
      foot = far ? floor - 60 : Y(y);
    c.beginPath();
    for (let i = 0; i <= 40; i++)
      c.lineTo(X(x) + k * size * radiusAt(kind, (tall * i) / 40), foot - (k * size * tall * i) / 40);
    for (let i = 40; i >= 0; i--)
      c.lineTo(X(x) - k * size * radiusAt(kind, (tall * i) / 40), foot - (k * size * tall * i) / 40);
    c.fillStyle = clay;
    c.fill();
    c.save();
    c.clip();
    for (const [at, thick] of [
      [0.04, 26],
      [0.3, 7],
      [1.78, 7],
      [1.98, 10],
      [2.45, 24],
    ])
      rect(X(x) - 300, foot - k * size * at - thick, 600, thick, glaze);
    for (let i = -5; i < 6; i++) oval(X(x) + i * 46, foot - k * size * 1.86, 14, 11, glaze, 6);
    c.globalAlpha = far ? 0.62 : 0.4;
    rect(
      X(x) + (far ? -400 : 40),
      foot - 700,
      800,
      800,
      far ? '#0a3a58' : gradient(X(x) + 40, 0, X(x) + 240, 0, '#04142c00', '#04142c'),
    );
    c.restore();
  };
  for (let i = -5; i < 6; i++) {
    const n = Math.round(p.tx / 2.1) + i;
    pot(n * 2.1, 0, ((n % 3) + 3) % 3, true);
  }
  if (p.sharkX > -14) {
    const x = X(here.x + p.sharkX * 0.6),
      y = -300;
    c.fillStyle = '#1c3a42d0';
    c.beginPath();
    c.moveTo(x + 330, y + 20);
    c.quadraticCurveTo(x + 100, y - 90, x - 300, y);
    c.lineTo(x - 390, y - 110);
    c.lineTo(x - 360, y + 5);
    c.lineTo(x - 400, y + 80);
    c.lineTo(x - 290, y + 20);
    c.quadraticCurveTo(x + 100, y + 100, x + 330, y + 20);
    c.moveTo(x + 70, y - 50);
    c.lineTo(x - 60, y - 160);
    c.lineTo(x - 70, y - 30);
    c.fill();
    oval(x + 250, y, 5, 5, '#020608');
  }
  for (const [i, one] of tale.pots.entries()) if (one && i !== 1) pot(one.x, 0, one.kind);
  const { glaze, mark } = wares[here.kind],
    skin = coats[tale.turn % 4],
    living = p.flood > 0.5;
  const inside = p.squeeze > 0.5;
  const at = (i, k) => {
    const j = 3 * i * knots * 4 + 4 * k;
    return [X(off + cords[j]), Y(cords[j + 1] + p.lift), cords[j + 3] * size];
  };
  const arm = (i) => {
    const flower = p['b' + i],
      left = [],
      right = [];
    for (let k = 0; k < knots; k += 3) {
      const [x, y, r] = at(i, k),
        [x2, y2] = at(i, Math.min(knots - 1, k + 1)),
        [x1, y1] = at(i, Math.max(0, k - 1)),
        l = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = (-(y2 - y1) / l) * r,
        ny = ((x2 - x1) / l) * r;
      left.push([x + nx, y + ny]);
      right.unshift([x - nx, y - ny]);
    }
    c.beginPath();
    for (const q of [...left, ...right]) c.lineTo(...q);
    c.fillStyle = flower > 0.4 ? '#4a3c38' : living ? skin : glaze;
    c.fill();
    c.strokeStyle = living ? '#2a0d1c88' : mark;
    c.lineWidth = 1.6;
    c.stroke();
    if (flower < 0.4)
      for (let k = 4; k < knots; k += 5) {
        const [x, y, r] = at(i, k);
        oval(x, y, 0.42 * r + 1, 0.42 * r + 1, living ? '#a8806c' : mark, 1.8);
      }
    else {
      const [x, y] = at(i, knots - 1);
      for (let k = 0; k < 8; k++) {
        const q = (k * TAU) / 8 + i;
        oval(
          x + 34 * flower * Math.cos(q),
          y + 34 * flower * Math.sin(q),
          9 * flower,
          24 * flower,
          petals[i % 4],
        );
      }
      oval(x, y, 9, 9, '#2a1a20');
    }
  };
  const body = () => {
    const x = mix(0, p.x, p.q),
      y = mix(print.y, p.y, p.q),
      q = size * mix(print.size, p.size, p.q),
      high = mix(mix(1.5, 1.95, p.q), 1.35, p.tuck);
    const cx = X(off + x),
      cy = Y(y + p.lift);
    c.beginPath();
    c.moveTo(cx - 0.75 * q, cy + 0.2 * q);
    c.bezierCurveTo(cx - 1.2 * q, cy - 0.7 * q, cx - 1.1 * q, cy - high * 1.4 * q, cx, cy - high * 1.4 * q);
    c.bezierCurveTo(
      cx + 1.1 * q,
      cy - high * 1.4 * q,
      cx + 1.2 * q,
      cy - 0.7 * q,
      cx + 0.75 * q,
      cy + 0.2 * q,
    );
    c.closePath();
    c.fillStyle = living ? skin : glaze;
    c.fill();
    c.strokeStyle = living ? '#2a0d1c88' : mark;
    c.lineWidth = 2;
    c.stroke();
    for (const side of [-1, 1]) {
      const ex = cx + 0.58 * side * q,
        ey = cy - 0.95 * q,
        r = 0.22 * q;
      // A narrow eye with a level slit, sunk in a dark socket.
      if (living) oval(ex, ey, 1.35 * r, 1.1 * r, '#0c0608');
      oval(ex, ey, r, 0.5 * r * Math.max(0.1, p.lid), living ? '#c07a1c' : mark);
      oval(ex + p.gx * r, ey, r * 0.62, r * 0.16 * p.lid, '#060204');
    }
  };
  const dry = tale.dry;
  // What is inside is drawn before the pot, what is outside after it.
  const rides = tale.way[0][1] === 'carry' || p.y > 2;
  if (inside && rides) {
    if (tale.way[0][1] !== 'carry') for (let i = 0; i < 8; i++) arm(i);
    body();
  }
  if (inside) for (let i = 0; i < 8; i++) if (tale.way[i][1] === 'bloom') arm(i);
  pot(off, p.lift, here.kind);
  if (!inside || tale.way[0][1] === 'carry' || tale.way[0][0] === 'carry') {
    c.globalAlpha = dry;
    if (!(inside && p.y < 1.5)) for (let i = 0; i < 8; i++) arm(i);
    if (!inside) body();
    c.globalAlpha = 1;
  }
  if (tale.ink >= 0 && tale.ink < 4) {
    const go = smooth(1, 3.4, tale.ink),
      from = tale.from,
      goal = tale.pots[tale.inkOn];
    for (let i = 0; i < 46; i++) {
      const q = i * 2.4,
        r = 130 * Math.sqrt(i / 46) * smooth(0, 0.8, tale.ink) * (1 - 0.6 * go);
      spot(
        mix(X(from[0]) + 90 * smooth(0, 1, tale.ink), X(goal.x), go) + r * Math.cos(q),
        mix(Y(from[1]), Y(1.2), go) + r * Math.sin(q),
        70 * (1 - 0.5 * go),
        go > 0.8 ? '#1a0f3a55' : '#1a0f3acc',
      );
    }
  }
}
