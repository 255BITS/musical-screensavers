import { stroke, dot, glint, seal } from './seals.js';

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
  shoal: ['fish', 0x7ef9ec, 0xffcf8e, 5],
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
  terrain: ['keys', 0x8dffda, 0x76bfff, 8],
  agate: ['record', 0xffb698, 0xb6acff, 5],
  iris: ['flower', 0x9affe3, 0xff94d0, 11],
  mosaic: ['glass', 0xffca98, 0xeab1ff, 4],
  julia: ['flower', 0xd9b6ff, 0x8ceadf, 7],
  wishes: ['star', 0xa0faef, 0x9fbdff, 6],
  railway: ['wheel', 0xffd481, 0xff9478, 3],
  hearth: ['cat', 0xffd899, 0xff9876, 6],
  illumination: ['star', 0xffdf97, 0x7ff4bd, 6],
  musicbox: ['keys', 0xffd88a, 0xffa9a0, 6],
  midnight: ['star', 0xffe1a2, 0xeea8ff, 8],
  woodchuck: ['flower', 0xffcf99, 0xb2e8a0, 4],
  courtship: ['flower', 0xffb1ca, 0xffdb95, 5],
  equinox: ['flower', 0xc8ffa4, 0xffb9c9, 8],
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

export function readScene(data) {
  if (data?.type !== 'midwinter-scene' || !Number.isFinite(data.phase)) return null;
  for (const id of [data.from, data.to]) {
    if (typeof id !== 'string' || !Object.hasOwn(scores, id)) return null;
  }
  return {
    a: scores[data.from],
    b: scores[data.to],
    mix: unit(data.phase),
    reveal: data.reveal instanceof Uint8Array && data.reveal.length === 128 ? data.reveal : null,
    notes: data.notes instanceof Int8Array && data.notes.length === 72 ? data.notes : null,
    before: data.before instanceof Int8Array && data.before.length === 1536 ? data.before : null,
    motif: data.motif instanceof Int8Array && data.motif.length === 1536 ? data.motif : null,
    wash: Number.isFinite(data.wash) ? Math.min(1, Math.max(-1, data.wash)) : 0,
    bend: Number.isFinite(data.bend) ? Math.min(1, Math.max(-1, data.bend)) : 0,
    level: unit(data.level),
    bass: unit(data.bass),
    high: unit(data.high),
  };
}

// Read the two small bands sampled by the viewer. Blend with the learned
// clock so a fast-moving edge can never flash or reset the controls.
export function revealAt(frame, k, rail = false) {
  if (!frame.reveal) return ease(frame.mix);
  const p = unit(k) * 63 + (rail ? 64 : 0);
  const i = Math.floor(p);
  const gate = mix(frame.reveal[i], frame.reveal[Math.min(i + 1, 127)], p - i) / 255;
  return ease(mix(frame.mix, gate, rail ? 0.67 : 0.42));
}

function note(curve, x, channel) {
  const k = unit(x) * 8;
  const i = Math.min(7, Math.floor(k));
  return mix(curve[i * 8 + channel], curve[(i + 1) * 8 + channel], ease(k - i));
}

function dial(c, score, t, bass, high, a, b) {
  const { shape, n } = score;
  c.save();
  if (shape === 'orbit' || shape === 'record' || shape === 'wheel') {
    for (let i = 0; i < 2; i++) {
      const r = 40 + i * 4 + 2 * bass;
      const start = t * (i ? -0.33 : 0.35) + i * PI;
      c.beginPath();
      c.arc(0, 0, r, start, start + 2.1);
      stroke(c, i ? a : b, 1.6, 0.82);
      dot(c, r * cos(start), r * sin(start), 2.2, i ? a : b, 0.95);
    }
  } else if (shape === 'keys' || shape === 'glass' || shape === 'star') {
    c.rotate(t * 0.13);
    const steps = shape === 'keys' ? 36 : n * 6;
    for (let i = 0; i < steps; i++) {
      c.rotate(tau / steps);
      const peak = cos((i * tau * n) / steps - t * 2.5);
      const range = (shape === 'keys' ? 4.2 : 2.3) + high * 2;
      c.beginPath();
      c.moveTo(0, 38);
      c.lineTo(0, 39.5 + (1 + peak) * range);
      stroke(c, i % 3 ? a : b, shape === 'keys' ? 2.1 : 1.4, 0.77 + 0.2 * peak);
      if (shape === 'star' && i % 6 === 0) glint(c, 0, 46, 4, b);
    }
  } else {
    const lobes = shape === 'flower' ? n : 4;
    for (let i = 0; i < 2; i++) {
      c.beginPath();
      for (let j = 0; j <= 80; j++) {
        const angle = (tau * j) / 80;
        const r = 40 + i * 2 + (3 + 2 * bass) * cos(lobes * angle + t * (i ? 1 : -1));
        c.lineTo(r * cos(angle), r * sin(angle));
      }
      stroke(c, i ? a : b, 1.65, i ? 0.5 : 0.87);
    }
    if (shape === 'bell') {
      for (let i = 0; i < 5; i++) {
        const u = t * 0.22 + (tau * i) / 5;
        c.beginPath();
        c.arc(45 * cos(u), 45 * sin(u), 2 + 0.94 * sin(t + i) + high, 0, tau);
        stroke(c, i % 2 ? b : a, 1.2, 0.85);
      }
    }
  }
  c.restore();
}

// Shape, pitch and bend are interpolated along the length of the progress
// line. The old contour unwinds into the new one as the reveal moves past.
// The time marker always belongs to the song, even during a manual skip.
function contour(score, x, t, level, band) {
  const { shape, n } = score;
  const p = x * tau;
  switch (shape) {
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

const corners = {
  wheel: 23,
  cat: 36,
  manta: 46,
  fish: 48,
  octopus: 50,
  orbit: 50,
  wave: 42,
  bell: 50,
  keys: 18,
  record: 50,
  glass: 24,
  star: 32,
  flower: 46,
};
function bead(c, score, x, y, r, ink, alpha, i, t) {
  if (alpha < 0.01) return;
  const { shape, n } = score;
  if (shape === 'keys' || shape === 'record' || shape === 'wheel') {
    const h = (i % n === 0 ? 4.2 : 1.7) * r;
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x, y + h);
    stroke(c, ink, 1.5, alpha);
  } else if (shape === 'glass' || shape === 'star' || shape === 'flower') {
    glint(c, x, y + sin(t + i) * 2, r * (i % 4 ? 1.7 : 3.7), ink, alpha);
  } else if ((shape === 'bell' || shape === 'wave') && i % 4 === 0) {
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

function rail(c, frame, notes, left, right, y, t, progress, level, a, b) {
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
    return y + lift + split * mix(u, v, sweep(x)) + crest;
  };
  const gradient = c.createLinearGradient(left, 0, right, 0);
  gradient.addColorStop(0, b);
  gradient.addColorStop(0.55 + 0.19 * note(notes, 0.5, 4), a);
  gradient.addColorStop(1, b);
  const marker = progress ?? 0;
  const end = left + w * marker;
  for (let band = 2; band >= 0; band--) {
    c.beginPath();
    const steps = Math.ceil(w / 6);
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      c.lineTo(left + w * k, height(k, band));
    }
    stroke(c, gradient, band ? 1 : 2, band ? 0.16 : 0.34);
    if (marker > 0) {
      c.save();
      const path = new Path2D();
      path.rect(0, 0, end, y + 30);
      c.clip(path);
      stroke(c, gradient, band ? 1.2 : 2, band ? 0.38 : 0.98);
      c.restore();
    }
  }
  const count = Math.ceil(w / 13);
  for (let i = 0; i <= count; i++) {
    const k = i / count;
    const x = left + k * w;
    const y0 = height(k, 0);
    const strength = unit(0.82 + 0.14 * sin(t + i * 4) + 0.24 * note(notes, k, 5)) * (k <= marker ? 1 : 0.48);
    const radius =
      (1.22 + 0.54 * cos(i + t) + level * (1.1 + sin(i * 0.71 + t * 2))) * (1 + 0.42 * note(notes, k, 2));
    const ink = i % 2 ? b : a;
    const u = sweep(k);
    bead(c, frame.a, x, y0, radius, ink, strength * (1 - u), i, t);
    bead(c, frame.b, x, y0, radius, ink, strength * u, i, t);
  }
  if (progress != null) {
    const top = height(progress, 0);
    dot(c, end, top, 12 + 3 * level + 2.7 * note(notes, marker, 7), a, 0.16);
    const u = sweep(marker);
    const light = unit(level + 0.39 * note(notes, marker, 5));
    markerAccent(c, frame.a, end, top, b, t, light, 1 - u);
    markerAccent(c, frame.b, end, top, b, t, light, u);
    dot(c, end, top, 7, a, 0.78);
    dot(c, end, top, 4.5, 'white');
  }
}

export function instrument(canvas, strip) {
  const c = canvas.getContext('2d');
  const notes = new Float32Array(72);
  // Composite each transparent ornament as a whole so thin overlapping
  // strokes dissolve at the same rate as the body and never flicker.
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 216;
  const pen = stamp.getContext('2d');
  pen.setTransform(2, 0, 0, 2, 108, 108);
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  function ornament(draw, x, y, progress, t, bass, high, a, b) {
    function mark(score, weight, turn, points) {
      if (weight <= 0) return;
      pen.clearRect(-54, -54, 108, 108);
      draw(pen, score, t, bass, high, a, b, points);
      c.save();
      c.translate(x, y);
      c.rotate(turn * 0.54);
      const r = 54 * (1 - 0.19 * (1 - weight));
      c.globalAlpha = weight;
      c.drawImage(stamp, -r, -r, 2 * r, 2 * r);
      c.restore();
    }
    mark(frame.a, 1 - progress, progress, frame.before);
    mark(frame.b, progress, progress - 1, frame.motif);
  }
  let frame = readScene({ type: 'midwinter-scene', from: 'rings', to: 'rings', phase: 1 });
  let width,
    height,
    compact,
    play,
    accent,
    previous,
    clock = 0,
    level = 0,
    high = 0,
    bass = 0;

  function resize(layout) {
    ({ width, height, compact, play } = layout);
    const scale = Math.min(2, layout.scale * devicePixelRatio);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
  }
  function scene(data) {
    const next = readScene(data);
    if (next) frame = next;
  }
  function draw(now, progress, playing, reduced) {
    if (!width) return;
    const dt = previous == null ? 0 : Math.min(0.11, (now - previous) * 0.001);
    previous = now;
    const motion = playing && !reduced;
    const follow = (value, target) => mix(value, motion ? target : 0, 1 - Math.exp(-dt * 7));
    level = follow(level, frame.level);
    bass = follow(bass, frame.bass);
    high = follow(high, frame.high);
    const smoothing = 1 - Math.exp(-dt * 13);
    for (let i = 0; i < notes.length; i++) {
      const target = frame.notes && motion ? frame.notes[i] / 128 : 0;
      notes[i] = mix(notes[i], target, smoothing);
    }
    if (!reduced) clock += dt * (motion ? 0.93 + level * 0.55 + 0.22 * note(notes, 0.5, 7) : 0.22);
    const u = revealAt(frame, play ? play.x / width : 0.8);
    const a = color(frame.a.tone, frame.b.tone, u);
    const b = color(frame.a.flare, frame.b.flare, u);
    const corner = mix(corners[frame.a.shape], corners[frame.b.shape], u).toFixed(2);
    if (accent !== a + b + corner) {
      accent = a + b + corner;
      strip.style.setProperty('--tone', a);
      strip.style.setProperty('--flare', b);
      strip.style.setProperty('--round', corner + '%');
    }
    c.clearRect(0, 0, width, height);
    const pad = compact ? 25 : 64;
    const y = compact ? 64 : height - 101;
    const local = revealAt(frame, (pad + 31) / width);
    const first = color(frame.a.tone, frame.b.tone, local),
      second = color(frame.a.flare, frame.b.flare, local);
    ornament(seal, pad + 31, y, local, clock, unit(bass + 0.41 * note(notes, 0, 7)), high, first, second);
    if (play) ornament(dial, play.x, play.y, u, clock, bass, unit(high + 0.45 * note(notes, 0.84, 2)), a, b);
    const tint = (local + u) / 2;
    rail(
      c,
      frame,
      notes,
      pad,
      width - pad,
      height - (compact ? 23 : 36),
      clock + (motion ? 0.28 * frame.wash : 0),
      progress,
      level,
      color(frame.a.tone, frame.b.tone, tint),
      color(frame.a.flare, frame.b.flare, tint)
    );
  }
  return { resize, scene, draw };
}
