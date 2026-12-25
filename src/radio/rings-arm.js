import * as T from 'three';
import { pivot, reach } from './rings-record.js';
import { Rig, of, worn } from './rings-rig.js';

const high = 0.74;
const { sin, cos, PI, sqrt } = Math;
const { steel, paint, rust, bare, cable, amber, hot, pane, pale } = of;
const ground = (d) => -1.3 + sqrt(1.42 ** 2 - d * d); // of the moon under it

// The line of the boom, bent once as every tonearm is.
const line = new T.CatmullRomCurve3(
  [
    [0.1, 0, 0],
    [-1.4, 0.03, 0],
    [-2.8, 0.03, 0.12],
    [-3.9, 0, 0.36],
    [-4.8, -0.06, 0.34],
    [-5.45, -0.14, 0.12],
    [-5.9, -0.22, 0.02],
  ].map((p) => new T.Vector3(...p)),
);

// What is bolted to the moon: a footing, legs with anchors, and the few huts of
// those who look after it.
function footing(seed) {
  const b = new Rig(seed);
  b.tube([0, -0.02, 0], [0, 0.17, 0], 0.56, steel, { r1: 0.46, sides: 12 });
  b.tube([0, 0.17, 0], [0, 0.205, 0], 0.5, rust, { sides: 28 });
  b.tube([0, 0.205, 0], [0, 0.26, 0], 0.43, bare, { sides: 28 });
  for (let i = 0; i < 28; i++) {
    const a = (i * PI) / 14;
    b.box([0.465 * cos(a), 0.235, 0.465 * sin(a)], [0.05, 0.05, 0.034], steel, { turn: [0, -a, 0], edge: 0.004 });
  }
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * PI) / 7 + 0.3,
      d = 0.92 + 0.1 * sin(5 * i),
      y = ground(d);
    const on = (r, h, off = 0) => [r * cos(a) - off * sin(a), h, r * sin(a) + off * cos(a)];
    b.tube(on(0.46, 0.11, 0.05), on(d, y + 0.04, 0.03), 0.026, steel);
    b.tube(on(0.46, 0.11, -0.05), on(d, y + 0.04, -0.03), 0.026, steel);
    b.tube(on(0.52, 0.0), on(d - 0.02, y + 0.05), 0.018, bare);
    for (let k = 1; k < 4; k++) {
      const t = k / 4,
        r = 0.46 + (d - 0.46) * t,
        h = 0.11 + (y - 0.07) * t;
      b.tube(on(r, h, 0.045), on(r, h, -0.045), 0.012, steel, { sides: 5 });
    }
    b.box(on(d, y + 0.015), [0.17, 0.05, 0.17], i % 3 ? steel : rust, { turn: [0, -a, 0.5] });
    b.cable(on(0.5, 0.16, 0.02), on(d + 0.17, ground(d + 0.17), 0.09), 0.006);
    if (i % 2) b.warn(on(d, y + 0.075), 0.026);
  }
  // Huts, tanks, a mast for messages, and pipes between them.
  const hut = (a, d, size, kind, lean = 0) =>
    b.put([d * cos(a), ground(d) + size[1] * 0.42, d * sin(a)], [0, -a + lean, -0.62 * d], () => {
      b.box([0, 0, 0], size, kind, { edge: 0.01 });
      b.box([0, 0.1 * size[1], 0], [size[0] * 1.012, 0.022, size[2] * 0.72], pane, { edge: 0.001 });
      b.box([0, size[1] * 0.56, 0], [size[0] * 0.7, 0.03, size[2] * 0.6], steel);
      b.clutter([0, 0, 0], size, 1, 1, 6, 0.045);
      b.clutter([0, 0, 0], size, 0, 1, 4, 0.04);
    });
  hut(1.75, 0.86, [0.19, 0.12, 0.3], paint, 0.2);
  hut(1.28, 0.93, [0.15, 0.1, 0.17], rust, -0.3);
  hut(2.5, 0.83, [0.16, 0.15, 0.2], steel);
  hut(0.2, 0.94, [0.17, 0.1, 0.24], paint);
  hut(4.5, 0.9, [0.2, 0.12, 0.26], paint);
  for (const [a, d] of [
    [2.13, 0.8],
    [2.27, 0.86],
  ]) {
    const y = ground(d);
    b.tube([d * cos(a), y - 0.02, d * sin(a)], [d * cos(a), y + 0.17, d * sin(a)], 0.052, rust, { sides: 14 });
    b.tube([d * cos(a), y + 0.17, d * sin(a)], [d * cos(a), y + 0.2, d * sin(a)], 0.052, steel, { r1: 0.02, sides: 14 });
  }
  const m = [0.98 * cos(1.52), ground(0.98), 0.98 * sin(1.52)];
  b.tube(m, [m[0], m[1] + 0.52, m[2]], 0.009, steel, { r1: 0.004 });
  b.warn([m[0], m[1] + 0.53, m[2]], 0.02);
  for (const h of [0.28, 0.4]) b.tube([m[0] - 0.05, m[1] + h, m[2]], [m[0] + 0.05, m[1] + h, m[2]], 0.004, steel);
  return b;
}

// What turns: the engine house between two trunnions.
function house(seed) {
  const b = new Rig(seed);
  b.tube([0, 0.26, 0], [0, 0.31, 0], 0.4, steel, { sides: 24 });
  b.box([0.16, 0.35, 0], [1.0, 0.08, 0.68], steel);
  b.box([0.36, 0.49, 0.03], [0.5, 0.21, 0.4], pale, { edge: 0.018, front: [0.8, 0.94] });
  b.box([0.44, 0.61, 0.02], [0.26, 0.05, 0.28], rust);
  b.clutter([0.36, 0.49, 0.03], [0.5, 0.21, 0.4], 2, 1, 14, 0.07);
  b.clutter([0.36, 0.49, 0.03], [0.5, 0.21, 0.4], 2, -1, 12, 0.07);
  b.clutter([0.36, 0.5, 0.03], [0.5, 0.21, 0.4], 1, 1, 10, 0.06);
  // The cab hangs out on one side, to see the needle.
  b.box([-0.28, 0.46, 0.37], [0.24, 0.16, 0.15], pale, { edge: 0.016, front: [0.78, 0.9] });
  b.box([-0.33, 0.475, 0.37], [0.16, 0.05, 0.154], pane, { edge: 0.001, front: [0.9, 0.93] });
  b.box([-0.26, 0.55, 0.37], [0.2, 0.02, 0.17], steel);
  for (const s of [-1, 1]) {
    // Trunnions.
    b.box([0, 0.56, 0.27 * s], [0.2, 0.42, 0.06], steel, { edge: 0.014 });
    b.tube([-0.3, 0.38, 0.27 * s], [-0.05, 0.7, 0.27 * s], 0.022, steel);
    b.tube([0.3, 0.38, 0.27 * s], [0.05, 0.7, 0.27 * s], 0.022, steel);
    b.tube([0, high, 0.225 * s], [0, high, 0.335 * s], 0.085, bare, { sides: 18 });
    b.tube([0, high, 0.335 * s], [0, high, 0.36 * s], 0.055, rust, { sides: 12 });
    // Railing.
    for (let i = 0; i < 9; i++) {
      const x = -0.32 + i * 0.12;
      b.tube([x, 0.39, 0.33 * s], [x, 0.48, 0.33 * s], 0.0045, bare, { sides: 4 });
    }
    b.tube([-0.32, 0.48, 0.33 * s], [0.64, 0.48, 0.33 * s], 0.0045, bare, { sides: 4 });
  }
  // Two stacks and the drum on which the hoist is wound.
  for (const z of [-0.1, 0.1]) b.tube([0.55, 0.58, z], [0.6, 0.8, z], 0.032, rust, { r1: 0.026, sides: 10 });
  b.tube([-0.3, 0.45, -0.13], [-0.3, 0.45, 0.17], 0.075, cable, { sides: 14 });
  for (const z of [-0.14, 0.18]) b.tube([-0.3, 0.45, z - 0.012], [-0.3, 0.45, z + 0.012], 0.105, rust, { sides: 16 });
  b.warn([0.64, 0.42, 0.33], 0.03);
  b.warn([0.64, 0.42, -0.33], 0.03);
  return b;
}

// What tips as well: boom, mast, cables, the weight, and the head with the needle.
function boom(seed) {
  const b = new Rig(seed);
  const at = (t) => line.getPointAt(t);
  const size = (t) => [0.3 - 0.15 * t, 0.27 - 0.13 * t];
  const frames = b.girder(at, size, 30, { chord: 0.015, brace: 0.0085, web: pale });
  // A conduit through the middle, a line of lamps, and slack cables below.
  for (let i = 0; i < 20; i++) {
    const p = at(i / 20),
      q = at((i + 1) / 20);
    b.tube([p.x, p.y - 0.03, p.z], [q.x, q.y - 0.03, q.z], 0.092 - 0.036 * (i / 20), pale, { sides: 12 });
    if (i % 4 === 2) b.tube([p.x, p.y - 0.03, p.z], [p.x + 0.35 * (q.x - p.x), p.y - 0.03 + 0.35 * (q.y - p.y), p.z + 0.35 * (q.z - p.z)], 0.106 - 0.036 * (i / 20), rust, { sides: 12 });
  }
  for (const [i, j, k, sag] of [
    [2, 8, 0, 0.1],
    [8, 13, 0, 0.07],
    [13, 19, 0, 0.09],
    [19, 25, 0, 0.06],
    [4, 11, 1, 0.12],
    [11, 17, 1, 0.08],
    [17, 24, 1, 0.09],
  ])
    b.cable(frames[i][k], frames[j][k], 0.0065, sag);
  for (const [i, long, kind] of [
    [6, 0.2, paint],
    [12, 0.15, rust],
    [18, 0.17, paint],
    [23, 0.12, steel],
  ]) {
    const [x, y, z] = frames[i][3];
    b.box([x, y + 0.02, z + 0.06], [long, 0.07, 0.1], kind, { edge: 0.008 });
    b.clutter([x, y + 0.02, z + 0.06], [long, 0.07, 0.1], 1, 1, 4, 0.04);
  }
  for (const i of [9, 16, 22, 27]) {
    const [x, y, z] = frames[i][2];
    b.tube([x, y, z], [x, y + 0.045, z], 0.006, steel);
    b.warn([x, y + 0.055, z], 0.022);
  }
  // The mast that carries it all, and its stays.
  const top = [0.16, 0.86, 0];
  for (const s of [-1, 1]) {
    b.tube([0, 0, 0.2 * s], [top[0], top[1], 0.05 * s], 0.026, steel);
    b.tube([0.34, 0.02, 0.17 * s], [top[0], top[1], 0.05 * s], 0.017, steel);
    b.tube([0, 0, 0.1 * s], [0, 0, 0.225 * s], 0.07, bare, { sides: 16 });
    b.cable([top[0], top[1], 0.05 * s], frames[11][s < 0 ? 3 : 2], 0.0075);
    b.cable([top[0], top[1], 0.05 * s], frames[20][s < 0 ? 3 : 2], 0.0075);
    b.cable([top[0], top[1], 0.05 * s], [1.36, 0.16, 0.16 * s], 0.0075);
  }
  for (let i = 1; i < 5; i++) {
    const t = i / 5,
      z = 0.2 - 0.15 * t;
    b.tube([top[0] * t, top[1] * t, -z], [top[0] * t, top[1] * t, z], 0.011, steel, { sides: 5 });
    b.tube([top[0] * t, top[1] * t, i % 2 ? z : -z], [0.34 - 0.18 * t, top[1] * t, i % 2 ? -z : z], 0.008, steel, { sides: 5 });
  }
  b.tube([top[0], top[1], -0.09], [top[0], top[1], 0.09], 0.045, rust, { sides: 14 });
  b.tube([top[0], top[1], 0], [top[0], top[1] + 0.17, 0], 0.006, steel);
  b.warn([top[0], top[1] + 0.18, 0], 0.028);
  // The weight: a rock out of the belt, in iron.
  b.girder((t) => new T.Vector3(0.05 + 1.0 * t, 0, 0), () => [0.28, 0.24], 5, { chord: 0.02, brace: 0.011 });
  b.box([1.08, 0, 0], [0.09, 0.5, 0.5], steel, { edge: 0.02 });
  b.box([1.0, 0, 0], [0.07, 0.36, 0.38], rust, { edge: 0.015 });
  b.clutter([1.08, 0, 0], [0.09, 0.5, 0.5], 0, -1, 12, 0.07);
  b.boulder([1.5, 0.0, 0], 0.43, [1.08, 0.94, 0.98]);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + PI / 4,
      on = (x, r) => [x, r * cos(a), r * sin(a)];
    b.pipe([on(1.06, 0.32), on(1.22, 0.45), on(1.6, 0.47), on(1.84, 0.33), on(1.93, 0.13)], 0.021, i % 2 ? rust : steel, 1.4);
  }
  b.box([1.95, 0, 0], [0.05, 0.24, 0.24], rust, { edge: 0.012 });
  b.warn([1.985, 0, 0], 0.03);
  for (const x of [1.36, 1.62])
    for (let i = 0; i < 16; i++) {
      const p = (i * PI) / 8,
        q = p + PI / 8,
        r = 0.452;
      b.tube([x, r * cos(p), r * sin(p)], [x, r * cos(q), r * sin(q)], 0.009, cable, { sides: 5 });
    }
  // The head: a pressure hull slung between two rails, ribbed and piped, with
  // eyes in front and a carrier for the needle below.
  b.put([-reach, -0.33, 0], [0, 0.12, 0.09], () => {
    b.tube([0.52, 0.06, -0.13], [0.52, 0.06, 0.13], 0.05, steel, { sides: 14 });
    b.tube([0.56, 0.06, 0], [0.36, 0.03, 0], 0.062, steel, { r1: 0.09, sides: 14 });
    b.tube([0.38, 0.03, 0], [-0.16, 0.02, 0], 0.092, pale, { sides: 20 });
    b.tube([-0.16, 0.02, 0], [-0.34, 0.005, 0], 0.092, steel, { r1: 0.05, sides: 20 });
    b.tube([-0.34, 0.005, 0], [-0.39, 0.0, 0], 0.056, bare, { r1: 0.05, sides: 16 });
    b.box([-0.4, 0.012, 0.012], [0.03, 0.03, 0.044], steel, { edge: 0.004 });
    b.box([-0.37, -0.034, -0.02], [0.05, 0.022, 0.03], rust, { edge: 0.003 });
    for (const [x, kind, r] of [
      [0.33, rust, 0.104],
      [0.25, steel, 0.1],
      [0.17, steel, 0.1],
      [0.03, rust, 0.104],
      [-0.06, steel, 0.1],
      [-0.15, bare, 0.102],
    ])
      b.tube([x + 0.01, 0.024, 0], [x - 0.01, 0.024, 0], r, kind, { sides: 20 });
    b.box([0.1, 0.123, 0], [0.4, 0.016, 0.075], steel, { edge: 0.004 });
    b.clutter([0.1, 0.123, 0], [0.4, 0.016, 0.075], 1, 1, 22, 0.026);
    b.box([0.1, 0.045, 0.094], [0.03, 0.028, 0.004], pane, { edge: 0.0005 });
    for (const s of [-1, 1]) {
      // Rails and their brackets, a bundle of pipes, fins that shed heat.
      b.box([0.08, -0.03, 0.135 * s], [0.78, 0.026, 0.022], steel, { edge: 0.005 });
      b.box([0.08, 0.055, 0.128 * s], [0.62, 0.016, 0.016], rust, { edge: 0.004 });
      for (let i = 0; i < 9; i++) {
        const x = 0.42 - 0.085 * i;
        b.tube([x, -0.03, 0.135 * s], [x - 0.0425, 0.055, 0.128 * s], 0.006, steel, { sides: 5 });
        b.tube([x - 0.085, -0.03, 0.135 * s], [x - 0.0425, 0.055, 0.128 * s], 0.006, steel, { sides: 5 });
      }
      for (const x of [0.3, -0.1]) b.box([x, 0.0, 0.11 * s], [0.03, 0.1, 0.05], steel, { edge: 0.005 });
      for (let i = 0; i < 13; i++) b.box([0.27 - 0.0145 * i, 0.012, 0.165 * s], [0.004, 0.085, 0.034], steel, { edge: 0.0008 });
      b.pipe([[0.4, 0.085, 0.05 * s], [0.3, 0.135, 0.06 * s], [-0.08, 0.13, 0.055 * s], [-0.24, 0.085, 0.045 * s]], 0.0075, s > 0 ? rust : bare);
      b.pipe([[0.36, 0.05, 0.1 * s], [0.02, 0.085, 0.09 * s], [-0.12, 0.05, 0.1 * s], [-0.2, -0.04, 0.09 * s]], 0.006, s > 0 ? bare : cable);
      // Rams between the rails and the carrier.
      b.tube([0.4, -0.05, 0.1 * s], [0.18, -0.105, 0.075 * s], 0.017, steel, { sides: 10 });
      b.tube([0.18, -0.105, 0.075 * s], [0.05, -0.138, 0.06 * s], 0.0085, bare, { sides: 8 });
      b.clutter([0.08, -0.03, 0.135 * s], [0.74, 0.03, 0.022], 2, s, 12, 0.022);
    }
    // One work lamp, under the port rail, turned down to the groove.
    b.tube([-0.25, -0.035, 0.135], [-0.27, -0.066, 0.135], 0.012, steel, { r1: 0.021, sides: 10 });
    b.tube([-0.2695, -0.0655, 0.135], [-0.271, -0.068, 0.135], 0.016, amber, { sides: 10 });
    b.box([0.03, -0.1, 0], [0.24, 0.05, 0.1], steel, { edge: 0.01, front: [0.7, 0.8] });
    b.tube([0.03, -0.135, -0.075], [0.03, -0.135, 0.075], 0.034, steel, { sides: 14 });
    b.tube([-0.2, 0.07, 0.05], [-0.34, 0.27, 0.09], 0.0045, steel, { r1: 0.0015 });
    b.tube([-0.16, 0.08, 0.05], [-0.24, 0.23, 0.08], 0.0035, steel, { r1: 0.0015 });
    b.tube([0.02, 0.12, 0], [0.02, 0.17, 0], 0.004, steel);
    b.warn([0.02, 0.18, 0], 0.018);
    b.cable([0.54, 0.1, 0.05], [0.24, 0.1, 0.07], 0.008, -0.05);
    b.cable([0.54, 0.1, -0.05], [0.28, 0.1, -0.07], 0.008, -0.04);
  });
  // The needle: a drill bit at the end of a long spindle, white-hot at the tip.
  const foot = [-reach, -high + 0.02, 0],
    root = [-reach + 0.13, -0.42, 0];
  const on = (t) => root.map((v, k) => v + (foot[k] - v) * t);
  b.tube(on(-0.16), on(0.25), 0.036, steel, { r1: 0.027, sides: 12 });
  b.tube(on(0.25), on(0.86), 0.018, bare, { r1: 0.008, sides: 9 });
  for (const t of [0.22, 0.36, 0.5]) b.tube(on(t), on(t + 0.05), 0.033 - 0.026 * t, rust, { sides: 10 });
  b.tube(on(0.84), on(1), 0.008, hot, { r1: 0.003 });
  for (const s of [-1, 1]) b.tube([-reach + 0.02, -0.45, 0.07 * s], on(0.4), 0.0075, steel, { sides: 5 });
  return b;
}

// One arm for each player. All of them copy the first.
export function arms(w, poses) {
  const material = worn(w),
    solids = [footing, house, boom].map((make, i) => {
      const rig = make(w.seed + 31 * i),
        part = new T.Group();
      part.add(rig.mesh(material), w.glowMesh(rig.halos));
      return part;
    });
  const all = poses.map((pose, i) => {
    const [base, cab, long] = i ? solids.map((s) => s.clone()) : solids;
    const stand = new T.Group();
    stand.matrixAutoUpdate = false;
    stand.matrix.copy(pose);
    const whole = new T.Group();
    whole.position.set(pivot[0], 0, pivot[1]);
    long.position.y = high;
    long.rotation.order = 'YXZ';
    whole.add(base, cab, long);
    stand.add(whole);
    w.scene.add(stand);
    return [cab, long];
  });
  return ({ angle, lift }, t) =>
    all.forEach(([cab, long], i) => {
      // The others play records of their own.
      const a = i ? 2.2 + 0.09 * Math.sin(0.05 * t + 2.4 * i) : angle;
      cab.rotation.y = long.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
      long.rotation.z = -0.1 * (i ? 0 : lift);
    });
}
