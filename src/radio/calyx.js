import * as T from 'three';
import { TAU, clamp, mix } from '../random.js';
import { backdrop, scatter, studio } from './stage.js';
import { omens } from './dream.js';
import { ABOVE, HATCH, OPEN, SEEN, SPREAD, Tale, WORN, each } from './calyx-tale.js';
import { birds } from './calyx-birds.js';
import { chicks } from './calyx-chicks.js';
import { nest, pads } from './calyx-nest.js';

// Root, middle and lip of the flower. It never comes back in the same colors.
const dresses = [
  [0xb01550, 0xff5d9e, 0xffd9e6],
  [0xd98a1c, 0xfff0b8, 0xffffff],
  [0x3b1c94, 0x8d6bff, 0xe7d9ff],
  [0xa81a12, 0xff6a3c, 0xffd486],
].map((set) => set.map((hex) => new T.Color(hex)));

// A lily whose petals are asleep. See calyx-tale.js.
export function garden(models, seed) {
  const w = studio(models, seed, 'garden', { bloom: 0.1 });
  const u = w.uniforms;
  w.palette([0x561157, 0xe63278, 0xffd6ab], [0xc3212a, 0xff7150, 0xffe475], [0x2d266b, 0x9462f7, 0xffe4df]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const tale = new Tale(still);
  const omen = omens(w, {
    rest: 60,
    first: 24,
    rise: 1.4,
    hold: 6.5,
    fall: 1.4,
    ready: () => tale.act === 'fly' && tale.now[HATCH] === 1 && tale.age < 15,
  });
  const first = Math.floor(w.rng() * dresses.length);
  const dress = (n) => dresses[(first + n) % dresses.length];
  Object.assign(u, {
    loose: { value: Array(each).fill(0) },
    // How far it is open, how near we are to the nest, the petals that lie down, the new color.
    garden_: { value: new T.Vector4(0, 0, 0, 1) },
    caller: { value: new T.Vector4() },
    // Where the chicks look, where they sit, how far they are out, how hungry.
    chicks_: { value: new T.Vector4() },
    dressA: { value: dress(0) },
    dressB: { value: dress(0) },
    dressC: { value: dress(2) },
  });
  backdrop(
    w,
    /* glsl */ `
    uniform vec4 garden_;
    uniform vec3 dressB[3];
    vec3 sky(vec3 ray,vec2 xy){
      float f=max(.009,-ray.y);
      vec2 pt=cameraPosition.xz+ray.xz*(cameraPosition.y+.97)/f;
      vec4 flow=fieldAt(neuralB,field3,8,pt*.74+.18*swift);
      float wave=fbm(pt*vec2(.78,1.13)+flow.zw*.56+clock*.14);
      // Rings run out from under the flower.
      float r=length(pt)+.27*wave+.052*strain().x*sin(2.7*length(pt)-swift);
      float surface=pow(.5+.5*cos(r*11.-swift*1.9+wave*4.),4.);
      vec3 deep=vec3(.003,.036,.045)*(.75+.47*flow.x)+vec3(.01,.06,.075)*wave*wave;
      // The evening sky lies on the far side of the pond.
      deep+=vec3(.12,.07,.13)*smoothstep(4.,13.,length(pt))*(.6+.6*wave);
      return deep+surface*vec3(.012,.045,.05)*bell((r-3.4)*.36)+dressB[1]*.1*bell(.36*r)*wave;
    }`,
  );
  pads(w);
  nest(w);
  chicks(w);
  birds(w);
  // Pollen comes loose when they go.
  scatter(
    w,
    900,
    /* glsl */ `
    float y=fract(.371*id+swift*.07+.107*B.z);
    float a=id*2.39996+swift*.3+.37*C.x;
    float r=.3+4.4*pow(fract(id*.717),1.4)+.4*E.x+.7*y;
    p=vec3(r*cos(a),-.6+3.6*y+.4*A.z,r*sin(a));
    size=.026+.02*D.z+.03*lightBand(idx);
    paint=mix(vec3(1.,.71,.13),dye[2],.6*y);
    alpha=falloff(y)*(.2+.2*D.x+.2*lightBand(idx))*(1.+.8*garden_.y);
  `,
    { code: 'uniform vec4 garden_;' },
  );

  let dressed = 0,
    shy = 0,
    then = 0;
  w.simulations.push((dt, air) => {
    tale.step(dt, air.justBeat, omen.value.x > 0);
    if (tale.dress === dressed) return;
    dressed = tale.dress;
    u.dressA.value = dress(dressed - 1);
    u.dressB.value = dress(dressed);
  });
  w.updates.push((_, fraction) => {
    const now = tale.read(fraction);
    const above = now[ABOVE],
      seen = now[SEEN];
    const t = w.time,
      v = w.movement.pose;
    for (let i = 0; i < each; i++) u.loose.value[i] = now[i];
    u.garden_.value.set(now[OPEN], seen, now[SPREAD], now[WORN]);
    const az = 0.085 * t + 0.54 * v[4],
      high = mix(mix(0.6, 1.02, above), 0.72, seen) + 0.12 * v[5],
      far =
        mix(mix(8.1, 10.9, above), 3.9, seen) -
        0.75 * clamp(2.5 * now[HATCH]) * seen +
        0.5 * omen.value.x +
        0.3 * v[6];
    w.view(
      [far * Math.cos(high) * Math.cos(az), far * Math.sin(high), far * Math.cos(high) * Math.sin(az)],
      [0.2 * v[7], mix(mix(0.3, 0, above), 0.12, seen) + 0.3 * omen.value.x, 0],
      41.8,
      1.16,
    );
    // The one that is awake keeps its side to us. It drinks, backs off and
    // comes again; with chicks in the nest it feeds first one, then the other.
    const sip = clamp(0.5 + 0.9 * Math.sin(0.55 * t + v[8]));
    const feeds = now[HATCH] * seen;
    // In the ring it keeps to a gap between two of the others.
    const slot = TAU / each,
      wheel = 0.05 * t + 0.3 * Math.sin(0.3 * u.clock.value) + slot / 2;
    const free = az - 1.45 + 0.25 * Math.sin(0.23 * t);
    const gap = wheel + slot * Math.round((free - wheel) / slot) - free;
    shy += (gap * above * (1 - seen) - shy) * -Math.expm1(-2 * Math.max(0, t - then));
    then = t;
    const side = free + shy;
    const off = mix(1.75, mix(0.42, 0.24, feeds), sip) + mix(0.35, 0, seen) + 0.45 * omen.value.x;
    u.caller.value.set(
      off * Math.cos(side) + 0.05 * Math.sin(1.9 * t),
      mix(1.7, mix(1.4, 0.45, seen), sip) + 0.05 * Math.sin(2.7 * t) + 0.05 * w.stroke.at(0, 0.04),
      off * Math.sin(side),
      side,
    );
  });
  let seat = 0;
  w.updates.push(() => {
    const { x, z } = w.camera.position;
    const az = Math.atan2(z, x),
      hatch = tale.now[HATCH];
    // They sit facing us and shuffle round after us, the heads first.
    seat = az - clamp(Math.atan2(Math.sin(az - seat), Math.cos(az - seat)), -0.25, 0.25);
    if (hatch === 0) seat = az;
    u.chicks_.value.set(az, seat, hatch, w.stroke.at(0, 0.02));
  });
  w.hero = () =>
    tale.up === 0 && tale.now[0] === 0
      ? { at: [0, 0.35, 0], radius: 2.3, normal: [0, 1, 0], turn: -0.05 * w.time }
      : null;
  return w;
}
