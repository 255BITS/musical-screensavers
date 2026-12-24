// A ruined church without an end. The moon stands on its left and throws the great windows
// through the dust, across the nave and over the pillars; the shafts sweep and change
// colour with the phrases of the music. We glide between candelabra toward a wheel of glass
// that never comes nearer. The vault breaks open on the night, the bass lifts the floor and
// opens it over a fire, glass grows over the stone. Then a folded picture of all this, petals
// of the nave around one axis, spreads out of the wheel until it is all there is, and in
// its middle opens the next nave, where the same things come in another order.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { Floor, PATCHES, sparkFragment, SPARKS, sparkVertex } from './nave-contact.js';
import { Glass, unpackGlass } from './nave-glass.js';
import * as G from './nave-glsl.js';
import { AXIS, BAY, bay, candelabrum, hoop } from './nave-stone.js';
import { cast } from './nave-words.js';
import { grower } from './grown.js';
import { additive, backdrop, scatter, stageGLSL, studio } from './stage.js';

const { abs, expm1, floor, max, min, sin } = Math;
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);
const ramp = (a, b, x) => ease(clamp((x - a) / (b - a)));

// Haze, moon, flame, fire below. What the moonlight turns to, phrase by phrase. And which glass is wanted: a taste for red,
// green, blue, and the one that answers it in every third pane.
const nights = [
  {
    airs: [0x1a2748, 0x7fa4ff, 0xff9440, 0xff3208],
    rays: [0x9db8ff, 0x8f7dff, 0x7fdcff],
    glass: [
      [-0.3, -0.6, 1.5],
      [1.7, -1.2, 0],
    ],
    tone: [0.95, 0.62, 1.25],
  },
  {
    airs: [0x2a1640, 0xa58cff, 0xffa04a, 0xff1e1e],
    rays: [0xb9a2ff, 0xe08fd0, 0x8fb0ff],
    glass: [
      [1.3, -1.2, 1.1],
      [1.2, 0.8, -1.1],
    ],
    tone: [1.2, 0.55, 0.95],
  },
  {
    airs: [0x0d2c34, 0x74e0d8, 0xffa850, 0xff4a08],
    rays: [0x8ff0e4, 0x7fb4ff, 0xc8f0a0],
    glass: [
      [-0.7, 0.6, 1.2],
      [1.3, 0.1, -1],
    ],
    tone: [0.72, 0.95, 1.2],
  },
  {
    airs: [0x1c1640, 0xc060ff, 0xff9c48, 0xff2a04],
    rays: [0xd08cff, 0xf08ab0, 0x9a9cff],
    glass: [
      [1.8, -1.4, 0.3],
      [-0.6, -0.3, 1.5],
    ],
    tone: [1.2, 0.72, 0.85],
  },
];
const BAYS = 11,
  FAR = 62;
// Two orders of acts, in seconds after we have come in. The floor opens; or it was open and
// comes back up. Glass grows from, to; the folded picture spreads, and lets us through;
// the middle of the ruin, in meters, and half its length.
const laps = [
  { cues: [10, 28, 38], fire: [10, 16], glass: [16, 32], ruin: [32, 14] },
  { cues: [6, 29, 39], fire: [7, 14], glass: [20, 34], ruin: [50, 19], sunk: true },
];
const SPREAD = 6.5;

export const nave = gradual(function* (models, seed) {
  const w = studio(models, seed, 'nave', { bloom: 0.2, exposure: 1.05, fog: 0x05070f });
  const { rng, design, uniforms: u } = w;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  w.palette([0xff7a30, 0x6a5cff, 0xffd08a]);
  const pick = (n, v) => floor(n * ((0.35 * design[v] + rng() + 2) % 1));
  let night = pick(nights.length, 9);
  const net = unpackGlass(models.nets['nave-glass']);
  yield;
  let wish = nights[night].glass;
  const taste = ([r, g, b], tile) => {
    const top = max(r, g, b),
      low = min(r, g, b),
      [x, y, z] = wish[tile % 3 === 2 ? 1 : 0];
    return (
      (3.6 * (x * r + y * g + z * b)) / (0.25 + r + g + b) +
      (1.5 * (top - low)) / (0.05 + top) +
      1.2 * min(top, 0.3)
    );
  };
  const glass = new Glass(net, rng, taste);
  yield;
  const ground = new Floor(models, seed);
  yield;

  const own = {
    fold: uniform(new T.Vector4(0, 8, 0.2, 0)),
    way: uniform(new T.Vector3(0, 0, FAR)),
    bow: uniform(new T.Vector4()),
    gap: uniform(new T.Vector3(0, 0, 0)),
    slant: uniform(new T.Vector2(0.7, 0.2)),
    ray_: uniform(new T.Color()),
    moonAt: uniform(new T.Vector3(-0.1, 0.4, -1)),
    airs: uniform(Array.from({ length: 4 }, () => new T.Color())),
    roseTint: uniform(new T.Color()),
    grit: uniform(grit(rng)),
    glass: uniform(glass.atlas.texture),
    beat_: uniform(new T.Vector4()),
    bays: uniform(BAYS),
    bloomed: uniform(new T.Vector2()),
    shake: uniform(Array.from({ length: 4 }, () => new T.Vector4(-99, 0, 0, 0))),
    flight: uniform(new T.Vector4()),
    hoist: uniform(0),
    tone_: uniform(new T.Color(1, 1, 1)),
    wheel: uniform(new T.Vector4(0, 0, 0, 1)),
    folded: uniform(null),
    veil: uniform(new T.Vector4(0, 0, 0, 1)),
    fringe: uniform(new T.Vector4()),
    wide: uniform(1),
    trekked: uniform(0),
    jolts: uniform(ground.jolts),
    crossed: uniform(ground.crossed),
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
  let petals = 6 + pick(4, 7);
  // The angle that half a nave spans, from the tip of the vault to the foot of a pier.
  const unfold = () => own.fold.value.set(own.fold.value.x, petals, Math.PI / petals / 2.6, own.fold.value.w);
  unfold();
  backdrop(w, G.skyGLSL);
  const stone = add(yield* bay(1), G.bayVertex(0), G.bayFragment, 0);
  yield;
  const twins = add(yield* bay(0.55), G.bayVertex(1), G.bayFragment, 0.5);
  yield;
  const iron = add(hoop(), G.ironVertex, G.ironFragment, 1);
  yield;
  const stands = add(candelabrum(), G.standVertex, G.ironFragment, 1);
  yield;
  const wax = add(
    many(new T.CylinderGeometry(0.8, 1, 1, 7, 2).translate(0, 0.5, 0), 1),
    G.waxVertex,
    G.waxFragment,
    2,
  );
  add(many(new T.BoxGeometry(1, 1, 1, 1, 1, 1), G.COLUMNS * 5 * BAYS), G.slabVertex, G.slabFragment, 3);
  const lava = add(new T.PlaneGeometry(1, 1, 8, 60), G.lavaVertex, G.lavaFragment, 3.5);
  add(new T.PlaneGeometry(2, 2), G.wallVertex, G.wallFragment, 4);
  yield;
  const quad = new T.PlaneGeometry(2, 2),
    flames = add(many(quad, 1), G.flameVertex, G.flameFragment, 8, { ...both, ...additive });
  add(quad, G.haloVertex, G.haloFragment, 6, { ...additive, depthTest: false });
  const sparks = add(
    many(quad, PATCHES * SPARKS),
    sparkVertex(stageGLSL, G.spaceGLSL),
    sparkFragment,
    6.5,
    { ...both, ...additive },
  );
  const lace = add(many(quad, 3 * BAYS), G.laceVertex, G.laceFragment, 5, { ...both, transparent: true });
  const shafts = add(
    many(new T.PlaneGeometry(1, 1, 1, 1), G.SHEETS * BAYS),
    G.shaftVertex,
    G.shaftFragment,
    7,
    { ...both, ...additive },
  );
  yield;
  // Ash comes down, embers go up on the draft of the learned field.
  scatter(
    w,
    1100,
    `
    float s=hash1(id*1.7),e=step(.62,hash1(id*3.3));
    vec3 cell=vec3(13.,17.,40.);
    vec3 q=vec3(hash1(id*7.1),hash1(id*5.9),hash1(id*9.7))*cell;
    vec4 a=fieldAt(neuralA,field1,16,q.xy*.4+.05*clock);
    q+=vec3(.8*a.x+.3*sin(clock*.6+s*30.),mix(-.35,1.1+.7*s,e)*clock+.5*a.y,trekked);
    q.z=mod(q.z,cell.z)-cell.z+1.5;q.y=mod(q.y,cell.y);q.x=mod(q.x+6.5,cell.x)-6.5;
    float d=max(-q.z,0.);
    vec3 no=vec3(0.),seen;
    p=bend(vec3(q.x*.72,q.y,q.z),0.,no,seen);
    size=mix(.011+.012*s,.018+.02*s,e)*(1.+.3*mass.z);
    float life=smoothstep(0.,2.,q.y)*smoothstep(17.,11.,q.y);
    paint=mix(airs[0]*1.4+airs[2]*.12+ray_*.05,airs[3]*(1.4+.9*sin(clock*3.+s*50.))+vec3(.5,.2,.02),e)*2.2;
    alpha=life*mix(.35,(.12+.88*bow.w)*step(hash1(id*2.3),.25+bow.w),e)*smoothstep(.4,2.2,d)*exp(-d*.03);
    if(d>way.z)alpha=0.;
  `,
    { code: G.spaceGLSL + 'uniform vec3 airs[4],ray_;uniform float trekked;', order: 9 },
  );
  yield;
  // The folded nave is drawn on its own while it spreads or parts.
  const aside = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  own.folded.value = aside.texture;
  const veil = add(quad, G.veilVertex, G.veilFragment, 20, {
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  });
  yield;

  const omen = omens(w, {
    rest: 48,
    first: 20,
    rise: 3,
    hold: 11,
    fall: 4,
    ready: () => act.t < 12 && !act.now.cover,
  });
  const act = new Walk(still, w, seed);
  // The title can fall on the floor while there is a floor, and the great window has not opened.
  const floor_ = () => act.now.open < 0.04 && !act.now.cover && !(act.acts.sunk && act.t < 12);
  const title = cast(w, floor_, () => ({ trek: act.shown?.trek ?? 0, speed: act.speed }));
  // The night outside and the light in the folded picture: that of the nave it was made of.
  let before = night;
  w.simulations.push((dt) => {
    // The acts wait for a title which is up, or about to be.
    // We stand to read, and walk on as the letters wear away.
    act.reading = (u.wordsTake.value.z > 0 && u.wordsTake.value.y < 0.35) || ((title.due || title.live) && title.seen() > 0.5);
    const news = act.step(dt, w);
    if (news === 'covered') {
      before = night;
      night = (night + 1) % nights.length;
      wish = nights[night].glass;
    } else if (news === 'passed') {
      before = night;
      petals = 6 + ((petals - 6 + 1 + 2 * floor(1.5 * rng())) % 4);
      unfold();
    }
    dusk.set(nights[night].rays[act.phrase % 3]);
    glare.lerp(dusk, -expm1(-0.4 * dt));
    // The light behind the glass changes slowly, long after we have passed.
    own.tone_.value.lerp(tone.setRGB(...nights[night].tone), -expm1(-0.35 * dt));
    glass.step(dt, still ? 0.5 : 0.8 + 0.9 * act.now.swell + 0.8 * act.now.cover);
  });
  const tone = new T.Color(),
    dusk = new T.Color(),
    glare = new T.Color();
  own.tone_.value.setRGB(...nights[night].tone);
  glare.set(nights[night].rays[act.phrase % 3]);
  const generate = w.generate;
  let painted = 0;
  w.generate = function (renderer) {
    generate.call(this, renderer);
    const t = u.clock.value;
    glass.render(renderer, clamp(t - painted, 0, 0.2));
    painted = t;
  };

  const tint = new T.Color(),
    far = new T.Vector3();
  let shine = 1;
  // Everything that differs between the nave and its folded picture.
  const put = (folded) => {
    const s = act.shown,
      { fold, way, bow, airs, gap } = own,
      wall = folded ? s.wall : FAR,
      along = s.trek / BAY,
      open = folded ? 1 : s.open,
      heat = folded ? 0.5 : s.heat;
    fold.value.x = +folded;
    fold.value.w = s.twist;
    way.value.set((along - floor(along)) * BAY, floor(along) % 512, wall);
    bow.value.set(s.bowX, s.bowY, open, heat);
    own.bloomed.value.set(folded ? 1.2 : s.grow, s.swell);
    own.hoist.value = folded ? 1 : s.hoist;
    gap.value.set(s.ruin - s.trek, act.half, +!folded);
    nights[folded ? before : night].airs.forEach((c, i) =>
      airs.value[i].set(c).multiplyScalar([0.72, 0.55, 1.35, 1.25][i]),
    );
    own.ray_.value.copy(glare).multiplyScalar(shine);
    // The petals are drawn only while there are any.
    const wheels = folded ? petals : 1;
    lava.visible = sparks.visible = !folded && s.open > 0.002;
    lace.visible = shafts.visible = stands.visible = !folded;
    stone.geometry.instanceCount = 2 * BAYS;
    twins.geometry.instanceCount = 2 * BAYS * (wheels - 1);
    twins.visible = folded;
    iron.geometry.instanceCount = BAYS * wheels;
    stands.geometry.instanceCount = 2 * BAYS;
    wax.geometry.instanceCount = flames.geometry.instanceCount = G.CANDLES * BAYS * wheels;
  };
  w.updates.push((_, k) => {
    const s = act.read(k),
      { roseTint, wheel } = own;
    u.trekked.value = s.trek;
    own.beat_.value.set(s.swell, w.movement.response.mass[1], w.movement.response.mass[2], w.movement.drive);
    own.flight.value.set(
      omen.value.x,
      clamp(omen.value.y / 3.4),
      max(0, omen.value.y) * 0.8,
      smooth(2.5, 10, omen.value.y),
    );
    wheel.value.set(s.zoom, s.turn, s.swell, 0.85 + 0.3 * s.swell);
    act.waves.forEach((v, i) =>
      own.shake.value[i].set(
        v[0] + k * act.pace,
        v[1] * smooth(-3, 3, v[0]),
        30 * act.pace,
        still ? 1 / 3 : 1,
      ),
    );
    ground.step(s.open, u.clock.value);
    own.slant.value.set(s.fall, s.sweep);
    shine = 5.2 * (0.8 + 0.5 * s.swell);
    const ahead = s.ruin - s.trek;
    own.moonAt.value.set(-0.11 * act.side, clamp(14.4 / max(9, ahead + 2), 0.36, 0.9), -1);
    tint.setRGB(0, 0, 0);
    for (const { light } of glass.tiles) {
      const top = max(...light, 0.05);
      tint.r += (light[0] / top) ** 1.6;
      tint.g += (light[1] / top) ** 1.6;
      tint.b += (light[2] / top) ** 1.6;
    }
    tint.multiplyScalar(0.8 / glass.tiles.length).multiply(own.tone_.value);
    roseTint.value.copy(tint).multiplyScalar(0.9 + 0.35 * s.swell);
    const reach = 24,
      sag = (d) => [s.bowX * d * d, s.bowY * d * d];
    const [bx, by] = sag(reach);
    w.view([s.x, s.y, 0], [bx + 0.3 * s.x, mix(s.y + 1.7 + s.gaze, AXIS, s.aim) + by, -reach], s.fov, 1.2);
    w.camera.rotateZ(s.roll);
    w.camera.updateMatrixWorld();
    w.focus = 14;
    w.aperture = 0;
    // Where the great window stands on the screen, and how large its middle has opened.
    const high = Math.tan((w.camera.fov * Math.PI) / 360),
      parting = s.oculus > 0;
    const d = parting ? s.wall : FAR,
      [fx, fy] = sag(d);
    far.set(fx, AXIS + fy, -d).project(w.camera);
    own.wide.value = w.camera.aspect;
    const corner = Math.hypot(w.camera.aspect * (1 + abs(far.x)), 1 + abs(far.y)),
      size = parting ? (s.oculus * 6.6) / (max(0.3, s.wall) * high) : s.cover * (corner + 0.5) - 0.25,
      soft = parting ? 0.03 + 0.2 * size : 0.12 + 0.13 * smooth(0, 1, s.cover);
    veil.visible = s.cover > 0 && (parting ? size - soft < corner : s.cover < 1);
    act.split = veil.visible;
    own.veil.value.set(far.x, far.y, size, soft);
    const edge = parting
      ? 0.5 * smooth(0, 0.3, size)
      : 0.22 * smooth(0, 0.2, s.cover) * smooth(1, 0.7, s.cover);
    own.fringe.value.set(tint.r * edge, tint.g * edge, tint.b * edge, +!parting);
    put(s.cover >= 1 && !parting);
  });
  w.prepass = (renderer, width, height) => {
    if (!act.split) {
      if (aside.width > 1) aside.setSize(1, 1);
      return;
    }
    // On a very fine screen a smaller one will do for these few seconds.
    const scale = Math.min(1, 1440 / height),
      saved = renderer.getRenderTarget();
    const across = Math.ceil(width * scale),
      down = Math.ceil(height * scale);
    if (aside.width !== across || aside.height !== down) aside.setSize(across, down);
    put(true);
    veil.visible = false;
    try {
      renderer.setRenderTarget(aside);
      renderer.render(w.scene, w.camera);
    } finally {
      renderer.setRenderTarget(saved);
      veil.visible = true;
      put(false);
    }
  };
  w.hero = () => {
    const d = act.shown?.wall ?? FAR,
      s = act.shown;
    return d > 8 && d < 40 && s.cover >= 1
      ? { at: [s.bowX * d * d, AXIS + s.bowY * d * d, -d], radius: 6.6, turn: 0 }
      : null;
  };
  const { dispose } = w;
  w.dispose = () => {
    own.grit.value.dispose();
    glass.dispose();
    aside.dispose();
    ground.dispose();
    dispose?.call(w);
  };
  // The title, carved. It wraps the dispose above. A long name is cut wider in
  // its own measure, or its grooves would be hairs on the screen.
  grower(w, models.nets['growth-nave'], {
    // A short one is cut large, and would close up its own letters.
    widen: (page) => mix(mix(1.1, 1.5, smooth(2.5, 7, page.width)), 1.9, smooth(7, 13, page.width)),
    least: 0.055,
    wander: 0.4,
    spread: 0.6,
  });
  return w;
});

// Noise that repeats, in three grains, for stone, dust and fire.
export function grit(rng) {
  const n = 256,
    data = new Uint8Array(4 * n * n);
  const layer = (cells) => {
    const v = Float32Array.from({ length: cells * cells }, () => rng());
    return (x, y) => {
      const a = (x / n) * cells,
        b = (y / n) * cells,
        i = floor(a),
        j = floor(b),
        s = smooth(0, 1, a - i),
        t = smooth(0, 1, b - j);
      const at = (p, q) => v[(q % cells) * cells + (p % cells)];
      return mix(mix(at(i, j), at(i + 1, j), s), mix(at(i, j + 1), at(i + 1, j + 1), s), t);
    };
  };
  const grains = [4, 8, 16, 32, 64, 128].map(layer),
    other = [4, 8, 16, 32, 64, 128].map(layer);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = grains.map((f) => f(x, y)),
        b = other.map((f) => f(x, y)),
        i = 4 * (y * n + x);
      const sum = (v, from) =>
        v.slice(from).reduce((s, q, k) => s + q * 0.55 ** k, 0) /
        v.slice(from).reduce((s, _, k) => s + 0.55 ** k, 0);
      const wide = (v) => clamp(0.5 + 1.7 * (v - 0.5));
      data[i] = 255 * wide(sum(a, 0));
      data[i + 1] = 255 * wide(sum(b, 0));
      data[i + 2] = 255 * wide(sum(b, 2));
      data[i + 3] = 255 * wide(sum(a, 3));
    }
  const texture = new T.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const keys =
  'trek wall cover ruin twist bowX bowY open heat grow zoom turn swell oculus hoist x y aim gaze roll fov fall sweep'.split(
    ' ',
  );
class Walk {
  constructor(still, w, seed) {
    this.still = still;
    this.t = 0;
    this.clock = 0;
    this.speed = 2.6;
    this.side = seed % 2 ? 1 : -1;
    this.lap = 0;
    this.now = Object.fromEntries(keys.map((k) => [k, 0]));
    const trek = 6 * floor(200 * w.rng()) + 2;
    Object.assign(this.now, {
      trek,
      ruin: trek + laps[0].ruin[0],
      wall: FAR,
      y: 2.6,
      fov: 58,
      x: 1.1 * this.side,
      heat: 0.1,
      fall: 0.68,
      sweep: 0.22,
    });
    this.half = laps[0].ruin[1];
    this.last = { ...this.now };
    this.waves = Array.from({ length: 4 }, () => [-99, 0]);
    this.next = 0;
    this.since = 0;
    this.pace = 0.4;
    // The moonlight: where it is going, and by way of what.
    this.phrase = floor(3 * w.rng());
    this.held = 0;
    this.aim = [0.68, 0.22];
    this.lean = [...this.aim];
  }
  get acts() {
    return laps[this.lap % 2];
  }
  // The lap runs a little faster or slower, so that a cue meets a great moment.
  rate({ until, force }) {
    if (!(force > 0.7 && until < 14 && until > 1)) return 1;
    const cue = this.acts.cues.find((c) => c > this.t && abs(c - this.t - until) < 7);
    return cue ? clamp((cue - this.t) / until, 0.7, 1.35) : 1;
  }
  step(dt, w) {
    const s = this.now,
      { still } = this,
      { mass, punch } = w.meter.response,
      live = still ? 0.5 : 1;
    this.last = { ...s };
    this.clock += dt;
    // While the title lies on the floor the acts wait, and we do not look away from it.
    const reading = this.reading && s.open < 0.04 && !s.cover;
    if (!reading) this.t += dt * this.rate(w.foresight);
    const { t } = this,
      // Once the fold is all there is, the nave below it is the next one, not yet begun.
      changed = s.cover >= 1,
      { cues, fire, glass, sunk } = this.acts,
      [, folds, lets] = this.spread ?? cues,
      at = changed ? 0 : t;
    const go = (key, goal, rate) => (s[key] += (goal - s[key]) * -expm1(-rate * dt));
    // A swell takes its time to rise and longer to go.
    const bass = clamp(0.55 * mass[0] + 0.6 * punch[0]);
    go('swell', bass, bass > s.swell ? 5 : 1.4);
    this.since += dt;
    if (w.air.justBeat && this.since > 0.5) {
      this.since = 0;
      this.waves[this.next++ % 4] = [-4, 0.5 + 0.8 * punch[0]];
    }
    for (const v of this.waves) v[0] += this.pace;

    // With a phrase the moonlight swings over to somewhere else, in another colour.
    this.held += dt;
    if ((this.held > 6 && w.air.justBeat && punch[0] + punch[3] > 0.8) || this.held > 13) {
      this.held = 0;
      this.phrase++;
      const far = this.phrase % 2 ? -1 : 1;
      this.aim = [mix(0.5, 0.82, w.rng()), far * mix(0.12, 0.42, w.rng())];
    }
    this.lean.forEach((v, i) => (this.lean[i] += (this.aim[i] - v) * -expm1(-0.55 * live * dt)));
    go('fall', this.lean[0] + 0.05 * sin(0.17 * this.clock), 0.6);
    go('sweep', this.lean[1] + 0.09 * sin(0.23 * this.clock), 0.6);

    const wide = sunk ? 1 - ramp(...fire, at) : ramp(...fire, at),
      into = changed ? 1 : ramp(folds - 7, folds + 3, t),
      inside = ramp(folds + 1, folds + 14, t) * (changed || s.cover > 0);
    go('open', wide * (0.8 + 0.3 * s.swell), 2.2);
    go('heat', 0.1 + 0.9 * wide + 0.35 * s.swell * wide, 1.6);
    s.grow = smooth(...glass, at);
    go('twist', live * inside * 0.02 * this.side * (1 + 0.6 * s.swell), 0.8);
    go('bowX', live * 0.0011 * sin(0.19 * this.clock) * (1 - 0.7 * into + inside), 0.7);
    go(
      'bowY',
      live * (0.0009 * sin(0.13 * this.clock + 1) + 0.0004 * s.swell) * (1 - 0.7 * into + inside),
      0.7,
    );

    // The wheel keeps its distance until its time has come.
    const catching = changed ? smooth(lets, lets + 6, t) : 0;
    this.speed +=
      (live * (reading ? 0 : 2.5 + 1.1 * s.swell + 1.4 * inside + 2.6 * catching) - this.speed) * -expm1(-1.2 * dt);
    // Time grows long at the threshold.
    const pace = this.speed * mix(0.5, 1, smooth(1, 14, s.wall));
    s.trek += dt * pace;
    if (changed) s.wall -= dt * pace * max(catching, 0.55 * inside * smooth(36, 44, s.wall));
    s.oculus = changed ? clamp(1.05 * smooth(17, 1.5, s.wall) ** 1.5) : 0;
    s.zoom += dt * live * (0.035 + 0.09 * s.swell + 0.22 * inside + 0.3 * catching);
    s.turn += dt * live * (0.05 + 0.14 * s.swell + 0.1 * inside);

    go('y', mix(2.6 + 1.6 * wide + 0.25 * sin(0.31 * this.clock), AXIS, into), 1.1);
    go('x', (1 - into) * this.side * 1.2 * sin(0.21 * this.clock + 1.2), 0.9);
    go('aim', mix(0.12, 1, into), 1);
    // Now and then we look up into the vault, and to the moon while there is one.
    const ahead = s.ruin - s.trek,
      moon = smooth(46, 34, ahead) * smooth(4, 16, ahead);
    go('gaze', (1 - into) * (reading ? -4.4 : max(4.5 * smooth(0.35, 0.95, sin(0.36 * this.clock - 1.2)), 7.5 * moon)), reading ? 2.2 : 0.6);
    s.roll += dt * live * 0.09 * this.side * inside * (1 + 0.6 * s.swell);
    if (into === 0) go('roll', TAU * Math.round(s.roll / TAU), 0.5);
    go('fov', 58 + 14 * max(inside, 0.4 * into), 0.8);
    // After a passage the hoops come down on their chains.
    s.hoist = max(
      changed ? 1 : ramp(folds - 8, folds - 2, t),
      s.hoist - dt * 0.17 * smooth(0, 0.3, 1.1 - s.hoist),
    );
    if (!changed) {
      if (t > folds) s.cover = min(1, s.cover + dt / SPREAD);
      if (s.cover < 1) return;
      // Nothing of the old nave is left to be seen: build the next one behind the fold.
      this.spread = cues;
      this.lap++;
      this.half = this.acts.ruin[1];
      s.open = this.last.open = this.acts.sunk ? 1 : 0;
      s.heat = this.last.heat = this.acts.sunk ? 1 : 0.1;
      s.grow = this.last.grow = 0;
      s.hoist = this.last.hoist = 1;
      return 'covered';
    }
    // Until its middle opens, nobody sees where the next ruin stands.
    if (!s.oculus) this.last.ruin = s.ruin = s.trek + s.wall + this.acts.ruin[0];
    if (s.wall > 0.6) return;
    this.spread = null;
    s.wall = this.last.wall = FAR;
    this.t = 0;
    for (const key of ['cover', 'oculus', 'twist']) this.last[key] = s[key] = 0;
    return 'passed';
  }
  read(k) {
    const out = (this.shown ??= {});
    for (const key of keys) out[key] = mix(this.last[key], this.now[key], k);
    return out;
  }
}
