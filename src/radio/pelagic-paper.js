import { smooth } from '../random.js';
import { squadron } from './encounters.js';

const { sin, cos, exp, floor, PI } = Math;
const wider = 13;

// The manta scene on paper, seen from the side: each animal swims over the
// back of a much larger one, and the view draws back from one to the next.
// All of them look to the right, with the middle of the back at (0, 0).
function eye(p, x, y, r, open, iris) {
  const { c, oval } = p;
  c.save();
  c.beginPath();
  c.ellipse(x, y, r * 1.2, r * Math.max(0.05, open), 0, 0, 2 * PI);
  c.fillStyle = '#d9d3c3';
  c.fill();
  c.clip();
  oval(x, y, r * 0.84, r * 0.84, iris);
  oval(x, y, r * 0.5, r * 0.34, '#05070f');
  oval(x - r * 0.3, y - r * 0.4, r * 0.24, r * 0.16, '#ffffff');
  c.restore();
}
function shape(c, fill, edge, width, points) {
  c.beginPath();
  points.forEach(([x, y], i) => {
    const [a, b] = points[(i + 1) % points.length];
    if (!i) c.moveTo((x + a) / 2, (y + b) / 2);
    else c.quadraticCurveTo(x, y, (x + a) / 2, (y + b) / 2);
  });
  const [[x, y], [a, b]] = points;
  c.quadraticCurveTo(x, y, (x + a) / 2, (y + b) / 2);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = edge;
  c.lineWidth = width;
  c.stroke();
}
const wing = (c, fill, x, y, reach, back, width, a) => {
  const tip = [x - back, y - reach * sin(a)];
  shape(c, fill, '#0a1c2c', 1.5, [
    [x + width, y],
    [x, y - 6 * sin(a)],
    tip,
    tip,
    [x - back * 0.5, y + 10],
    [x - width, y + 8],
  ]);
};

const kinds = [
  {
    size: 1,
    belly: 40,
    draw(p, t, open) {
      const { c, line } = p;
      const flap = 0.9 * sin(1.7 * t);
      line(-150, 12, -330, 12 + 16 * sin(1.3 * t), '#152433', 4);
      wing(c, '#0b1826', 5, 16, 230, 90, 105, flap * 0.9 - 0.1);
      shape(c, '#15293a', '#0a1622', 2, [
        [165, 14],
        [120, -4],
        [20, 0],
        [-90, 4],
        [-165, 14],
        [-80, 30],
        [60, 38],
        [150, 30],
      ]);
      shape(c, '#c8d8d8', '#c8d8d8', 0, [
        [70, 2],
        [20, 3],
        [-30, 12],
        [30, 14],
      ]);
      wing(c, '#1d3a50', 15, 20, 260, 100, 115, flap);
      shape(c, '#22405a', '#0a1622', 2, [
        [150, 18],
        [205, 34],
        [216, 54],
        [186, 44],
        [140, 34],
      ]);
      eye(p, 138, 16, 7, open, '#79c99a');
    },
  },
  {
    size: 1.5,
    belly: 128,
    draw(p, t, open) {
      const { c, line } = p;
      const tail = 14 * sin(1.1 * t);
      shape(c, '#122a3b', '#0a1622', 2, [
        [-300, 34],
        [-355, 10 + tail],
        [-405, 26 + 2 * tail],
        [-352, 40 + tail],
      ]);
      shape(c, '#1a394d', '#0a1622', 2, [
        [350, 52],
        [300, 22],
        [150, 2],
        [-60, 0],
        [-190, 20],
        [-330, 32 + tail * 0.6],
        [-320, 48 + tail * 0.6],
        [-170, 82],
        [40, 126],
        [230, 124],
        [330, 84],
      ]);
      shape(c, '#1a394d', '#1a394d', 1, [
        [-120, 10],
        [-150, -22],
        [-172, -20],
        [-168, 18],
      ]);
      for (let i = 0; i < 8; i++) line(332 - 10 * i, 76 + 5.6 * i, 60 - 8 * i, 100 + 3 * i, '#a9bfc680', 2);
      line(345, 62, 215, 76, '#07121b', 3);
      const a = 0.35 + 0.3 * sin(0.7 * t);
      shape(c, '#c3d2d3', '#5d7580', 2, [
        [120, 92],
        [70, 88],
        [-40, 100 + 110 * a],
        [-52, 116 + 118 * a],
        [40, 118],
      ]);
      eye(p, 214, 54, 11, open, '#d08a3c');
    },
  },
  {
    size: 1.1,
    belly: 92,
    draw(p, t, open) {
      const { c, line, oval } = p;
      const beat = 0.8 * sin(1.4 * t);
      wing(c, '#5b4a22', 90, 62, 130, 110, 34, beat * 0.8);
      shape(c, '#77682f', '#2a230f', 2, [
        [-170, 66],
        [-250, 84],
        [-240, 96],
        [-150, 82],
      ]);
      shape(c, '#8d7c3c', '#2a230f', 2, [
        [150, 44],
        [230, 28],
        [292, 40],
        [300, 64],
        [240, 80],
        [150, 82],
      ]);
      shape(c, '#a9742a', '#2a230f', 3, [
        [190, 66],
        [120, 14],
        [0, -4],
        [-120, 16],
        [-205, 70],
        [-60, 92],
        [110, 90],
      ]);
      for (let i = -2; i <= 2; i++) {
        line(i * 62, 6 + 7 * i * i, i * 72, 84 - i * i, '#efdca0', 4);
        oval(i * 60 + 28, 44 + 2 * i * i, 13, 17, '#5a300f70');
      }
      line(-186, 64, 182, 62, '#efdca0', 4);
      wing(c, '#a08d45', 108, 74, 150, 130, 38, beat);
      eye(p, 262, 48, 10, open, '#e0b04a');
    },
  },
];

export function manta(s) {
  const { c, t, w, h, rect, gradient, spot, oval, design, a, b, d, colors, lightBands, punch, line } = s;
  const { above, lead } = squadron(design);
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#18a2c4', '#0b5f97', '#06224f'));
  spot(-0.3 * w * lead, -h, 1.3 * h, '#c9fff455');
  // Draw back for a third of the time, and look for the rest.
  const place = (0.7 * t) / 9,
    here = floor(place),
    f = smooth(0.62, 1, place - here),
    open = smooth(0.3, 0.42, place - here);
  const kindOf = (j) => kinds[(((j * above) % 3) + 3) % 3];
  const scaleOf = (j) => kindOf(j).size * wider ** (j - here - f);
  c.save();
  c.scale(lead, 1);
  c.translate(0, -30);
  // The next animal starts behind the swimmer and ends with its eye below it.
  const go = smooth(0, 0.6, place - here);
  const x0 = -(0 + 170 * go) * scaleOf(here + 1),
    y0 = kindOf(here).belly * scaleOf(here) + 46 * wider ** -f;
  const k = (wider ** f - 1) / (wider - 1);
  for (let j = here + 2; j >= here - 1; j--) {
    const z = scaleOf(j);
    let x = -x0 * k,
      y = -y0 * k;
    if (j > here) [x, y] = [x0 * (1 - k), y0 * (1 - k)];
    if (j > here + 1) y += kindOf(j - 1).belly * scaleOf(j - 1) + 46 * wider ** (1 - f);
    if (j < here) {
      x += 170 * scaleOf(here);
      y -= kindOf(j).belly * z + 6;
    }
    c.save();
    c.translate(x, y);
    c.scale(z, z);
    const slow = exp(-1.2 * Math.max(0, j - here - f));
    c.globalAlpha = j > here + 1 ? smooth(0.2, 0.9, f) * 0.8 : 1;
    kindOf(j).draw(s, t * (0.3 + 0.7 * slow), j <= here ? 1 : j === here + 1 ? Math.max(open, f > 0) : 0);
    // Sand and sponges lie on the one that has not moved yet.
    if (j === here + 1 && f < 1) {
      c.globalAlpha = (1 - 0.85 * open) * (1 - f);
      for (let i = 0; i < 90; i++) {
        const u = 330 * a[i][1] + 20;
        oval(u, 9 + 0.0011 * u * u + 7 * b[i][2], 12 + 7 * d[i][1], 3.4, i % 3 ? '#d9c08a' : '#c7a66c');
      }
      for (let i = 0; i < 9; i++) {
        const u = -160 + 52 * i + 12 * a[i][0];
        line(
          u,
          5 + 0.0011 * u * u,
          u + 2 * sin(t + i),
          1 + 0.0011 * u * u - 5 * lightBands[i],
          colors[i % 3],
          2.6,
        );
      }
    }
    c.restore();
  }
  c.restore();
  for (let i = 0; i < 60; i++) {
    const q = 0.24 * t * (i % 2 ? 1 : -1) + i * 2.4,
      r = 210 + 90 * a[i][2] + 24 * punch[2];
    const x = 1.5 * r * cos(q),
      y = r * 0.6 * sin(1.3 * q) - 120;
    oval(x, y, 7, 3, i % 3 ? '#dffbff' : '#ffbe62');
  }
}
