import { clamp, smooth } from '../random.js';
import { each, flock, rings } from './calyx-tale.js';
import { Run } from './approach.js';

// The great flower comes home a bird at a time. Each flies down to where its
// own petal grew: along a curve staged here, but at the pace, and with the
// sway, of a filmed approach to a landing that a network painted for it
// (approach.js). Who leaves when is worked out beforehand, so that no wing
// crosses another: the inner rows go first and are folded before the outer
// ones arrive.
const inward = 1.15, // seconds to get going from the hover
  folding = 0.75, // seconds a bird takes to fold into a petal
  turn = 7, // radians a second it can turn
  step = 0.1,
  marks = 130;
const { PI, atan2, cos, sin, hypot, min, max, floor, ceil } = Math;
const wrap = (a) => atan2(sin(a), cos(a));
const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const unit = (a) => {
  const l = hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Where no network is at hand: straight in and slowing.
const plain = () =>
  new Run(
    Float32Array.from({ length: 3 * 48 }, (_, i) => (i % 3 ? 0 : 1 - (1 - floor(i / 3) / 47) ** 2)),
    48,
  );

// A cubic curve read by how far along it one is.
function spine(p) {
  const at = (u) =>
    [0, 1, 2].map((k) => {
      const v = 1 - u;
      return v * v * v * p[0][k] + 3 * v * v * u * p[1][k] + 3 * v * u * u * p[2][k] + u * u * u * p[3][k];
    });
  const points = Array.from({ length: 33 }, (_, i) => at(i / 32)),
    far = [0];
  for (let i = 1; i < 33; i++) far[i] = far[i - 1] + hypot(...add(points[i], points[i - 1], -1));
  const long = far[32];
  return {
    long,
    at(share) {
      const s = clamp(share) * long;
      let i = 1;
      while (i < 32 && far[i] < s) i++;
      return add(
        points[i - 1],
        add(points[i], points[i - 1], -1),
        (s - far[i - 1]) / (far[i] - far[i - 1] || 1),
      );
    },
  };
}

class Way {
  constructor(b, run, row) {
    const start = [...b.at],
      // Just over its place, the outer rows a little higher: straight down from
      // there is where its petal grew.
      end = add(b.nest, [0, 0.25 + 0.5 * (rings - 1 - row), 0]),
      out = [cos(b.seat), 0, sin(b.seat)];
    const over = add(start, add(end, start, -1), 0.3);
    over[1] += 1.6;
    // It comes in from over the flower, outward, the way a petal's tip points,
    // and so never has to back into its place.
    this.curve = spine([start, over, add(add(end, out, -1.8), [0, 1.7, 0]), end]);
    const line = unit(add(end, start, -1));
    this.across = unit([line[2], 0, -line[0]]);
    this.over = [
      line[1] * this.across[2] - line[2] * this.across[1],
      line[2] * this.across[0] - line[0] * this.across[2],
      line[0] * this.across[1] - line[1] * this.across[0],
    ];
    this.run = run;
    this.time = 0.8 + 0.06 * this.curve.long;
    this.delay = 0;
    this.size = b.size;
    this.facing = b.seat;
  }
  get landed() {
    return this.delay + inward / 2 + this.time;
  }
  // Where it is, t seconds after it set off.
  at(t) {
    if (t <= 0) return this.curve.at(0);
    // Off from the hover without a jerk, after sinking to gather itself.
    const flown = t < inward ? (t * t) / (2 * inward) : t - inward / 2;
    const [along, side, up] = this.run.at(flown / this.time),
      long = this.curve.long;
    // Sway and height are laid across the straight line home, as they were filmed.
    const q = add(add(this.curve.at(along), this.across, side * long), this.over, up * long);
    if (t < 0.5) q[1] -= 0.22 * sin((PI * t) / 0.5);
    return q;
  }
}

// Each in turn is held back just long enough to keep clear of those before it.
// Positions are sampled from when it sets off; the room its wings take, from
// when the whole flock was let go.
function fit(w, done, from) {
  const local = new Float32Array(3 * marks),
    path = new Float32Array(3 * marks),
    room = new Float32Array(marks);
  for (let i = 0; i < marks; i++) local.set(w.at(i * step), 3 * i);
  const flight = inward / 2 + w.time;
  let best = from,
    fewest = Infinity;
  const roomAt = (late) => {
    for (let i = 0; i < marks; i++) {
      // It folds from shortly before it is there.
      const petal = clamp((i * step - late * step - flight + 0.2) / folding);
      // A folded petal is part of the flower, and no longer in anyone's way.
      room[i] = petal < 1 ? w.size * (0.78 - 0.55 * petal) : 0;
    }
  };
  for (let late = from; late <= from + 75 && fewest > 0; late++) {
    roomAt(late);
    let hits = 0;
    for (const o of done) {
      const apart = hypot(local[0] - o.path[0], local[1] - o.path[1], local[2] - o.path[2]);
      for (let i = 0; i < marks && hits < fewest; i++) {
        const p = 3 * max(0, i - late),
          q = 3 * i;
        const dx = local[p] - o.path[q],
          dy = local[p + 1] - o.path[q + 1],
          dz = local[p + 2] - o.path[q + 2];
        let near = room[i] + o.room[i];
        if (!room[i] || !o.room[i]) continue;
        // While both still wait they are no nearer than they were.
        if (i <= late && i <= o.late) near = min(near, 0.9 * apart);
        if (dx * dx + dy * dy + dz * dz < near * near) hits++;
      }
      if (hits >= fewest) break;
    }
    if (hits < fewest) {
      fewest = hits;
      best = late;
    }
  }
  w.delay = best * step;
  roomAt(best);
  for (let i = 0; i < marks; i++) {
    const p = 3 * max(0, i - best);
    path.set(local.subarray(p, p + 3), 3 * i);
  }
  done.push({ path, room: room.slice(), late: best });
}

export class Homecoming {
  constructor(approaches) {
    this.approaches = approaches;
    this.ways = Array(flock).fill(null);
    this.visits = this.age = 0;
    this.waiting = [];
    this.done = [];
  }
  // The flower in the sky breaks up: every bird of it that is out gets its way down.
  leave(birds) {
    this.visits++;
    this.age = 0;
    this.waiting = [];
    this.done = [];
    for (const b of birds.slice(each, flock)) {
      if (!b.nest) continue;
      const way = new Way(b, this.approaches?.path(61 * this.visits + b.i) ?? plain(), floor(b.i / each));
      way.delay = Infinity;
      way.yaw = b.yaw;
      this.ways[b.i] = way;
      this.waiting.push(way);
    }
    // Those nearest their places go first: the rest come down past where they hung.
    this.waiting.sort((a, b) => a.curve.long - b.curve.long);
  }
  // Once a frame: a few more get their turn, so that no frame waits for all.
  tick(dt) {
    this.age += dt;
    const from = ceil(this.age / step);
    for (const w of this.waiting.splice(0, 2)) fit(w, this.done, from);
  }
  stop(i) {
    if (i < flock) this.ways[i] = null;
  }
  // Moves a bird along its way and says how it holds itself; null if it has none.
  move(b, dt) {
    const w = this.ways[b.i];
    if (!w) return null;
    const t = this.age - w.delay,
      p = w.at(t);
    const go = p.map((v, k) => (v - b.at[k]) / dt);
    const pull = go.map((v, k) => (v - b.go[k]) / dt);
    b.go = go;
    b.at = p;
    if (!(t > 0)) return { wait: true, ready: false };
    const speed = hypot(go[0], go[2]),
      flight = inward / 2 + w.time,
      landed = t >= flight;
    // It looks where it goes, and at the end turns its beak out on the spot.
    const want = landed || speed < 1 ? w.facing : atan2(go[2], go[0]);
    const off = wrap(want - w.yaw);
    w.yaw += clamp(off * -Math.expm1(-12 * dt), -turn * dt, turn * dt);
    if (t <= inward / 2 && speed > 0.1) w.yaw = atan2(go[2], go[0]);
    // Nose along its climb or dive while it is fast, reared back to brake.
    const fast = smooth(1.5, 6, hypot(...go)),
      climb = atan2(go[1], speed + 1e-3),
      braking = smooth(0.45, 0.85, t / flight) * (1 - smooth(0, 0.3, t - flight));
    const pitch = fast * (clamp(climb, -0.8, 0.7) + 0.18) + (1 - fast) * 0.62 + 0.4 * braking;
    const lateral = -sin(w.yaw) * pull[0] + cos(w.yaw) * pull[2];
    return {
      wait: false,
      yaw: w.yaw,
      pitch: clamp(pitch, -0.6, 1.15),
      roll: clamp(-0.03 * lateral * fast, -0.6, 0.6),
      ready: t >= flight - 0.45,
    };
  }
}
