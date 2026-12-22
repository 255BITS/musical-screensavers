import * as T from 'three';
import { mix, smooth } from '../random.js';
import { studio } from './stage.js';
import { omens } from './dream.js';
import { roost } from './encounters.js';
import { flock } from './starling-flock.js';
import { lake } from './starling-lake.js';
import { DEEP, LENGTH, Tale } from './starling-tale.js';

// Starlings over a lake at sundown. See starling-tale.js for what they do.
export function murmuration(models, seed) {
  const w = studio(models, seed, 'murmuration', { bloom: 0.11 });
  const cove = roost(w.design);
  const side = Math.sign(cove.sun),
    offset = 3.4 + 12 * Math.abs(cove.sun);
  if (cove.light === 2) w.palette([0x1f2a66, 0xb3578f, 0xffa56b], [0x26235f, 0xc4566f, 0xffb35e]);
  else if (cove.light === 1) w.palette([0x1a4282, 0xe58f9f, 0xffd27a], [0x236979, 0xd686b8, 0xffdc8a]);
  else
    w.palette([0x423372, 0xe66958, 0xffc060], [0x254576, 0xb6538f, 0xffb468], [0x2b2f6b, 0xff7257, 0xffc98a]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const tale = new Tale(still);
  // Once in an evening at most.
  let opened = -1;
  const omen = omens(w, {
    rest: 70,
    first: 40,
    rise: 3,
    hold: 9,
    fall: 2.6,
    ready: () => tale.t < 2 && opened !== tale.turns,
  });
  const four = (...v) => ({ value: new T.Vector4(...v) });
  const u = Object.assign(w.uniforms, {
    cove: four(cove.light, cove.flock, side, 0),
    migration: { value: new T.Vector2(cove.speed, 0) },
    forms: four(),
    whale_: four(),
    moth_: four(),
    bird_: four(),
    eye_: four(1, 0, 0, 0),
    // Where the sun is and how large, how light it is, whether the sun is out, dawn.
    sunAt: four(side * offset, 9.8, -41, 2.35),
    day_: four(1, 1, 0, 0),
    core_: four(),
    lamp_: four(-side * 8.6, 7.3, -21, 0),
    spout_: four(),
    splash_: four(),
    rising_: four(),
  });
  lake(w, cove, flock(w));

  w.simulations.push((dt, air) => {
    if (omen.value.x > 0) opened = tale.turns;
    tale.step(dt, air.justBeat, omen.value.x > 0);
  });
  w.updates.push((_, fraction) => {
    const v = w.movement.pose,
      t = w.time;
    const lamp = u.lamp_.value,
      sun = u.sunAt.value;
    const eyeOf = tale.read(fraction, 0, 0).near;
    // In the dark we row across to the lighthouse.
    const eye = [
      mix(1.5 * Math.sin(t * 0.13) + 0.7 * v[4], 0.5 * lamp.x, eyeOf),
      2.35 + 0.3 * v[5],
      mix(6.2 + 0.6 * v[6], 0.8, eyeOf),
    ];
    w.view(
      eye,
      [mix(0.5 * v[4], 0.93 * lamp.x, eyeOf), mix(7.6 + 0.3 * v[5], 7.4, eyeOf), mix(-36, lamp.z, eyeOf)],
      36,
      1.47,
    );
    // The whale swims nearer to us than the sun is. Put its mouth on the line of sight.
    const high = 9.8,
      k = (eye[2] + 35) / (eye[2] - sun.z);
    const goal = side * (eye[0] + (side * offset - eye[0]) * k),
      level = eye[1] + (high - eye[1]) * k + 0.4;
    const s = tale.read(fraction, goal, level);
    u.forms.value.set(s.whale, s.moth, s.bird, omen.value.x);
    u.migration.value.y = s.low;
    u.whale_.value.set(s.head, level + 0.35 * Math.sin(0.9 * s.t) * (1 - s.lit), s.gape, goal + 3);
    sun.y = s.t > 20 ? mix(-3.4, high, s.rise) : high;
    u.day_.value.set(s.day, s.sun, s.dawn, 0);
    u.core_.value.set(side * s.belly[0], s.belly[1], -35, s.lit);
    // It blows once it has eaten, on the beat.
    const snout = s.head - 0.2 * LENGTH;
    u.spout_.value.set(
      side * snout,
      level + 3.6,
      -34,
      smooth(10.9, 11.3, s.t) * (1 - smooth(12.6, 13.6, s.t)) * (snout < goal + 3 ? 1 : 0),
    );
    u.splash_.value.set(side * (goal + 3 + DEEP), 0, -35, Math.max(0, s.splash));
    u.rising_.value.set(side * offset, 0, -38, Math.max(0, s.out));
    lamp.w = 0.62 * t + cove.season;
    // Round and round the lamp, now before it and now behind.
    const a = 0.8 * s.circling;
    u.moth_.value.set(
      lamp.x + 3.1 * Math.cos(a),
      lamp.y + 0.5 + 0.8 * Math.sin(1.7 * a),
      lamp.z + 1.4 + 2.6 * Math.sin(a),
      5.2 * s.circling,
    );
    const lift = smooth(47, 52, s.t);
    u.bird_.value.set(
      side * (offset * 0.93 - 2.5 - 9 * lift),
      sun.y * 0.95 + 4.9 + 5 * lift,
      -37 - 34 * lift,
      2.1 * (s.t - 36),
    );
    // It looks about, and blinks.
    const o = omen.value.y,
      blink = (at) => Math.exp(-(((o - at) / 0.17) ** 2));
    u.eye_.value.set(
      Math.max(0.04, smooth(2.2, 3.6, o) - blink(5.4) - blink(9.1) - smooth(12, 13, o)),
      Math.sin(1.15 * o) * smooth(3.5, 5, o),
      0.5 * Math.sin(0.8 * o + 1),
      0,
    );
  });
  w.hero = () => {
    const sun = u.sunAt.value;
    if (u.day_.value.y < 0.9 || sun.y < 9) return null;
    return { at: [sun.x, sun.y, sun.z], radius: sun.w, turn: 0 };
  };
  return w;
}
