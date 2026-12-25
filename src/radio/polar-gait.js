// The fox's legs and trunk come from the gait network (training/gait.md; the
// fox borrows the cat's strides). They are read by the ground the fox's final
// place has covered, so a planted paw stays where it was put. In a leap the
// pose is the leap network's (polar-bounds.js).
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
    // Round a circle the steps are a little shorter (0..1).
    this.turning = 0;
    this.short = 1;
    // Set to { pose, progress, weight } while the story has it in the air.
    this.leap = null;
  }
  // Where the fox is now, finally, and which way it faces.
  move({ x, y, z, yaw, size }, air, dt) {
    const was = this.place;
    this.place = [x, y, z, yaw];
    if (this.leap) return this.bound(dt);
    this.short = 1 - 0.25 * this.turning;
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
    this.walker.advance(step / this.short);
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
  bound(dt) {
    const { pose, progress, weight } = this.leap;
    this.pose = pose;
    this.weight = weight;
    this.short = 1;
    this.front = pose.front * withers * weight;
    this.rear = pose.rear * withers * weight;
    this.arch = 0.3 * clamp(pose.bend, -0.2, 0.2) * weight;
    this.lag = mix(this.front, this.lag, exp(-7 * dt));
    this.nod = 0.7 * (this.lag - this.front);
    this.phase = 2 * PI * progress;
    this.landed.length = 0;
  }
  // How far it is through a swing (0..1), half the ground one stance covers,
  // and the ground covered while a paw is in the air.
  swing(i) {
    return this.walker.real.feet[order[i]].swing;
  }
  get half() {
    const { length, duty } = this.walker.real.now;
    return 0.5 * duty[0] * length * withers * this.short;
  }
  get air() {
    const { length, duty } = this.walker.real.now;
    return (1 - duty[0]) * length * withers * this.short;
  }
  leg(i) {
    return this.pose.legs[order[i]];
  }
}
