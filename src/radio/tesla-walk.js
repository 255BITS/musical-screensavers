// The electric cat's legs are walked by the gait network (training/gait.md): a
// recorded cat's walk, trot and gallop, chosen by how fast it is going and read
// by the wire it has covered, so a planted paw stays where it was put.
import { mix } from '../random.js';

// Height of the withers in cat lengths.
export const withers = 0.5;
// The cat's limbs are two hind, then two fore; the network's LH LF RH RF.
const order = [0, 2, 1, 3];
const names = ['walk', 'trot', 'gallop'],
  // withers a second at which one gives way to the next
  shift = [3, 6.5];

export class CatGait {
  constructor(gaits) {
    this.walker = gaits.walker({ animal: 'cat', gait: 'walk', withers, phase: 0 });
    this.gait = 0;
    this.speed = 0;
    this.lag = 0;
    this.down = [true, true, true, true];
  }
  // covered: cat lengths gone forward since the last step.
  move(dt, covered) {
    this.speed += (covered / dt - this.speed) * -Math.expm1(-8 * dt);
    const v = this.speed / withers;
    let gait = this.gait;
    if (gait < 2 && v > shift[gait] + 0.3) gait++;
    else if (gait > 0 && v < shift[gait - 1] - 0.3) gait--;
    if (gait !== this.gait) this.walker.go(names[(this.gait = gait)]);
    this.walker.advance(covered);
    const pose = (this.pose = this.walker.pose());
    this.front = 1.6 * withers * pose.front;
    this.rear = 1.6 * withers * pose.rear;
    // The head comes after the shoulders.
    this.lag = mix(this.front, this.lag, Math.exp(-9 * dt));
    const steps = [];
    order.forEach((leg, i) => {
      const down = pose.legs[leg].down;
      if (down && !this.down[i] && this.speed > 0.2) steps.push(i);
      this.down[i] = down;
    });
    return steps;
  }
  // Where the paw is from its standing place, and its wrist or hock from the paw.
  leg(i) {
    const { x, y, knee } = this.pose.legs[order[i]];
    return {
      paw: [x * withers, y * withers],
      joint: [(knee[0] - x) * withers, Math.max(0.09, (knee[1] - y) * withers)],
    };
  }
}
