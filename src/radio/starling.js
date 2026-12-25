import { BeatShape, wingbeats } from './fliers.js';
import * as T from 'three';
import { mix, smooth } from '../random.js';
import { studio } from './stage.js';
import { omens } from './dream.js';
import { roost } from './encounters.js';
import { flock } from './starling-flock.js';
import { lake } from './starling-lake.js';
import { DEEP, HIGH, LENGTH, Tale } from './starling-tale.js';
import { starlingWords } from './starling-words.js';
import { rouse } from './starling-rest.js';
import { starlingTouch } from './starling-touch.js';

const { sin, cos, abs, sign, max } = Math;

// Starlings over a lake at sundown. See starling-tale.js for what they do.
export function murmuration(models, seed) {
  const w = studio(models, seed, 'murmuration', { bloom: 0.11 });
  const cove = roost(w.design);
  const side = sign(cove.sun),
    offset = 3.4 + 12 * abs(cove.sun);
  // Blood, bruise or rust.
  if (cove.light === 2) w.palette([0x100b24, 0x7a1f4a, 0xff5a2a], [0x140a20, 0x8c1c34, 0xff7030]);
  else if (cove.light === 1) w.palette([0x0d1026, 0x5c2a62, 0xf08a3c], [0x0c1420, 0x6a3048, 0xe8a048]);
  else w.palette([0x140814, 0x8a1a1c, 0xff6a24], [0x120a1c, 0x7c1c30, 0xff7a30], [0x0e0c18, 0x8a2c18, 0xff8a30]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const tale = new Tale(still);
  // Its first round is a full visit. Every third visit opens with the set piece.
  const omen = omens(w, {
    rest: 70,
    first: seed % 3 ? 60 : -24,
    rise: 3,
    hold: 14,
    fall: 3,
    ready: () => tale.whale < 0 && tale.t < 1.6 && !w.inscription?.live,
  });
  const four = (...v) => ({ value: new T.Vector4(...v) });
  const home = [-side * 8.6, -21];
  const u = Object.assign(w.uniforms, {
    cove: four(cove.light, cove.flock, side, 0),
    migration: { value: new T.Vector2(cove.speed, 0) },
    forms: four(),
    whale_: four(),
    // Middle of the wings, and their beat.
    wing_: four(),
    stroke_: { value: new T.Vector2() },
    // The hand under the sun: where, how far shut, how high, round how large a ball.
    hand_: four(side * offset, 0.6, 0, 3),
    // The light under way: how far, how much, from where, and whether the lamp has it.
    ember_: four(0, 0, side * offset, 0),
    dip_: { value: 0 },
    glow_: { value: 0 },
    // How far open, where it looks, how much the sun is an iris.
    eye_: four(1, 0, 0, 0),
    // Where the sun is and how large, how light it is, whether the sun is out, dawn.
    sunAt: four(side * offset, HIGH, -41, 2.35),
    moon_: four(),
    day_: four(1, 1, 0, 0),
    core_: four(),
    // Where the tower belongs, how far it is from there, and the lamp in it.
    base_: four(home[0], 0, home[1], 0),
    fly_: four(),
    lamp_: four(home[0], 7.3, home[1], 0),
    spout_: four(),
    splash_: four(),
    rising_: four(),
  });
  // Before the lake and the flock, which read what it keeps.
  const touched = starlingTouch(w, models, seed);
  // Not if the whale or the great wings are due before it has been read.
  starlingWords(w, () => tale.whale < 0 && (tale.t < 16 || tale.t > 45));
  lake(w, cove, flock(w));
  const shape = new BeatShape(wingbeats(w), 'dove', seed);

  // While a title hangs the evening goes slowly, so that nothing takes its birds.
  w.simulations.push((dt, air, t) => {
    tale.step(w.inscription.live ? 0.35 * dt : dt, air.justBeat, omen.value.x > 0);
    touched.step(t, tale);
  });
  const top = new T.Vector2();
  w.updates.push((_, fraction) => {
    const v = w.movement.pose,
      t = w.time;
    const lamp = u.lamp_.value,
      sun = u.sunAt.value,
      fly = u.fly_.value;
    const around = still ? 0.3 : 1;
    const first = tale.read(fraction, 0, 0);
    // One beat of a recorded dove, much slowed: its stroke for the wings,
    // and its rise and fall for all that hangs from them.
    const beats = wingbeat(t, first) / (2 * Math.PI);
    u.stroke_.value.set(shape.stroke(beats), shape.stroke(beats - 0.11));
    // In the dark we row across to the abbey, and look after the tower. The rock
    // that it leaves stays in the picture.
    fly.set(
      -side * 7.4 * (1 - cos(first.round)),
      7.2 * first.lift + 0.45 * shape.rise(beats) * first.lift + 0.05 * first.strain * sin(23 * t),
      -5 * sin(first.round),
      side * 0.2 * sin(first.round) * first.lift + 0.016 * first.strain * sin(29 * t),
    );
    const { near, down, aside } = first;
    const eye = [
      mix(1.5 * around * sin(t * 0.13) + 0.7 * v[4] + side * (1.6 * down + 5 * aside), 0.42 * home[0], near),
      mix(2.35 + 0.3 * v[5], 2.2, max(near, down)),
      mix(6.2 + 0.6 * v[6], 5.5, near),
    ];
    w.view(
      eye,
      [
        mix(0.5 * v[4] + side * (3.2 * down + 1.5 * aside), 0.8 * home[0] + 0.62 * fly.x, near),
        mix(mix(7.6 + 0.3 * v[5], 2.7, down) - 0.7 * first.hand, 6.6 + 0.56 * fly.y, near),
        mix(-36, home[1], near),
      ],
      36 - 3 * down + 1.5 * first.hand + 2 * near + 7 * first.lift,
      1.47,
    );
    // The whale swims nearer to us than the sun is. Put its mouth on the line of sight.
    const k = (eye[2] + 35) / (eye[2] - sun.z);
    const goal = side * (eye[0] + (side * offset - eye[0]) * k),
      level = eye[1] + (HIGH - eye[1]) * k + 0.4;
    const s = tale.read(fraction, goal, level);
    u.forms.value.set(s.whale, s.wings, s.hand, s.eye);
    u.migration.value.y = s.low;
    u.whale_.value.set(s.head, level + 0.35 * sin(0.9 * s.t) * (1 - s.lit), s.gape, goal + 3);
    sun.x = side * offset;
    sun.y = s.height;
    // Low over the water it looks larger, as it does.
    sun.w = 2.35 + 1.05 * smooth(8, 0.5, s.height);
    // The hand flies nearer to us than the sun is, and must close round it.
    const nearer = (eye[2] + 36) / (eye[2] - sun.z),
      palm = eye[0] + (side * offset - eye[0]) * nearer;
    const give = touched.grip(s, sun, palm);
    u.hand_.value.set(palm, s.grip, eye[1] + (s.held + give - eye[1]) * nearer, 3 * nearer);
    touched.whale(s, level + 0.35 * sin(0.9 * (s.t ?? 0)), goal, side);
    u.day_.value.set(s.day, s.sun, s.dawn, s.calm);
    u.core_.value.set(side * s.belly[0], s.belly[1], -35, s.lit);
    // It blows once it has eaten, on the beat.
    const snout = s.head - 0.2 * LENGTH;
    u.spout_.value.set(side * snout, level + 3.6, -34, s.spout * (1 - smooth(goal, goal + 3, snout)));
    u.splash_.value.set(side * (s.coming ? goal - 6 - DEEP : goal + 3 + DEEP), 0, -35, max(0, s.splash));
    u.rising_.value.set(side * offset, 0, -38, max(0, s.out));
    // The lamp is where the tower is, also when that leans.
    top.set(-sin(fly.w), cos(fly.w)).multiplyScalar(6.4);
    lamp.set(home[0] + fly.x + top.x, 0.9 + fly.y + top.y, home[1] + fly.z, 0.3 * t + cove.season);
    top.multiplyScalar(0.62);
    // On its way between the two the light is the core of a comet.
    u.ember_.value.set(s.ember, s.carry, side * offset, s.lamp);
    u.dip_.value = 0.32 * s.lift;
    if (s.carry) {
      const k = s.ember;
      u.core_.value.set(
        mix(side * offset, lamp.x, k),
        mix(-1.4, lamp.y, k) + 20.8 * k * (1 - k),
        mix(-38, lamp.z, k),
        0.85 * abs(s.carry),
      );
    }
    u.wing_.value.set(home[0] + fly.x + top.x, 1.3 + fly.y + top.y, home[1] + fly.z, 0);
    u.wing_.value.w = 2 * Math.PI * beats;
    u.glow_.value = s.wings;
    // It is full: it comes up across from where the sun went, when that has gone.
    u.moon_.value.set(-side * 46, mix(-9, 29, s.moon), -76, 7.6);
    const about = 0.5 * sin(0.7 * t);
    u.eye_.value.set(max(0.03, s.open), side * (s.look + 0.1 * about), 0, s.eye * smooth(6, 0.6, s.height));
    rouse(w);
  });
  // Slow while it is only a thought, hard when it pulls, wide in the air.
  let stroke = 0,
    then = 0;
  function wingbeat(t, s) {
    const dt = Math.min(0.1, max(0, t - then));
    then = t;
    stroke += dt * (1.1 + 2.6 * s.strain + 1.7 * s.lift);
    return stroke;
  }
  w.hero = () => {
    const sun = u.sunAt.value;
    if (u.day_.value.y < 0.9 || sun.y < 9) return null;
    return { at: [sun.x, sun.y, sun.z], radius: sun.w, turn: 0 };
  };
  return w;
}
