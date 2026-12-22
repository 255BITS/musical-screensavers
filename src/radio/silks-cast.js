// What the ribbon turns into. Each figure is one path that starts at a foot and ends where
// silk leaves by itself: a tail, a hand, a head of hair. x goes to the right, y up from the
// floor, z to us.
import * as T from 'three';
import { TAU, clamp, smooth } from '../random.js';
import { dancer, figureOf } from './silks-dancer.js';
import { cat } from './silks-cat.js';
import { gift } from './silks-gift.js';
import { horse } from './silks-horse.js';
import { Limb, Path, add, through } from './silks-path.js';

const { sin, cos, max, min, abs, PI } = Math;
const tube = (limb) => (v, a) => limb.at(v, a);

// A butterfly. Every wing is one spiral that runs inward along its rim.
function* butterfly() {
  const to = new Path(),
    home = [0, 2.3, 0];
  const wing = (side, { way, long, broad, at, loops, hook, tone }) => {
    const start = to.size,
      c = cos(way),
      d = sin(way);
    const seat = (u, size) => {
      const q = 0.5 - 0.5 * cos(u),
        along = long * size * q,
        over = broad * size * sin(u) * (0.25 + 0.75 * q) + hook * along * along * 0.16;
      const x = 0.08 + along * c - over * d,
        y = at + along * d + over * c;
      return add(home, [side * x, y, 0.1 * x * x * 0.4 + 0.02 * side]);
    };
    for (let i = 0; i < loops; i++) {
      to.dyed(clamp(tone + 0.19 * i), i === 1 ? 0.5 : 0);
      to.band((s) => {
        const size = 1 - i / loops;
        return [seat(TAU * s, max(0.02, size - 0.84 / loops)), seat(TAU * s, size)];
      }, 84);
    }
    to.tie(start, side > 0 ? 1 : 2, home, 0, 0.01);
  };
  const low = { way: -0.78, long: 2.0, broad: 1.06, at: 0, loops: 5, hook: -0.2, tone: 0.1 },
    high = { way: 0.6, long: 2.65, broad: 1.36, at: 0.3, loops: 7, hook: 0.3, tone: 0.02 };
  to.dyed(0.9, 0);
  const tail = [[-0.62, 0.62, 0.1], [-0.42, 0.95, 0.2], [-0.16, 1.3, 0.05], home];
  to.fly(tail, 40, { wide: 0.13, twists: 0.5, loose: (s) => 0.4 * (1 - s) });
  const first = to.size;
  wing(-1, low);
  yield;
  wing(1, low);
  const body = new Limb(
    [
      [0, 1.3, 0.05],
      [0, 2.05, 0.08],
      [0, 2.95, 0.08],
    ],
    [
      [0, 0.02, 0.02],
      [0.2, 0.08, 0.08],
      [0.55, 0.105, 0.105],
      [0.66, 0.085, 0.085],
      [0.78, 0.15, 0.15],
      [0.87, 0.08, 0.08],
      [0.93, 0.13, 0.13],
      [1, 0.02, 0.02],
    ],
    [0, 0, 1],
  );
  to.dyed(0.95, 0.5);
  to.hop(body.frame(0.02).c);
  to.coil(tube(body), 16, 32, { from: 0.02, till: 0.98 });
  yield;
  for (const side of [-1, 1]) {
    const horn = [
      [0.05, 2.95, 0.1],
      [0.3, 3.42, 0.14],
      [0.52, 3.72, 0.12],
      [0.76, 3.78, 0.1],
      [0.8, 3.62, 0.1],
    ].map(([x, y, z]) => [x * side, y, z]);
    to.dyed(0.98, 0);
    to.lay(
      (s) => through(horn, 1 - abs(2 * s - 1)),
      60,
      () => [0, 0.2, 1],
      (s) => 0.022 + 0.02 * smooth(0.15, 0, abs(s - 0.5)),
    );
  }
  to.hop([-0.06, 2.6, 0]);
  wing(-1, high);
  yield;
  wing(1, high);
  const wings = [first, to.size];
  to.dyed(0.3, 0);
  to.fly(
    [
      [0.4, 1.95, 0.35],
      [0.8, 1.25, 0.5],
      [1.5, 0.95, 0.4],
      [2.4, 1.5, 0.2],
    ],
    80,
    { wide: 0.13, twists: 1, loose: (s) => 0.7 * s },
  );
  return { ...figureOf(to), radius: 2.85, high: 2.5, joints: [home, home], wings };
}

// How they move, t seconds after they are whole: the whole figure, and its joints.
const about = ([x, y, z], turn) =>
  new T.Matrix4()
    .makeTranslation(x, y, z)
    .multiply(turn)
    .multiply(new T.Matrix4().makeTranslation(-x, -y, -z));
const spun = (x, y, z) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x, y, z));
export function moves(name, figure, t, { live = 1, beat = 0, spin = 0 } = {}) {
  const on = live * smooth(0, 2, t),
    joints = [0, 1, 2, 3, 4, 5].map(() => new T.Matrix4());
  let pose = new T.Matrix4();
  const at = figure.joints;
  if (name === 'dancer')
    pose = spun(
      0.02 * on * sin(1.7 * t),
      on * 0.3 * sin(0.7 * t) + live * TAU * spin,
      0.03 * on * sin(1.1 * t),
    );
  else if (name === 'horse') {
    const rear = on * max(0, sin(0.8 * t - 0.6)) ** 2;
    pose = about([1.1, 0.06, 0], spun(0, 0.12 * on * sin(0.5 * t), -0.2 * rear));
    joints[3] = about(at[2], spun(0, 0, on * 0.24 * sin(2.6 * t) - 0.2 * rear));
    joints[4] = about(at[3], spun(0, 0, on * (0.09 * sin(1.3 * t) + 0.08 * beat) + 0.12 * rear));
  } else if (name === 'butterfly') {
    const flap = on * (0.42 + 0.5 * sin(2.7 * t) + 0.14 * beat);
    pose = new T.Matrix4()
      .makeTranslation(0.25 * on * sin(0.6 * t), on * (0.18 * sin(0.9 * t) - 0.1 * sin(2.7 * t)), 0)
      .multiply(about([0, 2.3, 0], spun(-0.12 * on, 0.35 * on * sin(0.45 * t), 0.14 * on * sin(0.8 * t))));
    joints[1] = about(at[0], spun(0, -flap, 0));
    joints[2] = about(at[1], spun(0, flap, 0));
  } else if (name === 'cat') {
    // She waits, and pats twice; it is always a little quicker.
    const pat = on * (max(0, sin(1.15 * t - 0.9)) ** 3 * (0.6 + 0.4 * sin(9 * t)) + 0.3 * beat),
      off = new T.Matrix4().makeTranslation(
        on * (0.12 * sin(1.3 * t) + 0.2 * pat),
        on * (0.1 * sin(2.3 * t) + 0.34 * pat),
        0,
      ),
      flap = 0.3 + on * (0.42 + 0.42 * sin(7 * t) + 0.12 * beat);
    pose = spun(0, 0.1 * on * sin(0.5 * t), 0);
    joints[1] = off.clone().multiply(about(at[0], spun(0, -flap, 0)));
    joints[2] = off.clone().multiply(about(at[1], spun(0, flap, 0)));
    joints[3] = about(at[2], spun(0, 0, 0.55 * pat));
    joints[4] = about(at[3], spun(0, on * 0.08 * sin(0.9 * t), on * (0.07 * sin(1.3 * t) + 0.12 * pat)));
    joints[5] = off;
  } else if (name === 'gift') {
    const flap = on * (0.16 * sin(4 * t) + 0.2 * beat);
    pose = spun(0, 0.1 * on * sin(0.6 * t), 0);
    joints[1] = about(at[0], spun(0, -flap, 0.7 * flap));
    joints[2] = about(at[1], spun(0, flap, -0.7 * flap));
  } else {
    // It leaves the floor.
    const rise = live * smooth(1, 5, t),
      flap = on * (0.34 * sin(3.1 * t) + 0.1 * beat);
    pose = new T.Matrix4()
      .makeTranslation(0, rise * (1.7 + 0.16 * sin(3.1 * t - 1.9)), 0)
      .multiply(about([0, 2.2, 0], spun(0, 0.18 * on * sin(0.5 * t), 0.1 * on * sin(0.9 * t))));
    joints[1] = about(at[0], spun(flap, 0, 0));
    joints[2] = about(at[1], spun(-flap, 0, 0));
    joints[3] = about(at[2], spun(0, 0, on * 0.3 * sin(2.2 * t)));
    joints[4] = about(at[3], spun(0, 0, on * 0.08 * sin(1.5 * t + 1)));
  }
  return { pose, joints };
}
export const figures = {
  gift,
  dancer,
  horse: () => horse(false),
  butterfly,
  cat: function* () {
    return yield* cat(yield* butterfly());
  },
  pegasus: () => horse(true),
};
// The butterfly comes back on the tail of the cat, and the dancer on the horse.
export const orders = [
  ['gift', 'butterfly', 'dancer', 'cat', 'horse'],
  ['gift', 'dancer', 'butterfly', 'cat', 'horse'],
  ['gift', 'butterfly', 'horse', 'cat', 'dancer'],
];
