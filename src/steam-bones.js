import { clamp, mix, shuffled, smooth } from './random.js';

// Animals of steam. Each is a skeleton of soft bones, so any one can melt into
// any other, and all of them run on the breath of the same engine. They face
// +x and are about two units long.
const { sin, cos, max } = Math;
export const limbs = 30;

// One bone: from, to, a radius at each end, how far behind it lies (0 or 1)
// and how loosely the steam hangs together there.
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

function horse(s, t) {
  const p = 7.2 * t,
    rock = 0.055 * sin(p + 0.7);
  const at = (x, y) => [x * cos(rock) - y * sin(rock), y * cos(rock) + x * sin(rock)];
  const long = [0.4, 0.36, 0.13];
  leg(s, at(-0.62, 0.02), stride(p + 0.7, true), long, [0.2, 0.085, 0.05, 0.06], 1);
  leg(s, at(0.42, -0.04), stride(p + 3.5, false), long, [0.15, 0.075, 0.045, 0.06], 1);
  s.bone(at(-0.5, 0.12), at(0.36, 0.08), 0.29, 0.31);
  s.bone(at(-0.62, 0.17), at(-0.5, 0.05), 0.27, 0.27);
  s.bone(at(0.38, 0.14), at(0.46, 0.06), 0.27, 0.24);
  leg(s, at(-0.6, 0.02), stride(p, true), long, [0.23, 0.09, 0.052, 0.066], 0);
  leg(s, at(0.44, -0.04), stride(p + 2.8, false), long, [0.17, 0.08, 0.05, 0.066], 0);
  const nod = 0.05 * sin(p + 1.6);
  const poll = at(0.86, 0.74 + nod);
  s.bone(at(0.44, 0.2), poll, 0.27, 0.14);
  s.bone(poll, [poll[0] + 0.33, poll[1] - 0.24], 0.13, 0.07);
  s.bone([poll[0] + 0.04, poll[1] - 0.09], [poll[0] + 0.29, poll[1] - 0.28], 0.1, 0.05);
  s.bone([poll[0] - 0.02, poll[1] + 0.1], [poll[0] - 0.02, poll[1] + 0.26], 0.05, 0.012);
  s.bone([poll[0] + 0.05, poll[1] + 0.09], [poll[0] + 0.08, poll[1] + 0.24], 0.045, 0.01, 1);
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

function stag(s, t) {
  const p = 5.4 * t,
    rock = 0.075 * sin(p + 0.7);
  const at = (x, y) => [x * cos(rock) - y * sin(rock), y * cos(rock) + x * sin(rock)];
  const long = [0.38, 0.38, 0.1];
  const thin = [0.15, 0.06, 0.034, 0.045];
  leg(s, at(-0.56, 0), stride(p + 0.5, true, 0.95), long, [0.18, 0.066, 0.036, 0.045], 1);
  leg(s, at(0.36, -0.02), stride(p + 2.9, false, 0.95), long, thin, 1);
  s.bone(at(-0.46, 0.1), at(0.34, 0.12), 0.23, 0.27);
  s.bone(at(-0.56, 0.12), at(-0.46, 0.06), 0.22, 0.2);
  leg(s, at(-0.54, 0), stride(p, true, 0.95), long, [0.2, 0.07, 0.038, 0.05], 0);
  leg(s, at(0.38, -0.02), stride(p + 2.4, false, 0.95), long, thin, 0);
  const poll = at(0.74, 0.7 + 0.03 * sin(p + 1.4));
  s.bone(at(0.38, 0.2), poll, 0.22, 0.1);
  s.bone(at(0.5, 0.2), [poll[0] - 0.02, poll[1] - 0.18], 0.13, 0.08, 0, 0.6);
  s.bone(poll, [poll[0] + 0.3, poll[1] - 0.13], 0.112, 0.056);
  s.bone([poll[0] - 0.07, poll[1] + 0.03], [poll[0] - 0.26, poll[1] + 0.09], 0.05, 0.014);
  for (const back of [0, 1]) {
    const o = [poll[0] - 0.01 + 0.09 * back, poll[1] + 0.09];
    const a = [o[0] - 0.24 + 0.14 * back, o[1] + 0.27],
      b = [a[0] - 0.02 + 0.08 * back, a[1] + 0.36];
    s.bone(o, a, 0.062, 0.054, back * 0.6);
    s.bone(a, b, 0.054, 0.03, back * 0.6);
    s.bone([a[0] + 0.05, a[1] - 0.07], [a[0] + 0.22, a[1] + 0.14], 0.05, 0.026, back * 0.6);
    s.bone(a, [a[0] - 0.21 + 0.36 * back * 0.3, a[1] + 0.16], 0.05, 0.026, back * 0.6);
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
  const top = s.bone(hole, [0.53, hole[1] + 0.42 * jet], 0.035, 0.06, 0, 0.5);
  s.bone(top, [top[0] - 0.24, top[1] + 0.12], 0.08, 0.075, 0, 0.8);
  s.bone(top, [top[0] + 0.2, top[1] + 0.13], 0.08, 0.065, 0, 0.8);
  s.bone([top[0] - 0.24, top[1] + 0.12], [top[0] - 0.42, top[1] - 0.1], 0.07, 0.025, 0, 1);
  s.bone([top[0] + 0.2, top[1] + 0.13], [top[0] + 0.36, top[1] - 0.08], 0.06, 0.02, 0, 1);
  s.eye = [0.68, y(0.68) - 0.04, 0.036];
  s.mouth = [1.09, y(1) - 0.05, 0.66, y(0.66) - 0.17];
  s.finish(0.2, y(0.2));
}

function elephant(s, t) {
  const p = 3 * t,
    bob = 0.03 * sin(2 * p);
  const step = (q, hind) => [
    0.42 * sin(q),
    -0.12 - 0.42 * max(0, cos(q)) * (hind ? 1 : -0.7) * (hind ? 1 : 1),
    0.1,
  ];
  const long = [0.36, 0.34, 0.1];
  leg(s, [-0.5, -0.12 + bob], step(p + 3.4, true), long, [0.2, 0.135, 0.115, 0.13], 1);
  leg(s, [0.34, -0.14 + bob], step(p + 0.4, true), long, [0.18, 0.13, 0.11, 0.13], 1);
  s.bone([-0.42, 0.14 + bob], [0.26, 0.18 + bob], 0.42, 0.42);
  s.bone([-0.56, 0.06 + bob], [-0.4, 0.02 + bob], 0.34, 0.36);
  leg(s, [-0.52, -0.12 + bob], step(p, true), long, [0.22, 0.145, 0.12, 0.14], 0);
  leg(s, [0.36, -0.14 + bob], step(p + 3.14, true), long, [0.19, 0.135, 0.115, 0.14], 0);
  const h = [0.72, 0.46 + 1.6 * bob];
  s.bone([0.42, 0.34 + bob], h, 0.32, 0.28);
  s.bone(h, [h[0] + 0.12, h[1] - 0.12], 0.27, 0.19);
  // The trunk goes up when it is happy.
  const curl = 0.5 + 0.5 * sin(0.9 * t);
  let q = [h[0] + 0.2, h[1] - 0.12],
    a = 0.85,
    r = 0.13;
  for (let i = 0; i < 6; i++) {
    a += 0.28 + 0.2 * curl + 0.07 * sin(p - i);
    q = s.bone(q, out(q, a, 0.175), r, r * 0.86);
    r *= 0.86;
  }
  s.bone([h[0] + 0.14, h[1] - 0.24], [h[0] + 0.42, h[1] - 0.3], 0.045, 0.014);
  const flap = 0.1 * sin(1.3 * p);
  s.bone([h[0] - 0.13, h[1] + 0.06], [h[0] - 0.33 - flap, h[1] - 0.06], 0.2, 0.29, -0.9);
  s.bone([h[0] - 0.27 - flap, h[1] - 0.12], [h[0] - 0.24 - flap, h[1] - 0.42], 0.26, 0.09, -0.9);
  s.bone([-0.84, 0.28 + bob], [-1.02, -0.06 + bob + 0.1 * sin(p)], 0.035, 0.03);
  s.eye = [h[0] + 0.12, h[1] + 0.05, 0.03];
  s.mouth = [h[0] + 0.22, h[1] - 0.29, h[0] + 0.08, h[1] - 0.27];
  s.finish(-0.1, 0.15);
}

function hare(s, t) {
  const p = 6 * t,
    gather = 0.5 + 0.5 * sin(p),
    air = 0.14 * sin(p + 1.1);
  const at = (x, y) => [x * (0.84 + 0.2 * (1 - gather)), y + air + 0.1 * gather * (1 - x * x)];
  const hip = at(-0.5, 0.02),
    chest = at(0.4, 0);
  const hind = mix(-1.25, 1.05, gather),
    fore = mix(1.35, -0.75, gather);
  for (const back of [1, 0]) {
    const lag = 0.22 * back;
    leg(
      s,
      [hip[0], hip[1] - 0.04],
      [hind + lag, -0.5 + 0.2 * gather, 0.75],
      [0.3, 0.32, 0.22],
      [0.24, 0.1, 0.062, 0.05],
      back,
    );
    leg(
      s,
      [chest[0] + 0.05, chest[1] - 0.1],
      [fore + lag, 0.1 - 0.5 * gather, 0.2],
      [0.24, 0.27, 0.1],
      [0.13, 0.065, 0.045, 0.05],
      back,
    );
  }
  s.bone(hip, at(0, 0.09), 0.32, 0.29);
  s.bone(at(0, 0.09), chest, 0.29, 0.24);
  const h = [chest[0] + 0.36, chest[1] + 0.3];
  s.bone(chest, h, 0.22, 0.17);
  s.bone(h, [h[0] + 0.2, h[1] - 0.07], 0.19, 0.1);
  s.bone([h[0] + 0.08, h[1] - 0.09], [h[0] + 0.19, h[1] - 0.1], 0.11, 0.085);
  const lay = 0.35 + 0.3 * gather;
  for (const back of [1, 0]) {
    const a = -Math.PI + 0.45 + lay + 0.24 * back,
      root = [h[0] - 0.05 + 0.04 * back, h[1] + 0.13];
    const tip = out(root, -a, 0.36);
    const mid = [root[0] - (tip[0] - root[0]), tip[1]];
    s.bone(root, mid, 0.055, 0.085, back);
    s.bone(mid, [mid[0] - 0.26, mid[1] + 0.13 + 0.05 * sin(p)], 0.085, 0.025, back);
  }
  s.bone([hip[0] - 0.3, hip[1] + 0.16], [hip[0] - 0.36, hip[1] + 0.22], 0.12, 0.11, 0, 0.3);
  s.eye = [h[0] + 0.09, h[1] + 0.04, 0.034];
  s.mouth = [h[0] + 0.28, h[1] - 0.13, h[0] + 0.19, h[1] - 0.14];
  s.finish(...at(0, 0.05));
}

function dragon(s, t) {
  const p = 2.7 * t;
  const at = (i) => {
    const x = 0.86 - 0.26 * i;
    return [x, 0.27 * sin(p + 0.82 * i) * smooth(-1, 3, i) + 0.12 * smooth(3, 0, i)];
  };
  for (let i = 0; i < 10; i++) {
    const r = (k) => 0.045 + 0.15 * sin(Math.PI * clamp(0.18 + 0.082 * k, 0, 1)) ** 1.2;
    s.bone(at(i), at(i + 1), r(i), r(i + 1));
  }
  const h = at(0);
  const j = [h[0] + 0.1, h[1] + 0.08];
  s.bone(h, j, 0.16, 0.18);
  s.bone([j[0] + 0.02, j[1] + 0.01], [j[0] + 0.42, j[1] - 0.02], 0.16, 0.075);
  const bite = 0.1 + 0.05 * sin(1.7 * t);
  s.bone([j[0] + 0.02, j[1] - 0.09], [j[0] + 0.34, j[1] - 0.14 - bite], 0.09, 0.04);
  for (const back of [0, 1]) {
    const o = [j[0] - 0.02 + 0.06 * back, j[1] + 0.14];
    const m = s.bone(o, [o[0] - 0.26, o[1] + 0.19 + 0.05 * back], 0.04, 0.03, back);
    s.bone(m, [m[0] - 0.13, m[1] + 0.2], 0.03, 0.01, back);
    const w = [j[0] + 0.42, j[1] - 0.02];
    s.bone(
      w,
      [w[0] + 0.02 + 0.12 * back, w[1] + (back ? 0.26 : -0.32) + 0.05 * sin(p * 1.3 + back)],
      0.02,
      0.008,
      back * 0.4,
    );
  }
  for (const [i, back] of [
    [3, 0],
    [7, 0],
    [2.6, 1],
    [6.6, 1],
  ]) {
    const k = Math.floor(i),
      a = at(k),
      b = at(k + 1);
    const hip = [mix(a[0], b[0], i - k), mix(a[1], b[1], i - k) - 0.1];
    const knee = s.bone(hip, out(hip, 0.5 + 0.5 * sin(p + i), 0.23), 0.085, 0.05, back);
    s.bone(knee, out(knee, 1.35 + 0.4 * sin(p + i), 0.19), 0.05, 0.05, back);
  }
  for (let i = 0; i < 2; i++) {
    const o = i ? at(10) : [j[0] - 0.12, j[1] + 0.08];
    s.bone(o, [o[0] - 0.38, o[1] + 0.06 + 0.12 * sin(p + 4 * i)], i ? 0.09 : 0.12, 0.03, 0, 1);
  }
  s.eye = [j[0] + 0.12, j[1] + 0.07, 0.032];
  s.mouth = [j[0] + 0.44, j[1] - 0.1, j[0] + 0.1, j[1] - 0.09];
  s.finish(...at(4));
}

const animals = { horse, stag, whale, elephant, hare, dragon };
const menagerie = Object.keys(animals);
// Around which height each is centred, and how large it is drawn.
const fit = {
  horse: [0.02, 1.2],
  stag: [-0.3, 1.12],
  whale: [-0.12, 1.22],
  elephant: [-0.08, 1.2],
  hare: [-0.1, 1.42],
  dragon: [0, 1.22],
};

const melt = 1.7;
// Which animal it is now, and the bones on the way from one to the next.
// `line` and `girth` hold four numbers for every bone.
export function herd(rng) {
  const now = new Skeleton(),
    next = new Skeleton();
  const line = new Float32Array(limbs * 4),
    girth = new Float32Array(limbs * 4);
  let bag = [],
    kind = null,
    coming = null,
    born = 0,
    turned = 0,
    gone = Infinity;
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
    scale: 1,
    knot: 0,
    fade: 0,
    form: 0,
    age: 0,
  };
  return {
    state,
    begin(t) {
      kind = draw();
      coming = null;
      born = turned = t;
      gone = Infinity;
    },
    // Melt away before the engine leaves.
    leave(t) {
      gone = Math.min(gone, t);
    },
    // A strong beat brings the next one early.
    step(t, hit) {
      if (!kind || t < born || t > gone) return;
      const age = t - turned;
      if (coming) {
        if (age < melt) return;
        kind = coming;
        coming = null;
        turned = t - melt * 0.5;
      } else if (age > 9.4 || (age > 6.8 && hit)) {
        coming = draw();
        turned = t;
      }
    },
    pose(t) {
      const age = (state.age = t - born);
      state.fade = kind ? smooth(0, 1.8, age) * (1 - smooth(0, 2.2, t - gone)) : 0;
      if (state.fade <= 0) return state;
      now.start();
      animals[kind](now, t);
      const q = coming ? smooth(0, melt, t - turned) : 0;
      if (coming) {
        next.start();
        animals[coming](next, t);
      }
      const other = coming ? next : now;
      const [dy, scale] = fit[kind].map((v, i) => (coming ? mix(v, fit[coming][i], q) : v));
      // While it changes it draws itself together, like a wave before it breaks.
      const knot = (state.knot = coming ? sin(Math.PI * q) : 0);
      const tie = 1 - 0.32 * knot;
      for (let k = 0; k < limbs * 4; k++) {
        line[k] = tie * (mix(now.line[k], other.line[k], q) + (k % 2) * dy);
        girth[k] = mix(now.girth[k], other.girth[k], q) * [1 + 0.25 * knot, 1 + 0.45 * knot, 1, 1][k % 4];
      }
      const at = q < 0.5 ? now : other;
      state.eye = [at.eye[0], at.eye[1] + dy, at.eye[2]];
      state.mouth = at.mouth.map((v, k) => v + (k % 2) * dy);
      state.scale = scale * (1 - 0.16 * knot);
      state.form = smooth(0.9, 3, age) * (1 - 0.9 * knot) * (1 - smooth(-0.3, 1.4, t - gone));
      return state;
    },
  };
}
