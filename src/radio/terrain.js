import { gradual } from '../gradual.js';
import * as T from 'three';
import { uniform, color } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { studio, backdrop, scatter, batch, additive, sheet, linePerch } from './stage.js';
import { omens } from './dream.js';
import {
  Land,
  flock,
  landGLSL,
  landUniforms,
  quilt,
  ribbon,
  stops,
  turns,
  villages,
  woods,
} from './terrain-land.js';
import { Hand, arm, handSize, headPose, sleeper, snore } from './terrain-giant.js';
import { car } from './terrain-car.js';

// A night drive through hills that are a quilt, with somebody asleep under it.
// He breathes with the bass, turns over so that the road has to be laid again,
// opens an eye at the noise, and picks up the car to see what it is.
const nights = [
  {
    patches: [0x2f7d6b, 0x8a3f73, 0xd9636f, 0x4d9a62, 0x414ca2, 0xf2dcc0],
    sky: 0x0a1040,
    mist: 0x5a63b4,
  },
  {
    patches: [0x2c7a55, 0x9c2f4b, 0xe38a62, 0x5c9447, 0x2d5a88, 0xf5e6c8],
    sky: 0x06203f,
    mist: 0x3a86a0,
  },
  {
    patches: [0x6a60c4, 0xb95aa0, 0xef9a94, 0x3d7fae, 0x553f8c, 0xf7e2dc],
    sky: 0x1a1048,
    mist: 0xb26aa4,
  },
  {
    patches: [0x267a86, 0xb03850, 0x57a6c6, 0x3f9470, 0x2a4c98, 0xf4ecda],
    sky: 0x050f34,
    mist: 0x4478c4,
  },
];
const people = [
  { skin: 0xf6c3a0, locks: 0x7a3417 },
  { skin: 0xb9764a, locks: 0x20121c },
  { skin: 0xffcfae, locks: 0xd8772c },
  { skin: 0x7f4a2e, locks: 0x140d14 },
];
// How long each act lasts, and where the car is on its round when it ends.
const acts = [
  ['drive', 10, stops.face],
  ['wide', 12, stops.feet],
  ['roll', 8, 12],
  ['look', 12, turns + stops.face],
  ['take', 12, turns + stops.hip],
  ['home', 12, turns + stops.end],
];
const moon = { at: [0.5, 22, -9], size: 3.7, cord: [0.9, 13.4, -4.8] };
const bed = new T.Vector3(3, 4, 0);

export const terrain = gradual(function* (models, seed) {
  const w = studio(models, seed, 'terrain', { bloom: 0.13, exposure: 1.02 });
  const u = w.uniforms,
    { rng, design } = w;
  w.palette([0x5fc8ff, 0xff7fa8, 0xffd88a], [0x54e0c0, 0x8f8cff, 0xffc27a], [0x7fb4ff, 0xff8f6f, 0xfff0a8]);
  const pick = (list, v) => list[Math.floor((list.length * (0.35 * design[v] + rng() + 2)) % list.length)];
  const look = pick(nights, 9),
    person = pick(people, 6);
  const land = new Land(rng, design);
  yield;
  const hand = new Hand();
  yield;
  const map = landUniforms(w, land);
  yield;
  const flip = rng() + 0.35 * design[8] > 0.5 ? 1 : -1;
  Object.assign(u, {
    patches: uniform(look.patches.map((c) => color(c))),
    skyHigh: uniform(color(look.sky)),
    mist: uniform(color(look.mist)),
    moonlight: uniform(color(0xffe9cf)),
    skin: uniform(color(person.skin)),
    locks: uniform(color(person.locks)),
    knob: uniform(new T.Vector3()),
  });
  u.hand.value = flip;
  u.moonAt.value.set(...moon.at);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play = new Play(land, hand, still);
  const omen = omens(w, {
    rest: 38,
    // The first round has room for it until 19 s, the second after a minute.
    first: seed % 2 ? 20 : 8,
    rise: 2,
    hold: 11.5,
    fall: 2,
    ready: () => (play.act[0] === 'drive' && play.age > 1.5) || (play.act[0] === 'wide' && play.age < 9),
  });
  w.simulations.push((dt) => play.step(dt, w, omen.value.y));

  sky(w);
  quilt(w);
  yield;
  ribbon(w);
  yield;
  woods(w, land);
  yield;
  villages(w, land);
  yield;
  sleeper(w);
  yield;
  snore(w);
  car(w);
  yield;
  flock(w);
  yield;
  const limb = arm(w, hand);
  yield;
  nightLamp(w);

  const eye = new T.Vector3(),
    at = new T.Vector3();
  w.updates.push((_, k) => {
    const s = play.read(k),
      v = w.movement.pose;
    land.rolled = u.rolled.value = s.rolled;
    land.breath = s.breath;
    land.heave[0] = s.heave;
    land.heave[1] = s.wave;
    land.ripples.forEach((x, i) => (land.ripples[i] = play.ages[i] - (1 - k) / 30));
    land.pose();
    u.night.value = s.night;
    u.knob.value.set(moon.cord[0], moon.cord[1] - s.tug, moon.cord[2]);
    headPose(u.headTurn.value, s.rolled, s.nod);
    u.headAt.value.copy(play.headAt(s));
    u.mood.value.set(s.left, s.right, s.smile, s.mouth);
    u.gaze.value.set(s.gazeX, s.gazeY, s.breath, 0);
    u.snoring.value = 1 - clamp(2 * Math.max(s.left, s.right));
    u.trot.value = s.trot;
    play.place(s, u);
    const out1 = s.reach > 0.001;
    limb.forEach((m) => (m.visible = out1));
    eye.set(s.eyeX + 0.4 * v[4], s.eyeY + 0.25 * v[5], s.eyeZ);
    at.set(s.atX, s.atY + 0.12 * v[7], s.atZ);
    w.view([eye.x * flip, eye.y, eye.z], [at.x * flip, at.y, at.z], 46, 1.4);
    w.camera.updateMatrixWorld();
    w.focus = eye.distanceTo(at) * 0.97;
    w.aperture = 3.2 * s.lens;
  });
  // A title stands on the quilt in the foreground.
  const lawn = linePerch([-13, 2.2, 13], [13, 2.2, 13], [0, 3.6, 0]);
  w.perch = (k) => (['wide', 'home'].includes(play.act[0]) && play.age > 3 ? lawn(k) : null);
  w.hero = () => ({ at: [moon.at[0] * flip, moon.at[1], moon.at[2]], radius: moon.size });
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.();
  };
  return w;
});

const keys =
  'rolled breath heave wave night tug nod left right smile mouth gazeX gazeY turn reach handX handY handZ pinch held size spin sway trot eyeX eyeY eyeZ atX atY atZ lens'.split(
    ' ',
  );
// What happens, and when.
class Play {
  constructor(land, hand, still) {
    Object.assign(this, { land, hand, still });
    this.index = this.age = this.lap = this.clock = 0;
    this.act = acts[0];
    this.pace = 0.42;
    this.accents = this.heard = 0;
    this.ages = new Float32Array(4).fill(99);
    this.next = 0;
    this.now = Object.fromEntries(keys.map((k) => [k, 0]));
    this.speed = new Float32Array(6);
    this.car = new T.Vector3();
    this.ahead = new T.Vector3(0, 0, -1);
    this.road = [new Float32Array(3), new Float32Array(3)];
    this.head = new T.Vector3();
    this.grip = new T.Vector3();
    this.basis = Array.from({ length: 4 }, () => new T.Vector3());
    this.turnInto = new T.Matrix3();
    this.goal = new Float32Array(6);
    this.onRoad(this.now);
    this.aim(this.now, -1);
    ['eyeX', 'eyeY', 'eyeZ', 'atX', 'atY', 'atZ'].forEach((k, i) => (this.now[k] = this.goal[i]));
    this.last = { ...this.now };
  }
  step(dt, w, omen) {
    const { now } = this,
      { meter } = w,
      { punch, accents, mass } = meter.response;
    this.last = { ...now };
    this.clock += dt;
    const special = omen >= 0;
    if (!special) this.age += dt;
    // A peak in the music brings the next act forward.
    const peak = accents !== this.accents;
    this.accents = accents;
    let [name, long, end] = this.act;
    if (this.age > long || (peak && !special && this.age > 0.86 * long)) {
      this.age = 0;
      if (++this.index % acts.length === 0) this.lap += 2 * turns;
      this.act = acts[this.index % acts.length];
      [name, long, end] = this.act;
    }
    const a = this.age;
    // Every beat is a knock from his heart that runs through the cloth.
    for (let i = 0; i < 4; i++) this.ages[i] += dt;
    this.heard += dt;
    if (w.air.justBeat && this.heard > 0.42) {
      this.heard = 0;
      this.ages[this.next++ % 4] = 0;
    }
    now.breath +=
      (0.35 + 0.75 * mass[0] + 0.4 * Math.sin(0.94 * this.clock) - now.breath) * -Math.expm1(-3.2 * dt);

    const turning = name === 'roll' ? smooth(0.8, 5.6, a) : name === 'home' ? 1 - smooth(1.6, 6.4, a) : null;
    now.rolled = turning ?? (name === 'look' || name === 'take' ? 1 : 0);
    const stir = turning === null ? 0 : Math.sin(Math.PI * now.rolled);
    now.heave = (this.still ? 0.4 : 1) * 1.25 * stir;
    now.wave += dt * 4.4;
    now.nod = 0.03 * Math.sin(0.94 * this.clock) + 0.12 * stir;

    // The car keeps to its times. In his fingers it does not move.
    const left = Math.max(0.7, (name === 'look' ? 0.74 : 0.97) * long - a);
    const goal = this.lap + end - now.turn;
    const wish = name === 'take' ? 0 : clamp(goal / (special ? 9 : left), 0, name === 'look' ? 1.1 : 0.85);
    this.pace += (wish - this.pace) * -Math.expm1(-dt * (name === 'look' ? 4 : 2.2));
    now.turn += dt * this.pace;
    now.spin += dt * (now.held > 0.5 ? 17 : 17 * this.pace);

    now.trot += dt * 2.1 * (0.75 + 0.7 * mass[0]) * (1 - now.left);

    // Eyes and mouth.
    const awake =
      name === 'look' ? [smooth(3.4, 3.9, a), smooth(6.3, 6.8, a)] : name === 'take' ? [1, 1] : [0, 0];
    if (name === 'home') awake.fill(1 - smooth(0.2, 1.3, a));
    const blink =
      name === 'look' || name === 'take' ? 1 - Math.exp(-(((this.clock % 3.7) - 1.8) ** 2) * 160) : 1;
    now.left = awake[0] * blink;
    now.right = awake[1] * blink;
    const glad =
      name === 'take' ? smooth(3, 4.4, a) : name === 'home' ? 1 - smooth(1, 4, a) : 0.25 * awake[1];
    now.smile += (0.35 + glad - now.smile) * -Math.expm1(-3 * dt);
    // The lips move with the voice, and part in wonder at the car.
    const say = name === 'take' ? 0.75 * smooth(3, 3.6, a) * (1 - smooth(4.6, 5.6, a)) : 0;
    now.mouth += (say + 0.2 * clamp(punch[1]) * (1 - awake[0]) - now.mouth) * -Math.expm1(-9 * dt);

    this.reachOut(now, name, a, omen);
    now.night = omen > 4.9 && omen < 11.5 ? 1 : 0;
    now.tug = 1.2 * (Math.exp(-(((omen - 4.85) / 0.3) ** 2)) + Math.exp(-(((omen - 11.45) / 0.3) ** 2)));

    this.onRoad(now);
    this.headAt(now);
    // He follows the car with his eyes.
    const g = this.grip.copy(this.car).sub(this.head).applyMatrix3(this.turnInto.transpose());
    const l = Math.max(1, g.length());
    now.gazeX += (clamp((0.13 * g.x) / l, -0.075, 0.075) - now.gazeX) * -Math.expm1(-7 * dt);
    now.gazeY += (clamp((0.13 * g.y) / l, -0.045, 0.05) - now.gazeY) * -Math.expm1(-7 * dt);

    this.aim(now, omen);
    const soft = this.still ? 0.7 : name === 'drive' ? 2.1 : 1.25;
    ['eyeX', 'eyeY', 'eyeZ', 'atX', 'atY', 'atZ'].forEach((k, i) => {
      this.speed[i] += dt * (soft * soft * (this.goal[i] - now[k]) - 2 * soft * this.speed[i]);
      now[k] += dt * this.speed[i];
    });
    const lens = name === 'drive' && !special ? 0.25 : 1;
    now.lens += (lens - now.lens) * -Math.expm1(-dt);
  }
  // The arm comes out from under the quilt. handX.. is the point between thumb
  // and first finger.
  reachOut(now, name, a, omen) {
    const hidden = [8.4, 0.8, 5.5];
    let from = hidden,
      to = hidden,
      k = 0;
    now.reach = now.pinch = now.held = 0;
    const roof = ([x, y, z]) => [x, y + 1.55, z];
    const road = (u) => {
      this.land.road(u, this.road[0]);
      return roof([
        this.road[0][0],
        this.land.height(this.road[0][0], this.road[0][1]) + 0.1,
        this.road[0][1],
      ]);
    };
    if (omen >= 0) {
      // He puts out the moon by its cord, and after a while lights it again.
      const cord = [moon.cord[0], moon.cord[1] - now.tug, moon.cord[2]];
      const t = omen < 8 ? omen : omen - 6.6;
      now.reach = smooth(1.3, 1.6, t) * smooth(8.1, 7.8, t);
      now.pinch = smooth(3.7, 4.2, t) * smooth(5.8, 5.4, t);
      to = cord;
      k = smooth(1.4, 3.8, t) * smooth(7.9, 5.7, t);
    } else if (name === 'take') {
      const start = road(this.lap + turns + stops.face),
        end = road(this.lap + turns + stops.hip),
        eyes = [6.6, 9.2, 11];
      now.reach = smooth(0, 0.2, a) * smooth(11.6, 11.4, a);
      now.pinch = smooth(1.9, 2.5, a) * smooth(9.5, 9, a);
      now.held = a > 2.5 && a < 9 ? 1 : 0;
      const legs = [
        [0.1, hidden],
        [1.7, [start[0], start[1] + 2.4, start[2] - 0.4]],
        [2.4, start],
        [2.7, start],
        [4.7, eyes],
        [6.9, [eyes[0] - 0.5, eyes[1] + 0.3, eyes[2]]],
        [8.8, end],
        [9.4, end],
        [10.1, [end[0] + 1, end[1] + 2, end[2] + 2]],
        [11.5, hidden],
      ];
      let i = 0;
      while (i < legs.length - 2 && legs[i + 1][0] < a) i++;
      [from, to] = [legs[i][1], legs[i + 1][1]];
      k = smooth(legs[i][0], legs[i + 1][0], a);
      if (a >= 8.9) now.turn = this.lap + turns + stops.hip;
    }
    ['handX', 'handY', 'handZ'].forEach((key, i) => (now[key] = mix(from[i], to[i], k)));
    // Close to his eyes it is a toy, and seems larger.
    now.size = name === 'take' ? smooth(3, 4.6, a) * smooth(8.7, 7.2, a) : 0;
    now.sway = now.held * 0.16 * Math.sin(3.1 * a) * Math.exp(-0.25 * a);
  }
  // Where the car stands, or hangs.
  onRoad(s) {
    const { land, road } = this;
    land.road(s.turn, road[0]);
    land.road(s.turn + 0.06, road[1]);
    const [a, b] = road;
    this.car.set(a[0], land.height(a[0], a[1]) + a[2] + 0.12, a[1]);
    this.ahead
      .set(b[0], land.height(b[0], b[1]) + b[2] + 0.12, b[1])
      .sub(this.car)
      .normalize();
    this.air = a[2];
    if (s.held > 0.5) {
      this.car.set(s.handX, s.handY - 1.55 - 0.7 * s.size, s.handZ);
      this.air = 9;
    }
  }
  headAt(s) {
    headPose(this.turnInto, s.rolled, s.nod);
    // As he turns he lifts his head from the pillow.
    const up = Math.sin(Math.PI * s.rolled);
    return this.head.set(15.2 - 0.6 * s.rolled, 8.1 + 0.9 * up + 0.12 * s.breath, 0.2 + 1.2 * s.rolled);
  }
  aim(s, omen) {
    const { car, ahead, goal } = this;
    const name = this.act[0];
    if (omen >= 0 && omen < 14) goal.set([1, 10.5, 45, 1, 10.8, 0]);
    else if (name === 'drive') {
      // Behind the car, with the sleeper ahead.
      const g = this.grip.copy(bed).sub(car).setY(0).normalize();
      const x = car.x - 3.4 * ahead.x - 4.4 * g.x,
        z = Math.max(29, car.z - 3.4 * ahead.z - 4.4 * g.z);
      goal.set([
        x,
        Math.max(car.y + 2.7, this.land.height(x, z) + 3.4),
        z,
        car.x + 7 * g.x,
        car.y + 2.9,
        Math.min(car.z + 7 * g.z, 14),
      ]);
    } else
      goal.set(
        {
          wide: [-1.5, 14, 47, -0.5, 8.4, 0],
          roll: [1, 12, 43, 0, 7.6, 2],
          look: [10.5, 8.6, 32, 12.6, 6.4, 4],
          take: [7.5, 10, 34, 9, 7.2, 4],
          home: [-7, 13, 46, -0.5, 8.6, 0],
        }[name],
      );
  }
  read(k) {
    const { last, now } = this,
      out = (this.shown ??= {});
    for (const key of keys) out[key] = mix(last[key], now[key], k);
    out.held = now.held;
    if (Math.abs(now.turn - last.turn) > 1) out.turn = now.turn;
    return out;
  }
  // Set up the car and the arm for this very frame.
  place(s, u) {
    const [x, y, z, h] = this.basis;
    this.onRoad(s);
    const yaw = Math.PI / 2 + 0.55 * Math.sin(0.9 * this.clock);
    if (s.held > 0.5) z.set(Math.sin(yaw), 0.1 * s.sway, Math.cos(yaw)).normalize();
    else z.copy(this.ahead);
    y.set(0.2 * s.sway, 1, s.sway);
    x.crossVectors(y, z).normalize();
    y.crossVectors(z, x);
    const c = 1.12 + 0.5 * s.size;
    u.carTurn.value.set(c * x.x, c * y.x, c * z.x, c * x.y, c * y.y, c * z.y, c * x.z, c * y.z, c * z.z);
    u.carAt.value.copy(this.car);
    u.rolling.value = s.spin % (100 * TAU);
    const flat = Math.hypot(z.x, z.z) || 1;
    u.drive.value.set(this.car.x, this.car.z, z.x / flat, z.z / flat);
    u.lift1.value = Math.max(0, this.air - 0.2);
    if (s.reach <= 0.001) return;
    this.hand.pose(s.pinch);
    const shoulder = [7.4 - 0.8 * s.rolled, 0, 0.3];
    shoulder[1] = this.land.height(shoulder[0], shoulder[2]) - 2.4;
    const grip = this.grip.set(s.handX, s.handY, s.handZ);
    h.set(grip.x - shoulder[0], 0, grip.z - shoulder[2]).normalize();
    // Down on the car, up to the moon.
    const steep = mix(-0.75, 0.55, smooth(9, 12.5, grip.y));
    y.copy(h).multiplyScalar(0.72).setY(steep).normalize();
    z.set(0, -1, 0).addScaledVector(y, y.y).normalize();
    x.crossVectors(y, z);
    u.handTurn.value.set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
    const wrist = this.hand.tip(h).multiplyScalar(-handSize).applyMatrix3(u.handTurn.value).add(grip);
    u.handAt.value.copy(wrist);
    const [a, b, d] = u.sleeve.value;
    a.set(...shoulder);
    d.copy(wrist).addScaledVector(y, 0.4);
    b.copy(wrist).addScaledVector(y, -5).lerp(a, 0.25);
    b.y += 0.6;
  }
}

function sky(w) {
  backdrop(
    w,
    landGLSL +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      ray.x*=hand;
      vec2 uv=ray.xy/max(.15,-ray.z);
      float day=1.-night,h=max(uv.y+.02,0.);
      vec3 c=mix(mist*.62,mix(mist*.2,skyHigh,.6),smoothstep(0.,.3,h));
      c=mix(c,skyHigh*.62,smoothstep(.2,.75,h));
      c*=.8*(.16+.84*day);
      // A river of stars, and thin clouds that the moon lights.
      vec2 q=uv*mat2(.9,.43,-.43,.9);
      float river=bell((q.y-.34-.05*sin(3.*q.x))*4.5);
      float dust=fbm(q*vec2(3.,6.)+salt),grain=fbm(q*13.+salt);
      c+=river*(.35+.65*dust)*(mix(dye[0],dye[1],dust)*.05+vec3(.02,.02,.035)*grain)*(1.+3.2*night);
      vec4 wind=fieldAt(neuralB,field2,8,vec2(uv.x*1.6+.008*swift,uv.y*5.));
      float cloud=smoothstep(.45,.85,fbm(vec2(uv.x*2.2+.014*swift+salt,uv.y*13.+wind.x*.8)))*bell((uv.y-.17)*7.);
      vec3 at=normalize(moonAt-cameraPosition*vec3(hand,1.,1.));
      float near=acos(clamp(dot(ray,at),-1.,1.));
      c=mix(c,mist*.75+moonlight*.16*exp(-3.*near),cloud*.5*day);
      c+=moonlight*(.2*exp(-7.*near)+.05*exp(-1.9*near))*day*(.85+.3*lightLevel.x);
      return c;
    }`,
  );
  scatter(
    w,
    2600,
    /* glsl */ `
    vec2 q=vec2(fract(id*.712)-.5,fract(id*.3749));
    p=vec3(q.x*330.,-2.+q.y*110.,-130.)+vec3(.9*D.xy,0.);
    float hot=pow(fract(id*.618),8.);
    size=(.11+.5*hot)*(.8+.5*lightBand(idx))*(1.+.35*night);
    paint=mix(mix(dye[0],vec3(1.),.6),vec3(1.,.85,.66),step(.7,fract(id*.37)));
    alpha=(.3+.7*hot)*smoothstep(2.,26.,p.y)*(.75+1.1*night);
  `,
    { points: true, code: landGLSL, order: -50 },
  );
}

// The moon hangs on a thread and has a cord, like every bedroom lamp.
function nightLamp(w) {
  const place = `const float SIZE=${moon.size.toFixed(2)};uniform vec3 knob;`;
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    vec3 a=moonAt*vec3(hand,1.,1.),v=normalize(cameraPosition-a),x=normalize(cross(vec3(0.,1.,0.),v)),y=cross(v,x);
    st=st*2.-1.;
    p=a-v*SIZE*1.2+(x*st.x+y*st.y)*SIZE*4.;
  `,
    {
      order: -10,
      code: landGLSL + place,
      fragmentCode: landGLSL,
      material: additive,
      fragment: `float r=length(st)*4.;
      gl_FragColor=vec4(moonlight*(.2*exp(-1.5*max(0.,r-1.))+.05*exp(-.6*max(0.,r-1.)))*smoothstep(4.,2.4,r)*(1.-night)*(.85+.3*punch.x),1.);`,
    },
  );
  batch(
    w,
    new T.SphereGeometry(1, 64, 48),
    1,
    /* glsl */ `
    facing=position;
    p=moonAt+position*SIZE;own=p;p.x*=hand;
  `,
    {
      code: landGLSL + place + 'varying vec3 own,facing;',
      fragmentCode: landGLSL + 'varying vec3 own,facing;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition*vec3(hand,1.,1.)-own);
    // Seas and craters.
    vec2 q=n.xy*1.6+salt;
    float sea=smoothstep(.4,.62,fbm(q)),fine_=fbm(q*5.);
    float ring=0.;
    for(int i=0;i<7;i++){
      vec3 c=normalize(vec3(sin(float(i)*2.4+salt),cos(float(i)*1.7+salt),.55+.5*sin(float(i)*3.1)));
      float r=.1+.07*fract(float(i)*.618),d=distance(n,c)/r;
      ring+=bell((d-1.)*4.5)*.8-.55*smoothstep(1.,.75,d);
    }
    float face_=sat(dot(n,v));
    vec3 on=mix(vec3(1.,.9,.72),vec3(.62,.62,.74),sea*.75)*(.78+.42*fine_+.13*ring)*(.72+.42*pow(face_,.5));
    // Put out, it is a ball of paper in the starlight.
    vec3 off=(mist*.05+skyHigh*.6)*(.5+.5*n.y+.3*fine_)*(1.-.25*sea)+mist*.25*pow(1.-face_,3.);
    gl_FragColor=vec4(mix(on*.74*(.95+.1*punch.x),off,night),1.);
  `,
    },
  );
  // Thread, cord and the wooden star at its end.
  sheet(
    w,
    2,
    1,
    12,
    /* glsl */ `
    vec3 a=id<.5?moonAt+vec3(0.,SIZE,0.):moonAt+vec3(.25,-SIZE*.94,1.2),b=id<.5?moonAt+vec3(0.,40.,0.):knob;
    vec3 q=mix(a,b,st.y);q.x+=(id<.5?0.:.12)*sin(3.*st.y+1.3*clock)*st.y*(1.-st.y);
    own=q;p=q;p.x*=hand;
    p.x+=(st.x-.5)*(id<.5?.07:.13);
  `,
    {
      code: landGLSL + place + 'varying vec3 own;',
      fragmentCode: landGLSL,
      fragment: 'gl_FragColor=vec4(mix(vec3(.75,.66,.5),mist,.2)*moonlight*(.75-.55*night),1.);',
    },
  );
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    st=st*2.-1.;
    p=knob*vec3(hand,1.,1.)+vec3(turn(.2*sin(1.3*clock))*(st*.85-vec2(0.,.6)),.0);
  `,
    {
      code: landGLSL + place,
      fragmentCode: landGLSL,
      fragment: /* glsl */ `
    float a=atan(st.x,st.y),l=length(st),k=abs(fract(a/tau*5.)-.5)*2.;
    float d=l-mix(.42,.92,k*k*.5+k*.5),f=fwidth(l);
    if(d>0.)discard;
    vec3 c=mix(vec3(1.,.62,.2),vec3(1.,.85,.5),k)*moonlight*(.95-.55*night)*smoothstep(0.,-.12-f,d-.02)+vec3(.2,.09,.02);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
