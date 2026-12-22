import { mix, smooth, TAU } from '../random.js';
import { meet, poses } from './courtship-poses.js';
import { mirror, sheet } from './paper-tools.js';

const { sin } = Math;
const cycle = 27.6,
  level = 95,
  size = 150;

// The same birds as on the big stage, cut from paper. The young ones copy the
// heart while the pair still holds it.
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
  const lights = fields[2].slice(0, entry.phase === 'day' ? 70 : 42).map((v) => [rng(), rng(), rng(), v]);

  function swan(c, x, side, heart, bow, wing, young = 0) {
    const [light, shade, dark, bill] = young
      ? ['#c9b6bd', '#ab95a4', '#7d687f', '#3b3040']
      : ['#fff7f4', '#e6d3e6', '#b99bc9', '#ff7422'];
    const k = young || 1;
    c.save();
    c.translate(x, level + (young ? 14 : 0));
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

  return (c, { t, width, height, dx, air }) => {
    const q = t % cycle;
    const near = smooth(0, 4, q) * (1 - smooth(13.5, 17, q));
    const heart = smooth(2.2, 4.8, q) * (1 - smooth(13.5, 15.5, q));
    const bow = smooth(17, 19.5, q) * (1 - smooth(24, 26.4, q));
    const solo = Math.floor(t / cycle) % 2 ? 1 : -1;
    const middle = Math.max(dx, -width / 2 + 2.75 * size);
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
    for (const side of [-1, 1]) {
      const own = side === solo ? bow : 0;
      const apart = mix(2.15, meet, near) + (side === solo ? 0 : 0.5 * bow);
      const wing = 0.35 + 0.4 * heart - 0.3 * own + 0.15 * stroke.part(1, 0.3, side * 0.25);
      swan(c, middle + side * size * (apart + (1 - heart) * 0.03 * sin(t + side)), side, heart, own, wing);
    }
    const come = smooth(5, 8.6, q) * (1 - smooth(14.2, 18, q)),
      copy = smooth(8, 9.8, q) * (1 - smooth(13.4, 14.8, q));
    if (come > 0)
      for (const side of [-1, 1]) {
        const x = side * size * mix(3.4, meet * 0.46, come);
        c.globalAlpha = smooth(0, 0.25, come);
        swan(c, middle + x, side, copy, 0, 0.3 + 0.5 * copy, 0.46);
      }
    c.globalAlpha = 1;
    mirror(c, level, width, height, t, '#1c0b2c', 1.2);
    c.globalCompositeOperation = 'source-over';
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
