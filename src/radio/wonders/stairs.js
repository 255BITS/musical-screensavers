import * as T from 'three';
import { studio, stageGLSL, scatter } from '../stage.js';
import { omens } from '../dream.js';
import { noCull, shader, uniform, color, additive } from '../../world.js';
import { TAU, clamp, mix, random, smooth, wrap } from '../../random.js';
import { gradual } from '../../gradual.js';
import { ball } from '../sculpt.js';
import { stuff } from './stairs-mason.js';
import { edge, ground, middle, palace, shrink, tray, way } from './stairs-works.js';
import { gardens, horizon, land, moons, winters } from './stairs-lands.js';
import { ducks } from './stairs-ducks.js';
import { Climb, brood, flock } from './stairs-climb.js';
import { airGLSL, persons, seaFragment, seaVertex, shadowFragment, sizes } from './stairs-stone.js';
import { wallFragment, wallVertex } from './stairs-stone.js';
import { glassFragment, halos, look, stage } from './stairs-view.js';

// A mother duck leads her brood up a stair that only goes up, and never gets
// there. The palace has a stair like that on every side, each in a world with
// an up of its own. When it rolls over, the next world is on top.
const gaze0 = Math.PI / 4,
  rise0 = Math.asin(1 / Math.sqrt(3));
const lines = new T.Vector3(1, 1, 1).normalize(),
  across = new T.Vector3(1, 0, -1).normalize();
const vec = (...a) => new T.Vector3(...a);

export const stairs = gradual(function* (models, seed) {
  const w = studio(models, seed, 'stairs', { bloom: 0.105, exposure: 0.98 });
  const v = w.design;
  const rng = random(seed ^ 0x57a125);
  const dyes = w.palette(...gardens.map((h) => h.dyes));
  const pick = (list, x) => list[Math.floor(clamp(0.5 + 0.4 * x, 0, 0.999) * list.length)];
  const hours = [gardens.find((h) => h.dyes === dyes), pick(winters, v[6]), pick(moons, v[7])];
  // A visit can be the mirror image of another, and begin in any world.
  const hand = v[8] + 0.4 * v[5] < 0 ? -1 : 1;
  const begin = Math.floor(3 * wrap(0.35 * v[4] + rng(), 1));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const u = w.uniforms;
  const show = new Climb(w, { hand, calm, begin });
  const omen = omens(w, { rest: 58, first: 26, rise: 1, hold: 19, fall: 1, ready: () => show.idle && !calm });
  show.omen = omen;

  const sun = vec(-0.42, 0.54 + 0.1 * v[9], 0.72).normalize();
  if (hand < 0) sun.set(sun.z, sun.y, sun.x);
  const each = (f) => uniform(hours.map(f));
  const many = (n, f) => uniform(Array.from({ length: n }, f));
  const pivot = vec(...middle);
  Object.assign(u, {
    sunDir: uniform(sun),
    sunColor: uniform(color(0)),
    skyTop: uniform(color(0)),
    skyDim: uniform(color(0)),
    skyLow: uniform(color(0)),
    seaDeep: uniform(color(0)),
    seaPale: uniform(color(0)),
    fillLight: uniform(color(0)),
    depths: each((h) => color(h.sea[0])),
    shoals: each((h) => color(h.sea[1])),
    stonesA: each((h) => color(h.stone[0])),
    stonesB: each((h) => color(h.stone[1])),
    tilesA: each((h) => color(h.tile[0])),
    tilesB: each((h) => color(h.tile[1])),
    paths: each((h) => color(h.path)),
    robes: uniform(dyes.map((d) => color(d, 0.9))),
    lampColor: uniform(color(0xffb04a)),
    starry: uniform(0),
    earth: uniform(0),
    disc: uniform(new T.Vector4(-hand * (0.98 + 0.14 * v[6]), 0.42 + 0.1 * v[7], 0.36 + 0.05 * v[4], 1)),
    gaze: uniform(lines.clone()),
    sight: uniform(lines.clone()),
    frame: uniform(new T.Vector4()),
    mirrored: uniform(0),
    flash: uniform(0),
    bared: uniform(0),
    splash: uniform(0),
    risen: uniform(1),
    lampPower: uniform(1),
    plunge: uniform(9),
    run: uniform(0),
    ballRealm: uniform(0),
    shade: uniform(null),
    toShade: uniform(new T.Matrix4()),
    lantern: many(3, () => new T.Vector4()),
    who: many(persons, () => new T.Vector4()),
    ahead: many(persons, () => new T.Vector4(0, 0, 1, 0)),
    above: many(persons, () => vec(0, 1, 0)),
    mood: many(persons, () => new T.Vector4()),
    glow: uniform(new Float32Array(37)),
    tilt: uniform(new T.Matrix3()),
    pivot: uniform(pivot),
    hover: uniform(0),
    pane: uniform(60),
    pole: uniform(vec()),
    zoomed: uniform(1),
    realmOld: uniform(vec()),
    realmNew: uniform(vec()),
    air: uniform(vec()),
    spread: uniform(40),
    burst: uniform(new T.Vector4(0, 0, 0, 9)),
    mirrorImage: uniform(null),
    picture: uniform(null),
  });

  const layered = (mesh, layer) => {
    mesh.layers.set(layer);
    w.scene.add(mesh);
    return mesh;
  };
  const sides = { side: T.DoubleSide, forceSinglePass: true };
  const levels = () => ({
    place: many(sizes, () => new T.Matrix4()),
    rank: many(sizes, () => new T.Vector4(1, 1, 0, 1)),
  });
  // One geometry, drawn at several sizes.
  const instanced = (geometry, count) => {
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const [key, value] of Object.entries(geometry.attributes)) g.setAttribute(key, value);
    g.instanceCount = count;
    return g;
  };
  const built = (geometry, own, crowd, count = 1, shadows = true) => {
    const g = instanced(geometry, count);
    const uniforms = { ...u, ...own };
    const lit = shader(uniforms, wallVertex(crowd, false), stageGLSL + wallFragment(crowd), sides);
    const meshes = [layered(noCull(g, lit), 1)];
    if (shadows) {
      const dark = shader(uniforms, wallVertex(crowd, true), shadowFragment, { ...sides, colorWrite: false });
      meshes.push(layered(noCull(g, dark), 3));
    }
    return { g, meshes, own };
  };
  const grids = [];
  const lit = ({ grid }) => {
    grids.push(grid.texture);
    return {
      grid: uniform(grid.texture),
      gridMin: uniform(vec(...grid.min)),
      gridSize: uniform(vec(...grid.size)),
      remote: uniform(0),
    };
  };
  const swap = ([x, y, z]) => (hand < 0 ? [z, y, x] : [x, y, z]);
  const mirrored = (list) => list.map(([x, y, z, ...rest]) => [...swap([x, y, z]), ...rest]);

  const block = yield* palace(rng, hand, v);
  yield;
  const parts = { block: built(block.geometry, { ...levels(), ...lit(block) }, false), lands: [], far: [] };
  yield;
  parts.glow = layered(
    halos(u, { ...parts.block.own, great: uniform(0) }, [
      [0, 0, 0, 1, -1],
      [0, 0, 0, 1, -2],
      [0, 0, 0, 1, -3],
      ...mirrored(block.halos),
    ]),
    2,
  );
  for (let realm = 0; realm < 3; realm++) {
    yield;
    const soil = yield* land(realm, rng, hand);
    yield;
    const part = built(soil.geometry, { ...levels(), ...lit(soil) }, false);
    part.glow = layered(halos(u, { ...part.own, great: uniform(0) }, mirrored(soil.halos)), 2);
    parts.lands.push(part);
    yield;
    const geometry = yield* horizon(realm, rng, hand);
    parts.far.push(
      built(geometry, { ...levels(), ...part.own, ...levels(), remote: uniform(1) }, false, 1, false),
    );
  }
  yield;
  // The travellers.
  const crowd = { ...parts.block.own, ...levels(), grid: parts.block.own.grid };
  parts.folk = [];
  const troupe = (geometry, first, count, extra = {}) => {
    const own = {
      ...crowd,
      first: uniform(first),
      each: uniform(count),
      joint: uniform(new T.Vector2()),
      wing: uniform(vec()),
      ...extra,
    };
    const part = { ...built(geometry, own, true, count), count };
    parts.folk.push(part);
    return part;
  };
  for (let realm = 0; realm < 3; realm++) {
    const forms = yield* ducks(realm);
    for (const [i, form] of forms.entries()) {
      yield;
      const extra = { joint: uniform(new T.Vector2(...form.joint)), wing: uniform(vec(...form.wing)) };
      const part = troupe(form.geometry, brood * realm + i, i ? brood - 1 : 1, extra);
      if (!form.glass) continue;
      const bubble = instanced(form.glass, part.count);
      const skin = shader({ ...u, ...part.own }, wallVertex(true, false), glassFragment, additive);
      part.bubble = layered(noCull(bubble, skin, 6), 2);
    }
  }
  yield;
  const sphere = ball([0, 0, 0], 1, 20);
  const round = new T.BufferGeometry();
  const count = sphere.position.length / 3;
  round.setAttribute('position', new T.Float32BufferAttribute(sphere.position, 3));
  round.setAttribute('normal', new T.Float32BufferAttribute(sphere.normal, 3));
  round.setAttribute('span', new T.Float32BufferAttribute(new Float32Array(4 * count), 4));
  round.setAttribute(
    'kind',
    new T.Float32BufferAttribute(
      Float32Array.from({ length: 4 * count }, (_, i) => (i % 4 ? 0 : stuff.glass)),
      4,
    ),
  );
  round.setIndex(sphere.index);
  troupe(round, flock, 1);

  const plane = new T.PlaneGeometry(130, 130).rotateX(-Math.PI / 2);
  const sea = {
    own: { ...levels(), basin: many(sizes, () => new T.Vector4(60, 1, 1, -1)) },
    g: instanced(plane, 1),
  };
  layered(noCull(sea.g, shader({ ...u, ...sea.own }, seaVertex, stageGLSL + seaFragment, sides), 1), 2);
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
  // Fireflies, snow or dust, and drops where something falls into the sea.
  scatter(
    w,
    420,
    `
    if(id<340.){
      float t=.05*clock+id*.618,rise_=fract(t+.1*A.x);
      float a=id*2.4+.3*sin(.4*clock+id),r=2.+7.*fract(id*.754)+.8*B.x;
      vec3 fly=vec3(r*cos(a)+.5*sin(clock*.7+id),.3+12.*rise_,r*sin(a)+.5*cos(clock*.6+id));
      vec3 flake=vec3(mod(id*7.31+.35*clock+.4*sin(.9*clock+id),26.)-13.,14.*(1.-fract(.07*clock+id*.754)),mod(id*4.77+.2*clock,26.)-13.);
      bool few=id<120.;
      p=air.y>.5?flake:fly;
      size=air.y>.5?.06+.05*fract(id*.37):.055+.03*D.x;
      paint=air.y>.5?vec3(.85,.93,1.):mix(dye[2],vec3(1.,.86,.55),.5);
      float dwell=smoothstep(.55,.95,max(air.x,max(air.y,air.z)));
      alpha=falloff(rise_)*(.2+.5*lightBand(idx)+1.3*glintHit.z)*(.55+.45*sin(clock*2.1+id*7.))*(few?1.:0.)*(1.-.6*air.z);
      if(air.y>.5)alpha=.75;
      alpha*=dwell;
      p=pole+zoomed*(p-pole);size*=zoomed;
    }else{
      float t=burst.w,a=id*2.4;
      vec3 out_=vec3(cos(a),0.,sin(a))*(1.+2.2*fract(id*.618));
      float up=3.+4.*fract(id*.754);
      p=burst.xyz+out_*t+vec3(0.,up*t-4.6*t*t,0.);
      size=.09+.09*fract(id*.29);
      paint=vec3(.85,.95,1.);
      alpha=p.y>-.05&&t<2.?1.1*smoothstep(1.7,.8,t):0.;
    }
  `,
    { code: 'uniform vec3 air,pole;uniform vec4 burst;uniform float zoomed;' },
  ).layers.set(2);
  yield;
  stage(w, u);

  // How a world looks when it is on top, and on the way to the next.
  const airs = hours.map((h, i) => ({
    skyTop: color(h.sky[0]),
    skyDim: color(h.sky[1]),
    skyLow: color(h.sky[2]),
    sunColor: color(...h.sun),
    seaDeep: color(h.sea[0]),
    seaPale: color(h.sea[1]),
    fillLight: color([0x000000, 0x101c30, 0x3c4a72][i]),
  }));
  const weather = (from, to, k) => {
    for (const key of Object.keys(airs[0])) u[key].value.copy(airs[from][key]).lerp(airs[to][key], k);
    u.starry.value = mix(hours[from].stars, hours[to].stars, k);
    u.earth.value = mix(+(from === 2), +(to === 2), k);
    u.air.value.set(0, 0, 0);
    u.air.value.setComponent(from, 1 - k);
    u.air.value.setComponent(to, u.air.value.getComponent(to) + k);
  };

  // A world's own frame is reached by a third of a turn about the near corner.
  const about = (matrix, lift = 0) =>
    new T.Matrix4()
      .makeTranslation(pivot.x, pivot.y + lift, pivot.z)
      .multiply(matrix)
      .multiply(new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  const third = (hand * TAU) / 3;
  const upright = [0, 1, 2].map((i) => about(new T.Matrix4().makeRotationAxis(lines, i * third)));
  const astray = upright.map((m) => m.clone().invert());
  show.astray = astray;
  const { toy } = way(hand);
  const less = new T.Matrix4().makeScale(1 / shrink, 1 / shrink, 1 / shrink).setPosition(...toy);
  const more = less.clone().invert();
  const pole = u.pole.value.set(...toy).multiplyScalar(1 / (1 - 1 / shrink));
  // The outermost points, so that it can roll and never dip into the land.
  const h = edge / 2;
  const hull = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
    vec(i & 1 ? h : -h, ground + (i & 2 ? edge : 0), i & 4 ? h : -h),
  );
  for (const m of astray)
    for (const p of [
      [0.4, 5, 0.4],
      [h, 3.2, -h],
      [h, 4, h],
      [-0.2, 4.6, h],
      [-3.3, 3.5, 3.2],
    ])
      hull.push(
        vec(...swap(p))
          .add(vec(0, ground + edge, 0))
          .applyMatrix4(m),
      );

  const turn = new T.Matrix4(),
    lean = new T.Matrix4(),
    tilt = new T.Matrix4(),
    back = new T.Matrix4(),
    p = vec();
  const own = [1, 1, 0, 1];
  // place and rank of each size of a part, in one go.
  const set = (part, list, count = 1) => {
    list.forEach(([matrix, rank], i) => {
      part.own.place.value[i].copy(matrix);
      part.own.rank.value[i].set(...rank);
    });
    const n = list.length * count;
    part.g.instanceCount = n;
    part.meshes?.forEach((mesh) => (mesh.visible = n > 0));
    if (part.bubble) part.bubble.geometry.instanceCount = n;
  };
  const one = new T.Matrix4();

  w.updates.push((time, fraction) => {
    const s = show.at(time, fraction);
    const { from, to, roll } = s;
    weather(from, to, smooth(0.3, 0.68, roll));
    u.realmOld.value.set(+(from === 0), +(from === 1), +(from === 2));
    u.realmNew.value.set(+(to === 0), +(to === 1), +(to === 2));
    u.spread.value = s.spread;

    // Turning about the line of sight keeps the trick intact. A nod on the way
    // shows that it is a solid thing which rolls.
    const k = s.turned;
    const nod = Math.sin(Math.PI * k);
    turn.makeRotationAxis(lines, third * (from + k));
    lean.makeRotationAxis(across, (calm ? 0.12 : 0.36) * nod);
    turn.premultiply(lean);
    u.tilt.value.setFromMatrix4(turn);
    let low = 1e9;
    for (const q of hull) low = Math.min(low, p.copy(q).sub(pivot).applyMatrix4(turn).y + pivot.y);
    const lift = k > 0 && k < 1 ? Math.max(0, ground - low) + 0.5 * nod : 0;
    u.hover.value = lift + s.jolt;
    tilt.copy(about(turn, u.hover.value));
    back.copy(tilt).invert();

    // The little blocks on the stairs, and the great one around us.
    const near = k < 0.5 ? from : to;
    const inner = [0, 1, 2].map((i) => tilt.clone().multiply(astray[i]).multiply(less));
    const small = inner.map((m, i) => m.clone().multiply(upright[i]).multiply(back));
    const huge = s.zoom > 0;
    const others = [1, 2].map((i) => (near + i) % 3);
    const great = huge ? [[more, [0, 1, 1, 1]]] : [];
    const little = [1, huge ? 1 : 0, 0, 1];
    const quiet = [1, 0, 0, 1];
    set(parts.block, [[one, own], [small[near], little], ...others.map((i) => [small[i], quiet]), ...great]);
    parts.lands.forEach((part, i) => {
      const up =
        from === to
          ? +(i === from)
          : i === from
            ? 1 - smooth(0.12, 0.42, roll)
            : i === to
              ? smooth(0.4, 0.7, roll)
              : 0;
      const list = [[inner[i], i === near ? little : quiet]];
      if (up > 0) list.unshift([one, [1, 1, 0, up]]);
      if (huge && i === near) list.push(great[0]);
      set(part, list);
      part.glow.visible = up > 0;
      part.glow.material.uniforms.great.value = huge ? 2 : 0;
      set(parts.far[i], up > 0 ? [[one, [0, 1, 0, up]], ...great] : []);
    });
    parts.glow.material.uniforms.great.value = huge ? 4 : 0;
    parts.folk.forEach((part) => set(part, [[one, own], [small[near], little], ...great], part.count));

    // Our own sea shrinks until it fits the tray.
    const { zoom } = s;
    const size = shrink ** s.zoom;
    const pane = huge ? mix(34, tray, smooth(0, 0.42, zoom)) : 60;
    u.pane.value = pane;
    const haze = 1 - smooth(0.25, 0.9, zoom);
    const water = [
      [one, [60, haze, haze, -1]],
      ...[near, ...others].map((i) => [inner[i], [tray, 0, 0, i]]),
      ...(huge ? [[more, [60, 1, 1, -1]]] : []),
    ];
    water[0][1][0] = pane;
    water.forEach(([matrix, basin], i) => {
      sea.own.place.value[i].copy(matrix);
      sea.own.basin.value[i].set(...basin);
      sea.own.rank.value[i].set(0, 0, huge && i === water.length - 1 ? 1 : 0, 1);
    });
    sea.g.instanceCount = water.length;
    u.zoomed.value = size;

    show.pose(time, fraction, u, tilt);

    // The camera. Sliding and zooming keep the two ends together, turning
    // does not.
    const e = s.swing;
    u.bared.value = smooth(0.02, 0.4, e);
    const { pose } = w.movement;
    const centre = s.centre.clone().sub(pole).multiplyScalar(size).add(pole);
    const half = s.half * (1 + 0.02 * pose[6]) * (1 - 0.01 * u.mass.value[0]) * size;
    // Room for the head of the great one when she jumps.
    centre.y += 0.62 * half * smooth(0.12, 0.42, zoom) * (1 - smooth(0.58, 0.95, zoom));
    const drift = [0.045 * pose[4] + 0.016 * Math.sin(0.13 * time), 0.02 * pose[5]];
    look(w, u, centre, gaze0 - hand * 0.62 * e, rise0 + 0.2 * e, half, drift, huge ? shrink : 1);
  });
  w.hero = () => {
    const at = [pivot.x, pivot.y + u.hover.value, pivot.z];
    // A parallel view has no perspective: undo the division by the distance.
    const depth = -p.set(...at).applyMatrix4(w.camera.matrixWorldInverse).z;
    return { at, radius: 0.8 * edge * depth, turn: 0 };
  };
  const { dispose } = w;
  w.dispose = () => {
    grids.forEach((texture) => texture.dispose());
    dispose?.call(w);
  };
  return w;
});
