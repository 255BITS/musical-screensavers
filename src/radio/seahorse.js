// The bones of a seahorse: one line from the neck to the tip of the tail. The
// tail is a logarithmic spiral, the curve that a Julia set is made of. Rolled up,
// the neck and trunk are a spiral too, and nothing of the animal is to be seen.
import { mix, smooth, TAU } from '../random.js';

export const cols = 256;
// Every full turn of the tail is this much smaller than the last.
export const shrink = 0.4;
const pitch = Math.log(1 / shrink) / TAU;
const trunk = 96,
  coil = 0.2,
  deg = TAU / 360;
const stretch = Math.sqrt(1 + pitch * pitch) / pitch;
const tail = coil * stretch;

// Turns of the back in degrees, over parts of the body between s and s + length.
const bends = [
  [0, 0.22, -96],
  [0.18, 0.26, -10],
  [0.38, 0.24, 66],
  [0.6, 0.16, -28],
];
const upper = 0.76;

function profile(list, s) {
  let i = 1;
  while (i < list.length - 1 && list[i][0] < s) i++;
  const [a, x] = list[i - 1],
    [b, y] = list[i];
  return mix(x, y, smooth(a, b, s));
}
const back = [
  [0, 0.054],
  [0.1, 0.044],
  [0.24, 0.056],
  [0.4, 0.07],
  [0.58, 0.044],
  [upper, 0.036],
];
const front = [
  [0, 0.05],
  [0.1, 0.05],
  [0.2, 0.09],
  [0.34, 0.128],
  [0.48, 0.096],
  [0.6, 0.05],
  [upper, 0.036],
];

// The plates of the trunk are short. Towards the coil they grow to the length
// that those of the tail have there, twelve to a turn.
const plate = 0.052,
  long = (coil * (1 - shrink ** (1 / 12)) * stretch);
const count = (s) => {
  let n = 0;
  for (let i = 0; i < 64; i++) {
    const at = ((i + 0.5) / 64) * s;
    n += s / 64 / mix(plate, long, smooth(0.46, upper, at));
  }
  return n;
};
const plates = count(upper);

// One entry per column: length of the step, how it bends in life and rolled up,
// how thick the body is on either side, the count of bony rings so far, and the
// length of the ring that it is in.
export const bones = Array.from({ length: cols }, (_, i) => {
  if (i < trunk) {
    const ds = upper / trunk,
      s = (i + 0.5) * ds;
    let open = 0;
    for (const [from, length, turn] of bends) {
      const k = (s - from) / length;
      if (k > 0 && k < 1) open += (turn * deg * (1 - Math.cos(TAU * k)) * ds) / length;
    }
    // Rolled up, the head is the heart of a second spiral.
    const shut = (ds / (s + 0.07)) * 4.6;
    return {
      ds,
      open,
      shut,
      back: profile(back, s),
      front: profile(front, s),
      ring: count(s),
      plate: mix(plate, long, smooth(0.46, upper, s)),
      left: tail + upper - s,
    };
  }
  const k = (i - trunk) / (cols - trunk),
    turns = 2.75;
  const radius = (x) => coil * shrink ** (turns * x);
  const r = radius(k),
    next = radius((i + 1 - trunk) / (cols - trunk));
  const bend = (-TAU * turns) / (cols - trunk);
  return {
    ds: (r - next) * stretch,
    open: bend,
    shut: bend,
    back: 0.18 * r,
    front: 0.18 * r,
    ring: plates + 12 * turns * k,
    plate: (r / coil) * long,
    left: r * stretch,
  };
});
// The point by which it holds on: the lowest of the coil.
export const hold = trunk + 21;
// Where the little ones sit: on the outside of the coil, each smaller by the
// same factor than the one before.
export const seats = Array.from({ length: 34 }, (_, i) => {
  const at = trunk + 3 + (i * (cols - trunk)) / (2.75 * 13);
  const k = Math.round(at);
  // Between two turns of the coil there is less room to sway: from the second
  // turn on they are a little shorter, and no head runs into the tail above it.
  return { at: k, size: (mix(0.84, 0.69, smooth(8, 12, i)) * bones[k].back) / 0.18 };
});

// Points along the line for one animal. open: 0 rolled up, 1 standing. sway bends
// the trunk, grip winds the tail. Writes x, y, heading and thickness into out.
let stand = 0;
export function pose(out, at, { open, sway = 0, grip = 0 }) {
  let x = 0,
    y = 0,
    a = 0;
  const own = pose.own;
  for (let i = 0; i < cols; i++) {
    const b = bones[i],
      k = i / trunk;
    const bend =
      i < trunk
        ? mix(b.shut, b.open, smooth(0, 1, open * 1.5 - 0.5 * (1 - k))) +
          (sway * Math.sin(TAU * k) * 3.1) / trunk
        : b.open * (1 + grip * Math.exp(-(i - trunk) / 40));
    a += 0.5 * bend;
    own[i * 3] = x;
    own[i * 3 + 1] = y;
    own[i * 3 + 2] = a;
    x += b.ds * Math.cos(a);
    y += b.ds * Math.sin(a);
    a += 0.5 * bend;
  }
  // Stand it on the point it holds on by, where the tail always runs the same way.
  const h = hold * 3,
    turn = stand - own[h + 2],
    c = Math.cos(turn),
    s = Math.sin(turn),
    ox = own[h],
    oy = own[h + 1];
  for (let i = 0; i < cols; i++) {
    const px = own[i * 3] - ox,
      py = own[i * 3 + 1] - oy;
    out[at + i * 4] = c * px - s * py;
    out[at + i * 4 + 1] = s * px + c * py;
    out[at + i * 4 + 2] = own[i * 3 + 2] + turn;
    // Rolled up, the breast is thin.
    out[at + i * 4 + 3] = i < trunk ? mix(1, 0.42 + 0.58 * open, smooth(trunk, trunk * 0.6, i)) : 1;
  }
}
pose.own = new Float64Array(cols * 3);
// Alive, the breast is upright.
pose(new Float32Array(4 * cols), 0, { open: 1 });
stand = -84 * deg - (pose.own[3 * 50 + 2] - pose.own[3 * hold + 2]);

// A similarity of the plane: z -> m z + t, and z is mirrored first if flip < 0.
export const compose = (a, b) => {
  const bx = b.mx,
    by = a.flip * b.my,
    tx = b.tx,
    ty = a.flip * b.ty;
  return {
    mx: a.mx * bx - a.my * by,
    my: a.mx * by + a.my * bx,
    tx: a.mx * tx - a.my * ty + a.tx,
    ty: a.mx * ty + a.my * tx + a.ty,
    flip: a.flip * b.flip,
  };
};
export const apply = (a, x, y) => [a.mx * x - a.my * a.flip * y + a.tx, a.mx * a.flip * y + a.my * x + a.ty];
// Where little one k sits on the coil of the animal whose pose begins at `from`.
export function perch(data, from, k) {
  const { at, size } = seats[k],
    i = from + at * 4;
  const a = data[i + 2],
    r = bones[at].back * 1.06;
  return {
    mx: -size * Math.cos(a),
    my: -size * Math.sin(a),
    tx: data[i] - r * Math.sin(a),
    ty: data[i + 1] + r * Math.cos(a),
    flip: -1,
  };
}

// How far to bend little one c of the animal on seat k, so that its snout does not
// end on the outline of the giant that carries them all.
const upright = new Float32Array(cols * 4),
  bent = new Float32Array(cols * 4);
const sways = [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2, 0.26, -0.26];
export function clearance(k, c) {
  pose(upright, 0, { open: 1 });
  const place = compose(perch(upright, 0, k), perch(upright, 0, c)),
    size = Math.hypot(place.mx, place.my);
  let best = 0,
    most = -1;
  for (const sway of sways) {
    pose(bent, 0, { open: 1, sway });
    const a = bent[2] + Math.PI + 0.2,
      [x, y] = apply(place, bent[0] + 0.33 * Math.cos(a), bent[1] + 0.33 * Math.sin(a));
    let gap = 9;
    // Between two joints as well, for a thorn is narrower than a joint is long.
    for (let q = 60; q < cols - 60; q += 0.2) {
      const i = Math.floor(q),
        f = q - i,
        between = (list, key) => mix(list[i][key], list[i + 1][key], f);
      const ring = between(bones, 'ring'),
        d = ring - Math.floor(ring) - 0.5,
        thorn = (Math.floor(ring) + 1) % 3 ? 0.23 : 0.5;
      const r = between(bones, 'back') * (1 + thorn * Math.exp(-70 * d * d)),
        dx = x - mix(upright[4 * i], upright[4 * i + 4], f),
        dy = y - mix(upright[4 * i + 1], upright[4 * i + 5], f);
      gap = Math.min(gap, (Math.hypot(dx, dy) - r) / size);
    }
    const free = Math.min(0.3, gap > 0 ? gap : -0.9 * gap) - 0.12 * Math.abs(sway);
    if (!sway && gap > 0.3) return 0;
    if (free > most + 1e-4) {
      most = free;
      best = sway;
    }
  }
  return best;
}
