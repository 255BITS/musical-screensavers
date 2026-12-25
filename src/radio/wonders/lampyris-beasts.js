import { clamp, mix, smooth, TAU } from '../../random.js';
import { finish } from '../../gradual.js';

// The animals are modelled once as soft unions of tapered limbs and turned into
// meshes. x points forward, y up, and the left half is the mirror of the right.
//
// [ax, ay, az, bx, by, bz, r at a, r at b, blend, flat]: flat squeezes sideways.
const limb = (a, b, ra, rb, k = 0.06, flat = 1) => [...a, ...b, ra, rb, k, flat];

// Distance to the union. Only parts that can matter near a place are asked:
// near() returns a cheaper field for one block of cells.
const reach = ([ax, ay, az, bx, by, bz, ra, rb, , flat], x, y, z) => {
  const ux = bx - ax,
    uy = by - ay,
    uz = (bz - az) / flat;
  const px = x - ax,
    py = y - ay,
    pz = (z - az) / flat;
  const t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz + 1e-9));
  const a = px - ux * t,
    b = py - uy * t,
    c = pz - uz * t;
  return Math.sqrt(a * a + b * b + c * c) - mix(ra, rb, t);
};
function field(parts) {
  const f = (x, y, z) => {
    let d = 9;
    for (let i = 0; i < parts.length; i++) {
      const k = parts[i][8],
        e = reach(parts[i], x, y, z);
      const h = clamp(0.5 + (0.5 * (d - e)) / k);
      d = mix(d, e, h) - k * h * (1 - h);
    }
    return d;
  };
  f.near = (x, y, z, r) => {
    const far = parts.map((p) => reach(p, x, y, z));
    const least = Math.min(...far);
    return field(parts.filter((p, i) => far[i] < least + 2.6 * r + p[8] + 0.05));
  };
  return f;
}

// Surface nets on the right half, then a mirrored copy.
function* carve({ parts, box, cell }) {
  const f = field(parts);
  const [x0, x1, y0, y1, z1] = box;
  const nx = Math.ceil((x1 - x0) / cell / 4) * 4 + 1,
    ny = Math.ceil((y1 - y0) / cell / 4) * 4 + 1,
    nz = Math.ceil((z1 + 2 * cell) / cell / 4) * 4 + 1;
  const z0 = -2 * cell;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz).fill(1);
  const blocks = new Map(),
    block = (i, j, k) => (i >> 2) + 64 * ((j >> 2) + 64 * (k >> 2));
  // Look at blocks of 4 cells first; most of the box is air.
  for (let k = 0; k < nz - 1; k += 4)
    for (let j = 0; j < ny - 1; j += 4) {
      yield;
      for (let i = 0; i < nx - 1; i += 4) {
        const mid = f(x0 + (i + 2) * cell, y0 + (j + 2) * cell, Math.abs(z0 + (k + 2) * cell));
        if (Math.abs(mid) > 4.6 * cell) {
          if (mid < 0)
            for (let c = 0; c < 125; c++)
              val[at(i + (c % 5), j + (Math.floor(c / 5) % 5), k + Math.floor(c / 25))] = -1;
          continue;
        }
        const own = f.near(
          x0 + (i + 2) * cell,
          y0 + (j + 2) * cell,
          Math.abs(z0 + (k + 2) * cell),
          3.5 * cell,
        );
        blocks.set(block(i, j, k), own);
        for (let c = 0; c < 125; c++) {
          const p = i + (c % 5),
            q = j + (Math.floor(c / 5) % 5),
            r = k + Math.floor(c / 25);
          val[at(p, q, r)] = own(x0 + p * cell, y0 + q * cell, Math.abs(z0 + r * cell));
        }
      }
    }
  const position = [],
    index = [],
    normal = [],
    e = cell * 0.6,
    seat = new Int32Array(nx * ny * nz).fill(-1);
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) {
    yield;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = at(i, j, k);
        let inside = 0;
        for (let c = 0; c < 8; c++) if (val[o + corner[c]] < 0) inside |= 1 << c;
        if (inside === 0 || inside === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (const [a, b] of edges) {
          if (((inside >> a) & 1) === ((inside >> b) & 1)) continue;
          const p = val[o + corner[a]],
            q = val[o + corner[b]],
            t = p / (p - q);
          x += (a & 1) + t * ((b & 1) - (a & 1));
          y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
          z += (a >> 2) + t * ((b >> 2) - (a >> 2));
          n++;
        }
        seat[o] = position.length / 3;
        x = x0 + (i + x / n) * cell;
        y = y0 + (j + y / n) * cell;
        z = z0 + (k + z / n) * cell;
        position.push(x, y, z);
        const own = blocks.get(block(i, j, k)) ?? f;
        const g = (a, b, c) => own(x + a, y + b, Math.abs(z + c)) - own(x - a, y - b, Math.abs(z - c));
        const slope = [g(e, 0, 0), g(0, e, 0), g(0, 0, e)],
          l = 1 / (Math.hypot(...slope) || 1);
        normal.push(...slope.map((v) => v * l));
      }
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  };
  const X = 1,
    Y = nx,
    Z = nx * ny;
  yield;
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = at(i, j, k),
          s = val[o] < 0;
        if (s !== val[o + X] < 0) quad(seat[o - Y - Z], seat[o - Z], seat[o - Y], seat[o], !s);
        if (s !== val[o + Y] < 0) quad(seat[o - X - Z], seat[o - X], seat[o - Z], seat[o], !s);
        if (k > 1 && s !== val[o + Z] < 0) quad(seat[o - X - Y], seat[o - Y], seat[o - X], seat[o], !s);
      }
  yield;
  // Put the seam on the middle plane, drop what lies over it, and mirror.
  const count = position.length / 3;
  const kept = [];
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    if (tri.every((v) => position[3 * v + 2] < 1e-6)) continue;
    kept.push(...tri);
  }
  for (let i = 0; i < count; i++) if (position[3 * i + 2] < 0) position[3 * i + 2] = 0;
  const all = [...kept];
  for (let i = 0; i < kept.length; i += 3)
    all.push(kept[i] + count, kept[i + 2] + count, kept[i + 1] + count);
  for (let i = 0; i < 3 * count; i += 3) {
    position.push(position[i], position[i + 1], -position[i + 2]);
    normal.push(normal[i], normal[i + 1], -normal[i + 2]);
  }
  return { position, normal, index: all };
}

const along = (points) => (t) => {
  const i = Math.min(points.length - 2, Math.floor(t)),
    f = t - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[clamp(i + k, 0, points.length - 1)]);
  return [0, 1, 2].map(
    (k) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * f +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3),
  );
};
export function bend(points, steps) {
  const curve = along(points),
    n = (points.length - 1) * steps;
  return Array.from({ length: n + 1 }, (_, i) => curve(i / steps));
}
// A bent tube along a smooth curve, for antlers, beaks and whiskers.
function tube(mesh, points, r0, r1, sides = 6) {
  const steps = (points.length - 1) * 5,
    first = mesh.position.length / 3,
    curve = along(points);
  for (let s = 0; s <= steps; s++) {
    const t = (s / steps) * (points.length - 1);
    const p = curve(t),
      a = curve(Math.max(0, t - 0.05)),
      b = curve(Math.min(points.length - 1, t + 0.05));
    const w = b.map((v, k) => v - a[k]),
      l = 1 / Math.hypot(...w);
    const [x, y, z] = w.map((v) => v * l);
    // Any two directions across the curve will do.
    const h = 1 / (Math.hypot(y, x) || 1),
      n = [y * h, -x * h, 0],
      m = [-z * n[1], z * n[0], x * n[1] - y * n[0]];
    const r = mix(r0, r1, (s / steps) ** 0.8);
    for (let i = 0; i < sides; i++) {
      const c = Math.cos((TAU * i) / sides),
        q = Math.sin((TAU * i) / sides);
      const d = n.map((v, k) => c * v + q * m[k]);
      mesh.position.push(...p.map((v, k) => v + r * d[k]));
      mesh.normal.push(...d);
    }
  }
  for (let s = 0; s < steps; s++)
    for (let i = 0; i < sides; i++) {
      const a = first + s * sides + i,
        b = first + s * sides + ((i + 1) % sides);
      mesh.index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  return [first, mesh.position.length / 3];
}
const both = (mesh, points, r0, r1, sides) => {
  const a = tube(mesh, points, r0, r1, sides);
  const b = tube(
    mesh,
    points.map(([x, y, z]) => [x, y, -z]),
    r0,
    r1,
    sides,
  );
  return [a[0], b[1]];
};

// Every quadruped shares a rig: a neck in three joints, and four legs with a
// shoulder and a knee. The shader bends them (rigGLSL).
const deer = {
  box: [-1.06, 1.3, -0.02, 2.14, 0.32],
  cell: 0.026,
  parts: [
    // Trunk: deep chest, tucked belly, round quarters.
    limb([0.3, 1.02, 0], [-0.12, 1.02, 0], 0.27, 0.245, 0.1, 0.74),
    limb([-0.12, 1.02, 0], [-0.52, 1.08, 0], 0.245, 0.235, 0.1, 0.78),
    limb([0.22, 1.24, 0], [-0.1, 1.2, 0], 0.09, 0.09, 0.14, 0.8),
    limb([0.42, 0.98, 0], [0.5, 1.1, 0], 0.17, 0.14, 0.1, 0.8),
    limb([-0.62, 1.12, 0.05], [-0.72, 1.0, 0.07], 0.17, 0.13, 0.1),
    // Neck, thick with mane below.
    limb([0.42, 1.14, 0], [0.8, 1.68, 0], 0.17, 0.098, 0.09, 0.78),
    limb([0.52, 1.1, 0], [0.8, 1.56, 0], 0.13, 0.085, 0.1, 0.72),
    // Head.
    limb([0.84, 1.77, 0], [0.98, 1.74, 0], 0.092, 0.08, 0.05, 0.82),
    limb([0.98, 1.74, 0], [1.2, 1.615, 0], 0.07, 0.044, 0.05, 0.84),
    limb([0.9, 1.68, 0], [1.14, 1.585, 0], 0.056, 0.032, 0.05, 0.8),
    limb([1.2, 1.612, 0], [1.225, 1.598, 0], 0.042, 0.036, 0.02),
    // Ears.
    limb([0.8, 1.84, 0.07], [0.74, 1.9, 0.17], 0.02, 0.045, 0.02, 0.8),
    limb([0.74, 1.9, 0.17], [0.7, 1.95, 0.25], 0.045, 0.012, 0.02, 0.8),
    // Front leg.
    limb([0.34, 1.02, 0.12], [0.3, 0.76, 0.13], 0.13, 0.075, 0.08, 0.8),
    limb([0.3, 0.76, 0.13], [0.335, 0.43, 0.115], 0.07, 0.044, 0.04),
    limb([0.335, 0.43, 0.115], [0.325, 0.12, 0.11], 0.036, 0.028, 0.025),
    limb([0.325, 0.12, 0.11], [0.36, 0.03, 0.11], 0.034, 0.036, 0.02),
    // Hind leg.
    limb([-0.56, 1.02, 0.1], [-0.46, 0.76, 0.14], 0.19, 0.115, 0.09, 0.75),
    limb([-0.46, 0.76, 0.14], [-0.71, 0.5, 0.12], 0.095, 0.045, 0.05),
    limb([-0.71, 0.5, 0.12], [-0.66, 0.13, 0.115], 0.041, 0.029, 0.025),
    limb([-0.66, 0.13, 0.115], [-0.62, 0.03, 0.115], 0.034, 0.037, 0.02),
    limb([-0.82, 1.14, 0], [-0.88, 1.0, 0], 0.045, 0.026, 0.03),
  ],
  neck: [0.46, 1.16, 0.64, 1.42, 0.83, 1.71],
  legs: [0.32, -0.55, 0.9, 0.43, 0.5],
  eye: [0.985, 1.765, 0.076, 0.024],
};
const fur = (rgb, belly, throat, legs) => (x, y, z, ny, s, wl, rig) => {
  const { legs: g } = rig;
  let c = rgb.slice();
  const low = smooth(0.15, -0.75, ny) * (1 - wl);
  c = c.map((v, i) => mix(v, belly[i], 0.85 * low));
  c = c.map((v, i) => mix(v, legs[i], smooth(0.1, 0.9, wl) * smooth(g[2], g[3] * 0.7, y)));
  c = c.map((v, i) => mix(v, throat[i], smooth(0.35, 0.8, s) * smooth(0.1, -0.6, ny)));
  return c;
};

const models = {
  stag: {
    ...deer,
    paint: fur([0.5, 0.25, 0.11], [0.62, 0.46, 0.3], [0.66, 0.5, 0.36], [0.2, 0.11, 0.06]),
    mark(x, y, z, c, s) {
      // A dark nose, and the pale patch around the tail.
      const nose = smooth(1.2, 1.235, x) * smooth(0.6, 0.9, s);
      const seat = smooth(-0.76, -0.83, x) * smooth(0.8, 0.95, y);
      c = c.map((v, i) => mix(v, [0.02, 0.018, 0.02][i], nose));
      return c.map((v, i) => mix(v, [0.85, 0.72, 0.52][i], seat));
    },
    extra(mesh) {
      const horn = [];
      horn.push(
        both(
          mesh,
          [
            [0.83, 1.85, 0.05],
            [0.74, 1.98, 0.13],
            [0.62, 2.18, 0.27],
            [0.58, 2.42, 0.37],
            [0.66, 2.64, 0.39],
            [0.79, 2.83, 0.33],
          ],
          0.031,
          0.008,
        ),
      );
      for (const [a, b, c, r] of [
        [[0.78, 1.93, 0.1], [0.94, 1.97, 0.15], [1.08, 2.14, 0.16], 0.021],
        [[0.7, 2.03, 0.17], [0.86, 2.1, 0.25], [0.99, 2.29, 0.27], 0.019],
        [[0.585, 2.32, 0.34], [0.74, 2.4, 0.42], [0.88, 2.58, 0.43], 0.018],
        [[0.61, 2.52, 0.385], [0.56, 2.68, 0.45], [0.58, 2.86, 0.47], 0.016],
        [[0.69, 2.69, 0.38], [0.66, 2.82, 0.36], [0.69, 2.96, 0.33], 0.013],
      ])
        horn.push(both(mesh, [a, b, c], r, 0.005, 5));
      return horn;
    },
  },
  fox: {
    box: [-1.2, 0.72, -0.02, 0.94, 0.2],
    cell: 0.017,
    parts: [
      limb([0.2, 0.42, 0], [-0.32, 0.42, 0], 0.125, 0.112, 0.06, 0.82),
      limb([0.24, 0.38, 0], [0.3, 0.46, 0], 0.1, 0.09, 0.05, 0.85),
      limb([0.26, 0.47, 0], [0.42, 0.66, 0], 0.095, 0.075, 0.05, 0.85),
      // Head: broad cheeks and a narrow muzzle.
      limb([0.44, 0.69, 0], [0.49, 0.685, 0], 0.085, 0.075, 0.03, 1.06),
      limb([0.5, 0.68, 0], [0.655, 0.635, 0], 0.052, 0.02, 0.035, 0.85),
      limb([0.655, 0.637, 0], [0.668, 0.634, 0], 0.018, 0.016, 0.006),
      limb([0.43, 0.73, 0.05], [0.415, 0.875, 0.078], 0.04, 0.004, 0.018, 0.7),
      limb([0.24, 0.36, 0.06], [0.23, 0.2, 0.06], 0.058, 0.03, 0.03),
      limb([0.23, 0.2, 0.06], [0.235, 0.03, 0.058], 0.024, 0.02, 0.015),
      limb([0.235, 0.022, 0.058], [0.265, 0.018, 0.058], 0.022, 0.018, 0.01),
      limb([-0.32, 0.38, 0.05], [-0.29, 0.25, 0.07], 0.09, 0.05, 0.04, 0.85),
      limb([-0.29, 0.25, 0.07], [-0.375, 0.15, 0.062], 0.036, 0.022, 0.02),
      limb([-0.375, 0.15, 0.062], [-0.35, 0.03, 0.06], 0.021, 0.02, 0.012),
      limb([-0.35, 0.022, 0.06], [-0.32, 0.018, 0.06], 0.022, 0.018, 0.01),
      // The brush.
      limb([-0.42, 0.44, 0], [-0.62, 0.36, 0], 0.035, 0.07, 0.04),
      limb([-0.62, 0.36, 0], [-0.88, 0.25, 0], 0.075, 0.095, 0.06),
      limb([-0.88, 0.25, 0], [-1.12, 0.21, 0], 0.09, 0.015, 0.05),
    ],
    neck: [0.24, 0.44, 0.34, 0.56, 0.44, 0.67],
    legs: [0.235, -0.33, 0.34, 0.2, 0.17],
    eye: [0.527, 0.708, 0.047, 0.016],
    paint: fur([0.85, 0.27, 0.045], [0.85, 0.72, 0.58], [0.95, 0.88, 0.78], [0.05, 0.028, 0.022]),
    mark(x, y, z, c, s) {
      const tip = smooth(-0.93, -1.0, x);
      c = c.map((v, i) => mix(v, [0.95, 0.9, 0.82][i], tip));
      const cheek = smooth(0.7, 0.655, y) * smooth(0.47, 0.52, x) * smooth(0.5, 1, s);
      c = c.map((v, i) => mix(v, [0.95, 0.9, 0.8][i], cheek));
      const dark = Math.max(smooth(0.652, 0.662, x), smooth(0.8, 0.86, y));
      return c.map((v, i) => mix(v, [0.02, 0.016, 0.016][i], dark));
    },
  },
  hare: {
    box: [-0.36, 0.42, -0.02, 0.96, 0.2],
    cell: 0.0145,
    parts: [
      limb([-0.1, 0.17, 0], [0.09, 0.32, 0], 0.155, 0.105, 0.05, 0.9),
      limb([-0.12, 0.15, 0.07], [-0.02, 0.1, 0.1], 0.105, 0.06, 0.03, 0.8),
      limb([-0.12, 0.03, 0.09], [0.08, 0.025, 0.1], 0.032, 0.028, 0.02),
      limb([0.09, 0.32, 0], [0.15, 0.47, 0], 0.09, 0.066, 0.04, 0.9),
      limb([0.16, 0.51, 0], [0.24, 0.49, 0], 0.07, 0.047, 0.03, 0.85),
      limb([0.24, 0.487, 0], [0.275, 0.475, 0], 0.044, 0.028, 0.02, 0.85),
      limb([0.13, 0.55, 0.03], [0.09, 0.72, 0.055], 0.024, 0.036, 0.015, 0.6),
      limb([0.09, 0.72, 0.055], [0.05, 0.9, 0.065], 0.036, 0.006, 0.015, 0.6),
      limb([0.12, 0.27, 0.06], [0.15, 0.13, 0.055], 0.045, 0.024, 0.03),
      limb([0.15, 0.13, 0.055], [0.165, 0.02, 0.055], 0.022, 0.02, 0.01),
      limb([-0.25, 0.14, 0], [-0.28, 0.16, 0], 0.045, 0.035, 0.02),
    ],
    neck: [0.08, 0.32, 0.12, 0.4, 0.16, 0.5],
    legs: [0.14, -9, 0.2, 0.08, 0.08],
    eye: [0.205, 0.525, 0.05, 0.016],
    paint: fur([0.46, 0.3, 0.17], [0.8, 0.72, 0.6], [0.72, 0.6, 0.46], [0.5, 0.36, 0.22]),
    mark(x, y, z, c) {
      const tip = smooth(0.82, 0.87, y);
      c = c.map((v, i) => mix(v, [0.05, 0.035, 0.03][i], tip));
      return c.map((v, i) => mix(v, [0.95, 0.93, 0.88][i], smooth(-0.24, -0.29, x)));
    },
  },
  // It sits upright and faces the viewer: here the front is x.
  owl: {
    box: [-0.36, 0.3, -0.42, 0.92, 0.32],
    cell: 0.0165,
    parts: [
      limb([0, 0.12, 0], [0.01, 0.34, 0], 0.17, 0.165, 0.06, 1.05),
      limb([-0.05, -0.06, 0], [-0.1, -0.34, 0], 0.09, 0.045, 0.06, 1.1),
      limb([-0.02, 0.36, 0.13], [-0.08, -0.08, 0.14], 0.085, 0.035, 0.03, 0.8),
      limb([0.01, 0.52, 0], [0.02, 0.56, 0], 0.15, 0.145, 0.05, 1.14),
      // The two discs of the face and the brow between them.
      limb([0.115, 0.545, 0.068], [0.125, 0.54, 0.07], 0.068, 0.066, 0.018),
      // Heavy ridges over the eyes, that run out into the horns.
      limb([0.185, 0.585, 0.022], [0.12, 0.665, 0.115], 0.02, 0.03, 0.022),
      limb([0.09, 0.665, 0.1], [-0.02, 0.87, 0.18], 0.045, 0.004, 0.03, 0.8),
      limb([0.16, 0.525, 0], [0.19, 0.475, 0], 0.022, 0.006, 0.012),
      limb([0.08, -0.03, 0.06], [0.12, -0.06, 0.06], 0.04, 0.03, 0.02),
    ],
    neck: [0, 0.38, 0, 0.42, 0.01, 0.46],
    legs: [9, -9, -9, -9, -9],
    eye: [0.186, 0.55, 0.071, 0.021],
    paint(x, y, z, ny, s) {
      // Only what shows between the feathers.
      const bars = 0.4 + 0.2 * Math.sin(70 * y) * Math.sin(90 * z + 20 * y);
      const front = smooth(0.02, 0.12, x) * (1 - s);
      const back = [0.3, 0.2, 0.12].map((v) => v * (0.65 + 0.6 * bars));
      const breast = [0.78, 0.62, 0.42].map((v) => v * (0.55 + 0.5 * bars));
      return back.map((v, i) => mix(v, breast[i], front));
    },
    mark(x, y, z, c, s) {
      if (s < 0.9 || x < 0.08) return c;
      const r = Math.hypot(y - 0.55, Math.abs(z) - 0.071);
      const rays = 0.85 + 0.15 * Math.cos(9 * Math.atan2(y - 0.55, Math.abs(z) - 0.071));
      const disc = [0.82, 0.68, 0.48].map((v) => v * rays * smooth(0, 0.075, r));
      const rim = smooth(0.082, 0.096, r);
      const beak = smooth(0.17, 0.18, x) * smooth(0.03, 0.015, Math.abs(z)) * smooth(0.575, 0.56, y);
      const brow = smooth(0.585, 0.62, y);
      return c.map((v, i) => mix(mix(mix(0.6 * disc[i], v * 0.6, rim), v * 0.35, brow), [0.05, 0.04, 0.03][i], beak));
    },
  },
  heron: {
    box: [-0.62, 0.62, -0.02, 1.56, 0.2],
    cell: 0.0185,
    parts: [
      limb([0.14, 0.86, 0], [-0.24, 0.74, 0], 0.135, 0.1, 0.06, 0.85),
      limb([-0.24, 0.74, 0], [-0.56, 0.6, 0], 0.085, 0.02, 0.05, 0.8),
      // The neck is folded like an S.
      limb([0.2, 0.92, 0], [0.31, 1.03, 0], 0.08, 0.052, 0.04),
      limb([0.31, 1.03, 0], [0.25, 1.17, 0], 0.048, 0.04, 0.03),
      limb([0.25, 1.17, 0], [0.18, 1.29, 0], 0.04, 0.036, 0.03),
      limb([0.18, 1.29, 0], [0.24, 1.42, 0], 0.036, 0.036, 0.03),
      limb([0.25, 1.45, 0], [0.34, 1.45, 0], 0.048, 0.034, 0.02, 0.8),
      limb([0.34, 1.45, 0], [0.6, 1.41, 0], 0.026, 0.004, 0.015, 0.8),
      limb([0.02, 0.76, 0.045], [0, 0.6, 0.045], 0.05, 0.022, 0.03),
      limb([0, 0.6, 0.045], [-0.03, 0.4, 0.045], 0.0165, 0.02, 0.01),
      limb([-0.03, 0.4, 0.045], [0.01, -0.02, 0.045], 0.0165, 0.014, 0.01),
    ],
    neck: [0.24, 1, 0.22, 1.2, 0.24, 1.42],
    legs: [9, -9, -9, -9, -9],
    eye: [0.32, 1.462, 0.028, 0.012],
    extra(mesh) {
      both(
        mesh,
        [
          [0.24, 1.485, 0.01],
          [0.1, 1.47, 0.015],
          [-0.04, 1.4, 0.02],
        ],
        0.008,
        0.002,
        4,
      );
    },
    paint: (x, y, z, ny) => [0.36, 0.45, 0.58].map((v) => v * (0.85 + 0.25 * ny)),
    mark(x, y, z, c, s) {
      const pale = smooth(0.2, 0.5, s);
      c = c.map((v, i) => mix(v, [0.85, 0.88, 0.94][i], pale));
      const cap = smooth(1.462, 1.478, y) * smooth(0.36, 0.3, x);
      c = c.map((v, i) => mix(v, [0.03, 0.035, 0.05][i], cap));
      const bill = smooth(0.35, 0.38, x) * smooth(1.2, 1.35, y);
      c = c.map((v, i) => mix(v, [0.9, 0.56, 0.14][i], bill));
      const leg = smooth(0.62, 0.56, y) * smooth(-0.2, -0.1, x);
      return c.map((v, i) => mix(v, [0.36, 0.25, 0.12][i], leg));
    },
  },
};

// Which joints move a place on the animal, and how much.
export const joints = (kind, x, y, z) => bones(models[kind], x, y, z);
function bones(rig, x, y, z) {
  const [ax, ay, , , cx, cy] = rig.neck;
  const nx = cx - ax,
    ny = cy - ay,
    nn = nx * nx + ny * ny;
  const [front, back, hip, kneeF, kneeB] = rig.legs;
  let s = clamp(((x - ax) * nx + (y - ay) * ny) / nn);
  if (x < ax - 0.45 * Math.sqrt(nn) && y < cy) s = 0;
  const fore = Math.abs(x - front) < Math.abs(x - back);
  const knee = fore ? kneeF : kneeB;
  return [
    s,
    (fore ? 0 : 2) + (z < 0 ? 1 : 0),
    s > 0 || hip < 0 ? 0 : smooth(hip, hip * 0.72, y),
    smooth(knee + 0.05, knee - 0.05, y),
  ];
}
const finished = {};
// Positions, normals, bones and color of one animal. Kept between visits.
export const beast = (name) => finished[name] ?? finish(raise(name));
export function* raise(name) {
  if (finished[name]) return finished[name];
  if (name === 'doe') return (finished.doe = hind(yield* raise('stag')));
  const rig = models[name];
  const mesh = yield* carve(rig);
  const soft = mesh.position.length / 3;
  const antlers = mesh.index.length;
  const horns = rig.extra?.(mesh) ?? [];
  const n = mesh.position.length / 3;
  const bone = new Float32Array(4 * n),
    tint = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    if (i % 500 === 0) yield;
    const [x, y, z] = [0, 1, 2].map((k) => mesh.position[3 * i + k]);
    const joint = bones(rig, x, y, z);
    if (i >= soft) joint.splice(0, 3, 1, 0, 0);
    bone.set(joint, 4 * i);
    const [s, , wl] = joint;
    let c = rig.paint(x, y, z, mesh.normal[3 * i + 1], s, wl, rig);
    c = rig.mark(x, y, z, c, s);
    tint.set([...c, i < soft ? 0 : 1], 4 * i);
  }
  for (const [from, to] of horns)
    for (let i = from; i < to; i++) {
      const up = smooth(1.9, 2.8, mesh.position[3 * i + 1]);
      tint.set([mix(0.22, 0.85, up), mix(0.14, 0.7, up), mix(0.08, 0.5, up), 1], 4 * i);
    }
  return (finished[name] = {
    position: Float32Array.from(mesh.position),
    normal: Float32Array.from(mesh.normal),
    index: Uint16Array.from(mesh.index),
    bone,
    tint,
    neck: rig.neck,
    legs: rig.legs,
    eye: rig.eye,
    antlers,
  });
}
// A hind is the same animal without the antlers, paler, with a slender neck.
function hind(stag) {
  const position = stag.position.slice(),
    tint = stag.tint.slice();
  const [ax, ay, , , cx, cy] = stag.neck;
  for (let i = 0; i < position.length / 3; i++) {
    const s = stag.bone[4 * i];
    const slim = 0.24 * smooth(0, 0.35, s) * smooth(1, 0.6, s);
    position[3 * i] = mix(position[3 * i], mix(ax, cx, s) + 0.02, slim);
    position[3 * i + 1] = mix(position[3 * i + 1], mix(ay, cy, s), slim);
    position[3 * i + 2] *= 1 - slim;
    for (let k = 0; k < 3; k++) tint[4 * i + k] = mix(tint[4 * i + k] * 1.12, [0.5, 0.38, 0.26][k], 0.18);
  }
  return { ...stag, position, tint, index: stag.index.slice(0, stag.antlers) };
}
// The lines a hand would draw for a stag in light: back, belly, throat, face,
// two for each leg, and the antlers. Each point is x, y, z and its bones.
const outline = [
  '-.9 .98 0,-.86 1.14 0,-.72 1.27 0,-.45 1.3 0,-.1 1.27 0,.2 1.33 0,.42 1.36 0,.6 1.55 0,.74 1.74 0,.84 1.86 0',
  '.3 .74 0,.1 .76 0,-.15 .8 0,-.4 .88 0,-.5 .92 0',
  '.92 1.62 0,.8 1.5 0,.7 1.3 0,.62 1.08 0,.52 .9 0,.36 .76 0',
  '.84 1.86 0,.98 1.82 0,1.1 1.74 0,1.24 1.65 0,1.25 1.58 0,1.1 1.55 0,.92 1.62 0',
  '.42 .86 .12,.37 .7 .13,.375 .45 .115,.355 .26 .11,.35 .12 .11,.4 .02 .11',
  '.2 .88 .13,.24 .7 .13,.29 .44 .115,.295 .26 .11,.29 .12 .11,.3 .02 .11',
  '-.34 .95 .12,-.36 .74 .14,-.52 .58 .13,-.67 .48 .12,-.63 .3 .115,-.63 .12 .115,-.57 .02 .115',
  '-.82 1.02 .1,-.68 .76 .14,-.76 .56 .12,-.755 .48 .12,-.7 .3 .115,-.69 .12 .115,-.68 .02 .115',
  '.8 1.84 .07,.72 1.93 .17,.7 1.95 .25,.78 1.87 .17,.83 1.8 .08',
  '.83 1.85 .05,.74 1.98 .13,.62 2.18 .27,.58 2.42 .37,.66 2.64 .39,.79 2.83 .33',
  '.78 1.93 .1,.94 1.97 .15,1.08 2.14 .16',
  '.7 2.03 .17,.86 2.1 .25,.99 2.29 .27',
  '.585 2.32 .34,.74 2.4 .42,.88 2.58 .43',
  '.61 2.52 .385,.56 2.68 .45,.58 2.86 .47',
  '.69 2.69 .38,.66 2.82 .36,.69 2.96 .33',
];
export function handwriting() {
  const lines = [];
  outline.forEach((text, k) => {
    const points = text.split(',').map((p) => p.split(' ').map(Number));
    for (const side of k < 4 ? [1] : [1, -1])
      lines.push(
        bend(points, 7).map(([x, y, z]) => {
          const joint = bones(models.stag, x, y, side * z);
          if (y > 1.84 && z) joint.splice(0, 3, 1, 0, 0);
          return [x, y, side * z, ...joint];
        }),
      );
  });
  return lines;
}
export const kinds = [...Object.keys(models), 'doe'];

// Bend an animal. nod = pitch of the three joints of the neck and the turn of
// the head. gait = swing of each leg; the knee folds as the leg comes forward.
export const rigGLSL = /* glsl */ `
uniform vec3 neckA,neckB;
uniform vec4 legsAt,nod,gait,fold,place;
uniform float rear,bank;
void swing2(inout vec2 p,inout vec2 n,vec2 c,float a){
  float s=sin(a),k=cos(a);
  mat2 m=mat2(k,s,-s,k);
  p=c+m*(p-c);n=m*n;
}
void pose(inout vec3 p,inout vec3 n,vec4 bone){
  int leg=int(bone.y+.5);
  float hip=leg<2?legsAt.x:legsAt.y,knee=leg<2?legsAt.w:legsAt.w*1.12;
  if(bone.z>0.){
    vec2 a=p.xy,b=n.xy;
    swing2(a,b,vec2(hip,knee),(leg<2?-1.:1.)*fold[leg]*bone.w);
    swing2(a,b,vec2(hip,legsAt.z),gait[leg]*bone.z);
    p.xy=a;n.xy=b;
  }
  float s=bone.x;
  if(s>0.){
    vec2 a=p.xy,b=n.xy;
    float w=smoothstep(.75,1.,s);
    swing2(a,b,vec2(neckB.y,neckB.z),nod.z*w);
    vec2 c=p.xz-vec2(neckB.y,0.),d=vec2(b.x,n.z);
    c.x=a.x-neckB.y;
    float q=nod.w*smoothstep(.45,1.,s);
    c=turn(-q)*c;d=turn(-q)*d;
    a.x=neckB.y+c.x;p.z=c.y;b.x=d.x;n.z=d.y;
    swing2(a,b,vec2(neckA.z,neckB.x),nod.y*smoothstep(.2,.75,s));
    swing2(a,b,neckA.xy,nod.x*smoothstep(0.,.35,s));
    p.xy=a;n.xy=b;
  }
}
// To its place in the valley: x, z, heading, size. rear lifts the forehand, bank
// leans the whole of it over its feet.
vec3 stand(vec3 p,float ground){
  p.xy=vec2(-.1,.95)+turn(rear)*(p.xy-vec2(-.1,.95));
  p.yz=turn(bank)*p.yz;
  p*=place.w;
  p.xz=turn(place.z)*p.xz;
  return p+vec3(place.x,ground,place.y);
}
`;
