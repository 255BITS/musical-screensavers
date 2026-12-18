// Meter the artwork alone, upstream of the player. A cell integrates the
// energy of 16 small samples so stars and hairlines can light a stroke.
const w = 32,
  h = 18,
  stride = w * 4;
export const cells = w * h * 3;
const signed = (x) => Math.min(1, Math.max(-1, x));

export function meter(rgba, flip = false) {
  const rgb = new Uint8Array(cells);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let j = 0; j < 4; j++) {
        let k = 4 * ((4 * y + j) * stride + 4 * x);
        for (let i = 0; i < 4; i++, k += 4) {
          r += rgba[k] ** 2;
          g += rgba[k + 1] ** 2;
          b += rgba[k + 2] ** 2;
        }
      }
      const k = 3 * ((flip ? h - 1 - y : y) * w + x);
      rgb[k] = Math.round(Math.sqrt(r) / 4);
      rgb[k + 1] = Math.round(Math.sqrt(g) / 4);
      rgb[k + 2] = Math.round(Math.sqrt(b) / 4);
    }
  }
  return rgb;
}

// Normalized coordinates with y increasing downwards. Everything read
// from a scene is bounded, including an untrusted viewer's metering data.
export function daylight(rgb) {
  const lum = new Float32Array(w * h);
  const edge = new Float32Array(w * h);
  const warmth = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) {
    const k = i * 3,
      r = rgb[k],
      g = rgb[k + 1],
      b = rgb[k + 2];
    lum[i] = (0.25 * r + 0.59 * g + 0.16 * b) / 255;
    warmth[i] = (r - b) / 255;
  }
  for (let i = 0; i < lum.length; i++) {
    const dx = lum[i % w === w - 1 ? i : i + 1] - lum[i % w ? i - 1 : i];
    const dy = lum[i >= lum.length - w ? i : i + w] - lum[i < w ? i : i - w];
    edge[i] = 0.5 * Math.hypot(dx, dy);
  }
  return { rgb, lum, edge, warmth };
}

// Measure the strip that could carry a line, and find a nearby source
// just outside it. Weight bright edges and coloured lights above flat
// backgrounds. This exact same aperture is used in the training recorder.
export function aperture(field, x, y, width, height, aspect) {
  const { lum, edge, warmth } = field;
  let power = 0,
    sum = 0,
    count = 0,
    detail = 0,
    top = 0,
    heat = 0,
    source = 0;
  let cross = 0,
    slope = 0,
    vertical = 0,
    sides = 0,
    best = -1;
  let mass = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < lum.length; i++) {
    const dx = ((i % w) + 0.5) / w - x,
      dy = (Math.floor(i / w) + 0.5) / h - y;
    const u = dx / (width * 0.5 + 0.026),
      v = dy / (height * 0.68 + 0.018);
    const l = lum[i],
      m = l * l;
    if (Math.abs(u) < 1 && Math.abs(v) < 1) {
      count++;
      power += m;
      sum += l;
      detail += edge[i];
      heat += warmth[i];
      top = Math.max(top, l);
      cross += l * u * v;
      slope += l * u;
      vertical += l * v;
      sides += l * (3 * u * u - 1);
    }
    const d2 = (dx * aspect) ** 2 + dy * dy;
    if (d2 > 0.013 && (Math.abs(u) > 0.94 || Math.abs(v) > 1.12)) {
      const energy = l + 0.42 * edge[i] + 0.11 * Math.abs(warmth[i]);
      const a = (energy * energy) / (1 + 6.4 * d2);
      mass += a;
      cx += a * dx;
      cy += a * dy;
      if (a > best) {
        best = a;
        source = i;
      }
    }
  }
  const n = Math.max(1, count);
  const mean = sum / n;
  const q = 1 / (sum + 0.085 * n);
  const mx = ((source % w) + 0.5) / w,
    my = (Math.floor(source / w) + 0.5) / h;
  const values = Float32Array.from(
    [
      3.45 * mean - 0.86,
      2.14 * top - 0.94,
      6.8 * Math.sqrt(Math.max(0, power / n - mean * mean)) - 0.48,
      (9.5 * detail) / n - 0.51,
      (2.6 * heat) / n,
      7.5 * q * cross,
      3.8 * q * slope,
      3.8 * q * vertical,
      2 * q * sides,
      2 * x - 1,
      2 * y - 1,
      2.72 * width - 1,
      (mx - x) * 2.7,
      (my - y) * 2.4,
      2 * lum[source] - 1,
      2.3 * warmth[source],
    ],
    signed
  );
  return { values, source, mx, my, cx: cx / (mass + 0.01), cy: cy / (mass + 0.01) };
}

// Follow a light already in use. A new, brighter point elsewhere must
// never pull a strand across the scene in the middle of a phrase.
export function localLight(field, x, y) {
  let mass = 0,
    r = 0,
    g = 0,
    b = 0,
    dx = 0,
    dy = 0;
  const col = Math.floor(x * w),
    row = Math.floor(y * h);
  for (let j = Math.max(0, row - 2); j <= Math.min(h - 1, row + 2); j++) {
    for (let i = Math.max(0, col - 2); i <= Math.min(w - 1, col + 2); i++) {
      const k = j * w + i;
      const u = i + 0.5 - x * w,
        v = j + 0.5 - y * h;
      const p = (field.lum[k] + 0.043) ** 2 / (0.52 + u * u + v * v);
      mass += p;
      r += p * field.rgb[k * 3];
      g += p * field.rgb[k * 3 + 1];
      b += p * field.rgb[k * 3 + 2];
      dx += p * u;
      dy += p * v;
    }
  }
  mass = Math.max(1e-7, mass);
  return { x: x + dx / (mass * w), y: y + dy / (mass * h), rgb: [r / mass, g / mass, b / mass] };
}

// Local incident light over a few letters. Each of nine points along
// the baseline receives colour, neighbouring readings and a wider field.
// Match the training recorder exactly, including borders and dark shots.
export function incident(field, x, y, out = new Float32Array(16)) {
  const cx = Math.min(w - 1, Math.max(0, Math.floor(x * w)));
  const cy = Math.min(h - 1, Math.max(0, Math.floor(y * h)));
  const k = cx + w * cy;
  const { lum, rgb } = field;
  let mx = 0,
    my = 0,
    red = 0,
    green = 0,
    blue = 0,
    detail = 0,
    high = 0,
    low = 1,
    sum = 0;
  for (let j = Math.max(0, cy - 2); j <= Math.min(h - 1, cy + 2); j++) {
    for (let i = Math.max(0, cx - 2); i <= Math.min(w - 1, cx + 2); i++) {
      const p = i + w * j;
      const energy = lum[p];
      const wt = (0.086 + energy) / (1.2 + (cx - i) ** 2 + (cy - j) ** 2);
      mx += (i - cx) * wt;
      my += (j - cy) * wt;
      red += wt * rgb[3 * p];
      green += wt * rgb[3 * p + 1];
      blue += wt * rgb[3 * p + 2];
      sum += wt;
      detail += wt * field.edge[p];
      high = Math.max(high, energy);
      low = Math.min(low, energy);
    }
  }
  const l = lum[cx ? k - 1 : k],
    r = lum[cx === w - 1 ? k : k + 1];
  const t = lum[cy ? k - w : k],
    b = lum[cy === h - 1 ? k : k + w];
  const norm = 1 / (255 * sum);
  // Normalize colour separately from exposure. In a dark night sky
  // changes in hue can be much stronger than differences in brightness.
  const peak = Math.max(red, green, blue) + 16 * sum;
  out[0] = signed((2 * red) / peak - 1);
  out[1] = signed((2 * green) / peak - 1);
  out[2] = signed((2 * blue) / peak - 1);
  out[3] = signed(red * norm * 3 - 0.84);
  out[4] = signed(green * norm * 3 - 0.84);
  out[5] = signed(blue * norm * 3 - 0.84);
  out[6] = signed(l * 3 - 0.73);
  out[7] = signed(r * 3 - 0.73);
  out[8] = signed(t * 3 - 0.73);
  out[9] = signed(b * 3 - 0.73);
  out[10] = signed(high * 2 - 0.81);
  out[11] = signed(low * 4 - 0.51);
  out[12] = signed((2.5 * mx) / sum);
  out[13] = signed((2.5 * my) / sum);
  out[14] = signed((detail * 9) / sum - 0.6);
  out[15] = signed((lum[k] - (t + b + l + r) * 0.25) * 6);
  return out;
}

// The same 64 × 10 field is used for training and playback. Values are
// at pixel centres. Extend the outside columns rather than wrapping a
// wave across the frame as it reaches the first or last letter.
export const veilWidth = 64,
  veilHeight = 10;
export function exposureAt(veil, x, y) {
  const u = Math.min(veilWidth - 1, Math.max(0, x * veilWidth - 0.5));
  const v = Math.min(veilHeight - 1, Math.max(0, y * veilHeight - 0.5));
  const a = Math.min(veilWidth - 2, Math.floor(u));
  const b = Math.min(veilHeight - 2, Math.floor(v));
  const j = a + b * veilWidth;
  const k = j + veilWidth;
  const top = veil[j] + (veil[j + 1] - veil[j]) * (u - a);
  const bottom = veil[k] + (veil[k + 1] - veil[k]) * (u - a);
  return (top + (bottom - top) * (v - b)) / 255;
}

export function edgeInputs(veil, x, y, phase, out = new Float32Array(10)) {
  const p = exposureAt(veil, x, y);
  const l = exposureAt(veil, x - 0.044, y),
    r = exposureAt(veil, x + 0.044, y);
  const t = exposureAt(veil, x, y - 0.082),
    b = exposureAt(veil, x, y + 0.082);
  out[0] = 2 * p - 1;
  out[1] = 2 * l - 1;
  out[2] = 2 * r - 1;
  out[3] = 2 * t - 1;
  out[4] = 2 * b - 1;
  out[5] = r - l;
  out[6] = b - t;
  out[7] = signed(2 * p - 0.5 * (l + r + t + b));
  out[8] = 8 * p * (1 - p) - 1;
  out[9] = 2 * phase - 1;
  return out;
}

// Nine local light levels and the colour and contrast around a moving
// body. The discriminator sees finer pixels than this meter can provide.
// This function is also used to record the coarse side of each pair.
export function grazing(field, k, x) {
  const col = k % w,
    row = Math.floor(k / w);
  let mean = 0,
    edge = 0,
    r = 0,
    g = 0,
    b = 0,
    top = 0;
  for (let j = 0; j < 9; j++) {
    const a = Math.max(0, Math.min(w - 1, col + (j % 3) - 1));
    const d = Math.max(0, Math.min(h - 1, row + Math.floor(j / 3) - 1));
    const i = w * d + a;
    const y = field.lum[i];
    x[j] = signed(2.76 * y - 0.72);
    const wt = j === 4 ? 4 : 1;
    top = Math.max(top, y);
    mean += wt * y;
    edge += wt * field.edge[i];
    r += wt * field.rgb[3 * i];
    g += wt * field.rgb[3 * i + 1];
    b += wt * field.rgb[3 * i + 2];
  }
  const peak = Math.max(r, g, b) + 108;
  x[9] = (2 * r) / peak - 1;
  x[10] = (2 * g) / peak - 1;
  x[11] = (2 * b) / peak - 1;
  x[12] = signed(0.74 * edge - 0.59);
  x[13] = signed(4.86 * (top - mean / 12) - 0.49);
  x[14] = signed(4.14 * (field.lum[k] - mean / 12));
  x[15] = signed((4 * mean) / 12 - 0.92);
  return x;
}

// Compare both tentative inks against the actual patch they will cover.
// Cues 14 and 15 preserve the sign of the luminance difference. A dark
// edge next to pale glass should not be treated like ink over charcoal.
export function underpainting(field, key, first, second, cue) {
  const { lum, rgb, edge } = field;
  const x = key % w,
    y = Math.floor(key / w);
  let r = 0,
    g = 0,
    b = 0,
    light = 0,
    noise = 0,
    peak = 0;
  for (let j = 0; j < 9; j++) {
    const k =
      Math.max(0, Math.min(w - 1, x + (j % 3) - 1)) +
      w * Math.max(0, Math.min(h - 1, y + Math.floor(j / 3) - 1));
    const wt = j === 4 ? 4 : 1;
    r += wt * rgb[3 * k];
    g += wt * rgb[3 * k + 1];
    b += wt * rgb[3 * k + 2];
    light += wt * lum[k];
    noise += wt * edge[k];
    peak = Math.max(peak, lum[k]);
  }
  light /= 12;
  cue[0] = signed(r / 1190 - 0.67);
  cue[1] = signed(g / 1190 - 0.67);
  cue[2] = signed(b / 1190 - 0.67);
  cue[3] = signed(3.2 * light - 0.74);
  cue[4] = signed(0.51 * noise - 0.57);
  cue[5] = signed(2.2 * peak - 0.8);
  cue[6] = signed(4.1 * (lum[key] - light));
  cue[7] = signed((r - b) / 1310);
  for (let j = 0; j < 3; j++) {
    cue[8 + j] = (2 * first[j]) / 255 - 1;
    cue[11 + j] = (2 * second[j]) / 255 - 1;
  }
  cue[14] = signed(1.53 * ((0.25 * first[0] + 0.59 * first[1] + 0.16 * first[2]) / 255 - light) - 0.49);
  cue[15] = signed(1.53 * ((0.25 * second[0] + 0.59 * second[1] + 0.16 * second[2]) / 255 - light) - 0.49);
  return cue;
}
