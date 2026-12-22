import { deckSize } from './transport/setting.js';
import { printInscription, symbol } from './transport/press.js';
import lettering from './lettering.json' with { type: 'json' };
import { finish, gradual, spend } from './gradual.js';
import { clamp, random, smooth, TAU } from './random.js';

// Work with local calendar fields, then count whole dates independently
// of the clock change on a 23- or 25-hour day.
export function christmas(date = new Date()) {
  const y = date.getFullYear(),
    month = date.getMonth(),
    day = date.getDate();
  const next = y + Number(month === 11 && day > 25);
  const days = (Date.UTC(next, 11, 25) - Date.UTC(y, month, day)) / 86400000;
  return {
    heading: days === 0 ? 'Merry' : days + (days === 1 ? ' day until' : ' days until'),
    script: 'Christmas',
  };
}

export function playerInset(mode) {
  return mode?.cue && innerWidth > 0 && innerHeight > 0 ? deckSize(innerWidth, innerHeight).inset : 0;
}

// In portrait the greeting lives between the subject and the transport.
// Give the card a little more sky by lifting the subject with the camera.
export function portraitCard(aspect, width, y, inset) {
  if (inset) width = Math.min(width, (0.53 - 0.39 * inset) / aspect);
  const height = width * aspect * 0.625;
  const baseline = inset ? Math.max(y, inset + 0.47 * height + 0.016) : y;
  const shiftY = 0.162 + Math.max(0, baseline - y) * 0.36;
  return { x: 0.5, y: baseline, width, height, shiftX: 0, shiftY };
}

export function framing(aspect, side = 1, inset = 0) {
  if (aspect < 1.21) {
    const width = Math.min(0.911, 0.532 / aspect);
    return portraitCard(aspect, width, 0.162, inset);
  }
  // Leave a clear band above the crest for the current song on a wide TV.
  const width = Math.min(0.478, (inset ? 0.88 : 1.087) / aspect);
  const split = Math.min(0.233, 0.525 / aspect);
  return {
    x: 0.5 + side * split,
    y: 0.504,
    width,
    height: width * aspect * 0.625,
    shiftX: side * split,
    shiftY: 0,
  };
}

// Independent reveal, hold and fade intervals. The reveal parameter also
// drives the front of the particle trail from the flake to the underline.
export function cue(q) {
  return {
    balance: smooth(0.084, 0.244, q) * (1 - smooth(0.638, 0.794, q)),
    reveal: clamp((q - 0.213) / 0.106, -1, 1.55),
    fade: 1 - smooth(0.542, 0.667, q),
  };
}

function text(g, words, kind, base, maxWidth, fontSize, gap) {
  const { em, letters } = lettering[kind];
  const chars = Array.from(words);
  g.save();
  const gradient = g.createLinearGradient(0, base - fontSize * 0.69, 0, base + fontSize * 0.023);
  for (const [p, c] of [
    [0, '#fff4d1'],
    [0.24, '#ffda98'],
    [0.49, '#fff0c0'],
    [0.85, '#ffcc78'],
    [1, '#fac77e'],
  ])
    gradient.addColorStop(p, c);
  g.fillStyle = gradient;
  if (chars.every((c) => letters[c])) {
    const track = gap * em;
    const length = chars.reduce((w, c) => w + letters[c][0] + track, -track);
    const scale = Math.min(fontSize / em, maxWidth / Math.max(1, length));
    g.translate(800 - (length * scale) / 2 - (kind === 'script' ? 18 : 0), base);
    g.scale(scale, -scale);
    g.strokeStyle = gradient;
    g.lineJoin = 'round';
    g.lineWidth = kind === 'display' ? 10 : 1.8;
    for (const c of chars) {
      const [width, path] = letters[c];
      if (path) {
        const glyph = new Path2D(path);
        g.stroke(glyph);
        g.fill(glyph);
      }
      g.translate(width + track, 0);
    }
  } else {
    g.font = (kind === 'script' ? 'italic ' : '') + fontSize + 'px serif';
    g.textAlign = 'center';
    g.fillText(words, 800, base, maxWidth);
  }
  g.restore();
}
function crystal(g) {
  g.save();
  g.translate(800, 169);
  g.lineCap = 'round';
  g.strokeStyle = '#ffe8b3';
  g.fillStyle = '#ffcf7b';
  g.lineWidth = 3.45;
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -107);
    for (const side of [-1, 1]) {
      for (const [h, r] of [
        [33, 22],
        [56, 24],
        [76, 15],
      ]) {
        g.moveTo(0, -h);
        g.lineTo(side * r, -h - 0.91 * r);
      }
      g.moveTo(0, 0);
      g.lineTo(side * 11, -23);
      g.lineTo(0, -43);
    }
    g.stroke();
    g.beginPath();
    g.arc(0, -107, 4.3, 0, TAU);
    g.fill();
    g.save();
    g.rotate(TAU / 12);
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(0, -42);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -34);
    g.lineTo(-5, -46);
    g.lineTo(0, -60);
    g.lineTo(5, -46);
    g.fill();
    g.restore();
  }
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    const rule = g.createLinearGradient(150, 0, 490, 0);
    rule.addColorStop(0, '#ffdb99');
    rule.addColorStop(1, '#ffdb9900');
    g.fillStyle = rule;
    g.fillRect(154, -1.1, 336, 2.2);
    g.beginPath();
    g.moveTo(143, 0);
    g.lineTo(153, -6);
    g.lineTo(166, 0);
    g.lineTo(153, 6);
    g.fill();
    g.restore();
  }
  g.restore();
}

// The crest is drawn separately, after the learned lettering is printed.
function emblem(g, points) {
  g.save();
  g.translate(800, 168);
  // Coordinates come directly from G at its learned prior, in Y-up space.
  g.fillStyle = '#ffdf99';
  for (let i = 0; i < points.length; i += 2) {
    const r = i % 8 ? 2.35 : 3.41;
    g.beginPath();
    g.arc(points[i] * 128, -points[i + 1] * 128, r, 0, TAU);
    g.fill();
  }
  const line = g.createLinearGradient(-387, 0, 387, 0);
  line.addColorStop(0, '#ffd48300');
  line.addColorStop(0.5, '#ffe19f');
  line.addColorStop(1, '#ffd48300');
  g.strokeStyle = line;
  g.lineWidth = 3;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(174 * side, 0);
    g.lineTo(387 * side, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(157 * side, 0);
    g.lineTo(174 * side, -9);
    g.lineTo(191 * side, 0);
    g.lineTo(174 * side, 9);
    g.fill();
  }
  g.restore();
}

export const card = gradual(function* (canvas, { heading, script }, crest) {
  canvas.width = 1600;
  canvas.height = 1000;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  text(g, heading.toUpperCase(), 'display', 462, 1290, 144, 0.08);
  yield;
  text(g, script, 'script', 750, 1433, 361, 0);
  yield;
  yield* printInscription.steps(g, 260, 923);
  yield;
  if (crest) emblem(g, crest);
  else crystal(g);
  const stroke = g.createLinearGradient(97, 0, 1503, 0);
  for (const [x, c] of [
    [0, '#ffbd6900'],
    [0.42, '#fff2c6'],
    [0.67, '#ffd077'],
    [1, '#ffbd6900'],
  ])
    stroke.addColorStop(x, c);
  g.strokeStyle = stroke;
  g.lineWidth = 2.91;
  g.beginPath();
  for (let k = 0; k <= 96; k++) {
    const u = k / 96;
    g.lineTo(97 + 1406 * u, 897 - 39 * (2 * u - 1) ** 2 - 7 * Math.sin(TAU * u));
  }
  g.stroke();
  return canvas;
});

export const destinations = gradual(function* (canvas, positions, rng) {
  const { width, height } = canvas;
  const mask = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  yield;
  const count = positions.length / 3;
  let ink = 0;
  for (let i = 3; i < mask.length; i += 4) ink += mask[i];
  yield;
  if (!ink) throw Error('The title has no strokes');
  // Stratified, alpha-weighted coverage also catches very fine strokes.
  const brush = symbol('brush');
  const offset = Math.floor(rng() * 2048);
  let sum = 0,
    cell = 0;
  for (let i = 0; i < count; i++) {
    const k = 2 * ((i + offset) & 2047);
    const rank = ((i + clamp(brush[k], 0.01, 0.99)) * ink) / count;
    while (sum <= rank && cell < mask.length / 4) {
      sum += mask[4 * cell + 3];
      cell++;
    }
    const p = cell - 1;
    positions[3 * i] = ((p % width) + 0.5) / width;
    positions[3 * i + 1] = 1 - (Math.floor(p / width) + 0.5) / height;
    positions[3 * i + 2] = clamp(brush[k + 1], 0, 1);
  }
  // Reuse the exact pixels behind the particles for the texture upload.
  return new Uint8Array(mask.buffer, mask.byteOffset, mask.byteLength);
});

// The renderer may stay open over midnight. Refresh the texture once on
// a change of text, never per frame. The clock source can also be a custom
// message function when another scene needs its own two-line greeting.
export function greeting(message = christmas, crest) {
  let canvas = document.createElement('canvas');
  let signature,
    spare,
    points,
    job,
    next = -Infinity;
  // Paint a card on the spare canvas and locate its particles there.
  function* prepare(words, size, seed) {
    spare ??= document.createElement('canvas');
    points ??= new Float32Array(size);
    yield* card.steps(spare, words, crest);
    yield;
    job.pixels = yield* destinations.steps(spare, points, random(seed));
  }
  // Take a few milliseconds of it. True once the card is complete.
  function ahead(words, key, size, seed) {
    if (job?.key !== key) {
      job = { key };
      job.work = prepare(words, size, seed);
    }
    return !!job.pixels || spend(job.work, 4);
  }
  // While a number is visible, prepare the next card between the frames.
  // Always check the actual words before swapping, since the TV can skip
  // seconds or wake on another date. New words that nobody can see yet are
  // `early`: they too take a few frames, and are finished once they show.
  function update(t, targets, seed, following, early = false) {
    const busy = job && !job.pixels;
    if (t < next && !busy) return false;
    if (t >= next) next = t + (crest ? 0 : 0.5);
    const words = message(new Date());
    const key = JSON.stringify(words);
    if (signature === key) {
      if (following) ahead(following, JSON.stringify(following), targets.length, seed);
      return false;
    }
    if (early && !ahead(words, key, targets.length, seed)) return false;
    signature = key;
    if (job?.key === key) {
      if (!job.pixels) finish(job.work);
      const { pixels } = job;
      job = null;
      [canvas, spare] = [spare, canvas];
      targets.set(points);
      return pixels;
    }
    job = null;
    card(canvas, words, crest);
    return destinations(canvas, targets, random(seed));
  }
  return {
    get canvas() {
      return canvas;
    },
    update,
  };
}
