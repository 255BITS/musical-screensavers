import * as T from 'three';
import { random } from './random.js';
import { Currents } from './weather-code.js';
import { silence } from './audio.js';
import { vec } from './craft.js';
import { glowVertex, glowFragment, solidVertex, solidFragment } from './shaders.js';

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
export function world(models, options = {}) {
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
    air = new Currents(models, random(seed));
  const camera = new T.PerspectiveCamera(43, 16 / 9, 0.1, 230);
  const scene = new T.Scene();
  scene.background = color(fog);
  const uniforms = {
    sound: uniform(new T.Vector4()),
    bands: uniform(new Float32Array(12)),
    windShift: uniform(0),
    drift: uniform(new T.Vector2()),
    clock: uniform(0),
    skyLight: uniform(color(sky)),
    bounce: uniform(color(fill)),
    keyLight: uniform(color(light)),
    keyDir: uniform(vec(...dir)),
    fogColor: uniform(color(fog)),
    fogRange: uniform(new T.Vector2(...fade)),
    room: uniform(room),
    viaduct: uniform(0),
    resonance: uniform(new T.Vector2(-20, 0)),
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
    const array = new T.InstancedInterleavedBuffer(new Float32Array(data), 9);
    const g = billboards(data.length / 9, {});
    ['positionWorld', 'tint', 'config'].forEach((key, i) => {
      g.setAttribute(key, new T.InterleavedBufferAttribute(array, 3, i * 3));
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
  let tick = 0,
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
    seed,
    simulations,
    scene,
    camera,
    uniforms,
    material,
    glowMesh,
    point,
    models,
    look,
    animate,
    updates,
    exposure: 1,
    bloom: 0.33,
    focus: 0,
    aperture: 0,
  };
}
