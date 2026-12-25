import { TAU, clamp, mix, smooth } from '../random.js';
import { procession } from './encounters.js';

const { sin, cos, abs, acos, floor, PI } = Math;
const count = 230,
  golden = 2.39996323;

// The medusa scene on paper: the small jellies drift, gather into one great
// jellyfish, hang themselves up as a chandelier, and swim off as a dragon.
const pictures = [
  (i, { t, w, h, a, b }) => {
    const u = (i * 0.61803 + 0.012 * t) % 1;
    return [
      w * (1.9 * ((i * 0.7548) % 1) - 0.95) + 60 * a[i][0],
      h * (1 - 2 * u),
      8 + 9 * abs(b[i][1]),
      i % 5 ? 0 : 2,
    ];
  },
  (i, { t }) => {
    const pulse = 0.5 + 0.5 * sin(1.9 * t);
    if (i < 130) {
      const u = (i + 0.5) / 130,
        th = acos(1 - 1.1 * u);
      const x = sin(golden * i + 0.1 * t) * sin(th) * (1 - 0.16 * pulse * u);
      return [250 * x, -90 - 200 * cos(th) - 20 * pulse * u, 17 + 8 * u, u > 0.86 ? 2 : u > 0.4 ? 1 : 0];
    }
    const strand = (i - 130) % 10,
      k = floor((i - 130) / 10) / 9;
    const x = (strand - 4.5) * 49 * (1 - 0.16 * pulse) * (1 - 0.35 * k * k) + 26 * k * sin(1.9 * t - 4 * k);
    return [x, -50 + 330 * k, 16 - 8 * k, k < 0.5 ? 2 : 1];
  },
  (i, { t }) => {
    const turn = 0.1 * t;
    if (i < 48) {
      const hoop = i < 24 ? 0 : i < 40 ? 1 : 2,
        many = [24, 16, 8][hoop],
        r = [300, 205, 110][hoop];
      const q = (TAU * i) / many + turn;
      return [r * cos(q), 60 - 115 * hoop + 0.14 * r * sin(q), 22 - 2 * hoop, 3];
    }
    if (i < 144) {
      const hoop = i < 96 ? 0 : i < 128 ? 1 : 2,
        r = [300, 205, 110][hoop];
      const k = ((i - 48) * 6.02) / [48, 32, 16][hoop],
        q = (TAU * k) / 6.02 + turn;
      const sag = 1 - (2 * (k % 1) - 1) ** 2;
      return [r * cos(q), 78 - 115 * hoop + 0.14 * r * sin(q) + 60 * sag, 8 + 3 * sag, 4];
    }
    if (i < 190) {
      const k = (i - 144) / 46;
      return [(10 + 24 * abs(sin(9 * k))) * sin(golden * i + t), 130 - 640 * k, 11, 3];
    }
    const k = (i - 190) / 40;
    return [48 * sin(PI * k ** 0.6) * sin(golden * i - turn), 140 + 115 * k, 10, 4];
  },
  (i, { t }) => {
    const row = floor(i / 5) / 45,
      lane = (i % 5) - 2;
    const [x, y] = wyrm(0.05 + row, t),
      wide = 27 * (1 - row) ** 0.8;
    return [x + 5 * lane, y + lane * wide, 7 + 0.6 * wide, abs(lane) > 1 ? 1 : 5];
  },
];
// The line of the dragon, from its neck to its tail.
const wyrm = (k, t) => [-330 + 760 * k, 95 * sin(5.2 * k - 1.6 * t) * (0.5 + 0.5 * k) - 60];

// A skull of dark glass with fire in its cracks: swept spines, needles, an
// ember in an empty socket.
function head({ c, t, spot }, there) {
  const [x, y] = wyrm(0.03, t);
  c.save();
  c.globalAlpha = there;
  c.translate(x, y);
  c.lineCap = 'round';
  c.strokeStyle = '#ff8a3cb0';
  c.lineWidth = 3;
  c.beginPath();
  for (const [a, b] of [
    [-34, -96],
    [-24, -62],
    [30, 58],
  ]) {
    c.moveTo(0, a);
    c.quadraticCurveTo(60, a + 0.4 * (b - a), 150, b + 6 * sin(t + a));
  }
  c.stroke();
  c.fillStyle = '#2a0710f0';
  c.strokeStyle = '#ff6a24d0';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(60, -40);
  c.quadraticCurveTo(-10, -52, -60, -22);
  c.lineTo(-132, -8);
  c.lineTo(-52, 8);
  c.lineTo(-20, 14);
  c.lineTo(-124, 34);
  c.quadraticCurveTo(-60, 48, 60, 40);
  c.fill();
  c.stroke();
  c.fillStyle = '#c4e4ffc0';
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const u = -122 + 17 * i,
      long = i % 2 ? 13 : 24;
    c.moveTo(u, -7 + 3 * i);
    c.lineTo(u + 3, -7 + 3 * i + long);
    c.lineTo(u + 7, -6 + 3 * i);
  }
  c.fill();
  spot(-34, -20, 26, '#ff6a2ab0');
  spot(-200, -20 + 10 * sin(1.3 * t), 60, '#bfe6ffa0');
  c.restore();
}

export function medusa(s) {
  const { c, t, w, h, rect, gradient, spot, clock, colors, lightBands, oval } = s;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0a7d964a', '#09334c83', '#0109169a'));
  spot(0.48 * w, -h, 1.28 * h, '#06bdbb64');
  // Drift for 5 seconds, then hold each of the three pictures for 12.
  const marks = [5, 18, 31, 44],
    time = clock % 48,
    act = marks.filter((m) => time >= m).length;
  const from = (act + 3) % 4,
    to = act % 4;
  const k = act ? (time - marks[act - 1]) / 4 : 1;
  large(s, act ? mix(from ? 1 : 0, to ? 1 : 0, clamp(k)) : 0);
  const tints = [colors[0], colors[1], colors[2], '#ffc66b', '#dff5ff', '#f0401c'];
  for (let i = 0; i < count; i++) {
    const e = smooth(0, 1, clamp(1.6 * k - 0.6 * ((i * 0.5698) % 1)));
    const p = pictures[from](i, s),
      q = pictures[to](i, s);
    const bend = 90 * sin(PI * e);
    const x = mix(p[0], q[0], e) + bend * sin(i),
      y = mix(p[1], q[1], e) + bend * cos(i);
    const r = mix(p[2], q[2], e) * (1 + 0.12 * sin(2.6 * t + i)),
      tint = tints[(e > 0.5 ? q : p)[3]];
    const bright = lightBands[i % 12];
    if (bright > 0.45) spot(x, y, 2.4 * r, tint + '50');
    c.strokeStyle = tint + '90';
    c.lineWidth = 1;
    c.beginPath();
    for (let j = -1; j <= 1; j++) {
      c.moveTo(x + 0.6 * j * r, y);
      c.quadraticCurveTo(x + 0.6 * j * r + 4 * sin(2 * t + i), y + r, x + 0.4 * j * r, y + 1.7 * r);
    }
    c.stroke();
    oval(x, y, r, 0.86 * r, '#0a2146', 0, PI, TAU);
    oval(x, y, r, 0.86 * r, tint + (bright > 0.45 ? 'e0' : '98'), 0, PI, TAU);
    oval(x, y, r, 0.2 * r, tint);
  }
  const beast = to === 3 ? clamp(1.8 * k - 0.8) : from === 3 ? clamp(1 - 2 * k) : 0;
  if (beast) head(s, beast);
}

// The nine large ones, faint once the small ones have taken shape.
function large(s, away) {
  const { c, t, a, b, d, spot, oval, m, colors } = s;
  const { duet, side, spacing, height, lag } = procession(s.design);
  c.save();
  c.globalAlpha = 1 - 0.8 * away;
  for (let i = 8; i >= 0; i--) {
    const partner = i === 1 && duet;
    const angle = (partner ? -lag : i * 2.39) + 0.57 * t;
    const x = partner
      ? side * (spacing * 139 - 166)
      : i
        ? (i % 2 ? 1 : -1) * (391 + 247 * abs(a[i][2]))
        : duet
          ? -164 * side
          : 0;
    c.save();
    c.translate(
      x + 48 * sin(angle),
      partner ? -68 - 91 * height + 37 * cos(angle) : i ? 283 * b[i][2] : -93 + 39 * cos(angle),
    );
    c.rotate(0.23 * sin(angle));
    const f = partner ? 0.76 : i ? 0.26 + 0.18 * d[i][1] : 1;
    c.scale(f, f);
    const r =
      173 - 26 * s.stroke.part(0, 0.31, 0.382 * i) + 19 * sin(t * 2.4 + (partner ? -lag : i)) - 24 * m[i];
    spot(0, 0, 263, colors[1] + '5f');
    for (let j = 0; j < 22; j++) {
      const k = i * 22 + j;
      const q = (TAU * j) / 22;
      c.beginPath();
      for (let n = 0; n <= 21; n++) {
        const u = n / 21;
        c.lineTo(
          r * cos(q) * (1 - 0.31 * u) +
            u *
              (43 * s.stroke.part(1, u, j / 22) +
                26 * cos(q) * s.stroke.part(2, u, j / 22) +
                48 * sin(t * 2 + j - u * 6) +
                49 * a[k][1]),
          29 * sin(q) + u * (319 + 94 * d[k][2]),
        );
      }
      c.lineWidth = 2.7 + 1.6 * b[k][3];
      c.strokeStyle = colors[j % 3] + 'bd';
      c.stroke();
    }
    oval(0, 0, r, 155, colors[1] + '6f', 0, PI, TAU);
    for (let j = 0; j < 7; j++) oval(0, 0, (r * (j + 1)) / 7, 156, colors[0] + 'c1', 2, PI, TAU);
    oval(0, 0, r, 31, colors[2], 5);
    c.restore();
  }
  c.restore();
}
