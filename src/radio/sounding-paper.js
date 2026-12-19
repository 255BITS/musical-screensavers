import { Overtones, makeBoard, width, height, depth, taps } from './overtones.js';
import { clamp, mix } from '../random.js';

// Cache the two spatial interpolations of each learned volume on entry.
// The image moves, so its brightness (the third axis) stays live. A
// highlight crossing a layer boundary used to skip part of the wave.
export function paperVolume({ time, tone }, w, h) {
  const map = new Float32Array(w * h * depth * 6);
  let pos = 0;
  for (let j = 0; j < h; j++) {
    const v = clamp(((j + 0.5) * height) / h - 0.5, 0, height - 1);
    const y = Math.min(height - 2, Math.floor(v));
    for (let i = 0; i < w; i++) {
      const u = clamp(((i + 0.5) * width) / w - 0.5, 0, width - 1);
      const x = Math.min(width - 2, Math.floor(u));
      for (let k = 0; k < depth; k++) {
        const corner = 4 * (x + width * (y + height * k));
        for (let ch = 0; ch < 6; ch++) {
          const field = ch < 3 ? time : tone;
          const a = corner + (ch % 3);
          const b = a + 4 * width;
          const value =
            mix(mix(field[a], field[a + 4], u - x), mix(field[b], field[b + 4], u - x), v - y) / 255;
          map[pos++] = ch < 3 ? (taps - 1) * value : 0.27 + 0.82 * value;
        }
      }
    }
  }
  return map;
}

// Sample a continuous arrival time along each string. Clamp both taps
// to the same voice even at the last sample of the last lane.
export function paperGlow(data, map, voices) {
  for (let j = 0; j < data.length; j += 4) {
    const r = data[j],
      g = data[j + 1],
      b = data[j + 2];
    const energy = 0.25 * r + 0.61 * g + 0.14 * b;
    const level = (energy * (depth - 1)) / 255;
    const z = Math.min(depth - 2, Math.floor(level));
    const k = ((j / 4) * depth + z) * 6;
    let heat = 0,
      glint = 0;
    for (let lane = 0; lane < 3; lane++) {
      const at = k + lane;
      const t = mix(map[at], map[at + 6], level - z);
      const gain = mix(map[at + 3], map[at + 9], level - z);
      const sample = Math.min(taps - 2, Math.floor(t));
      const m = 4 * (lane * taps + sample);
      const p = (mix(voices[m], voices[m + 4], t - sample) * gain) / 255;
      heat += p;
      glint += p * (1 - lane);
    }
    const gain = (clamp(energy / 42) * 0.83) / (1 + 0.52 * heat);
    data[j] = (r * heat + energy * 0.31 * glint) * gain;
    data[j + 1] = g * heat * 0.91 * gain;
    data[j + 2] = (b * heat - energy * 0.37 * glint) * gain;
    data[j + 3] = 255;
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
  return function paint(c, name) {
    if (!sound.active) return;
    if (!boards.has(name)) {
      if (boards.size > 2) boards.delete(boards.keys().next().value);
      boards.set(name, paperVolume(makeBoard(sound.mold, name, seed), w, h));
    }
    const map = boards.get(name);
    small.drawImage(c.canvas, 0, 0, w, h);
    const frame = small.getImageData(0, 0, w, h);
    paperGlow(frame.data, map, sound.pixels);
    small.putImageData(frame, 0, 0);
    c.save();
    c.resetTransform();
    c.globalAlpha = 0.76;
    c.globalCompositeOperation = 'screen';
    c.drawImage(page, 0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  };
}

export function paperMusic(nets, seed) {
  const sound = new Overtones(nets, seed);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = paperPainter(sound, seed);
  return (t, music, paper, name) => {
    if (!sound.step(t, music, reduce.matches || (MIDWINTER_QA && window.testMute?.includes?.('overtones'))))
      return;
    paint(paper.c, name);
    const previous = paper.motion.sample()?.source;
    if (previous && !paper.fixed) paint(paper.layer, previous);
    return sound;
  };
}
