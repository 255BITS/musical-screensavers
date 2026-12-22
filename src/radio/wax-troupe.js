import { TAU, clamp, mix } from '../random.js';
import { circulation, waxDrop } from './wax.js';

const { sin, cos, abs, hypot, PI } = Math;

// All the wax in the lamp is thirty round cones: two ends, a radius at each,
// and which of the two dyes it carries. A blob is a short one. A dancer takes
// fifteen, so there is exactly enough for two.
export const pieces = 30;
const body = 15;
export const floor = -1.47;
// The glass, turned about the vertical.
export const glassRadius = (y) => 1.62 - 0.14 * (y + 0.3) ** 2 - 0.06 * (y + 0.3);

const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const lay = (out, i, a, ra, b, rb, dye) => {
  const k = 9 * i;
  out[k] = a[0];
  out[k + 1] = a[1];
  out[k + 2] = a[2];
  out[k + 3] = ra;
  out[k + 4] = b[0];
  out[k + 5] = b[1];
  out[k + 6] = b[2];
  out[k + 7] = rb;
  out[k + 8] = dye;
};
const between = (a, b, t) => a.map((v, k) => mix(v, b[k], t));

// Where the knee is, when the hip and the foot are given.
function joint(a, b, upper, lower, bend) {
  const d = b.map((v, k) => v - a[k]);
  let far = hypot(...d);
  const reach = upper + lower - 0.002;
  if (far > reach) {
    b = a.map((v, k) => v + (d[k] * reach) / far);
    far = reach;
  }
  const n = b.map((v, k) => (v - a[k]) / Math.max(far, 0.001));
  const along = (upper * upper - lower * lower + far * far) / (2 * Math.max(far, 0.05));
  const off = Math.sqrt(Math.max(0, upper * upper - along * along));
  const dot = bend[0] * n[0] + bend[1] * n[1] + bend[2] * n[2];
  const side = bend.map((v, k) => v - dot * n[k]);
  const size = Math.max(0.001, hypot(...side));
  return [a.map((v, k) => v + n[k] * along + (side[k] * off) / size), b];
}

// A pose: hips, chest and head as steps upwards, then where the hands and the
// feet go. Heights are above the floor.
const poses = [
  // hips, chest, head, right hand, left hand, right foot, left foot
  [0.1, 1.4, -0.08, 0.72, 0.02, 0.92, 2.98, -0.44, 1.46, 0.52, 0, -0.58, 0],
  [-0.02, 1.52, 0.04, 0.74, -0.04, 0.8, 3.02, -0.92, 2.86, 0.42, 0.78, -0.2, 0],
  [-0.14, 1.48, -0.2, 0.7, 0.04, 0.72, 2.74, -1.2, 2.36, 1.12, 1.36, -0.16, 0],
  [0.2, 1.4, -0.14, 0.72, 0.06, 0.26, 2.94, -0.2, 2.9, 0.34, 0, -0.26, 0.04],
  [-0.16, 1.14, 0.12, 0.72, 0.04, 1.24, 2.1, -1.2, 1.86, 0.86, 0, -0.84, 0],
  [0.02, 1.5, -0.2, 0.7, -0.02, 0.52, 1.8, -1.12, 2.5, 1.08, 1.62, -0.12, 0],
  [0.04, 1.3, 0.1, 0.72, 0.1, -0.42, 2.2, -0.74, 2.8, 0.42, 0, -0.44, 0.02],
];

function person(out, first, at, dye, bulk = 1) {
  // at.place turns the figure's own space into that of the lamp.
  const { hips, chest, head, hands, feet, place, lean = 0, knees = [1, -1] } = at;
  const waist = between(hips, chest, 0.42);
  const put = (i, a, ra, b, rb) => lay(out, first + i, place(a), ra * bulk, place(b), rb * bulk, dye);
  const crown = [head[0] + 0.02, head[1] + 0.05, head[2]];
  put(0, [head[0], head[1] - 0.04, head[2]], 0.155, crown, 0.175);
  put(1, waist, 0.15, [chest[0], chest[1] - 0.12, chest[2]], 0.2);
  put(2, [hips[0], hips[1] + 0.02, hips[2]], 0.2, waist, 0.155);
  const shoulders = [-1, 1].map((s) => [
    chest[0] + s * 0.27 * cos(lean),
    chest[1] - s * 0.27 * sin(lean),
    chest[2],
  ]);
  put(3, shoulders[0], 0.1, shoulders[1], 0.1);
  put(4, chest, 0.1, [head[0], head[1] - 0.12, head[2]], 0.075);
  for (const [k, s] of [
    [0, 1],
    [1, -1],
  ]) {
    const shoulder = shoulders[k ? 0 : 1];
    const elbow = at.elbows?.[k] ?? [s * 0.8, -0.7, -0.25];
    const [mid, hand] = joint(shoulder, hands[k], 0.56, 0.54, elbow);
    put(5 + 2 * k, shoulder, 0.088, mid, 0.068);
    put(6 + 2 * k, mid, 0.066, hand, 0.052);
    const hip = [hips[0] + s * 0.12, hips[1] - 0.04, hips[2]];
    const [knee, foot] = joint(hip, feet[k], 0.76, 0.76, [knees[k], 0.25, 0.8]);
    put(9 + 3 * k, hip, 0.17, knee, 0.1);
    put(10 + 3 * k, knee, 0.098, foot, 0.058);
    put(11 + 3 * k, foot, 0.06, [foot[0] + s * 0.12, foot[1] + 0.01, foot[2] + 0.13], 0.045);
  }
}

export class Wax {
  constructor(design, drops) {
    this.plan = circulation(design);
    this.drops = drops;
    this.now = new Float32Array(9 * pieces);
    this.last = new Float32Array(9 * pieces);
    this.from = new Float32Array(9 * pieces);
    this.to = new Float32Array(9 * pieces);
    this.rise = drops.map((a, i) => ((i * 0.618034 + 0.07 * a[3]) % 1) + 1);
    this.heat = 0;
    this.time = 0;
    this.act = this.before = 'lamp';
    this.since = 9;
    this.quiet = 0;
    this.shown = 0;
    // The director decides who comes first.
    this.order = design[7] + 0.6 * design[4] > 0 ? ['dancer', 'hand'] : ['hand', 'dancer'];
    this.pose = Float32Array.from(poses[0]);
    this.speed = new Float32Array(13);
    this.beat = 0;
    this.waited = 0;
    this.spin = 0;
    this.face = 0.3 * this.plan.hand;
    this.toss = { at: 1, long: 0.9, high: 0 };
    this.drop = 0.62;
    this.curl = new Float32Array(5);
    this.bed = 0;
    this.kick = 0;
    this.knead = 0.34;
    this.point = [];
  }
  begin(act) {
    if (act === this.act) return;
    // Called away in the middle of a change: start from wherever the wax is.
    this.before = this.since < 3.2 ? 'still' : this.act;
    if (this.before === 'still') this.from.set(this.now);
    this.act = act;
    this.since = 0;
    if (act === 'dancer') this.spin = 0;
  }
  // One tick. rare is the age of the set piece in seconds, or -1.
  step(dt, { punch, bands, view, response, stroke, rare, calm }) {
    this.last.set(this.now);
    this.time += dt;
    this.since += dt;
    this.quiet += dt;
    this.waited += dt;
    const hit = Math.max(0, punch[0] - this.bed);
    this.bed += (punch[0] - this.bed) * -Math.expm1(-dt * 3.4);
    this.kick += (hit - this.kick) * -Math.expm1(-dt * (hit > this.kick ? 40 : 6));
    const down = (hit > 0.13 && this.waited > 0.34) || this.waited > (calm ? 1.6 : 0.96);
    if (down) {
      // The drop flies for as many beats as fit, to land on one of them.
      const step = this.waited * Math.max(1, Math.round(0.9 / this.waited));
      if (this.toss.at > 0.86) this.toss = { at: 0, long: step, high: 0.75 + 1.4 * clamp(hit * 1.6) };
      this.waited = 0;
      this.beat++;
    }
    this.toss.at += dt / this.toss.long;
    if (rare >= 0) this.begin('lovers');
    else if (this.act === 'lovers') this.leave();
    else if (this.act === 'lamp' && ((this.quiet > 7.5 && down && hit > 0.13) || this.quiet > 10)) {
      this.begin(this.order[this.shown++ % 2]);
      this.quiet = 0;
    } else if (this.act !== 'lamp' && this.quiet > 13.5) this.leave();
    this.heat += dt * (0.055 + 0.2 * this.kick + 0.02 * punch[1]) * (calm ? 0.5 : 1);
    const u = { dt, punch, bands, view, response, stroke, rare, down, calm };
    this[this.act](this.to, u);
    if (this.since < 3.2) this[this.before](this.from, { ...u, dt: 0 });
    for (let i = 0; i < pieces; i++) {
      const lag = 0.75 * ((i * 0.618034) % 1);
      const q = ease((this.since - lag) / 2.1);
      // Wax goes round, not straight across.
      const arc = sin(PI * q) * 0.34,
        a = i * 2.4;
      for (let k = 0; k < 9; k++) {
        const n = 9 * i + k;
        this.now[n] = mix(this.from[n], this.to[n], q);
      }
      for (const k of [0, 4]) {
        const n = 9 * i + k;
        this.now[n] += arc * cos(a);
        this.now[n + 2] += arc * sin(a);
      }
      // A piece on its way is a drop: rounder, and never thinner than a cord.
      const drop = 0.1 * sin(PI * q);
      this.now[9 * i + 3] += drop;
      this.now[9 * i + 7] += drop;
      this.wade(9 * i);
      this.wade(9 * i + 4);
      this.contain(9 * i);
      this.contain(9 * i + 4);
    }
    this.ready = true;
    const loose = this.act === 'lamp' || this.fused ? 0.38 : this.act === 'hand' ? 0.05 : 0.075;
    this.knead += (loose - this.knead) * -Math.expm1(-dt * 2.2);
  }
  still() {}
  leave() {
    this.begin('lamp');
    this.quiet = 0;
  }
  // Oil is thick: an elbow that turns over in one tick still has to go round.
  wade(k) {
    const { now, last } = this;
    const far = hypot(now[k] - last[k], now[k + 1] - last[k + 1], now[k + 2] - last[k + 2]);
    if (far < 0.24 || !this.ready) return;
    for (let m = k; m < k + 3; m++) now[m] = mix(last[m], now[m], 0.24 / far);
  }
  // Nothing reaches through the glass.
  contain(k) {
    const { now } = this;
    const room = glassRadius(clamp(now[k + 1], -1.7, 1.8)) - now[k + 3] - 0.07;
    const r = hypot(now[k], now[k + 2]);
    if (r > room) {
      const s = Math.max(0, room) / r;
      now[k] *= s;
      now[k + 2] *= s;
    }
  }
  // Warm wax lets go of the pool, goes up as a ball with a tail, cools under
  // the lid and comes down again. A kick is a push from below.
  lamp(out, { view, response, stroke, bands }) {
    this.fused = false;
    for (let i = 0; i < pieces; i++) {
      const a = this.drops[i];
      const big = i % 3 === 0;
      const size = big ? 0.37 + 0.07 * a[6] : i % 3 === 1 ? 0.22 + 0.04 * a[6] : 0.115 + 0.03 * a[5];
      const pace = (big ? 0.72 : 1) * (1 + 0.24 * a[0]);
      const life = (this.rise[i] + this.heat * pace) % 1;
      const up = life < 0.56;
      const q = up ? life / 0.56 : 1 - (life - 0.56) / 0.44;
      const y = mix(floor - 0.5, 1.95, q * q * (3 - 2 * q) * 0.55 + 0.45 * q);
      const drift = waxDrop(this.plan, this.time, a, i % 21, view, response, this.point, stroke);
      const open = 1 - 0.55 * ease((abs(y) - 0.9) / 1.1);
      const x = 4.1 * (drift[0] - 0.5) * open + 0.2 * sin(i * 2.4) * open,
        z = 3 * (drift[2] - 0.5) * open;
      const r = size * (1 + 0.16 * bands[i % 12]) * (big ? 1 : 1 - 0.3 * abs(2 * q - 1));
      const tail = (up ? 0.62 : -0.2) * size * (1 - abs(2 * q - 1)) + (up ? 1.5 : 0) * size * this.kick;
      lay(
        out,
        i,
        [x, y + 1.4 * (drift[1] - 0.5) * open, z],
        r,
        [x * 0.96, y + 1.4 * (drift[1] - 0.5) * open - tail, z],
        r * (up ? 0.7 : 0.9),
        i % 5 === 2 ? 0.75 : 0.12,
      );
    }
  }
  frame(turn, x = 0, z = 0) {
    const c = cos(turn),
      s = sin(turn);
    return ([a, b, d]) => [x + a * c + d * s, b, z - a * s + d * c];
  }
  dancer(out, { dt, down, punch, calm }) {
    this.fused = false;
    if (down && dt) this.next = (this.beat * 3 + (this.shown % 2)) % poses.length;
    const goal = poses[this.next ?? 0],
      flip = this.beat % 4 > 1 ? -1 : 1;
    // Stiff springs with a little overshoot: a snap, then follow-through.
    const stiff = calm ? 30 : 150;
    for (let k = 0; k < 13 && dt; k++) {
      let to = goal[k];
      if (flip < 0) {
        // The other hand, the other foot.
        const twin = [0, 1, 2, 3, 4, 7, 8, 5, 6, 11, 12, 9, 10][k];
        to = goal[twin] * (k === 0 || k === 2 || k === 4 || (k > 4 && k % 2) ? -1 : 1);
      }
      this.speed[k] += dt * (stiff * (to - this.pose[k]) - 15 * this.speed[k]);
      this.pose[k] += dt * this.speed[k];
    }
    if (dt) {
      const whirl = this.beat % 8 === 7 && !calm ? 7.4 : 0;
      this.spin += (whirl - this.spin) * -Math.expm1(-dt * 5);
      this.face += dt * this.spin;
      const rest = Math.round(this.face / TAU) * TAU + 0.42 * sin(0.7 * this.time);
      this.face += (rest - this.face) * -Math.expm1(-dt * (whirl ? 0 : 2.4));
    }
    const p = this.pose,
      dip = 0.07 * punch[0];
    const hips = [p[0], floor + p[1] - dip, 0],
      chest = [p[0] + p[2], hips[1] + p[3], 0.03];
    person(
      out,
      0,
      {
        hips,
        chest,
        head: [chest[0] + p[4], chest[1] + 0.38, 0.05],
        hands: [
          [p[5], floor + p[6], 0.22],
          [p[7], floor + p[8], 0.16],
        ],
        feet: [
          [p[9], floor + p[10] + 0.03, 0.02],
          [p[11], floor + p[12] + 0.03, -0.06],
        ],
        lean: 0.5 * p[2],
        place: this.frame(this.face),
      },
      0.1,
    );
    // The rest of the wax is the audience: beads that go round and jump.
    for (let i = body; i < pieces; i++) {
      const a = this.drops[i],
        t = i * 2.4 + 0.24 * this.time * this.plan.hand;
      const r = 1.2 + 0.12 * a[1],
        size = 0.055 + 0.045 * abs(a[5]) + 0.03 * punch[i % 3];
      const y = floor + 1.5 + 1.55 * sin(i * 2.4 + 2 * this.heat + 0.3 * this.time);
      const at = [r * cos(t), y, r * sin(t)];
      lay(out, i, at, size, [at[0], y - 0.05, at[2]], size, 0.8);
    }
  }
  // A hand comes up out of the pool and juggles with a drop. Every finger
  // listens to its own part of the music.
  hand(out, { dt, bands, punch }) {
    this.fused = false;
    const { hand } = this.plan;
    const sway = 0.1 * sin(0.9 * this.time),
      give = 0.1 * punch[0];
    const place = ([x, y, z]) => [
      hand * (x * 1.12 + sway * (y + 1.5)),
      1.12 * y - 0.14 - give,
      z * 1.12 + 0.12,
    ];
    const put = (i, a, ra, b, rb) => lay(out, i, place(a), ra, place(b), rb, 0.1);
    put(0, [0.05, -1.75, -0.1], 0.36, [0.02, -0.98, -0.05], 0.22);
    put(1, [0.02, -0.98, -0.05], 0.22, [0, -0.62, 0], 0.25);
    let n = 2;
    for (let j = 0; j < 4; j++) {
      const want = clamp(0.1 + 0.9 * bands[1 + 3 * j]);
      if (dt) this.curl[j] += (want - this.curl[j]) * -Math.expm1(-dt * 16);
      const x = -0.3 + 0.2 * j,
        fan = -0.3 + 0.2 * j,
        size = [0.86, 1, 0.95, 0.74][j];
      let at = [0.8 * x, -0.62, 0],
        tip = [x * 1.16, -0.16 - 0.05 * abs(j - 1.4), 0.02],
        angle = 0.1 + 0.5 * this.curl[j];
      put(n++, at, 0.17, tip, 0.13);
      for (const [length, ra, rb] of [
        [0.4, 0.112, 0.1],
        [0.29, 0.1, 0.09],
        [0.22, 0.09, 0.074],
      ]) {
        at = tip;
        const up = length * size * cos(angle);
        tip = [at[0] + sin(fan) * length * size, at[1] + up, at[2] + length * size * sin(angle)];
        put(n++, at, ra, tip, rb);
        angle += 0.12 + 0.62 * this.curl[j];
      }
    }
    const want = 0.2 + 0.5 * punch[1];
    if (dt) this.curl[4] += (want - this.curl[4]) * -Math.expm1(-dt * 12);
    const c = this.curl[4];
    put(n++, [-0.14, -0.72, 0.02], 0.17, [-0.46, -0.46, 0.12], 0.135);
    put(n++, [-0.46, -0.46, 0.12], 0.13, [-0.74 + 0.2 * c, -0.16, 0.24 + 0.1 * c], 0.105);
    put(n++, [-0.74 + 0.2 * c, -0.16, 0.24 + 0.1 * c], 0.105, [-0.82 + 0.36 * c, 0.09, 0.3 + 0.2 * c], 0.08);
    // The drop it plays with, thrown on a beat, and what splashes off it.
    const { at, high } = this.toss,
      q = clamp(at);
    const goal = 0.62 + 4 * q * (1 - q) * high * 0.62;
    if (dt) this.drop += (goal - this.drop) * -Math.expm1(-dt * 26);
    const y = this.drop;
    const x = 0.04 * hand + 0.06 * sin(2.1 * this.time),
      squash = q < 0.02 || q > 0.98 ? 0.03 : 0;
    const v = (1 - 2 * q) * 0.12 * high;
    lay(out, n++, [x, y + v, 0.22], 0.26 - 0.5 * abs(v) + squash, [x, y - v, 0.22], 0.26 + squash, 0.9);
    for (let i = n; i < pieces; i++) {
      const a = this.drops[i],
        t = i * 2.4 + 0.3 * this.time;
      const h = floor + 1.5 + 1.55 * sin(i * 2.4 + 2 * this.heat + 0.3 * this.time);
      const pos = [(1.12 + 0.1 * a[1]) * cos(t), h, 1.1 * sin(t)];
      lay(out, i, pos, 0.06 + 0.03 * abs(a[4]), [pos[0], h - 0.06, pos[2]], 0.06, 0.85);
    }
  }
  // One dancer divides like a cell. The two halves waltz, they embrace, and
  // where they were there is a heart, which beats until it falls apart.
  lovers(out, { rare, punch, dt }) {
    const t = rare < 0 ? 30 : rare;
    const apart = ease((t - 2.7) / 1.7) * (1 - ease((t - 9.6) / 1.6));
    const one = ease((t - 11.3) / 1.5);
    this.fused = t > 11;
    if (dt) this.whirl = (t < 0.1 ? 0 : (this.whirl ?? 0)) + dt * apart * (1.15 + 0.8 * punch[1]);
    const turn = -0.2 + (this.whirl ?? 0) * this.plan.hand;
    const gap = 0.02 + 0.46 * apart + 0.17 * ease((t - 9.4) / 1.2);
    const step = PI * (this.whirl ?? 0) * 1.1;
    for (const s of [-1, 1]) {
      const bob = 0.05 * abs(sin(step)) - 0.05 * punch[0];
      const close = ease((t - 9.2) / 1.4);
      const place = this.frame(turn);
      const hips = [s * gap, floor + 1.42 + bob, 0],
        chest = [s * (gap + 0.05 * apart - 0.04 * close), hips[1] + 0.72, 0];
      const raised = ease((t - 3.4) / 1.4);
      const hold = [0, chest[1] + 0.02 + 0.08 * sin(step), 0.86];
      const alone = [s * 0.85, chest[1] + 0.75, 0.1];
      const partner = [-s * (gap + 0.04), chest[1] - (s > 0 ? -0.02 : 0.34), -0.2];
      const lift = (k) => 0.16 * Math.max(0, sin(step + (k + (s > 0 ? 1 : 0)) * PI)) * apart;
      const spread = 0.3 * (1 - apart) * (1 - close);
      const first = s < 0 ? 0 : body;
      const hands = [
        between(alone, hold, raised),
        between([-alone[0], alone[1] - 0.9, 0.2], partner, raised),
      ];
      const feet = [0, 1].map((k) => {
        const z = (k ? -1 : 1) * (0.16 + 0.1 * apart * sin(step)) * raised;
        return [s * (gap + 0.05) + (k ? -1 : 1) * spread, floor + 0.03 + lift(k), z];
      });
      person(
        out,
        first,
        {
          hips,
          chest,
          head: [chest[0] - s * 0.06 * close, chest[1] + 0.38, 0.04 * s * close],
          hands,
          feet,
          place,
          elbows: [
            [0, -0.8, 0.6],
            [0, -0.8, -0.6],
          ],
          knees: [s * 0.3, s * 0.3],
        },
        0.1 + 0.72 * (s > 0 ? ease((t - 2.6) / 1.6) : 0),
        1 + 0.03 * s,
      );
      if (one > 0) this.heart(out, first, s, one, punch, turn);
    }
  }
  heart(out, first, s, one, punch, turn) {
    const swell = 1 + 0.12 * punch[0] + 0.05 * sin(5 * this.time);
    // It turns its face to the room.
    const place = this.frame(turn * (1 - one));
    const lobe = place([s * 0.5 * swell, 0.42 * swell, 0]),
      point = place([s * 0.03, -0.98 * swell, 0]);
    for (let j = 0; j < body; j++) {
      const k = 9 * (first + j),
        // One piece becomes the whole half. The others melt into the middle of it.
        r = j ? 0.12 : 0.5 * swell,
        tail = j ? 0.12 : 0.07,
        end = j ? lobe : point;
      for (let m = 0; m < 3; m++) {
        out[k + m] = mix(out[k + m], lobe[m], one);
        out[k + 4 + m] = mix(out[k + 4 + m], end[m], one);
      }
      out[k + 3] = mix(out[k + 3], r, one);
      out[k + 7] = mix(out[k + 7], tail, one);
      out[k + 8] = mix(out[k + 8], 0.1, one);
    }
  }
  read(ends, tails, dyes, fraction) {
    for (let i = 0; i < pieces; i++) {
      const v = (k) => mix(this.last[9 * i + k], this.now[9 * i + k], fraction);
      ends[i].set(v(0), v(1), v(2), v(3));
      tails[i].set(v(4), v(5), v(6), v(7));
      dyes[i] = v(8);
    }
  }
}
