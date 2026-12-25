import { TAU, clamp, mix } from '../random.js';
import { gradual } from '../gradual.js';
import { lead, lion } from './vitrail-lion.js';

// Cartoons for the window, as a glazier would call them: every pane has a
// color and a lead around it. y points up, one unit is the radius of the wheel
// of feathers, of the mane or of the ring round the eye of the owl.
const { sin, cos, PI, hypot, floor } = Math;

function pen(c) {
  function trace(points, sharp) {
    const n = points.length;
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 0; i < n; i++) {
      const [a, b, d, e] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
      if (sharp) c.lineTo(...d);
      else
        c.bezierCurveTo(
          b[0] + (d[0] - a[0]) / 6,
          b[1] + (d[1] - a[1]) / 6,
          d[0] - (e[0] - b[0]) / 6,
          d[1] - (e[1] - b[1]) / 6,
          ...d
        );
    }
    c.closePath();
  }
  const pane = (points, tint, width = 0.016, sharp = false, rubbed = true) => {
    trace(points, sharp);
    c.fillStyle = tint;
    c.fill();
    if (!width) return;
    // Paint was rubbed in along the lead, so that every pane glows in its middle.
    if (rubbed) {
      c.save();
      c.clip();
      c.strokeStyle = 'rgba(84,20,0,0.15)';
      for (const wide of [6, 4, 2.4]) {
        c.lineWidth = wide * width;
        c.stroke();
      }
      c.restore();
    }
    c.strokeStyle = lead;
    c.lineWidth = width;
    c.stroke();
  };
  const both = (points, tint, width, sharp) => {
    pane(points, tint, width, sharp);
    pane(
      points.map(([x, y]) => [-x, y]),
      tint,
      width,
      sharp
    );
  };
  const round = (x, y, r, tint, width = 0.014, flat = 1) => {
    c.beginPath();
    c.ellipse(x, y, r, r * flat, 0, 0, TAU);
    c.fillStyle = tint;
    c.fill();
    if (width) {
      c.strokeStyle = lead;
      c.lineWidth = width;
      c.stroke();
    }
  };
  const wire = (points, width) => {
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.strokeStyle = lead;
    c.lineWidth = width;
    c.stroke();
  };
  // Rows of scales inside the current clip, the upper ones over the lower.
  const scales = (x0, x1, y0, y1, r, ink, width = 0.009) => {
    const rows = Math.ceil((y1 - y0) / (0.8 * r));
    for (let j = 0; j <= rows; j++)
      for (let x = x0 - (j % 2 ? r : 0), i = 0; x < x1 + r; x += 2 * r, i++) {
        const y = y0 + 0.8 * r * j;
        pane(
          [
            [x - r, y + r],
            [x - 0.95 * r, y + 0.1 * r],
            [x - 0.5 * r, y - 0.7 * r],
            [x, y - r],
            [x + 0.5 * r, y - 0.7 * r],
            [x + 0.95 * r, y + 0.1 * r],
            [x + r, y + r],
          ],
          ink(x, y, i + j),
          width,
          false,
          false
        );
      }
  };
  return { c, trace, pane, both, round, wire, scales };
}
const blend = (list, x) => {
  const f = clamp(x) * (list.length - 1),
    i = Math.min(list.length - 2, floor(f));
  return `rgb(${list[i].map((v, k) => mix(v, list[i + 1][k], f - i) | 0).join()})`;
};

// A tall black-blue bird with the head of a hunter: hooked beak, heavy brow, one ember for an
// eye, and a crown of blades.
function* peacock(c) {
  const { trace, pane, wire } = pen(c);
  // A fillet of pale gold glass runs round the whole bird and cuts it out of its feathers.
  const fillet = (points) => {
    trace(points);
    for (const [ink, wide] of [
      [lead, 0.054],
      ['#cf9440', 0.036],
    ]) {
      c.strokeStyle = ink;
      c.lineWidth = wide;
      c.stroke();
    }
  };
  fillet([
    [-0.012, 0.475],
    [0.06, 0.45],
    [0.08, 0.4],
    [0.05, 0.36],
    [0.037, 0.3],
    [0.045, 0.24],
    [0.074, 0.165],
    [0.115, 0.118],
    [0.175, 0.05],
    [0.215, -0.13],
    [0.17, -0.41],
    [0.1, -0.33],
    [0, -0.31],
    [-0.1, -0.33],
    [-0.17, -0.41],
    [-0.215, -0.13],
    [-0.175, 0.05],
    [-0.115, 0.118],
    [-0.074, 0.165],
    [-0.039, 0.24],
    [-0.041, 0.31],
    [-0.06, 0.4],
    [-0.048, 0.45],
  ]);
  // Feet first, they stand behind the feathers of the belly.
  for (const s of [-1, 1]) {
    const x = 0.008 + 0.05 * s;
    for (let i = 0; i < 4; i++)
      pane(
        [
          [x - 0.013, -0.27 - 0.05 * i],
          [x + 0.013, -0.27 - 0.05 * i],
          [x + 0.011, -0.325 - 0.05 * i],
          [x - 0.011, -0.325 - 0.05 * i],
        ],
        i % 2 ? '#f0b04a' : '#c47a24',
        0.008,
        true
      );
    for (const d of [-0.075, -0.02, 0.05])
      pane(
        [
          [x - 0.008, -0.455],
          [x + 0.6 * d, -0.48],
          [x + d + 0.008, -0.505],
          [x + 1.15 * d, -0.56],
          [x + d - 0.012, -0.52],
          [x + 0.5 * d - 0.01, -0.495],
        ],
        '#eaa53e',
        0.008
      );
  }
  // Folded wings: long blades, dried blood and bronze.
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const a = 0.042 * i;
      pane(
        [
          [s * (0.085 - a * 0.2), 0.14 - a],
          [s * (0.175 - a * 0.22), 0.05 - a],
          [s * (0.222 - a * 0.42), -0.13 - a * 0.8],
          [s * (0.196 - a * 0.62), -0.42 - a * 0.1],
          [s * (0.13 - a * 0.4), -0.2 - a * 0.4],
        ],
        ['#b8242a', '#e0702a', '#96204a', '#f0a040', '#b8242a', '#d8782a'][i],
        0.01
      );
    }
  yield;
  // The crown stands behind the head.
  for (let i = 0; i < 7; i++) {
    const a = 1.75 - 0.24 * (i - 3),
      r = 0.2 - 0.013 * Math.abs(i - 3),
      [dx, dy] = [cos(a), sin(a)],
      w = 0.014;
    const on = (u, v) => [0.004 + dx * u - dy * v, 0.44 + dy * u + dx * v];
    pane(
      [on(0.05, 0.004), on(0.6 * r, w), on(r, 0), on(0.6 * r, -w), on(0.05, -0.004)],
      ['#1cb4bc', '#4a66ee', '#c02a4c'][i % 3],
      0.008
    );
  }
  const outline = [
    [-0.012, 0.47],
    [0.035, 0.468],
    [0.07, 0.44],
    [0.078, 0.405],
    [0.05, 0.362],
    [0.036, 0.3],
    [0.044, 0.24],
    [0.082, 0.15],
    [0.128, 0.04],
    [0.14, -0.1],
    [0.1, -0.24],
    [0.006, -0.37],
    [-0.09, -0.24],
    [-0.128, -0.1],
    [-0.114, 0.04],
    [-0.066, 0.15],
    [-0.038, 0.24],
    [-0.04, 0.32],
    [-0.056, 0.39],
    [-0.046, 0.445],
  ];
  c.save();
  trace(outline);
  c.clip();
  const dyes = [
    [16, 128, 104],
    [10, 160, 172],
    [20, 118, 226],
    [44, 84, 238],
    [84, 64, 214],
  ];
  // Hackles: narrow panes that hang down over each other, small on the neck and long below.
  for (let y = -0.4, j = 0; y < 0.36; j++) {
    const k = clamp((y + 0.4) / 0.76),
      r = mix(0.036, 0.016, k),
      long = mix(0.13, 0.062, k);
    for (let x = -0.2 - (j % 2) * r, i = 0; x < 0.2; x += 2 * r, i++) {
      const n = (i * 7 + j * 5) % 4;
      pane(
        [
          [x - r, y + 0.55 * long],
          [x - 0.86 * r, y - 0.05 * long],
          [x, y - 0.5 * long],
          [x + 0.86 * r, y - 0.05 * long],
          [x + r, y + 0.55 * long],
        ],
        blend(dyes, k + 0.09 * n - 0.13),
        mix(0.009, 0.006, k),
        false,
        false
      );
      // The quill, scratched pale out of the paint.
      c.strokeStyle = 'rgba(150,220,215,0.28)';
      c.lineWidth = 0.003;
      c.beginPath();
      c.moveTo(x, y + 0.2 * long);
      c.lineTo(x, y - 0.36 * long);
      c.stroke();
    }
    y += 0.42 * long;
    if (j % 6 === 5) yield;
  }
  // The mask.
  pane(
    [
      [-0.1, 0.5],
      [0.1, 0.5],
      [0.1, 0.37],
      [0.05, 0.352],
      [0.0, 0.372],
      [-0.04, 0.345],
      [-0.1, 0.4],
    ],
    '#3450d8',
    0.01
  );
  pane(
    [
      [-0.045, 0.415],
      [0.0, 0.435],
      [0.05, 0.426],
      [0.09, 0.4],
      [0.05, 0.385],
      [0.0, 0.388],
    ],
    '#0a0c26',
    0.007
  );
  c.restore();
  yield;
  trace(outline);
  c.strokeStyle = lead;
  c.lineWidth = 0.018;
  c.stroke();
  // The eye: an ember under the brow.
  pane(
    [
      [0.0, 0.418],
      [0.03, 0.417],
      [0.052, 0.403],
      [0.026, 0.4],
    ],
    '#ff9a2e',
    0.005,
    true,
    false
  );
  wire(
    [
      [0.029, 0.417],
      [0.027, 0.401],
    ],
    0.006
  );
  wire(
    [
      [-0.02, 0.436],
      [0.03, 0.427],
      [0.078, 0.402],
    ],
    0.013
  );
  // The hook.
  pane(
    [
      [0.066, 0.432],
      [0.108, 0.426],
      [0.14, 0.397],
      [0.146, 0.35],
      [0.126, 0.374],
      [0.1, 0.385],
      [0.074, 0.386],
    ],
    '#f4bc58',
    0.009
  );
  wire(
    [
      [0.074, 0.4],
      [0.105, 0.399],
      [0.128, 0.384],
    ],
    0.005
  );
}

// Its left eye is at 0, 0, the right one at 1.2, 0. Both are left open.
function* owl(c) {
  const { trace, pane, round, scales } = pen(c);
  c.translate(0.6, 0);
  const night = [
    [92, 52, 190],
    [140, 90, 235],
    [205, 175, 255],
    [255, 236, 214],
  ];
  const side = (points) => [points, points.map(([x, y]) => [-x, y])];
  // Branch and claws.
  pane(
    [
      [-1.7, -1.2],
      [-0.8, -1.12],
      [0.2, -1.17],
      [1.7, -1.05],
      [1.7, -1.22],
      [0.3, -1.32],
      [-0.9, -1.27],
      [-1.7, -1.34],
    ],
    '#a8571d',
    0.03
  );
  for (const [x, y] of [
    [-1.15, -1.02],
    [1.2, -0.92],
    [0.98, -1.38],
    [-0.95, -1.42],
  ])
    pane(
      [
        [x - 0.17, y - 0.02],
        [x, y + 0.1],
        [x + 0.17, y + 0.03],
        [x, y - 0.08],
      ],
      '#3fcf6a',
      0.02
    );
  // Wings of long panes.
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++)
      pane(
        [
          [s * 0.55, -0.35],
          [s * (1.12 - 0.05 * i), -0.42 - 0.03 * i],
          [s * (1.1 - 0.1 * i), -0.86 - 0.06 * i],
          [s * (0.86 - 0.12 * i), -1.16 - 0.03 * i],
          [s * 0.42, -0.8],
        ],
        blend(night, 0.1 + 0.17 * i),
        0.022
      );
  yield;
  const chest = [
    [-0.62, -0.42],
    [0, -0.3],
    [0.62, -0.42],
    [0.66, -0.75],
    [0.45, -1.08],
    [0, -1.2],
    [-0.45, -1.08],
    [-0.66, -0.75],
  ];
  c.save();
  trace(chest);
  c.clip();
  scales(
    -0.8,
    0.8,
    -1.2,
    -0.25,
    0.1,
    (x, y, n) => blend(night, 0.55 + 0.45 * hypot(x) + (n % 2 ? 0.22 : -0.1)),
    0.016
  );
  c.restore();
  yield;
  trace(chest);
  c.strokeStyle = lead;
  c.lineWidth = 0.028;
  c.stroke();
  for (const s of [-1, 1])
    for (const d of [-0.09, 0, 0.09]) round(s * 0.24 + d, -1.19, 0.045, '#ffb83c', 0.016, 1.7);
  // The cap, with its two horns.
  const horns = [
    [
      [0, 0.62],
      [0.5, 0.66],
      [1.0, 0.98],
      [1.24, 0.5],
      [1.22, 0.0],
      [0.9, 0.2],
      [0.3, 0.3],
      [0, 0.0],
    ],
    [
      [0, 0.62],
      [0.42, 0.62],
      [0.86, 0.72],
      [0.98, 0.42],
      [0.6, 0.4],
      [0.2, 0.3],
      [0, 0.0],
    ],
  ];
  horns.forEach((shape, i) => side(shape).forEach((p) => pane(p, blend(night, i ? 0.42 : 0.12), 0.024)));
  side([
    [0.72, 0.62],
    [1.0, 0.98],
    [1.08, 0.6],
    [0.92, 0.55],
  ]).forEach((p) => pane(p, '#ff7a9e', 0.02));
  for (let i = 0; i < 4; i++) {
    const y = 0.62 - 0.13 * i,
      r = 0.2 - 0.035 * i;
    pane(
      [
        [0, y],
        [r, y + 0.09],
        [r * 0.75, y - 0.08],
        [0, y - 0.17],
        [-r * 0.75, y - 0.08],
        [-r, y + 0.09],
      ],
      blend(night, 0.95 - 0.2 * i),
      0.018
    );
  }
  // Open rings, where the feathers of the scene show through.
  for (const x of [-0.6, 0.6]) {
    c.globalCompositeOperation = 'destination-out';
    round(x, 0, 0.575, '#000', 0);
    c.globalCompositeOperation = 'source-over';
    c.beginPath();
    c.arc(x, 0, 0.585, 0, TAU);
    c.strokeStyle = lead;
    c.lineWidth = 0.03;
    c.stroke();
  }
  pane(
    [
      [0, 0.12],
      [0.13, -0.08],
      [0.115, -0.3],
      [0, -0.56],
      [-0.115, -0.3],
      [-0.13, -0.08],
    ],
    '#ffad26',
    0.026
  );
  pane(
    [
      [0, 0.12],
      [0.05, -0.08],
      [0.035, -0.3],
      [0, -0.56],
      [-0.035, -0.3],
      [-0.05, -0.08],
    ],
    '#ffe08a',
    0.016
  );
  c.translate(-0.6, 0);
}

// Where the drawing lies in the space of its creature, how far it goes, and how
// large it hangs there.
export const figures = {
  peacock: { draw: peacock, at: [0, 0], reach: 0.68, size: 1.28, window: [0, 0], frame: 1.13 },
  lion: { draw: (c) => lion(pen(c)), at: [0, -0.03], reach: 0.74, size: 1.2, window: [0, 0], frame: 1.13 },
  owl: { draw: owl, at: [0.6, -0.15], reach: 1.35, size: 1, window: [0.6, -0.13], frame: 1.4 },
};

// A drawing on a square sheet of glass.
export const glaze = gradual(function* (name, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d'),
    { draw, at, reach } = figures[name],
    k = size / (2 * reach);
  c.setTransform(k, 0, 0, -k, size / 2 - k * at[0], size / 2 + k * at[1]);
  c.lineJoin = c.lineCap = 'round';
  // So many panes are drawn a few at a time.
  yield* draw(c);
  return canvas;
});
