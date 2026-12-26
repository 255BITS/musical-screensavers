import { gradual } from '../gradual.js';
import * as T from 'three';
import { clamp, smooth } from '../random.js';
import { studio } from './stage.js';
import { omens } from './dream.js';
import { school } from './encounters.js';
import { Tale, land, misc } from './pond-tale.js';
import { water, stones, lilies, petals, spray } from './pond-water.js';
import { skeleton, koiAndDragon, regalia, small } from './pond-skin.js';
import { carveHead } from './pond-head.js';
import { bed } from './pond-words.js';

// Two koi, one white and one black. See pond-tale.js for what becomes of them.
export const koi = gradual(function* (models, seed) {
  const w = studio(models, seed, 'koi', { bloom: 0.1, exposure: 0.98, fog: 0x020b10 });
  const u = w.uniforms;
  w.palette([0x07665a, 0x75d877, 0xff935b], [0x006072, 0x5ad8ab, 0xf85192], [0x136456, 0xd7cb5c, 0xffb4a7]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const tale = new Tale(w.rng, w.design, school(w.design), still);
  // Now and then both of them clear the falls.
  const omen = omens(w, {
    rest: 75, first: 48, rise: 1, hold: 38, fall: 1,
    ready: () => w.musicActivity > 0.5,
  });
  u.mark = { value: new T.Vector4() };
  u.scene = { value: new T.Vector4() };
  u.glass = { value: 0 };
  u.moon = { value: 0 };
  let gathered = 0,
    due = false;
  u.ember = { value: new T.Vector4() };
  u.thin = { value: new T.Vector2() };
  u.drops = { value: tale.drops.map(() => new T.Vector4()) };
  u.crash = { value: tale.splash.map(() => new T.Vector4()) };
  const spine = skeleton(w);
  yield;
  carveHead(w);
  const writing = bed(w, tale, models);
  water(w);
  yield;
  stones(w);
  yield;
  lilies(w);
  yield;
  petals(w);
  yield;
  koiAndDragon(w);
  regalia(w);
  yield;
  const minnows = small(w);
  yield;
  spray(w);

  const swarm = new Float32Array(minnows.length * 4);
  let called = 0;
  w.simulations.push((dt, air) => {
    const { x, y, z } = omen.value;
    const rare = x > 0 && y >= 0 && z !== called;
    tale.step(dt, { air, activity: w.musicActivity, pose: w.movement.action.pose, rare, foresight: w.foresight });
    if (tale.rare) called = z;
    // The water takes a while to put the moon together out of its splinters.
    const light = Math.max(smooth(0.62, 0.93, tale.hour), tale.leap.weightNow());
    due = light > (due ? 0.2 : 0.4);
    const before = gathered;
    gathered = clamp(gathered + (due ? dt : -dt) / 2.6);
    // It comes to rest with one soft ring.
    if (gathered === 1 && before < 1) tale.ripple(0, tale.camera.y > 12 ? 24 : 0, 1.1);
  });
  w.updates.push((_, fraction) => {
    const at = tale.read(fraction, spine.data, swarm);
    spine.map.needsUpdate = true;
    minnows.forEach((v, i) => v.fromArray(swarm, 4 * i));
    tale.drops.forEach((d, i) => u.drops.value[i].fromArray(d));
    tale.splash.forEach((d, i) => u.crash.value[i].fromArray(d));
    const sign = at(misc.sign);
    u.mark.value.set(at(misc.wheel), sign, tale.hand, tale.clock);
    // Dusk falls and the moon comes out in the middle of the ring.
    const ringed = at(misc.ringed),
      hour = at(misc.hour);
    u.scene.value.set(hour + (0.8 - hour) * 0.75 * ringed, Math.max(at(misc.moon), ringed), tale.level, sign);
    u.glass.value = at(misc.glass);
    u.moon.value = gathered;
    // The greatest leap lights them, from the nose to the tail. It makes no dragons:
    // that is for whoever clears the falls.
    const { leap } = tale;
    u.ember.value.set(leap.age + (fraction - 1) / 30, leap.way[2] ? leap.power : 0, 1.6 * leap.jumps, 0);
    u.thin.value.fromArray(tale.thin);
    u.girths.value.set(at(misc.fish), at(misc.fish + 1), at(misc.grow), at(misc.grow + 1));
    const x = at(misc.x),
      y = at(misc.y),
      z = at(misc.z),
      high = at(misc.high),
      tilt = at(misc.tilt);
    w.view([x, y - high * Math.sin(tilt), z + high * Math.cos(tilt)], [x, y, z], 42, 1.62);
    writing(minnows);
  });
  w.hero = () =>
    tale.sign > 0.5 && tale.act === 'wheel'
      ? { at: [0, 0, 0], radius: land.half, turn: tale.wheel }
      : tale.act === 'fly' && tale.age > 3
        ? { at: [0, land.step, land.rise], radius: 1 }
        : null;
  return w;
});
