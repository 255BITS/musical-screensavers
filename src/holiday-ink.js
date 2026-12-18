import { generator } from './transport/nibs.js';
import { clamp, mix, smooth } from './random.js';

const { sin, cos, PI } = Math;
export function scriptFor(scene) {
  if (scene === 'courtship' || scene === 'equinox') return 'garland';
  if (scene === 'midnight' || scene === 'railway' || scene === 'musicbox') return 'goldleaf';
  return 'hoarfrost';
}

// Three voices spanning the crest, the capitals and the script. Within
// each voice the latent row stays fixed at every horizontal position and
// for the whole visit. Music comes from the scene's own simulation clock.
export function holidayInk(scene, seed) {
  const name = scriptFor(scene);
  const x = new Float32Array(16);
  const bands = new Float32Array(3 * 9 * 8);
  function read(t, v, air) {
    const pen = generator(name);
    const music = air.memory.data;
    x[9] = v[5];
    x[10] = v[8];
    x[11] = music[4];
    x[12] = music[5];
    x[13] = music[6];
    x[14] = music[3];
    x[15] = music[15];
    for (let b = 0; b < 3; b++) {
      const row = seed + 167 * b;
      x[1] = b === 0 ? -0.52 : b === 1 ? 0.18 : 0.68;
      for (let i = 0; i <= 8; i++) {
        const u = i * 0.25 - 1;
        const angle = 1.27 * t + 2 * u + x[1] + 1.73 * x[9];
        x[0] = u;
        x[2] = 2 * u * u - 1;
        x[3] = sin(PI * u);
        x[4] = cos(PI * u);
        x[5] = sin(angle);
        x[6] = cos(angle);
        x[7] = sin(2 * angle);
        x[8] = cos(2 * angle);
        pen.run(x, row, bands, 8 * (b * 9 + i));
      }
    }
    return bands;
  }
  return { read, bands, name };
}

// Read the same learned field on Canvas as in the 3D renderer. The
// material of the local scene (lace, petals, fireworks) is the scatter.
// Draw from the actual ink samples on release, including quiet passages.
export function letteringDust(c, pen, t, air, v, points, field, w, h, reveal, fade, color) {
  if (fade <= 0 || reveal < -0.27) return;
  const bands = pen.read(t, v, air);
  const frost = pen.name === 'hoarfrost',
    petals = pen.name === 'garland';
  const dye = frost ? '#9addff' : petals ? '#ffa4bc' : '#ffb74e';
  const size = clamp(w / 491, 0.6, 1.59);
  const arrival = v[11] ?? 0;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i],
      y = points[i + 1],
      grain = points[i + 2];
    const base = y > 0.687 ? 2 : y > 0.479 ? 1 : 0;
    const cell = Math.min(7, Math.floor(x * 8));
    const p = 8 * (base * 9 + cell),
      f = x * 8 - cell;
    const row = i / 3;
    const a = field instanceof Float32Array ? field[8 * row] : field[row][0];
    const b = field instanceof Float32Array ? field[8 * row + 2] : field[row][2];
    const reach = mix(bands[p], bands[p + 8], f);
    const lift = mix(bands[p + 1], bands[p + 9], f);
    const shine = mix(bands[p + 3], bands[p + 11], f);
    const drift = mix(bands[p + 5], bands[p + 13], f);
    const swirl = mix(bands[p + 2], bands[p + 10], f);
    const trace = mix(bands[p + 7], bands[p + 15], f);
    const u = arrival < -0.34 ? 1.91 * Math.abs(x - 0.5) : arrival > 0.39 ? 1 - x : x;
    const delay =
      base === 2
        ? 0.039 + 0.29 * Math.abs(u - 0.5)
        : base === 1
          ? 0.141 + 0.379 * u
          : y > 0.163
            ? 0.266 + 0.572 * u
            : 0.491 + 0.454 * u;
    const age = reveal - delay + 0.039 * b + 0.029 * trace;
    const wave = smooth(-0.24, -0.084, age) * (1 - smooth(0.039, 0.168, age));
    const loose = 1 - smooth(-0.214, 0.021, age);
    const free = smooth(0, 0.93, 1 - fade);
    const theta = t * (1.87 + 0.46 * a) + grain * 123;
    const sparkle = Math.max(0, cos(theta)) ** 21;
    const alpha =
      fade *
      (wave * (0.73 + 0.37 * shine) +
        smooth(0.12, 0.28, age) *
          ((0.14 + 0.23 * air.sparkle + 0.09 * shine) * sparkle + 1.08 * free * (0.83 + 0.34 * shine)));
    if (alpha < 0.012) continue;
    const roll = (loose + free) * (0.059 + 0.038 * grain) * sin(theta + swirl);
    const px = w * (x - 0.5 + loose * (0.139 * a + 0.193 * reach) + free * (0.15 * a - 0.17 * reach) + roll);
    const py =
      h *
      (0.5 -
        y +
        loose * (0.181 * b - 0.201 * lift) -
        free * (0.193 * drift + 0.135 * b + 0.11 * lift) +
        roll * swirl);
    const r = size * (0.83 + grain + sparkle * 0.64);
    c.fillStyle = row % 3 !== 0 ? color : dye;
    c.globalAlpha = clamp(alpha);
    c.fillRect(px - r, py - r, 2 * r, 2 * r);
    if (sparkle > 0.51 || row % 11 === 0) {
      c.globalAlpha = clamp(alpha * 0.51);
      c.fillRect(px - 3 * r, py - 0.36 * size, 6 * r, 0.72 * size);
      c.fillRect(px - 0.36 * size, py - 3 * r, 0.72 * size, 6 * r);
    }
  }
  c.restore();
}
