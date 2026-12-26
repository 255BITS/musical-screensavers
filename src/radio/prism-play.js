import { clamp, mix, smooth, TAU } from '../random.js';

// The story of one ray. Everything is a function of the time since the ray came,
// so the trail behind a bird is simply where it was a moment ago.
export const FLOOR = -1.45;
export const gate = [-0.8, -0.3],
  exit = [0.78, -0.26];
export const split = 6.6,
  wire = 4.8;
export const highRay = 3.55, spacing = 0.75;
// Height of the body above a ray in the resting pose, in world units.
export const perchHeight = 0.245;
// Deep in the glass, behind its front face: where a bird is when it is nowhere else.
export const heart = [-0.1, -0.45];
// How far inside the glass the seven set out, before the face they leave by.
const deep = exit[0] - heart[0];
// Line k of the seven: they part at the glass and run side by side further on.
export function lane(k, x) {
  const f = clamp((x - exit[0]) / (wire - exit[0]));
  return mix(exit[1], highRay - spacing * k, f * (1.5 - 0.5 * f * f));
}
const { sin, cos, PI, max, min, abs } = Math;
const speed = 2.7;
// How far apart the rows of the great bow are.
export const bow = (k) => 5.5 - 0.43 * k;
export const cast = 8;
// When, in the wheel, the white one begins to form.
const dawn = 7.2;
const never = 1e6;
// The prism is long: each sets out at its own depth in it.
const berth = [0.05, 0.6, -0.5, 0.32, -0.65, 0.5, -0.22];
// Who sits where. Nobody is right above a neighbor, and the first bird, whose
// string writes the titles, sits at an end of it, leaving the rest to write on.
const orders = [
  [0, 3, 6, 2, 5, 1, 4],
  [6, 3, 0, 4, 1, 5, 2],
  [0, 4, 1, 5, 2, 6, 3],
  [6, 2, 5, 1, 4, 0, 3],
];

export class Play {
  // rates: each bird's wing beats a second
  constructor(w, omen, still, rates = null) {
    Object.assign(this, { air: w.air, omen, still, rates });
    const { rng } = w;
    this.order = orders[Math.floor(orders.length * rng())];
    this.phase = Array.from({ length: cast }, () => TAU * rng());
    this.hop = new Float32Array(7);
    this.hopped = new Float32Array(7).fill(9);
    this.look = new Float32Array(7);
    this.sense = rng() < 0.5 ? 1 : -1;
    this.flap = new Float32Array(cast);
    this.age = -0.9;
    this.many = false;
    this.lift = never;
    this.round = 0;
    this.quiet = new Float32Array(7);
    // The light supports each bird independently. Load is in world
    // units so feet and wire use exactly the same displacement.
    this.load = new Float32Array(7);
    this.velocity = new Float32Array(7);
    w.simulations.push((dt) => this.step(dt, w.meter));
  }
  ready() {
    return this.age > 2 && this.age < split - 0.4 && !this.many;
  }
  get merge() {
    return this.lift + 8.2;
  }
  // Frame the full wingspan of the high bird before the pan reaches
  // the end of the wires. Ease back in once their wings have folded.
  get spread() {
    if (this.many) return 0;
    return smooth(split - 0.25, split + 2.6, this.age) * (1 - smooth(split + 5.4, split + 7.6, this.age));
  }
  bend(k, dt, weight) {
    const target = -0.105 * weight;
    // Damped spring, substepped for irregular display updates.
    for (let left = dt; left > 0; left -= 1 / 60) {
      const step = min(left, 1 / 60);
      this.velocity[k] += (205 * (target - this.load[k]) - 14 * this.velocity[k]) * step;
      this.load[k] += this.velocity[k] * step;
    }
    return this.load[k];
  }
  step(dt, meter) {
    const active = meter.activity ?? 1;
    // Let the ray reach the prism before slowing to the quieter procession.
    dt *= mix(this.age < split ? 0.55 : 0.32, 1, active);
    const beat = this.air.beats !== this.beats;
    this.beats = this.air.beats;
    this.age += dt;
    const { age } = this;
    if (active > 0.55 && this.omen.value.y >= 0 && age < split) this.many = true;
    // Not while something is being read on the rays.
    if (!this.many && this.lift === never && !this.reading && age > split + 15 && (beat || age > split + 17)) this.lift = age;
    if (age > this.end) {
      this.age = -0.6;
      this.many = false;
      this.lift = never;
      this.round++;
      this.order = this.order.map((place) => 6 - place);
      this.sense = -this.sense;
    }
    // Each hops on its own note.
    for (let k = 0; k < 7; k++) {
      const v = meter.values[Math.floor(1.7 * k)];
      this.quiet[k] += (v - this.quiet[k]) * -Math.expm1(-2.5 * dt);
      this.hopped[k] += dt;
      if (v - this.quiet[k] > 0.16 && this.hopped[k] > 0.62) {
        this.hopped[k] = 0;
        this.look[k] = this.look[k] ? 0 : 1;
      }
    }
    for (let k = 0; k < cast; k++) {
      const loud = meter.values[Math.floor(1.7 * min(k, 6))];
      const rate = this.rates?.[k] ?? 3.2;
      this.flap[k] += dt * TAU * rate * (this.still ? 0.3 : 0.92 + 0.3 * loud);
    }
  }
  // Long enough for every bird to be out of the picture or back in the glass.
  get end() {
    return this.many ? split + 19.5 : this.lift + 15.2;
  }
  // Seconds since bird k left the glass.
  since(k, t) {
    return t - split - 0.21 * (6 - k);
  }
  perch(k) {
    return [4.9 + 1.12 * this.order[k], lane(k, 9)];
  }
  // Whether it is time for bird k to come down on its ray; until then it is on its way.
  rests(k, t) {
    return k < 7 && !this.many && t <= this.lift + 0.09 * this.order[k] && this.since(k, t) > 0.72 * this.takes(k);
  }
  takes(k) {
    return 4.6 + 0.22 * this.order[k];
  }
  // Bird k at time t: x, y, z, how white it is, how big, folded. 7 is the white one.
  at(k, t, out) {
    const { lift, merge } = this;
    if (k === 7) {
      if (t < split + 0.2) {
        // In along the ray, over it and under it.
        const u = clamp((t - 0.3) / (split - 0.3)),
          x = mix(-7.6, gate[0] + 1.8, 0.6 * u + 0.4 * u ** 6),
          loose = smooth(0.82, 0.55, u);
        out[0] = x;
        out[1] = ray(x) + loose * (0.62 + 0.3 * sin(1.5 * t));
        out[2] = 0.9 * loose;
        out[4] = 1.6;
      } else {
        out[4] = 0;
        out[0] = heart[0];
        out[1] = heart[1];
        out[2] = 0;
        if (t > this.lift + dawn) {
          this.together(t, out);
          const go = max(0, t - merge - 2.4);
          out[0] -= 0.75 * go * go;
          out[1] += 0.03 * go * go;
          out[2] += 0.5 * go;
        }
      }
      out[3] = 1;
      out[5] = 0;
      return out;
    }
    const s = this.since(k, t);
    out[3] = smooth(0.5, 0, s);
    out[5] = 0;
    // Full size from the start: it is inside the glass, and comes out through the face.
    out[4] = s < 0 ? 0 : 1;
    if (s < 0) {
      out[0] = heart[0];
      out[1] = heart[1];
      out[2] = 0;
      return out;
    }
    const apart = berth[k] * smooth(0, 0.3, s) * smooth(2.4, 0.8, s);
    if (this.many) {
      const d = speed * s,
        far = d - deep;
      if (far < 0) {
        out[0] = heart[0] + d;
        out[1] = mix(heart[1], exit[1], d / deep);
        out[2] = apart;
        return out;
      }
      const [x, y] = arch(k, far);
      out[0] = x;
      out[1] = y;
      // In front of the flock that comes after them.
      out[2] = apart + (1.15 + 0.4 * (k % 2 ? 1 : -1)) * smooth(0.4, 3, s);
      return out;
    }
    const [px, py] = this.perch(k),
      u = clamp(s / this.takes(k)),
      e = u * (1.62 - 0.62 * u * u);
    const x = mix(heart[0], px, min(1, e));
    const free = sin(PI * u) ** 1.2;
    out[0] = x;
    out[1] = lane(k, x) + free * (0.24 + 0.16 * sin(2.2 * t + k));
    out[2] = apart + free * (0.75 + 0.85 * sin(1.9 * k + 0.6));
    out[5] = smooth(0.94, 1, u);
    if (u >= 1) out[1] = py;
    // It stands on its feet, not on its belly.
    out[1] += perchHeight * out[5];
    out[4] *= 1.25;
    const l = t - lift - 0.09 * this.order[k];
    if (l > 0) {
      // Up, and round and round; then they fall in side by side, each at the height it
      // had, and go the white one's way, closer and closer, until each is only its light.
      const [cx, cy] = [8.2, 0.9];
      const a = this.wheel(k, t - lift);
      const r = 1.95,
        go = smooth(0, 1.9, l),
        abreast = this.abreast(t),
        wide = 1 - 0.97 * smooth(1, 0.15, this.grown(k, t)),
        row = this.row(k);
      out[0] = mix(out[0], mix(cx + 1.3 * r * cos(a), cx + wide * (0.5 * abs(row) - 0.6), abreast), go);
      out[1] = mix(out[1] + 0.5 * sin(PI * clamp(l / 1.9)), mix(cy + r * sin(a), 0.85 + 0.12 * sin(1.4 * t) - 0.56 * row * wide, abreast), go);
      out[2] = mix(out[2], mix(0.9 * sin(a + 0.8), 1.2 + (row % 2 ? 0.7 : -0.7) * wide, abreast), go);
      out[5] = smooth(0.25, 0, l);
      if (this.grown(k, t) <= 0) out[4] = 0;
    }
    return out;
  }
  // Where in the wheel bird k is, l seconds after the start; it stops as they fall in.
  wheel(k, l) {
    const p = clamp((l - 4.7) / 2.2),
      turned = min(l, 4.7) + 2.2 * (p - p ** 3 + p ** 4 / 2);
    return (k / 7) * TAU + this.sense * (0.7 * turned + 0.12 * turned * turned);
  }
  // Which place that gives it beside the others, -3 the highest: none crosses another.
  row(k) {
    const high = sin(this.wheel(k, 9));
    let above = 0;
    for (let i = 0; i < 7; i++) above += sin(this.wheel(i, 9)) > high;
    return above - 3;
  }
  // How far the seven have fallen in beside one another.
  abreast(t) {
    return smooth(4.7, 6.9, t - this.lift);
  }
  // How much of bird k has feathers; the rest of it is light. In the wheel the seven
  // go back into the light they came from, and the white one comes out of it.
  grown(k, t) {
    const l = t - this.lift;
    if (l < 0 || t < split + 1) return 1;
    return k === 7 ? smooth(dawn, dawn + 2.2, l) : 1 - smooth(6.5 + 0.05 * k, 8 + 0.05 * k, l);
  }
  // The place where they become one.
  together(t, out) {
    out[0] = 8.2;
    out[1] = 0.85 + 0.12 * sin(1.4 * t);
    out[2] = 1.2;
    out[4] = 1.75;
  }
}
// The white ray comes a little from below.
export const ray = (x) => gate[1] + 0.085 * (x - gate[0]);
// How far bird k has flown from the glass when it is at the top of its bow.
const climb = (k) => (1.25 + Math.PI / 2 - 0.87) * bow(k);
// The way of a flock: out of the glass, up in a bow over it, and from the top of
// the bow on and up, out of the top left of the picture.
export function arch(k, s) {
  const R = bow(k),
    first = 1.25 * R;
  if (s < first) {
    const u = s / first,
      a = (1 - u) * (1 - u),
      b = 2 * u * (1 - u),
      c = u * u;
    return [
      a * exit[0] + b * 1.02 * R + c * R * cos(0.87),
      a * exit[1] + b * -0.95 + c * (FLOOR + R * sin(0.87)),
    ];
  }
  if (s < climb(k)) {
    const q = 0.87 + (s - first) / R;
    return [R * cos(q), FLOOR + R * sin(q)];
  }
  // Every row is at the same height, far above the picture, seven further on.
  // Nine on it waits there, full size and unseen, and can fly home from there.
  const d = min(9, s - climb(k)),
    top = FLOOR + R;
  return [-d, top + ((7 - top) / 49) * d * d];
}
