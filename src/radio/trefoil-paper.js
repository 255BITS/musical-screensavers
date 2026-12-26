import { clamp, smooth, wrap } from '../random.js';
import { Knot, samples } from './knot.js';
// Enamel and gold under a sky that darkens to a curtain of light.
const pigments = [
  ['#c27539', '#109989', '#193468'],
  ['#ce6d2b', '#2769b9', '#3b2373'],
  ['#d78f3a', '#6740af', '#1a2460'],
];
export function trefoil({ w, h, c, clock: elapsed, meter, cache, a, rect, oval, gradient, spot, design, m, mass }) {
  const knot = (cache.knot ??= new Knot());
  const dt = clamp(elapsed - (cache.last ?? elapsed), 0, 0.2);
  cache.last = elapsed;
  const music = (cache.music = (cache.music ?? 0) + dt * meter.activity);
  const clock = 0.12 * elapsed + 0.88 * music;
  const [front, back] = pigments[Math.floor(clamp(0.5 + 0.5 * design[9], 0, 0.999) * 3)];
  const floor = 300,
    sea = 60;
  const turn = wrap(music, 45);
  const night = smooth(11, 16, turn) * smooth(40, 35, turn);
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, sea, '#6a62b0', '#ffce86'));
  c.globalAlpha = night;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, sea, '#141a4c', '#b5668a'));
  c.globalAlpha = 1;
  for (let i = 0; i < 9; i++)
    oval(w * a[i][0] * 1.3, -h * 0.75 + 34 * i, 210 + 60 * a[i][1], 9 + 4 * a[i][2], '#ffdfb455');
  const scale = 112, drop = 26;
  const flat = (x, y, z) => {
    const k = scale / (1 - z / 11);
    return [x * k, drop - y * k];
  };
  const sx = 330, sy = -90 - 55 * night;
  if (night > 0) {
    for (let i = 0; i < 170; i++) {
      const x = w * (2 * i / 169 - 1);
      const peak = -120 + 32 * Math.sin(x * 0.009 + 0.26 * clock) + 24 * Math.sin(x * 0.014 - 0.18 * clock);
      const high = peak - 95 - 125 * m[i % 12] - 20 * a[i][0];
      c.globalAlpha = night * (0.3 + 0.25 * a[i][1]);
      rect(x, high, w / 78, peak - high, gradient(0, high, 0, peak, '#738df800', '#735bd4', '#58efd4'));
    }
    c.globalAlpha = 1;
  }
  spot(sx, sy, 230, '#ffd98a88');
  oval(sx, sy, 52, 52, '#fff3cf');
  c.globalAlpha = night;
  oval(sx, sy, 52, 52, '#d9ebff');
  c.globalAlpha = 1;
  rect(-2 * w, sea, 4 * w, 2 * h, gradient(0, sea, 0, floor, '#d9a06a', '#4e6f9c'));
  for (let i = 0; i < 24; i++)
    oval(sx + (12 + 7 * i) * a[i][2], sea + 5 + 8 * i, 26 + 24 * m[i % 12], 1.8, '#ffe9b8aa');
  for (let i = -9; i <= 9; i++) {
    rect(i * 64 - 9, floor - 92, 18, 92, '#d8c3b2');
    oval(i * 64, floor - 38, 17, 26, '#eadacb');
    if (i % 4 === 0) {
      rect(i * 64 - 23, floor - 102, 46, 102, '#d2bba9');
      rect(i * 64 - 22, floor - 134, 44, 32, '#b5583a');
      oval(i * 64, floor - 178, 54, 52, '#2f6b45');
      for (let k = 0; k < 7; k++)
        oval(
          i * 64 + 40 * Math.cos(2.4 * k) * Math.sqrt(k / 8),
          floor - 178 + 40 * Math.sin(2.4 * k) * Math.sqrt(k / 8),
          6,
          6,
          '#ffa03c',
        );
    }
  }
  rect(-2 * w, floor - 104, 4 * w, 15, '#ead9c8');
  rect(-2 * w, floor, 4 * w, 2 * h, gradient(0, floor, 0, h, '#d98b70', '#a8463c'));
  for (let i = -8; i <= 8; i++) {
    c.strokeStyle = '#ffe4cf66';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(i * 90, floor);
    c.lineTo(i * 260 + 300, h + 60);
    c.moveTo(i * 90, floor);
    c.lineTo(i * 260 - 300, h + 60);
    c.stroke();
  }

  c.globalAlpha = 0.55 * night;
  rect(-2 * w, sea, 4 * w, 2 * h, '#241a4a');
  c.globalAlpha = 1;
  const lean = 0.5 + 0.16 * Math.sin(0.09 * clock),
    way = 0.17 * clock;
  const place = (x, y, z) => {
    const p = Math.cos(way) * x + Math.sin(way) * y,
      q = Math.cos(way) * y - Math.sin(way) * x,
      r = Math.cos(lean) * q - Math.sin(lean) * z,
      s = Math.sin(lean) * q + Math.cos(lean) * z,
      b = -0.6 * way;
    return [Math.cos(b) * p - Math.sin(b) * r, Math.sin(b) * p + Math.cos(b) * r, s];
  };
  knot.build({
    half: 3,
    open: 1,
    wire: 0,
    spin: 0.12 * clock,
    swell: 0.08 * mass[0],
    turn: place,
  });
  const at = (row, i) => {
    const k = 4 * (row * samples + (((i % samples) + samples) % samples));
    return [knot.data[k], knot.data[k + 1], knot.data[k + 2], knot.data[k + 3]];
  };
  const edge = (i, s) => {
    const p = at(0, i),
      e = at(1, i);
    return flat(p[0] + s * p[3] * e[0], p[1] + s * p[3] * e[1], p[2] + s * p[3] * e[2]);
  };
  const parts = [];
  for (let i = 0; i < samples; i += 3) parts.push([at(0, i)[2], i, -1]);
  cache.phase ??= 0;
  cache.phase += knot.stepWeight(cache.phase, 0.29 + 0.7 * meter.activity, dt);
  const k = Math.floor(samples * wrap(cache.phase, 1));
  parts.push([at(0, k)[2] + 0.5, k, 0]);
  c.lineCap = c.lineJoin = 'round';
  for (const [, i, who] of parts.sort((p, q) => p[0] - q[0])) {
    if (who >= 0) {
      const [x, y, z] = at(0, i), n = at(2, i);
      const r = 0.215, d = r + 0.05;
      const [px, py] = flat(x - d * n[0], y - d * n[1], z - d * n[2]);
      const size = scale * r / (1 - (z - d * n[2]) / 11);
      oval(px, py, size, size, gradient(px, py - size, px, py + size, '#fff5ab', '#d88431', '#60361b'));
      oval(px - size * 0.25, py - size * 0.45, 0.25 * size, 0.18 * size, '#fff8d8');
      continue;
    }
    const quad = [edge(i, 1), edge(i + 4, 1), edge(i + 4, -1), edge(i, -1)];
    const cross =
      (quad[1][0] - quad[0][0]) * (quad[3][1] - quad[0][1]) -
      (quad[1][1] - quad[0][1]) * (quad[3][0] - quad[0][0]);
    c.beginPath();
    for (const p of quad) c.lineTo(...p);
    c.closePath();
    c.fillStyle = cross > 0 ? front : back;
    c.fill();
    c.strokeStyle = '#ffd98a';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(...quad[0]);
    c.lineTo(...quad[1]);
    c.moveTo(...quad[3]);
    c.lineTo(...quad[2]);
    c.stroke();
  }
}
