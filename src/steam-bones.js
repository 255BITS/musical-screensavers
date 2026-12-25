import { clamp, mix, shuffled, smooth } from './random.js';
import { Lag, mover, stepLeg } from './steam-stride.js';

// Animals of steam. Each is a skeleton of soft bones, and all of them run on
// the breath of the same engine. They face
// +x and are about two units long.
const { sin, cos, max } = Math;
export const limbs = 32;

// One bone: from, to, a radius at each end, how far behind it lies (0 or 1)
// and how loosely the steam hangs together there. A bone at less than -0.5 is
// drawn over all others, with an edge of its own.
class Skeleton {
  constructor() {
    this.line = new Float32Array(limbs * 4);
    this.girth = new Float32Array(limbs * 4);
    this.eye = [0, 0, 0.03];
    this.mouth = [0, 0, 0, 0];
    this.reset();
  }
  // Another animal: nothing swings on from the last one.
  reset() {
    this.lag = new Lag();
    this.hoofs = [];
    this.clock = 0;
  }
  start(dt) {
    this.n = 0;
    this.dt = dt;
    this.clock += dt;
  }
  bone(a, b, ra, rb = ra, back = 0, loose = 0) {
    const k = 4 * this.n++;
    this.line.set([a[0], a[1], b[0], b[1]], k);
    this.girth.set([ra, rb, back, loose], k);
    return b;
  }
  // A point that comes after the place it belongs to.
  trail(name, [x, y], stiff, damp) {
    return this.lag.at(name, x, y, this.dt, stiff, damp);
  }
  // What is left over hides inside the last bone given.
  finish(x, y) {
    while (this.n < limbs) this.bone([x, y], [x + 0.01, y], 0.1);
  }
}
const out = ([x, y], a, l) => [x + l * sin(a), y - l * cos(a)];
const plus = ([x, y], a, b) => [x + a, y + b];
// The trunk as it is carried: tipped about its middle, and lifted.
// What stands breathes, and shifts its weight from foot to foot.
const trunk = ({ pose, tall, calm }, { clock }) => {
  const c = cos(pose.pitch),
    s = sin(pose.pitch),
    along = 0.022 * calm * sin(0.9 * clock),
    up = tall * pose.rise + 0.012 * calm * sin(2.3 * clock);
  return (x, y) => [x * c - y * s + along, y * c + x * s + up];
};
// It looks about: a head that rises, sinks and turns while the feet stand still.
const look = ({ calm }, { clock }) => [
  calm * 0.04 * sin(0.8 * clock),
  calm * (0.05 * sin(1.1 * clock + 1) + 0.03 * sin(2.7 * clock)),
];

function horse(s, m) {
  const at = trunk(m, s),
    { fast } = m,
    floor = -0.82;
  const step = (name, mid, root, back, radii) =>
    stepLeg(s, m, name, { root: at(...root), mid, floor, back, radii, upper: [0.36, 0.38] });
  step('RH', -0.54, [-0.52, 0.1], 1, [0.22, 0.15, 0.09, 0.06, 0.075]);
  step('RF', 0.45, [0.4, 0.04], 1, [0.18, 0.115, 0.08, 0.058, 0.075]);
  s.bone(at(-0.46, 0.14), at(0.34, 0.12), 0.24, 0.27);
  s.bone(at(-0.6, 0.18), at(-0.46, 0.08), 0.25, 0.24);
  s.bone(at(0.36, 0.17), at(0.45, 0.08), 0.25, 0.21);
  step('LH', -0.52, [-0.5, 0.1], 0, [0.25, 0.16, 0.095, 0.062, 0.08]);
  step('LF', 0.47, [0.42, 0.04], 0, [0.19, 0.12, 0.085, 0.06, 0.08]);
  // The head arrives after the shoulders; at a gallop it is stretched forward.
  const poll = s.trail(
    'poll',
    plus(at(mix(0.84, 0.98, fast), mix(0.78, 0.64, fast)), ...look(m, s)),
    11,
    0.5,
  );
  s.bone(at(0.42, 0.22), poll, 0.25, 0.13);
  const nose = s.trail('nose', plus(poll, mix(0.3, 0.38, fast), mix(-0.27, -0.2, fast)), 16, 0.6);
  s.bone(poll, nose, 0.13, 0.07);
  s.bone(plus(poll, 0.04, -0.09), plus(nose, -0.04, -0.04), 0.1, 0.05);
  s.bone(plus(poll, -0.02, 0.1), plus(poll, -0.05 - 0.05 * fast, 0.25), 0.06, 0.018);
  s.bone(plus(poll, 0.05, 0.09), plus(poll, 0.05 - 0.05 * fast, 0.23), 0.055, 0.016, 1);
  // Mane and tail stream out as it gains speed, and beat after its bounds.
  for (let i = 0; i < 3; i++) {
    const root = plus(poll, -0.08 - 0.14 * i, 0.08 - 0.2 * i);
    s.bone(
      root,
      s.trail('mane' + i, plus(root, -0.28 - 0.16 * fast, 0.1 + 0.05 * fast), 8 - i, 0.35),
      0.12,
      0.035,
      0,
      0.6,
    );
  }
  const dock = at(-0.84, 0.3);
  const swish = 0.12 * m.calm * sin(1.7 * s.clock);
  const mid = s.trail('tail', plus(dock, -0.24 - 0.12 * fast + swish, -0.04 + 0.12 * fast), 9, 0.35);
  s.bone(dock, mid, 0.08, 0.13, 0, 0.35);
  s.bone(mid, s.trail('tip', plus(mid, -0.2 - 0.26 * fast, -0.3 + 0.24 * fast), 6, 0.3), 0.13, 0.03, 0, 0.9);
  s.eye = [poll[0] + 0.1, poll[1] + 0.005, 0.027];
  s.mouth = [nose[0] + 0.04, nose[1] - 0.04, nose[0] - 0.06, nose[1] + 0.02];
  s.finish(...at(0, 0.1));
}

function stag(s, m) {
  const at = trunk(m, s),
    { fast } = m,
    floor = -0.82;
  const step = (name, mid, root, back, radii) =>
    stepLeg(s, m, name, { root: at(...root), mid, floor, back, radii, upper: [0.34, 0.37] });
  step('RH', -0.5, [-0.48, 0.08], 1, [0.19, 0.125, 0.075, 0.052, 0.062]);
  step('RF', 0.37, [0.33, 0.04], 1, [0.15, 0.1, 0.068, 0.05, 0.062]);
  s.bone(at(-0.44, 0.13), at(0.3, 0.13), 0.195, 0.24);
  s.bone(at(-0.54, 0.14), at(-0.44, 0.08), 0.215, 0.195);
  step('LH', -0.48, [-0.46, 0.08], 0, [0.21, 0.135, 0.08, 0.055, 0.066]);
  step('LF', 0.39, [0.35, 0.04], 0, [0.16, 0.105, 0.072, 0.052, 0.066]);
  const poll = s.trail('poll', plus(at(mix(0.7, 0.8, fast), mix(0.74, 0.66, fast)), ...look(m, s)), 12, 0.5);
  s.bone(at(0.36, 0.2), poll, 0.21, 0.1);
  const nose = s.trail('nose', plus(poll, 0.3, -0.13), 17, 0.6);
  s.bone(poll, nose, 0.112, 0.056);
  s.bone(plus(poll, -0.07, 0.03), plus(poll, -0.25, 0.02), 0.055, 0.016);
  // Each beam sweeps back and round to the front again, with its tines before
  // it, and tips with the head.
  const tip = Math.atan2(nose[1] - poll[1], nose[0] - poll[0]) + 0.41,
    [c, d] = [cos(tip), sin(tip)];
  for (const back of [1, 0]) {
    const on = (x, y) => {
      const u = -0.03 + 0.17 * back + x * (1 - 0.15 * back),
        v = 0.08 + y;
      return plus(poll, u * c - v * d, v * c + u * d);
    };
    const [a, b] = [on(-0.21, 0.17), on(-0.27, 0.4)],
      k = 0.7 * back;
    s.bone(on(0, 0), a, 0.055, 0.05, k);
    s.bone(a, b, 0.05, 0.042, k);
    s.bone(b, on(-0.13, 0.6), 0.042, 0.018, k);
    s.bone(on(-0.07, 0.06), on(0.13, 0.22), 0.042, 0.018, k);
    if (back) continue;
    s.bone(a, on(0, 0.4), 0.042, 0.018);
    s.bone(b, on(-0.43, 0.56), 0.04, 0.018);
  }
  const dock = at(-0.7, 0.24);
  s.bone(dock, s.trail('tail', plus(dock, -0.15, 0.08 + 0.08 * fast), 12, 0.3), 0.07, 0.03, 0, 0.3);
  s.eye = [poll[0] + 0.07, poll[1] + 0.012, 0.025];
  s.mouth = [nose[0] + 0.03, nose[1] - 0.04, nose[0] - 0.08, nose[1] - 0.005];
  s.finish(...at(0, 0.1));
}

function whale(s, m) {
  const { pose } = m,
    long = 2.5,
    tilt = 1.25 * pose.pitch + s.trail('climb', [0.5 * pose.climb, 0], 1.6, 1)[0],
    c = cos(tilt),
    d = sin(tilt);
  // The whole animal rocks as the tags say; the bend of the tail grows aft.
  const at = (x, up = 0) => {
    const y =
      1.7 * long * pose.bend((1.05 - x) / long) * smooth(1, -0.9, x) + 0.12 * smooth(-0.5, -1.4, x) + up;
    return [x * c - y * d, y * c + x * d];
  };
  const spine = [0.62, 0.3, -0.05, -0.4, -0.74, -1.06, -1.34];
  const wide = [0.4, 0.47, 0.44, 0.34, 0.215, 0.12, 0.065];
  for (let i = 0; i < 6; i++) s.bone(at(spine[i]), at(spine[i + 1]), wide[i], wide[i + 1]);
  s.bone(at(0.6, 0.04), at(0.92, 0.02), 0.36, 0.19);
  s.bone(at(0.5, -0.18), at(0.9, -0.12), 0.25, 0.15);
  // The flukes give way: they come after the end of the tail.
  const end = at(-1.34),
    root = at(-1.2),
    slope = Math.atan2(end[1] - root[1], root[0] - end[0]);
  const fluke = s.trail('fluke', [end[0] - 0.44 * cos(slope), end[1] + 0.44 * sin(slope)], 9, 0.55);
  for (const back of [0, 1]) {
    const lift = back ? 0.2 : -0.12;
    const m = [mix(end[0], fluke[0], 0.45), mix(end[1], fluke[1], 0.45) + 0.5 * lift];
    s.bone(end, m, 0.07, 0.1, back * 0.5);
    s.bone(m, plus(fluke, 0.06 * back, 1.1 * lift), 0.1, 0.018, back * 0.5);
    // The flippers hold on to the air while the trunk rocks.
    const r = at(0.34 + 0.1 * back, -0.28);
    const e = plus(r, -0.2 + 0.06 * back, -0.24);
    s.bone(r, e, 0.1, 0.095, back);
    s.bone(e, s.trail('flipper' + back, plus(e, -0.24, -0.14), 5, 0.4), 0.095, 0.02, back);
  }
  s.bone(at(-0.5, 0.26), at(-0.68, 0.36), 0.09, 0.018);
  // It breathes out what the engine breathed in, once in three strokes.
  const breath = (pose.stroke + 0.2) % 3,
    jet = 0.3 + 0.75 * smooth(0, 0.35, breath) * smooth(1.5, 0.6, breath);
  const hole = at(0.56, 0.36);
  const top = s.bone(hole, plus(hole, -0.03, 0.3 * jet), 0.04, 0.05, 0, 0.2);
  for (const side of [-1, 1]) {
    const arc = [
      [0.13, 0.14],
      [0.3, 0.13],
      [0.4, -0.05],
    ].map(([x, y]) => plus(top, side * x * (0.4 + 0.6 * jet) - 0.1 * x, y * jet));
    s.bone(top, arc[0], 0.05, 0.062, 0, 0.2);
    s.bone(arc[0], arc[1], 0.062, 0.055, 0, 0.35);
    s.bone(arc[1], arc[2], 0.055, 0.02, 0, 0.5);
  }
  s.eye = [...at(0.68, -0.04), 0.036];
  s.mouth = [...at(1.09, -0.05), ...at(0.66, -0.17)];
  s.finish(...at(0.2));
}

function elephant(s, m) {
  const at = trunk(m, s),
    floor = -0.93;
  const step = (name, x, back) => {
    const r = 0.92 + 0.08 * !back;
    // Columns, with a wide round foot.
    const radii = [0.23, 0.17, 0.133, 0.125, 0.14].map((v) => v * r);
    stepLeg(s, m, name, { root: at(x, 0.02), mid: x, floor, back, radii, upper: [0.42, 0.4], column: true });
  };
  step('RH', -0.44, 1);
  step('RF', 0.36, 1);
  // The back slopes down from high shoulders.
  s.bone(at(-0.5, 0.12), at(-0.14, 0.16), 0.33, 0.38);
  s.bone(at(-0.14, 0.15), at(0.26, 0.2), 0.38, 0.36);
  step('LH', -0.56, 0);
  step('LF', 0.28, 0);
  // A high dome, a brow, and a chin well above the knees. So much head comes
  // slowly after the shoulders, and nods at every step.
  const h = s.trail('head', plus(at(0.74, 0.56), ...look(m, s)), 6.5, 0.4),
    rest = at(0.74, 0.56),
    [sway, nod] = [h[0] - rest[0], h[1] - rest[1]];
  s.bone(at(0.4, 0.32), h, 0.3, 0.25);
  s.bone(plus(h, -0.08, 0.19), plus(h, 0.05, 0.12), 0.21, 0.2);
  s.bone(plus(h, 0.02, -0.12), plus(h, 0.12, -0.27), 0.17, 0.08);
  // The trunk swings out, up and over, as when it trumpets, each piece of it
  // after the one before.
  let q = plus(h, 0.16, -0.06),
    r = 0.15;
  [1.25, 1.65, 2.2, 2.7, 2.9, 2.6, 2.0].forEach((a, i) => {
    q = s.bone(
      q,
      s.trail('trunk' + i, out(q, a - (2.5 * nod + sway) * (0.4 + 0.25 * i), 0.16), 13 - i, 0.4),
      r,
      r * 0.88,
    );
    r *= 0.88;
  });
  const tusk = s.bone(plus(h, 0.12, -0.25), plus(h, 0.32, -0.4), 0.05, 0.044);
  s.bone(tusk, plus(h, 0.53, -0.36), 0.044, 0.014);
  // One great ear, like a fan, that the steps set flapping.
  const ear = plus(h, -0.2, -0.02),
    far = s.trail('ear', plus(ear, -0.22, -0.03), 5, 0.22),
    low = s.trail('lobe', plus(ear, -0.1, -0.4), 5, 0.22);
  s.bone(ear, far, 0.2, 0.25, -1);
  s.bone([mix(ear[0], far[0], 0.7), ear[1] - 0.1], low, 0.25, 0.11, -1);
  const dock = at(-0.8, 0.24),
    tail = s.trail('tail', plus(dock, -0.12, -0.32), 6, 0.25);
  s.bone(dock, tail, 0.035, 0.026);
  s.bone(tail, s.trail('tuft', plus(tail, -0.02, -0.16), 7, 0.25), 0.03, 0.055);
  s.eye = [h[0] + 0.11, h[1] + 0.04, 0.03];
  s.mouth = [h[0] + 0.19, h[1] - 0.3, h[0] + 0.07, h[1] - 0.24];
  s.finish(...at(-0.1, 0.1));
}

function hare(s, m) {
  const at = trunk(m, s),
    { legs } = m.pose,
    floor = -0.66;
  // How far the hind feet have come up past the fore feet, 0 to 1: stretched out
  // in the leap, bent like a bow when they are.
  const gather = clamp(0.5 - 0.42 * (legs[1].x + legs[3].x - legs[0].x - legs[2].x));
  // It sits on its haunches with its chest up.
  const { sat } = m;
  const hip = at(mix(-0.52, -0.38, gather) + 0.06 * sat, 0.02 - 0.06 * gather - 0.2 * sat),
    chest = at(mix(0.42, 0.34, gather) - 0.17 * sat, 0.03 - 0.04 * gather + 0.27 * sat),
    bow = at(-0.05 - 0.04 * sat, mix(0.05, 0.22, gather) - 0.06 * sat);
  for (const back of [1, 0]) {
    const side = back ? 'R' : 'L',
      r = back ? 0.86 : 1;
    const step = (end, given) =>
      stepLeg(s, m, side + end, { floor, back, ...given, radii: given.radii.map((v) => v * r) });
    step('H', { root: hip, mid: -0.42, upper: [0.3, 0.32], radii: [0.24, 0.16, 0.085, 0.062, 0.07] });
    step('F', {
      root: plus(chest, 0, -0.08),
      mid: 0.42,
      upper: [0.2, 0.27],
      radii: [0.13, 0.095, 0.062, 0.05, 0.062],
    });
  }
  s.bone(hip, bow, 0.27, 0.225);
  s.bone(bow, chest, 0.225, 0.19);
  const h = s.trail(
    'head',
    plus(plus(chest, 0.31 - 0.13 * sat, 0.22 + 0.05 * gather + 0.05 * sat), ...look(m, s)),
    14,
    0.55,
  );
  s.bone(chest, h, 0.16, 0.13);
  s.bone(h, plus(h, 0.2, -0.07), 0.155, 0.08);
  s.bone(plus(h, 0.06, -0.06), plus(h, 0.17, -0.09), 0.1, 0.075);
  // Ears as long as the head and the neck together. They stand up while it sits,
  // the wind lays them back, and every landing throws them forward.
  for (const back of [1, 0]) {
    const turn = 0.16 * m.calm * sin(1.9 * s.clock + 2 * back) * smooth(0, 0.8, sin(0.7 * s.clock + back)),
      a = -Math.PI + mix(0.2, 0.85, m.fast) - 0.3 * back + turn;
    const root = plus(h, -0.05 + 0.05 * back, 0.1);
    const mid = s.trail('ear' + back, out(root, a, 0.3), 13, 0.35);
    s.bone(root, mid, 0.045, 0.085, 0.8 * back);
    s.bone(mid, s.trail('tip' + back, out(mid, a - 0.12, 0.3), 9, 0.3), 0.085, 0.022, 0.8 * back);
  }
  s.bone(plus(hip, -0.24, 0.13), plus(hip, -0.3, 0.19), 0.1, 0.105, 0, 0.2);
  s.eye = [h[0] + 0.08, h[1] + 0.035, 0.032];
  s.mouth = [h[0] + 0.26, h[1] - 0.11, h[0] + 0.17, h[1] - 0.12];
  s.finish(...bow);
}

function mouse(s, m) {
  const at = trunk(m, s),
    floor = -0.5;
  const step = (name, mid, root, back, radii) =>
    stepLeg(s, m, name, { root: at(...root), mid, floor, back, radii, upper: [0.2, 0.2] });
  step('RH', -0.4, [-0.4, -0.08], 1, [0.15, 0.1, 0.052, 0.042, 0.045]);
  step('RF', 0.3, [0.27, -0.12], 1, [0.1, 0.075, 0.045, 0.036, 0.042]);
  s.bone(at(-0.42, 0.04), at(-0.02, 0.02), 0.34, 0.31);
  s.bone(at(-0.02, 0.02), at(0.38, 0.06), 0.31, 0.21);
  step('LH', -0.38, [-0.38, -0.08], 0, [0.17, 0.105, 0.056, 0.044, 0.05]);
  step('LF', 0.32, [0.29, -0.12], 0, [0.11, 0.08, 0.048, 0.04, 0.046]);
  // It sits up and sniffs.
  const [ahead, up] = look(m, s),
    h = s.trail('head', plus(at(0.6 - 0.1 * m.calm, 0.15 + 0.06 * m.calm), ahead, 1.6 * up), 18, 0.5);
  s.bone(at(0.36, 0.08), h, 0.23, 0.2);
  s.bone(h, plus(h, 0.36, -0.13), 0.19, 0.045);
  // Two round ears, a button of a nose, whiskers.
  s.bone(plus(h, -0.02, 0.2), plus(h, 0, 0.32), 0.13, 0.17, 0.7);
  s.bone(plus(h, -0.14, 0.16), plus(h, -0.2, 0.31), 0.13, 0.2, -0.8);
  s.bone(plus(h, 0.37, -0.13), plus(h, 0.38, -0.13), 0.05, 0.05);
  for (const k of [0, 1]) s.bone(plus(h, 0.28, -0.12), plus(h, 0.3 - 0.1 * k, 0.12 - 0.4 * k), 0.013, 0.006);
  // The tail is longer than all the rest of it. Every piece follows the one
  // before, as long as it is and bent no further than a tail bends.
  let q = at(-0.7, -0.02),
    along = 0;
  for (let i = 0; i < 6; i++) {
    const [x, y] = s.trail('tail' + i, plus(q, -0.17, 0.05 + 0.02 * i), 13 - i, 0.7),
      turn = clamp(Math.atan2(q[1] - y, q[0] - x) - along, -0.42, 0.42);
    along += turn;
    const end = plus(q, -0.18 * cos(along), -0.18 * sin(along));
    q = s.bone(q, end, 0.05 - 0.006 * i, 0.044 - 0.006 * i, 0, 0.15);
  }
  s.eye = [h[0] + 0.13, h[1] + 0.055, 0.038];
  s.mouth = [h[0] + 0.33, h[1] - 0.17, h[0] + 0.2, h[1] - 0.16];
  s.finish(...at(-0.1, 0));
}

// The mouse comes only when it is called.
const animals = { horse, stag, whale, elephant, hare, mouse };
const menagerie = Object.keys(animals).filter((name) => name !== 'mouse');
// Around which height each is centred, and how large it is drawn.
const fit = {
  horse: [-0.2, 1.02],
  stag: [-0.52, 0.96],
  whale: [-0.12, 1.22],
  elephant: [-0.06, 1.05],
  hare: [-0.5, 1.1],
  mouse: [0.05, 1.15],
};

// Where the steam of the chimney enters it.
const roots = {
  horse: [-0.84, 0.1],
  stag: [-0.74, 0.06],
  whale: [-0.3, -0.3],
  elephant: [-0.86, 0.02],
  hare: [-0.66, 0.02],
  mouse: [-0.6, -0.1],
};

// Bones up to about so thick are legs, and are drawn firm.
const slim = { elephant: 0.26 };

// How large a puff its feet beat out of the sky.
const treads = { horse: 0.42, stag: 0.36, elephant: 0.62, hare: 0.34, mouse: 0.16 };

// A blow drives it apart; its puffs hang in the air, and gather to a mouse.
const apart = 0.75,
  gathered = 1.9;
// The animals two herds share: none is on stage twice, and each is painted once.
export function company(rng, gaits) {
  let bag = [],
    kind = null;
  return {
    movers: Object.fromEntries(Object.keys(animals).map((name) => [name, mover(gaits, name)])),
    draw() {
      if (!bag.length) {
        bag = shuffled(menagerie, rng);
        if (bag[0] === kind) bag.push(bag.shift());
      }
      return (kind = bag.shift());
    },
  };
}

// Which animal the steam is now. Each one pours out of the chimney, runs, and
// thins away. `line` and `girth` hold four numbers for every bone.
// gaits: a world's gait networks (w.gaits), which move them all.
export function herd(rng, gaits, { movers, draw } = company(rng, gaits)) {
  const now = new Skeleton(),
    next = new Skeleton();
  const line = new Float32Array(limbs * 4),
    girth = new Float32Array(limbs * 4);
  let kind = null,
    born = 0,
    struck = Infinity,
    room = Infinity,
    last = false,
    gone = Infinity,
    drawn = null,
    move = null; // what moves it
  const small = movers.mouse;
  const blow = [0, 0];
  const state = {
    line,
    girth,
    eye: [0, 0, 0],
    mouth: [0, 0, 0, 0],
    root: [0, 0],
    hoofs: [],
    struck: [],
    scale: 1,
    fade: 0,
    form: 0,
    age: 0,
    tread: 0,
    fast: 0,
    slim: 0.17,
  };
  return {
    state,
    begin(t) {
      kind = state.kind = draw();
      state.scale = fit[kind][1];
      last = false;
      room = Infinity;
      born = t;
      gone = struck = Infinity;
      drawn = null;
      move = movers[kind];
      move.begin();
      now.reset();
    },
    // Come to a stand `ahead` from here, in units of its drawing, and stay there
    // for as long as somebody is looking at it.
    hold(on, ahead = 0) {
      room = on ? ahead : Infinity;
    },
    // The least ground it needs to come to a stand, and how far it can come in so
    // many seconds.
    halt: () => move.halt(),
    range: (t, seconds) => move.range(seconds - Math.max(0, 1.4 - (t - born))),
    run: () => move.run(),
    // Something goes through it at x, y.
    strike(t, x, y) {
      if (!kind || kind === 'mouse' || struck < Infinity || t > gone) return;
      struck = t;
      blow[0] = x;
      blow[1] = y;
      small.begin();
      next.reset();
    },
    // Thin away. After the last one none is to follow.
    leave(t, final = true) {
      gone = Math.min(gone, t);
      last ||= final;
    },
    age: (t) => t - born,
    here: (t) => !!kind && kind !== 'mouse' && struck === Infinity && t < gone,
    // Whether it goes at its fastest: some never run.
    runs: () => move.running || kind === 'whale' || kind === 'elephant',
    // Whether the next one may come.
    over: (t) => !last && t > gone + 1.7,
    // How fast it goes, in units of its drawing a second. A strong beat sets it
    // running, once it is all there, and so does room running out.
    // along: how far across the sky it is, -1 to 1.
    step(t, hit, dt = 1 / 60, along = -1) {
      if (!kind || t < born) return 0;
      if (t - struck > gathered) {
        kind = 'mouse';
        move = small;
        now.lag = next.lag;
        struck = Infinity;
      }
      const age = t - born,
        wait = kind === 'hare' ? 2.2 : 3;
      if (room === Infinity && age > wait && (hit || age > 1.4 * wait || along > -0.15)) move.run();
      return move.step(dt, struck < Infinity || age < 1.4 ? 0 : room);
    },
    // ground: how far it has gone since the last picture, in units of its drawing.
    pose(t, ground = 0) {
      const age = (state.age = t - born),
        dt = clamp(drawn === null ? 0 : t - drawn, 0, 0.1);
      drawn = t;
      const thin = smooth(0, 1.3, t - gone);
      state.fade = kind ? smooth(0, 0.7, age) * (1 - thin) : 0;
      if (state.fade <= 0) return state;
      move.advance(ground);
      now.start(dt);
      animals[kind](now, move);
      let [dy, scale] = fit[kind];
      let form = smooth(1.1, 2.3, age) * (1 - smooth(-0.2, 1.1, t - gone));
      let [rootX, rootY] = roots[kind];
      let who = now;
      const since = t - struck;
      if (since > 0 && since < Infinity) {
        small.advance(ground);
        next.start(dt);
        animals.mouse(next, small);
        const [up, size] = fit.mouse,
          q = smooth(apart, gathered, since),
          far = 1 - Math.exp(-4.5 * since);
        for (let i = 0; i < limbs; i++) {
          const k = 4 * i,
            h = (0.618 * i + 0.21) % 1,
            g = (0.382 * i + 0.53) % 1;
          const x = 0.5 * (now.line[k] + now.line[k + 2]),
            y = 0.5 * (now.line[k + 1] + now.line[k + 3]);
          const a = Math.atan2(y - blow[1], x - blow[0]) + 1.4 * (h - 0.5),
            go = far * (0.25 + 0.95 * g);
          const cx = x + go * cos(a) + 0.3 * far,
            cy = y + go * sin(a) + 0.12 * far;
          for (let j = 0; j < 4; j++) {
            const from = mix(now.line[k + j] + (j % 2) * dy, (j % 2 ? cy + dy : cx) + 0.02 * (j > 1), far);
            line[k + j] = mix(from, next.line[k + j] + (j % 2) * up, q);
          }
          const puff = (0.09 + 0.15 * h) * (1 - 0.3 * smooth(0.3, 1.1, since));
          for (let j = 0; j < 4; j++)
            girth[k + j] = mix(
              mix(now.girth[k + j], j < 2 ? puff : 0.3 * (j > 2), far),
              next.girth[k + j],
              q,
            );
        }
        if (q > 0.5) who = next;
        form *= Math.max(1 - smooth(0, 0.12, since), smooth(1.5, 2, since));
        dy = who === next ? up : dy;
        scale = mix(scale, size, q);
        rootX = mix(rootX, roots.mouse[0], q);
        rootY = mix(rootY, roots.mouse[1], q);
      } else
        for (let k = 0; k < limbs * 4; k++) {
          line[k] = now.line[k] + (k % 2) * dy;
          girth[k] = now.girth[k];
        }
      state.eye = [who.eye[0], who.eye[1] + dy, who.eye[2]];
      state.mouth = who.mouth.map((v, k) => v + (k % 2) * dy);
      state.root = [rootX, rootY + dy];
      // Where its feet are, and which of them have just come down.
      const feet = (who === next ? small : move).feet;
      state.hoofs = feet ? who.hoofs.map(([x, y, down]) => [x, y + dy, down]) : [];
      if (feet) state.struck.push(...feet.struck.splice(0));
      state.tread = treads[state.kind] ?? 0;
      state.fast = move.fast;
      state.slim = slim[state.kind] ?? 0.17;
      state.scale = scale * (1 + 0.25 * thin);
      state.form = form;
      state.kind = who === next ? 'mouse' : kind;
      return state;
    },
  };
}
