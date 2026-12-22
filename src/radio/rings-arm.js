import * as T from 'three';
import { Parts, RIGHT, brass, iron, lit, metal, stone } from '../craft.js';
import { pivot, reach } from './rings-record.js';

const high = 0.74;

// A tonearm like any other: a tower on a moon, a bent tube, a head with a
// needle at one end and at the other end a weight, which is a smaller moon.
function build(w, tint) {
  const b = new Parts(w);
  const steel = metal(0x9aa0ae, 0.9),
    dark = metal(0x1a1d26, 0.6),
    shell = metal(0x2b3040, 0.72),
    warm = metal(0xe2a04a, 0.8);
  const whole = new T.Group();
  whole.position.set(pivot[0], 0, pivot[1]);
  b.cyl(brass, 0, 0.13, 0, 0.86, 0.12, null, 56, 0.95);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    b.cyl(steel, 0.72 * Math.cos(a), 0.2, 0.72 * Math.sin(a), 0.05, 0.05, null, 6);
  }
  b.cyl(dark, 0, 0.25, 0, 0.6, 0.18, null, 48);
  b.cyl(warm, 0, 0.36, 0, 0.62, 0.05, null, 48);
  b.cyl(steel, 0, 0.44, 0, 0.36, 0.2, null, 40);
  b.bake(whole);

  const arm = new T.Group();
  arm.position.y = high;
  // Bearing: two posts and a ring in which the tube tips up.
  b.cyl(dark, 0, -0.16, 0, 0.34, 0.1, null, 40);
  for (const s of [-1, 1]) {
    b.soft(steel, 0, 0.02, 0.27 * s, 0.24, 0.42, 0.09, null, 0.1);
    b.cyl(brass, 0, 0.06, 0.33 * s, 0.085, 0.08, [RIGHT, 0, 0], 20);
  }
  b.ring(warm, 0, 0.02, 0, 0.21, 0.045, [0, RIGHT, 0], 40);
  b.curve(
    steel,
    [
      [1.05, 0, 0],
      [0, 0, 0],
      [-1.6, 0, 0],
      [-2.9, 0, 0.12],
      [-3.9, -0.01, 0.42],
      [-4.75, -0.05, 0.4],
      [-5.45, -0.16, 0.12],
      [-5.82, -0.25, 0.02],
    ],
    0.07,
    false,
    64,
    14,
  );
  // The weight is a moon in a brass cage.
  b.cyl(warm, 0.52, 0, 0, 0.17, 0.2, [0, 0, RIGHT], 32);
  b.cyl(dark, 0.86, 0, 0, 0.4, 0.17, [0, 0, RIGHT], 40);
  b.cyl(warm, 0.97, 0, 0, 0.42, 0.05, [0, 0, RIGHT], 40);
  b.ball(stone(0x9d968c), 1.42, 0, 0, 0.52, 0.52, 0.52, null, 40);
  b.ring(warm, 1.42, 0, 0, 0.535, 0.035, [0, 0, 0], 48);
  b.ring(warm, 1.42, 0, 0, 0.535, 0.035, [RIGHT, 0, 0], 48);
  b.cyl(warm, 1.98, 0, 0, 0.1, 0.1, [0, 0, RIGHT], 24);
  // Head, cartridge, finger lift.
  b.at(-reach, -0.33, 0, [0, 0.12, 0.09], () => {
    b.cyl(warm, 0.52, 0.03, 0, 0.12, 0.13, [0, 0, RIGHT], 28);
    // A plain shell, narrower towards the front, with a slot down the middle.
    b.soft(shell, 0.1, 0.03, 0, 0.7, 0.09, 0.4, null, 0.2);
    b.soft(shell, -0.3, 0.025, 0, 0.32, 0.07, 0.33, null, 0.2);
    b.soft(steel, 0.02, 0.08, 0, 0.5, 0.014, 0.05, null, 0.1);
    for (const z of [-0.11, 0.11]) b.cyl(warm, -0.12, 0.08, z, 0.032, 0.016, null, 18);
    b.soft(metal(tint, 0.35), -0.04, -0.1, 0, 0.5, 0.17, 0.27, null, 0.14);
    b.soft(steel, -0.04, -0.03, 0, 0.52, 0.03, 0.29, null, 0.1);
    b.soft(dark, -0.2, -0.2, 0, 0.22, 0.07, 0.15, null, 0.1);
    b.curve(
      steel,
      [
        [-0.2, 0.05, 0.2],
        [-0.26, 0.06, 0.42],
        [-0.38, 0.16, 0.58],
      ],
      0.028,
      false,
      14,
      8,
    );
  });
  b.rod(steel, [-reach + 0.1, -0.5, 0], [-reach, -high + 0.02, 0], 0.022, 10, 0.4);
  b.ball(lit(0xffe2b0, 3.2), -reach, -high + 0.03, 0, 0.024);
  b.bake(arm);
  whole.add(arm);
  return { whole, arm };
}

// One arm for each player. All of them copy the first.
export function arms(w, poses, tint) {
  const first = build(w, tint);
  const all = poses.map((pose, i) => {
    const whole = i ? first.whole.clone(true) : first.whole;
    const stand = new T.Group();
    stand.matrixAutoUpdate = false;
    stand.matrix.copy(pose);
    stand.add(whole);
    w.scene.add(stand);
    return whole.children.at(-1);
  });
  return ({ angle, lift }, t) =>
    all.forEach((arm, i) => {
      // The others play records of their own.
      const a = i ? 2.2 + 0.09 * Math.sin(0.05 * t + 2.4 * i) : angle;
      arm.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a)), -0.1 * (i ? 0 : lift), 'YXZ');
    });
}
