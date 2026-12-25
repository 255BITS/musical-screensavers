// The legs of the paper animals, taken from recorded strides (w.gaits). Each rig
// has two bones to a leg; two-bone reach puts the foot where the stride has its
// hoof. The elephant walks as elephants did (models/gait/amble), on pillars; a
// horse's strides stand in for the other animals.
import { twoBone } from './locomotion.js';

// Gait and dimensionless speed, how high the legs are drawn (the stride's
// lengths are in withers heights, this many picture units each), and which
// network and animal where not the horse.
const kinds = {
  horse: ['trot', 1.1, 0.9],
  stag: ['trot', 1.1, 0.85],
  hare: ['gallop', 3.2, 0.55],
  cat: ['walk', 0.5, 0.75],
  elephant: ['walk', 0.275, 0.65, 'amble', 'elephant'],
};
// The rigs list their legs fore, fore, hind, hind; strides LH, LF, RH, RF.
const follows = [1, 3, 0, 2];

export function strides(gaits) {
  return Object.fromEntries(
    Object.entries(kinds).map(([name, [gait, speed, size, model, animal]]) => {
      const stride = gaits.stride(gait, speed, undefined, model, animal);
      // long: picture units a cycle carries the animal; pace: a second.
      const pace = speed * Math.sqrt(9.81 / 1.36) * size;
      const step = animal && stepOf(gaits, gaits.seed);
      return [name, { stride, size, long: stride.length * size, pace, step }];
    }),
  );
}

const down = (x, y) => Math.atan2(x, -y);
const near = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

// An elephant's leg is a pillar that turns about a place high up in the body: the
// top of it goes `root` and the knee `knee` of the foot's way, which keeps it
// straight, and a leg that is taken up goes up as a whole. lift: how high a fore
// and a hind foot get at most; fold: how much of the recorded folding is drawn.
export const pillar = { root: 0.32, knee: 0.7, lift: [0.066, 0.05], fold: 0.32 };

// A leg of a rig as it was drawn.
export function legOf(rig, i) {
  const { a: root, b: knee } = rig.bones[4 + 2 * i],
    { b: foot } = rig.bones[5 + 2 * i];
  return {
    root,
    knee,
    foot,
    first: down(knee[0] - root[0], knee[1] - root[1]),
    second: down(foot[0] - knee[0], foot[1] - knee[1]),
  };
}

// How far the lower part of a leg is folded back in the air as recorded, over
// the line from where it leaves the ground to where it comes down.
function foldOf(stride, leg, phase, { down: stands, swing }) {
  if (stands) return 0;
  const cannon = (at) => stride.read(4 * leg + 2, at),
    line = cannon(stride.on[leg] + stride.duty[leg]) * (1 - swing) + cannon(stride.on[leg]) * swing;
  return Math.min(0, near(cannon(phase) - line));
}

// The course of a step in the air, for a hind and a fore leg: {lift, fold} at an
// even row of moments from leaving the ground to landing. The marks on the films
// place a foot no closer than it is lifted, so a single painted stride wavers
// there. This is the mean of several strides of the same recorded elephant (the
// seed picks which), left and right, and the lift (at most 1) is half the way of the
// foot and half the folding of the leg, which is what lifts it and shows far better
// in the recordings.
const parts = 24;
export function stepOf(gaits, seed) {
  const { speeds } = gaits.model('amble').record.animals.elephant.gaits.walk,
    strides = [0, 1, 2, 3, 4, 5].map((k) =>
      gaits.stride('walk', kinds.elephant[1], seed + 17 * k * speeds.length, 'amble', 'elephant'),
    );
  return [0, 1].map((fore) => {
    const lift = new Float32Array(parts + 1),
      fold = new Float32Array(parts + 1);
    for (const stride of strides)
      for (const leg of [fore, fore + 2])
        for (let k = 1; k < parts; k++) {
          const phase = stride.on[leg] + stride.duty[leg] + (1 - stride.duty[leg]) * (k / parts),
            at = stride.foot(leg, phase);
          lift[k] += at.y;
          fold[k] += foldOf(stride, leg, phase, at) / (2 * strides.length);
        }
    const high = Math.max(...lift, 1e-6),
      deep = Math.min(...fold, -1e-6),
      both = lift.map((y, k) => y / high + fold[k] / deep),
      top = both.indexOf(Math.max(...both)),
      // A foot goes up once and comes down once: halfway between the two courses
      // that do and enclose this one.
      once = both.map((y, k) => {
        const near = k < top ? both.slice(k, top + 1) : both.slice(top, k + 1),
          past = k < top ? both.slice(0, k + 1) : both.slice(k);
        return (Math.min(...near) + Math.max(...past)) / 2;
      });
    return { lift: once.map((y) => y / once[top]), fold };
  });
}

// Part way through the air on such a course.
export function along(course, swing) {
  const t = Math.min(1, Math.max(0, swing)) * parts,
    k = Math.min(parts - 1, Math.floor(t));
  return course[k] + (course[k + 1] - course[k]) * (t - k);
}

// Put the two bones of a drawn leg between places for its top, its knee and its
// foot. The foot comes out exactly there; the fold moves the knee. Each bone is
// put down for itself, [x, y, angle], and the ink closes over the joint.
export function setPillar(move, i, l, root, knee, foot, fold) {
  const second = down(foot[0] - knee[0], foot[1] - knee[1]) - l.second + fold,
    u = l.knee[0] - l.foot[0],
    v = l.knee[1] - l.foot[1],
    top = [
      foot[0] + u * Math.cos(second) - v * Math.sin(second),
      foot[1] + u * Math.sin(second) + v * Math.cos(second),
    ],
    q = 4 * (4 + 2 * i);
  move.set([...root, near(down(top[0] - root[0], top[1] - root[1]) - l.first)], q);
  move.set([...top, near(second)], q + 4);
  return top;
}

// The same for a paper elephant, whose body is posed already.
export function stepPillars({ rig, move }, { stride, size, step }, cycles, k, rise) {
  follows.forEach((leg, i) => {
    const l = legOf(rig, i),
      at = stride.foot(leg, cycles),
      { parent } = rig.bones[4 + 2 * i],
      q = 4 * parent,
      cos = Math.cos(move[q + 2]),
      sin = Math.sin(move[q + 2]),
      [u, v] = rig.bones[parent].a,
      hip = [
        move[q] + (l.root[0] - u) * cos - (l.root[1] - v) * sin,
        move[q + 1] + (l.root[0] - u) * sin + (l.root[1] - v) * cos,
      ],
      { lift, fold } = step[leg % 2],
      dx = k * (l.root[0] + size * at.x - l.foot[0]),
      up = k * pillar.lift[i >> 1] * along(lift, at.swing),
      dy = up - k * rise,
      gone = [hip[0] - l.root[0], hip[1] - l.root[1]];
    setPillar(
      move,
      i,
      l,
      [hip[0] + pillar.root * dx, hip[1] + 0.5 * up],
      [l.knee[0] + 0.5 * gone[0] + pillar.knee * dx, l.knee[1] + 0.5 * gone[1] - 0.7 * k * rise + 0.8 * up],
      [l.foot[0] + dx, l.foot[1] + dy],
      k * pillar.fold * along(fold, at.swing),
    );
  });
}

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
    const end = [rig.bones[bone].a[0] + size * foot.x, -(rig.tread ?? rig.foot) + size * foot.y - rise];
    const reach = twoBone(hip, end, a, b, side);
    const one = reach.first - first - t,
      two = reach.second - second - t - one;
    turn[bone] += k * (near(one) - turn[bone]);
    turn[bone + 1] += k * (near(two) - turn[bone + 1]);
  });
}

// How far the body is thrown above its standing height, in picture units.
export const rise = ({ stride, size }, cycles) => 2 * size * stride.trunk(cycles).rise;
export const pitch = ({ stride }, cycles) => 1.5 * stride.trunk(cycles).pitch;
