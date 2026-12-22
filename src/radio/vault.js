// Dandelion, dent-de-lion: a yellow flower in a meadow turns out to be the mane of a lion.
// It greys into a clock, a bee sits down on its nose, and it sneezes all its seeds away.
// The next flower to open is a tiger lily. Once in a while the whole meadow wakes up.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth, TAU, wrap } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { Skin } from './hide.js';
import { backdrop, scatter, studio } from './stage.js';
import { eyeAt, lion } from './vault-lion.js';
import * as G from './vault-glsl.js';

const { abs, cos, expm1, PI, sin } = Math;
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);
const ramp = (a, b, x) => ease(clamp((x - a) / (b - a)));
const bump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

// Horizon, height, sunlight, shade; where the sun stands and how large; how the coat is dyed.
const evenings = [
  { airs: [0xffb052, 0x3f86c8, 0xff9a34, 0x4a4a68], sun: [0.34, 0.16, -1, 0.045] },
  { airs: [0xff9444, 0x4a5aa8, 0xff7a2c, 0x5a4460], sun: [-0.4, 0.13, -1, 0.052] },
  { airs: [0xffd880, 0x3fa0b8, 0xffbe50, 0x4a6060], sun: [-0.3, 0.19, -1, 0.04] },
  { airs: [0xff7c38, 0x1c3470, 0xff8436, 0x34345c], sun: [0.4, 0.12, -1, 0.06] },
];
const lions = [
  { rays: [0xe86a00, 0xffb400, 0xffe04a], furs: [0xe2a650, 0x6e3410], iris: 0xf0a020 },
  { rays: [0xd84a10, 0xff8c1a, 0xffc050], furs: [0xdc9a48, 0x662c10], iris: 0xe0b030 },
];
const lilies = [
  { rays: [0xf08a2c, 0xf0582a, 0xffc890], furs: [0xf59a30, 0x0c0605], iris: 0xe8b428 },
  { rays: [0xe8f0a8, 0xf6eef2, 0xffc8dc], furs: [0xe8e4e0, 0x241c20], iris: 0x58b8e8 },
];

// What happens in a life, as a function of its age. T stands still at a cue until a note
// comes, or for a moment at most.
const plays = {
  lion: {
    length: 38,
    cues: [7, 13, 16.6, 22.2],
    awake: [8, 12.6],
    at(T) {
      const shut = bump(13, 14.6, 15, 16.4, T),
        first = ramp(4.6, 7, T) * (1 - ramp(13, 14.6, T)),
        second = ramp(15.3, 17.1, T);
      const itch = bump(19.8, 22.1, 22.22, 22.4, T),
        pop = bump(22.22, 22.32, 22.6, 23.4, T);
      return {
        open: ramp(-1.2, 2.4, T) * (1 - shut),
        out: max2(first, second),
        // Bald, it feels a stubble grow, then all of it.
        rays: 1 - ramp(14.7, 15.5, T) + 0.3 * ramp(28.4, 29.4, T) + 0.7 * ramp(30.4, 32.8, T),
        wither: ramp(13.2, 15, T) * (1 - smooth(24, 25, T)),
        clock: ramp(15, 17, T),
        clockThere: T > 14.4 ? ramp(14.4, 15.2, T) : 0,
        blow: T > 22.25 ? T - 22.25 : 0,
        lids:
          bump(6.8, 7.4, 12.6, 13.4, T) +
          bump(17, 17.6, 40, 41, T) * (1 - 0.72 * itch) * (1 - pop) +
          0.3 * bump(22.9, 23.2, 25, 26, T),
        itch,
        pop,
        yawn: 0.95 * pop + 0.55 * bump(20.4, 20.8, 21, 21.4, T) + 0.7 * bump(21.4, 21.9, 22.1, 22.25, T),
        bee: T > 15.6 && T < 30 ? T - 15.6 : -1,
        crown: bump(23.6, 24.2, 25.6, 26.1, T),
        // Every seed that comes down is a small lion.
        young: T > 23.2 ? T - 25.2 : -9,
        smile: 0.8 * bump(26.6, 27.4, 37, 38, T) + 0.5 * bump(8.5, 10, 12.6, 13.4, T),
        rise: ramp(33.6, 37.8, T),
        shot:
          T < 4
            ? 'field'
            : T < 12.8
              ? 'face'
              : T < 19.6
                ? 'side'
                : T < 22.2
                  ? 'near'
                  : T < 23.6
                    ? 'gust'
                    : T < 25.4
                      ? 'bare'
                      : T < 33.6
                        ? 'cubs'
                        : 'sky',
      };
    },
  },
  lily: {
    length: 25,
    cues: [5.8, 16.6],
    awake: [7.5, 15.5],
    at(T) {
      const yawn = bump(16.6, 17.5, 18.4, 19, T);
      return {
        open: ramp(0.6, 4, T) * (1 - ramp(18.8, 21.4, T)),
        out: ramp(5, 7, T) * (1 - ramp(18.8, 20.6, T)),
        rays: 0,
        wither: 0,
        clock: 0,
        clockThere: 0,
        blow: 0,
        lids: bump(4, 4.5, 18.6, 19.4, T) * (1 - 0.85 * yawn),
        itch: 0.35 * yawn,
        pop: 0,
        yawn,
        bee: T > 9 && T < 17 ? T + 30 : -1,
        crown: 0,
        young: -9,
        smile: 0.7 * bump(8, 10, 16, 16.6, T),
        rise: ramp(20.8, 24.8, T),
        shot: T < 5 ? 'low' : T < 11 ? 'face' : T < 20.8 ? 'side' : 'dusk',
      };
    },
  },
};
function max2(a, b) {
  return a > b ? a : b;
}
// Eye, aim, field of view. The flower stands at the origin.
const shots = {
  field: [[-2.6, -0.9, 15.5], [0.6, 0.25, 0], 34],
  face: [[1.6, 0.45, 11.4], [0, 0.0, 0], 30],
  side: [[-4.2, 0.6, 11.4], [-0.1, 0, 0], 31],
  near: [[2.2, 0.1, 9.6], [0.1, -0.05, 0], 32],
  gust: [[-2.4, -0.6, 16], [1.9, 1.3, 0], 36],
  dusk: [[-1.5, 0.2, 16.5], [1.5, 4.6, 0], 38],
  low: [[3.2, -2.2, 14.6], [0.1, 0.1, 0], 32],
  bare: [[1.3, 0.5, 9.4], [0, 0.3, 0], 27],
  sky: [[-1.5, 0.4, 16.5], [8, 8.2, 0], 38],
  cubs: [[1.2, -0.2, 14.8], [0, -0.95, 0], 34],
  all: [[0, 4, 15.5], [0, 0.25, -8], 42],
};

export const vault = gradual(function* (models, seed) {
  const w = studio(models, seed, 'vault', { bloom: 0.1, exposure: 0.96 });
  const { design: v, rng, uniforms: u } = w;
  w.palette([0xffc22e, 0xff8a4a, 0xbfe0ff]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    live = still ? 0.4 : 1;
  const pick = (n, k) => Math.floor(n * wrap(0.35 * v[k] + rng(), 1));
  const eve = pick(evenings.length, 3),
    kin = pick(2, 5),
    side = v[4] > 0 ? 1 : -1;
  let begins = pick(3, 8) === 0 ? 1 : 0;
  let life = begins,
    when = begins ? 1.6 : 1.4,
    held = 0;
  const of = (n) => (n % 2 ? 'lily' : 'lion');
  const omen = omens(w, {
    rest: 46,
    first: 30,
    rise: 1.2,
    hold: 13.6,
    fall: 1.2,
    ready: () => {
      const [a, b] = plays[of(life)].awake;
      return when > a && when < b;
    },
  });

  const own = {
    airs: uniform(evenings[0].airs.map((c) => color(c))),
    sunAt: uniform(new T.Vector4(0, 0.3, -1, 0.05)),
    kindly: uniform(new T.Vector4(0, 0, 0, 1)),
    mien: uniform(new T.Vector4(0, 0, 0, 1)),
    look: uniform(new T.Vector3(0, 0, 9)),
    lids: uniform(new T.Vector4(0, 0, 0, 0.4)),
    head: uniform(new T.Matrix4()),
    bed: uniform(new T.Matrix4()),
    furs: uniform(Array.from({ length: 6 }, () => new T.Color())),
    rays: uniform(Array.from({ length: 3 }, () => new T.Color())),
    tepals: uniform(Array.from({ length: 3 }, () => new T.Color())),
    life: uniform(new T.Vector4(1, 0, 1, 0)),
    lily: uniform(0),
    throat: uniform(0),
    howl: uniform(0),
    clock_: uniform(new T.Vector4(0, 0, 0, 1080)),
    wake: uniform(new T.Vector4()),
    wave: uniform(-9),
    call: uniform(new T.Vector4(0, 0, 0, 0)),
    sprout: uniform(0),
    room: uniform(0),
    // The clocks of the others, that have to grow again.
    again: uniform(1),
    stems: uniform([0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 1))),
    bee: uniform(new T.Matrix4()),
    hum: uniform(0),
  };
  Object.assign(u, own);
  yield;
  const both = { side: T.DoubleSide, forceSinglePass: true };
  const add = (geometry, vertex, fragment, order, more = both) => {
    const mesh = noCull(geometry, shader(u, vertex, fragment, more), order);
    w.scene.add(mesh);
    return mesh;
  };
  const many = (base, n) => {
    const g = new T.InstancedBufferGeometry();
    g.index = base.index;
    for (const key in base.attributes) g.setAttribute(key, base.attributes[key]);
    g.instanceCount = n;
    return g;
  };
  const blade = (nx, ny) => new T.PlaneGeometry(2, 1, nx, ny).translate(0, 0.5, 0);
  backdrop(w, G.skyGLSL);
  add(new T.PlaneGeometry(1, 1, 60, 50), G.landVertex, G.landFragment, 0);
  add(many(blade(1, 5), still ? 4000 : 10000), G.grassVertex, G.grassFragment, 1);
  yield;
  const parts = yield* lion();
  const face = [
    add(parts.skin, G.skinVertex, G.skinFragment, 0),
    add(parts.coat, G.coatVertex, G.coatFragment, 0),
  ];
  yield;
  const mane = add(many(blade(4, 14), G.florets + G.bracts), G.rayVertex, G.rayFragment, 0),
    base = add(new T.CircleGeometry(1, 40), G.bedVertex, G.rayFragment, 0);
  const lily = add(many(blade(18, 44), 6), G.lilyVertex, G.lilyFragment, 0);
  add(new T.PlaneGeometry(1, 1, 16, 44), G.stemVertex, G.stemFragment, 0);
  const clockSeeds = add(many(seedMesh(), G.seeds), G.seedVertex, G.seedFragment, 6, {
    ...both,
    transparent: true,
  });
  clockSeeds.onBeforeRender = (renderer) => {
    own.clock_.value.w = (renderer.getRenderTarget() || renderer.domElement).height;
  };
  yield;

  // The others.
  const stand = new Float32Array(4 * G.herd),
    habit = new Float32Array(4 * G.herd),
    herds = [];
  const land = (x, z) => G.ground + 0.55 * sin(x * 0.11 + 1) * sin(z * 0.09) + 0.13 * Math.max(0, -z - 8);
  for (let i = 0; i < G.herd; i++) {
    const k = (i + 0.5) / G.herd,
      z = 1.6 - 38 * k ** 1.2,
      wide = 9 - 0.66 * z;
    let x = ((i * 0.618034 + 0.31 * v[6]) % 1) * 2 - 1;
    x = (x < -1 ? x + 2 : x) * wide;
    let size = (0.5 + 0.5 * rng() ** 1.5) * (z > -3 ? 0.8 : 1);
    const tall = 2.6 + 1.9 * rng(),
      seen = (j) => {
        const d = 15.5 - stand[4 * j + 2];
        return [stand[4 * j] / d, (stand[4 * j + 1] - 4) / d, stand[4 * j + 3] / d];
      };
    // No face stands before another, as we see them, and none before the first of them.
    let free = false;
    for (let tries = 0; tries < 60 && !free; tries++) {
      if (tries) x = wrap(x + 0.618034 * wide + wide, 2 * wide) - wide;
      const near = z > 0 ? 5.4 : z > -13 ? 4.4 : 0;
      if (abs(x) < near) x = (x < 0 ? -1 : 1) * (near + 0.35 * abs(x));
      const d = 15.5 - z,
        at = [x / d, (land(x, z) + tall - 4) / d, size / d];
      free = Math.hypot(at[0], at[1] + 0.26) > 0.17 + 1.6 * at[2];
      for (let j = 0; j < i && free; j++) {
        const [a, b, r] = seen(j);
        free = Math.hypot(a - at[0], b - at[1]) > (tries < 30 ? 2 : 1.4) * (at[2] + r);
      }
    }
    if (!free) size = 0.001;
    stand.set([x, land(x, z) + tall, z, size], 4 * i);
    habit.set(
      [0.9 * (rng() - 0.5) - 0.02 * x, -0.12 + 0.25 * (rng() - 0.5), i % 3 === 1 ? 1 : 0, rng()],
      4 * i,
    );
    herds.push(new T.Vector4().fromArray(stand, 4 * i), new T.Vector4().fromArray(habit, 4 * i));
  }
  u.herds = uniform(herds);
  const crowd = (base, per, at = stand, how = habit) => {
    const g = many(base, (at.length / 4) * per);
    g.setAttribute('stand', new T.InstancedBufferAttribute(at, 4, false, per));
    g.setAttribute('habit', new T.InstancedBufferAttribute(how, 4, false, per));
    return g;
  };
  const low = yield* lion(false);
  const pride = add(crowd(low.skin, 1), G.skinVertex, G.skinFragment, 0, { ...both, defines: { HERD: 1 } });
  add(crowd(blade(2, 5), G.rough), G.rayVertex, G.rayFragment, 0, { ...both, defines: { HERD: 1 } });
  add(crowd(blade(1, 8), 1), G.herdStemVertex, G.herdStemFragment, 0);
  // The young ones, who only come when the seeds have been sown. x, height, z, size.
  const places = [
    [-2.7, -2.35, 0.9, 0.52],
    [2.75, -2.05, 0.4, 0.57],
    [0.35, -3.1, 1.9, 0.44],
    [-5.0, -1.75, -0.8, 0.55],
    [5.3, -2.75, 1.0, 0.48],
    [-6.2, -3.3, 1.6, 0.42],
    [6.9, -1.35, -1.8, 0.52],
    [-8.4, -2.0, -1.4, 0.5],
  ].map(([x, y, z, r]) => [side * x + 0.3 * (rng() - 0.5), y + 0.35 * (rng() - 0.5), z, r]);
  const cubStand = new Float32Array(places.flat()),
    cubHabit = new Float32Array(
      places.flatMap((_, i) => [0.5 * (rng() - 0.5), -0.16 + 0.1 * (rng() - 0.5), 0, (i + 0.4 * rng()) / 8]),
    );
  const young = [
    [crowd(parts.skin, 1, cubStand, cubHabit), G.skinVertex, G.skinFragment],
    [crowd(blade(2, 6), G.rough, cubStand, cubHabit), G.rayVertex, G.rayFragment],
    [crowd(blade(1, 8), 1, cubStand, cubHabit), G.herdStemVertex, G.herdStemFragment],
  ].map(([g, vertex, fragment]) => {
    const own_ = { ...u, wake: own.call };
    const mesh = noCull(g, shader(own_, vertex, fragment, { ...both, defines: { HERD: 1, CUB: 1 } }), 0);
    mesh.visible = false;
    w.scene.add(mesh);
    return mesh;
  });
  yield;
  scatter(
    w,
    G.herd * 64 + 90,
    G.puffBody + 'paint=mix(vec3(.95,.96,1.),airs[2]*1.6,.4);paint=haze(paint,p);',
    {
      glow: false,
      order: 4,
      code: `uniform vec3 airs[4];uniform float again,room;uniform vec4 wake,herds[${2 * G.herd}];
    vec3 haze(vec3 c,vec3 p){return mix(c,airs[0]*.8,.5*(1.-exp(-.02*max(0.,8.-p.z))));}`,
      fragment: G.puffFragment,
    },
  );
  // The nearest of them have real fur: every third hair of the first one.
  const down = new T.InstancedBufferGeometry(),
    hairs = parts.coat.attributes.foot.data,
    { stride } = hairs,
    few = Math.floor(hairs.count / 3),
    rows = new Float32Array(few * stride);
  for (let i = 0; i < few; i++)
    rows.set(hairs.array.subarray(3 * i * stride, (3 * i + 1) * stride), i * stride);
  const sparse = new T.InstancedInterleavedBuffer(rows, stride);
  down.index = parts.coat.index;
  down.setAttribute('position', parts.coat.attributes.position);
  for (const [name, a] of Object.entries(parts.coat.attributes))
    if (name !== 'position')
      down.setAttribute(name, new T.InterleavedBufferAttribute(sparse, a.itemSize, a.offset));
  down.instanceCount = few;
  const fluffy = (one, defines, more) => {
    const mesh = noCull(
      down,
      shader(
        { ...u, ...more, stand: uniform(one[0]), habit: uniform(one[1]) },
        G.coatVertex,
        G.coatFragment,
        {
          ...both,
          defines: { HERD: 1, ONE: 1, ...defines },
        },
      ),
      0,
    );
    mesh.visible = false;
    w.scene.add(mesh);
    return mesh;
  };
  const vec = (list, i) => new T.Vector4().fromArray(list, 4 * i);
  for (let i = 0; i < places.length; i++)
    young.push(fluffy([vec(cubStand, i), vec(cubHabit, i)], { CUB: 1 }, { wake: own.call }));
  const front = [];
  for (let i = 0; i < G.herd && front.length < 9; i++)
    if (!herds[2 * i + 1].z) front.push(fluffy([herds[2 * i], herds[2 * i + 1]]));
  yield;
  const insect = beeMesh();
  const bee = [
    add(insect.body, G.beeVertex, G.beeFragment, 0),
    add(insect.wings, G.beeVertex, G.beeFragment, 7, { ...both, transparent: true, depthWrite: false }),
  ];
  yield;

  // Springs that the music strikes.
  const now = {
    when,
    jaw: 0,
    nod: 0,
    stir: 0,
    pupil: 0.4,
    ears: 0,
    sway: 0,
    blink: 9,
    gx: 0,
    gy: 0,
    roar: 0,
  };
  let last = { ...now },
    bed = 0,
    since = 9,
    wait = 3,
    target = [0, 0],
    lastShot = null,
    shotAge = 9,
    from = null,
    view = null,
    regrow = -9,
    dyed = -1;
  const calls = { roar: 9, count: 0 };
  w.simulations.push((dt) => {
    last = { ...now };
    const { response, drive, mid } = w.meter;
    const hit = 0.6 * response.punch[0] + 0.4 * response.punch[3],
      struck = hit - bed > 0.18 && since > 0.36;
    bed += (hit - bed) * -expm1(-3 * dt);
    since = struck ? 0 : since + dt;
    calls.roar += dt;
    const play = plays[of(life)],
      party = omen.value.x > 0;
    const cue = play.cues.find((c) => when <= c && when + dt > c);
    if (party) {
      // The hero watches the others.
    } else if (cue !== undefined && !struck && held < 1.1) held += dt;
    else {
      held = 0;
      when += dt * (still ? 0.7 : 1 + 0.3 * drive);
    }
    if (when > play.length) {
      life++;
      when = -0.6;
      now.when = last.when = when;
      begins = -1;
    }
    now.when = when;
    const [a, b] = play.awake,
      awake = when > a - 1 && when < b + 1;
    const go = (key, goal, rate) => (now[key] += (goal - now[key]) * -expm1(-rate * dt));
    if (struck) {
      now.stir = Math.min(1, now.stir + 0.55);
      calls.count++;
      now.sway += (rng() - 0.5) * 0.3;
      target = [1.3 * (rng() - 0.5), 0.7 * (rng() - 0.45)];
      if (awake && hit > 0.42 && calls.roar > 3.2) calls.roar = 0;
    }
    go('stir', 0, 2.6);
    go('sway', 0, 1.2);
    // A roar: a breath in, then out.
    const r = calls.roar;
    go('roar', awake && r < 1.9 ? smooth(0, 0.25, r) * (1 - smooth(1.2, 1.9, r)) : 0, 14);
    go('jaw', awake ? 0.3 * clamp(1.5 * mid - 0.3 + 0.5 * response.punch[1]) : 0, 11);
    go('nod', struck ? 1.4 : 0, struck ? 20 : 5);
    go('pupil', 0.4 + 0.1 * (1 - drive) + 0.14 * response.punch[1], 5);
    go('ears', struck ? 1 : 0, struck ? 25 : 6);
    go('gx', target[0], 4);
    go('gy', target[1], 4);
    now.blink += dt;
    if (now.blink > wait) {
      now.blink = 0;
      wait = 2.4 + 2.6 * rng();
    }
  });

  // The lions stay as they are, for the whole meadow wears their coat.
  const coat = lions[kin],
    f = own.furs.value;
  f[0].set(coat.furs[0]);
  f[4].set(0xfff2de);
  own.rays.value.forEach((c, i) => c.set(coat.rays[i]));
  const dye = (n) => {
    if (n === dyed) return;
    dyed = n;
    const lily = lilies[(kin + (n >> 1)) % 2],
      tiger = of(n) === 'lily';
    f[1].set(coat.furs[1]);
    f[2].set(lily.furs[0]);
    f[3].set(lily.furs[1]);
    f[5].set(tiger ? lily.iris : coat.iris);
    own.tepals.value.forEach((c, i) => c.set(lily.rays[i]));
  };
  const cast = (n) => evenings[wrap(eve + n, 4)];
  const a4 = new T.Vector4(),
    mat = new T.Matrix4(),
    turnBy = new T.Euler(),
    tmp = new T.Color(),
    p3 = new T.Vector3();
  const beeSpot = new T.Vector3(),
    beeTurn = new T.Euler(0, 0, 0, 'YXZ');

  w.updates.push((_, fraction) => {
    const lerp = (key) => mix(last[key], now[key], fraction),
      time = live * w.time,
      age = lerp('when'),
      kind = of(life),
      s = plays[kind].at(age);
    dye(life);
    const tiger = kind === 'lily' ? 1 : 0;
    // The air changes while we look at the sky.
    const e0 = cast(life),
      e1 = cast(life + 1),
      turn = s.rise * s.rise;
    own.airs.value.forEach((c, i) => c.set(e0.airs[i]).lerp(tmp.set(e1.airs[i]), turn));
    own.sunAt.value.fromArray(e0.sun).lerp(a4.fromArray(e1.sun), turn);
    const { x: party, y: since_ } = omen.value,
      show = party > 0 ? since_ : 0;
    const roarAll = bump(6.2, 6.6, 8.6, 9.2, show) * (0.55 + 0.45 * lerp('stir')),
      heads = party > 0 ? smooth(1.4, 4.6, show) * (1 - smooth(13.6, 15.6, show)) : 0,
      gust = Math.max(0, show - 9.7);
    own.wake.value.set(heads, gust, Math.max(roarAll, bump(9.6, 9.75, 10.1, 10.6, show)), time);
    own.wave.value = party > 0 ? show - 6.2 : -9;
    for (const mesh of young) mesh.visible = s.young >= 0;
    own.sprout.value = Math.max(0, s.young);
    own.room.value = ramp(-2, 0.4, s.young) * (1 - s.rise);
    own.call.value.set(
      ramp(1.1, 2.6, s.young),
      calls.count,
      s.young > 3.2 ? clamp(1.3 * lerp('stir') + 0.5 * lerp('jaw')) : 0,
      time,
    );
    if (party > 0) regrow = w.time + (show < 9 ? -9 : 0);
    own.again.value = smooth(1, 6, w.time - regrow) + (party > 0 && show > 9 ? 1 : 0);
    pride.visible = heads > 0.001;
    for (const mesh of front) mesh.visible = pride.visible;

    const roar = Math.max(lerp('roar') * (party > 0 ? 0 : 1), 0.9 * roarAll);
    own.life.value.set(s.open, s.out, s.rays * (1 - tiger), clamp(lerp('stir') * 0.6 + roar) * s.open);
    own.kindly.value.set(tiger, 0, s.wither, still ? 0.5 : 1);
    own.lily.value = tiger ? 1 : 0;
    own.throat.value = s.out;
    own.howl.value = roar;
    mane.visible = base.visible = !tiger;
    lily.visible = !!tiger;
    clockSeeds.visible = s.clockThere > 0 && !tiger;
    Object.assign(own.clock_.value, { x: s.clock, y: s.clockThere, z: s.blow });

    // How the flower stands and nods.
    const wind = 0.05 * sin(0.9 * time) + 0.03 * sin(1.7 * time + 1),
      awake = s.out * s.lids,
      kick = s.pop * 0.42 - 0.2 * s.itch;
    const x = 0.16 * sin(0.45 * time + v[7]) + 0.35 * lerp('sway'),
      y = 0.07 * sin(0.8 * time) - 0.07 * lerp('nod') - 0.3 * s.pop;
    const yaw = 0.24 * sin(0.33 * time + v[6]) * (1 - s.itch) + 0.25 * lerp('gx') * awake,
      pitch =
        -0.05 +
        0.09 * lerp('nod') * awake +
        kick -
        0.16 * roar -
        0.2 * s.crown +
        0.14 * bump(1, 2, 5.6, 7, s.young) +
        0.1 * (1 - s.out),
      roll = wind + 0.14 * lerp('sway') + 0.09 * sin(0.5 * time) * awake;
    turnBy.set(pitch, yaw, roll);
    const sizeOf = tiger ? 1.02 : 1.06;
    own.bed.value.makeRotationFromEuler(turnBy).scale(p3.setScalar(sizeOf)).setPosition(x, y, 0);
    // The head waits behind the disc, small and in the dark.
    const out = s.out,
      back = tiger ? mix(-1.25, 0.2, out) : mix(-1.25, 0, out),
      grown = tiger ? mix(0.42, 1.12, out) : mix(0.8, 1.2, out);
    own.head.value.copy(own.bed.value).multiply(mat.makeScale(grown, grown, grown).setPosition(0, 0, back));
    const hidden = out < 0.004;
    face.forEach((mesh) => (mesh.visible = !hidden));

    const blink = now.blink < 0.22 ? sin((PI * now.blink) / 0.22) : 0;
    const wide = s.lids * (1 - blink * (s.itch > 0.05 || s.pop > 0.01 ? 0 : 1)) * (1 - 0.3 * roar);
    own.lids.value.set(wide, wide, clamp(s.smile + 0.4 * roar), lerp('pupil'));
    const jaw = clamp(Math.max(s.yawn, roar, lerp('jaw') * (1 - s.itch) * out));
    own.mien.value.set(
      jaw,
      clamp(s.itch + 0.35 * roar),
      0.35 * lerp('ears') + 0.9 * s.itch + 0.5 * roar + 0.25 * sin(0.7 * time) * 0.4,
      out,
    );

    // The bee: a wide round, the nose, and off in a daze.
    const b = s.bee,
      visit = b >= 0 && !(party > 0);
    bee.forEach((mesh) => (mesh.visible = visit));
    const goal = p3.set(3.2 * lerp('gx'), 2.2 * lerp('gy') + 0.3, 7);
    if (visit) {
      const near = kind === 'lion' ? ramp(1.6, 3.9, b) : 0,
        off = kind === 'lion' ? smooth(6.62, 8.6, b) : 0;
      const far = 1 - near,
        q = 1.25 * b;
      const nose = p3.set(0, 0.03, 1.2).applyMatrix4(own.head.value);
      const spin = off * 9;
      beeSpot.set(
        nose.x + far * (2.5 * cos(q) + 1.2 * cos(2.3 * q)) + off * (2.3 + 0.7 * cos(spin)),
        nose.y + far * (1.1 + 1.0 * sin(1.7 * q)) + 0.02 * sin(9 * b) * near + off * (0.9 + 0.8 * sin(spin)),
        nose.z + far * (1.2 + 0.9 * sin(q)) + off * (2.0 + 0.5 * sin(spin)),
      );
      if (kind === 'lion') {
        const gone = smooth(9.5, 13, b);
        beeSpot.x += 9 * gone + 7 * side * (1 - smooth(0, 1.8, b));
        beeSpot.y += 4 * gone;
      } else {
        const come = smooth(39, 41, b) * (1 - smooth(45, 47, b));
        beeSpot.x += (1 - come) * 9 * side;
        beeSpot.y += (1 - come) * 3;
      }
      beeTurn.set(
        0.25 * near - 0.5 * off,
        mix(1.2 * sin(q) + 1.4, 1.35, near) + spin,
        0.3 * sin(3 * q) * far + 0.8 * off * sin(7 * b),
      );
      const landed = near * (1 - off);
      own.bee.value
        .makeRotationFromEuler(beeTurn)
        .scale(p3.setScalar(0.6))
        .setPosition(beeSpot.x, beeSpot.y, beeSpot.z);
      own.hum.value = w.time * mix(1, 0.05, landed);
      goal.copy(beeSpot).applyMatrix4(mat.copy(own.head.value).invert());
      if (goal.z < 1.0) goal.z = 1.0;
    }
    if (s.young > 0) goal.lerp(p3.set(1.6 * lerp('gx'), -2.6, 4.5), bump(1, 2, 5.6, 7, s.young));
    if (s.crown > 0) goal.lerp(p3.set(0.25, 5, 3.4), s.crown);
    if (party > 0) goal.lerp(p3.set(3.4 * sin(0.9 * show), 0.2, 5), bump(2, 3, 6, 7, show));
    own.look.value.copy(goal);

    // The stem runs from the grass to the back of the flower.
    const [foot, knee, neck, top] = own.stems.value;
    foot.set(1.1 * side, G.ground - 0.2, -1.6, 1);
    knee.set(1.1 * side, -3.2, -1.7, 1);
    p3.set(0, -0.12, -0.72).applyMatrix4(own.bed.value);
    top.set(p3.x, p3.y, p3.z, 1);
    p3.set(0, -0.9, -2.2).applyMatrix4(own.bed.value);
    neck.set(p3.x, p3.y - 0.7, p3.z, 1);

    // The camera goes from one place to the next, and never quite stops.
    const name = party > 0 && show < 15 ? 'all' : s.shot;
    if (name !== lastShot) {
      from = view;
      lastShot = name;
      shotAge = w.time;
    }
    const ride = name === 'sky' || name === 'dusk' ? 5 : name === 'gust' ? 2.6 : name === 'all' ? 4.6 : 4.2;
    const go = from ? ease(clamp((w.time - shotAge) / (ride * (still ? 1.7 : 1)))) : 1;
    const [eye, aim, fov] = shots[name],
      flip = [name === 'all' || name === 'sky' ? 1 : side, 1, 1];
    const goalView = [eye.map((c, i) => c * flip[i]), aim.map((c, i) => c * flip[i]), fov];
    view = from
      ? goalView.map((c, i) => (i === 2 ? mix(from[2], c, go) : c.map((d, j) => mix(from[i][j], d, go))))
      : goalView;
    // A new life starts under the sky it was left with.
    const drift = [
      0.55 * sin(0.21 * time + v[2]) + 0.1 * w.movement.pose[4],
      0.2 * sin(0.17 * time + v[1]),
      0.35 * sin(0.13 * time),
    ];
    w.view(
      view[0].map((c, i) => c + drift[i]),
      view[1],
      view[2],
      1.5,
    );
    w.focus = w.camera.position.length();
    w.aperture = party > 0 ? 0.6 : 2.2;
  });
  w.hero = () =>
    lastShot === 'sky' || lastShot === 'dusk' || omen.value.x > 0
      ? null
      : { at: [own.stems.value[3].x, own.stems.value[3].y, 0], radius: 2, turn: 0 };
  return w;
});

function seedMesh() {
  const position = [],
    index = [];
  const strip = (kind, n) => {
    const from = position.length / 3;
    for (let i = 0; i <= n; i++) position.push(-1, i / n, kind, 1, i / n, kind);
    for (let i = 0; i < n; i++) {
      const a = from + 2 * i;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  strip(-1, 4);
  strip(0, 1);
  for (let k = 1; k <= G.hairs; k++) strip(k, 2);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

// It flies along z.
function beeMesh() {
  const body = new Skin(),
    wings = new Skin();
  const egg = (c, r, matter, n = 18) =>
    body.grid(n, n, (a, b) => {
      const t = PI * a,
        d = [sin(t) * cos(TAU * b), cos(t), sin(t) * sin(TAU * b)];
      return {
        p: d.map((x, i) => c[i] + x * r[i]),
        n: d.map((x, i) => x / r[i]),
        joint: [0, 0, 0, matter],
        paint: [0, 0, 0, 0],
      };
    });
  egg([0, -0.02, -0.3], [0.17, 0.165, 0.27], 0, 24);
  egg([0, 0.02, 0.02], [0.155, 0.15, 0.16], 1);
  egg([0, 0, 0.22], [0.115, 0.115, 0.1], 2);
  for (const s of [1, -1]) {
    egg([0.075 * s, 0.03, 0.265], [0.05, 0.065, 0.05], 2, 12);
    body.tube(
      [
        [0.04 * s, 0.09, 0.29],
        [0.07 * s, 0.2, 0.36],
        [0.1 * s, 0.2, 0.46],
      ],
      () => 0.009,
      8,
      5,
      [0, 0, 0, 2],
      [0, 0, 0, 0],
    );
    for (const z of [0.1, 0.0, -0.1])
      body.tube(
        [
          [0.1 * s, -0.08, z],
          [0.2 * s, -0.12, 1.5 * z],
          [0.2 * s, -0.24, 1.9 * z],
        ],
        (k) => 0.014 - 0.007 * k,
        6,
        5,
        [0, 0, 0, 2],
        [0, 0, 0, 0],
      );
    for (const [phase, long, back] of [
      [0, 0.55, 0.18],
      [0.6, 0.38, 0.42],
    ])
      wings.grid(10, 6, (a, b) => {
        const wide = 0.13 * Math.sqrt(sin(PI * Math.min(1, 0.06 + 0.94 * a ** 0.8))) * (2 * b - 1);
        return {
          p: [s * (0.05 + long * a), 0.12 + 0.05 * a, 0.02 - back * a + wide],
          n: [0, 1, 0],
          joint: [1, s, phase, 3],
          paint: [0, 0, 0, 0],
        };
      });
  }
  const bake = (skin) => {
    const g = skin.bake();
    g.deleteAttribute('paint');
    return g;
  };
  return { body: bake(body), wings: bake(wings) };
}
