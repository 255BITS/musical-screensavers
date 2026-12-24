// The fox's legs and trunk come from the gait network (training/gait.md; the
// fox borrows the cat's strides). They are read by the ground the fox's final
// place has covered, so a planted paw stays where it was put.
import { clamp, mix, smooth } from '../random.js';

const { cos, sin, hypot, atan2, max, abs, exp, PI } = Math;
// Height of the withers in the fox's own units.
export const withers = 0.45;
// Fox legs are left fore, right fore, left hind, right hind; the network's LH LF RH RF.
const order = [1, 3, 0, 2];
// Speeds, in withers a second, at which walk gives way to trot and trot to gallop.
const shift = [1.5, 3.2];

export class FoxGait {
  constructor(gaits, seed) {
    this.walker = gaits.walker({ animal: 'fox', gait: 'walk', withers, seed, phase: 0 });
    this.gait = 0;
    this.place = null;
    this.speed = 0;
    this.ahead = [0, 0, 0];
    this.lag = 0;
    this.down = [true, true, true, true];
    this.landed = [];
  }
  // Where the fox is now, finally, and which way it faces.
  move({ x, y, z, yaw, size }, air, dt) {
    const was = this.place;
    this.place = [x, y, z, yaw];
    let step = 0;
    if (was && dt > 0) {
      const dx = x - was[0],
        dy = air ? y - was[1] : 0,
        dz = z - was[2];
      step = hypot(dx, dy, dz) / size;
      // Backward is not strided, and a jump of the story is not ground.
      if (step > 20 * dt || (!air && dx * cos(yaw) - dz * sin(yaw) < 0)) step = 0;
      // Turning on the spot, the paws still have to go round.
      step = max(step, 0.3 * abs(atan2(sin(yaw - was[3]), cos(yaw - was[3]))));
      this.speed += (step / dt - this.speed) * -Math.expm1(-10 * dt);
    }
    const v = this.speed / withers;
    let gait = this.gait;
    if (gait < 2 && v > shift[gait] + 0.2) gait++;
    else if (gait > 0 && v < shift[gait - 1] - 0.2) gait--;
    if (gait !== this.gait) this.walker.go(['walk', 'trot', 'gallop'][(this.gait = gait)]);
    this.walker.advance(step);
    const pose = (this.pose = this.walker.pose());
    // Standing still is not a moment of a stride.
    this.weight = smooth(0.03, 0.35, this.speed);
    const front = pose.front * withers * 1.3 * this.weight;
    this.front = front;
    this.rear = pose.rear * withers * 1.3 * this.weight;
    this.arch = 0.5 * clamp(pose.bend, -0.15, 0.15) * this.weight;
    // The head is carried on, a little after the shoulders.
    this.lag = mix(front, this.lag, exp(-9 * dt));
    this.nod = 2.5 * (this.lag - front);
    this.phase = 2 * PI * pose.phase;
    this.landed.length = 0;
    order.forEach((leg, i) => {
      const down = pose.legs[leg].down;
      if (down && !this.down[i] && this.speed > 0.3) this.landed.push(i);
      this.down[i] = down;
    });
  }
  leg(i) {
    return this.pose.legs[order[i]];
  }
}
