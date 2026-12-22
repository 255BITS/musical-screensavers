import { TAU, clamp, mix } from '../random.js';

// Cartoons for the window, as a glazier would call them: every pane has a
// color and a lead around it. y points up, one unit is the radius of the wheel
// of feathers, of the mane or of the ring round the eye of the owl.
const { sin, cos, PI, hypot, floor } = Math;
const lead = '#000000';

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
  const pane = (points, tint, width = 0.016, sharp = false) => {
    trace(points, sharp);
    c.fillStyle = tint;
    c.fill();
    if (!width) return;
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
          width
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

function peacock(c) {
  const { trace, pane, round, wire, scales } = pen(c);
  // Feet first, they stand behind the feathers of the belly.
  for (const s of [-1, 1]) {
    const x = 0.012 + 0.055 * s;
    pane(
      [
        [x - 0.012, -0.3],
        [x + 0.014, -0.3],
        [x + 0.012, -0.47],
        [x - 0.01, -0.47],
      ],
      '#ffb43a',
      0.01,
      true
    );
    for (const d of [-0.055, 0.005, 0.065])
      pane(
        [
          [x, -0.45],
          [x + d + 0.012, -0.505],
          [x + d, -0.53],
          [x + d - 0.014, -0.505],
        ],
        '#ffc65a',
        0.009
      );
  }
  // Folded wings.
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = 0.05 * i;
      pane(
        [
          [s * (0.1 - a * 0.3), 0.1 - a],
          [s * (0.2 - a * 0.25), 0.0 - a * 0.9],
          [s * (0.215 - a * 0.5), -0.16 - a * 0.6],
          [s * (0.13 - a * 0.5), -0.32 - a * 0.25],
          [s * 0.08, -0.12],
        ],
        ['#ff8a2a', '#ffc04a', '#e2531f', '#ffd98a'][i],
        0.011
      );
    }
  const outline = [
    [-0.005, 0.485],
    [0.05, 0.477],
    [0.083, 0.44],
    [0.078, 0.39],
    [0.05, 0.335],
    [0.042, 0.26],
    [0.075, 0.16],
    [0.132, 0.04],
    [0.15, -0.1],
    [0.108, -0.25],
    [0.012, -0.345],
    [-0.085, -0.26],
    [-0.128, -0.1],
    [-0.108, 0.04],
    [-0.06, 0.15],
    [-0.042, 0.25],
    [-0.05, 0.34],
    [-0.06, 0.41],
    [-0.044, 0.46],
  ];
  c.save();
  trace(outline);
  c.clip();
  const dyes = [
    [14, 160, 120],
    [0, 190, 200],
    [10, 110, 255],
    [30, 50, 235],
    [70, 60, 240],
  ];
  scales(-0.2, 0.2, -0.36, 0.36, 0.034, (x, y, n) =>
    blend(dyes, (y + 0.36) / 0.72 + 0.07 * ((n * 7) % 3) - 0.07)
  );
  pane(
    [
      [-0.1, 0.52],
      [0.12, 0.52],
      [0.12, 0.37],
      [0.05, 0.335],
      [-0.04, 0.345],
      [-0.1, 0.4],
    ],
    '#1b46f0',
    0.012
  );
  pane(
    [
      [0.0, 0.452],
      [0.05, 0.462],
      [0.085, 0.44],
      [0.05, 0.438],
    ],
    '#f4fbff',
    0.008
  );
  pane(
    [
      [-0.01, 0.398],
      [0.04, 0.412],
      [0.082, 0.4],
      [0.04, 0.378],
    ],
    '#f4fbff',
    0.008
  );
  c.restore();
  trace(outline);
  c.strokeStyle = lead;
  c.lineWidth = 0.02;
  c.stroke();
  round(0.03, 0.426, 0.017, '#ffd45a', 0.007);
  round(0.032, 0.426, 0.008, lead, 0);
  pane(
    [
      [0.076, 0.452],
      [0.12, 0.43],
      [0.152, 0.392],
      [0.112, 0.405],
      [0.078, 0.408],
    ],
    '#ffbf3c',
    0.011,
    true
  );
  wire(
    [
      [0.082, 0.427],
      [0.128, 0.412],
    ],
    0.006
  );
  // The crown.
  for (let i = 0; i < 5; i++) {
    const a = 1.72 + 0.27 * (i - 2) * -1,
      r = 0.12 + 0.012 * (i % 2);
    const x = -0.002 + r * cos(a),
      y = 0.482 + r * sin(a);
    wire(
      [
        [0.002 + 0.01 * (2 - i) * -1, 0.476],
        [x, y],
      ],
      0.007
    );
    pane(
      [
        [x, y - 0.012],
        [x + 0.022, y + 0.018],
        [x, y + 0.042],
        [x - 0.022, y + 0.018],
      ],
      i % 2 ? '#25e0d0' : '#4a7bff',
      0.008
    );
  }
}

function lion(c) {
  const { pane, both, round, wire } = pen(c);
  const gold = '#ffb01f',
    honey = '#ff8a12',
    cream = '#ffe9b0',
    rust = '#d8470f';
  pane(
    [
      [0, 0.45],
      [0.33, 0.28],
      [0.36, -0.1],
      [0.16, -0.47],
      [-0.16, -0.47],
      [-0.36, -0.1],
      [-0.33, 0.28],
    ],
    honey,
    0.01
  );
  both(
    [
      [0.17, 0.4],
      [0.24, 0.52],
      [0.36, 0.5],
      [0.4, 0.38],
      [0.31, 0.26],
    ],
    honey,
    0.018
  );
  both(
    [
      [0.235, 0.39],
      [0.27, 0.46],
      [0.34, 0.44],
      [0.35, 0.37],
      [0.3, 0.31],
    ],
    '#c2183c',
    0.012
  );
  both(
    [
      [0, 0.45],
      [0.11, 0.455],
      [0.22, 0.42],
      [0.33, 0.29],
      [0.22, 0.225],
      [0.1, 0.2],
      [0.05, 0.3],
    ],
    honey,
    0.016
  );
  pane(
    [
      [0, 0.47],
      [0.06, 0.32],
      [0.035, 0.14],
      [0, 0.1],
      [-0.035, 0.14],
      [-0.06, 0.32],
    ],
    '#ffd34d',
    0.015
  );
  both(
    [
      [0.33, 0.29],
      [0.385, 0.1],
      [0.355, -0.12],
      [0.245, -0.33],
      [0.2, -0.17],
      [0.255, 0.01],
      [0.27, 0.13],
      [0.22, 0.225],
    ],
    rust,
    0.016
  );
  both(
    [
      [0.035, 0.14],
      [0.1, 0.2],
      [0.22, 0.225],
      [0.27, 0.13],
      [0.255, 0.01],
      [0.13, 0.015],
      [0.06, 0.03],
    ],
    gold,
    0.015
  );
  both(
    [
      [0.06, 0.03],
      [0.13, 0.015],
      [0.255, 0.01],
      [0.2, -0.17],
      [0.1, -0.09],
      [0.075, -0.05],
    ],
    '#ffc64a',
    0.015
  );
  pane(
    [
      [0, 0.1],
      [0.035, 0.14],
      [0.06, 0.03],
      [0.075, -0.05],
      [0, -0.045],
      [-0.075, -0.05],
      [-0.06, 0.03],
      [-0.035, 0.14],
    ],
    '#ffdf7e',
    0.013
  );
  // Mouth, wide enough to sing.
  pane(
    [
      [0, -0.24],
      [0.1, -0.29],
      [0.155, -0.3],
      [0.1, -0.42],
      [0, -0.45],
      [-0.1, -0.42],
      [-0.155, -0.3],
      [-0.1, -0.29],
    ],
    '#5c0520',
    0.014
  );
  pane(
    [
      [0, -0.33],
      [0.06, -0.35],
      [0.07, -0.41],
      [0, -0.435],
      [-0.07, -0.41],
      [-0.06, -0.35],
    ],
    '#ff4a63',
    0.008
  );
  both(
    [
      [0.075, -0.285],
      [0.105, -0.29],
      [0.09, -0.345],
    ],
    '#fff8e4',
    0.006,
    true
  );
  both(
    [
      [0, -0.15],
      [0.07, -0.115],
      [0.1, -0.09],
      [0.2, -0.17],
      [0.205, -0.26],
      [0.13, -0.305],
      [0.05, -0.29],
      [0, -0.235],
    ],
    cream,
    0.014
  );
  pane(
    [
      [0, -0.05],
      [0.09, -0.052],
      [0.085, -0.1],
      [0, -0.16],
      [-0.085, -0.1],
      [-0.09, -0.052],
    ],
    '#c1123f',
    0.014
  );
  wire(
    [
      [0, -0.155],
      [0, -0.24],
    ],
    0.012
  );
  pane(
    [
      [0, -0.445],
      [0.1, -0.415],
      [0.155, -0.3],
      [0.245, -0.33],
      [0.15, -0.47],
      [0, -0.53],
      [-0.15, -0.47],
      [-0.245, -0.33],
      [-0.155, -0.3],
      [-0.1, -0.415],
    ],
    '#ffdc8a',
    0.015
  );
  for (const s of [-1, 1]) {
    for (const [x, y] of [
      [0.1, -0.2],
      [0.13, -0.235],
      [0.15, -0.19],
    ])
      round(s * x, y, 0.007, lead, 0);
    // The eye. The lids are drawn by the light, in the shader.
    pane(
      [
        [s * 0.085, 0.085],
        [s * 0.13, 0.13],
        [s * 0.19, 0.142],
        [s * 0.235, 0.12],
        [s * 0.18, 0.083],
        [s * 0.13, 0.072],
      ],
      '#fdf7de',
      0.017
    );
    round(s * 0.163, 0.108, 0.034, '#1ec98a', 0.01);
    round(s * 0.163, 0.108, 0.016, lead, 0);
    wire(
      [
        [s * 0.075, 0.08],
        [s * 0.05, 0.045],
      ],
      0.013
    );
    wire(
      [
        [s * 0.09, 0.165],
        [s * 0.16, 0.19],
        [s * 0.225, 0.175],
      ],
      0.018
    );
  }
}

// Its left eye is at 0, 0, the right one at 1.2, 0. Both are left open.
function owl(c) {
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
  lion: { draw: lion, at: [0, 0], reach: 0.6, size: 1.2, window: [0, 0], frame: 1.13 },
  owl: { draw: owl, at: [0.6, -0.15], reach: 1.35, size: 1, window: [0.6, -0.13], frame: 1.4 },
};

// A drawing on a square sheet of glass.
export function glaze(name, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d'),
    { draw, at, reach } = figures[name],
    k = size / (2 * reach);
  c.setTransform(k, 0, 0, -k, size / 2 - k * at[0], size / 2 + k * at[1]);
  c.lineJoin = c.lineCap = 'round';
  draw(c);
  return canvas;
}
