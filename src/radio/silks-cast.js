// What the ribbon turns into. Each figure is one path that starts at a foot and ends where
// silk leaves by itself: a tail, a hand, a head of hair. x goes to the right, y up from the
// floor, z to us.
import * as T from 'three';
import { TAU, clamp, smooth } from '../random.js';
import { dancer, figureOf } from './silks-dancer.js';
import { gift } from './silks-gift.js';
import { head, placed } from './silks-head.js';
import { horse } from './silks-horse.js';
import { Limb, Path, add, through } from './silks-path.js';

// A large head, its middle so far from the floor.
const scale = 1.5,
  turned = 0.72,
  tall = 2.3;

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

// A woman's head, larger than the stage: one peel from the shoulders to the crown, with
// nobody inside. The bow in her hair is the butterfly.
function* woman() {
  const to = new Path(),
    face = { at: [0, tall, 0], size: scale, turn: turned };
  const ball = yield* head(to, face, { turns: 34, per: 96, locks: 26 });
  // Three long waves that come back.
  for (let i = 0; i < 3; i++) {
    const far = 2.3 - 0.35 * i,
      drop = 0.35 + 0.42 * i;
    to.dyed(0.12 + 0.3 * i, 0);
    to.lay(
      (s) => {
        const q = 0.5 - 0.5 * cos(TAU * s),
          side = sin(TAU * s);
        return add(ball, [
          0.25 + far * q,
          -drop * q * q + 0.3 * sin(3.2 * q + i) * q + 0.12 * side,
          -0.1 * i - 0.12 * side - 0.3 * q,
        ]);
      },
      90,
      () => [0.1, 0.45, 1],
      (s) => 0.15 * smooth(0, 0.1, min(s, 1 - s) + 0.04),
      (s) => 0.5 * sin(PI * s),
    );
  }
  yield;
  const small = yield* butterfly(),
    size = 0.32,
    seat = add(placed(face)([0.86, 0.62, 0.02]), [0.05, -size * 2.3, 0.16]),
    home = add(seat, [0, 2.3, 0], size);
  to.hop(add(seat, small.path.at[small.wings[0]], size), [ball, placed(face)([0, 0.4, 0])]);
  to.join(small.path, size, seat, ...small.wings);
  to.dyed(0.3, 0);
  to.fly(
    [
      add(home, [0.3, -0.35, 0.25]),
      add(home, [0.75, -0.85, 0.3]),
      add(home, [1.35, -0.8, 0.2]),
      add(home, [2.1, -0.35, 0.1]),
    ],
    80,
    { wide: 0.12, twists: 1, loose: (s) => 0.6 * s },
  );
  return { ...figureOf(to), radius: 2.4, high: tall + 0.2, close: true, face, joints: [home, home] };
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
    joints = [0, 1, 2, 3, 4].map(() => new T.Matrix4());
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
  } else if (name === 'woman') {
    pose = spun(0.03 * on * sin(0.6 * t), on * (0.2 * sin(0.45 * t)), 0.03 * on * sin(0.5 * t));
    // Bows do not do this.
    const flap = 0.25 + on * max(0, 0.45 * sin(5.2 * t) + 0.2 * beat) * smooth(-0.2, 0.5, sin(1.1 * t));
    joints[1] = about(at[0], spun(0, -flap, 0));
    joints[2] = about(at[1], spun(0, flap, 0));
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
  woman,
  pegasus: () => horse(true),
};
// The butterfly comes back in her hair, and the dancer on the horse.
export const orders = [
  ['gift', 'butterfly', 'dancer', 'woman', 'horse'],
  ['gift', 'dancer', 'butterfly', 'horse', 'woman'],
  ['gift', 'butterfly', 'dancer', 'horse', 'woman'],
];
