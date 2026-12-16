// A second renderer for Steam builds without WebGL. Works entirely in Canvas2D.
// Snow, light strands, orbiting motes, reflections and the tree are independent.
import { random, TAU, clamp, wrap } from './random.js';
import { Currents } from './weather-code.js';
import { silence } from './audio.js';
import { viewport } from './viewport.js';

const { cos, sin, pow } = Math;
const palettes = ['255,178,66', '255,241,188', '252,42,52', '54,221,204', '141,184,255', '237,111,51'];
function sprite(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [r, a] of [
    [0, 1],
    [0.045, 1],
    [0.13, 0.82],
    [0.21, 0.4],
    [0.36, 0.16],
    [0.62, 0.045],
    [1, 0],
  ]) {
    grad.addColorStop(r, 'rgba(' + rgb + ',' + a + ')');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  g.fillStyle = '#fffde3';
  g.beginPath();
  g.arc(48, 48, 3, 0, TAU);
  g.fill();
  return c;
}
function background() {
  const c = document.createElement('canvas');
  c.width = 2600;
  c.height = 1000;
  const g = c.getContext('2d');
  const r = random(231);
  const sky = g.createLinearGradient(0, 0, 0, 1000);
  for (const [y, col] of [
    [0, '#02051b'],
    [0.24, '#081435'],
    [0.48, '#114063'],
    [0.69, '#4893a5'],
    [0.74, '#15314b'],
    [1, '#03091a'],
  ])
    sky.addColorStop(y, col);
  g.fillStyle = sky;
  g.fillRect(0, 0, 2600, 1000);
  for (let i = 0; i < 2100; i++) {
    const x = r() * 2600,
      y = r() * 660,
      sz = 0.4 + pow(r(), 8) * 2;
    g.fillStyle = 'rgba(231,245,255,' + (0.05 + 0.8 * r()) + ')';
    g.fillRect(x, y, sz, sz);
  }
  // Layered ridges, forests and a clearing on a frozen lake.
  for (let k = 0; k < 7; k++) {
    const col = ['#235579', '#194363', '#143151', '#102743', '#0b1931', '#081328', '#04091c'][k];
    g.fillStyle = col;
    const ridge = (x) =>
      535 +
      k * 43 -
      Math.min(1, Math.abs(x - 1300) / 950) * (105 + k * 16) +
      (k < 3 ? 56 : 15) * sin(0.009 * x + k * 3) +
      (k < 3 ? 23 : 3) * cos(x * 0.023 + k);
    g.beginPath();
    g.moveTo(0, 1000);
    for (let x = 0; x <= 2600; x += 5) g.lineTo(x, ridge(x) + r() * 7);
    g.lineTo(2600, 1000);
    g.fill();
    if (k < 2) continue;
    for (let x = 0; x < 2600; x += 7 + r() * k * k * 1.75) {
      const dist = Math.abs(x - 1300);
      const h = (0.18 + r() * 0.78) * (18 + (k - 2) ** 2 * 19) * (0.12 + clamp((dist - 100) / 495));
      const y = ridge(x) + h * 0.2;
      g.beginPath();
      g.moveTo(x, y - h);
      for (let i = 1; i <= 7; i++) {
        const dx = h * i * (0.022 + r() * 0.017);
        g.lineTo(x + dx, y - h + (i * h) / 7);
        g.lineTo(x + dx * 0.37, y - h + ((i - 0.16) * h) / 7);
      }
      for (let i = 7; i >= 1; i--) {
        const dx = h * i * (0.022 + r() * 0.017);
        g.lineTo(x - dx * 0.37, y - h + ((i - 0.16) * h) / 7);
        g.lineTo(x - dx, y - h + (i * h) / 7);
      }
      g.fill();
    }
  }
  const lake = g.createLinearGradient(0, 734, 0, 1000);
  lake.addColorStop(0, '#122543');
  lake.addColorStop(1, '#020616');
  g.fillStyle = lake;
  g.beginPath();
  g.ellipse(1300, 942, 1110, 207, 0, 0, TAU);
  g.fill();
  for (let i = 0; i < 2800; i++) {
    const x = r() * 2000 + 300,
      y = r() * 275 + 732;
    g.fillStyle = 'rgba(90,146,199,' + r() * 0.13 + ')';
    g.fillRect(x, y, 3 + r() * 47, 0.55 + r());
  }
  return c;
}

export function everlight(canvas, models, seed = 175) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const rand = random(seed);
  const air = new Currents(models, random(seed ^ 514));
  let last = 0,
    rotation = rand() * TAU,
    wave = -50;
  const sky = background(),
    bulbs = palettes.map(sprite);
  // One cached texture for each curtain, sampled at different offsets.
  const curtains = ['5,188,146', '98,93,210'].map((col) => {
    const tile = document.createElement('canvas');
    tile.width = 4;
    tile.height = 360;
    const c = tile.getContext('2d'),
      grad = c.createLinearGradient(0, 0, 0, 360);
    for (const [x, a] of [
      [0, 0],
      [0.66, 0.32],
      [0.94, 0.7],
      [1, 0],
    ])
      grad.addColorStop(x, 'rgba(' + col + ',' + a + ')');
    c.fillStyle = grad;
    c.fillRect(0, 0, 4, 360);
    return tile;
  });
  const motes = Array.from({ length: 3000 }, (_, i) => {
    const layer = rand(),
      h = pow(layer, 0.7);
    const ribbon = i < 880,
      t = ribbon ? i / 880 : h;
    const code = models.nets.filament.sample(rand, 0.34);
    const phase = ribbon ? t * TAU * 5.6 + code[0] * 0.124 : TAU * rand();
    const distance = ribbon ? 1.014 + code[1] * 0.041 : pow(rand(), 0.38);
    const color = ribbon
      ? i % 12 === 0
        ? 1
        : 0
      : [1, 1, 1, 2, 2, 3, 3, 4, 0, 0, 5][Math.floor(rand() * 11)];
    return { t, phase, a: rand() * TAU, distance, color, radius: 3 + pow(rand(), 3.6) * 19, ribbon };
  });
  const snow = Array.from({ length: 650 }, () => [rand(), rand(), rand(), rand() * TAU]);
  const stars = Array.from({ length: 110 }, () => [
    (rand() - 0.5) * 2350,
    rand() * 520,
    rand() * TAU,
    rand() * 5 + 2,
  ]);
  const light = (x, y, sz, index, a) => {
    ctx.globalAlpha = clamp(a);
    ctx.drawImage(bulbs[index], x - sz, y - sz, sz * 2, sz * 2);
  };
  function twinkle(x, y, s, a) {
    ctx.globalAlpha = clamp(a);
    ctx.fillStyle = '#fff9da';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const d = (i % 2 ? 0.067 : 1) * s;
      ctx.lineTo(x + cos((i * TAU) / 8) * d, y + sin((i * TAU) / 8) * d * 1.38);
    }
    ctx.fill();
  }
  function resize() {
    const [w, h] = viewport(1920);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  resize();
  function draw(t, music = silence) {
    if (MIDWINTER_QA && window.testMusic) music = window.testMusic(t);
    const dt = clamp(t - last, 0, 0.133);
    last = t;
    if (dt) {
      air.advance(dt, music);
      if (air.justBeat) wave = t;
      rotation += dt * (0.235 + 0.196 * air.level + 0.142 * air.rotation);
    }
    const s = Math.max(canvas.height / 950, canvas.width / 2460);
    const cx = sin(t * 0.117) * 65;
    ctx.setTransform(s, 0, 0, s, canvas.width / 2, (canvas.height - 950 * s) / 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, -1300 + cx * 0.18, -20);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      for (let x = -1260; x < 1260; x += 6) {
        const y =
          268 +
          54 * sin(x * 0.006 + t * 0.27 + i) +
          78 * sin(x * 0.002 + t * 0.14 + i) +
          8 * cos(x * 0.016 - t * 0.31) +
          62 * i;
        ctx.globalAlpha = (0.44 + 0.34 * sin(x * 0.005 + t * 0.36)) * (0.86 + 0.14 * cos(x * 0.09));
        ctx.drawImage(curtains[i], x, y - 360, 6, 360);
      }
    }
    for (const [x, y, a, r] of stars) {
      const l = 0.5 + 0.5 * sin(t * 0.7 + a);
      light(x, y, r * 1.7, 4, l * 0.7);
      if (l > 0.95) twinkle(x, y, r * 0.8, (l - 0.95) * 12);
    }
    ctx.translate(cx, 6 * cos(0.21 * t));
    light(0, 675, 540, 3, 0.13);
    light(0, 531, 420, 0, 0.14);
    for (const p of motes) {
      const h = p.t;
      const band = music.detail?.[Math.min(11, Math.floor((1 - h) * 12))] ?? music.level;
      const lift = Math.exp(-((1 - h - (t - wave) * 1.39) ** 2) * 73);
      const a = p.phase + rotation + air.wind * (1 - h) * 0.071;
      const radius =
        (11 + h * 280) *
        p.distance *
        (p.ribbon ? 1 : 0.93 + 0.13 * cos(h * 32)) *
        (1 + 0.087 * band + 0.137 * lift);
      const x = cos(a) * radius,
        z = sin(a) * radius;
      const y = 123 + h * 590 + 0.137 * z + (1.7 + 4.36 * band) * sin(t + p.a);
      const brightness = clamp(
        (0.63 + sin(a) * 0.29) * (0.76 + 0.24 * cos(t * 1.67 + p.a)) * (1 + 0.526 * band + 0.42 * lift)
      );
      const size =
        (p.ribbon ? p.radius * 0.62 : p.radius) * (1 + z * 0.0013 + 0.311 * air.sparkle + 0.187 * band);
      light(x, y, size, p.color, brightness);
      if (size > 17 && brightness > 0.81) twinkle(x, y, size * 0.85, (brightness - 0.81) * 5);
      if (h > 0.63 && p.radius > 9) {
        const yy = 759 + (750 - y) * 0.74;
        ctx.globalAlpha = brightness * 0.29;
        ctx.drawImage(
          bulbs[p.color],
          x - size * 2 + 7 * sin(yy * 0.16 + t),
          yy - size * 0.22,
          size * 4,
          size * 0.44
        );
      }
    }
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5;
      light(35 * sin(a), 100 - 35 * cos(a), 35, 0, 0.7);
    }
    light(0, 100, 144, 0, 0.65);
    light(0, 100, 73, 1, 0.97);
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = '#ffe4a0';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k * TAU) / 10,
        r = k % 2 ? 16 : 43;
      ctx.lineTo(sin(a) * r, 100 - cos(a) * r);
    }
    ctx.fill();
    twinkle(0, 100, 65 + 27 * air.pulse, 0.34 + 0.28 * sin(t * 1.75) + 0.316 * air.sparkle);
    if (models.crystal) {
      const points = models.crystal;
      for (let n = 0; n < 6; n++) {
        const f = n % 2 === 0 ? 1 : -1;
        const x = f * (416 + n * 49) + cos(t * 0.18 + n) * 41;
        const y = wrap(n * 241 + t * (8 + n), 900) - 84;
        const a = t * 0.124 + n;
        const r = 16 + 5 * n;
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = '#c3e7ff';
        ctx.globalAlpha = 0.32 * clamp((716 - y) / 96);
        for (let i = 0; i < points.length; i += 8) ctx.fillRect(points[i] * r, points[i + 1] * r, 1, 1);
        ctx.rotate(-a);
        ctx.translate(-x, -y);
      }
    }
    for (const [u, v, d, a] of snow) {
      const y = wrap(v * 1100 + (15 + d * d * 72) * t, 1100) - 75;
      const x = wrap(u * 2650 + t * 3 + air.travel * 31 + cos(a + t * 0.47) * d * 52, 2650) - 1325;
      const s = d ** 4;
      light(x, y, 3 + 12 * s + (d > 0.978 ? 18 : 0), 4, 0.18 + 0.42 * d);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  return { draw, resize };
}
