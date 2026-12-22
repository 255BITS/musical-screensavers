import { path, poly, rect, disc, place, star, smoothly } from './popup-cut.js';
import { cloud, mixed } from './popup-castle.js';

const { sin, cos, PI, max, min, abs } = Math;

// A row of breaking waves from x = a to b. Each crest curls over to the left.
function surf(a, b, y, s, k) {
  const n = max(1, Math.round((b - a) / s)),
    step = (b - a) / n,
    line = [];
  for (let i = 0; i < n; i++) {
    const x = a + i * step,
      up = s * (0.4 + 0.12 * sin(2.1 * i + k));
    line.push(
      [x, y, 1],
      [x + 0.2 * step, y + 0.45 * up],
      [x + 0.17 * step, y + 0.72 * up],
      [x + 0.02 * step, y + 0.7 * up, 1],
    );
    line.push(
      [x + 0.22 * step, y + 1.04 * up],
      [x + 0.52 * step, y + 0.72 * up],
      [x + 0.8 * step, y + 0.16 * up],
    );
  }
  line.push([b, y, 1], [b, 0, 1], [a, 0, 1]);
  return smoothly(line, 5).reverse();
}

export function sea(rig, cut, h, { rng, v }) {
  rig.group('sea');
  cut.begin('sea');
  const ground = rig.pages(h, 0.008);
  const [low, high, foam] = mixed(rng, [
    [0x0f4f86, 0x3fb6c4, 0xeafaf2],
    [0x1a3f8a, 0x4f9fe0, 0xf2f4ff],
    [0x0c5f6e, 0x58c8a8, 0xfff6dc],
  ]);
  const dawn = mixed(rng, [
    [0xffd59a, 0xf08a6a],
    [0xffe0b0, 0xe07aa0],
    [0xfff0c0, 0x6fb8d0],
  ]);
  cut.cut(ground, rect(-3.6, -2.48, 7.2, 4.96), {
    ink: [low, high],
    print: 'page',
    thick: 0.006,
    both: true,
  });
  for (let i = 0; i < 5; i++)
    cut.cut(
      ground,
      place(
        smoothly([
          [-1, 0],
          [0, 0.09],
          [1, 0.02],
          [0, -0.05],
        ]),
        (i % 2 ? 1 : -1) * (1.1 + 0.4 * i * 0.4),
        -1.3 - 0.2 * i,
        0.55,
      ),
      { ink: foam, flat: true, lift: 0.012 + 0.001 * i },
    );

  const sky = rig.fold(h, { at: -1.85, alpha: 96 });
  cut.cut(
    sky,
    smoothly([
      [-3.1, 0, 1],
      [3.1, 0, 1],
      [3.12, 1.3],
      [2.7, 2.1],
      [1.6, 2.72],
      [0, 2.95],
      [-1.6, 2.72],
      [-2.7, 2.1],
      [-3.12, 1.3],
    ]),
    { ink: dawn, print: 'halftone' },
  );
  // The sun is a wheel; the sea hides half of it.
  const at = [-1.15, 0.95];
  const sun = rig.pin(sky.left, ...at, 0.03, (a) => ({ a: (a.notch * PI) / 12 }));
  for (let i = 0; i < 12; i++)
    cut.cut(sun, place(poly(0, 0, 1.42, -0.15, 1.42, 0.15), 0, 0, 1, (i * PI) / 6), {
      ink: [0xffc766, 0xffe6a8],
      print: 'wash',
    });
  cut.cut(sun, disc(0, 0, 0.5, 44), { ink: [0xffa63c, 0xffe08a], print: 'tissue', param: -1, lift: 0.03 });
  for (const [x, y, s, l, k] of [
    [-2.2, 2.0, 0.52, 0.16, 1],
    [1.0, 2.15, 0.66, 0.12, 2],
    [2.35, 1.62, 0.5, 0.18, 3],
    [-0.65, 2.45, 0.36, 0.1, 4],
  ]) {
    const drift = rig.pin(x < 0 ? sky.left : sky.right, x, y, l, (a) => ({
      x: 0.16 * sin(0.33 * a.time + k),
      y: 0.03 * sin(0.7 * a.time + k),
    }));
    cut.cut(drift, cloud(0, 0, s, rng), { ink: [0xffffff, 0xffd9c4], print: 'halftone' });
    cut.cut(drift, rect(-0.004, 0.1, 0.008, 1.0), { ink: 0xf2e6d0, lift: -0.012, thick: 0.004 });
  }

  // Five rows of water. Each wing has its own plate, and it goes round and
  // round in its slot, as the sea does in an old theatre.
  const rows = [-1.3, -0.75, -0.2, 0.45, 1.12].map((z, i) => {
    const sheet = rig.fold(h, { at: z, alpha: 98 + 2 * (i % 2) });
    const mixin = i / 4;
    const y = 0.62 - 0.09 * i;
    for (const [id, k] of [
      [sheet.left, -1],
      [sheet.right, 1],
    ]) {
      const plate = rig.pin(id, 0, 0, 0.03 + 0.02 * (k > 0), (a) => {
        const p = 1.5 * a.time * (i % 2 ? 1 : -1) + 1.3 * i;
        return { x: 0.13 * cos(p), y: 0.055 * sin(p) - 0.05 + (0.05 + 0.05 * a.hit) * sin(p * 0.5) };
      });
      const wave = surf(k < 0 ? -3.0 : -0.22, k < 0 ? 0.22 : 3.0, y, 0.46 + 0.06 * i, i);
      const tone = [mixedInk(low, high, mixin * 0.8), mixedInk(low, high, min(1, mixin * 0.8 + 0.35))];
      cut.cut(plate, wave, { ink: tone, print: 'water' });
      cut.cut(plate, place(wave, 0, 0.035), { ink: foam, print: 'halftone', lift: -0.03 });
    }
    return sheet;
  });

  galleon(rig, cut, rows[2].right, rng, v);
  kraken(rig, cut, rows[1].left);
  lighthouse(rig, cut, rows[0].right);
  // A tail comes up near the front, and goes down again.
  const tail = rig.pin(rows[3].left, -2.05, 0.1, -0.07, (a) => {
    const p = (a.time * 0.12) % 1,
      up = max(0, sin(PI * min(1, p * 2.2))) ** 0.7;
    return { y: -0.75 + 0.85 * up, a: 0.25 * sin(a.time * 1.3) };
  });
  cut.cut(
    tail,
    path(
      'M -10 -40 C -14 -10 -10 10 -4 30 C -20 34 -40 44 -52 64 C -34 66 -14 60 0 46 C 14 60 34 66 52 64 C 40 44 20 34 4 30 C 10 10 14 -10 10 -40 Z',
      0.0095,
    ),
    { ink: [0x3f6fae, 0xb8dcf4], print: 'halftone' },
  );
  for (const [x, y, s, k] of [
    [0.75, 1.62, 0.2, 0],
    [1.3, 1.95, 0.15, 1.4],
    [-1.75, 1.6, 0.17, 2.2],
  ]) {
    const gull = rig.pin(x < 0 ? sky.left : sky.right, x, y, 0.5, (a) => ({
      x: 0.3 * sin(0.5 * a.time + k),
      y: 0.12 * cos(0.9 * a.time + k),
      sy: 0.75 + 0.35 * sin(6 * a.time + k),
    }));
    cut.cut(
      gull,
      path(
        'M 0 0 C -20 34 -60 40 -100 16 C -64 22 -36 8 0 -22 C 36 8 64 22 100 16 C 60 40 20 34 0 0 Z',
        s * 0.01,
      ),
      { ink: [0xffffff, 0x8fa0b8], print: 'halftone' },
    );
  }
  return {
    hero: { panel: sky.left, x: at[0], y: at[1], r: 0.5 },
    glows: [
      {
        panel: sky.left,
        x: at[0],
        y: at[1],
        lift: 0.7,
        reach: 0.95,
        tint: 0xffa04a,
        power: (a) => 1 + 0.9 * a.hit,
      },
      {
        panel: rows[2].right,
        x: 0.6,
        y: 0.8,
        lift: 0.15,
        reach: 0.32,
        tint: 0xffb050,
        power: (a) => 0.8 + 0.6 * a.bass,
      },
      {
        panel: rows[0].right,
        x: 2.1,
        y: 1.75,
        lift: 0.3,
        reach: 0.5,
        tint: 0xffe08a,
        power: (a) => 1 + 1.2 * a.hit,
      },
    ],
  };
}
function mixedInk(a, b, t) {
  let out = 0;
  for (const k of [16, 8, 0]) out |= Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k;
  return out;
}

function galleon(rig, cut, on, rng, v) {
  const ship = rig.pin(on, 0.62, 0.56, -0.14, (a) => ({
    sx: 1.22,
    sy: 1.22,
    a: 0.1 * sin(1.35 * a.time) + 0.07 * a.hit * sin(2.7 * a.time),
    y: 0.06 * sin(1.9 * a.time + 1) + 0.03 * a.bass,
  }));
  const k = 0.0098;
  const p = (d) => path(d, k);
  const timber = { ink: [0x7a3b22, 0xcf8344], print: 'plank', param: 0.055 };
  const holes = [];
  for (let i = 0; i < 6; i++)
    holes.push(place(rect(-0.035, -0.035, 0.07, 0.07), (-44 + i * 19) * k, -2 * k + 0.004 * abs(i - 3)));
  cut.cut(
    ship,
    p('M -78 24 C -72 -10 -56 -30 -30 -32 L 44 -32 C 66 -28 78 -6 84 34 L 62 34 L 60 16 L -40 12 L -46 24 Z'),
    { ink: timber.ink, print: 'wood', holes },
  );
  cut.cut(ship, rect(-0.62, -0.12, 1.3, 0.2), {
    ink: [0xff9a3a, 0xffd070],
    print: 'tissue',
    param: 1,
    lift: -0.02,
    thick: 0.006,
  });
  for (const y of [6, -14])
    cut.cut(ship, place(rect(-0.68 + 0.004 * (6 - y), 0, 1.4 - 0.01 * (6 - y), 0.026), 0, y * k), {
      ink: [0xe8b04c, 0xffe19a],
      print: 'brass',
      lift: 0.02,
      thick: 0.01,
    });
  cut.cut(ship, p('M -76 24 C -92 30 -104 40 -118 44 L -116 48 C -100 46 -86 38 -72 32 Z'), timber);
  cut.cut(ship, p('M 60 34 L 86 34 L 88 46 L 60 44 Z'), {
    ink: [0xc8403c, 0xf08a5a],
    print: 'wash',
    lift: 0.02,
  });
  for (const x of [66, 77])
    cut.cut(ship, place(rect(-0.03, 0, 0.06, 0.07), x * k, 24 * k), {
      ink: [0xffa040, 0xffe08a],
      print: 'tissue',
      param: 4,
      lift: 0.025,
      thick: 0.006,
    });
  const cloth = mixed(rng, [
    [0xfff6e2, 0xe85a48],
    [0xfff6e2, 0x3a78c8],
    [0xffe9b8, 0xb8407a],
  ]);
  for (const [x, tall, s, n] of [
    [-42, 118, 0.8, 0],
    [4, 142, 1, 1],
    [48, 112, 0.74, 2],
  ]) {
    cut.cut(ship, rect(x * k - 0.014, 0.1, 0.028, tall * k - 0.1), {
      ink: timber.ink,
      print: 'wood',
      lift: -0.012,
    });
    // The sails fill with the bass.
    [
      [28, 30, 44],
      [64, 24, 34],
      [94, 16, 22],
    ].forEach(([y, wide, high], i) => {
      if (y * s + 20 > tall) return;
      const sail = rig.pin(ship, x * k, (18 + y * s) * k, 0.05 + 0.03 * i, (a) => ({
        sx: 0.93 + 0.12 * a.bass + 0.03 * sin(2 * a.time + n + i),
        sy: 0.97 + 0.05 * a.hit,
      }));
      const b = wide * s * k,
        t = high * s * k * 0.78;
      cut.cut(
        sail,
        smoothly([
          [-b, 0, 1],
          [0, 0.05 * t],
          [b, 0, 1],
          [b * 0.98, 0.5 * t],
          [b * 0.78, t, 1],
          [-b * 0.78, t, 1],
          [-b * 0.98, 0.5 * t],
        ]),
        i === 0
          ? { ink: cloth, print: 'stripe', param: 9 }
          : { ink: [cloth[0], 0xe9cfa2], print: 'halftone' },
      );
      cut.cut(sail, rect(-b * 0.86, t - 0.01, 1.72 * b, 0.024), {
        ink: timber.ink,
        print: 'wood',
        lift: 0.02,
        thick: 0.012,
      });
    });
    const flag = rig.pin(ship, x * k, tall * k, 0, (a) => ({ sx: 0.85 + 0.18 * sin(5 * a.time + n) }));
    cut.cut(flag, poly(0, 0, 0.26, 0.06, 0, 0.13), { ink: cloth[1], both: true });
  }
}

// An arm of card disks on a wire: every joint curls a little more.
function kraken(rig, cut, on) {
  [
    [-2.35, 0.42, 1.45, 1, 0],
    [-1.6, 0.42, 1.2, -1, 1.7],
    [-0.8, 0.4, 1.0, 1, 3.1],
  ].forEach(([x, y, s, way, k], arm) => {
    let on_ = on,
      px = x,
      py = y;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const r = s * 0.17 * (1 - i / (n + 1.5)),
        next = s * 0.17 * (1 - (i + 1) / (n + 1.5));
      const long = r * 1.45;
      const j = i;
      on_ = rig.pin(on_, px, py, i ? 0.007 : -0.04, (a) => ({
        a:
          (j ? 0 : way * 0.35) +
          way *
            (0.1 + 0.055 * j) *
            (1 + 0.55 * sin(1.1 * a.time + k - 0.35 * j) + 0.7 * a.hit * (j / n)) *
            (j ? 1 : 0.4),
      }));
      cut.cut(
        on_,
        smoothly([
          [-r, -0.02],
          [r, -0.02],
          [next, long],
          [0, long + next * 0.7],
          [-next, long],
        ]),
        { ink: [0xb5324e, 0xf0806a], print: 'halftone', span: [-0.6, 0.6] },
      );
      if (i < n - 1)
        cut.cut(on_, disc(-way * r * 0.48, long * 0.42, r * 0.36, 14), { ink: 0xffd9c0, lift: 0.019 });
      px = 0;
      py = long;
    }
  });
}

function lighthouse(rig, cut, sheet) {
  const x = 2.1;
  cut.cut(
    sheet,
    smoothly([
      [x - 0.75, 0, 1],
      [x + 0.85, 0, 1],
      [x + 0.62, 0.5],
      [x + 0.3, 0.86],
      [x - 0.2, 0.84],
      [x - 0.5, 0.52],
    ]),
    { ink: [0x3a3350, 0x7d7390], print: 'wash', lift: -0.03 },
  );
  const wall = poly(x - 0.2, 0.75, x + 0.22, 0.75, x + 0.14, 1.62, x - 0.12, 1.62);
  cut.cut(sheet, wall, { ink: 0xfff3e0, print: 'halftone' });
  for (const y of [0.92, 1.22])
    cut.cut(
      sheet,
      poly(
        x - 0.195 + (y - 0.75) * 0.09,
        y,
        x + 0.215 - (y - 0.75) * 0.09,
        y,
        x + 0.2 - (y - 0.6) * 0.09,
        y + 0.15,
        x - 0.18 + (y - 0.6) * 0.09,
        y + 0.15,
      ),
      { ink: [0xd8463c, 0xf07a5a], print: 'wash', lift: 0.019, thick: 0.008 },
    );
  cut.cut(sheet, rect(x - 0.19, 1.6, 0.4, 0.05), { ink: 0x3a3350, lift: 0.01 });
  cut.cut(sheet, rect(x - 0.1, 1.65, 0.22, 0.2), { ink: [0xffc24a, 0xfff0b0], print: 'tissue', param: -1 });
  cut.cut(sheet, poly(x - 0.17, 1.85, x + 0.19, 1.85, x + 0.01, 2.06), {
    ink: [0xd8463c, 0xf07a5a],
    print: 'wash',
    lift: 0.01,
  });
  for (const k of [0, PI]) {
    const beam = rig.pin(sheet, x + 0.01, 1.75, 0.06, (a) => {
      const c = cos(0.9 * a.time + k);
      return { sx: c, glow: max(0.05, 0.4 + 0.6 * abs(c)) };
    });
    cut.cut(beam, poly(0.08, -0.03, 0.95, -0.2, 0.95, 0.2, 0.08, 0.03), {
      ink: [0xffd670, 0xffe9a8],
      print: 'tissue',
      param: -1,
      both: true,
      thick: 0.006,
    });
  }
}

// ---------------------------------------------------------------- undersea

const swimmer = path(
  'M -50 0 C -36 24 -6 30 22 12 L 48 28 C 42 10 42 -10 48 -28 L 22 -12 C -6 -30 -36 -24 -50 0 Z',
  0.01,
);
function fishy(cut, on, x, y, s, ink, a = 0, lift = 0) {
  cut.cut(on, place(swimmer, x, y, s, a), { ink, print: 'halftone', lift });
  const c = cos(a),
    d = sin(a);
  const spot = (p, q) => [x + s * (p * c - q * d), y + s * (p * d + q * c)];
  cut.cut(on, disc(...spot(-0.31, 0.05), s * 0.055, 10), { ink: 0xffffff, lift: lift + 0.019, thick: 0.005 });
  cut.cut(on, disc(...spot(-0.325, 0.05), s * 0.03, 8), { ink: 0x14162a, lift: lift + 0.025, thick: 0.004 });
  cut.cut(on, place(poly(-0.12, 0.22, -0.05, 0.25, -0.03, -0.25, -0.1, -0.23), x, y, s, a), {
    ink: 0xfff3d8,
    lift: lift + 0.019,
    thick: 0.005,
  });
}
// Coral grows by forking.
function coral(x, y, s, rng, fat = 1) {
  const twigs = [];
  const grow = (px, py, a, long, wide, depth) => {
    const qx = px + long * cos(a),
      qy = py + long * sin(a);
    twigs.push([px, py, qx, qy, wide]);
    if (!depth) return;
    grow(qx, qy, a + 0.38 + 0.3 * rng(), long * 0.78, wide * 0.8, depth - 1);
    grow(qx, qy, a - 0.38 - 0.3 * rng(), long * 0.78, wide * 0.8, depth - 1);
  };
  grow(x, y, PI / 2 + 0.2 * (rng() - 0.5), 0.3 * s, 0.05 * s * fat, 3);
  return twigs.map(([a, b, c, d, r]) => {
    const t = Math.atan2(d - b, c - a),
      out = [];
    for (let i = 0; i <= 5; i++)
      out.push([a + r * cos(t + PI / 2 + (PI * i) / 5), b + r * sin(t + PI / 2 + (PI * i) / 5)]);
    for (let i = 0; i <= 5; i++)
      out.push([
        c + 0.86 * r * cos(t - PI / 2 + (PI * i) / 5),
        d + 0.86 * r * sin(t - PI / 2 + (PI * i) / 5),
      ]);
    return out;
  });
}

export function reef(rig, cut, h, { rng, v }) {
  rig.group('reef');
  cut.begin('reef');
  const ground = rig.pages(h, 0.008);
  const [deep, bright] = mixed(rng, [
    [0x0b3a6e, 0x2fb7c4],
    [0x10306e, 0x3f9fe0],
    [0x0a4a5e, 0x48c8a0],
  ]);
  cut.cut(ground, rect(-3.6, -2.48, 7.2, 4.96), {
    ink: [0xc9a56a, 0x3f9aa0],
    print: 'page',
    thick: 0.006,
    both: true,
  });
  const water = rig.fold(h, { at: -1.8, alpha: 96 });
  const line = [];
  for (let i = 0; i <= 20; i++)
    line.push([-3.1 + 0.31 * i, 2.55 + 0.1 * sin(1.7 * i) + 0.12 * cos(0.31 * i)]);
  cut.cut(
    water,
    smoothly([...line.map(([x, y], i) => [x, y, i % 20 ? 0 : 1]), [3.1, 0, 1], [-3.1, 0, 1]].reverse(), 4),
    { ink: [deep, bright], print: 'halftone' },
  );
  for (let i = 0; i < 7; i++) {
    const x = -2.6 + 0.85 * i + 0.1 * v[i % 8];
    if (abs(x) < 0.25) continue;
    const ray = rig.pin(x < 0 ? water.left : water.right, x, 2.5, 0.012 + 0.003 * i, (a) => ({
      a: 0.1 + 0.07 * sin(0.4 * a.time + i),
      glow: 0.35 + 0.65 * min(1, a.bands[(i * 2) % 12] * 1.4),
    }));
    cut.cut(ray, poly(-0.05, 0, 0.05, 0, 0.26, -1.9, -0.26, -1.9), {
      ink: [mixedInk(deep, 0xffffff, 0.1), mixedInk(bright, 0xffffff, 0.3)],
      print: 'halftone',
      thick: 0.004,
      span: [-2.5, 0.05],
    });
  }
  // The same ship, from below, and its anchor.
  const hull = rig.pin(water.right, 1.35, 2.5, 0.14, (a) => ({ a: 0.08 * sin(1.35 * a.time) }));
  cut.cut(
    hull,
    path(
      'M -80 20 C -72 -14 -50 -30 -20 -34 L 40 -32 C 64 -26 78 -4 82 26 L 60 14 L 20 20 L -30 12 Z',
      0.0098,
    ),
    { ink: [0x54301f, 0xa8683a], print: 'wood' },
  );
  cut.cut(hull, rect(-0.52, -1.0, 0.014, 0.95), { ink: 0xf0dcb0, thick: 0.008, lift: -0.012 });
  cut.cut(
    hull,
    place(
      path(
        'M -3 60 L 3 60 L 3 10 C 14 12 22 20 24 32 L 34 24 C 28 4 14 -6 0 -10 C -14 -6 -28 4 -34 24 L -24 32 C -22 20 -14 12 -3 10 Z',
        0.0042,
      ),
      -0.513,
      -1.2,
    ),
    { ink: [0x7f8fa8, 0xd0dcec], print: 'halftone' },
  );

  whale(rig, cut, water.left);
  // A shoal pinned to a wheel.
  const back = rig.fold(h, { at: -1.1, alpha: 101 });
  const rock = (x, w, t, k) =>
    smoothly([
      [x - w, 0, 1],
      [x + w, 0, 1],
      [x + 0.82 * w, 0.5 * t],
      [x + 0.4 * w, (0.9 + 0.1 * sin(k)) * t],
      [x - 0.2 * w, t],
      [x - 0.7 * w, 0.62 * t],
    ]);
  const wheel = rig.pin(back.right, 1.5, 0.95, 0.1, (a) => ({ a: 0.55 * a.time + (a.notch * PI) / 16 }));
  const coat = mixed(rng, [
    [0xff8a3a, 0xffd070],
    [0xf2587a, 0xffb0a0],
    [0xffc83a, 0xfff0a0],
  ]);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 2 * PI,
      r = 0.62 + 0.15 * (i % 2);
    fishy(cut, wheel, r * cos(a), r * sin(a), 0.24 + 0.05 * (i % 3), coat, a - PI / 2 + PI, 0.03 * (i % 3));
  }
  cut.cut(back, rock(1.5, 0.9, 0.85, 1), { ink: [0x24476e, 0x5f8fa8], print: 'wash', lift: 0.18 });
  cut.cut(back, rock(-1.9, 1.1, 0.75, 2), { ink: [0x24476e, 0x5f8fa8], print: 'wash' });
  cut.cut(back, rock(-0.3, 0.8, 0.5, 3), { ink: [0x2d5a80, 0x6fa8b8], print: 'wash', lift: 0.04 });

  const colors = [
    [0xd8365a, 0xff9a86],
    [0xf07a2c, 0xffd080],
    [0x8a3fae, 0xe09aea],
    [0xe8b63a, 0xfff0a8],
  ];
  const grove = (sheet, list) => {
    for (const [x, s, c, l] of list)
      for (const twig of coral(x, -0.02, s, rng))
        cut.cut(sheet, twig, { ink: colors[c], print: 'halftone', lift: l, span: [0, s] });
  };
  const weeds = (sheet, list) => {
    for (const [x, tall, l, k] of list) {
      let on = x < 0 ? sheet.left : sheet.right,
        px = x,
        py = 0;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const t = tall / n,
          r = 0.075 * (1 - i / 6.5);
        on = rig.pin(on, px, py, i ? 0.004 : l, (a) => ({
          a: 0.16 * sin(1.2 * a.time + k + 0.5 * i) + 0.09 * a.bass * sin(k),
        }));
        cut.cut(
          on,
          smoothly(
            [
              [-r * 0.8, -0.02],
              [r * 0.8, -0.02],
              [r * 1.5, t * 0.45],
              [r * 0.7, t],
              [0, t * (i === n - 1 ? 1.3 : 1.05)],
              [-r * 0.7, t],
              [-r * 1.4, t * 0.6],
            ],
            4,
          ),
          { ink: [0x1f7a4a, 0xa8d85a], print: 'halftone', span: [-0.2, 0.5] },
        );
        px = 0;
        py = t;
      }
    }
  };
  const middle = rig.fold(h, { at: -0.45, alpha: 104 });
  cut.cut(
    middle,
    smoothly([
      [-2.7, 0, 1],
      [2.7, 0, 1],
      [2.5, 0.3],
      [1.4, 0.22],
      [0, 0.34],
      [-1.2, 0.2],
      [-2.4, 0.34],
    ]),
    { ink: [0xa86a4a, 0xe0a868], print: 'wash', lift: 0.02 },
  );
  grove(middle, [
    [-2.1, 1.15, 0, -0.02],
    [-0.95, 0.85, 2, 0.05],
    [1.05, 0.9, 1, 0.05],
    [2.15, 1.05, 3, -0.02],
  ]);
  weeds(middle, [
    [-1.55, 1.35, -0.05, 0],
    [0.6, 1.1, -0.05, 2],
    [2.6, 1.3, -0.05, 4],
  ]);
  // Shells and stars on the sand, and bubbles that keep rising.
  for (let i = 0; i < 16; i++) {
    const x = (i % 2 ? 1 : -1) * (0.5 + 2.7 * ((i * 0.618) % 1)),
      y = -2.05 + 0.7 * ((i * 0.381) % 1);
    const ink = colors[i % 4];
    if (i % 3)
      cut.cut(ground, star(x, y, 0.1 + 0.05 * (i % 2), 5, 0.42, i), { ink, print: 'halftone', lift: 0.012 });
    else
      cut.cut(
        ground,
        smoothly(
          Array.from({ length: 9 }, (_, k) => [
            x + 0.11 * cos(0.7 * k) * (1 + 0.1 * (k % 2)),
            y + 0.09 * sin(0.7 * k),
          ]),
        ),
        { ink: [0xf6d8c0, 0xffffff], print: 'stripe', param: 26, lift: 0.012 },
      );
  }
  for (let i = 0; i < 14; i++) {
    const x = [-2.4, -0.55, 0.45, 2.55][i % 4] + 0.12 * sin(5 * i);
    const bubble = rig.pin(x < 0 ? back.left : back.right, x, 0.3, 0.2 + 0.02 * i, (a) => {
      const p = (0.11 * a.time + i * 0.618) % 1;
      return { y: 2.1 * p, x: 0.07 * sin(9 * p + i), sx: 0.4 + p, sy: 0.4 + p };
    });
    cut.cut(bubble, disc(0, 0, 0.055, 18), {
      ink: [0xbff4ff, 0xffffff],
      holes: [disc(0, 0, 0.041, 16)],
      thick: 0.008,
      both: true,
    });
  }
  const front = rig.fold(h, { at: 0.75, alpha: 107 });
  cut.cut(
    front,
    smoothly([
      [-2.6, 0, 1],
      [2.4, 0, 1],
      [2.2, 0.2],
      [1.0, 0.14],
      [0.2, 0.24],
      [-1.1, 0.13],
      [-2.3, 0.24],
    ]),
    { ink: [0xc08a5a, 0xf0c888], print: 'wash', lift: 0.02 },
  );
  grove(front, [
    [-1.6, 0.66, 1, 0.045],
    [-2.3, 0.75, 3, -0.02],
    [1.55, 0.6, 0, 0.045],
    [0.75, 0.42, 2, 0.045],
  ]);
  weeds(front, [
    [-0.75, 0.7, -0.03, 1],
    [2.05, 0.8, -0.03, 3],
  ]);
  chest(rig, cut, h);
  jellies(rig, cut, middle);
  angler(rig, cut, front.left);
  return {
    glows: [
      {
        panel: front.left,
        x: -1.75,
        y: 1.12,
        lift: 0.25,
        reach: 0.5,
        tint: 0x9affc0,
        power: (a) => 0.9 + 1.1 * a.hit,
      },
      {
        panel: front.right,
        x: 0.02,
        y: 0.45,
        lift: -0.35,
        reach: 0.55,
        tint: 0xffc040,
        power: (a) => 0.5 + 1.6 * a.hit,
      },
      {
        panel: middle.right,
        x: 1.2,
        y: 1.6,
        lift: 0.4,
        reach: 0.65,
        tint: 0xff7ab8,
        power: (a) => 0.7 + 0.7 * a.bass,
      },
      {
        panel: water.right,
        x: 0,
        y: 2.0,
        lift: 0.8,
        reach: 0.85,
        tint: 0x6ff0f0,
        power: (a) => 0.7 + 0.5 * a.bass,
      },
    ],
  };
}

function whale(rig, cut, on) {
  const k = 0.0115;
  const body = rig.pin(on, -1.45, 1.72, 0.3, (a) => ({
    x: 0.2 * sin(0.31 * a.time),
    y: 0.07 * sin(0.62 * a.time),
    a: 0.05 * cos(0.5 * a.time),
  }));
  const skin = { ink: [0x223f78, 0x6fa4dc], print: 'halftone' };
  const tail = rig.pin(body, 62 * k, 4 * k, -0.02, (a) => ({ a: 0.24 * sin(1.6 * a.time) + 0.1 * a.hit }));
  cut.cut(
    tail,
    path(
      'M -10 -9 C 14 -6 26 2 38 12 C 40 26 50 34 62 36 C 60 24 58 16 52 8 C 60 2 64 -6 66 -18 C 52 -16 42 -10 38 0 C 24 -8 8 -12 -10 9 Z',
      k,
    ),
    skin,
  );
  cut.cut(
    body,
    path(
      'M -78 -2 C -76 28 -40 38 -4 32 C 26 28 48 16 72 8 L 70 -8 C 46 -14 24 -24 -6 -28 C -44 -34 -78 -28 -78 -2 Z',
      k,
    ),
    skin,
  );
  const jaw = rig.pin(body, -34 * k, -10 * k, 0.02, (a) => ({ a: 0.06 + 0.16 * a.hit }));
  cut.cut(jaw, path('M -44 6 C -44 -16 -10 -22 30 -16 C 40 -10 42 0 36 6 C 16 -2 -10 4 -44 6 Z', k), {
    ink: [0xf2ead8, 0xc8d8e8],
    print: 'stripe',
    param: 13,
  });
  cut.cut(body, disc(-30 * k, 2 * k, 0.045, 16), { ink: 0xffffff, lift: 0.045 });
  cut.cut(body, disc(-31 * k, 2 * k, 0.026, 12), { ink: 0x10142a, lift: 0.064, thick: 0.005 });
  const fin = rig.pin(body, 0, -14 * k, 0.045, (a) => ({ a: -0.3 + 0.3 * sin(0.9 * a.time) }));
  cut.cut(fin, path('M -10 4 C 6 6 14 0 20 -10 C 26 -24 32 -34 42 -40 C 20 -40 -4 -26 -10 4 Z', k), skin);
}
function jellies(rig, cut, sheet) {
  [
    [1.25, 1.35, 1, 0xff6aa8, 0xffc0d8, 3],
    [2.15, 1.85, 0.7, 0xb07aff, 0xe0c8ff, 6],
    [0.55, 2.0, 0.6, 0xff9a5a, 0xffe0b0, 9],
  ].forEach(([x, y, s, a_, b_, band], i) => {
    const bell = rig.pin(sheet.right, x, y, 0.3 - 0.06 * i, (a) => {
      const beat = sin(1.6 * a.time + 2 * i);
      return {
        x: 0.08 * sin(0.5 * a.time + i),
        y: 0.14 * sin(0.7 * a.time + 2 * i) + 0.05 * a.hit,
        sx: 1 + 0.09 * beat,
        sy: 1 - 0.08 * beat,
        a: 0.1 * sin(0.4 * a.time + i),
      };
    });
    for (let j = 0; j < 5; j++) {
      const t = rig.pin(bell, s * (-0.18 + 0.09 * j), 0, -0.02 - 0.004 * j, (a) => ({
        a: 0.18 * sin(1.7 * a.time + 0.8 * j + i),
      }));
      cut.cut(
        t,
        smoothly([
          [-0.02 * s, 0.03, 1],
          [0.02 * s, 0.03, 1],
          [0.05 * s, -0.2 * s],
          [0.0, -0.4 * s],
          [0.045 * s, -0.62 * s - 0.05 * j * s, 1],
          [-0.03 * s, -0.4 * s],
          [0.015 * s, -0.2 * s],
        ]),
        { ink: [a_, b_], print: 'tissue', param: band, thick: 0.005 },
      );
    }
    cut.cut(
      bell,
      smoothly([
        [-0.3 * s, 0, 1],
        [-0.15 * s, 0.05 * s, 1],
        [0, 0, 1],
        [0.15 * s, 0.05 * s, 1],
        [0.3 * s, 0, 1],
        [0.29 * s, 0.2 * s],
        [0, 0.4 * s],
        [-0.29 * s, 0.2 * s],
      ]),
      { ink: [a_, b_], print: 'tissue', param: band, thick: 0.01 },
    );
    for (const [p, q] of [
      [-0.13, 0.16],
      [0.02, 0.24],
      [0.14, 0.14],
    ])
      cut.cut(bell, disc(p * s, q * s, 0.035 * s, 12), { ink: b_, lift: 0.012, thick: 0.006 });
  });
}
function chest(rig, cut, h) {
  const box = rig.box(h, { half: 0.36, near: 1.55, far: 1.15, height: 0.3, roof: 0 });
  const wood = { ink: [0x6b3520, 0xc07a40], print: 'wood' },
    gold = { ink: [0xffc03a, 0xffeaa0], print: 'brass' };
  cut.cut(box.front, rect(-0.36, 0, 0.72, 0.3), wood);
  for (const id of [box.wallL, box.wallR]) cut.cut(id, rect(0, 0, 0.4, 0.3), wood);
  for (const x of [-0.36, -0.2, 0.15, 0.31])
    cut.cut(box.front, rect(x, 0, 0.05, 0.3), { ...gold, lift: 0.019, thick: 0.008 });
  for (const [id, k] of [
    [box.frontL, -1],
    [box.frontR, 1],
  ]) {
    const heap = rig.pin(id, 0, 0.26, -0.1, (a) => ({ y: 0.02 + 0.03 * a.hit }));
    for (let i = 0; i < 7; i++)
      cut.cut(heap, disc(k * (0.05 + 0.045 * i), 0.05 - 0.008 * i + 0.03 * (i % 2), 0.045, 14), {
        ...gold,
        lift: 0.012 * (i % 3),
        thick: 0.01,
      });
    const lid = rig.pin(id, 0, 0.42, -0.36, (a) => ({ y: 0.09 * a.hit }));
    cut.cut(
      lid,
      smoothly([
        [0, 0, 1],
        [k * 0.38, 0, 1],
        [k * 0.36, 0.16],
        [k * 0.2, 0.25],
        [0, 0.27, 1],
      ]),
      wood,
    );
    for (const x of [0.02, 0.31])
      cut.cut(lid, rect(k > 0 ? x : -x - 0.05, 0, 0.05, 0.2), { ...gold, lift: 0.019, thick: 0.008 });
  }
}
// The lantern goes on with every beat, and so does the appetite.
function angler(rig, cut, on) {
  const k = 0.0095;
  const body = rig.pin(on, -1.5, 0.78, 0.22, (a) => ({
    x: 0.12 * sin(0.45 * a.time),
    y: 0.05 * sin(0.9 * a.time),
    a: 0.05 * sin(0.6 * a.time),
  }));
  const skin = { ink: [0x3a2a5e, 0x9a6ab0], print: 'halftone' };
  const jaw = rig.pin(body, 6 * k, -6 * k, -0.02, (a) => ({ a: 0.12 + 0.42 * a.hit }));
  cut.cut(jaw, path('M 0 6 C -16 -2 -36 -2 -50 4 C -46 -20 -20 -32 4 -22 Z', k), skin);
  cut.cut(jaw, path('M -48 2 L -44 16 L -40 1 L -34 13 L -30 0 L -23 12 L -18 0 L -12 9 L -8 0 Z', k), {
    ink: 0xfff6e0,
    lift: -0.012,
  });
  const tail = rig.pin(body, 36 * k, 4 * k, -0.01, (a) => ({ a: 0.3 * sin(3.1 * a.time) }));
  cut.cut(tail, path('M -6 -6 C 6 -6 14 -18 24 -20 C 20 -6 20 8 26 24 C 14 18 6 8 -6 8 Z', k), {
    ink: [0xf07a5a, 0xffc08a],
    print: 'stripe',
    param: 14,
  });
  cut.cut(
    body,
    path(
      'M -48 8 C -40 40 0 46 24 26 C 34 18 40 10 42 4 C 38 -4 28 -18 8 -24 C 10 -12 2 -2 -12 2 C -26 6 -38 4 -48 8 Z',
      k,
    ),
    skin,
  );
  cut.cut(body, path('M -46 9 L -42 -4 L -37 7 L -31 -5 L -26 6 L -20 -5 L -14 4 L -8 -5 L -3 0 Z', k), {
    ink: 0xfff6e0,
    lift: -0.012,
  });
  cut.cut(body, disc(-0.2, 0.2, 0.062, 18), { ink: 0xfff0c0, lift: 0.019 });
  cut.cut(body, disc(-0.215, 0.2, 0.034, 14), { ink: 0x181024, lift: 0.036, thick: 0.005 });
  const rod = rig.pin(body, -4 * k, 34 * k, 0.02, (a) => ({ a: 0.12 * sin(1.3 * a.time) + 0.1 * a.hit }));
  cut.cut(rod, path('M -2 0 C -4 26 -20 34 -32 16 L -35 18 C -24 42 2 34 3 0 Z', k), skin);
  cut.cut(rod, disc(-0.33, 0.13, 0.075, 20), {
    ink: [0x8affc0, 0xe8ffd8],
    print: 'tissue',
    param: 0,
    lift: 0.02,
  });
}
