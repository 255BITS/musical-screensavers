import { TAU } from '../random.js';

const { sin, cos, abs, PI } = Math;
const ice = '#a1ebff',
  ink = '#050c21',
  pearl = '#ffdfbc';

// A separate illustration pass for Canvas devices. Draw every limb from
// root to tip using a moving tangent so that the two edges taper together.
function stroke(c, color, width) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function paint(c, color, outline, width = 1.8) {
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (outline) stroke(c, outline, width);
}
function water({ c, w, h, rect, gradient, spot, a, b, d, t, wash, m }) {
  const x = 1.34 * w,
    y = 1.36 * h;
  rect(-x, -y, x * 2, y * 2, gradient(0, -y, 0, y, '#0f7199', '#042345', '#080a21', '#030410'));
  const sun = x * (0.26 * sin(t * 0.13) + 0.23 * wash[0]);
  spot(sun, -h, 1.46 * h, '#35ecf045');
  for (let i = 0; i < 17; i++) {
    const at = sun + x * a[i][1] + 42 * sin(0.57 * t + i);
    c.beginPath();
    c.moveTo(at, -y);
    c.lineTo(at - 143, y * 0.24);
    c.lineTo(at - 61, y * 0.24);
    c.lineTo(at + 153, -y);
    paint(c, gradient(0, -y, 0, y * 0.27, '#c7fffa1b', '#07acdf00'));
  }
  for (let i = 0; i < 207; i++) {
    const u = (0.6 + 0.27 * d[i][0] + i * 0.61803 + t * 0.064) % 1;
    const cx = x * (a[i][2] + 0.61 * b[i][1]) + 36 * sin(i + u * TAU);
    const s = 1 + 4 * abs(d[i][3]) + 3.7 * m[i % 12];
    ovalRing(cx, (0.5 - u) * 2 * y, s);
  }
  function ovalRing(x, y, s) {
    c.beginPath();
    c.arc(x, y, s, 0, TAU);
    stroke(c, '#99fbff40', 1.2);
  }
}
function ribbon(c, x, y, angle, steps, span, width, bend, tint, rim) {
  const l = [],
    r = [],
    dots = [];
  for (let k = 0; k <= steps; k++) {
    const q = k / steps;
    const h = width * Math.pow(1 - q, 1.12) + 0.8;
    const dx = cos(angle),
      dy = sin(angle);
    l.push([x - dy * h, y + dx * h]);
    r.push([x + dy * h, y - dx * h]);
    dots.push([x - dy * h * 0.61, y + dx * h * 0.61, h]);
    x += (span * dx) / steps;
    y += (span * dy) / steps;
    angle += bend(q) / steps;
  }
  c.beginPath();
  for (const p of l) c.lineTo(...p);
  for (const p of r.reverse()) c.lineTo(...p);
  paint(c, tint, rim);
  return dots;
}
function eye({ c, oval, spot, t, punch }, x, y, r, color) {
  const q = 0.096 + 0.18 * (1 - Math.pow(0.5 + 0.5 * sin(t * 1.1), 43));
  oval(x, y, r, r * 0.89, ink);
  oval(x, y, r * 0.83, r * 0.71, color);
  oval(x + sin(t) * 0.1 * r, y, r * 0.66, r * q * (1 + 0.26 * punch[0]), ink);
  oval(x - 0.37 * r, y - 0.32 * r, 0.113 * r, 0.107 * r, '#ffffff');
  spot(x, y - r * 0.7, r * 0.86, '#fff8d23b');
  c.beginPath();
  c.arc(x, y, r * 1.063, 3.53, 5.78);
  stroke(c, color, 3);
}
export function octopus(s) {
  const { c, t, a, b, d, colors, m, gradient, spot, oval, punch, wash, inflect } = s;
  water(s);
  c.translate(58 * sin(0.48 * t) + 72 * wash[1], -16 + 32 * cos(0.71 * t));
  c.rotate(0.16 * sin(0.57 * t) + 0.19 * wash[3]);
  spot(0, -48, 407, colors[1] + '3a');
  const flesh = gradient(-214, -226, 211, 119, colors[0], '#8a2b9c', '#ee5470', '#53227b');
  for (let i = 0; i < 8; i++) {
    const angle = 0.23 + (2.71 * i) / 7 + 0.08 * a[i][2];
    const phase = t * (0.69 + 0.093 * d[i][3]) + i * 2.4;
    const hand = i < 4 ? -1 : 1;
    const dots = ribbon(
      c,
      105 * cos(angle),
      -22,
      angle,
      60,
      386 + 177 * abs(cos(angle)) + 63 * b[i][2],
      41 + 14 * m[i],
      (u) =>
        4.71 * sin(6.71 * u + phase) +
        2.16 * sin(3.1 * u - t + i) +
        hand * (0.57 + 5.4 * u * u + 0.84 * inflect[1]),
      gradient(0, -58, hand * -321, 286, '#9433be', '#f46284', '#803abe', colors[0]),
      '#c9c3ffaf'
    );
    for (let k = 5; k < 60; k += 3) {
      const [x, y, h] = dots[k],
        r = 0.21 * h + 0.61;
      oval(x, y, r, r * 0.78, '#732768');
      oval(x, y, r, r * 0.78, pearl, 1.46);
      if (k % 2) spot(x, y, 2.4 * r, colors[0] + '5d');
    }
  }
  c.save();
  c.scale(1 + 0.057 * punch[0], 1 - 0.04 * punch[0]);
  c.beginPath();
  c.moveTo(0, 83);
  c.bezierCurveTo(-169, 84, -184, -119, -119, -231);
  c.bezierCurveTo(-68, -333, 81, -346, 136, -224);
  c.bezierCurveTo(192, -93, 163, 61, 0, 83);
  paint(c, flesh, '#fbb7ee', 3);
  c.clip();
  for (let i = 0; i < 212; i++) {
    const x = 187 * a[i][2],
      y = -106 + 221 * d[i][2];
    const r = 2.3 + 7 * abs(b[i][1]) + 3.8 * m[i % 12];
    oval(x, y, r, r * 0.73, colors[i % 3] + (i % 6 ? '83' : 'da'));
  }
  spot(-53, -201, 111, '#ffebb69f');
  c.restore();
  for (const side of [-1, 1]) eye(s, side * 99, -49, 46, '#ffbf51');
}
export function moonbell(s) {
  const { c, t, m, a, b, d, punch, inflect, wash, oval, spot, gradient, colors } = s;
  water(s);
  c.translate(-41 + 98 * sin(0.28 * t), -104 + 31 * cos(1.54 * t));
  c.rotate(0.29 + 0.2 * wash[1] + 0.19 * sin(0.62 * t));
  const r = 245 + 23 * sin(1.58 * t) - 37 * punch[0];
  spot(0, 0, 447, colors[1] + '63');
  for (let i = 0; i < 62; i++) {
    const h = 364 + 127 * a[i][0] + 36 * m[i % 12],
      x = cos(i * 2.41) * r * 0.91;
    c.beginPath();
    for (let j = 0; j <= 38; j++) {
      const u = j / 38,
        z = 6.16 * u - t * 1.23 + i * 0.723 + d[i][0];
      c.lineTo(
        x * (1 - u * 0.53) + u * (48 * sin(z) + 71 * b[i][2] + 52 * inflect[0]) + 3 * sin(43 * u + t),
        u * h
      );
    }
    stroke(c, colors[i % 3] + '8a', 1.6 + 3 * m[i % 12]);
  }
  for (let i = 0; i < 4; i++) {
    const dots = ribbon(
      c,
      61 * (i - 1.5),
      8,
      1.57,
      83,
      326 + 73 * b[i][0],
      19,
      (u) => 12 * sin(21 * u - t + i) + 4 * sin(8 * u - 1.46 * t),
      colors[(i + 1) % 3] + '60',
      ice + 'b9'
    );
    for (let j = 0; j < 83; j += 3) oval(dots[j][0], dots[j][1], 4, 3, '#ffffefa1');
  }
  c.beginPath();
  c.ellipse(0, 0, r, 209 + 26 * punch[0], 0, PI, TAU);
  for (let i = 0; i <= 144; i++) {
    const u = (i * PI) / 144;
    c.lineTo(r * cos(u), sin(u) * (72 + 13 * cos(u * 24)));
  }
  paint(c, gradient(0, -244, 0, 92, '#e5f8ffef', colors[0] + '86', colors[1] + '75', '#fdbdffb7'), ice, 3);
  for (let i = 0; i <= 28; i++) {
    const x = r * cos((i * PI) / 28);
    c.beginPath();
    c.moveTo(0, -192);
    c.quadraticCurveTo(x * 1.13, -132, x, 62 * sin((PI * i) / 28));
    stroke(c, ice + '78', 1.7 + 1.8 * m[i % 12]);
  }
  for (let i = 0; i < 4; i++)
    oval(93 * cos(i * 1.57 + t * 0.26), -116 + 37 * sin(i * 1.57 + t * 0.26), 44, 22, pearl, 6);
  for (let i = 0; i < 99; i++) {
    const q = (PI * i) / 98;
    oval(r * cos(q), sin(q) * (72 + 13 * cos(q * 24)), 3 + 4 * punch[2], 4, '#fff7d5');
  }
}
export function manta(s) {
  const { c, t, m, a, b, d, colors, punch, wash, inflect, oval, gradient, spot } = s;
  water(s);
  c.translate(46 * sin(t * 0.37), -66 + 37 * cos(t * 0.62));
  c.rotate(0.19 * sin(t * 0.49) + 0.29 * wash[1]);
  ribbon(c, 0, 88, 1.57, 51, 409, 9, (u) => 2.6 * sin(t * 0.42 - u * 5), ink, ice + '6c');
  const inkBlue = gradient(-101, -178, 74, 154, '#3786aa', '#152b56', '#071932', '#043953');
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    const roll = 0.5 + 0.5 * sin(1.68 * t + side * 0.27 + 0.3 * inflect[0]);
    const lift = 117 - 314 * roll - 53 * punch[0];
    const tip = 558 - 74 * roll + 26 * b[1 + side][3];
    c.beginPath();
    c.moveTo(-2, -153);
    c.bezierCurveTo(161, -168, 343, -22 + lift * 0.26, tip, lift);
    c.bezierCurveTo(tip * 0.76, lift + 83, 291, 173, 86, 168);
    c.quadraticCurveTo(48, 214, -2, 191);
    paint(c, inkBlue, ice + 'b6', 3);
    c.save();
    c.clip();
    c.beginPath();
    c.moveTo(23, -136);
    c.bezierCurveTo(148, -161, 413, 38 + lift * 0.14, tip, lift);
    c.bezierCurveTo(314, 96 + lift * 0.17, 231, -54, 104, -48);
    paint(c, gradient(74, -144, tip, lift, '#c6efff', '#2f8eb7', colors[0]));
    for (let i = 0; i < 234; i++) {
      const x = abs(a[i][1]) * 569,
        y = 192 * d[i][3] + (x * lift) / 552;
      const r = 1.8 + 5.2 * abs(b[i][1]) + m[i % 12] * 2.6;
      oval(x, y, r, r * 0.78, colors[i % 3] + (i % 4 ? '92' : 'f4'));
    }
    for (let i = 1; i <= 7; i++) {
      c.beginPath();
      c.moveTo(41, 4 + 20 * i);
      c.quadraticCurveTo(97, 3 + 17 * i, 97, 17 * i);
      stroke(c, ice + '65', 3.53);
    }
    c.restore();
    ribbon(
      c,
      39,
      -112,
      -0.88 + 0.081 * sin(1.7 * t),
      20,
      146,
      37,
      (u) => -0.44 - 2.71 * u,
      gradient(34, -131, 48, -236, '#063453', '#48bdd7', ice),
      ice
    );
    spot(101, -119, 54, '#8ff6ff6b');
    eye(s, 96, -118, 14, ice);
    c.restore();
  }
  oval(0, -3, 8, 157, '#10274e');
}
export function cuttle(s) {
  const { c, t, m, a, b, d, punch, wash, inflect, colors, oval, gradient } = s;
  water(s);
  c.rotate(-0.2 + 0.14 * cos(t * 0.49) + 0.13 * wash[1]);
  c.translate(53 * cos(t * 0.71), 34 * sin(t * 0.54));
  for (let i = 0; i < 8; i++) {
    const k = i / 7 - 0.5;
    ribbon(
      c,
      -159,
      121 * k,
      PI - 1.58 * k,
      32,
      259 + 96 * a[i][2] + 61 * m[i],
      14 + 7 * m[i],
      (u) => 3.4 * sin(9 * u + t + i) + 3 * k + 0.7 * inflect[0],
      colors[i % 3] + 'dc',
      ice + '77'
    );
  }
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(-151, 0);
    for (let j = 0; j < 121; j++) {
      const x = j / 120,
        y = sin(x * PI) * (176 + 26 * sin(29 * x + 4.7 * t) + 24 * m[j % 12]) + 31;
      c.lineTo(-151 + 544 * x, side * y);
    }
    c.lineTo(347, 0);
    paint(c, colors[0] + '71', ice, 3);
  }
  oval(106, 0, 288, 141 + 13 * punch[0], gradient(99, -147, 119, 152, colors[0], colors[1], colors[2], ink));
  c.save();
  c.clip();
  for (let j = 0; j < 24; j++) {
    const x = 560 * ((j / 24 + t * 0.12) % 1) - 143;
    c.beginPath();
    c.moveTo(x, -168);
    c.quadraticCurveTo(x + 114, 49, x, 164);
    stroke(c, colors[(j + 1) % 3] + '9d', 11 + 6 * m[j % 12]);
  }
  for (let i = 0; i < 351; i++) {
    const x = 136 + 349 * a[i][1],
      y = d[i][0] * 152,
      r = 3 + 5 * abs(b[i][2]);
    oval(x, y, r, r * 0.74, i % 4 ? '#1320538a' : pearl);
  }
  c.restore();
  oval(-136, 0, 104, 123, gradient(-146, -93, -97, 131, colors[0], colors[1], '#111143'));
  for (const side of [-1, 1]) eye(s, -166, side * 77, 39, pearl);
}
export function comb(s) {
  const { c, t, m, a, b, d, punch, wash, reverb, oval, spot, gradient, colors } = s;
  water(s);
  for (let n = 2; n >= 0; n--) {
    c.save();
    const k = n === 0 ? 1 : n === 1 ? 0.55 : 0.36;
    c.translate(
      (n === 0 ? 0 : n === 1 ? -428 : 419) + 68 * sin(t * 0.43 + n),
      139 * sin(t * 0.34 + n * 3.67) + 19
    );
    c.scale(k, k);
    c.rotate(0.56 * sin(0.33 * t + n) + 0.31 * wash[1] + a[n][2]);
    const r = 181 + 18 * sin(1.91 * t + n) + 21 * punch[0];
    spot(0, 0, 334, '#06caff3d');
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.moveTo(side * r * 0.4, 169);
        c.bezierCurveTo(
          side * 174,
          281,
          263 * sin(0.71 * t + n),
          362,
          side * 267 * sin(0.47 * t + i * 0.07),
          535
        );
        stroke(c, colors[i % 3] + '59', 1.47);
      }
    }
    oval(0, 0, r, 279, gradient(-r, 0, r, 0, '#49acecaf', '#09193671', '#5f3185a3', '#75eef2b3'));
    oval(0, 0, r, 279, ice + '9b', 2.7);
    for (let i = 0; i < 8; i++) {
      const phi = (i * TAU) / 8 + t * 0.46 + 0.36 * d[i + n][0];
      for (let j = 0; j < 49; j++) {
        const y = j * 10.9 - 260;
        const span = Math.sqrt(1 - (y * y) / (279 * 279));
        const x = r * span * cos(phi + 0.29 * sin((4.81 * j) / 49 + t) + 0.16 * reverb[0]);
        const hue = 360 * (j / 49 - 0.39 * t + 0.19 * b[i][2] + 0.079 * wash[0]);
        const radius = span * (9 + 3.6 * m[i] + 4.2 * punch[2]);
        oval(x, y, radius, 3.35, 'hsl(' + hue + ' 98% 68% / .9)');
        if (j % 3 === 0) oval(x, y, radius * 0.53, 1.86, '#e7ffffce');
      }
    }
    c.restore();
  }
}
