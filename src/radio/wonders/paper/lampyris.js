import { clamp, random, smooth } from '../../../random.js';
import { beast } from '../lampyris-beasts.js';

const { sin, cos, exp, floor, PI, abs } = Math;
const across = 26,
  deep = 14,
  horizon = -40;

// An animal from the scene, flat: its own mesh, shaded once from the side.
function portrait(kind, tall, down) {
  const { position: p, normal: n, index, tint } = beast(kind);
  const canvas = document.createElement('canvas');
  let top = 0;
  for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
  const k = tall / top;
  canvas.width = Math.ceil(2.7 * k);
  canvas.height = Math.ceil(tall) + 4;
  const c = canvas.getContext('2d');
  const near = [];
  for (let i = 0; i < index.length; i += 3) if (p[3 * index[i] + 2] > -0.02) near.push(i);
  near.sort((a, b) => p[3 * index[a] + 2] - p[3 * index[b] + 2]);
  for (const i of near) {
    const v = index[i];
    const light = 0.35 + 0.85 * clamp(0.3 + 0.6 * n[3 * v + 1] + 0.4 * n[3 * v + 2]);
    const [r, g, b] = [0, 1, 2].map((j) => floor(255 * clamp((tint[4 * v + j] * light) ** 0.5)));
    c.fillStyle = c.strokeStyle = down ? '#0b1a2c' : `rgb(${r},${g},${b})`;
    c.beginPath();
    for (let j = 0; j < 3; j++) {
      const q = index[i + j];
      c.lineTo(1.35 * k + k * p[3 * q], canvas.height - 2 - k * p[3 * q + 1]);
    }
    c.closePath();
    c.fill();
    c.stroke();
  }
  return canvas;
}

// The same animal drawn in light: its outline and a breath of color inside.
function glowing(kind, tall, ink) {
  const flat = portrait(kind, tall, true),
    canvas = document.createElement('canvas'),
    r = 3;
  canvas.width = flat.width + 2 * r;
  canvas.height = flat.height + 2 * r;
  const c = canvas.getContext('2d');
  for (let i = 0; i < 12; i++) c.drawImage(flat, r + r * cos(i / 1.91), r + r * sin(i / 1.91));
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = ink;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'destination-out';
  c.globalAlpha = 0.8;
  c.drawImage(flat, r, r);
  return canvas;
}

// Everything that stands still is painted once: woods left and right of a gap,
// and the meadow with its tufts.
function backdrop(w, h, hand, rng) {
  const canvas = document.createElement('canvas');
  const k = 1.3;
  canvas.width = Math.ceil(2 * w * k);
  canvas.height = Math.ceil((h - horizon + 300) * k);
  const c = canvas.getContext('2d');
  c.scale(k, k);
  c.translate(w, 300 - horizon);
  c.fillStyle = '#35568f';
  c.beginPath();
  c.moveTo(-w, horizon + 30);
  for (let x = -w; x <= w; x += 20)
    c.lineTo(x, horizon - 14 - 9 * sin(0.008 * x + hand) - 4 * sin(0.021 * x));
  c.lineTo(w, horizon + 30);
  c.fill();
  for (const [layer, ink] of ['#2a4a7e', '#1d3866', '#13284c'].entries()) {
    c.fillStyle = c.strokeStyle = ink;
    for (let x = -w - 30; x < w + 30; x += 24 + 8 * layer + 14 * rng()) {
      const open = smooth(90 + 90 * layer, 480 + 70 * layer, abs(x + 60 * hand));
      const tall = (36 + (105 + 70 * layer) * open) * (0.8 + 0.4 * rng());
      const foot = horizon + 18 + 5 * layer;
      if (open < 0.02) continue;
      c.lineWidth = 2 + 0.035 * tall;
      c.beginPath();
      c.moveTo(x, foot);
      c.lineTo(x + 6 * (rng() - 0.5), foot - 0.6 * tall);
      c.stroke();
      for (let i = 0; i < 46; i++) {
        const turn = 2 * PI * rng(),
          far = rng() ** 0.5;
        const size = tall * (0.03 + 0.05 * rng());
        c.beginPath();
        c.ellipse(
          x + 0.32 * tall * far * cos(turn),
          foot - 0.68 * tall + 0.34 * tall * far * sin(turn),
          size * 1.3,
          size,
          turn,
          0,
          2 * PI,
        );
        c.fill();
      }
    }
  }
  const ground = c.createLinearGradient(0, horizon + 14, 0, h);
  ['#2a5480', '#1b4a5c', '#103239', '#08191d'].forEach((ink, i) => ground.addColorStop(i / 3, ink));
  c.fillStyle = ground;
  c.beginPath();
  c.moveTo(-w, h);
  for (let x = -w; x <= w; x += 20) c.lineTo(x, horizon + 20 + 4 * sin(0.013 * x) + 3 * sin(0.031 * x));
  c.lineTo(w, h);
  c.fill();
  for (let i = 0; i < 5200; i++) {
    const near = (i / 5200) ** 1.5,
      x = w * (2 * rng() - 1),
      y = horizon + 22 + (h - horizon) * near;
    c.strokeStyle = ['#3d7b8c55', '#2f735f66', '#06151a66'][floor(3 * rng())];
    c.lineWidth = 0.8 + 1.6 * near;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (rng() - 0.5) * (4 + 14 * near), y - 5 - 26 * near * (0.5 + rng()));
    c.stroke();
  }
  return canvas;
}

function plant(seed) {
  const rng = random(seed);
  const dots = Array.from({ length: across * deep }, () => ({
    turn: rng(),
    rate: 1 + 0.7 * (rng() + rng() - 1),
    x: rng(),
    y: rng(),
    lift: rng(),
  }));
  const leaves = Array.from({ length: 720 }, () => [rng() + rng() - 1, rng() + rng() - 1, rng(), rng()]);
  const blades = Array.from({ length: 420 }, () => [rng(), rng(), rng()]);
  return { seed, dots, leaves, blades, now: null, seen: [] };
}
const flash = (turn) =>
  smooth(0, 0.08, turn) * exp(-5 * Math.max(0, turn - 0.06)) * (1 - smooth(0.8, 1, turn));

// The meadow again: the same oscillators, a few hundred of them, and the same
// animals that only their light can find. The stag of light has a living one for
// a reflection.
export function lampyris({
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
  v,
  mass,
}) {
  const k = (cache.meadow ??= plant(floor(1e6 * abs(design[0])) + 3));
  const hand = design[1] > 0 ? 1 : -1;
  const pictures = (cache.animals ??= [
    ['stag', 250, 70, 0],
    ['fox', 92, -300, 95],
    ['doe', 150, -215, 10],
    ['heron', 135, 285, 90],
    ['hare', 72, -70, 105],
  ].map(([kind, tall, x, y]) => ({ kind, tall, x, y })));
  // One step of the Kuramoto model on the grid.
  const dt = k.now === null ? 0 : clamp(clock - k.now, 0, 0.1);
  k.now = clock;
  const hold = 0.5 + 0.5 * sin(0.21 * clock - 1.4),
    strength = 1 + 9 * hold,
    lag = 0.5 + 0.35 * v[3];
  const next = k.dots.map((p, i) => {
    let pull = 0,
      all = 0;
    const x = i % across,
      y = floor(i / across);
    for (let q = -1; q <= 1; q++)
      for (let r = -2; r <= 2; r++) {
        if ((!q && !r) || x + r < 0 || x + r >= across || y + q < 0 || y + q >= deep) continue;
        pull += sin(2 * PI * (k.dots[i + r + q * across].turn - p.turn) - lag) + 0.6 * sin(lag);
        all++;
      }
    return p.turn + dt * (0.8 * p.rate + (strength * pull) / all / (2 * PI) + 0.25 * punch[0]);
  });
  next.forEach((turn, i) => (k.dots[i].turn = turn - floor(turn)));
  const place = (p, i) => {
    const near = (floor(i / across) + p.y) / deep,
      x = ((((i % across) + p.x) / across) * 2 - 1) * w * (0.75 + 0.35 * near);
    return [
      x + 9 * sin(0.8 * t + 7 * p.x),
      horizon + 12 + (h - horizon) * near ** 1.7 - (18 + 90 * near) * p.lift,
      near,
    ];
  };
  const lights = k.dots.map((p, i) => [...place(p, i), flash(p.turn)]);
  const around = (x, y, reach) => {
    let sum = 0;
    for (const [u, q, , f] of lights) sum += f * exp(-((u - x) ** 2 + 3 * (q - y) ** 2) / reach ** 2);
    return sum;
  };

  rect(
    -w - 260,
    -h - 220,
    2 * w + 520,
    h + 230 + horizon + 30,
    gradient(0, -h, 0, horizon, '#0c1444', '#2b3f86', '#8b8fc6', '#e6a99b'),
  );
  // The star of a firefly stands as high as the firefly lies low.
  lights.forEach(([x, , near, f], i) => {
    const y = horizon - 40 - (h + horizon - 20) * near ** 0.8 - 40 * b[i][1];
    const r = 1 + 1.3 * f + 0.7 * m[i % 12];
    c.globalAlpha = 0.35 + 0.65 * f;
    oval(0.97 * x + 30 * a[i][0], y, r, r, f > 0.4 ? '#f3ff9c' : '#cfe0ff');
  });
  c.globalAlpha = 1;
  // The view sways, so the still part is wider than the screen.
  const wide = w + 260;
  if (k.wide !== wide || k.high !== h) {
    k.scenery = backdrop(wide, h + 80, hand, random(k.seed));
    k.wide = wide;
    k.high = h;
  }
  c.fillStyle = '#08191d';
  c.fillRect(-wide, h, 2 * wide, 220);
  c.drawImage(k.scenery, -wide, horizon - 300, 2 * wide, h + 380 - horizon);
  // The pond holds the sky.
  const pond = [70 * hand, 205, 380, 92];
  oval(...pond, gradient(0, 113, 0, 297, '#1b2f58', '#a58fae', '#6b74ad', '#2b3a78', '#111a45'));
  c.strokeStyle = '#123a44';
  c.lineWidth = 2.5;
  c.beginPath();
  for (let i = 0; i < 170; i++) {
    const u = (2 * PI * i) / 170,
      x = pond[0] + (pond[2] + 7 * b[i][1]) * cos(u),
      y = pond[1] + (pond[3] + 4 * b[i][3]) * sin(u);
    c.moveTo(x, y + 5);
    c.lineTo(x + 9 * b[i][0] + 2 * sin(t + i), y - 9 - 13 * abs(b[i][2]));
  }
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const age = (0.22 * t + i * 0.618) % 1;
    c.globalAlpha = (1 - age) * (0.12 + 0.5 * m[i]);
    oval(pond[0] + 270 * a[i][1], pond[1] + 55 * b[i][0], 12 + 95 * age, 3 + 22 * age, '#b9c9f4', 1.5);
  }
  c.globalAlpha = 1;
  // Light first, on the ground, then whoever stands in it.
  for (let i = 0; i < lights.length; i += 2) {
    const [x, y, near, f] = lights[i];
    if (f > 0.12)
      spot(
        x,
        y + 14,
        (26 + 95 * near) * (0.7 + 0.5 * f),
        '#a9e84a' +
          floor(18 + 44 * f)
            .toString(16)
            .padStart(2, '0'),
      );
  }
  const stag = (cache.light ??= {
    light: glowing('stag', 330, '#d9ff6a'),
    flesh: portrait('stag', 330),
    stars: glowing('stag', 330, '#dbe8ff'),
  });
  const act = ((clock + 24) % 46) - 24,
    apart = act > -1 && act < 15;
  pictures.forEach((animal, i) => {
    if (clock < 3 + 4 * i || (apart && animal.y < 100)) return;
    const { kind, tall, x, y } = animal;
    const lit = (animal.lit ??= portrait(kind, tall)),
      dark = (animal.dark ??= portrait(kind, tall, true));
    const u = x * hand,
      glow = clamp(0.32 * around(u, y - 30, 120));
    k.seen[i] = Math.max(glow, (k.seen[i] ?? 0) - dt * 0.45);
    c.save();
    c.translate(u, y + 32);
    c.scale(i % 2 ? hand : -hand, 1);
    const shown = smooth(3 + 4 * i, 4 + 4 * i, clock);
    if (y > 60) {
      // The water shows what stands there, in the light that is there.
      c.save();
      c.scale(1, -0.8);
      c.globalAlpha = 0.5 * shown;
      c.drawImage(dark, -dark.width / 2, -dark.height);
      c.globalAlpha = 0.6 * k.seen[i];
      c.drawImage(lit, -lit.width / 2, -lit.height);
      c.restore();
    }
    c.globalAlpha = 0.85 * shown;
    c.drawImage(dark, -dark.width / 2, -dark.height);
    c.globalAlpha = k.seen[i];
    c.drawImage(lit, -lit.width / 2, -lit.height);
    c.restore();
  });
  c.globalAlpha = 1;
  if (act > 0) {
    // It walks out over the water, and at the end it leaps up to the stars.
    const up = smooth(10, 14, act),
      still = smooth(13, 15, act),
      size = 1 - 0.35 * up;
    const u = hand * (-215 + 25 * Math.min(act, 10) - 40 * up),
      y = 205 - (0.75 * h + 120) * up - 110 * sin(PI * up);
    c.save();
    c.translate(u, y);
    c.scale(hand * size, size);
    c.rotate(-0.35 * sin(PI * up) - 0.08 * up);
    const seen = smooth(0, 1.5, act) * smooth(22, 20, act);
    c.globalAlpha = seen * (1 - still);
    c.drawImage(stag.light, -stag.light.width / 2, -stag.light.height);
    c.globalAlpha = seen * still;
    c.drawImage(stag.stars, -stag.light.width / 2, -stag.light.height);
    c.restore();
    c.save();
    c.translate(u, 205);
    c.scale(hand, -0.62);
    c.globalAlpha = 0.9 * smooth(0, 1.5, act) * (1 - smooth(10, 10.8, act));
    c.drawImage(stag.flesh, -stag.flesh.width / 2, -stag.flesh.height);
    c.restore();
    c.globalAlpha = 1;
  }
  // The old oak and its bough.
  const x = 0.83 * w * hand;
  c.fillStyle = '#0c1527';
  c.beginPath();
  c.moveTo(x - 105, 200);
  c.quadraticCurveTo(x - 36, 150, x - 36, -h - 60);
  c.lineTo(x + 42, -h - 60);
  c.quadraticCurveTo(x + 36, 150, x + 112, 200);
  c.quadraticCurveTo(x, 178, x - 105, 200);
  c.fill();
  c.strokeStyle = '#0c1527';
  for (const [y, long, up, wide] of [
    [-185, 300, 90, 26],
    [-235, 250, 120, 22],
    [-190, -190, 90, 20],
  ]) {
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x - 0.5 * long * hand, y - 0.2 * up, x - long * hand, y - up);
    c.stroke();
  }
  const under = clamp(0.1 * around(x - 170 * hand, 20, 260));
  k.leaves.forEach(([p, q, r, s], i) => {
    // The crown hangs lowest over the long bough.
    const u = x - 120 * hand + 400 * p,
      y = -h + 95 + 0.5 * h * (q + 0.35 * (1 - abs(p + 0.15 * hand))) + 4 * sin(t + i) * (1 + mass[0]);
    c.fillStyle = ['#0e2a33', '#123a38', '#1a4c3c', '#2c6a35'][floor(2.2 * r + 1.8 * under * s * (q > -0.2))];
    c.beginPath();
    c.ellipse(u, y, 20 + 9 * s, 10 + 5 * r, PI * s + 0.1 * sin(t + i), 0, 2 * PI);
    c.fill();
  });
  for (const [u, y, near, f] of lights) {
    const r = 1 + 2.2 * near;
    if (f > 0.05)
      spot(
        u,
        y,
        (8 + 24 * near) * (0.5 + f),
        '#d9ff5e' +
          floor(200 * f)
            .toString(16)
            .padStart(2, '0'),
      );
    oval(u, y, r * (0.5 + f), r * (0.5 + f), f > 0.3 ? '#fffbd0' : '#8fae58');
  }
  // Grass in front of everything.
  c.lineWidth = 3;
  for (const lit of [0, 1]) {
    c.strokeStyle = lit ? '#3d7a35' : '#0d2b2a';
    c.beginPath();
    k.blades.forEach(([p, q, r], i) => {
      if ((i % 3 === 0) !== !!lit) return;
      const side = 2 * p - 1,
        u = side * (w + 130),
        tall = (40 + 120 * q) * (0.25 + 0.95 * side * side);
      const lean = 34 * (r - 0.5) + 14 * sin(0.9 * t + 4 * p) + 16 * mass[0] + 22 * d[i][0];
      c.moveTo(u, h + 50);
      c.quadraticCurveTo(u + 0.2 * lean, h + 20 - 0.6 * tall, u + lean, h + 20 - tall);
    });
    c.stroke();
  }
}
