import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { globe, high, orbits, ratio, rim, sizes } from './orrery-works.js';
import { lands } from './orrery-lands.js';

const { sin, cos, log, exp } = Math;
const seconds = 29;
// Whole turns of every planet in one voyage, where it stands at the beginning,
// and how far it sways. The whole machine also turns by a part of a circle, so
// that every arrival has other stars behind it.
const rounds = [4, 2, 1, 1, 0, 0, 0, 0];
const starts = [0.5, 5.1, 0, 2.6, 2.8, 1.75, 3.95, 5.2];
const sway = [0, 0, 0, 0.1, 0.12, 0.16, 0.2, 0.2];
const drift = 0.3;

// Where the camera is and what it looks at, in circles about the machine:
// [time, distance, angle, height, then the same for the point it looks at].
// The last leg is seen from the small planet, where everything begins again.
const stops = [
  [0.17, 11.2, 1.0, 4.9, 0.6, 1.6, 0.9],
  [0.3, 5.7, 1.18, 2.95, 4.3, 1.78, 2.05],
  [0.4, 3.62, 1.82, 2.5, 3.5, 2.75, 2.1],
  [0.5, 2.62, 2.62, 2.32, 1.7, 3.9, 1.7],
  [0.59, 3.5, 3.4, 3.15, 0.15, 3.9, 1.35],
  [0.7, 3.35, 4.25, 1.3, 0.3, 5.0, 0.85],
];

export class Voyage {
  constructor(w, omen, quiet) {
    Object.assign(this, { w, omen, quiet });
    const v = w.design;
    this.hand = v[4] + 0.4 * v[8] < 0 ? -1 : 1;
    this.first = Math.floor(lands * ((0.35 * (v[6] + 1) + w.rng()) % 1));
    this.base = TAU * w.rng();
    this.rise = 0.33 + 0.05 * clamp(v[5], -1, 1);
    this.trip = this.last = 0;
    this.met = -1;
    this.angles = new Float64Array(8);
    this.eye = new T.Vector3();
    this.aim = new T.Vector3();
    this.small = new T.Vector3();
    this.lined = 0;
    w.simulations.push((dt) => {
      this.last = this.trip;
      const held = 1 - smooth(0, 0.3, omen.value.x);
      const pace = (0.8 + 0.42 * w.meter.drive + 0.12 * w.meter.response.punch[0]) * held;
      this.trip += (dt * pace * (quiet ? 0.5 : 1)) / seconds;
    });
  }
  get wide() {
    // Only from the wide view, and never twice on the same world.
    return this.trip - this.met > 0.5 && (this.quiet || this.trip % 1 < 0.1);
  }
  landOf(shell) {
    const n = (this.quiet ? 0 : Math.floor(this.now)) + shell - 1 + this.first;
    return ((n % lands) + lands) % lands;
  }
  // From circles about the machine to the world. Angles go with the planets.
  spot(out, r, a, y) {
    const b = this.hand * (a + this.frame);
    return out.set(r * cos(b), y, -r * sin(b));
  }
  show(fraction) {
    const { w, omen, hand, angles, eye, aim, small } = this;
    const u = w.uniforms;
    this.now = mix(this.last, this.trip, fraction);
    const c = this.now % 1;
    this.frame = this.base + TAU * drift * this.now;
    const beat = w.meter.response.punch;
    for (let i = 0; i < 8; i++) {
      const tick = 0.012 * beat[i % 4] * (i > 3 ? 0.5 : 1);
      angles[i] = starts[i] + this.frame + TAU * rounds[i] * c + sway[i] * sin(TAU * c + 2 * i) + tick;
    }
    this.align();
    for (let i = 0; i < 8; i++) {
      const a = (u.arms.value[i] = hand * angles[i]);
      u.globes.value[i].set(orbits[i] * cos(a), high, -orbits[i] * sin(a), sizes[i]);
    }
    const home = u.globes.value[2];
    const m = hand * (this.frame + 1.9 + TAU * 2 * c);
    u.globes.value[8].set(home.x + 0.82 * cos(m), high + 0.2 + 0.06 * sin(m), home.z - 0.82 * sin(m), 0.095);

    // Each machine stands on the third planet of the one before.
    small.set(home.x, high + sizes[2], home.z);
    const levels = u.levels.value;
    levels[0].set(-small.x * ratio, -small.y * ratio, -small.z * ratio, ratio);
    levels[1].set(0, 0, 0, 1);
    levels[2].set(small.x, small.y, small.z, 1 / ratio);
    levels[3].set(
      small.x * (1 + 1 / ratio),
      small.y * (1 + 1 / ratio),
      small.z * (1 + 1 / ratio),
      1 / ratio ** 2,
    );
    u.dawn.value.set(-home.x * ratio, -globe, -home.z * ratio, 1);

    this.fly(this.quiet ? 0 : c);
    const scale = exp(-log(ratio) * (this.quiet ? 0 : smooth(0.12, 1, c)));
    u.scope.value.set(scale, omen.value.x, 0, 1);
    const { camera } = w;
    camera.near = Math.max(0.012, 0.1 * scale);
    camera.far = 230;
    w.view(eye.toArray(), aim.toArray(), 37, 1.5);
  }
  // Stops of this voyage, with the last of the one before and the first of the
  // next, so that the seam is as smooth as the rest.
  fly(c) {
    const { eye, aim, small } = this;
    const first = this.arrival(),
      n = stops.length;
    const key = (i) => {
      if (i === 0) return [0, first.eye.clone(), first.aim.clone()];
      if (i <= n) {
        const [t, r, a, y, r2, a2, y2] = stops[i - 1];
        const from = this.spot(new T.Vector3(), r, a, y),
          to = this.spot(new T.Vector3(), r2, a2, y2);
        return [t, from, to];
      }
      if (i === n + 1) {
        // Behind the small planet and level with it, before the last climb.
        const from = this.spot(new T.Vector3(), 4.35, TAU * c - 0.1 + 0.55 * smooth(0.7, 1, c), 2.5);
        return [0.85, from, small.clone().setY(high + 0.1)];
      }
      const [, a, b] = key(0);
      return [1, a.divideScalar(ratio).add(small), b.divideScalar(ratio).add(small)];
    };
    const at = (i) => {
      if (i < 0) {
        const [t, a, b] = key(n + 2 + i);
        return [t - 1, a.sub(small).multiplyScalar(ratio), b.sub(small).multiplyScalar(ratio)];
      }
      if (i > n + 2) {
        const [t, a, b] = key(i - n - 2);
        return [t + 1, a.divideScalar(ratio).add(small), b.divideScalar(ratio).add(small)];
      }
      return key(i);
    };
    let i = 0;
    while (i < n + 1 && c > at(i + 1)[0]) i++;
    const four = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    hermite(eye, four, 1, c);
    hermite(aim, four, 2, c);
    this.behold(first);
  }
  // The view with which every world begins.
  arrival() {
    const v = this.w.movement.pose;
    const t = this.w.time;
    const a = 0.68 + 0.07 * sin(0.11 * t) + 0.05 * v[8],
      h = this.rise + 0.02 * sin(0.13 * t),
      r = 18.6 + 0.8 * v[6];
    const eye = this.spot(new T.Vector3(), r * cos(h), a, r * sin(h));
    // Between the small world and the sun of the large one.
    return { eye, aim: this.spot(new T.Vector3(), 1.9, TAU / 2, -1.75) };
  }
  // At a peak the planets of all the machines stand in one line.
  align() {
    const { omen, angles, w } = this;
    const { x: presence, y: age, z: count } = omen.value;
    if (presence <= 0) return;
    if (this.lined !== count) {
      this.lined = count;
      this.met = this.trip;
      this.line = angles.map((a) => a);
      const goal = angles[2] + 0.25;
      for (let i = 0; i < 8; i++) this.line[i] = goal + TAU * Math.round((angles[i] - goal) / TAU);
    }
    for (let i = 0; i < 8; i++) {
      const q = smooth(0.1 * i, 2.2 + 0.16 * i, age) * smooth(15.2 - 0.05 * i, 12.4, age);
      angles[i] = mix(angles[i], this.line[i], q);
    }
  }
  // Then the camera goes low and to the side, with the sky above the machine.
  behold() {
    const { omen, eye, aim, hand } = this;
    const k = smooth(0, 1, omen.value.x);
    if (!k) return;
    if (this.quiet) {
      // With less motion it only looks up a little.
      aim.y += 4.2 * k;
      return;
    }
    const b = hand * (this.angles[2] + 1.35);
    const far = 19.5;
    eye.lerp(new T.Vector3(far * cos(b), 0.6, -far * sin(b)), k);
    aim.lerp(new T.Vector3(0, 3.1, 0), k);
  }
  // The horse runs from one side of the sky to the other, over the machine.
  chart() {
    const { camera } = this.w,
      { y: age } = this.omen.value;
    const m = (this.place ??= new T.Matrix4()),
      x = new T.Vector3(),
      y = new T.Vector3(),
      z = new T.Vector3();
    camera.matrixWorld.extractBasis(x, y, z);
    const size = 17.5,
      across = mix(-8, 8, age / 15.2);
    m.makeBasis(x, y, z);
    m.setPosition(
      camera.position.clone().addScaledVector(z, -62).addScaledVector(x, across).addScaledVector(y, -7.2),
    );
    return m.scale(new T.Vector3(size, size, size));
  }
  // The title stands on the ring of the year, on the far side of it, as long as
  // the whole machine is in view.
  perch() {
    const { w } = this;
    const foot = new T.Vector3(),
      head = new T.Vector3();
    const y = high - 0.55;
    return (k) => {
      const { x, z } = w.camera.position;
      if (Math.hypot(x, z) < 11) return null;
      const a = Math.atan2(-z, -x) + 2.2 * (k - 0.5);
      foot.set((rim - 0.1) * cos(a), y, (rim - 0.1) * sin(a));
      head.copy(foot);
      head.y += 1.35;
      return [foot, head];
    };
  }
}

function hermite(out, [a, b, c, d], k, t) {
  const span = c[0] - b[0],
    u = clamp((t - b[0]) / span);
  const from = c[k]
      .clone()
      .sub(a[k])
      .multiplyScalar(span / (c[0] - a[0])),
    to = d[k]
      .clone()
      .sub(b[k])
      .multiplyScalar(span / (d[0] - b[0]));
  const u2 = u * u,
    u3 = u2 * u;
  return out
    .set(0, 0, 0)
    .addScaledVector(b[k], 2 * u3 - 3 * u2 + 1)
    .addScaledVector(from, u3 - 2 * u2 + u)
    .addScaledVector(c[k], -2 * u3 + 3 * u2)
    .addScaledVector(to, u3 - u2);
}
