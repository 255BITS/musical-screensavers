import { TAU, clamp, mix, smooth } from '../random.js';
import { ABOVE, OPEN, RARE, SPREAD, Tale, each, rings, visitor } from './calyx-tale.js';

const { sin, cos, PI, abs } = Math;
const dresses = [
  ['#3a0018', '#c8063e', '#ff7a4e'],
  ['#140450', '#6a14e0', '#e06aff'],
  ['#3a0604', '#d83c06', '#ffb23c'],
  ['#021e24', '#067a72', '#8cffb8'],
];
const guest = ['#120a2c', '#3a1a80', '#ff7a1c', '#2a1c58', '#7a5cff'];
const white = ['#1a1030', '#4a3a78', '#a08ad0'];

// Where the birds hang in the air: how far out, how far round, how large.
const places = [
  [2.7, 0.1, 1.15],
  [3.1, -0.16, 0.85],
  [2.5, 0.2, 0.95],
  [3.2, 0.05, 1.25],
  [2.8, -0.2, 0.8],
  [2.6, 0.14, 1.1],
  [3.2, -0.05, 0.9],
  [2.7, 0.18, 1.05],
];

// The lily and its birds from straight above, in flat color, for screens
// without accelerated WebGL.
export function garden({ c, t, clock, w, h, design, a, b, d, punch, cache, meter, rect, oval, gradient, spot }) {
  if (!cache.tale) {
    cache.tale = new Tale(false);
    cache.from = clock;
    cache.steps = cache.bed = 0;
    cache.first = Math.floor(97 * abs(design[4] + design[9])) % dresses.length;
  }
  const { tale } = cache;
  const goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = Math.floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = punch[0] + punch[3];
    const beat = hit - cache.bed > 0.16;
    if (meter.activity > 0.5 && tale.act === 'fly' && tale.age > 2 &&
        (beat || tale.age > 3.8) && tale.up === each && cache.shown !== tale.rounds) {
      cache.shown = tale.rounds;
      cache.until = cache.steps + 12 * 30;
    }
    tale.step(1 / 30, beat, cache.steps < (cache.until ?? 0), undefined, meter.activity);
    cache.bed += (hit - cache.bed) * 0.2;
    cache.steps++;
  }
  const f = 1 - clamp(cache.steps - goal);
  const now = tale.read(f);
  const loose = Array.from(tale.t, (v, i) => mix(tale.before.t[i], v, f));
  const sits = 1 - loose[visitor];
  const open = now[OPEN],
    above = now[ABOVE];
  const shape = (draw, color) => {
    c.beginPath();
    draw();
    c.fillStyle = color;
    c.fill();
  };
  const at = (x, y, turn, size, draw) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(size, size);
    draw();
    c.restore();
  };

  rect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h, gradient(0, -h, 0, h, '#12082c', '#0a0c26', '#04040e'));
  const wreath = smooth(0, 1, now[RARE]);
  const zoom = (h / 3.5) * mix(1, 0.8, above) * (1 - 0.11 * wreath);
  c.save();
  c.scale(zoom, zoom);
  for (let i = 0; i < 9; i++) {
    const r = 0.7 * ((i + 0.25 * clock) % 9);
    c.beginPath();
    c.arc(0, 0, r + 0.6, 0, TAU);
    c.lineWidth = 0.05;
    c.strokeStyle = `rgba(150,70,170,${0.24 * (1 - r / 6.3)})`;
    c.stroke();
  }
  for (let i = 0; i < 34; i++) {
    const r = 2.9 + 5.5 * (i / 34) ** 0.7,
      size = 0.62 + 0.16 * b[i][2];
    at(r * cos(2.4 * i) + 0.1 * a[i][0], r * sin(2.4 * i) + 0.1 * d[i][1], 3 * i, size, () => {
      shape(
        () => {
          c.moveTo(0, 0);
          c.arc(0, 0, 1, 0.2, TAU - 0.2);
        },
        i % 5 ? '#0e2a2a' : '#3a0e24',
      );
      c.lineWidth = 0.03;
      c.strokeStyle = '#2f5a50';
      c.stroke();
      c.beginPath();
      for (let j = 1; j < 9; j++) {
        c.moveTo(0, 0);
        c.lineTo(0.9 * cos(0.2 + j * 0.65), 0.9 * sin(0.2 + j * 0.65));
      }
      c.stroke();
    });
  }

  const petal = (long, wide, dress) => {
    shape(
      () => {
        c.moveTo(0, 0);
        c.bezierCurveTo(0.35 * long, -1.15 * wide, 0.8 * long, -0.95 * wide, long, 0);
        c.bezierCurveTo(0.8 * long, 0.95 * wide, 0.35 * long, 1.15 * wide, 0, 0);
      },
      gradient(0, 0, long, 0, ...dress),
    );
    c.lineWidth = 0.018;
    c.strokeStyle = '#0000002e';
    c.stroke();
    c.beginPath();
    c.moveTo(0.1 * long, 0);
    c.lineTo(0.85 * long, 0);
    c.stroke();
  };
  // The beak is at the origin and the tail lies along x.
  const bird = (coat, k, flap) => {
    const [back, tail, throat, far, edge] = coat;
    for (const s of [-1, 1])
      for (const echo of [2, 1, 0]) {
        c.save();
        c.translate(0.62, 0.08 * s);
        c.scale(k, s * k);
        c.rotate(-0.15 + 0.62 * sin(flap - 0.55 * echo));
        c.globalAlpha = echo ? 0.3 / echo : 1;
        shape(
          () => {
            c.moveTo(-0.1, 0);
            c.quadraticCurveTo(-0.12, 0.6, 0.16, 1.08);
            c.quadraticCurveTo(0.34, 0.6, 0.24, 0);
          },
          gradient(0, 0, 0, 1.05, back, far, edge),
        );
        c.lineWidth = 0.012;
        c.strokeStyle = '#ffffff55';
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          c.moveTo(-0.05 + 0.05 * i, 0.12);
          c.lineTo(0.04 + 0.035 * i, 0.9 - 0.09 * i);
        }
        c.stroke();
        c.restore();
      }
    for (let i = -2; i <= 2; i++)
      at(1.02, 0, 0.17 * i, 1, () => {
        oval(0.25, 0, 0.27, 0.05, tail);
        oval(0.48, 0, 0.05, 0.035, '#fff');
      });
    shape(() => {
      c.moveTo(0.36, -0.08);
      c.bezierCurveTo(0.6, -0.26, 0.9, -0.17, 1.12, -0.05);
      c.lineTo(1.12, 0.05);
      c.bezierCurveTo(0.9, 0.17, 0.6, 0.26, 0.36, 0.08);
    }, back);
    c.lineWidth = 0.014;
    c.strokeStyle = '#ffffff50';
    c.beginPath();
    for (let i = 0; i < 6; i++) c.ellipse(0.5 + 0.1 * i, 0, 0.05, 0.13 - 0.013 * i, 0, -PI / 2, PI / 2);
    c.stroke();
    oval(0.46, 0, 0.09, 0.135, throat);
    oval(0.38, 0, 0.13, 0.115, back);
    shape(() => {
      c.moveTo(0, 0);
      c.lineTo(0.3, -0.022);
      c.lineTo(0.3, 0.022);
    }, '#16131c');
    for (const s of [-1, 1]) {
      oval(0.35, 0.095 * s, 0.032, 0.026, '#fff');
      oval(0.345, 0.1 * s, 0.022, 0.02, '#0c0a12');
    }
  };

  // Small lilies that sleep on.
  for (let n = 1; n < 5; n++) {
    const r = 5.3 + 1.6 * cos(1.84 * n);
    at(r * cos(2.395 * n + 0.4), r * sin(2.395 * n + 0.4), n, 0.42, () => {
      for (let i = 0; i < 30; i++)
        at(0, 0, i * 0.628 + Math.floor(i / 10) * 0.3, 1.15 - 0.3 * Math.floor(i / 10), () =>
          petal(1.9, 0.38, white),
        );
    });
  }
  const out = now[SPREAD];
  const heart = () => {
    if (above > 0.02 || out > 0) {
      c.save();
      c.scale(mix(0.3, 1, out), mix(0.3, 1, out));
      for (let i = 0; i < 60; i++) {
        const q = i * 2.4,
          r = 0.95 + 0.25 * ((i * 0.618) % 1);
        c.lineWidth = 0.03;
        c.strokeStyle = '#e08a24';
        c.beginPath();
        c.moveTo(0.4 * cos(q), 0.4 * sin(q));
        c.lineTo(r * cos(q), r * sin(q));
        c.stroke();
        oval(r * cos(q), r * sin(q), 0.05, 0.05, '#ffd65a');
      }
      oval(0, 0, 0.5, 0.5, '#1a0610');
      for (let i = 0; i < 6; i++) oval(0, 0, 0.42 - 0.06 * i, 0.42 - 0.06 * i, ['#5a0a10', '#a01c0c', '#e04a10', '#ff8a2a', '#ffc070', '#fff0d0'][i]);
      c.restore();
    }
  };
  const was = dresses[(cache.first + Math.max(0, tale.dress - 1)) % dresses.length],
    is = dresses[(cache.first + tale.dress) % dresses.length];
  // From the outside in: petals, then the fire, then the birds above both.
  const dress = (i) => (tale.coat[i] > 0.5 ? is : was);
  const place = (ring, j) => ((j + 0.5 * (ring % 2)) * TAU) / each + 0.05 * t;
  // The light of the heart falls out through every gap.
  for (let j = 0; j < each; j++) {
    const gone = smooth(0.3, 0.7, loose[j]) * (j === tale.hero ? 1 - sits : 1);
    if (!gone) continue;
    at(0, 0, place(0, j), 1, () => {
      c.globalAlpha = 0.2 * gone;
      // One tongue inside the other, so that the edge is soft.
      const glow = gradient(0, 0, 5.4, 0, '#ffe2a0', '#ffb84a88', '#ffb84a00');
      for (let n = 1; n < 5; n++)
        shape(() => {
          c.moveTo(0, 0);
          c.bezierCurveTo(1.4, -0.52 * n, 5.4, -0.72 * n, 5.4, 0);
          c.bezierCurveTo(5.4, 0.72 * n, 1.4, 0.52 * n, 0, 0);
        }, glow);
      c.globalAlpha = 1;
    });
  }
  for (let ring = 0; ring < rings; ring++)
    for (let j = 0; j < each; j++) {
      const blue = !ring && j === tale.hero && sits > 0.65;
      const i = ring * each + j;
      if (loose[i] > 0.35 && !blue) continue;
      const long = mix(2.35 - 0.36 * ring, 2.2 - 0.16 * ring, out) * mix(0.72, 1, open);
      at(0, 0, place(ring, j), 1 + 0.03 * sin(0.8 * t + ring), () =>
        petal(long, 0.56 - 0.05 * ring, blue ? ['#120a2c', '#3a1a80', '#a08aff'] : dress(ring * each + j)),
      );
    }
  heart();
  for (let i = 0; i < rings * each; i++) {
    if (loose[i] <= 0.35) continue;
    const ring = Math.floor(i / each), j = i % each;
    const k = smooth(0, 0.62, loose[i]),
      up = smooth(0.2, 1, loose[i]);
    const [out_, round, size] = places[j];
    const form = ring ? 1 : wreath;
    const angle = place(ring, j) + up * mix(round + 0.12 * sin(0.4 * clock + 2 * j), 0.05 * sin(t + ring), form);
    const hover = out_ * mix(0.78, 1, above) + 0.2 * sin(0.8 * clock + j);
    const r = mix(ring ? 1.9 - ring * 0.31 : 0, mix(hover, 3.8 - 0.65 * ring, form), up);
    const [root, mid, lip] = dress(i);
    const yaw = angle + up * mix(0.6 * sin(j * 2.3), 0.35, form);
    at(r * cos(angle), r * sin(angle), yaw, mix(1.15, mix(size, 0.68 - 0.06 * ring, form), up), () =>
      bird([mid, root, root, mid, lip], smooth(0.3, 1, k), (13 + 0.32 * sin(i)) * clock + 2 * i),
    );
  }
  // The one that is always up.
  const sip = clamp(0.5 + 0.9 * sin(0.55 * t)),
    off = mix(1.5, 0.3, sip);
  const side = 0.25 * sin(0.23 * t) + 0.35;
  if (sits < 0.65) at(off * cos(side), off * sin(side), side, 1.25, () => bird(guest, 1 - sits, 14 * clock));
  c.restore();
  spot(0, 0, 0.5 * h, '#ffe9a81c');
}
