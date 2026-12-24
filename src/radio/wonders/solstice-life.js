import * as T from 'three';
import { clamp, mix, random, smooth } from '../../random.js';
import { uniform } from '../../world.js';
import { Contact, steps } from '../contact.js';

// What comes and goes in the solstice: nothing is faded in or out. The child
// dives from one year into the other, and whatever rings the lake is seen to
// fall into it.

export const boughs = 32,
  drops = 8;
const eye = 0.16,
  seat = 0.105, // height of the hanging seat over the shore
  dive = 1.7,
  fall = 1.5;

export function solsticeLife(w, tree, models, seed) {
  const u = w.uniforms,
    rng = random(seed + 9173);
  // Where the drawn tree puts a node, from its foot (stand() in the tree).
  const stood = (i) => {
    const deep = 1 / (1 - 0.14 * tree.z[i]);
    return new T.Vector2(tree.x[i] * deep, tree.y[i] * mix(1, deep, 0.6) + 0.034);
  };
  const kids = new Uint16Array(tree.x.length);
  for (let i = 1; i < tree.x.length; i++) kids[tree.parent[i]]++;
  const tips = [];
  for (let i = 21; i < tree.x.length; i++) if (!kids[i] && tree.y[i] > 0.3) tips.push(i);
  u.bough = uniform(Array.from({ length: boughs }, () => stood(tips[Math.floor(rng() * tips.length)])));
  u.drop = uniform(Array.from({ length: drops }, () => new T.Vector4(0, 0.3, 9, 0)));

  // The child. +x, height over the shore, the way she is turned, mirrored.
  const pivot = stoodAt(u.swing.value);
  function stoodAt(v) {
    const deep = 1 / (1 - 0.14 * v.z);
    return new T.Vector2(v.x * deep, v.y * mix(1, deep, 0.6) + 0.034);
  }
  const touch = new Contact(models, seed);
  const out = new Float32Array(4);
  let side = 0,
    going = -1,
    landed = 99,
    seats = 0,
    answer = null;
  const at = [new T.Vector2(), new T.Vector2()];
  function child(dt, air, age, changed, flat) {
    const sides = u.turning.value;
    // Always one side of the two has a warm season: she belongs to that one.
    const warm = sides[0].y === 1 || sides[0].y === 2 ? 0 : 1;
    if (going < 0 && warm !== side && flat && age - changed > 1.4 && changed < age) going = 0;
    let s = side;
    if (going >= 0) {
      going = Math.min(1, going + dt / dive);
      s = side ? 1 - going : going;
      if (going === 1) {
        side = 1 - side;
        going = -1;
        s = side;
        landed = 0;
        answer = touch.land(seats++, { speed: 0.6, size: 0.05 }, answer ?? undefined);
      }
    }
    // The seat gives under her as a recorded landing does, then comes back.
    let give = 0;
    landed += dt;
    if (answer && landed < answer.duration) {
      const x = (landed / answer.duration) * (steps - 1),
        k = Math.min(steps - 2, Math.floor(x));
      give = 0.017 * mix(answer.course[4 * k], answer.course[4 * k + 4], x - k);
    }
    const w_ = u.swing.value.w,
      long = pivot.y - seat - give;
    // Where the seat hangs in the upper world, and in the mirrored one.
    at[0].set(pivot.x + long * Math.sin(w_), pivot.y - long * Math.cos(w_));
    at[1].set(at[0].x, -at[0].y);
    const e = smooth(0.14, 1, s),
      hop = 0.06 * Math.sin(Math.PI * clamp(s / 0.34, 0, 1));
    // Head first the way she is going: she tips over early, going either way.
    const down = going >= 0 && !side ? 1 : 0;
    const tip = going < 0 ? e : down ? smooth(0.08, 0.45, s) : smooth(0.55, 0.92, s);
    u.diving.value = going < 0 ? 0 : smooth(0.08, 0.32, going) * (1 - smooth(0.5, 0.72, going));
    const turnOver = Math.cos(Math.PI * smooth(0.4, 0.7, s));
    u.kid.value.set(
      mix(at[0].x, at[1].x, e) + Math.sign(pivot.x || 1) * 0.08 * Math.sin(Math.PI * e),
      mix(at[0].y, at[1].y, e) + hop,
      mix(w_, Math.PI - w_, tip),
      Math.sign(turnOver || 1) * Math.max(0.6, Math.abs(turnOver)),
    );
  }

  // What rings the lake is seen to fall into it: a flake, a petal, a leaf.
  const force = new Float32Array(drops),
    opens = new Uint8Array(drops);
  // x and depth on screen of the point of the water it will strike.
  function let_(x, y, strength, dry, opening = false) {
    for (let i = 0; i < drops; i++) {
      const d = u.drop.value[i];
      if (d.z < 1.45) continue;
      // The first is a red maple leaf, which no one can take for snow.
      const kind = opening ? 3 : u.turning.value[dry].y;
      d.set(x, y - 0.012, 0, kind + 10 * dry + (opening ? 100 : 0));
      force[i] = strength;
      opens[i] = opening ? 1 : 0;
      return true;
    }
    return false;
  }
  // ring() is called where one strikes; returns true when the first one lands.
  function rain(dt, ring) {
    let opened = false;
    for (let i = 0; i < drops; i++) {
      const d = u.drop.value[i];
      if (d.z >= 9) continue;
      const before = d.z;
      d.z += dt / fall;
      if (before < 1 && d.z >= 1) {
        const z = eye / (d.y + 0.012);
        ring(d.x * z, z, force[i]);
        if (opens[i]) opened = true;
      }
    }
    return opened;
  }

  return { child, let: let_, rain, touch };
}
