import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { uniform } from '../world.js';
import { scatter, studio } from './stage.js';
import { omens } from './dream.js';
import { ABOVE, CLOSE, RARE, SPREAD, Tale, each, flock, visitor } from './calyx-tale.js';
import { Flight } from './calyx-flight.js';
import { light } from './calyx-light.js';
import { birds } from './calyx-birds.js';
import { wingbeats } from './fliers.js';
import { approaches } from './approach.js';
import { nest } from './calyx-nest.js';
import { beams, evening, pads, water } from './calyx-water.js';
import { dew } from './calyx-drops.js';
import { Contact } from './contact.js';
import { moonlight } from './calyx-words.js';

// Root, middle and lip of the flower. It never comes back in the same colors.
const dresses = [
  [0x3a0018, 0xc8063e, 0xff7a4e],
  [0x140450, 0x6a14e0, 0xe06aff],
  [0x3a0604, 0xd83c06, 0xffb23c],
  [0x021e24, 0x067a72, 0x8cffb8],
].map((set) => set.map((hex) => new T.Color(hex)));

// A lily whose petals are asleep. See calyx-tale.js.
export const garden = gradual(function* (models, seed) {
  const w = studio(models, seed, 'garden', { bloom: 0.2, exposure: 0.94 });
  const u = w.uniforms;
  const { rng } = w;
  w.palette([0x200a66, 0xb01450, 0xff9a5a], [0x06205c, 0xb03a18, 0xffb050], [0x1c0c5c, 0x6a24d0, 0xff7ab8]);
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
    // Once in a round at most, and not while the eye is wanted on the writing.
    ready: () =>
      w.musicActivity > 0.5 && tale.act === 'fly' && tale.age > 2 &&
      shown !== tale.rounds && !(u.wordsTake?.value.z > 0),
  });
  const first = Math.floor(rng() * dresses.length);
  const dress = (n) => dresses[(first + n) % dresses.length];
  const moon = az + Math.PI + 0.36 * side,
    high = 0.3 + 0.03 * w.design[3];
  Object.assign(u, {
    gaps: uniform(new Float32Array(each)),
    // How bright, how far the petals lie down, nothing, the color.
    heart: uniform(new T.Vector4(1, 0, 0, 1)),
    look_: uniform(new T.Vector4()),
    moonAt: uniform(
      new T.Vector3(Math.cos(high) * Math.cos(moon), Math.sin(high), Math.cos(high) * Math.sin(moon)),
    ),
    dressA: uniform(dress(0)),
    dressB: uniform(dress(0)),
  });
  const flight = new Flight(tale, rng, w.sample, u.moonAt.value, approaches(w));
  // Recorded knocks: how a petal gives when a bird settles or a drop leaves it.
  const touch = (w.touch = new Contact(models, seed));
  touch.calm = still;
  flight.touch = touch;
  // How far shut, how far flung open, the ring on the water: how far out, how bright.
  u.bud_ = uniform(new T.Vector4());
  u.rings_ = uniform(1);
  u.troupe = uniform(flight.map);
  const painted = wingbeats(w).table('hummingbird', 8, { seed });
  const hummers = new T.DataTexture(painted.data, painted.width, painted.height, T.RGBAFormat, T.FloatType);
  hummers.needsUpdate = true;
  u.hummers = uniform(hummers);
  yield;
  evening(w);
  const flat = pads(w);
  yield;
  const dip = moonlight(w, models.nets['glint-garden']);
  water(w, flat);
  beams(w);
  yield;
  nest(w);
  yield;
  birds(w);
  const rain = dew(w, flight);
  const { dispose } = w;
  w.dispose = () => {
    flight.map.dispose();
    touch.dispose();
    hummers.dispose();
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
    dressed = 0;
  w.simulations.push((dt, air) => {
    const rare = omen.value.x > 0;
    if (rare) shown = tale.rounds;
    tale.step(dt, air.justBeat, rare, flight.there, w.musicActivity);
    if (tale.dress !== dressed) {
      dressed = tale.dress;
      u.dressA.value = dress(dressed - 1);
      u.dressB.value = dress(dressed);
    }
    flight.bud.step(dt, w.foresight, rare);
    flight.step(dt, tale.now, w.camera, { side, rare, beat: air.justBeat, hit: u.punch.value[0] });
    was = az;
    az += (aim - az) * -Math.expm1(-dt * 0.5);
    rain.step(dt);
    // On a beat a drop lets go of the tip of a petal.
    if (air.justBeat) rain.beat(air.pulse, w.camera);
  });
  let then = 0;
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
      times = bud.way[1],
      grand = bud.way[2];
    u.bud_.value.set(shut, flung, 1.2 + 4.6 * bud.age, bud.power * smooth(0, 0.5, bud.age) * Math.exp(-0.55 * bud.age));
    // The greatest moment sends a shaft of light out between every two petals.
    if (grand) for (let j = 0; j < each; j++) u.gaps.value[j] = Math.max(u.gaps.value[j], 0.9 * flung);
    // A returning passage sends more rings.
    u.rings_.value = 1 + Math.min(2, times + 2 * grand);
    rain.read(f);
    const { mass } = w.movement.response;
    u.heart.value.set(
      (0.92 + 0.28 * clamp(mass[0]) + 0.1 * Math.sin(1.1 * t) + 0.25 * omen.value.x) * (1 - 0.3 * shut + 0.22 * flung),
      now[SPREAD],
      0,
      mean(tale.coat, flock),
    );
    u.look_.value.set(turn_, smooth(0, 1, now[RARE]), 0, 0);
    // Near for the first one, far for all of them.
    const rare = smooth(0, 1, now[RARE]);
    // Stay at the waterline with a handful of foragers. Only pull back to
    // the aerial view as the flock actually spreads its wings.
    const audience = smooth(2, each, each * mean(tale.t, each));
    const close = now[CLOSE] * 0.56;
    const blend = (a, close_, above, omen_) =>
      mix(mix(mix(a, above, now[ABOVE] * audience), close_, close), omen_, rare);
    const far = blend(7.4, 5.9, 9.4, 18) + 0.18 * v[6],
      up = blend(0.24, 0.42, 0.4, 0.05) + 0.025 * v[5];
    const hero = tale.hero * step;
    // To the side, to leave room for whoever comes.
    const x = 0.9 * close * Math.cos(hero),
      z = 0.9 * close * Math.sin(hero);
    const eye = [
      far * Math.cos(up) * Math.cos(turn_) + x,
      far * Math.sin(up),
      far * Math.cos(up) * Math.sin(turn_) + z,
    ];
    const at = [x, blend(0.34, 0.3, 0.45, 0), z];
    // For the flower in the sky we look up at the moon, with the fire below.
    const beside = Math.atan2(Math.sin(moon - turn_ - Math.PI), Math.cos(moon - turn_ - Math.PI)),
      toward = moon - clamp(beside, -0.13, 0.13);
    const sight = [Math.cos(toward), Math.tan(0.65 * high + 0.045), Math.sin(toward)];
    w.view(
      eye,
      at.map((v, k) => mix(v, eye[k] + 18 * sight[k], rare)),
      41.8,
      1.3,
    );
    dip(w.camera, clamp(w.time - then, 0, 0.1));
    flight.box = dip.box;
    then = w.time;
  });
  w.hero = () =>
    tale.act === 'bloom' ? { at: [0, 0.3, 0], radius: 2.3, normal: [0, 1, 0], turn: -0.05 * w.time } : null;
  return w;
});
