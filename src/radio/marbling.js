import { TAU, smooth } from '../random.js';
import { marble } from './encounters.js';
import { gallop, points } from './horse.js';

const { sin, cos, abs } = Math;

// Draw a continuous sheet of ink. A small grid holds the position
// of each vein in a repeating strip of colour. Thin veins survive
// the enlargement and keep their shape as the music deforms the sheet.
const stones = new WeakMap();
const bands = 128,
  samples = 64,
  spectrum = bands * samples;
// Each row of the palette is the same stone viewed at a different
// scale. Keep the finest scales close together to resolve the gold.
const radii = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 27, 34, 43, 55, 72, 92, 128];
const padding = radii.at(-1);
const blur = new Int32Array(padding + 1);
for (let i = 0, h = 0; i < blur.length; i++) {
  if (h + 1 < radii.length && i > (radii[h] + radii[h + 1]) / 2) h++;
  blur[i] = spectrum * h;
}

function slab(key, c) {
  const { width, height } = c.canvas;
  let s = stones.get(key);
  if (!s || s.image.width !== width || s.image.height !== height) {
    const image = c.createImageData(width, height);
    const tones = new Uint8ClampedArray(spectrum * 4);
    const step = Math.max(3, Math.round(Math.max(width, height) / 164));
    const cols = Math.ceil(width / step) + 1;
    // Copy whole RGBA words between views with the same byte order.
    const lut = new Uint8ClampedArray(spectrum * 4 * radii.length);
    lut.fill(255);
    s = {
      image,
      tones,
      prefix: new Int32Array((spectrum + padding * 2 + 1) * 3),
      lut,
      colors: new Uint32Array(lut.buffer),
      rgba: new Uint32Array(image.data.buffer),
      step,
      cols,
      values: new Float32Array(cols * (Math.ceil(height / step) + 1)),
    };
    stones.set(key, s);
  }
  return s;
}

function marbleInk({ tones }, { t, a, b, d, mass, wash, lightBands, tideIn }, { cut, stroke, slant }) {
  const spin = 0.16 * t * stroke;
  for (let j = 0; j < bands; j++) {
    const q = (j / bands) * TAU;
    const key =
      cut === 1
        ? 205 + 42 * stroke + 62 * sin(3 * q + spin) + 36 * mass[0] + 21 * slant
        : (cut ? 211 + stroke * 76 + 76 * sin(2 * q + 0.37 * t) : (j * 720) / bands - 22 * t) +
          19 * wash[0] +
          21 * tideIn[0];
    const hue = (TAU * (key + 16 * a[j][1])) / 360;
    const brightness =
      (cut === 1 ? 0.27 + 0.17 * cos(q * 14 + 0.418 * t) : 0.34 + 0.25 * sin(q * 7 + t)) +
      0.06 * b[j][1] +
      0.095 * lightBands[j % 12];
    const r = 14 + brightness * (202 + 185 * cos(hue));
    const g = 11 + brightness * (191 + 173 * cos(hue - TAU / 3));
    const blue = 27 + brightness * (208 + 184 * cos(hue + TAU / 3));
    const seam = j % (cut === 1 ? 8 : 7) === 3;
    for (let k = 0; k < samples; k++) {
      const u = k / samples;
      const z = abs(u - 0.41 - 0.14 * d[j][0]);
      const vein = smooth(seam ? 0.128 : 0.091, 0.001, z);
      const dust = smooth(0.034, 0.0, abs(u - 0.81));
      const shade = 0.78 + 0.22 * smooth(0, 0.29, u) + 0.09 * dust;
      const glint = vein * (seam ? 0.84 : 0.31 + 0.13 * d[j][1]);
      const index = 4 * (j * samples + k);
      tones[index] = shade * r + glint * (seam ? 231 : 91);
      tones[index + 1] = shade * g + glint * (seam ? 169 : 121);
      tones[index + 2] = shade * blue + glint * (seam ? 86 : 152);
      tones[index + 3] = 255;
    }
  }
}

function filterInk({ prefix, lut, tones }) {
  // Pad both ends with the neighbouring period. On a tight bend a gold
  // line can pass below a pixel. Keep its average as the ink moves.
  for (let j = 0; j < spectrum + 2 * padding; j++) {
    const k = ((j - padding) & (spectrum - 1)) * 4;
    const i = j * 3;
    prefix[i + 3] = prefix[i] + tones[k];
    prefix[i + 4] = prefix[i + 1] + tones[k + 1];
    prefix[i + 5] = prefix[i + 2] + tones[k + 2];
  }
  for (let h = 0; h < radii.length; h++) {
    const r = radii[h];
    const scale = 0.5 / r;
    for (let u = 0; u < spectrum; u++) {
      const i = 3 * (u + padding - r),
        j = i + 6 * r,
        n = 4 * (h * spectrum + u);
      lut[n] = (prefix[j] - prefix[i]) * scale;
      lut[n + 1] = (prefix[j + 1] - prefix[i + 1]) * scale;
      lut[n + 2] = (prefix[j + 2] - prefix[i + 2]) * scale;
    }
  }
}

// Interpolate the position of a vein at each pixel. Its local
// gradient tells us which filtered row to use for this span.
function paint({ image, rgba, values, step, cols, colors }) {
  const { width, height } = image;
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / step);
    const f = y / step - row;
    let cell = row * cols;
    let p = values[cell] + f * (values[cell + cols] - values[cell]);
    for (let x = 0; x < width; x += step) {
      cell++;
      const q = values[cell] + f * (values[cell + cols] - values[cell]);
      const delta = (q - p) / step;
      const n = Math.min(step, width - x);
      const dy =
        (values[cell + cols] - values[cell] + values[cell - 1 + cols] - values[cell - 1]) / (2 * step);
      const base = blur[Math.min(padding, Math.round(0.49 * Math.sqrt(delta * delta + dy * dy)))];
      for (let k = 0; k < n; k++)
        rgba[pos++] = colors[base + (Math.floor(p + k * delta + 0.5) & (spectrum - 1))];
      p = q;
    }
  }
}

// A horse of rings, as a needle pulls it out of the ink, runs through the picture.
const rings = [
  ['#150b22', 0],
  ['#eaa833', 6],
  ['#d63f2a', 12],
  ['#fdeccb', 38],
  ['#f2895f', 52],
];
function courser(c, t, side) {
  const line = gallop((1.3 * t) % 1);
  c.save();
  c.scale(side, 1);
  c.translate(((150 * t) % 1900) - 950, 40);
  c.beginPath();
  for (let i = 0; i < points; i++) c.lineTo(255 * line[3 * i], -255 * line[3 * i + 1]);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = rings[0][0];
  c.lineWidth = 12;
  c.stroke();
  c.clip();
  // From the middle out: every ring covers the rim of the one inside it.
  for (let i = rings.length - 1; i >= 0; i--) {
    c.fillStyle = c.strokeStyle = rings[i][0];
    if (i === rings.length - 1) c.fill();
    else {
      c.lineWidth = 2 * rings[i + 1][1];
      c.stroke();
    }
  }
  c.restore();
}

export function agate(data) {
  const { stroke: touch, c, t, wash, lightLevel, inflect, a, b, d, design, tideIn } = data;
  const plan = marble(design);
  const state = slab(a, c);
  const { step, cols, values } = state;
  marbleInk(state, data, plan);
  filterInk(state);
  c.save();
  c.rotate(0.18 * sin(0.29 * t) + 0.16 * wash[1] + (plan.cut ? plan.slant : 0));
  const spin = t * 0.16 * plan.stroke;
  if (plan.cut === 1) c.translate(172 * cos(spin) + 114 * tideIn[0], 129 * sin(spin) + 53 * wash[0]);
  const { a: xx, b: yx, c: xy, d: yy, e: tx, f: ty } = c.getTransform().inverse();
  const swing = 63 + 54 * lightLevel[0] + 16 * d[33][1];
  const ox = 340 * sin(0.43 * t + 0.73 * b[3][1]),
    oy = 166 * cos(0.31 * t);
  const chirp = 1.6 + 0.34 * b[7][0];
  let pos = 0;
  for (let j = 0; j < values.length; j += cols) {
    const v = (j / cols) * step + 0.5;
    for (let i = 0; i < cols; i++) {
      const u = i * step + 0.5;
      const x = xx * u + xy * v + tx,
        y = yx * u + yy * v + ty;
      let vein;
      if (plan.cut === 1) {
        // In the geode let the bass travel outward. Catch the echo
        // on alternate facets, then bend the fine nine-lobed edge.
        const r = Math.sqrt(x * x + y * y);
        const angle = Math.atan2(y, x);
        const q = angle + 0.00062 * r + 0.073 * sin(0.009 * y + 0.19 * t) + 0.046 * t;
        const facet = sin(q * 6 + 0.004 * r + t * 0.17);
        const split = sin(9 * q + 3 * plan.spacing);
        const ring =
          1 - 0.126 * cos(q * 3 + spin) - 0.061 * facet - 0.057 * split + 0.019 * sin(0.041 * x + 0.022 * y);
        const k = r / 945;
        const seat = angle / TAU;
        vein =
          r * 0.071 * ring +
          0.88 *
            Math.min(1, k * 7) *
            (0.65 * touch.part(0, k, seat) +
              0.54 * touch.part(1, abs(k - 0.23) * 1.2, seat * 2) * facet +
              0.38 * touch.part(2, k, seat) * split);
      } else {
        let p, q;
        if (plan.cut === 2) {
          // Rake once down the sheet and once across the teeth.
          const theta = x * 0.0071 + t * 0.48 + 0.93 * b[8][1];
          const z = 0.71 * sin(theta) + 0.42 * wash[0];
          q = y - swing * cos(0.014 * x + 0.11 * t + z) - 23 * sin(0.004 * y + 0.56 * t);
          p = x - 71 * sin(0.009 * q - 0.17 * t) - 32 * z;
          const phase = p * 0.018 * plan.spacing + 0.176 * t;
          q -= ((146 + 37 * wash[1]) * plan.stroke * cos(phase)) / (1 + 1.3 * sin(phase) ** 2);
          p += 43 * sin(0.017 * q + 0.36 * t);
          q += 28 * sin(0.021 * p - 0.31 * t);
        } else {
          // Counter-rotating pools. A note follows the same winding
          // strand of ink even when it folds back on itself.
          const dx = x - ox,
            dy = y - oy;
          const s = 4.9 / (1 + 0.000009 * (dx * dx + dy * dy)) + 0.54 * sin(0.006 * y + 0.23 * t);
          const cx = ox + dx * cos(s) - dy * sin(s),
            cy = oy + dx * sin(s) + dy * cos(s);
          const u = cx + ox + 291,
            v = cy + oy - 169;
          const w = -3.7 / (1 + 0.000013 * (u * u + v * v));
          p = u * cos(w) - v * sin(w) - ox - 291;
          q = u * sin(w) + v * cos(w) - oy + 169;
          p += 117 * sin(0.006 * q + 0.54 * t);
          q += 0.19 * p + swing * cos(0.008 * p + 0.004 * q + 0.54 * t + 0.092 * inflect[0]);
          q += 31 * sin(0.013 * p + 0.012 * q + t * 0.34);
        }
        // The middle register starts in the centre and travels both
        // ways. Treble pleats the edges along a strand.
        const k = 0.5 + 0.00061 * q;
        const seat = p / 917;
        vein =
          64 +
          q * 0.052 +
          0.55 * touch.part(0, k, seat) +
          0.39 * touch.part(1, abs(k - 0.5) * 1.78, chirp * seat) * sin(q * 0.014) +
          0.335 * touch.part(2, k, seat + 0.31) * sin(p * 0.032);
      }
      values[pos++] = samples * vein;
    }
  }
  paint(state);
  c.putImageData(state.image, 0, 0);
  c.restore();
  courser(c, t, plan.stroke);
}
