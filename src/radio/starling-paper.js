import { TAU, clamp, mix, smooth } from '../random.js';
import { roost } from './encounters.js';
import { HIGH, Tale } from './starling-tale.js';

const { sin, cos, abs, max, min, sqrt, exp, PI, sign, floor } = Math;
const frac = (x) => x - floor(x);
const chance = (i, k) => frac(sin(i * 12.9898 + k * 78.233) * 43758.5453);
const count = 2600,
  unit = 34;

// The same evening in ink: an eye that the lake completes, a lighthouse that
// flies off on wings of birds, and a cat that plays ball with the sun. One light
// goes from one to the next.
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
    away = 3.4 + 12 * abs(sun);
  const s = tale.read(1 - clamp(cache.steps - goal), away, HIGH);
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
  const sx = X(side * (away + s.roll)),
    sy = Y(s.height),
    size = 80 + 30 * s.eye;
  if (s.sun > 0.02) {
    c.save();
    c.beginPath();
    c.rect(-2 * w, -2 * h, 4 * w, 2 * h + horizon);
    c.clip();
    c.globalAlpha = s.sun;
    spot(sx, sy, 270, '#ffd98a9c');
    oval(sx, sy, size, size, '#fff0c4');
    if (s.eye > 0.5) {
      oval(sx, sy, size * 0.94, size * 0.94, '#e8862c');
      oval(sx + side * 38 * s.look, sy, 50, 50, '#1a0d12');
    }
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
  if (s.calm > 0.3 && sy < horizon + size) {
    // Still water shows it once more. As an iris or a ball it stands before the hills.
    if (s.eye > 0.5 || s.cat > 0.5) {
      c.save();
      c.beginPath();
      c.rect(-2 * w, -2 * h, 4 * w, 2 * h + horizon);
      c.clip();
      oval(sx, sy, size, size, s.eye > 0.5 ? '#e8862c' : '#fff0c4');
      if (s.eye > 0.5) oval(sx + side * 38 * s.look, sy, 50, 50, '#1a0d12');
      c.restore();
    }
    c.save();
    c.beginPath();
    c.rect(-2 * w, horizon, 4 * w, 2 * h);
    c.clip();
    c.globalAlpha = 0.8 * s.sun * s.calm;
    const under = 2 * horizon - sy;
    oval(sx, under, size, size, s.eye > 0.5 ? '#e8862c' : '#fff0c4');
    if (s.eye > 0.5) oval(sx + side * 38 * s.look, under, 50, 50, '#1a0d12');
    c.restore();
  }
  if (s.sun > 0.05 && s.calm < 0.3 && sy < horizon)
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
  const flown = [side * 215 * (1 - cos(s.round)), -190 * s.lift + 9 * sin(2.6 * t) * s.lift],
    tilt = side * 0.2 * sin(s.round) * s.lift + 0.02 * s.strain * sin(29 * t);
  c.save();
  c.translate(lx, 0);
  shape(() => c.ellipse(0, foot + 8, 190, 34, 0, PI, TAU), '#2b2436');
  c.translate(flown[0], flown[1] + foot);
  c.rotate(tilt);
  c.translate(0, -foot);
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
  rect(-16, top - 24, 32, 34, s.lamp > 0.5 ? '#ffe6a8' : '#5b5166');
  shape(() => {
    c.moveTo(-24, top - 24);
    c.lineTo(0, top - 52);
    c.lineTo(24, top - 24);
  }, '#7e2226');
  const beam = 0.62 * t;
  for (const way of s.lamp > 0.5 ? [1, -1] : []) {
    const reach = 900 * cos(beam) * way || 1;
    c.fillStyle = gradient(0, 0, reach, 0, `rgba(255,214,140,${mix(0.6, 0.14, s.day)})`, '#ffd68c00');
    c.beginPath();
    c.moveTo(0, top - 7);
    c.lineTo(reach, top - 90);
    c.lineTo(reach, top + 70);
    c.fill();
  }
  if (s.lamp > 0.5) spot(0, top - 7, 60, '#ffd992cf');
  c.restore();
  // The light on its way between the sun and the lamp.
  if (s.carry) {
    const k = s.ember;
    c.globalAlpha = abs(s.carry);
    spot(mix(X(side * away), lx, k), mix(horizon, top - 7, k) - 600 * k * (1 - k), 110, '#ffcf7ae0');
    c.globalAlpha = 1;
  }
  const phase = t * speed * 0.32,
    beatOf = sin(3.4 * t);
  // The cat in round limbs: from, to, how thick at both ends; how many birds.
  const paw =
    s.paw < 1
      ? [mix(0.21, 0.35, s.paw), mix(0.05, 0.68, s.paw)]
      : [mix(0.35, 0.47, s.paw - 1), mix(0.68, 0.47, s.paw - 1)];
  const limbs = [
    [0.24, [-0.12, 0.27], [0.07, 0.6], 0.205, 0.125],
    [0.4, [-0.13, 0.2], [-0.09, 0.19], 0.2, 0.19],
    [0.45, [-0.08, 0.045], [0.09, 0.04], 0.05, 0.04],
    [0.53, [0.06, 0.36], [0.12, 0.58], 0.12, 0.1],
    [0.59, [0.12, 0.45], [0.16, 0.045], 0.065, 0.04],
    [0.66, [0.13, 0.55], paw, 0.07, 0.045],
    [0.7, [0.09, 0.63], [0.17, 0.76], 0.105, 0.095],
    [0.82, [0.175, 0.81], [0.205, 0.805], 0.134, 0.126],
    [0.85, [0.275, 0.768], [0.315, 0.762], 0.068, 0.054],
    [0.875, [0.24, 0.9], [0.272, 1.02], 0.055, 0.004],
    [0.9, [0.115, 0.9], [0.078, 1.03], 0.055, 0.004],
    [0.95, [-0.2, 0.05], [-0.49, 0.1], 0.042, 0.038],
    [1.01, [-0.49, 0.1], [-0.45 - 0.05 * sin(1.6 * t), 0.5], 0.038, 0.03],
  ];
  const place = (i) => {
    const r1 = chance(i, 1),
      r2 = chance(i, 2),
      r3 = chance(i, 3),
      kind = chance(i, 4);
    if (s.eye > 0) {
      // The upper half of an eye round the sun.
      let x = 2 * r1 - 1,
        y;
      const arch = (v) => max(0, 1 - abs(v) ** 2.1) ** 0.92,
        lid = 175 * s.open;
      if (kind < 0.6) y = lid * arch(x) + (12 + 60 * arch(x)) * r2 ** 2.2;
      else if (kind < 0.86) {
        x = (floor(r1 * 21) + 0.5) / 10.5 - 1;
        y = lid * arch(x) + 95 * r2 * (s.open > 0.3 ? 1 : -0.4);
        x += 0.17 * x * r2;
      } else y = 300 + 70 * sqrt(max(0, 1 - x * x)) + 14 * r2;
      return [sx + 400 * x, horizon - 2 - max(0, y), s.eye, true];
    }
    if (s.wings > 0) {
      const upper = r1 < 0.62,
        g = TAU * r2,
        l = r3 ** 0.4,
        hand = i % 2 ? 1 : -1;
      const fold = 0.8 + 0.2 * beatOf;
      const x = hand * (upper ? 128 + 95 * l * cos(g) : 88 + 55 * l * cos(g)) * fold;
      const y = upper ? -70 + 75 * l * sin(g) - 0.35 * abs(x) : 75 + 85 * l * sin(g);
      const turn = tilt;
      return [
        lx + flown[0] + x * cos(turn) - y * sin(turn),
        top + 110 + flown[1] + y * cos(turn) + x * sin(turn),
        s.wings,
      ];
    }
    if (s.cat > 0) {
      const [, from, to, thick, thin] = limbs.find(([up]) => kind < up);
      const wide = mix(thick, thin, r1) * sqrt(r3);
      return [
        X(side * (away - 7 + 10.4 * (mix(from[0], to[0], r1) + wide * cos(TAU * r2)))),
        min(horizon - 2, Y(10.4 * (mix(from[1], to[1], r1) + wide * sin(TAU * r2)))),
        s.cat,
        true,
      ];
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
    let ink = s.day < 0.5 ? '#46567c' : '#0b0d1c',
      half = 0;
    if (to) {
      half = to[3] ? smooth(0.6, 1, to[2]) * s.calm : 0;
      const late = 0.4 * chance(i, 5),
        k = smooth(late, late + 0.6, to[2]);
      x = mix(x, to[0], k);
      y = mix(y, to[1], k);
      // Lit by the lamp.
      const far = Math.hypot(x - lx - flown[0], y - top - flown[1]);
      if (s.wings > 0.4) ink = far < 130 ? '#ffd98a' : far < 200 ? '#f2a35e' : '#e0688c';
    }
    const flap = (3.2 + 2.4 * m[j % 12]) * sin(10 * t + i);
    line(x - 4.6, y + flap, x, y, ink, 2);
    line(x, y, x + 4.6, y + flap, ink, 2);
    if (half > 0.1) {
      const under = 2 * horizon - y;
      line(x - 5, under, x + 5, under - flap, `rgba(20,14,32,${0.6 * half})`, 2);
    }
  }
}
