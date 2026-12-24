import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { studio, backdrop } from './stage.js';
import { satellites } from './encounters.js';
import { heavens } from './sky.js';
import { omens } from './dream.js';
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
      if(near>0.)space+=air*exp(-max(0.,halo)*11.)*(.08+.24*sat(.4+dot(star,normalize(closest))));
      float glare=sat(dot(ray,star));
      space+=vec3(1.,.86,.66)*(.35*pow(glare,60.)+4.*smoothstep(.9992,.9996,glare));
      return space;
    }`,
  );
  planets(w, poses.length, code);
  moons(w, poses.length, code);
  record(w, poses.length, code);
  const move = arms(w, poses, set[2][0]);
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
  lines(w);
  w.hero = () => ({ at: [0, 0, 0], radius: R, turn: -3.456 * needle.value.w });
  return w;
}

// The title stands on the near side of the rings. The camera drifts, so look
// for the longest piece of a ringlet that is in the frame and nearly level, and
// follow it slowly. The letters rise out of the ice and face the audience: flat
// in the plane they would be foreshortened beyond reading.
function lines(w) {
  const radii = [5.3, 4.8, 4.2, 3.6, 3.1, 2.8];
  const steps = 48,
    reach = 1.5,
    tall = 0.12;
  const foot = new T.Vector3(),
    head = new T.Vector3(),
    next = new T.Vector3(),
    up = new T.Vector3();
  const on = (out, r, a) => out.set(r * Math.cos(a), 0, r * Math.sin(a));
  // One em is the same part of the picture everywhere along the ringlet.
  const lift = (out, base, lean) => {
    const { matrixWorld, matrixWorldInverse, projectionMatrix } = w.camera;
    const deep = -out.copy(base).applyMatrix4(matrixWorldInverse).z;
    const size = (2 * tall * deep) / projectionMatrix.elements[5];
    return out
      .copy(base)
      .addScaledVector(up.setFromMatrixColumn(matrixWorld, 1), size * Math.cos(lean))
      .addScaledVector(up.setFromMatrixColumn(matrixWorld, 0), -size * Math.sin(lean));
  };
  const seat = { ring: 0, from: 0, to: 0, size: 0 };
  function search(r) {
    const { camera } = w;
    let best = { size: 0 },
      from = null,
      run = 0,
      x0 = 0,
      y0 = 0;
    for (let i = 0; i <= steps + 1; i++) {
      const a = Math.PI / 2 + reach * (1 - (2 * i) / steps);
      on(foot, r, a).project(camera);
      on(next, r, a - 0.03).project(camera);
      const steep = Math.abs(next.y - foot.y) / Math.max(1e-4, (next.x - foot.x) * camera.aspect);
      const good =
        i <= steps &&
        next.x > foot.x &&
        steep < 0.42 &&
        Math.abs(foot.x) < 0.9 &&
        foot.y > -0.72 + 0.25 * clamp((foot.x - 0.12) / 0.3, 0, 1) &&
        foot.y < 0.72 &&
        foot.y + 2 * tall < 0.96;
      if (good) {
        if (from === null) from = a;
        else run += Math.hypot((foot.x - x0) * camera.aspect, foot.y - y0);
        x0 = foot.x;
        y0 = foot.y;
      } else if (from !== null) {
        if (run > best.size) best = { size: run, from, to: a + (2 * reach) / steps };
        from = null;
        run = 0;
      }
    }
    return best;
  }
  const near = (a, b) => (seat.size ? a + (b - a) * 0.03 : b);
  w.perch = (k) => {
    if (!k) {
      let found = search(radii[seat.ring]);
      if (found.size < 1.5 || !seat.size) {
        const all = radii.map(search);
        const top = all.reduce(
          (i, v, j) => (v.size > all[i].size * (seat.size ? 1.25 : 1) ? j : i),
          seat.ring,
        );
        if (top !== seat.ring) seat.size = 0;
        seat.ring = top;
        found = all[top];
      }
      // A short stretch would make small letters. Then they float instead.
      if (found.size < (seat.size ? 1.05 : 1.3)) seat.size = 0;
      else {
        seat.from = near(seat.from, found.from);
        seat.to = near(seat.to, found.to);
        seat.size = found.size;
      }
    }
    if (!seat.size) return null;
    const a = seat.from + (seat.to - seat.from) * k,
      r = radii[seat.ring];
    on(foot, r, a);
    // A letter stands square on its piece of the line, whatever its slope.
    next.copy(foot).project(w.camera);
    on(head, r, a - 0.03)
      .project(w.camera)
      .sub(next);
    return [foot, lift(head, foot, Math.atan2(head.y, head.x * w.camera.aspect))];
  };
}
