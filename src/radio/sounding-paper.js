import { Overtones, makeBoard, width, height, depth, taps } from './overtones.js';
import { clamp, mix } from '../random.js';

// Cache the two spatial interpolations of each learned volume on entry.
// The image moves, so its brightness (the third axis) stays live. A
// highlight crossing a layer boundary used to skip part of the wave.
export function paperVolume({ time, tone }, w, h) {
  const map = new Float32Array(w * h * depth * 8);
  let pos = 0;
  for (let j = 0; j < h; j++) {
    const v = clamp(((j + 0.5) * height) / h - 0.5, 0, height - 1);
    const y = Math.min(height - 2, Math.floor(v));
    for (let i = 0; i < w; i++) {
      const u = clamp(((i + 0.5) * width) / w - 0.5, 0, width - 1);
      const x = Math.min(width - 2, Math.floor(u));
      for (let k = 0; k < depth; k++) {
        const corner = 4 * (x + width * (y + height * k));
        for (let ch = 0; ch < 8; ch++) {
          const field = ch < 4 ? time : tone;
          const a = corner + (ch % 4);
          const b = a + 4 * width;
          const value =
            mix(mix(field[a], field[a + 4], u - x), mix(field[b], field[b + 4], u - x), v - y) / 255;
          map[pos++] = ch < 3 ? (taps - 1) * value : value;
        }
      }
    }
  }
  return map;
}

// Sample a continuous arrival time along each string. Clamp both taps
// to the same voice even at the last sample of the last lane.
export function paperPressure(data, map, voices, pressure) {
  for (let j = 0; j < data.length; j += 4) {
    const r = data[j],
      g = data[j + 1],
      b = data[j + 2];
    const energy = 0.25 * r + 0.61 * g + 0.14 * b;
    const level = (energy * (depth - 1)) / 255;
    const z = Math.min(depth - 2, Math.floor(level));
    const k = ((j / 4) * depth + z) * 8;
    let brush = 0;
    for (let lane = 0; lane < 3; lane++) {
      const at = k + lane;
      const t = mix(map[at], map[at + 8], level - z);
      const gain = mix(map[at + 4], map[at + 12], level - z);
      const sample = Math.min(taps - 2, Math.floor(t));
      const m = 4 * (lane * taps + sample);
      const f = t - sample;
      const p = mix(voices[m], voices[m + 4], f) / 255;
      const bend = (mix(voices[m + 1], voices[m + 5], f) - 128) / 127;
      brush += p * gain * (lane === 0 ? 0.74 : lane === 1 ? -1 : 0.62) + 0.43 * (lane === 2 ? -bend : bend);
      if (lane !== 1) {
        const angle = k + (lane === 0 ? 3 : 7),
          d = m + (lane === 0 ? 2 : 3);
        brush +=
          ((mix(map[angle], map[angle + 8], level - z) - 0.5) * (mix(voices[d], voices[d + 4], f) - 128)) /
          127;
      }
    }
    pressure[j / 4] = 0.132 * clamp(brush, -1, 1);
  }
}

// Follow the bend of the wave, preserving the actual edge in the
// full-resolution image. Shorten a turn before it clips any channel.
function turn(data, k, gain) {
  const r = data[k],
    g = data[k + 1],
    b = data[k + 2];
  const x = g - b,
    y = b - r,
    z = r - g;
  const luma = 0.2126 * x + 0.7152 * y + 0.0722 * z;
  const dr = (x - luma) * gain,
    dg = (y - luma) * gain,
    db = (z - luma) * gain;
  let scale = 1;
  if (r + dr < 0) scale = -r / dr;
  else if (r + dr > 255) scale = (255 - r) / dr;
  if (g + dg < 0) scale = Math.min(scale, -g / dg);
  else if (g + dg > 255) scale = Math.min(scale, (255 - g) / dg);
  if (b + db < 0) scale = Math.min(scale, -b / db);
  else if (b + db > 255) scale = Math.min(scale, (255 - b) / db);
  data[k] = r + dr * scale;
  data[k + 1] = g + dg * scale;
  data[k + 2] = b + db * scale;
}

// Interpolate only the pressure. A chord crossing a white piano key
// should never smear it onto a black one. Extend the first and last
// sample by half a cell, as in the texture sampler.
export function tint({ data, width, height }, pressure, w, h) {
  const step = w / width;
  let k = 0;
  for (let row = 0; row < height; row++) {
    const y = clamp(((row + 0.5) * h) / height - 0.5, 0, h - 1),
      j = Math.floor(y);
    const v = y - j,
      stride = j + 1 < h ? w : 0;
    let x = 0,
      left = pressure[j * w] + (pressure[j * w + stride] - pressure[j * w]) * v;
    for (let i = 0; i <= w; i++) {
      const index = j * w + Math.min(w - 1, i);
      const right = pressure[index] + (pressure[index + stride] - pressure[index]) * v;
      const end = Math.min(width, Math.round((i + 0.5) / step));
      // Skip a span when even the largest turn rounds to zero.
      if (Math.abs(left) < 0.001 && Math.abs(right) < 0.001) {
        k += (end - x) * 4;
        x = end;
        left = right;
        continue;
      }
      const slope = (right - left) * step;
      let gain = left + (right - left) * ((x + 0.5) * step + 0.5 - i);
      for (; x < end; x++, k += 4, gain += slope) {
        turn(data, k, gain);
      }
      left = right;
    }
  }
}

// Canvas hasn't got a 3D sampler. Sample the same volume on a small
// copy of each moving plate, keeping the full resolution drawing sharp.
export function paperPainter(sound, seed) {
  const page = document.createElement('canvas');
  const w = (page.width = width * 6),
    h = (page.height = height * 6);
  const small = page.getContext('2d', { willReadFrequently: true });
  const boards = new Map();
  const pressure = new Float32Array(w * h);
  return function paint(c, name) {
    if (!sound.active || (MIDWINTER_QA && window.testMute?.includes?.('pigment'))) return;
    if (!boards.has(name)) {
      if (boards.size > 2) boards.delete(boards.keys().next().value);
      boards.set(name, paperVolume(makeBoard(sound.mold, name, seed), w, h));
    }
    const map = boards.get(name);
    small.drawImage(c.canvas, 0, 0, w, h);
    const frame = small.getImageData(0, 0, w, h);
    paperPressure(frame.data, map, sound.stroke.pixels, pressure);
    const full = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
    tint(full, pressure, w, h);
    c.putImageData(full, 0, 0);
  };
}

export function paperMusic(nets, seed) {
  const sound = new Overtones(nets, seed);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = paperPainter(sound, seed);
  return {
    stroke: sound.stroke,
    play(t, music) {
      sound.step(t, music, reduce.matches || (MIDWINTER_QA && window.testMute?.includes?.('overtones')));
    },
    paint(paper, name) {
      if (!sound.active) return;
      paint(paper.c, name);
      const previous = paper.motion.sample()?.source;
      if (previous && !paper.fixed) paint(paper.layer, previous);
      return sound;
    },
  };
}
