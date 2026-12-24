import { clamp, mix, smooth } from '../random.js';

// Lays out one tile of living network. A network trained on real fungi
// says how a vein of a given width runs, thins out and buds (mycelium-veins.js).
// Here the veins only take turns: whoever arrives first at a place has it, and a
// vein that meets another one fuses with it, as the fungus does.
//
// A tile covers `long` of the logarithm of the radius, over and over, and one
// wedge of `wide` radians, seen in a mirror on both sides. Lengths are radians.
const cell = 0.0085,
  thin = 0.0017,
  points = 32;

// Items by the time they are due.
class Heap {
  items = [];
  push(v) {
    const { items } = this;
    let i = items.push(v) - 1;
    while (i) {
      const j = (i - 1) >> 1;
      if (items[j].due <= v.due) break;
      items[i] = items[j];
      i = j;
    }
    items[i] = v;
  }
  pop() {
    const { items } = this,
      top = items[0],
      v = items.pop();
    if (!items.length) return top;
    let i = 0;
    for (;;) {
      let j = 2 * i + 1;
      if (j >= items.length) break;
      if (j + 1 < items.length && items[j + 1].due < items[j].due) j++;
      if (items[j].due >= v.due) break;
      items[i] = items[j];
      i = j;
    }
    items[i] = v;
    return top;
  }
}

// Yields now and then. Returns the corners of the ribbons, eight numbers each: place,
// normal, side, radius, delay and kin, and the triangles.
export function* grow({ long, wide, rng, vein, trunks = 5, gap = 0.03, lean = () => 1 }) {
  const nx = Math.round(long / cell),
    ny = Math.ceil(wide / cell),
    owner = new Int16Array(nx * ny).fill(-1),
    seen = new Float32Array(3 * nx * ny);
  const veins = [],
    due = new Heap();
  const at = (x, y) => {
    const i = Math.floor((x / long) * nx) % nx;
    return Math.floor(y / cell) * nx + (i < 0 ? i + nx : i);
  };
  const begin = (x, y, heading, width, time, parent, kin, side, far = 0) => {
    const shape = vein(clamp(0.95 * Math.log(width / thin) - 0.75, -1.2, 1.2), rng),
      even = (i) => shape.wide[clamp(i, 0, points - 1)],
      v = { id: veins.length, x, y, heading, width, due: time, parent, kin, side, shape, far, k: 0 };
    shape.wide = shape.wide.map(
      (_, i) => 0.2 * (even(i - 2) + even(i - 1) + even(i) + even(i + 1) + even(i + 2)),
    );
    v.step = clamp(shape.length * width, 0.09, 1.1) / points;
    v.trail = [x, y, width * shape.wide[0], time - x];
    veins.push(v);
    due.push(v);
    return v;
  };
  // One step of one vein. False when it has ended.
  const advance = (v) => {
    const { shape, k } = v,
      dir = v.heading + v.side * shape.turn[k],
      cx = Math.cos(dir),
      cy = Math.sin(dir),
      n = Math.ceil(v.step / (0.8 * cell));
    let width = clamp(v.width * shape.wide[k] * lean(v.x, v.y), 0.6 * thin, 7 * thin);
    if (v.carry) width = mix(v.carry, width, smooth(0, 12, k));
    // A trunk leans outwards again after every turn.
    if (v.far > 0) v.heading -= 0.05 * Math.atan2(cy, cx);
    for (let i = 0; i < n; i++) {
      const d = v.step / n;
      v.x += d * cx;
      v.y += d * cy;
      // The veins behind the front are thick and quick, the tips feel their way.
      v.due += d * (1 + (0.8 * thin) / width);
      if (v.y < 0 || v.y >= wide) {
        v.trail.push(v.x, v.y < 0 ? -0.002 : wide + 0.002, width, v.due - v.x);
        return false;
      }
      const c = at(v.x, v.y),
        other = owner[c];
      if (other >= 0 && other !== v.id && !(other === v.parent && k < 3)) {
        const turn = Math.round((v.x - seen[3 * c]) / long) * long;
        v.trail.push(seen[3 * c] + turn, seen[3 * c + 1], width, v.due - v.x);
        return false;
      }
      if (other < 0) {
        owner[c] = v.id;
        seen.set([v.x, v.y, v.due], 3 * c);
      }
    }
    v.trail.push(v.x, v.y, width, v.due - v.x);
    const bud = shape.bud[k];
    if (Math.abs(bud) > 0.12 && veins.length < 9000) {
      const w = width * Math.abs(bud);
      if (w > 0.55 * thin) begin(v.x, v.y, dir, Math.max(thin, w), v.due + 0.01, v.id, v.kin, Math.sign(bud));
    }
    if (++v.k < points) return true;
    // A trunk goes on, outwards, until it has come round to its own beginning.
    if (v.far > 0) {
      const next = begin(
        v.x,
        v.y,
        0,
        Math.max(v.width * 0.96, 3 * thin),
        v.due,
        v.id,
        v.kin,
        -v.side,
        v.far - v.step * points,
      );
      next.heading = Math.atan2(cy, cx) - next.side * next.shape.turn[0];
      next.carry = next.trail[2] = width;
      v.onward = true;
    }
    return false;
  };
  for (let i = 0; i < trunks; i++)
    begin(
      rng() * long,
      wide * clamp((i + 0.2 + 0.6 * rng()) / trunks, 0.04, 0.96),
      0,
      thin * mix(3.6, 6.6, rng()),
      0,
      -1,
      i,
      rng() < 0.5 ? -1 : 1,
      1.5 * long,
    );
  for (const v of veins) {
    v.heading = -v.side * v.shape.turn[0];
    v.due += v.x;
  }
  let work = 0;
  function* run() {
    while (due.items.length) {
      const v = due.pop();
      if (advance(v)) due.push(v);
      if (++work % 400 === 0) yield;
    }
  }
  yield* run();
  // Where a large place stayed empty, the nearest vein puts out another one.
  const reach = Math.ceil(gap / cell);
  for (let round = 0, misses = 0; round < 1600 && misses < 60; round++) {
    const x = rng() * long,
      y = rng() * wide,
      i = Math.floor((x / long) * nx),
      j = Math.floor(y / cell);
    let best = Infinity,
      from = -1;
    for (let a = -3 * reach; a <= 3 * reach; a++)
      for (let b = -3 * reach; b <= 3 * reach; b++) {
        const row = j + b;
        if (row < 0 || row >= ny) continue;
        const c = row * nx + ((((i + a) % nx) + nx) % nx);
        if (owner[c] >= 0 && a * a + b * b < best) {
          best = a * a + b * b;
          from = c;
        }
      }
    if (from < 0 || best < reach * reach) {
      misses++;
      continue;
    }
    misses = 0;
    const px = seen[3 * from] + Math.round((x - seen[3 * from]) / long) * long,
      py = seen[3 * from + 1],
      v = veins[owner[from]];
    const born = seen[3 * from + 2] + px - seen[3 * from];
    begin(
      px,
      py,
      Math.atan2(y - py, x - px),
      thin * mix(1, 2, rng() ** 2),
      born,
      v.id,
      v.kin,
      rng() < 0.5 ? -1 : 1,
    );
    yield* run();
  }
  // Smooth ribbons through the points.
  const corners = [],
    faces = [];
  for (const v of veins) {
    const { trail } = v,
      n = trail.length / 4;
    if (n < 2) continue;
    // A thick ribbon would fold over itself in a tight bend.
    for (let pass = 0; pass < 3; pass++)
      for (let k = 0; k < 3; k++)
        for (let i = 1, last = trail[k]; i < n - 1; i++) {
          const here = trail[4 * i + k];
          trail[4 * i + k] = 0.25 * last + 0.5 * here + 0.25 * trail[4 * i + 4 + k];
          last = here;
        }
    const shift = Math.floor(trail[0] / long) * long,
      get = (i, k) => trail[4 * clamp(i, 0, n - 1) + k];
    const first = corners.length / 8;
    let count = 0;
    // Side veins set out thin from inside their mother, or both would add up to a ring.
    const [x0, y0] = trail,
      [x1, y1] = trail.slice(-4),
      root = 3 * Math.max(v.width, 1.5 * thin);
    // A trunk is full where its next piece takes over, and pointed where it begins or stops.
    const taper = (x, y) => {
      const near = v.carry ? Infinity : Math.hypot(x - x0, y - y0),
        end = v.onward ? Infinity : Math.hypot(x - x1, y - y1) * 1.4;
      return mix(v.far > 0 ? 0.15 : 0.3, 1, smooth(0, root, Math.min(near, end)));
    };
    const put = (i, f) => {
      const p = [0, 0, 0, 0],
        d = [0, 0];
      for (let k = 0; k < 4; k++) {
        const [a, b, c, e] = [get(i - 1, k), get(i, k), get(i + 1, k), get(i + 2, k)];
        p[k] =
          0.5 *
          (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - e) * f * f + (3 * b - a - 3 * c + e) * f ** 3);
        if (k < 2)
          d[k] = 0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - e) * f + 3 * (3 * b - a - 3 * c + e) * f * f);
      }
      const size = Math.hypot(d[0], d[1]) || 1;
      for (const side of [-1, 1])
        corners.push(
          p[0] - shift,
          p[1],
          -d[1] / size,
          d[0] / size,
          side,
          Math.max(0.4 * thin, p[2] * taper(p[0], p[1])),
          p[3],
          v.kin,
        );
      if (count++) {
        const q = first + 2 * count - 2;
        faces.push(q - 2, q - 1, q, q, q - 1, q + 1);
      }
    };
    for (let i = 0; i < n - 1; i++) {
      const parts = Math.max(
        1,
        Math.ceil(Math.hypot(get(i + 1, 0) - get(i, 0), get(i + 1, 1) - get(i, 1)) / 0.0035),
      );
      for (let j = 0; j < parts; j++) put(i, j / parts);
    }
    put(n - 2, 1);
    if (v.id % 60 === 59) yield;
  }
  return { corners: new Float32Array(corners), faces: new Uint32Array(faces), veins: veins.length };
}
