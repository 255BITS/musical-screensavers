import { TAU, clamp, smooth } from '../random.js';
import { livery } from './encounters.js';

const { sin, cos } = Math;
const tile = 90;

// The same act in flat color: it shows its stripes on a chequered floor, takes
// on the floor in one wave until only an eye is left, gives a crab a fright, and
// swims on.
export function cuttle({ c, w, clock, m, design, punch, colors, rect, oval, gradient }) {
  const { partner, direction: side } = livery(design);
  const round = 13,
    t = clock % round,
    away = smooth(9.8, 12.6, t),
    cloak = clock > round ? 1 - smooth(0.2, 1.8, t) + smooth(4, 6, t) : smooth(4, 6, t),
    flat = smooth(5.6, 6.6, t) * (1 - smooth(9.4, 9.9, t));
  const wide = Math.max(w, 900) / 2 + 700;
  const scroll = side * away * 10 * tile;
  // The floor, and the same floor again wherever an animal wears it.
  const floor = (dx, dy, box) => {
    for (let j = Math.floor((box[1] - dy) / tile) - 1; j * tile + dy < box[3]; j++)
      for (let i = Math.floor((box[0] - dx) / tile) - 1; i * tile + dx < box[2]; i++)
        rect(i * tile + dx, j * tile + dy, tile + 1, tile + 1, (i + j) & 1 ? '#0a1218' : '#77766a');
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
    oval(
      px + 26 - 10 * flat,
      py + 50 - 34 * flat,
      210 * size,
      70 * size,
      `rgba(4,20,34,${0.4 - 0.16 * flat})`,
    );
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
    c.ellipse(
      px + face * size * 105,
      py,
      66 * size,
      52 * size,
      0,
      ...(face > 0 ? [0, TAU, false] : [TAU, 0, true]),
    );
    for (let k = 0; k < 5; k++) {
      const dy = (k - 2) * 19 * size,
        end = (250 - 9 * (k - 2) ** 2 + 30 * clamp(m[k])) * size;
      c.moveTo(px + face * 130 * size, py + dy - 10 * size);
      c.quadraticCurveTo(
        px + face * 200 * size,
        py + dy,
        px + face * end,
        py + dy * 1.7 + 12 * sin(clock + k),
      );
      c.quadraticCurveTo(
        px + face * 190 * size,
        py + dy + 18 * size,
        px + face * 130 * size,
        py + dy + 10 * size,
      );
      c.closePath();
    }
    c.clip('nonzero');
    const box = [px - 300 * size, py - 130 * size, px + 300 * size, py + 130 * size];
    rect(box[0], box[1], 600 * size, 260 * size, gradient(0, py - 90, 0, py + 90, colors[1], colors[0]));
    for (let k = 0; k < 9; k++) {
      c.fillStyle = k % 2 ? '#8f7a55' : colors[2];
      const at = px + size * (((k * 70 + 60 * clock) % 630) - 315);
      c.fillRect(at, py - 110 * size, 26 * size, 220 * size);
    }
    // The ground runs over it from the tail to the tips of the arms, behind a
    // bright line. The tiles on it swell with its breath.
    const front = px + face * size * (560 * clamp(cloak) - 260),
      tail = px - face * 300 * size;
    if (cloak > 0.01) {
      c.save();
      c.beginPath();
      c.rect(Math.min(tail, front), box[1], Math.abs(front - tail), box[3] - box[1]);
      c.clip();
      floor(0, -9 - 4 * sin(1.1 * clock + i) - 14 * (1 - flat), box);
      rect(
        box[0],
        box[1],
        600 * size,
        260 * size,
        gradient(0, py - 80, 0, py + 90, 'rgba(255,250,225,0.16)', 'rgba(4,20,34,0.3)'),
      );
      c.restore();
      if (cloak < 0.99) {
        rect(front - face * 14 - 16, box[1], 32, 260 * size, colors[1]);
        rect(front - 5, box[1], 10, 260 * size, '#fffdf0');
      }
    }
    c.restore();
    // The eye stays, but for a blink.
    const ex = px + face * 105 * size,
      ey = py - 8 * size,
      r = 26 * size,
      open = 1 - smooth(0.985, 0.999, sin(1.1 * clock + 2 * i));
    if (open < 0.1) continue;
    oval(ex, ey, r, r * 0.62 * open, flat > 0.5 ? '#87683c' : '#a9561c');
    c.strokeStyle = '#0a1016';
    c.lineWidth = (9 + 5 * punch[0]) * size;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (let k = 0; k <= 20; k++) {
      const q = k / 10 - 1;
      c.lineTo(ex + 0.66 * r * q, ey - open * r * 0.2 * cos(q * TAU));
    }
    c.stroke();
    oval(ex - 0.3 * r, ey - 0.26 * r * open, 0.08 * r, 0.07 * r * open, '#dfeeea');
  }
  // The crab takes the first one for a rock, until the rock looks at it.
  const steps = t - 5.6;
  if (steps > 0 && steps < 4.4) {
    const [, x, y, size] = cast[0],
      up = smooth(2, 2.1, steps) * (1 - smooth(3, 3.2, steps)),
      hop = clamp((steps - 2.1) / 0.6),
      cx = x + side * (steps < 2 ? -620 + 270 * steps : -80 + 300 * hop + 700 * smooth(3.2, 4.4, steps)),
      cy = y + 160 - 170 * smooth(0.7, 1.6, steps) + 150 * hop - 440 * hop * (1 - hop);
    c.strokeStyle = '#3a1512';
    c.lineCap = 'round';
    c.lineWidth = 6 * size;
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const sway = 7 * sin(14 * steps + 2 * k + s) * (1 - up);
        c.beginPath();
        c.moveTo(cx + s * 22 * size, cy);
        c.quadraticCurveTo(
          cx + s * 52 * size,
          cy - 22 * size,
          cx + s * (40 + 11 * k) * size + sway,
          cy + (32 - 7 * k) * size,
        );
        c.stroke();
      }
    // Dark and thorny, with two beads for eyes.
    c.lineWidth = 3 * size;
    for (let k = 0; k < 11; k++) {
      const a = Math.PI * (1 + (k + 0.5) / 11);
      c.beginPath();
      c.moveTo(cx + 30 * size * cos(a), cy + 18 * size * sin(a));
      c.lineTo(cx + (46 + 5 * (k % 2)) * size * cos(a), cy + (32 + 6 * (k % 2)) * size * sin(a));
      c.stroke();
    }
    oval(cx, cy, 36 * size, 22 * size, '#2a100f');
    for (const s of [-1, 1]) {
      oval(cx + s * 44 * size, cy + (10 - 50 * up) * size, 13 * size, 9 * size, '#4a231a');
      oval(cx + s * 11 * size, cy - 15 * size, 3 * size, 3 * size, '#050406');
      oval(cx + s * 11 * size - 1, cy - 16 * size, size, size, '#8fb0a8');
    }
  }
  rect(-wide, -700, 2 * wide, 1400, gradient(0, -450, 0, 450, 'rgba(2,30,40,0.85)', 'rgba(2,16,26,0.2)'));
}
