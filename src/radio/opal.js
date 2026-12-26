import * as T from 'three';
import { clamp, mix, smooth, random } from '../random.js';
import { uniform, shader, noCull } from '../world.js';
import { gradual } from '../gradual.js';
import { studio, backdrop, scatter } from './stage.js';
import { omens } from './dream.js';
import { galleon, village, isle, wand } from './opal-worlds.js';
import { opalGLSL, puffGLSL, shadeFragment, shadeVertex, thingFragment, thingVertex } from './opal-light.js';

const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const { exp, log, sin, cos, min, max, hypot, atan2 } = Math;
const rare = { rest: 42, first: 12, rise: 0.8, hold: 30, fall: 1.5 };

const SEA = 0,
  VILLAGE = 1,
  ISLE = 2;
// Every world is seen from its own place, and has a seat for the bubble with
// the next one: the moon, the smoke of a chimney, the breath of a girl.
// `heart` is what comes to lie in the middle of the bubble around a world.
const places = [
  { eye: [-1.6, 2.5, 13.8], at: [1.9, 2.85, 0], heart: [0.2, 1.9, 0], seat: [9.6, 7.6, -13], size: 3.1 },
  { eye: [0.4, 3.9, 14.6], at: [0.7, 3, 0], heart: [0, 2.3, 0], seat: [5.1, 5.35, 0.6], size: 1.95 },
  { eye: [0.7, 1.95, 14.7], at: [1.25, 1.04, 0], heart: [0.1, 1.2, 0], seat: [5.56, 1.02, 0.5], size: 2.15 },
];
const reach = 6.3; // how much of a world its bubble cuts out
const lights = [
  {
    to: [0.5, 0.62, 0.42],
    key: [0.62, 0.78, 0.95],
    sky: [0.12, 0.2, 0.32],
    ground: [0.02, 0.07, 0.09],
    haze: [0.045, 0.17, 0.23],
    far: 0.002,
    lamp: [1.5, 0.78, 0.3],
  },
  {
    to: [-0.72, 0.34, 0.42],
    key: [0.62, 0.3, 0.3],
    sky: [0.12, 0.16, 0.46],
    ground: [0.07, 0.06, 0.16],
    haze: [0.2, 0.14, 0.32],
    far: 0.012,
    lamp: [1.75, 0.8, 0.26],
  },
  {
    to: [-0.55, 0.6, 0.5],
    key: [0.88, 0.72, 0.62],
    sky: [0.16, 0.28, 0.45],
    ground: [0.13, 0.09, 0.19],
    haze: [0.61, 0.42, 0.54],
    far: 0.004,
    lamp: [1.6, 0.9, 0.4],
  },
];
const lamps = [
  [
    [-3.3, 2.5, 0, 0.5],
    [0, 1.6, 0, 0.25],
    [2, 1.7, 0.5, 0.14],
    [-1.2, 1.9, 0.6, 0.18],
  ],
  [
    [-1.6, 1.2, 2.7, 0.8],
    [-0.1, 1.2, 3.7, 0.8],
    [-0.8, 1.2, 0.5, 0.6],
    [4.9, 1.3, 2.7, 0.8],
  ],
  [
    [-2.1, 0.8, 1.4, 0.12],
    [-0.6, 2.4, 0.9, 0.1],
    [0, -9, 0, 0],
    [0, -9, 0, 0],
  ],
];
const lerp = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
const glide = (x) => {
  const k = clamp(x);
  return k * k * k * (k * (6 * k - 15) + 10);
};

// A miniature world in a soap bubble. We fly in through the film, and in that
// world something holds the next bubble. The galleon's moon is a village, the
// chimney of the village blows an island, and on the island a girl blows the
// bubble with the galleon. If it bursts, the ship is free and sails her sky.
export const opal = gradual(function* (models, seed) {
  const w = studio(models, seed, 'opal', { bloom: 0.085, exposure: 0.96 });
  const { uniforms: u, design } = w;
  const rng = random(seed ^ 0x0b0b1e);
  w.palette(
    [0x7fe7ff, 0xff9fd0, 0xffe39a],
    [0xb5a2ff, 0x8ff0d2, 0xffb59a],
    [0x9ad0ff, 0xffb0e6, 0xb8ffc9],
    [0xffc2a0, 0x9fb8ff, 0x9ff5ee]
  );
  const omen = omens(w, { ...rare, ready: () => w.musicActivity > 0.58 });
  const seats = places.map(({ seat, size }) => new T.Vector4(...seat, size));
  Object.assign(u, {
    seats: uniform(seats),
    moonFace: uniform(new T.Vector3(0.95, 0.78, 0.86)),
    lit: uniform(new Float32Array(14).fill(0.8)),
    leap: uniform(new T.Vector4()),
    outerView: uniform(null),
    innerView: uniform(null),
    viewProj: uniform(new T.Matrix4()),
    pixelStep: uniform(new T.Vector2(1, 1)),
    bubble: uniform(new T.Vector4()),
    inside: uniform(new T.Vector4(0, 0, 0, 1)),
    hole: uniform(new T.Vector4(0.5, 0.6, 0.62, 0)),
    // How far the inner world is there, whether the ship has left her sea,
    // the wobble, and the strength of the film.
    phase_: uniform(new T.Vector4(1, 0, 1, 1)),
    which: uniform([0, 1]),
    burst: uniform(new T.Vector4(0, 0, 0, -1)),
    weather: uniform(new T.Vector3()),
    puffs: uniform(Array.from({ length: 16 }, () => new T.Vector4(0, 0, 0, 0))),
  });
  yield;
  const vents = [null, null, wand];
  const worlds = [];
  for (const [i, build] of [galleon, village, isle].entries()) {
    const made = yield* build(random(seed ^ (0x77a1 + i)));
    if (made.vent) vents[i] = made.vent;
    const light = lights[i];
    const own = {
      ...u,
      shade: uniform(null),
      shadowAt: uniform(new T.Matrix4()),
      portal: uniform(new T.Vector4()),
      wet: uniform(new T.Vector4(i === SEA ? 1 : 0, 0, 0, 0)),
      lamps: uniform(lamps[i].map((l) => new T.Vector4(...l))),
      keyTo: uniform(new T.Vector3(...light.to).normalize()),
      haze: uniform(light.far),
    };
    for (const key of ['key', 'sky', 'ground', 'haze', 'lamp'])
      own[key + 'Ink'] = uniform(new T.Vector3(...light[key]));
    const mesh = noCull(
      made.geometry ?? made,
      shader(own, thingVertex, thingFragment, {
        side: T.DoubleSide,
        forceSinglePass: true,
        blending: T.NoBlending,
      })
    );
    const scene = new T.Scene();
    scene.add(mesh);
    worlds.push({ scene, mesh, own });
    yield;
  }

  let here = Math.floor(3 * clamp(0.5 + 0.42 * design[8] + 0.3 * design[3], 0, 0.99)),
    cargo = (here + 1) % 3,
    stage = 'rest',
    rate = 1,
    age = 0, // of this stage
    since = 3, // since we came to this world
    born = 3, // since its bubble began to grow
    long = 9,
    beatAge = 9,
    beats = 0,
    bed = 0,
    leapAge = 9,
    asked = false,
    spent = 0,
    next = 0;
  const on = Array.from({ length: 14 }, () => 0.9);
  const live = Array.from({ length: 16 }, () => ({ at: [0, 0, 0], v: [0, 0, 0], r: 0, age: 99, life: 1 }));
  const slow = () => (still?.matches ? 1.6 : 1);
  const flight = 7.6,
    sail = 21;
  const enter = (stageName) => {
    stage = stageName;
    age = 0;
  };
  const release = (hit) => {
    // A beat sets free a few small bubbles, or a spray of them.
    const from = vents[here] ?? [3.4, 0.5, 0.5];
    const n = here === SEA ? 1 : 1 + (hit > 0.3);
    for (let i = 0; i < n; i++) {
      const p = live[next++ % live.length];
      p.at = [from[0] + 0.1 * (rng() - 0.5), from[1], from[2] + 0.2 * (rng() - 0.5)];
      p.v = [-0.25 - 0.55 * rng(), 0.55 + 0.5 * rng(), 0.5 * rng()];
      p.r = 0.07 + 0.2 * rng() ** 2 + 0.08 * hit;
      p.age = 0;
      p.life = 5 + 4 * rng();
    }
  };
  w.simulations.push((dt, air) => {
    const { punch } = w.meter.response,
      hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1],
      peak = hit - bed;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    // Finish a crossing if the music stops. At rest each miniature
    // remains in view long enough to read the next horizon in the film.
    rate = mix(stage === 'rest' ? 0.24 : 0.53, 1, w.musicActivity);
    age += dt * rate;
    since += dt * rate;
    born += dt * rate;
    beatAge += dt;
    leapAge += dt;
    if (air.justBeat && beatAge > 0.3) {
      beatAge = 0;
      beats++;
      // One window goes out and two light up; a dolphin leaps.
      on[1 + ((beats * 5) % 12)] = 0.12;
      on[1 + ((beats * 7 + 3) % 12)] = 1.5;
      on[1 + ((beats * 11 + 6) % 12)] = 1.2;
      if (here !== SEA) release(hit);
      if (beats % 3 === 0 && leapAge > 2.6) leapAge = 0;
    }
    for (let i = 1; i < 14; i++) u.lit.value[i] += (on[i] - u.lit.value[i]) * -Math.expm1(-dt * 7);
    u.lit.value[7] = max(u.lit.value[7], 0.9);
    u.lit.value[13] = 0.85;
    for (const p of live) {
      p.age += dt;
      for (let i = 0; i < 3; i++) p.at[i] += dt * p.v[i];
      p.v[0] += dt * (0.02 + 0.1 * sin(p.age * 1.7 + p.life));
      p.v[1] += dt * 0.35 * (0.42 - p.v[1]);
    }
    if (omen.value.y < 0) {
      asked = false;
      spent = 0;
    } else if (!asked && !spent) asked = true;
    if (asked && stage === 'rest' && cargo !== SEA) {
      // Only the ship can be set free. Give her to this bubble if it is new.
      if (here === VILLAGE && born < 1.2) cargo = SEA;
      else long = min(long, 2.5);
    }
    if (stage === 'rest') {
      const ripe = born > (vents[here] ? 5.6 : 3.4) * slow();
      if (asked && cargo === SEA && here !== SEA && born > 6.4) {
        enter('burst');
        spent = 1;
        asked = false;
      } else if (ripe && (age > long || (age > long - 2.5 && peak > 0.26))) enter('fly');
    } else if (stage === 'fly') {
      if (age >= flight * slow()) {
        here = cargo;
        cargo = (here + 1) % 3;
        enter('rest');
        long = (here === SEA ? 8.5 : 10.5) * slow();
        since = age;
        born = 0;
        for (const p of live) p.age = 99;
      }
    } else if (age > sail) {
      enter('rest');
      born = 0;
      cargo = (here + 1) % 3;
      long = 9;
    }
  });

  // Where we stand in a world, a time after we came there.
  const stand = (k, t) => {
    const { eye, at } = places[k],
      v = w.movement.pose;
    const loose = smooth(0, 5, t) * (still?.matches ? 0.35 : 1);
    const a = loose * (0.079 * sin(0.19 * t) + 0.022 * v[4]),
      x = eye[0] - at[0],
      z = eye[2] - at[2],
      r = 1 - loose * 0.045 * (1 - cos(0.17 * t));
    return {
      eye: [
        at[0] + r * (x * cos(a) + z * sin(a)),
        eye[1] + loose * (0.19 * sin(0.24 * t) + 0.09 * v[5]),
        at[2] + r * (z * cos(a) - x * sin(a)),
      ],
      at: [at[0] + 0.12 * loose * v[6], at[1] + 0.08 * loose * v[7], at[2]],
    };
  };
  // Middle and radius of the bubble while it grows.
  const float = (t, wobble) => {
    const { seat, size } = places[here],
      from = vents[here];
    const s = w.time,
      sway = [0.09 * sin(0.61 * s), 0.11 * sin(0.83 * s + 1), 0.06 * cos(0.5 * s)];
    if (!from) return { middle: seat, radius: size };
    const k = glide(t / (4.6 * slow())),
      radius = size * max(0.0001, k) ** 0.8;
    let middle;
    if (here === ISLE) {
      // It hangs on the wand as long as it grows.
      const way = seat.map((x, i) => x - from[i]),
        l = hypot(...way);
      middle = from.map((x, i) => x + (way[i] / l) * radius * mix(0.98, l / size, k));
    } else
      middle = from.map(
        (x, i) => mix(x, seat[i], i === 1 ? k ** 0.7 : k ** 1.4) + (i === 1 ? radius * (1 - k) : 0)
      );
    return { middle: middle.map((x, i) => x + k * wobble * sway[i]), radius };
  };
  // The way of the ship when she is free: past us, and off into the sky.
  const course = (from) =>
    new T.CatmullRomCurve3(
      [
        from,
        [from[0] + 0.35, from[1] + 0.25, from[2] + 1.2],
        [from[0] - 1.6, from[1] + 0.1, 5.2],
        [-1.4, 3.1, 6.4],
        [-6.2, 4.3, 2.6],
        [-7.4, 5.6, -5],
        [0.5, 7.4, -13],
        [13, 11, -24],
        [32, 19, -44],
      ].map((p) => new T.Vector3(...p)),
      false,
      'centripetal'
    );
  let way = null;
  const outerEye = new T.PerspectiveCamera(),
    innerEye = new T.PerspectiveCamera();
  const place = new T.Matrix4(),
    spin = new T.Quaternion(),
    heading = new T.Vector3(),
    point = new T.Vector3(),
    euler = new T.Euler(0, 0, 0, 'YZX');
  let shown = { middle: [0, 0, 0], radius: 1 };

  w.updates.push((t, fraction) => {
    const more = (fraction * rate) / 30,
      s = w.time;
    const later = age + more,
      stay = since + more;
    const { middle, radius } = float(born + more, 1);
    const target = places[cargo],
      scale = places[here].size / reach;
    let view = stand(here, stay),
      R = radius,
      scaled = (scale * radius) / places[here].size;
    let freed = 0,
      hole = 0,
      center = middle;
    spin.identity();
    if (stage === 'fly') {
      const e = glide(later / (flight * slow()));
      const goal = [target.eye, target.at].map((p) =>
        p.map((x, i) => middle[i] + scaled * (x - target.heart[i]))
      );
      const a = view.eye.map((x, i) => x - middle[i]),
        b = goal[0].map((x, i) => x - middle[i]);
      const la = hypot(...a),
        lb = hypot(...b);
      // Equal times bring us equally many times nearer.
      const d = exp(mix(log(la), log(lb), e));
      const dir = lerp(
          a.map((x) => x / la),
          b.map((x) => x / lb),
          smooth(0.15, 1, e)
        ),
        l = hypot(...dir);
      const eye = middle.map((x, i) => x + (dir[i] / l) * d);
      const turned = smooth(0, 0.5, e);
      const look = [view.at, goal[1]].map((p) => {
        const q = p.map((x, i) => x - eye[i]),
          n = hypot(...q);
        return q.map((x) => x / n);
      });
      view = { eye, at: lerp(...look, turned).map((x, i) => x * d + eye[i]) };
      // At the end the film passes over us.
      R *= 1 + 6 * smooth(0.62, 1, e) ** 2;
    }
    if (stage === 'burst') {
      if (!way) way = course(middle);
      hole = 0.02 + 9 * later * later + 4 * later;
      const k = clamp((later - 1.3) / (sail - 3.3));
      const run = k * k * (1.6 - 0.6 * k);
      way.getPoint(run, point);
      freed = smooth(0.2, 2, later);
      center = point.toArray();
      center[1] += -0.18 * sin(3 * later) * exp(-1.4 * later);
      way.getTangent(max(0.001, run), heading);
      const turnTo = smooth(0.8, 3.4, later);
      const ahead = way.getTangent(min(1, run + 0.05));
      let yaw = atan2(-heading.z, heading.x);
      const delta = atan2(-ahead.z, ahead.x) - yaw,
        bank = clamp(2.2 * atan2(sin(delta), cos(delta)), -0.32, 0.32);
      // She turns the short way, by the stern.
      if (yaw > 0) yaw -= 2 * Math.PI;
      euler.set(
        -0.5 * bank * turnTo + 0.05 * sin(1.3 * s),
        yaw * turnTo,
        0.5 * heading.y * turnTo + 0.04 * sin(1.1 * s)
      );
      spin.setFromEuler(euler);
      scaled = mix(scaled, 0.42, smooth(1.5, 6, later)) * (1 - smooth(sail - 2, sail - 0.4, later));
      R = hole > 3.4 ? 0 : radius;
    } else way = null;
    w.view(view.eye, view.at, 40, 1.77);
    shown = stage === 'burst' ? { middle: center, radius: 3 * scaled } : { middle: center, radius: R };

    const { camera } = w;
    const fresh = vents[here] ? smooth(0.12, 0.85, radius / places[here].size) : smooth(0.6, 3, born + more);
    u.bubble.value.set(...middle, R);
    u.inside.value.set(...target.heart, scaled || 1e-4);
    u.hole.value.w = stage === 'burst' ? min(hole, 9) : 0;
    u.phase_.value.set(
      fresh,
      stage === 'burst' ? 1 : 0,
      stage === 'fly' ? 1 - smooth(0.2, 0.6, later / (flight * slow())) : 1 + 2 * exp(-born),
      1
    );
    // The film wears off once we are through.
    if (stage === 'fly') u.phase_.value.w = 1 - smooth(0.78, 0.97, later / (flight * slow()));
    if (here === SEA && stage === 'rest') u.phase_.value.w = smooth(0.4, 2.5, born + more);
    u.which.value = [here, cargo];
    u.burst.value.set(...middle, stage === 'burst' ? later : -1);
    const out = stage === 'fly' ? 1 - smooth(0.3, 0.75, later / (flight * slow())) : 1;
    const there = smooth(0, 3, stay) * out;
    u.weather.value.set(...[SEA, VILLAGE, ISLE].map((k) => (k === here ? there : 0)));
    live.forEach((p, i) => {
      const a = p.age + more,
        grown = smooth(0, 0.6, a) * (1 - smooth(p.life - 0.12, p.life, a));
      u.puffs.value[i].set(...p.at.map((x, j) => x + more * p.v[j]), p.r * grown * out);
    });
    const jump = (leapAge + more) / 1.9;
    u.leap.value.set(
      jump < 1 && !freed ? jump : 0,
      mix(2.6, 6.2, ((beats >> 1) * 0.618) % 1),
      2.4 + 1.2 * ((beats * 0.38) % 1),
      0
    );

    // The ship rides her swell.
    const { mesh, own } = worlds[SEA];
    mesh.rotation.set(
      0.05 * sin(1.1 * s) * (1 - freed),
      0,
      0.045 * sin(0.9 * s + 0.6) + 0.02 * w.meter.response.punch[0]
    );
    mesh.position.y = 0.09 * sin(0.95 * s) * (1 - freed);
    const loaned = cargo === SEA ? freed : 0;
    for (const key of ['key', 'sky', 'ground', 'haze', 'lamp'])
      own[key + 'Ink'].value.set(...lerp(lights[SEA][key], lights[here][key], loaned));
    own.wet.value.x = loaned || (stage === 'burst' && cargo === SEA) ? 0 : 1;

    // The same eye, as seen from within the bubble.
    outerEye.copy(camera);
    outerEye.near = 0.05;
    outerEye.far = 300;
    outerEye.updateProjectionMatrix();
    innerEye.copy(outerEye);
    innerEye.far = 900;
    innerEye.near = 0.1;
    innerEye.updateProjectionMatrix();
    point.copy(camera.position).sub(heading.set(...center));
    const back = spin.clone().invert();
    innerEye.position
      .copy(point.applyQuaternion(back).divideScalar(scaled || 1e-4))
      .add(heading.set(...target.heart));
    innerEye.quaternion.copy(camera.quaternion).premultiply(back);
    for (const eye of [outerEye, innerEye]) eye.updateMatrixWorld();
    u.viewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    worlds[here].own.portal.value.w = 0;
    worlds[cargo].own.portal.value.set(...target.heart, stage === 'burst' ? 0 : R / scaled);
  });

  yield;
  backdrop(w, opalGLSL);
  // Snow over the village, petals round the island, spray over the sea.
  scatter(
    w,
    640,
    /* glsl */ `
    vec3 h=vec3(hash21(vec2(id,1.)),hash21(vec2(id,7.)),hash21(vec2(id,13.)));
    float fall=weather.y+.45*weather.z;
    p=vec3(mix(-9.,10.,fract(h.x+.012*swift*(weather.z*2.+.3))),0.,mix(-6.,11.,h.z));
    p.y=mix(-2.,9.5,fract(h.y-.05*swift*fall*(.6+.7*h.x)))-3.*weather.z;
    p.x+=.35*sin(swift*(.5+h.y)+id);
    p.z+=.2*A.x;
    size=weather.x>0.?.012:mix(.03,.055,weather.z)*(.6+.8*h.y);
    paint=weather.y*vec3(.9,.93,1.1)+weather.z*vec3(1.1,.62,.78)+weather.x*vec3(.5,.7,.8);
    alpha=(.85*weather.y+.75*weather.z+.22*weather.x)*(.6+.4*B.x);
    `,
    {
      points: true,
      glow: false,
      order: 6,
      code: 'uniform vec3 weather;',
      fragment: 'gl_FragColor=vec4(paint,alpha*smoothstep(1.,.35,length(st)));',
    }
  );
  scatter(
    w,
    16,
    /* glsl */ `
    p=puffs[idx].xyz;
    size=puffs[idx].w;
    shape=vec2(1.+.05*sin(3.*clock+id),1.-.05*sin(3.*clock+id));
    if(size<=0.)alpha=0.;
    paint=mix(vec3(1.),ramp(fract(.37*id)),.4);
    `,
    { order: 7, code: 'uniform vec4 puffs[16];', fragment: 'const float tau=6.28318530718;' + puffGLSL }
  );
  // What is left of the film: it flies off as drops.
  scatter(
    w,
    1100,
    /* glsl */ `
    vec3 h=fract(id*vec3(.61803,.75488,.56984));
    float z=2.*h.x-1.,a=tau*h.y;
    vec3 n=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);
    float t=burst.w-.32*acos(clamp(dot(n,normalize(vec3(.5,.6,.62))),-1.,1.))/pi;
    if(burst.w<0.||t<0.||t>2.6){alpha=0.;p=vec3(0.,-90.,0.);}
    else{
      p=burst.xyz+n*(2.05+1.5*(1.-exp(-2.6*t))*(.4+h.z))+vec3(0.,-1.1*t*t,0.);
      size=.014+.03*h.z*h.z;
      paint=mix(vec3(1.),ramp(h.x),.6)*1.5;
      alpha=(1.-smoothstep(.9,2.6,t))*(.5+.5*sin(id+14.*t));
    }
    `,
    { points: true, order: 8, code: 'uniform vec4 burst;' }
  );

  const targets = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(4, 4, {
        samples: 4,
        depthBuffer: true,
        stencilBuffer: false,
        generateMipmaps: false,
      })
  );
  u.outerView.value = targets[0].texture;
  u.innerView.value = targets[1].texture;
  // The shadows of a world do not move, so they are drawn once.
  const casts = worlds.map(({ mesh, own }, i) => {
    const target = new T.WebGLRenderTarget(2048, 2048, { generateMipmaps: false });
    target.depthTexture = new T.DepthTexture(2048, 2048, T.UnsignedIntType);
    const span = [6.4, 13, 7.2][i],
      camera = new T.OrthographicCamera(-span, span, span, -span, 1, 60);
    camera.position.copy(own.keyTo.value).multiplyScalar(30);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld();
    own.shade.value = target.depthTexture;
    own.shadowAt.value
      .makeTranslation(0.5, 0.5, 0.5)
      .multiply(place.makeScale(0.5, 0.5, 0.5))
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
    const scene = new T.Scene();
    scene.add(noCull(mesh.geometry, shader({}, shadeVertex, shadeFragment, { side: T.DoubleSide })));
    return { target, camera, scene, drawn: false };
  });
  w.offstage = [...worlds, ...casts].map(({ scene }) => scene);
  const clear = new T.Color();
  w.prepass = (renderer, width, height) => {
    u.pixelStep.value.set(1 / width, 1 / height);
    const k = min(1, 1440 / height),
      cols = Math.ceil(width * k),
      rows = Math.ceil(height * k);
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    [here, cargo].forEach((i, layer) => {
      const cast = casts[i];
      if (!cast.drawn) {
        cast.drawn = true;
        renderer.setRenderTarget(cast.target);
        renderer.render(cast.scene, cast.camera);
      }
      targets[layer].setSize(cols, rows);
      renderer.setRenderTarget(targets[layer]);
      renderer.render(worlds[i].scene, layer ? innerEye : outerEye);
    });
    renderer.setClearColor(clear, alpha);
  };
  const { dispose } = w;
  w.dispose = () => {
    for (const { target } of casts) {
      target.depthTexture.dispose();
      target.dispose();
    }
    for (const target of targets) target.dispose();
    for (const { mesh } of worlds) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    dispose?.call(w);
  };
  w.hero = () => ({ at: shown.middle, radius: max(0.3, shown.radius) });
  return w;
});
