import { clamp, mix, smooth } from '../random.js';

// How a bird gets from one thing it is doing to the next: from its flight to a
// seat, from there to another, and off again. It never changes its place or its pace at a
// stroke. To a seat it comes with its wings spread, brakes, reaches out
// its feet, touches, and only then closes them; it opens them before it leaves.
const { max, min, expm1, hypot, abs, sign } = Math;
// Seconds: wings opened, wings closed, feet put out; how long it crouches first.
const opens = 0.24,
  closes = 0.5,
  reaches = 0.5,
  crouch = 0.2;

export class Airs {
  constructor(count) {
    this.birds = Array.from({ length: count }, () => ({
      // What it is bound for, since when, and how long it takes.
      to: '',
      t: 0,
      long: 1,
      q: 1,
      seat: false,
      p: [0, 0, 0],
      pace: [0, 0, 0],
      // At the start: how far off, how fast against its goal, how large and white.
      d: [0, 0, 0],
      v: [0, 0, 0],
      last: [0, 0, 0],
      bow: [0, 0, 0],
      from: [1, 0],
      size: 0,
      white: 0,
      folded: 0,
      feet: 0,
      brake: 0,
      // How close to its seat; how little others may push it aside.
      near: 0,
      down: 0,
      firm: 0,
      side: 1,
      seen: false,
    }));
  }
  // Out of sight, until it is put somewhere again.
  hide(k) {
    const b = this.birds[k];
    b.seen = false;
    b.size = 0;
    b.to = '';
  }
  // Suddenly there, where nobody sees it come: inside the glass.
  put(k, p, pace, size, white) {
    const b = this.birds[k];
    Object.assign(b, { to: '', p: [...p], pace: [...pace], size, white, seen: true, folded: 0, feet: 0, brake: 0, near: 0, down: 0, firm: 0 });
  }
  // Bird k is bound for `goal`, where `to` is at this moment: x, y, z, how white, how
  // large. seat: it is to sit there. pace: how fast the goal itself goes. bow: how
  // far it swings out on the way. last: how it arrives.
  follow(k, to, goal, dt, { seat = false, long = 1, pace, bow, last } = {}) {
    const b = this.birds[k];
    if (!b.seen) {
      this.put(k, goal, pace ?? [0, 0, 0], goal[4], goal[3]);
      b.to = to;
      b.t = b.long = b.q = 1;
      b.d.fill(0);
      b.v.fill(0);
      b.bow.fill(0);
      b.last.fill(0);
      b.seat = seat;
      b.folded = b.feet = +seat;
    } else if (b.to !== to) {
      b.to = to;
      b.seat = seat;
      b.long = max(0.3, long);
      b.t = b.folded > 0.5 && b.size > 0 ? -crouch : 0;
      b.from = [b.size, b.white];
      for (let i = 0; i < 3; i++) {
        b.d[i] = b.p[i] - goal[i];
        b.v[i] = b.pace[i] - (pace?.[i] ?? 0);
        b.bow[i] = bow?.[i] ?? 0;
        b.last[i] = last?.[i] ?? 0;
      }
      if (seat && abs(b.d[0]) > 0.3) b.side = -sign(b.d[0]);
    }
    b.t += dt;
    const q = (b.q = clamp(b.t / b.long)),
      e = 1 - q,
      far = (1 + 2 * q) * e * e,
      fast = q * e * e * b.long,
      slow = -q * q * e * b.long,
      out = 16 * q * q * e * e;
    for (let i = 0; i < 3; i++) {
      const at = goal[i] + far * b.d[i] + fast * b.v[i] + slow * b.last[i] + out * b.bow[i];
      if (dt > 0) b.pace[i] = (at - b.p[i]) / dt;
      b.p[i] = at;
    }
    b.white = mix(goal[3], b.from[1], b.q < 1 ? far : 0);
    b.size = mix(goal[4], b.from[0], b.q < 1 ? far : 0);
    const down = b.seat && q >= 1;
    b.folded = clamp(b.folded + (down ? dt / closes : -dt / opens));
    b.feet = clamp(b.feet + (b.seat && b.long - b.t < 0.75 ? dt / reaches : -dt / 0.7));
    b.brake += ((b.seat && q < 1 ? smooth(0.45, 0.85, q) : 0) - b.brake) * -expm1(-(down ? 5 : 9) * dt);
    b.near = max(b.seat ? smooth(0.45, 0.92, q) : 0, b.near - 1.6 * dt);
    b.down = max(b.seat ? smooth(0.6, 1, q) : 0, b.down - 1.6 * dt);
    // By and by, or what pushed it aside would let go of it just before it lands.
    b.firm = max(b.seat ? smooth(0, 0.85, q) : 0, b.firm - 1.2 * dt);
    return b;
  }
}
// As long as the way is at its own pace, but there in time.
export const lasting = (from, to, pace, least, most = 9) =>
  max(0.7, min(most, max(least, hypot(to[0] - from[0], to[1] - from[1], 0.6 * (to[2] - from[2])) / pace)));
