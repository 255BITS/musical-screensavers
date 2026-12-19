import { clamp } from './random.js';

// The camera samples the display clock, which need not fall exactly on
// a physics tick. Integrate the cruise profile in closed form. At each
// audio tick only the extra pull from the music changes. Sample the
// intervening travel without ever advancing the simulation from a draw.
export function trainMotion(start, duration, pace = 0) {
  // A loaded mail train eases into its run. Integrate a signed, zero-net
  // variation so all consists clear the same stretch of bridge on time.
  const speed = 34.91 / duration;
  const sway = Math.max(-1, Math.min(1, pace)) * 0.034;
  const ramp = Math.PI / duration;
  const inertia = 0.29;
  let anchor = start,
    extra = 0,
    velocity = 0,
    pull = 0;

  function coast(dt) {
    return pull * dt + (velocity - pull) * inertia * -Math.expm1(-dt / inertia);
  }

  return {
    update(t, air) {
      const dt = Math.max(0, t - anchor);
      extra += coast(dt);
      velocity += (pull - velocity) * -Math.expm1(-dt / inertia);
      pull = 0.044 * air.level + 0.041 * air.pulse;
      anchor += dt;
    },
    at(t) {
      const age = Math.max(0, t - start);
      const phase = ramp * Math.min(age, duration);
      const cruise =
        0.921 * age + (0.144 / ramp) * (1 - Math.cos(phase)) + (sway / (2 * ramp)) * Math.sin(phase) ** 2;
      return speed * (cruise + extra + coast(Math.max(0, t - anchor)));
    },
  };
}

// The wheelsets stay on the rails. A little compression reaches the
// tender first, then the next car in the current formation. Midrange
// rocks the cabin on its springs, with the glass and load attached.
export function suspension(stroke, position, car) {
  const u = 0.052 + 0.21 * position;
  const seat = car * 0.382;
  const front = stroke.at(0, u);
  const rear = stroke.at(0, u + 0.1);
  const sway = stroke.part(1, u, seat);
  const tap = stroke.part(2, u, seat);
  return {
    dip: 0.036 * (front + rear) - 0.015 * tap,
    pitch: 0.021 * (rear - front) + 0.012 * sway * (car % 2 ? 1 : -1),
    roll: 0.039 * sway - 0.024 * tap,
  };
}

// Enamel, cab, observation coach and mail car. Trim and window temperature
// are continuous so even two runs from the same family have different light.
export const finishes = [
  ['pine', 0x07765a, 0x9f1425, 0x184652, 0xd22333],
  ['cobalt', 0x1b4694, 0x12395a, 0x2d645d, 0xb51c37],
  ['cranberry', 0xd01a23, 0x036454, 0x164e60, 0xb81228],
  ['plum', 0x802154, 0x262c61, 0xa02e32, 0x155e53],
  ['vermilion', 0xdf3921, 0x9d1727, 0x16423b, 0x137151],
];
const index = (v, n) => Math.floor(clamp(0.5 + 0.57 * v, 0, 0.99999) * n);

// Keep the same locomotive, observation dome and cargo position on
// screens using paper cutouts and those using the three-dimensional train.
export function arrangement(code, last) {
  let style = index(code[0], finishes.length);
  if (style === last) style = (style + 1 + index(code[1], finishes.length - 1)) % finishes.length;
  const order = code[7] > 0 ? [1, 4, 2] : [2, 1, 4];
  const panorama = order[index(code[5], 3)];
  const slot = index(code[7] > 0 ? code[2] : -code[2], 4);
  order.splice(slot, 0, 3);
  return { style, order, panorama, slot, trees: code[3] > 0.06 };
}
