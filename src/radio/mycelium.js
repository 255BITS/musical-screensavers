import * as T from 'three';
import { gradual, spend } from '../gradual.js';
import { clamp, mix, smooth } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { inflateSync } from 'three/addons/libs/fflate.module.js';
import { omens } from './dream.js';
import { studio } from './stage.js';
import { bones, depths, side } from './mycelium-bones.js';
import { grow } from './mycelium-grow.js';
import { sporesIn } from './mycelium-spores.js';
import { Veins } from './mycelium-veins.js';
import * as G from './mycelium-glsl.js';
import { script } from './mycelium-words.js';

const { abs, cos, exp, log, PI, sin } = Math;
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);

// Light of the living, and the low light that lies on the wet stone.
const looks = [
  { inks: [0x8dff1a, 0x7a3cff, 0xff4a10], moon: 0xa9b8d2 },
  { inks: [0xff5a12, 0x8a2cff, 0xb8ff30], moon: 0x9fbcc4 },
  { inks: [0x7a2cff, 0xff2a6a, 0x9cff2a], moon: 0xb4b2c8 },
];
const unit = 10,
  long = 1.44;
// How much of its height each bone keeps. The large ones would stand too far out of the earth.
const stand = [0.85, 0.72, 0.72, 0.8, 0.95, 0.75, 0.95, 0.95];

// Eight scanned bones, side by side in one picture.
function reliquary() {
  const packed = inflateSync(Uint8Array.from(atob(bones), (c) => c.charCodeAt(0))),
    data = new Uint8Array(packed.length);
  for (let k = 0; k < 8; k++)
    for (let y = 0; y < side; y++)
      for (let x = 0, sum = 0; x < side; x++) {
        sum = (sum + packed[(k * side + y) * side + x]) & 255;
        data[((k >> 2) * side + y) * 4 * side + (k % 4) * side + x] = sum;
      }
  const map = new T.DataTexture(data, 4 * side, 2 * side, T.RedFormat);
  map.needsUpdate = true;
  return map;
}

export const mycelium = gradual(function* (models, seed) {
  const w = studio(models, seed, 'mycelium', { bloom: 0.16, exposure: 1.75 });
  const { design: v, rng, uniforms: u } = w;
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const pick = (n, k) => Math.floor(n * ((((0.35 * v[k] + rng()) % 1) + 1) % 1));
  const look = looks[pick(looks.length, 3)],
    folds = 5 + pick(4, 5),
    hand = v[4] > 0 ? 1 : -1;
  const wide = PI / folds;
  w.palette(look.inks);
  yield;

  const wall = { depthTest: false, depthWrite: false };
  const target = (x, y, options = {}) =>
    new T.WebGLRenderTarget(x, y, {
      type: T.HalfFloatType,
      depthBuffer: false,
      wrapS: T.RepeatWrapping,
      wrapT: T.MirroredRepeatWrapping,
      ...options,
    });
  const across = 768;
  const mips = { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter };
  // The network of now, and the one before it.
  const strands = [0, 1].map(() => target(2048, across)),
    ground = target(2048, across, mips),
    laces = [0, 1].map(() => target(2048, across, { type: T.HalfFloatType })),
    agents = [0, 1].map(() =>
      target(G.agentsWide, G.agentsWide, {
        type: T.FloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
      }),
    ),
    skulls = reliquary(),
    shift = target(256, 128),
    mixed = target(2048, across, { count: 2, ...mips }),
    last = target(2048, across, mips); // The light of the one before
  const own = {
    tile: uniform(new T.Vector4(long, wide, 0, 0)),
    flow: uniform(0),
    strands: uniform(strands[0].texture),
    strands2: uniform(strands[1].texture),
    ground: uniform(ground.texture),
    lace: uniform(laces[0].texture),
    agents: uniform(agents[0].texture),
    round_: uniform(0),
    bones: uniform(skulls),
    bonesAt: uniform(Array.from({ length: G.bonesMost }, () => new T.Vector4())),
    bonesOf: uniform(Array.from({ length: G.bonesMost }, () => new T.Vector4())),
    bend: uniform(new T.Vector2()),
    shift: uniform(shift.texture),
    fog: uniform(0.02),
    relief: uniform(mixed.textures[0]),
    light: uniform(mixed.textures[1]),
    light2: uniform(last.texture),
    old: uniform(new T.Vector4(-99, 0, 0, 0)),
    make: uniform(new T.Vector4(rng(), rng(), rng(), rng())),
    inks: uniform(look.inks.map((c) => color(c))),
    surge: uniform(new T.Vector4()),
    moon: uniform(color(look.moon)),
    moonAt: uniform(new T.Vector3(0.6, 0.3, 0.5).normalize()),
    front: uniform(new T.Vector4(0, -9, 0, 0)),
    // Rings of light on their way out: place, strength
    rings: uniform(Array.from({ length: G.ringsMost }, () => new T.Vector2(-99, 0))),
    unit: uniform(unit),
    pixel: uniform(0.001),
  };
  Object.assign(u, own);
  yield;

  // Bones. Faces look out along the radius, crowns to the middle. The largest lies
  // across one of the mirrors.
  {
    const laid = [];
    const lay = (kind, size, angle, y) => {
      const reach = size * (kind > 5 ? 0.6 : 0.55);
      for (let tries = 0; tries < 60; tries++) {
        const x = long * rng(),
          y_ = y ?? wide * (0.12 + 0.76 * rng());
        const free = laid.every(([a, b, c]) => {
          const d = Math.abs(((x - a + 1.5 * long) % long) - 0.5 * long);
          return Math.hypot(d, y_ - b) > 0.86 * (c + reach);
        });
        if (!free) continue;
        const i = laid.push([x, y_, reach]) - 1;
        own.bonesAt.value[i].set(x, y_, kind, size);
        own.bonesOf.value[i].set(angle, depths[kind] * stand[kind], 0.014, 0);
        return;
      }
    };
    const big = 0.23 + 0.03 * rng(),
      edge = rng() < 0.5 ? 0 : wide,
      lord = 1 + Math.floor(3 * rng()),
      page = rng() < 0.5 ? 4 : 5;
    // Those on a mirror are seen from the front: a drill, a bison or a raven, and an ibex or a horse.
    lay(lord, big * [0, 1.08, 1.4, 1.1][lord], PI / 2, edge);
    lay(page, big * 1.05, PI / 2, wide - edge);
    lay(0, 0.17, PI / 2 + 0.9 * (rng() - 0.5));
    lay(9 - page, 0.15, PI / 2 + 1.6 * (rng() - 0.5));
    lay(1 + (lord % 3), 0.12, 6.28 * rng());
    for (let i = 0; i < 4; i++) lay(6 + (i % 2), 0.13 + 0.04 * rng(), 6.28 * rng());
  }
  yield;

  // The living, drawn from above into a tile of its own.
  const net = new Veins(),
    kin = pick(3, 7);
  // Over bones a vein can only spread thin.
  const lean = (x, y) => {
    let k = 1;
    for (let i = 0; i < G.bonesMost; i++) {
      const { x: a, y: b, w: size } = own.bonesAt.value[i],
        d = abs(((((x - a) % long) + 1.5 * long) % long) - 0.5 * long);
      if (size) k = Math.min(k, mix(0.34, 1, smooth(0.5 * size, 0.85 * size, Math.hypot(d, y - b))));
    }
    return k;
  };
  const plan = () =>
    grow({
      long,
      wide,
      rng,
      lean,
      gap: 0.042,
      trunks: 3 + pick(3, 6),
      vein: (width, r) => net.vein(kin, width, r),
    });
  const veinScene = new T.Scene(),
    flatCamera = new T.Camera();
  const veinMaterial = shader(u, G.veinVertex, G.veinFragment, {
    ...wall,
    transparent: true,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
  });
  const ribbons = ({ corners, faces }) => {
    const g = new T.InstancedBufferGeometry(),
      data = new T.InterleavedBuffer(corners, 8);
    g.instanceCount = 3;
    g.setIndex(new T.BufferAttribute(faces, 1));
    g.setAttribute('position', new T.InterleavedBufferAttribute(data, 2, 0));
    g.setAttribute('way', new T.InterleavedBufferAttribute(data, 2, 2));
    g.setAttribute('self', new T.InterleavedBufferAttribute(data, 4, 4));
    return g;
  };
  let grown;
  for (const work = plan(); ;) {
    const { done, value } = work.next();
    if (done) {
      grown = value;
      break;
    }
    yield;
  }
  const veins = noCull(ribbons(grown), veinMaterial);
  veinScene.add(veins);
  yield;
  const wallMesh = (fragment, more = {}) => {
    const scene = new T.Scene();
    scene.add(noCull(new T.PlaneGeometry(2, 2), shader(u, G.screenVertex, fragment, { ...wall, ...more })));
    return scene;
  };
  const bake = wallMesh(G.groundFragment),
    lay = wallMesh(G.shiftFragment),
    blend = wallMesh(G.mixFragment, { glslVersion: T.GLSL3 }),
    ember = wallMesh(G.lastFragment),
    sow = wallMesh(G.sowFragment),
    walk = wallMesh(G.walkFragment),
    fade = wallMesh(G.fadeFragment);
  const drops = new T.Scene(),
    crowd = new T.BufferGeometry();
  crowd.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * G.agentsWide ** 2), 3));
  const dots = new T.Points(
    crowd,
    shader(u, G.dropVertex, G.dropFragment, {
      ...wall,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    }),
  );
  dots.frustumCulled = false;
  drops.add(dots);
  w.offstage = [veinScene, bake, lay, blend, ember, sow, walk, fade, drops];
  w.scene.add(noCull(new T.PlaneGeometry(2, 2), shader(u, G.landVertex, G.landFragment), -10));
  yield;

  // Spores: a little dust always, and clouds of it where the network dies.
  sporesIn(w, unit);
  u.ground_ = uniform(0);
  u.wither = uniform(new T.Vector4(0, 0, -1, 0));
  u.settling = uniform(0);

  const omen = omens(w, {
    rest: 40,
    first: 24,
    rise: 4.5,
    hold: 7,
    fall: 5,
    ready: () => w.musicActivity > 0.55 && act === 'reign' && age > 3,
  });

  // The first shot glides up to the largest skull.
  const hero = own.bonesAt.value[0],
    nth = 2 * Math.floor(folds * rng()) + (hero.y > 0 ? 1 : 0);
  let before = 0,
    away = hero.x - log(0.6) - 0.1, // How far the picture has been pulled out, as a logarithm
    turn = nth * wide - 0.36 * hand,
    reach = away - 0.15,
    wave = away - 9,
    waveSize = 0,
    waveAge = 0,
    act = 'creep',
    born = 0, // Seconds since the spores began to leave the dying threads, 0 while there are none
    fell = -1, // Seconds since they began to settle again
    swiftThen = 0,
    grave = 0, // From how far out they rise
    age = 0,
    lift = 0,
    stoop = 0,
    settled = 9, // Seconds down there: the camera lags behind what it is asked
    beat = 0,
    bed = 0, // The low notes of the last seconds, that a beat stands out from
    calm = 0,
    struck = w.foresight.struck,
    flow = 0,
    driftTime = 0,
    coming = null,
    next = null,
    old = null; // The network before this one
  const rings = Array.from({ length: G.ringsMost }, () => ({ at: -99, age: 99, force: 0 }));
  let title;
  const writing = () => u.wordsTake.value.z > 0 || title.words.due;
  const step = (dt) => {
    const { foresight } = w,
      { low, drive } = w.movement;
    age += dt;
    const slow = still ? 0.4 : 1;
    // Soft attack, long tail.
    const hit = clamp(0.8 * low + 0.5 * drive, 0, 1.6) * w.musicActivity;
    beat += (hit - beat) * -Math.expm1(-dt * (hit > beat ? 7 : 1.3));
    flow += dt * slow * (mix(0.2, 0.55, w.musicActivity) + 0.9 * beat);
    // Leave the growing edge alive in silence, but slow the drift across
    // the floor. Integrate the phase so a change of input cannot jump it.
    driftTime += dt * slow * mix(0.14, 1, w.musicActivity);
    // The pull and the turn all but rest while the title is there, or it would
    // shrink and slide out of reading.
    const moving = slow * mix(0.12, 1, w.musicActivity) * (1 - 0.88 * u.wordsTake.value.z);
    away += dt * moving * mix(0.022, 0.05, lift) * (1 + 0.6 * beat);
    turn += dt * moving * hand * (act === 'creep' ? 0.022 : 0.035);
    bed += (hit - bed) * -Math.expm1(-dt * 0.9);
    calm += dt;
    if (hit > bed + 0.12 && calm > 0.45) {
      // The next one takes over the ring that has long gone out.
      const ring = rings.reduce((a, b) => (b.age > a.age ? b : a));
      Object.assign(ring, {
        at: away - mix(1.2, 2, lift),
        age: 0,
        force: clamp(0.35 + 1.5 * (hit - bed), 0, 1.1),
      });
      calm = 0;
    }
    for (const ring of rings) {
      ring.age += dt;
      ring.at += dt * 1.05 * slow;
    }
    if (foresight.struck !== struck) {
      struck = foresight.struck;
      wave = away - 1.6;
      waveSize = foresight.blow;
      waveAge = 0;
    }
    waveAge += dt;
    wave += dt * 0.9;
    waveSize *= exp(-dt * 0.35);
    if (act === 'creep') {
      reach += dt * (0.06 + 0.05 * beat);
      const call = foresight.until < 5 && age > 9;
      // We stay low while the title grows.
      if (!writing() && (age > 11 || call)) [act, age] = ['rise', 0];
    } else if (act === 'rise') {
      reach += dt * (0.12 + 0.3 * smooth(1, 6, age) + 0.2 * beat);
      if (age > 11) [act, age] = ['reign', 0];
    } else if (act === 'reign') {
      reach = Math.max(reach + dt * 0.35, away + 1);
      if (age > 24 && omen.value.y < 0) {
        [act, age] = ['fade', 0];
      }
    } else if (act === 'fade') {
      if (!old && !next) {
        coming ??= plan();
        const take = () => {
          const { done, value } = coming.next();
          next = done ? value : null;
          return { done };
        };
        if (spend({ next: take }, 3)) coming = null;
      }
      if (next && age > 1.5) {
        // From here on the new one grows from the middle outwards, through what is left of the old.
        old = { geometry: veins.geometry, light: 1 };
        veins.geometry = ribbons(next);
        next = null;
        reach = away - 2.9;
      }
      if (old) reach = Math.min(reach + dt * 0.4, away - 0.15);
      if (age > 11 && old && reach > away - 0.2) [act, age] = ['creep', 0];
    }
    if (old) {
      // It glows on, a little lower, until the new one is there.
      old.light += (0.62 - old.light) * -Math.expm1(-dt / 5);
      if (reach > away + 3) {
        old.geometry.dispose();
        old = null;
      }
    }
    const up =
      act === 'rise'
        ? ease(clamp(age / 11))
        : act === 'reign'
          ? 1
          : act === 'fade'
            ? 1 - ease(clamp((age - 1) / 10))
            : 0;
    // A title brings us back down to the ground to read it, and then we rise again.
    stoop = clamp(stoop + dt * (writing() ? 1 / 4.5 : -1 / 7));
    lift = up * (1 - ease(stoop));
    settled = lift < 0.02 ? settled + dt : 0;
  };
  w.updates.push((t) => {
    const dt = clamp(t - before, 0, 0.1);
    before = t;
    step(dt);
    const { pose } = w.movement,
      sway = still ? 0.3 : 1;
    own.tile.value.z = away;
    own.flow.value = flow;
    own.surge.value.set(0.5 + 0.9 * beat + 0.45 * lift, omen.value.x, lift, 0);
    own.front.value.set(reach, away - 99, wave, 0.8 * waveSize * smooth(0, 0.4, waveAge));
    own.old.value.set(old ? reach - 0.9 : -99, old ? 1 : 0, old?.light ?? 0, 0);
    // They rise where the network is dying just now, and when that is over, settle.
    const swift = u.swift.value;
    if (act === 'fade') {
      born += dt;
      fell = -1;
      grave = clamp((old ? reach : -9) - away, -1.2, 0.5);
    } else if (born > 0) {
      if (fell < 0) [fell, swiftThen] = [0, swift];
      born += dt;
      fell += dt;
      // The last has gone out long before this.
      if (fell > 16) [born, fell] = [0, -1];
    }
    rings.forEach(({ at, age, force }, i) =>
      own.rings.value[i].set(
        at,
        force * smooth(0, 0.3, age) * (1 - smooth(1.6, 3.4, age)) * (still ? 0.5 : 1),
      ),
    );
    u.wither.value.set(born, grave, fell, swiftThen);
    u.settling.value = fell > 0.1 ? (swift - swiftThen) / fell : 0;
    // Low among the stones at first, looking to where the light comes from. Then up,
    // over a pit that has no bottom, and once in a while the pit turns inside out.
    const k = lift,
      inside = omen.value.x,
      drift = sway * sin(0.13 * driftTime),
      high = exp(mix(log(0.39 + 0.04 * drift), log(2.1), k)),
      out = mix(1, 0.42, k) * (1 + 0.04 * sway * pose[5] * mix(0.12, 1, w.musicActivity)),
      b = turn + hand * mix(0.26 + 0.05 * drift, PI, k),
      far = mix(0.56, 0.12, k);
    const slope = k * mix(0.72, -0.7, inside);
    own.tile.value.w = u.ground_.value = slope;
    own.bend.value.set(
      hand * k * (0.22 + 0.14 * sin(0.21 * driftTime) + 0.08 * inside),
      k * mix(0.36, -0.26, inside),
    );
    own.fog.value = mix(1.1, 0.022, k);
    // The low light always comes from beyond one shoulder of the picture, along everything wet.
    own.moonAt.value.set(cos(turn + 1.25 * hand), mix(0.55, 0.62, k), sin(turn + 1.25 * hand)).normalize();
    own.moon.value.set(look.moon).multiplyScalar(mix(2.5, 1, k));
    w.view(
      [unit * out * cos(turn), unit * (high + slope * out), unit * out * sin(turn)],
      [unit * far * cos(b), unit * (mix(0.02, 0, k) + slope * far), unit * far * sin(b)],
      mix(38, 50, k),
      1.6,
    );
    w.aperture = 8 * (1 - k);
  });
  // Only while we are down over flat ground can writing on it be read.
  title = script(w, () => settled > 3.5, models.nets['growth-mycelium'], () => veins.geometry.attributes.position.data.array);
  // The threads take thirty steps a second, whatever the screen does.
  let due = 0;
  w.simulations.push(() => (due = Math.min(due + 1, 3)));
  let baked = false;
  const draw = (renderer, scene, to) => {
    renderer.setRenderTarget(to);
    renderer.render(scene, flatCamera);
  };
  const swap = (renderer, pair, key, scene) => {
    draw(renderer, scene, pair[1]);
    pair.reverse();
    own[key].value = pair[0].texture;
  };
  w.prepass = (renderer, width, height) => {
    own.pixel.value = (2 * Math.tan((w.camera.fov * PI) / 360)) / height;
    const { autoClear } = renderer;
    renderer.autoClear = true;
    if (!baked) {
      draw(renderer, bake, ground);
      draw(renderer, sow, agents[0]);
      draw(renderer, lay, shift);
      for (const empty of [...laces, strands[1], last]) draw(renderer, new T.Scene(), empty);
      baked = true;
    }
    const tone = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha();
    renderer.setClearColor(0, 0);
    draw(renderer, veinScene, strands[0]);
    if (old) {
      const now = veins.geometry;
      veins.geometry = old.geometry;
      draw(renderer, veinScene, strands[1]);
      veins.geometry = now;
      draw(renderer, ember, last);
    }
    draw(renderer, blend, mixed);
    title.prepass(renderer, flatCamera);
    for (; due; due--) {
      own.round_.value = (own.round_.value + 1) % 4096;
      swap(renderer, agents, 'agents', walk);
      swap(renderer, laces, 'lace', fade);
      renderer.autoClear = false;
      draw(renderer, drops, laces[0]);
      renderer.autoClear = true;
    }
    renderer.setClearColor(tone, alpha);
    renderer.autoClear = autoClear;
  };
  const { dispose } = w;
  w.dispose = () => {
    old?.geometry.dispose();
    title.dispose();
    for (const t of [...strands, ground, shift, skulls, mixed, last, ...laces, ...agents]) t.dispose();
    dispose?.call(w);
  };
  w.hero = () => (lift > 0.9 ? { at: [0, 0, 0], radius: unit * 1.1, turn } : null);
  return w;
});
