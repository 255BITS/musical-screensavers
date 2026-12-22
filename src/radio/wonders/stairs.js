import * as T from 'three';
import { studio, stageGLSL, backdrop, scatter } from '../stage.js';
import { omens } from '../dream.js';
import { noCull, shader, uniform, color, billboards, additive } from '../../world.js';
import { TAU, clamp, mix, random, smooth, wrap } from '../../random.js';
import { Mason, post, stuff } from './stairs-mason.js';
import { staircase, tribar, falls, islands, settle } from './stairs-works.js';
import { airGLSL, wallVertex, wallFragment, shadowFragment, seaFragment } from './stairs-stone.js';
import { gradual } from '../../gradual.js';

// Hours of the day over the same sea. The first three colors are for accents.
const hours = [
  {
    dyes: [0x18a7a5, 0xff7a59, 0xffc45e],
    sky: [0x2b2a78, 0x8a5aa8, 0xffa27c],
    sun: [0xffb27a, 1],
    sea: [0x0e2f5e, 0x2f8aa0],
    stone: [0xf0a98c, 0xc9697a],
    tile: [0x0f8f97, 0x1b4f9c],
    stars: 0.35,
  },
  {
    dyes: [0x4c7dff, 0xb58cff, 0xffc873],
    sky: [0x060a26, 0x142a63, 0x3f63a8],
    sun: [0xb9cdff, 0.8],
    sea: [0x04102f, 0x1d5a92],
    stone: [0x8e9bd6, 0x5a5fae],
    tile: [0x1b3fae, 0x0d8f9f],
    stars: 1,
  },
  {
    dyes: [0x17b890, 0xf25f5c, 0xffe08a],
    sky: [0x1f7fb5, 0x79b8d8, 0xffcdb4],
    sun: [0xffe6cc, 0.95],
    sea: [0x08435f, 0x2fa6a6],
    stone: [0xf3d3c6, 0xd98f7c],
    tile: [0xd9573f, 0x1c8a86],
    stars: 0,
  },
  {
    dyes: [0xff6f91, 0x3fc7c2, 0xffc75f],
    sky: [0x23104f, 0x7b2a78, 0xf08a72],
    sun: [0xffb890, 0.95],
    sea: [0x1a1048, 0x3f6fa0],
    stone: [0xd9c3dc, 0x8f78b8],
    tile: [0x178f98, 0xc93f73],
    stars: 0.5,
  },
];
const works = [staircase, tribar, falls];
const crowdLimit = 6;
const gaze0 = Math.PI / 4,
  rise0 = Math.asin(1 / Math.sqrt(3));

export const stairs = gradual(function* (models, seed) {
  const w = studio(models, seed, 'stairs', { bloom: 0.105, exposure: 0.98 });
  const v = w.design;
  const rng = random(seed ^ 0x57a125);
  const dyes = w.palette(...hours.map((h) => h.dyes));
  const hour = hours.find((h) => h.dyes === dyes);
  // A visit can be the mirror image of another.
  const hand = v[8] + 0.4 * v[5] < 0 ? -1 : 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const u = w.uniforms;
  const omen = omens(w, { rest: 52, first: 24, rise: 1, hold: 17, fall: 1 });

  const vec = (...a) => new T.Vector3(...a);
  const fourths = () => Array.from({ length: crowdLimit }, () => new T.Vector4());
  const low = 0.52 + 0.12 * v[9];
  const sun = vec(-0.42, low, 0.72).normalize();
  if (hand < 0) sun.set(sun.z, sun.y, sun.x);
  Object.assign(u, {
    sunDir: uniform(sun),
    sunColor: uniform(color(hour.sun[0], hour.sun[1])),
    skyTop: uniform(color(hour.sky[0])),
    skyDim: uniform(color(hour.sky[1])),
    skyLow: uniform(color(hour.sky[2])),
    seaDeep: uniform(color(hour.sea[0])),
    seaPale: uniform(color(hour.sea[1])),
    stoneA: uniform(color(hour.stone[0])),
    stoneB: uniform(color(hour.stone[1])),
    tileA: uniform(color(hour.tile[0])),
    tileB: uniform(color(hour.tile[1])),
    lampColor: uniform(color(0xffb04a)),
    lanternTint: uniform(color(0xffa94d)),
    starry: uniform(hour.stars),
    disc: uniform(new T.Vector4(-hand * (0.86 + 0.16 * v[6]), 0.46 + 0.1 * v[7], 0.36 + 0.06 * v[4], 1)),
    gaze: uniform(vec(1, 1, 1).normalize()),
    frame: uniform(new T.Vector4()),
    level: uniform(0),
    aim: uniform(vec()),
    mirrored: uniform(0),
    flash: uniform(0),
    bared: uniform(0),
    splash: uniform(0),
    risen: uniform(1),
    lampPower: uniform(1),
    plunge: uniform(15),
    shade: uniform(null),
    toShade: uniform(new T.Matrix4()),
    lantern: uniform(fourths()),
    who: uniform(fourths()),
    ahead: uniform(fourths()),
    above: uniform(Array.from({ length: crowdLimit }, () => vec(0, 1, 0))),
    glow: uniform(new Float32Array(20)),
    robes: uniform(
      Array.from({ length: crowdLimit }, (_, i) => color([dyes[0], dyes[1], dyes[2]][i % 3], 0.9)),
    ),
    quay: uniform(new T.Vector4()),
    mirrorImage: uniform(null),
    picture: uniform(null),
  });

  // The order of the buildings, and with it the opening, is the director's.
  const first = Math.floor(clamp(0.5 + 0.42 * v[4] + 0.2 * v[11] + 0.25 * (rng() - 0.5), 0, 0.999) * 3);
  const order = [0, 1, 2].map((i) => (first + i * (v[10] < 0 ? 2 : 1)) % 3);
  const vertex = wallVertex(false),
    fragment = `${stageGLSL}${wallFragment(false)}`;
  const layered = (mesh, layer) => {
    mesh.layers.set(layer);
    w.scene.add(mesh);
    return mesh;
  };
  const sides = { side: T.DoubleSide, forceSinglePass: true };
  const standing = (geometry, own, shadows = true) => {
    const uniforms = { ...u, ...own };
    const meshes = [layered(noCull(geometry, shader(uniforms, vertex, fragment, sides)), 1)];
    if (shadows)
      meshes.push(
        layered(
          noCull(geometry, shader(uniforms, vertex, shadowFragment, { ...sides, colorWrite: false })),
          3,
        ),
      );
    return { meshes, uniforms };
  };
  const cast = [];
  for (const k of order) {
    yield;
    const raw = yield* works[k](rng, hand, v);
    yield;
    const work = yield* settle(raw, hand);
    const own = {
      tilt: uniform(new T.Matrix3()),
      pivot: uniform(vec(...work.pivot)),
      built: uniform(0),
      hover: uniform(0),
      wheel: uniform(new T.Vector4()),
      remote: uniform(0),
      grid: uniform(work.grid.texture),
      gridMin: uniform(vec(...work.grid.min)),
      gridSize: uniform(vec(...work.grid.size)),
    };
    if (work.wheel) own.wheel.value.set(hand > 0 ? work.wheel[2] : work.wheel[0], work.wheel[1], 0, hand);
    const { meshes } = standing(work.geometry, own);
    meshes.push(layered(halos(u, own, work.halos), 2));
    if (work.early) meshes.push(layered(spray(u, own, work), 2));
    const folk = crowd(u, own, work.travellers, rng);
    folk.forEach((mesh, i) => layered(mesh, [1, 3, 2][i]));
    folk.forEach((mesh) => (mesh.geometry.instanceCount = work.crowd));
    cast.push({ ...work, own, meshes, folk });
  }
  yield;
  // Distant islands give the sea its size.
  const far = islands(rng, hand);
  yield;
  const blank = new T.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  blank.needsUpdate = true;
  standing(
    far.geometry(),
    {
      tilt: uniform(new T.Matrix3()),
      pivot: uniform(vec()),
      built: uniform(1),
      hover: uniform(0),
      wheel: uniform(new T.Vector4()),
      remote: uniform(1),
      grid: uniform(blank),
      gridMin: uniform(vec()),
      gridSize: uniform(vec(1, 1, 1)),
    },
    false,
  );
  const sea = new T.PlaneGeometry(130, 130).rotateX(-Math.PI / 2);
  layered(
    noCull(
      sea,
      shader(
        u,
        'varying vec3 site;void main(){site=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
        stageGLSL + seaFragment,
      ),
      1,
    ),
    2,
  );
  layered(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        u,
        'void main(){gl_Position=vec4(position.xy,1.,1.);}',
        `${stageGLSL}${airGLSL}void main(){gl_FragColor=vec4(skyAt(screenAt()),1.);}`,
        { depthWrite: false },
      ),
      2,
    ),
    2,
  );
  // Fireflies over the gardens. A high note wakes them.
  scatter(
    w,
    150,
    `
    float t=.05*clock+id*.618,rise=fract(t+.1*A.x);
    float a=id*2.4+.3*sin(.4*clock+id),r=2.+6.*fract(id*.754)+.8*B.x;
    p=vec3(r*cos(a)+.5*sin(clock*.7+id),.3+6.5*rise+.3*sin(clock+id*3.),r*sin(a)+.5*cos(clock*.6+id));
    size=.055+.03*D.x;
    paint=mix(dye[2],vec3(1.,.86,.55),.5);
    alpha=falloff(rise)*(.2+.5*lightBand(idx)+1.3*glintHit.z)*(.55+.45*sin(clock*2.1+id*7.));
  `,
  ).layers.set(2);
  stage(w, u);

  // The performance. Steps wait for the beat, then all go up together.
  const play = {
    act: 0,
    beats: 0,
    prior: 0,
    foot: 0,
    stride: 1,
    since: 0,
    bed: 0,
    still: 0,
    show: -1,
    shows: 0,
    swing: [0, 0],
    glow: u.glow.value,
  };
  let turning = -1;
  const swing = { now: 0, last: 0 };
  const glow = play.glow;
  const place = (i) => cast[wrap(i, cast.length)];
  place(0).own.built.value = 1;
  // Out, a look around, and back with a snap. When the building changes,
  // there is time for one to go under and the next to rise.
  const outward = calm ? 5 : 3.4;
  const gone = () => (play.shows ? 5.4 : 2.5);
  const back = calm ? 5 : 3;
  const angleAt = (t) => {
    if (t < 0) return 0;
    if (t < outward) return smooth(0, outward, t);
    t -= outward + gone();
    if (t < 0) return 1;
    const k = clamp(t / back);
    return 1 - k * k * k * (4 - 3 * k);
  };
  w.simulations.push((dt) => {
    const { punch, mass } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    const here = place(play.act);
    const n = here.nodes.length;
    const onset = hit - play.bed > 0.1 && play.since > 0.24;
    play.bed += (hit - play.bed) * -Math.expm1(-dt * 5);
    play.since += dt;
    play.still += dt;
    play.prior = play.foot + play.stride;
    swing.last = swing.now;

    // Show the trick on a peak, or when it is time.
    const busy = omen.value.y >= 0 || turning >= 0;
    const patience = play.shows ? 13 : 9;
    const peak = hit - play.bed > 0.36 - 0.3 * smooth(patience, patience + 12, play.still);
    if (play.show < 0 && !busy && play.still > patience && (peak || play.still > patience + 12)) {
      play.show = 0;
      // Keep one direction even if another building comes home.
      play.swing = here.swing;
    }
    if (play.show >= 0) {
      const before = play.show;
      play.show += dt;
      const change = outward + 0.5;
      if (play.shows && before < change && play.show >= change) {
        play.act++;
        play.foot = 0;
        play.stride = 1;
        play.prior = 1;
        u.splash.value = 1;
      }
      if (play.show > outward + gone() + back) {
        play.show = -1;
        play.shows++;
        play.still = 0;
        u.flash.value = u.splash.value = 1;
      }
    }
    swing.now = angleAt(play.show);
    // Nobody steps into the void. They wait at the edge until the two ends
    // are about to meet, and cross while the gap closes under them.
    const spacing = n / here.crowd;
    const brink = wrap(play.foot + 1 - here.brink, spacing) === 0;
    const closing = play.show > outward + gone() + back - 1.15;
    const shut = play.show > 0.3 && !closing;
    const slow = brink && play.show >= 0 ? 0.95 : here.travellers === 'pilgrim' ? 0.42 : 0.5;
    const landing = play.stride < 0.8;
    play.stride = Math.min(1, play.stride + dt / slow);
    const land = () => {
      for (let i = 0; i < here.crowd; i++) glow[1 + wrap(play.foot + i * spacing, n)] = 1.15;
    };
    for (let i = 0; i < glow.length; i++) glow[i] *= Math.exp(-dt * 2.1);
    if (landing && play.stride >= 0.8) {
      play.foot++;
      land();
      play.foot--;
    }
    if (play.stride >= 1 && (onset || play.since > 0.8)) {
      play.since = 0;
      if (brink && shut) land();
      else {
        play.foot++;
        play.stride = 0;
      }
    }
    u.flash.value *= Math.exp(-dt * 2.4);
    u.splash.value *= Math.exp(-dt * 1.1);

    cast.forEach(({ own }) => {
      const here_ = own === here.own;
      own.built.value = clamp(own.built.value + (here_ ? dt / 3.1 : -dt / 1.5));
      own.wheel.value.z += here_ ? dt * (0.7 + 0.9 * mass[0]) * -1 : 0;
    });
    // Gravity turns only while the trick is out of sight.
    if (omen.value.y >= 0 && turning < 0 && play.show < 0 && omen.value.y < 4) turning = 0;
    else if (turning >= 0) {
      turning += dt;
      if (turning > 17) {
        turning = -1;
        play.still = 0;
      }
    }
  });

  const p = vec(),
    q = vec(),
    y = vec(),
    f = vec(),
    axis = vec(1, 1, 1).normalize(),
    turn = new T.Matrix4();
  // A place along a route, s in steps.
  const spot = (work, list, s, on, up, way) => {
    const n = list.length;
    const i = Math.floor(s),
      k = wrap(i, n);
    const a = list[k],
      b = list[(k + 1) % n];
    const leap = list === work.nodes && k === work.brink ? 1 : 0;
    const t = s - i;
    const deep = leap * (smooth(work.early ? 0 : 0.42, work.early ? 0.4 : 0.98, t) - t);
    for (let j = 0; j < 3; j++) {
      const reach = b.p[j] + leap * work.gap[j] - a.p[j];
      on.setComponent(j, a.p[j] + reach * t - leap * work.gap[j] * (deep + t));
      way.setComponent(j, reach);
      up.setComponent(j, mix(a.up[j], b.up[j], smooth(0.2, 0.8, t)));
    }
    up.normalize();
  };
  const thirds = (c) => smooth(0.8, 3.6, c) + smooth(6.6, 9.4, c) + smooth(12.4, 15.2, c);
  w.updates.push((time, fraction) => {
    const here = place(play.act);
    const { own } = here;
    // Turning about the line of sight keeps the trick intact.
    const c = turning < 0 ? 0 : turning + fraction / 30;
    const third = thirds(c);
    turn.makeRotationAxis(axis, (hand * third * TAU) / 3);
    own.tilt.value.setFromMatrix4(turn);
    const raised = smooth(0, 1.4, c) * (1 - smooth(15, 16.8, c));
    own.hover.value = here.lift * raised;

    const s = play.prior + (play.foot + play.stride - play.prior) * fraction;
    const n = here.nodes.length;
    const routes = [here.nodes, ...(here.floors ?? [here.nodes, here.nodes]), here.nodes];
    const leg = Math.min(2, Math.floor(third)),
      along = third - leg;
    const show = own.built.value;
    for (let i = 0; i < crowdLimit; i++) {
      const at = u.who.value[i],
        to = u.ahead.value[i],
        above = u.above.value[i],
        light = u.lantern.value[i];
      if (i >= here.crowd) {
        light.w = 0;
        continue;
      }
      const seat = s + (i * n) / here.crowd;
      const step = Math.floor(seat),
        t = seat - step;
      const eased = here.travellers === 'pilgrim' ? step + smooth(0.08, 0.92, t) : seat;
      spot(here, routes[leg], eased, p, y, f);
      if (along > 0 && routes[leg] !== routes[leg + 1]) {
        // Everyone drops from the old floor to the new one.
        const old = p.clone(),
          head = y.clone(),
          way = f.clone();
        spot(here, routes[leg + 1], eased, p, y, f);
        const k = smooth(0.3 + 0.06 * i, 0.72 + 0.05 * i, along);
        const arc = 4 * k * (1 - k) * 1.1;
        p.lerpVectors(old, p, k)
          .addScaledVector(head, 0.5 * arc)
          .addScaledVector(y, 0.5 * arc);
        y.lerp(head, 1 - k).normalize();
        f.lerp(way, 1 - k);
      }
      const size = smooth(0.8, 1, show) * (here.travellers === 'marble' ? 0.3 : 1.3);
      if (here.travellers === 'pilgrim') p.addScaledVector(y, 0.55 * t * (1 - t));
      else if (here.travellers === 'marble') p.addScaledVector(y, 0.3);
      else p.addScaledVector(y, 0.03 * Math.sin(2.3 * time + i));
      at.set(p.x, p.y, p.z, size);
      above.copy(y);
      to.set(f.x, f.y, f.z, (here.travellers === 'marble' ? 1 : 0) * seat * 3.6);
      q.copy(p)
        .addScaledVector(y, here.travellers === 'marble' ? 0.12 : 0.62)
        .addScaledVector(f.normalize(), 0.3);
      q.sub(own.pivot.value).applyMatrix3(own.tilt.value).add(own.pivot.value);
      light.set(q.x, q.y + own.hover.value, q.z, size > 0 ? smooth(0.8, 1, show) * 0.62 : 0);
    }
    cast.forEach((work) => {
      const seen = work.own.built.value > 0.001;
      work.meshes.forEach((mesh) => (mesh.visible = seen));
      work.folk.forEach((mesh) => (mesh.visible = work === here && show > 0.8));
    });

    // The camera. Sliding and zooming keep the two ends together, turning
    // does not.
    const e = mix(swing.last, swing.now, fraction) * (calm ? 0.3 : 1);
    u.bared.value = smooth(0.02, 0.4, e);
    const pose = w.movement.pose;
    const az = gaze0 + hand * play.swing[0] * e,
      el = rise0 + play.swing[1] * e;
    const from = place(play.act - 1);
    const blend = play.act ? smooth(0, 1, show) : 1;
    const centre = vec(...from.centre).lerp(vec(...here.centre), blend);
    const half =
      mix(from.half, here.half, blend) *
      (1 +
        mix(from.room ?? 0.1, here.room ?? 0.1, blend) * e +
        (here.space ?? 0.16) * raised +
        0.022 * pose[6]) *
      (1 - 0.012 * u.mass.value[0]);
    centre.y += 0.45 * here.lift * raised;
    look(w, u, centre, az, el, half, [0.34 * pose[4] + 0.12 * Math.sin(0.13 * time), 0.16 * pose[5]]);
    u.risen.value = smooth(0.4, 0.75, show);
    const box = u.quay.value;
    box.set(...from.quay).lerp(new T.Vector4(...here.quay), blend);
  });
  w.hero = () => {
    const here = place(play.act);
    const at = [here.pivot[0], here.pivot[1] + here.own.hover.value, here.pivot[2]];
    // A parallel view has no perspective: undo the division by the distance.
    const depth = -p.set(...at).applyMatrix4(w.camera.matrixWorldInverse).z;
    return { at, radius: 0.55 * here.half * depth, turn: 0 };
  };
  const { dispose } = w;
  w.dispose = () => {
    blank.dispose();
    cast.forEach(({ grid }) => grid.texture.dispose());
    dispose?.call(w);
  };
  return w;
});

// A parallel projection along (azimuth, elevation) with the point at in the
// middle and half units of height above it.
function look(w, u, at, az, el, half, slide) {
  const { camera } = w;
  const far = 90;
  const dir = u.gaze.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  w.look([at.x + 45 * dir.x, at.y + 45 * dir.y, at.z + 45 * dir.z], [at.x, at.y, at.z], 16);
  const tall = Math.max(half, (half * 1.28) / camera.aspect),
    wide = tall * camera.aspect;
  camera.projectionMatrix.makeOrthographic(
    slide[0] - wide,
    slide[0] + wide,
    slide[1] + tall,
    slide[1] - tall,
    1,
    far,
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  u.aim.value.copy(at);
  w.focus = 45;
  w.aperture = 0;
}

// Shadows, the reflection in the sea and the picture itself, smoothed, since
// long straight edges are all there is to see.
function stage(w, u) {
  const { scene, camera } = w;
  const wide = 1536;
  const shadow = new T.WebGLRenderTarget(wide, wide, { format: T.RedFormat });
  shadow.depthTexture = new T.DepthTexture(wide, wide, T.UnsignedIntType);
  shadow.depthTexture.compareFunction = T.LessEqualCompare;
  shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = T.LinearFilter;
  const options = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const mirror = new T.WebGLRenderTarget(1, 1, options);
  const picture = new T.WebGLRenderTarget(1, 1, { ...options, samples: 4 });
  u.shade.value = shadow.depthTexture;
  u.mirrorImage.value = mirror.texture;
  u.picture.value = picture.texture;
  const light = new T.OrthographicCamera(-10.5, 10.5, 10.5, -10.5, 1, 60);
  light.layers.set(3);
  const below = new T.Camera();
  below.matrixAutoUpdate = below.matrixWorldAutoUpdate = false;
  below.layers.set(1);
  const flip = new T.Matrix4().makeScale(1, -1, 1);
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const clear = new T.Color();
  const frame = u.frame.value;
  w.prepass = (renderer, width, height) => {
    const saved = renderer.getRenderTarget(),
      background = scene.background,
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const mask = camera.layers.mask;
    scene.background = null;
    renderer.setClearColor(0, 0);
    const { shade, mirrorImage } = u;
    try {
      const at = u.aim.value;
      light.position.copy(at).addScaledVector(u.sunDir.value, 28);
      light.lookAt(at);
      light.updateMatrixWorld();
      u.toShade.value.copy(bias).multiply(light.projectionMatrix).multiply(light.matrixWorldInverse);
      // A picture cannot be read while it is painted.
      shade.value = mirrorImage.value = null;
      renderer.setRenderTarget(shadow);
      renderer.render(scene, light);
      shade.value = shadow.depthTexture;

      mirror.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      frame.set(2 / mirror.width, 2 / mirror.height, width / height, 0);
      below.projectionMatrix.copy(camera.projectionMatrix);
      below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      below.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
      below.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, flip);
      u.mirrored.value = 1;
      u.gaze.value.y *= -1;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, below);
      u.mirrored.value = 0;
      u.gaze.value.y *= -1;
      mirrorImage.value = mirror.texture;

      // At 4K the steps are fine enough for half the samples.
      const samples = width > 2600 ? 2 : 4;
      if (picture.samples !== samples) {
        picture.dispose();
        picture.samples = samples;
      }
      picture.setSize(width, height);
      frame.set(2 / width, 2 / height, width / height, 0);
      camera.layers.set(1);
      camera.layers.enable(2);
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
    } finally {
      camera.layers.mask = mask;
      scene.background = background;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(saved);
    }
  };
  backdrop(
    w,
    'uniform sampler2D picture;vec3 sky(vec3 ray,vec2 xy){return texelFetch(picture,ivec2(gl_FragCoord.xy),0).rgb;}',
  );
  const { generate } = w;
  // The first shadow is read before it is painted, so it has to exist.
  w.generate = (renderer) => {
    generate?.call(w, renderer);
    renderer.initRenderTarget(shadow);
  };
  w.dispose = () => [shadow, mirror, picture].forEach((target) => target.dispose());
}

// A soft round glow around every lantern, on the walls and in the hand.
function halos(u, own, list, count = 0) {
  const flat = list.length ? list : [[0, 0, 0, 0, 0]];
  const mesh = count
    ? billboards(count, {})
    : billboards(flat.length, {
        lampAt: [flat.flatMap((l) => l.slice(0, 4)), 4],
        cue: [flat.map((l) => l[4]), 1],
      });
  const material = shader(
    { ...u, ...own },
    /* glsl */ `
    ${count ? '' : 'attribute vec4 lampAt;attribute float cue;'}
    uniform vec4 lantern[6];
    uniform mat3 tilt;
    uniform vec3 pivot,gaze;
    uniform float built,hover,lampPower;
    uniform vec4 tone;
    varying vec2 st;
    varying float power;
    void main(){
      st=position.xy;
      ${
        count
          ? 'vec3 p=lantern[gl_InstanceID].xyz;power=.9*lantern[gl_InstanceID].w;'
          : `
      float still=step(2.,cue);
      vec3 p=mix(tilt*(lampAt.xyz-pivot)+pivot+vec3(0.,hover,0.),lampAt.xyz,still);
      power=lampAt.w*smoothstep(.9,1.,built);`
      }
      power*=lampPower*(.75+.5*tone.y);
      vec4 eye=viewMatrix*vec4(p+gaze*.35,1.);
      eye.xy+=st*${count ? '.8' : '.95'};
      gl_Position=projectionMatrix*eye;
    }`,
    /* glsl */ `
    uniform vec3 lampColor;
    varying vec2 st;
    varying float power;
    void main(){
      float r=length(st);
      gl_FragColor=vec4(lampColor*power*(.5*exp(-9.*r)+.16*exp(-3.6*r))*smoothstep(1.,.6,r),1.);
    }`,
    additive,
  );
  return noCull(mesh, material, 5);
}

// Those who go round: hooded walkers with lanterns, glass marbles or paper
// boats. Feet at the origin, facing along z.
function crowd(u, own, kind, rng) {
  const m = new Mason(rng, 1);
  const ball = (r, [x, y, z], material, sides = 12) =>
    m.lathe(
      [x, y, z],
      Array.from({ length: sides + 1 }, (_, i) => [
        r * Math.sin((i / sides) * Math.PI),
        -r * Math.cos((i / sides) * Math.PI),
      ]),
      material,
      { sides: 2 * sides, hollow: true },
    );
  if (kind === 'pilgrim') {
    m.lathe(
      [0, 0, 0],
      [
        [0.215, 0],
        [0.205, 0.07],
        [0.165, 0.27],
        [0.12, 0.44],
        [0.085, 0.54],
      ],
      stuff.cloth,
      { sides: 24, hollow: true },
    );
    m.lathe(
      [0, 0, -0.01],
      [
        [0.13, 0.47],
        [0.1, 0.54],
        [0.118, 0.63],
        [0.105, 0.71],
        [0.06, 0.79],
        [0.022, 0.86],
        [0, 0.93],
      ],
      stuff.cloth,
      { sides: 20, hollow: true },
    );
    ball(0.082, [0, 0.635, 0.048], stuff.dark, 8);
    m.solid(post([0.2, 0, 0.13], 0.92, 0.014, 6), stuff.brass, { hollow: true });
    m.box([0.186, 0.9, 0.11], [0.214, 0.925, 0.31], stuff.brass, { hollow: true, bevel: 0.004 });
    ball(0.078, [0.2, 0.78, 0.29], stuff.lamp, 8);
    m.lathe(
      [0.2, 0.82, 0.29],
      [
        [0.05, 0],
        [0.02, 0.05],
        [0.006, 0.09],
      ],
      stuff.brass,
      { sides: 8, hollow: true },
    );
  } else if (kind === 'marble') ball(1, [0, 0, 0], stuff.glass, 20);
  else {
    // A folded boat: two sides, a keel and the little peak in the middle.
    const paper = [stuff.marble, -3, 0.5, 0.9];
    const n = (a, b, c) => {
      const e = b.map((q, i) => q - a[i]),
        f = c.map((q, i) => q - a[i]);
      const o = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const size = Math.hypot(...o);
      return o.map((q) => q / size);
    };
    for (const side of [-1, 1]) {
      const hull = [
        [0, 0.22, 0.52],
        [side * 0.22, 0.15, 0],
        [0, 0.22, -0.52],
        [side * 0.05, -0.02, -0.26],
        [side * 0.05, -0.02, 0.26],
      ];
      let out = n(hull[0], hull[1], hull[3]);
      if (out[0] * side < 0) out = out.map((q) => -q);
      m.face(hull, out, paper);
      const peak = [
        [0, 0.44, 0],
        [side * 0.1, 0.1, 0.2],
        [side * 0.1, 0.1, -0.2],
      ];
      let slope = n(...peak);
      if (slope[1] < 0) slope = slope.map((q) => -q);
      m.face(peak, slope, paper);
    }
    ball(0.075, [0, 0.27, 0.27], stuff.lamp, 8);
  }
  const base = m.geometry();
  const instanced = () => {
    const g = new T.InstancedBufferGeometry();
    for (const [key, value] of Object.entries(base.attributes)) g.setAttribute(key, value);
    return g;
  };
  const uniforms = { ...u, ...own };
  const sides = { side: T.DoubleSide, forceSinglePass: true };
  return [
    noCull(instanced(), shader(uniforms, wallVertex(true), stageGLSL + wallFragment(true), sides)),
    noCull(instanced(), shader(uniforms, wallVertex(true), shadowFragment, { ...sides, colorWrite: false })),
    halos(u, own, [], crowdLimit),
  ];
}

// Where the fall strikes the wheel it breaks into drops and mist.
function spray(u, own, { wheel }) {
  const mesh = billboards(260, {});
  return noCull(
    mesh,
    shader(
      { ...u, ...own, foot: uniform(new T.Vector3(...wheel)) },
      /* glsl */ `
      ${stageGLSL}
      uniform mat3 tilt;
      uniform vec3 pivot,foot;
      uniform float built,hover;
      varying vec2 st;
      varying float power;
      void main(){
        float i=float(gl_InstanceID),a=fract(i*.618),b=fract(i*.7548),c=fract(i*.569);
        float t=fract(1.1*clock*(.7+.5*a)+b);
        vec3 out_=vec3(a-.5,0.,c-.5)*2.4;
        bool mist=i<70.;
        vec3 p=foot+vec3(0.,1.05,0.)+out_*t*(mist?.8:1.)+vec3(0.,(mist?.5:1.7+.9*mass.x)*t-(mist?.0:3.1)*t*t,0.);
        p=tilt*(p-pivot)+pivot+vec3(0.,hover,0.);
        st=position.xy;
        power=(mist?.022:.75)*falloff(t)*smoothstep(.9,1.,built);
        vec4 eye=viewMatrix*vec4(p+.6*vec3(.577),1.);
        eye.xy+=st*(mist?.5:.035+.03*b);
        gl_Position=projectionMatrix*eye;
      }`,
      `varying vec2 st;varying float power;void main(){gl_FragColor=vec4(vec3(.8,.92,1.)*power*exp(-3.5*dot(st,st))*smoothstep(1.,.6,length(st)),1.);}`,
      additive,
    ),
    6,
  );
}
