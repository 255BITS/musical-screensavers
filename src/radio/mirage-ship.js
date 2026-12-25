// A full-rigged ship, 2.7 long and 3 high. x runs to the bow, y up. Every corner
// says what it is made of (`stuff`) and how the wind moves it (`puff`).
import * as T from 'three';
import { TAU, mix, smooth } from '../random.js';

export const wood = 0,
  deck = 1,
  cloth = 2,
  spar = 3,
  flag = 4,
  lamp = 5,
  stern = 6;

class Yard {
  constructor() {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.stuff = [];
    this.puff = [];
    this.index = [];
  }
  // A patch over the unit square.
  patch(nu, nv, kind, at, puff = () => [0, 0, 0]) {
    const start = this.stuff.length,
      e = 1e-3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv,
          p = at(u, v);
        const slope = (du, dv) => {
          const a = at(u - du, v - dv),
            b = at(u + du, v + dv);
          return new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        };
        const n = slope(e, 0).cross(slope(0, e)).normalize();
        this.position.push(...p);
        this.normal.push(n.x || 0, n.y || 0, n.z || 0);
        this.uv.push(u, v);
        this.stuff.push(kind);
        this.puff.push(...puff(u, v));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = start + j * (nu + 1) + i;
        this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
  }
  rod(a, b, thick, thin = thick, kind = spar, around = 6) {
    const from = new T.Vector3(...a),
      way = new T.Vector3(...b).sub(from);
    const side = new T.Vector3(0.31, 0.2, 0.93).cross(way).normalize(),
      other = way.clone().cross(side).normalize();
    this.patch(around, 1, kind, (u, v) => {
      const r = mix(thick, thin, v);
      return from
        .clone()
        .addScaledVector(way, v)
        .addScaledVector(side, r * Math.cos(TAU * u))
        .addScaledVector(other, r * Math.sin(TAU * u))
        .toArray();
    });
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const [key, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['stuff', 1],
      ['puff', 3],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(this[key], size));
    g.setIndex(this.index);
    return g;
  }
}

const clip2 = (k, most) => Math.max(0, Math.min(most, k));
const clip = (x) => Math.max(0, Math.min(1, x));
const beam = (s) =>
  0.33 * clip(1 - Math.max(0, (s - 0.45) / 0.56) ** 2.6) ** 0.7 * mix(0.74, 1, smooth(0, 0.3, s));
const rail = (s) =>
  0.32 + 0.3 * (1 - s) ** 3 + 0.17 * s ** 4 + 0.2 * smooth(0.245, 0.225, s) + 0.09 * smooth(0.8, 0.82, s);
const keel = (s) => -0.26 + 0.55 * clip(s) ** 9 + 0.16 * clip(1 - s) ** 6;
const along = (s) => -1.28 + 2.5 * s;

export function ship() {
  const y = new Yard();
  for (const side of [-1, 1]) {
    y.patch(44, 12, wood, (s, h) => {
      const low = keel(s),
        high = rail(s);
      return [
        along(s) + 0.16 * h * smooth(0.8, 1, s) - 0.07 * h * smooth(0.2, 0, s),
        mix(low, high, h),
        side * (beam(s) * clip(h) ** 0.45 * (1 - 0.16 * h ** 3) + 0.004),
      ];
    });
    // A gilded rail, and the wale under it.
    for (const [drop, thick] of [
      [0, 0.017],
      [0.13, 0.012],
    ])
      y.patch(44, 4, lamp + 10, (s, v) => {
        const h = 1 - drop / (rail(s) - keel(s)),
          a = TAU * v;
        return [
          along(s) + 0.16 * h * smooth(0.8, 1, s) - 0.07 * h * smooth(0.2, 0, s),
          mix(keel(s), rail(s), h) + thick * Math.sin(a),
          side * (beam(s) * h ** 0.45 * (1 - 0.16 * h ** 3) + thick * Math.cos(a)),
        ];
      });
  }
  y.patch(44, 2, deck, (s, v) => [along(s), rail(s) - 0.055, (2 * v - 1) * beam(s) * 0.84]);
  // The castle at the stern, with its windows.
  y.patch(6, 8, stern, (u, h) => [
    along(0) - 0.07 * h,
    mix(keel(0), rail(0), h),
    (2 * u - 1) * beam(0) * clip(h) ** 0.45 * (1 - 0.16 * h ** 3),
  ]);
  // Bowsprit and three masts. The yards are braced round to the wind.
  const masts = [
    { x: -0.72, top: 2.25, wide: 0.5, sails: [0.86, 1.36, 1.72, 2.02] },
    { x: 0.03, top: 2.95, wide: 0.72, sails: [0.62, 1.3, 1.87, 2.3, 2.62] },
    { x: 0.74, top: 2.62, wide: 0.62, sails: [0.62, 1.22, 1.72, 2.08, 2.36] },
  ];
  const brace = 0.72,
    c = Math.cos(brace),
    s = Math.sin(brace);
  y.rod([1.02, 0.45, 0], [1.72, 0.86, 0], 0.026, 0.01);
  for (const { x, top, wide, sails } of masts) {
    y.rod([x, 0.2, 0], [x, top, 0], 0.03, 0.01);
    sails.slice(1).forEach((high, i) => {
      const low = sails[i] + 0.035,
        w = wide * 0.86 ** i,
        w2 = i ? w * 1.13 : w * 1.02,
        tall = high - low;
      y.rod([x - w * s, high, -w * c], [x + w * s, high, w * c], 0.013, 0.013, spar, 5);
      const full = (a, b) => (1 - a * a) * Math.sin(Math.PI * (0.12 + 0.8 * (1 - b) ** 0.8)) * tall * 0.6;
      y.patch(
        12,
        8,
        cloth + 0.01 * (i + 1),
        (u, b) => {
          const a = 2 * u - 1,
            reach = a * mix(w2, w * 0.95, b),
            f = 0.03 + full(a, b);
          const foot = (1 - b) * (1 - a * a) * tall * 0.13;
          return [x + reach * s + f * c, low + tall * b + foot, reach * c - f * s];
        },
        (u, b) => {
          const f = full(2 * u - 1, b);
          return [f * c, 0, -f * s];
        },
      );
    });
    // Shrouds, and a pennant at the top.
    for (const side of [-1, 1])
      for (const k of [-0.13, 0, 0.13])
        y.rod([x + k - 0.05, 0.4, side * 0.3], [x, sails[1] + 0.3, 0], 0.005, 0.004, spar, 3);
    y.patch(
      14,
      1,
      flag,
      (u, v) => [x - 0.5 * u, top - 0.01 - (1 - v) * 0.1 * (1 - 0.8 * u) - 0.03 * u, 0.012],
      (u) => [0, 0.03 * u, 0.1 * u],
    );
  }
  // Jibs between the foremast and the bowsprit, and the spanker.
  for (const [foot, tack, head] of [
    [
      [0.86, 0.72],
      [1.68, 0.86],
      [0.78, 1.95],
    ],
    [
      [0.84, 0.66],
      [1.36, 0.68],
      [0.77, 1.5],
    ],
    [
      [-1.42, 0.98],
      [-0.78, 0.86],
      [-0.76, 1.62],
    ],
  ]) {
    const full = (u, v) => 4 * u * (1 - u) * (1 - v) * v ** 0.5 * 0.34;
    y.patch(
      8,
      8,
      cloth,
      (u, v) => [0, 1].map((k) => mix(mix(foot[k], tack[k], u), head[k], v)).concat(0.02 + full(u, v)),
      (u, v) => [0, 0, full(u, v)],
    );
  }
  y.rod([1.7, 0.87, 0], [0.74, 2.6, 0], 0.005, 0.005, spar, 3);
  y.rod([0.74, 2.6, 0], [0.03, 2.3, 0], 0.004, 0.004, spar, 3);
  y.rod([0.03, 2.9, 0], [-0.72, 1.9, 0], 0.004, 0.004, spar, 3);
  // Three lanterns on the taffrail: an iron arm and post, six panes in a frame, a cap with a spike.
  for (const z of [-0.2, 0, 0.2]) {
    const x = -1.44,
      foot = 0.9 + (z ? 0 : 0.07);
    y.rod([-1.33, 0.72, z * 0.9], [x, foot - 0.045, z], 0.011, 0.009, spar, 5);
    y.rod([-1.33, 0.8, z * 0.9], [x, foot - 0.045, z], 0.006, 0.006, spar, 4);
    const turned = (kind, rings) =>
      y.patch(6, rings.length - 1, kind, (u, v) => {
        const k = clip2(Math.floor(v * (rings.length - 1)), rings.length - 2),
          f = v * (rings.length - 1) - k,
          r = mix(rings[k][0], rings[k + 1][0], f),
          a = TAU * u;
        return [x + r * Math.cos(a), foot + mix(rings[k][1], rings[k + 1][1], f), z + r * Math.sin(a)];
      });
    turned(spar, [[0.004, -0.05], [0.03, -0.02], [0.034, 0]]); // prettier-ignore
    turned(lamp, [[0.027, 0], [0.043, 0.085]]); // prettier-ignore
    turned(spar, [[0.052, 0.082], [0.036, 0.108], [0.011, 0.128], [0.003, 0.17]]); // prettier-ignore
  }
  return y.geometry();
}
