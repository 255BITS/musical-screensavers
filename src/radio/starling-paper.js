import { TAU, clamp, mix, smooth } from '../random.js';
import { roost } from './encounters.js';
import { DEEP, LENGTH, Tale } from './starling-tale.js';

const { sin, cos, abs, max, min, sqrt, exp, PI, sign, floor } = Math;
const frac = (x) => x - floor(x);
const chance = (i, k) => frac(sin(i * 12.9898 + k * 78.233) * 43758.5453);
const count = 2600,
  unit = 34;

// The same evening in ink: a whale of birds eats the sun, a moth comes to the
// lighthouse, and a great bird brings the day back.
export function murmuration({
  stroke: touch,
  c,
  w,
  h,
  t,
  clock,
  m,
  a,
  b,
  d,
  cache,
  gradient,
  oval,
  rect,
  line,
  spot,
  design,
  punch,
  mass,
}) {
  if (!cache.tale) {
    cache.tale = new Tale();
    cache.from = clock;
    cache.steps = cache.bed = 0;
  }
  const { tale } = cache;
  const goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = punch[0] + punch[3];
    tale.step(1 / 30, hit - cache.bed > 0.16, false);
    cache.bed += (hit - cache.bed) * 0.2;
    cache.steps++;
  }
  const { light, flock, sun, speed, season } = roost(design);
  const side = sign(sun),
    away = 3.4 + 12 * abs(sun),
    high = 9.8;
  const s = tale.read(1 - clamp(cache.steps - goal), away, high);
  const horizon = h * 0.52,
    X = (x) => x * unit,
    Y = (y) => horizon - y * unit;
  const shape = (draw, color) => {
    c.beginPath();
    draw();
    c.fillStyle = color;
    c.fill();
  };
  const both = (draw) => {
    draw(false);
    if (s.day > 0.995) return;
    c.save();
    c.globalAlpha = 1 - s.day;
    draw(true);
    c.restore();
  };
  const dusk = [
    ['#4d3f86', '#d7708a', '#ffc27a'],
    ['#477eb0', '#e88db4', '#ffdca0'],
    ['#622679', '#ec7063', '#ffc277'],
  ][light];
  const night = ['#0a1240', '#182a62', '#2f6076'];
  both((dark) => rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, horizon, ...(dark ? night : dusk))));
  if (s.day < 0.9)
    for (let i = 0; i < 130; i++)
      oval(
        (chance(i, 1) - 0.5) * 2.4 * w,
        -h + chance(i, 2) * 1.2 * h,
        1.4,
        1.4,
        `rgba(220,230,255,${0.8 * (1 - s.day)})`,
      );
  const sx = X(side * away),
    sy = Y(s.t > 20 ? mix(-3.4, high, s.rise) : high);
  if (s.sun > 0.02) {
    c.save();
    c.beginPath();
    c.rect(-2 * w, -2 * h, 4 * w, 2 * h + horizon);
    c.clip();
    c.globalAlpha = s.sun;
    spot(sx, sy, 270, '#ffd98a9c');
    oval(sx, sy, 80, 80, '#fff0c4');
    c.restore();
  }
  // Three ranges, the farther the paler.
  for (let i = 0; i < 3; i++)
    both((dark) =>
      shape(
        () => {
          c.moveTo(-2 * w, horizon + 1);
          for (let j = 0; j <= 120; j++) {
            const x = (j / 120 - 0.5) * 4 * w;
            const y = 1 - abs(sin(x * (0.0047 + 0.001 * i) + 2.1 * i + season)) + 0.3 * sin(x * 0.021 + i);
            c.lineTo(x, horizon - max(6, (60 + 74 * y) * (1.35 - 0.42 * i)));
          }
          c.lineTo(2 * w, horizon + 1);
        },
        (dark ? ['#2a4a70', '#1c3557', '#10213c'] : ['#d98a86', '#a65f70', '#5b3a55'])[i],
      ),
    );
  both((dark) =>
    rect(
      -2 * w,
      horizon,
      4 * w,
      2 * h,
      gradient(0, horizon, 0, h, dark ? '#234a5e' : dusk[2], dark ? '#0a1530' : dusk[0]),
    ),
  );
  if (s.sun > 0.05 && sy < horizon)
    for (let j = 0; j < 46; j++) {
      const y = frac(j * 0.6180339);
      line(
        sx - 40 - 60 * y + 30 * sin(t + j),
        horizon + 210 * y,
        sx + 40 + 60 * y + 30 * sin(t + j),
        horizon + 210 * y,
        '#fff0c480',
        3,
      );
    }
  // The village lights its lamps.
  if (s.day < 0.8)
    for (let i = 0; i < 26; i++) {
      const x = X(-side * (1 + 0.62 * i));
      rect(x, horizon - 8 - 5 * (i % 3), 5, 6, `rgba(255,205,110,${1 - s.day})`);
      line(x + 2, horizon + 6, x + 2, horizon + 22 + 9 * (i % 3), `rgba(255,190,90,${0.3 * (1 - s.day)})`, 3);
    }

  // The lighthouse.
  const lx = X(-side * 13.5),
    foot = horizon + 34,
    top = foot - 300;
  c.save();
  c.translate(lx, 0);
  shape(() => c.ellipse(0, foot + 8, 190, 34, 0, PI, TAU), '#2b2436');
  for (let i = 0; i < 4; i++) {
    const y0 = foot - 66 * i - 20,
      wide = (k) => 40 - 5 * k;
    shape(
      () => {
        c.moveTo(-wide(i), y0);
        c.lineTo(wide(i), y0);
        c.lineTo(wide(i + 1), y0 - 66);
        c.lineTo(-wide(i + 1), y0 - 66);
      },
      i % 2 ? '#a32a2c' : '#e6d6cf',
    );
  }
  rect(-30, top + 10, 60, 8, '#1b1724');
  rect(-16, top - 24, 32, 34, '#ffe6a8');
  shape(() => {
    c.moveTo(-24, top - 24);
    c.lineTo(0, top - 52);
    c.lineTo(24, top - 24);
  }, '#7e2226');
  const beam = 0.62 * t;
  for (const way of [1, -1]) {
    const reach = 900 * cos(beam) * way || 1;
    c.fillStyle = gradient(0, 0, reach, 0, `rgba(255,214,140,${mix(0.6, 0.14, s.day)})`, '#ffd68c00');
    c.beginPath();
    c.moveTo(0, top - 7);
    c.lineTo(reach, top - 90);
    c.lineTo(reach, top + 70);
    c.fill();
  }
  spot(0, top - 7, 60, '#ffd992cf');
  c.restore();
  if (s.lit > 0.02) {
    c.save();
    c.globalAlpha = s.lit;
    spot(X(side * s.belly[0]), Y(max(-1, s.belly[1])), 230, '#ff9a35d0');
    c.restore();
  }

  const phase = t * speed * 0.32,
    mothX = lx + 95 * cos(0.8 * s.circling),
    mothY = top - 30 - 30 * sin(1.36 * s.circling);
  const lift = smooth(47, 52, s.t);
  const place = (i) => {
    const r1 = chance(i, 1),
      r2 = chance(i, 2),
      r3 = chance(i, 3),
      kind = chance(i, 4);
    if (s.whale > 0) {
      const beat = 1.7 * clock;
      let q, y;
      let u = 1 - sqrt(1 - 0.998 * r1);
      if (kind < 0.8) {
        const r = 3.9 * min(1, sqrt(u * 6.5)) * mix(1, 0.15, smooth(0.2, 0.96, u));
        q = -u * LENGTH;
        y = r * 0.88 * cos(TAU * r2);
        if (u < 0.27) {
          const upper = y > -0.9,
            turn = s.gape * (upper ? 0.48 : -0.74),
            dx = q + 0.27 * LENGTH,
            dy = y + 0.9;
          q = dx * cos(turn) - dy * sin(turn) - 0.27 * LENGTH;
          y = dx * sin(turn) + dy * cos(turn) - 0.9;
        }
        if (Math.hypot(u * LENGTH - 7, y - 0.6) < 0.7) y += 1.4;
      } else if (kind < 0.9) {
        q = -0.37 * LENGTH - 3.4 * r1 + r3;
        y = -1.9 - 3.8 * r1;
      } else {
        const l = 2 * r1 - 1;
        u = 1;
        q = -LENGTH - 1.9 * abs(l) + 1.4 * r3;
        y = 3 * l;
      }
      y += u * u * sin(beat - 2.4 * u);
      const along = s.head + q,
        turn = max(0, along - away - 3) / DEEP;
      const px = turn > 0 ? away + 3 + (DEEP + y) * sin(turn) : along,
        py = turn > 0 ? high - DEEP + (DEEP + y) * cos(turn) : high + y;
      return py < 0.1 ? null : [X(side * px), Y(py), s.whale];
    }
    if (s.moth > 0) {
      const wing = r1 < 0.62,
        g = TAU * r2,
        l = r3 ** 0.4,
        hand = i % 2 ? 1 : -1;
      const fold = 0.72 + 0.28 * cos(5.2 * s.circling);
      const x = kind < 0.12 ? 8 * (r2 - 0.5) : hand * (wing ? 62 + 56 * l * cos(g) : 40 + 30 * l * cos(g));
      const y =
        kind < 0.12 ? 70 * (r1 - 0.5) : wing ? -30 + 38 * l * sin(g) - 0.28 * abs(x) : 42 + 44 * l * sin(g);
      return [mothX + x * fold, mothY + y, s.moth];
    }
    if (s.bird > 0) {
      const x = 2 * r1 - 1,
        wave = sin(2.1 * (s.t - 36) - 1.2 * abs(x));
      let px = x * 270,
        py = -90 * wave * abs(x) ** 1.4 + 60 * abs(x) + (r2 - 0.5) * 96 * (1 - 0.75 * abs(x));
      if (kind < 0.25) {
        px = (r2 - 0.5) * 46 * (1 - abs(x));
        py = x * 105;
      }
      return [sx - side * (90 + 260 * lift) + px, sy - 165 - 190 * lift + py, s.bird];
    }
    return null;
  };
  c.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const j = i & 511;
    const g = frac(i * 0.618033);
    const q = (g - 0.5) * 6.7 + 0.59 * a[j][1];
    const wing = i % 2 ? 1 : -1;
    const turn = wing * 0.81 * q + phase;
    const angle = g * TAU + 0.93 * phase + 0.19 * a[j][1];
    let x = 1.78 * q + 1.1 * sin(turn),
      y = 0.61;
    if (flock === 2) {
      x = 3.74 * cos(angle);
      y += 1.94 * sin(angle) + 0.53 * cos(2 * angle + phase);
    } else if (flock === 1) y += wing * (0.64 + 0.54 * sin(phase * 0.51)) + 0.97 * sin(turn);
    else y += 1.07 * sin(phase + 0.58 * q) + 0.62 * cos(0.92 * phase + q);
    const spread = 91 + 31 * touch.part(0, g, g) + 44 * m[j % 12] + 41 * cos(q + 0.31 * t) + 20 * mass[0];
    x = x * 126 + spread * a[j][2] + 59 * b[j][1];
    y = -110 * y * (1 - 0.6 * s.low) - 20 + 60 * s.low + spread * b[j][0] + 43 * d[j][3];
    y = min(y, horizon - 12);
    const to = i % 22 ? place(i) : null;
    let ink = '#0b0d1c';
    if (to) {
      const late = 0.4 * chance(i, 5),
        k = smooth(late, late + 0.6, to[2]);
      x = mix(x, to[0], k);
      y = mix(y, to[1], k);
      // Lit by the lamp, by the sun inside and by the sun below.
      const near = exp(-(((x - lx) / 190) ** 2) - ((y - top) / 190) ** 2) * (1 - s.day);
      if (near > 0.12 && s.moth > 0) ink = near > 0.5 ? '#ffd98a' : '#c98d45';
      if (s.lit > 0.3 && Math.hypot(x - X(side * s.belly[0]), y - Y(s.belly[1])) < 110) ink = '#8a4a1c';
    }
    const flap = (3.2 + 2.4 * m[j % 12]) * sin(10 * t + i);
    line(x - 4.6, y + flap, x, y, ink, 2);
    line(x, y, x + 4.6, y + flap, ink, 2);
  }
}
