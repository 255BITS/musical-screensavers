import { gradual } from '../gradual.js';
import { Parts, PI, snow, stone, vec, wood } from '../craft.js';
import { fir } from '../greens.js';
import { mix, random, smooth, TAU } from '../random.js';
import { backdrop } from '../radio/stage.js';
import { snowfall } from '../weather.js';
import { lane } from './lane.js';
import { frame, stage, titles } from './stage.js';
import { whistle } from './whistle.js';
import { animal, cardinal } from './woodchuck-rig.js';
import { drift, lamp, sign } from './woodchuck-shadow.js';
import { butterflies, crocuses } from './woodchuck-spring.js';

const { sin, cos, abs } = Math;
const foot = [-2.32, 0],
  size = 0.84;

// The other side of the sky from the sunrise.
function west(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform int veilRow;
    vec3 sky(vec3 d,vec2 at){
      float up=max(0.,d.y);
      vec3 c=mix(vec3(.135,.125,.30),vec3(.50,.22,.36),smoothstep(0.,.08,up));
      c=mix(c,vec3(.20,.115,.34),smoothstep(.08,.27,up));
      c=mix(c,vec3(.055,.055,.22),smoothstep(.22,.50,up));
      c=mix(c,vec3(.015,.024,.11),smoothstep(.45,.85,up));
      vec2 q=d.xy/(abs(d.z)+.3)*58.,cell=floor(q);
      float h=hash21(cell);
      vec2 f=fract(q)-.5-.5*(vec2(fract(h*12.4),fract(h*43.2))-.5);
      c+=vec3(.9,.92,1.)*smoothstep(.94,1.,h)*exp(-dot(f,f)*230.)*(.7+.3*sin(clock*1.3+40.*h))*smoothstep(.14,.36,up)*1.3;
      // Thin rose bands catch the first light above the drift.
      vec2 wind=vec2(d.x*2.+.004*clock,up*15.);
      vec4 veil=fieldAt(neuralA,veilRow,8,wind*vec2(3.2,1.1));
      float bar=fbm(wind+.22*veil.xy)+.085*veil.z;
      c+=vec3(.30,.11,.15)*smoothstep(.52,.8,bar)*smoothstep(.03,.1,up)*smoothstep(.44,.18,up);
      // Where the sun comes up, the moon goes down on the other side.
      vec2 m=(d.xy/max(.1,-d.z)-vec2(.68,.135))/.052;
      float r=length(m),sea=fbm(m*1.3+4.);
      c+=vec3(.34,.20,.24)*exp(-max(0.,r-1.)*1.5)*step(d.z,0.);
      c=mix(c,mix(vec3(1.25,.92,.74),vec3(.80,.55,.56),smoothstep(.42,.62,sea))*(1.06-.22*r*r),smoothstep(1.03,.97,r)*step(d.z,0.));
      return c;
    }`,
  );
}

function* woodland(w, b, rng, crest) {
  const burrow = () => w.models.nets.burrow.sample(rng, 0.24);
  const catkin = () => w.models.nets.catkin.sample(rng, 0.21);
  const [x0, z0] = foot;
  b.cyl(wood(0x24140f), x0, -0.6, z0, 1.36 * size, 0.6, null, 48);
  for (let i = 0; i < 58; i++) {
    const a = (TAU * i) / 58,
      c = burrow(),
      r = (1.02 + 0.08 * c[0]) * size;
    b.ball(
      i % 3 ? stone(0x6b4334) : stone(0x3d2c38),
      x0 + r * sin(a),
      0.02 + 0.03 * c[3],
      z0 + r * 0.84 * cos(a),
      0.13 + 0.05 * c[5],
      0.1 + 0.05 * c[2],
      0.13,
      [0, a, 0],
    );
    b.ball(
      snow,
      x0 + r * 1.17 * sin(a),
      0.03 + 0.05 * c[3],
      z0 + r * cos(a),
      0.19,
      0.13 + 0.05 * c[1],
      0.2,
      [0, a, 0],
      14,
    );
  }
  yield;
  for (let j = 0; j < 40; j++) {
    const c = burrow();
    const x = 7 + 19 * rng(),
      z = -7 - rng() * 12;
    fir(b, x, -0.4, z, 1.9 + 0.7 * c[1] - 0.06 * z, { detail: 0, broad: 0.21 });
  }
  yield;
  // Two birches hold the edge of the picture.
  for (const [x, z, lean] of [
    [-5.9, -0.7, 0.05],
    [-6.9, -2.2, -0.04],
    [-7.9, -1.2, 0.02],
  ])
    b.at(x, 0, z, [0, 0, lean], () => {
      b.cyl(0xd9ccc4, 0, 3.6, 0, 0.19, 7.4, null, 13, 0.68);
      for (let j = 0; j < 44; j++) {
        const g = catkin(),
          y = 0.2 + j * 0.15,
          a = PI * g[3],
          r = 0.19 - 0.008 * y;
        b.ball(
          wood(0x40343c),
          r * sin(a),
          y,
          r * cos(a),
          0.05 + 0.06 * abs(g[4]),
          0.018,
          0.018,
          [0, a, 0],
          7,
        );
      }
      for (let j = 0; j < 7; j++) {
        const q = catkin();
        const base = 1.9 + 0.55 * j,
          v = [(j % 2 ? 1 : -1) * (0.8 + 0.5 * q[0]), base + 0.9 + 0.3 * q[5], 0.5 * q[6]];
        b.rod(0x7d6f76, [0, base, 0], v, 0.05, 7, 0.28);
        b.rod(snow, [0, base + 0.04, 0], [v[0], v[1] + 0.035, v[2]], 0.026, 7, 0.26);
      }
    });
  yield;
  // Tufts of dry grass on the crest.
  for (let i = 0; i < 26; i++) {
    const x = -7 + 14.5 * rng(),
      y = crest(x);
    for (let k = 0; k < 4; k++) {
      const g = catkin();
      b.rod(
        wood(0x4b2c30),
        [x + 0.05 * k, y - 0.1, -3.05],
        [x + 0.05 * k + 0.2 * g[2], y + 0.25 + 0.12 * g[0], -3.05],
        0.008,
        5,
        0.3,
      );
    }
  }
  yield* b.baking();
  return yield* crocuses(w, b, rng, catkin);
}

const still = {
  turn: 0,
  about: 0,
  roll: 0,
  pitch: 0,
  up: 0,
  lean: 0,
  left: 0,
  right: 0,
  jaw: 0.01,
  wide: 0,
  look: 0,
  lookUp: 0,
  brow: 0,
  worry: 0,
  stretch: 0,
  shut: 0,
};
const plain = { grow: 0 };
// Where the camera stands, what it looks at, and how wide it sees.
const shots = {
  sign: [1.3, 1.5, 9.4, 1.35, 2.45, -1, 36],
  pair: [-0.5, 1.7, 7.4, -0.55, 1.95, -1, 36],
  sky: [2.4, 0.95, 8.6, 1.3, 3.25, -1, 42],
};

// It is the second of February. The woodchuck comes out and sees its shadow,
// and the shadow sees that nobody is watching.
export const woodchuck = gradual(function* (models, seed, showTitle, edition) {
  const w = yield* stage.steps(models, seed, edition, {
    sky: 0x8d93d6,
    fill: 0x4b4688,
    light: 0xffb271,
    dir: [-0.82, 0.36, 0.5],
    fog: 0x4c3f72,
    fade: [10, 30],
    fields: { frost: 16 },
  });
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const rng = random(seed ^ 0x524c);
  w.titleHalo = 0.5;
  west(w);
  yield;
  const screen = yield* drift(w, foot, size);
  yield;
  const b = new Parts(w, seed);
  const sprout = yield* woodland(w, b, rng, screen.crest);
  const swarm = yield* butterflies(w, rng, screen.crest);
  yield;
  const cue = {};
  w.updates.push(() => whistle(w.stroke, cue));
  const star = animal(w, cue, size);
  yield;
  star.root.position.set(foot[0], 0, foot[1]);
  const bird = cardinal(w, rng, cue, [
    [2.3, 0, 0.9],
    [1.5, 0, 0.6],
    [2.7, 0, 0.4],
  ]);
  snowfall(w, { volume: [16, 9, 12], count: 440, size: 0.46, follow: false, offset: [0, 3, -1], speed: 0.4 });
  w.point(0, -2.9, 1.7, 2.3, 0xffa866, 1.2, 5);
  w.bloom = 0.1;
  w.exposure = 0.98;

  const hog = { ...still },
    dark = { ...still, ...plain },
    speed = new Map([hog, dark].map((o) => [o, Object.fromEntries(Object.keys(o).map((k) => [k, 0]))]));
  hog.up = dark.up = -1.9;
  function seek(o, want, rate, dt) {
    const v = speed.get(o);
    for (const k in want) {
      v[k] += (rate * rate * (want[k] - o[k]) - 1.7 * rate * v[k]) * dt;
      o[k] += v[k] * dt;
    }
  }
  let act = 'copy',
    age = 0,
    steps = 0,
    blink = 2.2,
    petals = -1,
    grown = 0,
    next = 'spring';
  const length = { copy: 10, watch: Infinity, spring: 24, tease: 9 };
  const flower = { up: 0, open: 0 };
  const shot = [...shots.sign],
    drive = shot.map(() => 0);

  // The shadow finishes a wave after its owner has stopped. Most of
  // the time the two stay together, listening to the bird. An accent
  // can let the shadow take the lead again.
  w.simulations.push((dt, air, t) => {
    age += dt;
    if (age > length[act]) {
      act = 'watch';
      age = 0;
    }
    if (act === 'watch' && age > 2.8 && air.accent.fresh) {
      act = next;
      next = act === 'spring' ? 'tease' : 'spring';
      age = 0;
    }
    if (t > blink) blink = t + 3.7 + 1.3 * w.movement.pose[9];
    const me = { ...still },
      it = { ...still, ...plain };
    const a = age;
    const hold = (begin, end) => smooth(begin, begin + 0.8, a) * (1 - smooth(end - 0.8, end, a));
    me.look = 0.46 * sin(t * 0.69);
    me.roll = 0.05 * w.movement.pose[4];
    me.turn = 0.18 + 0.21 * w.movement.pose[6];
    me.pitch = 0.05 * sin(0.82 * t);
    const on = act === 'spring';
    let view = act === 'copy' && a < 7 ? 'sign' : on && a > 5 && a < 17 ? 'sky' : 'pair';
    let own = false;
    if (act === 'copy') {
      me.up = -1.9 * (1 - smooth(0.36, 1.6, a));
      me.right = (1.86 + 0.21 * sin(4.1 * a)) * hold(1.6, 5.1);
      me.turn += 0.73 * hold(6, 9.9);
      own = a > 4 && a < 8.5;
      if (own) {
        it.right = (1.86 + 0.25 * sin(4.1 * a)) * (1 - smooth(6.6, 8.1, a));
        it.roll = 0.13 * sin(2.25 * a);
        me.look = 1;
      }
    } else if (act === 'tease') {
      // By the time the animal looks around, its shadow is the right height again.
      const reach = hold(1, 6.7);
      own = true;
      it.grow = 0.16 * reach;
      it.lean = -0.47 * reach;
      it.right = (1.79 + 0.22 * steps) * reach;
      it.turn = -0.45 * reach;
      me.turn += 0.69 * hold(4.3, 8.4);
      me.pitch -= 0.16 * hold(4, 7.6);
      me.brow = 0.6 * reach;
    } else if (on) {
      own = true;
      it.right = 1.95 * hold(0.2, 14.7);
      it.roll = -0.095 * hold(1.5, 12);
      me.turn += 0.69 * hold(2.4, 10);
      me.pitch -= 0.22 * hold(3.8, 16.2);
      me.lookUp = hold(5.5, 17);
      me.look = 0.81 * hold(9, 15);
      me.brow = 0.38 * hold(3, 12);
    }
    if (!own) Object.assign(it, hog);
    seek(hog, me, 7, dt);
    seek(dark, it, own ? 7 : 12, dt);
    steps += (air.accent.body - steps) * (1 - Math.exp(-6 * dt));
    flower.up = on ? smooth(1.7, 5, age) * (1 - smooth(11.6, 13.4, age)) : 0;
    flower.open = on ? smooth(4.7, 6.4, age) * (1 - smooth(11, 12, age)) : 0;
    petals = on && age > 7.2 ? age - 7.2 : -1;
    if (on && age > 7.6) grown = Math.min(6, grown + dt);
    else if (act === 'tease') grown = Math.max(0, grown - 1.4 * dt);

    // Keep the shadow and its owner together even on narrow screens.
    if (w.camera.aspect < 1.21 && view === 'sign') view = 'pair';
    const to = shots[view],
      rate = calm ? 0.65 : 1.65;
    for (let i = 0; i < shot.length; i++) {
      drive[i] += (rate * rate * (to[i] - shot[i]) - 2 * rate * drive[i]) * dt;
      shot[i] += drive[i] * dt;
    }
  });

  // Where a point of the puppet falls on the drift.
  const fall = (x, y, z) => {
    const k = z / (lamp[2] + z);
    return [(foot[0] + x * size - k * lamp[0]) / (1 - k), (y * size - k * lamp[1]) / (1 - k), -z];
  };
  const middle = fall(0, 1.45, 2.6),
    blossom = fall(1.27, 2.66, 2.9);

  // The words fall on the snow. This is where they are in the picture.
  const card = { x: 0.7, y: 0.6, width: 0.5, height: 0.5, shiftX: 0, shiftY: 0 };
  const corner = vec();
  function frameDrift(t, q) {
    const a = w.movement.pose;
    const sway = calm ? 0.2 : 1,
      tall = w.camera.aspect < 1.21;
    const [ex, ey, ez, ax, ay, az, fov] = shot.map((v, i) => mix(v, (tall ? shots.pair : shots.sign)[i], q));
    const far = Math.hypot(ex - ax, ez - az),
      yaw = Math.atan2(ex - ax, ez - az) + sway * (0.03 * a[4] + 0.022 * sin(0.15 * t)),
      range = far * (1 + 0.02 * a[6] * sway);
    frame(
      w,
      [ax + range * sin(yaw), Math.max(0.35, ey + 0.1 * a[5] * sway), az + range * cos(yaw)],
      [ax, ay, az],
      fov,
      0,
      tall ? 1.66 : 1.36,
    );
  }
  // The sign is projected from this frame's camera, including on resize.
  function locate(t, q) {
    frameDrift(t, q);
    const at = [-0.5, 0.5].map((k) => {
      corner.set(sign[0] + k * sign[2], sign[1] + k * sign[3], -2.8).project(w.camera);
      return [0.5 + 0.5 * corner.x, 0.5 + 0.5 * corner.y];
    });
    card.width = Math.max(0.05, at[1][0] - at[0][0]);
    card.height = Math.max(0.05, at[1][1] - at[0][1]);
    card.x = (at[0][0] + at[1][0]) / 2;
    card.y = (at[0][1] + at[1][1]) / 2;
    return card;
  }
  const write = titles(w, { y: 0.755, width: 0.335, above: true, place: locate });
  const print = w.scene.children.filter((m) => m.material?.uniforms?.reveal);
  function cast() {
    if (!print.length) return;
    const { ink, reveal, fade } = print[0].material.uniforms,
      flat = w.camera.aspect >= 1.21;
    screen.set('word', reveal.value, flat && ink.value.image?.data && !w.ending ? fade.value : 0);
    if (ink.value.image?.data) screen.pose.ink.value = ink.value;
    if (flat) for (const mesh of print) mesh.visible = false;
  }
  const { dispose } = w;
  w.dispose = () => {
    screen.blank.dispose();
    dispose?.call(w);
  };
  w.perch = lane(w, { at: 0.13, tall: 0.1 });

  w.updates.push((t) => {
    const q = write(t);
    const shut = smooth(0.09, 0, abs(t - blink + 0.1)) * 0.94;
    star.pose(t, { ...hog, lids: 1 - shut });
    screen.set('shape', dark.grow, dark.lean, dark.up, dark.roll);
    screen.set('limbs', dark.left, dark.right, dark.turn, 0);
    const gone = petals < 0 ? 0 : smooth(0, 1.5, petals);
    screen.set('plant', flower.up, flower.open, 0.06 * sin(1.3 * t) + 0.05 * steps, gone);
    sprout(grown, screen.pose.beds.value);
    screen.set('guest', bird.x, bird.z, bird.y);
    if (w.camera.aspect < 1.21 || !print.length) frameDrift(t, q);
    cast();
    swarm(petals, blossom, w.camera.position);
    w.focus = Math.hypot(w.camera.position.x - foot[0], w.camera.position.z);
    w.aperture = 1.3;
  });
  w.hero = () => ({ at: middle, radius: 1.5, normal: [0, 0, 1] });
  return w;
});
