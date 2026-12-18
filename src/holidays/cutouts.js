import { paper } from '../pad.js';
import { clamp, random, smooth, TAU, wrap } from '../random.js';

// Cut the fixed silhouettes only once. All moving parts use their own
// transforms, including the shutter, wheels and tiny clock hands.
const shapes = new Map();
export function scissors(c) {
  const pad = paper(c);
  c.lineCap = c.lineJoin = 'round';
  function path(color, outline, stroke = 0) {
    let cut = shapes.get(outline);
    if (!cut) {
      cut = new Path2D(outline);
      shapes.set(outline, cut);
    }
    if (stroke) {
      c.strokeStyle = color;
      c.lineWidth = stroke;
      c.stroke(cut);
    } else {
      c.fillStyle = color;
      c.fill(cut);
    }
  }
  function box(x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function polygon(color, ...a) {
    c.fillStyle = color;
    c.beginPath();
    for (let j = 0; j < a.length; j += 2) c.lineTo(a[j], a[j + 1]);
    c.fill();
  }
  function fir(x, y, s, color, ice) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path(color, 'M-3 0V-19L-34-14L-16-44L-27-41L-12-66L-19-61L0-104L19-62L12-66L26-39L16-44L34-15L3-19V0Z');
    if (ice) {
      path(
        ice,
        'M-19-61L0-104L19-62L0-78L-4-68L-7-72ZM-27-41L-15-64L0-73L16-62L26-39L4-54L0-48L-6-54ZM-34-14L-19-42L0-49L19-40L34-15L11-28L5-25L1-33L-7-26L-12-30Z'
      );
    }
    c.restore();
  }
  return { ...pad, path, box, polygon, fir };
}

export function sheet(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pad = scissors(canvas.getContext('2d'));
  pad.c.translate(width / 2, height / 2);
  paint(pad);
  return canvas;
}

export function samples(net, n, seed) {
  const rng = random(seed);
  return Array.from({ length: n }, () => net.sample(rng, 0.23));
}

// Keep the snow tied to the sky when the camera moves. Stagger depth,
// phase and flutter with the same frost samples in each drawing.
export function flurries(net, seed) {
  const snow = samples(net, 440, seed ^ 0xf109);
  return ({ c }, air, wind, travel = 0) => {
    c.fillStyle = '#d8fcff';
    for (let i = 0; i < snow.length; i++) {
      const f = snow[i];
      const depth = clamp(0.455 + 0.425 * f[2]);
      const s = 0.88 + 2.52 * depth;
      const x =
        wrap(
          i * 727 +
            f[0] * 410 +
            s * (air.travel * 28 - travel * 0.57) +
            19 * f[3] * Math.sin(air.phase + f[4] * 5) +
            wind[1] * 21,
          2480
        ) - 1240;
      const y = wrap(i * 133 + f[1] * 266 + air.fall * (26 + s * 11 + 5 * f[7]) + wind[0] * 13, 1120) - 560;
      c.globalAlpha = (0.267 + 0.57 * depth) * smooth(0, 72, 560 - Math.abs(y));
      c.fillRect(x, y, s, s);
    }
    c.globalAlpha = 1;
  };
}

export function bauble({ c, oval, line }, x, y, s, shade) {
  line(x, y - s * 1.66, x, y - s, '#ffdc92', s * 0.15);
  oval(x, y, s, s, shade);
  oval(x - s * 0.285, y - s * 0.386, s * 0.31, s * 0.264, '#fff5daaa');
  c.fillStyle = '#ffdc92';
  c.fillRect(x - s * 0.246, y - s * 1.21, s * 0.492, s * 0.348);
}

export function star({ c }, x, y, size, color, angle = 0) {
  c.beginPath();
  c.fillStyle = color;
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10 + angle;
    const r = size * (i % 2 ? 0.44 : 1);
    c.lineTo(x + r * Math.sin(a), y - r * Math.cos(a));
  }
  c.fill();
}
