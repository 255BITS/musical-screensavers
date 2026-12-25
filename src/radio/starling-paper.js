import { TAU, clamp, mix, smooth } from '../random.js';
import { roost } from './encounters.js';
import { HIGH, Tale } from './starling-tale.js';

const { sin, cos, abs, max, min, sqrt, exp, PI, sign, floor } = Math;
const frac = (x) => x - floor(x);
const chance = (i, k) => frac(sin(i * 12.9898 + k * 78.233) * 43758.5453);
const count = 2600,
  unit = 34;

// The same evening in ink: an eye that the lake completes, a drowned belfry that
// tears loose on six wings of birds, and a hand that lifts the sun out of the
// lake. One light goes from one to the next.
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
    ['#12080f', '#7c1c1e', '#e8622a'],
    ['#0d1022', '#572a54', '#d87c3c'],
    ['#100b1e', '#701e40', '#e8582e'],
  ][light];
  const night = ['#06050e', '#141a2c', '#1f3c40'];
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
    sy = Y(s.height),
    size = 80 + 30 * s.eye + 14 * s.hand;
  if (s.sun > 0.02) {
    c.save();
    c.beginPath();
    c.rect(-2 * w, -2 * h, 4 * w, 2 * h + horizon);
    c.clip();
    c.globalAlpha = s.sun;
    spot(sx, sy, 270, '#ff9a4a8c');
    oval(sx, sy, size, size, '#ffce7c');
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
        (dark ? ['#1c3236', '#13262a', '#0b171b'] : ['#9a3a26', '#6a2622', '#38161a'])[i],
      ),
    );
  both((dark) =>
    rect(
      -2 * w,
      horizon,
      4 * w,
      2 * h,
      gradient(0, horizon, 0, h, dark ? '#1c3438' : dusk[2], dark ? '#04070c' : dusk[0]),
    ),
  );
  if (s.calm > 0.3 && sy < horizon + size) {
    // Still water shows it once more. As an iris or in the hand it stands before the hills.
    if (s.eye > 0.5 || s.hand > 0.5) {
      c.save();
      c.beginPath();
      c.rect(-2 * w, -2 * h, 4 * w, 2 * h + horizon);
      c.clip();
      oval(sx, sy, size, size, s.eye > 0.5 ? '#e8862c' : '#ffce7c');
      if (s.eye > 0.5) oval(sx + side * 38 * s.look, sy, 50, 50, '#1a0d12');
      c.restore();
    }
    c.save();
    c.beginPath();
    c.rect(-2 * w, horizon, 4 * w, 2 * h);
    c.clip();
    c.globalAlpha = 0.8 * s.sun * s.calm;
    const under = 2 * horizon - sy;
    oval(sx, under, size, size, s.eye > 0.5 ? '#e8862c' : '#ffce7c');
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
        '#ff9a5080',
        3,
      );
    }
  // Somebody is still there on the far shore.
  if (s.day < 0.8)
    for (let i = 0; i < 9; i++) {
      const x = X(-side * (1 + 1.9 * i + chance(i, 8)));
      rect(x, horizon - 8 - 5 * (i % 3), 5, 6, `rgba(255,150,60,${1 - s.day})`);
      line(x + 2, horizon + 6, x + 2, horizon + 22 + 9 * (i % 3), `rgba(255,140,50,${0.3 * (1 - s.day)})`, 3);
    }

  // The abbey: a wall with the sky in its window, dead trees, and the belfry.
  const lx = X(-side * 13.5),
    foot = horizon + 34,
    top = foot - 300;
  const stone = s.day < 0.5 ? '#0d0f14' : '#1f0f12';
  const flown = [side * 215 * (1 - cos(s.round)), -190 * s.lift + 9 * sin(2.6 * t) * s.lift],
    tilt = side * 0.2 * sin(s.round) * s.lift + 0.02 * s.strain * sin(29 * t);
  shape(() => c.ellipse(lx, foot + 8, 190, 34, 0, PI, TAU), stone);
  c.save();
  c.translate(lx + side * 118, foot + 6);
  c.beginPath();
  for (const [x, y] of [[-70, 0], [-70, -60], [-44, -72], [0, -150], [26, -112], [38, -118], [60, -52], [78, -40], [80, 0]])
    c.lineTo(side * x, y);
  c.closePath();
  c.moveTo(-20, -26);
  c.lineTo(-20, -78);
  c.quadraticCurveTo(-16, -106, 0, -120);
  c.quadraticCurveTo(16, -106, 20, -78);
  c.lineTo(20, -26);
  c.closePath();
  c.fillStyle = stone;
  c.fill('evenodd');
  line(0, -26, 0, -118, stone, 4);
  c.restore();
  const limb = (x, y, a, l, n) => {
    const x1 = x + l * sin(a),
      y1 = y - l * cos(a);
    line(x, y, x1, y1, stone, 1 + 2.2 * n);
    if (n > 0)
      for (let k = 0; k < 3; k++)
        limb(x1, y1, a + 0.62 * (k - 1) + 0.5 * (chance(floor(x1 + 7 * k), n) - 0.5), l * (0.55 + 0.2 * chance(k, n)), n - 1);
  };
  for (let i = 0; i < 3; i++) limb(X(side * (19 + 3.4 * i)), horizon + 10, 0.1 * (i - 1), 54 + 14 * i, 3);
  c.save();
  c.translate(lx + flown[0], flown[1] + foot);
  c.rotate(tilt);
  c.translate(0, -foot);
  // What it tore out with it.
  if (s.lift > 0.01)
    shape(() => {
      c.moveTo(-50, foot - 20);
      [[-38, 34], [-24, 22], [-12, 72], [4, 40], [16, 60], [30, 18], [50, -20]].forEach(([x, y]) => c.lineTo(x, foot + y));
    }, stone);
  shape(() => {
    c.moveTo(-54, foot - 20);
    for (const [x, y] of [[-50, 96], [-40, 104], [-38, 196], [-32, 204], [-32, 330], [-24, 286], [-12, 296], [-4, 272], [8, 290], [16, 280], [30, 318], [32, 204], [38, 196], [40, 104], [50, 96], [54, 20]])
      c.lineTo(x, foot - y);
  }, stone);
  for (const x of [-15, 13]) {
    c.beginPath();
    c.moveTo(x - 8, top + 34);
    c.lineTo(x - 8, top + 4);
    c.quadraticCurveTo(x - 6, top - 10, x, top - 16);
    c.quadraticCurveTo(x + 6, top - 10, x + 8, top + 4);
    c.lineTo(x + 8, top + 34);
    c.fillStyle = s.lamp > 0.5 ? '#ffae52' : s.day < 0.5 ? '#141a2c' : '#7c2a22';
    c.fill();
  }
  const beam = 0.3 * t;
  for (const way of s.lamp > 0.5 ? [1, -1] : []) {
    const reach = 900 * cos(beam) * way || 1;
    c.fillStyle = gradient(0, 0, reach, 0, `rgba(255,140,60,${mix(0.32, 0.08, s.day)})`, '#ff8c3c00');
    c.beginPath();
    c.moveTo(0, top - 7);
    c.lineTo(reach, top - 90);
    c.lineTo(reach, top + 70);
    c.fill();
  }
  if (s.lamp > 0.5) spot(0, top - 7, 60, '#ff9a48cf');
  c.restore();
  // The light on its way between the sun and the lamp.
  if (s.carry) {
    const k = s.ember;
    c.globalAlpha = abs(s.carry);
    spot(mix(X(side * away), lx, k), mix(horizon, top - 7, k) - 600 * k * (1 - k), 110, '#ffa04ce0');
    c.globalAlpha = 1;
  }
  const phase = t * speed * 0.32,
    beatOf = sin(3.4 * t);
  // The hand under the sun: thumb, four fingers, and the arm down to the lake.
  const ball = 94,
    hx = X(side * away),
    hy = Y(s.held);
  const finger = (f, k) => {
    const az = [-1.32, -0.34, 0.2, 0.74, 1.38][f],
      phi = mix(0.62, mix(1.42, 2.72, s.grip) * [0.74, 0.97, 1.1, 1.03, 0.88][f], k),
      far = ball * (1.14 + mix(0.42, 0.02, s.grip) * k * k);
    return [hx + side * far * sin(phi) * sin(az), hy + far * cos(phi)];
  };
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
      const pair = r1 < 0.34 ? 0 : r1 < 0.76 ? 1 : 2,
        hand = i % 2 ? 1 : -1,
        fold = 0.82 + 0.18 * beatOf;
      // Along the arm, and out along one of the quills.
      const a_ = floor(r2 * 11) / 10,
        out = r3 ** 0.6;
      const [ax, ay] = [
        [mix(8, 92, a_), -mix(0, 150, a_)],
        [mix(8, 200, a_), -mix(0, 50, sin(PI * 0.7 * a_))],
        [mix(8, 78, a_), mix(0, 80, a_)],
      ][pair];
      const th = [mix(-0.75, 1.42, a_), mix(-1.5, -0.16, a_), mix(-1.95, -1.12, a_)][pair],
        long = [mix(90, 140, a_), mix(100, 180, a_), mix(78, 130, a_)][pair];
      const x = hand * (8 + ax + out * long * cos(th)) * fold,
        y = -70 + ay - out * long * sin(th) + 60;
      const turn = tilt;
      return [
        lx + flown[0] + x * cos(turn) - y * sin(turn),
        top + 110 + flown[1] + y * cos(turn) + x * sin(turn),
        s.wings,
      ];
    }
    if (s.hand > 0) {
      let at,
        half = 10;
      if (kind < 0.64) {
        const k = 3 * r1,
          n = min(2, floor(k)),
          f = floor((kind / 0.64) * 5),
          [p, q] = [finger(f, n / 3), finger(f, (n + 1) / 3)];
        at = [mix(p[0], q[0], k - n), mix(p[1], q[1], k - n)];
        half = mix(9, 3, r1);
      } else if (kind < 0.8) {
        const q = finger(floor(r2 * 5), 0);
        at = [mix(hx, q[0], r1), mix(hy + 1.7 * ball, q[1], r1)];
      } else {
        at = [hx, mix(hy + 1.6 * ball, max(horizon, hy + 1.6 * ball), r1)];
        half = 17;
      }
      return [
        at[0] + half * (2 * r2 - 1),
        min(horizon - 2, at[1] + half * (2 * r3 - 1)),
        at[1] > horizon + 12 ? 0 : s.hand,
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
    let ink = s.day < 0.5 ? '#3c4a56' : '#0a0508',
      half = 0;
    if (to) {
      half = to[3] ? smooth(0.6, 1, to[2]) * s.calm : 0;
      const late = 0.4 * chance(i, 5),
        k = smooth(late, late + 0.6, to[2]);
      x = mix(x, to[0], k);
      y = mix(y, to[1], k);
      // Lit by the lamp.
      const far = Math.hypot(x - lx - flown[0], y - top - flown[1]);
      if (s.wings > 0.4) ink = far < 110 ? '#ff9a48' : far < 190 ? '#a83a20' : '#5a1c22';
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
