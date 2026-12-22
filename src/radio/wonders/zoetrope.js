import * as T from 'three';
import { studio, scatter } from '../stage.js';
import { omens } from '../dream.js';
import { uniform } from '../../world.js';
import { TAU, clamp, mix, smooth } from '../../random.js';
import { Drive } from './drive.js';
import { birds, horses, places } from './carving.js';
import { lanternGLSL, room } from './lantern.js';
import { cast } from './figures.js';
import { gradual } from '../../gradual.js';

// A zoetrope with a lamp in the middle. Thirteen porcelain horses stand on
// it, and thirteen birds above them, and none of them ever moves. The drum
// turns until they are a ring of milk; then the lamp begins to flash, once for
// each place it has turned, and out of the blur they gallop and fly, with
// shadows as high as the room. And once one of them really leaves.
export const zoetrope = gradual(function* (models, seed) {
  const w = studio(models, seed, 'zoetrope', { bloom: 0.1, exposure: 0.98 });
  const u = w.uniforms;
  w.palette(
    [0x123f78, 0xff9a4a, 0x1fb5b0],
    [0x43206f, 0xff7f5e, 0xffb23c],
    [0x0b5350, 0xffb252, 0xf0526a],
    [0x20338c, 0xff8a58, 0x4fb0f4],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const v = w.design;
  const hand = v[8] + 0.4 * v[6] < 0 ? -1 : 1;
  const drive = new Drive(w.rng, v, still);
  const omen = omens(w, { rest: 40, first: 16, rise: 1, hold: flight - 2, fall: 1, ready: () => drive.open });
  Object.assign(u, {
    // Angle of the drum, width of the blur in places, angle of the empty
    // place, and how empty it is.
    ring: uniform(new T.Vector4()),
    free: uniform(new T.Matrix4()),
    // Phase of its gallop, how far out it is, how far the wings are open.
    gait: uniform(new T.Vector4()),
    hand: uniform(hand),
  });
  room(w);
  yield;
  yield* cast(w);
  motes(w);

  const now = {};
  const leaver = { seat: 0, count: 0 };
  w.simulations.push((dt, air) => drive.step(dt, air, omen.value.x > 0));
  const pitch = TAU / places;
  w.updates.push((t, fraction) => {
    drive.read(fraction, now);
    const [there, age, count] = omen.value;
    const slid = now.slid * pitch * hand;
    if (there > 0 && leaver.count !== count) {
      leaver.count = count;
      // The one that is nearest to us goes.
      leaver.seat = Math.round((Math.PI / 2 - slid) / pitch) * pitch;
    }
    const seat = slid + leaver.seat;
    u.ring.value.set(hand * pitch * (now.angle % places), now.width, seat, there > 0 ? 1 : 0);
    let out = 0;
    if (there > 0) {
      out = path(age, seat, hand, u.free.value);
      // It keeps the step it had in the ring.
      const step = (now.phase - hand * Math.round(leaver.seat / pitch)) / places;
      u.gait.value.set(step - Math.floor(step), out, out, 1);
    } else u.gait.value.set(0, 0, 0, 0);

    const p = w.movement.pose;
    const visit = drive.visit;
    const near = shots[drive.ring];
    const sway = still ? 0 : 0.2 * Math.sin(0.13 * t + v[5]) + 0.06 * p[4];
    const side = mix(sway, near.side + 0.5 * sway, visit);
    const far = mix(10.7 + 0.3 * p[6], near.far, visit);
    w.view(
      [far * Math.sin(side), mix(2.7 + 0.25 * p[5], near.high, visit), far * Math.cos(side)],
      [near.at[0] * visit + 0.16 * out * here.x, mix(2.12, near.at[1], visit), near.at[2] * visit],
      31,
      1.5,
    );
    if (visit < 1) w.focus -= 2 * (1 - visit);
    w.aperture = 0.7 + 1.1 * visit;
  });
  w.hero = () => ({ at: [0, 1.4, 0], radius: 2.7, turn: u.ring.value.x });
  return w;
});

// Among the horses at the height of their backs, and among the birds.
const shots = [
  { far: 5.7, high: 1.25, side: 0.3, at: [0.1, 0.86, 1.9] },
  { far: 5.4, high: 2.75, side: -0.28, at: [0, 2.0, 1.2] },
];

// Twice around the room, and back to its own place in the ring.
const flight = 15.5;
const here = new T.Vector3(),
  ahead = new T.Vector3(),
  up = new T.Vector3(),
  flank = new T.Vector3();
function course(age, seat, hand, to) {
  const x = clamp(age / flight);
  const out = smooth(0.03, 0.2, x) * (1 - smooth(0.83, 0.985, x));
  // Speed grows for a tenth of the way, and falls for a tenth.
  const q = 0.13;
  const s = clamp((x - 0.03) / 0.955);
  const gone = (s < q ? (s * s) / (2 * q) : s > 1 - q ? 1 - q - (1 - s) ** 2 / (2 * q) : s - q / 2) / (1 - q);
  const a = seat + hand * 2 * TAU * gone;
  const r = mix(horses.radius, 4.35, out);
  const hop = 0.5 * Math.sin(Math.PI * smooth(0.03, 0.12, x));
  to.set(r * Math.cos(a), mix(horses.floor, 1.05 + 0.4 * Math.sin(0.9 * age), out) + hop, r * Math.sin(a));
  return out;
}
function path(age, seat, hand, matrix) {
  const out = course(age, seat, hand, here);
  course(age + 0.05, seat, hand, ahead);
  const a = Math.atan2(here.z, here.x);
  const s = mix(horses.scale, 1.42, out);
  ahead.sub(here);
  // Standing in its place it looks along the ring.
  const pace = smooth(0, 0.08, ahead.length());
  ahead.y *= 0.7;
  if (pace > 0) ahead.normalize();
  up.set(-Math.sin(a) * hand, 0, Math.cos(a) * hand).multiplyScalar(1 - pace);
  ahead.multiplyScalar(pace).add(up).normalize();
  // It leans into the curve.
  up.set(-0.2 * out * Math.cos(a), 1, -0.2 * out * Math.sin(a));
  flank.crossVectors(ahead, up).normalize();
  up.crossVectors(flank, ahead).normalize();
  matrix.makeBasis(ahead, up, flank).scale(up.setScalar(s)).setPosition(here);
  return out;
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
    { points: true, order: 9, code: `uniform float hand;${lanternGLSL}` },
  );
}
