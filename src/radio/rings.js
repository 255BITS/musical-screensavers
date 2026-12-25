import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { studio, backdrop } from './stage.js';
import { satellites } from './encounters.js';
import { heavens } from './sky.js';
import { omens } from './dream.js';
import { inscribe, lettering, readable } from './words.js';
import { recording, acts, pivot, reach } from './rings-record.js';
import { arms } from './rings-arm.js';
import { R, curtains, players, record } from './rings-disc.js';
import { moons, planets } from './rings-worlds.js';
import { company, farther, film } from './rings-tale.js';

// Two sides of a record: clouds and ice of the one, clouds and ice of the
// other, and the colors in which each of them sings.
const pressings = [
  [
    [0x614162, 0xf0925a, 0xffe9ab],
    [0x14265c, 0x3f8fd8, 0xe2f4ff],
    [0x18e0b0, 0x4aa8ff, 0xb46cff],
    [0xff7a3c, 0xff4f8e, 0xffd06a],
  ],
  [
    [0x213071, 0x46b8da, 0xd8f4ff],
    [0x5a1c34, 0xe8764a, 0xffe2b0],
    [0xff8a3a, 0xff4a7a, 0xffd878],
    [0x20d8c0, 0x5a8cff, 0xc890ff],
  ],
  [
    [0x5c2c62, 0xdb6f90, 0xffdeb3],
    [0x123c46, 0x3aa892, 0xf0f2c0],
    [0x38d0ff, 0x6a7cff, 0xe6a0ff],
    [0xffb03a, 0xff5a5a, 0xffe08a],
  ],
];

export function rings(models, seed) {
  const w = studio(models, seed, 'rings', {
    sky: 0xb4c0e6,
    fill: 0x31202c,
    light: 0xffe4c2,
    fog: 0x05060e,
    fade: [400, 400],
    bloom: 0.1,
    exposure: 0.94,
  });
  // The bands have lights of their own: the notes turn their color only a little.
  w.stain = 0.35;
  const { rng, design } = w;
  const front = w.palette(...pressings.map((p) => p[0]));
  const set = pressings.find((p) => p[0] === front);
  const colors = (list) => list.map((c) => new T.Color(c));
  const [light, dark] = [colors(set[2]), colors(set[3])];
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const route = satellites(design);

  // Behind our backs others play records of their own. We see them once, from
  // the place where the film looks back.
  const poses = [new T.Matrix4()];
  const at = new T.Vector3(),
    turned = new T.Quaternion(),
    size = new T.Vector3();
  for (const [x, y, deep] of company) {
    farther(at, x + 0.05 * (rng() - 0.5), y + 0.05 * (rng() - 0.5), deep);
    turned.setFromEuler(new T.Euler(0.36 * (rng() - 0.5), 6.28 * rng(), 0.36 * (rng() - 0.5)));
    poses.push(new T.Matrix4().compose(at, turned, size.setScalar(1.6 + 0.5 * rng())));
  }
  const sun = new T.Vector3(0.7, 0.5, 0.5).normalize();
  Object.assign(w.uniforms, {
    stand: uniform(poses),
    star: uniform(sun),
    side0: uniform(colors(set[0])),
    side1: uniform(colors(set[1])),
    aurora: uniform(light.map((c) => c.clone())),
    bar: uniform([new T.Vector4(), new T.Vector4(), new T.Vector4()]),
    cyclone: uniform(new T.Vector4(route.side * route.latitude, route.width, route.longitude, 0)),
  });
  w.uniforms.keyDir.value = sun;
  const omen = omens(w, { rest: 46, first: 17, ...acts });
  const arm = recording(w, still);
  const code = players(poses.length);
  backdrop(
    w,
    /* glsl */ `
    ${heavens}
    uniform vec3 star,side0[3],side1[3],aurora[3];
    uniform vec4 disc;
    vec3 sky(vec3 ray,vec2 xy){
      vec3 space=heavens(ray)*.8;
      // The air round the planet catches the light.
      float near=dot(ray,-cameraPosition);
      vec3 closest=cameraPosition+ray*near;
      float halo=length(closest)-${R.toFixed(2)};
      vec3 air=mix(side0[2],side1[2],mix(disc.x,1.-disc.x,disc.y/3.14159265));
      if(near>0.)space+=air*exp(-max(0.,halo)*11.)*(.05+.18*sat(.4+dot(star,normalize(closest))));
      float glare=sat(dot(ray,star));
      space+=vec3(1.,.86,.66)*(.35*pow(glare,60.)+4.*smoothstep(.9992,.9996,glare));
      return space;
    }`,
  );
  planets(w, poses.length, code);
  moons(w, poses.length, code);
  record(w, poses.length, code);
  const move = arms(w, poses);
  curtains(w, code);
  const tip = w.point(0, 0, 0.1, 0, 0xffc27a, 1.6, 2.2);
  const glow = w.point(1, 0, 0.8, 0, set[2][0], 2.2, 4.5);
  const shoot = film(w, omen, arm, still);
  const { bar, disc, aurora, needle } = w.uniforms;
  w.updates.push(() => {
    const t = w.time;
    // The sun wanders. On the second side it stands behind the planet.
    const turning = smooth(1.9, 3, disc.value.y);
    const night = disc.value.x === 0 ? turning : 1 - turning;
    const angle = mix(0.72, -0.4, night) + 0.12 * Math.sin(0.05 * t + design[8]);
    const high = mix(0.5, 0.4, night) + 0.05 * design[9];
    sun.set(Math.cos(angle) * Math.cos(high), Math.sin(high), Math.sin(angle) * Math.cos(high));
    aurora.value.forEach((c, i) => c.copy(light[i]).lerp(dark[i], night));
    move(arm, t);
    const x = needle.value.y * Math.cos(needle.value.x),
      z = needle.value.y * Math.sin(needle.value.x);
    // The tube, its bend, and the head, for their shadow on the record.
    const on = (k, off) => [
      pivot[0] + (x - pivot[0]) * k + ((z - pivot[1]) / reach) * off,
      pivot[1] + (z - pivot[1]) * k - ((x - pivot[0]) / reach) * off,
    ];
    const a = on(0, 0),
      b = on(0.62, 0.36),
      c = on(0.93, 0),
      d = on(1.03, 0);
    bar.value[0].set(...a, ...b);
    bar.value[1].set(...b, ...c);
    bar.value[2].set(...c, ...d);
    tip.set(x, needle.value.z + 0.12, z, tip.w);
    glow.set(
      x * 0.93 - 0.5 * Math.sin(needle.value.x),
      0.7,
      z * 0.93 + 0.5 * Math.cos(needle.value.x),
      glow.w,
    );
    shoot();
  });
  print(w);
  w.hero = () => ({ at: [0, 0, 0], radius: R, turn: -3.456 * needle.value.w });
  return w;
}

// The title is printed on the record: pale ink pressed into the near side of the
// disc, on one of its own grooves, always turned to whoever is watching.
function print(w) {
  const r = 4.35,
    em = 0.62;
  const u = w.uniforms;
  u.printAt = uniform(new T.Vector4(0, r, em, 0));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'rings', {
    seen() {
      const { x: a, z } = u.printAt.value;
      const half = (0.5 * words.box.x * z) / r;
      from.set(r * Math.cos(a + half), 0, r * Math.sin(a + half));
      to.set(r * Math.cos(a - half), 0, r * Math.sin(a - half));
      up.set(-Math.cos(a), 0, -Math.sin(a)).multiplyScalar(z);
      return readable(w.camera, from, to, up);
    },
  });
  w.updates.push(() => {
    const { position } = w.camera;
    u.printAt.value.x = Math.atan2(position.z, position.x);
    // It lies on the ice, and goes with it.
    const { x: drawn, y: under } = u.cue.value;
    u.printAt.value.y = under + (r - under) * (1 - u.grip.value * drawn);
    u.printAt.value.z = Math.min(em, (1.5 * r) / Math.max(1, words.box.x));
  });
  lettering(w, {
    head: 'uniform vec4 printAt;',
    place: `vec3 place(vec2 p){
      float a=printAt.x-(p.x-.5*wordsBox.x)*printAt.z/printAt.y,r=printAt.y-(p.y-.3)*printAt.z;
      return vec3(r*cos(a),.012,r*sin(a));
    }`,
    body: `vec4 body(Words k,vec2 p,vec3 at,float aa){
      float ink=inked(k,aa)*penned(k,.12);
      return vec4(vec3(.95,.86,.7)*(1.+.8*wordsCrest(p.x,1.)),ink*.92);
    }`,
  });
}
