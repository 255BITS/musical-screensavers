import * as T from 'three';
import { TAU, clamp, mix } from '../../random.js';

// What a surface is made of. The shader in stairs-stone.js reads the number.
export const stuff = {
  stone: 0,
  marble: 1,
  brass: 2,
  tile: 3,
  pane: 4,
  leaf: 5,
  water: 6,
  dark: 7,
  lamp: 9,
  rock: 10,
  glass: 11,
  cut: 12,
  ground: 13,
  paint: 14,
  coat: 15,
  flag: 16,
};
// Every surface belongs to one of three worlds, which the shader reads from
// the same number.
export const realms = 20;
export const paints = { red: 1, white: 2, black: 3, orange: 4, window: 5 };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// A convex solid is a list of flat faces. Boxes have their edges planed off, so
// that every block catches the light.
export function block(min, max, bevel = 0.03) {
  const faces = [];
  const at = (a, s) => (s > 0 ? max[a] : min[a]);
  const b = Math.min(bevel, ...min.map((v, i) => 0.4 * (max[i] - v)));
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3,
      v = (a + 2) % 3;
    for (const s of [-1, 1]) {
      const n = [0, 0, 0];
      n[a] = s;
      const p = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => {
        const q = [0, 0, 0];
        q[a] = at(a, s);
        q[u] = at(u, i) - i * b;
        q[v] = at(v, j) - j * b;
        return q;
      });
      faces.push({ n, p });
      if (!b) continue;
      // The planed edge between this face and the next axis.
      for (const r of [-1, 1]) {
        const m = [0, 0, 0];
        m[a] = s * Math.SQRT1_2;
        m[u] = r * Math.SQRT1_2;
        const e = [];
        for (const [first, k] of [
          [0, -1],
          [1, -1],
          [1, 1],
          [0, 1],
        ]) {
          const q = [0, 0, 0];
          q[a] = at(a, s) - (first ? 0 : s * b);
          q[u] = at(u, r) - (first ? r * b : 0);
          q[v] = at(v, k) - k * b;
          e.push(q);
        }
        faces.push({ n: m, p: e });
      }
    }
  }
  if (b)
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      faces.push({
        n: s.map((v) => v * 0.57735),
        p: [0, 1, 2].map((a) => s.map((v, j) => at(j, v) - (j === a ? 0 : v * b))),
      });
    }
  return faces;
}

// An upright prism with n sides.
export function post([x, y0, z], y1, r, n = 8, r1 = r) {
  const ring = (y, q) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * TAU;
      return [x + q * Math.cos(a), y, z + q * Math.sin(a)];
    });
  const lo = ring(y0, r),
    hi = ring(y1, r1);
  const faces = [
    { n: [0, -1, 0], p: lo },
    { n: [0, 1, 0], p: hi },
  ];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      a = ((i + 1) / n) * TAU;
    faces.push({ n: [Math.cos(a), 0, Math.sin(a)], p: [lo[i], lo[j], hi[j], hi[i]] });
  }
  return faces;
}

// Keep the side of a plane where n.p <= d, and close the cut.
export function clip(faces, n, d, tag) {
  const out = [],
    rim = [];
  for (const face of faces) {
    const p = [];
    face.p.forEach((a, i) => {
      const b = face.p[(i + 1) % face.p.length];
      const u = dot(n, a) - d,
        v = dot(n, b) - d;
      if (u <= 1e-6) p.push(a);
      if (u > 1e-6 !== v > 1e-6) {
        const c = lerp3(a, b, u / (u - v));
        p.push(c);
        rim.push(c);
      }
    });
    if (p.length > 2) out.push({ ...face, p });
  }
  if (rim.length > 2) {
    const mid = rim.reduce((a, b) => a.map((v, i) => v + b[i] / rim.length), [0, 0, 0]);
    const side = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0];
    const up = [
      n[1] * side[2] - n[2] * side[1],
      n[2] * side[0] - n[0] * side[2],
      n[0] * side[1] - n[1] * side[0],
    ];
    const turn = (p) => {
      const q = p.map((v, i) => v - mid[i]);
      return Math.atan2(dot(q, up), dot(q, side));
    };
    const size = Math.hypot(...n);
    out.push({ n: n.map((v) => v / size), p: rim.sort((a, b) => turn(a) - turn(b)), cut: tag ?? true });
  }
  return out;
}

// Take away the part of a solid behind every one of the planes [n, d], where
// n.p >= d. The planes of a trick contain the line of sight, so from the one
// right place nobody sees that anything is missing.
export function carve(faces, planes) {
  const pieces = [];
  let rest = faces;
  for (const [n, d] of planes) {
    const piece = clip(rest, n, d);
    if (piece.length > 3) pieces.push(piece);
    rest = clip(
      rest,
      n.map((v) => -v),
      -d,
    );
    if (rest.length < 4) break;
  }
  return pieces;
}

export const arch = (u, v, width, height, { point = 0, sides = 12 } = {}) => {
  const r = width / 2;
  const p = [
    [u - r, v],
    [u - r, v + height],
  ];
  for (let i = 1; i < sides; i++) {
    const a = Math.PI * (1 - i / sides);
    // A little point turns the round arch into an ogive.
    p.push([u + r * Math.cos(a), v + height + r * (1 + point * Math.sin(a) ** 6) * Math.sin(a)]);
  }
  p.push([u + r, v + height], [u + r, v]);
  return p;
};

// Collects every surface of one building with the light its lamps shed.
export class Mason {
  constructor(rng, hand) {
    this.rng = rng;
    this.hand = hand;
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.kind = [];
    this.fills = [];
    this.lamps = [];
    this.base = 0;
    this.realm = 0;
    this.turned = [0, 1, 2];
    this.part = null;
  }
  // Until the next call, everything is made along other axes: with 1, what was
  // built along x stands along y and what stood along y lies along z.
  along(times, shift = [0, 0, 0]) {
    this.turned = [0, 1, 2].map((i) => (i + 3 - times) % 3);
    this.shift = shift;
    return this;
  }
  map(p, offset = 1) {
    const s = this.shift ?? [0, 0, 0];
    return this.turned.map((k, i) => p[k] + offset * s[i]);
  }
  // Pieces that rise out of the sea together share a cue. Those which stay
  // put when gravity turns have two added to it.
  cue(value) {
    return (this.base ? 2 : 0) + (value ?? this.part ?? this.rng() * 0.99);
  }
  vertex(p, n, uv, kind) {
    const q = this.map(p),
      m = this.map(n, 0);
    this.position.push(...q);
    this.normal.push(...m);
    this.uv.push(uv[0], uv[1], uv[2] ?? 1, uv[3] ?? 1);
    this.kind.push(kind[0] + realms * this.realm, kind[1], kind[2], kind[3]);
  }
  face(p, n, kind, uv) {
    for (let i = 2; i < p.length; i++)
      for (const j of [0, i - 1, i])
        this.vertex(p[j], Array.isArray(n[0]) ? n[j] : n, uv ? uv[j] : [0, 0], kind);
  }
  fill(min, max, test) {
    const a = this.map(min),
      b = this.map(max);
    this.fills.push({
      min: a.map((v, i) => Math.min(v, b[i])),
      max: a.map((v, i) => Math.max(v, b[i])),
      test,
      back: this.turned.map((_, i) => this.turned.indexOf(i)),
      shift: this.shift ?? [0, 0, 0],
    });
  }
  // One or more convex pieces of the same stuff.
  solid(pieces, material, { key = 0, cue, hollow, cut = stuff.cut } = {}) {
    if (!Array.isArray(pieces[0])) pieces = [pieces];
    const kind = [material, key, this.rng(), this.cue(cue)];
    const extent = (list) => {
      const p = list.flatMap((face) => face.p);
      return [Math.min, Math.max].map((f) => [0, 1, 2].map((i) => p.reduce((a, q) => f(a, q[i]), p[0][i])));
    };
    // Inlays need to know how far it is to the edge of the slab.
    const [lo, hi] = extent(pieces.flat());
    for (const faces of pieces) {
      for (const { n, p, cut: raw } of faces) {
        const a = n.findIndex((v) => Math.abs(v) > 0.9),
          u = (a + 1) % 3,
          v = (a + 2) % 3;
        const uv =
          a < 0
            ? undefined
            : p.map((q) => [
                q[u] - 0.5 * (lo[u] + hi[u]),
                q[v] - 0.5 * (lo[v] + hi[v]),
                0.5 * (hi[u] - lo[u]),
                0.5 * (hi[v] - lo[v]),
              ]);
        this.face(p, n, raw ? [cut, ...kind.slice(1)] : kind, uv);
      }
      if (!hollow) this.fill(...extent(faces));
    }
  }
  box(min, max, material, options = {}) {
    this.solid(block(min, max, options.bevel), material, options);
  }
  // A wall with openings. u and v are the axes of its plane, n the way it looks.
  wall({
    u,
    v,
    n,
    side = 1,
    at,
    thick = 0.26,
    outline,
    holes = [],
    material = stuff.stone,
    cue,
    frame = 0.05,
    glass = stuff.pane,
  }) {
    const kind = [material, 0, this.rng(), this.cue(cue)];
    const place = (a, b, c) => {
      const p = [0, 0, 0];
      p[u] = a;
      p[v] = b;
      p[n] = at + side * c;
      return p;
    };
    const facing = [0, 0, 0];
    facing[n] = side;
    const back = facing.map((x) => -x);
    const contour = outline.map(([a, b]) => new T.Vector2(a, b));
    const inner = holes.map((h) => h.line.map(([a, b]) => new T.Vector2(a, b)));
    const all = [...outline, ...holes.flatMap((h) => h.line)];
    for (const t of T.ShapeUtils.triangulateShape(contour, inner)) {
      this.face(
        t.map((i) => place(...all[i], 0)),
        facing,
        kind,
      );
      this.face(
        t.map((i) => place(...all[i], -thick)),
        back,
        kind,
      );
    }
    holes.forEach((h) => {
      const { line, key = 0, lit = 1 } = h;
      const middle = line.reduce((a, b) => [a[0] + b[0] / line.length, a[1] + b[1] / line.length], [0, 0]);
      const tangent = line.map((_, i) => {
        const a = line[(i + line.length - 1) % line.length],
          b = line[(i + 1) % line.length];
        const s = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return [(b[0] - a[0]) / s, (b[1] - a[1]) / s];
      });
      const inward = tangent.map(([a, b], i) => {
        const s = Math.sign(b * (middle[0] - line[i][0]) - a * (middle[1] - line[i][1])) || 1;
        return [b * s, -a * s];
      });
      const wide = (a, b) => {
        const m = [0, 0, 0];
        m[u] = a;
        m[v] = b;
        return m;
      };
      for (let i = 0; i < line.length; i++) {
        const j = (i + 1) % line.length;
        // The base of a window is flat, its arch is smooth.
        const flat = Math.abs(line[i][0] - line[j][0]) < 1e-6 || Math.abs(line[i][1] - line[j][1]) < 1e-6;
        const s = Math.hypot(line[j][0] - line[i][0], line[j][1] - line[i][1]);
        let m = [(line[j][1] - line[i][1]) / s, -(line[j][0] - line[i][0]) / s];
        if (m[0] * inward[i][0] + m[1] * inward[i][1] < 0) m = m.map((x) => -x);
        const a = flat ? m : inward[i],
          b = flat ? m : inward[j];
        this.face(
          [place(...line[i], 0), place(...line[j], 0), place(...line[j], -thick), place(...line[i], -thick)],
          [wide(...a), wide(...b), wide(...b), wide(...a)],
          kind,
        );
        if (!frame) continue;
        // A moulding stands out around the opening.
        const out = (k, w) => [line[k][0] - inward[k][0] * w, line[k][1] - inward[k][1] * w];
        const trim = [stuff.marble, -1, kind[2], kind[3]];
        const p = [
          place(...line[i], frame),
          place(...line[j], frame),
          place(...out(j, 1.5 * frame), frame),
          place(...out(i, 1.5 * frame), frame),
        ];
        this.face(p, facing, trim);
        this.face(
          [p[3], p[2], place(...out(j, 1.5 * frame), 0), place(...out(i, 1.5 * frame), 0)],
          [wide(-a[0], -a[1]), wide(-b[0], -b[1]), wide(-b[0], -b[1]), wide(-a[0], -a[1])],
          trim,
        );
        this.face(
          [p[0], p[1], place(...line[j], 0), place(...line[i], 0)],
          [wide(...a), wide(...b), wide(...b), wide(...a)],
          trim,
        );
      }
      if (glass != null) {
        const tall = line.reduce((a, b) => Math.max(a, b[1]), -1e9),
          low = line.reduce((a, b) => Math.min(a, b[1]), 1e9);
        const w = line.reduce((a, b) => Math.max(a, Math.abs(b[0] - middle[0])), 0);
        const corners = [
          [middle[0] - w, low],
          [middle[0] + w, low],
          [middle[0] + w, tall],
          [middle[0] - w, tall],
        ];
        this.face(
          corners.map(([a, b]) => place(a, b, -thick * 0.96)),
          facing,
          [glass, key, this.rng(), kind[3]],
          corners.map(([a, b]) => [a - middle[0], b - low, w, tall - low]),
        );
        // The room behind a window lights its reveal and the wall below.
        if (lit) this.lamp(place(middle[0], mix(low, tall, 0.45), 0.12), 0.34 * lit, 1.5);
      }
    });
    const lo = place(Math.min(...outline.map((p) => p[0])), Math.min(...outline.map((p) => p[1])), 0),
      hi = place(Math.max(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[1])), -thick);
    const within = (line, a, b) => {
      let inside = false;
      for (let i = 0, j = line.length - 1; i < line.length; j = i++)
        if (
          line[i][1] > b !== line[j][1] > b &&
          a < ((line[j][0] - line[i][0]) * (b - line[i][1])) / (line[j][1] - line[i][1]) + line[i][0]
        )
          inside = !inside;
      return inside;
    };
    this.fill(lo, hi, (p) => within(outline, p[u], p[v]));
  }
  // Turned on a lathe. The profile is a list of [radius, height].
  lathe([x, y, z], profile, material, { sides = 20, smooth = true, key = 0, cue, hollow } = {}) {
    const kind = [material, key, this.rng(), this.cue(cue)];
    const slope = (a, b) => {
      const s = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / s, -(b[0] - a[0]) / s];
    };
    for (let k = 1; k < profile.length; k++) {
      const a = profile[k - 1],
        b = profile[k];
      const own = slope(a, b);
      const na = smooth && k > 1 ? slope(profile[k - 2], b) : own,
        nb = smooth && k < profile.length - 1 ? slope(a, profile[k + 1]) : own;
      for (let i = 0; i < sides; i++) {
        const t0 = (i / sides) * TAU,
          t1 = ((i + 1) / sides) * TAU;
        const at = ([r, h], t) => [x + r * Math.cos(t), y + h, z + r * Math.sin(t)];
        const no = ([r, h], t) => [r * Math.cos(t), h, r * Math.sin(t)];
        this.face(
          [at(a, t0), at(a, t1), at(b, t1), at(b, t0)],
          [no(na, t0), no(na, t1), no(nb, t1), no(nb, t0)],
          kind,
          [
            [i / sides, a[1]],
            [(i + 1) / sides, a[1]],
            [(i + 1) / sides, b[1]],
            [i / sides, b[1]],
          ],
        );
      }
    }
    if (!hollow) {
      const r = 0.8 * Math.max(...profile.map((p) => p[0]));
      this.fill(
        [x - r, y + profile[0][1], z - r],
        [x + r, y + profile.at(-1)[1], z + r],
        (p) => Math.hypot(p[0] - x, p[2] - z) < r,
      );
    }
  }
  // Foliage: many small leaves on the shell of a rounded volume.
  leaves([x, y, z], [rx, ry, rz], count, { size = 0.11, key = 0, cue, taper = 0 } = {}) {
    const c = this.cue(cue);
    for (let i = 0; i < count; i++) {
      const h = 1 - (2 * (i + 0.5)) / count,
        a = i * 2.39996 + this.rng(),
        r = Math.sqrt(1 - h * h),
        deep = 0.72 + 0.34 * this.rng();
      const n = [r * Math.cos(a), h, r * Math.sin(a)];
      const narrow = 1 - taper * (0.5 + 0.5 * h);
      const p = [x + rx * n[0] * deep * narrow, y + ry * h * deep, z + rz * n[2] * deep * narrow];
      const s = size * (0.7 + 0.6 * this.rng());
      const t = [this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5];
      const g = Math.hypot(...t) || 1;
      const e = t.map((v) => (v / g) * s);
      const f = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]].map(
        (v) => 0.6 * v,
      );
      const kind = [stuff.leaf, key, this.rng(), c];
      this.face(
        [
          p.map((v, k) => v - e[k]),
          p.map((v, k) => v + f[k] + 0.12 * s * n[k]),
          p.map((v, k) => v + e[k]),
          p.map((v, k) => v - f[k]),
        ],
        n,
        kind,
        [
          [deep, 0],
          [deep, 1],
          [deep, 1],
          [deep, 0],
        ],
      );
    }
    this.fill([x - 0.6 * rx, y - 0.7 * ry, z - 0.6 * rz], [x + 0.6 * rx, y + 0.7 * ry, z + 0.6 * rz]);
  }
  lamp(p, power, reach = 2.6) {
    this.lamps.push({ at: this.map(p), power, reach });
  }
  // A lantern on a stand.
  lantern([x, y, z], tall = 0.62, power = 1) {
    const cue = 0.4 + 0.5 * this.rng();
    this.lathe(
      [x, y, z],
      [
        [0.085, 0],
        [0.085, 0.03],
        [0.05, 0.05],
        [0.02, 0.09],
        [0.018, tall],
        [0.05, tall + 0.02],
        [0.05, tall + 0.04],
      ],
      stuff.brass,
      { sides: 8, cue, hollow: true },
    );
    const r = 0.095;
    this.lathe(
      [x, y + tall + 0.04 + r, z],
      Array.from({ length: 9 }, (_, i) => [
        r * Math.sin((i / 8) * Math.PI),
        -r * Math.cos((i / 8) * Math.PI),
      ]),
      stuff.lamp,
      { sides: 12, cue, hollow: true },
    );
    this.lathe(
      [x, y + tall + 0.04 + 2 * r, z],
      [
        [0.06, -0.02],
        [0.03, 0.03],
        [0.008, 0.06],
        [0, 0.11],
      ],
      stuff.brass,
      { sides: 8, cue, hollow: true },
    );
    this.lamp([x, y + tall + 0.13, z], 1.25 * power);
    this.halos ??= [];
    this.halos.push([...this.map([x, y + tall + 0.13, z]), power, this.cue(cue)]);
  }
  // An onion dome with a finial.
  dome([x, y, z], r, material = stuff.tile, options = {}) {
    const p = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      p.push([
        r * Math.cos((t * Math.PI) / 2) ** 0.75 * (1 + 0.16 * Math.sin(t * Math.PI) * (1 - t)),
        r * 1.32 * (Math.sin((t * Math.PI) / 2) * 0.86 + 0.14 * t ** 5),
      ]);
    }
    const cue = options.cue ?? this.rng() * 0.99;
    this.lathe([x, y, z], p, material, { sides: 28, ...options, cue });
    this.lathe(
      [x, y + r * 1.3, z],
      [
        [0.05 * r, 0],
        [0.12 * r, 0.09 * r],
        [0.03 * r, 0.2 * r],
        [0.07 * r, 0.3 * r],
        [0.012, 0.4 * r],
        [0, 0.75 * r],
      ],
      stuff.brass,
      { sides: 10, cue, hollow: true },
    );
  }
  cypress([x, y, z], tall, r = 0.24) {
    const cue = 0.4 + 0.5 * this.rng();
    this.solid(post([x, y, z], y + 0.24 * tall, 0.035, 6), stuff.dark, { cue, hollow: true });
    this.leaves([x, y + 0.57 * tall, z], [r, 0.47 * tall, r], Math.round(330 * tall), {
      size: 0.075,
      cue,
      taper: 0.55,
    });
  }
  // The finished surfaces. A left-handed building is its own mirror image.
  geometry() {
    const g = new T.BufferGeometry();
    const flip = (data) => {
      const out = new Float32Array(data);
      if (this.hand < 0) for (let i = 0; i < out.length; i += 3) [out[i], out[i + 2]] = [out[i + 2], out[i]];
      return out;
    };
    g.setAttribute('position', new T.BufferAttribute(flip(this.position), 3));
    g.setAttribute('normal', new T.BufferAttribute(flip(this.normal), 3));
    g.setAttribute('span', new T.BufferAttribute(new Float32Array(this.uv), 4));
    g.setAttribute('kind', new T.BufferAttribute(new Float32Array(this.kind), 4));
    return g;
  }
  // A coarse grid of the building: how solid it is and how much lamplight
  // arrives, so that arcades glow and corners are dim without any extra pass.
  *glow(min, max, cell = 0.2) {
    const size = min.map((v, i) => Math.ceil((max[i] - v) / cell));
    const [nx, ny, nz] = size;
    const solid = new Float32Array(nx * ny * nz);
    const clampTo = (v, n) => Math.max(0, Math.min(n, v));
    for (const { min: a, max: b, test, back, shift } of this.fills) {
      const from = a.map((v, i) => clampTo(Math.floor((v - min[i]) / cell), size[i])),
        to = b.map((v, i) => clampTo(Math.ceil((v - min[i]) / cell), size[i]));
      for (let k = from[2]; k < to[2]; k++) {
        yield;
        for (let j = from[1]; j < to[1]; j++)
          for (let i = from[0]; i < to[0]; i++) {
            const p = [i, j, k].map((v, q) => min[q] + (v + 0.5) * cell);
            // The share of the cell inside the box keeps thin things thin.
            let part = 1;
            for (let q = 0; q < 3; q++)
              part *= clamp((Math.min(b[q], p[q] + 0.5 * cell) - Math.max(a[q], p[q] - 0.5 * cell)) / cell);
            if (test && !test(back.map((q) => p[q] - shift[q]))) continue;
            const at = i + nx * (j + ny * k);
            solid[at] = Math.max(solid[at], part);
          }
      }
    }
    const lit = new Float32Array(nx * ny * nz);
    for (const { at, power, reach } of this.lamps) {
      const c = at.map((v, i) => (v - min[i]) / cell - 0.5);
      const from = c.map((v, i) => clampTo(Math.floor(v - reach / cell), size[i])),
        to = c.map((v, i) => clampTo(Math.ceil(v + reach / cell), size[i]));
      for (let k = from[2]; k < to[2]; k++) {
        yield;
        for (let j = from[1]; j < to[1]; j++)
          for (let i = from[0]; i < to[0]; i++) {
            const d = [i - c[0], j - c[1], k - c[2]];
            const r = Math.hypot(...d) * cell;
            if (r > reach) continue;
            let open = 1;
            const steps = Math.min(9, Math.ceil(r / cell / 1.2));
            for (let s = 1; s < steps && open > 0.02; s++) {
              const t = s / steps;
              const q =
                Math.round(c[0] + d[0] * t) +
                nx * (Math.round(c[1] + d[1] * t) + ny * Math.round(c[2] + d[2] * t));
              open *= 1 - 0.8 * (solid[q] ?? 0);
            }
            lit[i + nx * (j + ny * k)] += (power * open * (1 - r / reach) ** 2) / (0.16 + r * r);
          }
      }
    }
    yield;
    // Soften both once. Trilinear filtering does the rest.
    const soft = (a) => {
      for (const step of [1, nx, nx * ny]) {
        const b = a.slice();
        for (let i = step; i < a.length - step; i++) b[i] = 0.25 * (a[i - step] + a[i + step]) + 0.5 * a[i];
        a = b;
      }
      return a;
    };
    const s = soft(solid);
    yield;
    const l = soft(lit);
    yield;
    const data = new Uint8Array(4 * nx * ny * nz);
    // A mirrored building keeps its grid in mirrored order.
    const [mx, mz] = this.hand < 0 ? [nz, nx] : [nx, nz];
    for (let k = 0; k < mz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < mx; i++) {
          const from = this.hand < 0 ? k + nx * (j + ny * i) : i + nx * (j + ny * k);
          const to = 4 * (i + mx * (j + ny * k));
          data[to] = 255 * clamp(Math.sqrt(l[from] / 6));
          data[to + 1] = 255 * clamp(s[from]);
          data[to + 3] = 255;
        }
    const texture = new T.Data3DTexture(data, mx, ny, mz);
    texture.minFilter = texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    const swap = ([a, b, c]) => (this.hand < 0 ? [c, b, a] : [a, b, c]);
    return { texture, min: swap(min), size: swap([nx * cell, ny * cell, nz * cell]) };
  }
}
