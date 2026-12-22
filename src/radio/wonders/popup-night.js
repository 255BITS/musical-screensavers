import { path, poly, rect, disc, place, flip, star, smoothly } from './popup-cut.js';
import { cloud, mixed } from './popup-castle.js';
import { pine } from './popup-desk.js';

const { sin, cos, PI, floor, max, min, abs } = Math;

// -------------------------------------------------------------------- city

export function city(rig, cut, h, { rng, v }) {
  rig.group('city');
  cut.begin('city');
  const ground = rig.pages(h, 0.008);
  const [dusk, glow] = mixed(rng, [
    [0x2a1f66, 0xf0609a],
    [0x182a6e, 0xe87a5a],
    [0x3a1a5e, 0xff8a4a],
  ]);
  cut.cut(ground, rect(-3.6, -2.48, 7.2, 4.96), {
    ink: [0x2c2a4e, 0x5a4a7a],
    print: 'page',
    thick: 0.006,
    both: true,
  });
  const flat = { flat: true, lift: 0.012 };
  cut.cut(
    ground,
    smoothly([
      [-3.35, -1.62, 1],
      [3.35, -1.62, 1],
      [3.35, -0.98, 1],
      [-3.35, -0.98, 1],
    ]),
    { ...flat, ink: [0x1d1c38, 0x2b2a4c], print: 'wash' },
  );
  for (let x = -3.2; x < 3.2; x += 0.42)
    cut.cut(ground, rect(x, -1.32, 0.22, 0.035), { ink: 0xf6d98a, flat: true, lift: 0.016 });
  for (let i = 0; i < 6; i++)
    cut.cut(ground, rect(-0.33 + 0.12 * i, -1.6, 0.07, 0.6), { ink: 0xf4ecd8, flat: true, lift: 0.015 });

  const sky = rig.fold(h, { at: -1.85, alpha: 96 });
  cut.cut(
    sky,
    smoothly([
      [-3.1, 0, 1],
      [3.1, 0, 1],
      [3.12, 1.5],
      [2.6, 2.4],
      [1.4, 2.95],
      [0, 3.1],
      [-1.4, 2.95],
      [-2.6, 2.4],
      [-3.12, 1.5],
    ]),
    { ink: [glow, dusk], print: 'halftone', span: [0.2, 2.6] },
  );
  for (let i = 0; i < 22; i++) {
    const x = -2.6 + 5.2 * rng(),
      y = 1.9 + 0.95 * rng() * (1 - (x / 3.3) ** 2);
    if (abs(x) > 0.1)
      cut.cut(sky, star(x, y, 0.035 + 0.05 * rng(), 4, 0.3), {
        ink: [0xffe9a8, 0xffffff],
        print: 'tissue',
        param: i % 12,
        lift: 0.02,
        thick: 0.006,
      });
  }
  // Searchlights sweep behind the roofs.
  for (const [x, k] of [
    [-1.5, 0],
    [1.2, 2],
    [2.2, 4],
  ]) {
    const beam = rig.pin(x < 0 ? sky.left : sky.right, x, 0.5, 0.05, (a) => ({
      a: 0.42 * sin(0.7 * a.time + k),
      glow: 0.5 + 0.4 * a.hit,
    }));
    cut.cut(beam, poly(-0.03, 0, 0.03, 0, 0.24, 2.1, -0.24, 2.1), {
      ink: [0xfff2c4, 0xc9b4ff],
      print: 'tissue',
      param: -1,
      thick: 0.004,
      both: true,
    });
  }
  const shades = [
    [0x26377e, 0x5a78c8],
    [0x4a2a72, 0xa05ab0],
    [0x1f4a72, 0x4aa0b8],
    [0x6a2a56, 0xd0607a],
    [0x2a2f66, 0x7a80d0],
  ];
  // Windows light up from the street as high as their note is loud.
  let n = 0;
  const block = (sheet, x, wide, tall, lift, top, gap = 0.15) => {
    const ink = shades[n % shades.length],
      band = (n * 5) % 12;
    n++;
    const crown = { ink: [ink[1], 0xf6e0c0], print: 'halftone' };
    const r = wide / 2;
    let shape = rect(x - r, 0, wide, tall);
    if (top === 'step')
      shape = poly(
        x - r,
        0,
        x + r,
        0,
        x + r,
        tall * 0.78,
        x + r * 0.7,
        tall * 0.78,
        x + r * 0.7,
        tall * 0.92,
        x + r * 0.4,
        tall * 0.92,
        x + r * 0.4,
        tall,
        x - r * 0.4,
        tall,
        x - r * 0.4,
        tall * 0.92,
        x - r * 0.7,
        tall * 0.92,
        x - r * 0.7,
        tall * 0.78,
        x - r,
        tall * 0.78,
      );
    if (top === 'slant') shape = poly(x - r, 0, x + r, 0, x + r, tall * 0.84, x - r, tall);
    cut.cut(sheet, shape, { ink, print: 'halftone', lift });
    if (top === 'tank') {
      for (const k of [-0.08, 0.06]) cut.cut(sheet, rect(x + k, tall, 0.02, 0.12), { ink: 0x3a2030, lift });
      cut.cut(
        sheet,
        poly(
          x - 0.12,
          tall + 0.1,
          x + 0.12,
          tall + 0.1,
          x + 0.12,
          tall + 0.3,
          x,
          tall + 0.4,
          x - 0.12,
          tall + 0.3,
        ),
        { ink: [0x8a4a32, 0xd08a5a], print: 'stripe', param: 24, lift: lift + 0.01 },
      );
    } else if (top === 'mast') {
      cut.cut(sheet, rect(x - 0.012, tall, 0.024, 0.42), { ink: crown.ink, lift });
      cut.cut(sheet, disc(x, tall + 0.44, 0.03, 12), {
        ink: [0xff4a3a, 0xff8a6a],
        print: 'tissue',
        param: 0,
        lift: lift + 0.01,
      });
    } else if (top === 'flat')
      cut.cut(sheet, rect(x - r - 0.03, tall - 0.02, wide + 0.06, 0.07), { ...crown, lift: lift + 0.02 });
    const cols = max(2, Math.round((wide - 0.06) / gap)),
      step = (wide - 0.06) / cols,
      rows = floor((tall * (top === 'step' ? 0.76 : top === 'slant' ? 0.82 : 0.96) - 0.16) / gap);
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const a = x - r + 0.03 + step * (i + 0.5),
          b = 0.12 + gap * j;
        if (abs(a) < step * 0.4) continue;
        const warm = rng() < 0.72 ? [0xffa838, 0xffdf90] : [0x7fd8f0, 0xd8f6ff];
        cut.cut(sheet, rect(a - step * 0.29, b, step * 0.58, gap * 0.6), {
          ink: warm,
          print: 'tissue',
          param: band + 0.03 + (0.93 * j) / rows,
          lift: lift + 0.021,
          flat: true,
        });
      }
  };
  const tops = ['flat', 'step', 'tank', 'slant', 'mast'];
  const grow = (k) => 1 + 0.16 * v[k % 8];
  const back = rig.fold(h, { at: -1.2, alpha: 101 });
  [
    [-2.35, 0.62, 1.35],
    [-1.68, 0.56, 1.85],
    [-1.05, 0.6, 1.5],
    [1.0, 0.58, 1.62],
    [1.62, 0.52, 2.05],
    [2.28, 0.66, 1.4],
  ].forEach(([x, wide, tall], i) =>
    block(back, x, wide, tall * grow(i), 0.03 * (i % 2), tops[(i * 2 + 1) % 5]),
  );
  // One tower is a real box, four walls, with a crown that turns.
  const tower = rig.box(h, { half: 0.42, near: -0.3, far: -0.95, height: 2.15, roof: 0 });
  block(tower.front, 0, 0.84, 2.15, 0, 'plain', 0.14);
  for (const id of [tower.wallL, tower.wallR]) block(id, 0.325, 0.65, 2.15, 0, 'plain', 0.14);
  for (const [w_, y] of [
    [0.34, 2.15],
    [0.24, 2.33],
    [0.13, 2.5],
  ])
    cut.cut(tower.front, poly(-w_, y, w_, y, w_ * 0.86, y + 0.18, -w_ * 0.86, y + 0.18), {
      ink: [0xf0c070, 0xfff0c0],
      print: 'stripe',
      param: 16,
      lift: -0.02,
    });
  cut.cut(tower.front, poly(-0.03, 2.66, 0.03, 2.66, 0, 3.05), { ink: 0xffd98a, lift: -0.02 });
  const middle = rig.fold(h, { at: -0.05, alpha: 106 });
  [
    [-2.2, 0.6, 0.95],
    [-1.55, 0.54, 1.25],
    [-0.92, 0.5, 0.86],
    [0.86, 0.52, 1.0],
    [1.5, 0.58, 1.3],
    [2.18, 0.56, 0.9],
  ].forEach(([x, wide, tall], i) =>
    block(middle, x, wide, tall * grow(i + 3), 0.03 * (i % 2), tops[(i * 3 + 2) % 5], 0.14),
  );

  // The elevated line. The train goes round behind the page's edge.
  const line = rig.fold(h, { at: 0.72, alpha: 99 });
  const arches = [];
  for (let i = 0; i < 11; i++) {
    const x = -2.75 + 0.55 * i;
    if (abs(x) < 0.2) continue;
    arches.push(
      place(
        [
          [-0.19, 0.03],
          [0.19, 0.03],
          ...Array.from({ length: 9 }, (_, j) => [0.19 * cos((PI * j) / 8), 0.25 + 0.17 * sin((PI * j) / 8)]),
        ],
        x,
        0,
      ),
    );
  }
  cut.cut(line, rect(-3.05, 0, 6.1, 0.5), { ink: [0x7a3a44, 0xd88a6a], print: 'brick', holes: arches });
  cut.cut(line, rect(-3.08, 0.48, 6.16, 0.045), { ink: [0xf0c070, 0xffe0a0], print: 'halftone', lift: 0.03 });
  for (let i = 0; i < 5; i++) {
    const car = rig.ride(line, 0.55, -0.05, (a) => {
      const x = ((a.time * 0.55 + 40) % 9.6) - 4.8 - 0.56 * (i - 2) * -1;
      const x2 = x < -4.8 ? x + 9.6 : x;
      return {
        x: max(-3.3, min(3.3, x2)),
        sx: max(0.001, min(1, (3.15 - abs(x2)) * 5)),
        y: 0.012 * abs(sin(9 * a.time + i)),
      };
    });
    const nose = i === 4;
    cut.cut(
      car,
      nose
        ? smoothly([
            [-0.26, 0, 1],
            [0.3, 0, 1],
            [0.27, 0.13],
            [0.12, 0.26, 1],
            [-0.26, 0.26, 1],
          ])
        : rect(-0.26, 0, 0.52, 0.26),
      { ink: [0xd8363c, 0xff8a5a], print: 'halftone', both: true },
    );
    cut.cut(car, rect(-0.26, 0.035, 0.52, 0.03), { ink: 0xfff0d0, lift: 0.019, flat: true });
    for (const x of [-0.2, -0.06, 0.08])
      cut.cut(car, rect(x, 0.11, 0.1, 0.09), {
        ink: [0xffc050, 0xffeeb0],
        print: 'tissue',
        param: 2 * i,
        lift: 0.02,
        flat: true,
      });
    for (const x of [-0.16, 0.16])
      cut.cut(car, disc(x, 0, 0.04, 12), { ink: 0x241a30, lift: 0.02, thick: 0.01 });
  }
  // Taxis in the street, on a strip of their own.
  const street = rig.fold(h, { at: 1.35, alpha: 95 });
  cut.cut(street, rect(-2.9, 0, 5.8, 0.045), { ink: [0xf4ecd8, 0xc8b8d8], print: 'halftone' });
  for (let i = 0; i < 4; i++) {
    const way = i % 2 ? 1 : -1;
    const car = rig.ride(street, 0.05, 0.02 + 0.04 * (i % 2), (a) => {
      const x = ((((way * a.time * (0.34 + 0.06 * i) + 2.3 * i + 400) % 7) + 7) % 7) - 3.5;
      return {
        x: max(-2.9, min(2.9, x)),
        sx: max(0.001, min(1, (2.85 - abs(x)) * 5)) * way,
        y: 0.012 * a.hit,
      };
    });
    const paint = [
      [0xf2b020, 0xffdc70],
      [0x2f8f9a, 0x8fe0d8],
      [0xf2b020, 0xffdc70],
      [0xd84a6a, 0xffa0a0],
    ][i];
    cut.cut(
      car,
      path(
        'M -25 0 L 25 0 C 27 8 25 11 16 12 C 10 22 6 23 -4 23 C -14 23 -16 18 -19 12 C -26 11 -27 6 -25 0 Z',
        0.0095,
      ),
      { ink: paint, print: 'wash', both: true },
    );
    cut.cut(car, path('M -14 12 L 11 12 C 8 19 5 20 -4 20 C -11 20 -12 17 -14 12 Z', 0.0095), {
      ink: [0xbfe8f0, 0xffffff],
      lift: 0.02,
      flat: true,
    });
    for (const x of [-0.14, 0.14])
      cut.cut(car, disc(x, 0.0, 0.045, 14), { ink: [0x1c1828, 0x4a4460], lift: 0.02, thick: 0.01 });
    cut.cut(car, disc(0.235, 0.07, 0.02, 10), {
      ink: [0xffe090, 0xffffff],
      print: 'tissue',
      param: -1,
      lift: 0.02,
    });
  }
  for (const [x, y] of [
    [-2.7, -1.78],
    [-1.35, -1.8],
    [1.2, -1.8],
  ]) {
    const post = rig.flap(ground, { x, y });
    cut.cut(post, poly(-0.05, 0, 0.05, 0, 0.018, 0.08, 0.014, 0.62, -0.014, 0.62, -0.018, 0.08), {
      ink: [0x2a2a4a, 0x6a6a9a],
    });
    cut.cut(post, poly(-0.05, 0.62, 0.05, 0.62, 0.075, 0.77, -0.075, 0.77), {
      ink: [0xffc050, 0xfff0b8],
      print: 'tissue',
      param: -1,
    });
    cut.cut(post, poly(-0.09, 0.77, 0.09, 0.77, 0, 0.85), { ink: 0x2a2a4a });
  }
  return {
    glows: [
      {
        panel: tower.wallR,
        x: 0.3,
        y: 0.9,
        lift: 0.5,
        reach: 0.9,
        tint: 0xff9a4a,
        power: (a) => 0.9 + 0.9 * a.bass,
      },
      {
        panel: tower.wallL,
        x: 0.3,
        y: 1.0,
        lift: 0.7,
        reach: 0.9,
        tint: 0xff5a9a,
        power: (a) => 0.8 + 0.8 * a.hit,
      },
      { panel: line.left, x: -1.3, y: 0.3, lift: 0.9, reach: 0.6, tint: 0xffc060, power: () => 1 },
      { panel: line.right, x: 1.2, y: 0.3, lift: 0.9, reach: 0.6, tint: 0xffc060, power: () => 1 },
    ],
  };
}

// ------------------------------------------------------------------ forest

// `pond` is the hole in the right page: [x, y, radius].
export function forest(rig, cut, h, { rng, v, pond }) {
  rig.group('forest');
  cut.begin('forest');
  const ground = rig.pages(h, 0.008);
  const [dark, mist, pale] = mixed(rng, [
    [0x123a5a, 0x3f8f9a, 0xa8e0d0],
    [0x1f2f6a, 0x5a6fc0, 0xc0c8ff],
    [0x143f4a, 0x4a9a72, 0xd0f0b0],
  ]);
  const hole = disc(...pond, 48);
  cut.cut(ground, rect(-3.6, -2.48, 7.2, 4.96), {
    ink: [0x1f5a5e, 0x3f8f7a],
    print: 'page',
    thick: 0.006,
    both: true,
    holes: [hole],
  });
  // The lake: dark water about the hole.
  const [px, py, pr] = pond;
  const shore = (k, w) =>
    smoothly(
      Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * 2 * PI,
          r = pr * k * (1 + w * sin(3 * a + 1) + 0.5 * w * cos(5 * a));
        return [px + 0.1 + r * 1.22 * cos(a) * (cos(a) < 0 ? 0.82 : 1), py + r * 0.95 * sin(a)];
      }),
    );
  cut.cut(ground, shore(2.9, 0.07), {
    ink: [0xa8d8b0, 0x6fb8a0],
    print: 'leaves',
    flat: true,
    lift: 0.011,
    holes: [hole],
  });
  cut.cut(ground, shore(2.65, 0.07), {
    ink: [0x0c2352, 0x1f5a92],
    print: 'water',
    flat: true,
    lift: 0.015,
    holes: [hole],
  });

  const sky = rig.fold(h, { at: -1.85, alpha: 96 });
  const top = [
    [-3.1, 0, 1],
    [3.1, 0, 1],
  ];
  for (let i = 0; i < 9; i++) {
    const x = 2.9 - i * 0.725;
    top.push([x, 1.9 + 0.75 * cos(x * 0.42) + 0.08 * v[i % 8]], [x - 0.36, 1.72 + 0.75 * cos(x * 0.42), 1]);
  }
  cut.cut(sky, smoothly(top), { ink: [mist, 0x141c4a], print: 'night', span: [0.3, 2.2] });
  const trees = (sheet, list, ink, lift) => {
    for (const [x, s, k = 0] of list) {
      cut.cut(sheet, pine(x, 0, s, 5), { ink, print: 'needles', lift: lift + 0.03 * k });
      cut.cut(sheet, place(pine(0, 0, s * 0.94, 5), x + 0.012, 0.0), {
        ink: pale,
        lift: lift + 0.03 * k - 0.024,
      });
    }
  };
  const back = rig.fold(h, { at: -1.35, alpha: 100 });
  trees(
    back,
    [
      [-2.6, 1.7],
      [-2.0, 2.0, 1],
      [-1.35, 1.75],
      [-0.72, 2.15, 1],
      [0.55, 1.95],
      [1.2, 2.2, 1],
      [1.85, 1.8],
      [2.5, 2.05, 1],
    ],
    [mist, pale],
    0,
  );
  // Tall bare trunks, with eyes among them.
  const trunks = rig.fold(h, { at: -0.75, alpha: 104 });
  const birch = (x, w, tall, l) => {
    cut.cut(
      trunks,
      smoothly([
        [x - w, 0, 1],
        [x + w, 0, 1],
        [x + 0.6 * w, tall * 0.4],
        [x + 0.45 * w, tall, 1],
        [x - 0.45 * w, tall, 1],
        [x - 0.65 * w, tall * 0.45],
      ]),
      { ink: [0xb8c4d8, 0xf6f0e4], print: 'halftone', lift: l },
    );
    for (let i = 0; i < 9; i++) {
      const y = tall * (0.08 + 0.1 * i),
        k = i % 2 ? 1 : -1;
      cut.cut(trunks, place(poly(-0.5, 0, 0.1, 0.12, 0.5, 0.02, 0, -0.1), x + k * w * 0.25, y, w * 0.8), {
        ink: 0x2a2440,
        lift: l + 0.0185,
        flat: true,
      });
    }
    for (const [y, k, s] of [
      [0.55, 1, 0.42],
      [0.68, -1, 0.5],
      [0.82, 1, 0.34],
    ])
      cut.cut(
        trunks,
        poly(
          x,
          tall * y,
          x + k * s,
          tall * y + s * 0.7,
          x + k * s * 1.4,
          tall * y + s * 1.3,
          x + k * s * 0.85,
          tall * y + s * 0.72,
          x,
          tall * y + 0.09,
        ),
        { ink: [0xb8c4d8, 0xf6f0e4], print: 'halftone', lift: l - 0.01 },
      );
  };
  birch(-2.35, 0.1, 2.3, 0);
  birch(-0.62, 0.085, 2.45, 0.02);
  birch(0.78, 0.1, 2.5, 0);
  birch(2.0, 0.085, 2.2, 0.02);
  for (let i = 0; i < 9; i++) {
    const x = [-2.75, -1.95, -1.2, -0.95, 0.4, 1.15, 1.5, 2.4, 2.7][i],
      y = 0.55 + 0.9 * ((i * 0.618) % 1);
    const eyes = rig.pin(x < 0 ? trunks.left : trunks.right, x, y, -0.12, (a) => {
      const open = a.bands[(i * 5 + 2) % 12] > 0.33 ? 1 : 0.06;
      return { sy: open, x: 0.02 * sin(0.8 * a.time + i) };
    });
    for (const k of [-1, 1]) {
      cut.cut(
        eyes,
        smoothly(
          [
            [-0.05, 0, 1],
            [0, 0.034],
            [0.05, 0, 1],
            [0, -0.034],
          ].map(([p, q, c]) => [p + 0.075 * k, q, c]),
        ),
        { ink: [0xffc83a, 0xfff0a0], print: 'tissue', param: -1, thick: 0.006 },
      );
      cut.cut(eyes, rect(0.075 * k - 0.006, -0.026, 0.012, 0.052), {
        ink: 0x1a1430,
        lift: 0.008,
        thick: 0.004,
      });
    }
  }
  owl(rig, cut, trunks.right);

  // A rock on the left, and on it the wolf.
  const near = rig.fold(h, { at: 0.02, alpha: 109 });
  trees(
    near,
    [
      [-2.45, 1.15],
      [-1.95, 0.8, 1],
    ],
    [dark, mist],
    0.0,
  );
  cut.cut(
    near,
    smoothly([
      [-1.9, 0, 1],
      [-0.12, 0, 1],
      [-0.2, 0.3],
      [-0.55, 0.62],
      [-1.1, 0.7],
      [-1.62, 0.42],
    ]),
    { ink: [0x2a2a5a, 0x7a78b0], print: 'wash', lift: 0.05 },
  );
  cut.cut(
    near,
    smoothly([
      [-1.7, 0, 1],
      [-0.5, 0, 1],
      [-0.62, 0.22],
      [-1.0, 0.36],
      [-1.45, 0.2],
    ]),
    { ink: [0x3f3f78, 0xa09ad0], print: 'wash', lift: 0.08 },
  );
  wolf(rig, cut, near.left);
  cut.cut(
    near,
    smoothly([
      [0.02, 0, 1],
      [2.45, 0, 1],
      [2.3, 0.24],
      [1.6, 0.16],
      [0.9, 0.3],
      [0.3, 0.2],
    ]),
    { ink: [dark, mist], print: 'leaves', lift: 0.0 },
  );

  for (const [x, y, s, turn] of [
    [-3.0, -1.5, 0.85, 5],
    [-2.2, -1.95, 0.6, -4],
    [3.05, 0.15, 1.0, 0],
  ]) {
    const id = rig.flap(ground, { x, y, turn });
    cut.cut(id, pine(0, 0, s, 5), { ink: [dark, mist], print: 'needles' });
    cut.cut(id, pine(0.012, 0, s * 0.95, 5), { ink: pale, lift: -0.024 });
  }
  // Ferns, and a lantern somebody left.
  [
    [-2.75, -0.55, 0.6],
    [-0.55, -0.75, 0.42],
    [-2.55, -1.2, 0.5],
    [-0.3, -2.0, 0.4],
    [1.9, -0.1, 0.5],
    [0.35, -0.55, 0.4],
    [-1.85, -0.85, 0.42],
  ].forEach(([x, y, s], i) => {
    const id = rig.flap(ground, { x, y, turn: 12 * sin(5 * i) });
    for (let j = 0; j < 5; j++) {
      const frond = rig.pin(id, 0, 0, 0.006 * j, (a) => ({
        a: 0.5 * (j - 2) + 0.05 * sin(1.3 * a.time + i + j) + 0.1 * (j - 2) * a.hit,
      }));
      const leaf = [[0, 0]];
      for (let q = 1; q < 8; q++)
        leaf.push(
          [0.13 * s * sin((PI * q) / 7.5) + 0.012, (s * (q + 0.3)) / 8],
          [0.045 * s * sin((PI * q) / 8), (s * (q + 0.35)) / 8],
        );
      cut.cut(frond, [...leaf, [0, s], ...flip(leaf.slice(1)).reverse()], {
        ink: [
          [0x1f7a66, 0x7fd8a0],
          [0x2a5a8a, 0x80c8e0],
        ][i % 2],
        print: 'halftone',
        thick: 0.01,
      });
    }
  });
  // Toadstools light up like the keys of a small organ.
  [
    [-1.55, -1.5, 0.3],
    [-1.2, -1.75, 0.2],
    [-0.75, -1.45, 0.24],
    [0.5, -1.95, 0.24],
    [0.78, -2.08, 0.17],
    [2.35, -0.72, 0.2],
  ].forEach(([x, y, s], i) => {
    const id = rig.flap(ground, { x, y });
    cut.cut(
      id,
      smoothly([
        [-0.2 * s, 0, 1],
        [0.2 * s, 0, 1],
        [0.13 * s, 0.5 * s],
        [0.16 * s, s, 1],
        [-0.16 * s, s, 1],
        [-0.13 * s, 0.5 * s],
      ]),
      { ink: 0xfff0dc },
    );
    const cap = rig.pin(id, 0, 0.92 * s, 0.01, (a) => ({ sy: 1 + 0.25 * a.plucks[(i * 2 + 1) % 12] }));
    cut.cut(
      cap,
      smoothly([
        [-0.72 * s, 0, 1],
        [0, 0.08 * s],
        [0.72 * s, 0, 1],
        [0.5 * s, 0.48 * s],
        [0, 0.7 * s],
        [-0.5 * s, 0.48 * s],
      ]),
      { ink: [0xff4a3a, 0xff8a5a], print: 'tissue', param: (i * 2 + 1) % 12, thick: 0.012 },
    );
    for (const [p, q, r] of [
      [-0.3, 0.26, 0.1],
      [0.1, 0.42, 0.12],
      [0.36, 0.2, 0.08],
    ])
      cut.cut(cap, disc(p * s, q * s, r * s, 12), { ink: 0xfff6e8, lift: 0.014, thick: 0.005 });
  });
  return {
    hero: { panel: ground.right, x: px, y: py, r: pr },
    glows: [
      {
        panel: back.right,
        x: 0.2,
        y: 0.8,
        lift: 0.22,
        reach: 0.95,
        tint: 0x5fd0d8,
        power: (a) => 0.9 + 0.5 * a.bass,
      },
      {
        panel: ground.right,
        x: px,
        y: py,
        lift: 0.4,
        reach: 0.55,
        tint: 0xffc862,
        power: (a) => 1 + 0.6 * a.hit,
      },
      {
        panel: ground.left,
        x: -1.3,
        y: -1.5,
        lift: 0.3,
        reach: 0.42,
        tint: 0xff6a4a,
        power: (a) => 0.5 + 1.2 * a.plucks[3],
      },
      { panel: sky.left, x: -1.6, y: 1.6, lift: 0.3, reach: 0.7, tint: 0x6f8aff, power: () => 0.8 },
    ],
  };
}
function owl(rig, cut, on) {
  const id = rig.pin(on, 1.24, 1.98, 0.02);
  const s = 0.0062;
  cut.cut(
    id,
    path(
      'M -20 -30 C -34 -6 -28 22 -22 34 L -12 28 L 12 28 L 22 34 C 28 22 34 -6 20 -30 C 8 -38 -8 -38 -20 -30 Z',
      s,
    ),
    { ink: [0x6a4a3a, 0xd0a070], print: 'scales', param: 26 },
  );
  const face = rig.pin(id, 0, 12 * s, 0.02, (a) => ({ a: 0.7 * sin(0.5 * a.time) ** 3 }));
  for (const k of [-1, 1]) {
    cut.cut(face, disc(k * 10 * s, 0, 10 * s, 20), { ink: 0xfff0d0 });
    cut.cut(face, disc(k * 10 * s, 0, 6.5 * s, 18), {
      ink: [0xffb020, 0xffe070],
      print: 'tissue',
      param: 7,
      lift: 0.019,
      thick: 0.004,
    });
    cut.cut(face, disc(k * 10 * s, 0, 3 * s, 12), { ink: 0x1a1020, lift: 0.024, thick: 0.004 });
  }
  cut.cut(face, poly(-3 * s, -3 * s, 3 * s, -3 * s, 0, -12 * s), { ink: 0xf0a030, lift: 0.024 });
}
// Head up on the beat: he sings along.
function wolf(rig, cut, on) {
  const k = 0.0105;
  const p = (d) => path(d, k);
  const coat = { ink: [0x4a5688, 0xc8d4f4], print: 'fur', span: [-0.3, 0.9] },
    under_ = { ink: [0xd8e2fa, 0xffffff], print: 'fur' };
  const body = rig.pin(on, -0.98, 0.62, 0.1, (a) => ({ sy: 1 + 0.025 * sin(1.8 * a.time) }));
  const tail = rig.pin(body, 28 * k, 8 * k, -0.02, (a) => ({ a: 0.12 * sin(1.3 * a.time) - 0.1 * a.hit }));
  cut.cut(tail, p('M -6 6 C 12 10 26 4 34 -10 C 36 -20 30 -24 24 -18 C 16 -10 6 -8 -4 -6 Z'), coat);
  cut.cut(
    body,
    p(
      'M -14 0 L -26 0 C -28 5 -22 6 -20 8 C -18 20 -22 34 -18 48 L 0 58 C 10 44 26 38 32 20 C 36 10 34 4 32 0 L 8 0 C 6 6 12 8 14 10 C 8 14 0 16 -6 16 C -10 10 -12 6 -14 0 Z',
    ),
    coat,
  );
  cut.cut(body, p('M -19 46 C -23 34 -19 22 -17 14 C -11 20 -7 30 -7 42 C -10 48 -15 50 -19 46 Z'), {
    ...under_,
    lift: 0.019,
  });
  cut.cut(body, p('M 32 20 C 26 28 12 26 10 14 C 12 6 22 2 30 6'), {
    ink: [0x5a6698, 0xb0bce4],
    print: 'fur',
    lift: 0.019,
  });
  const head = rig.pin(body, -9 * k, 50 * k, 0.03, (a) => ({
    a: -0.62 - 0.35 * a.hit - 0.12 * sin(0.8 * a.time) + 0.9 * (a.alarm ?? 0),
  }));
  const jaw = rig.pin(head, -14 * k, 1 * k, -0.012, (a) => ({ a: 0.12 + 0.4 * a.hit }));
  cut.cut(jaw, p('M 4 4 L -20 1 C -20 -4 -14 -6 4 -5 Z'), { ink: [0x8a96c8, 0xd8e2fa], print: 'fur' });
  cut.cut(
    head,
    p(
      'M 12 -10 C 16 6 10 16 4 18 L 2 32 L -8 20 C -16 16 -20 12 -38 9 C -42 6 -40 2 -36 1 L -14 -1 C -10 -8 0 -14 12 -10 Z',
    ),
    coat,
  );
  cut.cut(head, p('M 10 14 L 12 28 L 0 19 Z'), { ...coat, lift: -0.014 });
  cut.cut(head, p('M 12 -10 C 4 -12 -8 -8 -14 -1 C -6 3 6 2 12 -10 Z'), { ...under_, lift: 0.019 });
  cut.cut(head, disc(-0.4, 0.07, 0.028, 12), { ink: 0x141226, lift: 0.02 });
  cut.cut(head, place(poly(-0.05, 0, 0, 0.022, 0.05, 0, 0, -0.016), -0.13, 0.1), {
    ink: [0xffc83a, 0xffe890],
    print: 'tissue',
    param: -1,
    lift: 0.02,
    thick: 0.006,
  });
  // What he sings: thin hoops that widen.
  for (let i = 0; i < 3; i++) {
    const ring = rig.pin(on, -1.6 - 0.16 * i, 1.58 + 0.14 * i, 0.16, (a) => ({
      sx: (0.7 + 0.5 * a.hit) * (0.6 + 0.35 * i),
      sy: (0.7 + 0.5 * a.hit) * (0.6 + 0.35 * i),
      a: 0.6,
      glow: 0.3 + 1.2 * a.hit,
    }));
    const curve = [];
    for (let j = 0; j <= 10; j++)
      curve.push([0.3 * cos(2.0 + 1.5 * (j / 10)), 0.3 * sin(2.0 + 1.5 * (j / 10))]);
    for (let j = 10; j >= 0; j--)
      curve.push([0.268 * cos(2.0 + 1.5 * (j / 10)), 0.268 * sin(2.0 + 1.5 * (j / 10))]);
    cut.cut(ring, curve, { ink: [0xa8d0ff, 0xffffff], print: 'tissue', param: -1, thick: 0.006 });
  }
}

// ------------------------------------------------------------------ dragon

const eyeAt = [0.6, 1.66],
  eyeSize = 0.34;

// The right half of a shape that is the same on both sides, for each wing.
const both = (sheet, draw) => {
  for (const [id, k] of [
    [sheet.left, -1],
    [sheet.right, 1],
  ])
    draw(id, k, (points) => (k > 0 ? points : flip(points)));
};

export function dragon(rig, cut, h, { rng }) {
  rig.group('dragon');
  cut.begin('dragon');
  const ground = rig.pages(h, 0.008);
  const [skin, light, belly, web] = mixed(rng, [
    [0x0f6a5a, 0x7fd85a, 0xf6e08a, 0xe8703a],
    [0x7a1f3a, 0xf0583a, 0xffd08a, 0x5a2a8a],
    [0x1f4a9a, 0x4fc0e8, 0xf0f0c0, 0xd8487a],
  ]);
  const hide = { ink: [skin, light], print: 'scales', param: 9 };
  // The left page has the forest's hole in it, seen from its other side. It is
  // where the left eye lies when this spread is shut.
  const face = rig.fold(h, { at: -0.45, alpha: 112, lean: 72 });
  const [ex, ey] = eyeAt;
  const saved = [h.half, h.u, h.s];
  h.half = 1e-3;
  h.u = [1, 0, 0];
  h.s = [0, -1, 0];
  rig.squash = 0;
  rig.solve('dragon');
  const eye = rig.point(face.left, -ex, ey);
  [h.half, h.u, h.s] = saved;
  rig.squash = 1;
  rig.solve('dragon');
  const pond = [eye[0], -eye[2], eyeSize * 0.97];
  cut.cut(ground, rect(-3.6, -2.48, 7.2, 4.96), {
    ink: [0xb8402a, 0x4a1a3a],
    print: 'page',
    thick: 0.006,
    both: true,
    holes: [disc(-pond[0], pond[1], pond[2], 48)],
  });

  const sky = rig.fold(h, { at: -1.85, alpha: 96 });
  cut.cut(
    sky,
    smoothly([
      [-3.1, 0, 1],
      [3.1, 0, 1],
      [3.1, 1.2, 1],
      [2.6, 1.75, 1],
      [2.25, 1.55, 1],
      [1.65, 2.5, 1],
      [1.3, 2.3, 1],
      [0.6, 2.75],
      [-0.6, 2.75],
      [-1.3, 2.3, 1],
      [-1.7, 2.6, 1],
      [-2.3, 1.6, 1],
      [-2.65, 1.8, 1],
      [-3.1, 1.15, 1],
    ]),
    { ink: [0xff9a3a, 0x5a1a4a], print: 'halftone' },
  );
  for (const [x, y, s, l] of [
    [-2.2, 2.1, 0.62, 0.1],
    [2.25, 2.2, 0.6, 0.1],
  ]) {
    const smoke = rig.pin(x < 0 ? sky.left : sky.right, x, y, l, (a) => ({
      x: 0.1 * sin(0.4 * a.time + x),
      y: 0.05 * a.hit,
    }));
    cut.cut(smoke, cloud(0, 0, s, rng), { ink: [0x6a3a5a, 0xc88a8a], print: 'halftone' });
  }
  // Wings, pinned at the shoulder, that row the air.
  const wings = rig.fold(h, { at: -1.2, alpha: 100 });
  both(wings, (id, k, side) => {
    const wing = rig.pin(id, k * 0.3, 0.95, 0.02, (a) => ({
      sx: 1.14,
      a: k * (0.05 * sin(1.1 * a.time) + 0.24 * a.hit - 0.05),
      sy: 1.14 + 0.08 * a.hit,
    }));
    const web_ = smoothly([
      [0, 0, 1],
      [0.5, 0.95],
      [0.95, 1.55, 1],
      [1.7, 1.5],
      [2.45, 1.05, 1],
      [2.02, 0.92],
      [1.98, 0.42, 1],
      [1.6, 0.52],
      [1.38, 0.02, 1],
      [1.02, 0.24],
      [0.72, -0.2, 1],
      [0.4, 0.0],
    ]);
    cut.cut(wing, side(web_), { ink: [web, 0xffc070], print: 'halftone', span: [1.6, -0.3] });
    for (const [x, y] of [
      [2.45, 1.05],
      [1.98, 0.42],
      [1.38, 0.02],
      [0.72, -0.2],
    ])
      cut.cut(
        wing,
        side(
          smoothly([
            [0.92, 1.58, 1],
            [0.99, 1.52, 1],
            [(0.95 + x) / 2 + 0.05, (1.5 + y) / 2 + 0.08],
            [x, y, 1],
            [(0.95 + x) / 2 - 0.02, (1.5 + y) / 2 + 0.02],
          ]),
        ),
        { ink: [skin, light], print: 'halftone', lift: 0.02 },
      );
    cut.cut(
      wing,
      side(
        smoothly([
          [-0.1, -0.06, 1],
          [0.08, -0.1, 1],
          [0.6, 0.88],
          [1.02, 1.5, 1],
          [1.0, 1.85, 1],
          [0.9, 1.6],
          [0.42, 0.98],
        ]),
      ),
      { ...hide, lift: 0.03, param: 12 },
    );
  });
  // Chest and neck.
  const chest = rig.fold(h, { at: -0.62, alpha: 118 });
  cut.cut(
    chest,
    smoothly([
      [-1.5, 0, 1],
      [1.5, 0, 1],
      [1.42, 0.5],
      [1.0, 1.0],
      [0.62, 1.5, 1],
      [-0.62, 1.5, 1],
      [-1.0, 1.0],
      [-1.42, 0.5],
    ]),
    hide,
  );
  for (let i = 0; i < 6; i++) {
    const w = 0.72 - 0.05 * i,
      y = 0.02 + 0.2 * i;
    cut.cut(
      chest,
      smoothly([
        [-w, y, 1],
        [0, y - 0.07],
        [w, y, 1],
        [w * 0.95, y + 0.2, 1],
        [0, y + 0.15],
        [-w * 0.95, y + 0.2, 1],
      ]),
      { ink: [0xd89a4a, belly], print: 'halftone', lift: 0.02 + 0.008 * i },
    );
  }

  // The tail lies round the page, and its tip taps.
  const along = [
    [1.35, 0.35],
    [2.2, 0.42],
    [2.95, 0.02],
    [3.12, -0.7],
    [2.75, -1.3],
    [2.0, -1.52],
  ];
  const line = smoothly(along, 7).slice(0, 36);
  const rim = (s) =>
    line.map(([x, y], i) => {
      const [p, q] = [line[max(0, i - 1)], line[min(line.length - 1, i + 1)]];
      const k = (s * (0.34 - 0.0078 * i)) / Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [x + (q[1] - p[1]) * k, y - (q[0] - p[0]) * k];
    });
  cut.cut(ground.right, [...rim(1), ...rim(-1).reverse()], { ...hide, lift: 0.03 });
  for (let i = 3; i < 34; i += 3) {
    const [x, y] = rim(-1)[i],
      [p, q] = line[i];
    cut.cut(
      ground.right,
      place(
        poly(-0.1, 0, 0.1, 0, 0.03, 0.2 - 0.003 * i),
        p + (x - p) * 0.75,
        q + (y - q) * 0.75,
        1,
        Math.atan2(y - q, x - p) - PI / 2,
      ),
      { ink: [web, 0xffc070], print: 'halftone', lift: 0.012 },
    );
  }
  const tip = rig.pin(ground.right, 2.02, -1.5, 0.05, (a) => ({
    a: 0.25 * a.hit + 0.08 * sin(1.2 * a.time),
    lift: 0.06 * a.hit,
  }));
  cut.cut(
    tip,
    smoothly([
      [0.12, 0.05, 1],
      [-0.12, 0.06],
      [-0.1, 0.24, 1],
      [-0.55, -0.06, 1],
      [-0.04, -0.26, 1],
      [-0.1, -0.08],
      [0.12, -0.06, 1],
    ]),
    { ink: [web, 0xffc070], print: 'halftone' },
  );
  // Cracks in the ground, with fire below.
  for (const [x, y, s, a] of [
    [-1.7, -0.45, 0.75, 0.2],
    [-2.75, -0.05, 0.55, -0.5],
    [0.95, -1.05, 0.5, 2.6],
    [-0.45, -1.75, 0.45, 1.1],
  ])
    cut.cut(
      ground,
      place(
        poly(
          -1,
          0,
          -0.45,
          0.1,
          -0.1,
          0.02,
          0.35,
          0.16,
          1,
          0.05,
          0.4,
          0.06,
          0.12,
          -0.1,
          0.3,
          -0.42,
          0.02,
          -0.14,
          -0.4,
          0.0,
        ),
        x,
        y,
        s,
        a,
      ),
      { ink: [0xff6a1a, 0xffd060], print: 'tissue', param: 1, flat: true, lift: 0.011 },
    );

  // Two paws hold the page down, and drum on it.
  for (const k of [-1, 1]) {
    const paw = rig.pin(k < 0 ? chest.left : chest.right, k * 1.5, 0.52, 0.12, (a) => ({
      a: k * (-0.05 - 0.2 * a.hit),
      y: 0.05 * a.hit,
    }));
    const side = (points) => (k > 0 ? points : flip(points));
    cut.cut(
      paw,
      side(
        smoothly([
          [-0.45, 0.25, 1],
          [0.0, 0.42],
          [0.34, 0.1],
          [0.36, -0.22],
          [0.62, -0.36],
          [0.58, -0.5, 1],
          [-0.08, -0.5, 1],
          [0.0, -0.3],
          [-0.1, -0.1],
          [-0.4, -0.12, 1],
        ]),
      ),
      hide,
    );
    for (const x of [0.04, 0.24, 0.44])
      cut.cut(
        paw,
        side(
          smoothly([
            [x - 0.07, -0.4, 1],
            [x + 0.09, -0.36, 1],
            [x + 0.12, -0.5],
            [x + 0.03, -0.62, 1],
            [x - 0.04, -0.5],
          ]),
        ),
        { ink: [0xfffaea, 0xd8b070], print: 'halftone', lift: 0.02 },
      );
  }

  // The head. Its crease leans toward us and carries the jaws.
  both(face, (id, k, side) => {
    const horn = smoothly([
      [0.42, 2.0, 1],
      [0.7, 1.95, 1],
      [0.95, 2.4],
      [0.92, 2.95],
      [0.74, 3.16, 1],
      [0.7, 2.8],
      [0.6, 2.4],
    ]);
    cut.cut(id, side(horn), { ink: [0xf0e0b8, 0xb8824a], print: 'stripe', param: 0.01, lift: -0.03 });
    for (let i = 0; i < 4; i++)
      cut.cut(
        id,
        side(
          poly(
            0.58 + 0.07 * i,
            2.18 + 0.17 * i,
            0.82 + 0.035 * i,
            2.1 + 0.2 * i,
            0.83 + 0.035 * i,
            2.15 + 0.2 * i,
            0.59 + 0.07 * i,
            2.23 + 0.17 * i,
          ),
        ),
        { ink: 0xa06a3a, lift: -0.011, flat: true },
      );
    const ear = rig.pin(id, k * 0.92, 1.72, -0.03, (a) => ({
      a: k * (0.08 * sin(1.4 * a.time) + 0.2 * a.hit),
    }));
    cut.cut(
      ear,
      side(
        smoothly([
          [-0.1, -0.35, 1],
          [0.35, -0.42, 1],
          [0.32, -0.15],
          [0.62, -0.02, 1],
          [0.42, 0.12],
          [0.58, 0.45, 1],
          [0.25, 0.32],
          [-0.08, 0.28, 1],
        ]),
      ),
      { ink: [web, 0xffc070], print: 'halftone' },
    );
  });
  const mask = [
    [-0.5, 0.62, 1],
    [0, 0.55, 1],
    [0.5, 0.62, 1],
    [0.82, 1.0],
    [1.06, 1.35, 1],
    [0.94, 1.6],
    [1.0, 1.95, 1],
    [0.74, 2.02],
    [0.6, 2.26, 1],
    [0.3, 2.1],
    [0, 2.34, 1],
    [-0.3, 2.1],
    [-0.6, 2.26, 1],
    [-0.74, 2.02],
    [-1.0, 1.95, 1],
    [-0.94, 1.6],
    [-1.06, 1.35, 1],
    [-0.82, 1.0],
  ];
  cut.cut(face, smoothly(mask), hide);
  // Inside the mouth it glows.
  cut.cut(
    face,
    smoothly([
      [-0.46, 0.8, 1],
      [0, 0.72, 1],
      [0.46, 0.8, 1],
      [0.42, 1.2],
      [0, 1.36],
      [-0.42, 1.2],
    ]),
    { ink: [0xff5a1a, 0x7a1020], print: 'tissue', param: 0, lift: 0.02, thick: 0.006 },
  );
  both(face, (id, k, side) => {
    const socket = place(
      smoothly([
        [-0.42, -0.02, 1],
        [-0.2, -0.32],
        [0.2, -0.32],
        [0.42, 0.06, 1],
        [0.2, 0.32],
        [-0.2, 0.34],
      ]),
      ex,
      ey,
    );
    cut.cut(id, side(socket), { ink: [0x1a0f24, 0x3a1a34], lift: 0.02 });
    const ball = rig.pin(id, k * ex, ey, 0.04, (a) => ({ lift: 2.4 * a.moon }));
    cut.cut(ball, disc(0, 0, eyeSize, 48), {
      ink: [0xffc23a, 0xfff2b8],
      print: 'moon',
      param: eyeSize,
      thick: 0.008,
    });
    const slit = rig.pin(ball, 0, 0, 0.01, (a) => ({
      sx: max(0.001, a.pupil * (1 - 0.45 * a.hit)),
      x: 0.09 * a.look,
      y: 0.01,
    }));
    cut.cut(
      slit,
      smoothly([
        [0, -0.26, 1],
        [0.1, -0.08],
        [0.1, 0.08],
        [0, 0.26, 1],
        [-0.1, 0.08],
        [-0.1, -0.08],
      ]),
      { ink: 0x120818, thick: 0.006 },
    );
    const shine = rig.pin(ball, -0.09, 0.11, 0.02, (a) => ({
      sx: max(0.001, a.pupil),
      sy: max(0.001, a.pupil),
    }));
    cut.cut(shine, disc(0, 0, 0.045, 14), {
      ink: [0xffffff, 0xffffff],
      print: 'tissue',
      param: -1,
      thick: 0.004,
    });
    // Lids: scowling, and shut for a wink now and then.
    const lid = rig.pin(id, k * ex, ey + 0.36, 0.062, (a) => ({
      sy: max(0.001, a.lid),
      a: k * 0.24 * a.pupil,
    }));
    cut.cut(
      lid,
      side(
        smoothly([
          [-0.46, -0.28, 1],
          [0, -0.38],
          [0.46, -0.12, 1],
          [0.44, 0.16, 1],
          [0, 0.2],
          [-0.44, 0.08, 1],
        ]),
      ),
      { ...hide, param: 14 },
    );
  });
  for (let i = 0; i < 5; i++)
    cut.cut(face, place(poly(-0.09, 0, 0.09, 0, 0, 0.26 - 0.02 * i), 0, 1.6 + 0.17 * i), {
      ink: [web, 0xffc070],
      print: 'halftone',
      lift: 0.03 + 0.012 * i,
    });

  // Jaws: two more V-folds on the crease of the face. A pull tab works them.
  const gape = (a) => 0.2 + 0.8 * a.roar;
  const upper = rig.fold(face, { outer: true, at: -1.52, alpha: 47, lean: (a) => 96 + 16 * gape(a) });
  cut.cut(
    upper,
    smoothly([
      [0, -0.1, 1],
      [1.2, -0.3, 1],
      [0.9, 0.2],
      [0.52, 0.62],
      [0.42, 1.0],
      [0.2, 1.16],
      [0, 1.18, 1],
      [-0.2, 1.16],
      [-0.42, 1.0],
      [-0.52, 0.62],
      [-0.9, 0.2],
      [-1.2, -0.3, 1],
    ]),
    { ...hide, both: true },
  );
  both(upper, (id, k, side) => {
    for (const [x, y, s, t] of [
      [0.38, 1.02, 0.13, -0.6],
      [0.46, 0.84, 0.1, -1.2],
      [0.5, 0.68, 0.11, -1.3],
      [0.58, 0.52, 0.1, -1.1],
      [0.68, 0.38, 0.1, -1.0],
    ])
      cut.cut(id, side(place(poly(-0.4, 0, 0.4, 0, 0, 1.7), x, y, s, t)), {
        ink: 0xfffaea,
        lift: -0.02,
        thick: 0.014,
        both: true,
      });
    cut.cut(
      id,
      side(
        smoothly([
          [0.12, 0.98],
          [0.2, 1.06],
          [0.28, 1.0],
          [0.24, 0.86],
          [0.14, 0.86],
        ]),
      ),
      { ink: [0xff7a2a, 0xffd070], print: 'tissue', param: 1, lift: 0.02, thick: 0.006 },
    );
    cut.cut(
      id,
      side(
        smoothly([
          [0.08, 0.92, 1],
          [0.16, 1.12],
          [0.3, 1.06],
          [0.32, 0.9, 1],
          [0.24, 0.98],
          [0.16, 0.98],
        ]),
      ),
      { ink: [light, 0xffffff], print: 'halftone', lift: 0.03 },
    );
  });
  const lower = rig.fold(face, { outer: true, at: -0.8, alpha: 118, lean: (a) => 88 - 30 * gape(a) });
  cut.cut(
    lower,
    smoothly([
      [0, -0.1, 1],
      [0.85, -0.3, 1],
      [0.6, 0.2],
      [0.42, 0.6],
      [0.28, 0.92],
      [0, 1.02, 1],
      [-0.28, 0.92],
      [-0.42, 0.6],
      [-0.6, 0.2],
      [-0.85, -0.3, 1],
    ]),
    { ink: [0xd89a4a, belly], print: 'scales', param: 11, both: true },
  );
  cut.cut(
    lower,
    smoothly([
      [0, 0, 1],
      [0.66, -0.1, 1],
      [0.36, 0.55],
      [0.22, 0.84],
      [0, 0.9, 1],
      [-0.22, 0.84],
      [-0.36, 0.55],
      [-0.66, -0.1, 1],
    ]),
    { ink: [0xc8303a, 0xff7a6a], print: 'wash', lift: -0.02, both: true },
  );
  both(lower, (id, k, side) => {
    for (const [x, y, s, t] of [
      [0.22, 0.94, 0.12, -0.3],
      [0.32, 0.8, 0.09, -0.9],
      [0.38, 0.66, 0.1, -1.0],
      [0.45, 0.5, 0.09, -1.0],
    ])
      cut.cut(id, side(place(poly(-0.4, 0, 0.4, 0, 0, 1.6), x, y, s, t)), {
        ink: 0xfffaea,
        lift: -0.03,
        thick: 0.014,
        both: true,
      });
  });
  // Fire is three sheets of tissue pushed out through the teeth.
  const breath = rig.fold(face, { outer: true, at: -1.12, alpha: 88, lean: 84 });
  [
    [1, 0, [0xff4a1a, 0xffa030], 0],
    [0.74, 0.03, [0xff8a20, 0xffd050], 1],
    [0.46, 0.06, [0xffc040, 0xfff6c0], 2],
  ].forEach(([s, l, ink, n]) =>
    both(breath, (id, k, side) => {
      const tongue = rig.pin(id, 0, 0, l, (a) => ({
        sy: max(0.002, a.fire * (0.92 + 0.1 * sin(17 * a.time + 2 * n))),
        sx: max(0.05, 0.35 + 0.65 * a.fire),
        glow: 0.7 + 0.5 * a.fire,
      }));
      cut.cut(
        tongue,
        side(
          smoothly([
            [0, 0, 1],
            [0.12 * s, 0.1],
            [0.2 * s, 0.7 * s],
            [0.62 * s, 1.15 * s, 1],
            [0.42 * s, 1.3 * s],
            [0.6 * s, 1.85 * s, 1],
            [0.3 * s, 1.6 * s],
            [0.22 * s, 2.2 * s, 1],
            [0.08 * s, 1.75 * s],
            [0, 2.35 * s, 1],
          ]),
        ),
        { ink, print: 'tissue', param: -1, both: true, thick: 0.006 },
      );
    }),
  );
  // His gold.
  const hoard = rig.fold(h, { at: 1.75, alpha: 98 });
  for (const [x, w, t] of [
    [-2.05, 0.8, 0.5],
    [-1.05, 0.62, 0.32],
    [1.1, 0.55, 0.3],
  ]) {
    cut.cut(
      hoard,
      smoothly([
        [x - w, 0, 1],
        [x + w, 0, 1],
        [x + 0.6 * w, 0.6 * t],
        [x, t],
        [x - 0.6 * w, 0.62 * t],
      ]),
      { ink: [0xd88a1a, 0xffd860], print: 'brass' },
    );
    for (let i = 0; i < 16; i++) {
      const q = rng() * 2 - 1;
      cut.cut(
        hoard,
        disc(x + q * w * 0.85, max(0.05, (1 - q * q) * t * (0.45 + 0.55 * rng())), 0.05, 14, 0.04),
        { ink: [0xffc030, 0xfff0a0], print: 'brass', lift: 0.02 + 0.012 * (i % 4), thick: 0.01 },
      );
    }
  }
  cut.cut(
    hoard,
    place(
      poly(-0.2, 0, 0.2, 0, 0.26, 0.24, 0.12, 0.13, 0, 0.3, -0.12, 0.13, -0.26, 0.24),
      -2.1,
      0.46,
      1,
      0.15,
    ),
    { ink: [0xffc030, 0xfff0a0], print: 'brass', lift: 0.07 },
  );
  cut.cut(hoard, place(star(0, 0, 0.11, 6, 0.6), -1.4, 0.3), {
    ink: [0xff3a6a, 0xffb0c8],
    print: 'tissue',
    param: 5,
    lift: 0.08,
  });
  cut.cut(hoard, place(star(0, 0, 0.09, 6, 0.6), 1.25, 0.25), {
    ink: [0x3ad0ff, 0xd0f8ff],
    print: 'tissue',
    param: 9,
    lift: 0.08,
  });
  return {
    pond,
    hero: { panel: face.left, x: -ex, y: ey, r: eyeSize },
    glows: [
      {
        panel: face.right,
        x: 0,
        y: 1.05,
        lift: 0.35,
        reach: 0.75,
        tint: 0xff6a20,
        power: (a) => 0.5 + 2.6 * a.fire + 0.4 * a.bass,
      },
      {
        panel: sky.right,
        x: 0,
        y: 1.3,
        lift: 0.35,
        reach: 1.0,
        tint: 0xff7a2a,
        power: (a) => 0.9 + 0.8 * a.bass,
      },
      {
        panel: ground.left,
        x: -1.7,
        y: -1.5,
        lift: 0.4,
        reach: 0.45,
        tint: 0xffc040,
        power: (a) => 0.9 + 0.5 * a.hit,
      },
    ],
  };
}
