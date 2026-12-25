// A swimmer of pelagic.js flies close over an animal twenty times its size, and
// a wing or a flipper can reach lower than the back under it: the ground then
// cuts it off. Nothing is moved to cure this. The swimmer is only brought
// forward in depth, along each line of sight, until no part of it lies behind
// that back: every point of it keeps its place in the picture. Plain geometry.
import { stations, RAY, WHALE, TURTLE } from './pelagic-bodies.js';
import { head } from './pelagic-turtle.js';

const { abs, max, min, sin, cos, sqrt } = Math;
const sat = (x) => min(1, max(0, x)),
  smooth = (x) => x * x * (3 - 2 * x);

// The turtle's head is a solid; its top is found once, from above.
const AX = 12,
  AZ = 50,
  WIDE = 0.165,
  Z0 = 0.42,
  LONG = 0.74; // neck to beak
let crown;
export function findCrown() {
  if (crown) return;
  crown = new Float32Array(AX * AZ).fill(-9);
  for (let i = 0; i < AX; i++)
    for (let k = 0; k < AZ; k++) {
      let y = 0.24;
      while (y > -0.02 && head((i / (AX - 1)) * WIDE, y, Z0 + (k / (AZ - 1)) * LONG) > 0) y -= 0.003;
      if (y > -0.02) crown[i * AZ + k] = y;
    }
}
function skull(x, z) {
  if (x >= WIDE || z < Z0 || z > Z0 + LONG) return -9;
  const u = min(AX - 1.001, (x / WIDE) * (AX - 1)),
    v = min(AZ - 1.001, ((z - Z0) / LONG) * (AZ - 1)),
    i = u | 0,
    k = v | 0,
    a = i * AZ + k,
    b = a + AZ,
    near = crown[a] + (crown[a + 1] - crown[a]) * (v - k),
    off = crown[b] + (crown[b + 1] - crown[b]) * (v - k);
  return near + (off - near) * (u - i);
}

// The strokes (pelagic-stroke.js) and which of the two each animal here is.
let beat = null;
const rayBeat = (one, angle) => beat.at(false, one, angle),
  turtleBeat = (one, angle) => beat.at(true, one, angle),
  turtleLift = (one, how, w) => -w * 0.03 * turtleBeat(one, how - 0.9);
const heave = (z, how, w) => w * (0.13 * sin(how - 2.4 * (1 - z)) * sat((0.35 - z) / 1.2) ** 2 - 0.024 * sin(how - 4.42));
const flap = (u, v, how, w, one) => w * (0.62 * u ** 1.7 * rayBeat(one, how - 2.4 * u - 0.7 * v + 0.5) + 0.13 * u * u);
const borne = (how, w, one) => -w * 0.075 * rayBeat(one, how - 2.3);
const lead = (u) => 0.55 - 0.8 * u ** 2.05 - 0.05 * sat((u - 0.15) / 0.06),
  trail = (u) => -0.27 - 0.47 * (1 - u) ** 2.3;

// The height of the back at (x, z), in the units of that animal; -9 beside it.
export function backOf(kind, x, z, how, w, strokes, one = 0) {
  beat = strokes ?? beat;
  x = abs(x);
  if (kind === RAY) {
    const u = x / 1.32;
    if (u >= 1) return -9;
    const front = lead(u),
      rear = min(trail(u), front - 0.003),
      c = (2 * z - front - rear) / (front - rear);
    if (abs(c) >= 1) return -9;
    const thick = 0.1 * Math.exp(-((u * 3.7) ** 2)) + 0.034 * (1 - u) + 0.0025;
    return thick * (1 + 0.45 * c) * sqrt(1 - c * c) + flap(u, 0.6 - z, how, w, one) + borne(how, w, one);
  }
  if (kind === WHALE) {
    if (z >= 1 || z <= -0.86) return -9;
    let i = 0;
    while (i < stations.length - 2 && z < stations[i + 1][0]) i++;
    const a = stations[i],
      b = stations[i + 1],
      f = sat((a[0] - z) / (a[0] - b[0])),
      wide = a[3] + (b[3] - a[3]) * f;
    if (x >= wide) return -9;
    const c = (x / wide) ** (1 / 0.86);
    return (a[1] + (b[1] - a[1]) * f) * sqrt(1 - c * c) + heave(z, how, w);
  }
  const r = sqrt((x / 0.62) ** 2 + (z / (z > 0 ? 0.68 : 0.76)) ** 2),
    round = min(1, r ** (1 / 0.93)),
    shell = r < 1 ? 0.27 * sqrt(1 - round * round) ** 1.55 : -9;
  // The head nods.
  const k = sat((z - 0.45) / 0.6);
  return max(shell, skull(x, z) + 0.05 * w * sin(how - 0.8) * k * k) + turtleLift(one, how, w);
}
// Nothing on a back stands higher than this.
const top = [0.85, 0.34, 0.3];

// Points over the outline of a swimmer in its own units, at this moment of its
// stroke, after the shapes in pelagic-bodies.js and pelagic-turtle.js.
const points = new Float64Array(3 * 128);
let count = 0;
function add(x, y, z) {
  points[count++] = x;
  points[count++] = y;
  points[count++] = z;
}
const wing = [0.05, 0.12, 0.2, 0.3, 0.48, 0.64, 0.78, 0.9, 1];
const chords = [0, 0.25, 0.5, 0.75, 1];
const spine = [0.93, 0.69, 0.4, 0.05, -0.4, -0.74];
// The arm inside the front flipper, and the hind paddle: x, z, half width.
const arm = [
  [0.42, 0.44, 0.13],
  [0.58, 0.44, 0.115],
  [0.72, 0.38, 0.11],
  [0.84, 0.31, 0.1],
  [0.95, 0.18, 0.09],
  [1.05, 0.05, 0.075],
  [1.17, -0.2, 0.035],
];
const paddle = [
  [0.36, -0.66, 0.085],
  [0.44, -0.86, 0.1],
  [0.45, -0.97, 0.07],
];
function outline(kind, how, w, one) {
  count = 0;
  if (kind === RAY) {
    const lift = borne(how, w, one);
    for (let i = 0; i < wing.length; i++) {
      const u = wing[i],
        front = lead(u),
        rear = min(trail(u), front - 0.003);
      for (let k = 0; k < 5; k++) {
        const z = front + (rear - front) * chords[k],
          f = flap(u, 0.6 - z, how, w, one),
          x = 1.32 * u * (1 - 0.24 * f * f);
        add(x, f + lift, z);
        add(-x, f + lift, z);
      }
    }
    // Under the middle of the body, from mouth to tail.
    for (let z = 0.53; z > -0.7; z -= 0.2) add(0, flap(0, 0.6 - z, how, w, one) + lift - 0.072, z);
    add(0, lift + 0.13, 0.1);
    add(0.2, lift - 0.11, 0.81);
    add(-0.2, lift - 0.11, 0.81);
    add(0, lift, -1.95);
    return;
  }
  if (kind === WHALE) {
    for (let i = 0; i < spine.length; i++) {
      const z = spine[i];
      let s = 0;
      while (s < stations.length - 2 && z < stations[s + 1][0]) s++;
      const a = stations[s],
        lift = heave(z, how, w);
      add(0, a[2] + lift, z);
      add(0, a[1] + lift, z);
      add(a[3], lift, z);
      add(-a[3], lift, z);
    }
    const bend = w * 0.34 * sin(0.5 * how);
    for (let i = 2; i <= 10; i++) {
      const k = i / 10,
        dy = -0.36 - bend * k,
        dz = -0.42 - 0.3 * k,
        long = (0.66 * k) / sqrt(0.6084 + dy * dy + dz * dz),
        x = 0.15 + 0.78 * long,
        y = -0.1 + dy * long,
        z = 0.43 + dz * long,
        chord = (0.15 - 0.055 * k) * sqrt(max(0, 1 - k ** 5));
      for (let side = -1; side <= 1; side += 2) {
        add(side * x, y + heave(z, how, w), z);
        add(side * x, y + heave(z - chord, how, w), z - chord);
      }
    }
    const tilt = -w * 0.5 * cos(how - 4.4),
      lift = heave(-0.84, how, w);
    for (let x = -0.4; x <= 0.41; x += 0.2) {
      const u = abs(x) / 0.4,
        z = -0.92 - 0.3 * u ** 1.35 + 0.82,
        y = 0.005 - 0.03 * u * u;
      // As the shader turns it, about the root of the tail.
      add(x, cos(tilt) * y - sin(tilt) * z + lift, sin(tilt) * y + cos(tilt) * z - 0.82);
    }
    return;
  }
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < arm.length; i++) {
      const [ax, az, r] = arm[i];
      // The front edge, the middle and the trailing edge of the blade.
      for (let e = -1; e <= 1; e++) {
        const z = az + e * r,
          u = max(0, ax - 0.4),
          a = w * turtleBeat(one, how - 1.7 * u),
          b = w * beat.speed(true, one, how - 1.7 * u),
          lift = (a * 0.56 + 0.02) * u + 0.3 * a * u * u;
        add(
          side * (ax - (0.32 * lift * lift) / (u + 0.12)),
          -0.035 + lift + (z - 0.42 + 0.75 * u * u) * 0.5 * b * sat(u / 0.5),
          z - 0.2 * b * u,
        );
      }
    }
    // The shader numbers them 3 and 4, on the side before mirroring.
    const n = side > 0 ? 3 : 4,
      a = sin(0.5 * how + n * 1.6);
    for (let i = 0; i < paddle.length; i++) {
      const [px, pz, r] = paddle[i],
        u = max(0, -0.5 - pz);
      for (let e = -1; e <= 1; e += 2)
        add(side * (px + e * r + 0.18 * w * cos(0.5 * how + n) * u), -0.04 + 0.35 * w * a * u, pz);
    }
    add(side * 0.6, 0, 0);
    add(side * 0.4, -0.06, 0.4);
  }
  add(0, -0.1, 0);
  add(0, -0.08, 1.08);
  add(0, 0.16, 0.9);
  const lift = turtleLift(one, how, w);
  for (let i = 1; i < count; i += 3) points[i] += lift;
}

// The lowest place of its wing on one side, at this moment of the stroke.
const lowly = [0, 0, 0];
export function lowest(kind, how, w, strokes, one, side) {
  beat = strokes;
  outline(kind, how, w, one);
  lowly[1] = 9;
  for (let i = 0; i < count; i += 3)
    if (side * points[i] > 0.45 && points[i + 1] < lowly[1]) for (let k = 0; k < 3; k++) lowly[k] = points[i + k];
  return lowly;
}

// The height at which a swimmer clears the back below through all of its stroke,
// at STOPS places along its way over it, in the units of the one below.
// way: from x, z to x, z.
const STOPS = 12;
export function over(kind, ground, rel, way, spare, strokes) {
  const [x0, z0, x1, z1, , low] = way,
    need = new Float64Array(STOPS + 1).fill(-9);
  beat = strokes;
  for (let one = 0; one < 2; one++)
    for (let a = 0; a < 14; a++) {
      outline(kind, (a / 14) * 4 * Math.PI, 1.08, one);
      for (let g = 0; g <= STOPS; g++) {
        const x = x0 + ((x1 - x0) * g) / STOPS,
          z = z0 + ((z1 - z0) * g) / STOPS;
        for (let i = 0; i < count; i += 3)
          need[g] = max(need[g], backOf(ground, x + rel * points[i], z + rel * points[i + 2], 0, 0) - rel * points[i + 1]);
      }
    }
  // An even way: no lower than either side of it needs.
  const height = need.map((_, g) => {
    const end = smooth(g / STOPS),
      free = max(need[max(0, g - 1)], need[g], need[min(STOPS, g + 1)]);
    return max(low * end - (1 - end), rel * spare + free);
  });
  for (let k = 0; k < 2; k++) {
    const h = Float64Array.from(height);
    for (let g = 0; g <= STOPS; g++) height[g] = 0.25 * h[max(0, g - 1)] + 0.5 * h[g] + 0.25 * h[min(STOPS, g + 1)];
  }
  return (go) => {
    const u = sat(go) * STOPS,
      g = min(STOPS - 1, u | 0),
      f = u - g,
      p = height[max(0, g - 1)],
      a = height[g],
      b = height[g + 1],
      q = height[min(STOPS, g + 2)];
    return a + 0.5 * f * (b - p + f * (2 * p - 5 * a + 4 * b - q + f * (3 * (a - b) + q - p)));
  };
}

// How much of the way from the eye to a point is clear of the back: 1 if all.
function sight(kind, how, w, one, cx, cy, cz, x, y, z, spare) {
  const high = top[kind] + spare;
  if (y >= high) return 1;
  const from = cy > high ? (cy - high) / (cy - y) : 0;
  let clear = from;
  for (let i = 1; i <= 16; i++) {
    let t = from + ((1 - from) * i) / 16;
    if (cy + (y - cy) * t >= backOf(kind, cx + (x - cx) * t, cz + (z - cz) * t, how, w, beat, one) + spare) {
      clear = t;
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const mid = 0.5 * (clear + t);
      if (cy + (y - cy) * mid >= backOf(kind, cx + (x - cx) * mid, cz + (z - cz) * mid, how, w, beat, one) + spare) clear = mid;
      else t = mid;
    }
    return clear;
  }
  return 1;
}

// The share of its distance from the eye at which a swimmer must be drawn to lie
// wholly before the back below: 1 where nothing is in the way. `rel` is its size
// and (x, y, z) its place, `eye` the eye, all in the units of the one below.
export function before(kind, how, w, rel, x, y, z, ground, groundHow, groundW, eye, strokes, one = 0, groundOne = 0) {
  beat = strokes;
  if (y - rel * 0.9 > top[ground]) return 1;
  outline(kind, how, w, one);
  // Come forward a little before the first part would be touched.
  const spare = 0.2 * rel;
  let s = 1;
  for (let i = 0; i < count; i += 3)
    s = min(
      s,
      sight(
        ground,
        groundHow,
        groundW,
        groundOne,
        eye.x,
        eye.y,
        eye.z,
        x + rel * points[i],
        y + rel * points[i + 1],
        z + rel * points[i + 2],
        spare,
      ),
    );
  // And a little more, for what lies between the points.
  return s < 1 ? 0.94 * s : 1;
}
