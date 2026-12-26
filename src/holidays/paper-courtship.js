import { mix, smooth, TAU } from '../random.js';
import { meet, poses } from './courtship-poses.js';
import { mirror, sheet } from './paper-tools.js';

const { sin } = Math;
const cycle = 52,
  level = 95,
  size = 150;

// The same birds as on the big stage, cut from paper: a white swan, the black
// one that is its reflection until it comes up, and their gray young.
export function courtship({ entry, fields, rng, stroke }) {
  const shore = sheet(2600, 160, (c) => {
    c.fillStyle = '#3b1236';
    for (let x = 0; x < 2600; x += 11) {
      const h = 26 + 34 * rng() ** 2 + 22 * sin(x * 0.004) ** 2;
      c.beginPath();
      c.moveTo(x - 12, 160);
      c.lineTo(x, 130 - h);
      c.lineTo(x + 12, 160);
      c.fill();
    }
    c.fillRect(0, 128, 2600, 32);
  });
  const moon = sheet(620, 620, (c) => {
    const g = c.createRadialGradient(270, 240, 60, 310, 310, 300);
    g.addColorStop(0, '#ffd58e');
    g.addColorStop(1, '#f0944e');
    c.fillStyle = g;
    c.beginPath();
    c.arc(310, 310, 300, 0, TAU);
    c.fill();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = '#b8553a';
    for (let i = 0; i < 34; i++) {
      const v = fields[1][i];
      c.globalAlpha = 0.07 + 0.05 * v[3];
      c.beginPath();
      c.ellipse(290 + 190 * v[0], 270 + 200 * v[1], 50 + 40 * v[2], 34 + 22 * v[4], v[5] * 3, 0, TAU);
      c.fill();
    }
  });
  const sky = document.createElement('canvas').getContext('2d', { alpha: false });
  const lights = fields[2].slice(0, entry.phase === 'day' ? 24 : 15).map((v) => [rng(), rng(), rng(), v]);

  function swan(c, x, side, heart, bow, wing, young = 0, black = false, up = 1) {
    const [light, shade, dark, bill] = young
      ? ['#c9b6bd', '#ab95a4', '#7d687f', '#3b3040']
      : black
        ? ['#2c2540', '#463b60', '#15101f', '#e5262f']
        : ['#fff7f4', '#e6d3e6', '#b99bc9', '#ff7422'];
    const k = young || 1;
    c.save();
    const water = level + (young ? 14 : 0);
    // Hidden up to the water line.
    c.beginPath();
    c.rect(x - 700, water - 900, 1400, 908);
    c.clip();
    c.translate(x, water + (1 - up) * 2.4 * size * k);
    c.scale(-side * size * k, -size * k);
    const at = poses.rest.map(([u, v], i) => {
      const a = mix(u, poses.heart[i][0], heart),
        b = mix(v, poses.heart[i][1], heart);
      return [mix(a, poses.bow[i][0], bow), mix(b, poses.bow[i][1], bow)];
    });
    const body = c.createLinearGradient(0, 0.75, 0, -0.05);
    body.addColorStop(0, light);
    body.addColorStop(1, dark);
    c.fillStyle = body;
    c.beginPath();
    c.moveTo(-1.46, 0.74);
    c.quadraticCurveTo(-1.2, 0.52, -1, 0.66);
    c.bezierCurveTo(-0.6, 0.78, -0.3, 0.74, 0.2, 0.72);
    c.bezierCurveTo(0.75, 0.7, 1.04, 0.5, 1.02, 0.2);
    c.bezierCurveTo(0.95, -0.1, -0.8, -0.1, -1.1, 0.3);
    c.quadraticCurveTo(-1.25, 0.46, -1.46, 0.62);
    c.fill();
    // The neck gets thinner toward the head.
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = light;
    const path = [];
    for (let i = 0; i < 8; i++)
      for (let k = 0; k < 6; k++) {
        const p = k / 6,
          [a, b, d, e] = [at[Math.max(0, i - 1)], at[i], at[i + 1], at[i + 2]];
        const f = (n) =>
          0.5 *
          (2 * b[n] +
            (d[n] - a[n]) * p +
            (2 * a[n] - 5 * b[n] + 4 * d[n] - e[n]) * p * p +
            (3 * b[n] - a[n] - 3 * d[n] + e[n]) * p ** 3);
        path.push([f(0), f(1)]);
      }
    path.push(at[8]);
    for (let i = 1; i < path.length; i++) {
      const s = i / path.length;
      c.lineWidth = 0.17 + 0.26 * (1 - smooth(0, 0.35, s));
      c.beginPath();
      c.moveTo(...path[i - 1]);
      c.lineTo(...path[i]);
      c.stroke();
    }
    const [hx, hy] = at[8],
      tilt = Math.atan2(at[9][1] - hy, at[9][0] - hx);
    c.save();
    c.translate(hx, hy);
    c.rotate(tilt);
    c.fillStyle = light;
    c.beginPath();
    c.ellipse(-0.02, 0, 0.17, 0.125, 0, 0, TAU);
    c.fill();
    c.fillStyle = bill;
    c.beginPath();
    c.moveTo(0.1, 0.09);
    c.lineTo(0.42, 0);
    c.lineTo(0.1, -0.08);
    c.fill();
    c.fillStyle = '#23172b';
    c.beginPath();
    c.ellipse(0.1, 0, 0.05, 0.1, 0, 0, TAU);
    c.arc(0.03, 0.04, 0.03, 0, TAU);
    c.fill();
    c.restore();
    for (let i = 0; i < 9; i++) {
      const u = 1 - i / 8;
      const a = mix(0.1, 0.55 + 0.65 * u, wing);
      c.save();
      c.translate(0.32 - 0.75 * u, 0.44 + 0.1 * wing);
      c.rotate(-a);
      c.fillStyle = i % 2 ? light : shade;
      c.beginPath();
      c.moveTo(0.08, -0.08);
      c.quadraticCurveTo(-0.5, -0.16, -0.82 - 0.12 * u, 0.12);
      c.quadraticCurveTo(-0.4, 0.2, 0.08, 0.1);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  let family = -1;
  return (c, { t, width, height, dx, air }) => {
    const q = t % cycle;
    // Alone, a bow, then the black one swims across and comes up.
    const bow = smooth(3.5, 6, q) * (1 - smooth(9, 11, q));
    const across = smooth(11.2, 14, q) * (1 - smooth(48, 51, q));
    const up = smooth(14.2, 16.4, q) * (1 - smooth(45, 47.4, q));
    const own = smooth(12, 13.6, q) * (1 - smooth(47.6, 49.4, q));
    const heart = smooth(17.4, 20, q) * (1 - smooth(41, 43.5, q));
    const show = smooth(1, 1.8, q) * (1 - smooth(2.8, 3.6, q));
    const middle = Math.max(dx, -width / 2 + 2.75 * size);
    const beat = (side) => 0.15 * stroke.part(1, 0.3, side * 0.25);
    const round = Math.floor(t / cycle);
    if (q > 16 && q < 22 && air.level > 0.045) family = round;
    const young = (family === round ? [-1, 1] : []).map((side, i) => {
      const lag = 0.7 * i;
      return {
        side,
        x: middle + side * size * mix(1.05, meet * 0.46, smooth(26.6, 29, q)),
        seen: smooth(22 + lag, 23.8 + lag, q) * (1 - smooth(39.5, 41, q)),
        out: smooth(24.4 + lag, 25.6 + lag, q) * (1 - smooth(37.6 + lag, 39 + lag, q)),
        copy: smooth(28, 30, q) * (1 - smooth(36, 37.6, q)),
      };
    });
    const apart = mix(1.62, meet, heart),
      sway = (side) => (1 - heart) * 0.03 * sin(t + side);
    c.drawImage(moon, middle - 310, -430);
    c.drawImage(shore, -1300, level - 158);
    c.globalCompositeOperation = 'lighter';
    for (const [i, [a, b, d, v]] of lights.entries()) {
      const float = i % 3 === 0;
      const x = (a - 0.5) * width * 1.05 + 24 * sin(0.4 * t + 9 * b) + 12 * air.wind;
      const y = float ? level - 6 - 14 * d : level - 40 - ((b + 0.012 * t * (1 + d)) % 1) * height * 0.62;
      const s = (float ? 9 : 7) * (1.2 + 0.4 * v[1]) * (1 + 0.25 * stroke.part(i % 3, 0.3, a));
      // Leave the sky behind the greeting to its letters.
      const free = dx && Math.abs(x + dx) < width * 0.23 ? 1 + dx / (0.233 * width) : 1;
      c.globalAlpha = Math.max(0, free);
      c.fillStyle = '#ff7a2430';
      c.beginPath();
      c.arc(x, y, s * 3, 0, TAU);
      c.fill();
      c.fillStyle = '#ffb347';
      c.fillRect(x - s, y - s * 1.2, 2 * s, 2.4 * s);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    // Keep the sky without birds: they are painted twice, once as the lake has
    // them and once as they are.
    if (sky.canvas.width !== c.canvas.width) sky.canvas.width = c.canvas.width;
    if (sky.canvas.height !== c.canvas.height) sky.canvas.height = c.canvas.height;
    sky.drawImage(c.canvas, 0, 0);
    const paint = (lake) => {
      const left = middle - size * (apart + sway(-1)),
        right = middle + size * (apart + sway(1)),
        wing = 0.35 + 0.4 * heart;
      const there = lake ? own : 1;
      if (there > 0) swan(c, left, -1, heart, bow, wing - 0.3 * bow + beat(-1), 0, false, there);
      if (lake) {
        const facing = across < 0.5 ? -1 : 1;
        swan(c, mix(left, right, across), facing, heart, bow, wing + 0.6 * show - 0.3 * bow, 0, true);
      } else if (up > 0) swan(c, right, 1, heart, 0, wing + beat(1), 0, true, up);
      for (const { side, x, seen, out, copy } of young) {
        const shown = lake ? seen : out;
        if (shown > 0) swan(c, x, side, copy, 0, 0.3 + 0.5 * copy, 0.46, false, shown);
      }
    };
    paint(true);
    mirror(c, level, width, height, t, '#1c0b2c', 1.2);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.save();
    c.beginPath();
    c.rect(-width, -2 * height, 2 * width, 2 * height + level);
    c.clip();
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(sky.canvas, 0, 0);
    c.restore();
    paint(false);
    c.restore();
    c.strokeStyle = '#ffc9a8';
    for (let i = 0; i < 5; i++) {
      const p = (0.14 * t + i / 5) % 1;
      c.globalAlpha = 0.22 * sin(Math.PI * p);
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(middle, level + 16, 260 + 480 * p, 10 + 34 * p, 0, 0, TAU * 0.5);
      c.stroke();
    }
    c.globalAlpha = 1;
  };
}
