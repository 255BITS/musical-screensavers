import { gradual } from './gradual.js';
import { ParticleGAN } from './network.js';
import { stamps } from './stamps.js';

const letters = new Map();
const symbols = new Map();
const size = 21264;
const record = size + 24;
let generation = 0;

// PGF1 uses bit 7 to select the second face. A separate namespace for
// new titles keeps e.g. U+00E9 distinct from the older sans letter i.
const tag = 0x10000;
const extras = '‘’“”–—…‚„‹›•™№ŒœŠšŽžŸŁłČčĞğİıŞşŘřẞ';
const extended = new Set([
  ...Array.from({ length: 95 }, (_, i) => 161 + i),
  ...Array.from(extras, (c) => c.codePointAt(0)),
]);
extended.delete(173);
function lookup(c, roman) {
  if (c.length !== 1) return;
  const code = c.charCodeAt(0);
  if (code <= 126) return letters.get(code + (roman ? 0 : 128));
  if (roman && extended.has(code)) return letters.get(tag + code);
}
export function decode(value) {
  if (typeof value !== 'string') return value;
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(value);
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Never send the title or the recording id to the visualizer frame. This
// archive is installed by the trusted player and addressed by code point.
export function installAlphabet(source) {
  const data = decode(source);
  if (!(data instanceof Uint8Array) || data.byteLength < 8 || data.byteOffset % 4)
    throw Error('Invalid alphabet');
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = view.getUint32(4, true);
  const version = view.getUint32(0);
  const full = version === 0x50474632;
  const total = full ? 188 + extended.size : 188;
  if ((!full && version !== 0x50474631) || count !== total || data.length !== 8 + total * record)
    throw Error('Invalid PGF1/PGF2 length');
  const loaded = new Map();
  for (let i = 0; i < count; i++) {
    const start = 8 + i * record;
    const key = view.getUint32(start, true);
    const dims = new Float32Array(data.buffer, data.byteOffset + start + 4, 5);
    const raw = data.subarray(start + 24, start + record);
    const allowed = key <= 254 ? (key & 127) >= 33 && (key & 127) <= 126 : full && extended.has(key - tag);
    if (
      loaded.has(key) ||
      !allowed ||
      view.getUint32(start + 24) !== 0x50474e31 ||
      view.getUint16(start + 28, true) !== 32 ||
      view.getUint16(start + 30, true) !== 2048 ||
      !new Float32Array(raw.buffer, raw.byteOffset + 8, (size - 8) / 4).every(Number.isFinite) ||
      !dims.every((n) => Number.isFinite(n) && Math.abs(n) < 2) ||
      dims[0] <= 0 ||
      dims[3] <= 0 ||
      dims[4] <= 0
    )
      throw Error('Invalid PGF1/PGF2 character');
    loaded.set(key, { dims, raw });
  }
  letters.clear();
  for (const [code, entry] of loaded) letters.set(code, entry);
  generation++;
}

export const edition = () => generation;

// Each table retains all the generator outputs. Evaluate a fixed
// permutation of the learned prior so a small drawing can use a prefix.
// Cold marks can yield between batches instead of blocking a crossing.
function evaluate(mark, end = Infinity) {
  if (mark.xy) return true;
  const job = (mark.job ??= { net: new ParticleGAN(mark.raw), p: new Float32Array(4096), i: 0 });
  const { net, p } = job;
  while (job.i < net.count) {
    const stop = job.i + 64;
    for (; job.i < stop; job.i++) {
      const j = (job.i * 1301) % net.count;
      const k = job.i * 2;
      net.run(net.prior, j * 2, p, k);
      p[k] = 0.5 + p[k] / 1.7;
      p[k + 1] = 0.5 + p[k + 1] / 1.7;
    }
    if (job.i < net.count && end !== Infinity && performance.now() >= end) return false;
  }
  mark.xy = p;
  delete mark.job;
  return true;
}

export function prepareType(text, roman, ms = 4) {
  const end = performance.now() + ms;
  for (const c of String(text).normalize()) {
    const mark = lookup(c, roman);
    if (mark && !evaluate(mark, end)) return false;
  }
  return true;
}
export function prepareSymbol(name, ms) {
  if (!Object.hasOwn(stamps, name)) throw Error('Unknown mark');
  if (!symbols.has(name)) symbols.set(name, { raw: decode(stamps[name]) });
  return evaluate(symbols.get(name), ms == null ? Infinity : performance.now() + ms);
}
export function symbol(name) {
  prepareSymbol(name);
  return symbols.get(name).xy;
}
export function letter(c, roman) {
  const record = lookup(c, roman);
  if (!record) return null;
  evaluate(record);
  return record;
}

// For scripts that need shaping, the browser supplies ink spans on a
// scratch surface. The brush network lays down every visible point in
// those spans. No pixels from the shaping pass are copied to the artwork.
export const brushSpans = gradual(function* (alpha, w, h, spacing, visit, seed = 0) {
  const ink = symbol('brush');
  let k = seed & 2047;
  for (let y = 0; y < h; y += spacing) {
    if (y % 64 === 63) yield;
    const row = Math.min(h - 1, y + (spacing >> 1)) * w;
    for (let x = 0; x < w; ) {
      if (alpha[4 * (row + x) + 3] < 64) {
        x++;
        continue;
      }
      const start = x++;
      while (x < w && alpha[4 * (row + x) + 3] >= 64) x++;
      const count = Math.max(2, Math.ceil((1.35 * (x - start)) / spacing));
      for (let i = 0; i < count; i++) {
        visit(start + (x - start) * ink[k * 2], y + spacing * ink[k * 2 + 1]);
        k = (k + 1) & 2047;
      }
    }
  }
});

const fontFor = (roman) => '600 72px ' + (roman ? '"Noto Serif Display",serif' : 'sans-serif');
function shape(run, roman) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true });
  const font = fontFor(roman);
  g.font = font;
  const width = Math.ceil(g.measureText(run).width);
  c.width = Math.min(8192, Math.max(24, width + 28));
  c.height = 120;
  g.font = font;
  g.direction = /^[\s\d]*[\u0590-\u08ff]/u.test(run) ? 'rtl' : 'ltr';
  g.textAlign = 'left';
  g.fillText(run, 14, 84, c.width - 28);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const points = [];
  brushSpans(data, c.width, c.height, 1, (x, y) => points.push((x - 14) / 72, (y - 84) / 72));
  return {
    xy: new Float32Array(points),
    dims: [Math.min(width, c.width - 28) / 72, 0, 0, 1, 1],
    shaped: true,
  };
}

// Keep joining scripts and combining marks together. For a mixed title
// a run with shaping is kept intact, even when it contains a Latin word.
export function typeset(text, roman, titleBook) {
  const words = String(text).normalize().replace(/\s+/gu, ' ').trim();
  const spans = [];
  let left = 0;
  const rtl = /[\u0590-\u08ff]/u.test(words);
  for (const part of rtl ? [words] : words.split(' ')) {
    // A curly quote or an accent in a title must not replace all of the
    // surrounding letters with a local font. Split only Latin text into
    // graphemes. Keep joined scripts, combining marks and emoji together.
    const latin = titleBook && /^[\p{Script=Latin}\p{P}\p{N}\p{M}\p{S}]+$/u.test(part);
    const direct = titleBook !== false && letters.size > 0 && Array.from(part).every((c) => lookup(c, roman));
    const units = direct ? Array.from(part) : latin ? clusters(part) : [part];
    const run = units.map((unit) => (titleBook !== false && letter(unit, roman)) || shape(unit, roman));
    for (const mark of run) {
      spans.push({ mark, left });
      left += mark.dims[0] + (roman ? 0.014 : 0.018);
    }
    left += roman ? 0.238 : 0.234;
  }
  return { spans, width: Math.max(0.1, left - 0.252) };
}

// Typeset a pre-shaped inscription on a transparent surface. The source
// supplies ink spans and pigments only. Replace it with a fresh exposure
// of the brush generator, including the hairlines of the holiday script.
// Called once per dial, year or greeting, never as part of a draw loop.
export const printInscription = gradual(function* (c, top = 0, bottom = c.canvas.height) {
  const w = c.canvas.width,
    h = bottom - top;
  const ink = c.getImageData(0, top, w, h).data;
  yield;
  const out = c.createImageData(w, h),
    light = out.data;
  yield* brushSpans.steps(ink, w, h, 1, (x, y) => {
    const l = Math.floor(x),
      t = Math.floor(y);
    if (l < 0 || l >= w || t < 0 || t >= h) return;
    const source = 4 * (l + t * w);
    // Deposit a soft core over the neighbouring pixels. The small stroke
    // widths on the VU scale need a subpixel centre to stay legible.
    const i = Math.floor(x - 0.5),
      j = Math.floor(y - 0.5);
    const u = x - 0.5 - i,
      v = y - 0.5 - j;
    for (let b = 0; b <= 1; b++) {
      if (j + b < 0 || j + b >= h) continue;
      for (let a = 0; a <= 1; a++) {
        if (i + a < 0 || i + a >= w) continue;
        const k = 4 * ((j + b) * w + i + a);
        const amount = (b ? v : 1 - v) * (a ? u : 1 - u);
        if (amount <= 0.008 || light[k + 3] === 255) continue;
        light[k] = ink[source];
        light[k + 1] = ink[source + 1];
        light[k + 2] = ink[source + 2];
        light[k + 3] += 510 * amount;
      }
    }
  });
  c.putImageData(out, 0, top);
});

// Alerts have to be understandable before someone confirms. Fit whole
// words to the measured line width. For unusually long names, keep the
// beginning and ending in sight at once, even with reduced motion.
export function wrapLines(value, width, rows, roman = false, book) {
  const text = String(value).normalize().replace(/\s+/gu, ' ').trim();
  const shaped = new Map();
  const length = (part) => {
    let sum = 0;
    for (const ch of part) {
      if (ch === ' ') {
        sum += roman ? 0.238 : 0.234;
        continue;
      }
      const mark = book !== false && lookup(ch, roman);
      if (mark) {
        sum += mark.dims[0] + (roman ? 0.014 : 0.018);
        continue;
      }
      if (!shaped.has(ch)) {
        const c = (measure ??= document.createElement('canvas').getContext('2d'));
        c.font = fontFor(roman);
        shaped.set(ch, c.measureText(ch).width / 72);
      }
      sum += shaped.get(ch);
    }
    return sum;
  };
  if (length(text) <= width) return [text];
  const lines = [];
  let current = '';
  for (const part of text.split(' ')) {
    if (current && length(current + ' ' + part) > width) {
      lines.push(current);
      current = '';
    }
    if (length(part) <= width) {
      current += (current ? ' ' : '') + part;
      continue;
    }
    for (const unit of clusters(part)) {
      if (current && length(current + unit) > width) {
        lines.push(current);
        current = '';
      }
      current += unit;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= rows) return lines;
  const first = lines.slice(0, rows - 1);
  let tail = '';
  for (const ch of clusters(lines.slice(rows - 1).join(' ')).reverse()) {
    if (length('... ' + ch + tail) > width) break;
    tail = ch + tail;
  }
  return [...first, '... ' + tail.trimStart()];
}
let measure;
function clusters(value) {
  return Intl.Segmenter
    ? Array.from(new Intl.Segmenter().segment(value), (s) => s.segment)
    : Array.from(value);
}
