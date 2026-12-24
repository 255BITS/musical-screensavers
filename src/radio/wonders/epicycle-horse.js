import { mix, smooth, TAU } from '../../random.js';
import { twoBone } from '../locomotion.js';

// The machine's horse, moved by a recorded trot (w.gaits). It runs on the spot,
// so the ground it covers is its own pace times the time: the hooves in stance go
// back exactly that fast. The shoulders, elbows and stifles are not recorded;
// two-bone reach puts them where the knee or hock can be met.
const GROUND = -0.8,
  WITHERS = 1.1,
  REACH = 0.85, // the drawn legs are a little short for the recorded stride
  // The recorded trunk rises only a few centimeters; a line drawing needs more.
  HEFT = 2.6,
  MIDDLE = [0.05, -0.02];
// Limbs 7 to 10 of the drawing, in the order the stride names its legs.
const LEG = { 7: 1, 8: 3, 9: 0, 10: 2 };
const aim = (dx, dy) => Math.atan2(dx, -dy);
const short = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function horseAct(stride, pivots, tips) {
  // Withers heights a second, taking the horse to be 1.36 m there.
  const pace = stride.speed * Math.sqrt(9.81 / 1.36);
  const rest = LEG_IDS.reduce((all, i) => {
    const joints = [...pivots[i], tips[i]];
    const bones = [0, 1, 2, 3].map((j) => {
      const dx = joints[j + 1][0] - joints[j][0],
        dy = joints[j + 1][1] - joints[j][1];
      return { long: Math.hypot(dx, dy), angle: aim(dx, dy) };
    });
    all[i] = { root: joints[0], bones };
    return all;
  }, {});
  let at = NaN,
    now;
  const frame = (t) => {
    if (t === at) return now;
    at = t;
    const phase = (t * pace) / stride.length;
    const pose = stride.pose(phase),
      late = stride.trunk(phase - 0.11);
    now = {
      phase,
      pose,
      rise: HEFT * WITHERS * pose.rise,
      pitch: HEFT * pose.pitch,
      nod: HEFT * WITHERS * (late.rise - pose.rise),
    };
    return now;
  };
  return {
    bend(i, p, t) {
      const { phase, pose, rise, pitch } = frame(t);
      // Mane and tail follow the two bounces of each stride, each lock later.
      if (i < 7) {
        const q = 2 * TAU * phase - (i < 5 ? 0.9 * i : i);
        return [0, 1, 2, 3].map((j) => (i < 5 ? 0.14 : 0.13) * Math.sin(q - 0.9 * j));
      }
      const leg = LEG[i],
        { root, bones } = rest[i],
        foot = pose.legs[leg];
      // Where the hoof stands on the ground, then as the moving body sees it.
      const x = root[0] + (i < 9 ? 0.02 : 0.06) + REACH * foot.x - MIDDLE[0],
        y = GROUND + WITHERS * foot.y - MIDDLE[1] - rise,
        c = Math.cos(pitch),
        s = Math.sin(pitch),
        hoof = [MIDDLE[0] + c * x + s * y, MIDDLE[1] + c * y - s * x];
      const long = bones[3].long,
        fetlock = [hoof[0] - long * Math.sin(foot.pastern), hoof[1] + long * Math.cos(foot.pastern)],
        knee = [
          fetlock[0] - bones[2].long * Math.sin(foot.cannon),
          fetlock[1] + bones[2].long * Math.cos(foot.cannon),
        ],
        upper = twoBone(root, knee, bones[0].long, bones[1].long, leg % 2 ? -1 : 1);
      // The cannon reaches from wherever the upper bones really got to.
      const got = [
        upper.middle[0] + bones[1].long * Math.sin(upper.second),
        upper.middle[1] - bones[1].long * Math.cos(upper.second),
      ];
      const angles = [
        upper.first,
        upper.second,
        aim(fetlock[0] - got[0], fetlock[1] - got[1]),
        foot.pastern,
      ];
      let turned = 0;
      return angles.map((angle, j) => {
        const turn = short(angle - bones[j].angle - turned);
        turned += turn;
        return turn;
      });
    },
    move(x, y, p, t) {
      const { rise, pitch, nod } = frame(t);
      const c = Math.cos(pitch),
        s = Math.sin(pitch),
        dx = x - MIDDLE[0],
        dy = y - MIDDLE[1];
      // The head is heavy: it arrives after the shoulders.
      const head = smooth(0.35, 0.95, x) * smooth(-0.05, 0.55, y);
      return [MIDDLE[0] + c * dx - s * dy, MIDDLE[1] + s * dx + c * dy + rise + mix(0, 1.8 * nod, head)];
    },
  };
}
const LEG_IDS = [7, 8, 9, 10];
