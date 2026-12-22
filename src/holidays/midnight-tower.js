import * as T from 'three';
import { Parts, RIGHT, PI, lit, metal, stone } from '../craft.js';
import { TAU } from '../random.js';
import { uniform } from '../world.js';
import { engine, lamps, skinOf } from './midnight-city.js';
import { stand, tall } from './midnight-plan.js';

const limestone = stone(0xc2b3a2),
  carved = stone(0xe0d0b8),
  shade = stone(0x4d4a62),
  slate = metal(0x47698f, 0.3),
  goldLeaf = metal(0xffbe61, 0.82),
  ink = metal(0x10131f, 0.3);
const sides = [-1, 1];
export const dial = { y: 7.98, radius: 0.86 };

// The clock tower of the harbor, slim as a candle. It always had fins; nobody
// asked why.
export function tower(w, land) {
  const own = uniform(new T.Vector4(40, 0, 0, 0));
  const skin = skinOf(w, own);
  const rocket = new T.Group();
  rocket.position.set(...stand);
  land.add(rocket);
  const b = new Parts(skin),
    cy = dial.y,
    r = dial.radius;
  // A stepped foot with a lit door.
  b.soft(limestone, 0, 0.14, 0, 2.3, 0.28, 2.1, null, 0.03);
  b.soft(limestone, 0, 0.75, 0, 1.98, 1.1, 1.8, null, 0.04);
  b.soft(carved, 0, 1.33, 0, 2.08, 0.1, 1.9, null, 0.03);
  b.box(lit(0xffb765, 1.15), 0, 0.55, 0.905, 0.42, 0.62, 0.02);
  b.cyl(lit(0xffb765, 1.15), 0, 0.86, 0.905, 0.21, 0.02, [RIGHT], 24);
  b.ring(goldLeaf, 0, 0.86, 0.92, 0.24, 0.022, null, 28);
  b.box(shade, 0, 0.6, 0.92, 0.02, 0.8, 0.02);
  // The shaft: ribs from the foot to the clock, and narrow lights between.
  b.box(shade, 0, 4.1, 0, 1.46, 5.6, 1.4);
  for (let i = 0; i < 5; i++) {
    const wide = i % 4 ? 0.1 : 0.2;
    for (const z of [0.73, -0.73]) b.soft(limestone, -0.7 + 0.35 * i, 4.1, z, wide, 5.6, 0.18, null, 0.04);
  }
  for (const turn of [0, PI]) b.at(0, 0, 0, [0, turn, 0], lancets);
  function lancets() {
    for (const [f, y] of [2.25, 3.95, 5.65].entries()) {
      for (let i = 0; i < 4; i++) {
        const paint = lit((f + i) % 2 ? 0xffb765 : 0xffc987, 0.85 + 0.3 * b.random());
        const x = -0.525 + 0.35 * i;
        b.box(paint, x, y, 0.71, 0.13, 1.05, 0.02);
        b.cyl(paint, x, y + 0.525, 0.71, 0.065, 0.02, [RIGHT], 14);
        b.box(shade, x, y + 0.1, 0.722, 0.13, 0.03, 0.02);
        b.ring(carved, x, y + 0.53, 0.74, 0.095, 0.02, null, 20);
      }
      if (f < 2) b.soft(carved, 0, y + 0.86, 0, 1.56, 0.07, 1.62, null, 0.03);
    }
  }
  // Turrets on the corners carry the eye up into their pinnacles.
  for (const s of sides) {
    b.cyl(limestone, s * 0.82, 3.9, 0.72, 0.13, 5.2, null, 8, 0.92);
    b.cyl(limestone, s * 1.0, cy, 0.9, 0.13, 2.1, null, 8);
    for (const y of [cy - 1.06, cy + 1.06]) b.cyl(carved, s * 1.0, y, 0.9, 0.17, 0.09, null, 8);
    b.cyl(slate, s * 1.0, cy + 1.55, 0.9, 0.135, 0.9, null, 8, 0.03);
    b.ball(goldLeaf, s * 1.0, cy + 2.03, 0.9, 0.04);
  }
  // The clock stands out on a cornice that widens in two steps.
  b.soft(carved, 0, 6.74, 0, 1.76, 0.1, 1.72, null, 0.04);
  b.soft(limestone, 0, 6.86, 0, 1.9, 0.14, 1.84, null, 0.04);
  b.box(limestone, 0, cy, 0, 1.96, 2.0, 1.8);
  b.soft(carved, 0, 9.02, 0, 2.16, 0.12, 2.0, null, 0.04);
  b.box(goldLeaf, 0, 9.1, 0, 2.04, 0.035, 1.9);
  // The belfry, with light behind its arches.
  b.box(shade, 0, 9.55, -0.1, 1.2, 0.86, 1.1);
  for (let i = 0; i < 4; i++) b.soft(limestone, -0.6 + 0.4 * i, 9.55, 0.55, 0.1, 0.88, 0.14, null, 0.04);
  for (let i = -1; i <= 1; i++) {
    b.box(lit(0xffb35c, 1.2), 0.4 * i, 9.46, 0.47, 0.27, 0.5, 0.02);
    b.cyl(lit(0xffb35c, 1.2), 0.4 * i, 9.71, 0.47, 0.135, 0.02, [RIGHT], 18);
    b.ball(goldLeaf, 0.4 * i, 9.5, 0.52, 0.075, 0.09, 0.05);
  }
  b.soft(carved, 0, 10.03, 0, 1.42, 0.1, 1.36, null, 0.04);
  // A needle of slate with gilded ribs, and the star of the town.
  b.cyl(slate, 0, 10.86, 0, 0.9, 1.56, [0, PI / 4], 4, 0.07);
  for (const x of sides) b.rod(goldLeaf, [0.636 * x, 10.09, 0.636], [0.05 * x, 11.63, 0.05], 0.02, 6);
  b.box(limestone, 0, 10.36, 0.55, 0.26, 0.4, 0.24);
  b.box(lit(0xffc987, 1.1), 0, 10.35, 0.68, 0.13, 0.24, 0.02);
  b.cyl(slate, 0, 10.66, 0.55, 0.19, 0.24, [0, PI / 4], 4, 0.05);
  b.cyl(goldLeaf, 0, 11.78, 0, 0.03, 0.42, null, 8, 0.4);
  b.ball(goldLeaf, 0, 11.66, 0, 0.06);
  b.lamp(0, 12.02, 0, 0.06, 0xffebbc, 3.4, 8.2, 0.52, 0.36);

  // The dial is milk glass with the light behind it, on both sides of the town.
  const z = 0.93;
  for (const turn of [0, PI]) b.at(0, 0, 0, [0, turn, 0], dialPlate);
  function dialPlate() {
    b.cyl(goldLeaf, 0, cy, z, r + 0.075, 0.08, [RIGHT], 72);
    b.cyl(lit(0xffe6bd, 0.9), 0, cy, z + 0.04, r, 0.03, [RIGHT], 72);
    for (const [q, d] of [
      [r + 0.035, 0.03],
      [r * 0.7, 0.008],
      [r * 0.95, 0.008],
    ])
      b.ring(goldLeaf, 0, cy, z + 0.055, q, d, null, 72);
    for (let i = 0; i < 60; i++)
      b.at(0, cy, z + 0.06, [0, 0, (TAU * i) / 60], () => {
        const hour = i % 5 === 0,
          major = i % 15 === 0;
        b.box(
          ink,
          0,
          r * (hour ? 0.83 : 0.915),
          0,
          major ? 0.055 : hour ? 0.034 : 0.01,
          hour ? 0.17 : 0.035,
          0.01,
        );
      });
    for (const x of sides)
      for (const y of sides) b.ball(goldLeaf, 0.79 * x, cy + 0.79 * y, z - 0.02, 0.06, 0.06, 0.02);
    b.ball(goldLeaf, 0, cy, z + 0.14, 0.055);
  }
  engine(b, 1.98, 1.8, limestone);
  const glows = lamps(b.bake(rocket));
  const hands = [0.52, 0.8, 0.88, 0.52, 0.8].map((l, k) => {
    const i = k % 3;
    const m = new Parts(skin);
    const q = [0.055, 0.034, 0.009][i];
    m.polygon(
      i === 2 ? lit(0xff3a2c, 1.4) : ink,
      [
        [-0.5 * q, -0.14],
        [0.5 * q, -0.14],
        [q, l * r * 0.72],
        [0, l * r * 1.02],
        [-q, l * r * 0.72],
      ],
      0,
      0.012,
      0.003,
    );
    const hand = m.bake(rocket);
    const back = k > 2 ? -1 : 1;
    hand.position.set(0, cy, back * (z + 0.08 + i * 0.02));
    if (back < 0) hand.rotation.y = PI;
    return hand;
  });
  return {
    group: rocket,
    glows,
    own: own.value,
    high: tall,
    turn(turns) {
      hands.forEach((hand, k) => (hand.rotation.z = -turns[k % 3]));
    },
  };
}
