import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { uniform } from '../world.js';
import { scatter, studio } from './stage.js';
import { omens } from './dream.js';
import { ABOVE, CLOSE, HATCH, RARE, SEEN, SPREAD, Tale, each, flock, visitor } from './calyx-tale.js';
import { Flight } from './calyx-flight.js';
import { light } from './calyx-light.js';
import { birds } from './calyx-birds.js';
import { young } from './calyx-chicks.js';
import { nest } from './calyx-nest.js';
import { beams, drops, evening, pads, water } from './calyx-water.js';

// Root, middle and lip of the flower. It never comes back in the same colors.
const dresses = [
  [0x9c0a4c, 0xff4f98, 0xffd3e4],
  [0xc8560c, 0xffb93e, 0xfff0c4],
  [0x5c1c9e, 0xb56bff, 0xf1dcff],
  [0x9a1210, 0xff5a34, 0xffcf8c],
].map((set) => set.map((hex) => new T.Color(hex)));

// A lily whose petals are asleep. See calyx-tale.js.
export const garden = gradual(function* (models, seed) {
  const w = studio(models, seed, 'garden', { bloom: 0.17, exposure: 1.02 });
  const u = w.uniforms;
  const { rng } = w;
  w.palette([0x3a2a86, 0xe0608f, 0xffd6ab], [0x173f7c, 0xe8845c, 0xffe0a0], [0x2d266b, 0x9a6af0, 0xffdce4]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const step = TAU / each;
  let side = rng() < 0.5 ? -1 : 1;
  const tale = new Tale(still, Math.floor(each * rng()));
  // The camera stands beside the petal that goes first.
  const aside = () => tale.hero * step - 0.5 * side;
  let az = aside(),
    was = az;
  let shown = -1;
  const omen = omens(w, {
    rest: 55,
    first: 20,
    rise: 0.8,
    hold: 12,
    fall: 0.8,
    // Once in a round at most.
    ready: () => tale.act === 'fly' && tale.age > 2 && shown !== tale.rounds,
  });
  const first = Math.floor(rng() * dresses.length);
  const dress = (n) => dresses[(first + n) % dresses.length];
  const moon = az + Math.PI + 0.36 * side,
    high = 0.3 + 0.03 * w.design[3];
  Object.assign(u, {
    gaps: uniform(new Float32Array(each)),
    // How bright, how far the petals lie down, how far the eggs are, the color.
    heart: uniform(new T.Vector4(1, 0, 0, 1)),
    look_: uniform(new T.Vector4()),
    moonAt: uniform(
      new T.Vector3(Math.cos(high) * Math.cos(moon), Math.sin(high), Math.cos(high) * Math.sin(moon)),
    ),
    dressA: uniform(dress(0)),
    dressB: uniform(dress(0)),
  });
  const flight = new Flight(tale, rng, w.sample, u.moonAt.value);
  // How far shut, how far flung open, the ring on the water: how far out, how bright.
  u.bud_ = uniform(new T.Vector4());
  u.rings_ = uniform(1);
  u.troupe = uniform(flight.map);
  yield;
  evening(w);
  const flat = pads(w);
  yield;
  water(w, flat);
  beams(w);
  yield;
  nest(w);
  yield;
  birds(w);
  young(w, flight.young);
  const { dispose } = w;
  w.dispose = () => {
    flight.map.dispose();
    dispose?.call(w);
  };
  // Pollen drifts up out of the light, and out through the gaps.
  scatter(
    w,
    420,
    /* glsl */ `
    float y=fract(.371*id+clock*.045+.107*B.z);
    float a=id*2.39996+.25*clock*fract(id*.31)+.37*C.x;
    float r=.3+(1.+3.6*y)*fract(id*.717)+.3*E.x;
    p=vec3(r*cos(a),-.3+3.*y+.4*A.z,r*sin(a));
    size=.012+.012*fract(id*.41)+.02*lightBand(idx);
    paint=mix(vec3(1.,.66,.2),dressB[2],.5*y);
    alpha=smoothstep(1.2,2.6,distance(p,cameraPosition))*falloff(y)*(.5+.5*D.x+.5*lightBand(idx))*(.35+.65*heart.y);
  `,
    { code: light },
  );

  tale.next = () => {
    // Next time a petal on the other side goes first.
    side = -side;
    tale.hero = ((Math.round((az + 0.5 * side) / step) % each) + each) % each;
    const goal = aside();
    aim = az + Math.atan2(Math.sin(goal - az), Math.cos(goal - az));
  };
  let aim = az,
    next = 0,
    dressed = 0;
  const falls = u.drops_.value;
  const ages = falls.map(() => -1),
    earlier = [...ages];
  w.simulations.push((dt, air) => {
    const rare = omen.value.x > 0;
    if (rare) shown = tale.rounds;
    tale.step(dt, air.justBeat, rare, flight.there);
    if (tale.dress !== dressed) {
      dressed = tale.dress;
      u.dressA.value = dress(dressed - 1);
      u.dressB.value = dress(dressed);
    }
    flight.bud.step(dt, w.foresight, rare);
    flight.step(dt, tale.now, w.camera, { side, rare, beat: air.justBeat, hit: u.punch.value[0] });
    was = az;
    az += (aim - az) * -Math.expm1(-dt * 0.5);
    ages.forEach((v, i) => {
      earlier[i] = v;
      if (v >= 0) ages[i] = v + dt > 6 ? -1 : v + dt;
    });
    // On a beat a drop falls off the tip of a petal.
    if (air.justBeat) {
      const seat = ((next * 3) % each) * step + 0.4,
        r = 2.1 + 1.5 * rng();
      falls[next % drops].set(r * Math.cos(seat), r * Math.sin(seat), 0, 0.5 + 0.7 * air.pulse);
      ages[next % drops] = earlier[next % drops] = 0;
      next++;
    }
  });
  const mean = (list, n) => list.reduce((sum, v, i) => sum + (i < n ? v : 0), 0) / n;
  w.updates.push((_, f) => {
    const now = tale.read(f);
    const v = w.movement.pose,
      beats = w.movement.resonance,
      t = u.clock.value;
    const turn_ = mix(was, az, f) + 0.07 * Math.sin(0.09 * t) + 0.05 * v[4];
    flight.read(f, now, { az: turn_, clock: t, beats });
    const guest = tale.t[visitor];
    for (let j = 0; j < each; j++) {
      const gone = smooth(0.34, 0.85, mix(tale.before.t[j], tale.t[j], f));
      u.gaps.value[j] = j === tale.hero ? gone * smooth(0.2, 0.8, guest) : gone;
    }
    const { bud } = flight,
      shut = mix(bud.was, bud.shut, f),
      flung = bud.flung(0, 1),
      [, times = 0, grand = false] = bud.way ?? [];
    u.bud_.value.set(shut, flung, 1.2 + 4.6 * bud.age, bud.power * smooth(0, 0.1, bud.age) * Math.exp(-0.55 * bud.age));
    // The greatest moment sends a shaft of light out between every two petals.
    if (grand) for (let j = 0; j < each; j++) u.gaps.value[j] = Math.max(u.gaps.value[j], 0.9 * flung);
    // A returning passage sends more rings.
    u.rings_.value = 1 + Math.min(2, times + 2 * grand);
    falls.forEach((d, i) => (d.z = ages[i] < 0 ? -1 : mix(earlier[i], ages[i], f)));
    const { mass } = w.movement.response;
    u.heart.value.set(
      (0.92 + 0.28 * clamp(mass[0]) + 0.1 * Math.sin(1.1 * t) + 0.25 * omen.value.x) * (1 - 0.3 * shut + 0.22 * flung),
      now[SPREAD],
      now[HATCH],
      mean(tale.coat, flock),
    );
    u.look_.value.set(turn_, smooth(0, 1, now[RARE]), 0, 0);
    // Near for the first one, far for all of them, very near for the nest.
    const rare = smooth(0, 1, now[RARE]),
      seen = now[SEEN],
      close = now[CLOSE] * (1 - seen);
    const blend = (a, close_, above, nest_, omen_) =>
      mix(mix(mix(mix(a, above, now[ABOVE]), close_, close), nest_, seen), omen_, rare);
    const hatched = smooth(0.45, 0.85, now[HATCH]);
    const far = blend(7.4, 5.9, 9.4, mix(2.2, 2.95, hatched), 18) + 0.18 * v[6],
      up = blend(0.24, 0.42, 0.4, 0.66, 0.05) + 0.025 * v[5];
    const hero = tale.hero * step,
      across = turn_ - (TAU / 4) * side;
    // To the side, to leave room for whoever comes.
    const x = 0.9 * close * Math.cos(hero) + 0.32 * seen * hatched * Math.cos(across),
      z = 0.9 * close * Math.sin(hero) + 0.32 * seen * hatched * Math.sin(across);
    const eye = [
      far * Math.cos(up) * Math.cos(turn_) + x,
      far * Math.sin(up),
      far * Math.cos(up) * Math.sin(turn_) + z,
    ];
    const at = [x, blend(0.34, 0.3, 0.45, mix(-0.12, 0.1, hatched), 0), z];
    // For the flower in the sky we look up at the moon, with the nest below.
    const beside = Math.atan2(Math.sin(moon - turn_ - Math.PI), Math.cos(moon - turn_ - Math.PI)),
      toward = moon - clamp(beside, -0.13, 0.13);
    const sight = [Math.cos(toward), Math.tan(0.65 * high + 0.045), Math.sin(toward)];
    w.view(
      eye,
      at.map((v, k) => mix(v, eye[k] + 18 * sight[k], rare)),
      41.8,
      1.3,
    );
  });
  w.hero = () =>
    tale.act === 'bloom' ? { at: [0, 0.3, 0], radius: 2.3, normal: [0, 1, 0], turn: -0.05 * w.time } : null;
  return w;
});
