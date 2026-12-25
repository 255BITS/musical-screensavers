import { clamp, smooth } from '../../random.js';
import { COLS, ROWS } from './domino-pictures.js';
import { extra, fallen } from './domino-fall.js';

// What stands the dominoes up again: an iron bar on two brass runners, with a
// row of glowing magnets under it. It waits under the table, in a slot at either
// end of the field, comes up, crosses, and draws every fallen domino upright by
// its top edge as it goes over. So it always sets out on the side that the
// fallen ones point to: the last to fall is the first to rise.
export const slot = 37.2; // where the two slots are, from the middle
const high = 5.2, // how far it sinks
  first = 0.5 * ROWS - 0.5,
  start = first - slot, // the row it is over when it is in its slot
  end = ROWS - 1 - start,
  up = 0.32, // seconds to come out
  down = 0.75, // seconds to go back in, cooling as it sinks
  reach = 13; // rows that lean on each other

export class Bar {
  constructor(at) {
    this.at = at; // uniform: z, height, whether it is out, how hot
    this.out = 0;
    this.row = start;
    this.side = 0;
    this.speed = 40;
    this.pace = 0;
    this.active = false;
  }
  // side: where the fallen ones point, -1 away from the viewer. All stand after
  // so many seconds.
  begin(side, seconds) {
    if (this.active && this.row < ROWS - 1) return;
    this.active = true;
    this.side = side;
    this.row = start;
    this.pace = 0;
    this.speed = (ROWS - start) / Math.max(0.7, seconds - up - 0.25);
  }
  // Nothing lies on the field any more.
  get passed() {
    return !this.active || this.row > ROWS;
  }
  // barred: the great tower still lies across the far edge.
  step(dt, barred) {
    const { at } = this;
    if (this.active) {
      const home = this.row >= end;
      const wait = barred && (this.side < 0 ? this.row === start : this.row > ROWS - 0.6);
      if (home) {
        this.out = Math.max(0, this.out - dt / down);
        if (!this.out) this.active = false;
      } else if (!wait) {
        this.out = Math.min(1, this.out + dt / up);
        // It is heavy: it gathers speed and brakes before the slot.
        const go = this.out < 1 ? 0 : Math.min(this.speed, 12 + 9 * (end - this.row));
        this.pace += clamp(go - this.pace, -400 * dt, 190 * dt);
        this.row = Math.min(end, this.row + this.pace * dt);
      } else this.pace = 0;
    }
    const z = (this.row - first) * (this.side < 0 ? 1 : -1);
    at.set(z, -high * (1 - smooth(0, 1, this.out)), this.out > 0 ? 1 : 0, this.heat);
  }
  get heat() {
    return this.active ? smooth(0.3, 1, this.out) * (1 - smooth(ROWS, end, this.row)) : 0;
  }
  // Nothing falls again that it has passed, and nothing rises before it comes.
  lift(angle, struck) {
    if (!this.active) return;
    const { side, row } = this,
      slack = reach * (1 - smooth(0.2, 1, this.out)),
      heat = this.heat;
    for (let k = 0; k < ROWS; k++) {
      const q = k - row + slack;
      if (q > reach + 1) break;
      const most = q <= 0 ? 0 : fallen(q) + extra(k, q),
        glow = 0.3 * heat * Math.exp(-(((q - 0.5) / 2.6) ** 2));
      const from = (side < 0 ? k : ROWS - 1 - k) * COLS;
      for (let i = from; i < from + COLS; i++) {
        if (Math.abs(angle[i]) > most) angle[i] = side * most;
        struck[i] = glow;
      }
    }
  }
}
