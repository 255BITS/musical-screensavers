import { TAU, random } from '../random.js';

// Who lives in the shell. Every chamber is a room, 1000 units wide and high,
// painted in daylight colors. The lamps are lit later, by the shader. The
// lodgers have pictures of their own, so that they can move to the music.
const { sin, cos, PI } = Math;
export const cell = 1024;

function kit(c, rng) {
  const p = {
    c,
    rng,
    box(x, y, w, h, color, r = 0) {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    },
    dot(x, y, r, color, ry = r, turn = 0) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, r, ry, turn, 0, TAU);
      c.fill();
    },
    ring(x, y, r, color, width, ry = r, from = 0, to = TAU) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.ellipse(x, y, r, ry, 0, from, to);
      c.stroke();
    },
    line(color, width, ...at) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < at.length; i += 2) c.lineTo(at[i], at[i + 1]);
      c.stroke();
    },
    // A smooth line or blob through points.
    curve(color, width, closed, ...at) {
      const n = at.length / 2;
      const get = (i) => (closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
      c.beginPath();
      c.moveTo(at[0], at[1]);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const [q, a, b, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)].map((k) => [
          at[2 * k],
          at[2 * k + 1],
        ]);
        c.bezierCurveTo(
          a[0] + (b[0] - q[0]) / 6,
          a[1] + (b[1] - q[1]) / 6,
          b[0] - (d[0] - a[0]) / 6,
          b[1] - (d[1] - a[1]) / 6,
          b[0],
          b[1],
        );
      }
      if (width) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.lineCap = 'round';
        c.stroke();
      } else {
        c.fillStyle = color;
        c.fill();
      }
    },
    shade(x, y, xx, yy, ...stops) {
      const g = c.createLinearGradient(x, y, xx, yy);
      stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
      return g;
    },
    ball(x, y, r, light, dark, ry = r) {
      const g = c.createRadialGradient(x - 0.35 * r, y - 0.4 * ry, 0.05 * r, x, y, 1.15 * Math.max(r, ry));
      g.addColorStop(0, light);
      g.addColorStop(1, dark);
      p.dot(x, y, r, g, ry);
    },
    eye(x, y, r, look = 0) {
      p.dot(x, y, r, '#fffdf4');
      p.dot(x + 0.3 * r * cos(look), y + 0.3 * r * sin(look), 0.58 * r, '#17131f');
      p.dot(x + 0.12 * r, y - 0.28 * r, 0.2 * r, '#fff');
    },
    frame(x, y, w, h, inside) {
      p.box(x - 14, y - 14, w + 28, h + 28, '#7a4a18', 6);
      p.box(x - 9, y - 9, w + 18, h + 18, '#e9b858', 4);
      p.box(x, y, w, h, inside);
    },
  };
  return p;
}

// Walls, ceiling and floor in perspective. The floor is the outer wall.
function shell(p, wall, floor, trim, pattern) {
  const { c } = p;
  p.box(0, 0, 1000, 1000, p.shade(0, 0, 1000, 0, '#0008', '#0000', '#0008'));
  c.fillStyle = wall[1];
  c.fillRect(0, 0, 1000, 1000);
  const side = (x, xx) => {
    c.fillStyle = p.shade(x, 0, xx, 0, wall[1], wall[2] ?? wall[1]);
    c.beginPath();
    [
      [x, 0],
      [xx, 130],
      [xx, 770],
      [x, 1000],
    ].forEach((q) => c.lineTo(...q));
    c.fill();
  };
  side(0, 130);
  side(1000, 870);
  c.fillStyle = p.shade(0, 0, 0, 130, wall[3] ?? '#3b2a22', '#6b5136');
  c.beginPath();
  [
    [0, 0],
    [1000, 0],
    [870, 130],
    [130, 130],
  ].forEach((q) => c.lineTo(...q));
  c.fill();
  p.box(130, 130, 740, 640, wall[0]);
  if (pattern) {
    c.save();
    c.beginPath();
    c.rect(130, 130, 740, 640);
    c.clip();
    pattern(p);
    c.restore();
  }
  c.fillStyle = p.shade(0, 770, 0, 1000, floor[0], floor[1]);
  c.beginPath();
  [
    [130, 770],
    [870, 770],
    [1000, 1000],
    [0, 1000],
  ].forEach((q) => c.lineTo(...q));
  c.fill();
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    p.line(floor[2] ?? '#0003', 3, 130 + 740 * u, 770, 1000 * u, 1000);
  }
  // Skirting and cornice.
  p.box(130, 742, 740, 28, trim);
  p.box(130, 130, 740, 20, trim);
  p.line('#fff3', 3, 130, 743, 870, 743);
  p.line('#0005', 4, 130, 771, 870, 771);
  p.line('#0004', 5, 130, 130, 130, 770);
  p.line('#0004', 5, 870, 130, 870, 770);
}
const paper =
  (color, step = 74) =>
  (p) => {
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 11; x++) {
        const at = [150 + x * step + (y % 2) * step * 0.5, 180 + y * step * 0.86];
        p.curve(color, 0, true, at[0], at[1] - 16, at[0] + 11, at[1], at[0], at[1] + 16, at[0] - 11, at[1]);
        p.dot(at[0], at[1] + 24, 3, color);
      }
  };
const stripes = (color) => (p) => {
  for (let x = 130; x < 880; x += 52) p.box(x, 130, 26, 640, color);
};
const tiles = (color, line) => (p) => {
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 14; x++) p.box(132 + x * 54, 132 + y * 54, 50, 50, (x + y) % 2 ? color : line, 5);
};
function rug(p, x, y, w, h, a, b) {
  p.dot(x, y, w, a, h);
  p.ring(x, y, w * 0.86, b, 7, h * 0.86);
  p.ring(x, y, w * 0.62, b, 4, h * 0.62);
  for (let i = 0; i < 24; i++)
    p.dot(x + 0.74 * w * cos((i * TAU) / 24), y + 0.74 * h * sin((i * TAU) / 24), 7, b, 4);
}
function books(p, x, y, w, h) {
  const inks = ['#8d2f2b', '#2f5a61', '#b98533', '#3c4577', '#5e6f35', '#7b3f66', '#d9c79a', '#274536'];
  let at = x;
  while (at < x + w - 9) {
    const wide = Math.min(x + w - at, 9 + 14 * p.rng()),
      tall = h * (0.72 + 0.26 * p.rng());
    const ink = inks[Math.floor(p.rng() * inks.length)];
    p.box(at, y + h - tall, wide - 1.5, tall, ink, 2);
    p.box(at + 2, y + h - tall * 0.82, wide - 5, 3, '#f0d48c');
    p.box(at + 2, y + h - tall * 0.24, wide - 5, 3, '#f0d48c');
    at += wide;
  }
}
function table(p, x, y, w, color, legs = 90) {
  p.box(x - w * 0.42, y, 14, legs, color);
  p.box(x + w * 0.42 - 14, y, 14, legs, color);
  p.box(x - w / 2, y - 8, w, 20, color, 6);
  p.line('#fff4', 3, x - w / 2 + 8, y - 5, x + w / 2 - 8, y - 5);
}
function lampOn(p, x, y, r, shade = '#ffe9b0') {
  p.line('#6a4a22', 6, x, 130, x, y - r);
  p.dot(x, y - r * 0.9, 9, '#c89a48');
  p.ball(x, y, r, '#fffdf0', shade);
}

// Each room: the lamps (x, y, reach), the set, the lodger and how it moves.
// A lodger is painted on 1000 units too. sway: [px, py, turn, hop].
export const rooms = [
  {
    // An octopus at the organ.
    lamps: [
      [250, 330, 0.62],
      [750, 330, 0.62],
      [500, 560, 0.35],
    ],
    sway: [500, 850, 0.05, 14],
    set(p) {
      shell(p, ['#7c2433', '#5b1826', '#6d1f2d'], ['#8a5a30', '#5e3a1c'], '#d9a441', paper('#a2394866'));
      p.box(250, 470, 500, 300, p.shade(0, 470, 0, 770, '#8a5426', '#4d2a12'), 10);
      for (let i = 0; i < 17; i++) {
        const x = 270 + i * 27.4,
          k = Math.abs(i - 8) / 8;
        const top = 175 + 150 * k * k + (i % 2) * 14;
        p.box(
          x,
          top,
          21,
          330 - (top - 175),
          p.shade(x, 0, x + 21, 0, '#9b6a1c', '#fff0b0', '#d19b36', '#6b440f'),
          8,
        );
        p.box(x + 4, 440, 13, 20, '#2a1608', 5);
      }
      p.box(235, 500, 530, 22, '#c78e3c', 6);
      p.box(280, 590, 440, 26, '#fbf5e4', 4);
      for (let i = 0; i < 28; i++)
        if (i % 7 !== 2 && i % 7 !== 6) p.box(290 + i * 15.4, 590, 8, 15, '#17131a');
      p.box(280, 622, 440, 26, '#f1e9d4', 4);
      for (let i = 0; i < 28; i++)
        if (i % 7 !== 1 && i % 7 !== 5) p.box(290 + i * 15.4, 622, 8, 15, '#17131a');
      p.box(430, 520, 140, 62, '#fffbe8', 4);
      for (let i = 0; i < 5; i++) p.line('#3a3040', 2, 440, 532 + i * 9, 560, 532 + i * 9);
      for (const x of [190, 810]) {
        p.line('#caa046', 9, x, 770, x, 470);
        for (const d of [-40, 0, 40]) {
          p.line('#caa046', 6, x, 500, x + d, 480, x + d, 440);
          p.box(x + d - 7, 400, 14, 40, '#fff8e2', 3);
          p.dot(x + d, 385, 9, '#ffd873', 17);
        }
      }
    },
    guest(p) {
      for (const [x, y, u] of [
        [250, 610, 1],
        [345, 590, 0.6],
        [655, 590, -0.6],
        [750, 610, -1],
        [300, 900, 1.2],
        [700, 900, -1.2],
        [420, 940, 0.4],
        [580, 940, -0.4],
      ]) {
        p.curve(
          '#7e2a63',
          46,
          false,
          500 - 60 * u,
          760,
          500 - 190 * u,
          780 + 30 * u * u,
          x + 30 * u,
          (y + 800) / 2,
          x,
          y,
        );
        p.curve(
          '#c65a97',
          30,
          false,
          500 - 60 * u,
          756,
          500 - 190 * u,
          776 + 30 * u * u,
          x + 30 * u,
          (y + 796) / 2,
          x,
          y - 3,
        );
        for (let i = 0; i < 5; i++)
          p.dot(x + (10 + 12 * i) * u * 0.7, y + 10 + 22 * i * (y > 700 ? -1 : 1), 5, '#ffd0dc');
      }
      p.box(395, 800, 210, 26, '#6d1420', 13);
      p.box(480, 820, 40, 110, '#8a5a24');
      p.ball(500, 640, 120, '#e88cb8', '#8a2f6c', 140);
      for (let i = 0; i < 9; i++)
        p.dot(440 + 130 * p.rng(), 540 + 120 * p.rng(), 7 + 8 * p.rng(), '#f7b3cc88');
      p.ring(500, 700, 85, '#fff', 0.1);
      p.curve('#231a2b', 0, true, 420, 772, 500, 800, 580, 772, 566, 830, 500, 812, 434, 830);
      p.dot(500, 803, 12, '#d43b45');
    },
  },
  {
    // A seahorse in the library.
    lamps: [
      [690, 430, 0.75],
      [230, 300, 0.4],
    ],
    sway: [560, 760, 0.045, 6],
    set(p) {
      shell(p, ['#2d4a3e', '#1d342c', '#24413a'], ['#7a4d28', '#4b2c15'], '#b98a45');
      for (let row = 0; row < 5; row++) {
        const y = 160 + row * 116;
        p.box(145, y, 460, 116, '#3a2112');
        p.box(145, y + 98, 460, 16, '#8d5a2c');
        for (let i = 0; i < 3; i++)
          if ((row * 3 + i) % 7 !== 4) books(p, 158 + i * 150, y + 8, 136, 90);
          else {
            p.ball(226 + i * 150, y + 62, 34, '#8fd0c6', '#24565c');
            p.box(206 + i * 150, y + 92, 40, 7, '#caa046');
          }
        for (let i = 0; i <= 3; i++) p.box(145 + i * 150, y, 10, 116, '#8d5a2c');
      }
      p.line('#d9a65a', 13, 170, 770, 300, 170);
      p.line('#d9a65a', 13, 235, 770, 365, 170);
      for (let i = 0; i < 9; i++)
        p.line('#d9a65a', 9, 183 + i * 14.4, 710 - i * 66, 248 + i * 14.4, 710 - i * 66);
      p.frame(680, 200, 140, 120, '#3c6f86');
      p.curve('#e8f2e6', 0, true, 700, 300, 725, 250, 745, 285, 770, 232, 805, 300);
      rug(p, 560, 890, 330, 72, '#7f2c33', '#e0b25c');
      p.box(690, 470, 12, 330, '#b98a45');
      p.curve('#ffe6a4', 0, true, 640, 470, 660, 400, 732, 400, 752, 470);
      p.box(655, 795, 82, 14, '#8d6328', 7);
      p.box(380, 520, 300, 270, p.shade(380, 0, 680, 0, '#a34e35', '#7a3222'), 60);
      p.box(410, 690, 240, 70, '#c06a48', 26);
      p.box(355, 620, 66, 170, '#8d3d29', 30);
      p.box(640, 620, 66, 170, '#8d3d29', 30);
    },
    guest(p) {
      p.curve(
        '#c9882a',
        62,
        false,
        500,
        470,
        560,
        560,
        545,
        660,
        500,
        740,
        440,
        800,
        380,
        780,
        385,
        735,
        420,
        735,
      );
      p.curve(
        '#ffd062',
        40,
        false,
        500,
        470,
        556,
        560,
        540,
        660,
        498,
        734,
        440,
        792,
        388,
        776,
        392,
        742,
        418,
        740,
      );
      for (let i = 0; i < 8; i++) p.line('#c98a2a', 6, 520 + 6 * i, 520 + 24 * i, 566 - 3 * i, 512 + 26 * i);
      p.curve('#ff9d3f', 0, true, 575, 560, 640, 540, 650, 600, 600, 640);
      p.ball(490, 440, 62, '#ffe08a', '#c98426');
      p.curve('#e8b047', 34, false, 470, 455, 410, 478, 365, 482);
      for (let i = 0; i < 5; i++)
        p.curve(
          '#ff9d3f',
          0,
          true,
          480 + 18 * i,
          392 + 5 * i * i * 0.4,
          496 + 24 * i,
          350 + 12 * i,
          510 + 18 * i,
          400 + 9 * i,
        );
      p.eye(470, 428, 22, 2.5);
      p.ring(470, 428, 30, '#e9c46a', 6);
      p.line('#e9c46a', 5, 440, 432, 415, 440);
      p.curve('#caa046', 22, false, 540, 610, 470, 620, 420, 600);
      p.box(330, 540, 70, 96, '#7b2733', 5);
      p.box(400, 540, 70, 96, '#94303d', 5);
      p.box(338, 534, 62, 92, '#fff7e2', 3);
      p.box(400, 534, 62, 92, '#f4ead0', 3);
      for (let i = 0; i < 7; i++) p.line('#8a7f70', 2.5, 346, 548 + i * 11, 392, 548 + i * 11);
      for (let i = 0; i < 7; i++) p.line('#8a7f70', 2.5, 408, 548 + i * 11, 454, 548 + i * 11);
    },
  },
  {
    // A crab cooks.
    lamps: [
      [500, 250, 0.6],
      [330, 640, 0.42],
    ],
    sway: [600, 860, 0.06, 18],
    set(p) {
      shell(
        p,
        ['#e8dcc0', '#b9a987', '#cfc09c'],
        ['#3b6a72', '#234850'],
        '#8a4a2a',
        tiles('#f0e6cc', '#a9cfc9'),
      );
      p.box(150, 270, 700, 18, '#7a4a22', 4);
      for (let i = 0; i < 7; i++) {
        const x = 200 + i * 98,
          r = 24 + 12 * ((i * 5) % 3);
        p.line('#5a3a1a', 7, x, 288, x, 350);
        p.ball(x, 350 + r, r, '#ffc58a', '#8c3f16');
      }
      for (let i = 0; i < 9; i++) {
        const x = 180 + i * 80;
        p.box(x, 218, 38, 52, ['#c94f3a', '#e3b04a', '#5b8f6a'][i % 3], 8);
        p.box(x + 4, 208, 30, 12, '#f2e6c8', 3);
      }
      p.box(160, 560, 360, 210, p.shade(0, 560, 0, 770, '#37434e', '#1c242c'), 12);
      p.box(150, 545, 380, 24, '#59656f', 8);
      p.box(200, 610, 250, 130, '#12100f', 12);
      for (let i = 0; i < 7; i++)
        p.curve(
          ['#ff7a1f', '#ffb52e', '#fff0a0'][i % 3],
          0,
          true,
          215 + i * 34,
          735,
          232 + i * 32,
          640 + 14 * (i % 3),
          250 + i * 32,
          735,
        );
      p.box(215, 450, 180, 100, p.shade(215, 0, 395, 0, '#8c3f16', '#ffc58a', '#a8531f'), 14);
      p.box(200, 470, 16, 24, '#5a3a1a');
      p.box(395, 470, 16, 24, '#5a3a1a');
      p.dot(305, 452, 92, '#e8763a', 15);
      for (let i = 0; i < 6; i++) p.dot(235 + i * 27, 448, 10, '#ffd77a', 6);
      table(p, 700, 650, 290, '#a5672f', 140);
      p.box(620, 622, 120, 14, '#e8c48c', 5);
      p.ball(790, 612, 30, '#ff9270', '#c23a24');
      p.ball(660, 605, 18, '#fff3c0', '#e0a93c');
      p.curve('#5f9a4a', 0, true, 700, 625, 712, 575, 735, 625);
    },
    guest(p) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          p.line(
            '#a92f1c',
            24,
            600 + s * 90,
            760 + i * 14,
            600 + s * (190 + 14 * i),
            750 + i * 40,
            600 + s * (210 + i * 6),
            850 + 24 * i,
          );
        p.line('#c9402a', 34, 600 + s * 110, 700, 600 + s * 200, 640, 600 + s * 190, 540);
        p.ball(600 + s * 190, 505, 58, '#ff8a63', '#b8301c', 66);
        p.curve('#3a0f0a', 0, true, 600 + s * 190 - 12, 440, 600 + s * 190, 520, 600 + s * 190 + 14, 440);
        p.line('#c9402a', 14, 600 + s * 40, 650, 600 + s * 46, 590);
        p.eye(600 + s * 48, 575, 26, 3);
      }
      p.ball(600, 720, 135, '#ff9a70', '#b22c18', 92);
      p.curve('#7a1a10', 8, false, 555, 745, 600, 772, 645, 745);
      p.box(540, 740, 120, 80, '#fffdf2', 20);
      p.box(535, 600, 130, 54, '#fffdf2', 10);
      p.dot(560, 580, 44, '#fffdf2');
      p.dot(640, 580, 44, '#f6f0e0');
      p.dot(600, 556, 52, '#ffffff');
      p.line('#8a5a2c', 12, 410, 470, 330, 380);
      p.dot(322, 372, 24, '#8a5a2c', 16);
    },
  },
  {
    // A puffer in the bath.
    lamps: [[500, 270, 0.75]],
    sway: [500, 640, 0.07, 16],
    set(p) {
      shell(
        p,
        ['#bfe3df', '#7fb1b2', '#9fcfcc'],
        ['#e6e9e6', '#93aeb4', '#5b7f8844'],
        '#f3efe0',
        tiles('#d3eeea', '#8fc9c8'),
      );
      p.dot(500, 380, 158, '#caa046', 158);
      p.dot(500, 380, 142, '#174a66');
      p.dot(500, 380, 142, p.shade(0, 240, 0, 520, '#4fc1cf', '#123a5c'));
      p.curve(
        '#0e2f4a',
        0,
        true,
        380,
        480,
        420,
        400,
        440,
        470,
        480,
        380,
        500,
        480,
        560,
        420,
        600,
        480,
        500,
        530,
      );
      p.dot(560, 330, 26, '#ffcf6a', 13);
      p.line('#caa046', 9, 500, 240, 500, 520);
      p.line('#caa046', 9, 360, 380, 640, 380);
      for (let i = 0; i < 12; i++)
        p.dot(500 + 150 * cos((i * TAU) / 12), 380 + 150 * sin((i * TAU) / 12), 7, '#ffe6a4');
      p.line('#c08a34', 15, 800, 700, 800, 330, 720, 330);
      p.dot(715, 345, 40, '#e9b858', 14);
      p.box(170, 560, 90, 210, '#a5672f', 8);
      for (let i = 0; i < 3; i++) p.box(178, 575 + i * 40, 74, 30, ['#ff9d86', '#fff7e4', '#7fd0c4'][i], 10);
      rug(p, 500, 930, 260, 44, '#e27f6c', '#fff0d4');
    },
    guest(p) {
      p.ball(500, 560, 150, '#ffe9a0', '#d08a2a');
      for (let i = 0; i < 26; i++) {
        const a = PI + (i / 25) * PI,
          r = 146;
        p.line(
          '#b87420',
          6,
          500 + r * cos(a),
          560 + r * sin(a),
          500 + (r + 26) * cos(a),
          560 + (r + 26) * sin(a),
        );
      }
      for (let i = 0; i < 12; i++)
        p.dot(410 + 180 * p.rng(), 440 + 90 * p.rng(), 10 + 8 * p.rng(), '#b8742066');
      p.eye(440, 540, 34, -0.4);
      p.eye(560, 540, 34, -2.7);
      p.dot(500, 600, 26, '#c2562e', 18);
      p.dot(500, 600, 14, '#5c1d14', 9);
      p.curve('#ffc04a', 0, true, 352, 560, 280, 520, 290, 610);
      p.curve('#ffc04a', 0, true, 648, 560, 720, 520, 710, 610);
      p.dot(500, 412, 74, '#ff7f8e', 30);
      p.box(280, 650, 440, 170, p.shade(0, 650, 0, 820, '#ffffff', '#aebfc4'), 80);
      p.box(250, 640, 500, 34, '#ffffff', 17);
      p.dot(330, 830, 26, '#caa046', 34);
      p.dot(670, 830, 26, '#caa046', 34);
      for (let i = 0; i < 34; i++)
        p.ball(280 + 440 * ((i * 0.618) % 1), 640 - 40 * p.rng(), 14 + 22 * p.rng(), '#ffffff', '#b9dfee');
      p.ball(690, 600, 26, '#ffe04a', '#e0a01a');
      p.ball(712, 572, 17, '#ffe04a', '#e0a01a');
      p.curve('#ff7a2a', 0, true, 724, 570, 748, 576, 724, 582);
    },
  },
  {
    // A starfish in bed.
    lamps: [
      [760, 560, 0.42],
      [330, 300, 0.36],
    ],
    sway: [500, 720, 0.02, 7],
    set(p) {
      shell(p, ['#33407a', '#222b57', '#2b3668'], ['#6b4a6e', '#43304a'], '#a7a0d8', (q) => {
        for (let i = 0; i < 60; i++) {
          const x = 140 + 720 * q.rng(),
            y = 150 + 560 * q.rng(),
            r = 4 + 7 * q.rng();
          for (let j = 0; j < 2; j++)
            q.line(
              '#ffe9a855',
              3,
              x - r * cos((j * PI) / 2),
              y - r * sin((j * PI) / 2),
              x + r * cos((j * PI) / 2),
              y + r * sin((j * PI) / 2),
            );
        }
      });
      p.dot(330, 300, 74, '#ffe9a8');
      p.dot(365, 280, 66, '#33407a');
      p.frame(650, 210, 150, 170, '#20517a');
      p.curve('#8fd0e0', 6, false, 665, 330, 700, 310, 730, 335, 785, 312);
      p.dot(725, 260, 20, '#ffe9a8');
      p.box(250, 330, 26, 460, '#a5672f', 10);
      p.box(724, 430, 14, 30, '#a5672f');
      p.curve(
        '#7c5fb0',
        0,
        true,
        250,
        330,
        500,
        240,
        700,
        330,
        700,
        390,
        640,
        360,
        580,
        392,
        520,
        360,
        460,
        392,
        400,
        360,
        340,
        392,
        280,
        360,
        250,
        400,
      );
      p.box(676, 330, 26, 460, '#a5672f', 10);
      p.box(265, 560, 420, 60, '#fff7ea', 26);
      p.box(262, 680, 440, 110, p.shade(0, 680, 0, 790, '#8a5426', '#54300f'), 14);
      p.box(720, 650, 100, 130, '#8a5426', 8);
      p.box(735, 700, 70, 8, '#e9b858');
      p.box(764, 600, 10, 50, '#caa046');
      p.curve('#fff0bd', 0, true, 728, 605, 746, 540, 792, 540, 810, 605);
      rug(p, 480, 900, 260, 48, '#4f5fa8', '#d5cdf5');
      p.dot(330, 880, 42, '#ff9db0', 18);
      p.dot(420, 890, 42, '#ff9db0', 18);
    },
    guest(p) {
      const star = (color, r, k) => {
        const at = [];
        for (let i = 0; i < 10; i++) {
          const a = -PI / 2 + (i * PI) / 5,
            q = i % 2 ? r * k : r;
          at.push(470 + q * cos(a), 610 + 0.92 * q * sin(a));
        }
        p.curve(color, 0, true, ...at);
      };
      star('#c2502c', 160, 0.55);
      star('#ff9a62', 148, 0.55);
      for (let i = 0; i < 24; i++)
        p.dot(470 + i * 5 * cos(i * 2.4), 600 + i * 5 * sin(i * 2.4), 6, '#ffd0a4');
      p.curve('#5a2418', 7, false, 415, 585, 435, 600, 455, 585);
      p.curve('#5a2418', 7, false, 485, 585, 505, 600, 525, 585);
      p.dot(470, 630, 11, '#8a2f22', 14);
      p.curve('#5a78d0', 0, true, 395, 510, 470, 400, 610, 430, 640, 480, 590, 470, 540, 520);
      p.dot(648, 490, 24, '#fff');
      p.box(262, 650, 440, 100, p.shade(262, 0, 702, 0, '#5a78c8', '#86a4ee', '#4c66b4'), 30);
      for (let i = 0; i < 7; i++) p.dot(300 + i * 62, 700, 15, i % 2 ? '#ffe9a8' : '#c5d4ff');
      p.box(262, 642, 440, 26, '#fff7ea', 13);
    },
  },
  {
    // A snail waters the greenhouse.
    lamps: [[500, 230, 0.95]],
    sway: [420, 880, 0.05, 6],
    set(p) {
      shell(p, ['#9fd6c4', '#5b9a88', '#7abda8', '#5b8a7a'], ['#a88a5e', '#6a5232'], '#f0ead4', (q) => {
        for (let x = 130; x < 900; x += 92) q.line('#f0ead4', 9, x, 130, x, 780);
        for (const y of [260, 420, 580]) q.line('#f0ead4', 9, 130, y, 870, y);
      });
      const pot = (x, y, r, kind) => {
        const green = ['#2f7d4a', '#4aa35a', '#7cc069'];
        for (let i = 0; i < 11; i++) {
          const a = -PI / 2 + (i - 5) * 0.24,
            long = r * (2.3 + 1.2 * p.rng());
          const tip = [x + long * cos(a), y - r * 0.6 + long * sin(a)];
          if (kind === 0)
            p.curve(
              green[i % 3],
              0,
              true,
              x - 7,
              y - r,
              x + 0.5 * long * cos(a) - 14,
              y - r + 0.6 * long * sin(a),
              ...tip,
              x + 0.5 * long * cos(a) + 14,
              y - r + 0.6 * long * sin(a),
              x + 7,
              y - r,
            );
          else {
            p.curve(
              kind === 1 ? '#e2607a' : '#ff9d5c',
              13,
              false,
              x,
              y - r * 0.6,
              x + 0.5 * long * cos(a) + 9 * sin(i),
              y - r + 0.5 * long * sin(a),
              ...tip,
            );
            p.dot(tip[0], tip[1], 13, kind === 1 ? '#ffb1bd' : '#ffd79a');
          }
        }
        p.curve(
          '#b65a30',
          0,
          true,
          x - r,
          y - r,
          x + r,
          y - r,
          x + r * 0.72,
          y + r * 0.6,
          x - r * 0.72,
          y + r * 0.6,
        );
        p.box(x - r * 1.12, y - r * 1.2, r * 2.24, r * 0.4, '#d0713f', 6);
      };
      p.box(150, 560, 700, 18, '#8a5a2c', 4);
      pot(230, 540, 40, 0);
      pot(370, 540, 36, 1);
      pot(630, 540, 38, 0);
      pot(770, 540, 42, 2);
      pot(210, 780, 62, 2);
      pot(720, 800, 74, 0);
      pot(850, 850, 58, 1);
      for (let i = 0; i < 5; i++)
        p.curve(
          '#2f7d4a',
          7,
          false,
          180 + i * 160,
          130,
          200 + i * 160,
          180,
          176 + i * 160,
          230 + 20 * (i % 2),
        );
      for (let i = 0; i < 15; i++)
        p.dot(180 + (i % 5) * 160 + 14 * sin(i * 3), 150 + 30 * Math.floor(i / 5), 13, '#4aa35a', 8, i);
    },
    guest(p) {
      p.curve(
        '#d9a86a',
        0,
        true,
        220,
        880,
        260,
        820,
        420,
        800,
        520,
        740,
        560,
        640,
        620,
        640,
        630,
        730,
        580,
        850,
        520,
        890,
        300,
        900,
      );
      p.ball(380, 730, 128, '#ffd2a0', '#a8513c');
      for (let i = 0; i < 90; i++)
        p.dot(380 + i * 1.32 * cos(i * 0.21), 730 + i * 1.32 * sin(i * 0.21), 2.5 + i * 0.05, '#8c3a2e');
      p.line('#d9a86a', 13, 590, 650, 575, 560);
      p.line('#d9a86a', 13, 620, 650, 650, 565);
      p.eye(573, 545, 22, 0.4);
      p.eye(652, 550, 22, 0.4);
      p.curve('#7a3a24', 6, false, 585, 700, 605, 712, 625, 698);
      p.box(560, 760, 110, 84, '#7fb8c9', 14);
      p.line('#7fb8c9', 18, 660, 790, 740, 730);
      p.dot(748, 722, 26, '#a6d6e4', 12, -0.7);
      p.ring(565, 800, 40, '#5d98ab', 12, 34);
      for (let i = 0; i < 12; i++) p.dot(755 + 5 * (i % 4) + i * 2, 740 + 13 * i, 4.5, '#dff8ff', 8);
    },
  },
  {
    // A turtle at the telescope.
    lamps: [
      [250, 420, 0.5],
      [640, 720, 0.4],
    ],
    sway: [420, 800, 0.03, 8],
    set(p) {
      shell(p, ['#1d2f52', '#121f3a', '#172747', '#0f1a30'], ['#5c4630', '#372716'], '#b98a45', (q) => {
        q.dot(560, 420, 262, '#b98a45');
        q.dot(560, 420, 244, '#081127');
        for (let i = 0; i < 130; i++) {
          const a = i * 2.4,
            r = 240 * Math.sqrt(q.rng());
          q.dot(
            560 + r * cos(a),
            420 + r * sin(a),
            1.5 + 3.5 * q.rng() ** 3,
            ['#fff', '#ffe2a8', '#a8d4ff'][i % 3],
          );
        }
        const figure = [
          [430, 330],
          [480, 300],
          [530, 330],
          [575, 370],
          [640, 360],
          [650, 430],
          [585, 440],
          [575, 370],
        ];
        q.line('#ffe2a877', 3, ...figure.flat());
        for (const [x, y] of figure) q.dot(x, y, 7, '#fff6d4');
        q.ball(690, 540, 44, '#f3c98a', '#8d4a2c');
        q.ring(690, 540, 74, '#f1dcae', 9, 17);
        for (let i = 0; i < 8; i++)
          q.line('#b98a45', 6, 560, 420, 560 + 250 * cos((i * TAU) / 8), 420 + 250 * sin((i * TAU) / 8));
      });
      p.box(160, 380, 130, 390, '#4a2f18', 8);
      for (let i = 0; i < 4; i++) books(p, 170, 400 + i * 90, 110, 74);
      p.ball(250, 360, 32, '#fff3c4', '#ffb74a');
      table(p, 700, 730, 260, '#8a5426', 150);
      p.curve('#f3e3b8', 0, true, 590, 722, 640, 700, 800, 702, 820, 722);
      p.ball(760, 670, 44, '#7fc4c0', '#235a68');
      p.ring(760, 670, 56, '#caa046', 6, 56, -1.2, 1.9);
      p.line('#caa046', 14, 520, 610, 470, 800);
      p.line('#caa046', 14, 520, 610, 580, 810);
      p.line('#caa046', 14, 520, 610, 522, 790);
      p.line('#8a5a20', 64, 430, 660, 660, 480);
      p.line('#e9b858', 50, 430, 660, 660, 480);
      p.line('#fff0b8', 10, 440, 640, 650, 476);
      p.line('#8a5a20', 76, 650, 488, 680, 464);
    },
    guest(p) {
      p.ball(300, 740, 128, '#8dbb6a', '#365f33', 104);
      for (let i = 0; i < 7; i++)
        p.dot(
          300 + 74 * cos(i * 1.05) * (i ? 1 : 0),
          730 + 56 * sin(i * 1.05) * (i ? 1 : 0),
          30,
          '#c9b25a77',
          24,
        );
      p.ring(300, 750, 130, '#d8c06a', 14, 92, 0.1, 3);
      p.box(200, 820, 60, 60, '#7ba85c', 24);
      p.box(340, 820, 60, 60, '#7ba85c', 24);
      p.line('#7ba85c', 60, 390, 720, 420, 660);
      p.ball(420, 640, 62, '#bfe08c', '#5e8b46', 52);
      p.eye(432, 622, 18, -0.4);
      p.curve('#38582c', 6, false, 440, 664, 460, 666, 474, 656);
      p.curve('#33407a', 0, true, 370, 606, 450, 590, 480, 594, 440, 470);
      for (const [x, y] of [
        [420, 570],
        [446, 540],
        [440, 588],
      ])
        p.dot(x, y, 6, '#ffe28a');
    },
  },
  {
    // Two jellyfish waltz.
    lamps: [[500, 260, 1.1]],
    sway: [500, 560, 0.13, 26],
    set(p) {
      shell(
        p,
        ['#e9c9b8', '#b58a80', '#cfa597', '#c99c8a'],
        ['#d9a860', '#8a5a2c', '#6b3f1c66'],
        '#f6e6c0',
        stripes('#dcae9f66'),
      );
      for (const x of [215, 500, 785]) {
        p.box(x - 74, 330, 148, 410, '#f6e6c0', 74);
        p.box(x - 60, 346, 120, 394, p.shade(0, 346, 0, 740, '#2b7c98', '#0e3550'), 60);
        for (let i = 0; i < 4; i++) p.dot(x - 30 + 20 * i, 450 + 50 * i, 6, '#9fe6ee88');
        p.line('#f6e6c0', 6, x, 346, x, 740);
        p.line('#f6e6c0', 6, x - 60, 520, x + 60, 520);
      }
      for (const x of [358, 642]) {
        p.box(x - 20, 180, 40, 570, p.shade(x - 20, 0, x + 20, 0, '#caa98c', '#fff7e4', '#b8937a'));
        p.box(x - 32, 168, 64, 26, '#e9b858', 6);
        p.box(x - 32, 730, 64, 30, '#e9b858', 6);
      }
      p.line('#caa046', 8, 500, 130, 500, 190);
      for (let row = 0; row < 3; row++)
        for (let i = 0; i <= 10 - 2 * row; i++) {
          const w = 150 - 42 * row,
            x = 500 - w + (2 * w * i) / (10 - 2 * row),
            y = 215 + row * 34 + 18 * (1 - ((x - 500) / w) ** 2);
          p.dot(x, y - 10, 5, '#fff3c0', 10);
          p.dot(x, y + 12, 6, '#e8fbff', 12);
        }
      p.ring(500, 210, 150, '#e9b858', 8, 24);
      p.ring(500, 880, 300, '#f3cf8c66', 9, 60);
      p.ring(500, 880, 210, '#f3cf8c66', 7, 42);
    },
    guest(p) {
      const jelly = (x, y, a, b, s) => {
        for (let i = 0; i < 7; i++)
          p.curve(
            i % 2 ? a : b,
            9,
            false,
            x - 60 + 20 * i,
            y + 20,
            x - 66 + 22 * i + 18 * s,
            y + 110,
            x - 60 + 20 * i - 14 * s,
            y + 200,
            x - 50 + 18 * i + 26 * s,
            y + 280 - 12 * Math.abs(i - 3),
          );
        p.curve(
          p.shade(0, y - 100, 0, y + 40, '#ffffff', a),
          0,
          true,
          x - 92,
          y + 34,
          x - 80,
          y - 50,
          x,
          y - 100,
          x + 80,
          y - 50,
          x + 92,
          y + 34,
          x + 46,
          y + 18,
          x,
          y + 36,
          x - 46,
          y + 18,
        );
        p.dot(x + 22 * s, y - 14, 9, '#2a1f3c', 12);
        p.dot(x + 54 * s, y - 14, 9, '#2a1f3c', 12);
        p.dot(x + 70 * s, y + 6, 11, '#ff8fa5aa', 7);
      };
      jelly(390, 520, '#ff9ec4', '#ffd7ec', 1);
      jelly(615, 510, '#8ab8ff', '#d5ecff', -1);
      p.curve('#ff9ec4', 14, false, 440, 560, 500, 590, 560, 560);
      p.curve('#231a2b', 0, true, 555, 410, 675, 410, 668, 426, 562, 426);
      p.box(580, 336, 70, 78, '#231a2b', 6);
      p.box(580, 392, 70, 12, '#d43b45');
      p.dot(350, 430, 16, '#ff4f6e');
      p.dot(372, 420, 16, '#ff7f96');
    },
  },
  {
    // A lobster minds the engine.
    lamps: [
      [330, 560, 0.55],
      [760, 260, 0.4],
    ],
    sway: [690, 860, 0.07, 10],
    set(p) {
      shell(p, ['#4a4038', '#2e2620', '#3a312a', '#241d18'], ['#5a5a5e', '#333338'], '#a5672f', (q) => {
        for (let y = 0; y < 14; y++)
          for (let x = 0; x < 9; x++)
            q.box(
              132 + x * 92 - (y % 2) * 46,
              132 + y * 46,
              88,
              42,
              `hsl(${14 + 8 * q.rng()},32%,${20 + 9 * q.rng()}%)`,
              4,
            );
      });
      const gear = (x, y, r, n, color, inside) => {
        for (let i = 0; i < n; i++) {
          p.c.save();
          p.c.translate(x, y);
          p.c.rotate((i * TAU) / n);
          p.box(r - 6, -0.13 * r - 3, 26, 0.26 * r + 6, color, 4);
          p.c.restore();
        }
        p.ball(x, y, r, inside, color);
        p.ring(x, y, r * 0.72, '#0004', 5);
        for (let i = 0; i < 5; i++)
          p.dot(x + 0.45 * r * cos((i * TAU) / 5), y + 0.45 * r * sin((i * TAU) / 5), r * 0.17, '#1a1410');
        p.dot(x, y, r * 0.16, '#fff0b8');
      };
      gear(620, 300, 110, 16, '#9b6a1c', '#ffd97a');
      gear(790, 420, 74, 11, '#7c4a24', '#e9985a');
      gear(480, 250, 54, 9, '#6a6f78', '#d0d8e0');
      p.box(170, 330, 330, 440, p.shade(170, 0, 500, 0, '#5c2f16', '#e08a4a', '#ffc58a', '#8c4a20'), 60);
      for (const y of [400, 690]) {
        p.box(162, y, 346, 26, '#6b3a1a', 6);
        for (let i = 0; i < 12; i++) p.dot(180 + i * 28, y + 13, 6, '#ffd59a');
      }
      p.dot(330, 555, 92, '#5c2f16');
      p.dot(330, 555, 76, '#ff8a1f');
      p.dot(330, 565, 56, '#ffc93e');
      p.dot(330, 575, 34, '#fff6c8');
      for (let i = -2; i < 3; i++) p.line('#3a1d0c', 9, 330 + i * 28, 485, 330 + i * 28, 625);
      p.line('#c9803e', 34, 330, 330, 330, 200, 560, 200);
      p.line('#c9803e', 26, 500, 620, 580, 620, 580, 770);
      for (const x of [560, 640]) {
        p.dot(x, 540, 36, '#e9b858');
        p.dot(x, 540, 28, '#fffbe8');
        p.line('#c2332a', 5, x, 540, x + 18, 522);
      }
      p.ball(760, 260, 26, '#fff8d8', '#ffbe55');
    },
    guest(p) {
      for (let i = 0; i < 6; i++) p.ball(700 - i * 3, 700 + i * 34, 76 - i * 7, '#ff8a6a', '#a3261a', 30);
      for (const s of [-1, 0, 1]) p.ball(690 + 40 * s, 905, 34, '#ff8a6a', '#a3261a', 22);
      for (const s of [-1, 1]) {
        p.line('#c23a28', 24, 700 + 60 * s, 660, 700 + 140 * s, 620, 700 + 130 * s, 520);
        p.ball(700 + 130 * s, 490, 46, '#ff9a78', '#b02c1c', 62);
        p.line('#5c120c', 7, 700 + 130 * s, 440, 700 + 130 * s, 500);
        p.curve('#c23a28', 6, false, 700 + 20 * s, 590, 700 + 70 * s, 500, 700 + 60 * s, 420);
        p.line('#c23a28', 10, 700 + 26 * s, 600, 700 + 30 * s, 572);
        p.eye(700 + 30 * s, 566, 17, 2);
        for (let i = 0; i < 3; i++)
          p.line('#a3261a', 11, 700 + 62 * s, 720 + 34 * i, 700 + 116 * s, 750 + 38 * i);
      }
      p.ball(700, 640, 78, '#ff9a78', '#b02c1c', 66);
      p.curve('#5c120c', 6, false, 675, 660, 700, 672, 725, 660);
      p.box(640, 690, 120, 100, '#3c5a8a', 14);
      p.line('#3c5a8a', 12, 655, 700, 655, 650);
      p.line('#3c5a8a', 12, 745, 700, 745, 650);
      p.line('#c8d0d8', 20, 560, 540, 520, 400);
      p.ring(514, 378, 26, '#c8d0d8', 15, 26, -0.9, 3.9);
    },
  },
  {
    // Clownfish take tea.
    lamps: [[500, 330, 0.85]],
    sway: [500, 600, 0.05, 12],
    set(p) {
      shell(
        p,
        ['#e7a45a', '#a8662c', '#c98540', '#8a5426'],
        ['#7c3f3a', '#4a2424'],
        '#fff0cc',
        paper('#f3c07c88', 82),
      );
      p.box(170, 380, 170, 390, '#5e7f5a', 8);
      for (let i = 0; i < 3; i++) {
        p.box(180, 400 + i * 116, 150, 100, '#3f5c40');
        for (let j = 0; j < 3; j++) {
          p.dot(208 + j * 46, 462 + i * 116, 21, ['#fff7ea', '#8fc9e0', '#ffb8a8'][(i + j) % 3]);
          p.ring(208 + j * 46, 462 + i * 116, 13, '#3a6a9a', 3);
        }
        p.box(176, 490 + i * 116, 158, 10, '#8fae7c');
      }
      p.frame(660, 230, 170, 130, '#7ac0c8');
      p.curve('#fff3d8', 0, true, 700, 320, 745, 260, 760, 320);
      p.box(690, 322, 100, 10, '#7a4a22');
      lampOn(p, 500, 320, 56);
      p.curve('#c2483a', 0, true, 420, 330, 450, 262, 550, 262, 580, 330);
      rug(p, 500, 910, 330, 60, '#2f5a61', '#f0c878');
      p.box(486, 720, 28, 150, '#7a4a22');
      p.dot(500, 870, 90, '#7a4a22', 18);
      p.dot(500, 720, 230, '#fffaf0', 44);
      p.curve(
        '#fffaf0',
        0,
        true,
        272,
        722,
        330,
        800,
        390,
        768,
        450,
        806,
        510,
        770,
        570,
        806,
        630,
        768,
        690,
        796,
        728,
        722,
      );
      p.ball(500, 670, 50, '#ffffff', '#7fb0d0', 40);
      p.curve('#a8c8de', 12, false, 545, 670, 590, 660, 600, 630);
      p.ring(448, 670, 24, '#a8c8de', 9);
      p.dot(500, 632, 9, '#e9b858');
      p.box(570, 694, 80, 10, '#e9b858', 5);
      p.curve('#c46a4a', 0, true, 580, 694, 590, 654, 630, 654, 642, 694);
      p.dot(610, 650, 11, '#e2304a');
    },
    guest(p) {
      const fish = (x, y, s) => {
        p.curve('#ff8c2a', 0, true, x - s * 110, y, x - s * 180, y - 56, x - s * 166, y, x - s * 180, y + 56);
        p.curve(
          p.shade(0, y - 80, 0, y + 80, '#ffb35c', '#e2571a'),
          0,
          true,
          x + s * 110,
          y,
          x + s * 60,
          y - 74,
          x - s * 40,
          y - 72,
          x - s * 124,
          y,
          x - s * 40,
          y + 72,
          x + s * 60,
          y + 70,
        );
        for (const k of [38, -42])
          p.curve('#fffaf0', 24, false, x + s * k, y - 68, x + s * (k + 12), y, x + s * k, y + 66);
        p.curve('#ff8c2a', 0, true, x - s * 20, y - 70, x + s * 20, y - 118, x + s * 50, y - 70);
        p.eye(x + s * 78, y - 20, 17, s > 0 ? 0 : PI);
        p.curve('#7a2410', 6, false, x + s * 86, y + 22, x + s * 98, y + 24, x + s * 106, y + 14);
        p.box(x + s * 124 - 24, y + 24, 48, 36, '#fffaf0', 12);
        p.ring(x + s * 124, y + 42, 14, '#5a8ab8', 4);
        p.curve('#ffffffaa', 6, false, x + s * 124, y + 10, x + s * 118, y - 10, x + s * 130, y - 28);
      };
      fish(270, 590, 1);
      fish(740, 580, -1);
    },
  },
  {
    // Small nautiluses in the nursery.
    lamps: [
      [270, 350, 0.55],
      [740, 620, 0.4],
    ],
    sway: [500, 330, 0.08, 4],
    set(p) {
      shell(p, ['#f2c6b4', '#bd8d86', '#d9a89d'], ['#a7c6bd', '#64897f'], '#fff7ea', (q) => {
        for (let i = 0; i < 6; i++) {
          const x = 180 + i * 128,
            y = 640 + 16 * (i % 2);
          q.curve(
            ['#6fb1c4', '#e88a72', '#8fbf8a'][i % 3],
            0,
            true,
            x - 50,
            y,
            x - 10,
            y - 30,
            x + 30,
            y - 4,
            x + 60,
            y - 32,
            x + 56,
            y + 26,
            x + 26,
            y + 6,
            x - 10,
            y + 28,
          );
          q.dot(x - 30, y - 5, 5, '#2a2330');
        }
        q.box(130, 700, 740, 8, '#fff7ea');
      });
      p.ball(270, 350, 52, '#fffbe4', '#ffcf7a');
      p.ring(270, 350, 74, '#fff7ea88', 5, 18);
      p.box(620, 420, 230, 350, '#fff7ea', 12);
      for (let i = 0; i < 3; i++) {
        p.box(636, 436 + i * 108, 198, 92, '#a87c6c', 6);
        p.ball(
          674,
          498 + i * 108,
          26,
          ['#ffd23e', '#6fb1ff', '#ff7f6a'][i],
          ['#c08a18', '#2f5aa8', '#a83a2c'][i],
        );
        p.box(716, 478 + i * 108, 40, 46, ['#e2607a', '#ffd23e', '#6fc48a'][i], 5);
        p.curve(
          ['#7b5fc0', '#ff9d5c', '#4aa3b8'][i],
          0,
          true,
          772,
          524 + i * 108,
          796,
          470 + i * 108,
          822,
          524 + i * 108,
        );
      }
      rug(p, 470, 900, 290, 56, '#8a6fc0', '#ffe9b8');
      p.ring(420, 700, 190, '#a5672f', 20, 150, 0.45, 2.7);
      p.box(260, 610, 320, 120, p.shade(0, 610, 0, 730, '#fff7ea', '#d8b89a'), 44);
      for (let i = 0; i < 9; i++) p.line('#c99a70', 7, 285 + i * 34, 625, 290 + i * 33, 720);
    },
    guest(p) {
      const baby = (x, y, r, s, a, b) => {
        for (let i = 0; i < 5; i++)
          p.curve(
            '#ffb79a',
            7,
            false,
            x + s * r * 0.8,
            y + r * 0.35,
            x + s * r * 1.3,
            y + r * (0.2 + 0.16 * i),
            x + s * r * (1.6 + 0.08 * i),
            y + r * (-0.1 + 0.25 * i),
          );
        p.ball(x + s * r * 0.75, y + r * 0.38, r * 0.5, '#ffd9b8', '#e08a62');
        p.ball(x, y, r, '#fffaf0', b);
        for (let i = 0; i < 9; i++) {
          const q = -2.8 + i * 0.36;
          p.curve(
            a,
            r * 0.13,
            false,
            x + 0.4 * r * cos(q),
            y + 0.4 * r * sin(q),
            x + 0.72 * r * cos(q + 0.12),
            y + 0.72 * r * sin(q + 0.12),
            x + 0.98 * r * cos(q),
            y + 0.98 * r * sin(q),
          );
        }
        p.ring(x, y, r * 0.3, a, r * 0.08, r * 0.3, 0, 4.5);
        p.eye(x + s * r * 0.86, y + r * 0.3, r * 0.17, 1);
      };
      p.line('#a87c6c', 5, 500, 130, 500, 220);
      p.line('#a87c6c', 9, 330, 240, 500, 215, 670, 240);
      for (const [x, y, a] of [
        [330, 330, '#d8583a'],
        [500, 360, '#3f86c0'],
        [670, 330, '#c0569a'],
      ]) {
        p.line('#a87c6c', 3, x, 235, x, y - 40);
        baby(x, y, 42, 1, a, '#e8c8a8');
      }
      baby(360, 575, 62, 1, '#d8583a', '#e8c8a8');
      baby(500, 590, 52, -1, '#7b5fc0', '#dcc8e4');
    },
  },
  {
    // A squid paints with its own ink.
    lamps: [
      [260, 300, 0.7],
      [680, 330, 0.45],
    ],
    sway: [330, 800, 0.05, 9],
    set(p) {
      shell(p, ['#8d9db0', '#5d6c80', '#76879c'], ['#a5835e', '#6a4f34'], '#ece4d0');
      p.box(170, 170, 240, 300, '#ece4d0', 8);
      p.box(182, 182, 216, 276, p.shade(0, 182, 0, 458, '#a6e4ea', '#3b8fa8'));
      p.line('#ece4d0', 9, 290, 182, 290, 458);
      p.line('#ece4d0', 9, 182, 320, 398, 320);
      p.frame(690, 180, 130, 100, '#e8a04a');
      p.dot(755, 230, 26, '#c2483a');
      p.frame(716, 330, 104, 130, '#3c5a8a');
      p.curve('#ffd98a', 6, false, 735, 440, 760, 350, 780, 430, 800, 360);
      p.line('#8a5a2c', 15, 600, 340, 510, 860);
      p.line('#8a5a2c', 15, 640, 340, 740, 860);
      p.box(486, 380, 270, 330, '#c9b48c', 4);
      p.box(494, 388, 254, 314, '#fffaf0', 3);
      p.box(494, 388, 254, 314, p.shade(0, 388, 0, 702, '#7cc8d8', '#1d4a78'), 3);
      p.ball(610, 530, 82, '#fffaf0', '#e0b48a');
      for (let i = 0; i < 13; i++) {
        const q = -3.4 + i * 0.34;
        p.curve(
          '#b8432a',
          10,
          false,
          610 + 34 * cos(q),
          530 + 34 * sin(q),
          610 + 60 * cos(q + 0.14),
          530 + 60 * sin(q + 0.14),
          610 + 80 * cos(q),
          530 + 80 * sin(q),
        );
      }
      p.ball(678, 566, 34, '#ffc48a', '#c8693a');
      p.eye(686, 558, 10);
      for (let i = 0; i < 5; i++)
        p.curve('#e08a5a', 6, false, 696, 576, 720, 570 + 10 * i, 738, 560 + 18 * i);
      p.box(480, 706, 282, 16, '#8a5a2c', 4);
      for (let i = 0; i < 30; i++)
        p.dot(
          150 + 700 * p.rng(),
          850 + 130 * p.rng(),
          6 + 12 * p.rng(),
          ['#d8583a88', '#3f86c088', '#ffd23e88', '#33283a88'][i % 4],
          5,
        );
      p.box(800, 700, 70, 90, '#c46a4a', 10);
      for (let i = 0; i < 5; i++) p.line('#e8c48c', 7, 815 + i * 10, 700, 800 + i * 18, 620 + 10 * (i % 2));
    },
    guest(p) {
      for (let i = 0; i < 6; i++)
        p.curve(
          i % 2 ? '#c25a6a' : '#e88a92',
          22,
          false,
          270 + 24 * i,
          720,
          220 + 40 * i,
          800,
          250 + 26 * i,
          860,
          190 + 52 * i,
          910,
        );
      p.curve('#e88a92', 24, false, 370, 700, 440, 660, 470, 590);
      p.line('#8a5a2c', 10, 452, 610, 520, 540);
      p.dot(524, 536, 13, '#33283a', 9, -0.8);
      p.curve('#e88a92', 24, false, 260, 700, 180, 660, 160, 600);
      p.dot(150, 590, 62, '#c99a60', 42);
      for (let i = 0; i < 5; i++)
        p.dot(
          112 + i * 19,
          576 + 10 * sin(i * 2),
          11,
          ['#d8583a', '#ffd23e', '#3f86c0', '#6fc48a', '#fff'][i],
        );
      p.curve(
        p.shade(220, 0, 440, 0, '#ffb8bc', '#c2566a'),
        0,
        true,
        250,
        730,
        236,
        600,
        260,
        480,
        325,
        380,
        390,
        480,
        414,
        600,
        400,
        730,
        325,
        760,
      );
      p.curve('#d86a7a', 0, true, 262, 480, 200, 460, 325, 372, 450, 460, 388, 480);
      p.eye(290, 650, 27, 0);
      p.eye(366, 650, 27, 0);
      p.curve('#33283a', 0, true, 240, 456, 300, 380, 420, 390, 430, 440, 340, 430);
      p.line('#33283a', 6, 330, 385, 338, 366);
    },
  },
];

// The last room has one great window on the sea.
export const lookout = { x: 500, y: 430, r: 262 };
export const last = {
  lamps: [
    [205, 520, 0.5],
    [840, 560, 0.4],
  ],
  sway: [500, 900, 0.03, 6],
  set(p) {
    shell(p, ['#5a2f3c', '#3a1c28', '#482430'], ['#7a4d28', '#4b2c15'], '#d9a441', paper('#7a435266'));
    const { x, y, r } = lookout;
    p.dot(x, y, r + 46, '#6b440f');
    p.dot(x, y, r + 40, p.shade(x - r, y - r, x + r, y + r, '#fff0b0', '#b97e2a', '#ffe08a', '#7a4c12'));
    p.ring(x, y, r + 14, '#7a4c12', 6);
    for (let i = 0; i < 16; i++)
      p.ball(
        x + (r + 27) * cos((i * TAU) / 16),
        y + (r + 27) * sin((i * TAU) / 16),
        11,
        '#fff6cc',
        '#8a5a18',
      );
    for (const s of [-1, 1]) {
      const at = s < 0 ? 150 : 850;
      p.curve(
        '#8d2338',
        0,
        true,
        at - 20 * s,
        150,
        at - 110 * s,
        150,
        at - 40 * s,
        420,
        at - 70 * s,
        740,
        at + 20 * s,
        760,
        at + 20 * s,
        150,
      );
      for (let i = 0; i < 4; i++)
        p.curve(
          '#5e1424',
          5,
          false,
          at - (10 + 22 * i) * s,
          160,
          at - (6 + 9 * i) * s,
          420,
          at - (8 + 15 * i) * s,
          745,
        );
      p.box(at - 40, 425, 80, 16, '#e9b858', 8);
    }
    p.box(120, 140, 760, 24, '#e9b858', 12);
    rug(p, 500, 910, 330, 62, '#2f4a78', '#f0c878');
    p.box(175, 640, 80, 130, '#7a4a22', 8);
    p.box(207, 560, 16, 80, '#caa046');
    p.curve('#ffe6a4', 0, true, 160, 570, 185, 490, 245, 490, 270, 570);
    p.box(790, 610, 90, 160, '#7a4a22', 8);
    p.ball(835, 580, 34, '#fff3c4', '#ffb74a');
  },
  guest(p) {
    p.box(390, 700, 220, 190, p.shade(390, 0, 610, 0, '#2f6a62', '#4a9488', '#285a54'), 44);
    p.box(360, 780, 60, 110, '#265650', 24);
    p.box(580, 780, 60, 110, '#265650', 24);
    p.box(380, 890, 24, 34, '#5a3a1a');
    p.box(596, 890, 24, 34, '#5a3a1a');
    // A hermit crab from behind, with its hat on.
    p.ball(500, 690, 62, '#ffcf9a', '#b8603a');
    for (let i = 0; i < 40; i++)
      p.dot(500 + i * 1.3 * cos(i * 0.3), 690 + i * 1.3 * sin(i * 0.3), 2 + i * 0.05, '#8a3a24');
    for (const s of [-1, 1]) {
      p.line('#d8583a', 12, 500 + 40 * s, 660, 500 + 56 * s, 612);
      p.dot(500 + 57 * s, 602, 15, '#ffb08a');
    }
    p.dot(500, 634, 70, '#1c1a2a', 14);
    p.box(462, 560, 76, 74, '#1c1a2a', 8);
    p.box(462, 612, 76, 12, '#e9b858');
  },
};

export function paint(room, part, seed, size = cell) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.scale(size / 1000, size / 1000);
  room[part](kit(c, random(seed)));
  return canvas;
}
