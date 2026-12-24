// The legs of the steam animals from recorded strides (w.gaits), stepped by the
// ground the animal has covered. Two-bone reach puts the fetlock where the
// stride has it; a horse's strides stand in for the other animals.
import { twoBone } from './radio/locomotion.js';

const gaits = { horse: 'walk', stag: 'walk', elephant: 'walk', hare: 'gallop', mouse: 'trot' };
// Which leg of the stride each leg of a drawing follows.
const names = { LH: 0, LF: 1, RH: 2, RF: 3 };

export function strides(w) {
  return Object.fromEntries(
    Object.entries(gaits).map(([animal, gait]) => [animal, w.stride(gait)]),
  );
}

// The stride of an animal after `ground` units, a unit of its drawing being
// 1/tall of a height of its withers.
export function gaitAt(stride, ground, tall) {
  const phase = ground / (stride.length * tall);
  return { pose: stride.pose(phase), late: stride.trunk(phase - 0.11), tall };
}

// Three bones from the hip to a hoof on the ground at y = floor. foot: the angle
// of the last bone, added to the recorded pastern.
export function stepLeg(s, gait, name, hip, mid, floor, lengths, radii, back, foot = 0) {
  const [l0, l1, l2] = lengths,
    [r0, r1, r2, r3] = radii,
    leg = gait.pose.legs[names[name]],
    lean = leg.pastern + foot,
    hoof = [mid + gait.tall * leg.x, floor + gait.tall * leg.y],
    fetlock = [hoof[0] - l2 * Math.sin(lean), hoof[1] + l2 * Math.cos(lean)],
    reach = twoBone(hip, fetlock, l0, l1, 1);
  const knee = s.bone(hip, reach.middle, r0, r1, back);
  const low = s.bone(
    knee,
    [knee[0] + l1 * Math.sin(reach.second), knee[1] - l1 * Math.cos(reach.second)],
    r1,
    r2,
    back,
  );
  s.bone(low, [low[0] + l2 * Math.sin(lean), low[1] - l2 * Math.cos(lean)], r2, r3, back);
}
