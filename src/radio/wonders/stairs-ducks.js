import * as T from 'three';
import { TAU } from '../../random.js';
import { ball, egg, join, rod, sculpt } from '../sculpt.js';
import { stuff } from './stairs-mason.js';

// A mother duck and her brood, dressed for the world they climb in. They
// stand on their feet at the origin and look along z, about one unit tall.
const { sin, cos, abs, exp, min, max, hypot } = Math;
export const limbs = { body: 0, left: 1, right: 2, foot: 3 };

const white = [0.93, 0.9, 0.84],
  shade = [0.62, 0.62, 0.7],
  yellow = [1, 0.66, 0.08],
  amber = [0.93, 0.42, 0.03],
  orange = [1, 0.3, 0.02],
  black = [0.012, 0.012, 0.018],
  steel = [0.72, 0.74, 0.8],
  gold = [0.95, 0.56, 0.15];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * max(0, min(1, t)));

const mother = {
  head: [0, 0.985, 0.33],
  skull: 0.172,
  neck: [0.72, 0.14],
  collar: [0, 0.72, 0.265],
  collarR: 0.135,
  eye: [0.142, 1.02, 0.4],
  eyeR: 0.03,
  low: [-0.4, 0.05, -0.8],
  high: [0.4, 1.25, 0.6],
  body(x, y, z) {
    x = abs(x);
    let d = egg(x, y, z, 0, 0.43, -0.06, 0.27, 0.245, 0.42);
    d = join(d, egg(x, y, z, 0, 0.46, 0.2, 0.215, 0.235, 0.22), 0.16);
    d = join(d, rod(x, y, z, [0, 0.53, -0.36], [0, 0.74, -0.66], 0.13, 0.025), 0.14);
    d = join(d, rod(x, y, z, [0, 0.55, 0.22], [0, 0.88, 0.31], 0.15, 0.105), 0.12);
    d = join(d, egg(x, y, z, 0, 0.985, 0.33, 0.158, 0.165, 0.18), 0.07);
    // Cheeks.
    return join(d, egg(x, y, z, 0.07, 0.95, 0.4, 0.085, 0.08, 0.09), 0.05);
  },
  bill(x, y, z) {
    const lift = 0.9 * (z - 0.6) ** 2;
    let d = egg(x, y - lift, z, 0, 0.95, 0.58, 0.085, 0.034, 0.16);
    d = join(d, egg(x, y, z, 0, 0.972, 0.48, 0.07, 0.055, 0.08), 0.05);
    d = join(d, egg(x, y - 0.6 * lift, z, 0, 0.908, 0.545, 0.066, 0.022, 0.115), 0.012);
    return d;
  },
  wing: [0.25, 0.5, -0.02],
  feather(x, y, z) {
    let d = egg(x, y, z, 0.265, 0.48, -0.1, 0.055, 0.155, 0.25);
    return join(d, rod(x, y, z, [0.265, 0.5, -0.2], [0.2, 0.56, -0.46], 0.075, 0.018), 0.08);
  },
  legs: [0.11, 0.25, 0.0],
  web: 1,
};
const child = {
  head: [0, 0.7, 0.12],
  skull: 0.215,
  neck: [0.42, 0.12],
  collar: [0, 0.505, 0.07],
  collarR: 0.165,
  eye: [0.168, 0.74, 0.235],
  eyeR: 0.036,
  low: [-0.4, 0.05, -0.5],
  high: [0.4, 1.05, 0.5],
  body(x, y, z) {
    x = abs(x);
    let d = egg(x, y, z, 0, 0.33, -0.03, 0.225, 0.215, 0.27);
    d = join(d, rod(x, y, z, [0, 0.38, -0.2], [0, 0.5, -0.36], 0.09, 0.02), 0.1);
    d = join(d, egg(x, y, z, 0, 0.7, 0.12, 0.205, 0.2, 0.205), 0.13);
    d = join(d, egg(x, y, z, 0.09, 0.655, 0.2, 0.095, 0.09, 0.09), 0.05);
    // A tuft that will not lie down.
    return join(d, rod(x, y, z, [0, 0.89, 0.08], [0.0, 0.985, 0.0], 0.026, 0.006), 0.03);
  },
  bill(x, y, z) {
    const d = egg(x, y, z, 0, 0.672, 0.35, 0.07, 0.03, 0.1);
    return join(d, egg(x, y, z, 0, 0.642, 0.33, 0.054, 0.02, 0.075), 0.01);
  },
  wing: [0.2, 0.4, 0.0],
  feather: (x, y, z) => egg(x, y, z, 0.225, 0.34, -0.06, 0.04, 0.1, 0.145),
  legs: [0.09, 0.18, 0.0],
  web: 0.85,
};

class Body {
  constructor() {
    this.position = [];
    this.normal = [];
    this.span = [];
    this.kind = [];
    this.index = [];
  }
  // paint(x, y, z, nx, ny, nz) gives a color, weight how far it follows the head.
  add(solid, paint, { limb = 0, key = 0, weight = () => 0, material = stuff.coat } = {}) {
    const first = this.position.length / 3;
    const color = typeof paint === 'function' ? paint : () => paint;
    for (let i = 0; i < solid.position.length; i += 3) {
      const p = solid.position.slice(i, i + 3),
        n = solid.normal.slice(i, i + 3);
      this.position.push(...p);
      this.normal.push(...n);
      this.span.push(...color(...p, ...n), weight(...p));
      this.kind.push(material, key, 0.5, limb);
    }
    for (const i of solid.index) this.index.push(i + first);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('span', new T.Float32BufferAttribute(this.span, 4));
    g.setAttribute('kind', new T.Float32BufferAttribute(this.kind, 4));
    g.setIndex(this.index);
    return g;
  }
}
// A closed or open profile [radius, height], turned about an axis that leans
// by pitch and carried to a place.
function turned(at, profile, { sides = 24, pitch = 0, side = 0 } = {}) {
  const position = [],
    normal = [],
    index = [];
  const [c, s] = [cos(pitch), sin(pitch)],
    [e, f] = [cos(side), sin(side)];
  const lean = ([x, y, z]) => {
    [y, z] = [y * c - z * s, y * s + z * c];
    return [x * e - y * f, x * f + y * e, z];
  };
  profile.forEach(([r, h], k) => {
    const a = profile[max(0, k - 1)],
      b = profile[min(profile.length - 1, k + 1)];
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * TAU;
      position.push(...lean([r * cos(t), h, r * sin(t)]).map((v, q) => v + at[q]));
      normal.push(...lean([((b[1] - a[1]) / l) * cos(t), (a[0] - b[0]) / l, ((b[1] - a[1]) / l) * sin(t)]));
      if (!k || !i) continue;
      const o = k * (sides + 1) + i;
      index.push(o, o - 1, o - sides - 2, o, o - sides - 2, o - sides - 1);
    }
  });
  return { position, normal, index };
}
const ring = (at, r, thick, options) =>
  turned(
    at,
    Array.from({ length: 13 }, (_, i) => [r + thick * cos((i / 12) * TAU), thick * sin((i / 12) * TAU)]),
    options,
  );

function* figure(form, realm, grown) {
  const body = new Body();
  const cell = grown ? 0.034 : 0.036;
  const [low, soft] = form.neck;
  const follow = (x, y, z) => {
    const t = max(0, min(1, (y - low) / soft));
    return z < -0.2 ? 0 : t * t * (3 - 2 * t);
  };
  const whole = () => 1;
  const skin = yield* sculpt(form.body, form.low, form.high, cell);
  body.add(
    skin,
    grown
      ? (x, y, z, a, b) => lerp(white, shade, 0.5 * exp(-(((y - 0.2) / 0.1) ** 2)) - 0.2 * b)
      : (x, y, z, a, b) =>
          lerp(yellow, amber, 0.55 * exp(-(((y - 0.18) / 0.12) ** 2)) + (z < -0.3 ? 0.3 : 0)),
    { weight: follow },
  );
  yield;
  const bill = yield* sculpt(
    form.bill,
    [-0.14, form.head[1] - 0.14, form.head[2]],
    [0.14, form.head[1] + 0.1, form.head[2] + 0.46],
    0.02,
  );
  body.add(bill, orange, { weight: whole });
  yield;
  for (const s of [-1, 1]) {
    const wing = yield* sculpt(
      (x, y, z) => form.feather(s * x, y, z),
      s > 0 ? [0.1, 0.15, -0.6] : [-0.4, 0.15, -0.6],
      s > 0 ? [0.4, 0.75, 0.3] : [-0.1, 0.75, 0.3],
      cell,
    );
    body.add(
      wing,
      grown
        ? (x, y, z) =>
            lerp(white, shade, 0.75 * max(0, sin(26 * z + 12 * y)) ** 6 * (z < -0.05) + (z < -0.38 ? 0.4 : 0))
        : lerp(yellow, amber, 0.35),
      { limb: s > 0 ? limbs.left : limbs.right },
    );
    yield;
    const [lx, ly, lz] = form.legs,
      q = form.web;
    const foot = yield* sculpt(
      (x, y, z) => {
        const leg = rod(x, y, z, [s * lx, ly, lz], [s * lx, 0.05, lz - 0.01], 0.03 * q, 0.022 * q);
        const t = (z - lz + 0.03) / (0.2 * q);
        const web = max(
          egg(x, y, z, s * lx, 0.028, lz + 0.09 * q, 0.12 * q, 0.024, 0.13 * q),
          abs(x - s * lx) - (0.03 + 0.085 * t) * q,
        );
        return join(leg, web, 0.03);
      },
      [s * lx - 0.16, -0.02, lz - 0.1],
      [s * lx + 0.16, ly + 0.05, lz + 0.26],
      0.02,
    );
    body.add(foot, lerp(orange, amber, 0.4), { limb: limbs.foot });
    // The eye, with the light that makes it look at something.
    const [ex, ey, ez] = form.eye;
    body.add(ball([s * ex * 0.93, ey, ez], form.eyeR, 9), black, { weight: whole, key: 2 });
    body.add(
      ball(
        [s * (ex * 0.93 + form.eyeR * 0.66), ey + form.eyeR * 0.45, ez + form.eyeR * 0.5],
        form.eyeR * 0.34,
        5,
      ),
      [2.4, 2.4, 2.4],
      { weight: whole, key: 3 },
    );
    yield;
  }
  const [hx, hy, hz] = form.head,
    r = form.skull;
  if (realm === 0 && grown) {
    // She lights the way.
    const [x, y, z] = [0, 0.93, 0.7];
    body.add(ring([x, y - 0.075, z], 0.055, 0.009, { pitch: Math.PI / 2, sides: 16 }), gold, {
      weight: whole,
    });
    body.add(
      turned(
        [x, y - 0.42, z],
        [
          [0.02, 0.29],
          [0.1, 0.24],
          [0.1, 0.225],
          [0.085, 0.22],
        ],
        { sides: 14 },
      ),
      gold,
      { weight: whole },
    );
    body.add(
      turned(
        [x, y - 0.42, z],
        [
          [0.078, 0.22],
          [0.09, 0.13],
          [0.072, 0.04],
        ],
        { sides: 14 },
      ),
      [1, 0.62, 0.2],
      { weight: whole, key: 4 },
    );
    body.add(
      turned(
        [x, y - 0.42, z],
        [
          [0.08, 0.045],
          [0.09, 0.03],
          [0.09, 0],
          [0, 0],
        ],
        { sides: 14 },
      ),
      gold,
      { weight: whole },
    );
  }
  if (realm === 1) {
    // Wool. The key tells the shader to dye it.
    const lean = -0.32;
    body.add(ring(form.collar, form.collarR, 0.052, { pitch: grown ? 0.3 : 0.1 }), [1, 1, 1], {
      key: 1,
      weight: () => 0.3,
    });
    const end = [form.collarR * 0.75, form.collar[1] - 0.11, form.collar[2] + form.collarR * 0.75];
    const tail = yield* sculpt(
      (x, y, z) => egg(x, y, z, ...end, 0.05, 0.13, 0.03),
      [end[0] - 0.1, end[1] - 0.16, end[2] - 0.08],
      [end[0] + 0.1, end[1] + 0.16, end[2] + 0.08],
      0.026,
    );
    body.add(tail, [1, 1, 1], { key: 1, weight: () => 0.15 });
    const cap = Array.from({ length: 9 }, (_, i) => [
      r * 1.06 * cos((i / 8) * 1.5),
      r * 1.12 * sin((i / 8) * 1.5) + 0.02,
    ]);
    const at = [hx, hy + 0.05, hz - 0.02];
    body.add(turned(at, cap, { pitch: lean }), [1, 1, 1], { key: 1, weight: whole });
    body.add(ring([hx, hy + 0.062, hz - 0.02], r * 1.03, 0.036, { pitch: lean }), white, { weight: whole });
    body.add(
      ball([hx, hy + 0.06 + r * 1.22 * cos(lean), hz - 0.02 + r * 1.22 * sin(lean)], 0.068, 10),
      white,
      { weight: whole },
    );
  }
  if (realm === 2) {
    body.add(ring(form.collar, form.collarR + 0.02, 0.036, { pitch: grown ? 0.3 : 0.1 }), steel, {
      weight: () => 0.4,
    });
    // Air for the way up.
    const y = grown ? 0.68 : 0.42,
      z = grown ? -0.12 : -0.2;
    for (const s of [-1, 1]) {
      const h = grown ? 0.32 : 0.2,
        q = grown ? 0.082 : 0.062;
      const tank = [
        [0, -0.02],
        [q * 0.7, 0],
        [q, 0.05],
        [q, h - 0.05],
        [q * 0.7, h],
        [0, h + 0.02],
      ];
      const pitch = grown ? -1.35 : -0.35;
      body.add(turned([s * q * 1.05, y, z], tank, { sides: 14, pitch }), s > 0 ? steel : [0.95, 0.24, 0.06]);
    }
  }
  yield;
  return body.geometry();
}
export function* ducks(realm) {
  const list = [];
  for (const [i, form] of [mother, child].entries()) {
    const geometry = yield* figure(form, realm, i === 0);
    yield;
    // A bubble of glass to breathe in.
    const [x, y, z] = form.head;
    const at = [x, y + 0.01, z + (i ? 0.045 : 0.08)];
    const glass = realm === 2 ? new Body() : null;
    glass?.add(ball(at, i ? 0.325 : 0.36, 20), at, { weight: () => 1 });
    list.push({
      geometry,
      glass: glass?.geometry(),
      joint: [form.collar[1], form.collar[2]],
      wing: form.wing,
    });
  }
  return list;
}
