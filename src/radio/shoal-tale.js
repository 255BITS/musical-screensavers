import { clamp, mix, smooth } from '../random.js';

// What happens, in order. A shark comes for a shoal of golden fish. They close
// up into one enormous fish, and now it is the shark that runs. Caught, it turns
// out to be a shoal as well, of silver fish. The two odd ones, a blue one among
// the golden and an orange one among the silver, meet, and the shoals turn in
// one wheel. The next time the shark does the chasing.
const plan = [
  ['school', 3.4],
  ['hunt', 4.6],
  ['face', 4.6],
  ['chase', 6.6],
  ['burst', 4],
  ['meet', 5.4],
  ['wheel', 13],
  ['part', 3],
];
const { sin, cos, exp, PI, max, min } = Math;
export const slots = 5;
export const GIANT = 0,
  SHARK = 1,
  BLUE = 2,
  ORANGE = 3,
  WHALE = 4;
// Where the eyes are, in units of the animal.
const eyes = [
  [0.7, 0.105, 0.19],
  [0.95, 0.06, 0.16],
];

export class Tale {
  constructor(rng, still) {
    this.still = still;
    this.act = 0;
    this.age = 0;
    this.round = 0;
    this.time = 0;
    this.phase = [rng() * 6, rng() * 6];
    this.spin = 0;
    const animal = (x, yaw, size) => ({
      x,
      y: 0,
      z: 0,
      yaw,
      pitch: 0,
      roll: 0,
      gape: 0,
      size,
      bend: 0,
      stroke: 0,
      speed: 1,
    });
    this.now = {
      giant: animal(-4, 0, 3.1),
      shark: animal(16, PI, 2.8),
      whale: animal(-3, 0, 4.4),
      state: {
        gold: 0,
        apart: 0,
        wheel: 0,
        whale: 0,
        meet: 0,
        drift: 0,
        rush: 0,
        spin: 0,
        far: 11,
        cx: 0,
        cy: 0,
        beat: 9,
      },
    };
    this.rate = {};
    for (const [name, one] of Object.entries(this.now))
      this.rate[name] = Object.fromEntries(Object.keys(one).map((k) => [k, 0]));
    this.last = structuredClone(this.now);
    this.out = structuredClone(this.now);
    this.snap = 9;
  }
  // When the rare event may begin.
  get idle() {
    const { name, age } = this;
    return name === 'school' || name === 'part' || (name === 'wheel' && age > 9);
  }
  get name() {
    return plan[this.act][0];
  }
  // Swing toward a place like something with a weight.
  toward(name, goal, pull, dt) {
    const now = this.now[name],
      rate = this.rate[name];
    for (const [key, to] of Object.entries(goal)) {
      rate[key] += dt * (pull * pull * (to - now[key]) - 2 * pull * rate[key]);
      now[key] += dt * rate[key];
    }
  }
  slide(key, to, dt) {
    const s = this.now.state;
    s[key] += clamp(to - s[key], -dt, dt);
  }
  step(dt, air, rare, since) {
    const { now, last } = this;
    for (const name of Object.keys(now)) Object.assign(last[name], now[name]);
    const pace = this.still ? 0.7 : 1;
    dt *= pace;
    this.time += dt;
    this.age += dt;
    const hit = air.justBeat && now.state.beat > 0.35;
    now.state.beat = hit ? 0 : now.state.beat + dt;
    if (hit) last.state.beat = 0;
    this.snap = hit ? 0 : this.snap + dt;
    const calling = since >= 0 && rare > 0;
    const long = plan[this.act][1];
    if (!calling && (this.age > long + 0.8 || (this.age > long && air.justBeat))) {
      this.act = (this.act + 1) % plan.length;
      this.age = 0;
      if (!this.act) this.round++;
    }
    // After the whale everybody swims free, and it starts again.
    if (calling && since > 1) {
      if (this.act) this.round++;
      this.act = 0;
      this.age = 1.4;
    }
    this[this.name](this.age, dt);
    const s = now.state;
    this.slide('whale', calling && since < 15 ? 1.5 : 0, dt / 2.6);
    if (calling) {
      this.slide('gold', 0, dt / 1.2);
      if (since > 0.5) this.slide('apart', 2, dt * 1.6);
      s.wheel = max(0, s.wheel - dt / 2);
      s.meet = max(0, s.meet - dt / 1.5);
      const t = since;
      this.toward(
        'whale',
        {
          x: 0.6 * sin(0.4 * t),
          y: mix(-1.9, 0.4, smooth(1, 6, t)) + 0.3 * sin(0.9 * t),
          z: 0,
          yaw: mix(-0.35, 0.5, smooth(2, 12, t)),
          pitch: 0.42 * smooth(0.5, 4, t) - 0.55 * smooth(5, 9, t) + 0.3 * smooth(11, 15, t),
          roll: 0.25 * sin(0.5 * t),
        },
        2,
        dt,
      );
      this.view(12.2, 0, 0.1, dt);
      s.rush += (0.5 - s.rush) * dt;
    }
    now.giant.stroke += dt * (2.2 + 5 * s.rush);
    now.shark.stroke += dt * (2.6 + 7 * s.rush);
    now.whale.stroke += dt * 1.5;
    s.drift += dt * (0.25 + 5.5 * s.rush) * this.goes;
    s.spin += dt * (0.12 + 0.34 * smooth(0, 1, s.wheel)) * (1 + 0.9 * exp(-3 * s.beat));
  }
  // Which way the chase goes: 1 to the right.
  get goes() {
    return this.round % 2 ? -1 : 1;
  }
  view(far, cx, cy, dt, pull = 1.6) {
    this.toward('state', { far, cx, cy }, pull, dt);
  }
  school(age, dt) {
    const { state: s } = this.now;
    this.slide('gold', 0, dt / 1.2);
    s.rush += (0.05 - s.rush) * dt * 2;
    if (this.round) this.slide('apart', 2, dt);
    this.toward('giant', { x: -4, y: 0, z: 0, yaw: 0, pitch: 0, gape: 0, bend: 0 }, 3, dt);
    this.toward(
      'shark',
      { x: this.round ? 3.8 : 13, y: 0.4, z: 0, yaw: PI, pitch: 0, gape: 0, bend: 0 },
      3,
      dt,
    );
    this.view(11.2, 0, 0, dt);
  }
  hunt(age, dt) {
    const { state: s } = this.now;
    s.rush += (0.1 - s.rush) * dt * 2;
    const bite = 0.35 + 0.6 * exp(-4 * this.snap);
    if (this.round) {
      // Now we see it being put together.
      this.slide('apart', 0, dt / 1.5);
      if (age > 1.6) this.slide('gold', 1.6, dt / 1.7);
      this.toward('shark', { x: 3.8, y: 0.25 * sin(age), yaw: PI, gape: age > 3.2 ? bite : 0.1 }, 2, dt);
    } else {
      // It tears through the middle of the shoal.
      this.toward(
        'shark',
        {
          x: age < 2.4 ? 1.8 : 3.8,
          y: 0.2 * sin(1.3 * age),
          z: age < 2.4 ? 0.9 : 0,
          yaw: PI + 0.35 * sin(1.6 * age),
          gape: bite,
          bend: 0.18 * sin(1.6 * age),
        },
        1.9,
        dt,
      );
      if (age > 1.7) this.slide('gold', 1.6, dt / 1.8);
    }
    this.toward('giant', { x: -4.3, y: 0.1, yaw: 0 }, 2, dt);
    this.view(13.4, 0, 0, dt);
  }
  face(age, dt) {
    const { state: s } = this.now,
      open = 0.55 + 0.5 * exp(-3 * this.snap);
    this.slide('gold', 1.6, dt / 1.2);
    this.slide('apart', 0, dt);
    s.rush += (0.12 - s.rush) * dt * 2;
    const back = smooth(1.6, 3.2, age);
    if (this.round % 2) {
      this.toward(
        'shark',
        {
          x: mix(3.8, 3.1, back),
          y: 0.15 * sin(2 * age),
          z: 0.2,
          yaw: PI,
          pitch: 0,
          gape: age > 0.9 ? open : 0.1,
          bend: 0,
        },
        2.6,
        dt,
      );
      this.toward(
        'giant',
        { x: mix(-4.3, -4.8, back), y: 0.1, yaw: 0, pitch: 0.1 * back, gape: 0.25 * back, bend: 0 },
        2.6,
        dt,
      );
    } else {
      this.toward(
        'giant',
        {
          x: mix(-4.2, -3.5, back),
          y: 0.1 + 0.1 * sin(2 * age),
          yaw: 0,
          pitch: 0,
          gape: age > 0.9 ? open : 0.05,
          bend: 0,
        },
        2.6,
        dt,
      );
      this.toward(
        'shark',
        {
          x: mix(3.8, 4.5, back),
          y: 0.15 - 0.3 * back,
          z: 0,
          yaw: PI,
          pitch: 0.12 * back,
          gape: 0.4 * (1 - back),
          bend: 0,
        },
        2.6,
        dt,
      );
    }
    this.view(13.4, 0, 0.05, dt);
  }
  chase(age, dt) {
    const { state: s } = this.now,
      long = plan[3][1];
    const go = this.goes,
      near = smooth(2, long, age),
      flip = smooth(0, 1.5, age);
    s.rush += ((age > 0.6 ? 1 : 0) - s.rush) * dt * 2.4;
    const sway = sin(1.9 * age),
      hunger = 0.3 + 0.5 * exp(-3.4 * this.snap) + 0.35 * near;
    const runner = {
      y: 0.55 * sin(1.5 * age),
      z: 0.3,
      bend: 0.12 * cos(1.9 * age) + 0.5 * sin(PI * flip),
      pitch: 0.16 * cos(1.5 * age),
      gape: 0.12,
    };
    const hunter = {
      y: 0.45 * sin(1.5 * age - 0.8),
      z: 0,
      bend: 0.1 * cos(1.9 * age - 0.8),
      pitch: 0.12 * cos(1.5 * age - 0.8),
      gape: hunger,
    };
    if (go > 0) {
      this.toward('shark', { ...runner, x: mix(5.1, 4.7, near), yaw: PI * (1 - flip) + 0.12 * sway }, 3, dt);
      this.toward('giant', { ...hunter, x: mix(-4.4, -2.5, near), yaw: 0.1 * sway }, 2.6, dt);
    } else {
      this.toward('giant', { ...runner, x: mix(-5.1, -4.7, near), yaw: PI * flip + 0.12 * sway }, 3, dt);
      this.toward('shark', { ...hunter, x: mix(4.2, 2.6, near), yaw: PI + 0.1 * sway }, 2.6, dt);
    }
    this.view(mix(13.6, 12.8, near), 0.3 * go, 0, dt);
  }
  burst(age, dt) {
    const { state: s } = this.now,
      go = this.goes;
    s.rush += (0.12 - s.rush) * dt * 1.6;
    const shut = age < 0.25 ? 1 : 0;
    if (go > 0) {
      this.slide('apart', 2, dt * 0.62);
      if (age > 2) this.slide('gold', 0, dt / 1.6);
      this.toward('giant', { x: -2, y: 0, gape: shut, yaw: 0, pitch: 0, bend: 0 }, age < 0.3 ? 5 : 2.4, dt);
      this.toward('shark', { x: 4.4, y: 0.2, yaw: 0, pitch: 0, bend: 0 }, 2, dt);
    } else {
      this.slide('gold', 0, dt / 1.5);
      if (age > 1.8) this.slide('apart', 2, dt * 0.8);
      this.toward('shark', { x: 2, y: 0, gape: shut, yaw: PI, pitch: 0, bend: 0 }, age < 0.3 ? 5 : 2.4, dt);
      this.toward('giant', { x: -4.4, y: 0, yaw: PI, pitch: 0, bend: 0 }, 2, dt);
    }
    this.view(12.6, 0, 0, dt);
  }
  meet(age, dt) {
    const { state: s } = this.now;
    this.slide('gold', 0, dt);
    this.slide('apart', 2, dt);
    s.rush += (0.04 - s.rush) * dt * 2;
    this.slide('meet', 1, dt / 2);
    this.view(age > 0.6 ? 6.2 : 9, 0, 0, dt, 1.5);
  }
  wheel(age, dt) {
    const s = this.now.state;
    s.rush += (0 - s.rush) * dt * 2;
    this.slide('wheel', 1.5, dt / 2.6);
    if (age > 1.5) this.slide('meet', 0, dt / 2.4);
    this.view(11.2, 0, 0, dt, 1.3);
  }
  part(age, dt) {
    this.slide('wheel', 0, dt / 1.8);
    this.view(11, 0, 0, dt);
  }
  show(fraction) {
    const { now, last, out } = this;
    for (const name of Object.keys(now))
      for (const key in now[name]) out[name][key] = mix(last[name][key], now[name][key], fraction);
    out.state.beat = last.state.beat > now.state.beat ? now.state.beat : out.state.beat;
    return out;
  }
}

// A point of an animal in the world, as toWorld in shoal-bodies.js has it.
export function eyeOf(kind, a, out) {
  const [x, y, z0] = eyes[kind];
  const cy = cos(a.yaw),
    sy = sin(a.yaw),
    cp = cos(a.pitch),
    sp = sin(a.pitch);
  // The eye on our side.
  const z = cy >= 0 ? z0 : -z0;
  const up = a.gape > 0 && x > 0.7 ? 0.03 * min(1, a.gape) : 0;
  out.set(
    a.x + a.size * (cy * cp * x - cy * sp * (y + up) - sy * z),
    a.y + a.size * (sp * x + cp * (y + up)),
    a.z + a.size * (sy * cp * x - sy * sp * (y + up) + cy * z),
  );
  return out;
}
