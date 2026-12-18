import { typeset, symbol, edition, prepareSymbol } from './press.js';

const { sin, cos, PI } = Math;
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const icons = new Map();

// Accumulate light from the actual generator output. The low key wash
// underneath is a second, wider point spread function, never a text layer.
function* expose(dots, width, height, rad, scale = 2) {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = Math.max(1, Math.ceil(width * scale)));
  const h = (canvas.height = Math.max(1, Math.ceil(height * scale)));
  const c = canvas.getContext('2d');
  const image = c.createImageData(w, h);
  const density = new Float32Array(w * h);
  const radius = rad * 2.45 * scale;
  const inverse = 1 / (radius * radius);
  // One compact radial kernel per light. Accumulation in linear memory
  // avoids thousands of gradient changes on the first frame of a track.
  for (let i = 0; i < dots.length; i += 2) {
    if (i && (i & 2047) === 0) yield;
    const x = dots[i] * scale - 0.5,
      y = dots[i + 1] * scale - 0.5;
    const top = Math.max(0, Math.ceil(y - radius)),
      bot = Math.min(h - 1, Math.floor(y + radius));
    const l = Math.max(0, Math.ceil(x - radius)),
      r = Math.min(w - 1, Math.floor(x + radius));
    for (let j = top; j <= bot; j++) {
      const a = 1 - (j - y) * (j - y) * inverse;
      for (let k = l; k <= r; k++) {
        const b = a - (k - x) * (k - x) * inverse;
        if (b > 0) density[j * w + k] += b * b * b;
      }
    }
  }
  yield;
  const pixels = image.data;
  for (let i = 0; i < density.length; i++) pixels[4 * i + 3] = density[i] * 214;
  c.putImageData(image, 0, 0);
  const shade = document.createElement('canvas');
  shade.width = w;
  shade.height = h;
  const p = shade.getContext('2d');
  p.shadowColor = '#03041a';
  p.shadowBlur = Math.min(13, height * 0.045 * scale);
  p.shadowOffsetY = 1.25 * scale;
  p.drawImage(canvas, 0, 0);
  p.shadowBlur = 3;
  p.drawImage(canvas, 0, 0);
  return { shade, canvas };
}

// The particle density and its shadow survive palette changes. Only
// the color of the light needs a new coat when the scene changes.
function illuminate({ canvas, shade }, tint, bright) {
  const plate = document.createElement('canvas');
  const w = (plate.width = canvas.width),
    h = (plate.height = canvas.height);
  const c = plate.getContext('2d');
  c.drawImage(canvas, 0, 0);
  c.globalCompositeOperation = 'source-in';
  const ink = c.createLinearGradient(0, 0, 0, h);
  ink.addColorStop(0, tint);
  ink.addColorStop(0.5, bright);
  ink.addColorStop(1, tint);
  c.fillStyle = ink;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-over';
  c.drawImage(shade, 0, 0);
  return plate;
}

// Limit the size of each bitmap on small screens, 4K TVs and very long
// track names. The pages share one baseline and a continuous scroll clock.
function* compose(text, roman, em, box, min) {
  const { spans, width } = typeset(text, roman);
  const fs = Math.max(min, Math.min(em, box / width));
  const full = fs * width;
  const pad = fs * 0.2;
  const particles = [];
  const pages = [],
    runs = [];
  let starter = 0;
  const chunk = 620;
  let dst = [];
  function* finish(end) {
    if (!dst.length) return;
    const w = end - starter + pad * 2,
      h = fs * 1.55;
    const mask = yield* expose(dst, w, h, Math.max(0.59, fs * (roman ? 0.0153 : 0.0126)));
    pages.push({ mask, x: starter - pad, w, h });
    yield;
    dst = [];
  }
  for (const { mark, left } of spans) {
    const { xy, dims } = mark;
    const [, x, y, w, h] = dims;
    if (left * fs - starter > chunk) {
      yield* finish(left * fs);
      starter = left * fs;
    }
    runs.push({ page: pages.length, x: left * fs, first: particles.length });
    const limit = mark.shaped
      ? xy.length
      : Math.min(xy.length, 2 * Math.ceil(315 + fs * fs * Math.sqrt(w * h) * (roman ? 1.35 : 1.02)));
    for (let i = 0; i < limit; i += 2) {
      const dx = fs * (left + x + w * xy[i]),
        dy = fs * (y + h * xy[i + 1]);
      dst.push(dx - starter + pad, dy + fs * 1.05);
      if (i % 12 === 0) particles.push(dx, dy + fs * 0.35);
    }
  }
  yield* finish(full);
  for (let j = 0; j < runs.length; j++) {
    const run = runs[j],
      next = runs[j + 1];
    const page = pages[run.page];
    if (runs[j - 1]?.page !== run.page) run.x = page?.x ?? run.x;
    run.right = next?.page === run.page ? next.x : (page?.x ?? 0) + (page?.w ?? 0);
    run.end = next?.first ?? particles.length;
  }
  return { fs, full, pages, runs, particles: new Float32Array(particles) };
}

// Use one clock for both typefaces, even when their line lengths differ.
// Otherwise a long-playing title can jump ahead by a complete scroll cycle
// as the new face arrives. Move the ink left to uncover the end.
function pan(dist, t, travel = dist) {
  if (dist <= 0) return 0;
  const seconds = travel / 39 + 1.4;
  const edge = seconds + 2.6;
  const u = Math.abs((t % (2 * edge)) - edge);
  const k = clamp(1 - (u - 1.3) / seconds);
  const shoulder = Math.min(0.28, 0.7 / seconds);
  const p =
    k < shoulder
      ? (k * k) / (2 * shoulder)
      : k > 1 - shoulder
        ? 1 - (1 - k) ** 2 / (2 * shoulder) - shoulder
        : k - 0.5 * shoulder;
  return (-dist * p) / (1 - shoulder);
}

export function lettering() {
  const cache = new Map();
  let generation = edition();
  // A first visit to a typeface can span several draws. Cache the
  // in-flight exposure as well as the finished line and its colors.
  function prepare(text, roman, em, box, min, deadline = Infinity) {
    if (generation !== edition()) {
      cache.clear();
      generation = edition();
    }
    const key = JSON.stringify([text, roman, em, box, min]);
    if (!cache.has(key)) {
      if (cache.size >= 10) cache.delete(cache.keys().next().value);
      cache.set(key, { pending: compose(text, roman, em, box, min), palette: new Map() });
    }
    const entry = cache.get(key);
    while (entry.pending) {
      const part = entry.pending.next();
      if (part.done) {
        entry.line = part.value;
        delete entry.pending;
      } else if (deadline !== Infinity && performance.now() >= deadline) return null;
    }
    return entry;
  }
  function paint(text, roman, em, box, tint, min = em * 0.62, bright = '#fffef9') {
    const { line, palette } = prepare(text, roman, em, box, min);
    const light = tint + bright;
    if (!palette.has(light)) {
      if (palette.size >= 2) palette.delete(palette.keys().next().value);
      const pages = line.pages.map(({ mask, x, w, h }) => ({ img: illuminate(mask, tint, bright), x, w, h }));
      palette.set(light, { ...line, pages });
    }
    return palette.get(light);
  }
  paint.prepare = (...args) => prepare(...args)?.line;
  return paint;
}
let warming = false;
// In the TV launcher, spend small idle periods on the six common marks.
// No title, queue or recording data is needed, even before the first play.
export function warmPlayer() {
  if (warming) return;
  warming = true;
  const pending = ['pause', 'affection', 'bin', 'play', 'saved', 'brush'];
  function schedule() {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 480 });
    else setTimeout(warm, 24);
  }
  function warm() {
    const name = pending[0];
    if (prepareSymbol(name, 2.8)) {
      if (name !== 'brush') icon(name);
      pending.shift();
    }
    if (pending.length) schedule();
  }
  schedule();
}

export function icon(name) {
  if (icons.has(name)) return icons.get(name);
  const xy = symbol(name);
  const points = [];
  const w = name === 'play' ? 37 : name === 'pause' ? 36 : name === 'bin' ? 34 : 41;
  const h = name === 'play' ? 43 : name === 'pause' ? 40 : name === 'bin' ? 39 : 36;
  const cx = name === 'play' ? 29 : 32;
  for (let i = 0; i < xy.length; i += 2) points.push(cx + (xy[i] - 0.5) * w, 32 + (xy[i + 1] - 0.5) * h);
  const saved = name === 'saved';
  const work = expose(points, 64, 64, 0.79, 2.5);
  let part = work.next();
  while (!part.done) part = work.next();
  const img = illuminate(part.value, saved ? '#ff3474' : '#c4e6ff', saved ? '#ff98bb' : '#ffffff');
  const result = { img, points };
  icons.set(name, result);
  return result;
}

// The arrival moves individual generated points. Once settled, the same
// cloud emits a much smaller fringe and the name remains easy to read.
export function write(c, line, x, y, width, age, alpha, options = {}) {
  if (alpha < 0.002) return;
  const { fs, full, pages, particles } = line;
  const { reduce, center, ink = '#d1f6ff', flow, style = 0, t = age, flash = 0, depart = false } = options;
  const dx =
    full > width
      ? reduce
        ? 0
        : pan(full - width, options.scrollAge ?? age, options.travel)
      : center
        ? (width - full) / 2
        : 0;
  const left = x + dx;
  const progress = reduce ? 1 : smooth(age / 1.38);
  const strength = depart ? 1 - progress : progress;
  const advance = strength;
  const length = Math.min(full, width);
  c.save();
  if (full > width) {
    c.beginPath();
    c.rect(x - 3, y - fs * 2.85, width + 6, fs * 5.8);
    c.clip();
  }
  if (strength > 0.001) {
    for (const { img, x: off, w, h } of pages) {
      const px = left + off;
      if (px > x + width + fs || px + w < x - fs) continue;
      if (strength >= 0.999) {
        c.globalAlpha = alpha;
        c.drawImage(img, px, y - fs * 0.7, w, h);
      } else {
        // A short soft edge follows the travelling lights through the
        // actual strokes, with overlap to retain their fine detail.
        const n = Math.ceil(w / 5);
        for (let i = 0; i < n; i++) {
          const start = Math.round((img.width * i) / n),
            end = Math.round((img.width * (i + 1)) / n);
          const xx = px + (start * w) / img.width;
          const r = clamp((xx - x) / length);
          const opacity = smooth(advance * 2.3 - r - 0.32);
          if (opacity <= 0) continue;
          c.globalAlpha = alpha * opacity;
          c.drawImage(
            img,
            start,
            0,
            end - start,
            img.height,
            xx,
            y - fs * 0.7,
            ((end - start) * w) / img.width + 0.13,
            h
          );
        }
      }
    }
  }
  if (flow && !reduce) {
    const fly = strength < 0.999;
    c.fillStyle = ink;
    const budget = fly ? 1800 : 195;
    const count = particles.length >> 1;
    const skip = Math.max(1, Math.ceil(count / budget));
    for (let j = 0; j < count; j += skip) {
      const px = particles[2 * j] + dx;
      if (px < -2 || px > width + 2) continue;
      const k = clamp(px / length);
      const i = Math.round(8 * k) * 8;
      const seed = (j * 0.61803398875) % 1;
      const p = (j * 0.41421356237) % 1;
      const q = fly ? clamp(advance * 1.95 - 0.57 * k - 0.35 * p - 0.12 * flow[i + 4]) : 1;
      const a = 1 - smooth(q);
      const curl = flow[i + 2],
        reach = flow[i],
        lift = flow[i + 1];
      const spin = 6.283 * seed + 0.66 * t + 2.4 * curl;
      const drift = fly ? 0 : smooth((sin(t * 1.62 + 37 * p + 4 * k) - 0.76) * 4.17);
      const size = fs * (0.018 + 0.009 * seed + 0.008 * flash + 0.006 * flow[i + 6]);
      const dx0 = sin(spin) * (0.6 + drift * 3);
      let u = x + px + dx0,
        v = y + particles[2 * j + 1] + cos(spin) * (0.62 + drift * 4.4);
      if (fly) {
        const arc = Math.sin(q * PI);
        u +=
          fs *
          (a * (1.45 + 2.4 * reach + (2.7 + flow[i + 3]) * (seed - 0.5)) +
            0.95 * arc * sin(spin + q * PI + style));
        v -=
          fs * (a * (1.24 + 1.3 * lift + 1.25 * p) + arc * (0.18 + 0.48 * curl + 0.57 * cos(spin + style)));
        c.globalAlpha = alpha * (0.15 + 0.84 * sin(PI * 0.94 * q)) * smooth((advance - 0.088 * k) * 7);
      } else {
        v -= fs * drift * (0.09 + 0.12 * seed + 0.064 * flow[i + 7]);
        c.globalAlpha = alpha * (0.16 + 0.6 * drift) * (0.48 + 0.42 * seed + 0.2 * flash);
      }
      c.fillRect(u - 0.5 * size, v - 0.5 * size, size, size);
      if (j % 23 === 0 && c.globalAlpha > 0.38) {
        c.fillRect(u - size * 1.7, v - 0.32, size * 3.4, 0.64);
        c.fillRect(u - 0.32, v - size * 1.7, 0.64, size * 3.4);
      }
    }
  }
  c.restore();
}

// Keep the title readable through a crossing. Match the same character
// (or joined script) in each face. Only the glyphs on the passing front
// change ink. A small cloud lifts out of their actual learned positions
// and lands on the next set. Both ends use the untouched generator output.
export function handoff(
  c,
  from,
  to,
  x,
  y,
  width,
  age,
  phase,
  flow,
  reveal,
  flash,
  ink,
  travel = Math.max(from.full, to.full) - width
) {
  if (!from.runs.length || from.runs.length !== to.runs.length) return false;
  const span = smooth(phase);
  const lerp = (a, b) => a + (b - a) * span;
  const full = lerp(from.full, to.full),
    em = lerp(from.fs, to.fs);
  const origin = x + (full > width ? pan(full - width, age, travel) : 0);
  const length = Math.min(width, full);
  c.save();
  if (full > width) {
    c.beginPath();
    c.rect(x - 3, y - em * 2, width + 6, em * 3.6);
    c.clip();
  }
  function portion(line, run, at, end, alpha) {
    if (alpha <= 0.001) return;
    const page = line.pages[run.page];
    if (!page || run.right <= run.x) return;
    const ratio = page.img.width / page.w;
    const top = y - line.fs * 0.7;
    c.globalAlpha = alpha;
    c.drawImage(
      page.img,
      (run.x - page.x) * ratio,
      0,
      (run.right - run.x) * ratio,
      page.img.height,
      at,
      top,
      end - at + 0.11,
      page.h
    );
  }
  for (let j = 0; j < from.runs.length; j++) {
    const a = from.runs[j],
      b = to.runs[j];
    const at = origin + lerp(a.x, b.x),
      end = origin + lerp(a.right, b.right);
    if (end < x - em || at > x + width + em || end <= at) continue;
    const k = clamp(((at + end) * 0.5 - x) / length);
    const col = Math.round(8 * k) * 8;
    const front = 0.77 * phase + 0.23 * reveal(k * length);
    const u = smooth((front - 0.109 - 0.57 * k - 0.058 * flow[col + 4]) / 0.211);
    const amount = smooth((u - 0.31) / 0.38);
    portion(from, a, at, end, 1 - amount);
    portion(to, b, at, end, amount);
    if (u < 0.001 || u > 0.999 || a.end === a.first || b.end === b.first) continue;
    const curl = flow[col + 2],
      rise = flow[col + 1],
      reach = flow[col];
    const count = Math.min(90, Math.ceil((end - at) * 1.25));
    for (let i = 0; i < count; i++) {
      const seed = (i * 0.618034 + 0.382 * j) % 1;
      const v = smooth(u * 1.45 - 0.45 * seed);
      const arc = sin(v * PI);
      if (arc < 0.003) continue;
      const ia = a.first + 2 * Math.floor(seed * (a.end - a.first) * 0.5);
      const ib = b.first + 2 * Math.floor(seed * (b.end - b.first) * 0.5);
      const p = (from.particles[ia] - a.x) / Math.max(1, a.right - a.x);
      const q = (to.particles[ib] - b.x) / Math.max(1, b.right - b.x);
      const path = seed * PI * 2 + v * 3 + curl * 2;
      const px = at + (end - at) * (p + (q - p) * v) + em * arc * (0.51 * reach + 0.32 * cos(path));
      const py =
        y +
        (1 - v) * from.particles[ia + 1] +
        v * to.particles[ib + 1] -
        em * arc * (0.51 + 0.51 * seed + 0.32 * rise + 0.24 * sin(path));
      const size = em * (0.023 + 0.009 * seed + 0.008 * flash);
      c.fillStyle = i % 4 ? ink : '#fff';
      c.globalAlpha = arc * (0.53 + 0.42 * seed);
      c.fillRect(px - size * 0.5, py - size * 0.5, size, size);
    }
  }
  c.restore();
  return true;
}
