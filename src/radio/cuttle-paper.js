import { TAU, clamp, smooth } from '../random.js';
import { livery } from './encounters.js';

const { sin, cos } = Math;
const tile = 90;

// The same act in flat color: it shows its stripes on a chequered floor, takes
// on the floor tile by tile until only an eye is left, and swims on.
export function cuttle({ c, w, clock, m, design, punch, colors, rect, oval, gradient }) {
  const { partner, direction: side } = livery(design);
  const round = 13,
    t = clock % round,
    away = smooth(9.6, 12.4, t),
    cloak = clock > round ? 1 - smooth(0.4, 1.6, t) + smooth(5, 6.6, t) : smooth(5, 6.6, t),
    flat = smooth(6.4, 7.3, t) * (1 - smooth(9.4, 9.9, t)),
    slip = t > 5 && t < 6.9 ? 1 : 0;
  const wide = Math.max(w, 900) / 2 + 700;
  const scroll = side * away * 10 * tile;
  // The floor, and the same floor again wherever an animal wears it.
  const floor = (dx, dy, box) => {
    for (let j = Math.floor((box[1] - dy) / tile) - 1; j * tile + dy < box[3]; j++)
      for (let i = Math.floor((box[0] - dx) / tile) - 1; i * tile + dx < box[2]; i++)
        rect(i * tile + dx, j * tile + dy, tile + 1, tile + 1, (i + j) & 1 ? '#17384c' : '#b9b7a4');
  };
  floor(-scroll, 0, [-wide, -700, wide, 700]);
  const cast = partner
    ? [
        [0, -230, 90, 1],
        [1, 280, -150, 0.8],
      ]
    : [[0, -40 * side, 30, 1.6]];
  for (const [i, x, y, size] of cast) {
    const face = side * (i ? -1 : 1),
      px = x + 30 * sin(0.5 * clock + i) * (1 - flat),
      py = y + 20 * sin(0.8 * clock + 2 * i) * (1 - flat) - 40 * sin(Math.PI * away);
    if (flat < 0.98) oval(px + 26, py + 50, 210 * size, 70 * size, `rgba(4,20,34,${0.4 * (1 - flat)})`);
    c.save();
    c.beginPath();
    // Mantle with a waving hem, head, and arms in a bunch.
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * TAU,
        wave = 1 + 0.05 * sin(9 * a - 4 * clock) * (1 - flat);
      const q = [px + face * size * (-70 + 165 * cos(a)), py + size * 78 * wave * sin(a)];
      if (k) c.lineTo(...q);
      else c.moveTo(...q);
    }
    c.closePath();
    c.moveTo(px + face * size * 170, py);
    // Wound the same way as the mantle, so that the two are one shape.
    c.ellipse(px + face * size * 105, py, 66 * size, 52 * size, 0, ...(face > 0 ? [0, TAU, false] : [TAU, 0, true]));
    for (let k = 0; k < 5; k++) {
      const dy = (k - 2) * 19 * size,
        end = (250 - 9 * (k - 2) ** 2 + 30 * clamp(m[k])) * size;
      c.moveTo(px + face * 130 * size, py + dy - 10 * size);
      c.quadraticCurveTo(px + face * 200 * size, py + dy, px + face * end, py + dy * 1.7 + 12 * sin(clock + k));
      c.quadraticCurveTo(px + face * 190 * size, py + dy + 18 * size, px + face * 130 * size, py + dy + 10 * size);
      c.closePath();
    }
    c.clip('nonzero');
    const box = [px - 300 * size, py - 130 * size, px + 300 * size, py + 130 * size];
    rect(box[0], box[1], 600 * size, 260 * size, gradient(0, py - 90, 0, py + 90, colors[1], colors[0]));
    for (let k = 0; k < 9; k++) {
      c.fillStyle = k % 2 ? '#fff1d2' : colors[2];
      const at = px + size * (((k * 70 + 60 * clock) % 630) - 315);
      c.fillRect(at, py - 110 * size, 26 * size, 220 * size);
    }
    // Tile by tile it becomes the ground, first a little out of place.
    c.globalAlpha = clamp(cloak);
    if (cloak > 0.01) floor(slip * 34 * (1 - flat), slip * 26 * (1 - flat), box);
    c.globalAlpha = 1;
    c.restore();
    // The eye stays, but for a blink.
    const ex = px + face * 105 * size,
      ey = py - 8 * size,
      r = 30 * size,
      open = 1 - smooth(0.985, 0.999, sin(1.1 * clock + 2 * i));
    if (open < 0.1) continue;
    oval(ex, ey, r, r * 0.8 * open, flat > 0.5 ? '#6f7f7c' : '#f0b64a');
    c.strokeStyle = '#0a1016';
    c.lineWidth = (9 + 5 * punch[0]) * size;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (let k = 0; k <= 20; k++) {
      const q = k / 10 - 1;
      c.lineTo(ex + 0.66 * r * q, ey - open * r * 0.2 * cos(q * TAU));
    }
    c.stroke();
    oval(ex - 0.3 * r, ey - 0.36 * r * open, 0.17 * r, 0.14 * r * open, '#ffffff');
  }
  rect(-wide, -700, 2 * wide, 1400, gradient(0, -450, 0, 450, 'rgba(6,74,120,0.75)', 'rgba(6,40,70,0.12)'));
}
