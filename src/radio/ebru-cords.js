// The sheet does not fly by itself: it hangs from the loft on three cords, each
// with an iron clamp, as a stage would let it down. Two hold the edge that ends
// up on top, the third the near corner of the end that is laid last. They let go
// when the line has it, and are drawn up into the dark. The heavy combs come down
// from there too, each on two cords with an iron stirrup round the beam.
import * as T from 'three';
import { Parts, metal } from '../craft.js';
import { mix } from '../random.js';
import { line } from './ebru-troupe.js';
import { pond } from './ebru.js';

const { sin, cos, min, max, PI } = Math;
const half = [pond.x * 0.985, pond.y * 0.985];
const corners = [
  [0.93, 0.95],
  [-0.93, 0.95],
  [0.93, -0.95],
];
const loft = 5.2;

function rolled([x, y], front, r, most) {
  const far = x - front;
  if (far <= 0) return [x, y, 0];
  const a = min(most, far / r),
    left = far - a * r;
  return [front + r * sin(a) + left * cos(a), y, r * (1 - cos(a)) + left * sin(a)];
}
// Where a point of the sheet is: place() of sheet() in agate.js.
export function placed([u, v], page, held, hang, clock, load, dip) {
  const p = [u * half[0], v * half[1]];
  let c;
  if (page.y > 0) c = rolled(p, mix(1.9, -1.85, page.y), 0.34, PI);
  else {
    c = rolled(p, mix(-1.9, 1.95, page.x), mix(1.3, 0.7, page.x), 1.25);
    const k = (1 - page.x) ** 3;
    c[0] -= 3.4 * k;
    c[2] += 1.2 * k;
  }
  c[2] += 0.012;
  const y = p[1] * held.w,
    z = 0.09 * sin(1.3 * p[0] + 1.1 * clock) * (1 - 0.5 * page.w) * held.w,
    s = sin(held.z),
    o = cos(held.z);
  const near = [held.x - p[0] * held.w, held.y + o * y - s * z, 1.5 + s * y + o * z];
  const x = hang - p[0] * line.scale;
  const hung = [
    x,
    line.y + 0.02 * sin(2 * p[0] + 1.3 * clock) - (half[1] - p[1]) * (0.03 + 0.03 * sin(1.7 * clock + hang) + 0.9 * load.z),
    line.z + (p[1] - half[1]) * line.scale - dip(x),
  ];
  return c.map((v, i) => mix(mix(v, near[i], page.z), hung[i], page.w));
}

export function cords(w, troupe) {
  const iron = metal(0x34363c, 0.5),
    b = new Parts(w, 6);
  const all = corners.map(() => {
    const clamp = new T.Group(),
      cord = new T.Group();
    b.soft(iron, 0, 0, 0.02, 0.05, 0.05, 0.12);
    b.ball(iron, 0, 0, 0.1, 0.02, 0.02, 0.03);
    b.bake(clamp);
    b.cyl(0x17100b, 0, 0, 0.5, 0.0065, 1, [PI / 2], 5);
    b.bake(cord);
    clamp.add(cord);
    cord.position.z = 0.1;
    cord.scale.z = loft;
    clamp.visible = false;
    w.scene.add(clamp);
    return { clamp, at: [0, 0, 0], freed: -1 };
  });
  // on: the sheet is in the air or on the water. now: the time of the marbler.
  return (on, now) => {
    const { page, held, hang, clock, load } = w.uniforms;
    all.forEach((c, i) => {
      const holds = on && (i < 2 || page.value.z < 0.25);
      if (holds) {
        c.at = placed(corners[i], page.value, held.value, hang.value, clock.value, load.value, (x) => troupe.dip(x));
        c.freed = -1;
      } else if (c.freed < 0 && c.clamp.visible) c.freed = now;
      const age = holds ? 0 : c.freed < 0 ? 9 : max(0, now - c.freed),
        up = 1.7 * age * age;
      c.clamp.visible = up < 4;
      c.clamp.position.set(c.at[0], c.at[1], c.at[2] + up);
    });
  };
}

// combs: the groups of the two combs, their beams along y. Returns what is to be
// called with the number of a comb and the length of its beam.
export function slings(w, combs) {
  const iron = metal(0x4a4c52, 0.55),
    b = new Parts(w, 6);
  const all = combs.map((comb) =>
    [-1, 1].map((side) => {
      const sling = new T.Group();
      // Two cheeks and a bridge over the beam, a ring, and the cord with its knot.
      for (const s of [-1, 1]) b.soft(iron, 0.058 * s, 0, 0.3, 0.016, 0.06, 0.1);
      b.soft(iron, 0, 0, 0.345, 0.132, 0.06, 0.016);
      b.ring(iron, 0, 0, 0.385, 0.032, 0.009, [PI / 2]);
      b.ball(0x2a1d13, 0, 0, 0.43, 0.017, 0.017, 0.03);
      b.cyl(0x2a1d13, 0, 0, 0.42 + loft / 2, 0.0085, loft, [PI / 2], 6);
      b.bake(sling);
      comb.add(sling);
      return { sling, side };
    }),
  );
  return (i, long) => {
    for (const { sling, side } of all[i]) sling.position.y = side * (long / 2 - 0.3);
  };
}
