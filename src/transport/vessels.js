import { dot, glint, stroke } from './seals.js';
import * as tokens from './tokens/index.js';

const { PI, cos, sin } = Math;
const tau = 2 * PI;
const materials = {
  railway: 'train',
  octopus: 'arms',
  medusa: 'tide',
  hearth: 'fire',
  illumination: 'baubles',
  midnight: 'clock',
  rings: 'space',
  turntable: 'sound',
  vitrail: 'jewel',
};
export const habitat = ({ name }) => materials[name] ?? name;

export function fill(c, color, alpha) {
  c.fillStyle = color;
  c.globalAlpha = alpha;
  c.fill();
}
export function line(c, pts, ink, w, amount) {
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  stroke(c, ink, w, amount);
}
export function ring(c, x, y, rx, ry, turn, a, b, ink, w, alpha) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, a, b);
  stroke(c, ink, w, alpha);
}
function light(c, x, y, r, ink, power) {
  c.save();
  c.globalAlpha = power;
  const glow = c.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, ink);
  glow.addColorStop(1, 'transparent');
  c.fillStyle = glow;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
function bulb(c, a, b, f) {
  const globe = c.createRadialGradient(-9, -13, 3, 0, 2, 43);
  globe.addColorStop(0, '#102141');
  globe.addColorStop(0.69, '#07152a');
  globe.addColorStop(0.99, a);
  dot(c, 0, 0, 40, globe, 0.76);
  ring(c, 0, 0, 39, 39, 0, 0.3, PI * 0.85, b, 1.6, 0.74 + f * 0.18);
  ring(c, 0, 0, 39, 39, 0, PI, 4.98, a, 1.3, 0.83);
  ring(c, -3, -2, 32, 33, 0.2, 3.38, 4.18, '#ffffff', 2.45, 0.65);
}

function tentacles(c, s, t, a, b, energy, focus) {
  const arms = 8;
  for (let j = 0; j < arms; j++) {
    const sign = j % 2 ? 1 : -1;
    const row = j >> 1;
    const length = 29 + 18 * row;
    const phase = t * (0.67 + 0.06 * row) + j;
    const u = sin(phase);
    c.save();
    c.scale(sign, 1);
    c.rotate(0.28 * row - 0.47 + 0.05 * u);
    const x = 28 + row * 1.6;
    const y = length + 11 * u;
    c.beginPath();
    c.moveTo(4, 18);
    c.bezierCurveTo(17, 33, 48, 19 + 7 * u, 43, y - 5);
    c.bezierCurveTo(38, y + 12, 21 + 7 * u, y - 7, 31, y - 8);
    c.bezierCurveTo(17, y - 5, 39, y + 20, 47, y - 5);
    c.bezierCurveTo(51 + 6 * energy, y - 19, 50, 9, x, 4);
    c.closePath();
    const g = c.createLinearGradient(20, 0, 45, y);
    g.addColorStop(0, a);
    g.addColorStop(0.45, b);
    g.addColorStop(1, a);
    fill(c, g, 0.27 + 0.08 * focus);
    stroke(c, g, 1, 0.65);
    for (let k = 0; k < 5; k++) {
      const q = k / 5;
      dot(c, 33 + q * 10 + 2 * sin(phase + q * 4), 18 + (y - 21) * q, 1.65 - 0.72 * q, a, 0.87);
    }
    c.restore();
  }
  bulb(c, a, b, focus);
  for (let i = 0; i < 13; i++) {
    const u = t * 0.17 + (i * tau) / 13;
    dot(c, 37 * cos(u), 37 * sin(u), 1.05 + 0.65 * energy, i % 2 ? b : a, 0.66);
  }
}
function jelly(c, s, t, a, b, energy, focus) {
  const pulse = sin(t * 1.46 + s.n);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * 60;
    const len = 45 + 27 * (0.5 + 0.5 * sin(i * 7.62 + 1.25 * t)) + 0.4 * Math.abs(x);
    const q = t + i * 1.4;
    c.beginPath();
    c.moveTo(x, 18);
    c.bezierCurveTo(x + 14 * sin(q), 44, x - 15 * cos(q), len * 0.82, x + 10 * sin(q + 1.43), len + 18);
    stroke(c, i % 3 ? a : b, i % 3 ? 1.05 : 2.1, 0.28 + focus * 0.27);
    dot(c, x + 10 * sin(q + 1.43), len + 18, 1.45, a, 0.75);
  }
  const w = 43 + 2.2 * pulse;
  const h = 43 + energy * 1.7 - 2 * pulse;
  c.beginPath();
  c.moveTo(-w, 15);
  c.bezierCurveTo(-w, -h * 1.43, w, -h * 1.43, w, 15);
  for (let k = 0; k < 6; k++) {
    const start = w - (2 * w * k) / 6;
    c.quadraticCurveTo(start - w / 6, 27 + 3 * cos(t + k), start - (2 * w) / 6, 15);
  }
  const g = c.createLinearGradient(0, -h, 0, 24);
  g.addColorStop(0, b);
  g.addColorStop(0.19, '#343161');
  g.addColorStop(0.69, '#11233f');
  g.addColorStop(1, a);
  fill(c, g, 0.72);
  stroke(c, a, 1.32, 0.92);
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(i * 3, -h * 0.96);
    c.quadraticCurveTo(i * 21, -31, i * 19, 14);
    stroke(c, b, 0.86, 0.48);
  }
  for (let i = 0; i < 11; i++) {
    const k = 0.11 + (2.95 * i) / 10;
    dot(c, (w - 3) * cos(k), 13 - (h + 7) * sin(k), 0.9 + 0.65 * sin(2 * k + t), a, 0.86);
  }
}
function carriage(c, s, t, a, b, energy, focus, index) {
  const y = 2 * sin(0.82 * t + index);

  c.translate(0, y);
  for (const x of [-25, 25]) {
    c.save();
    c.translate(x, 34);
    c.rotate(1.18 * t);
    dot(c, 0, 0, 11, '#081024');
    ring(c, 0, 0, 10, 10, 0, 0, tau, a, 2, 0.91);
    for (let k = 0; k < 4; k++) {
      c.rotate(PI / 4);
      line(c, [0, -8, 0, 8], b, 1, 0.78);
    }
    dot(c, 0, 0, 2.6, a);
    c.restore();
  }
  const g = c.createLinearGradient(0, -36, 0, 32);
  g.addColorStop(0, '#aa4935');
  g.addColorStop(0.3, '#542634');
  g.addColorStop(0.9, '#24172a');
  g.addColorStop(1, '#ba4a38');
  c.beginPath();
  c.roundRect(-40, -33, 80, 64, 6);
  fill(c, g, 0.97);
  stroke(c, a, 1.5, 0.8);
  for (const side of [-1, 1]) {
    const x = side * 33;
    c.beginPath();
    c.roundRect(x - 3, -18, 6, 27, 3);
    fill(c, a, 0.47 + focus * 0.33 + 0.15 * energy);
    line(c, [x - 3, -6, x + 3, -6], b, 1.8, 0.91);
    dot(c, x, 22, 2, a, 0.86);
  }
  c.beginPath();
  c.roundRect(-45, -38, 90, 11, 5);
  fill(c, '#23192a', 1);
  stroke(c, a, 1, 0.71);
  c.beginPath();
  c.moveTo(-45, -34);
  c.quadraticCurveTo(-41, -44, -20, -42);
  c.bezierCurveTo(-5, -45, 21, -39, 31, -42);
  c.quadraticCurveTo(48, -40, 44, -32);
  c.lineTo(-45, -34);
  fill(c, '#f4f1fd', 0.89);
  line(c, [-48, 30, 48, 30], a, 2.2, 0.93);
  line(c, [-60, 47 - y, 60, 47 - y], a, 1.7, 0.92);
  line(c, [-60, 51 - y, 60, 51 - y], b, 0.85, 0.63);
  for (let k = 0; k < 7; k++)
    dot(
      c,
      -36 + 12 * k,
      -29,
      1.53 + 0.65 * energy,
      (k + index) % 3 ? a : '#ff715e',
      0.75 + 0.19 * cos(t * 3 + k)
    );
}
function lantern(c, s, t, a, b, v, f) {
  bulb(c, a, b, f);
  const turn = sin(t * 0.71 + s.n) * 0.14;
  c.save();
  c.rotate(turn);
  const cord = c.createLinearGradient(0, -130, 0, -40);
  cord.addColorStop(0, 'transparent');
  cord.addColorStop(1, a);
  line(c, [0, -132, 0, -39], cord, 1.2, 0.82);
  ring(c, 0, -51, 3.7, 5, 0, 0, tau, a, 1.35, 0.91);
  c.beginPath();
  c.roundRect(-9, -47, 18, 9, 2);
  fill(c, a, 0.82);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, -53);
    c.bezierCurveTo(side * 32, -82, side * 20, -35, 0, -53);
    stroke(c, b, 2, 0.85);
  }
  for (let i = 0; i < 8; i++) {
    const theta = (i / 7 - 0.5) * 1.7;
    glint(c, 35 * sin(theta), 35 * cos(theta), i % 2 ? 1.91 : 3.38 + 1.74 * v, i % 2 ? b : a, 0.88);
  }
  c.restore();
}
function planet(c, s, t, a, b, v, f) {
  const slope = -0.27 + 0.15 * sin(0.51 * t + 0.3 * s.n);
  const field = c.createRadialGradient(-16, -21, 2, 0, 1, 38);
  field.addColorStop(0, b);
  field.addColorStop(0.21, '#363060');
  field.addColorStop(0.79, '#0a1226');
  field.addColorStop(1, a);
  dot(c, 0, 0, 35, field, 0.93);
  for (let i = 0; i < 3; i++) {
    const w = 49 + i * 3 + v * 1.9;
    const h = 19 + i * 2;
    ring(c, 0, 0, w, h, slope, 0, PI, i === 1 ? b : a, i === 1 ? 2 : 1, 0.6 - 0.12 * i);
    ring(c, 0, 0, w, h, slope, PI, PI + 0.76, b, 1, 0.51);
    ring(c, 0, 0, w, h, slope, tau - 0.76, tau, b, 1, 0.51);
    const u = t * (i === 1 ? 0.78 : 0.33) + i * 2.16;
    if (i !== 2 && sin(u) > -0.62) {
      c.save();
      c.rotate(slope);
      const x = w * cos(u),
        y = h * sin(u);
      dot(c, x, y, 3.4 + i + f, a);
      glint(c, x, y, 2.4, '#fff');
      c.restore();
    }
  }
}
function grove(c, s, t, a, b, v, f) {
  c.save();
  const n = Math.min(14, s.n + 5);
  c.rotate(t * 0.087);
  for (let k = 0; k < n; k++) {
    c.rotate(tau / n);
    const r = 43 + 4 * sin(t + k) + 4 * v;
    const w = 17 + 3 * cos(t + k);
    c.beginPath();
    c.moveTo(-8, -18);
    c.bezierCurveTo(-w, -36, -w / 2, -r, -2, -r - 5);
    c.bezierCurveTo(w, -r + 7, w, -31, 6, -17);
    const color = k % 2 ? a : b;
    fill(c, color, 0.22 + 0.09 * f);
    stroke(c, color, 1, 0.78);
    line(c, [0, -22, -2, -r], color, 0.85, 0.72);
  }
  c.restore();
  dot(c, 0, 0, 31, '#121628', 0.93);
  ring(c, 0, 0, 31, 31, 0, 0, tau, b, 1.6, 0.58);
}
function vinyl(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 41, '#060d21', 0.88);
  for (let i = 0; i < 4; i++) {
    const u = t * 0.47 + i * 0.42;
    const r = 31 + 2.5 * i;
    ring(c, 0, 0, r, r, 0, u, u + 5, i % 2 ? a : b, 0.9, 0.74 - i * 0.1);
  }
  const n = 24;
  for (let i = 0; i < n; i++) {
    const u = (i * tau) / n;
    const r = 5 * (1.1 + cos(5 * u + 3 * t) + v);
    line(c, [39 * cos(u), 39 * sin(u), (41 + r) * cos(u), (41 + r) * sin(u)], i % 3 ? a : b, 2.35, 0.77);
  }
  line(c, [44, -38, 42, -9, 33, 3], '#fff6c8', 3, 0.78 + 0.19 * f);
}
function bloom(c, s, t, a, b, v, f) {
  const sides = Math.min(10, Math.max(4, s.n));
  const facet = habitat(s) === 'jewel';
  c.save();
  if (facet) {
    const g = c.createLinearGradient(-44, 4, 36, -26);
    g.addColorStop(0, b);
    g.addColorStop(0.29, '#0c1d38');
    g.addColorStop(0.82, '#23163a');
    g.addColorStop(1, a);
    c.beginPath();
    for (let j = 0; j < 6; j++) {
      const u = (tau * j) / 6 - 0.52;
      c.lineTo(44 * cos(u), 44 * sin(u));
    }
    c.closePath();
    fill(c, g, 0.9);
    stroke(c, a, 1.4, 0.9);
    for (let j = 0; j < 6; j++) {
      c.rotate(tau / 6);
      line(c, [0, -38, 14, -25, 38, -22], b, 1.2, 0.87);
    }
  } else {
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      for (let j = 0; j <= 80; j++) {
        const u = (j * PI) / 40;
        const r =
          34 +
          k * 3.6 +
          (4.5 + 2 * v) * cos(sides * u + (0.76 + k * 0.32) * t + k * 1.09) +
          2.6 * sin(2 * u - 0.7 * t);
        c.lineTo(r * cos(u), r * sin(u));
      }
      if (!k) fill(c, '#110d28', 0.91);
      stroke(c, k % 2 ? a : b, k === 1 ? 2.1 : 1.25, 0.78 - k * 0.11 + 0.15 * f);
    }
  }
  c.restore();
}
function ember(c, s, t, a, b, v, f) {
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 7;
    const r = 5 + 5 * cos(0.02 * x + t + j);
    const y = -(1 - Math.abs(x) / 60) * (27 + 7 * v + r * 3);
    c.beginPath();
    c.moveTo(x - 7, 15);
    c.quadraticCurveTo(x - 12, -15, x + r, y);
    c.quadraticCurveTo(x - 1, -31, x + 7, 12);
    fill(c, j % 3 ? a : b, 0.43 + 0.13 * f);
  }
  c.beginPath();
  c.roundRect(-37, -23, 74, 57, 18);
  fill(c, '#351420', 0.89);
  stroke(c, b, 1.1, 0.8);
  line(c, [-37, 27, 37, 27], a, 2, 0.92);
  line(c, [-40, 33, 40, 33], b, 4, 0.88);
}
// Small pieces following the same eight learned stroke controls as the
// lettering. Keep each silhouette quiet in the center for the action.
function manta(c, s, t, a, b, v, f) {
  const flap = sin(1.18 * t);
  c.beginPath();
  c.moveTo(0, 25);
  c.bezierCurveTo(-13, 57, 19 * sin(t), 79, -6, 95);
  stroke(c, b, 1.7, 0.79);
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    const y = -27 + 17 * flap - 3 * v;
    c.beginPath();
    c.moveTo(0, -30);
    c.bezierCurveTo(18, -37, 25, -20, 55, y);
    c.bezierCurveTo(42, 0, 47, 17, 1, 36);
    const wing = c.createLinearGradient(0, -28, 13, 34);
    wing.addColorStop(0, a);
    wing.addColorStop(0.4, '#1e486b');
    wing.addColorStop(1, b);
    fill(c, wing, 0.72);
    stroke(c, a, 1.5, 0.86);
    for (let i = 0; i < 6; i++)
      dot(c, 21 + i * 4.4, -20 + i * 0.14 * (y + 20) + 3 * sin(i), 1.3 + 0.71 * v, b, 0.88);
    c.restore();
  }
  dot(c, 0, 0, 31, '#0a1531', 0.9);
  ring(c, 0, 0, 31, 31, 0, -1.4, 1.08, a, 1.27, 0.47 + 0.31 * f);
}
function comb(c, s, t, a, b, v, f) {
  c.beginPath();
  c.moveTo(0, 42);
  c.bezierCurveTo(-58, -2, -41, -46, 0, -46);
  c.bezierCurveTo(41, -46, 58, -2, 0, 42);
  fill(c, '#06152c', 0.92);
  stroke(c, b, 1.5, 0.73);
  for (const d of [-1, 1]) {
    for (let j = 0; j < 21; j++) {
      const q = j / 20,
        y = 71 * q - 39,
        x = d * (16 + 20 * sin(q * 3.34 + 0.14));
      const flash = (0.5 + 0.5 * sin(t * 3 - q * 10)) ** 5;
      line(c, [0.8 * x, y - 0.5, x, y], j % 4 ? a : b, 1.5 + 0.9 * flash, 0.45 + flash * 0.38 + 0.11 * v);
    }
    c.beginPath();
    c.moveTo(5 * d, 37);
    c.quadraticCurveTo(19 * d, 65, 16 * sin(t + d), 87);
    stroke(c, b, 1.21, 0.55 + 0.25 * f);
  }
}
function flock(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 33, '#081327', 0.86);
  ring(c, 0, 0, 33, 33, 0, 0, tau, a, 1.5, 0.42 + 0.4 * f);
  for (let j = 0; j < 15; j++) {
    const u = j * 2.4 + t * 0.25;
    const r = 38 + 6 * (0.5 + 0.5 * cos(j + u)) + 3 * v;
    c.save();
    c.translate(r * cos(u), r * sin(u));
    c.rotate(u);
    const flap = 4 * sin(j + t * 4.6);
    line(c, [-5, flap, 0, 0, 5, flap], j % 3 ? a : b, 1.36, 0.72);
    c.restore();
  }
}
// Black stone, and veins that grow out over its edge.
function mycelium(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 34, '#07070d', 0.92);
  ring(c, 0, 0, 34, 34, 0, 0, tau, b, 1.3, 0.35 + 0.3 * f);
  for (let j = 0; j < 7; j++) {
    const u = (j * tau) / 7 + 0.05 * t,
      reach = 43 + 5 * sin(j * 2.4 + 0.6 * t) + 5 * v;
    const at = (r, side) => {
      const w = u + side + 0.17 * sin(r * 0.11 + j * 1.9);
      return [r * cos(w), r * sin(w)];
    };
    line(c, [...at(4, 0), ...at(13, 0), ...at(22, 0), ...at(31, 0), ...at(reach, 0)], a, 2.6, 0.75);
    for (const d of [-1, 1]) line(c, [...at(22, 0), ...at(30, 0.16 * d), ...at(reach - 3, 0.3 * d)], b, 1.4, 0.62);
    // Light on its way out.
    const k = (0.35 * t + j * 0.37) % 1;
    dot(c, ...at(6 + (reach - 8) * k, 0), 2.2 + 1.6 * v, '#ffffff', 0.75 * sin(PI * k));
  }
}
function pendulum(c, s, t, a, b, v, f, i) {
  const turn = sin(t * 1.1 + i * 0.67) * (0.058 + 0.053 * v);
  for (const d of [-1, 1]) {
    const cord = c.createLinearGradient(0, -103, 0, -32);
    cord.addColorStop(0, 'transparent');
    cord.addColorStop(1, a);
    line(c, [d * 31 + turn * 122, -103, d * 7, -36], cord, 1.55, 0.86);
  }
  bulb(c, a, b, f);
  ring(c, 0, 0, 37, 37, turn * 5, 0.71, 2.32, b, 3, 0.76);
}
function clock(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 41, '#180f2b', 0.93);
  ring(c, 0, 0, 43, 43, 0, 0, tau, a, 2, 0.81);
  for (let j = 0; j < 60; j++) {
    const u = (j * tau) / 60;
    const major = j % 5 === 0,
      r = major ? 30 : 37;
    line(
      c,
      [r * sin(u), -r * cos(u), 40 * sin(u), -40 * cos(u)],
      major ? a : b,
      major ? 2.3 : 0.92,
      major ? 0.96 : 0.41
    );
  }
  const turn = 0.32 * t;
  glint(c, 43 * sin(turn), -43 * cos(turn), 6 + 3 * v, '#fff', 0.82 + 0.15 * f);
}
function metropolis(c, s, t, a, b, v, f, i) {
  // Scrolling window light all the way down to the road.
  const roof = -39 - 6 * cos(i * 3);
  for (const d of [-1, 1]) {
    const x = d * 32,
      y = -26 - d * 13 * cos(0.7 + i);
    c.beginPath();
    c.rect(x - 10, y, 20, 44 - y);
    fill(c, '#081428', 0.91);
    stroke(c, a, 1.1, 0.74);
    for (let j = 0; j < 9; j++) {
      const pulse = 0.5 + 0.5 * sin(j * 2.15 + t * 1.49 + d + i * 6);
      line(
        c,
        [x - 6, y + 6 + j * 5.5, x + 6, y + 6 + j * 5.5],
        pulse > 0.68 ? b : a,
        2.4,
        0.18 + 0.48 * pulse + 0.21 * v
      );
    }
  }
  c.beginPath();
  c.roundRect(-25, roof, 50, 44 - roof, 3);
  fill(c, '#0a112b', 0.95);
  stroke(c, b, 1.68, 0.65 + 0.29 * f);
  line(c, [-25, roof + 6, 25, roof + 6], a, 2, 0.89);
  for (let j = 0; j < 5; j++) dot(c, -16 + 8 * j, 34, 1.66, j % 2 ? a : b, 0.64 + 0.28 * cos(j + t * 1.63));
  line(c, [12, roof, 12, roof - 14], b, 1.3, 0.58);
  glint(c, 12, roof - 14, 3 + 2 * v, b);
}
// A wheel of glass in black stone, and the fire below it.
function nave(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 43, '#07060c', 0.92);
  c.save();
  c.rotate(0.16 * t);
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6);
    c.beginPath();
    c.moveTo(0, 11);
    c.quadraticCurveTo(7.4, 20, 5.2, 26);
    c.quadraticCurveTo(3, 32, 0, 35 + 1.6 * v);
    c.quadraticCurveTo(-3, 32, -5.2, 26);
    c.quadraticCurveTo(-7.4, 20, 0, 11);
    fill(c, i % 2 ? a : b, 0.3 + 0.26 * f + 0.12 * cos(t + i * 2.4));
    stroke(c, i % 2 ? b : a, 1.5, 0.74);
    dot(c, 0, 39, 1.5 + 0.7 * v, i % 3 ? a : b, 0.8);
  }
  c.restore();
  ring(c, 0, 0, 43, 43, 0, 0, 2 * PI, b, 1.7, 0.66);
  dot(c, 0, 0, 4.6 + 1.8 * v, a, 0.95);
}
function stardust(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 30, '#0c0a23', 0.89);
  for (let j = 0; j < 3; j++) {
    c.save();
    c.rotate(1.12 * j + t * 0.19);
    c.beginPath();
    for (let i = 0; i < 38; i++) {
      const u = i / 37,
        angle = u * 2.8 + j,
        r = 25 + u * 26 + v * 2;
      c.lineTo(r * cos(angle), r * sin(angle) * 0.88);
    }
    stroke(c, j % 2 ? a : b, 1.62, 0.53);
    for (let i = 0; i < 41; i++) {
      const u = 0.5 + 0.5 * sin(i * 4.73),
        angle = u * 2.8 + j,
        r = 26 + u * 25 + 5 * cos(72 * i);
      const glow = 0.5 + 0.5 * sin(t + i * 4.39);
      dot(
        c,
        r * cos(angle),
        r * sin(angle) * 0.88,
        0.64 + glow * (1.13 + v),
        i % 5 ? a : b,
        0.26 + 0.56 * glow + 0.16 * f
      );
    }
    c.restore();
  }
}
function redshift(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 36, '#0b142b', 0.87);
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.36 + i / 4) % 1;
    c.beginPath();
    for (let j = 0; j < 12; j++) {
      const q = t * 0.16 + (j * tau) / 12,
        r = 29 + u * 19;
      c.lineTo(r * cos(q), r * sin(q));
    }
    c.closePath();
    stroke(c, i % 2 ? a : b, 1.67 + u * 1.2, sin(PI * u) * (0.53 + 0.21 * v + 0.24 * f));
  }
}
function woodchuck(c, s, t, a, b, v, f) {
  for (const d of [-1, 1]) {
    const x = d * 29;
    const y = -29 + 2 * sin(t + d);
    dot(c, x, y, 12, '#713b27', 0.96);
    ring(c, x, y, 11, 11, 0, 0, tau, a, 1.43, 0.82);
    dot(c, x, y, 7, b, 0.75);
  }
  dot(c, 0, 0, 38, '#391d1d', 0.94);
  ring(c, 0, 0, 38, 38, 0, 0, tau, a, 2, 0.68 + 0.28 * f);
  for (const d of [-1, 1]) {
    for (let k = 0; k < 3; k++) line(c, [d * 30, 7 + k * 5, d * 49, 3 + k * 9 + v * 3], a, 1.2, 0.8);
  }
}
// The fast voice touches only a few pinpricks. The big silhouettes
// follow the director, with three staggered phases for the same motif.
function disc(c, a, b, f, r = 32) {
  dot(c, 0, 0, r, '#090f21', 0.92);
  ring(c, 0, 0, r, r, 0, 0, tau, a, 1.12, 0.57 + 0.26 * f);
  ring(c, 0, 0, r - 2, r - 2, 0, 3.39, 4.85, b, 1.2, 0.74);
}
function orrery(c, s, t, a, b, v, f) {
  for (let j = 0; j < 3; j++) {
    c.save();
    c.rotate(-0.88 + j * 1.046 + 0.17 * sin(0.61 * t));
    ring(c, 0, 0, 53, 24, 0, 0, tau, j === 1 ? a : b, 1.3, 0.68);
    const u = t * (0.44 + 0.16 * j) + j * 3.4;
    dot(c, 53 * cos(u), 24 * sin(u), 3.9 + v, j === 1 ? b : a, 0.92);
    c.restore();
  }
  disc(c, a, b, f, 31);
}
function shadow(c, s, t, a, b, v, f) {
  const eclipse = s.name === 'eclipse';
  if (eclipse) {
    // Coronal loops behind a black moon.
    for (let j = 0; j < 32; j++) {
      const u = (j * tau) / 32;
      c.save();
      c.rotate(u);
      const x = 6 + 3 * cos(u * 3 + t),
        r = 10 + 6 * sin(u * 5 + 0.58 * t) + 4 * v;
      ring(c, 0, 32, x, r, 0.52 * sin(2 * u + 0.46 * t), 0, tau, j % 3 ? a : b, 1.1, 0.47 + 0.26 * f);
      c.restore();
    }
  } else {
    c.save();
    c.rotate(-0.46 + 0.12 * sin(t * 0.65));
    for (let j = 0; j < 6; j++) {
      const r = 47 + j * 2.64;
      c.beginPath();
      c.moveTo(-r, 3);
      c.bezierCurveTo(-29, -4, 0, -93 + 3 * j, r, 3);
      c.bezierCurveTo(28, 12 + 3 * j, -36, 15 + j * 2, -r, 3);
      stroke(c, j % 3 ? a : b, 1.46, 0.46 + 0.06 * j);
    }
    c.restore();
  }
  disc(c, a, b, f, 32);
  const theta = t * 0.49;
  glint(c, 32 * cos(theta), 32 * sin(theta), 6.1 + v * 4, '#fff', 0.96);
}
function mirage(c, s, t, a, b, v, f) {
  planet(c, s, t, a, b, v, f);
  for (let i = 0; i < 8; i++) {
    const x = 7 * sin(i + t),
      y = 40 + i * 3;
    const len = 39 - 3.7 * i + 4 * cos(t + 2 * i);
    line(c, [x - len, y, x + len, y], i % 2 ? a : b, 1.5, 0.49 - i * 0.043);
  }
}
function keys(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(-0.08);
  for (let j = 0; j < 16; j++) {
    const x = j * 5.26 - 42;
    const touch = (1 + cos(j * 3.2 - 2.9 * t)) ** 3 * 0.125;
    const y = -34 + 6 * touch * v;
    c.beginPath();
    c.roundRect(x, y, 4.68, 69, 1.6);
    fill(c, j % 7 === 2 ? a : '#fff5e4', 0.76 + 0.2 * touch);
  }
  for (let j = 1; j < 16; j++)
    if (j % 7 !== 0 && j % 7 !== 3) {
      c.fillStyle = '#1a192b';
      c.globalAlpha = 0.94;
      c.fillRect(j * 5.26 - 43.7, -34, 3.5, 41);
    }
  c.restore();
  disc(c, b, a, f, 29);
}
function marbles(c, s, t, a, b, v, f) {
  ring(c, 0, 0, 45, 45, 0, 0, tau, b, 1.42, 0.61);
  for (let j = 0; j < 7; j++) {
    const u = (j * tau) / 7 + t * 0.51;
    const x = 44 * cos(u),
      y = 44 * sin(u);
    const r = 5.5 + 1.47 * sin(t + j * 3.24) + v;
    dot(c, x, y, r, j % 2 ? a : b, 0.76);
    dot(c, x - 1.53, y - 2.4, 1.97, '#fff', 0.9);
    ring(c, x, y, r + 1.52, r + 1.52, 0, 0.2, 3, b, 0.93, 0.56);
  }
  disc(c, a, b, f);
}
function balloon(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(0.085 * cos(t * 0.64));
  for (const d of [-1, 1]) line(c, [d * 19, 28, d * 9, 51], a, 1.72, 0.94);
  c.beginPath();
  c.roundRect(-11, 49, 22, 12, 3);
  fill(c, '#4e2441', 1);
  stroke(c, a, 1.71, 0.95);
  c.beginPath();
  c.moveTo(0, -51);
  c.bezierCurveTo(62, -51, 51, 7, 14, 36);
  c.lineTo(-14, 36);
  c.bezierCurveTo(-51, 7, -62, -51, 0, -51);
  fill(c, '#8c3625', 0.94);
  stroke(c, a, 1.52, 0.98);
  for (let j = -2; j <= 2; j++) {
    c.beginPath();
    c.moveTo(0, -51);
    c.bezierCurveTo(j * 23, -47, j * 22, 1, j * 6, 36);
    stroke(c, j % 2 ? a : b, 6.2, 0.9);
  }
  c.restore();
  disc(c, b, a, f, 29);
  glint(c, 0, 40, 4 + v * 6, '#ffdf75', 0.9);
}
function love(c, s, t, a, b, v, f) {
  for (let i = 0; i < 3; i++) {
    c.save();
    const z = 1 - i * 0.102 + 0.031 * v;
    c.scale(z, z);
    c.beginPath();
    c.moveTo(0, -31);
    c.bezierCurveTo(-28, -64, -96, -13, 0, 53);
    c.bezierCurveTo(96, -13, 28, -64, 0, -31);
    fill(c, i === 2 ? '#2b102c' : i ? b : a, i === 2 ? 0.9 : 0.21);
    stroke(c, i === 2 ? b : a, i === 1 ? 3 : 1.55, 0.78 + 0.17 * f);
    c.restore();
  }
  for (const d of [-1, 1]) glint(c, d * 29, -32, 3 + 1.48 * sin(t + d), a, 0.87);
}
function mill(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(t * 0.29);
  for (let j = 0; j < 4; j++) {
    c.rotate(PI / 2);
    c.beginPath();
    c.roundRect(-13, -61, 17, 35, 2.5);
    fill(c, '#4c3426', 0.84);
    stroke(c, a, 1.6, 0.82);
    for (let k = 0; k < 6; k++) line(c, [-13, -30 - k * 5, 4, -30 - k * 5], b, 1.12, 0.88);
    line(c, [1, -21, 1, -62], a, 2.5, 0.84);
  }
  c.restore();
  disc(c, a, b, f, 34);
}
function dahlia(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(0.11 * t);
  for (let i = 0; i < 36; i++) {
    c.rotate(2.39996);
    const r = 44 - 0.36 * i + 2 * v;
    c.beginPath();
    c.moveTo(0, -r - 9);
    c.quadraticCurveTo(17, -r, 5, -r + 14);
    c.quadraticCurveTo(-6, -r + 11, 0, -r - 9);
    fill(c, i % 3 ? a : b, 0.37);
    stroke(c, i % 3 ? b : a, 1.4, 0.86);
  }
  c.restore();
  disc(c, a, b, f, 29);
}
function carousel(c, s, t, a, b, v, f) {
  c.beginPath();
  c.roundRect(-40, -33, 80, 67, 8);
  fill(c, '#251733', 0.83 + 0.11 * f);
  for (const d of [-1, 1]) {
    line(c, [38 * d, -31, 38 * d, 37], a, 3.34, 0.93);
    for (let i = 0; i < 6; i++) line(c, [35 * d, i * 10 - 25, 41 * d, i * 10 - 19], b, 1.84, 0.91);
  }
  for (let j = 0; j < 7; j++) {
    const x = -48 + (96 * j) / 7;
    c.beginPath();
    c.moveTo(0, -58);
    c.lineTo(x, -27);
    c.quadraticCurveTo(x + 7, -20, x + 96 / 7, -27);
    c.closePath();
    fill(c, j % 2 ? '#b33034' : a, 0.92);
    stroke(c, a, 1.1, 0.84);
  }
  line(c, [-43, 35, 43, 35], a, 5, 0.95);
  glint(c, 0, -61, 8 + 1.7 * v, a, 0.94);
  for (let j = 0; j < 9; j++) dot(c, (j - 4) * 9, 34, 1.65, '#fff', 0.58 + 0.42 * sin(j + t * 2));
}
function crystal(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(t * 0.15);
  for (let j = 0; j < 6; j++) {
    c.rotate(tau / 6);
    line(c, [0, -28, 0, -56 - v * 2], a, 2, 0.88);
    for (const d of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const z = -34 - 9 * i;
        line(c, [0, z, 11 * d, z - 9], i ? a : b, 1.64, 0.84);
      }
  }
  c.restore();
  disc(c, a, b, f, 31);
}
function cuttle(c, s, t, a, b, v, f) {
  // Rows of chromatophores travel down either fin.
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, -52);
    for (let j = 0; j <= 30; j++) {
      const p = j / 30,
        u = sin(p * PI);
      const x = d * (12 + 34 * u + u * 4 * sin(22 * p - 2 * t));
      c.lineTo(x, -47 + p * 79);
      if (j % 2 === 0) {
        c.save();
        c.fillStyle = j % 4 ? a : b;
        c.globalAlpha = 0.62 + 0.36 * sin(11 * p - t * 2);
        c.fillRect(x + d * 2 - 1.4, -48 + p * 79, 2.8, 2.8);
        c.restore();
      }
    }
    c.lineTo(0, 33);
    fill(c, d < 0 ? a : b, 0.45);
    stroke(c, b, 1.6, 0.77);
    for (let j = 0; j < 4; j++) {
      const q = sin(t + j * 0.5);
      c.beginPath();
      c.moveTo(d * (5 + 5 * j), 25);
      c.bezierCurveTo(d * (7 + 9 * j), 39 + 13 * q, 27 * d, 61, 7 * d + q * 9, 56 + j * 6);
      stroke(c, j % 2 ? b : a, 3.6 - j * 0.66, 0.78);
    }
  }
  disc(c, b, a, f, 31);
}
function moon(c, s, t, a, b, v, f) {
  c.save();
  c.scale(1, 0.89 + 0.058 * cos(1.38 * t));
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i * PI) / 2 + 0.08 * t);
    ring(c, 0, -30, 18, 15, 0, 0, tau, a, 2, 0.81);
    c.restore();
  }
  for (let j = -8; j <= 8; j++) {
    const x = j * 5;
    const reach = 61 + 14 * cos(j + 1.15 * t);
    c.beginPath();
    c.moveTo(x, 10);
    c.bezierCurveTo(x + 13 * sin(j * 0.7 + t), 30, x * 0.86, 51, x + 6 * cos(0.4 * j + t), reach);
    stroke(c, j % 3 ? b : a, 1.21, 0.29 + v * 0.25);
  }
  c.restore();
  bulb(c, a, b, f);
  for (let j = 0; j < 33; j++) {
    const u = (j * tau) / 33 + t * 0.12;
    dot(c, 42 * cos(u), 39 * sin(u), 1 + v * 0.46, j % 3 ? a : b, 0.79);
  }
}
function helix(c, s, t, a, b, v, f) {
  for (let j = 0; j < 2; j++) {
    c.beginPath();
    for (let i = 0; i <= 80; i++) {
      const u = (tau * i) / 80,
        r = 40 + 9 * sin(3 * u + t + j * PI);
      c.lineTo(r * cos(u), r * sin(u));
    }
    stroke(c, j ? a : b, 3, 0.93);
  }
  for (let i = 0; i < 48; i++) {
    const u = (tau * i) / 48,
      h = 9 * sin(3 * u + t);
    line(
      c,
      [(40 - h) * cos(u), (40 - h) * sin(u), (40 + h) * cos(u), (40 + h) * sin(u)],
      i % 2 ? a : b,
      1.37,
      0.51 + 0.27 * v
    );
  }
  disc(c, a, b, f, 28);
}
function silks(c, s, t, a, b, v, f) {
  for (let j = 0; j < 15; j++) {
    const rise = -9 + j * 1.3;
    c.beginPath();
    for (let i = 0; i <= 32; i++) {
      const k = i / 32,
        u = t + 8 * k + 0.19 * j;
      c.lineTo(-58 + 116 * k, rise + 31 * sin(u) + 6 * sin(2 * u - 1.4 * t));
    }
    stroke(c, j < 7 ? a : b, 1.26, 0.32 + 0.32 * v);
  }
  disc(c, a, b, f);
}
function lava(c, s, t, a, b, v, f) {
  for (let j = 0; j < 8; j++) {
    const phase = j * 2.4 + t * 0.43;
    const x = 37 * sin(phase),
      y = (40 + 10 * sin(t + j)) * cos(phase);
    const r = 10 + 6 * cos(t + j * 1.41) + v * 1.8;
    const tint = j % 3 ? a : b;
    const g = c.createRadialGradient(x - 4, y - 4, 1, x, y, r);
    g.addColorStop(0, '#eeeaff');
    g.addColorStop(0.3, tint);
    g.addColorStop(0.79, '#281659');
    g.addColorStop(1, tint);
    dot(c, x, y, r, g, 0.84);
  }
  bulb(c, a, b, f);
}
function agate(c, s, t, a, b, v, f) {
  for (let k = 0; k < 7; k++) {
    c.beginPath();
    for (let j = 0; j <= 84; j++) {
      const u = (j * tau) / 84;
      const r = 33 + k * 3.1 + (6 + 1.4 * v) * sin(2 * u + t * 0.43) + 4 * sin(3 * u + k * 0.37 - t * 0.64);
      c.lineTo(r * cos(u), 0.87 * r * sin(u));
    }
    if (!k) fill(c, '#0c0a21', 0.94);
    stroke(c, [a, b, '#ffca72'][k % 3], 2.23 - k * 0.17, 0.77 + f * 0.17 - k * 0.045);
  }
}
function julia(c, s, t, a, b, v, f) {
  // Repeat the curl on progressively smaller branches around the rim.
  c.save();
  c.rotate(-0.17 * t);
  for (let j = 0; j < 10; j++) {
    c.rotate(tau / 10);
    const z = 0.79 + 0.25 * sin(0.91 * t + j * 2.78);
    const tint = j % 3 ? a : b;
    c.beginPath();
    for (let k = 0; k <= 27; k++) {
      const theta = k * 0.32,
        r = (27 - k) * 0.61 * z;
      c.lineTo(r * sin(theta), -42 + r * cos(theta));
    }
    stroke(c, tint, 2.6, 0.88);
    for (let k = 0; k < 4; k++) {
      const r = 2.4 - 0.33 * k;
      dot(c, -14 + k * 4, -43 - 8 * z - k, r, tint, 0.83);
    }
  }
  c.restore();
  disc(c, b, a, f, 31);
}
function mosaic(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(t * 0.15);
  for (let j = 0; j < 14; j++) {
    c.rotate(tau / 14);
    c.beginPath();
    c.moveTo(0, -31);
    c.lineTo(-8, -40);
    c.lineTo(0, -52);
    c.lineTo(8, -40);
    c.closePath();
    const tint = j % 2 ? a : b;
    fill(c, tint, 0.21 + 0.29 * (0.5 + 0.5 * sin(j + t)));
    stroke(c, tint, 1.62, 0.87);
    dot(c, 0, -41, 2.1, tint, 0.95);
    dot(c, 9, -48, 1.6, j % 2 ? b : a, 0.92);
  }
  c.restore();
  disc(c, a, b, f, 29);
}
function trefoil(c, s, t, a, b, v, f) {
  // A closed ribbon that crosses itself three times.
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    for (let j = 0; j <= 124; j++) {
      const u = (j * tau) / 124 + 0.34 * k,
        theta = 2 * u + t * 0.29;
      const r = 35 + k * 2.3 + 14 * sin(3 * u + 0.06 * k + 0.48 * t);
      c.lineTo(r * cos(theta), r * sin(theta));
    }
    stroke(c, k % 2 ? a : b, 1.72, 0.82 - k * 0.13);
  }
  disc(c, a, b, f, 28);
}
function ferro(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(0.12 * t);
  for (let j = 0; j < 20; j++) {
    c.rotate(tau / 20);
    const x = 3 * sin(t + j * 3.24);
    const r = 44 + 7 * sin(0.87 * t + j * 2.51) + 5 * v;
    c.beginPath();
    c.moveTo(-7, -29);
    c.quadraticCurveTo(0, -34, x, -r);
    c.quadraticCurveTo(4, -33, 7, -29);
    fill(c, j % 2 ? a : b, 0.68);
    stroke(c, j % 2 ? b : a, 1.21, 0.89);
  }
  c.restore();
  disc(c, a, b, f);
}
function harmonograph(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(0.23 * t);
  for (let k = 0; k < 5; k++) {
    c.beginPath();
    for (let j = 0; j <= 86; j++) {
      const u = (j * tau) / 86;
      const x = 42 * sin(3 * u + 0.051 * k + t * 0.21);
      const y = 42 * cos(2 * u + 0.084 * k);
      c.lineTo(x, y);
    }
    stroke(c, k < 2 ? a : b, 1.03, 0.52);
  }
  c.restore();
  disc(c, a, b, f, 28);
}
function prism(c, s, t, a, b, v, f) {
  c.save();
  c.rotate(t * 0.18);
  for (let j = 0; j < 3; j++) {
    c.rotate(tau / 3);
    const r = 46 + 4 * sin(t + (j * tau) / 3) + 3 * v;
    c.beginPath();
    c.moveTo(0, -r - 7);
    c.lineTo(-45, 26);
    c.lineTo(45, 26);
    c.closePath();
    const gradient = c.createLinearGradient(-40, 0, 40, -9);
    gradient.addColorStop(0, a);
    gradient.addColorStop(0.45, '#b178ff');
    gradient.addColorStop(1, b);
    stroke(c, gradient, 3.86, 0.94);
    line(c, [0, -r, -39, 23, 39, 23, 0, -r], a, 1.05, 0.85);
  }
  c.restore();
  disc(c, a, b, f, 31);
}
// Small versions of the worlds, sharing their pose and energy. Leave a
// clear center for the learned symbol, even at controller focus.
function polar(c, s, t, a, b, v, f) {
  const sky = c.createLinearGradient(0, -48, 0, 32);
  sky.addColorStop(0, '#191842');
  sky.addColorStop(1, '#061b29');
  c.beginPath();
  c.arc(0, 0, 42, 0, tau);
  fill(c, sky, 0.95);
  c.save();
  c.clip();
  for (let x = -40; x <= 40; x += 2) {
    const wave = sin(x * 0.088 + t * 0.91) + 0.48 * cos(x * 0.19 - 0.65 * t);
    const y = -15 + 8 * wave;
    line(c, [x, y, x + 5, y - 27 - 10 * v], wave > 0.3 ? b : a, 2, 0.27 + 0.23 * f + 0.12 * wave);
    dot(c, x, y, 1.1, a, 0.8);
  }
  c.beginPath();
  for (let x = -42; x <= 42; x += 2) {
    c.lineTo(x, 28 - 8 * Math.abs(sin(x * 0.1)) - 6 * cos(x * 0.25));
  }
  stroke(c, b, 1.65, 0.8);
  for (let i = 0; i < 3; i++) {
    const w = 24 - i * 6,
      x = 4 * cos(0.7 * t + i);
    line(c, [x - w, 30 + i * 4, x + w, 30 + i * 4], a, 1.35, 0.9 - i * 0.15);
  }
  c.restore();
  ring(c, 0, 0, 41, 41, 0, 0, tau, a, 2, 0.74);
}

function magnetar(c, s, t, a, b, v, f) {
  for (let i = 0; i < 7; i++) {
    const q = (i * tau) / 7 + 0.16 * t;
    const depth = 12 + (2 + 5 * v) * (1 + sin(t + i * 3));
    ring(
      c,
      36 * cos(q),
      36 * sin(q),
      depth,
      9 + 0.7 * i,
      q + 0.27 * sin(0.9 * t + i),
      -2.34,
      2.34,
      i % 3 ? a : b,
      1.7,
      0.63 + 0.27 * f
    );
  }
  dot(c, 0, 0, 38, '#240d19', 0.94);
  ring(c, 0, 0, 37, 37, 0, 0, tau, a, 3.5, 0.95);
  for (let i = 0; i < 3; i++) {
    const arg = t * 0.25 + (i * tau) / 3;
    ring(c, 0, 0, 32, 32, 0, arg, arg + 1.05, b, 1.9, 0.63);
    glint(c, 37 * cos(arg), 37 * sin(arg), 3 + 2 * v, b, 0.88);
  }
}

function koi(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 39, '#052127', 0.9);
  for (let i = 0; i < 2; i++) {
    c.save();
    c.rotate(i * PI + t * 0.33);
    const ink = i ? a : b;
    // Long tails bend into the wake of the other fish.
    const y = -8 + 6 * sin(t * 1.6 + i * PI);
    c.beginPath();
    c.moveTo(22, 24);
    c.bezierCurveTo(4, 49, -38, 46, -43, y);
    c.quadraticCurveTo(-35, y + 6, -32, y + 17);
    c.quadraticCurveTo(-24, 31, -15, 26);
    c.bezierCurveTo(-32, 32, -25, 18, -32, y);
    c.quadraticCurveTo(-12, 27, 12, 18);
    c.quadraticCurveTo(28, 14, 22, 24);
    fill(c, ink, 0.64 + 0.26 * f);
    stroke(c, ink, 1.5, 0.93);
    dot(c, 14, 23, 2.1, '#15212b');
    dot(c, 0, 29, 5 + 2 * v, i ? b : a, 0.83);
    c.restore();
  }
}

function nautilus(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 38, '#221834', 0.94);
  c.rotate(0.19 * sin(t * 0.6));
  const shell = (i) => 27 + 18 * i;
  for (let i = 0; i < 13; i++) {
    const u = i / 13,
      q = u * tau,
      r = shell(u);
    c.beginPath();
    c.arc(0, 0, r, q, q + 0.478);
    c.quadraticCurveTo(
      (r + 2) * cos(q + 0.1),
      (r + 2) * sin(q + 0.1),
      23 * cos(q - 0.13),
      23 * sin(q - 0.13)
    );
    stroke(c, i % 2 ? a : b, 2.1, 0.7 + 0.22 * f);
  }
  for (let i = 0; i < 6; i++) {
    const tip = 13 + 8 * i,
      y = 47 - i * 6 + 7 * cos(t + i * 0.72);
    c.beginPath();
    c.moveTo(31, -4);
    c.bezierCurveTo(51 + 4 * v, 6, tip + 20, y + 15, tip, y);
    stroke(c, i % 2 ? b : a, 1.9, 0.8);
  }
}

function tesla(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 36, '#0a1033', 0.95);
  for (let i = 0; i < 6; i++) {
    c.save();
    c.rotate(t * 0.18 + (i * PI) / 3);
    const q = i + t * 0.92;
    const w = 5 + 3 * sin(q) + 5 * v;
    line(
      c,
      [32, 0, 39, -w, 42, w * 0.5, 49, -w * 0.2, 52 + 3 * cos(q), w],
      i % 2 ? b : a,
      2,
      0.72 + 0.23 * f
    );
    ring(c, 0, 0, 34, 34, 0, -0.33, 0.32, a, 2.4, 0.9);
    dot(c, 53 + 3 * cos(q), w, 2.5, b, 0.94);
    c.restore();
  }
}
function cymatics(c, s, t, a, b, v, f) {
  dot(c, 0, 0, 37, '#071630', 0.93);
  for (let i = 0; i < 96; i++) {
    const q = (tau * i) / 96;
    const u = sin(4 * q - 0.32 * t);
    const r = 35 + 9 * u + 4 * cos(2 * q - t) * v;
    dot(c, r * cos(q), r * sin(q), 1.15 + 0.8 * f, u > 0 ? a : b, 0.91);
    if (!(i % 2)) dot(c, (74 - r) * cos(q), (74 - r) * sin(q), 1.5, u > 0 ? b : a, 0.85);
  }
}
function opal(c, s, t, a, b, v, f) {
  bulb(c, a, b, f);
  for (let i = 0; i < 3; i++) {
    const q = (tau * i) / 3 + t * 0.216;
    const x = 41 * cos(q),
      y = 41 * sin(q),
      r = 6 + 3 * i + 1.5 * v;
    dot(c, x, y, r, '#182549', 0.74);
    ring(c, x, y, r, r, 0, 0, PI, i % 2 ? a : b, 1.6, 0.93);
    ring(c, x, y, r, r, 0, PI, tau, i % 2 ? b : a, 1.6, 0.83);
    ring(c, x, y, r * 0.65, r * 0.65, 0, 3.56, 4.64, '#fff', 1.83, 0.85);
  }
}
function vault(c, s, t, a, b, v, f) {
  for (let i = 0; i < 3; i++) {
    const r = 43 - 6 * i,
      top = 2 * i - 6;
    c.beginPath();
    c.moveTo(-r, 32);
    c.arc(0, top, r, PI, tau);
    c.lineTo(r, 32);
    c.closePath();
    if (!i) fill(c, '#160f37', 0.94);
    stroke(c, i % 2 ? a : b, 2, 0.58 + 0.24 * f + 0.11 * sin(i * 0.72 + t));
    for (const side of [-1, 1]) line(c, [r * side, 32, (r + 6) * side, 39], a, 1.88, 0.91);
  }
  glint(c, 0, -42, 5 + 2 * v, '#fff', 0.88);
}

const forms = {
  ...tokens,
  polar,
  magnetar,
  koi,
  nautilus,
  tesla,
  cymatics,
  opal,
  vault,
  train: carriage,
  arms: tentacles,
  tide: jelly,
  space: planet,
  baubles: lantern,
  garden: grove,
  fire: ember,
  sound: vinyl,
  clock,
  iris: bloom,
  jewel: bloom,
  pendulum,
  metropolis,
  nave,
  woodchuck,
  stardust,
  redshift,
  manta,
  comb,
  mycelium,
  murmuration: flock,
  orrery,
  eclipse: shadow,
  pulsar: shadow,
  mirage,
  keys,
  marbles,
  dunes: balloon,
  courtship: love,
  equinox: mill,
  bloom: dahlia,
  musicbox: carousel,
  wishes: crystal,
  cuttle,
  moonbell: moon,
  helix,
  silks,
  lava,
  agate,
  julia,
  mosaic,
  trefoil,
  ferro,
  harmonograph,
  prism,
};

export function vessel(c, score, t, a, b, bass, spark, focus, index, flow, direction) {
  c.save();
  const kind = habitat(score);
  // The full-size scene and its miniatures share a director. The camera
  // can turn the scallops and petals while the symbol stays level.
  const s = t + index * 0.47 + score.n * 0.13 + 0.36 * flow[4] + 0.73 * direction[8 + index];
  // The shapes can breathe inside the same fixed controller targets.
  c.translate(0, kind === 'train' ? 0 : 1.7 * sin(s * 1.08) + flow[5] * 3.8);
  if (kind !== 'train' && kind !== 'metropolis') c.rotate(0.082 * direction[7] + 0.067 * direction[index]);
  const size = 0.89 + 0.08 * focus + 0.032 * flow[3] + 0.037 * direction[6];
  c.scale(size, size);
  light(c, 0, 0, 65, index === 2 && focus > 0.64 ? '#ff6c82' : a, 0.21 + 0.33 * focus + 0.09 * bass);
  const energy = Math.max(
    0,
    Math.min(1, 0.86 * bass + 0.14 * spark + 0.13 * flow[7] + 0.092 * direction[11])
  );
  forms[kind](c, score, s, a, b, energy, focus, index);
  if (focus > 0.005) {
    // A pair of travelling stars makes selection legible in a monochrome
    // frame too. The symbols themselves never swing out of reach.
    for (const sign of [-1, 1]) {
      const angle = 0.3 * sin(0.84 * t + flow[2]) + 0.13 * flow[0];
      const x = 47 * sign * cos(angle),
        y = 47 * sign * sin(angle);
      glint(c, x, y, (6.7 + spark * 2.5) * focus, '#ffffff', 0.99);
      dot(c, x, y, 2 * focus, '#fff4be', 0.95);
    }
  }
  c.restore();
}
