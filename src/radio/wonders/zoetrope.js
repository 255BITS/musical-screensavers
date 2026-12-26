import * as T from 'three';
import { studio, scatter } from '../stage.js';
import { omens } from '../dream.js';
import { uniform } from '../../world.js';
import { TAU, clamp, mix, smooth } from '../../random.js';
import { Drive } from './drive.js';
import { course, flight, looked } from './flight.js';
import { birds, horses, places } from './carving.js';
import { lanternGLSL, room, wall } from './lantern.js';
import { cast } from './figures.js';
import { tower } from './tower.js';
import { pairs } from './posture.js';
import { gradual } from '../../gradual.js';
import { Cocked } from '../cocked.js';

// A zoetrope with a lamp in the middle. Thirteen painted horses stand on it,
// and thirteen birds above them, and none of them ever moves. The drum turns,
// the lamp begins to flash, once for each place it has turned, and they gallop
// and fly, with their shadows round the room. Then, before the moon, the shadow
// of a bird settles on the shadow of a horse; and on the drum one bird does the
// same, takes the flame out of the lamp, and the horse under it flies away with
// it, round the room, out past us and home.
export const zoetrope = gradual(function* (models, seed) {
  const w = studio(models, seed, 'zoetrope', { bloom: 0.12, exposure: 0.98 });
  const u = w.uniforms;
  w.palette(
    [0x12207e, 0xff5a1e, 0x0a8a8c],
    [0x4a0c7a, 0xff3a2a, 0x2a4fd8],
    [0x06504e, 0xff8a1e, 0xb8123a],
    [0x2a128c, 0xff4a3a, 0x7a3af4],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const v = w.design;
  const hand = v[8] + 0.4 * v[6] < 0 ? -1 : 1;
  const drive = new Drive(w.rng, v, still);
  const omen = omens(w, { rest: 30, first: 15, rise: 1, hold: whole - 2, fall: 1, ready: () => drive.open });
  const each = (make) => uniform(Array.from({ length: pairs }, make));
  Object.assign(u, {
    // Angle of the drum, and width of the blur in places.
    ring: uniform(new T.Vector4()),
    // Which places are empty: their angle, the horse, the bird.
    seats: each(() => new T.Vector3(-99, 0, 0)),
    free: each(() => new T.Matrix4()),
    nest: each(() => new T.Matrix4()),
    pinion: each(() => new T.Matrix4()),
    // Phase of the stride, how much light is in it, there or not, wings held up.
    gait: each(() => new T.Vector4()),
    torches: each(() => new T.Vector4(0, 0, 0, 0)),
    wake: uniform(Array.from({ length: pairs * wakes }, () => new T.Vector4())),
    spray: each(() => new T.Vector4()),
    hues: each(() => 0),
    moon: uniform(new T.Vector4(0, 3.55, 0.9, 0)),
    hand: uniform(hand),
    dusk: uniform(0),
    wed: uniform(0),
    wheel: uniform(new T.Vector4()),
    lay: uniform(new T.Vector2()),
    hills: uniform(0),
  });
  room(w);
  tower(w);
  yield;
  yield* cast(w);
  motes(w);
  sparks(w);

  const now = {};
  const pitch = TAU / places;
  const seats = [0, 0, 0];
  let count = 0,
    fliers = 0,
    first = 0,
    screen = 0;
  const aside = hand * (0.4 + 0.1 * v[11]);
  const shade = new Wheel(w, drive, hand);
  w.simulations.push((dt, air) => {
    const busy = omen.value.x > 0;
    shade.hold(busy);
    drive.step(dt, air, busy);
  });
  w.updates.push((t, fraction) => {
    drive.read(fraction, now);
    const [there, age, calls] = omen.value;
    const slid = now.slid * pitch * hand;
    if (there > 0 && count !== calls) {
      count = calls;
      // The one that is nearest to us goes, and later two more with it.
      first = Math.round((Math.PI / 2 - slid) / pitch);
      [0, 4, -4].forEach((k, i) => (seats[i] = (first + k) * pitch));
      fliers = calls % 2 ? 1 : pairs;
      // And the shadow across the room from us is the first to be wed.
      screen = Math.round((-Math.PI / 2 + 0.6 * aside - slid) / pitch) * pitch;
    }
    u.ring.value.set(hand * pitch * (now.angle % places), now.width, now.coat % places, 0);
    let light = 0;
    for (let k = 0; k < pairs; k++) {
      const on = there > 0 && k < fliers;
      const angle = slid + seats[k];
      // It keeps the step it had in the ring.
      const place = hand * Math.round(seats[k] / pitch);
      const step = (now.phase - place) / places;
      u.hues.value[k] = place;
      const lit = on ? pair(u, k, age - 0.8 * k, angle, hand, step - Math.floor(step)) : rest(u, k);
      light = Math.max(light, lit);
      if (on && k === 0) hero.copy(here).y += 1.12;
    }
    const { cue } = shade;
    cue.step(w.foresight);
    u.dusk.value = Math.max(light, shade.dim);
    w.bloom = 0.1 + 0.05 * light;
    const over = there > 0 ? 1 - smooth(whole - 3.6, whole - 0.8, age) : 0;
    u.wed.value = over * smooth(1.9, 6.4, age);
    // The moon comes to stand behind the pair that is to be one.
    const drawn = over * smooth(0, 2.2, age);
    const facing = slid + screen + Math.PI / 2;
    const fused = age - 3.2;
    u.moon.value.set(
      mix(aside, facing, drawn),
      3.55 + 0.1 * drawn,
      0.86 + 0.1 * drawn - 0.16 * light + 0.05 * u.punch.value[0],
      there > 0 && fused > 0 ? Math.min(1, fused / 1.7) : 0,
    );

    const p = w.movement.pose;
    const attention = smooth(0, 1, drive.attention);
    const sway = still ? 0 : (0.015 + 0.065 * attention) * Math.sin(0.13 * t + v[5]) + 0.035 * attention * p[4];
    const wide = { ...shots.wide, side: -0.35 * aside, high: 3.65, far: 11.2, sharp: 9.6 };
    let shot = blend(wide, tour(drive.rounds, drive.clock, hand), attention);
    shot = { ...shot, side: shot.side + sway * shot.free, high: shot.high + 0.1 * attention * p[5] * shot.free };
    if (there > 0) {
      const q = 0.02 * Math.sin(0.4 * age);
      const cues = [
        [0, 2.2, { ...shots.wall, side: q - facing }],
        [5.1, 7, { ...shots.wedding, side: 0.16 * hand + q }],
        [leap + 0.2, leap + 2.6, { ...shots.chase, side: 0 }],
        [whole - 2.6, whole, shot],
      ];
      for (const [from_, to_, next] of cues)
        if (age > from_) shot = blend(shot, next, smooth(from_, to_, age));
    }
    // It rises to see over the drum what the shadows do.
    const back = shade.step(there > 0);
    if (back > 0) shot = blend(shot, { ...shots.wide, high: 6, look: 3.7, far: 12.6, side: shot.side * 0.3 }, back);
    const { far, side, near } = shot;
    aim.set(shot.x + near * Math.sin(side), shot.look, near * Math.cos(side));
    // It follows the one that flies, until that is above us.
    const heed = there > 0 ? looked(age - leap) : 0;
    aim.lerp(hero, heed);
    w.view([far * Math.sin(side), shot.high, far * Math.cos(side)], aim.toArray(), 31, 1.5);
    shade.place(side);
    w.focus = mix(shot.sharp, w.camera.position.distanceTo(hero), smooth(0, 0.3, heed));
    w.aperture = mix(shot.blur, 0.9, smooth(0, 0.3, heed));
  });
  w.hero = () => ({ at: [0, 1.4, 0], radius: 2.7, turn: u.ring.value.x });
  return w;
});

// Before a moment a finger drags the drum until every figure stands still by
// itself, and the shadows on the wall bend round into a wheel about the moon,
// which draws tighter and turns faster. On the stroke the drum is let go and the
// wheel bursts out past us; then the frieze comes up from behind the hills again. A passage
// has its horses or its birds, the largest moment both, and one that returns
// finds them already turning.
class Wheel {
  constructor(w, drive, hand) {
    Object.assign(this, { w, drive, hand });
    this.cue = new Cocked();
    this.dim = this.back = this.bent = this.kind = this.spin = this.turning = this.struck = this.sunk = 0;
    this.rim = 2.3;
    this.seen = 0; // how far the moon has come over for it
    this.flung = false;
  }
  hold(busy) {
    const { drive, cue, w } = this;
    const still = w.foresight.calm ? 0 : w.foresight.pause[1];
    // Running ahead, it takes no finger until it has slowed.
    drive.held = busy || drive.burst > 0.2 ? 0 : Math.max(cue.amp * cue.calm * smooth(0.05, 0.45, cue.p), still);
    // Let go: it runs ahead of itself.
    if (w.foresight.struck !== this.struck) {
      this.struck = w.foresight.struck;
      // The cue has not stepped yet: what it held ready is what goes off.
      if (!busy) drive.burst = 1.1 * cue.calm * cue.lead * cue.force;
    }
  }
  step(busy) {
    const { cue } = this,
      f = this.w.foresight,
      u = this.w.uniforms;
    const { dt, age } = cue;
    this.dim += (0.35 * cue.amp * cue.calm - this.dim) * -Math.expm1(-dt * 2.5);
    // Whoever is seen in the wheel stays in it until it is gone.
    if (cue.waits && this.bent < 0.02) {
      this.kind = cue.grand ? 2 : f.pick('zoetrope', 2);
      this.turning = +(cue.times > 0);
    }
    if (age === 0) this.flung = !busy && !f.calm && this.bent > 0.85;
    if (age > 2.1) this.flung = false;
    const burst = this.flung && age < 1;
    if (this.flung) this.bent = +burst;
    else {
      const want = busy ? 0 : cue.amp * smooth(0.02, 0.42, cue.p);
      this.bent += clamp(want - this.bent, -dt * 1.5, dt * 2.5);
      this.rim = 2.3 - 0.55 * smooth(0.45, 1, cue.p);
    }
    // It winds up, and flies round as it bursts.
    const turn = burst ? 2.2 : 0.9 * smooth(0.45, 1, cue.p) ** 2 + 0.2 * this.turning;
    this.spin = (this.spin - this.hand * turn * dt * this.bent * cue.calm) % TAU;
    const out = burst ? 1 - clamp(1 - age) ** 2 : 0;
    u.wheel.value.set(this.bent, this.rim * (1 + 4.5 * out), u.wheel.value.z, this.spin);
    u.lay.value.set(this.flung && !burst ? 1 - smooth(1.05, 1.9, age) : 0, this.kind);
    // The hills go down with the wheel, and come up again after it has burst.
    const low = this.flung ? smooth(2.8, 0.8, age) : this.bent;
    this.sunk += clamp(low - this.sunk, -dt * 0.7, dt * 1.2);
    u.hills.value = this.sunk;
    const want = busy ? 0 : Math.max(this.bent, this.flung ? smooth(2.1, 1.2, age) : 0);
    this.back += (want - this.back) * -Math.expm1(-dt * 3);
    this.seen = busy ? 0 : Math.max(this.bent, this.back < 0.002 ? 0 : this.back);
    return this.back < 0.002 ? 0 : this.back;
  }
  // The wheel and the moon stand across the drum from wherever we are.
  place(side) {
    const { wheel, moon } = this.w.uniforms,
      g = this.seen;
    wheel.value.z = -Math.PI / 2 - side;
    if (g <= 0) return;
    moon.value.x = mix(moon.value.x, -side, g);
    moon.value.y = mix(moon.value.y, 4.1, g);
    moon.value.z += 0.12 * g;
  }
}

// Where the camera may stand, round the drum, and what it looks at. sharp is how
// far away the picture is in focus.
const shots = {
  // Eye to eye with the lit figures.
  ride: { far: 6.2, high: 1.3, side: -0.3, near: 1.6, look: 1.34, x: 0, free: 0.6, sharp: 4, blur: 0.9 },
  wing: { far: 5.6, high: 3.05, side: 0.5, near: 1.5, look: 2.5, x: 0, free: 0.5, sharp: 3.6, blur: 1 },
  wide: { far: 10.4, high: 3.3, side: 0, near: 0, look: 2.42, x: 0, free: 1, sharp: 8.6, blur: 0.4 },
  low: { far: 8.4, high: 0.75, side: 0.2, near: 0, look: 2.3, x: 0, free: 1, sharp: 6.2, blur: 0.5 },
  above: { far: 6.4, high: 7.4, side: -0.1, near: 0.2, look: 1, x: 0, free: 1, sharp: 8, blur: 0.4 },
  // Over the lamp, with the drum out of sight: only shadows.
  wall: { far: 0.3, high: 3.85, side: 0, near: -wall, look: 3.42, x: 0, free: 0.2, sharp: 7.9, blur: 0.2 },
  wedding: { far: 6.3, high: 1.95, side: 0.1, near: 1.9, look: 1.62, x: 0, free: 0, sharp: 4, blur: 0.9 },
  chase: { far: 9.9, high: 2.7, side: 0, near: 0, look: 2.45, x: 0, free: 0, sharp: 8, blur: 0.5 },
};
const blend = (a, b, q) => Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b[key], q)]));

// What is seen in one round of the drive, and from when to when it is reached.
const tours = [
  [
    ['wide'],
    ['ride', 2.6, 5],
    ['wide', 7, 9.6],
    ['wall', 13.5, 16],
    ['above', 20, 23],
    ['wing', 26, 28.6],
    ['wide', 32, 34.8],
  ],
  [
    ['wide'],
    ['wing', 2.6, 5],
    ['low', 7.4, 10],
    ['wide', 13, 15.4],
    ['wall', 18, 20.4],
    ['ride', 24, 26.6],
    ['wide', 31.6, 34.8],
  ],
];
function tour(rounds, clock, hand) {
  let shot = null;
  for (const [name, from_, to_] of tours[rounds % 2]) {
    const next = { ...shots[name], side: shots[name].side * hand };
    shot = shot ? blend(shot, next, smooth(from_, to_, clock)) : next;
  }
  return shot;
}

// What one pair does, in seconds: first the shadows are wed, then the bird
// comes down, they are one, they leap, fly, land, and the bird goes home.
const down = [6.1, 8.2],
  join = [8, 9],
  leap = 9.5,
  land = leap + flight,
  part = [land + 0.1, land + 1],
  home = [land + 0.8, land + 2.8];
const whole = land + 4.3;
const wakes = 14;

const here = new T.Vector3(),
  hero = new T.Vector3(),
  aim = new T.Vector3(),
  ahead = new T.Vector3(),
  up = new T.Vector3(),
  flank = new T.Vector3(),
  from = new T.Vector3(),
  to = new T.Vector3(),
  size = new T.Vector3(),
  spin = new T.Quaternion(),
  turned = new T.Quaternion(),
  stand = new T.Matrix4();

// Along the ring, upright, at one angle.
function facing(a, hand, matrix) {
  ahead.set(-Math.sin(a) * hand, 0, Math.cos(a) * hand);
  up.set(0, 1, 0);
  flank.crossVectors(ahead, up);
  return matrix.makeBasis(ahead, up, flank);
}
function pair(u, k, age, seat, hand, phase) {
  const horse = u.free.value[k],
    nest = u.nest.value[k],
    pinion = u.pinion.value[k];
  const t = age - leap;
  const out = course(t, seat, hand, here);
  const s = mix(horses.scale, 1.5, out);
  // Standing in its place it looks along the ring; flying it looks where it
  // goes, and leans into the curve.
  course(t + 0.09, seat, hand, ahead);
  course(t - 0.09, seat, hand, to);
  up.copy(ahead).add(to).addScaledVector(here, -2).multiplyScalar(5.5);
  ahead.sub(to);
  const pace = smooth(0, 0.16, ahead.length());
  ahead.y *= 0.75;
  if (pace > 0) ahead.normalize();
  flank.set(-Math.sin(seat) * hand, 0, Math.cos(seat) * hand).multiplyScalar(1 - pace);
  ahead.multiplyScalar(pace).add(flank).normalize();
  up.multiplyScalar(pace).clampLength(0, 0.6);
  up.y = 1;
  flank.crossVectors(ahead, up).normalize();
  up.crossVectors(flank, ahead).normalize();
  horse.makeBasis(ahead, up, flank);
  turned.setFromRotationMatrix(horse);
  horse.scale(size.setScalar(s)).setPosition(here);

  // The bird: from its wire out over the horse, down on its withers with its
  // wings held up, and home again.
  const ease =
    age < land ? clamp((age - down[0]) / (down[1] - down[0])) : clamp((home[1] - age) / (home[1] - home[0]));
  const fall = smooth(0.35, 1, ease),
    over = smooth(0, 0.6, ease);
  const one = smooth(...join, age) * (1 - smooth(...part, age));
  from.set(birds.radius * Math.cos(seat), birds.floor, birds.radius * Math.sin(seat));
  to.set(0.1, 0.66, 0).applyMatrix4(horse);
  from.x = mix(from.x, to.x, over);
  from.z = mix(from.z, to.z, over);
  from.y = mix(from.y + 0.16 * Math.sin(Math.PI * over), to.y, fall);
  spin.setFromRotationMatrix(facing(seat, hand, stand)).slerp(turned, fall);
  const body = birds.scale * (1 + 0.5 * fall) * (1 - 0.97 * one);
  nest.compose(from, spin, size.setScalar(body));
  // Its wings are the wings of the horse, and only grow.
  const span = mix(birds.scale * 1.12 * (1 + 0.5 * fall), s * 1.26, one);
  to.set(0.09, 0.03 - 0.045 * Math.cos(TAU * (phase - 0.03)), 0).multiplyScalar(birds.scale);
  to.multiplyScalar(1 - one)
    .applyQuaternion(spin)
    .add(from);
  pinion.compose(to, spin, size.setScalar(span));

  const away = age > 0 && age < home[1] ? 1 : 0;
  const lit = smooth(join[0] + 0.2, join[1] + 0.5, age) * (1 - smooth(part[0] + 0.4, part[1] + 1.2, age));
  const eager = 0.5 * smooth(0.1, 0.9, age) * (1 - smooth(home[0] + 0.6, home[1], age));
  u.seats.value[k].set(seat, away, away);
  const held =
    smooth(0.4, 1, ease) * (1 - smooth(leap - 0.1, leap + 0.9, age) * (1 - smooth(land - 1.4, land, age)));
  u.gait.value[k].set(phase, Math.max(lit, eager * away), away, held);
  u.torches.value[k].set(here.x, here.y + 0.6 * s, here.z, Math.max(lit, 0.3 * eager));
  for (let i = 0; i < wakes; i++) {
    const past = t - 0.09 * i;
    const o = past > 0 ? course(past, seat, hand, to) : 0;
    u.wake.value[k * wakes + i].set(to.x, to.y + 0.5 * mix(horses.scale, 1.5, o), to.z, o);
  }
  // Sparks where they become one.
  u.spray.value[k].set(here.x, here.y + 0.66 * s, here.z, clamp((age - join[0] - 0.25) / 2));
  return lit;
}
function rest(u, k) {
  u.seats.value[k].set(-99, 0, 0);
  u.gait.value[k].set(0, 0, 0, 0);
  u.torches.value[k].set(0, 0, 0, 0);
  u.spray.value[k].set(0, 0, 0, 0);
  for (let i = 0; i < wakes; i++) u.wake.value[k * wakes + i].set(0, 0, 0, 0);
  return 0;
}

// Gold dust: some of it flies out where the two become one, and the rest
// stays behind the one that flies.
function sparks(w) {
  const n = 1500;
  scatter(
    w,
    n,
    /* glsl */ `
    int k=idx%${pairs};
    float r1=fract(id*.7548+.1),r2=fract(id*.5698+.3),r3=fract(id*.3181+.7);
    if(idx<${n / 3}){
      vec4 s=spray[k];
      vec3 d=normalize(vec3(r1,r2,r3)-.5+.001);
      float e=s.w;
      p=s.xyz+d*(.15+1.25*(1.-exp(-3.*e))*(.4+.6*fract(id*.618)))-vec3(0.,.5*e*e,0.);
      alpha=smoothstep(0.,.04,e)*(1.-smoothstep(.3,1.,e+.3*r1));
      size=.012+.012*r2;
    }else{
      float q=fract(r1+.31*clock)*${wakes - 1}.;
      int i=int(q);
      vec4 a=wake[k*${wakes}+i],b=wake[k*${wakes}+i+1];
      float old=q/${wakes - 1}.;
      p=mix(a.xyz,b.xyz,q-float(i))+(vec3(r2,r3,fract(id*.618))-.5)*(.35+.7*old)*1.3-vec3(0.,.5*old*old,0.);
      p+=.05*sin(clock*2.+id+vec3(0.,2.,4.));
      alpha=min(a.w,b.w)*smoothstep(.02,.12,old)*pow(1.-old,1.5)*1.3;
      size=(.01+.016*r3*r3)*(.7+.5*sin(clock*7.+id*2.));
    }
    paint=mix(vec3(1.,.68,.3),vec3(1.,.94,.8),r3)*1.5;
  `,
    {
      points: true,
      order: 8,
      code: `uniform vec4 wake[${pairs * wakes}],spray[${pairs}];`,
    },
  );
}

// Motes in the lamplight. The drum carries those near it along.
function motes(w) {
  scatter(
    w,
    420,
    /* glsl */ `
    float age=fract(id*.618+.017*swift);
    float r=1.2+4.6*fract(id*.7548)+.5*A.x;
    float a=tau*fract(id*.5698)+.3*B.x+hand*(.05*swift+.5*travel/(r*r));
    p=vec3(r*cos(a),.2+4.6*age+.3*C.y,r*sin(a));
    size=.008+.01*sq(.5+.5*D.x);
    paint=lampTint()*(.5+.5*glintHit.z);
    alpha=falloff(age)*.5*exp(-.16*dot(p-vec3(0.,1.2,0.),p-vec3(0.,1.2,0.)))*(.5+.5*sin(id+1.7*swift));
  `,
    { points: true, order: 9, code: lanternGLSL },
  );
}
