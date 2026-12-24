// The legs of the paper animals, taken from recorded strides (w.gaits). Each rig
// has two bones to a leg; two-bone reach puts the foot where the stride has its
// hoof. A horse's strides stand in for the other animals.
import { twoBone } from './locomotion.js';

// Gait and dimensionless speed, and how high the legs are drawn: the stride's
// lengths are in withers heights, this many picture units each.
const kinds = {
  horse: ['trot', 1.1, 0.9],
  stag: ['trot', 1.1, 0.85],
  hare: ['gallop', 3.2, 0.55],
  cat: ['walk', 0.5, 0.75],
  elephant: ['walk', 0.4, 0.65],
};
// The rigs list their legs fore, fore, hind, hind; strides LH, LF, RH, RF.
const follows = [1, 3, 0, 2];

export function strides(gaits) {
  return Object.fromEntries(
    Object.entries(kinds).map(([name, [gait, speed, size]]) => {
      const stride = gaits.stride(gait, speed);
      // long: picture units a cycle carries the animal; pace: a second.
      const pace = speed * Math.sqrt(9.81 / 1.36) * size;
      return [name, { stride, size, long: stride.length * size, pace }];
    }),
  );
}

const down = (x, y) => Math.atan2(x, -y);

// Which way each leg's knee was drawn, how far its foot stands from the hip.
const drawn = new WeakMap();
function legsOf(rig) {
  let legs = drawn.get(rig);
  if (!legs) {
    legs = follows.map((_, i) => {
      const upper = rig.bones[4 + 2 * i],
        lower = rig.bones[5 + 2 * i],
        a = Math.hypot(upper.b[0] - upper.a[0], upper.b[1] - upper.a[1]),
        b = Math.hypot(lower.b[0] - lower.a[0], lower.b[1] - lower.a[1]),
        miss = (side) => {
          const { middle } = twoBone(upper.a, lower.b, a, b, side);
          return Math.hypot(middle[0] - upper.b[0], middle[1] - upper.b[1]);
        };
      return {
        a,
        b,
        side: miss(1) < miss(-1) ? 1 : -1,
        first: down(upper.b[0] - upper.a[0], upper.b[1] - upper.a[1]),
        second: down(lower.b[0] - lower.a[0], lower.b[1] - lower.a[1]),
      };
    });
    drawn.set(rig, legs);
  }
  return legs;
}

// Turn the leg bones of a posed skeleton so that each foot follows the stride.
// rise: how far the body is above its standing height, in picture units.
export function stepLegs({ rig, turn, move }, { stride, size }, cycles, k, rise) {
  const pose = stride.pose(cycles);
  legsOf(rig).forEach(({ a, b, side, first, second }, i) => {
    const bone = 4 + 2 * i,
      { parent } = rig.bones[bone],
      foot = pose.legs[follows[i]],
      q = 4 * parent,
      t = move[q + 2],
      [u, v] = rig.bones[parent].a,
      dx = rig.bones[bone].a[0] - u,
      dy = rig.bones[bone].a[1] - v,
      cos = Math.cos(t),
      sin = Math.sin(t),
      hip = [move[q] + dx * cos - dy * sin, move[q + 1] + dx * sin + dy * cos];
    const end = [rig.bones[bone].a[0] + size * foot.x, -rig.foot + size * foot.y - rise];
    const reach = twoBone(hip, end, a, b, side);
    const one = reach.first - first - t,
      two = reach.second - second - t - one;
    const near = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
    turn[bone] += k * (near(one) - turn[bone]);
    turn[bone + 1] += k * (near(two) - turn[bone + 1]);
  });
}

// How far the body is thrown above its standing height, in picture units.
export const rise = ({ stride, size }, cycles) => 2 * size * stride.trunk(cycles).rise;
export const pitch = ({ stride }, cycles) => 1.5 * stride.trunk(cycles).pitch;
