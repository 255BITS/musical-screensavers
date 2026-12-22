import { chords, even, high, outlines, tiles } from '../tessera-tiles.js';
import { inkwork, tall, wide } from '../tessera-ink.js';

const names = ['bird', 'cat', 'butterfly', 'lizard', 'pegasus'];
const inks = [
  ['#f4e7c8', '#cf9a5c', '#14306e', '#188390', '#e8502a', '#f5b445'],
  ['#fbdcc4', '#ee8a70', '#07505a', '#189a86', '#ffb02c', '#f2a765'],
  ['#daf0df', '#6ec2a5', '#64102c', '#b9263f', '#ffc044', '#f5bd55'],
];
const { sin, cos, PI, floor, abs } = Math;
const straight = chords.flat();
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
  const made = { shape, pattern: null };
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

// Two animals in one plane, inked once. A band of plain diamonds runs across
// and turns one pair into the next, and some fly a round and come home.
export function tessera({ c, w, h, t, a, b, d, m, design, cache, punch, lightBands }) {
  const coat = (cache.coat ??= inks[floor(abs(17 * design[2])) % inks.length]);
  const plates = (cache.plates ??= {});
  const size = 150 + 10 * sin(0.09 * t);
  const turns = t / 17,
    pair = floor(turns),
    run = (turns - pair) * 17;
  const get = (i) => (plates[names[i % names.length]] ??= plate(names[i % names.length], coat));
  const now = get(pair),
    next = get(pair + 1);
  for (const one of [now, next])
    if (!one.pattern) for (let i = one === now ? 40 : 1; i && !one.pattern; i--) one.step();
  const reach = w / size + 1.5,
    band = 1.7;
  const front = run < 9 ? 99 : reach + band - ((run - 9) / 8) * (2 * reach + 2 * band);
  const ox = 0.13 * t + design[1],
    oy = 0.05 * t;
  c.save();
  c.scale(size, -size);
  // The place of a tile on the paper, and how far it has grown there.
  const grown = (x) => {
    const u = Math.min(1, Math.max(0, (abs(x - front) - 0.1) / band));
    return u * u * (3 - 2 * u);
  };
  const field = (plate, from, to) => {
    if (!plate.pattern || to <= from) return;
    c.save();
    c.beginPath();
    c.rect(from, -(h + 220) / size, to - from, (2 * h + 440) / size);
    c.clip();
    c.translate(-ox, -oy);
    c.fillStyle = plate.pattern;
    c.fillRect(from + ox, oy - (h + 220) / size, to - from, (2 * h + 440) / size);
    c.restore();
  };
  field(now, -reach - 1, Math.min(front, reach + 1));
  field(next.pattern ? next : now, Math.max(front, -reach - 1), reach + 1);
  const edge = (side, x, y, open) => {
    c.beginPath();
    straight.forEach(([p, q], i) => {
      // Neighbors ask at the same point, so that they share the answer.
      const [u, v] = (open || x + p < front ? now : next).shape[side][i],
        k = open ?? grown(x + p);
      c.lineTo(x + p + k * (u - p), y + q + k * (v - q));
    });
    c.closePath();
  };
  // Tiles around the front, plain, and the golden wire of all.
  const cx = 2 * floor(ox / 2),
    cy = 2 * high * floor(oy / (2 * high));
  c.lineWidth = 0.022 + 0.012 * punch[0];
  c.strokeStyle = coat[5];
  for (let side = 1; side >= 0; side--)
    for (let i = -floor(reach / 2) - 2; i <= reach / 2 + 2; i++)
      for (let j = -4; j <= 4; j++) {
        const x = cx + 2 * i + side - ox,
          y = cy + 2 * high * j + side * high - oy;
        const near = abs(x - front) < band + 1;
        edge(side, x, y);
        if (near) {
          c.fillStyle = side ? coat[2] : coat[0];
          c.fill();
        }
        if (!side) c.stroke();
      }
  // Light falls from one side, and pools where the bass is.
  const glow = c.createRadialGradient(cos(0.2 * t), 1.2, 0.5, 0, 0, reach);
  glow.addColorStop(0, `rgba(255,240,205,${0.16 + 0.12 * m[0]})`);
  glow.addColorStop(0.4, 'rgba(10,8,30,0)');
  glow.addColorStop(1, 'rgba(4,3,18,0.72)');
  c.fillStyle = glow;
  c.fillRect(-reach, -(h + 220) / size, 2 * reach, (2 * h + 440) / size);
  // Six are out. Their places stay empty until they are back.
  const over = ['bird', 'butterfly', 'lizard'].includes(names[pair % names.length]);
  const away = run < 1 || run > 9 ? 0 : 6;
  for (let i = 0; i < away; i++) {
    const side = i % 2,
      q = Math.min(1, Math.max(0, (run - 1 - 0.35 * i) / 5.6)),
      s = 2 * PI * q * q * (3 - 2 * q);
    if (q <= 0 || q >= 1) continue;
    const home = [
      2 * Math.round(0.5 * (cx + 1.6 * reach * (i / 5 - 0.5)) + 0.2 * a[i][0]) + side,
      cy + 2 * high * ((i % 3) - 1) + side * high,
    ];
    const x = home[0] - ox,
      y = home[1] - oy;
    edge(side, x, y, 1);
    c.fillStyle = side ? '#120a18' : '#3a2016';
    c.fill();
    c.stroke();
    const lift = sin(PI * q),
      way = side ? 1 : -1,
      far = 1.1 + 0.4 * abs(b[i][1]);
    const beat = 0.75 + 0.25 * cos(9 * t + i) * lift + 0.25 * (1 - lift);
    for (const shade of [1, 0]) {
      c.save();
      c.translate(
        x + way * far * sin(s) + 0.16 * lift * shade,
        y + (1 - cos(s)) * 0.55 * (d[i][0] > 0 ? 1 : -1) - 0.2 * lift * shade
      );
      c.scale(
        (1 + 0.35 * lift) * (side || !over ? cos(s) || 0.01 : 1),
        (1 + 0.35 * lift) * (side || !over ? 1 : beat)
      );
      // Seen from above they turn. The others only look round.
      if (over && !side) c.rotate(s);
      edge(side, 0, 0, 1);
      if (shade) {
        c.fillStyle = '#02031066';
        c.fill();
      } else {
        c.translate(-side, -side * high);
        c.fillStyle = now.pattern ?? coat[side * 2];
        c.fill();
        c.lineWidth = 0.02 + 0.02 * lightBands[i];
        c.strokeStyle = coat[5];
        c.stroke();
      }
      c.restore();
    }
  }
  c.restore();
}
