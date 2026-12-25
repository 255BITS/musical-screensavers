import { clamp, mix, smooth } from '../random.js';
import { withers } from './polar-gait.js';

// A fox is a line from its rump to its nose, a tail that follows, and four
// legs that find the ground. The big one in the sky is the same animal.
export const links = 48;
export const chains = 6;
const { sin, cos, abs, max, min, hypot, atan2, acos, sqrt, exp, PI } = Math;

// Half height and half width from the rump to the nose.
const trunk = [
  [0.034, 0.034],
  [0.098, 0.074],
  [0.108, 0.084],
  [0.08, 0.066],
  [0.13, 0.088],
  [0.132, 0.09],
  [0.106, 0.086],
  [0.088, 0.088],
  [0.066, 0.068],
  [0.036, 0.035],
  [0.017, 0.018],
];
const tail = [0.026, 0.034, 0.05, 0.068, 0.078, 0.076, 0.058, 0.03, 0.004];
// Shoulder, arm, elbow, forearm, wrist and a flat paw; the toes are their own.
const fore = [
  [0.056, 0.04],
  [0.05, 0.036],
  [0.032, 0.026],
  [0.024, 0.018],
  [0.0185, 0.014],
  [0.0125, 0.012],
  [0.02, 0.022],
  [0.01, 0.016],
];
// A foreleg that lies on the snow: a heavy elbow, a forearm that runs out fast
// into a thin wrist, and a broad paw.
const lain = [
  [0.075, 0.05],
  [0.07, 0.05],
  [0.05, 0.038],
  [0.036, 0.03],
  [0.0225, 0.02],
  [0.0105, 0.012],
  [0.021, 0.028],
  [0.01, 0.018],
];
const hind = [
  [0.088, 0.06],
  [0.084, 0.06],
  [0.05, 0.04],
  [0.028, 0.023],
  [0.021, 0.016],
  [0.016, 0.015],
  [0.02, 0.022],
  [0.01, 0.016],
];

const spline = (points, dims, t, out, at) => {
  const n = points.length / dims,
    x = clamp(t) * (n - 1),
    i = min(n - 2, Math.floor(x)),
    f = x - i;
  const a = max(0, i - 1) * dims,
    b = i * dims,
    c = (i + 1) * dims,
    d = min(n - 1, i + 2) * dims;
  for (let j = 0; j < dims; j++) {
    const p = points[a + j],
      q = points[b + j],
      r = points[c + j],
      s = points[d + j];
    out[at + j] = q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)));
  }
};
// How it may stand. Any of these can be mixed.
export const stand = {
  run: 0,
  sit: 0,
  bow: 0,
  curl: 0,
  neck: 0.95,
  head: -0.12,
  turn: 0,
  lift: 0.1,
  tuck: 0,
};

const chin = [
  [-0.125, 0.69, 0.03],
  [-0.02, 0.728, 0.05],
  [0.085, 0.7, 0.07],
  [0.165, 0.655, 0.08],
];
// And it holds the moon: its forepaws crossed under its chin on the upper rim,
// a hind foot drawn up on the lower one.
const hug = [
  [
    [-0.265, 0.53, 0.0],
    [-0.245, 0.5, 0.03],
    [-0.22, 0.48, 0.05],
    [-0.18, 0.475, 0.07],
    [-0.13, 0.515, 0.085],
    [-0.045, 0.556, 0.095],
    [0.0, 0.547, 0.095],
    [0.04, 0.522, 0.09],
  ],
  [
    [-0.24, 0.6, 0.0],
    [-0.215, 0.585, 0.02],
    [-0.185, 0.57, 0.03],
    [-0.15, 0.562, 0.04],
    [-0.085, 0.585, 0.045],
    [0.0, 0.612, 0.05],
    [0.045, 0.605, 0.05],
    [0.085, 0.588, 0.05],
  ],
  [
    [-0.16, 0.18, 0.04],
    [-0.15, 0.225, 0.07],
    [-0.11, 0.25, 0.08],
    [-0.055, 0.205, 0.085],
    [0.0, 0.175, 0.085],
    [0.05, 0.18, 0.085],
    [0.09, 0.2, 0.085],
    [0.125, 0.225, 0.08],
  ],
];
// Between two sets of radii.
const between = (a, b, k) =>
  k < 0.001 ? a : a.map((p, i) => [mix(p[0], b[i][0], k), mix(p[1], b[i][1], k)]);
// Round the moon the head is nearer than the rest of it, and larger.
const near = trunk.map(([h, w], k) => (k > 5 ? [h * [1.12, 1.24, 1.3, 1.35, 1.4][k - 6], w * 1.25] : [h, w]));

export class Fox {
  constructor(size) {
    this.size = size;
    this.x = this.y = this.z = 0;
    this.yaw = this.yawed = this.up = 0;
    this.pitch = 0;
    this.phase = 0;
    this.sweep = 0;
    this.ear = 0;
    this.pose = { ...stand };
    this.points = new Float32Array(11 * 3);
    this.brush = new Float32Array(9 * 3);
    this.legs = Array.from({ length: 4 }, () => new Float32Array(8 * 3));
    this.goal = new Float32Array(9 * 3);
    this.world = new Float32Array(3);
    this.hop = 0;
    this.breath = 0;
    // The tail hangs back against a rise or a fall.
    this.trail = 0;
    this.fresh = true;
    // Set where there is a network to walk it (polar-gait.js); paper has none.
    this.gait = null;
    this.crouch = this.roll = this.round = 0;
    this.pins = Array.from({ length: 4 }, () => ({ at: null, next: null, from: null, x: 0, z: 0 }));
    this.spot = [0, 0, 0];
    // How fast it is turning (radians a second) and going (its own units).
    this.wheel = 0;
    this.going = 0;
  }
  // Where a point of the ground is in the fox's own frame.
  own(wx, wz, y) {
    const c = cos(this.yaw),
      s = sin(this.yaw),
      dx = (wx - this.x) / this.size,
      dz = (wz - this.z) / this.size,
      px = dx * c - dz * s;
    return [px, dx * s + dz * c + 0.5 * this.round * px * px + y * sin(this.roll)];
  }
  // Where a point of the fox will be on the ground when it has gone on for t.
  ahead([x, y, z], t) {
    const turn = this.wheel * t,
      way = this.yaw + turn / 2,
      far = this.going * t * this.size,
      { yaw } = this,
      [wasX, wasZ] = [this.x, this.z];
    this.x += far * cos(way);
    this.z -= far * sin(way);
    this.yaw += turn;
    this.put([x, y, z], this.spot, 0);
    [this.x, this.z, this.yaw] = [wasX, wasZ, yaw];
    return [this.spot[0], this.spot[2]];
  }
  // A planted paw is held on the spot of ground where it came down, also while
  // the body turns over it. On a turn the paw in the air goes over the ground
  // from that spot to where the hip will be half way through the next stance.
  // Returns how far the paw is from where the stride alone would have it.
  pin(i, paw, x, y, z, hold, dt) {
    const pin = this.pins[i],
      gait = this.gait;
    const turning = hold && !gait.leap && (this.round > 0.01 || abs(this.wheel) > 0.3);
    const here = () => {
      this.put([x + pin.x, y, z + pin.z], this.spot, 0);
      return [this.spot[0], this.spot[2]];
    };
    const keep = (at) => {
      const [px, pz] = this.own(at[0], at[1], y);
      pin.x = clamp(px - x, -0.6, 0.6);
      pin.z = clamp(pz - z, -0.4, 0.4);
    };
    if (hold && paw.down) {
      if (!pin.at) pin.at = pin.next ?? here();
      pin.next = pin.from = null;
      keep(pin.at);
    } else if (turning) {
      pin.from ??= pin.at ?? here();
      pin.at = null;
      const s = gait.swing(i) || 0,
        { half, air } = gait;
      // the rest of this swing, and half the stance after it
      const late = this.going > 0.05 ? min(0.5, ((1 - s) * air + half) / this.going) : 0;
      const to = this.ahead([x - paw.x * withers * gait.short * gait.weight, y, z], late);
      const w = smooth(0, 1, s);
      pin.next = [mix(pin.from[0], to[0], w), mix(pin.from[1], to[1], w)];
      keep(pin.next);
    } else {
      pin.at = pin.next = pin.from = null;
      const k = exp(-14 * dt);
      pin.x *= k;
      pin.z *= k;
    }
    return pin;
  }
  put([x, y, z], out, at) {
    const { size } = this,
      cp = cos(this.pitch),
      sp = sin(this.pitch),
      c = cos(this.yaw),
      s = sin(this.yaw);
    const px = x * cp - (y - 0.4) * sp,
      py = x * sp + (y - 0.4) * cp + 0.4;
    // On a circle nose and tail bend toward its middle, and the top leans in.
    const q = z - 0.5 * this.round * px * px - py * sin(this.roll);
    out[at] = this.x + size * (px * c + q * s);
    out[at + 1] = this.y + size * py * cos(this.roll);
    out[at + 2] = this.z + size * (q * c - px * s);
  }
  move(dt) {
    const { pose: p, points, size, gait } = this;
    gait?.move(this, this.airy, dt);
    if (gait) this.phase = gait.phase;
    const f = this.phase,
      net = gait ? gait.weight : 0;
    const run = p.run,
      walk = min(1, 3 * run),
      fast = smooth(0.45, 1, run);
    const beat = sin(f),
      late = sin(f - 1.1);
    // Hip and shoulder rock against each other, and the back folds and opens.
    const breath = 0.006 * sin(this.breath);
    let hipX = gait ? -0.29 : -0.29 - 0.05 * fast * sin(f + 0.4),
      hipY = gait ? 0.5 + gait.rear : 0.5 + 0.045 * fast * sin(f + 2.2) + 0.012 * (walk - fast) * sin(2 * f),
      topX = gait ? 0.27 : 0.27 + 0.05 * fast * sin(f + 0.4),
      topY =
        (gait ? 0.52 + gait.front : 0.52 + 0.045 * fast * beat - 0.012 * (walk - fast) * sin(2 * f)) + breath;
    let arch = (gait ? gait.arch : 0.05 * fast * -sin(f + 0.4)) + 0.026;
    // Gathered for a leap, or taking the weight of a landing.
    hipY -= 0.13 * this.crouch;
    topY -= 0.11 * this.crouch;
    arch += 0.03 * this.crouch;
    hipX = mix(hipX, -0.16, p.sit);
    hipY = mix(hipY, 0.17, p.sit);
    topX = mix(topX, 0.1, p.sit);
    topY = mix(topY, 0.5, p.sit) + breath;
    arch = mix(arch, 0.03, p.sit);
    hipY = mix(hipY, 0.56, p.bow);
    topX = mix(topX, 0.3, p.bow);
    topY = mix(topY, 0.205, p.bow);
    arch = mix(arch, -0.05, p.bow);
    const lean = atan2(topY - hipY, topX - hipX);
    const neck = p.neck + 0.3 * lean * (1 - p.sit),
      head = p.head + (gait ? gait.nod : 0.05 * fast * late);
    const nx = topX + 0.075,
      ny = topY + 0.045 + 0.025 * p.bow;
    const sx = nx + 0.15 * cos(neck),
      sy = ny + 0.15 * sin(neck);
    const hx = cos(head),
      hy = sin(head),
      ct = cos(p.turn),
      st = sin(p.turn);
    const skull = (d, up) => [sx + (d * hx - up * hy) * ct, sy + d * hy + up * hx, d * st];
    const dx = cos(lean),
      dy = sin(lean);
    const list = [
      [hipX - 0.085 * dx, hipY - 0.085 * dy + 0.025, 0],
      [hipX - 0.02, hipY, 0],
      [hipX + 0.07 * dx, hipY + 0.07 * dy + 0.01, 0],
      [mix(hipX, topX, 0.52) - arch * dy, mix(hipY, topY, 0.52) + arch * dx, 0],
      [topX - 0.05 * dx, topY - 0.05 * dy - 0.012, 0],
      [topX + 0.055, topY + 0.018, 0],
      [mix(nx, sx, 0.55) - 0.012 * sin(neck), mix(ny, sy, 0.55), 0.3 * st * 0.06],
      skull(0.0, 0.004),
      skull(0.085, 0.006),
      skull(0.16, -0.02),
      skull(0.222, -0.03),
    ];
    // Asleep it is a ring, its nose under its tail.
    const ring = (q, r, out) =>
      this.flat ? [-r * cos(q), 0.09 + out, -r * sin(q)] : [r * cos(q), 0.4 + r * sin(q), out];
    list.forEach((at, k) => {
      if (p.curl > 0) {
        const r = 0.285 + (k > 7 ? 0.012 * (k - 7) : 0);
        const to = ring(4.5 - 0.39 * k + 0.08 * max(0, k - 7), r, 0);
        // Awake or asleep, the great one lays its chin on the moon.
        const rest = k > 6 && !this.flat && chin[k - 7];
        if (rest) to.splice(0, 3, ...rest);
        for (let j = 0; j < 3; j++) at[j] = mix(at[j], to[j], p.curl);
      }
      this.put(at, points, 3 * k);
    });
    this.at = list;
    // The legs of a gallop land one after the other.
    const swing = [0, 0.62, PI * 0.98, PI * 0.98 + 0.5];
    const step = [0, PI, PI * 0.94, PI * 1.94];
    for (let i = 0; i < 4; i++) {
      const front = i < 2,
        side = i % 2 ? 1 : -1,
        leg = this.legs[i];
      const q = f + mix(step[i], swing[i], fast);
      const from = front ? [topX + 0.0, topY - 0.03, 0.05 * side] : [hipX + 0.01, hipY - 0.02, 0.052 * side];
      const wide = mix(0.13, 0.36, fast) * walk;
      // Back while it is down, forward while it is lifted.
      let fx = from[0] + (front ? 0.03 : -0.02) - wide * cos(q),
        fy = 0.022 + mix(0.075, 0.2, fast) * walk * max(0, sin(q));
      if (front && !walk) fx += 0.05 * side - 0.01;
      if (!front && !walk) fx -= 0.06 * side + 0.03;
      let paw = null;
      if (gait) {
        paw = gait.leg(i);
        const rest = from[0] + (front ? 0.03 + 0.05 * side : -0.05 - 0.06 * side);
        fx = mix(rest, from[0] + (front ? 0.03 : -0.02) + paw.x * withers * gait.short, net);
        fy = 0.022 + paw.y * withers * net;
        // The shoulder and hip swing with the paw, as far as a blade can.
        from[0] += clamp(0.22 * paw.x * withers, -0.07, 0.07) * net;
      }
      if (front) {
        fx = mix(fx, topX + 0.075, p.sit);
        fy = mix(fy, 0.022, p.sit);
        // (the near one lies further out than the other)
        fx = mix(fx, topX + (this.flat ? 0.245 : 0.225) + 0.04 * side, p.bow);
        fy = mix(fy, 0.022, p.bow);
      } else {
        fx = mix(fx, hipX + 0.24, p.sit);
        fy = mix(fy, 0.022, p.sit);
        fx = mix(fx, hipX - 0.02 - 0.04 * side, p.bow);
      }
      // In the air they reach out.
      fx = mix(fx, from[0] + (front ? 0.36 : -0.36), p.tuck);
      fy = mix(fy, from[1] - (front ? 0.17 : 0.2) + 0.03 * side, p.tuck);
      let out = 0.045 * side;
      if (gait) {
        // Paws that stand on the ground, not tucked, sat on or lain over.
        const hold =
          !!gait.leap || (p.sit < 0.05 && p.bow < 0.05 && p.tuck < 0.05 && p.curl < 0.05 && net > 0.3);
        const held = this.pin(i, paw, fx, fy, out, hold, dt);
        fx += held.x;
        out += held.z;
      }
      let row;
      // How far the network's carpus and hock are from standing over the paw.
      const still = net * (1 - p.sit) * (1 - p.bow) * (1 - p.tuck) * (1 - p.curl);
      // (kept within what reads as a fox's foot, not a flipper)
      // (in a leap the foot may trail or reach as far as it was recorded)
      const free = gait?.leap && !paw.down;
      const over = paw
        ? [
            clamp((paw.knee[0] - paw.x) * withers, front || free ? -0.1 : -0.12, front && !free ? 0.03 : 0.1),
            max(free ? 0.02 : front ? 0.075 : 0.1, (paw.knee[1] - paw.y) * withers),
          ]
        : null;
      if (front) {
        let wx = fx - 0.015 - 0.045 * p.bow,
          wy = fy + 0.05 - 0.017 * p.bow;
        if (over) {
          wx = mix(wx, fx + over[0], still);
          wy = mix(wy, fy + over[1], still);
        }
        // A gallop reaches further than the standing leg: the bones give.
        const long = max(1, hypot(wx - from[0], wy - from[1]) / 0.45);
        let [ex, ey] = bend(from[0], from[1], wx, wy, 0.225 * long, 0.235 * long, -1);
        // Bowing, it rests on its elbows: they lie on the snow beside the chest,
        // not under it, and the forearm runs on from there to the paw.
        ex = mix(ex, wx - (this.flat ? 0.225 : 0.185), p.bow);
        ey = mix(ey, fy + 0.016, p.bow);
        const elbow = out + 0.028 * side * p.bow,
          top = from[1] + 0.05 * p.bow;
        row = [
          // (bowing, the upper arm is inside the coat, and only the elbow is not)
          [from[0] + 0.01, top + 0.05, 0.022 * side * (1 - p.bow)],
          [from[0], top - 0.03, mix(0.038, 0.012, p.bow) * side],
          [mix(from[0], ex, mix(0.65, 0.78, p.bow)), mix(top, ey, mix(0.65, 0.78, p.bow)), mix(0.038 * side, elbow, mix(0.75, 0.55, p.bow))],
          [ex, ey, elbow],
          [
            mix(ex, wx, mix(0.5, 0.3, p.bow)),
            mix(ey, wy, mix(0.5, 0.3, p.bow)) - 0.001 * p.bow,
            mix(elbow, out, 0.4),
          ],
          [wx, wy, out],
          [fx + 0.012, fy + 0.012, out],
          [fx + 0.052, fy, out],
        ];
      } else {
        const back = mix(mix(0.05, 0.1, walk * max(0, sin(q))), 0.13, max(p.sit, p.tuck));
        let kx = fx - back,
          ky = fy + sqrt(max(0.0009, 0.0225 - back * back));
        if (over) {
          kx = mix(kx, fx + over[0], still);
          ky = mix(ky, fy + over[1], still);
        }
        const long = max(1, hypot(kx - from[0], ky - from[1]) / 0.41);
        const [ex, ey] = bend(from[0], from[1], kx, ky, 0.2 * long, 0.215 * long, 1);
        row = [
          [from[0] - 0.02, from[1] + 0.05, 0.022 * side],
          [mix(from[0], ex, 0.35), mix(from[1], ey, 0.35), 0.042 * side],
          [ex, ey, out * 1.1],
          [mix(ex, kx, 0.55), mix(ey, ky, 0.55), out],
          [kx, ky, out],
          [mix(kx, fx, 0.6), mix(ky, fy, 0.6), out],
          [fx + 0.012, fy + 0.012, out],
          [fx + 0.052, fy, out],
        ];
      }
      if (p.curl > 0)
        row.forEach((at, k) => {
          const a = front ? 2.45 - 0.12 * i : 4.4 - 0.1 * i;
          let to = ring(a - 0.075 * k * (front ? 1 : 1.6), 0.21, 0.02 * side);
          // The great one lies in one unbroken ring round the moon.
          if (!this.flat)
            to = i < 3 ? hug[i ? (i === 1 ? 0 : 2) : 1][k] : ring(4.2 - 0.075 * k, 0.3 - 0.002 * k, -0.06);
          for (let j = 0; j < 3; j++) at[j] = mix(at[j], to[j], p.curl);
        });
      row.forEach((at, k) => this.put(at, leg, 3 * k));
    }
    // The tail is led, every part by the one before it.
    const { brush, goal } = this,
      long = 0.112 * size;
    const root = list[0];
    for (let k = 0; k < 9; k++) {
      const u = k / 8;
      const up =
        p.lift +
        this.trail * u +
        0.5 * u * p.lift +
        this.sweep * (0.3 + u) +
        0.22 * fast * sin(f - 2.2 * u - 0.6) +
        0.1 * (1 - fast) * sin(1.3 * this.breath - 2 * u);
      let to = [
        root[0] - 0.112 * k * cos(up * 0.9),
        root[1] - 0.01 + 0.112 * k * sin(up),
        0.05 * sin(1.1 * this.breath - 1.5 * u) * u * (1 - fast),
      ];
      if (p.sit > 0) {
        const a = -0.2 + 2.3 * u;
        const s2 = [root[0] - 0.05 - 0.22 * sin(a + 0.35), max(0.06, 0.17 - 0.15 * u), 0.06 + 0.32 * u];
        to = to.map((v, j) => mix(v, s2[j], p.sit * (1 - clamp(p.lift * 1.6))));
      }
      if (p.curl > 0) {
        const r2 = ring(this.flat ? 4.5 + 0.265 * k : 4.12 + 0.375 * k, 0.285 + 0.02 * u, -0.03 * u);
        to = to.map((v, j) => mix(v, r2[j], p.curl));
      }
      this.put(to, goal, 3 * k);
    }
    if (this.fresh) brush.set(goal);
    this.fresh = false;
    brush.set(goal.subarray(0, 3));
    for (let k = 1; k < 9; k++) {
      const at = 3 * k,
        pull = -Math.expm1(-dt * mix(26, 7.5, k / 8));
      let l = 0;
      for (let j = 0; j < 3; j++) {
        // Aim from where the last part really is.
        const aim = brush[at - 3 + j] + goal[at + j] - goal[at - 3 + j];
        brush[at + j] += (mix(goal[at + j], aim, 0.5) - brush[at + j]) * pull;
        l += (brush[at + j] - brush[at - 3 + j]) ** 2;
      }
      l = mix(1, (long * (1 + 0.2 * p.curl)) / sqrt(l), 1 - 0.6 * p.curl);
      for (let j = 0; j < 3; j++) brush[at + j] = brush[at - 3 + j] + (brush[at + j] - brush[at - 3 + j]) * l;
      if (this.ground) brush[at + 1] = max(brush[at + 1], this.y - this.hop + 0.05 * size);
    }
  }
  // Rows of the texture: place and half height, the way up and half width.
  write(data, row) {
    const put = (points, n, radii, start) => {
      const a = (row + 2 * start) * links * 4,
        b = a + links * 4;
      for (let k = 0; k < links; k++) {
        const t = k / (links - 1);
        spline(points, 3, t, data, a + 4 * k);
        const x = t * (radii.length - 1),
          i = min(radii.length - 2, Math.floor(x)),
          f = smooth(0, 1, x - i) * 0.5 + (x - i) * 0.5;
        const p = radii[i],
          q = radii[i + 1];
        const h = mix(p[0] ?? p, q[0] ?? q, f),
          w = mix(p[1] ?? p, q[1] ?? q, f);
        const cap = sqrt(min(1, 14 * t + 0.02, 28 * (1 - t) + 0.03));
        data[a + 4 * k + 3] = h * this.size * cap;
        data[b + 4 * k + 3] = w * this.size * cap;
      }
      // Up is across the line, in the plane of the animal.
      const c = cos(this.yaw),
        s = sin(this.yaw);
      for (let k = 0; k < links; k++) {
        const p = a + 4 * min(links - 1, k + 1),
          m = a + 4 * max(0, k - 1);
        const x = data[p] - data[m],
          y = data[p + 1] - data[m + 1],
          z = data[p + 2] - data[m + 2],
          l = 1 / max(1e-6, hypot(x, y, z));
        let ux = -c * y * l,
          uy = (c * x - s * z) * l,
          uz = s * y * l;
        // Curled up on the snow, its back is not its upper side.
        if (this.flat) {
          ux *= 1 - this.pose.curl;
          uy = mix(uy, 1, this.pose.curl);
          uz *= 1 - this.pose.curl;
        } else uz += 0.6 * this.pose.curl;
        const ll = 1 / max(1e-6, hypot(ux, uy, uz));
        data[b + 4 * k] = ux * ll;
        data[b + 4 * k + 1] = uy * ll;
        data[b + 4 * k + 2] = uz * ll;
      }
    };
    const { bow, curl } = this.pose;
    put(this.points, 11, this.flat ? trunk : between(trunk, near, curl), 0);
    put(this.brush, 9, tail, 1);
    const arm = this.flat ? fore : between(fore, lain, max(bow, curl));
    this.legs.forEach((leg, i) => put(leg, 8, i < 2 ? arm : hind, 2 + i));
  }
  get tip() {
    return this.brush.subarray(24, 27);
  }
}
// Knee or elbow between two joints: the way it folds is 1 or -1.
function bend(x, y, tx, ty, a, b, way) {
  const dx = tx - x,
    dy = ty - y,
    d = clamp(hypot(dx, dy), 0.02, (a + b) * 0.995),
    l = atan2(dy, dx);
  const k = l + way * acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  return [x + a * cos(k), y + a * sin(k)];
}

export const furGLSL = /* glsl */ `
uniform highp sampler2D foxes;
uniform vec4 foxInfo[2];
vec4 link(int row,float u){
  float x=clamp(u,0.,1.)*${links - 1}.;
  int i=min(int(x),${links - 2});
  return mix(texelFetch(foxes,ivec2(i,row),0),texelFetch(foxes,ivec2(i+1,row),0),x-float(i));
}
vec3 mid,along,upward,sideways;
vec2 thick;
void hold(int fox,int chain,float u){
  int row=(fox*${chains}+chain)*2;
  vec4 a=link(row,u),b=link(row+1,u);
  mid=a.xyz;thick=vec2(a.w,b.w);
  along=normalize(link(row,u+.012).xyz-link(row,u-.012).xyz+vec3(1e-6));
  upward=normalize(b.xyz-along*dot(b.xyz,along)+vec3(0.,1e-6,0.));
  sideways=cross(along,upward);
}
// A point of the skin at angle a from the back, and the way out.
vec3 hideAt(int chain,float u,float a,out vec3 n){
  float c=cos(a),s=sin(a);
  vec2 r=thick;
  // The cheeks stand out, the forehead is flat, the jaw is narrow.
  if(chain==0){
    float cheek=bell((u-.715)*17.);
    r.y*=1.+.3*cheek*smoothstep(.5,-.4,c);
    r.x*=1.-.16*smoothstep(.76,.9,u)*step(0.,-c)*(-c);
    r.x*=1.-.1*bell((u-.83)*22.)*max(c,0.);
  }
  vec3 p=mid+upward*c*r.x+sideways*s*r.y;
  n=normalize(upward*c/max(r.x,1e-4)+sideways*s/max(r.y,1e-4)+along*1e-4);
  return p;
}
`;
