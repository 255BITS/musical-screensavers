import { TAU, mix, smooth } from '../random.js';

// The ringed planet as a record player: a bent arm on a moon, a needle in the
// rings, and the song that stands up out of the groove behind it. Now and then
// the record turns over.
const { sin, cos, PI, floor, max, abs, exp } = Math;
const pivot = [505, -150],
  arm = 300,
  parts = 96,
  round = 44;
const sides = [
  ['#e08a50', '#ffe6ae', '#5c3a4e', ['#24e0b8', '#5a9cff', '#b678ff']],
  ['#3f86cc', '#dff0ff', '#182a5c', ['#ff8a40', '#ff568c', '#ffd070']],
];

export function rings({ c, t, clock, m, a, b, stroke: touch, oval, line, gradient, spot, cache }) {
  const song = (cache.song ??= new Float32Array(parts * 3));
  const now = clock % round,
    turns = floor(clock / round);
  const over = smooth(round - 9, round - 4, now);
  const flat = 0.42 * cos(PI * over);
  const side = sides[(turns + (over > 0.5 ? 1 : 0)) % 2];
  const [body, pale, dark, light] = side;
  const lift = max(1 - smooth(0.4, 2.2, now), smooth(round - 11, round - 9.5, now));
  // The song is kept by the angle that the disc has turned.
  const turned = clock * 0.45,
    cell = floor((turned / TAU) * parts);
  cache.at ??= cell - 60;
  for (; cache.at < cell; cache.at++) {
    const i = ((cache.at + 1) % parts) * 3;
    for (let k = 0; k < 3; k++) song[i + k] = lift > 0.3 ? 0 : (m[4 * k] + m[4 * k + 1] + m[4 * k + 2]) / 3;
  }
  const radius = 335 - 95 * (now / round);
  const ring = (r, color, width) => oval(0, 0, r, abs(flat) * r, color, width);
  const moon = (x, y, r) => {
    oval(x, y, r, r, gradient(x + r, y - r, x - r, y + r, '#a59d90', '#5f5a58', '#1f1d26'));
    for (let i = 0; i < 9; i++) {
      const p = r * 0.75 * Math.sqrt((i + 0.5) / 9),
        q = i * 2.4;
      oval(x + p * cos(q), y + p * sin(q), 0.13 * r * (0.5 + abs(a[i][1])), 0.1 * r, '#3a343c66');
    }
  };
  c.rotate(-0.09);
  c.translate(-70, 30);
  moon(pivot[0], pivot[1] + 74, 78);

  // Ice in black vinyl, with a wedge of light that stands still.
  ring(378, '#0b0a12');
  for (let i = 0; i < 74; i++) {
    const r = 206 + i * 2.3 + 3 * touch.part(0, i / 74, i / 43);
    if (i === 25 || i === 26 || i === 48) continue;
    const bright = 40 + 130 * abs(sin(3.1 * i + 5 * b[i][2])) + 50 * m[i % 12];
    ring(r, (i % 3 ? body : pale) + floor(Math.min(220, bright)).toString(16).padStart(2, '0'), 1.7);
  }
  for (const from of [0.62, 0.62 + PI])
    for (let j = 0; j < 5; j++) {
      const wide = 0.05 + 0.045 * j;
      oval(0, 0, 291, abs(flat) * 291, pale + '1c', 400 * abs(flat) ** 2 + 1, from - wide, from + wide);
    }
  ring(376, pale + 'b0', 2.5);
  ring(196, body, 0);
  for (const r of [188, 182, 134]) ring(r, pale + 'cc', 1.6);
  for (let i = 0; i < 24; i++) {
    const q = (i / 24) * TAU + turned;
    oval(160 * cos(q), flat * 160 * sin(q), 5, 3 * abs(flat) + 1, pale, 0);
  }

  // Needle: the arm swings on its pivot until it meets the groove.
  const parked = max(smooth(round - 10, round - 8.5, now), 0);
  const angle = mix(2.55 - 0.0027 * (radius - 240), 1.7, parked);
  const tip = [pivot[0] + arm * cos(angle), pivot[1] + arm * sin(angle) * 0.8 - 26 * lift];
  const from = Math.atan2(tip[1] / 0.42, tip[0]);
  const shown = 1 - max(lift, over > 0 && over < 1 ? 1 : 0);
  const curtain = (front) => {
    for (let i = 1; i < parts * 0.92; i++) {
      const q = from + (i / parts) * TAU;
      if (sin(q) > 0 !== front) continue;
      const fade = exp((-1.6 * i) / parts) * shown;
      const k = (((cell - i) % parts) + parts) % parts;
      const r = Math.hypot(tip[0], tip[1] / 0.42),
        x = r * cos(q),
        y = r * 0.42 * sin(q);
      for (let j = 0; j < 3; j++) {
        const h = (190 - 45 * j) * song[3 * k + j] * fade;
        if (h < 3) continue;
        c.globalAlpha = 0.55 * fade;
        line(x, y, x + 5 * sin(i + t), y - h, light[j], 7 - 2 * j);
      }
    }
    c.globalAlpha = 1;
  };
  curtain(false);

  // The planet is the spindle. Its near half stands in front of the record.
  spot(0, -10, 180, body + '66');
  c.save();
  // Below the hole of the record it is hidden.
  if (over < 0.02 || over > 0.98) {
    c.beginPath();
    c.rect(-200, -200, 400, 200);
    c.ellipse(0, 0, 131, 0.42 * 131, 0, 0, PI);
    c.clip();
  }
  oval(0, 0, 122, 122, body);
  c.clip();
  for (let i = 0; i < 30; i++) {
    const y = i * 9 - 130 + 5 * touch.part(1, i / 30, i / 31);
    oval(0, y - 30, 150, 44 + 5 * a[i][0], [pale + '8c', body, dark + '70'][i % 3], 5, 0, PI);
  }
  oval(0, 0, 124, 124, gradient(90, -90, -100, 80, '#fff2d022', '#10102044', '#04040cf2'));
  c.restore();
  curtain(true);

  const bend = [mix(pivot[0], tip[0], 0.62) + 22, mix(pivot[1], tip[1], 0.62) - 34 - 10 * lift];
  const back = [pivot[0] - 0.24 * (tip[0] - pivot[0]), pivot[1] - 30 - 0.24 * (tip[1] - pivot[1])];
  // A worn crane on its footing: a lattice boom, stays, a rock for a weight.
  oval(pivot[0], pivot[1] + 6, 50, 17, '#3b2c22');
  oval(pivot[0], pivot[1] - 8, 34, 13, '#24262b');
  const root = [pivot[0], pivot[1] - 30],
    end = [tip[0] + 22, tip[1] - 34],
    bays = 18;
  const along = (k, off) => [
    (1 - k) ** 2 * root[0] + 2 * k * (1 - k) * bend[0] + k * k * end[0],
    (1 - k) ** 2 * root[1] + 2 * k * (1 - k) * bend[1] + k * k * end[1] + off * (1 - 0.5 * k),
  ];
  for (let i = 0; i < bays; i++) {
    const [p, q] = [i / bays, (i + 1) / bays];
    // A pale, stained main runs through the lattice.
    line(...along(p, 0), ...along(q, 0), i % 4 === 2 ? '#6a4630' : '#a89f8b', 7);
    for (const s of [-8, 8]) line(...along(p, s), ...along(q, s), '#6b625a', 2.6);
    line(...along(p, i % 2 ? 8 : -8), ...along(q, i % 2 ? -8 : 8), '#4c443d', 1.5);
  }
  const top = [root[0] + 6, root[1] - 78];
  line(root[0] - 9, root[1], ...top, '#5a5149', 4);
  line(root[0] + 16, root[1], ...top, '#5a5149', 4);
  line(...top, ...along(0.45, -8), '#4a4650', 1.4);
  line(...top, ...along(0.8, -8), '#4a4650', 1.4);
  line(...top, ...back, '#4a4650', 1.4);
  line(...root, ...back, '#5a5149', 9);
  moon(back[0], back[1], 28);
  c.save();
  c.translate(tip[0] + 6, tip[1] - 26);
  c.rotate(-0.62);
  c.fillStyle = '#2a2b2e';
  c.fillRect(-34, -10, 68, 18);
  c.fillStyle = '#5b3a28';
  c.fillRect(-12, -12, 9, 22);
  c.fillStyle = '#77716a';
  c.fillRect(-24, 8, 44, 5);
  c.restore();
  const glow = 0.55 + 0.45 * sin(1.7 * t);
  for (const [x, y] of [top, along(0.35, -12), along(0.7, -12)]) {
    c.globalAlpha = glow;
    oval(x, y, 3, 3, '#ff2a1c');
    c.globalAlpha = 1;
  }
  line(tip[0], tip[1] - 12, tip[0], tip[1], '#f4d2a6', 3);
  if (shown > 0.5) spot(tip[0], tip[1], 26 + 40 * m[1], '#ffd9a0');
}
