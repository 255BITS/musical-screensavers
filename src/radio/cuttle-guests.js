import { TAU, clamp, mix, smooth } from '../random.js';
import { ground } from './cuttle-skin.js';

const { sin, cos, exp, hypot, PI } = Math;

// The back of an animal: how high it stands at a place on the ground.
const girth = (x) => 1.62 * Math.max(x, 0) ** 0.52 * Math.max(1 - x, 0) ** 0.27;
export function backAt([ax, ay, az, size], yaw, pitch, x, z) {
  const dx = (x - ax) / size,
    dz = (z - az) / size;
  const qx = cos(yaw) * dx - sin(yaw) * dz,
    qz = sin(yaw) * dx + cos(yaw) * dz;
  const dome = (r, h) => (Math.abs(r) < 1 ? h * Math.sqrt(1 - r * r) : -9);
  const r = girth((qx + 2.62) / 3.3);
  const over = Math.max(
    r > 0 ? dome(qz / (1.08 * r), 0.55 * r) : -9,
    dome(hypot((qx - 1.02) / 0.74, qz / 0.8), 0.47),
    // The brows.
    dome(hypot((qx - 1.12) / 0.4, (Math.abs(qz) - 0.56) / 0.27), 0.3) + 0.2,
  );
  return Math.max(ground, ay + size * (over - pitch * qx + 0.16 * qz));
}
// What a climber has under it. A back ends in a cliff, higher than the crab: it
// goes up the side and down again no steeper than this, over several steps.
const slope = 2.6,
  spokes = Array.from({ length: 12 }, (_, i) => [cos((TAU * i) / 12), sin((TAU * i) / 12)]);
export function climbAt(place, yaw, pitch, x, z) {
  let y = backAt(place, yaw, pitch, x, z);
  for (let r = 0.08; r < 0.6; r += 0.08)
    for (const [c, s] of spokes) y = Math.max(y, backAt(place, yaw, pitch, x + r * c, z + r * s) - slope * r);
  return y;
}

// The walk of the crab as seen from a place on the back of the one it takes for
// a rock: seconds, along, across. After the fright it runs, or it stays where it
// is and is carried off.
// On the rare day it sets out earlier, from below the picture, so that it is
// seen to walk in and nobody finds it already there.
const approach = [-3.8, -4.6, 8.8];
const walk = [
  [0.8, -4.6, 2.4],
  [2.7, -2.1, 1.45],
  [3.1, -1.8, 1.3],
  [4.6, -0.95, 0.25],
  [5.1, -0.5, 0],
  [6, -0.2, 0.05],
];
// On the rare day the first two still lie where the crab would cut across, so
// it goes round behind them.
const round = walk.map((step, i) => (i === 1 ? [2.7, -2.95, 1.35] : i === 2 ? [3.1, -2.55, 1.2] : step));
export const fright = 6.1;
function trod(t, rides) {
  const path = rides ? round : walk;
  if (rides && t < walk[0][0]) {
    const k = clamp((t - approach[0]) / (walk[0][0] - approach[0]));
    return [mix(approach[1], walk[0][1], k), mix(approach[2], walk[0][2], k)];
  }
  let q = path[0].slice(1);
  for (let i = 1; i < path.length; i++) {
    const [a, ...from] = path[i - 1],
      [b, ...to] = path[i];
    if (t >= a) {
      const k = clamp((t - a) / (b - a));
      q = from.map((v, j) => mix(v, to[j], k));
    }
  }
  return q;
}
const land = [1.6, 1],
  exit = [6.4, 1.1];
export function crabAt(c, { place, yaw, pitch, x: x0, z: z0, side, rides = false, aside = 0 }, out) {
  const high = (x, z) => climbAt(place, yaw, pitch, x, z);
  const at = (t) => {
    let q = walk[0].slice(1);
    let hop = 0,
      arc = 0;
    // Averaged over a moment, so that it speeds up and slows down.
    if (t < fright) q = [-0.25, 0, 0.25].map((d) => trod(t + d, rides)).reduce((a, b) => [a[0] + b[0] / 3, a[1] + b[1] / 3], [0, 0]);
    else if (rides) q = walk.at(-1).slice(1);
    else {
      // It crouches for an instant before it leaps.
      const k = clamp((t - fright - 0.12) / 0.66),
        run = clamp((t - fright - 1.25) / 1.3) ** 1.4;
      q = [
        mix(mix(walk.at(-1)[1], land[0], k), exit[0], run),
        mix(mix(walk.at(-1)[2], land[1], k), exit[1], run),
      ];
      if (k > 0 && k < 1) arc = k;
    }
    // Always on the near side, whichever way the animal lies. It keeps to the
    // head when there is writing on the back.
    const x = x0 + side * (q[0] * 0.95 + aside * smooth(2.7, 4.6, t)),
      z = z0 + q[1] * 0.95,
      y = high(x, z);
    // One arc from where it lets go to where it lands, whatever lies below.
    if (arc) {
      const [off, on] = [walk.at(-1).slice(1), land].map(([along, over]) =>
        high(x0 + side * (along * 0.95 + aside), z0 + over * 0.95),
      );
      hop = Math.max(0.001, mix(off, on, arc) + 4 * 0.95 * arc * (1 - arc) - y);
    }
    return [x, y, z, hop];
  };
  // Which way it lies when it goes along dx, dz. Its two sides are alike, so it
  // never has to turn right round; straight ahead counts the same for both hands.
  const lies = (dx, dz) => {
    let a = Math.atan2(dz, side * dx);
    if (cos(a) < 0) a -= Math.sign(a) * PI;
    return side * a;
  };
  const e = 0.06;
  const [x, y, z, hop] = at(c),
    a = at(c - e),
    b = at(c + e);
  const vx = b[0] - a[0],
    vz = b[2] - a[2],
    speed = hypot(vx, vz) / (2 * e);
  let turn = speed > 0.05 ? lies(vx, vz) : 0;
  // It lands as it leapt, and turns only as it runs.
  if (!rides && c > fright + 0.45)
    turn = mix(
      lies(side * (land[0] - walk.at(-1)[1]), land[1] - walk.at(-1)[2]),
      lies(side * (exit[0] - land[0]), exit[1] - land[1]),
      smooth(fright + 1.3, fright + 1.9, c),
    );
  // How the ground leans under it: forward, and to the side.
  const wide = 0.32,
    s = sin(turn),
    k = cos(turn);
  const leans = ([x, , z]) => {
    const up = (dx, dz) => high(x + wide * dx, z + wide * dz);
    return [
      clamp(-Math.atan2(up(-s, k) - up(s, -k), 2 * wide), -0.7, 0.7),
      clamp(Math.atan2(up(k, s) - up(-k, -s), 2 * wide), -0.7, 0.7),
    ];
  };
  // In the air it swings from the slope it left to the one it comes down on.
  // On foot it takes a few steps to follow a bend in the ground.
  const flown = rides ? 0 : clamp((c - fright - 0.12) / 0.66);
  const [nose, steep] =
    hop > 0
      ? [at(fright + 0.12), at(fright + 0.78)]
          .map(leans)
          .reduce((from, to) => from.map((v, i) => mix(v, to[i], smooth(0, 1, flown))))
      : [at(c - 0.1), [x, y, z], at(c + 0.1)]
          .map(leans)
          .reduce((sum, one) => sum.map((v, i) => v + one[i] / 3), [0, 0]);
  // Once it has run, it stays where it got to; the scene takes it away unseen.
  const there = rides ? +(c > approach[0] && c < fright + 12) : +(c > walk[0][0]);
  // The last is the way it goes; crabwalk() turns its side to it.
  out.crab.set(x, there ? y + hop : -50, z, turn);
  // It gathers itself before it leaps, and sinks as it lands.
  const squat = rides ? 0 : sin(PI * clamp((c - fright) / 0.2)) + sin(PI * clamp((c - fright - 0.74) / 0.55));
  // The first of these, where it is in its stride, is filled in by crabwalk().
  out.gait.set(
    0,
    hop,
    smooth(fright - 0.05, fright + 0.15, c) * (rides ? 1 : 1 - smooth(fright + 1.3, fright + 1.8, c)),
    there,
  );
  out.tilt.set(nose, steep, speed, squat);
}

// The shoal circles behind the scene. Now and then it comes down to graze.
export class Shoal {
  constructor(seat, gaits) {
    this.trail = gaits.travel({ size: 0.45, plane: 'xyz', turn: 2.6, limit: 25 });
    this.clock = null;
    this.covered = 0;
    this.at = [2, 1.2, -4.5];
    this.was = [2, 1.2, -4.5];
    this.pace = [1, 0, 0];
    this.bolt = 9;
    this.near = 0;
    this.phase = seat * TAU;
  }
  step(dt, t, goal) {
    this.was = this.at.slice();
    this.bolt += dt;
    const a = 0.2 * t + this.phase;
    const home = [4.6 * sin(a), 0.75 + 0.35 * sin(1.7 * a), -4.4 + 1.5 * cos(a)];
    this.near += ((goal ? 1 : 0) - this.near) * (1 - exp(-1.6 * dt));
    (goal ?? home).forEach((v, i) => {
      const step0 = clamp((v - this.at[i]) * (1 - exp(-1.3 * dt)), -2.6 * dt, 2.6 * dt);
      this.at[i] += step0;
      this.pace[i] += (step0 / dt - this.pace[i]) * (1 - exp(-3 * dt));
    });
  }
  // Each fish points where the shoal is really going, the camera's own travel
  // included, and beats its tail by the water covered.
  swim(u, clock) {
    const { x, y, z } = u.school.value,
      trail = this.trail;
    trail.move([x, y, z], clock - this.clock);
    this.clock = clock;
    this.covered += trail.distance;
    u.swum.value.y = this.covered;
    if (trail.free) return;
    const level = cos(trail.pitch);
    const course = u.course.value;
    course.set(level * cos(trail.heading), sin(trail.pitch), -level * sin(trail.heading), course.w);
  }
  read(fraction, eye, out) {
    const p = this.at.map((v, i) => mix(this.was[i], v, fraction));
    out.school.set(eye + p[0], p[1], p[2], this.near);
    const [x, y, z] = this.pace;
    out.course.set(x + Math.sign(x || 1) * 0.12, 0.5 * y, 0.8 * z, Math.max(0, this.bolt + (fraction - 1) / 30));
  }
}
