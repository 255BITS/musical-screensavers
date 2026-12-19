import { Overtones, makeBoard, width, height, depth, taps } from './overtones.js';
import { clamp } from '../random.js';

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
      boards.set(name, makeBoard(sound.mold, name, seed));
    }
    const { tone, time } = boards.get(name);
    small.drawImage(c.canvas, 0, 0, w, h);
    const frame = small.getImageData(0, 0, w, h);
    const data = frame.data;
    for (let i = 0; i < w * h; i++) {
      const j = 4 * i;
      const r = data[j],
        g = data[j + 1],
        b = data[j + 2];
      const energy = 0.25 * r + 0.61 * g + 0.14 * b;
      const z = Math.min(depth - 1, Math.round((energy * (depth - 1)) / 255));
      const k = 4 * (Math.floor((i % w) / 6) + width * (Math.floor(i / (6 * w)) + height * z));
      let heat = 0,
        glint = 0;
      for (let lane = 0; lane < 3; lane++) {
        const m = 4 * (lane * taps + Math.round((time[k + lane] * (taps - 1)) / 255));
        const p = (sound.pixels[m] * (0.27 + (0.82 * tone[k + lane]) / 255)) / 255;
        heat += p;
        glint += p * (1 - lane);
      }
      const gain = (clamp(energy / 42) * 0.83) / (1 + 0.52 * heat);
      data[j] = (r * heat + energy * 0.31 * glint) * gain;
      data[j + 1] = g * heat * 0.91 * gain;
      data[j + 2] = (b * heat - energy * 0.37 * glint) * gain;
      data[j + 3] = 255;
    }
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
