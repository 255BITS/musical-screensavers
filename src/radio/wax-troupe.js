import { TAU, clamp, mix } from '../random.js';
import { circulation, waxDrop } from './wax.js';
import { horizon } from './foresight.js';

const { sin, cos, abs, hypot, PI, max, min, ceil, floor: floor_ } = Math;

// All the wax in the lamp is a list of round cones: two ends, a radius at each,
// a color, and how softly the piece runs into its neighbors. The first ones
// make up a figure, the last ones are the loose blobs.
export const cast = 46;
export const loose = 14;
export const pieces = cast + loose;
export const stride = 10;
export const floor = -1.47;
// The glass, turned about the vertical.
export const glassRadius = (y) => 1.62 - 0.14 * (y + 0.3) ** 2 - 0.06 * (y + 0.3);

const colors = { wax: 0, gold: 1, ivory: 2, dark: 3 };
const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
// From 0 to 1 while x goes from a to b.
const ramp = (x, a, b) => ease((x - a) / (b - a));
const between = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
function put(out, ax, ay, az, ar, bx, by, bz, br) {
  out[0] = ax;
  out[1] = ay;
  out[2] = az;
  out[3] = ar;
  out[4] = bx;
  out[5] = by;
  out[6] = bz;
  out[7] = br;
}
// A smooth way through a list of [time, value].
function track(t, ...keys) {
  let i = 0;
  while (i < keys.length - 1 && t > keys[i + 1][0]) i++;
  const [a, b = a] = [keys[i], keys[i + 1]];
  const q = b[0] > a[0] ? ease((t - a[0]) / (b[0] - a[0])) : 0;
  return Array.isArray(a[1]) ? between(a[1], b[1], q) : mix(a[1], b[1], q);
}

// Where the elbow is, when the shoulder and the hand are given.
function joint(a, b, upper, lower, bend) {
  const d = b.map((v, k) => v - a[k]);
  let far = hypot(...d);
  const reach = upper + lower - 0.002;
  if (far > reach) {
    b = a.map((v, k) => v + (d[k] * reach) / far);
    far = reach;
  }
  const n = b.map((v, k) => (v - a[k]) / max(far, 0.001));
  const along = (upper * upper - lower * lower + far * far) / (2 * max(far, 0.05));
  const off = Math.sqrt(max(0, upper * upper - along * along));
  const dot = bend[0] * n[0] + bend[1] * n[1] + bend[2] * n[2];
  const side = bend.map((v, k) => v - dot * n[k]);
  const size = max(0.001, hypot(...side));
  return [a.map((v, k) => v + n[k] * along + (side[k] * off) / size), b];
}

const long = { swans: 21, waltz: 28.5 };

export class Wax {
  constructor(design, drops) {
    this.plan = circulation(design);
    this.drops = drops;
    this.now = new Float32Array(stride * pieces);
    this.last = new Float32Array(stride * pieces);
    this.gowns = new Float32Array(16);
    this.lastGowns = new Float32Array(16);
    this.rise = drops.map((a, i) => ((i * 0.618034 + 0.07 * a[3]) % 1) + 1);
    this.home = new Float32Array(loose);
    this.heat = 0;
    this.time = 0;
    this.act = 'lamp';
    this.age = 0;
    this.melt = -1;
    this.quiet = 2.6;
    this.shown = 0;
    this.clear = 0;
    // The director decides who comes first.
    this.order = design[7] + 0.6 * design[4] > 0 ? ['swans', 'waltz'] : ['waltz', 'swans'];
    this.beat = 0;
    this.waited = 0;
    this.bed = 0;
    this.kick = 0;
    this.sway = 0;
    this.swing = 0;
    this.whirl = 0;
    this.spin = 0;
    this.lifted = 0;
    this.toss = 0;
    this.held = [0, 0, 0];
    this.born = [0, 0, 0];
    this.kept = [0, 0, 0];
    this.point = [];
    // How far the wax is drawn into one mound, and what broke out of it.
    this.charge = this.squat = this.strain = 0;
    this.burst = null;
    // One piece at a time: two ends and a radius at each, as they are laid.
    this.shape = new Float64Array(8);
    this.from = new Float64Array(8);
    this.to = new Float64Array(8);
    this.struck = null;
  }
  begin(act) {
    this.act = act;
    this.age = 0;
    this.melt = -1;
    this.whirl = this.spin = 0;
    this.lifted = 0;
  }
  // One tick. rare is the age of the set piece in seconds, or -1.
  step(dt, { punch, bands, view, response, stroke, rare, calm, foresight }) {
    this.last.set(this.now);
    this.lastGowns.set(this.gowns);
    const still = foresight ? foresight.pause[1] : 0;
    if (foresight) this.brace(dt, foresight, rare);
    // In a silence everything hangs where it is.
    this.time += dt * (1 - 0.92 * still);
    this.age += dt;
    this.quiet += this.charge > 0 || this.burst ? -this.quiet * dt : dt;
    this.waited += dt;
    const hit = max(0, punch[0] - this.bed);
    this.bed += (punch[0] - this.bed) * -Math.expm1(-dt * 3.4);
    this.kick += (hit - this.kick) * -Math.expm1(-dt * (hit > this.kick ? 22 : 5));
    const busy = this.charge > 0.05 || !!this.burst;
    const down = (hit > 0.13 && this.waited > 0.34) || this.waited > (calm ? 1.6 : 0.96);
    if (down) {
      this.waited = 0;
      this.beat++;
    }
    // The bodies lean to one side for a beat, then to the other.
    const lean = this.beat % 2 ? 1 : -1;
    this.swing += dt * ((calm ? 6 : 16) * (lean - this.sway) - (calm ? 4 : 5.5) * this.swing);
    this.sway += dt * this.swing;
    this.lifted += (this.kick - this.lifted) * -Math.expm1(-dt * 9);

    const over = this.act === 'genie' ? rare < 0 : this.age > (long[this.act] ?? 1e9);
    if (this.act === 'lamp') {
      if (rare >= 0) this.begin('genie');
      else if (!busy && !(foresight?.until < 11) && (this.quiet > 5.6 || (this.quiet > 4.2 && down && hit > 0.13)))
        this.begin(this.order[this.shown++ % 2]);
    } else if (this.melt < 0 && (over || (rare >= 0 && this.act !== 'genie') || (busy && this.act !== 'genie')))
      // A figure gives its wax back when the lamp has something else to do.
      this.melt = 0;
    if (this.melt >= 0) {
      this.melt += dt / 1.7;
      if (this.melt >= 1) {
        this.begin('lamp');
        this.quiet = rare >= 0 ? 9 : 0;
      }
    }
    this.heat +=
      dt * (0.055 + 0.16 * this.kick + 0.02 * punch[1]) * (calm ? 0.5 : 1) * (1 - 0.92 * still) * (1 - this.charge);
    this.clear += (Number(this.act !== 'lamp') - this.clear) * -Math.expm1(-dt * 0.9);
    this.now.fill(0);
    for (let i = 0; i < pieces; i++) this.now[stride * i + 3] = this.now[stride * i + 7] = -1;
    this.gowns.fill(0);
    this.count = 0;
    this.u = { dt, punch, bands, calm };
    if (this.act !== 'lamp') this[this.act](this.act === 'genie' ? max(0, rare < 0 ? 99 : rare) : this.age);
    this.blobs(view, response, stroke, bands);
    for (let i = 0; i < pieces; i++) {
      if (this.now[stride * i + 3] < 0) continue;
      this.contain(stride * i);
      this.contain(stride * i + 4);
    }
  }
  // Before a big moment the wax sinks and swells into one broad mound, which
  // holds its breath. On the moment it lets go and opens into a picture: a
  // wreath of beads, a twisted ladder or a flower, the same for the same passage.
  brace(dt, f, rare) {
    this.struck ??= f.struck;
    if (this.burst) this.burst.age += dt;
    if (this.burst?.age > 4.2) this.burst = null;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      const hold = min(1, 1.5 * this.charge);
      // A weak one right after another leaves the open picture alone, and the
      // half-made mound sinks back by itself.
      if (hold > 0.1 && rare < 0 && (!this.burst || hold > 0.9)) {
        this.burst = {
          age: 0,
          hold,
          strain: this.strain,
          kind: f.pick('lava', 3),
          big: f.landedGrand,
          wide: 1 + 0.12 * min(2, f.times) + 0.1 * f.landedGrand,
        };
        this.charge = this.strain = 0;
      }
    }
    const goal = rare >= 0 ? 0 : f.until < horizon ? ease((horizon - f.until) / 3.9) * min(1, f.force) : 0;
    this.charge += max(-0.9 * dt, min(0.5 * dt, goal - this.charge));
    // Up to the moment it strains upward and shakes, so it is never at rest.
    const near = f.until < 2.8 ? ease(1 - f.until / 2.8) * this.charge : 0;
    this.strain += max(-1.2 * dt, min(1.2 * dt, near - this.strain));
    // It ducks just before it goes.
    this.squat = f.until < 0.4 ? this.charge * ease(1 - max(0, f.until) / 0.4) : this.squat * Math.exp(-9 * dt);
  }
  // Where the i-th blob belongs in the mound.
  mound(i, swell, strain, out) {
    const ring = i < 1 ? 0 : i < 8 ? 1 : 2;
    const t = TAU * (ring === 1 ? (i - 1) / 7 : (i - 8) / 6) + 0.15 * sin(this.time + i);
    const low = 1 - 0.45 * this.squat,
      far =
        (ring === 0 ? 0 : ring === 1 ? 0.62 : 1.1) *
        (0.7 + 0.3 * swell) *
        (1 + 0.14 * this.squat) *
        (1 - 0.24 * strain),
      r = (ring === 0 ? 0.86 : ring === 1 ? 0.5 : 0.3) * (0.6 + 0.4 * swell) * (ring ? 1 : 1 - 0.08 * strain),
      y =
        floor +
        ((ring === 0 ? 0.62 : ring === 1 ? 0.22 : 0.05) * swell +
          (ring === 0 ? 0.95 : ring === 1 ? 0.34 : 0) * strain) *
          low +
        (0.025 * swell + 0.06 * strain) * sin(23 * this.time + 2 * i);
    const x = far * cos(t),
      z = far * 0.7 * sin(t);
    put(out, x, y, z, r, x * 0.8, floor - 0.3, z * 0.8, r);
  }
  // And in the picture that opens.
  bloom(i, { age, kind, big, wide }, out) {
    const turn = 0.55 * age,
      mid = 0.05;
    const dot = (x, y, z, r) => put(out, x, y, z, r, x, y - 0.02, z, r);
    if (kind === 0) {
      // A wreath; for the greatest moment a second one turns inside it.
      const inner = big && i % 2,
        t = TAU * (big ? floor_(i / 2) / 7 : i / loose) + (inner ? -turn : turn) * 1.3;
      const far = (inner ? 0.48 : 0.98) * min(wide, 1.15);
      return dot(far * cos(t), mid + far * sin(t), 0.12 * sin(3 * t), inner ? 0.14 : 0.17 + 0.07 * (i % 2));
    }
    if (kind === 1) {
      // Two strands of soft wax that wind about each other, with slow swellings
      // that travel along them as if they were being drawn out.
      const j = floor_(i / 2),
        k = min(6, j + 1);
      const a = 0.9 * j + PI * (i % 2) + turn * 2,
        b = 0.9 * k + PI * (i % 2) + turn * 2;
      const thick = (n) => 0.13 * wide * (1 + 0.22 * sin(2.6 * age - 1.4 * n));
      return put(
        out,
        0.68 * wide * cos(a),
        mid + 0.4 * (j - 3),
        0.68 * sin(a),
        thick(j),
        0.68 * wide * cos(b),
        mid + 0.4 * (k - 3),
        0.68 * sin(b),
        thick(k),
      );
    }
    if (i === 0) return dot(0, mid, 0.1, 0.34 * wide);
    const petal = i < 7,
      t = TAU * (petal ? (i - 1) / 6 : (i - 7) / 7) + (petal ? turn : -turn) * 0.6;
    const x = cos(t),
      y = sin(t);
    if (petal)
      put(out, 0.34 * x, mid + 0.34 * y, 0, 0.09, 0.8 * x * wide, mid + 0.8 * y * wide, 0, 0.23 * wide);
    else dot(1.2 * x, mid + 1.2 * y, -0.1, big ? 0.16 : 0.11);
  }
  // Nothing reaches through the glass.
  contain(k) {
    const { now } = this;
    const room = glassRadius(clamp(now[k + 1], -1.7, 1.8)) - now[k + 3] - 0.07;
    const r = hypot(now[k], now[k + 2]);
    if (r > room) {
      const s = max(0, room) / r;
      now[k] *= s;
      now[k + 2] *= s;
    }
  }
  lay(i, a, ra, b, rb, dye, soft) {
    const { now } = this,
      k = stride * i;
    now.set(a, k);
    now[k + 3] = ra;
    now.set(b, k + 4);
    now[k + 7] = rb;
    now[k + 8] = dye;
    now[k + 9] = soft;
  }
  // A figure is drawn up out of the pool as one mass. While e goes from 0 to 1
  // the space that holds it opens: first a drop on a neck, then the body in it,
  // then what stands out from the body. Ends that touch stay together, so a
  // limb can only grow out of the wax and never fly to it.
  mold({ e, x = 0, z = 0, height, wide = 1, girth = 0.3, place }) {
    const stem = floor - 0.42,
      up = 1 - (1 - clamp(e / 0.62)) ** 2.4;
    const grow = (h, r) =>
      ramp(e, 0.3 + 0.2 * h + 0.2 * min(1, r / 0.6), 0.62 + 0.18 * h + 0.2 * min(1, r / 0.6));
    const press = (p) => {
      const h = clamp((p[1] - floor) / height);
      const q = grow(h, hypot(p[0] - x, p[2] - z));
      return [
        x + (p[0] - x) * mix(0.1, wide, q),
        // Hair and hats wait inside the drop.
        stem + (mix(min(p[1], floor + 0.86 * height), p[1], q) - stem) * up,
        z + (p[2] - z) * mix(0.1, 1, q),
        q,
        h,
      ];
    };
    // A foot, a neck, and a round drop on top.
    const fat = (h) => girth * mix(0.38 + 0.75 * (1 - ramp(h, 0, 0.3)), 1, ramp(h, 0.45, 0.85));
    return (a, ra, b, rb, dye = 'wax', soft = 0.12, trunk = false) => {
      if (this.count >= cast) return;
      const p = press(place ? place(a) : a),
        q = press(place ? place(b) : b);
      const size = (r, [, , , open, h]) => (trunk ? mix(fat(h), r, open) : r * mix(0.55, 1, open));
      const k = mix(trunk ? 0.3 : min(soft, 0.06), soft, min(p[3], q[3]));
      this.lay(this.count++, p.slice(0, 3), size(ra, p), q.slice(0, 3), size(rb, q), colors[dye] ?? dye, k);
    };
  }
  // The gown of a dancer is the pool itself, pulled up to her waist.
  gown(i, x, z, waist, hem, tight, turn, folds) {
    this.gowns.set([x, z, waist, hem, tight, turn, folds, 1], 8 * i);
  }

  // Warm wax lets go of the pool, goes up as a ball with a tail, cools under
  // the lid and comes down again. A kick is a push from below.
  blobs(view, response, stroke, bands) {
    const { clear } = this;
    for (let i = 0; i < loose; i++) {
      const a = this.drops[i];
      const big = i % 7 < 3,
        bead = i % 7 > 4;
      const size = big ? 0.37 + 0.07 * a[6] : bead ? 0.1 + 0.02 * a[5] : 0.23 + 0.04 * a[6];
      const pace = (big ? 0.72 : 1) * (1 + 0.24 * a[0]);
      const life = (this.rise[i] + this.heat * pace) % 1;
      const up = life < 0.56;
      const q = up ? life / 0.56 : 1 - (life - 0.56) / 0.44;
      let y = mix(floor - 0.5, 1.98, q * q * (3 - 2 * q) * 0.55 + 0.45 * q);
      const drift = waxDrop(this.plan, this.time, a, i % 21, view, response, this.point, stroke);
      const open = 1 - 0.55 * ease((abs(y) - 0.9) / 1.1);
      let x = (4.1 * (drift[0] - 0.5) + 0.42 * sin(i * 2.4)) * open,
        z = 3 * (drift[2] - 0.5) * open;
      y += 1.4 * (drift[1] - 0.5) * open;
      let r = size * (1 + 0.16 * bands[i % 12]) * (big ? 1 : 1 - 0.3 * abs(2 * q - 1));
      let tail = (up ? 0.9 : -0.35) * size * (1 - abs(2 * q - 1)) + (up ? 1.7 : 0) * size * this.kick;
      if (bead) {
        // The beads stay for the show, behind the figure and out of its way.
        const t = -PI * (0.12 + 0.76 * ((i * 0.618034) % 1)) + 0.1 * sin(this.time * 0.3 + i);
        x = mix(x, 1.3 * cos(t), clear);
        z = mix(z, 1.1 * sin(t), clear);
      } else {
        // Whatever is under way when a figure comes goes home first.
        if (clear < 0.03) this.home[i] = y < 0.2 ? floor - 0.75 : 2.3;
        y = mix(y, this.home[i], clear * clear * (3 - 2 * clear));
        tail *= 1 - clear;
      }
      const { shape, from, to, burst, charge } = this;
      put(shape, x, y, z, r, x * 0.94, y - tail, z * 0.94, r * (up ? 0.62 : 0.85));
      let soft = 0.36,
        dye = i % 5 === 2 ? 1 : 0;
      if (burst) {
        // It leaps out of the mound at once, hangs there, and comes home.
        const fly = 1 - (1 - clamp(burst.age / 0.55)) ** 3,
          open = burst.hold * (1 - ramp(burst.age, 2.7, 4.2));
        this.mound(i, 1, burst.strain, from);
        this.bloom(i, burst, to);
        for (let n = 0; n < 8; n++) shape[n] = mix(shape[n], mix(from[n], to[n], fly), open);
        // Strands stay joined along their length.
        soft = mix(soft, (burst.kind === 1 ? 0.17 : 0.1) + 0.2 * (1 - fly), open);
        if (burst.big) dye = open > 0.5 && i % 2 ? 1 : dye;
      }
      if (charge > 0) {
        const k = ease(charge);
        this.mound(i, charge, this.strain, to);
        for (let n = 0; n < 8; n++) shape[n] = mix(shape[n], to[n], k);
        soft = mix(soft, 0.36, k);
      }
      const at = stride * (cast + i);
      this.now.set(shape, at);
      this.now[at + 8] = dye;
      this.now[at + 9] = soft;
    }
  }
  // How far a figure has come out, with its end in mind.
  out(t, seconds) {
    return clamp(t / seconds) * (this.melt >= 0 ? 1 - this.melt : 1);
  }
  // With `from`, each half starts as a drop hanging there, and k is how far it has
  // come to its place.
  heart(size, y, tilt = 0, dye = 'wax', x = 0, soft = 0.1, from, k = 1) {
    if (size <= 0.01) return;
    const beat = 1 + 0.16 * this.lifted;
    for (const s of [-1, 1]) {
      let a = [x + s * 0.47 * size * beat, y + 0.42 * size, tilt * s * 0.4 * size],
        b = [x + s * 0.03 * size, y - 0.92 * size, 0],
        ra = 0.52 * size * beat,
        rb = 0.06 * size;
      const drop = from?.[s < 0 ? 0 : 1];
      if (drop) {
        a = between(drop, a, k);
        b = between([drop[0], drop[1] - 0.03, drop[2]], b, k);
        ra = mix(0.02, ra, k);
        rb = mix(0.012, rb, k);
      }
      this.lay(cast - (s < 0 ? 2 : 1), a, ra, b, rb, colors[dye] ?? dye, soft);
    }
  }

  // The neck that every blob has is the neck of a swan. A second one comes, they
  // bow to each other, and what is left open between the two necks is a heart.
  swans(t) {
    const bow = ramp(t, 9, 11.6) * (1 - ramp(t, 17.2, 18.8));
    const filled = ramp(t, 11.6, 13.4),
      gone = ramp(t, 15, 18.6);
    const flap = this.lifted;
    const { hand } = this.plan;
    const beaks = [];
    for (const s of [-1, 1]) {
      const first = s === -hand;
      const own = first ? t : t - 4.4;
      const e = this.out(own, 3.6);
      if (e <= 0) continue;
      // Both start apart and only ever close in: a swan does not swim backwards.
      const far = track(t, [0, 0.9], [9, 0.88], [11.6, 0.755]);
      // From the swan's own space, where x points at the partner.
      const roll = 0.03 * this.sway,
        bob = 0.025 * sin(1.7 * this.time + s) - 0.05 * flap;
      const place = ([x, y, z]) => [s * (far - x * 0.94), floor - 0.13 + bob + (y + roll * x), z * s];
      const put = this.mold({ e, x: s * (far - 0.2), height: 1.62, girth: 0.22, place });
      const look = first ? ramp(t, 4.6, 6) * (1 - ramp(t, 6.4, 7.4)) : 0;
      const nod = 0.05 * this.sway * (1 - bow),
        up = 0.1 * ramp(t, 16, 17.4);
      const pose = (a, b) => between(a, b, bow);
      const neck = [
        pose([0.4, 0.34, 0], [0.54, 0.32, 0]),
        pose([0.56, 0.58, 0], [0.6, 0.58, 0]),
        pose([0.46, 0.86, 0], [0.38, 0.87, 0]),
        pose([0.3 + nod * 0.4, 1.12, 0], [0.24, 1.18, 0]),
        pose([0.32 + nod, 1.4 + up, 0.03 * look], [0.34, 1.45, 0]),
        pose([0.5 + nod, 1.53 + up, 0.05 * look], [0.54, 1.5, 0]),
      ];
      const head = pose([0.66 + nod, 1.47 + up - 0.04 * look, 0.08 * look], [0.665, 1.36, 0]);
      const beak = pose([0.94 + nod, 1.35 + up - 0.1 * look, 0.12 * look], [0.752, 1.1, 0]);
      const bill = between(head, beak, 0.36);
      put([-0.24, 0.2, 0], 0.27, [0.34, 0.25, 0], 0.25, 'wax', 0.16, true);
      put([-0.4, 0.3, 0], 0.17, [-0.66, 0.5, 0], 0.035, 'wax', 0.16);
      // One smooth line through those six, or the neck has knuckles.
      const girths = [0.19, 0.135, 0.108, 0.093, 0.086, 0.09];
      const along = (u) => {
        const i = min(4, Math.floor(u)),
          q = u - i;
        const [a, b, c, d] = [neck[max(0, i - 1)], neck[i], neck[i + 1], neck[min(5, i + 2)]];
        return b.map(
          (v, k) =>
            v +
            0.5 *
              q *
              (c[k] - a[k] + q * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + q * (3 * (v - c[k]) + d[k] - a[k]))),
        );
      };
      const wide = (u) => mix(girths[min(4, Math.floor(u))], girths[min(5, Math.floor(u) + 1)], u % 1);
      for (let i = 0; i < 8; i++)
        put(
          along(i * 0.625),
          wide(i * 0.625),
          along((i + 1) * 0.625),
          wide((i + 1) * 0.625),
          'wax',
          i ? 0.025 : 0.12,
          true,
        );
      put(neck[5], 0.09, head, 0.112, 'wax', 0.03, true);
      put(bill, 0.055, beak, 0.026, 'gold', 0.025);
      beaks[s < 0 ? 0 : 1] = place(beak);
      put([bill[0] - 0.02, bill[1] + 0.045, bill[2]], 0.034, bill, 0.036, 'dark', 0.02);
      const eye = [mix(head[0], beak[0], 0.12), head[1] + 0.03, head[2]];
      put([eye[0], eye[1], eye[2] - 0.098], 0.025, [eye[0], eye[1], eye[2] + 0.098], 0.025, 'dark', 0.004);
      // Two feathers on each side, which lift on a beat and stand like sails
      // when the two of them have found each other.
      const wings = 0.16 + 0.5 * flap + 0.5 * ramp(own, 3, 4.2) * (1 - ramp(own, 5.2, 6.4)) + 0.34 * bow;
      for (const side of [-1, 1]) {
        const out = side * (0.2 + 0.16 * wings);
        put(
          [0.2, 0.42, side * 0.17],
          0.13,
          [-0.34 + 0.08 * wings, 0.54 + 0.55 * wings, out],
          0.075,
          'wax',
          0.09,
        );
        put(
          [-0.02, 0.44, side * 0.15],
          0.12,
          [-0.54 + 0.12 * wings, 0.62 + 0.42 * wings, out * 0.9],
          0.05,
          'wax',
          0.09,
        );
      }
    }
    // A drop from each beak, and the two run together. When the wax is called
    // back it falls into the pool.
    if (filled > 0 && beaks.length === 2) {
      const fall = max(0, this.melt) ** 2;
      const y = mix(floor + 0.83 + 1.3 * gone, floor - 0.6, fall);
      this.heart(0.36 * (1 - 0.15 * gone), y, 0, 'gold', 0, 0.09, beaks, filled);
    }
  }

  // Arms, a chest and a head on a gown that is still part of the pool.
  body(put, { man, hands, bends, bow = 0, tip = 0 }) {
    const s = man ? 1.06 : 1,
      f = floor;
    const up = (y) => f + y * s;
    const chest = [0.05 * tip, up(1.74), 0.1 * bow + 0.02];
    const neck = [0.08 * tip, up(1.99), 0.16 * bow];
    const h = [0.13 * tip, up(2.29), 0.3 * bow + 0.02];
    const on = (x, y, z) => [h[0] + x, h[1] + y - 0.1 * bow * z, h[2] + z];
    if (man) {
      put([0, up(1.2), 0], 0.15, [0, up(1.42), 0], 0.145, 1, 0.12, true);
      put([0, up(1.42), 0], 0.145, chest, 0.185, 1, 0.1, true);
      put([-0.2, up(1.88), chest[2]], 0.085, [0.2, up(1.88), chest[2]], 0.085, 1, 0.1);
    } else {
      put([0, up(1.2), 0], 0.125, [0, up(1.42), 0], 0.115, 0, 0.12, true);
      put([0, up(1.42), 0], 0.115, [chest[0], chest[1], chest[2] + 0.03], 0.155, 0, 0.1, true);
      put([-0.17, up(1.87), chest[2]], 0.066, [0.17, up(1.87), chest[2]], 0.066, 0, 0.1);
    }
    const dye = man ? 1 : 0;
    put([chest[0], up(1.8), chest[2]], 0.1, neck, 0.06, dye, 0.08, true);
    put(neck, 0.06, on(0, -0.1, -0.02), 0.065, dye, 0.05, true);
    put(on(0, 0.03, -0.02), 0.145, on(0, 0.06, -0.05), 0.15, dye, 0.06, true);
    put(on(0, -0.03, 0.045), 0.105, on(0, -0.13, 0.085), 0.055, dye, 0.06);
    put(on(0, 0.02, 0.135), 0.014, on(0, -0.035, 0.175), 0.021, dye, 0.03);
    if (man) put(on(0, 0.115, -0.045), 0.16, on(0, -0.03, -0.12), 0.125, 'dark', 0.02);
    else {
      put(on(0, 0.13, -0.13), 0.085, on(0, 0.2, -0.17), 0.09, 'gold', 0.02);
    }
    for (const k of [0, 1]) {
      const side = k ? -1 : 1;
      const shoulder = [side * (man ? 0.24 : 0.2), up(1.87), chest[2]];
      const [elbow, hand] = joint(shoulder, hands[k], 0.45 * s, 0.42 * s, bends?.[k] ?? [side, -0.5, -0.4]);
      const tips = elbow.map((v, i) => hand[i] + (hand[i] - v) * 0.3);
      put(shoulder, 0.07 * s, elbow, 0.052, dye, 0.07);
      put(elbow, 0.052, hand, 0.036, dye, 0.03);
      put(hand, 0.038, tips, 0.02, dye, 0.03);
    }
  }
  // A dancer rises in a gown of wax. A partner is poured beside her, they waltz,
  // and at the end they hold each other until the two are one heart.
  waltz(t) {
    const { dt, punch, calm } = this.u;
    const together = ramp(t, 8.6, 11.6),
      close = ramp(t, 18.6, 20.6),
      one = ramp(t, 21, 23.4);
    const beat = this.lifted;
    const speed = calm ? 0.5 : 1;
    const solo = ramp(t, 3.6, 4.6) * (1 - ramp(t, 7.4, 8.6));
    const pair = ramp(t, 12, 13.4) * (1 - ramp(t, 18.4, 20.4));
    const aim = solo * (this.beat % 4 === 3 ? 6.4 : 0.7) + pair * (1.05 + 0.9 * punch[1]);
    this.spin += (aim * speed - this.spin) * -Math.expm1(-dt * 3.2);
    this.whirl += this.spin * dt * this.plan.hand;
    // By the time the partner is there, she has turned to the room again.
    const home = Math.round(this.whirl / TAU) * TAU;
    if (t > 7.4 && t < 12) this.whirl += (home - this.whirl) * -Math.expm1(-dt * 2.6);
    if (t > 18.4) this.whirl += (Math.round(this.whirl / PI) * PI - this.whirl) * -Math.expm1(-dt * 2);
    const gap = 0.34 * together - 0.13 * close,
      swell = this.spin / 6;
    const c = cos(this.whirl),
      s = sin(this.whirl);
    const world = ([x, y, z]) => [x * c + z * s, y, -x * s + z * c];
    const left = 1 - one;
    // First the lady. Alone she faces the room, later her partner.
    const lady = this.out(t, 4);
    const faces = (side, amount) => {
      const a = (side * PI * amount) / 2;
      return ([x, y, z]) => [x * cos(a) + z * sin(a), y, -x * sin(a) + z * cos(a)];
    };
    const sway = 0.09 * this.sway;
    const people = [{ side: 1, e: lady, man: false }];
    if (t > 8.4) people.push({ side: -1, e: this.out(t - 8.4, 3.6), man: true });
    for (const { side, e, man } of people) {
      if (one >= 1) break;
      const turned = faces(-side, man ? 1 : together);
      const lean = 0.05 * sway;
      // He is poured beside her and steps up to her.
      const seat = side * (gap + (man ? 0.42 * (1 - ramp(t, 10.6, 12.4)) : 0));
      const body = (p) => {
        const q = turned(p);
        const h = clamp((p[1] - floor) / 2.6);
        const a = world([q[0] + seat + sway * h * (0.5 + pair) - side * 0.05 * close * h, q[1], q[2] + lean]);
        // What becomes the heart is drawn into the middle of it.
        return [
          a[0] * mix(1, 0.3, one),
          mix(a[1], 0.15 + 0.12 * (a[1] - 0.15), one),
          a[2] * mix(1, 0.3, one),
        ];
      };
      const mid = body([0, floor + 1, 0]);
      const put = this.mold({ e, x: mid[0], z: mid[2], height: 2.6, girth: man ? 0.27 : 0.32, place: body });
      let hands;
      if (man)
        hands = [
          track(
            t,
            [8, [0.3, floor + 1.2, 0.2]],
            [11, [0.36, floor + 1.2, 0.25]],
            [12.6, [-0.02, floor + 1.55, 2 * gap + 0.02]],
          ),
          track(
            t,
            [11, [-0.36, floor + 1.25, 0.2]],
            [12.6, [-0.62, floor + 1.98 + 0.06 * this.sway, gap]],
            [18.6, [-0.62, floor + 1.98, gap]],
            [20.4, [-0.1, floor + 1.75, 2 * gap + 0.02]],
          ),
        ];
      else {
        // Alone she strikes a pose on every other beat.
        const p = [
          [
            [0.5, 2.62, 0.05],
            [-0.62, 1.55, 0.2],
          ],
          [
            [0.66, 2.3, 0.1],
            [-0.66, 2.3, 0.1],
          ],
          [
            [0.2, 2.78, 0.1],
            [-0.2, 2.78, 0.1],
          ],
          [
            [0.66, 1.6, 0.2],
            [-0.45, 2.66, 0.05],
          ],
        ][(this.beat >> 1) % 4];
        this.arms ??= [...p[0], ...p[1]];
        const to = [...p[0], ...p[1]];
        for (let k = 0; k < 6; k++)
          this.arms[k] += (to[k] - this.arms[k]) * -Math.expm1(-dt * (calm ? 2 : 4.4));
        const a = this.arms;
        hands = [
          track(
            t,
            [10.4, [a[0], floor + a[1], a[2]]],
            [12.6, [0.62, floor + 2 + 0.06 * this.sway, gap]],
            [18.6, [0.62, floor + 2, gap]],
            [20.4, [0.12, floor + 2.02, 2 * gap]],
          ),
          track(t, [10.4, [a[3], floor + a[4], a[5]]], [12.6, [-0.14, floor + 1.98, 2 * gap - 0.06]]),
        ];
      }
      this.body(put, { man, hands, tip: 0.6 * this.sway * (1 - close) * (man ? -1 : 1), bow: 0.35 * close });
      const open = ramp(e, 0.3, 0.9);
      const hem = man
        ? 0.2
        : mix(0.3, 0.58 + 0.13 * Math.min(1.4, swell) + 0.1 * beat - 0.12 * together, open);
      const w = body([0, floor + 1.22, 0]);
      const top = floor - 0.42 + 1.69 * (1 - (1 - clamp(e / 0.62)) ** 2.4);
      this.gown(
        man ? 1 : 0,
        w[0],
        w[2],
        mix(top, 0, one),
        hem * mix(1, 0.2, one),
        (man ? 0.15 : 0.125) * mix(1.6, 1, open) * left - 0.05 * one,
        this.whirl * 0.9 + 0.5 * this.sway,
        (man ? 0 : 0.055 + 0.02 * min(1, swell)) * open * left,
      );
    }
    if (one > 0) {
      const up = ramp(t, 24.5, 28.5);
      // It sinks into the pool whole.
      const size = 0.95 * ramp(t, 21.2, 23.8);
      this.heart(
        size,
        mix(0.1 + 0.1 * sin(0.9 * t) + 0.25 * up, floor - 1.05, max(0, this.melt) ** 2),
        0.35 * sin(0.8 * (t - 24)),
        mix(0.15, 0, one),
        0,
        0.28,
      );
    }
  }

  // This is a lamp, after all. If the music calls hard enough, he comes.
  genie(t) {
    const { punch } = this.u;
    const e = this.out(t, 4.4) * (1 - ramp(t, 16.6, 18.4));
    if (e <= 0) return;
    const swim = this.time * 1.3,
      sway = 0.05 * this.sway,
      f = floor;
    const greet = ramp(t, 8.6, 10) * (1 - ramp(t, 14.6, 16));
    const yaw = track(t, [4.4, 0], [5.4, -0.6], [6.2, -0.55], [7, 0.55], [7.7, 0.5], [8.5, 0]) + 0.5 * sway,
      dip = track(t, [7.6, 0], [8.6, 0.16], [10, 0], [14.6, 0], [15.6, 0.34]);
    const breath = 0.02 * sin(1.8 * this.time) + 0.05 * this.lifted;
    const put = this.mold({ e, height: 2.95, girth: 0.36, wide: 1 });
    const mid = (y) => 0.16 * sin(1.1 * swim + 2.2 * y) * ramp(y, 1.3, 0.2) + sway * clamp(y / 2);
    const at = (x, y, z) => [x + mid(y), f + y, z];
    // A wisp that is still in the pool, then a chest like a barrel.
    const tail = [
      [0, -0.2, 0.2],
      [0.24, 0.2, 0.13],
      [0.1, 0.5, 0.105],
      [-0.16, 0.76, 0.15],
      [0, 1.06, 0.225],
    ];
    for (let i = 0; i < 4; i++) {
      const [a, b] = [tail[i], tail[i + 1]];
      put(at(a[0], a[1], 0.7 * a[0]), a[2], at(b[0], b[1], 0.4 * b[0]), b[2], 'wax', 0.12, true);
    }
    put(at(0, 1.08, 0), 0.235, at(0, 1.12, 0), 0.24, 'gold', 0.03);
    put(at(0, 1.12, 0), 0.23, at(0, 1.5, 0), 0.3 + breath, 'wax', 0.14, true);
    for (const s of [-1, 1])
      put(at(s * 0.14, 1.52, 0.03), 0.26 + breath, at(s * 0.4, 1.72, -0.02), 0.17, 'wax', 0.12);
    const n = [mid(2) + 0, f + 1.86, 0.04];
    const c = cos(yaw),
      s = sin(yaw);
    const big = 1.17;
    const head = (x, y, z) => {
      const v = (y * cos(dip) - z * sin(dip)) * big,
        d = (z * cos(dip) + y * sin(dip)) * big;
      return [n[0] + x * big * c + d * s, n[1] + v, n[2] - x * big * s + d * c];
    };
    const face = (a, ra, b, rb, dye, soft, trunk) =>
      put(head(...a), ra * big, head(...b), rb * big, dye, soft, trunk);
    put(at(0, 1.7, 0), 0.17, head(0, 0.14, 0), 0.17, 'wax', 0.1, true);
    face([0, 0.44, 0], 0.265, [0, 0.52, -0.03], 0.25, 'wax', 0.1, true);
    face([0, 0.36, 0.1], 0.2, [0, 0.21, 0.15], 0.135, 'wax', 0.08);
    const wink = track(t, [7.7, 0], [7.95, 1], [8.3, 1], [8.6, 0]);
    const blink = (this.time * 0.31) % 1 > 0.965 ? 1 : 0;
    const glance = 0.018 * sin(0.7 * this.time) + 0.03 * yaw;
    const brow = 0.03 * punch[1] + 0.03 * greet;
    for (const k of [-1, 1]) {
      const shut = max(blink, k > 0 ? wink : 0),
        lid = 1 - 0.6 * shut;
      face([k * 0.108, 0.47, 0.215], 0.064 * lid, [k * 0.118, 0.485, 0.212], 0.062 * lid, 'ivory', 0.006);
      const eye = [k * 0.106 + glance, 0.478, 0.264];
      face(eye, 0.036 * (1 - shut), [eye[0], eye[1] + 0.012, eye[2]], 0.036 * (1 - shut), 'dark', 0.004);
      // Brows that go up in the middle: he is glad to be out.
      face(
        [k * 0.05, 0.61 + brow - 0.03 * shut, 0.235],
        0.017,
        [k * 0.19, 0.592 + brow - 0.05 * shut, 0.17],
        0.02,
        'dark',
        0.012,
      );
      face([k * 0.015, 0.318, 0.305], 0.026, [k * 0.14, 0.3, 0.265], 0.021, 'dark', 0.015);
      face([k * 0.14, 0.3, 0.265], 0.021, [k * 0.225, 0.365, 0.21], 0.01, 'dark', 0.015);
      face([0, 0.222, 0.282], 0.024, [k * 0.085, 0.25, 0.262], 0.012, 'ivory', 0.01);
      face([k * 0.265, 0.42, 0], 0.055, [k * 0.285, 0.5, -0.02], 0.045, 'wax', 0.04);
      face([k * 0.29, 0.31, 0.01], 0.045, [k * 0.29, 0.3, 0.01], 0.045, 'gold', 0.006);
    }
    face([0, 0.47, 0.25], 0.026, [0, 0.39, 0.315], 0.056, 'wax', 0.05);
    face([0, 0.12, 0.25], 0.045, [0, 0.03, 0.29], 0.018, 'dark', 0.03);
    face([0, 0.74, -0.05], 0.075, [0, 0.77, -0.05], 0.075, 'gold', 0.015);
    const flick = [0.08 + 0.4 * sway, 0.92, -0.12];
    face([0, 0.81, -0.06], 0.06, flick, 0.085, 'dark', 0.05);
    face(flick, 0.085, [0.27 + 1.2 * sway, 0.82, -0.18], 0.018, 'dark', 0.05);
    // The arms are folded, then opened, and he juggles with drops of the wax.
    const palms = [];
    for (const k of [1, -1]) {
      const shoulder = at(k * 0.47, 1.72, 0);
      const folded = at(-k * 0.2, 1.36 + 0.07 * k, 0.44),
        given = at(k * 0.72, 1.62 + 0.1 * this.lifted, 0.42);
      const goal = between(folded, given, greet);
      goal[2] += 0.25 * sin(PI * greet);
      const [elbow, hand] = joint(shoulder, goal, 0.44, 0.5, [k, -1.1 + 0.4 * greet, 0.15]);
      const palm = elbow.map((v, i) => hand[i] + (hand[i] - v) * 0.24);
      if (greet > 0) palm[1] += 0.06 * greet;
      put(shoulder, 0.15, elbow, 0.105, 'wax', 0.08);
      put(elbow, 0.105, hand, 0.075, 'wax', 0.04);
      put(hand, 0.082, palm, 0.06, 'wax', 0.05);
      const side = hand.map((v, i) => mix(v, palm[i], 0.3));
      put(side, 0.05, [side[0] - k * 0.1, side[1] + 0.13, side[2] + 0.03], 0.034, 'wax', 0.04);
      palms.push(palm);
    }
    const was = this.toss;
    this.toss += this.u.dt * (this.u.calm ? 0.2 : 0.34 + 0.5 * this.lifted);
    const melt = max(0, this.melt);
    if (greet <= 0) this.held.fill(0);
    for (let i = 0; i < 3; i++) {
      const x = this.toss + i / 3,
        x0 = was + i / 3;
      // Each leg of the round ends in a hand. A bead swells in that palm before it
      // leaves, and sinks back into the one that keeps it.
      // held: 0 none, 1 swelling, 2 in the round, 3 on its last way, 4 sinking in.
      const home = t > (this.u.calm ? 10.8 : 12.2),
        over_ = ceil(x) - x,
        under = ceil(x - 0.64) - (x - 0.64),
        left = min(over_, under);
      if (floor_(x) !== floor_(x0) || floor_(x - 0.64) !== floor_(x0 - 0.64)) {
        const state = this.held[i];
        if (state === 1) this.held[i] = 2;
        else if (state === 2 && home) this.held[i] = 3;
        else if (state === 3) {
          this.held[i] = 4;
          this.born[i] = this.toss;
          this.kept[i] = floor_(x) !== floor_(x0) ? 0 : 1;
        }
      }
      if (this.held[i] === 0 && left < 0.2 && greet > 0.6 && !home && !melt) this.held[i] = 1;
      const slot = this.count++,
        state = this.held[i];
      if (!state) continue;
      let p,
        k = 1;
      if (state === 1 || state === 4) {
        const hand = state === 4 ? this.kept[i] : over_ < under ? 0 : 1;
        p = [...palms[hand]];
        k = state === 1 ? 1 - left / 0.2 : 1 - (this.toss - this.born[i]) / 0.2;
        if (state === 4 && k <= 0) this.held[i] = 0;
      } else {
        // Over his head from hand to hand, then back past his chest.
        const u = x % 1,
          over = u < 0.64,
          q = over ? u / 0.64 : 1 - (u - 0.64) / 0.36;
        p = between(palms[0], palms[1], 0.5 - 0.5 * cos(PI * q));
        p[1] += 0.17 * min(1, 4 * min(q, 1 - q)) + (over ? 1.16 : -0.1) * sin(PI * q);
        p[2] += over ? -0.3 * sin(PI * q) : 0.22 * sin(PI * q);
      }
      // It is the wax of his palm and takes on its gold as it swells. If he melts it
      // goes to the pool.
      k = ease(clamp(min(k, greet / 0.25)));
      if (k < 0.02) continue;
      p[1] = mix(p[1], floor - 0.45, ease(melt));
      const r = 0.105 * k;
      this.lay(slot, p, r, [p[0], p[1] - 0.05 * k, p[2]], r * 0.9, k, 0.05);
    }
  }
  // For the shader: only what can be seen, between two ticks.
  read(ends, tails, looks, gowns, fraction) {
    const { now, last } = this;
    let n = 0;
    for (let i = 0; i < pieces; i++) {
      const k = stride * i;
      if (now[k + 3] <= -0.5) continue;
      const still = last[k + 3] <= -0.5 || abs(now[k + 1] - last[k + 1]) > 0.8;
      const v = (j) => (still ? now[k + j] : mix(last[k + j], now[k + j], fraction));
      ends[n].set(v(0), v(1), v(2), v(3));
      tails[n].set(v(4), v(5), v(6), v(7));
      looks[n].set(v(8), v(9));
      n++;
    }
    for (let i = 0; i < 4; i++) {
      const v = (j) =>
        this.lastGowns[8 * (i >> 1) + 7]
          ? mix(this.lastGowns[4 * i + j], this.gowns[4 * i + j], fraction)
          : this.gowns[4 * i + j];
      gowns[i].set(v(0), v(1), v(2), v(3));
    }
    return n;
  }
}
