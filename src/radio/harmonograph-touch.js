// The three pens are solid: they are kept clear of one another (geometry), and
// when two knock, each barrel rocks by the course of a recorded knock (contact
// network).
import * as T from 'three';
import { Contact } from './contact.js';

// Room a barrel takes: its radius and a hair.
const barrel = 0.075;

export class Pens {
  constructor(models, seed, tips) {
    this.touch = new Contact(models, seed);
    // They are kept apart over the paper, whatever their height above it.
    this.bodies = tips.map(() => ({ at: new T.Vector3(), radius: barrel, mass: 1 }));
    // How far the top of each barrel is thrown from its place.
    this.lean = tips.map(() => new T.Vector3());
    this.answers = [];
    this.was = tips.map(() => new T.Vector3());
    this.felt = [0, 0, 0];
    this.count = 0;
    this.rung = -1;
    this.time = 0;
  }
  // tips are where the pens want to be. `writing`: the first holds its place.
  // `gathering`: how far they are closing on the knot.
  keep(tips, time, writing, calm, gathering = 0) {
    const { touch, bodies, lean, felt, was } = this,
      dt = Math.max(1 / 240, time - this.time);
    this.time = time;
    touch.step(time, calm);
    bodies[0].mass = writing ? Infinity : 1;
    for (let j = 0; j < 3; j++) bodies[j].at.set(tips[j].x, 0, tips[j].z);
    const meets = touch.clear(bodies, 0.02);
    for (let j = 0; j < 3; j++) tips[j].set(bodies[j].at.x, tips[j].y, bodies[j].at.z);
    for (let n = 0; n < meets.count; n++) {
      const m = meets.pairs[n];
      if (!m.fresh || time - this.rung < 0.25) continue;
      const speed = was[m.a].distanceTo(was[m.b]) - tips[m.a].distanceTo(tips[m.b]),
        v = Math.max(0.4, Math.min(1.2, speed / dt));
      const i = this.count++ % 4;
      this.answers[i] = touch.knock(
        'pens' + this.count,
        { vn: v, vt: v, tilt: 0.1, spin: 0.2, size: 0.4, g: 9 },
        this.answers[i],
      );
      touch.mark([m.x, tips[m.a].y, m.z], 0.3, 0.45, this.answers[i]);
      this.rung = time;
    }
    for (let j = 0; j < 3; j++) {
      const at = tips[j],
        other = tips[(j + 1) % 3],
        third = tips[(j + 2) % 3];
      touch.touched(at.x, at.y, at.z, time, felt);
      // Outward from the other two.
      lean[j].set(2 * at.x - other.x - third.x, 0, 2 * at.z - other.z - third.z);
      // Held close over the knot their tops fan apart, so all three are seen.
      const near = Math.max(0, 1 - lean[j].length() / 2.4);
      lean[j].setLength(Math.abs(felt[0] + felt[1]) + 0.55 * near * Math.min(1, 2 * gathering));
      was[j].copy(at);
    }
  }
  dispose() {
    this.touch.dispose();
  }
}
