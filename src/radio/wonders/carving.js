import { TAU, clamp, mix, smooth } from '../../random.js';

// The figures of a zoetrope. As on a real one, every figure stands still,
// frozen in its own phase of the movement.
const { sin, cos, PI, hypot, exp, abs, sqrt, pow } = Math;

// Carve one smooth body out of tapered rods [from, to, radius, radius, tint].
// The rods melt into each other like wax, which a stack of tubes never does.
const blend = 46;
export function* carve(rods, cell) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  const bars = rods.map(([a, b, r, s, tint = 0]) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], a[k] - r, b[k] - s);
      hi[k] = Math.max(hi[k], a[k] + r, b[k] + s);
    }
    return { a, b, d, r, s, tint, ll: d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9 };
  });
  for (let k = 0; k < 3; k++) {
    lo[k] -= 1.7 * cell;
    hi[k] += 1.7 * cell;
  }
  const size = lo.map((x, k) => Math.ceil((hi[k] - x) / cell) + 1);
  const [nx, ny, nz] = size;
  const field = new Float32Array(nx * ny * nz);
  // As far as a rod still counts: less would leave splinters where many meet.
  const far = Math.max(2.1 * cell, 0.08);
  for (const { a, b, d, r, s, ll } of bars) {
    yield;
    const from = [],
      to = [];
    for (let k = 0; k < 3; k++) {
      from[k] = Math.max(0, Math.floor((Math.min(a[k] - r, b[k] - s) - far - lo[k]) / cell));
      to[k] = Math.min(size[k] - 1, Math.ceil((Math.max(a[k] + r, b[k] + s) + far - lo[k]) / cell));
    }
    for (let k = from[2]; k <= to[2]; k++)
      for (let j = from[1]; j <= to[1]; j++)
        for (let i = from[0]; i <= to[0]; i++) {
          const x = lo[0] + i * cell - a[0],
            y = lo[1] + j * cell - a[1],
            z = lo[2] + k * cell - a[2];
          const t = clamp((x * d[0] + y * d[1] + z * d[2]) / ll);
          const u = x - t * d[0],
            v = y - t * d[1],
            w = z - t * d[2];
          const e = sqrt(u * u + v * v + w * w) - r - (s - r) * t;
          if (e < far) field[i + nx * (j + ny * k)] += exp(-blend * e);
        }
  }
  // Distance, slope and tint at a point.
  const near = [0, 0, 0, 0, 0];
  const probe = (x, y, z) => {
    let sum = 1e-20,
      gx = 0,
      gy = 0,
      gz = 0,
      paint = 0;
    for (const { a, d, r, s, tint, ll } of bars) {
      const px = x - a[0],
        py = y - a[1],
        pz = z - a[2];
      const t = clamp((px * d[0] + py * d[1] + pz * d[2]) / ll);
      const u = px - t * d[0],
        v = py - t * d[1],
        w = pz - t * d[2];
      const l = sqrt(u * u + v * v + w * w) + 1e-9;
      const e = l - r - (s - r) * t;
      if (e > 0.14) continue;
      const k = exp(-blend * e);
      sum += k;
      gx += (k * u) / l;
      gy += (k * v) / l;
      gz += (k * w) / l;
      paint += k * tint;
    }
    const l = hypot(gx, gy, gz) || 1;
    near[0] = -Math.log(sum) / blend;
    near[1] = gx / l;
    near[2] = gy / l;
    near[3] = gz / l;
    near[4] = paint / sum;
    return near;
  };
  // Surface nets: one point in each cell that the surface crosses.
  const points = [],
    index = [];
  const seat = new Int32Array(field.length).fill(-1);
  const sy = nx,
    sz = nx * ny;
  const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  const edges = [];
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) edges.push([i, i | b]);
  for (let k = 0; k < nz - 1; k++) {
    yield;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const c = i + sy * j + sz * k;
        // The surface is never within a cell of untouched air.
        if (!field[c]) continue;
        let inside = 0;
        for (let q = 0; q < 8; q++) if (field[c + corner[q]] > 1) inside |= 1 << q;
        if (!inside || inside === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (const [p, q] of edges) {
          if (!(((inside >> p) ^ (inside >> q)) & 1)) continue;
          const a = -Math.log(field[c + corner[p]] + 1e-4),
            b = -Math.log(field[c + corner[q]] + 1e-4);
          const t = a / (a - b);
          x += mix(p & 1, q & 1, t);
          y += mix((p >> 1) & 1, (q >> 1) & 1, t);
          z += mix(p >> 2, q >> 2, t);
          n++;
        }
        x = lo[0] + (i + x / n) * cell;
        y = lo[1] + (j + y / n) * cell;
        z = lo[2] + (k + z / n) * cell;
        let v = probe(x, y, z);
        const back = clamp(v[0], -cell, cell);
        x -= back * v[1];
        y -= back * v[2];
        z -= back * v[3];
        v = probe(x, y, z);
        const [, a, b, d, tint] = v;
        const open = clamp(0.25 + (0.75 * probe(x + 0.07 * a, y + 0.07 * b, z + 0.07 * d)[0]) / 0.07);
        seat[c] = points.length;
        points.push([x, y, z, a, b, d, open, tint]);
      }
  }
  yield;
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const c = i + sy * j + sz * k,
          here = field[c] > 1;
        const quad = (step, u, v) => {
          if (here === field[c + step] > 1) return;
          const p = seat[c],
            q = seat[c - u],
            r = seat[c - u - v],
            s = seat[c - v];
          if (p >= 0 && q >= 0 && r >= 0 && s >= 0) index.push(p, q, r, p, r, s);
        };
        if (!field[c]) continue;
        quad(1, sy, sz);
        quad(sy, sz, 1);
        quad(sz, 1, sy);
      }
  return { points, index };
}

// Thigh and shank from a joint to a foot. bend chooses the side of the knee.
function knee([ax, ay], [bx, by], l1, l2, bend) {
  let dx = bx - ax,
    dy = by - ay;
  const d = hypot(dx, dy),
    reach = Math.min(d, 0.992 * (l1 + l2));
  dx /= d;
  dy /= d;
  const along = (reach * reach + l1 * l1 - l2 * l2) / (2 * reach);
  const off = bend * sqrt(Math.max(0, l1 * l1 - along * along));
  return [
    [ax + dx * along - dy * off, ay + dy * along + dx * off],
    [ax + dx * reach, ay + dy * reach],
  ];
}

// A horse at full gallop at phase t of its stride. About one unit long,
// hooves at y = 0, going towards +x. After Muybridge: hind, hind, fore, fore,
// then all four gathered in the air.
export function horse(t, wind = 0) {
  const pitch = 0.13 * cos(TAU * (t - 0.09)),
    bob = 0.035 * cos(TAU * (t - 0.86));
  const cp = cos(pitch),
    sp = sin(pitch);
  const body = (x, y, z = 0) => [cp * x - sp * (y - 0.55), 0.55 + bob + sp * x + cp * (y - 0.55), z];
  const rods = [];
  const add = (a, b, r, s, tint) => rods.push([a, b, r, s, tint]);
  add(body(-0.25, 0.575), body(-0.02, 0.545), 0.122, 0.112);
  add(body(-0.02, 0.545), body(0.19, 0.56), 0.112, 0.122);
  add(body(-0.31, 0.58), body(-0.25, 0.56), 0.1, 0.12);
  add(body(0.24, 0.53), body(0.2, 0.58), 0.092, 0.1);
  // Neck and head reach out as the forehand comes down.
  const nod = 0.05 * cos(TAU * (t - 0.05));
  const poll = [0.49, 0.85 + nod],
    nose = [0.69, 0.7 + 1.5 * nod];
  add(body(0.22, 0.62), body(0.36, 0.74 + 0.4 * nod), 0.1, 0.072);
  add(body(0.36, 0.74 + 0.4 * nod), body(...poll), 0.072, 0.052);
  add(body(...poll), body(0.57, 0.79 + nod), 0.056, 0.053);
  add(body(0.57, 0.79 + nod), body(...nose), 0.046, 0.029);
  for (const side of [-1, 1]) {
    add(body(0.475, 0.9 + nod, 0.027 * side), body(0.468, 0.965 + nod, 0.034 * side), 0.017, 0.006);
  }
  for (let i = 0; i < 5; i++) {
    const q = i / 4,
      flow = 0.026 * sin(TAU * (t - 0.3 * q)) + 0.02 * wind;
    const x = mix(0.46, 0.25, q),
      y = mix(0.905 + nod, 0.71 + 0.3 * nod, q);
    add(body(x, y), body(x - 0.13, y + 0.035 + flow), 0.032, 0.011, 1);
  }
  let last = body(-0.39, 0.64);
  for (let i = 1; i < 6; i++) {
    const q = i / 5;
    const next = body(
      -0.39 - 0.4 * q,
      0.65 - 0.14 * q * q + (0.075 * q + 0.03 * wind) * sin(TAU * (t - 0.42 * q)),
    );
    add(last, next, mix(0.03, 0.043, sin(PI * (q - 0.2))), mix(0.042, 0.009, q * q), 1);
    last = next;
  }
  const legs = [
    [0, -1, 0.02],
    [0, 1, 0.13],
    [1, -1, 0.42],
    [1, 1, 0.54],
  ];
  for (const [fore, side, start] of legs) {
    const z = side * (fore ? 0.062 : 0.07);
    const p = (((t - start) % 1) + 1) % 1;
    const stand = 0.23,
      stride = 0.27;
    const u = (p - stand) / (1 - stand);
    const swing = p >= stand;
    const x = swing
      ? mix(-stride, stride + 0.06, smooth(0.02, 0.94, u)) - 0.06 * smooth(0.86, 1, u)
      : mix(stride, -stride, p / stand);
    const lift = swing ? (fore ? 0.25 : 0.19) * pow(sin(PI * pow(u, 0.8)), 1.15) : 0;
    const [hx, hy] = fore ? body(0.17, 0.47) : body(-0.19, 0.49);
    const foot = [(fore ? 0.2 : -0.22) + x, 0.062 + lift];
    const [k, f] = knee([hx, hy], foot, 0.205, 0.205, fore ? 1 : -1);
    if (fore) add(body(0.2, 0.55, 0.5 * z), [hx, hy, z], 0.085, 0.058);
    else add(body(-0.28, 0.57, 0.6 * z), [hx, hy, z], 0.105, 0.068);
    add([hx, hy, z], [...k, z], fore ? 0.053 : 0.064, 0.031);
    add([...k, z], [...f, z], 0.029, 0.022);
    const fold = swing ? sin(PI * smooth(0, 0.9, u)) : 0;
    const a = mix(-0.95, -2.5, fold) + (swing ? 0 : -0.5 * (p / stand));
    const toe = [f[0] + 0.058 * cos(a), f[1] + 0.058 * sin(a), z];
    add([...f, z], toe, 0.023, 0.03, 0.8);
  }
  return rods;
}

// One wing at phase t. s runs to the tip, c from the front edge to the back.
export function wing(t, side, s, c) {
  const beat = cos(TAU * t),
    late = cos(TAU * (t - 0.17 - 0.08 * s));
  let y = 0,
    z = 0;
  for (let i = 0; i < 4; i++) {
    const q = ((i + 0.5) / 4) * s;
    const a = 0.14 + 0.62 * beat * (1 - q) + 0.98 * late * q;
    y += (sin(a) * s) / 4;
    z += (cos(a) * s) / 4;
  }
  const chord = 0.25 * pow(Math.max(0, 1 - pow(s, 2.7)), 0.55) + 0.035 * (1 - s);
  const feather = 1 + 0.13 * abs(sin(9 * PI * s)) * c * c;
  const x = 0.12 + 0.13 * sin(PI * pow(s, 0.8)) - 0.3 * s * s - c * chord * feather;
  return [x, 0.8 * y - 0.05 * c * chord * late, side * (0.05 + 0.8 * z)];
}
export const bird = [
  [[-0.2, 0.02, 0], [0.02, 0, 0], 0.036, 0.1],
  [[0.02, 0, 0], [0.16, 0.035, 0], 0.1, 0.07],
  [[0.16, 0.035, 0], [0.27, 0.095, 0], 0.06, 0.066],
  [[0.33, 0.09, 0], [0.43, 0.072, 0], 0.026, 0.008, 1],
  [[-0.2, 0.02, 0], [-0.4, 0.06, 0.1], 0.034, 0.016, 1],
  [[-0.2, 0.02, 0], [-0.4, 0.06, -0.1], 0.034, 0.016, 1],
  [[-0.2, 0.02, 0], [-0.35, 0.045, 0], 0.036, 0.018, 1],
];

// The two rings of the machine. Each holds one gallop, or one beat of wings.
export const places = 13;
export const horses = { radius: 2.35, floor: 0.42, scale: 0.74 };
export const birds = { radius: 2.14, floor: 2.42, scale: 0.56 };
// The gallery of the lamp, from which the wires of the birds spring.
export const gallery = { radius: 0.44, floor: 1.6 };
