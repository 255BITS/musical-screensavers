import * as T from 'three';
import { NeuralAtlas } from './neural.js';
import { gradual } from './gradual.js';
import { random } from './random.js';
import { Take } from './score.js';
import { Currents } from './weather-code.js';
import { Strokes } from './radio/stroke.js';
import { resting as foresight } from './radio/foresight.js';
import { silence } from './audio.js';
import { Gaits } from './radio/gaits.js';
import { vec } from './craft.js';
import { glowVertex, glowFragment, solidVertex, solidFragment } from './shaders.js';

const resting = new Strokes();
export const uniform = (value) => ({ value });
export function shader(uniforms, vertexShader, fragmentShader, extra = {}) {
  return new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...extra });
}
export function billboards(count, fields) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [key, [data, size]] of Object.entries(fields)) {
    g.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(data), size));
  }
  g.instanceCount = count;
  return g;
}
export const additive = { transparent: true, blending: T.AdditiveBlending, depthWrite: false };
export function noCull(geometry, material, order = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}
const ten = (fn) => Array.from({ length: 10 }, fn);
export function color(rgb, brightness = 1) {
  return new T.Color(rgb).multiplyScalar(brightness);
}
export const world = gradual(function* (models, options = {}) {
  // Unpacking the weights of a generator takes a while, and a scene uses many.
  for (const name in options.fields) {
    models.nets[name];
    yield;
  }
  const {
    sky = 0xaac7ff,
    fill = 0x5969a5,
    light = 0xffd6bc,
    dir = [-0.48, 0.87, 0.4],
    fog = 0x435d96,
    fade = [16, 42],
    room = 0,
  } = options;
  const seed = options.seed ?? 735,
    air = new Currents(models, random(seed)),
    take = new Take(models, seed);
  const rng = random(seed ^ 0x29eb5);
  const layout = models.nets.village.sample(rng, 0.22);
  const director = models.nets.flight.sample(rng, 0.24);
  const camera = new T.PerspectiveCamera(43, 16 / 9, 0.1, 230);
  const scene = new T.Scene();
  scene.background = color(fog);
  const atlas = options.fields ? new NeuralAtlas(models.nets, options.fields, seed) : null;
  const uniforms = {
    ...(typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA ? { muteLamp: uniform(0) } : {}),
    expressRow: uniform(0),
    ...atlas?.uniforms,
    voices: uniform(null),
    sound: uniform(new T.Vector4()),
    strike: uniform(new T.Vector4()),
    chase: uniform(new T.Vector4()),
    grade: uniform(new T.Vector2()),
    bands: uniform(new Float32Array(12)),
    windShift: uniform(0),
    drift: uniform(new T.Vector2()),
    clock: uniform(0),
    skyLight: uniform(color(sky, 1 + layout[1] * 0.15)),
    bounce: uniform(color(fill, 1 + layout[6] * 0.18)),
    keyLight: uniform(color(light, 1 + layout[2] * 0.17)),
    keyDir: uniform(vec(dir[0] + 0.091 * layout[5], dir[1], dir[2] + 0.112 * layout[7])),
    fogColor: uniform(color(fog)),
    fogRange: uniform(new T.Vector2(fade[0], fade[1] * (1 + 0.19 * layout[0]))),
    room: uniform(room),
    viaduct: uniform(0),
    localPos: uniform(ten(() => new T.Vector4(0, 0, 0, 1))),
    localTint: uniform(ten(() => new T.Vector4(0, 0, 0, 0))),
  };
  const material = shader(uniforms, solidVertex, solidFragment);
  const glow = shader(uniforms, glowVertex, glowFragment, additive);
  const updates = [],
    simulations = [];
  function point(index, x, y, z, tint, power, range = 6, flame = 0) {
    const c = color(tint, power);
    uniforms.localTint.value[index].set(c.r, c.g, c.b, flame);
    return uniforms.localPos.value[index].set(x, y, z, 1 / (range * range));
  }
  function glowMesh(data) {
    const array = new T.InstancedInterleavedBuffer(new Float32Array(data), 10);
    const g = billboards(data.length / 10, {});
    ['positionWorld', 'tint', 'config'].forEach((key, i) => {
      g.setAttribute(key, new T.InterleavedBufferAttribute(array, key === 'config' ? 4 : 3, i * 3));
    });
    return noCull(g, glow, 5);
  }
  function look(eye, focus, fov = 43) {
    camera.position.set(...eye);
    camera.lookAt(...focus);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  // One step is done before the first picture, so that this already shows what
  // the simulations set up. Without it a disc or a camera leaps in frame two.
  let tick = -1,
    previousTravel = -0.17 / 30,
    previousFall = -0.93 / 30;
  function animate(t, aspect) {
    const m = this.music || silence;
    const end = Math.floor(t * 30 + 0.0001);
    if (typeof MIDWINTER_QA !== 'undefined' && !MIDWINTER_QA && end > tick + 5) tick = end - 5;
    for (; tick < end; tick++) {
      const sample = typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA && window.testMusic;
      previousTravel = air.travel;
      previousFall = air.fall;
      air.advance(1 / 30, sample ? sample((tick + 1) / 30 + (this.audioOffset || 0)) : m);
      for (const fn of simulations) fn(1 / 30, air, (tick + 1) / 30);
    }
    take.advance(t, air);
    const accent = air.accent,
      c = accent.code;
    const strength = 1 + 0.27 * take.score[11];
    uniforms.strike.value.set(
      accent.body * strength,
      accent.glint * strength,
      c[8],
      accent.strength * strength * Math.max(0, 1 - 0.68 * accent.phase)
    );
    uniforms.chase.value.set(accent.phase, 0.5 + 0.46 * c[9], 0.113 + 0.053 * c[7], c[10]);
    uniforms.grade.value.set(take.score[10], take.shot[10]);
    uniforms.sound.value.set(m.bass, m.mid, m.high, air.pulse);
    for (let i = 0; i < 12; i++) {
      uniforms.bands.value[i] = m.detail?.[i] ?? (i < 3 ? m.bass : i < 8 ? m.mid : m.high);
    }
    uniforms.windShift.value = air.wind;
    // Snowfall and trails move between physics samples. Frame timestamps
    // may straddle either side of a tick even at a nominal 30 Hz.
    const fraction = Math.max(0, Math.min(1, t * 30 - tick));
    uniforms.drift.value.set(
      previousTravel + (air.travel - previousTravel) * fraction,
      previousFall + (air.fall - previousFall) * fraction
    );
    uniforms.clock.value = t;
    camera.aspect = aspect;
    for (const fn of updates) fn(t, fraction);
  }
  return {
    air,
    take,
    // A scene with contacts (src/radio/contact.js) puts them here.
    touch: null,
    dispose() {
      this.touch?.dispose();
    },
    atlas,
    layout,
    director,
    generate: atlas
      ? function (renderer) {
          atlas.compute(renderer, this);
        }
      : null,
    seed,
    simulations,
    scene,
    camera,
    uniforms,
    material,
    glowMesh,
    stroke: resting,
    foresight,
    point,
    models,
    gaits: new Gaits(models.gaits, seed),
    look,
    // The scene has just moved to another shot (src/melt.js).
    melt(seconds = 1.1) {
      this.melting = seconds;
    },
    animate,
    updates,
    exposure: 1,
    bloom: 0.33,
    focus: 0,
    aperture: 0,
  };
});
