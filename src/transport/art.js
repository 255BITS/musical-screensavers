import { cells, daylight, veilWidth, veilHeight } from './light.js';
import { stroke, dot, glint, seal } from './seals.js';
import { icon } from './ink.js';
import { prepareSymbol } from './press.js';
import { vessel } from './vessels.js';
import { performanceForTitle } from './phrase.js';
import { phrasing } from './nibs.js';
import { engraving, etching } from './groove.js';
import { tension, tensionAt } from './inertia.js';
import { lightwriting } from './lightwriting.js';
import { castwriting } from './cast/writing.js';
import { stageSize } from './setting.js';

// The names match the scenes in transitions/scenes.json. The final number
// tunes a physical detail of the instrument (petals, satellites, strings…).
// Only these local shapes and colors may be selected by a viewer frame.
const settings = {
  orrery: ['orbit', 0xffd68d, 0x9bd9ff, 3],
  pulsar: ['star', 0x8cfff6, 0xd99cff, 5],
  rings: ['orbit', 0x9ef0ff, 0xb1bfff, 2],
  stardust: ['orbit', 0xb8ceff, 0xffacd4, 4],
  redshift: ['star', 0xffae8e, 0xbfbaff, 6],
  eclipse: ['orbit', 0xffdf9b, 0xff9883, 1],
  vitrail: ['glass', 0xffd896, 0x8ffff4, 6],
  comb: ['glass', 0xb9ffbd, 0x91e7ff, 3],
  mirage: ['wave', 0xffc0a5, 0xffde89, 3],
  medusa: ['bell', 0xa1efff, 0xffa9e5, 5],
  mycelium: ['wave', 0xb6ff4a, 0x9a5cff, 7],
  garden: ['flower', 0xffc3e1, 0x9bfbc0, 5],
  murmuration: ['wave', 0xffdfb2, 0xc4c7ff, 4],
  dunes: ['wave', 0xffdca6, 0xff9b92, 2],
  octopus: ['octopus', 0xffabcf, 0x85eaff, 8],
  moonbell: ['bell', 0xcec3ff, 0x87ffe1, 7],
  manta: ['manta', 0x93f9ff, 0x8dabff, 6],
  cuttle: ['bell', 0x91ffcc, 0xfba3ff, 6],
  keys: ['keys', 0xffdda0, 0x8af1de, 7],
  pendulum: ['keys', 0xaaf1ff, 0xffcc80, 5],
  turntable: ['record', 0xffbb92, 0xffecae, 4],
  metropolis: ['keys', 0x7fdefa, 0xff88cb, 9],
  marbles: ['orbit', 0xffcca9, 0x9effd0, 5],
  trefoil: ['glass', 0xb7acff, 0x9ce6ff, 3],
  harmonograph: ['record', 0x9cfbff, 0xe3affa, 6],
  bloom: ['flower', 0xffcf9b, 0xf69ddd, 9],
  lava: ['wave', 0xffad76, 0xff89b5, 3],
  silks: ['wave', 0xb9aeff, 0xffa7d0, 5],
  prism: ['glass', 0xa4f9fd, 0xffaeeb, 5],
  ferro: ['star', 0x89fce6, 0x92bcff, 7],
  helix: ['wave', 0xffbaf3, 0x87fedd, 7],
  nave: ['flower', 0xff8a3c, 0x8f7cff, 12],
  agate: ['record', 0xffb698, 0xb6acff, 5],
  iris: ['flower', 0x9affe3, 0xff94d0, 11],
  mosaic: ['glass', 0xffca98, 0xeab1ff, 4],
  julia: ['flower', 0xd9b6ff, 0x8ceadf, 7],
  polar: ['curtain', 0x98ffcf, 0xbba2ff, 7],
  magnetar: ['flare', 0xffb77c, 0xffecb4, 6],
  koi: ['fish', 0xffab85, 0xb6f3c4, 3],
  nautilus: ['spiral', 0xffe2b3, 0xc99ce8, 8],
  tesla: ['coil', 0xaeaeff, 0x92fcff, 6],
  cymatics: ['node', 0xffcb96, 0x82ffe3, 4],
  opal: ['film', 0x8effe1, 0xffb7ec, 5],
  vault: ['arcade', 0xdba7ff, 0x8affeb, 5],
  wishes: ['star', 0xa0faef, 0x9fbdff, 6],
  railway: ['wheel', 0xffd481, 0xff9478, 3],
  hearth: ['cat', 0xffd899, 0xff9876, 6],
  illumination: ['star', 0xffdf97, 0x7ff4bd, 6],
  musicbox: ['keys', 0xffd88a, 0xffa9a0, 6],
  midnight: ['star', 0xffe1a2, 0xeea8ff, 8],
  woodchuck: ['flower', 0xffcf99, 0xb2e8a0, 4],
  courtship: ['flower', 0xffb1ca, 0xffdb95, 5],
  equinox: ['flower', 0xc8ffa4, 0xffb9c9, 8],
  powers: ['orbit', 0xa8d8ff, 0xffc58a, 7],
  freighter: ['orbit', 0xe0a066, 0x9fc4ff, 3],
  fractal: ['glass', 0x2fd6c0, 0xe0488c, 7],
  solstice: ['flower', 0xffd39a, 0xa7e6ff, 7],
  tessera: ['glass', 0xfff0cf, 0x8fc8ff, 7],
  lampyris: ['star', 0xd9ff8a, 0x8fe8ff, 4],
  epicycle: ['record', 0xffe0a3, 0x9fd4ff, 8],
  zoetrope: ['record', 0xffd2a0, 0xff9fb8, 5],
  domino: ['keys', 0xfff3d8, 0xff9a7a, 6],
  umbra: ['film', 0xffdca6, 0xc6b0ff, 4],
  reliquary: ['star', 0xffb27a, 0xa8b4ff, 9],
  loom: ['film', 0xffb9a0, 0xa0d8ff, 9],
};

const scores = Object.fromEntries(
  Object.entries(settings).map(([name, [shape, tone, flare, n]]) => [name, { name, shape, tone, flare, n }])
);
const { sin, cos, PI } = Math;
const tau = PI * 2;
const mix = (a, b, w) => a + (b - a) * w;
const unit = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
const ease = (n) => n * n * (3 - 2 * n);
const color = (a, b, w) =>
  'rgb(' + [16, 8, 0].map((i) => Math.round(mix((a >> i) & 255, (b >> i) & 255, w))).join(' ') + ')';

// Room for words in the set: how many rows, how readable now, and arrived.
const bench = (value) =>
  value instanceof Uint8Array && value.length === 7 && (value[0] === 1 || value[0] === 2)
    ? {
        rows: value[0],
        seen: value[1] / 255,
        live: value[2] > 0,
        page: value[3],
        longest: Math.max(6, value[4]),
        soon: value[5] > 0,
        strokes: value[6] > 1 ? value[6] : value[6] > 0,
      }
    : null;

export function readScene(data) {
  if (data?.type !== 'midwinter-scene' || !Number.isFinite(data.phase)) return null;
  for (const id of [data.from, data.to]) {
    if (typeof id !== 'string' || !Object.hasOwn(scores, id)) return null;
  }
  return {
    a: scores[data.from],
    b: scores[data.to],
    mix: unit(data.phase),
    shore: Number.isFinite(data.shore) ? unit(data.shore) : null,
    veil: data.veil instanceof Uint8Array && data.veil.length === veilWidth * veilHeight ? data.veil : null,
    reveal: data.reveal instanceof Uint8Array && data.reveal.length === 128 ? data.reveal : null,
    notes: data.notes instanceof Int8Array && data.notes.length === 72 ? data.notes : null,
    script: data.script instanceof Int8Array && data.script.length === 72 ? data.script : null,
    direction: data.direction instanceof Int8Array && data.direction.length === 12 ? data.direction : null,
    caption:
      data.caption instanceof Uint8Array && data.caption.length === 4
        ? Array.from(data.caption, (n) => n / 255)
        : null,
    light: data.light instanceof Uint8Array && data.light.length === cells ? daylight(data.light) : null,
    memory: data.memory instanceof Int8Array && data.memory.length === 16 ? data.memory : null,
    strings: data.strings instanceof Uint8Array && data.strings.length === 108 ? data.strings : null,
    words: bench(data.words),
    wordsBefore: bench(data.wordsBefore) ?? bench(data.words),
    strike: unit(data.strike),
    sparkle: unit(data.sparkle),
    before: data.before instanceof Int8Array && data.before.length === 1536 ? data.before : null,
    motif: data.motif instanceof Int8Array && data.motif.length === 1536 ? data.motif : null,
    wash: Number.isFinite(data.wash) ? Math.min(1, Math.max(-1, data.wash)) : 0,
    bend: Number.isFinite(data.bend) ? Math.min(1, Math.max(-1, data.bend)) : 0,
    level: unit(data.level),
    bass: unit(data.bass),
    high: unit(data.high),
  };
}

const buttonMask = 0.42,
  ribbonMask = 0.67;

// Read the two small bands sampled by the viewer. Blend with the learned
// clock so a fast-moving edge can never flash or reset the controls.
export function revealAt(frame, k, rail = false) {
  if (!frame.reveal) return ease(frame.mix);
  const p = unit(k) * 63 + (rail ? 64 : 0);
  const i = Math.floor(p);
  const gate = mix(frame.reveal[i], frame.reveal[Math.min(i + 1, 127)], p - i) / 255;
  return ease(mix(frame.mix, gate, rail ? ribbonMask : buttonMask));
}

function note(curve, x, channel) {
  const k = unit(x) * 8;
  const i = Math.min(7, Math.floor(k));
  return mix(curve[i * 8 + channel], curve[(i + 1) * 8 + channel], ease(k - i));
}

// Shape, pitch and bend are interpolated along the length of the progress
// line. The old contour unwinds into the new one as the reveal moves past.
// The time marker always belongs to the song, even during a manual skip.
function contour(score, x, t, level, band) {
  const { shape, n } = score;
  const p = x * tau;
  switch (shape) {
    case 'curtain':
      return (
        (4 + 4 * level) * sin(1.75 * p + t * 0.63 + band * 0.83) +
        2.8 * cos(6.75 * p - t * 0.48 + band * 0.44)
      );
    case 'flare':
      return (4 + 3 * level) * (1 - 1.8 * Math.abs(sin(2.5 * p + t * 0.47 + band * 0.3)));
    case 'spiral':
    case 'coil':
      return (4 + 2 * level) * sin(n * p + t * 0.87 + band * 1.42 + 1.5 * sin(p + t * 0.12));
    case 'node':
      return (6 + 4 * level) * sin(n * p + band * 0.52) * cos(3 * p + 0.63 * t);
    case 'film':
      return (4 + 4 * level) * cos(1.6 * p - 0.5 * t + band * 0.51) + 1.4 * sin(n * p + 0.78 * t);
    case 'arcade':
      return (6 + 5 * level) * (0.61 - Math.abs(sin(n * p + 0.16 * t + band * 0.18)));
    case 'fish':
    case 'manta':
    case 'octopus':
    case 'bell':
    case 'wave':
      return (5 + 5 * level) * sin(p * (n * 0.44 + 1) + t + band * 0.9) + 2.1 * sin(6 * p - t * 0.85 + band);
    case 'orbit':
      return (4 + 2 * level) * sin(p * (0.88 + n * 0.12) + 0.4 * t + band * 1.5);
    case 'cat':
    case 'flower':
      return (3.8 + 4 * level) * sin(3 * p + t * 0.7 + band) * cos(n * p - 0.32 * t);
    case 'glass':
      return (3 + 3 * level) * Math.asin(sin(n * p + 0.56 * t + band));
    case 'star':
      return (3 + 2 * level) * sin(3 * p + t * 0.55 + band * 1.3);
    default:
      return band * (2.5 + 1.7 * sin(n * p + t));
  }
}

function bead(c, score, x, y, r, ink, alpha, i, t) {
  if (alpha < 0.01) return;
  const { shape, n } = score;
  if (shape === 'curtain') {
    const lean = 3.1 * sin(i * 0.35 - 0.61 * t);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + lean, y - r * (5 + 3 * sin(0.49 * i + 0.36 * t)));
    stroke(c, ink, 1.5, 0.74 * alpha);
  } else if (shape === 'keys' || shape === 'record' || shape === 'wheel') {
    const h = (i % n === 0 ? 4.2 : 1.7) * r;
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x, y + h);
    stroke(c, ink, 1.5, alpha);
  } else if (
    shape === 'glass' ||
    shape === 'star' ||
    shape === 'flower' ||
    shape === 'flare' ||
    shape === 'arcade'
  ) {
    glint(c, x, y + sin(t + i) * 2, r * (i % 4 ? 1.7 : 3.7), ink, alpha);
  } else if ((shape === 'bell' || shape === 'wave' || shape === 'film') && i % 4 === 0) {
    c.beginPath();
    c.arc(x + 2 * sin(t + i), y - 7 - 3 * cos(i - t), r * 1.65, 0, tau);
    stroke(c, ink, 1.25, alpha);
  } else {
    dot(c, x, y, r * (i % 7 ? 0.85 : 1.6), ink, alpha);
  }
}

// Scene details can orbit the marker but its center is always the actual
// song position. In a crossing the two sets of accents use the same center.
function markerAccent(c, score, x, y, ink, t, light, weight) {
  if (weight < 0.01) return;
  const { shape, n } = score;
  c.save();
  c.translate(x, y);
  const r = 11 + 2 * light;
  if (shape === 'record' || shape === 'orbit') {
    c.rotate(-0.47);
    c.beginPath();
    c.ellipse(0, 0, 1.55 * r, 0.74 * r, 0, 0, tau);
    stroke(c, ink, 1.4, 0.88 * weight);
    dot(c, 1.55 * r * cos(t), 0.74 * r * sin(t), 2.4, ink, weight);
  } else if (shape === 'keys') {
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const k = side * (11 + j * 4);
        const h = 3 + (2 - j) * (3 + 2 * light) + 1.7 * cos(t * 3 + j) * light;
        c.beginPath();
        c.moveTo(k, h);
        c.lineTo(k, -h);
        stroke(c, ink, 2.25, weight * (1 - 0.16 * j));
      }
  } else if (shape === 'wheel') {
    c.rotate(t * 1.3);
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    stroke(c, ink, 1.8, weight);
    for (let j = 0; j < 8; j++) {
      c.rotate(tau / 8);
      c.beginPath();
      c.moveTo(0, 6);
      c.lineTo(0, r);
      stroke(c, ink, 1.3, weight);
    }
  } else if (shape === 'flower' || shape === 'glass' || shape === 'star' || shape === 'cat') {
    c.rotate(t * 0.43);
    const count = shape === 'flower' ? Math.min(n, 8) : 4;
    for (let j = 0; j < count; j++) {
      c.rotate(tau / count);
      glint(c, 0, -r, 2.9 + light, ink, weight);
    }
  } else {
    for (let j = 0; j < 3; j++) {
      const u = (t * 0.44 + j / 3) % 1;
      const q = 3 * sin(t + 5 * u + j);
      c.beginPath();
      c.arc(-6 - 18 * u, -10 * u + q, 1.6 + 2 * u, 0, tau);
      stroke(c, ink, 1.15, weight * sin(PI * u));
    }
  }
  c.restore();
}

export function rail(c, frame, notes, left, right, y, t, progress, level, a, b, opacity, wire, cuts) {
  const w = right - left;
  const q = frame.mix,
    f = Math.sin(PI * q);
  const sweep = (k) => revealAt(frame, (left + k * w) / (left + right), true);
  const height = (x, band) => {
    const offset = t + 0.63 * note(notes, x, 3);
    const u = contour(frame.a, x, offset, level, band);
    const v = contour(frame.b, x, offset, level, band);
    const crest = (1.6 * frame.bend - 1) * 2.8 * f * Math.cos(12 * x - 10 * q + band);
    const lift = 6 * note(notes, x, 0);
    const split = 1 + 0.26 * note(notes, x, 1) + band * 0.18 * note(notes, x, 6);
    const pull = (band ? 3.85 : 2.15) * tensionAt(wire, x, band);
    return y + lift + split * mix(u, v, sweep(x)) + crest + pull;
  };
  const marker = progress ?? 0;
  const end = left + w * marker;
  // The clock has its own exposure. Keep the played strand under the
  // moving star even when the other controls have gone quiet.
  const gradient = c.createLinearGradient(left, 0, right, 0);
  gradient.addColorStop(0, progress == null ? 'transparent' : a);
  gradient.addColorStop(0.1, b);
  gradient.addColorStop(0.52, a);
  gradient.addColorStop(0.9, b);
  gradient.addColorStop(1, progress == null ? 'transparent' : a);
  const track = Number(frame.a.name === 'railway') * (1 - q) + Number(frame.b.name === 'railway') * q;
  etching(c, cuts, left, w, end, height, gradient, b, opacity);
  const steps = Math.ceil(w / 7);
  for (let band = 2; band >= 0; band--) {
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      c.lineTo(left + w * k, height(k, band));
    }
    if (band || progress == null) {
      stroke(c, gradient, band ? 0.9 : 1.3, opacity * (band ? 0.14 : 0.23 + 0.28 * track));
    } else {
      stroke(c, '#02051c', 4.4, 0.49 * opacity);
      stroke(c, gradient, 1.57, (0.36 + 0.13 * track + 0.042 * tensionAt(wire, marker, 5)) * opacity);
      c.save();
      // A separate clip path leaves the continuous, curved strand intact.
      const played = new Path2D();
      played.rect(left - 2, y - 70, end - left + 2, 140);
      c.clip(played);
      stroke(c, gradient, 3.85, 0.22 * opacity);
      stroke(c, gradient, 2.34, 0.94 * opacity);
      stroke(c, '#ffffff', 0.82, (0.31 + 0.12 * level) * opacity);
      c.restore();
    }
  }
  const count = Math.ceil(w / 15);
  for (let i = 0; i <= count; i++) {
    const k = i / count;
    const x = left + k * w;
    const y0 =
      height(k, 0) +
      1.55 * tensionAt(wire, k, 2) +
      (1 - track) * (6 + 13 * note(notes, k, 6)) * sin(t * 0.73 + i * 15.36);
    const strength =
      unit(0.82 + 0.14 * sin(t + i * 4) + 0.24 * note(notes, k, 5)) *
      (k <= marker ? 0.78 : 0.32) *
      (0.94 + 0.12 * tensionAt(wire, k, 6)) *
      unit(Math.min(k, 1 - k) * 15) *
      opacity;
    const radius =
      (1.22 + 0.54 * cos(i + t) + level * (1.1 + sin(i * 0.71 + t * 2))) *
      (1 + 0.42 * note(notes, k, 2) + 0.14 * tensionAt(wire, k, 3));
    const ink = i % 2 ? b : a;
    const u = sweep(k);
    bead(c, frame.a, x, y0, radius, ink, strength * (1 - u), i, t);
    bead(c, frame.b, x, y0, radius, ink, strength * u, i, t);
  }
  if (progress != null) {
    const top = height(progress, 0);
    dot(c, end, top, 12 + 3 * level + 2.7 * note(notes, marker, 7), a, 0.16 * opacity);
    const u = sweep(marker);
    const light = unit(level + 0.39 * note(notes, marker, 5) + 0.24 * tensionAt(wire, marker, 4));
    markerAccent(c, frame.a, end, top, b, t, light, (1 - u) * opacity);
    markerAccent(c, frame.b, end, top, b, t, light, u * opacity);
    dot(c, end, top, 5.5 + 0.96 * tensionAt(wire, marker, 7), a, 0.84 * opacity);
    glint(c, end, top, 7 + level * 3, '#ffffff', opacity);
  }
}

function shade(c, x, y, w, h, alpha) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(1,4,19,.94)');
  g.addColorStop(0.55, 'rgba(3,6,22,.72)');
  g.addColorStop(1, 'rgba(3,6,22,0)');
  c.fillStyle = g;
  c.globalAlpha = alpha;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function ribbonTint(score) {
  return '#' + score.tone.toString(16).padStart(6, '0');
}

// During a burst of keyboard input a browser can deliver several picture
// updates in the same turn. Keep the actual masks for the short catch-up.
// Always use the newest music, motif and title direction. User actions
// belong to the host and never pass through this buffer.
export function sceneFeed() {
  let current = readScene({ type: 'midwinter-scene', from: 'rings', to: 'rings', phase: 1 });
  const masks = [];
  let shown, previousMix;
  function scene(data) {
    const next = readScene(data);
    if (!next) return;
    const moving = next.a !== next.b && next.reveal;
    if (!moving || next.a !== current.a || next.b !== current.b || next.mix < current.mix) {
      masks.length = 0;
      shown = null;
    }
    if (moving) {
      if (masks.length === 12) masks.shift();
      masks.push({ mix: next.mix, reveal: next.reveal, veil: next.veil });
    }
    // Carry light until the outgoing world has faded. A direct seek
    // or a new dominant scene must wait for its own meter reading.
    const litBy = (f) => (f.mix < 0.55 ? f.a : f.b);
    if (!next.light && litBy(next) === litBy(current)) next.light = current.light;
    current = next;
  }
  function sample(reduced = false) {
    let frame = current;
    if (reduced || masks.length <= 2) masks.length = 0;
    else {
      // Catch up in at most eight draws. Late in a crossing consume
      // at least the fraction of the queue that the learned clock has
      // traversed. Leave time for the last edge to cross the ribbon.
      const step = Math.max(masks.length >= 7 ? 3 : 2, Math.ceil(masks.length * current.mix));
      frame = { ...current, ...masks[step - 1] };
      masks.splice(0, step);
    }
    // The clock and the edge both move the controls in revealAt.
    // Give them a shared allowance of .175 before easing. A clock
    // that just caught up can spend it all, leaving the edge at rest.
    if (!reduced && frame.reveal && shown) {
      const advance = Math.abs(frame.mix - previousMix);
      const room = (share) => Math.max(0, Math.floor((255 * (0.175 - advance * (1 - share))) / share));
      const button = Math.min(90, room(buttonMask));
      const ribbon = Math.min(56, room(ribbonMask));
      const reveal = new Uint8Array(128);
      for (let i = 0; i < 128; i++) {
        const limit = i < 64 ? button : ribbon;
        reveal[i] = Math.max(shown[i] - limit, Math.min(shown[i] + limit, frame.reveal[i]));
      }
      frame = { ...frame, reveal };
    }
    previousMix = frame.mix;
    shown = frame.reveal;
    return frame;
  }
  return { scene, sample };
}

export function instrument(canvas, score, glass, refract) {
  const c = canvas.getContext('2d', { alpha: true });
  const stamp = document.createElement('canvas');
  const pen = stamp.getContext('2d');
  stamp.width = stamp.height = 312;
  pen.setTransform(1.5, 0, 0, 1.5, 156, 156);
  pen.lineCap = pen.lineJoin = 'round';
  const notes = new Float32Array(72),
    script = new Float32Array(72);
  const direction = new Float32Array(12);
  // Titles are cast in the material of their scene. Without a capable GPU
  // the older grain pen draws them on a 2D canvas.
  let cast = castwriting(glass, refract);
  let title = performanceForTitle(cast?.press);
  let writing = cast ?? lightwriting(score, glass);
  function fallback() {
    cast = null;
    writing = lightwriting(score, null);
    title = performanceForTitle();
    if (stage) writing.resize(stage);
  }
  const phrasingFor = phrasing();
  const string = tension();
  const groove = engraving();
  let bent = false;
  function contact(lens) {
    if (!refract || (!lens && !bent)) return;
    bent = !!lens;
    refract(lens ?? new Uint8Array(16));
  }
  let stage;
  const buttons = Array.from({ length: 3 }, () => ({ value: '', since: 0, focus: 0 }));
  const { scene, sample } = sceneFeed();
  let frame;
  let layout,
    previous,
    clock = 0,
    age = 0,
    level = 0,
    high = 0,
    bass = 0,
    flash = 0,
    air = 0,
    awake = 1;

  function resize(next) {
    layout = next;
    const { width, height } = next;
    const scale = Math.min(2, next.scale * devicePixelRatio);
    const view = next.viewport;
    if (
      !stage ||
      stage.width !== view.width ||
      stage.height !== view.height ||
      stage.density !== scale ||
      stage.compact !== next.compact ||
      stage.room.w !== next.song.w
    ) {
      stage = stageSize(view.width, view.height, next.compact);
      stage.density = scale;
      // The strip between the icon and the first button, in stage units.
      stage.room = {
        x: (view.width - width) / 2 + next.song.x,
        y: view.height - height + next.song.y,
        w: next.song.w,
        h: next.compact ? 70 : 85,
      };
      writing.resize(stage);
    }
    const w = Math.round(width * scale),
      h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      c.setTransform(w / width, 0, 0, h / height, 0, 0);
      c.lineCap = c.lineJoin = 'round';
    }
  }

  // Use the reveal at each object, rather than dissolving a shared panel.
  function layer(x, y, u, size, paint, opacity = 1) {
    function part(score, weight, points) {
      if (weight < 0.002) return;
      pen.clearRect(-104, -104, 208, 208);
      pen.save();
      paint(pen, score, points, weight);
      pen.restore();
      const r = size * (0.94 + 0.06 * weight);
      c.globalAlpha = weight * opacity;
      c.drawImage(stamp, x - r, y - r, 2 * r, 2 * r);
    }
    part(frame.a, 1 - u, frame.before);
    part(frame.b, u, frame.motif);
  }
  function button(s, pos, i, dt, reduced) {
    if (!pos) return;
    const { x, y } = pos;
    const key =
      i === 0 ? (s.playing ? 'pause' : 'play') : i === 1 ? (s.favorite ? 'saved' : 'affection') : 'bin';
    const button = buttons[i];
    const selected = s.focus === i;
    const u = revealAt(frame, x / layout.width);
    const a = color(frame.a.tone, frame.b.tone, u),
      b = color(frame.a.flare, frame.b.flare, u);
    const k = 8 * (6 + i);
    const flow = script.subarray(k, k + 8);
    const wave = unit(air + 0.23 * flow[6] + 0.29 * flash);
    if (button.value !== key) {
      button.before = button.value;
      button.since = age;
      button.value = key;
    }
    const change = !button.before || reduced ? 1 : ease(unit((age - button.since) / 0.33));
    button.focus = mix(button.focus, +selected, reduced || age <= dt ? 1 : 1 - Math.exp(-17 * dt));
    const focus = button.focus;
    // Gate every part of a miniature, including its shadow and the loose
    // points. The hit targets and focus order are independent of the art.
    const strength = mix(0.095 + 0.079 * focus, 0.41 + 0.59 * focus, awake);
    const size = (i === 0 ? 1.025 : 0.92) * (0.92 + 0.1 * focus);
    shade(c, x, y, 73, 75, (0.42 + 0.41 * focus) * awake + 0.075 * (1 - awake));
    layer(
      x,
      y,
      u,
      104 * size,
      (g, score) => {
        const tint = ribbonTint(score),
          flare = '#' + score.flare.toString(16).padStart(6, '0');
        vessel(g, score, clock, tint, flare, bass, wave * strength, focus * awake, i, flow, direction);
      },
      strength
    );
    const bright = i === 2 && selected ? '#ff9ca6' : a;
    const lit = strength * (0.91 + 0.06 * focus + 0.03 * flash * focus);
    const breath = reduced ? 1 : 1 + 0.029 * level + 0.019 * flow[5] + 0.1 * sin(PI * change);
    c.save();
    c.translate(x, y);
    c.scale(size * breath, size * breath);
    function apply(name, power) {
      if (!name || power < 0.002) return;
      // The first frame of a cold launch can precede idle preparation.
      // Fit each icon in a small time slice. Once a control is in use,
      // always show its new state on the frame that takes the action.
      if (!button.before && !prepareSymbol(name, 0.96)) return;
      const { img, points } = icon(name);
      const r = 28 + 1.9 * focus;
      c.globalAlpha = lit * power;
      c.drawImage(img, -r, -r, 2 * r, 2 * r);
      if (reduced || strength < 0.2) return;
      const warm = name === 'saved' ? '#ff9fae' : bright;
      const off = change < 1 ? sin(change * PI) : 0;
      for (let j = 0; j < 59; j++) {
        const idx = ((j * 103) % 2048) * 2;
        const phase = j * 5.47 + clock * (0.93 + 0.07 * (j % 6)) + 0.9 * flow[4];
        const loose = (0.9 + 0.25 * wave) * Math.max(0, sin(phase) * 2.8 - 1.8) ** 2 + off;
        const dx = ((points[idx] - 32) * r) / 32,
          dy = ((points[idx + 1] - 32) * r) / 32;
        const px = dx + (4.4 * flow[0] + 9 * cos(phase * 0.64)) * loose;
        const py = dy - (8 + 7 * flow[1] + 6 * sin(j * 0.37)) * loose;
        c.fillStyle = j % 2 ? warm : '#fff';
        c.globalAlpha = strength * strength * power * (0.34 + 0.52 * wave) * unit(0.21 + loose);
        c.fillRect(px, py, 1.36, 1.36);
      }
    }
    apply(button.before, 1 - change);
    apply(key, change);
    if (s.waiting === i) {
      const turn = clock * 4.1;
      c.beginPath();
      c.arc(0, 0, 49, turn, turn + 2);
      stroke(c, '#fff', 2.6, 0.87);
    }
    if (focus * awake > 0.015) {
      const beacon = focus * awake;
      // One clear locator below the selected sculpture.
      const h = 55 + (reduced ? 0 : 1.5 * sin(2 * clock));
      dot(c, 0, h, 5.2, bright, 0.62 * beacon);
      glint(c, 0, h, 8 + 2 * wave, '#fff', beacon);
      for (const d of [-1, 1]) {
        c.beginPath();
        c.moveTo(d * 7, h);
        c.quadraticCurveTo(d * 20, h - 1, d * 26, h - 5);
        stroke(c, b, 1.35, 0.94 * beacon);
      }
    }
    c.restore();
  }
  function draw(now, progress, playing, reduced, s) {
    if (!layout) return;
    frame = sample(reduced);
    const dt = previous === undefined ? 1 / 30 : Math.min(0.068, (now - previous) * 0.001);
    previous = now;
    age += dt;
    const motion = playing && !reduced;
    const follow = (v, target, rate = 6) => mix(v, motion ? target : 0, 1 - Math.exp(-dt * rate));
    level = follow(level, frame.level);
    bass = follow(bass, frame.bass);
    high = follow(high, frame.high);
    flash = follow(flash, frame.strike, frame.strike > flash ? 43 : 8.7);
    air = follow(air, frame.sparkle, frame.sparkle > air ? 29 : 8.2);
    for (let i = 0; i < 12; i++) {
      const target = reduced ? 0 : (frame.direction?.[i] ?? 0) / 127;
      direction[i] = mix(direction[i], target, -Math.expm1(-dt * 8));
    }
    for (let i = 0; i < notes.length; i++) {
      notes[i] = follow(notes[i], (frame.notes?.[i] ?? 0) / 128, 10);
      // A paused title still arrives in its scene's learned handwriting.
      const target = reduced ? 0 : (frame.script?.[i] ?? 0) / 128;
      script[i] = mix(script[i], target, -Math.expm1(-dt * (i % 8 === 6 ? 18 : 6.9)));
    }
    if (!reduced) clock += dt * (motion ? 0.93 + level * 0.55 + 0.22 * note(notes, 0.5, 7) : 0.23);
    const { width, height, compact, song, pad } = layout;
    const y = song.y;
    const idle = (now - (s.activeAt ?? 0)) / 1000;
    const intent = s.prompt ? 0 : s.waitingForPlayer ? 1 : 1 - ease(unit((idle - 3.3) / 2.05));
    awake = mix(awake, intent, reduced ? 1 : -Math.expm1(-dt * (intent > awake ? 22 : 9)));
    const { voice: vocal, memory } = phrasingFor(frame, dt, reduced);
    if (cast?.failed) fallback();
    cast?.watch(frame, dt);
    const take = title.step(
      dt,
      s,
      script,
      { level, bass, flash, air, voice: vocal },
      stage.length,
      compact,
      reduced
    );
    const voice = awake;
    const tint = unit(0.15 + 0.82 * voice);
    const local = revealAt(frame, pad / width);
    const first = color(frame.a.tone, frame.b.tone, local);
    const second = color(frame.a.flare, frame.b.flare, local);
    c.clearRect(0, 0, width, height);
    c.save();
    const end = width - pad;
    const baseline = height - (compact ? 27 : 35);
    writing.draw(take, frame, {
      dt,
      clock,
      script,
      bass,
      level: frame.level,
      air,
      flash,
      memory,
      voice: vocal,
      crossing: (x) => revealAt(frame, x),
    });
    // Preview tools read the timing of a take. Release builds drop this.
    if (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA)
      window.midwinterTake = () =>
        take && {
          enter: take.enter,
          exit: take.exit,
          held: take.held,
          box: cast?.box ?? null,
          inSet: !!take.inSet && take.moved === undefined && !take.fades && take.there > 0.5,
          seen: frame.words?.seen ?? null,
        };
    contact(take?.lens);
    const wire =
      progress == null ? string.reset() : string(clock, dt, frame, memory, reduced, playing, take?.pluck);
    const cuts = groove(
      s.recording ?? s.serial,
      frame.memory ? memory : null,
      wire,
      s.heard ?? progress,
      playing,
      dt,
      frame,
      (k) => revealAt(frame, (pad + k * (end - pad)) / width, true)
    );
    const exposure = s.prompt ? 0.24 : progress == null ? tint : 1;
    rail(c, frame, notes, pad, end, baseline, clock, progress, level, first, second, exposure, wire, cuts);
    c.restore();
    const cx = pad + (compact ? 21 : 33);
    shade(c, cx, y, 70, 70, 0.58 * tint);
    layer(
      cx,
      y,
      local,
      compact ? 91 : 125,
      (g, score, points, weight) =>
        seal(
          g,
          score,
          clock,
          unit(bass + 0.23 * note(notes, 0, 7)),
          high,
          first,
          second,
          points,
          script,
          reduced ? 1 : weight
        ),
      tint
    );
    for (let i = 0; i < 3; i++) button(s, layout.buttons[i], i, dt, reduced);
  }
  return {
    resize,
    destroy() {
      contact(null);
      writing.destroy();
    },
    clear() {
      contact(null);
      string.reset();
      groove.clear();
      title.reset();
      writing.draw(null);
      c.clearRect(0, 0, canvas.width, canvas.height);
    },
    scene,
    draw,
    script,
    get book() {
      return title.book;
    },
  };
}
