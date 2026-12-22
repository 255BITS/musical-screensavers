import { clamp, mix, smooth } from '../random.js';
import { SEA } from './shoal-water.js';

// A man fishes over a golden shoal. When the odd blue one bites, the others
// close up into a shark, and he is the last to see its fin. A gray one
// comes for its share, both sharks bump noses, and both turn out to be small
// fish. Then the two shoals carry him on their back as one whale. On the next
// evening they try a sea monster.
const evenings = [
  [
    ['calm', 4.2],
    ['bite', 4],
    ['rally', 4.4],
    ['prowl', 6],
    ['rival', 7.4],
    ['bump', 5.4],
    ['meet', 4.4],
    ['carry', 13],
    ['part', 3],
  ],
  [
    ['calm', 3.4],
    ['bite', 4],
    ['monster', 15],
    ['part', 4],
  ],
];
// What the ball of all fish can burst into: evening, act, second of the act.
const pictures = [
  [0, 4, 3.7],
  [1, 2, 3.1],
  [0, 7, 3.4],
];
const { sin, cos, exp, PI, max, min } = Math;
export const GIANT = 0,
  SHARK = 1,
  BLUE = 2,
  ORANGE = 3,
  WHALE = 4,
  slots = 5;
// Where the back fin stands clear of the water.
const prowling = SEA - 0.96;

// The rest of his face and his back, when nothing calls for more.
const rest = { peer: 0, jaw: 0, duck: 0, lids: 0.3, merry: 0.2 };

export class Tale {
  constructor(rng, still) {
    this.still = still;
    this.evening = 0;
    this.act = 0;
    this.age = 0;
    this.time = 0;
    this.phase = rng() * 6;
    const animal = (x, y, yaw, size) => ({
      x,
      y,
      z: -1.1,
      yaw,
      pitch: 0,
      roll: 0,
      gape: 0,
      size,
      bend: 0,
      stroke: 0,
    });
    this.now = {
      giant: animal(-4.4, -1.4, 0, 2.6),
      shark: animal(-17, prowling, 0, 2.6),
      whale: animal(-3, -2, 0, 4.4),
      state: {
        gold: 0,
        apart: 0,
        worm: 0,
        whale: 0,
        meet: 0,
        nose: 0,
        eye: 0,
        rain: -1,
        crown: 0,
        drift: 0,
        rush: 0,
        spout: 0,
        nod: 0,
        lift: 0,
        far: 12.4,
        cx: 0.4,
        cy: 0.95,
        low: 0,
        round: 0,
        arch: 0,
        flown: 0,
        climb: 0,
        beat: 9,
        ball: 0,
        wound: 0,
        spun: 0,
        burst: 0,
        heave: 0,
        grown: 0,
      },
      man: { scare: 0, haul: 0, hat: 0, wave: 0, bent: 0, worm: 1, hook: 0.6, ...rest, pop: 0 },
    };
    this.rate = {};
    for (const [name, one] of Object.entries(this.now))
      this.rate[name] = Object.fromEntries(Object.keys(one).map((k) => [k, 0]));
    this.last = structuredClone(this.now);
    this.out = structuredClone(this.now);
    this.snap = 9;
    // Seconds since something made him jump, and where he looks.
    this.jolt = 9;
    this.gaze = 'hook';
    this.splashes = 0;
    this.struck = null;
    this.grown = this.force = 0;
    this.turn = Math.floor(this.phase / 2);
    this.drawn = new Map(); // Which picture came out of which moment
    // Place, age and strength of the last three splashes.
    this.swash = [0, 1, 2].map(() => ({ x: 0, y: 9, z: 0 }));
  }
  get name() {
    return evenings[this.evening][this.act][0];
  }
  // When the rare event may begin.
  get idle() {
    const { name, age } = this;
    return !this.now.state.ball && (name === 'calm' || name === 'part' || (name === 'carry' && age > 11));
  }
  splash(x, strong) {
    Object.assign(this.swash[this.splashes++ % 3], { x, y: 0, z: strong });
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
  slide(key, to, dt, who = 'state') {
    const s = this.now[who];
    s[key] += clamp(to - s[key], -dt, dt);
  }
  // Is this the step in which the act passes the given second?
  at(second, dt) {
    return this.passed(this.age, second, dt);
  }
  step(dt, air, since, foresight) {
    const { now, last } = this;
    for (const name of Object.keys(now)) Object.assign(last[name], now[name]);
    dt *= this.still ? 0.7 : 1;
    this.time += dt;
    this.age += dt;
    const s = now.state;
    const hit = air.justBeat && s.beat > 0.35;
    s.beat = hit ? 0 : s.beat + dt;
    if (hit) last.state.beat = 0;
    this.snap = hit ? 0 : this.snap + dt;
    for (const one of this.swash) one.y += dt;
    this.jolt += dt;
    now.man.pop = exp(-5 * this.jolt) * sin(15 * this.jolt);
    this.gaze = 'hook';
    const soon = this.foresee(foresight, dt, since >= 0);
    const long = evenings[this.evening][this.act][1];
    if (since >= 0) this.breach(since * (this.still ? 0.7 : 1), dt);
    else if (soon) this.gather(foresight.until, dt);
    else {
      if (this.age > long + 0.8 || (this.age > long && air.justBeat)) {
        this.age = 0;
        if (++this.act === evenings[this.evening].length) {
          this.act = 0;
          this.evening = 1 - this.evening;
        }
      }
      if (s.rain >= 0) {
        s.rain = last.state.rain = -1;
        s.crown = s.arch = last.state.arch = 0;
        s.flown = last.state.flown = 0;
      }
      s.climb = max(0, s.climb - dt / 3);
      this[this.name](this.age, dt);
      // The burst lifts his hat.
      if (s.burst && s.burst < 0.9) now.man.hat = 0.6 * this.force * sin((PI * s.burst) / 0.9);
    }
    now.giant.stroke += dt * (2.4 + 5 * s.rush);
    now.shark.stroke += dt * (2.4 + 5 * s.rush);
    now.whale.stroke += dt * 1.5;
    s.drift += dt * (0.12 + s.rush);
  }
  // The ball itself: it fills, winds up and bursts into the next picture.
  foresee(f, dt, busy) {
    const s = this.now.state;
    this.struck ??= f.struck;
    const hit = f.struck !== this.struck && !busy && !this.still && s.ball > 0.6;
    this.struck = f.struck;
    if (hit) this.strike(f);
    else if (s.burst) s.burst += dt;
    const near = !busy && !s.burst && f.until < 5.4,
      loose = ['calm', 'bite', 'part'].includes(this.name) && !s.gold && !s.worm && !s.whale;
    // Calm viewers only see the shoal draw together a little.
    const want = !near || (this.still && !loose) ? 0 : this.still ? 0.3 : 1;
    if (!s.burst) this.slide('ball', want, want ? dt / 2.2 : dt);
    else if (s.burst > 0.22) this.slide('ball', 0, dt / 1.1);
    const wound = near ? s.ball * (this.still ? 0.3 : 1) * smooth(4, 0.1, f.until) : 0;
    if (!s.burst) s.wound += (wound - s.wound) * (1 - exp(-(near ? 14 : 3) * dt));
    s.spun += dt * s.ball * (0.5 + 2.9 * s.wound ** 2) * (s.burst ? exp(-3 * s.burst) : 1);
    // It draws the sea down, and throws it up.
    const b = s.burst;
    s.heave = b
      ? mix(
          -0.5 * s.wound,
          0.75 * this.force * exp(-2.6 * b) * cos(3.4 * b) * smooth(1.6, 1.1, b),
          smooth(0, 0.12, b),
        )
      : -0.5 * s.wound;
    // Its size is for this one visit.
    if (busy || this.name === 'calm') this.grown = 0;
    s.grown += (this.grown - s.grown) * (1 - exp(-1.5 * dt));
    // Nobody is in the ball any more, so it unwinds unseen.
    if (!s.ball && b > 1.6)
      s.burst = this.last.state.burst = s.heave = s.wound = this.last.state.wound = 0;
    if (!s.ball) s.spun = this.last.state.spun = 0;
    return near && !this.still;
  }
  // Everybody lets go of the last picture. He looks over the rail at them, and
  // then at us.
  gather(until, dt) {
    const s = this.now.state;
    this.act = this.age = 0;
    for (const key of ['gold', 'worm', 'whale', 'meet', 'eye', 'nose', 'spout', 'nod', 'lift'])
      this.slide(key, 0, dt);
    this.slide('apart', 2, dt * 1.2);
    // Unseen by now. From here they would go off to make the gray shark.
    if (s.apart > 1.95) this.now.shark.x = this.last.shark.x = -17;
    s.rush += (0.05 - s.rush) * dt * 2;
    const over = smooth(3.4, 2.6, until) * smooth(0.7, 1.1, until);
    this.gaze = until < 0.9 ? 'us' : 'meet';
    this.mood(
      { scare: 0, haul: 0, wave: 0, bent: 0, hook: 0.3, peer: over, jaw: 0.4 * over, lids: until < 0.9 ? 0 : 0.2 },
      dt,
      6,
    );
    this.now.man.hat = 0;
    this.slide('worm', 1, dt, 'man');
    this.view(mix(12, 11.6, smooth(3, 0.3, until)), 0, 1.55, dt, 2.2);
  }
  // A passage that comes back brings its own picture back, a size larger.
  strike({ theme, force }) {
    const { now, last } = this,
      s = now.state;
    let next = theme && this.drawn.get(theme);
    if (next) next.times++;
    else {
      next = { picture: pictures[this.turn++ % pictures.length], times: 0 };
      if (this.drawn.size > 200) this.drawn.clear();
      if (theme) this.drawn.set(theme, next);
    }
    [this.evening, this.act, this.age] = next.picture;
    this.grown = min(0.3, 0.15 * next.times);
    this.force = force;
    s.burst = 1e-3;
    const place = (name, to) => {
      Object.assign(now[name], { pitch: 0, roll: 0, gape: 0, bend: 0, z: -1.1, ...to });
      Object.assign(last[name], now[name]);
      for (const key in this.rate[name]) this.rate[name][key] = 0;
    };
    if (this.name === 'rival') {
      place('shark', { x: -4.3, y: 0.2, yaw: 0 });
      place('giant', { x: 4.3, y: 0.2, yaw: PI });
    } else place('whale', { x: -0.35, y: -0.6, z: -0.1, yaw: 0 });
    this.splash(0, 0.9 * force);
    this.jump();
  }
  // How far off we are, what we look at, how far below or above it we stand,
  // and how far round to the side of his face.
  view(far, cx, cy, dt, pull = 1.5, low = 0, round = 0) {
    if (this.still) low = round = 0;
    this.toward('state', { far, cx, cy, low, round }, pull, dt);
  }
  mood(goal, dt, pull = 5) {
    this.toward('man', { ...rest, ...goal }, pull, dt);
  }
  jump() {
    this.jolt = 0;
  }
  calm(age, dt) {
    const s = this.now.state;
    s.rush += (0.05 - s.rush) * dt * 2;
    for (const key of ['gold', 'worm', 'whale', 'meet', 'eye', 'spout', 'nod', 'lift'])
      this.slide(key, 0, dt / 1.4);
    this.slide('apart', this.evening ? 2 : 0, dt);
    this.slide('nose', smooth(1.4, 3.2, age), dt);
    this.away(dt);
    this.toward('giant', { x: -4.4, y: -1.6, z: -1.1, yaw: 0, pitch: 0, gape: 0, bend: 0 }, 3, dt);
    this.mood({ scare: 0, haul: 0, hat: 0, wave: 0, bent: 0.1 * exp(-5 * this.snap), hook: 0.5 }, dt, 4);
    this.slide('worm', 1, dt, 'man');
    this.view(11.8, 0.5, 0.95, dt);
  }
  bite(age, dt) {
    const pull = smooth(0.7, 1.4, age),
      tug = 0.5 + 0.5 * sin(9 * age);
    this.slide('nose', 1, dt);
    if (age > 0.5) this.now.man.worm = 0;
    this.slide('apart', this.evening ? 2 : 0, dt);
    this.away(dt);
    this.mood(
      { haul: pull, bent: pull * (0.75 + 0.25 * tug), hook: mix(0.5, 1.75, smooth(1.2, 3.8, age)) },
      dt,
      7,
    );
    this.view(mix(11.8, 8.8, smooth(0.2, 1.6, age)), 1.4, 2.0, dt, 2);
  }
  // The silver ones go off to make the gray shark, out of sight.
  away(dt) {
    if (!this.evening)
      this.toward('shark', { x: -17, y: prowling, z: -1.1, yaw: 0, gape: 0, bend: 0 }, 2, dt);
  }
  rally(age, dt) {
    const s = this.now.state;
    this.slide('gold', 1.6, dt / 1.9);
    this.slide('worm', 0, dt);
    this.toward(
      'giant',
      { x: -4.2, y: mix(-0.9, prowling, smooth(1.4, 3, age)), z: -1.1, yaw: 0, pitch: 0 },
      2.4,
      dt,
    );
    if (this.at(2.7, dt)) this.splash(-4.2, 0.35);
    // The line goes slack. He looks at a bare hook, and sees nothing else.
    const slack = smooth(1.2, 1.7, age);
    this.mood(
      { haul: 1 - slack, bent: 1 - slack, hook: mix(1.7, -0.5, smooth(1.4, 3, age)), lids: 0.42 },
      dt,
      6,
    );
    this.now.man.hat = 0;
    if (age > 1.2) {
      this.slide('nose', 0, dt / 0.8);
      this.slide('eye', 1, dt / 1.4);
    }
    s.rush += (0.1 - s.rush) * dt;
    this.view(12.6, -0.6, 0.95, dt, 2);
  }
  prowl(age, dt) {
    const s = this.now.state;
    this.slide('gold', 1.6, dt);
    // The fin goes by behind his back, and comes out before his nose.
    const past = smooth(0, 3, age),
      flip = smooth(3.6, 5.4, age);
    this.toward(
      'giant',
      {
        x: mix(-4.2, 4, past),
        y: prowling + 0.12 + 0.05 * sin(2 * age),
        z: mix(-1.1, -2.7, smooth(0, 0.8, age)) + 1.6 * flip,
        yaw: PI * flip,
        bend: 0.35 * sin(PI * flip) + 0.08 * sin(2.2 * age),
        gape: 0.3 * exp(-3 * this.snap),
      },
      3.4,
      dt,
    );
    s.rush += (0.3 - s.rush) * dt;
    // He sees it, thinks nothing of it, turns to us, and then it sinks in.
    const shock = 3.6;
    this.gaze = age < 1.9 ? 'hook' : age < 2.7 ? 'giant' : age < shock ? 'us' : 'giant';
    if (this.at(shock, dt)) this.jump();
    const saw = smooth(shock, shock + 0.12, age);
    this.mood(
      {
        scare: saw,
        jaw: saw,
        wave: smooth(shock + 0.5, shock + 0.8, age),
        lids: 0.35,
        merry: 0.7 * (1 - saw),
        hook: -0.4,
      },
      dt,
      saw ? 14 : 5,
    );
    this.now.man.hat = 0.9 * max(0, sin(min(PI, 4.4 * max(0, age - shock))));
    this.view(8, 0.75, 3.85, dt, 2.2, 1.15, 0.46);
  }
  rival(age, dt) {
    const s = this.now.state;
    this.slide('apart', 0, dt * 1.8);
    this.slide('gold', 1.6, dt * 1.5);
    this.slide('eye', 1, dt * 1.5);
    const open = smooth(3.7, 4.3, age) * (0.45 + 0.6 * exp(-3 * this.snap));
    if (age < dt * 1.5) {
      Object.assign(this.now.shark, { x: -16, yaw: 0, y: prowling, gape: 0, bend: 0 });
      Object.assign(this.last.shark, this.now.shark);
      this.rate.shark.x = 0;
    }
    this.toward(
      'shark',
      {
        x: mix(-4.6, -4.3, smooth(3.8, 6.4, age)),
        y: prowling + 0.05 * sin(2 * age),
        z: -1.1,
        gape: open,
        bend: 0.08 * sin(2 * age),
      },
      2,
      dt,
    );
    this.toward(
      'giant',
      {
        x: mix(5, 4.3, smooth(3.8, 6.4, age)),
        y: prowling,
        z: -1.1,
        yaw: PI,
        gape: open,
        bend: 0.08 * sin(2 * age + 2),
      },
      2.6,
      dt,
    );
    if (this.at(1.6, dt)) this.splash(-5, 0.4);
    s.rush += (0.12 - s.rush) * dt * 2;
    // From underneath: his face over the rail, first on this side, then on that.
    const over = smooth(0.2, 0.9, age) * (1 - smooth(3.4, 3.9, age));
    this.gaze = age < 1.6 || (age > 4 && age % 1.4 < 0.7) ? 'giant' : 'shark';
    this.mood({ scare: 1 - 0.7 * over, wave: 1 - over, peer: over, jaw: 0.8, lids: 0, hook: -0.4 }, dt);
    if (age < 3.5) this.view(8.8, 0, 1.9, dt, 2, -6.1);
    else this.view(13.6, 0, 0.95, dt, 1.8);
  }
  bump(age, dt) {
    const s = this.now.state,
      hitting = age < 0.5 ? 1 : 0,
      back = smooth(0.5, 1.6, age);
    this.toward(
      'shark',
      { x: hitting ? -2.9 : mix(-3.6, -4.4, back), gape: 0.25 * back, pitch: 0.1 * back },
      8 - 5 * back,
      dt,
    );
    this.toward(
      'giant',
      { x: hitting ? 2.9 : mix(3.6, 4.4, back), gape: 0.25 * back, pitch: 0.1 * back },
      8 - 5 * back,
      dt,
    );
    if (this.at(0.42, dt)) this.splash(0, 0.8);
    if (age > 0.7) this.slide('apart', 2, dt * 0.68);
    if (age > 2.3) this.slide('gold', 0, dt / 1.9);
    if (age > 2.6) this.slide('eye', 0, dt / 1.2);
    s.rush += (0.05 - s.rush) * dt * 2;
    const calm = smooth(2, 3.6, age);
    this.gaze = 'meet';
    if (this.at(0.45, dt)) this.jump();
    this.mood({ scare: 1 - calm, wave: 1 - calm, jaw: 1 - 0.7 * calm, hook: -0.2 }, dt);
    if (age < 1.6) this.now.man.hat = 0.8 * max(0, sin(min(PI, 3.4 * max(0, age - 0.45))));
    this.view(13.2, 0, 0.8, dt);
  }
  meet(age, dt) {
    this.slide('gold', 0, dt);
    this.slide('eye', 0, dt);
    this.slide('apart', 2, dt);
    this.slide('meet', 1, dt / 1.6);
    // Two small fish. He looks at them, and at us.
    this.gaze = age > 1.9 && age < 3.1 ? 'us' : 'meet';
    this.mood(
      {
        scare: 0,
        wave: 0,
        bent: 0,
        hook: -0.2,
        lids: age > 1.9 && age < 3.1 ? 0.55 : 0.1,
        merry: smooth(3, 3.6, age),
      },
      dt,
      4,
    );
    this.view(8.2, -0.1, 2.25, dt, 1.9, 0.2, 0.12);
  }
  carry(age, dt) {
    const s = this.now.state,
      { whale } = this.now;
    if (age < dt * 1.5) {
      Object.assign(whale, { x: -0.6, y: -0.6, z: -0.1, yaw: 0, pitch: 0, roll: 0 });
      Object.assign(this.last.whale, whale);
    }
    this.slide('whale', age < 11.6 ? 1.5 : 0, s.burst ? dt * 1.4 : dt / 2.3);
    if (age > 1) this.slide('meet', 0, dt / 1.8);
    // Up under the keel, a ride, and gently down again.
    const up = smooth(2.6, 5.2, age) * (1 - smooth(10, 12, age));
    this.toward(
      'whale',
      {
        x: -0.35,
        y: mix(age < 6 ? 0.1 : -1.7, SEA + 0.62, up) + 0.07 * sin(1.3 * age),
        z: -0.1,
        pitch: 0.1 * sin(0.9 * age),
      },
      2.6,
      dt,
    );
    if (this.at(4, dt)) {
      this.splash(-2.6, 0.7);
      this.splash(2.2, 0.7);
    }
    this.slide('spout', age > 6 && age < 9.6 ? 1 : 0, dt * 2);
    s.rush += (0.42 * up - s.rush) * dt * 1.2;
    const saw = smooth(3.2, 3.8, age) * (1 - smooth(5.5, 6.5, age)),
      merry = smooth(6.4, 7, age) * (1 - smooth(9.6, 10.4, age));
    this.gaze = age < 1 ? 'meet' : age < 6.2 ? 'whale' : age % 3 < 1.2 ? 'us' : 'ahead';
    if (this.at(3.3, dt)) this.jump();
    this.mood(
      {
        scare: saw,
        wave: max(saw, merry),
        jaw: max(saw, 0.35 * merry),
        peer: smooth(1.2, 2, age) * (1 - smooth(3, 3.4, age)),
        haul: 0,
        hook: -0.2,
        merry: max(merry, smooth(6.4, 7, age)),
        lids: 0.2,
      },
      dt,
    );
    this.now.man.hat = 0.5 * merry * max(0, sin(4 * age));
    // It comes up at us from the deep, and then we sail beside it.
    if (age < 3.7 && !s.burst) this.view(8, 0, 2, dt, 1.8, -6.2);
    else this.view(mix(13.4, 11.8, smooth(6, 9, age)), 0.2, 2.7, dt, 1.5, mix(1.6, 2.7, up), 0.3);
  }
  part(age, dt) {
    for (const key of ['whale', 'worm', 'gold', 'meet', 'eye', 'nod']) this.slide(key, 0, dt / 1.6);
    this.slide('spout', 0, dt);
    this.slide('apart', this.evening ? 0 : 2, dt);
    this.now.state.rush *= 1 - dt;
    this.mood({ scare: 0, wave: 0, haul: 0, bent: 0, hook: 0.5 }, dt, 3);
    this.slide('worm', 1, dt, 'man');
    this.now.man.hat = 0;
    this.view(12, 0.4, 0.95, dt);
  }
  monster(age, dt) {
    const s = this.now.state;
    this.slide('worm', age < 12.6 ? 1.5 : 0, s.burst ? dt * 1.4 : dt / 2.4);
    this.slide('lift', age > 1.6 && age < 11.6 ? 1 : 0, s.burst ? dt : dt / 3);
    if (age > 1.2) {
      this.slide('nose', 0, dt / 0.8);
      this.slide('eye', age < 12 ? 1 : 0, dt / 1.6);
    }
    if (this.at(2.8, dt)) this.splash(3.9, 0.9);
    if (this.at(12.4, dt)) this.splash(3.9, 0.8);
    s.rush += (0.05 - s.rush) * dt;
    // A fright, a long look, and then they greet each other.
    const saw = smooth(3, 3.5, age) * (1 - smooth(7, 8, age)),
      greet = smooth(8, 8.6, age) * (1 - smooth(10.6, 11.2, age));
    this.mood(
      {
        scare: saw,
        jaw: max(saw, 0.4 * greet),
        merry: greet,
        wave: max(saw, greet),
        haul: 1 - smooth(1, 1.6, age),
        bent: 1 - smooth(1, 1.6, age),
        hook: 1.2,
      },
      dt,
    );
    this.now.man.hat = max(0.8 * max(0, sin(min(PI, 3.2 * max(0, age - 3.1)))), 0.45 * greet);
    s.nod = smooth(8.8, 9.6, age) * (1 - smooth(10, 11, age));
    this.gaze = 'worm';
    if (this.at(3.05, dt)) this.jump();
    this.view(13.4, 2.4, 2.1, dt, 1.4, age > 1.4 && age < 12 ? -1.5 : 0, 0.2);
  }
  // The rare event: the whale leaps right over the boat, before a moon that has
  // come up for it. It hangs there, comes apart from the tail, and it rains
  // fish. One stays on his hat for a while.
  breach(t, dt) {
    const s = this.now.state,
      { whale, man } = this.now,
      up = 3.9,
      top = up + 1.5,
      over = top + 2.9;
    if (t < 0.1 && this.act > 1) {
      this.evening = 1 - this.evening;
      this.act = 0;
    }
    if (this.act || this.age > 1.4) {
      this.act = 0;
      this.age = 0;
    }
    for (const key of ['gold', 'worm', 'meet', 'nose', 'spout', 'lift', 'nod']) this.slide(key, 0, dt / 1.2);
    this.slide('eye', 0, dt);
    this.slide('apart', 2, dt * 1.6);
    s.climb = smooth(0.4, 4.6, t) * (1 - smooth(12.6, 17, t));
    if (t < up) {
      this.slide('whale', 1.5, dt / 1.7);
      this.toward(
        'whale',
        {
          x: mix(1.2, -6.2, smooth(1, up, t)),
          y: mix(0.2, -2.9, smooth(2, up, t)),
          z: -3,
          yaw: 0,
          pitch: 0.95 * smooth(2.8, up, t),
          roll: 0,
          size: 5.9,
        },
        2.4,
        dt,
      );
      this.start = { x: whale.x, y: whale.y, pitch: whale.pitch };
      s.flown = s.arch = 0;
    } else if (t < over) {
      // Up like a ball, and then time stands almost still.
      const k = min(1, (t - up) / (top - up)),
        hang = clamp((t - top) / (over - top));
      s.whale = 1.5;
      whale.x = mix(this.start.x, 0.1, 1 - (1 - k) ** 1.6) + 0.7 * hang;
      whale.y = mix(this.start.y, SEA + 4.7, 1 - (1 - k) ** 2.1) - 0.3 * hang * hang;
      whale.pitch = mix(this.start.pitch, 0.34, smooth(0.1, 1, k)) - 0.3 * hang;
      whale.roll = 0.42 * smooth(0, 0.6, k);
      s.arch = 0.62 * smooth(0.35, 1, k) + 0.12 * hang;
      s.flown += dt * mix(1, 0.4, smooth(0.8, 1, k));
      if (this.passed(t, up + 0.42, dt)) this.splash(-4.4, 1.3);
    } else {
      if (s.rain < 0) this.last.state.rain = 0;
      s.rain = max(0, s.rain) + dt;
      s.flown += dt * 0.8;
      for (const [when, x, strong] of [
        [1.9, -3.4, 0.6],
        [2.5, 1.6, 0.7],
        [3.1, 4.6, 0.6],
      ])
        if (s.rain >= when && s.rain - dt < when) this.splash(x, strong);
      if (s.rain > 4.6) s.whale = this.last.state.whale = 0;
    }
    // The blue one: down on his hat, a rest, and off with a jump.
    const c = (s.crown = t < over ? 0 : t - over);
    // A shadow. He looks at us, then up, and his mouth falls open.
    const awed = smooth(top - 0.2, top + 1, t) * (1 - smooth(over + 1, over + 1.6, t)),
      hides = smooth(over + 0.5, over + 0.9, t) * (1 - smooth(over + 1.9, over + 2.4, t));
    this.gaze = t < up + 0.7 ? 'hook' : t < top - 0.1 ? 'us' : c < 0.6 ? 'whale' : c < 2.5 ? 'hook' : 'hat';
    if (c > 3.6 && c < 4.8) this.gaze = 'us';
    if (this.passed(t, over + 4.85, dt) || this.passed(t, over + 2.15, dt)) this.jump();
    const twice = smooth(4.8, 5, c) * (1 - smooth(6, 6.6, c));
    this.mood(
      {
        scare: 0.55 * twice,
        wave: 0,
        haul: 0,
        bent: 0,
        hook: 1.2,
        jaw: max(awed, 0.8 * twice),
        duck: hides,
        lids: c > 3.6 && c < 4.8 ? 0.5 : 0.05,
        merry: smooth(6.4, 7, c),
      },
      dt,
      6,
    );
    man.hat = 0;
    s.rush += (0.1 - s.rush) * dt;
    if (t < up - 0.5) this.view(8.8, -0.2, 1.6, dt, 1.9, -6);
    else if (c < 2.2) this.view(14.6, 0, 4.3, dt, 2.3, -1.5);
    else if (c < 7.8) this.view(6.4, 0.2, 4.35, dt, 1.7, 1.2, 0.2);
    else this.view(12, 0.4, 0.95, dt);
  }
  passed(now, second, dt) {
    return now >= second && now - dt < second;
  }
  show(fraction) {
    const { now, last, out } = this;
    for (const name of Object.keys(now))
      for (const key in now[name]) out[name][key] = mix(last[name][key], now[name][key], fraction);
    for (const name of ['giant', 'shark', 'whale']) out[name].size *= 1 + out.state.grown;
    out.state.beat = last.state.beat > now.state.beat ? now.state.beat : out.state.beat;
    return out;
  }
}

// The sea monster's spine from the nose to the tail, measured from the surface.
const bones = [
  [2.42, 2.12],
  [2.98, 2.44],
  [3.56, 2.5],
  [4.06, 1.84],
  [4.12, 0.75],
  [4.06, -0.4],
  [4.9, -1.5],
  [6.2, -1.7],
  [7.2, -2.7],
  [6.4, -4.0],
  [4.6, -4.35],
  [2.6, -3.6],
];
export function spineOf(out, girths, hand, t, { lift, nod, grown }) {
  const up = lift * lift * (3 - 2 * lift);
  bones.forEach(([x, y], i) => {
    const neck = clamp((6 - i) / 4),
      front = i < 3 ? 1 : 0;
    out[i].set(
      hand * (x * (1 + 0.5 * grown) + 0.1 * sin(0.9 * t - 0.6 * i) + 0.35 * nod * neck * -1),
      SEA +
        y * (1 + grown) * mix(1, 0.45, (1 - up) * neck) -
        (1 - up) * (0.9 + 2.9 * neck) +
        0.09 * sin(1.1 * t - 0.8 * i) -
        0.55 * nod * front * (1 - 0.3 * i),
      -0.35,
      girths[i] * 1.12 * (1 + grown),
    );
  });
}
// A point of an animal in the world: ahead, up and to its side.
export function partOf(out, { x, y, z, yaw, pitch, size }, f, up, side) {
  const cy = cos(yaw),
    sy = sin(yaw),
    cp = cos(pitch),
    sp = sin(pitch);
  return out.set(
    x + size * (cy * (cp * f - sp * up) - sy * side),
    y + size * (sp * f + cp * up),
    z + size * (sy * (cp * f - sp * up) + cy * side),
  );
}
