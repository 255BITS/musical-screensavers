import { mix, smooth } from '../../random.js';

// The folded paper crane, as a map from a sheet to a bird.
//
// The sheet is 2 long * 2. First its two margins are folded behind, which leaves
// a square of two layers with the front outside on both. The square has the creases of the real bird base: the
// corner C of each quarter becomes a wing, the neck or the tail, M is the
// middle of an edge, O the middle of the paper and later the top of the back.
// Each corner of a facet knows where it lies in the bird. Neighbors share their
// corners, so the paper never tears, and the lengths of the wings are true.
//
// In the sheet x runs along the long side and y up. In the bird X points to the
// head, Y up out of the paper, and Z to the wing on the left.
const inner = 2 - Math.SQRT2,
  half = inner / 2;
const corner = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];
const middle = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const span = 1.06;
// Between the square and the bird lies the bird base of every folding book: a
// tall diamond with the wings laid together upwards and two legs hanging down,
// which then swing up and out as the neck and the tail.
const foot = 1.0;
// Neck and tail: their middle line, the way across, the width, and how far from
// the tip that is as a share of the crease.
const neck = [
    { at: [0.36, 0.06], across: [-0.68, 0.73], wide: 0.115, share: 0.76 },
    { at: [0.72, 0.56], across: [-0.76, 0.65], wide: 0.055, share: 0.2 },
  ],
  tail = [{ at: [-0.36, 0.05], across: [0.42, 0.9], wide: 0.12, share: 0.76 }];
const beak = [0.95, 0.45, 0],
  end = [-1.02, 0.44, 0];

const scale = ([x, y], k) => [x * k, y * k];
const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// Corners as { home: place in the square, bird: place in the crane, late: when
// it moves there, 0 first and 1 last, wing: share of the way out on a wing }.
export function creases() {
  const points = [],
    facets = [],
    legs = new Map([
      [0, []],
      [2, []],
    ]);
  const add = (home, bird, late, wing = 0) => points.push({ home, bird, late, wing }) - 1;
  const o = add([0, 0], [0, 0.36, 0], 0);
  const p = middle.map((m, i) => add(scale(m, inner), [i % 3 ? -0.4 : 0.4, 0, i % 3 ? 0.055 : -0.055], 0));
  // Corner 1 is the neck side of the left wing, 3 the tail side of the right.
  points[p[1]].bird = [0.4, 0, 0.055];
  points[p[3]].bird = [-0.4, 0, -0.055];
  const m = middle.map((at, i) => add(at, [i < 2 ? 0.06 : -0.06, -0.035, i % 3 ? 0.035 : -0.035], 0.1));
  points[m[3]].bird = [-0.06, -0.035, -0.035];
  corner.forEach((at, k) => {
    const wing = k % 2,
      side = k === 1 ? 1 : -1;
    const q = add(scale(at, half), wing ? [0, -0.01, 0.09 * side] : [k ? -0.12 : 0.12, 0.02, 0], 0.05);
    const tip = wing ? add(at, [-0.06, 0, span * side], 0.3, 1) : add(at, k ? end : beak, k ? 0.6 : 0.85);
    if (!wing) legs.get(k).push({ i: tip });
    const ends = [k, (k + 1) % 4];
    // Along every crease that runs to the tip there are the same rings.
    const rings = wing ? [{ share: 0.5 }] : (k ? tail : neck).slice().reverse();
    const run = (from, way, z) => {
      const list = [tip];
      for (const { share, at: middleOf, across, wide } of rings) {
        const home = lerp(at, points[from].home, share);
        if (!wing) legs.get(k).push({ i: points.length, from, share, z });
        list.push(
          wing
            ? add(home, lerp(points[tip].bird, points[from].bird, share), 0.2, 1 - share)
            : add(
                home,
                [middleOf[0] + (across[0] * wide * way) / 2, middleOf[1] + (across[1] * wide * way) / 2, z],
                k ? 0.45 : share > 0.5 ? 0.5 : 0.75,
              ),
        );
      }
      return [...list, from];
    };
    const ridge = run(q, 1, 0);
    const hems = ends.map((i, j) => {
      const z = (j ? 1 : -1) * (k ? -1 : 1);
      return [run(p[i], -1, 0.012 * z), run(m[i], 0.6, 0.026 * z)];
    });
    const weave = (a, b) => {
      for (let i = 0; i < a.length - 1; i++) {
        if (i) facets.push([a[i], a[i + 1], b[i + 1]], [a[i], b[i + 1], b[i]]);
        else facets.push([a[0], a[1], b[1]]);
      }
    };
    for (const [j, [hem, edge]] of hems.entries()) {
      weave(ridge, hem);
      weave(hem, edge);
      facets.push([o, p[ends[j]], q]);
    }
  });
  // Where each corner of a leg hangs in the base: along straight creases.
  for (const [k, list] of legs) {
    const tip = [k ? -0.05 : 0.05, -foot, 0];
    for (const { i, from, share, z } of list)
      points[i].base = from === undefined ? tip : [...lerp(tip, points[from].bird, share).slice(0, 2), z];
  }
  return { points, facets };
}

// Keep the part of a polygon where x > limit. Its corners are weights.
function beyond(ring, limit) {
  const out = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (a.x >= limit) out.push(a);
    if ((a.x - limit) * (b.x - limit) < 0) {
      const t = (limit - a.x) / (b.x - a.x);
      out.push({ x: limit, weights: a.weights.map((w, j) => mix(w, b.weights[j], t)) });
    }
  });
  return out;
}

// Every triangle of the sheet. `use` and `weights` place its corners in a facet
// of the square, `home` is the place in the sheet, `margin` -1, 0 or 1.
export function sheetOf(long, hand = 1) {
  const { points, facets } = creases();
  const all = [];
  for (const use of facets) {
    const homes = use.map((i) => points[i].home);
    const spot = (weights, axis) => weights.reduce((sum, w, i) => sum + w * homes[i][axis], 0);
    for (const margin of [0, 1, -1]) {
      let ring = homes.map((home, i) => ({
        x: margin ? margin * home[0] : 0,
        weights: [0, 1, 2].map((j) => Number(i === j)),
      }));
      if (margin) ring = beyond(ring, 2 - long);
      for (let i = 1; i < ring.length - 1; i++) {
        const parts = [ring[0], ring[i], ring[i + 1]].map(({ weights }) => {
          const x = spot(weights, 0),
            y = spot(weights, 1);
          return { use, weights, margin: margin * hand, home: [(margin ? 2 * margin - x : x) * hand, y] };
        });
        const [a, b, c] = parts.map((part) => part.home);
        if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-9) all.push(parts);
      }
    }
  }
  return { points, triangles: all, long, hand };
}

// Halfway between two places as a hinged thing gets there, round the middle.
// Along the first axis it stays on its own side.
function swing([x, y], [u, v], side, t) {
  const from = Math.atan2(y, x * side),
    to = Math.atan2(v, u * side);
  const a = mix(from, to, t),
    r = mix(Math.hypot(x, y), Math.hypot(u, v), t);
  return [r * Math.cos(a) * side, r * Math.sin(a)];
}

// Where all of it is. `hem` turns the margins behind, both or [left, right].
// `fold` makes the base of the square, `legs` the bird of the base. `lift` and
// `bend` raise the wings at the root and halfway.
export function pose({ points, triangles, hand }, { hem, fold, legs = 1, lift, bend }, position) {
  const d = Math.SQRT1_2;
  const now = points.map(({ home, bird, base, late, wing }) => {
    const k = smooth(0.25 * late, 0.75 + 0.25 * late, fold);
    let [x, y, z] = bird;
    // X lies along one diagonal of the sheet and Z along the other.
    const X = (home[0] + home[1]) * d,
      Z = (home[1] - home[0]) * d;
    // Halfway the paper swells a little, as when it is pushed in from the sides.
    const swell = 0.2 * Math.sin(Math.PI * k) * (1 - Math.hypot(...home) / 1.5);
    let at;
    if (wing) {
      // Out along the wing, turned about the root and again at its middle.
      const side = Math.sign(z),
        reach = Math.abs(z);
      const first = Math.min(reach, 0.5 * span),
        rest = reach - first;
      y += first * Math.sin(lift) + rest * Math.sin(lift + bend);
      z = side * (first * Math.cos(lift) + rest * Math.cos(lift + bend));
      const [across, high] = swing([Z, 0], [z, y], side, k);
      at = [mix(X, x, k), high + swell, across];
    } else if (base) {
      const side = Math.sign(x),
        t = smooth(0.5 * late, 0.5 + 0.5 * late, legs);
      if (t < 1) {
        [x, y] = swing(base, bird, side, t);
        z = mix(base[2], z, t);
      }
      const [along, high] = swing([X, 0], [x, y], side, k);
      at = [along, high + swell, mix(Z, z, k)];
    } else at = [mix(X, x, k), y * k + swell, mix(Z, z, k)];
    return k ? [(at[0] - at[2]) * d, (at[0] + at[2]) * d, at[1]] : [...home, 0];
  });
  const hems = [hem].flat();
  const turned = [0, 1].map((i) => {
    const h = hems[i] ?? hems[0];
    return { h, c: Math.cos(h * Math.PI), s: Math.sin(h * Math.PI) };
  });
  let at = 0;
  for (const parts of triangles) {
    const [a, b, e] = parts[0].use.map((i) => now[i]);
    const u = b.map((v, i) => v - a[i]),
      v = e.map((w, i) => w - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // The margins lie on the back of the square, whichever way that points.
    const [p, q, r] = parts[0].use.map((i) => points[i].home);
    const front = Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    const gap = (-0.007 * front) / Math.max(1e-6, Math.hypot(...n));
    for (const { weights, margin, home } of parts) {
      let place;
      const { h, c, s } = turned[margin < 0 ? 1 : 0];
      if (margin && h < 1) {
        const out = Math.abs(home[0]) - 1;
        place = [margin * hand * (1 + out * c), home[1], -out * s - 0.007 * h];
      } else
        place = [0, 1, 2].map(
          (i) => weights[0] * a[i] + weights[1] * b[i] + weights[2] * e[i] + (margin ? gap * n[i] : 0),
        );
      position[at++] = place[0] * hand;
      position[at++] = place[1];
      position[at++] = place[2];
    }
  }
  return position;
}
