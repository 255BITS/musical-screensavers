// A dandelion opens at dusk. A gust loosens its seeds, bends the stalk,
// and travels on through the clocks on the far side of the meadow.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth, wrap } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { backdrop, scatter, studio } from './stage.js';
import * as G from './vault-glsl.js';

const { abs, sin } = Math;
const evenings = [
  { airs: [0xff9769, 0x32286d, 0xffb862, 0x635085], rays: [0xc03331, 0xffae1a, 0xfff581], sun: [0.33, 0.16, -1, 0.045] },
  { airs: [0xe67895, 0x242558, 0xffb88e, 0x7160a8], rays: [0x8a2267, 0xf95a62, 0xffeb9e], sun: [-0.36, 0.14, -1, 0.042] },
  { airs: [0xdb9d88, 0x164266, 0xffc389, 0x487b8e], rays: [0xca395d, 0xff812c, 0xffedd1], sun: [-0.31, 0.19, -1, 0.04] },
  { airs: [0xfc8961, 0x181947, 0xff9449, 0x4b459d], rays: [0xd35611, 0xffc82c, 0xfff1cc], sun: [0.37, 0.14, -1, 0.046] },
];

export const vault = gradual(function* (models, seed) {
  const w = studio(models, seed, 'vault', { bloom: 0.125, exposure: 0.92 });
  const { design: v, rng, uniforms: u } = w;
  w.palette([0xffc22e, 0xe36a9b, 0x9cdeff]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const eve = evenings[Math.floor(evenings.length * wrap(0.35 * v[3] + rng(), 1))],
    side = v[4] > 0 ? 1 : -1;

  const own = {
    airs: uniform(eve.airs.map((c) => color(c))),
    sunAt: uniform(new T.Vector4(...eve.sun)),
    wither: uniform(0),
    bed: uniform(new T.Matrix4()),
    rays: uniform(eve.rays.map((c) => color(c))),
    life: uniform(new T.Vector4(1, 0, 1, 0)),
    clock_: uniform(new T.Vector4(0, 0, 0, 1080)),
    wake: uniform(new T.Vector4()),
    wave: uniform(-9),
    again: uniform(1),
    stems: uniform([0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 1))),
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
  add(many(blade(4, 14), G.florets + G.bracts), G.rayVertex, G.rayFragment, 0);
  add(new T.SphereGeometry(1, 40, 16), G.bedVertex, G.rayFragment, 0);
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
    // Leave a clear silhouette around the nearest flower.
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
  add(crowd(blade(2, 5), G.rough), G.rayVertex, G.rayFragment, 0, { ...both, defines: { HERD: 1 } });
  add(crowd(blade(1, 8), 1), G.herdStemVertex, G.herdStemFragment, 0);
  yield;
  scatter(
    w,
    G.herd * 64 + 90,
    G.puffBody + 'paint=mix(vec3(.95,.96,1.),airs[2]*1.6,.4);paint=haze(paint,p);',
    {
      glow: false,
      order: 4,
      code: `uniform vec3 airs[4];uniform float again;uniform vec4 wake,herds[${2 * G.herd}];
    vec3 haze(vec3 c,vec3 p){return mix(c,airs[0]*.8,.5*(1.-exp(-.02*max(0.,8.-p.z))));}`,
      fragment: G.puffFragment,
    },
  );

  // The breeze has a slow natural rhythm. A strong onset can release the
  // ripe seeds early, but never while they are still opening.
  let time = 0,
    lastTime = 0,
    age = 0,
    lastAge = 0,
    gustAt = 18,
    stir = 0;
  w.simulations.push((dt) => {
    lastTime = time;
    lastAge = age;
    const { drive, response } = w.meter,
      active = w.musicActivity ?? 1,
      beat = active * clamp(0.6 * response.punch[0] + 0.4 * response.punch[3]);
    stir += (beat - stir) * -Math.expm1(-(beat > stir ? 7 : 2) * dt);
    const inFlight = smooth(gustAt, gustAt + 1.2, age) * (1 - smooth(23, 27, age));
    const step = dt * (still ? 0.45 : 1) * (0.32 + active * (0.54 + 0.26 * drive)) * (1 - 0.19 * inFlight);
    time += step;
    age += step;
    if (age > 15 && age < gustAt && beat > 0.44) gustAt = age;
    if (age >= 35) {
      age -= 35;
      lastAge -= 35;
      gustAt = 18;
    }
  });
  const p3 = new T.Vector3(),
    turnBy = new T.Euler();
  w.updates.push((_, fraction) => {
    const t = mix(lastAge, age, fraction),
      breeze = mix(lastTime, time, fraction),
      since = t - gustAt,
      wind = smooth(-0.3, 1.2, since) * (1 - smooth(1.2, 4, since)),
      opening = 1 - smooth(6, 10, t) + smooth(27, 33, t),
      petal = 1 - smooth(8, 11, t) + smooth(26, 30, t),
      seeds = smooth(9, 12, t) * (1 - smooth(8, 12, since)),
      spread = smooth(9, 14, t);
    own.wake.value.set(0, Math.max(0, since), wind, breeze);
    own.wave.value = since;
    own.again.value = 1 - smooth(9, 13, since) + smooth(32, 35, t);
    if (t >= 32) own.wake.value.y = 0;
    own.life.value.set(opening, 0, petal, 0.7 * stir);
    own.wither.value = smooth(7, 10, t) * (1 - smooth(24, 27, t));
    clockSeeds.visible = seeds > 0.001;
    Object.assign(own.clock_.value, { x: spread, y: seeds, z: Math.max(0, since) });

    const x = 0.18 * sin(0.62 * breeze + v[7]) + 0.42 * wind,
      y = 0.07 * sin(0.8 * breeze) - 0.13 * wind,
      yaw = 0.23 * sin(0.31 * breeze + v[6]),
      roll = -0.15 * wind + 0.07 * sin(0.9 * breeze);
    turnBy.set(-0.09 - 0.08 * stir, yaw, roll);
    own.bed.value.makeRotationFromEuler(turnBy).scale(p3.setScalar(1.06)).setPosition(x, y, 0);
    // The stem runs from the grass to the back of the flower.
    const [foot, knee, neck, top] = own.stems.value;
    foot.set(1.1 * side, G.ground - 0.2, -1.6, 1);
    knee.set(1.1 * side, -3.2, -1.7, 1);
    p3.set(0, -0.08, -0.08 - 0.3 * petal).applyMatrix4(own.bed.value);
    top.set(p3.x, p3.y, p3.z, 1);
    p3.set(0, -0.9, -2.2).applyMatrix4(own.bed.value);
    neck.set(p3.x, p3.y - 0.7, p3.z, 1);

    // Track a little way into the empty space on the downwind side.
    const follow = smooth(0, 4, since) * (1 - smooth(6, 11, since));
    w.view(
      [0.7 * sin(0.17 * breeze + v[2]) + 0.11 * w.movement.pose[4], 0.15, 12.2 + 1.2 * follow],
      [0.4 + 1.8 * follow, 0.12 + 0.55 * follow, 0],
      32,
      1.45,
    );
    w.focus = w.camera.position.length();
    w.aperture = 1.6;
  });
  w.hero = () => ({ at: [own.stems.value[3].x, own.stems.value[3].y, 0], radius: 2, turn: 0 });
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
