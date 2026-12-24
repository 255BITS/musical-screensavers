import { clamp, mix, shuffled, smooth } from './random.js';
import { gaitAt, stepLeg } from './steam-stride.js';

// Animals of steam. Each is a skeleton of soft bones, and all of them run on
// the breath of the same engine. They face
// +x and are about two units long.
const { sin, cos, max } = Math;
export const limbs = 30;

// One bone: from, to, a radius at each end, how far behind it lies (0 or 1)
// and how loosely the steam hangs together there. A bone at less than -0.5 is
// drawn over all others, with an edge of its own.
class Skeleton {
  constructor() {
    this.line = new Float32Array(limbs * 4);
    this.girth = new Float32Array(limbs * 4);
    this.eye = [0, 0, 0.03];
    this.mouth = [0, 0, 0, 0];
  }
  start() {
    this.n = 0;
  }
  bone(a, b, ra, rb = ra, back = 0, loose = 0) {
    const k = 4 * this.n++;
    this.line.set([a[0], a[1], b[0], b[1]], k);
    this.girth.set([ra, rb, back, loose], k);
    return b;
  }
  // What is left over hides inside the last bone given.
  finish(x, y) {
    while (this.n < limbs) this.bone([x, y], [x + 0.01, y], 0.1);
  }
}
const out = ([x, y], a, l) => [x + l * sin(a), y - l * cos(a)];

function leg(s, hip, [a, b, c], [l0, l1, l2], [r0, r1, r2, r3], back) {
  const knee = s.bone(hip, out(hip, a, l0), r0, r1, back);
  const foot = s.bone(knee, out(knee, a + b, l1), r1, r2, back);
  s.bone(foot, out(foot, a + b + c, l2), r2, r3, back);
}
// Angles of one leg in a gallop. A hind leg folds the other way.
function stride(p, hind, reach = 0.78) {
  const swing = reach * sin(p),
    fold = max(0, cos(p));
  return hind
    ? [swing * 0.9 + 0.12, -0.35 - 0.95 * fold, 0.5 + 0.35 * fold]
    : [swing, -0.1 - 1.35 * fold, 0.25 - 0.5 * fold];
}

// With a stride the animals walk by the ground covered (ground, in their own
// units); without one (the paper version) they gallop in place.
function horse(s, t, recorded, ground) {
  const g = recorded && gaitAt(recorded, ground, 0.95);
  const p = g ? 4 * Math.PI * g.pose.phase : 7.2 * t,
    rock = g ? 2 * g.pose.pitch : 0.055 * sin(p + 0.7),
    bob = g ? 2 * g.tall * g.pose.rise : 0;
  const at = (x, y) => [x * cos(rock) - y * sin(rock), y * cos(rock) + x * sin(rock) + bob];
  const long = [0.4, 0.36, 0.13];
  const step = (name, mid, hip, back, radii, q, hind) =>
    g
      ? stepLeg(s, g, name, at(...hip), mid, -0.8, long, radii, back)
      : leg(s, at(...hip), stride(q, hind), long, radii, back);
  step('RH', -0.6, [-0.62, 0.02], 1, [0.2, 0.085, 0.05, 0.06], p + 0.7, true);
  step('RF', 0.45, [0.42, -0.04], 1, [0.15, 0.075, 0.045, 0.06], p + 3.5, false);
  s.bone(at(-0.5, 0.12), at(0.36, 0.08), 0.29, 0.31);
  s.bone(at(-0.62, 0.17), at(-0.5, 0.05), 0.27, 0.27);
  s.bone(at(0.38, 0.14), at(0.46, 0.06), 0.27, 0.24);
  step('LH', -0.58, [-0.6, 0.02], 0, [0.23, 0.09, 0.052, 0.066], p, true);
  step('LF', 0.47, [0.44, -0.04], 0, [0.17, 0.08, 0.05, 0.066], p + 2.8, false);
  // The head arrives after the shoulders.
  const nod = g ? 6 * g.tall * (g.late.rise - g.pose.rise) : 0.05 * sin(p + 1.6);
  const poll = at(0.86, 0.74 + nod);
  s.bone(at(0.44, 0.2), poll, 0.27, 0.14);
  s.bone(poll, [poll[0] + 0.33, poll[1] - 0.24], 0.13, 0.07);
  s.bone([poll[0] + 0.04, poll[1] - 0.09], [poll[0] + 0.29, poll[1] - 0.28], 0.1, 0.05);
  s.bone([poll[0] - 0.02, poll[1] + 0.1], [poll[0] - 0.02, poll[1] + 0.25], 0.06, 0.018);
  s.bone([poll[0] + 0.05, poll[1] + 0.09], [poll[0] + 0.08, poll[1] + 0.23], 0.055, 0.016, 1);
  for (let i = 0; i < 4; i++) {
    const root = at(0.78 - 0.13 * i, 0.82 - 0.17 * i + nod * (1 - i / 4));
    const wave = 0.1 * sin(p - 0.8 * i);
    s.bone(root, [root[0] - 0.36 - 0.05 * i, root[1] + 0.13 + wave], 0.115, 0.035, 0, 0.6);
  }
  const dock = at(-0.86, 0.3);
  const mid = s.bone(dock, [dock[0] - 0.34, dock[1] + 0.06 + 0.06 * sin(p)], 0.07, 0.12, 0, 0.35);
  s.bone(mid, [mid[0] - 0.42, mid[1] - 0.16 + 0.1 * sin(p - 0.9)], 0.12, 0.03, 0, 0.9);
  s.eye = [poll[0] + 0.1, poll[1] + 0.005, 0.027];
  s.mouth = [poll[0] + 0.37, poll[1] - 0.29, poll[0] + 0.27, poll[1] - 0.23];
  s.finish(...at(0, 0.1));
}

function stag(s, t, recorded, ground) {
  const g = recorded && gaitAt(recorded, ground, 0.9);
  const p = g ? 4 * Math.PI * g.pose.phase : 5.4 * t,
    rock = g ? 2 * g.pose.pitch : 0.075 * sin(p + 0.7),
    bob = g ? 2 * g.tall * g.pose.rise : 0;
  const at = (x, y) => [x * cos(rock) - y * sin(rock), y * cos(rock) + x * sin(rock) + bob];
  const long = [0.38, 0.38, 0.1];
  const thin = [0.14, 0.064, 0.042, 0.05];
  const step = (name, mid, hip, back, radii, q, hind) =>
    g
      ? stepLeg(s, g, name, at(...hip), mid, -0.8, long, radii, back)
      : leg(s, at(...hip), stride(q, hind, 0.95), long, radii, back);
  step('RH', -0.54, [-0.56, 0], 1, [0.17, 0.07, 0.042, 0.05], p + 0.5, true);
  step('RF', 0.39, [0.36, -0.02], 1, thin, p + 2.9, false);
  s.bone(at(-0.46, 0.12), at(0.34, 0.12), 0.2, 0.25);
  s.bone(at(-0.56, 0.12), at(-0.46, 0.06), 0.22, 0.2);
  step('LH', -0.52, [-0.54, 0], 0, [0.19, 0.075, 0.045, 0.054], p, true);
  step('LF', 0.41, [0.38, -0.02], 0, thin, p + 2.4, false);
  const poll = at(0.74, 0.7 + (g ? 6 * g.tall * (g.late.rise - g.pose.rise) : 0.03 * sin(p + 1.4)));
  s.bone(at(0.38, 0.2), poll, 0.22, 0.1);
  s.bone(at(0.5, 0.2), [poll[0] - 0.02, poll[1] - 0.18], 0.12, 0.07, 0, 0.2);
  s.bone(poll, [poll[0] + 0.3, poll[1] - 0.13], 0.112, 0.056);
  s.bone([poll[0] - 0.07, poll[1] + 0.03], [poll[0] - 0.25, poll[1] + 0.02], 0.055, 0.016);
  // Each beam sweeps back and round to the front again, with its tines before it.
  for (const back of [1, 0]) {
    const on = (x, y) => [poll[0] - 0.03 + 0.17 * back + x * (1 - 0.15 * back), poll[1] + 0.08 + y];
    const [a, b] = [on(-0.21, 0.17), on(-0.27, 0.4)],
      k = 0.7 * back;
    s.bone(on(0, 0), a, 0.055, 0.05, k);
    s.bone(a, b, 0.05, 0.042, k);
    s.bone(b, on(-0.13, 0.6), 0.042, 0.018, k);
    s.bone(on(-0.07, 0.06), on(0.13, 0.22), 0.042, 0.018, k);
    s.bone(a, on(0, 0.4), 0.042, 0.018, k);
    if (!back) s.bone(b, on(-0.43, 0.56), 0.04, 0.018);
  }
  s.bone(at(-0.74, 0.22), at(-0.9, 0.34), 0.07, 0.03, 0, 0.3);
  s.eye = [poll[0] + 0.07, poll[1] + 0.012, 0.025];
  s.mouth = [poll[0] + 0.33, poll[1] - 0.17, poll[0] + 0.22, poll[1] - 0.135];
  s.finish(...at(0, 0.1));
}

function whale(s, t) {
  const p = 2.1 * t;
  const y = (x) =>
    0.1 * sin(p + 1.7 * x) * (0.35 + 0.65 * smooth(0.6, -1.4, x)) + 0.24 * smooth(-0.4, -1.4, x);
  const spine = [0.62, 0.3, -0.05, -0.4, -0.74, -1.06, -1.34];
  const wide = [0.4, 0.47, 0.44, 0.34, 0.215, 0.12, 0.06];
  for (let i = 0; i < 6; i++)
    s.bone([spine[i], y(spine[i])], [spine[i + 1], y(spine[i + 1])], wide[i], wide[i + 1]);
  const end = [-1.34, y(-1.34)],
    beat = 0.2 * cos(p - 1.6);
  s.bone([0.6, y(0.6) + 0.04], [0.92, y(0.9) + 0.02], 0.36, 0.19);
  s.bone([0.5, y(0.5) - 0.18], [0.9, y(0.9) - 0.12], 0.25, 0.15);
  // Flukes, flippers, the small fin.
  for (const back of [0, 1]) {
    const lift = back ? 0.3 : 0.12;
    const m = [end[0] - 0.2, end[1] + lift * 0.6 + beat * 0.5 - 0.08 * (1 - back)];
    s.bone(end, m, 0.06, 0.085, back * 0.5);
    s.bone(
      m,
      [end[0] - 0.48 + 0.1 * back, end[1] + lift + 0.12 * back + beat - 0.28 * (1 - back)],
      0.085,
      0.014,
      back * 0.5,
    );
    const r = [0.34 + 0.1 * back, y(0.34) - 0.28];
    const a = -0.55 + 0.3 * sin(p + 0.6 + 0.5 * back);
    const e = out(r, a, 0.3);
    s.bone(r, e, 0.1, 0.095, back);
    s.bone(e, out(e, a - 0.35, 0.3), 0.095, 0.02, back);
  }
  s.bone([-0.5, y(-0.5) + 0.26], [-0.66, y(-0.66) + 0.37], 0.09, 0.018);
  // It breathes out what the engine breathed in.
  const jet = 0.75 + 0.25 * sin(1.6 * t);
  const hole = [0.56, y(0.56) + 0.36];
  const top = s.bone(hole, [0.55, hole[1] + 0.3 * jet], 0.04, 0.05, 0, 0.2);
  for (const side of [-1, 1]) {
    const arc = [
      [0.13, 0.14],
      [0.3, 0.13],
      [0.4, -0.05],
    ].map(([x, y]) => [top[0] + side * x, top[1] + y * jet]);
    s.bone(top, arc[0], 0.05, 0.062, 0, 0.2);
    s.bone(arc[0], arc[1], 0.062, 0.055, 0, 0.35);
    s.bone(arc[1], arc[2], 0.055, 0.02, 0, 0.5);
  }
  s.eye = [0.68, y(0.68) - 0.04, 0.036];
  s.mouth = [1.09, y(1) - 0.05, 0.66, y(0.66) - 0.17];
  s.finish(0.2, y(0.2));
}

function elephant(s, t, recorded, ground) {
  const g = recorded && gaitAt(recorded, ground, 0.75);
  const p = g ? 2 * Math.PI * g.pose.phase : 3 * t,
    bob = g ? 2 * g.tall * g.pose.rise : 0.02 * sin(2 * p);
  // Legs like columns: only the one that swings forward bends.
  const column = (hip, q, back) => {
    const a = 0.34 * sin(q),
      r = 0.93 + 0.07 * !back;
    const knee = s.bone(hip, out(hip, a, 0.4), 0.21 * r, 0.16 * r, back);
    s.bone(knee, out(knee, a - 0.6 * max(0, cos(q)), 0.42), 0.155 * r, 0.165 * r, back);
  };
  const step = (name, hip, q, back) => {
    if (!g) return column(hip, q, back);
    const r = 0.93 + 0.07 * !back;
    // Columns: the foot is the end of the second bone.
    stepLeg(s, g, name, hip, hip[0], -0.93, [0.4, 0.36, 0.07], [0.21 * r, 0.16 * r, 0.155 * r, 0.165 * r], back, -0.8);
  };
  step('RH', [-0.44, -0.14 + bob], p + 3.4, 1);
  step('RF', [0.3, -0.14 + bob], p + 5, 1);
  // The back slopes down from high shoulders.
  s.bone([-0.52, 0 + bob], [-0.14, 0.09 + bob], 0.36, 0.41);
  s.bone([-0.14, 0.09 + bob], [0.26, 0.14 + bob], 0.41, 0.37);
  step('LH', [-0.56, -0.14 + bob], p, 0);
  step('LF', [0.24, -0.14 + bob], p + 1.6, 0);
  // A high dome, a brow, and a chin well above the knees.
  const h = [0.74, 0.5 + 2 * bob];
  s.bone([0.4, 0.26 + bob], h, 0.3, 0.25);
  s.bone([h[0] - 0.08, h[1] + 0.19], [h[0] + 0.05, h[1] + 0.12], 0.21, 0.2);
  s.bone([h[0] + 0.02, h[1] - 0.12], [h[0] + 0.12, h[1] - 0.27], 0.17, 0.08);
  // The trunk swings out, up and over, as when it trumpets.
  const curl = 0.5 + 0.5 * sin(0.9 * t);
  let q = [h[0] + 0.16, h[1] - 0.06],
    r = 0.15;
  [1.25, 1.65, 2.2, 2.7, 2.9, 2.6, 2.0].forEach((a, i) => {
    q = s.bone(q, out(q, a + 0.03 * i * (curl - 0.5) + 0.05 * sin(p - i), 0.16), r, r * 0.88);
    r *= 0.88;
  });
  const tusk = s.bone([h[0] + 0.12, h[1] - 0.25], [h[0] + 0.32, h[1] - 0.4], 0.05, 0.044);
  s.bone(tusk, [h[0] + 0.53, h[1] - 0.36], 0.044, 0.014);
  // One great ear, like a fan.
  const flap = 0.05 * sin(1.3 * p);
  const ear = [h[0] - 0.2, h[1] - 0.02];
  s.bone(ear, [ear[0] - 0.2 - flap, ear[1] - 0.03], 0.2, 0.25, -1);
  s.bone([ear[0] - 0.14 - flap, ear[1] - 0.1], [ear[0] - 0.08 - flap, ear[1] - 0.4], 0.25, 0.11, -1);
  const tail = s.bone([-0.83, 0.18 + bob], [-0.98, -0.14 + 0.04 * sin(p)], 0.035, 0.026);
  s.bone(tail, [tail[0] - 0.02 + 0.03 * sin(p - 1), tail[1] - 0.16], 0.03, 0.055);
  s.eye = [h[0] + 0.11, h[1] + 0.04, 0.03];
  s.mouth = [h[0] + 0.19, h[1] - 0.3, h[0] + 0.07, h[1] - 0.24];
  s.finish(-0.1, 0.1);
}

function hare(s, t, recorded, ground) {
  const g = recorded && gaitAt(recorded, ground, 0.62);
  // How far the hind feet have come up past the fore feet, 0 to 1.
  const near_ = g && g.pose.legs,
    p = g ? 2 * Math.PI * g.pose.phase : 6 * t,
    gather = g
      ? clamp(0.5 - 0.7 * (near_[1].x + near_[3].x - near_[0].x - near_[2].x))
      : 0.5 + 0.5 * sin(p),
    air = g ? 2.5 * g.tall * g.pose.rise : 0.12 * sin(p + 1.1);
  // Stretched out in the leap, bent like a bow when the hind feet pass the fore feet.
  const hip = [mix(-0.56, -0.4, gather), air - 0.02],
    chest = [mix(0.42, 0.34, gather), air + 0.04 - 0.1 * gather],
    bow = [-0.05, air + mix(0.07, 0.19, gather)];
  // Three parts of a leg, each by its own slope: stretched, and gathered. The
  // fore paws are lifted while they come forward again.
  const limb = (from, far, near, lengths, r, back, name, mid, foot) => {
    if (g) return stepLeg(s, g, name, from, mid, -0.62, lengths, r, back, foot);
    const lag = 0.16 * back;
    const swing = lengths === short ? max(0, -cos(p + 0.16 * back)) : 0;
    const [a, b, c] = far.map((v, i) => mix(v, near[i], gather) + lag + [0.3, -0.7, -1.1][i] * swing);
    leg(s, from, [a, b - a, c - b], lengths, r, back);
  };
  const long = [0.32, 0.38, 0.27],
    short = [0.25, 0.27, 0.09];
  for (const back of [1, 0]) {
    const r = back ? [0.19, 0.09, 0.05, 0.045] : [0.23, 0.105, 0.058, 0.05];
    const side = back ? 'R' : 'L';
    limb([hip[0], hip[1] - 0.06], [-0.5, -1.35, -0.6], [0.95, -0.4, 1.3], long, r, back, side + 'H', -0.45, 0.5);
    limb(
      [chest[0] + 0.04, chest[1] - 0.08],
      [1.0, 1.25, 1.35],
      [-0.2, -0.75, -0.3],
      short,
      [0.12, 0.062, 0.045, 0.05],
      back,
      side + 'F',
      0.45,
      0,
    );
  }
  s.bone(hip, bow, 0.27, 0.235);
  s.bone(bow, chest, 0.235, 0.2);
  const h = [chest[0] + 0.31, chest[1] + 0.22 + 0.05 * gather];
  s.bone(chest, h, 0.16, 0.13);
  s.bone(h, [h[0] + 0.2, h[1] - 0.07], 0.155, 0.08);
  s.bone([h[0] + 0.06, h[1] - 0.06], [h[0] + 0.17, h[1] - 0.09], 0.1, 0.075);
  // Ears as long as the head and the neck together, laid back by the wind.
  for (const back of [1, 0]) {
    const a = -Math.PI + 0.62 + 0.25 * (1 - gather) - 0.34 * back;
    const root = [h[0] - 0.05 + 0.05 * back, h[1] + 0.1];
    const mid = out(root, a, 0.3);
    s.bone(root, mid, 0.045, 0.085, 0.8 * back);
    s.bone(mid, out(mid, a - 0.12, 0.3), 0.085, 0.022, 0.8 * back);
  }
  s.bone([hip[0] - 0.24, hip[1] + 0.13], [hip[0] - 0.3, hip[1] + 0.19], 0.1, 0.105, 0, 0.2);
  s.eye = [h[0] + 0.08, h[1] + 0.035, 0.032];
  s.mouth = [h[0] + 0.26, h[1] - 0.11, h[0] + 0.17, h[1] - 0.12];
  s.finish(...bow);
}

function mouse(s, t, recorded, ground) {
  const g = recorded && gaitAt(recorded, ground, 0.38);
  const p = g ? 2 * Math.PI * g.pose.phase : 11 * t,
    bob = g ? 3 * g.tall * g.pose.rise : 0.03 * sin(2 * p);
  const long = [0.13, 0.13, 0.09];
  const step = (name, mid, hip, back, radii, q, hind) =>
    g
      ? stepLeg(s, g, name, hip, mid, -0.5, long, radii, back)
      : leg(s, hip, stride(q, hind, 0.9), long, radii, back);
  step('RH', -0.4, [-0.42, -0.22 + bob], 1, [0.14, 0.055, 0.04, 0.045], p + 0.6, true);
  step('RF', 0.27, [0.24, -0.2 + bob], 1, [0.1, 0.05, 0.036, 0.04], p + 3.3, false);
  s.bone([-0.42, 0.02 + bob], [-0.02, 0.0 + bob], 0.36, 0.33);
  s.bone([-0.02, 0.0 + bob], [0.38, 0.06 + bob], 0.33, 0.22);
  step('LH', -0.38, [-0.4, -0.22 + bob], 0, [0.16, 0.06, 0.042, 0.05], p, true);
  step('LF', 0.29, [0.26, -0.2 + bob], 0, [0.11, 0.052, 0.038, 0.045], p + 2.8, false);
  const h = [0.6, 0.15 + 1.6 * bob];
  s.bone([0.36, 0.08 + bob], h, 0.23, 0.2);
  s.bone(h, [h[0] + 0.36, h[1] - 0.13], 0.19, 0.045);
  // Two round ears, a button of a nose, whiskers.
  s.bone([h[0] - 0.02, h[1] + 0.2], [h[0] + 0.0, h[1] + 0.32], 0.13, 0.17, 0.7);
  s.bone([h[0] - 0.14, h[1] + 0.16], [h[0] - 0.2, h[1] + 0.31], 0.13, 0.2, -0.8);
  s.bone([h[0] + 0.37, h[1] - 0.13], [h[0] + 0.38, h[1] - 0.13], 0.05, 0.05);
  for (const k of [0, 1])
    s.bone([h[0] + 0.28, h[1] - 0.12], [h[0] + 0.3 - 0.1 * k, h[1] + 0.12 - 0.4 * k], 0.013, 0.006);
  // The tail is longer than all the rest of it.
  let q = [-0.72, -0.04 + bob];
  for (let i = 0; i < 6; i++)
    q = s.bone(
      q,
      [q[0] - 0.17, q[1] + 0.05 + 0.02 * i + 0.075 * sin(0.6 * p - 0.9 * i)],
      0.05 - 0.006 * i,
      0.044 - 0.006 * i,
      0,
      0.15,
    );
  s.eye = [h[0] + 0.13, h[1] + 0.055, 0.038];
  s.mouth = [h[0] + 0.33, h[1] - 0.17, h[0] + 0.2, h[1] - 0.16];
  s.finish(-0.1, bob);
}

// The mouse comes only when it is called.
const animals = { horse, stag, whale, elephant, hare, mouse };
const menagerie = Object.keys(animals).filter((name) => name !== 'mouse');
// Around which height each is centred, and how large it is drawn.
const fit = {
  horse: [-0.09, 1.12],
  stag: [-0.4, 1.1],
  whale: [-0.12, 1.22],
  elephant: [-0.12, 1.15],
  hare: [-0.17, 1.32],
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

// A blow drives it apart; its puffs hang in the air, and gather to a mouse.
const apart = 0.75,
  gathered = 1.9;
// Which animal the steam is now. Each one pours out of the chimney, runs, and
// thins away. `line` and `girth` hold four numbers for every bone.
// recorded: a stride for each animal that walks (steam-stride.js), or nothing.
export function herd(rng, recorded = {}) {
  const now = new Skeleton(),
    next = new Skeleton();
  const line = new Float32Array(limbs * 4),
    girth = new Float32Array(limbs * 4);
  let bag = [],
    kind = null,
    born = 0,
    struck = Infinity,
    held = false,
    last = false,
    gone = Infinity;
  const blow = [0, 0];
  const draw = () => {
    if (!bag.length) {
      bag = shuffled(menagerie, rng);
      if (bag[0] === kind) bag.push(bag.shift());
    }
    return bag.shift();
  };
  const state = {
    line,
    girth,
    eye: [0, 0, 0],
    mouth: [0, 0, 0, 0],
    root: [0, 0],
    scale: 1,
    fade: 0,
    form: 0,
    age: 0,
  };
  return {
    state,
    begin(t) {
      kind = draw();
      held = last = false;
      born = t;
      gone = struck = Infinity;
    },
    // Stay as it is for as long as somebody is looking at it.
    hold(on) {
      held = on;
    },
    // Something goes through it at x, y.
    strike(t, x, y) {
      if (!kind || kind === 'mouse' || struck < Infinity || t > gone) return;
      struck = t;
      blow[0] = x;
      blow[1] = y;
    },
    // Thin away. After the last one none is to follow.
    leave(t, final = true) {
      gone = Math.min(gone, t);
      last ||= final;
    },
    // Whether the next one may come.
    over: (t) => !last && t > gone + 1.7,
    // A strong beat ends its run early.
    step(t, hit) {
      if (!kind || t < born || t > gone) return;
      if (t - struck > gathered) {
        kind = 'mouse';
        struck = Infinity;
      }
      const age = t - born;
      if (!held && struck === Infinity && (age > 10 || (age > 7.4 && hit))) gone = t;
    },
    // ground: how far it has gone, in units of its drawing.
    pose(t, ground = 0) {
      const age = (state.age = t - born);
      const thin = smooth(0, 1.3, t - gone);
      state.fade = kind ? smooth(0, 0.7, age) * (1 - thin) : 0;
      if (state.fade <= 0) return state;
      now.start();
      animals[kind](now, t, recorded[kind], ground);
      let [dy, scale] = fit[kind];
      let form = smooth(0.5, 2, age) * (1 - smooth(-0.2, 1.1, t - gone));
      let [rootX, rootY] = roots[kind];
      let who = now;
      const since = t - struck;
      if (since > 0 && since < Infinity) {
        next.start();
        animals.mouse(next, t, recorded.mouse, ground);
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
      state.scale = scale * (1 + 0.25 * thin);
      state.form = form;
      return state;
    },
  };
}
