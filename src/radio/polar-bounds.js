// The great fox leaves in bounds, as if the water and the mountain tops were
// ground it could feel. Each bound is a whole leap of the leap network (the
// springing one, recorded from a fawn and a horse; training/gait.md), read by
// the distance the fox has covered: push, flight, fore feet down, gather.
import { clamp, mix, smooth } from '../random.js';

const carry = 0.8; // share of the flying speed that a landing keeps
const sink = 0.55; // how deep it takes a landing, of a full crouch
// The ground it covers with its feet down, of what was recorded: a giant with
// whole stances would stand about between bounds. The paws are held where they
// come down (polar-fox.js), so the legs only sweep less far.
const stance = 0.55;

export class Bounds {
  // from: [x, y, z] where it stands. to: each landing, with the height of the
  // arc over withers height and the seconds of flight.
  constructor(gaits, { from, withers, to, gather, seed = 0 }) {
    const probe = gaits.leaper({ animal: 'deer', withers, seed });
    const push = stance * probe.covered(0.25),
      land = stance * (probe.total - probe.covered(0.75));
    let at = from,
      begin = 0;
    this.legs = to.map(({ to: end, height, flight }, i) => {
      const far = Math.hypot(end[0] - at[0], end[2] - at[2]),
        air = Math.max(withers, far - push - land),
        jump = gaits.leaper({ animal: 'deer', withers, length: air / withers, height, seed }),
        speed = air / flight,
        enter = i ? carry * speed : 0,
        leave = i < to.length - 1 ? carry * speed : speed;
      const leg = {
        jump,
        from: at,
        to: end,
        far,
        push,
        air,
        land,
        speed,
        enter,
        leave,
        begin,
        wait: i ? 0 : gather,
        rise: (2 * push) / (enter + speed),
        flight,
        settle: (2 * land) / (speed + leave),
      };
      begin += leg.wait + leg.rise + leg.flight + leg.settle;
      at = end;
      return leg;
    });
    this.total = begin;
  }
  // Ground covered in a bound, t seconds after it began.
  covered(leg, t) {
    let s = t - leg.wait;
    if (s <= 0) return 0;
    if (s < leg.rise) return leg.enter * s + ((leg.speed - leg.enter) * s * s) / (2 * leg.rise);
    s -= leg.rise;
    if (s < leg.flight) return leg.push + leg.speed * s;
    s = Math.min(s - leg.flight, leg.settle);
    return leg.push + leg.air + leg.speed * s + ((leg.leave - leg.speed) * s * s) / (2 * leg.settle);
  }
  // Where the fox is and how its legs are, t seconds after the first gather.
  at(t) {
    let i = 0;
    while (i < this.legs.length - 1 && t >= this.legs[i + 1].begin) i++;
    const leg = this.legs[i],
      { jump, from, to, push, air, far } = leg,
      d = this.covered(leg, t - leg.begin),
      whole = push + air + leg.land,
      along = d / whole,
      flown = clamp((d - push) / air),
      // the same ground as the leap counts it
      told =
        d < push
          ? d / stance
          : d < push + air
            ? jump.covered(0.25) + flown * jump.length
            : jump.covered(0.75) + (d - push - air) / stance,
      p = jump.progressAt(told),
      before = i ? this.legs[i - 1].jump.pose(1) : undefined;
    // Gathering before a push, and taking the weight as it comes down.
    const gather = i ? 0 : smooth(0, leg.wait, t) * smooth(0.22, 0.04, p);
    return {
      bound: i,
      progress: p,
      x: mix(from[0], to[0], along),
      y: mix(from[1], to[1], flown),
      z: mix(from[2], to[2], along),
      heading: Math.atan2(from[2] - to[2], to[0] - from[0]),
      // nose up on the way up a slope
      slope: Math.atan2(to[1] - from[1], far) * Math.sin(Math.PI * flown),
      pose: jump.pose(p, { from: before }),
      weight: i ? 1 : smooth(0, 0.8 * leg.wait, t),
      crouch: Math.max(gather, sink * Math.sin(Math.PI * clamp((p - 0.73) / 0.25))),
    };
  }
}
