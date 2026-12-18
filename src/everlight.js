// A second renderer for Steam builds without WebGL. Works entirely in Canvas2D.
// Snow, light strands, orbiting motes, reflections and the tree are independent.
import { shimmer } from './lighting.js';
import { random, TAU, clamp, wrap, smooth, mix } from './random.js';
import { christmas, greeting, framing, cue } from './greetings.js';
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
function background(models, seed) {
  const c = document.createElement('canvas');
  c.width = 2600;
  c.height = 1000;
  const g = c.getContext('2d');
  const r = random(seed ^ 231);
  const scene = models.nets.village.sample(r, 0.22);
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
      31 * scene[1] +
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
      const h =
        (0.18 + clamp(0.5 + 0.52 * models.nets.village.sample(r, 0.17)[4]) * 0.78) *
        (18 + (k - 2) ** 2 * 19) *
        (0.12 + clamp((dist - 100) / 495));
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
    rotation = rand() * TAU;
  const sky = background(models, seed),
    bulbs = palettes.map(sprite);
  const title = greeting();
  const arrivals = new Float32Array(512 * 3);
  const heading = models.nets.flight.sample(rand, 0.28);
  const period = 39 + 7 * heading[5];
  const tiles = Array.from({ length: 840 }, () => models.nets.veil.sample(rand, 0.28));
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
    const code = (ribbon ? models.nets.filament : models.nets.bough).sample(rand, 0.34);
    const phase = ribbon ? t * TAU * 5.6 + code[0] * 0.124 : TAU * rand();
    const distance = ribbon ? 1.014 + code[1] * 0.041 : pow(clamp(0.536 + 0.51 * code[0]), 0.48);
    const color = ribbon
      ? i % 12 === 0
        ? 1
        : 0
      : [1, 1, 1, 2, 2, 3, 3, 4, 0, 0, 5][Math.floor(rand() * 11)];
    const ripple = models.nets.swell.sample(rand, 0.2);
    return { t, phase, a: rand() * TAU, distance, color, radius: 3 + pow(rand(), 3.6) * 19, ribbon, ripple };
  });
  const snow = Array.from({ length: 650 }, () => [
    rand(),
    rand(),
    rand(),
    rand() * TAU,
    models.nets.frost.sample(rand, 0.17),
  ]);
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
  function draw(t, music = silence, date, event, ending = false) {
    if (MIDWINTER_QA && window.testMusic) music = window.testMusic(t);
    const dt = clamp(t - last, 0, 0.133);
    last = t;
    if (dt) {
      air.advance(dt, music);
      rotation += dt * (0.235 + 0.196 * air.level + 0.142 * air.rotation);
    }
    const s = Math.max(canvas.height / 950, canvas.width / 2460);
    const q = wrap(t, period) / period;
    const { balance, reveal, fade } = cue(q);
    const aspect = canvas.width / canvas.height;
    const box = framing(aspect, Math.floor(t / period) % 2 ? 1 : -1);
    const cx = sin(t * 0.117) * 65;
    title.update(t, arrivals, seed ^ 618);
    ctx.setTransform(s, 0, 0, s, canvas.width / 2, (canvas.height - 950 * s) / 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, -1300 + cx * 0.18, -20);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      for (let x = -1260; x < 1260; x += 6) {
        const v = tiles[420 * i + (x + 1260) / 6];
        const y =
          268 +
          33 * v[0] +
          23 * v[1] * cos(t * 0.49 + v[3]) +
          54 * sin(x * 0.006 + t * 0.27 + i) +
          78 * sin(x * 0.002 + t * 0.14 + i) +
          8 * cos(x * 0.016 - t * 0.31) +
          62 * i;
        ctx.globalAlpha = clamp(
          (0.44 + 0.34 * sin(x * 0.005 + t * 0.36 + v[4])) * (0.89 + 0.34 * v[7] + 0.12 * air.phrase.energy)
        );
        ctx.drawImage(curtains[i], x, y - 360, 6, 360);
      }
    }
    for (const [x, y, a, r] of stars) {
      const l = 0.5 + 0.5 * sin(t * 0.7 + a);
      light(x, y, r * 1.7, 4, l * 0.7);
      if (l > 0.95) twinkle(x, y, r * 0.8, (l - 0.95) * 12);
    }
    ctx.save();
    const fit = Math.min(1, canvas.height / (s * 950), canvas.width / (s * 689));
    const zoom = fit * mix(1 + 0.113 * sin(q * TAU + 0.349), aspect < 1.21 ? 0.746 : 1, balance);
    ctx.translate(
      cx * (1 - 0.84 * balance) - (box.shiftX * balance * canvas.width) / s,
      475 - (box.shiftY * balance * canvas.height) / s + 6 * cos(0.21 * t)
    );
    ctx.scale(zoom, zoom);
    ctx.translate(0, -475);
    light(0, 675, 540, 3, 0.13);
    light(0, 531, 420, 0, 0.14);
    for (const p of motes) {
      const h = p.t;
      const band = music.detail?.[Math.min(11, Math.floor((1 - h) * 12))] ?? music.level;
      const { phase, strength, code, body, glint } = air.accent;
      const lift = strength * Math.exp(-(((code[10] < 0 ? h : 1 - h) - phase) ** 2) * (73 + 31 * code[7]));
      const a = p.phase + rotation + air.wind * (1 - h) * 0.071;
      const radius =
        (11 + h * 280) *
        p.distance *
        (p.ribbon ? 1 : 0.93 + 0.13 * cos(h * 32)) *
        (1 + 0.087 * band + 0.137 * lift + 0.057 * body);
      const x = cos(a) * radius,
        z = sin(a) * radius;
      const y =
        123 + h * 590 + (0.137 + 0.117 * cos(q * TAU + heading[0])) * z + (1.7 + 4.36 * band) * sin(t + p.a);
      const cue = clamp(0.36 * band + 0.69 * lift + 0.23 * glint + 0.14 * air.sparkle);
      const brightness = clamp(
        (0.63 + sin(a) * 0.29) * (0.76 + 0.24 * cos(t * 1.67 + p.a)) * (1 + shimmer.energy * cue)
      );
      const size = (p.ribbon ? p.radius * 0.62 : p.radius) * (1 + z * 0.0013) * (1 + shimmer.radius * cue);
      light(x, y, size, p.color, brightness);
      if (size > 17 && brightness > 0.81) twinkle(x, y, size * 0.85, (brightness - 0.81) * 5);
      if (h > 0.63 && p.radius > 9) {
        const yy = 759 + (750 - y) * 0.74;
        ctx.globalAlpha = brightness * 0.16;
        ctx.drawImage(
          bulbs[p.color],
          x - size * 2 + (6 + 7 * p.ripple[3]) * sin(yy * 0.16 + t + p.ripple[1]),
          yy - size * 0.22 + 4.1 * p.ripple[0] * sin(2.36 * t + p.ripple[5]),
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
    twinkle(0, 100, 65 * (1 + shimmer.radius * air.pulse), 0.34 + 0.21 * sin(t * 1.75) + 0.09 * air.sparkle);
    ctx.restore();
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
    for (const [u, v, d, a, f] of snow) {
      const y = wrap(v * 1100 + (15 + d * d * 72 + 10 * f[1]) * t, 1100) - 75;
      const x =
        wrap(u * 2650 + t * 3 + air.travel * 31 + cos(a + t * 0.47 + f[4]) * d * (52 + 24 * f[2]), 2650) -
        1325;
      const s = d ** 4;
      light(x, y, 3 + 12 * s * (1 + 0.42 * f[0]) + (d > 0.978 ? 18 : 0), 4, 0.18 + 0.42 * d);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!ending && reveal > -0.21 && fade > 0) {
      ctx.save();
      ctx.resetTransform();
      const w = box.width * canvas.width,
        h = box.height * canvas.height;
      const x = canvas.width * box.x,
        y = canvas.height * (1 - box.y);
      ctx.translate(x, y);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.75 * w);
      pool.addColorStop(0, '#040922ec');
      pool.addColorStop(0.56, '#030719aa');
      pool.addColorStop(1, '#04061800');
      ctx.globalAlpha = smooth(-0.164, 0.256, reveal) * fade;
      ctx.fillStyle = pool;
      ctx.fillRect(-w, -w, 2 * w, 2 * w);
      ctx.globalAlpha = smooth(0.054, 0.834, reveal) * fade;
      ctx.drawImage(title.canvas, -w * 0.5, -h * 0.5, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < arrivals.length; i += 3) {
        const u = arrivals[i],
          v = arrivals[i + 1];
        const k = i * 8;
        const age = reveal - u * 0.559 - 0.32 * (1 - v);
        const a = smooth(-0.24, -0.076, age) * (1 - smooth(0.04, 0.19, age)) * fade;
        if (!a) continue;
        const flow = 1 - smooth(-0.21, 0.022, age);
        light(
          w * (u - 0.5 + 0.16 * models.lace[k] * flow),
          h * (0.5 - v + 0.246 * flow * models.lace[k + 2]),
          w * (0.009 + 0.013 * arrivals[i + 2]),
          1,
          a
        );
      }
      ctx.restore();
    }
    if (MIDWINTER_QA)
      return {
        scene: 'illumination',
        edition: event.key,
        days: event.days,
        title: ending ? null : christmas(date),
        level: air.level,
      };
  }
  return { draw, resize, pose: heading };
}
