import { TAU, clamp, mix, random, smooth } from '../random.js';

const { sin, cos, floor, exp, log, PI } = Math;
// The same three worlds as in opal.js, seen flat: where we look, what comes to
// lie in the middle of the bubble, where the next bubble hangs and grows from.
const places = [
  { at: [0.4, 2.7], heart: [0.2, 1.9], seat: [5.4, 5.1], size: 1.35 },
  { at: [0.3, 2.6], heart: [0, 2.1], seat: [4.7, 4.9], size: 1.7, from: [3.35, 2.55] },
  { at: [0.9, 1.7], heart: [0.1, 1.1], seat: [5.38, 2.02], size: 1.9, from: [3.25, 1.45] },
];
const reach = 6.3,
  unit = 92,
  long = 13,
  fly = 5.4;

// Each world is drawn in its own measure, with y pointing up.
function sea({ c, t, punch, fill, line, disc, sky }) {
  sky('#0a1633', '#17435c', '#6b6a72');
  for (let i = 0; i < 40; i++)
    disc(((i * 7.31) % 22) - 11, 2 + ((i * 3.77) % 7), 0.02 + 0.02 * ((i * 0.37) % 1), '#dcecff');
  const roll = 0.023 * sin(0.9 * t) + 0.012 * punch[0];
  c.save();
  c.translate(0, 0.08 * sin(0.95 * t));
  c.rotate(roll);
  for (const [x, top, size] of [
    [-1.65, 4.5, 0.86],
    [0.05, 5.6, 1.14],
    [1.55, 4.7, 1],
  ]) {
    line([x, 0.5, x - 0.1, top], '#8a5a30', 0.1);
    for (let n = 0; n < 3; n++) {
      const low = mix(0.95, top, 0.29 * n) + 0.25,
        high = mix(0.95, top, 0.29 * (n + 1)),
        wide = size * (0.62 - 0.12 * n),
        belly = 0.28 * size + 0.08 * punch[0];
      c.beginPath();
      c.moveTo(x - wide, low);
      c.quadraticCurveTo(x, low + 0.2, x + wide * 0.8, low);
      c.quadraticCurveTo(x + wide * 0.8 + belly, (low + high) / 2, x + wide * 0.7, high);
      c.lineTo(x - wide * 0.8, high);
      c.quadraticCurveTo(x - wide * 0.8 + belly, (low + high) / 2, x - wide, low);
      fill(n === 1 ? '#e2574c' : '#fff0d2');
    }
    line([x - 0.1, top, x + 0.7, top - 0.12 + 0.06 * sin(5 * t), x - 0.1, top - 0.26], '#e2574c', 0.05);
  }
  c.beginPath();
  c.moveTo(4.35, 2.02);
  c.lineTo(1.6, 4.4);
  c.quadraticCurveTo(2.3, 2.4, 2, 1.5);
  fill('#ffe9c4');
  line([2.6, 1.1, 4.35, 2.02], '#8a5a30', 0.11);
  c.beginPath();
  c.moveTo(-3.3, 1.75);
  c.quadraticCurveTo(-1.6, 0.62, 1, 0.75);
  c.quadraticCurveTo(2.4, 0.85, 3.4, 1.3);
  c.quadraticCurveTo(2.9, -0.2, 2.1, -0.6);
  c.lineTo(-2.8, -0.6);
  fill('#5a2f1c');
  line([-3.24, 1.45, -1.6, 0.5, 1, 0.52, 3.2, 1.05], '#e8a23a', 0.09);
  for (let i = 0; i < 9; i++) disc(-2.4 + 0.52 * i, 0.22 + 0.012 * (i - 4) ** 2, 0.09, '#ffdd8a');
  disc(-3.4, 2.15, 0.16, '#ffdd8a');
  c.restore();
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    c.moveTo(-40, -30);
    for (let x = -40; x <= 40; x += x < -12 || x >= 12 ? 14 : 0.5)
      c.lineTo(
        x,
        -0.38 * k + 0.07 * sin(1.7 * x + (1.2 + 0.2 * k) * t + 2 * k) + 0.05 * punch[0] * sin(3 * x)
      );
    c.lineTo(40, -30);
    fill(['#1c6076', '#154d66', '#103c55', '#0b2b43'][k]);
  }
}
function village({ c, t, lightBands, fill, line, disc, sky }) {
  sky('#24285e', '#a2508a', '#f49a70');
  for (const [y, h, tint, step] of [
    [1.1, 2.3, '#8a63a6', 2.7],
    [0.9, 1.3, '#55509a', 1.9],
  ]) {
    c.beginPath();
    c.moveTo(-40, -2);
    for (let i = -14; i <= 14; i++) c.lineTo(i * step, y + h * (0.55 + 0.45 * sin(i * 2.4 + h)));
    c.lineTo(40, -2);
    fill(tint);
  }
  c.beginPath();
  c.moveTo(-40, -30);
  c.lineTo(-40, 0.6);
  c.bezierCurveTo(-8, 1.6, 6, 0.3, 40, 0.9);
  c.lineTo(40, -30);
  fill('#c3c2ee');
  const fir = (x, y, h) => {
    for (let i = 0; i < 4; i++) {
      const r = h * (0.32 - 0.065 * i),
        b = y + h * (0.1 + 0.2 * i);
      line([x - r, b, x, b + 0.36 * h, x + r, b], '#1d6a5c');
      line(
        [x - r, b, x - 0.55 * r, b + 0.14 * h, x, b + 0.05 * h, x + 0.55 * r, b + 0.14 * h, x + r, b],
        '#eef2ff'
      );
    }
  };
  for (const [x, h] of [
    [-7.4, 3],
    [-6, 2.2],
    [6.4, 2.4],
    [7.8, 3.2],
    [-9.4, 3.4],
    [9.6, 2.8],
  ])
    fir(x, 0.5, h);
  const window = (x, y, w, h, i) => {
    line([x - w, y, x - w, y + h, x + w, y + h, x + w, y], '#5d3323');
    c.globalAlpha = 0.45 + 0.55 * lightBands[i % 12];
    line(
      [x - 0.8 * w, y + 0.06, x - 0.8 * w, y + h - 0.06, x + 0.8 * w, y + h - 0.06, x + 0.8 * w, y + 0.06],
      '#ffd873'
    );
    c.globalAlpha = 1;
  };
  line([-2.7, 0.2, -2.7, 3.2, -1.7, 3.2, -1.7, 0.2], '#c6b5c4');
  line([-2.85, 3.2, -2.2, 6, -1.55, 3.2], '#6b6fae');
  disc(-2.2, 2.7, 0.3, '#ffe39a');
  line([-2.2, 2.93, -2.2, 2.7, -2.06, 2.82], '#3a2420', 0.05);
  [
    [-0.4, 0.4, 0.85],
    [5.2, 0.35, 0.8],
    [-4.2, 0, 1.1],
    [2.9, -0.2, 1.25],
  ].forEach(([x, y, s], i) => {
    line([x - s, y, x - s, y + s, x + s, y + s, x + s, y], ['#e8c0a0', '#d9cfe0', '#f0d8ae', '#e9b48c'][i]);
    line(
      [
        x + 0.3 * s,
        y + 1.4 * s,
        x + 0.3 * s,
        y + 2.18 * s,
        x + 0.52 * s,
        y + 2.18 * s,
        x + 0.52 * s,
        y + 1.4 * s,
      ],
      '#8a4a3a'
    );
    line(
      [
        x - 1.25 * s,
        y + 0.92 * s,
        x - 0.85 * s,
        y + 1.85 * s,
        x + 0.85 * s,
        y + 1.85 * s,
        x + 1.25 * s,
        y + 0.92 * s,
      ],
      '#f4f6ff'
    );
    line(
      [x - 0.17 * s, y, x - 0.17 * s, y + 0.65 * s, x + 0.17 * s, y + 0.65 * s, x + 0.17 * s, y],
      '#9a3b30'
    );
    for (const k of [-0.6, 0.6]) window(x + k * s, y + 0.25 * s, 0.22 * s, 0.4 * s, 3 * i + (k > 0));
  });
  for (const [y, r] of [
    [-0.25, 0.36],
    [0.25, 0.26],
    [0.64, 0.18],
  ])
    disc(0.85, y, r, '#fbfcff');
  line([0.65, 0.78, 1.05, 0.78], '#26273f', 0.07);
  line([0.74, 0.78, 0.74, 1.05, 0.96, 1.05, 0.96, 0.78], '#26273f');
  line([0.65, 0.48, 1.06, 0.48, 1.08, 0.15], '#dc3a42', 0.09);
  for (let i = 0; i < 60; i++) {
    const fall = (i * 0.618 + t * (0.04 + 0.03 * ((i * 0.37) % 1))) % 1;
    disc(
      ((i * 7.13) % 20) - 10 + 0.3 * sin(t + i),
      7.5 - 10 * fall,
      0.03 + 0.03 * ((i * 0.71) % 1),
      '#ffffff'
    );
  }
}
function isle({ c, t, punch, cache, fill, line, disc, sky }) {
  sky('#4f86cf', '#c9a6c9', '#ffb884');
  for (let i = 0; i < 26; i++) {
    const x = ((i * 5.37 + 0.05 * t * (1 + (i % 3))) % 26) - 13;
    disc(
      x,
      0.6 + 1.1 * sin(i * 2.1) * (i % 2) - 0.09 * i,
      0.9 + 0.7 * ((i * 0.618) % 1),
      i % 2 ? '#f7cdb9' : '#d9b3cf'
    );
  }
  c.beginPath();
  c.rect(-40, -40, 80, 38.4);
  fill('#c9a6cf');
  const land = (x, y, r, deep) => {
    c.beginPath();
    c.moveTo(x - r, y);
    c.bezierCurveTo(x - 0.8 * r, y - 0.5 * deep, x - 0.2 * r, y - 0.7 * deep, x + 0.1 * r, y - deep);
    c.bezierCurveTo(x + 0.4 * r, y - 0.6 * deep, x + 0.8 * r, y - 0.5 * deep, x + r, y);
    fill('#6d5670');
    c.beginPath();
    c.ellipse(x, y, r, 0.13 * r, 0, 0, TAU);
    fill('#78c052');
  };
  land(-5, 1.5, 0.8, 1);
  land(5.4, -1.8, 0.95, 1.2);
  land(0, 0, 3.2, 3);
  line([-1.35, 0, -0.95, 1.3, -0.75, 2.7, -0.45, 2.7, -0.6, 1.2, -0.75, 0], '#6d4636');
  cache.bloom ??= Array.from(
    { length: 170 },
    ((rng) => () => {
      const a = TAU * rng(),
        r = rng() ** 0.5;
      return [
        -0.7 + 1.85 * r * cos(a),
        3.1 + 1.05 * r * sin(a) + 0.2 * sin(3 * a),
        0.16 + 0.2 * rng(),
        floor(4 * rng()),
      ];
    })(random(7))
  );
  for (const [x, y, r, k] of cache.bloom)
    disc(
      x + 0.03 * sin(1.4 * t + y),
      y,
      r * (1 + 0.12 * punch[k]),
      ['#e4679b', '#ff9cc0', '#ffbfd6', '#ffdce8'][k]
    );
  // Timber cottage, with a projecting eave and a little sun in the glass.
  line([-3.18, 0, -3.18, 0.7, -1.72, 0.7, -1.72, 0], '#97634a');
  line([-3.32, 0.64, -2.96, 1.06, -1.98, 1.06, -1.56, 0.64], '#453750');
  line([-3.32, 0.68, -2.96, 1.1, -1.98, 1.1, -1.56, 0.68], '#ffe8c6', 0.064);
  line([-2.57, 0, -2.57, 0.49, -2.3, 0.49, -2.3, 0], '#422b33');
  for (const x of [-2.9, -2.01]) {
    line([x - 0.13, 0.23, x - 0.13, 0.48, x + 0.13, 0.48, x + 0.13, 0.23], '#ffdf80');
    line([x, 0.23, x, 0.48], '#5f3c31', 0.025);
  }
  line([2.35, 0.4, 2.35, 0.02], '#ffc9a4', 0.08);
  line([2.5, 0.4, 2.5, 0.02], '#ffc9a4', 0.08);
  line([2.1, 0.32, 2.36, 1.05, 2.48, 1.05, 2.76, 0.32], '#f2b32c');
  line([2.45, 0.93, 2.7, 0.8, 2.92, 0.98, 3.12, 1.24], '#ffc9a4', 0.08);
  disc(2.46, 1.23, 0.19, '#ffc9a4');
  disc(2.38, 1.29, 0.2, '#7a3b1d');
  line([2.22, 1.32, 1.95 + 0.04 * sin(3 * t), 1.12, 2, 0.8], '#7a3b1d', 0.12);
  c.beginPath();
  c.arc(3.18, 1.35, 0.11, 0, TAU);
  c.strokeStyle = '#e8a23a';
  c.lineWidth = 0.03;
  c.stroke();
}
const worlds = [sea, village, isle];

export function opal({ c, musicalTime: t, w, h, design, punch, lightBands, cache }) {
  const first = floor(3 * clamp(0.5 + 0.42 * design[8] + 0.3 * design[3], 0, 0.99));
  const turn = floor(t / long),
    age = t - turn * long,
    here = (first + turn) % 3,
    cargo = (here + 1) % 3;
  const { at, seat, size, from } = places[here];
  // How far the bubble is blown up. The moon is there from the start.
  const k = from ? smooth(turn ? 1 : -4, turn ? 5 : 0.6, age) : 1,
    radius = Math.max(0.001, size * k);
  const middle = seat.map((x, i) => (from ? mix(from[i], x, k) : x) + 0.06 * k * sin(0.8 * t + i));
  const scale = radius / reach,
    goal = places[cargo].at.map((x, i) => middle[i] + scale * (x - places[cargo].heart[i]));
  // In through the film, at an even pace.
  const e = smooth(long - fly, long, age),
    zoom = exp(mix(log(unit), log(unit / scale), e)),
    near = (unit / zoom - scale) / (1 - scale),
    look = goal.map((x, i) => x + near * (at[i] - x));
  const fill = (tint) => {
    c.fillStyle = tint;
    c.fill();
  };
  const pen = {
    c,
    t,
    punch,
    lightBands,
    cache,
    fill,
    disc: (x, y, r, tint) => {
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      fill(tint);
    },
    // A polygon, or with a width a stroke.
    line: (p, tint, wide) => {
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
      if (!wide) return fill(tint);
      c.strokeStyle = tint;
      c.lineWidth = wide;
      c.stroke();
    },
    sky: (...tints) => {
      const g = c.createLinearGradient(0, 8, 0, 0);
      tints.forEach((tint, i) => g.addColorStop(i / 2, tint));
      c.fillStyle = g;
      c.fillRect(-60, -40, 120, 80);
    },
  };
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.rect(-w, -h, 2 * w, 2 * h);
  c.clip();
  c.scale(zoom, -zoom);
  c.translate(-look[0], -look[1]);
  if (e < 0.97) worlds[here](pen);
  c.save();
  c.translate(...middle);
  const swell = 1 + 8 * smooth(0.8, 1, e) ** 2,
    rim = radius * swell;
  const round = () => {
    c.beginPath();
    c.ellipse(
      0,
      0,
      rim * (1 + 0.02 * sin(2 * t) + 0.02 * punch[0]),
      rim * (1 - 0.02 * sin(2 * t)),
      0,
      0,
      TAU
    );
  };
  c.save();
  round();
  c.clip();
  c.scale(scale, scale);
  c.translate(-places[cargo].heart[0], -places[cargo].heart[1]);
  worlds[cargo](pen);
  c.restore();
  if (swell < 1.2) {
    const g = c.createRadialGradient(0, 0, 0.72 * radius, 0, 0, radius);
    g.addColorStop(0, '#ffffff00');
    g.addColorStop(0.45, '#ffd0f038');
    g.addColorStop(0.7, '#a8f4ff60');
    g.addColorStop(0.88, '#fff0a878');
    g.addColorStop(1, '#ffb0e8c0');
    round();
    fill(g);
    c.strokeStyle = '#ffffffd0';
    c.lineWidth = 0.012 * radius;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 0.8 * radius, 0.72 * PI, 0.88 * PI);
    c.lineWidth = 0.13 * radius;
    c.lineCap = 'butt';
    c.strokeStyle = '#ffffff88';
    c.stroke();
  }
  c.restore();
  // Small ones that rise from where it was blown.
  if (from)
    for (let i = 0; i < 9; i++) {
      const q = (0.13 * t + i * 0.618) % 1,
        r =
          (0.07 + 0.1 * ((i * 0.37) % 1)) *
          smooth(0, 0.1, q) *
          (1 - smooth(0.93, 1, q)) *
          (1 - smooth(0.2, 0.6, e));
      if (r <= 0) continue;
      c.beginPath();
      c.arc(from[0] - 1.9 * q + 0.2 * sin(5 * q + i), from[1] + 3.6 * q, r, 0, TAU);
      c.strokeStyle = ['#ffd6f2', '#b8f4ff', '#fff0b0'][i % 3];
      c.lineWidth = 0.035;
      c.stroke();
    }
  c.restore();
}
