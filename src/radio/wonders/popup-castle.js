import { path, poly, rect, disc, place, star, gear, smoothly } from './popup-cut.js';
import { pine } from './popup-desk.js';

const { sin, cos, PI, floor } = Math;

export const arch = (x, y, w, h) => {
  const r = w / 2,
    n = 10;
  return [
    [x - r, y],
    [x + r, y],
    ...Array.from({ length: n + 1 }, (_, i) => [
      x + r * cos((PI * i) / n),
      y + h - r + r * sin((PI * i) / n),
    ]),
  ];
};
// A puff of cloud, flat underneath.
export function cloud(x, y, s, rng) {
  const n = 5,
    out = [[x - s, y, 1]];
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n,
      top = s * (0.34 + 0.34 * sin(PI * a) + 0.14 * rng());
    if (i) out.push([x - s + (2 * s * i) / n, y + top * 0.72, 1]);
    out.push([x - s + 2 * s * (a - 0.06), y + top], [x - s + 2 * s * (a + 0.06), y + top]);
  }
  out.push([x + s, y, 1]);
  return smoothly(out, 5).reverse();
}
export const mixed = (rng, list) => list[floor(rng() * list.length)];

// A lit window: a hole with tissue behind it, and a frame around.
export function windows(cut, sheet, list, lift, { ink = [0xff9a2e, 0xffd879], frame = 0xf6e2b8 } = {}) {
  const holes = [];
  for (const [x, y, w, h, band = -1] of list) {
    const crease = typeof sheet !== 'number' && Math.abs(x) < w * 0.75;
    const shape = arch(x, y, w, h);
    if (!crease) holes.push(shape);
    cut.cut(sheet, place(arch(0, -0.018, w + 0.055, h + 0.045), x, y), {
      ink: frame,
      lift: lift + 0.019,
      holes: crease ? [] : [shape],
      thick: 0.012,
    });
    cut.cut(sheet, crease ? shape : rect(x - w * 0.6, y - 0.02, w * 1.2, h + 0.04), {
      ink,
      print: 'tissue',
      param: band,
      lift: crease ? lift + 0.034 : lift - 0.03,
      thick: 0.006,
    });
    cut.cut(sheet, rect(x - 0.006, y, 0.012, h), { ink: frame, lift: lift + 0.036, thick: 0.008 });
    cut.cut(sheet, rect(x - w / 2, y + h * 0.52, w, 0.012), { ink: frame, lift: lift + 0.036, thick: 0.008 });
  }
  return holes;
}

export function castle(rig, cut, h, { rng, v }) {
  rig.group('castle');
  cut.begin('castle');
  const ground = rig.pages(h, 0.008);
  const stone = mixed(rng, [
    [0xd9866e, 0xf7cfa2],
    [0xc97f8e, 0xf8d6bd],
    [0xd99a5c, 0xfbe2a8],
  ]);
  const slate = mixed(rng, [
    [0x1c5f7c, 0x3fb0b4],
    [0x34408f, 0x6d8be0],
    [0x7a2a55, 0xd9577a],
  ]);
  const dawn = mixed(rng, [
    [0xffb06a, 0x8a4f9e],
    [0xffc27a, 0xd0567a],
    [0xffd08a, 0x3f86b8],
  ]);
  cut.cut(ground, rect(-3.6, -2.48, 7.2, 4.96), {
    ink: [0x5d9a4a, 0xb7cf6c],
    print: 'page',
    thick: 0.006,
    both: true,
  });
  const flat = { flat: true, lift: 0.012 };
  cut.cut(
    ground,
    smoothly([
      [-0.42, -2.1, 1],
      [0.42, -2.1, 1],
      [0.3, -1.6],
      [0.52, -1.1],
      [0.3, -0.7, 1],
      [-0.3, -0.7, 1],
      [-0.5, -1.1],
      [-0.25, -1.6],
    ]),
    { ...flat, ink: [0xf0dcae, 0xd9b983], print: 'wash' },
  );
  const moat = smoothly([
    [-3.1, 0.6],
    [-2.6, -0.5],
    [-1.2, -0.98],
    [0, -1.06],
    [1.2, -0.98],
    [2.6, -0.5],
    [3.1, 0.6],
    [2.5, 0.3],
    [1.1, -0.48],
    [0, -0.56],
    [-1.1, -0.48],
    [-2.5, 0.3],
  ]);
  cut.cut(ground, moat, { ...flat, lift: 0.014, ink: [0x2f8fb8, 0x7fd0d8], print: 'water' });

  // The sky, with a round window. A wheel turns behind it, one notch a beat.
  const sky = rig.fold(h, { at: -1.8, alpha: 97 });
  const port = [1.72, 1.86, 0.52];
  const top = smoothly([
    [-3.1, 0, 1],
    [3.1, 0, 1],
    [3.15, 1.2],
    [2.95, 2.0, 1],
    [2.75, 2.42],
    [2.2, 2.5, 1],
    [1.9, 2.86],
    [1.2, 2.72, 1],
    [0.7, 3.02],
    [-0.1, 2.88, 1],
    [-0.6, 3.1],
    [-1.3, 2.8, 1],
    [-1.7, 2.75],
    [-2.3, 2.35, 1],
    [-2.8, 2.25],
    [-2.98, 1.7, 1],
    [-3.15, 1.2],
  ]);
  cut.cut(sky, top, { ink: dawn, print: 'halftone', holes: [disc(...port, 48)] });
  const spin = rig.pin(sky.right, port[0], port[1], -0.06, (a) => ({ a: -(a.notch * PI) / 8 }));
  cut.cut(spin, gear(0.92, 32, 0.07), { ink: [0x2a2a72, 0x4a62b8], print: 'night' });
  for (let i = 0; i < 4; i++) {
    const a = (PI / 2) * i + 0.3,
      x = 0.46 * cos(a),
      y = 0.46 * sin(a);
    const pale = { lift: 0.019, ink: [0xffc64a, 0xfff0b8], print: 'tissue', param: -1 };
    if (i === 0) cut.cut(spin, star(x, y, 0.3, 12, 0.68), pale);
    else if (i === 1)
      cut.cut(
        spin,
        place(path('M 0 24 C -34 20 -34 -20 0 -24 C -16 -12 -16 12 0 24 Z', 0.012), x + 0.08, y),
        pale,
      );
    else if (i === 2) cut.cut(spin, star(x, y, 0.24, 5, 0.42, 1), pale);
    else cut.cut(spin, star(x, y, 0.28, 8, 0.3), pale);
  }
  cut.cut(sky, disc(...port.slice(0, 2), 0.6, 48), {
    ink: [0xe7b04c, 0xffe19a],
    print: 'brass',
    holes: [disc(...port, 48)],
    lift: 0.02,
  });
  const hills = (y, k) =>
    smoothly([
      [-3.05, 0, 1],
      [3.05, 0, 1],
      [3.05, y, 1],
      [2.1, y + 0.28],
      [1.2, y - 0.02],
      [0.2, y + 0.34 * k],
      [-0.9, y + 0.02],
      [-1.9, y + 0.36],
      [-3.05, y - 0.05, 1],
    ]);
  cut.cut(sky, hills(1.0, 1.4), { ink: [0x8a5a9e, 0xc98ab8], print: 'wash', lift: 0.05 });
  cut.cut(sky, hills(0.62, 0.7), { ink: [0x4c6f8f, 0x8fb7a8], print: 'wash', lift: 0.09 });
  for (const [x, y, s, l] of [
    [-2.2, 1.7, 0.55, 0.14],
    [0.75, 2.3, 0.42, 0.12],
    [2.5, 1.25, 0.42, 0.16],
  ]) {
    const drift = rig.pin(x < 0 ? sky.left : sky.right, x, y, l, (a) => ({
      x: 0.12 * sin(0.4 * a.time + 3 * x),
    }));
    cut.cut(drift, cloud(0, 0, s, rng), { ink: [0xffffff, 0xffe0cc], print: 'halftone' });
  }

  const flag = (sheet, x, y, l) => {
    const pin = rig.pin(x < 0 ? sheet.left : sheet.right, x, y, l, (a) => ({
      sx: 0.86 + 0.14 * sin(a.time * 5 + 5 * x),
      a: 0.1 * sin(a.time * 3 + x) + 0.16 * a.hit,
    }));
    cut.cut(pin, poly(0, 0, 0.36, 0.09, 0, 0.19), {
      ink: [0xe8433f, 0xffb13f],
      print: 'stripe',
      param: 9,
      both: true,
    });
  };
  let band = 0;
  const tower = (sheet, x, w, tall, spire, lift, deep = 0) => {
    const r = w / 2;
    const lights = [];
    for (let y = 0.34 + 0.1 * deep; y < tall - 0.25; y += 0.42)
      for (const k of w > 0.55 ? [-0.24, 0.24] : [0]) lights.push([x + k * w, y, 0.12, 0.21, band++ % 12]);
    const holes = windows(cut, sheet, lights, lift);
    cut.cut(sheet, poly(x - r, 0, x + r, 0, x + r * 0.94, tall, x - r * 0.94, tall), {
      ink: stone,
      print: 'brick',
      lift,
      holes,
    });
    // Corbels, then teeth.
    const n = Math.max(3, Math.round(w / 0.13)),
      e = r + 0.07,
      line = [
        [x - e + 0.03, tall - 0.06],
        [x + e - 0.03, tall - 0.06],
      ];
    for (let i = n - 1; i >= 0; i--) {
      const a = x - e + (2 * e * i) / n,
        b = a + (2 * e) / n;
      const m = (a + b) / 2;
      line.push([b, tall + 0.08], [b - 0.012, tall + 0.18], [m, tall + 0.18], [m, tall + 0.1]);
      line.push([a, tall + 0.1]);
    }
    cut.cut(sheet, line, { ink: [stone[1], stone[0]], print: 'wash', lift: lift + 0.05 });
    if (!spire) return;
    const q = r + 0.05,
      y = tall + 0.09;
    cut.cut(
      sheet,
      smoothly([
        [x - q, y, 1],
        [x + q, y, 1],
        [x + q * 0.42, y + spire * 0.42],
        [x, y + spire, 1],
        [x - q * 0.42, y + spire * 0.42],
      ]),
      { ink: slate, print: 'scales', param: 11, lift: lift + 0.02 },
    );
    cut.cut(sheet, rect(x - 0.008, y + spire - 0.05, 0.016, 0.34), {
      ink: 0xffd27a,
      print: 'brass',
      lift: lift + 0.03,
    });
    flag(sheet, x, y + spire + 0.1, lift + 0.03);
  };
  const grow = (k) => 0.12 * v[k];
  const rear = rig.fold(h, { at: -1.12, alpha: 103 });
  tower(rear, -1.55, 0.5, 1.45 + grow(0), 0.75, 0, 1);
  tower(rear, 1.5, 0.46, 1.25 + grow(1), 0.7, 0, 1);
  tower(rear, -0.8, 0.56, 1.95 + grow(2), 0.85, 0.05, 1);
  tower(rear, 0.72, 0.5, 2.1 + grow(3), 0.8, 0.05, 1);
  cut.cut(rear, rect(-2.1, 0, 4.2, 0.95), { ink: stone, print: 'brick', lift: -0.04 });

  // The keep is a real box: four walls and a roof.
  const keep = rig.box(h, { half: 0.62, near: 0.0, far: -0.8, height: 1.25, roof: 0.82 });
  const gable = 0.53;
  const face = windows(
    cut,
    keep.front,
    [
      [-0.36, 0.72, 0.15, 0.27, 2],
      [0.36, 0.72, 0.15, 0.27, 5],
      [0, 0.94, 0.24, 0.42, 0],
    ],
    0.0,
  );
  cut.cut(keep.front, poly(-0.62, 0, 0.62, 0, 0.62, 1.25, 0, 1.25 + gable, -0.62, 1.25), {
    ink: stone,
    print: 'brick',
    holes: face,
  });
  for (const id of [keep.wallL, keep.wallR]) {
    const side = windows(
      cut,
      id,
      [
        [0.24, 0.7, 0.13, 0.25, 3],
        [0.56, 0.7, 0.13, 0.25, 8],
      ],
      0,
    );
    cut.cut(id, rect(0, 0, 0.8, 1.25), { ink: stone, print: 'brick', holes: side });
  }
  for (const id of [keep.backL, keep.backR])
    cut.cut(id, id === keep.backL ? rect(-0.62, 0, 0.62, 1.25) : rect(0, 0, 0.62, 1.25), {
      ink: stone,
      print: 'brick',
    });
  for (const id of [keep.roofL, keep.roofR])
    cut.cut(id, rect(-0.09, -0.12, 0.98, 0.94), { ink: slate, print: 'scales', param: 9 });

  // The curtain wall, its gate and a portcullis that jumps.
  const wall = rig.fold(h, { at: 0.62, alpha: 111 });
  const gate = arch(0, 0, 0.62, 0.72);
  const teeth = [
    [-2.0, 0],
    [2.0, 0],
    [2.0, 0.62],
  ];
  for (let x = 1.96; x > -1.95; x -= 0.2)
    teeth.push([x, 0.76], [x - 0.1, 0.76], [x - 0.1, 0.66], [x - 0.2, 0.66]);
  teeth.push([-2.0, 0.62]);
  cut.cut(wall, teeth, { ink: stone, print: 'brick' });
  cut.cut(wall, place(arch(0, 0, 0.78, 0.84), 0, 0), {
    ink: [stone[1], 0xfff0cf],
    print: 'halftone',
    lift: 0.02,
  });
  cut.cut(wall, gate, { ink: [0x3a1d2c, 0x140a18], lift: 0.04, print: 'wash', thick: 0.008 });
  for (const [sheet, k] of [
    [wall.left, -1],
    [wall.right, 1],
  ]) {
    const bars = rig.pin(sheet, 0, 0, 0.055, (a) => ({ y: 0.12 + 0.2 * a.hit + 0.06 * a.bass }));
    for (const x of [0.04, 0.13, 0.22])
      cut.cut(
        bars,
        poly(
          k * x - 0.018,
          0.04,
          k * x,
          0,
          k * x + 0.018,
          0.04,
          k * x + 0.018,
          0.42 - x * 0.6,
          k * x - 0.018,
          0.42 - x * 0.6,
        ),
        { ink: [0x8a5a34, 0xd09a5a], print: 'wood', thick: 0.01 },
      );
    for (const y of [0.12, 0.26])
      cut.cut(bars, rect(k > 0 ? 0 : -0.26, y, 0.26, 0.03), {
        ink: [0x8a5a34, 0xd09a5a],
        print: 'wood',
        lift: 0.01,
        thick: 0.01,
      });
  }
  tower(wall, -0.72, 0.42, 0.98, 0.5, 0.06);
  tower(wall, 0.72, 0.42, 0.98, 0.5, 0.06);
  tower(wall, -1.95, 0.46, 0.9, 0.62, 0.05);
  tower(wall, 1.95, 0.46, 0.9, 0.62, 0.05);

  // Trees and bushes by the road.
  const green = [
    [0x2f6b46, 0x7fb35a],
    [0x3a7d52, 0xb4c95e],
  ];
  [
    [-2.55, -1.05, 0.72, 4],
    [-1.75, -1.35, 0.6, -6],
    [2.35, -0.95, 0.8, -4],
    [1.55, -1.4, 0.52, 7],
    [-3.0, -0.35, 0.85, 0],
    [2.95, -0.2, 0.9, 0],
  ].forEach(([x, y, s, turn], i) => {
    const id = rig.flap(ground, { x, y, turn });
    if (i % 2) cut.cut(id, pine(0, 0, s), { ink: green[0], print: 'needles' });
    else {
      cut.cut(id, rect(-0.04, 0, 0.08, 0.4 * s), { ink: [0x6b3f2a, 0xa06a42], print: 'wood', lift: -0.02 });
      cut.cut(
        id,
        smoothly(
          Array.from({ length: 9 }, (_, k) => [
            s * 0.36 * cos(0.7 * k) * (1 + 0.2 * (k % 2)),
            s * (0.66 + 0.4 * sin(0.7 * k) * (1 + 0.16 * (k % 2))),
          ]),
        ),
        { ink: green[1], print: 'leaves' },
      );
      for (let k = 0; k < 5; k++)
        cut.cut(id, disc(s * 0.22 * cos(2.4 * k + i), s * (0.66 + 0.24 * sin(2.4 * k + i)), 0.035, 12), {
          ink: 0xe8483f,
          lift: 0.02,
        });
    }
  });
  return {
    hero: { panel: sky.right, x: port[0], y: port[1], r: port[2] },
    glows: [
      {
        panel: keep.wallR,
        x: 0.4,
        y: 0.6,
        lift: -0.62,
        reach: 0.95,
        tint: 0xff9238,
        power: (a) => 1.5 + 1.1 * a.hit,
      },
      {
        panel: wall.right,
        x: 0,
        y: 0.35,
        lift: -0.45,
        reach: 0.7,
        tint: 0xff8a3a,
        power: (a) => 1 + 0.8 * a.bass,
      },
      { panel: sky.right, x: 1.7, y: 1.9, lift: 0.5, reach: 0.6, tint: 0xffd27a, power: () => 0.9 },
    ],
  };
}
