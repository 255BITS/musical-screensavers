import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../../random.js';

// The figures of a zoetrope. As on a real one, every figure is a separate
// carving, frozen in its own phase of the movement. None of them ever moves.
const { sin, cos, PI, hypot, exp, abs, sqrt, pow } = Math;

// What a surface is made of, and what carries it.
export const stuff = { ivory: 0, brass: 1, walnut: 2, petal: 3, liquid: 4, ebony: 5, scale: 6 };
export const rotor = { still: 0, drum: 1, spindle: 2 };

// One growing mesh. finish = (material, light that reaches it, tint, gilt).
export class Block {
  constructor() {
    this.position = [];
    this.normal = [];
    this.finish = [];
    this.rotor = [];
    this.index = [];
  }
  get count() {
    return this.position.length / 3;
  }
  point(p, n, material, open, tint, gilt, carrier) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0], n[1], n[2]);
    this.finish.push(material, open, tint, gilt);
    this.rotor.push(carrier);
  }
  // A grid of points from f(u, v), with normals from its own slopes.
  patch(nu, nv, f, { material, tint = (u, v) => v, open = () => 1, gilt = 0, carrier = rotor.drum }) {
    const first = this.count;
    const w = nu + 1;
    const grid = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) grid.push(f(i / nu, j / nv));
    // A sheet that closes on itself has no edge there.
    const [o, q] = [grid[w * (nv >> 1)], grid[w * (nv >> 1) + nu]];
    const closed = hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 1e-6;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const k = j * w + i;
        const a = grid[i ? k - 1 : closed ? k + nu - 1 : k],
          b = grid[i < nu ? k + 1 : closed ? k - nu + 1 : k],
          c = grid[j ? k - w : k],
          d = grid[j < nv ? k + w : k];
        const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
        const l = hypot(n[0], n[1], n[2]) || 1;
        const u = i / nu,
          v = j / nv;
        this.point(grid[k], [n[0] / l, n[1] / l, n[2] / l], material, open(u, v), tint(u, v), gilt, carrier);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = first + j * w + i;
        this.index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
      }
  }
  // Turned on a lathe: sections of [radius, height] with one material each.
  lathe(sections, segments, carrier) {
    for (const { material, line, tint = 0 } of sections)
      for (let j = 0; j + 1 < line.length; j++) {
        const [r, y] = line[j],
          [s, z] = line[j + 1];
        const l = hypot(z - y, r - s) || 1,
          nr = (z - y) / l,
          ny = (r - s) / l;
        const first = this.count;
        for (let i = 0; i <= segments; i++) {
          const c = cos((TAU * i) / segments),
            d = sin((TAU * i) / segments);
          this.point([r * c, y, r * d], [nr * c, ny, nr * d], material, 1, tint, 0, carrier);
          this.point([s * c, z, s * d], [nr * c, ny, nr * d], material, 1, tint, 0, carrier);
        }
        for (let i = 0; i < segments; i++) {
          const k = first + 2 * i;
          this.index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('finish', new T.Float32BufferAttribute(this.finish, 4));
    g.setAttribute('rotor', new T.Float32BufferAttribute(this.rotor, 1));
    g.setIndex(this.index);
    return g;
  }
}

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
  const far = 2.1 * cell;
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

// Put a carved body on the ring. x of a figure runs along its way, z outward.
function ring(angle, radius, y, facing) {
  const c = cos(angle),
    s = sin(angle);
  return ([x, up, z]) => [c * (radius + z) - s * x * facing, y + up, s * (radius + z) + c * x * facing];
}
function mount(block, body, seat, scale, gilt, paint = (x, y, z, tint) => tint) {
  const zero = seat([0, 0, 0]);
  const first = block.count;
  for (const [x, y, z, a, b, c, open, tint] of body.points) {
    const n = seat([a, b, c]);
    block.point(
      seat([x * scale, y * scale, z * scale]),
      [n[0] - zero[0], n[1] - zero[1], n[2] - zero[2]],
      stuff.ivory,
      open,
      paint(x, y, z, tint),
      gilt,
      rotor.drum,
    );
  }
  for (const i of body.index) block.index.push(first + i);
}
function rod(block, seat, a, b, r) {
  block.patch(
    6,
    1,
    (u, v) =>
      seat([
        mix(a[0], b[0], v) + r * cos(TAU * u),
        mix(a[1], b[1], v),
        mix(a[2], b[2], v) + r * sin(TAU * u),
      ]),
    { material: stuff.brass },
  );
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
function bird(t) {
  const bob = -0.045 * cos(TAU * (t - 0.03));
  const at = (x, y, z = 0) => [x, y + bob, z];
  return [
    [at(-0.2, 0.02), at(0.02, 0), 0.036, 0.1],
    [at(0.02, 0), at(0.16, 0.035), 0.1, 0.07],
    [at(0.16, 0.035), at(0.27, 0.095), 0.06, 0.066],
    [at(0.33, 0.09), at(0.43, 0.072), 0.026, 0.008, 1],
    [at(-0.2, 0.02), at(-0.4, 0.06, 0.1), 0.034, 0.016, 1],
    [at(-0.2, 0.02), at(-0.4, 0.06, -0.1), 0.034, 0.016, 1],
    [at(-0.2, 0.02), at(-0.35, 0.045), 0.036, 0.018, 1],
  ];
}

// Bright enough paint for a cloth over the back; -1 is its middle.
function saddle(x, y, z, tint) {
  const across = 1 - abs(x + 0.03) / 0.13,
    down = (y - 0.53) / 0.06;
  return tint > 0.4 ? tint : -clamp(1.6 * Math.min(across, down));
}

export const horses = { count: 26, strides: 2, radius: 2.29, floor: 0.42, scale: 0.585 };
export const birds = { count: 22, strides: 2, radius: 1.45, floor: 1.98, scale: 0.47 };
export const flowers = { count: 24, radius: 1.68, floor: 1.1 };

// Bodies are the same on every visit, so carve them once.
let shelf;
function* bodies() {
  if (shelf) return shelf;
  const phases = function* (n, make, cell) {
    const list = [];
    for (let i = 0; i < n; i++) list.push(yield* carve(make(i / n), cell));
    return list;
  };
  shelf = {
    horses: yield* phases(horses.count / horses.strides, horse, 0.034),
    birds: yield* phases(birds.count / birds.strides, bird, 0.036),
  };
  return shelf;
}

// All that stands on the drum. hand is the way it turns.
export function* menagerie(hand, shape) {
  const block = new Block();
  const carved = yield* bodies();
  const { petals, curl, spread, lobes } = shape;
  const marks = [0];
  for (let i = 0; i < horses.count; i++) {
    yield;
    const n = carved.horses.length;
    const seat = ring((hand * TAU * i) / horses.count, horses.radius, horses.floor, hand);
    const gilt = i === 0 ? 1 : 0;
    // The next figure to arrive must be one phase later.
    mount(block, carved.horses[(n - (i % n)) % n], seat, horses.scale, gilt, saddle);
    rod(block, seat, [0, 0, 0], [0, 0.47 * horses.scale, 0], 0.011);
  }
  marks.push(block.count);
  for (let i = 0; i < birds.count; i++) {
    yield;
    const n = carved.birds.length,
      phase = (n - (i % n)) % n;
    // They face the other way, and so they fly the other way.
    const seat = ring((hand * TAU * i) / birds.count, birds.radius, birds.floor, -hand);
    const { scale } = birds;
    const gilt = i === 0 ? 1 : 0;
    // Banked, to show the wings.
    const lean = 0.34;
    const banked = ([x, y, z]) => seat([x, y * cos(lean) + z * sin(lean), z * cos(lean) - y * sin(lean)]);
    mount(block, carved.birds[phase], banked, scale, gilt);
    const t = phase / n,
      bob = -0.045 * cos(TAU * (t - 0.03));
    for (const side of [-1, 1])
      block.patch(
        12,
        4,
        (u, v) => {
          const p = wing(t, side, clamp(u, 0, 1.001), v);
          return banked([p[0] * scale, (p[1] + bob + 0.03) * scale, p[2] * scale]);
        },
        { material: stuff.petal, tint: (u, v) => 0.7 + 0.3 * u + 0.05 * v, gilt },
      );
    rod(block, ring((hand * TAU * i) / birds.count, 1.16, 1.5, 1), [0, 0, 0], [0, 0.4, 0.26], 0.006);
  }
  marks.push(block.count);
  for (let i = 0; i < flowers.count; i++) {
    yield;
    const t = 1 - (i || flowers.count) / flowers.count;
    const open = smooth(0.06, 0.46, t) * (1 - smooth(0.74, 0.99, t));
    const tall = 0.05 + 0.15 * smooth(0, 0.34, t) * (1 - smooth(0.82, 1, t));
    const size = 0.09 + 0.12 * smooth(0, 0.42, t) * (1 - 0.8 * smooth(0.8, 1, t));
    const seat = ring((hand * TAU * i) / flowers.count, flowers.radius, flowers.floor, 1);
    const gilt = i === 0 ? 1 : 0;
    rod(block, seat, [0, 0, 0], [0, tall, 0], 0.012);
    for (let layer = 0; layer < 3; layer++) {
      const n = petals - layer;
      for (let k = 0; k < n; k++) {
        const a = (TAU * (k + 0.5 * layer)) / n + 0.7 * open;
        const fall = mix(0.04, 1.62 - 0.44 * layer, open);
        const long = size * (1.12 - 0.13 * layer);
        block.patch(
          4,
          6,
          (u, v) => {
            let r = 0.008,
              y = 0;
            for (let q = 0; q < 4; q++) {
              const e = PI / 2 - fall * (0.35 + 0.8 * ((q + 0.5) / 4) * v) - curl * open * v;
              r += (cos(e) * v * long) / 4;
              y += (sin(e) * v * long) / 4;
            }
            // Closed petals bulge, or a bud would be a needle.
            r += 0.27 * long * sin(PI * Math.min(1, v * 1.02)) * (1 - open);
            const across =
              (u - 0.5) * 2 * long * spread * pow(sin(PI * clamp(0.06 + 0.92 * pow(abs(v), 0.8))), 0.75);
            y += ((1.4 * (across * across)) / long) * (0.4 + 0.6 * open);
            const c = cos(a),
              s = sin(a);
            const w = across * mix(0.9, 1, open);
            return seat([c * r - s * w, tall + y, s * r + c * w]);
          },
          {
            material: stuff.petal,
            tint: (u, v) => 0.62 * v * v + 0.09 * layer,
            open: (u, v) => 0.35 + 0.65 * v,
            gilt,
          },
        );
      }
    }
    block.patch(
      8,
      5,
      (u, v) => {
        const r = 0.2 * size * sin(PI * v) + 1e-4,
          y = tall + 0.06 * size + 0.2 * size * (1 - cos(PI * v));
        return seat([r * cos(TAU * u), y, r * sin(TAU * u)]);
      },
      { material: stuff.brass },
    );
  }
  marks.push(block.count);
  // Liquid. Drops on a steep helix: a turn of one place is a step up.
  block.patch(
    216,
    72,
    (u, v) => {
      const a = TAU * u,
        slot = 24 * u;
      const climb = v * 5.2 + lobes * u;
      const f = climb - Math.floor(climb);
      const drop = pow(sin(PI * pow(f, 0.62)), 2.2);
      const rib = pow(0.5 + 0.5 * cos(TAU * slot), 0.7);
      const taper = 1 + 0.2 * pow(abs(2 * v - 1), 2.4);
      const r = (0.43 + 0.012 * rib + 0.085 * drop * rib) * taper;
      return [r * cos(hand * a), mix(1.53, 2.46, v), r * sin(hand * a)];
    },
    { material: stuff.liquid, tint: (u, v) => v },
  );
  marks.push(block.count);
  return { block, marks };
}

const golden = TAU * 0.3819660113;
// Petal n sits a golden angle from petal n - 1 and is one step older. Turn the
// whole by that angle and each petal stands where a younger one stood.
export function* bloom(block, hand, { count, radius, y, cup, point, waist }, carrier = rotor.spindle) {
  // A dark core, so that no gap between the petals shows the other side.
  block.patch(
    32,
    12,
    (u, v) => {
      const down = 1 - 1.6 * v;
      const r = 0.8 * radius * sin(Math.acos(down)) * (1 + waist * v);
      return [r * cos(TAU * u), y + 0.72 * radius * down, r * sin(TAU * u)];
    },
    { material: stuff.scale, tint: (u, v) => v, open: () => 0.1, carrier },
  );
  for (let n = 0; n < count; n++) {
    if (n % 20 === 0) yield;
    const age = (n + 0.5) / count;
    const a = -hand * n * golden;
    const down = 1 - 1.62 * age;
    const polar = Math.acos(clamp(down, -1, 1));
    const r = radius * (sin(polar) * (1 + waist * age) + 0.02),
      top = y + radius * 0.92 * cos(polar);
    const size = radius * (0.09 + 0.6 * pow(age, 0.7)) * (1 - 0.85 * smooth(0.86, 1, age));
    const lift = mix(1.5, 0.12, pow(age, 0.62));
    block.patch(
      6,
      6,
      (u, v) => {
        let x = r * 0.86,
          h = top - 0.06 * size;
        for (let q = 0; q < 3; q++) {
          const e = lift - cup * v * ((q + 0.5) / 3) * (0.5 + age);
          x += (cos(e) * size * v) / 3;
          h += (sin(e) * size * v) / 3;
        }
        const wide = (u - 0.5) * size * 0.98 * pow(sin(PI * clamp(0.1 + 0.88 * pow(abs(v), point))), 0.8);
        const keel = (1.1 * wide * wide) / size;
        return [cos(a) * (x - keel) - sin(a) * wide, h + 0.75 * keel, sin(a) * (x - keel) + cos(a) * wide];
      },
      {
        material: stuff.scale,
        tint: (u, v) => age + 0.0001 * v,
        open: (u, v) => 0.12 + 0.88 * v * v,
        carrier,
      },
    );
  }
}

// The horses again, with wings, one after the other: the body of a creature
// that is drawn by light alone. tint is the phase.
export function* pegasus() {
  const block = new Block();
  const { horses: carved } = yield* bodies();
  for (const [i, body] of carved.entries()) {
    yield;
    const first = block.count;
    for (const [x, y, z, a, b, c, open, tint] of body.points)
      block.point([x, y, z], [a, b, c], 0, open, i, tint, 0);
    for (const j of body.index) block.index.push(first + j);
    const t = i / carved.length;
    for (const side of [-1, 1])
      block.patch(
        14,
        4,
        (u, v) => {
          const p = wing(t, side, clamp(u, 0, 1.001), v);
          return [1.35 * p[0] + 0.02, 0.63 + 1.35 * p[1], 1.35 * p[2] + side * 0.05];
        },
        { material: 1, tint: () => i, gilt: 1, open: (u, v) => v },
      );
  }
  yield;
  return { geometry: block.geometry(), phases: carved.length };
}

// How much of a full turn is filled at each height, and how far out: what is
// left of a ring of figures when it turns too fast to see.
export function smear(block, from, to, carrier, low, high, bins = 26) {
  const mass = new Float32Array(bins),
    reach = new Float32Array(bins);
  for (let i = from; i < to; i++) {
    const [x, y, z] = block.position.slice(3 * i, 3 * i + 3);
    const b = Math.floor(((y - low) / (high - low)) * bins);
    if (b < 0 || b >= bins || block.rotor[i] !== carrier) continue;
    mass[b]++;
    reach[b] = Math.max(reach[b], hypot(x, z));
  }
  // The widest part of a ring hides the rest, so let it swell evenly.
  for (let pass = 0; pass < 9; pass++) {
    const r = reach.slice();
    for (let i = 1; i < bins - 1; i++) {
      const between = (r[i - 1] + r[i + 1]) / 2;
      reach[i] = pass < 5 ? Math.max(r[i], between) : (r[i] + between) / 2;
    }
  }
  const top = Math.max(...mass);
  return Array.from(mass, (m, i) => [reach[i], mix(low, high, (i + 0.5) / bins), m / top]);
}
