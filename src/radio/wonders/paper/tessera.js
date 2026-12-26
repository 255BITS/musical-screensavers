import { DataUtils } from 'three';
import { smooth } from '../../../random.js';
import { freedAt, landed, nest, nextPhase, round, seatOf, swap, wallAt } from '../tessera-story.js';
import { even, outlines, tiles } from '../tessera-tiles.js';
import { inkwork, tall, wide } from '../tessera-ink.js';
import { across, formTall, formWide, formwork, upwards } from '../tessera-forms.js';

const names = ['bird', 'cat', 'butterfly', 'lizard', 'horse'];
const inks = [
  ['#f4e7c8', '#cf9a5c', '#14306e', '#188390', '#e8502a', '#f5b445'],
  ['#fbdcc4', '#ee8a70', '#07505a', '#189a86', '#ffb02c', '#f2a765'],
  ['#daf0df', '#6ec2a5', '#64102c', '#b9263f', '#ffc044', '#f5bd55'],
];
const { sin, cos, floor, abs } = Math;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// The repeating rectangle of one pair, inked and colored, and its outlines.
function plate(name, coat) {
  const shape = outlines(tiles[name]).map((side) => side.map(even).flat());
  const colors = coat.map(rgb);
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = tall;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = coat[2];
  c.fillRect(0, 0, wide, tall);
  c.fillStyle = coat[0];
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      c.setTransform(wide / 2, 0, 0, wide / 2, i * wide, j * tall);
      c.beginPath();
      for (const [x, y] of shape[0]) c.lineTo(x, y);
      c.fill();
    }
  const work = inkwork(name);
  const made = { name, shape, pattern: null };
  made.step = () => {
    const { done, value } = work.next();
    if (!done) return;
    const image = c.getImageData(0, 0, wide, tall),
      d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      const pale = d[i] > (colors[0][0] + colors[2][0]) / 2,
        [line, part, spot] = [value[i] / 255, value[i + 1] / 255, value[i + 2] / 255];
      for (let k = 0; k < 3; k++) {
        let v = d[i + k];
        v += (colors[pale ? 1 : 3][k] - v) * part;
        v += (colors[4][k] - v) * spot;
        d[i + k] = v + ((pale ? colors[2][k] * 0.4 : colors[5][k]) - v) * line;
      }
    }
    c.putImageData(image, 0, 0);
    made.pattern = c.createPattern(canvas, 'repeat');
    made.pattern.setTransform(new DOMMatrix([2 / wide, 0, 0, 2 / wide, 0, 0]));
  };
  return made;
}

// The form of one animal, laid out in the small tiles of another: pale, and in gold.
function giant(name, coat) {
  const work = formwork(name),
    [w, h] = [formWide / 2, formTall / 2],
    colors = coat.map(rgb),
    made = { drawing: null, sheets: new Map() };
  const sheet = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext('2d');
  };
  made.step = () => {
    const { done, value } = work.next();
    if (!done) return;
    const c = sheet(),
      image = c.createImageData(w, h),
      d = image.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          j = 4 * (4 * y * w + 2 * x),
          edge = DataUtils.fromHalfFloat(value.edge[i]) / (across / w);
        const [line, part, spot] = [0, 1, 2].map((k) => value.ink[j + k] / 255);
        for (let k = 0; k < 3; k++) {
          let v = 255 + (colors[1][k] - 255) * part;
          v += (colors[4][k] - v) * spot;
          d[4 * i + k] = v + (colors[2][k] * 0.4 - v) * line;
        }
        d[4 * i + 3] = 255 * Math.min(1, Math.max(0, edge + 0.5));
      }
    c.putImageData(image, 0, 0);
    made.drawing = c.canvas;
  };
  made.in = (one, gold) => {
    const key = one.name + gold;
    if (!made.sheets.has(key)) {
      const c = sheet(),
        { slip } = seatOf(name);
      c.setTransform(w / across, 0, 0, h / upwards, w / 2, h / 2);
      c.scale(1 / nest, 1 / nest);
      c.translate(-slip[0], -slip[1]);
      c.fillStyle = one.pattern;
      c.fillRect(-nest * 2, -nest * 2, nest * 4, nest * 4);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = gold ? 0.72 : 0.6;
      c.fillStyle = gold ? '#ffc94e' : coat[0];
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'multiply';
      c.drawImage(made.drawing, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(made.drawing, 0, 0);
      made.sheets.set(key, c.canvas);
    }
    return made.sheets.get(key);
  };
  // What one sees through the hole it leaves.
  made.hole = () => {
    if (!made.sky) {
      const c = sheet(),
        air = c.createLinearGradient(0, h * 1.08, 0, -h * 0.08);
      airs.forEach((stop) => air.addColorStop(...stop));
      c.fillStyle = air;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(made.drawing, 0, 0);
      made.sky = c.canvas;
    }
    return made.sky;
  };
  return made;
}
// The sky, and the sea under it.
const airs = [
  [0, '#27418f'],
  [0.36, '#b98fb4'],
  [0.62, '#ffd9a6'],
  [0.63, '#1c8f98'],
  [1, '#062a42'],
];
const lay = (c, image) => c.drawImage(image, -across / 2, -upwards / 2, across, upwards);

// The one we follow leaves the wall. Its wall is, from further off, a larger animal; it
// flies home into the eye of it, and then the large one leaves the wall.
export function tessera({ c, w, h, t, m, design, cache, punch, meter }) {
  const coat = (cache.coat ??= inks[floor(abs(17 * design[2])) % inks.length]);
  const plates = (cache.plates ??= {});
  const last = cache.time ?? 8.8;
  const from = last % round;
  const time = (cache.time = last - from + nextPhase(from, Math.max(0, t - (cache.t ?? t)), meter.activity));
  cache.t = t;
  const level = floor(time / round),
    phase = time % round,
    early = phase < swap;
  const get = (i) => {
    const name = names[Math.max(0, i) % names.length];
    return (plates[name] ??= plate(name, coat));
  };
  const forms = (cache.forms ??= {});
  const form = (i) => {
    const name = names[Math.max(0, i) % names.length];
    return (forms[name] ??= giant(name, coat));
  };
  const before = get(level - 1),
    now = get(level),
    next = get(level + 1);
  const me = form(level),
    big = early ? me : form(level + 1),
    small = early ? before : now;
  for (const one of [before, now, me, form(level + 1), next])
    if (!one.pattern && !one.drawing) {
      const all = one === before || one === now;
      for (let i = all ? 40 : 1; i && !one.pattern; i--) one.step();
      if (!all) break;
    }
  const { size, middle, open, seen } = wallAt(phase),
    seat = seatOf(names[(level + 1) % names.length]),
    slip = early ? seatOf(names[level % names.length]).slip : seat.slip,
    reach = w / h + 1;
  c.save();
  c.scale(h / 3, -h / 3);
  const air = c.createLinearGradient(0, 3, 0, -3);
  airs.forEach((stop) => air.addColorStop(...stop));
  c.fillStyle = air;
  c.fillRect(-3 * reach, -4, 6 * reach, 8);
  c.fillStyle = '#fff3d2';
  c.beginPath();
  c.arc(2.4, 0.1, 0.45, 0, 7);
  c.fill();
  const ring = (shape) => {
    c.moveTo(...shape[0]);
    for (const [x, y] of shape) c.lineTo(x, y);
    c.closePath();
  };
  const cloth = (one, k) => {
    if (!one.pattern) return;
    c.save();
    c.scale(k, k);
    c.fillStyle = one.pattern;
    c.fill();
    c.restore();
  };
  if (open < 1 && small.pattern && big.drawing) {
    const [x, y] = seat.at.map((v) => -v * middle * size);
    c.save();
    c.globalAlpha = 1 - open;
    c.translate(x, y);
    c.scale(size, size);
    const [a, b] = [(3 * reach) / size + 1, 4 / size + 1];
    // Through an empty place one sees the sky.
    c.beginPath();
    c.rect(-a, -b, 2 * a, 2 * b);
    if (!early && phase < landed)
      ring(small.shape[0].map(([u, v]) => [u / nest + seat.at[0], v / nest + seat.at[1]]));
    c.clip('evenodd');
    c.save();
    c.scale(1 / nest, 1 / nest);
    c.translate(-slip[0], -slip[1]);
    c.beginPath();
    c.rect(-2 * a * nest, -2 * b * nest, 4 * a * nest, 4 * b * nest);
    cloth(small, 1);
    c.restore();
    // All but the large animal turns to one deep color.
    c.globalAlpha *= 0.88 * seen;
    c.fillStyle = coat[2];
    c.fillRect(-a, -b, 2 * a, 2 * b);
    if (early) {
      c.globalAlpha = Math.min(1, 1.6 * (1 - open));
      lay(c, big.hole());
    } else {
      c.globalAlpha = seen;
      lay(c, big.in(small, 0));
      c.globalAlpha = smooth(landed, landed + 2, phase);
      if (c.globalAlpha) lay(c, big.in(small, 1));
    }
    c.restore();
  }
  if (open > 0.38 && now.pattern) {
    c.save();
    c.globalAlpha = smooth(0.38, 0.88, open);
    c.beginPath();
    c.rect(-reach * 3, -4, 6 * reach, 8);
    c.ellipse(0, 0, 5.1, 3.12, 0, 0, 2 * Math.PI);
    c.clip('evenodd');
    cloth(now, 0.46);
    c.lineWidth = 0.07;
    c.strokeStyle = coat[5];
    c.stroke();
    c.restore();
  }
  if (phase < landed) {
    const free = freedAt(phase),
      from = early ? size : size / nest,
      home = early ? [0, 0] : seat.at.map((v) => v * (1 - middle) * size),
      aside = smooth(11.2, 13.8, phase),
      wide = 1.8 - 1.2 * aside;
    c.save();
    c.translate(
      home[0] + (sin(0.6 * t) * (1 - 0.7 * aside) - 4 * aside - home[0]) * free,
      home[1] + (0.4 * sin(0.8 * t) + 0.7 * aside - home[1]) * free,
    );
    c.rotate(0.18 * free * cos(0.7 * t));
    const k = from * (wide / from) ** free;
    c.scale(k, k * (1 - 0.1 * free * (0.5 + 0.5 * sin(6 * t))));
    if (before.pattern && me.drawing) lay(c, me.in(before, 1));
    c.restore();
  }
  c.restore();
}
