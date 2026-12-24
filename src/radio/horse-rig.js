// The legs and trunk of a recorded stride (w.gaits) for a horse drawn in side
// view, a unit high at the withers or so. Shoulders and stifles are not
// recorded: two-bone reach places them.
import { twoBone } from './locomotion.js';

// The legs in the order the drawings take them: two fore, two hind, with the
// leg of the stride each follows (LF, RF, LH, RH) and which way the middle bends.
const order = [
  [1, -1],
  [3, -1],
  [0, 1],
  [2, 1],
];

// form: {ground: its height in the drawing, roots: four places of shoulder and
// hip, bones: [upper, lower] for each}. The recorded trunk rises a few
// centimeters; a silhouette needs more (heft).
export function rig(stride, phase, { ground, roots, bones, heft = 2 }) {
  const pose = stride.pose(phase),
    pitch = heft * pose.pitch,
    bob = heft * pose.rise,
    c = Math.cos(pitch),
    s = Math.sin(pitch);
  // Where a place on the ground is, as the moving body sees it.
  const seen = (x, y) => [c * x + s * (y - bob), c * (y - bob) - s * x];
  const legs = order.map(([i, side], n) => {
    const leg = pose.legs[i],
      root = roots[n],
      [upper, lower] = bones[n],
      knee = seen(root[0] + leg.knee[0], ground + leg.knee[1]),
      fetlock = seen(root[0] + leg.fetlock[0], ground + leg.fetlock[1]),
      reach = twoBone(root, knee, upper, lower, side);
    const got = [
      reach.middle[0] + lower * Math.sin(reach.second),
      reach.middle[1] - lower * Math.cos(reach.second),
    ];
    // Short of the knee, the whole lower leg comes along.
    return [root, reach.middle, got, [fetlock[0] + got[0] - knee[0], fetlock[1] + got[1] - knee[1]]];
  });
  // The head is heavy and arrives after the shoulders.
  const nod = heft * (stride.trunk(phase - 0.11).rise - pose.rise);
  return { legs, pitch, bob, nod };
}
