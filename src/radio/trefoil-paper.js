import { TAU, clamp, mix, smooth, wrap } from '../random.js';
import { Knot, samples } from './knot.js';
import { GreatCat, faceSpot, heart } from './trefoil-cat.js';

// The paper version: cats run round a knotted band before the evening sun, and
// now and then the band winds itself up round the sun into a great cat.
const knot = new Knot();
const pigments = [
  ['#f0435c', '#0a9c90', '#1d1c7a'],
  ['#ff6a3a', '#1f6fe0', '#3a1070'],
  ['#ffa02a', '#7a3ce0', '#1a1060'],
];
const coats = [
  ['#e0762c', '#9c4414'],
  ['#f6efe2', '#c96a2a'],
  ['#8b94a6', '#4c5365'],
  ['#e6cfa8', '#5b3726'],
];
let great;

export function trefoil({ w, h, c, clock, a, rect, oval, gradient, spot, design, m, mass }) {
  const [front, back, dark] = pigments[Math.floor(clamp(0.5 + 0.5 * design[9], 0, 0.999) * 3)];
  const floor = 300,
    sea = 60;
  const turn = wrap(clock + 8, 40),
    wound = smooth(16, 21, turn) * smooth(40, 35.5, turn),
    night = smooth(18, 22, turn) * smooth(39, 35, turn);
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, sea, '#6a62b0', '#ffce86'));
  c.globalAlpha = night;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, sea, '#141a4c', '#b5668a'));
  c.globalAlpha = 1;
  for (let i = 0; i < 9; i++)
    oval(w * a[i][0] * 1.3, -h * 0.75 + 34 * i, 210 + 60 * a[i][1], 9 + 4 * a[i][2], '#ffdfb455');
  great ??= new GreatCat(samples);
  great.step(clock, mass[0], turn - 21);
  // Seen from in front, a little from above.
  const scale = 112,
    drop = 26 - 116 * wound;
  const flat = (x, y, z) => {
    const k = scale / (1 - z / 11);
    return [x * k, drop - y * k];
  };
  const [bx, by] = flat(...heart);
  const sx = mix(330, bx, smooth(0, 0.5, wound)),
    sy = mix(-90, by, smooth(0, 0.5, wound));
  spot(sx, sy, 230, '#ffd98a88');
  oval(sx, sy, 52, 52, '#fff3cf');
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
  if (wound > 0) {
    // The lantern stands on the floor in rings of its own light.
    for (let i = 3; i > 0; i--) oval(sx, 336, 150 * i, 26 * i, '#ffc46a' + (night > 0.4 ? '40' : '18'));
    oval(sx, sy, 64, 64, '#fff3cf');
  }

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
    figure: great,
    wound,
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
  const cats = 4;
  for (let i = 0; i < cats; i++) {
    const k = Math.floor(samples * wrap(i / cats + 0.04 * clock, 1));
    parts.push([at(0, k)[2] + 0.5, k, i]);
  }
  c.lineCap = c.lineJoin = 'round';
  for (const [, i, who] of parts.sort((p, q) => p[0] - q[0])) {
    if (who >= 0) {
      runner(i, who);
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
    c.lineWidth = mix(6, 3.5, wound);
    c.beginPath();
    c.moveTo(...quad[0]);
    c.lineTo(...quad[1]);
    c.moveTo(...quad[3]);
    c.lineTo(...quad[2]);
    c.stroke();
  }
  if (wound >= 1) face();

  function face() {
    const spot = (x, y) => flat(...faceSpot(great, x, y));
    const [mx, my] = spot(0, -0.27);
    oval(mx - 17, my, 25, 23, '#fff0d8');
    oval(mx + 17, my, 25, 23, '#fff0d8');
    oval(mx, my - 13, 10, 7, '#f0707c');
    for (const s of [-1, 1]) {
      const [x, y] = spot(0.405 * s, 0.155);
      const open = Math.max(0.08, great.lids);
      oval(x, y, 30, 22 * open, '#8fe08a');
      oval(x + 5 * great.gaze[0], y, 7, 19 * open, '#14101c');
      oval(x, y, 30, 22 * open, dark, 4);
      c.strokeStyle = '#ffe9b8';
      c.lineWidth = 3;
      for (let k = -1; k < 2; k++) {
        c.beginPath();
        c.moveTo(...spot(0.3 * s, -0.3 + 0.05 * k));
        c.lineTo(...spot(0.99 * s, -0.33 + 0.16 * k));
        c.stroke();
      }
    }
  }

  function runner(i, who) {
    const [x, y] = flat(...at(0, i)),
      [u, v] = flat(...at(0, i + 5));
    const n = at(2, i),
      size = 0.62 * mix(1, 0.42, wound);
    const right = (u - x) * n[1] - (v - y) * -n[0] < 0 ? 1 : -1;
    const [coat, mark] = coats[who];
    c.save();
    c.translate(x, y);
    c.transform(
      (right * (u - x)) / Math.hypot(u - x, v - y),
      (right * (v - y)) / Math.hypot(u - x, v - y),
      -(right * (v - y)) / Math.hypot(u - x, v - y),
      (right * (u - x)) / Math.hypot(u - x, v - y),
      0,
      0,
    );
    // Their feet are on the side that the band turns outward.
    const up = (-n[0] * (v - y) - n[1] * (u - x)) * right > 0 ? 1 : -1;
    c.scale(size * right, size * up);
    c.strokeStyle = coat;
    for (let k = 0; k < 4; k++) {
      const q = TAU * (1.5 * clock + [0, 0.5, 0.25, 0.75][k] + 0.3 * who),
        hip = k < 2 ? -48 : 42;
      c.lineWidth = 17;
      c.beginPath();
      c.moveTo(hip, -66);
      c.quadraticCurveTo(
        hip + (k < 2 ? 18 : -8),
        -36,
        hip + 30 * Math.cos(q),
        -8 - 14 * Math.max(0, Math.sin(q)),
      );
      c.stroke();
    }
    c.lineWidth = 13;
    c.beginPath();
    c.moveTo(-60, -84);
    c.quadraticCurveTo(-112, -92, -104, -140 + 9 * Math.sin(3 * clock + who));
    c.stroke();
    oval(-6, -80, 72, 28, coat);
    c.strokeStyle = mark;
    c.lineWidth = 8;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(-50 + 24 * k, -104);
      c.lineTo(-46 + 24 * k, -84);
      c.stroke();
    }
    for (const e of [58, 100]) {
      c.fillStyle = coat;
      c.beginPath();
      c.moveTo(e - 15, -132);
      c.lineTo(e + (e < 80 ? -8 : 8), -172);
      c.lineTo(e + 17, -132);
      c.fill();
    }
    oval(80, -120, 38, 33, coat);
    for (const e of [68, 98]) {
      oval(e, -124, 9, 10, '#ffe06a');
      oval(e + 2, -124, 3.5, 8, '#15101c');
    }
    oval(86, -108, 4, 3, '#d9606c');
    c.restore();
  }
}
