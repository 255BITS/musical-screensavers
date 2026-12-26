import { TAU, clamp, mix } from '../random.js';
import { circulation, waxDrop } from './wax.js';
import { horizon } from './foresight.js';

const { sin, cos, abs, hypot, PI, max, min, floor: floor_ } = Math;

// All the wax in the lamp is a list of round cones: two ends, a radius at each,
// a color, and how softly the piece runs into its neighbors. The first ones
// make up a figure, the last ones are the loose blobs.
export const cast = 52;
export const loose = 14;
export const pieces = cast + loose;
export const stride = 10;
export const floor = -1.47;
// What is pressed into a figure from outside: sockets, a throat.
export const pits = 8;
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

const long = { serpents: 21, waltz: 28.5 };
// How long an eruption stands, and when the last of it has sunk back.
const sinks = 3.3;
export const spent = 5.6;
// The speed of wax, in the units of the lamp, which is 3.6 high.
const thick = 1.5;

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
    this.order = design[7] + 0.6 * design[4] > 0 ? ['serpents', 'waltz'] : ['waltz', 'serpents'];
    this.beat = 0;
    this.waited = 0;
    this.bed = 0;
    this.kick = 0;
    this.sway = 0;
    this.swing = 0;
    this.whirl = 0;
    this.spin = 0;
    this.lifted = 0;
    // Wax is thick: a blob follows where it is wanted, and never faster than this.
    this.flesh = new Float64Array(10 * loose);
    this.pull = new Float64Array(8 * loose);
    this.poured = false;
    this.hollows = new Float32Array(8 * pits);
    this.lastHollows = new Float32Array(8 * pits);
    this.pressed = new Uint8Array(pieces);
    this.ember = 0;
    // How far the cold has put a black skin on a figure, and where its face is.
    this.crust = 0;
    this.face = [0, 0, 0, 0];
    this.glow = 0;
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
  step(dt, { punch, bands, view, response, stroke, rare, calm, foresight, activity = 1 }) {
    this.last.set(this.now);
    this.lastGowns.set(this.gowns);
    this.lastHollows.set(this.hollows);
    const still = foresight ? foresight.pause[1] : 0;
    if (foresight) this.brace(dt, foresight, rare);
    // The heater keeps a slow convection current without a signal.
    // Only musical time advances the figures and their cues.
    const flow = (0.18 + 0.82 * activity) * (1 - 0.92 * still);
    this.time += dt * flow;
    this.age += dt * activity;
    this.quiet += this.charge > 0 || this.burst ? -this.quiet * dt : dt * activity;
    this.waited += dt * activity;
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
    const lean = this.beat % 2 ? activity : -activity;
    this.swing += dt * ((calm ? 6 : 16) * (lean - this.sway) - (calm ? 4 : 5.5) * this.swing);
    this.sway += dt * this.swing;
    this.lifted += (this.kick - this.lifted) * -Math.expm1(-dt * 9);

    const over = activity < 0.035 || (this.act === 'demon' ? rare < 0 : this.age > (long[this.act] ?? 1e9));
    if (this.act === 'lamp') {
      if (rare >= 0 && activity > 0.5) this.begin('demon');
      else if (activity > 0.5 && !busy && !(foresight?.until < 11) && (this.quiet > 5.6 || (this.quiet > 4.2 && down && hit > 0.13)))
        this.begin(this.order[this.shown++ % 2]);
    } else if (this.melt < 0 && (over || (rare >= 0 && this.act !== 'demon') || (busy && this.act !== 'demon')))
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
      dt * (0.055 + 0.16 * this.kick + 0.02 * punch[1]) * (calm ? 0.5 : 1) * flow * (1 - this.charge);
    this.clear += (Number(this.act !== 'lamp') - this.clear) * -Math.expm1(-dt * 0.9);
    this.now.fill(0);
    for (let i = 0; i < pieces; i++) this.now[stride * i + 3] = this.now[stride * i + 7] = -1;
    this.gowns.fill(0);
    this.pressed.fill(0);
    for (let i = 0; i < pits; i++) this.hollows[8 * i + 3] = -1;
    this.ember = 0;
    this.crust = 0;
    this.count = 0;
    // The light of a held breath goes out slowly.
    this.glow += max(0.9 * this.charge ** 2 - this.glow, -1.4 * dt * this.glow);
    this.u = { dt, punch, bands, calm };
    if (this.act !== 'lamp') this[this.act](this.act === 'demon' ? max(0, rare < 0 ? 99 : rare) : this.age);
    this.blobs(view, response, stroke, bands);
    for (let i = 0; i < pieces; i++) {
      if (this.now[stride * i + 3] < 0) continue;
      const gap = this.pressed[i] ? -0.035 : 0.07;
      this.contain(stride * i, gap);
      this.contain(stride * i + 4, gap);
    }
  }
  // Before a big moment the wax sinks and swells into one broad mound, which
  // holds its breath. On the moment it lets go, and what comes up is a vault of
  // ribs, two cords that strangle each other or something shrouded, the same for the
  // same passage. All of it hangs together with the pool, as warm wax must.
  brace(dt, f, rare) {
    this.struck ??= f.struck;
    if (this.burst) this.burst.age += dt;
    if (this.burst?.age > spent) this.burst = null;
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
    // It gives a little just before it goes, as slowly as something heavy does.
    const give = f.until < 0.9 ? this.charge * ease(1 - max(0, f.until) / 0.9) : 0;
    this.squat += (give - this.squat) * -Math.expm1(-dt * 4);
  }
  // Where the i-th blob belongs in the mound.
  mound(i, swell, strain, out) {
    const ring = i < 1 ? 0 : i < 8 ? 1 : 2;
    const t = TAU * (ring === 1 ? (i - 1) / 7 : (i - 8) / 6) + 0.15 * sin(this.time + i);
    const low = 1 - 0.16 * this.squat,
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
  // And in what comes up.
  bloom(i, { age, kind, big, wide }, out) {
    const a = this.drops[i],
      own = clamp(a[1], -1, 1),
      // It starts from the height of the mound: nothing has to fall first.
      grown = mix(0.88, 1, 1 - (1 - clamp(age / 2.6)) ** 2),
      size = min(wide, 1.2),
      // The top of the mound is the top of what comes of it, and thins later.
      full = 1 - ramp(age, 0.3, 2.6);
    if (kind === 0) {
      // A vault: ribs that lean together out of the pool and run into one heavy
      // boss. Its weight draws them out, so they are starved half way up.
      const j = i % 7,
        b = this.drops[j];
      const t = (TAU * (j + 0.24 * clamp(b[2], -1, 1))) / 7 + 0.13 * age,
        tall = (2.25 + 0.14 * big) * grown * size,
        starve = ramp(age, 1, 4.2);
      const nod = 0.13 * sin(0.8 * age + 1.3 * own);
      const at = (far, up, r) => [
        far * cos(t) + (nod * up) / 2.4,
        floor - 0.28 + up,
        0.8 * far * sin(t),
        r,
      ];
      const waist = at(0.82 + 0.09 * clamp(b[0], -1, 1), 0.25 + tall * (0.47 + 0.07 * clamp(b[1], -1, 1)), mix(0.17, 0.07, starve) + 0.14 * full);
      return i < 7
        ? put(out, ...waist, ...at(0.2, 0.2 + tall * (0.93 + 0.07 * clamp(b[4], -1, 1)), 0.27 + 0.2 * full))
        : put(out, ...at(0.86, 0, 0.3), ...waist);
    }
    if (kind === 1) {
      // Two cords out of the pool. They lean together, wind and draw tight, thick
      // in one place and starved in the next.
      const j = 6 - floor_(i / 2),
        side = i % 2;
      const node = (n) => {
        const h = n / 7,
          wind = 4.6 * h * ramp(age, 0.3, 4.4) + 0.35 * age;
        const far = mix(0.66, 0.26 + 0.1 * sin(2.1 * n + 1.7 * side + 0.8 * age), ramp(age, 0.2, 2.6) * ramp(h, 0, 0.45));
        const x = far * cos(wind + PI * side) + 0.16 * h * sin(0.9 * age + 3 * h),
          y = floor - 0.3 + (3.1 + 0.3 * side) * h * grown,
          z = far * sin(wind + PI * side);
        const thick = (0.26 - 0.13 * h) * size * (1 + 0.28 * sin(2.3 * n + 2.6 * side - 1.1 * age));
        return [x, y, z, max(0.05, thick) + 0.3 * h * full];
      };
      return put(out, ...node(j), ...node(j + 1));
    }
    // The pool stands up like something under a sheet: shoulders, and a head that
    // is bowed and has no face. It leans to the glass, and slumps.
    const up = grown * (1.12 + 0.07 * big),
      slump = ramp(age, 2.4, 4.6),
      sway = 0.07 * sin(0.8 * age),
      base = floor - 0.3;
    const on = (x, y, z, r) => [
      x * (1 + 0.12 * slump) + sway * y,
      base + y * up * (1 - 0.13 * slump),
      z + 0.12 * slump * max(0, y - 1),
      r,
    ];
    const pair = (p, q) => put(out, ...p, ...q);
    const k = i % 2 ? 1 : -1;
    if (i === 6) return pair(on(0, 0, -0.1, 0.8), on(0, 0.75, -0.1, 0.52));
    if (i === 1) return pair(on(0, 0.75, -0.1, 0.52), on(0, 1.3, -0.14, 0.32));
    if (i < 4) return pair(on(0.1 * k, 1.36, -0.12, 0.24), on(0.52 * k, 1.12 + 0.05 * k, -0.04, 0.2));
    if (i < 6) return pair(on(0.52 * k, 1.12 + 0.05 * k, -0.04, 0.2), on(0.74 * k, 0.1, 0.1, 0.27));
    if (i === 0) return pair(on(0.02, 1.42, -0.12, 0.3 + 0.3 * full), on(0.06, 1.8, 0.12, 0.31 + 0.3 * full));
    if (i === 7) return pair(on(0.06, 1.8, 0.12, 0.3), on(0.1, 2.04, 0.02, 0.24));
    if (i < 10) return pair(on(0.24 * k, 1.86, 0.14, 0.14), on(0.44 * k, 1.22, 0.16, 0.16));
    if (i === 10) return pair(on(0.08, 1.66, 0.36, 0.14), on(0.03, 1.12, 0.36, 0.1));
    // Folds, and what has run down them.
    const fold = [-0.34, 0.05, 0.36][i - 11];
    return pair(on(fold * 0.8, 1.12, 0.2, 0.1), on(fold * 1.35, 0.1, 0.52, 0.16 + 0.03 * own));
  }
  // Nothing reaches through the glass.
  contain(k, gap) {
    const { now } = this;
    const room = glassRadius(clamp(now[k + 1], -1.7, 1.8)) - now[k + 3] - gap;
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
      const { shape, from, to, burst, charge, flesh, pull } = this;
      put(shape, x, y, z, r, x * 0.94, y - tail, z * 0.94, r * (up ? 0.62 : 0.85));
      // Near a figure they run together with it no further than its own parts do.
      let soft = mix(0.36, 0.14, clear),
        dye = i % 5 === 2 ? 1 : 0;
      if (burst) {
        const fly = ramp(burst.age, -0.2, 1.5),
          open = burst.hold * (1 - ramp(burst.age, sinks, spent));
        this.mound(i, 1, burst.strain, from);
        this.bloom(i, burst, to);
        for (let n = 0; n < 8; n++) shape[n] = mix(shape[n], mix(from[n], to[n], fly), open);
        soft = mix(soft, (burst.kind === 2 ? 0.27 : 0.18) + 0.1 * (1 - fly), open);
        // The shroud is all of one cloth.
        if (burst.kind === 2) dye *= 1 - open;
      }
      if (charge > 0) {
        const k = ease(charge);
        this.mound(i, charge, this.strain, to);
        for (let n = 0; n < 8; n++) shape[n] = mix(shape[n], to[n], k);
        soft = mix(soft, 0.36, k);
      }
      // However the plan changes, the wax itself flows from one place to the next.
      const { dt } = this.u,
        k = 10 * i,
        j = 8 * i;
      if (!this.poured) {
        flesh.set(shape, k);
        flesh[k + 8] = dye;
        flesh[k + 9] = soft;
      }
      const quick = 8;
      for (let n = 0; n < 8; n++)
        pull[j + n] += dt * quick * (quick * (shape[n] - flesh[k + n]) - 2 * pull[j + n]);
      for (const n of [0, 4]) {
        const speed = hypot(pull[j + n], pull[j + n + 1], pull[j + n + 2]);
        if (speed > thick) for (let m = 0; m < 3; m++) pull[j + n + m] *= thick / speed;
      }
      for (let n = 0; n < 8; n++) flesh[k + n] += dt * pull[j + n];
      flesh[k + 8] += (dye - flesh[k + 8]) * -Math.expm1(-dt * 0.7);
      flesh[k + 9] += (soft - flesh[k + 9]) * -Math.expm1(-dt * 3);
      const at = stride * (cast + i);
      for (let n = 0; n < 10; n++) this.now[at + n] = flesh[k + n];
    }
    this.poured = true;
  }
  // How far a figure has come out, with its end in mind.
  out(t, seconds) {
    return clamp(t / seconds) * (this.melt >= 0 ? 1 - this.melt : 1);
  }

  // Two of them come up out of the pool, blind and horned. They rear, find each
  // other, and fight over a drop of gold until it tears.
  serpents(t) {
    const meet = ramp(t, 7.8, 10.1) * (1 - ramp(t, 10.9, 14.3));
    const fed = ramp(t, 9.55, 10.6),
      torn = ramp(t, 11.6, 12.75);
    const flap = this.lifted;
    const { hand } = this.plan;
    // They char as they stand, from nothing, and are raw again when they melt.
    this.crust = 0.62 * ramp(t, 2.5, 8) * (1 - clamp(max(0, this.melt) * 1.3));
    this.face = [0, floor + 1, 0, 0];
    const jaws = [];
    for (const s of [-1, 1]) {
      const first = s === -hand;
      const own = first ? t : t - 4.2;
      const e = this.out(own, 3.8);
      if (e <= 0) continue;
      const far = track(t, [0, 0.86], [8.4, 0.84], [10.5, 0.74], [13.55, 1.05], [17.2, 0.86]);
      const swim = 0.9 * this.time + 2.1 * s,
        weave = 0.09 * (1 - 0.6 * meet),
        roll = 0.03 * this.sway;
      const place = ([x, y, z]) => [s * (far - x * 0.94), floor - 0.13 + (y + roll * x), z * s];
      const put = this.mold({ e, x: s * (far - 0.1), height: 2.1, girth: 0.25, place });
      const rear = 0.08 * this.sway * (1 - 0.5 * meet) + 0.05 * sin(swim),
        pose = (a, b) => between(a, b, meet);
      const wring = (n) => weave * sin(swim * 1.3 - 1.1 * n);
      // One strikes down from above, the other comes from below.
      const low = first ? 0 : 0.5 * meet;
      const neck = [
        [0.16, 0.12, 0],
        pose([0.44, 0.5, wring(1)], [0.4, 0.52, wring(1)]),
        pose([0.34, 0.92, wring(2)], [0.14 - 0.2 * low, 0.98 - 0.3 * low, wring(2)]),
        pose([0.06 + rear, 1.28, wring(3)], [-0.12 + rear, 1.42 - 0.52 * low, wring(3)]),
        pose([0.06 + rear, 1.68 + 0.04 * flap, wring(4)], [-0.02 + rear, 1.86 - 0.78 * low, wring(4)]),
        pose([0.32 + rear, 1.86 + 0.05 * flap, wring(5)], [0.23 + 0.5 * rear, 1.78 - 0.94 * low, 0]),
      ];
      // One smooth line through those six, or the neck has knuckles.
      const girths = [0.3, 0.215, 0.175, 0.15, 0.13, 0.125];
      const along = (u) => {
        const i = min(4, floor_(u)),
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
      const wide = (u) => mix(girths[min(4, floor_(u))], girths[min(5, floor_(u) + 1)], u % 1);
      const last = 7;
      for (let i = 0; i < last; i++) {
        const u = (5 * i) / last,
          v = (5 * (i + 1)) / last;
        put(along(u), wide(u), along(v), wide(v), 'wax', i ? 0.04 : 0.2, true);
      }
      // What of its back shows above the pool.
      const coil = 0.05 * sin(swim * 0.8);
      put([0.05, 0.0, -0.1], 0.24, [-0.3, 0.36 + coil, -0.16], 0.19, 'wax', 0.14, true);
      put([-0.3, 0.36 + coil, -0.16], 0.19, [-0.62, -0.05, -0.1], 0.13, 'wax', 0.08);
      // Thorns down the neck, black where the wax has burnt.
      for (let i = 0; i < 4; i++) {
        const u = 1.4 + 0.95 * i,
          p = along(u),
          q = along(u + 0.12),
          l = hypot(q[0] - p[0], q[1] - p[1]) + 1e-3,
          nx = -(q[1] - p[1]) / l,
          ny = (q[0] - p[0]) / l,
          w = wide(u);
        const long_ = w + 0.13 + 0.05 * flap;
        put([p[0] + 0.7 * w * nx, p[1] + 0.7 * w * ny, p[2]], 0.075, [p[0] + long_ * nx - 0.06, p[1] + long_ * ny - 0.05, p[2]], 0.022, 'dark', 0.05);
      }
      const nod = -0.05 + (first ? -0.22 : 0.2) * meet + 0.1 * sin(swim * 0.7) * (1 - meet),
        gape = 0.1 + 0.16 * ramp(own, 4, 5.4) * (1 - fed * (1 - torn)) + 0.12 * flap,
        h = neck[5];
      const head = [h[0] + 0.13, h[1] - 0.01, h[2]];
      const snout = [h[0] + 0.5, h[1] - 0.05 + 0.5 * gape + nod, h[2]],
        chin = [h[0] + 0.4, h[1] - 0.17 - 0.8 * gape + nod, h[2]];
      put(h, 0.125, head, 0.135, 'wax', 0.05, true);
      put(head, 0.125, snout, 0.056, 'wax', 0.07);
      put([h[0] + 0.08, h[1] - 0.07, h[2]], 0.095, chin, 0.042, 'wax', 0.07);
      // What the lamp has melted off the jaw hangs from it.
      for (const [q, l] of [[0.35, 0.2], [0.72, 0.13]]) {
        const x = mix(h[0] + 0.08, chin[0], q),
          y = mix(h[1] - 0.12, chin[1], q);
        put([x, y, h[2]], 0.05, [x - 0.02, y - l * (1 + 0.25 * sin(0.6 * this.time + 9 * q)), h[2]], 0.026, 'wax', 0.07);
      }
      for (const z of [-1, 1])
        put([h[0] - 0.02, h[1] + 0.12, h[2] + 0.07 * z], 0.06, [h[0] + 0.3, h[1] + 0.07 + 0.25 * gape + 0.5 * nod, h[2] + 0.06 * z], 0.035, 'wax', 0.05);
      for (const z of [-1, 1])
        put([h[0] + 0.06, h[1] + 0.09, h[2] + 0.06 * z], 0.07, [h[0] - 0.27, h[1] + 0.27, h[2] + 0.17 * z], 0.02, 'dark', 0.05);
      jaws[s < 0 ? 0 : 1] = place([snout[0] - 0.05, mix(snout[1], chin[1], 0.12), h[2]]);
    }
    if (fed > 0 && jaws.length === 2) {
      // Two short strands fuse at the centre, stretch with the jaws and
      // pinch off. The warm drop rises on the current, cools and sinks.
      const melt = max(0, this.melt);
      const mid = between(jaws[0], jaws[1], 0.5);
      mid[1] -= 0.09 * fed + 0.11 * ramp(t, 10.65, 12.2);
      const rise = ramp(t, 12.38, 17.1), sink = ramp(t, 17.1, 21.25);
      const bead = between(mid, [0.26 * hand, 1.41, 0.24], rise);
      bead[0] += 0.13 * hand * sin(TAU * rise) - 0.4 * hand * sink;
      bead[1] = mix(bead[1], floor - 0.22, sink);
      bead[1] = mix(bead[1], floor - 0.3, melt * melt);
      const r = ramp(fed, 0.68, 1) * (0.119 + 0.033 * torn) * (1 - melt);
      const tail = 0.04 + 0.12 * sin(PI * rise) - 0.12 * sin(PI * sink);
      if (r > 0.004) this.lay(cast - 1, bead, r, [bead[0], bead[1] - tail, bead[2]], 0.64 * r, 1, 0.06);
      const hold = fed * (1 - torn) * (1 - melt);
      if (hold > 0.015) for (const k of [0, 1]) {
        const tip = between(jaws[k], bead, fed * (1 - ramp(torn, 0.48, 1)));
        const neck = between(jaws[k], tip, 0.53);
        neck[1] -= 0.08 * hold;
        const thin = (0.06 - 0.04 * ramp(t, 10.65, 12.2)) * hold;
        this.lay(cast - 2 - 2 * k, jaws[k], 0.086 * hold, neck, thin, 1, 0.042);
        this.lay(cast - 3 - 2 * k, neck, thin, tip, 0.058 * hold, 1, 0.042);
      }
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
      put([0, up(1.2), 0], 0.14, [0, up(1.42), 0], 0.13, 'dark', 0.12, true);
      put([0, up(1.42), 0], 0.13, chest, 0.18, 'dark', 0.1, true);
      put([-0.2, up(1.88), chest[2]], 0.085, [0.2, up(1.88), chest[2]], 0.085, 'dark', 0.1);
    } else {
      put([0, up(1.2), 0], 0.125, [0, up(1.42), 0], 0.115, 0, 0.12, true);
      put([0, up(1.42), 0], 0.115, [chest[0], chest[1], chest[2] + 0.03], 0.155, 0, 0.1, true);
      put([-0.17, up(1.87), chest[2]], 0.066, [0.17, up(1.87), chest[2]], 0.066, 0, 0.1);
    }
    // Neither of them has a face.
    const dye = man ? 'dark' : 0;
    put([chest[0], up(1.8), chest[2]], 0.1, neck, 0.06, dye, 0.08, true);
    put(neck, 0.055, on(0, -0.1, -0.02), 0.06, dye, 0.05, true);
    put(on(0, 0.08, -0.04), man ? 0.125 : 0.13, on(0, -0.1, 0.05), 0.068, dye, 0.06, true);
    if (man)
      for (const k of [-1, 1]) {
        // The tall one wears horns.
        const bend = on(k * 0.25, 0.27, -0.04);
        put(on(k * 0.07, 0.13, -0.03), 0.062, bend, 0.04, dye, 0.04);
        put(bend, 0.04, on(k * 0.19, 0.56, 0.02), 0.01, dye, 0.02);
      }
    else {
      // Her veil is wax that has not stopped running.
      const fold = 0.05 * this.sway;
      put(on(0, 0.12, -0.08), 0.12, [h[0] + fold, up(1.86), h[2] - 0.24], 0.085, 'dark', 0.05);
      put([h[0] + fold, up(1.86), h[2] - 0.24], 0.085, [h[0] + 1.6 * fold, up(1.15), h[2] - 0.34], 0.05, 'dark', 0.05);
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
  // A dancer rises in a gown of wax. Someone black and horned is poured beside
  // her, they waltz, and at the end he does not let go.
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
        // What becomes one mass is drawn into the middle of it.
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
      // Her red and his black turn in one drop, which stretches and goes under.
      const size = ramp(t, 21.2, 23.8),
        under = max(ramp(t, 25, 28.4), max(0, this.melt)) ** 2;
      const y = mix(0.12 + 0.08 * sin(0.9 * t), floor - 1.7, under),
        turn = 0.55 * t,
        pull = 0.34 + 0.5 * ramp(t, 23.6, 26.6);
      for (const k of [0, 1]) {
        const a = turn + PI * k;
        this.lay(
          cast - 1 - k,
          [0.26 * cos(a), y + (k ? pull : -0.4 * pull), 0.26 * sin(a)],
          (k ? 0.36 : 0.44) * size,
          [0.1 * cos(a + 1), y + (k ? -0.2 : 0.5) * pull, 0.1 * sin(a + 1)],
          0.24 * size,
          k ? 3 : 0,
          0.3,
        );
      }
    }
  }

  // Something else lives in the lamp. The pool heaves up a blind head, sockets
  // sink into it and horns push out of it. It comes to the glass, lays its hands
  // on it and opens its mouth. Then it is too warm to keep a shape.
  demon(t) {
    const { punch } = this.u;
    const sag = max(ramp(t, 13, 18.2), max(0, this.melt));
    this.crust = ramp(t, 2, 6.5) * (1 - ramp(sag, 0.55, 1));
    if (sag >= 1) return;
    const rise = ramp(t, 0, 5),
      form = ramp(t, 3.4, 7.4),
      // What stood out of the head goes back into it before the head goes down.
      blur = ramp(sag, 0.05, 0.62),
      grow = ramp(t, 5, 9) * (1 - ramp(sag, 0.01, 0.27)),
      come = ramp(t, 6, 9.4),
      breath = 0.5 + 0.5 * sin(1.15 * this.time);
    const gape = ramp(t, 7.6, 12.4) * (0.86 + 0.14 * breath) + 0.12 * this.lifted * come;
    const wry = this.drops[1],
      odd = (n) => clamp(wry[n], -1, 1);
    const size = mix(0.8, 1.02, rise) * (1 + 0.012 * breath);
    const yaw =
        track(t, [3.4, 0], [5.4, 0.42], [6.2, 0.4], [8.6, -0.1], [10.4, 0.06], [13.4, -0.12]) + 0.02 * this.sway,
      dip = track(t, [2, 0.5], [6, 0.12], [9.4, 0.03], [13, -0.1], [17, 0.3]),
      tilt = track(t, [8, 0], [12.6, 0.15 * (odd(0) < 0 ? -1 : 1)], [17, -0.1]) + 0.012 * this.sway;
    const middle = [
      0.05 * sin(0.5 * this.time) * (1 - come),
      mix(floor - 1.6, -0.02, rise) - 1.9 * sag ** 1.7,
      mix(-0.3, 0.97, come) - 0.25 * sag,
    ];
    this.face = [...middle, yaw];
    const turns = [cos(yaw), sin(yaw), cos(dip), sin(dip), cos(tilt), sin(tilt)];
    const at = ([x, y, z]) => {
      const [c, s, cd, sd, ct, st] = turns;
      // Running wax is longer at the bottom, and one side runs before the other.
      const run = 0.7 * sag * (1 - sag) * (y < 0.2 ? 1.5 : 0.4) * (1 + 0.35 * odd(3) * Math.sign(x) * min(1, 3 * abs(x)));
      y = y * (1 - 0.35 * sag) - run * abs(y - 0.2);
      const X = x * ct - y * st,
        Y = x * st + y * ct,
        Y2 = Y * cd - z * sd,
        Z = z * cd + Y * sd;
      return [middle[0] + size * (X * c + Z * s), middle[1] + size * Y2, middle[2] + size * (Z * c - X * s)];
    };
    // Bone pushes out from inside the head.
    const bone = (p) => at(between([p[0] * 0.5, p[1] * 0.6 + 0.05, p[2] * 0.25 - 0.05], p, form * (1 - blur)));
    let run = 1;
    // It comes from under the pool, and is all under it again before it is gone.
    const under = max(1.15 * (1 - ramp(t, 0, 2.4)), 0.8 * ramp(sag, 0.62, 1));
    const put = ([ax, ay, az], ra, [bx, by, bz], rb, dye = 0, soft = 0.12, glass = true) => {
      const a = [ax, ay - under, az],
        b = [bx, by - under, bz];
      if (this.count >= cast) return;
      if (glass) this.pressed[this.count] = 1;
      this.lay(this.count++, a, ra * size, b, rb * size, colors[dye] ?? dye, soft < 0 ? soft : mix(soft, 0.46, blur * (glass ? run : 0)));
    };
    // It is a hill of wax before it has a head, and one again afterwards.
    const heavy = 1 - form * (1 - blur);
    const nape = at([0, -0.32, -0.3]);
    const chest = [nape[0] * 0.5, mix(floor, nape[1], 0.5) - 0.12, nape[2] * 0.4 - 0.12];
    put([0, floor - 0.5, -0.2], 0.95, chest, mix(0.56, 0.62, heavy) - 0.25 * sag, 0, 0.3, false);
    put(chest, mix(0.5, 0.6, heavy) - 0.25 * sag, nape, mix(0.3, 0.52, heavy) - 0.25 * sag, 0, 0.3, false);
    for (const k of [-1, 1]) {
      // Shoulders, one higher than the other, that hang down into the pool.
      const high = chest[1] + 0.22 + 0.1 * k * odd(5) - 0.2 * sag;
      put([chest[0] + 0.24 * k, high, chest[2]], 0.33 - 0.12 * sag, [0.92 * k, floor - 0.1, chest[2] + 0.08], 0.3 - 0.04 * sag, 0, 0.3, false);
    }
    put(at([0.03 * odd(1), 0.56, -0.22]), 0.36 - 0.12 * sag, at([0, 0.12, -0.12]), 0.44 - 0.14 * sag, 0, 0.14);
    put(bone([0, 0.68, -0.06]), 0.2 - 0.08 * sag, bone([0, 0.28, 0.22]), 0.24 - 0.06 * sag, 0, 0.14);
    put(bone([0, -0.12, 0.3]), 0.15, bone([0, -0.3, 0.27]), 0.18, 0, 0.12);
    put(bone([0, 0.24, 0.45]), 0.065, bone([0, -0.02, 0.5]), 0.055, 0, 0.08);
    const drop = 0.42 * gape * (1 - blur) + 0.3 * sag * (1 - sag);
    for (const k of [-1, 1]) {
      // Brows that come down in the middle, cheekbones, and the long jaw.
      put(bone([k * 0.06, 0.13, 0.47]), 0.07, bone([k * 0.35, 0.31 + 0.04 * k * odd(1), 0.24]), 0.09, 0, 0.08);
      put(bone([k * 0.17, -0.14, 0.38]), 0.07, bone([k * 0.4, 0.0, 0.14]), 0.085, 0, 0.1);
      put(bone([k * 0.4, -0.1, 0.0]), 0.09, bone([k * 0.27, -0.5 - 0.7 * drop, 0.12]), 0.085, 0, 0.12);
      put(bone([k * 0.27, -0.5 - 0.7 * drop, 0.12]), 0.08, bone([k * 0.05, -0.74 - drop, 0.27]), 0.09, 0, 0.1);
      const long_ = 1 + 0.12 * k * odd(2),
        droop = 0.6 * ramp(sag, 0, 0.2),
        root = 0.6 - 0.45 * sag;
      const horn = [
        [k * 0.19, root, 0.06],
        [k * (0.19 + 0.3 * grow), root + 0.24 * grow - 0.12 * droop, 0.04],
        [k * (0.19 + 0.52 * grow), root + (0.56 * long_ - 0.7 * droop) * grow, 0.02],
        [k * (0.19 + (0.4 + 0.25 * droop) * grow), root + (1.0 * long_ - 1.7 * droop) * grow, 0.08],
      ];
      const thickness = [0.17, 0.125, 0.085, 0.014];
      for (let i = 0; i < 3; i++)
        put(at(horn[i]), thickness[i] * mix(i ? 0.12 : 0.5, 1, grow), at(horn[i + 1]), thickness[i + 1] * mix(0.12, 1, grow), i ? 3 : 0, i ? 0.05 : 0.16, false);
    }
    // Sockets, what is left of a nose, a throat, and the hollow of the cheeks.
    const shut = 1 - ramp(sag, 0.14, 0.6);
    const pit = (i, a, b, r, k) => {
      // It sinks in from the front like a thumb.
      const off = 0.42 * (1 - k);
      const v = mix(-0.09, r, min(1, 5 * k) * shut) * size;
      this.hollows.set([...at([a[0], a[1], a[2] + off]), v, ...at([b[0], b[1], b[2] + off]), 1], 8 * i);
    };
    const stare = 1 + 0.1 * this.lifted + 0.1 * gape;
    for (const k of [-1, 1]) {
      // Not round: they slant, and the outer ends have begun to run.
      pit(k > 0 ? 1 : 0, [k * 0.19, 0.0, 0.46], [k * 0.3, 0.07 + 0.03 * k * odd(1), 0.36], 0.104 * stare, form);
      pit(k > 0 ? 3 : 2, [k * 0.045, -0.1, 0.56], [k * 0.03, -0.03, 0.35], 0.04, form);
      pit(k > 0 ? 5 : 4, [k * 0.45, -0.3 - 0.3 * drop, 0.34], [k * 0.38, -0.34 - 0.3 * drop, 0.2], 0.12, form);
    }
    // It is there from the start, sewn shut with its own wax.
    const mouth = ramp(t, 4.6, 7.4);
    pit(6, [0, -0.37 - 0.2 * drop, 0.58], [0, -0.35, 0.12], 0.085 + 0.085 * gape, mouth);
    pit(7, [0, -0.42 - 0.85 * drop, 0.52], [0, -0.4 - 0.7 * drop, 0.12], 0.08 + 0.075 * gape, mouth);
    this.ember = form * shut * (0.35 + 0.65 * gape + 0.4 * this.lifted + 0.15 * punch[1]);
    // The lips do not part cleanly. Threads of wax hold on, and thin as they stretch.
    for (let i = 0; i < 5; i++) {
      const x = -0.13 + 0.065 * i + 0.026 * sin(5 * i + 1),
        hang = clamp(1.25 * gape - 0.1 * ((i * 2) % 5));
      const r = 0.036 * (0.75 + 0.5 * ((i * 0.618) % 1)) * mix(1, 0.3, hang) * max(0.05, mouth * shut);
      const lip = at([x, -0.2, 0.44]),
        jaw = at([0.8 * x + 0.035 * sin(9 * i + 2), -0.64 - drop, 0.38]);
      put(lip, 1.5 * r, jaw, r, 0, -0.05);
    }
    // Hands on the glass, laid down finger by finger. They slide as it melts.
    const lay = ramp(t, 5.6, 7.4);
    run = 0.2;
    if (lay <= 0) return;
    for (const k of [-1, 1]) {
      const slide = 1.75 * ramp(t, k * odd(4) > 0 ? 12.9 : 13.5, 18) ** 1.4 + sag * 0.3,
        turn = k * (0.68 + 0.02 * sin(0.7 * this.time + k)),
        y = mix(floor - 0.9, -0.5 + 0.3 * k * (odd(5) < 0 ? -1 : 1), ramp(t, 5.6, 8.4)) - slide;
      // A place on the glass: across, up, and how far from it.
      const on = (u, v, off, r) => {
        const h = y + v,
          far = glassRadius(clamp(h, -1.7, 1.8)) - r * size - off + 0.05,
          a = turn + u / 1.5;
        return [far * sin(a), h, far * cos(a)];
      };
      const touch = 0.42 * (1 - ramp(t, 6.6, 8.6));
      const wrist = on(-0.02 * k, -0.32, 0.16 + touch, 0.09),
        palm = on(0, 0.02, 0.03 + touch, 0.17);
      put([wrist[0] * 0.72, min(floor - 0.35, wrist[1] - 0.2), wrist[2] * 0.6], 0.2, wrist, 0.085, 0, 0.2, false);
      put(wrist, 0.08, palm, 0.15, 0, 0.08);
      for (let f = 0; f < 5; f++) {
        const thumb = f === 0;
        // Fanned out; the thumbs are on the inside.
        const lean = k * ([-0.72, -0.34, -0.08, 0.17, 0.46][f] - 0.2),
          far = [0.56, 0.8, 0.98, 0.9, 0.68][f] * (1 + 0.1 * clamp(this.drops[f + 2][3], -1, 1)),
          down = ramp(t, 6.9 + 0.28 * f, 7.9 + 0.28 * f),
          off = touch + 0.2 * (1 - down) + 0.015;
        const run = (q) => [q * far * sin(lean), q * far * cos(lean)];
        const [a, b] = run(0.62),
          [c, d] = run(1);
        const base = thumb ? on(-0.05 * k, -0.1, 0.05 + touch, 0.08) : on(run(0.22)[0], run(0.22)[1], 0.03 + touch, 0.075),
          joint_ = on(a, b, 0.13 + touch + 0.06 * (1 - down), 0.05),
          tip = on(c, d, off, 0.024);
        if (thumb) put(base, 0.085, tip, 0.042, 0, 0.11);
        else {
          put(base, 0.066, joint_, 0.05, 0, 0.09);
          put(joint_, 0.05, tip, 0.034, 0, 0.04);
        }
      }
    }
  }
  // For the shader: only what can be seen, between two ticks.
  read(ends, tails, looks, gowns, hollows, fraction) {
    const { now, last } = this;
    let n = 0;
    this.figure = 0;
    for (let i = 0; i < pieces; i++) {
      const k = stride * i;
      if (now[k + 3] <= -0.5) continue;
      const still = last[k + 3] <= -0.5 || (i < cast && abs(now[k + 1] - last[k + 1]) > 0.8);
      const v = (j) => (still ? now[k + j] : mix(last[k + j], now[k + j], fraction));
      if (i < cast) this.figure = n + 1;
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
    for (let i = 0; i < 2 * pits; i++) {
      const k = 4 * i,
        fresh = this.lastHollows[8 * (i >> 1) + 3] <= -0.5;
      const v = (j) => (fresh ? this.hollows[k + j] : mix(this.lastHollows[k + j], this.hollows[k + j], fraction));
      hollows[i].set(v(0), v(1), v(2), v(3));
    }
    return n;
  }
}
