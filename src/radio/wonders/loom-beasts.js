import { TAU, clamp, mix } from '../../random.js';

// The creatures of the tapestry, as a cartoon for the weaver: plain shapes with
// dark contours. One unit is about the length of a body, x to the right, y up.
// k holds the colors of the silks, `fine` the width of a thread in these units.
const { sin, cos, PI, hypot, max, abs } = Math;

export function needle(c, k, fine) {
  const path = (points, closed) => {
    const n = points.length,
      at = (i) => points[closed ? (i + n) % n : clamp(i, 0, n - 1)];
    c.beginPath();
    c.moveTo(...at(0));
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      c.bezierCurveTo(
        b[0] + (d[0] - a[0]) / 6,
        b[1] + (d[1] - a[1]) / 6,
        d[0] - (e[0] - b[0]) / 6,
        d[1] - (e[1] - b[1]) / 6,
        d[0],
        d[1],
      );
    }
    if (closed) c.closePath();
  };
  const ink = (fill, line = k.line, width = 1.5) => {
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = 2 * width * fine;
      c.stroke();
    }
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
  };
  const p = {
    c,
    k,
    fine,
    // Contours lie half behind the fill, so that joined parts stay one body.
    shape(points, fill, line, width) {
      path(points, true);
      ink(fill, line, width);
    },
    thread(points, color, width = 1) {
      path(points, false);
      c.strokeStyle = color;
      c.lineWidth = width * fine;
      c.stroke();
    },
    dot(x, y, r, fill, line, width) {
      c.beginPath();
      c.ellipse(x, y, r, r, 0, 0, TAU);
      ink(fill, line, width);
    },
    // A limb, a feather, a lock of hair: a spine with a width along it.
    limb(spine, width, fill, line, bold) {
      const n = spine.length - 1,
        left = [],
        right = [];
      for (let i = 0; i <= n; i++) {
        const [a, b] = spine[max(0, i - 1)],
          [d, e] = spine[Math.min(n, i + 1)];
        const far = hypot(d - a, e - b) || 1,
          r = (typeof width === 'function' ? width(i / n) : width[i]) / far;
        const [x, y] = spine[i];
        left.push([x - (e - b) * r, y + (d - a) * r]);
        right.unshift([x + (e - b) * r, y - (d - a) * r]);
      }
      p.shape([...left, ...right], fill, line, bold);
    },
    within(points, draw) {
      c.save();
      path(points, true);
      c.clip();
      draw();
      c.restore();
    },
    at(x, y, angle, scale, draw) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(scale, scale);
      const before = p.fine;
      p.fine = fine = before / abs(scale);
      draw();
      p.fine = fine = before;
      c.restore();
    },
  };
  return p;
}

// Follow a chain of bones. Angles are from straight down, positive forward.
function chain([x, y], bones) {
  const out = [[x, y]];
  for (const [length, angle] of bones) {
    x += length * sin(angle);
    y -= length * cos(angle);
    out.push([x, y]);
  }
  return out;
}

// phase counts strides, wind moves hair, leap 0..1 stretches it over a gap.
export function unicorn(p, phase, wind, leap = 0) {
  const { k } = p;
  const swing = (lag) => {
    const a = TAU * (phase - lag);
    return [mix(sin(a), 0, leap), mix(max(0, cos(a)), 0.25, leap)];
  };
  const hind = (lag, fill, shift) => {
    const [s, up] = swing(lag);
    const a = mix(0.18 + 0.62 * s, -0.75, leap),
      b = a - 0.62 - 0.55 * up,
      d = b + 0.72 + 0.1 * up - 0.4 * leap;
    const leg = chain(
      [-0.4 + shift, 0.08],
      [
        [0.27, a],
        [0.28, b],
        [0.22, d],
        [0.07, d + 0.5],
      ],
    );
    p.limb(leg, [0.17, 0.115, 0.05, 0.036, 0.042], fill);
    hoof(leg, d + 0.4);
  };
  const fore = (lag, fill, shift) => {
    const [s, up] = swing(lag);
    const a = mix(0.1 + 0.68 * s, 1.15, leap),
      b = a - 0.08 - 1.25 * up,
      d = b - 0.45 * up;
    const leg = chain(
      [0.33 + shift, 0.02],
      [
        [0.22, a],
        [0.27, mix(a, b, 0.35)],
        [0.22, b],
        [0.07, d + 0.3],
      ],
    );
    p.limb(leg, [0.13, 0.085, 0.045, 0.034, 0.042], fill);
    hoof(leg, d + 0.2);
  };
  const hoof = (leg, a) => {
    const [x, y] = leg.at(-1);
    p.at(x, y, a, 1, () => {
      p.shape(
        [
          [-0.045, 0.02],
          [0.035, 0.03],
          [0.075, -0.055],
          [-0.05, -0.055],
        ],
        k.gold,
      );
      p.thread(
        [
          [0.005, -0.05],
          [0.005, 0],
        ],
        k.line,
      );
    });
    // Feathers above the hoof.
    p.limb(
      [
        [x + 0.01, y + 0.05],
        [x - 0.05, y + 0.02],
        [x - 0.1, y + 0.03],
      ],
      [0.03, 0.022, 0.002],
      k.silk,
      null,
    );
  };
  hind(0.14, k.shade, 0.05);
  fore(0.64, k.shade, 0.05);
  // The tail, lock by lock.
  const lock = (from, reach, angle, width, i, fill) => {
    const spine = [];
    for (let j = 0; j <= 7; j++) {
      const q = j / 7;
      const a = angle + 0.75 * q * sin(wind * 2.2 - 3.4 * q + 0.55 * i) - 0.25 * q * q;
      spine.push([from[0] - reach * q * cos(a), from[1] + reach * q * sin(a) - 0.12 * q * q * reach]);
    }
    p.limb(spine, (q) => width * (0.35 + 1.1 * sin(PI * q ** 0.7)) * (1 - q ** 3) + 0.002, fill, k.line, 1);
  };
  for (let i = 0; i < 6; i++)
    lock(
      [-0.6, 0.2],
      0.62 + 0.12 * sin(i * 2.1),
      0.55 - 0.22 * i,
      0.036,
      i,
      [k.silk, k.a, k.silk, k.pale, k.a, k.silk][i],
    );
  const bob = 0.03 * sin(TAU * phase + 1.2) * (1 - leap);
  const body = [
    [0.2, 0.33],
    [-0.1, 0.25],
    [-0.36, 0.32],
    [-0.57, 0.2],
    [-0.6, -0.02],
    [-0.42, -0.13],
    [-0.1, -0.2],
    [0.2, -0.22],
    [0.44, -0.1],
    [0.55, 0.12],
    [0.6, 0.36 + bob],
    [0.7, 0.6 + bob],
    [0.6, 0.9 + bob],
    [0.42, 0.72 + bob],
  ];
  hind(0, k.silk, 0);
  p.shape(body, k.silk);
  p.within(body, () => {
    // Shade under the belly, a sheen on the shoulder and the croup.
    p.limb(
      [
        [-0.62, -0.12],
        [-0.1, -0.2],
        [0.3, -0.2],
        [0.6, 0.1],
      ],
      [0.05, 0.07, 0.07, 0.03],
      k.shade,
      null,
    );
    p.thread(
      [
        [0.14, 0.2],
        [0.16, 0.02],
        [0.28, -0.12],
      ],
      k.shade,
      1.6,
    );
    p.thread(
      [
        [-0.3, 0.18],
        [-0.24, 0],
        [-0.34, -0.12],
      ],
      k.shade,
      1.6,
    );
  });
  fore(0.5, k.silk, 0);
  // Head.
  p.at(0.62, 0.86 + bob, -0.06 - 0.12 * leap + bob, 1, () => {
    for (const [dx, fill] of [
      [0.07, k.shade],
      [0, k.silk],
    ])
      p.shape(
        [
          [dx - 0.03, 0.04],
          [dx - 0.05, 0.13],
          [dx - 0.01, 0.22],
          [dx + 0.05, 0.1],
        ],
        fill,
      );
    p.shape(
      [
        [-0.05, 0.05],
        [0.08, 0.07],
        [0.2, -0.02],
        [0.32, -0.16],
        [0.38, -0.25],
        [0.36, -0.33],
        [0.27, -0.35],
        [0.17, -0.28],
        [0.06, -0.27],
        [-0.02, -0.16],
      ],
      k.silk,
    );
    p.thread(
      [
        [0.06, -0.24],
        [0.1, -0.16],
        [0.07, -0.08],
      ],
      k.shade,
      1.4,
    );
    p.dot(0.15, -0.055, 0.03, k.line, null);
    p.dot(0.158, -0.047, 0.01, k.silk, null);
    p.thread(
      [
        [0.09, -0.02],
        [0.15, -0.005],
        [0.2, -0.05],
      ],
      k.line,
      1.2,
    );
    p.dot(0.335, -0.25, 0.013, k.line, null);
    p.thread(
      [
        [0.355, -0.31],
        [0.29, -0.3],
      ],
      k.line,
    );
    // The beard of a true unicorn, and its horn with a turn of thread.
    p.limb(
      [
        [0.24, -0.34],
        [0.21, -0.43],
        [0.13 + 0.03 * sin(wind * 2), -0.5],
      ],
      [0.03, 0.022, 0.003],
      k.pale,
      k.line,
      1,
    );
    const tip = [0.46, 0.55],
      root = [0.12, 0.05];
    p.limb(
      [root, [mix(root[0], tip[0], 0.5), mix(root[1], tip[1], 0.5)], tip],
      [0.036, 0.021, 0.003],
      k.gold,
    );
    for (let i = 1; i < 7; i++) {
      const q = i / 7.5,
        x = mix(root[0], tip[0], q),
        y = mix(root[1], tip[1], q),
        r = 0.036 * (1 - q);
      p.thread(
        [
          [x - r, y + 0.2 * r],
          [x + r, y + 0.9 * r],
        ],
        k.line,
      );
    }
  });
  for (let i = 0; i < 9; i++) {
    const q = i / 8,
      from = [mix(0.64, 0.2, q ** 0.9), mix(0.95 + bob, 0.36, q) + 0.04 * sin(PI * q)];
    lock(from, 0.38 + 0.08 * sin(i * 1.7), 0.42 - 0.62 * q, 0.032, i + 3, [k.silk, k.pale, k.a][i % 3]);
  }
  // A collar of gold with drops.
  const collar = [
    [0.34, 0.54],
    [0.46, 0.45],
    [0.62, 0.45 + bob],
  ];
  p.thread(collar, k.line, 7);
  p.thread(collar, k.gold, 4.5);
  for (const [x, y] of [
    [0.4, 0.44],
    [0.5, 0.4],
    [0.6, 0.41],
  ])
    p.dot(x, y, 0.022, k.b, k.line, 1);
}

// A dragon lies along any curve: `spine` runs from the head to the tail.
export function dragon(p, spine, wind, size = 1) {
  const { k } = p,
    n = spine.length - 1;
  // Its back is always up. Where it turns round, the body rolls over: the way
  // to the back shrinks to nothing and grows again on the other side.
  const side = spine.map((_, i) => {
    const [a, b] = spine[max(0, i - 1)],
      [d, e] = spine[Math.min(n, i + 1)],
      far = hypot(d - a, e - b) || 1;
    const [u, v] = spine[max(0, i - 5)],
      [x, y] = spine[Math.min(n, i + 5)];
    const roll = clamp((2.6 * (u - x)) / (hypot(u - x, v - y) || 1), -1, 1);
    return [((e - b) / far) * roll, (-(d - a) / far) * roll];
  });
  const girth = (q) => size * 0.105 * (0.62 + 0.5 * sin(PI * clamp(q * 1.5) ** 0.8)) * (1 - q ** 2.4) + 0.006;
  const on = (i, r) => {
    const g = girth(i / n) * r;
    return [spine[i][0] + side[i][0] * g, spine[i][1] + side[i][1] * g];
  };
  // Legs behind the body first.
  const leg = (q, way, fill) => {
    const i = Math.round(q * n),
      [x, y] = on(i, -0.55),
      a = Math.atan2(-side[i][1], -side[i][0]),
      out = hypot(...side[i]);
    if (out < 0.25) return;
    p.at(x, y, a, size * out, () => {
      const s = 0.16 * sin(wind * 1.7 + 9 * q + (way > 0 ? 0 : 2));
      const knee = [0.2, 0.09 * way + s],
        foot = [0.36, -0.06 * way + s];
      p.limb([[0, 0], knee, foot], [0.075, 0.045, 0.032], fill);
      p.limb(
        [
          [0.12, 0.1 * way + s],
          [0.13, 0.19 * way + s],
          [0.06, 0.27 * way + s],
        ],
        [0.03, 0.02, 0.002],
        k.b,
        k.line,
        1,
      );
      for (let t = -1.5; t < 2; t++) {
        const b = t * 0.5 - 0.2 * way;
        p.limb(
          [
            foot,
            [foot[0] + 0.07 * cos(b), foot[1] + 0.07 * sin(b)],
            [foot[0] + 0.12 * cos(b - 0.45), foot[1] + 0.12 * sin(b - 0.45)],
          ],
          [0.022, 0.016, 0.002],
          k.gold,
          k.line,
          1,
        );
      }
    });
  };
  leg(0.2, -1, k.shade);
  leg(0.6, -1, k.shade);
  // A comb of flames along the back.
  for (let i = 6; i < n - 3; i += 3) {
    const q = i / n,
      from = on(i, 0.8),
      reach = size * (0.13 - 0.06 * q) * (1 + 0.16 * sin(wind * 3 + i));
    const tx = spine[Math.min(n, i + 2)][0] - spine[i][0],
      ty = spine[Math.min(n, i + 2)][1] - spine[i][1],
      far = hypot(tx, ty) || 1;
    p.limb(
      [
        from,
        [
          from[0] + side[i][0] * reach * 0.6 + (tx / far) * reach * 0.15,
          from[1] + side[i][1] * reach * 0.6 + (ty / far) * reach * 0.15,
        ],
        [
          from[0] + side[i][0] * reach + (tx / far) * reach * 0.75,
          from[1] + side[i][1] * reach + (ty / far) * reach * 0.75,
        ],
      ],
      [0.034 * size, 0.026 * size, 0.002],
      i % 2 ? k.b : k.gold,
      k.line,
      1,
    );
  }
  // Tail tuft.
  for (let j = -2; j < 3; j++) {
    const [x, y] = spine[n],
      a = Math.atan2(y - spine[n - 3][1], x - spine[n - 3][0]) + 0.42 * j + 0.2 * sin(wind * 2.4 + j);
    p.limb(
      [
        [x, y],
        [x + 0.13 * size * cos(a), y + 0.13 * size * sin(a)],
        [x + 0.27 * size * cos(a + 0.35), y + 0.27 * size * sin(a + 0.35)],
      ],
      [0.02, 0.036 * size, 0.002],
      j % 2 ? k.gold : k.b,
      k.line,
      1,
    );
  }
  p.limb(spine, girth, k.a);
  // Belly plates on the inside, scales on the outside, row by row.
  const strip = [];
  for (let i = 0; i <= n; i++) strip.push(on(i, -0.99));
  for (let i = n; i >= 0; i--) strip.push(on(i, -0.35));
  p.shape(strip, k.pale, null);
  for (let i = 1; i < n - 1; i++)
    p.thread([on(i, -0.98), on(i, -0.66), on(Math.min(n, i + 1), -0.38)], k.line, 1);
  p.thread(
    spine.map((_, i) => on(i, -0.35)),
    k.gold,
    1.6,
  );
  for (let i = 1; i < n - 2; i++)
    for (let j = 0; j < 3; j++) {
      const r = -0.08 + 0.42 * j - 0.12 * (i % 2);
      if (girth(i / n) < 0.035) continue;
      p.thread([on(i, r - 0.2), on(Math.min(n, i + 1), r), on(i, r + 0.2)], j === 2 ? k.gold : k.line, 1);
    }
  leg(0.24, 1, k.a);
  leg(0.64, 1, k.a);
  // Head, seen from the side, looking along the spine.
  const [hx, hy] = spine[0],
    dir = Math.atan2(hy - spine[3][1], hx - spine[3][0]);
  const flip = cos(dir) < 0 ? -1 : 1;
  p.c.save();
  p.c.translate(hx, hy);
  p.c.rotate(dir);
  p.c.scale(1, flip);
  p.at(0, 0, 0, size, () => {
    const gape = 0.12 + 0.1 * sin(wind * 1.3);
    // A mane of flames around the cheek.
    for (let j = 0; j < 7; j++) {
      const a = PI * (0.62 + 0.13 * j) + 0.12 * sin(wind * 2.6 + j);
      p.limb(
        [
          [-0.02, 0],
          [-0.02 + 0.16 * cos(a), 0.16 * sin(a)],
          [-0.02 + 0.33 * cos(a + 0.28), 0.33 * sin(a + 0.28)],
        ],
        [0.05, 0.04, 0.002],
        j % 2 ? k.gold : k.b,
        k.line,
        1,
      );
    }
    p.at(0.02, -0.03, -gape, 1, () =>
      p.shape(
        [
          [-0.04, 0.02],
          [0.12, -0.01],
          [0.27, 0.01],
          [0.33, 0.05],
          [0.28, -0.05],
          [0.12, -0.1],
          [-0.02, -0.08],
        ],
        k.a,
      ),
    );
    p.limb(
      [
        [0.08, -0.03],
        [0.24, -0.035],
        [0.36, 0.0 + 0.03 * sin(wind * 4)],
      ],
      [0.022, 0.018, 0.002],
      k.b,
      k.line,
      1,
    );
    p.shape(
      [
        [-0.12, 0.02],
        [-0.08, 0.13],
        [0.04, 0.15],
        [0.13, 0.1],
        [0.24, 0.1],
        [0.33, 0.15],
        [0.39, 0.1],
        [0.36, 0.02],
        [0.2, 0.015],
        [0.06, -0.04],
        [-0.08, -0.08],
      ],
      k.a,
    );
    for (let j = 0; j < 4; j++)
      p.shape(
        [
          [0.13 + 0.06 * j, 0.015],
          [0.15 + 0.06 * j, -0.045],
          [0.17 + 0.06 * j, 0.015],
        ],
        k.silk,
        null,
      );
    p.dot(0.335, 0.095, 0.016, k.line, null);
    p.dot(0.09, 0.075, 0.036, k.silk, k.line, 1.2);
    p.dot(0.1, 0.075, 0.017, k.line, null);
    p.limb(
      [
        [0.0, 0.12],
        [0.08, 0.135],
        [0.17, 0.1],
      ],
      [0.006, 0.022, 0.004],
      k.gold,
      null,
    );
    for (const [s, w] of [
      [0.9, k.shade],
      [1, k.gold],
    ])
      p.limb(
        [
          [-0.03, 0.12],
          [-0.12 * s, 0.25],
          [-0.3 * s, 0.31],
          [-0.42 * s, 0.42],
        ],
        [0.028, 0.022, 0.016, 0.003],
        w,
      );
    // Whiskers.
    for (const s of [1, -1]) {
      const spine = [];
      for (let j = 0; j <= 8; j++) {
        const q = j / 8;
        spine.push([
          0.34 + 0.2 * sin(2.4 * q) - 0.5 * q * q,
          0.08 * s + s * 0.3 * q + 0.09 * q * sin(wind * 2.3 - 5 * q + s),
        ]);
      }
      p.limb(spine, (q) => 0.012 * (1 - q) + 0.002, k.gold, k.line, 0.8);
    }
  });
  p.c.restore();
}

// flap runs in turns, wind moves the train of the tail.
export function phoenix(p, flap, wind) {
  const { k } = p;
  const beat = sin(TAU * flap);
  const plume = (i, m) => {
    const q = i / (m - 1),
      spine = [];
    for (let j = 0; j <= 9; j++) {
      const s = j / 9,
        a = PI - 0.12 + 0.95 * q - 0.35 * s + 0.36 * s * sin(wind * 1.5 - 3.4 * s + 0.7 * i);
      const reach = s * (1.5 - 0.28 * abs(i - 2.5) + 0.12 * sin(2 * i + 1));
      spine.push([-0.26 + reach * cos(a), -0.05 + 0.8 * reach * sin(a)]);
    }
    p.limb(spine, (s) => 0.022 + 0.03 * s * s, i % 2 ? k.a : k.b);
    for (let j = 2; j < 9; j++) {
      const [x, y] = spine[j],
        [u, v] = spine[j - 1],
        far = hypot(x - u, y - v),
        nx = -(y - v) / far,
        ny = (x - u) / far;
      for (const s of [1, -1])
        p.thread(
          [
            [u, v],
            [x + nx * 0.055 * s, y + ny * 0.055 * s],
          ],
          k.gold,
          1.1,
        );
    }
    const [x, y] = spine[9];
    p.dot(x, y, 0.085, k.gold);
    p.dot(x, y, 0.058, k.a, null);
    p.dot(x, y, 0.03, k.pale, null);
  };
  const wing = (near) => {
    const root = near ? [-0.02, 0.06] : [0.08, 0.1];
    const lift = 0.95 + (near ? 0.55 : 0.4) * beat,
      spread = near ? 1 : 0.86;
    for (let row = 0; row < 3; row++) {
      const m = 9 - row,
        long = [0.78, 0.5, 0.3][row] * spread;
      for (let i = 0; i < m; i++) {
        const q = i / (m - 1),
          a = lift + 1.6 * (1 - q) + 0.42 - 0.12 * beat * (1 - q);
        const reach = long * (0.62 + 0.45 * sin(PI * (0.25 + 0.62 * q)));
        const from = [root[0] + 0.2 * q * cos(lift * 0.7), root[1] + 0.2 * q * sin(lift * 0.7)];
        const bend = 0.35 * (1 - q) - 0.2 * beat;
        p.limb(
          [
            from,
            [from[0] + 0.55 * reach * cos(a), from[1] + 0.55 * reach * sin(a)],
            [from[0] + reach * cos(a + 0.3 * bend), from[1] + reach * sin(a + 0.3 * bend)],
          ],
          [0.03, 0.062 - 0.01 * row, 0.02],
          near ? [k.a, k.b, k.gold][row] : k.shade,
          k.line,
          1.1,
        );
        if (row === 0 && near)
          p.thread(
            [
              [from[0] + 0.5 * reach * cos(a), from[1] + 0.5 * reach * sin(a)],
              [from[0] + 0.93 * reach * cos(a + 0.3 * bend), from[1] + 0.93 * reach * sin(a + 0.3 * bend)],
            ],
            k.gold,
          );
      }
    }
  };
  wing(false);
  for (let i = 0; i < 6; i++) plume(i, 6);
  // Legs folded back.
  for (const y of [-0.12, -0.16])
    p.limb(
      [
        [0, -0.1],
        [-0.13, y - 0.06],
        [-0.26, y - 0.05],
      ],
      [0.03, 0.016, 0.004],
      k.gold,
      k.line,
      1,
    );
  const body = [
    [-0.36, 0],
    [-0.14, 0.12],
    [0.12, 0.13],
    [0.27, 0.24],
    [0.33, 0.43],
    [0.42, 0.53],
    [0.55, 0.52],
    [0.58, 0.42],
    [0.5, 0.33],
    [0.45, 0.17],
    [0.34, -0.03],
    [0.1, -0.15],
    [-0.16, -0.12],
  ];
  p.shape(body, k.silk);
  p.within(body, () => {
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 6; j++) {
        const x = -0.3 + 0.085 * i + 0.042 * (j % 2),
          y = -0.14 + 0.075 * j;
        p.thread(
          [
            [x + 0.035, y + 0.035],
            [x, y],
            [x + 0.035, y - 0.035],
          ],
          j < 2 ? k.b : k.a,
          1.2,
        );
      }
  });
  wing(true);
  // Beak, eye, wattle and a crest of three.
  p.shape(
    [
      [0.55, 0.5],
      [0.7, 0.45],
      [0.67, 0.4],
      [0.56, 0.42],
    ],
    k.gold,
  );
  p.dot(0.48, 0.465, 0.026, k.gold, k.line, 1.2);
  p.dot(0.485, 0.465, 0.012, k.line, null);
  p.dot(0.55, 0.37, 0.022, k.b, k.line, 1);
  for (let i = 0; i < 3; i++) {
    const a = 1.55 + 0.4 * i + 0.1 * sin(wind * 2 + i),
      x = 0.42 + 0.3 * cos(a),
      y = 0.52 + 0.3 * sin(a);
    p.thread(
      [
        [0.43, 0.52],
        [0.42 + 0.17 * cos(a - 0.15), 0.52 + 0.17 * sin(a - 0.15)],
        [x, y],
      ],
      k.gold,
      1.8,
    );
    p.dot(x, y, 0.035, k.b, k.line, 1.1);
  }
}
