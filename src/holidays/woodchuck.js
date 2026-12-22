import { gradual } from '../gradual.js';
import { Parts, PI, snow, stone, wood } from '../craft.js';
import { fir } from '../greens.js';
import { random, smooth, TAU } from '../random.js';
import { backdrop } from '../radio/stage.js';
import { snowfall } from '../weather.js';
import { lane } from './lane.js';
import { frame, stage, titles } from './stage.js';
import { whistle } from './whistle.js';
import { animal, cardinal } from './woodchuck-rig.js';
import { drift, lamp } from './woodchuck-shadow.js';
import { butterflies, crocuses } from './woodchuck-spring.js';

const { sin, cos, abs } = Math;
const foot = [-2.32, 0],
  size = 0.84;

// The other side of the sky from the sunrise.
function west(w) {
  backdrop(
    w,
    /* glsl */ `
    vec3 sky(vec3 d,vec2 at){
      float up=max(0.,d.y);
      vec3 c=mix(vec3(.135,.125,.30),vec3(.42,.20,.36),smoothstep(0.,.075,up));
      c=mix(c,vec3(.105,.085,.28),smoothstep(.06,.24,up));
      c=mix(c,vec3(.012,.018,.085),smoothstep(.16,.52,up));
      vec2 q=d.xy/(abs(d.z)+.3)*58.,cell=floor(q);
      float h=hash21(cell);
      vec2 f=fract(q)-.5-.5*(vec2(fract(h*12.4),fract(h*43.2))-.5);
      c+=vec3(.9,.92,1.)*smoothstep(.94,1.,h)*exp(-dot(f,f)*230.)*(.7+.3*sin(clock*1.3+40.*h))*smoothstep(.14,.36,up)*1.3;
      float bar=fbm(vec2(d.x*2.+.004*clock,up*15.));
      c+=vec3(.30,.11,.15)*smoothstep(.52,.8,bar)*smoothstep(.03,.1,up)*smoothstep(.34,.14,up);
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
  for (let j = 0; j < 46; j++) {
    const c = burrow();
    const x = -17 + 34 * rng(),
      z = -7.5 - rng() * 11;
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
    const x = -6 + 11 * rng(),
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
  roll: 0,
  pitch: 0,
  up: 0,
  lean: 0,
  left: 0,
  right: 0,
  jaw: 0.01,
  wide: 0,
  look: 0,
  shut: 0,
  pop: 0,
};
const plain = { x: 0, grow: 0, face: 0, claws: 0, many: 0, hx: 0, hy: 0, hs: 0 };
// Where the camera stands: what it looks at, and from how far.
const shots = {
  stage: [0.05, 1.95, 8.9],
  wide: [0.75, 2.0, 11.9],
  face: [-2.0, 1.5, 4.9],
  line: [0.7, 1.95, 8.4],
  bloom: [0.4, 2.2, 8.6],
  sky: [1.9, 2.6, 10.2],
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
  const swarm = butterflies(w, rng, screen.crest);
  yield;
  const cue = {};
  w.updates.push(() => whistle(w.stroke, cue));
  const star = animal(w, cue, size);
  yield;
  star.root.position.set(foot[0], 0, foot[1]);
  cardinal(w, rng, cue, [
    [2.75, 0, 0.9],
    [1.9, 0, 0.6],
    [3.3, 0, 0.5],
  ]);
  snowfall(w, { volume: [16, 9, 12], count: 700, size: 0.5, follow: false, offset: [0, 3, -1], speed: 0.4 });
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
  const forced = MIDWINTER_QA && globalThis.midwinterOmen;
  let act = 'copy',
    age = 0,
    scene = 0,
    foot2 = 1,
    steps = 0,
    dance = Math.floor(3 * rng()),
    blink = 2.2;
  const long = { copy: 10.6, tease: 14.4, hat: 12, scare: 16.4, chorus: 19, spring: 17.5 };
  // Seconds since the flower let go of its petals, and the height of the crocuses.
  let petals = -1,
    grown = 0;
  const flower = { up: 0, open: 0 };
  const shot = [...shots.wide];
  const order = forced
    ? ['copy', 'chorus', 'spring', 'scare', 'hat']
    : ['copy', 'spring', 'scare', 'tease', 'hat', 'chorus', 'tease', 'spring', 'scare', 'hat'];
  // What each of them does at a time of an act. The shadow copies unless told.
  function direct(t, me, it) {
    const a = age,
      sway = sin(PI * steps);
    const between = (p, q) => a > p && a < q;
    let own = false;
    me.look = 0.6 * sin(0.7 * t);
    me.roll = 0.05 * w.movement.pose[4];
    if (act === 'copy') {
      if (a < 0.9) me.up = -1.9;
      if (between(2.2, 5.3)) {
        me.right = 2.25 + 0.35 * sin(9 * a);
        me.roll = 0.12;
      }
      if (between(5.3, 8.3)) {
        own = true;
        it.right = 2.25 + 0.4 * sin(9 * a);
        it.left = a > 6.6 ? 2.25 - 0.4 * sin(9 * a) : 0;
        it.roll = 0.16 * sin(4.5 * a);
        me.look = 1;
      }
      if (between(7.9, 10.4)) me.turn = 1;
    } else if (act === 'tease') {
      const round = Math.floor(a / 4.8),
        p = a - round * 4.8;
      if (p < 3.1) {
        own = true;
        me.look = p > 1.6 ? 1 : 0;
        const kind = (dance + round) % 3;
        if (kind === 0) {
          // Disco.
          it.right = foot2 > 0 ? 2.55 : 0.7;
          it.left = foot2 > 0 ? 0.7 : 2.55;
          it.lean = 0.5 * foot2;
          it.roll = -0.2 * foot2;
        } else if (kind === 1) {
          // It bows and swings its hat.
          it.right = 1.9;
          it.hx = 0.95 + 0.25 * foot2;
          it.hy = 0.15;
          it.hs = -0.9 - 0.4 * foot2;
          it.left = 1.1;
          it.lean = -0.5;
        } else {
          // It stretches and wobbles like a cobra.
          it.grow = 0.2;
          it.lean = 1.1 * sin(3.4 * a);
          it.roll = -0.4 * sin(3.4 * a + 0.8);
          it.left = it.right = 1.45 + 0.4 * sin(6.8 * a);
        }
      } else me.turn = 1;
    } else if (act === 'hat') {
      own = a < 9.6;
      if (a > 0.6 && a < 9) {
        it.right = 2.7;
        const out = smooth(4.2, 5.2, a) * (1 - smooth(7.4, 8.4, a));
        const lift = smooth(1.4, 2.6, a) * (1 - smooth(8, 9, a));
        it.hy = lift * (0.62 + 0.1 * foot2) - 0.1 * out;
        it.hx = 0.72 * out + 0.12 * lift;
        it.hs = -TAU * smooth(4.2, 7.6, a);
        it.face = 0.8 * smooth(1.2, 2, a) * (1 - smooth(8, 9, a));
      }
      if (a > 9) it.hs = -TAU;
      if (between(2.3, 8.6)) {
        me.pitch = -0.3;
        me.wide = 1;
        me.turn = a > 4.4 ? 0.5 : 0;
        if (a > 3.2) {
          me.right = 2.5 + 0.35 * foot2;
          me.left = 2.5 - 0.35 * foot2;
          me.up = 0.07 * (1 + foot2);
        }
      }
      if (a > 9.8) me.right = me.left = 2.75;
    } else if (act === 'scare') {
      own = true;
      const big = smooth(1, 3.4, a) * (1 - smooth(6.4, 8, a));
      it.grow = 0.24 * big;
      it.claws = it.face = big;
      it.left = it.right = 2.25 * big + 0.25 * big * sin(5 * a);
      it.lean = -0.75 * big;
      it.x = 0.1 * big;
      if (between(2.3, 3.2)) me.turn = 1;
      if (between(3.2, 4.6)) {
        // It turns to us with both paws on its cheeks, and its hat goes up.
        me.wide = 1.6;
        me.jaw = 0.16;
        me.left = me.right = 2.75;
        me.pop = 0.42;
        me.roll = 0.05 * sin(38 * a);
      }
      if (a > 4.5) me.up = a < 10.3 ? -1.95 : a < 12.6 ? -1.22 + 0.05 * sin(5 * a) : 0;
      if (between(8, 9)) it.turn = -1;
      if (between(9, 10)) it.turn = 1;
      if (between(8.6, 10.6)) it.left = it.right = 1.15;
      if (between(10.6, 11.6)) {
        it.turn = -1;
        it.left = it.right = 2.5;
        it.hy = 0.35;
      }
      if (between(11.6, 14.6)) it.up = -2.4;
      if (between(12.8, 14.8)) {
        me.turn = 1;
        me.left = me.right = a > 13.6 ? 1.2 : 0;
      }
      if (a > 14.6) own = false;
    } else if (act === 'spring') {
      // Its shadow has decided. It takes a flower out of the hat.
      own = true;
      const out = smooth(0.7, 1.7, a) * (1 - smooth(13.4, 14.6, a));
      it.hx = 1.4 * out;
      it.hy = -0.56 * out + 0.5 * sin(PI * out);
      it.hs = PI * out;
      it.right = 1.95 * out;
      it.left = between(2.4, 6.5) ? 2.2 + 0.4 * sin(4 * a) : 0;
      it.look = 1;
      it.roll = -0.12 * out;
      if (between(2.4, 6)) {
        me.turn = 1;
        me.wide = 1;
        me.pitch = -0.16;
      }
      if (between(6, 7.4)) {
        me.turn = 0.25;
        me.wide = 1.5;
        me.jaw = 0.12;
        me.pop = 0.2;
      }
      if (between(7.8, 14)) {
        me.turn = 0.4;
        me.pitch = -0.24;
        me.wide = 1;
        me.jaw = 0.09;
        me.left = me.right = 2.5 + 0.3 * sway;
        me.up = 0.13 * abs(sin(4.2 * a));
      }
    } else {
      own = true;
      it.many = smooth(0.6, 5.5, a) * 3 * (1 - smooth(15.5, 18, a));
      if (between(2, 4.2)) me.turn = 1;
      if (between(4.2, 5.8)) {
        me.wide = 1.6;
        me.jaw = 0.15;
        me.pop = 0.4;
        me.left = me.right = 2.7;
      }
      if (a > 6 && a < 17) {
        me.right = 1.9 + 0.7 * sway;
        me.left = 1.9 - 0.7 * sway;
        me.lean = 0.3 * sway;
        me.roll = -0.2 * sway;
        me.up = 0.06 * abs(sway);
      }
    }
    if (!own) for (const k in still) it[k] = hog[k];
    return own;
  }
  let since = 0;
  w.simulations.push((dt, air, t) => {
    age += dt;
    since += dt;
    if (air.accent.fresh && since > (calm ? 0.8 : 0.36)) {
      foot2 = -foot2;
      since = 0;
    }
    // One step of the dance on every beat, eased by the spring of the body.
    steps += (foot2 * 0.5 - steps) * -Math.expm1(-9 * dt);
    if (age > long[act] || (age > long[act] - 1.2 && air.accent.fresh)) {
      scene = (scene + 1) % order.length || 1;
      act = order[scene];
      age = 0;
      dance++;
      // The hat has turned once round. That is where it started.
      if (dark.hs < -6) dark.hs += TAU;
    }
    if (t > blink) blink = t + 2.6 + 1.6 * w.movement.pose[9];
    const me = { ...still },
      it = { ...still, ...plain };
    const own = direct(t, me, it);
    seek(hog, me, act === 'scare' && age > 4.4 && age < 6 ? 13 : 7, dt);
    seek(dark, it, own ? 7 : 12, dt);
    const on = act === 'spring';
    flower.up = on ? smooth(1.7, 5, age) * (1 - smooth(11.6, 13.4, age)) : 0;
    flower.open = on ? smooth(4.7, 6.4, age) * (1 - smooth(11, 12, age)) : 0;
    petals = on && age > 7.2 ? age - 7.2 : -1;
    if (on && age > 7.6) grown += dt;
    else if (act === 'scare' && age > 12) grown = Math.max(0, Math.min(grown, 3) - 1.6 * dt);
    // Nearer for a face, wider for a line of dancers, and up for what flies away.
    let to = shots.stage;
    if (act === 'scare' && age > 2.9 && age < 4.4) to = shots.face;
    if (act === 'chorus') to = age > 4.1 && age < 6 ? shots.face : shots.line;
    if (on) to = age < 7.4 ? shots.bloom : age < 13 ? shots.sky : shots.stage;
    const quick = -Math.expm1(-(calm ? 0.7 : to === shots.face ? 4.2 : 1.7) * dt);
    for (let i = 0; i < 3; i++)
      shot[i] += ((calm && to === shots.face ? shots.stage : to)[i] - shot[i]) * quick;
  });

  // Where a point of the puppet falls on the drift.
  const fall = (x, y, z) => {
    const k = z / (lamp[2] + z);
    return [(foot[0] + x * size - k * lamp[0]) / (1 - k), (y * size - k * lamp[1]) / (1 - k), -z];
  };
  const middle = fall(0, 1.45, 2.6),
    blossom = fall(1.5, 2.96, 2.9);

  const write = titles(
    w,
    [
      ['Six more', 'Weeks?'],
      ['Me and my', 'Shadow'],
      ['Hello there', 'Sunshine!'],
      ['Who goes', 'There?'],
      ['Out of', 'Hiding'],
    ],
    {
      y: 0.755,
      width: 0.335,
      above: true,
      ready: () => act === 'tease' || act === 'hat' || (act === 'scare' && age > 7 && age < 9),
    },
  );
  w.perch = lane(w, { at: 0.13, tall: 0.1 });

  w.updates.push((t) => {
    const a = w.movement.pose;
    const q = write(t);
    const shut = smooth(0.09, 0, abs(t - blink + 0.1)) * 0.94;
    // The real hat goes where its shadow goes. On an empty burrow it is a lid.
    const lone = act === 'hat' || Math.hypot(dark.hx, dark.hy) < 0.02 ? 1 : 0;
    star.pose(
      t,
      { ...hog, lids: 1 - shut },
      { x: lone * dark.hx, y: lone * dark.hy + hog.pop, z: 0, spin: lone * dark.hs, floor: 0.13 },
    );
    screen.set('shape', dark.x, dark.grow, dark.lean, dark.up);
    screen.set('limbs', dark.left, dark.right, dark.face, dark.claws);
    // The shadow of a lid is flat on the ground and out of sight.
    screen.set('hat', dark.hx, dark.hy, dark.hs, 0);
    screen.set('mood', dark.roll, dark.turn, steps, dark.many);
    const gone = petals < 0 ? 0 : smooth(0, 1.5, petals);
    screen.set('plant', flower.up, flower.open, 0.06 * sin(1.3 * t) + 0.05 * steps, gone);
    swarm(petals, blossom, w.camera.position);
    sprout((k) => {
      const q = Math.max(0, grown - 0.16 * k);
      return 1 - Math.exp(-3.4 * q) * cos(6.5 * q);
    });
    const sway = calm ? 0.2 : 1;
    const yaw = sway * (0.05 * a[4] + 0.03 * sin(0.15 * t));
    const [sx, sy, far] = shot.map((v, i) => v + (shots.wide[i] - v) * q);
    const range = far + 0.3 * a[6] * sway;
    frame(
      w,
      [sx + range * sin(yaw), sy - 0.25 + 0.18 * a[5] * sway, range * cos(yaw)],
      [sx, sy, 0],
      36.4,
      0.15 * q,
      1.36,
    );
    w.focus = range;
    w.aperture = 1.6;
  });
  w.hero = () => ({ at: middle, radius: 1.5, normal: [0, 0, 1] });
  return w;
});
