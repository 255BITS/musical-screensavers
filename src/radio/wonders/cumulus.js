import * as T from 'three';
import { mix, smooth, TAU } from '../../random.js';
import { uniform } from '../../world.js';
import { gradual } from '../../gradual.js';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { Flock, herd } from './cumulus-flock.js';
import { vapor } from './cumulus-vapor.js';
import { hill, slope } from './cumulus-hill.js';
import { eyeAt, head } from './cumulus-head.js';
import { solids } from './cumulus-solids.js';
import { landscape } from './cumulus-land.js';
import { meadow } from './cumulus-meadow.js';
import { daylight } from './cumulus-day.js';
import { tale } from './cumulus-tale.js';

// Lying in the grass below a hill with sheep on it. The sheep are clouds.
const wool = [0.94, 0.92, 0.88],
  soot = [0.03, 0.026, 0.032];

export const cumulus = gradual(function* (models, seed) {
  const w = studio(models, seed, 'cumulus', { bloom: 0.07, exposure: 0.92 });
  const u = w.uniforms,
    { rng, design } = w;
  w.palette([0x2f7bff, 0xff4a3d, 0xffc22e], [0x4a5cff, 0xff7a1c, 0x14c7b4], [0x1f9bff, 0xf03a7a, 0xffd94a]);
  // The side of the sun. The hill climbs to the other one.
  const hand = design[3] + 0.4 * (rng() - 0.5) > 0 ? 1 : -1;
  const omen = omens(w, { rest: 58, first: 30, rise: 4.6, hold: 14, fall: 3.4 });
  const vec = () => uniform(new T.Vector4());
  Object.assign(u, {
    frame: vec(),
    aspect: uniform(16 / 9),
    pixel: uniform(new T.Vector2(1 / 1280, 1 / 720)),
    sun: vec(),
    disc: vec(),
    moon: vec(),
    flash: vec(),
    toSun: uniform(new T.Vector3(0, 0, -1)),
    silver: uniform(1),
    thump: uniform(new T.Vector4(0, 0, 9, 0)),
    haze: uniform(0.4),
    night: uniform(0),
    eyes: uniform([new T.Vector4(), new T.Vector4()]),
  });
  const day = daylight(),
    tints = day(0);
  for (const [name, key] of Object.entries({
    zenithTint: 'zenith',
    middleTint: 'middle',
    lowTint: 'low',
    hazeTint: 'low',
    sunTint: 'sun',
    skyTint: 'sky',
    groundTint: 'ground',
    landTint: 'land',
  }))
    u[name] = uniform(tints[key]);

  const flock = new Flock(w, null);
  yield;
  landscape(w);
  hill(w, hand);
  yield;
  meadow(w);
  const heap = vapor(w, flock.seat, flock.trait, flock.lay);
  yield;
  // It reads the texture that the vapor has made.
  const bust = yield* head(w);
  heap.add(bust);
  yield;
  const parts = solids(w, herd, 8 * herd);
  yield;
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const story = tale(w, { flock, ground: slope(hand, u.salt.value), hand, still, omen });

  // Faces and legs go in where the wool has them.
  const base = new T.Matrix4(),
    m = new T.Matrix4(),
    tint = new T.Color(),
    p = new T.Vector3();
  const put = (b, x, y, z) => p.set(x, y, z).applyMatrix4(base).toArray();
  const legs = (b, t) => {
    const show = 1 - smooth(0.34, 0.72, b.k),
      n = 8 * b.i;
    for (let i = 0; i < 4; i++) {
      if (show <= 0.01) {
        parts.hide(parts.legs, n + 2 * i);
        parts.hide(parts.legs, n + 2 * i + 1);
        continue;
      }
      const fore = i < 2 ? 1 : -1,
        side = i % 2 ? 1 : -1,
        swing = b.run * Math.sin(b.steps + (i % 2 ? 2.2 : 0) + (fore > 0 ? 0 : 1.7)),
        free = smooth(0.02, 0.2, b.k + 0.3 * b.run);
      const hip = [0.23 * fore, -0.16, 0.115 * side],
        a = 0.75 * swing + 0.12 * free * fore,
        fold = free * (0.35 + 0.4 * Math.max(0, -swing)),
        l = 0.21 * show;
      const knee = [hip[0] + l * Math.sin(a), hip[1] - l * Math.cos(a), hip[2]],
        foot = [knee[0] + l * Math.sin(a - fold), knee[1] - l * 0.96 * Math.cos(a - fold), knee[2]];
      const at = put(b, ...knee);
      parts.reach(parts.legs, n + 2 * i, put(b, ...hip), at, 0.042 * b.size * show);
      parts.reach(parts.legs, n + 2 * i + 1, at, put(b, ...foot), 0.031 * b.size * show);
    }
  };
  for (let i = 0; i < 8 * herd; i++) parts.legs.setColorAt(i, tint.setRGB(...soot));
  for (let i = 0; i < 11; i++) parts.paws.setColorAt(i, tint.setRGB(...(i % 2 && i < 8 ? wool : soot)));

  const collie = () => {
    const { dog } = story;
    parts.body.visible = parts.muzzle.visible = parts.paws.visible = dog.on;
    if (!dog.on) return;
    const pace = Math.min(1, Math.abs(dog.speed) / 2.4),
      beat = 3.3 * Math.abs(dog.way),
      size = 1.25;
    const hop = 0.07 * pace * Math.abs(Math.sin(beat)) + 0.05 * dog.bark;
    const y = slope(hand, u.salt.value)(dog.x, dog.z) + (0.4 - 0.03 * dog.sit + hop) * size;
    base
      .makeTranslation(dog.x, y, dog.z)
      .multiply(m.makeRotationY(dog.dir > 0 ? -0.25 : Math.PI + 0.25))
      .multiply(m.makeRotationZ(0.13 * pace * Math.sin(beat + 0.8) + 0.16 * dog.sit + 0.1 * dog.bark))
      .multiply(m.makeScale(size, size, size));
    parts.body.setMatrixAt(0, base);
    const legsOf = [
      [0.17, -0.05, 0.055, 0],
      [0.17, -0.05, -0.055, 0.5],
      [-0.23, -0.03, 0.055, 2.5],
      [-0.23, -0.03, -0.055, 3],
    ];
    legsOf.forEach(([x, up, z, lag], i) => {
      const a = 1.05 * pace * Math.sin(beat + lag),
        fold = pace * (0.5 + 0.7 * Math.max(0, Math.cos(beat + lag))) * (i < 2 ? -1 : 1);
      const knee = [x + 0.17 * Math.sin(a), up - 0.17 * Math.cos(a), z];
      const foot = [knee[0] + 0.18 * Math.sin(a - fold), knee[1] - 0.18 * Math.cos(a - fold), z];
      const at = put(null, ...knee);
      parts.reach(parts.paws, 2 * i, put(null, x, up, z), at, 0.044 * size);
      parts.reach(parts.paws, 2 * i + 1, at, put(null, ...foot), 0.027 * size);
    });
    const wag = 0.07 * Math.sin(9 * w.time) * dog.sit;
    const middle = put(null, -0.45, 0.02 + 0.05 * pace, wag),
      end = put(null, -0.62, 0.09 + 0.06 * pace, 1.8 * wag);
    parts.reach(parts.paws, 8, put(null, -0.29, 0.04, 0), middle, 0.036 * size);
    parts.reach(parts.paws, 9, middle, end, 0.044 * size);
    parts.hide(parts.paws, 10);
    base
      .multiply(m.makeTranslation(0.36, 0.2 + 0.02 * dog.bark, 0))
      .multiply(m.makeRotationY(-0.35 * dog.sit * dog.dir))
      .multiply(m.makeRotationZ(0.12 + 0.45 * dog.sit + 0.3 * dog.bark));
    parts.muzzle.setMatrixAt(0, base);
    for (const mesh of [parts.body, parts.muzzle, parts.paws]) mesh.instanceMatrix.needsUpdate = true;
  };

  const from = 30 + 16 * rng(),
    eye = new T.Vector3(),
    front = new T.Vector3();
  const { prepass } = w;
  w.prepass = (renderer, width, height) => {
    u.pixel.value.set(1 / width, 1 / height);
    prepass(renderer, width, height);
  };
  w.updates.push((t, fraction) => {
    const { aspect } = w.camera;
    u.aspect.value = aspect;
    u.frame.value.set(Math.max(aspect, 1.42), Math.max(1, 1.42 / aspect), 0, 0);
    const { eye: place, aim, half } = story.view(fraction);
    // A tall picture gets more sky: there is nothing below the grass we lie in.
    if (aspect < 1.42) {
      const low = Math.atan((half * 1.42) / aspect / 4) - Math.atan((1.02 + place[1]) / 4);
      aim[1] = Math.max(aim[1], place[1] + 4 * Math.tan(low));
    }
    w.view(place, aim, (720 / TAU) * Math.atan(half / 4), 1.42);
    w.focus = 4;

    // The light: always from behind the flock.
    const now = day(t + from);
    const { rise, night, silver } = now;
    const x = hand * (0.7 + 0.2 * (0.8 - rise)),
      high = -0.02 + 0.86 * rise,
      dark = smooth(0.55, 0.98, night);
    u.disc.value.set(x, high, 0.062 + 0.03 * smooth(0.5, -0.2, rise), 1 - dark);
    u.moon.value.set(-hand * 0.5, mix(-0.75, 0.56, dark), 0.09, smooth(0.2, 0.6, night));
    u.sun.value.set(mix(x, -hand * 0.5, dark), mix(high, 0.56, dark), 0, silver);
    u.toSun.value.set(u.sun.value.x, Math.max(-0.4, u.sun.value.y), -4).normalize();
    u.silver.value = silver;
    u.night.value = night;

    for (const b of flock.beasts) {
      const { at, size } = b,
        up = Math.max(0, at[1] - 0.55 * size - slopeAt(at[0], at[2]));
      u.shadows.value[b.i].set(
        at[0] - 0.12 * u.sun.value.x * up,
        at[2] + 0.18 + 0.3 * Math.min(up, 3),
        0.52 * size * (1 + 0.12 * up),
        0.85 * Math.exp(-0.55 * up) + 0.12,
      );
      base
        .makeTranslation(...at)
        .multiply(m.makeRotationY(b.turned))
        .multiply(m.makeScale(size, size, size));
      legs(b, t);
      const { at: held, pitch, turn, size: grown } = b.face;
      if (grown <= 0.02) parts.hide(parts.heads, b.i);
      else {
        base
          .multiply(m.makeTranslation(...held))
          .multiply(m.makeRotationY(turn))
          .multiply(m.makeRotationZ(pitch))
          .multiply(m.makeScale(1.12 * grown, 1.12 * grown, 1.12 * grown));
        parts.heads.setMatrixAt(b.i, base);
      }
    }
    parts.heads.instanceMatrix.needsUpdate = parts.legs.instanceMatrix.needsUpdate = true;
    collie();

    // What the shader of the clouds has to know on the picture.
    const { camera } = w,
      zoom = camera.projectionMatrix.elements[5];
    const seen = (v) => {
      eye.fromArray(v).applyMatrix4(camera.matrixWorldInverse);
      const d = Math.max(0.1, -eye.z);
      return [(eye.x * zoom) / d, (eye.y * zoom) / d, zoom / d];
    };
    const bolt = story.flash,
      [bx, by] = seen(bolt);
    u.flash.value.set(bx, by, 0, bolt[3]);
    const { giant } = flock,
      wink = Math.abs(((0.21 * t) % 1) - 0.5) < 0.016 ? 0.08 : 1 - 0.3 * giant.low;
    bust.wear(flock, t, wink);
    [-1, 1].forEach((side, i) => {
      const [x, y, z] = eyeAt,
        socket = flock.crown(x, y, z * side),
        inner = flock.crown(x - 0.03, y, 0);
      socket[2] += 0.32 * giant.size;
      inner[2] += 0.32 * giant.size;
      const facing = front.fromArray(socket).sub(eye.fromArray(inner)).normalize().z,
        clear = smooth(0.75, 1, giant.made) * smooth(0.05, 0.35, facing);
      if (clear <= 0) return u.eyes.value[i].set(9, 9, 0, 1);
      const [ex, ey, near] = seen(socket);
      u.eyes.value[i].set(ex, ey, 0.029 * giant.size * near * clear, wink);
    });
  });
  const slopeAt = slope(hand, u.salt.value);
  // The sun, or later the moon.
  w.hero = () => {
    const { x, y, z } = u.night.value > 0.8 ? u.moon.value : u.disc.value;
    return { at: [x, y, 0], radius: z, turn: 0 };
  };
  return w;
});
