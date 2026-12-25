import * as T from 'three';
import { clamp, mix, smooth, wrap } from '../../random.js';
import { color, uniform } from '../../world.js';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { Swarm, lanterns, stars, toMap } from './lampyris-swarm.js';
import { Figure, away, eyrie } from './lampyris-heavens.js';
import { Wake } from './lampyris-wake.js';
import * as valley from './lampyris-valley.js';
import { Guest, Herald } from './lampyris-guests.js';
import { StagLegs, flight } from './lampyris-stride.js';
import { Owl } from './lampyris-owl.js';
import { Dippers } from './lampyris-dippers.js';
import { raise } from './lampyris-beasts.js';
import { lampyrisWords } from './lampyris-words.js';
import { gradual } from '../../gradual.js';

// A meadow at dusk. The lanterns of the fireflies are coupled oscillators
// (lampyris-swarm.js); the song draws them together. Their waves are the only
// lamp in the valley, and each one finds an animal that stood unseen in the dark.
// The light stays on whoever has been found, and the pond shows it too. And they
// are drawn once more above, in stars. Only the stag has no such
// place until its light gets up, walks out over the water with the living stag
// for a reflection, and leaps into the sky.
const skies = [
  // Zenith, upper sky, horizon, haze, afterglow.
  [0x050b26, 0x15305f, 0x44648f, 0x1c3258, 0xe8683c],
  [0x090a2a, 0x232c62, 0x5c5484, 0x262f55, 0xd84a58],
  [0x04122a, 0x103a5a, 0x40707f, 0x18384f, 0xe07a34],
];

export const lampyris = gradual(function* (models, seed) {
  for (const kind of ['stag', 'fox', 'owl', 'hare', 'heron']) yield* raise(kind);
  const w = studio(models, seed, 'lampyris', { bloom: 0.24, exposure: 1.02 });
  const u = w.uniforms,
    { rng, design } = w;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  w.palette([0xa6f02c, 0xffcf3a, 0xfff0c4], [0x59e88a, 0xd9f64a, 0xfff4c8], [0xd8d62a, 0xffab36, 0xffe9c0]);
  const hand = design[1] + 0.8 * (rng() - 0.5) > 0 ? 1 : -1;
  const sky = skies[Math.floor(rng() * skies.length)];
  const land = valley.terrain(rng, hand);
  // The stag needs the stage to itself, and time for its walk before the next
  // great moment, when it leaps.
  // Nor while a title is being read: the camera would be called away.
  const ready = () => owl.here === 0 && w.foresight.until > 10 && !(u.wordsTake?.value.z > 0);
  const omen = omens(w, { rest: 40, first: 19, rise: 1.5, hold: 22.5, fall: 3, ready });
  const owl = new Owl(w, hand, still, seed);
  const map = yield* valley.landMap(land);
  Object.assign(u, {
    airs: uniform(sky.map((c) => color(c))),
    herald: uniform(new T.Vector4(0, 2, -20, 0)),
    glade: uniform(new T.Vector2(-0.1 * hand + 0.05 * design[2], 0.4 * design[6])),
    land: uniform(map),
    mirror: uniform(0),
    mirrorMap: uniform(null),
    mirrorView: uniform(new T.Matrix4()),
  });
  const swarm = new Swarm(w, rng);
  valley.heavens(w);
  stars(w);
  const forest = valley.forest(w, land);
  yield* valley.floor(w, land);
  const { perch } = yield* valley.trees(w, rng, land, hand);
  const lairs = haunts(land, hand);
  const mow = yield* valley.grasses(w, rng, land, 30000, lairs);
  const spires = [];
  for (let i = 0; i < 17; i++) {
    // Two stands frame the water, a few more wait on the far bank.
    const s = i % 3 ? hand : -hand;
    const d = i < 12 ? 3.7 + 2.6 * rng() : 9 + 7 * rng();
    let x = s * (d * (0.36 + 0.3 * rng()) + 0.1);
    while (land.shore(x, -d) < 0.5 && Math.abs(x) < 14) x += 0.3 * s;
    spires.push([x, -d, 0.95 + 0.5 * rng()]);
  }
  yield;
  valley.foxgloves(w, rng, land, spires);
  yield;
  const drops = valley.pond(w);
  valley.mist(w);
  valley.moths(w);
  owl.build();
  lanterns(w, 1500);
  const wake = new Wake(w);
  // The atlas: where each has its place, and how high it stands there.
  const right = hand > 0 ? 0 : Math.PI,
    left = Math.PI - right;
  // How well its figures are seen: only by who looks up. From the bank they are
  // a few stars more behind the leaves.
  u.raised = uniform(0.02);
  const atlas = {};
  for (const [kind, x, y, tall, heading] of [
    ['stag', 0.02, 0.56, 0.42, right + 0.28 * hand],
    ['fox', -0.45, 0.42, 0.2, right + 0.3 * hand],
    ['hare', 0.45, 0.42, 0.21, left - 0.35 * hand],
    ['owl', -0.45, 0.8, 0.22, -Math.PI / 2],
    ['heron', 0.5, 0.78, 0.27, left - 0.2 * hand],
  ]) {
    atlas[kind] = new Figure(w, kind, x * hand, y, tall, heading);
    yield;
  }
  yield;
  const sight = timeline(w, { rng, hand, lairs, land, omen, perch, drops, swarm, still, atlas, owl, wake });
  lampyrisWords(w, sight);

  // The pond is a second picture of the valley from under the water.
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  u.mirrorMap.value = target.texture;
  const below = new T.PerspectiveCamera();
  below.layers.set(1);
  const ahead = new T.Vector3();
  w.prepass = (renderer, width, height) => {
    forest.paint(renderer);
    swarm.run(renderer);
    const { camera } = w;
    target.setSize(Math.ceil(width * 0.5), Math.ceil(height * 0.5));
    below.fov = camera.fov;
    below.aspect = camera.aspect;
    below.near = camera.near;
    below.far = camera.far;
    below.position.copy(camera.position);
    camera.getWorldDirection(ahead).add(camera.position);
    below.position.y *= -1;
    below.lookAt(ahead.x, -ahead.y, ahead.z);
    below.updateProjectionMatrix();
    below.updateMatrixWorld();
    u.mirrorView.value.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse);
    u.mirror.value = 1;
    mow(true);
    renderer.setRenderTarget(target);
    renderer.render(w.scene, below);
    u.mirror.value = 0;
    mow(false);
  };
  const { dispose } = w;
  w.dispose = () => {
    for (const thing of [target, map, swarm, forest]) thing.dispose();
    dispose?.call(w);
  };
  return w;
});

// Where each animal stands all evening: across, behind the far shore, and which
// way it looks; 0 is right. Three, with clear air around each even with its head
// down, on one side of the meadow, so that neither creature of light forms or
// walks where one of them is.
function haunts({ shore }, hand) {
  const right = hand > 0 ? 0 : Math.PI,
    left = Math.PI - right;
  return [
    [3.75, 0.7, left + 0.35 * hand], // Stag, clear of where the one of light lands
    [5.1, 0.5, left - 0.3 * hand], // Hare
    [5.75, -1.3, left + 0.2 * hand], // Heron, in the water, clear of the oak
  ].map(([x, back, heading]) => {
    let z = -11;
    while (shore(x * hand, z) < 0.45 && z > -24) z -= 0.1;
    return [x * hand, z - back, heading];
  });
}

function timeline(w, { rng, hand, lairs, land, omen, perch, drops, swarm, still, atlas, owl, wake }) {
  const u = w.uniforms;
  const { ground } = land;
  const foot = (x, z) => Math.max(-0.12, ground(x, z)) - 0.02;
  // In the order in which the light finds them; together is with the one before.
  const cast = [
    { kind: 'stag', size: 1.45, glow: 1.6, at: lairs[0] },
    { kind: 'hare', size: 1.75, glow: 1.6, at: lairs[1], together: true },
    { kind: 'owl', size: 1.8, glow: 5, perch: true },
    { kind: 'heron', size: 1.6, glow: 1.5, at: lairs[2] },
  ];
  for (const c of cast) c.guest = new Guest(w, c.kind, c);
  for (const c of cast)
    Object.assign(c, { eyes: 0, wet: 0, down: 0, look: 0, until: 0, found: -1, risen: -1 });
  const herald = new Herald(w);
  const stag = new StagLegs(w.gaits, herald);
  const dippers = new Dippers(w);
  // Each is there from the first frame, dark until the light finds it.
  for (const c of cast) {
    if (c.perch) {
      const [x, y, z] = perch[2];
      // It faces the viewer; only its head will turn.
      c.heading = -Math.atan2(-z, -x);
      c.guest.put(x, z + 0.22, -c.heading, y + 0.13);
    } else {
      const [x, z, heading] = c.at;
      Object.assign(c, { x, z, heading });
      c.guest.put(x, z, -heading, c.guest.kind === 'heron' ? -0.1 : foot(x, z));
    }
    c.guest.show(1, 0, 0);
  }
  // Seconds of the stag's own act: when it bows, and when it leaps.
  let bends = 8.6,
    leaps = 14.2;
  const lake = 1.1 * hand;
  const lerp3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
  let home = [lake, 0, -13],
    sky = -1,
    splashed = false,
    sipped = false,
    foxRisen = -1;

  // The song as an oscillator that locks onto its beats. The swarm answers
  // every eighth one, about once in four seconds.
  let age = 0,
    period = 0.5,
    since = 9,
    beat = 0,
    trust = 0,
    held = 0,
    chapter = 0,
    begun = 0,
    next = 0,
    foundAt = 0,
    dropped = 0,
    drop = 0;
  // strength, lag, spread, pull of the song, how late the far end answers
  const bonds = {
    alone: [0.5, 0, 0.6, 0, 1],
    pairs: [2.6, 0.2, 0.42, 0.25, 1.6],
    sweep: [4.6, 0.3, 0.24, 3, 1.35],
    rings: [4.6, 0.35, 0.24, 3, 1.9],
    islands: [7.5, 1.36, 0.2, 0, 1],
    valley: [6.5, 0, 0.16, 6, 0.22],
    apart: [0.2, 0, 0.75, 0, 1],
  };
  const now = bonds.alone.slice();
  const plan = ['pairs', 'sweep', 'rings', 'valley', 'apart', 'sweep', 'islands', 'valley', 'apart', 'rings'];
  const spans = { pairs: 4.4, sweep: 9, rings: 9, valley: 9, apart: 4.2, islands: 9 };
  let front = [0.5, 0.15, 1.35, 0];
  const turnTo = (to) => {
    chapter = to;
    begun = age;
    const name = plan[to % plan.length],
      way = (rng() < 0.5 ? -1 : 1) * (0.6 + 0.4 * rng());
    if (name === 'sweep') front = [way, 0.75 * (rng() - 0.3), 1.35, 1];
    if (name === 'rings') front = [0.5 + 0.3 * way, 0.25 + 0.4 * rng(), 1.9, 0];
    if (name === 'valley') front = [0.5, 0.3, 0.22, 0];
  };
  const late = (x, z) => {
    const [a, b] = toMap(x, z);
    return (
      front[2] *
      (front[3]
        ? (a - 0.5) * front[0] + (b - 0.5) * front[1]
        : Math.hypot((a - front[0]) * 1.6, b - front[1]))
    );
  };
  w.simulations.push((dt, air) => {
    age += dt;
    since += dt;
    const loud = air.level > 0.05 || w.meter.drive > 0.1;
    held = clamp(held + (loud ? dt / 1.5 : -dt / 2.2));
    if (air.justBeat) {
      let gap = since;
      while (gap < 0.38 && gap > 0.05) gap *= 2;
      while (gap > 0.86) gap /= 2;
      if (since < 3) period += (gap - period) * (Math.abs(gap - period) < 0.12 ? 0.22 : 0.06);
      const off = wrap(beat + 0.5, 1) - 0.5;
      beat -= off * 0.3;
      trust = Math.min(1, trust + 0.2);
      since = 0;
    } else if (since > 2) trust = Math.max(0, trust - dt * 0.4);
    beat += dt / period;
    // From the owl on, the waves run outwards from where it stood.
    if (owl.here > 0.3) {
      chapter = 2;
      begun = age;
      front = [...toMap(owl.x, owl.z), 1.9, 0];
    }
    const name = plan[chapter % plan.length];
    const magic = omen.value.x > 0.02;
    if (held > 0.5 && !magic && age - begun > spans[name] && (air.justBeat || age - begun > spans[name] + 2))
      turnTo(chapter + 1);
    if (magic && name !== 'rings') turnTo(2);
    if (held < 0.05 && chapter % plan.length) chapter = begun = 0;
    const goal = held < 0.3 ? bonds.apart : bonds[name];
    for (let i = 0; i < 5; i++) now[i] += (goal[i] - now[i]) * -Math.expm1(-dt * (i === 3 ? 1.6 : 1.1));
    const pace = still ? 0.5 : 1;
    const rate = 0.25 * pace * (0.5 / period) * (1 + 0.06 * w.movement.pose[3]);
    const phase = 0.125 * pace * beat;
    swarm.push(
      [now[0], now[1], rate, now[2]],
      [now[3] * (0.35 + 0.65 * trust) * held, wrap(phase, 1), 0, dt],
      front.slice(),
    );

    // Finding the animals, in the dark between waves or in their light.
    for (const c of cast) {
      const x = c.perch ? 3 * hand : c.x,
        z = c.perch ? -13 : c.z;
      const local = wrap(phase - late(x, z), 1);
      c.dark = local > 0.6 && local < 0.9;
      c.lit = local < 0.45;
    }
    if (owl.step(dt, !magic && omen.value.y < 0)) splash(owl.x, owl.z, 2.4);
    direct(dt, magic);
    const first = cast[next];
    if (
      first &&
      held > 0.3 &&
      !magic &&
      first.dark &&
      (first.together ? age - foundAt > 1.6 : shot.seeks === next && age - shot.since > 1.7)
    ) {
      first.found = age;
      first.until = age + 14 + 8 * rng();
      foundAt = age;
      next++;
    }
    // The owl's light finds whoever is still unknown.
    if (owl.since > 0.45 && owl.since < 1 && first && age - foundAt > 1) {
      do Object.assign(cast[next], { found: age, until: age + 14 + 8 * rng() });
      while (cast[++next]?.together);
      foundAt = age;
    }
    for (const [i, c] of cast.entries()) {
      const seen = c.found >= 0;
      const old = age - c.found;
      if (atlas[c.kind] && c.kind !== 'stag') atlas[c.kind].show(Math.max(seen ? old - 1.4 : -1, c.risen));
      // In the dark it may lower its head to the grass, or look about.
      if (seen && !magic && age > c.until && c.dark) {
        c.down = c.perch ? 0 : (rng() < 0.45) * 1;
        c.look = 1.5 * (rng() - 0.5);
        c.until = age + 9 + 7 * rng();
      }
      if (c.risen >= 0) c.risen += dt;
      // The pond is left to the stag of light.
      const known = (seen || (shot.seeks <= i && shot.last >= i)) && !magic;
      c.wet = clamp(c.wet + (known ? dt : -dt) / 1.8);
      const want = seen ? (old < 0.5 ? 0 : c.lit ? 1 : 0.75) * (old < 5 || magic ? 1 : 0.5) : 0;
      c.eyes += (want - c.eyes) * -Math.expm1(-dt * 4);
      c.sway = i;
    }

    if (foxRisen >= 0) atlas.fox.show((foxRisen += dt));
    const t = omen.value.y,
      { until } = w.foresight;
    // It leaps with the song, if that is known.
    if (t >= 0 && t < 0.1) {
      leaps = until > 9 && until < 17 ? t + until : 14.2;
      bends = leaps - 5.6;
    }
    stagOfLight(t, dt);
    if (owl.here) u.herald.value.set(owl.x, 3.4, owl.z + 1.2, owl.lamp);
    for (const c of cast) {
      const { nod } = c.guest.own;
      const { value: v } = nod;
      const e = -Math.expm1(-dt * 2.6);
      let pitch = -c.down,
        yaw = c.look + 0.12 * Math.sin(0.4 * age + 2 * c.sway);
      if ((t >= 0.6 && t < 24) || (owl.here > 0.4 && !c.perch)) {
        // Everyone looks up and follows it.
        const at = c.perch ? [perch[2][0], perch[2][2]] : [c.x, c.z];
        const way = Math.atan2(u.herald.value.z - at[1] + 0.001, u.herald.value.x - at[0]);
        yaw = clamp(wrap(Math.PI - c.heading - way, 2 * Math.PI) - Math.PI, -1.7, 1.7);
        pitch = 0.12 + 0.45 * smooth(leaps, leaps + 2, t);
      }
      const small = c.guest.kind === 'hare' || c.guest.kind === 'owl' || c.guest.kind === 'heron';
      v.x += ((small ? 0.05 : 1.25) * pitch - v.x) * e;
      v.y += ((small ? 0.05 : 0.6) * pitch - v.y) * e;
      v.z += ((small ? 0.1 : -0.25) * pitch - v.z) * e;
      v.w += (yaw - v.w) * e;
      c.guest.show(1, c.eyes, c.wet);
    }
    for (const d of drops) d.z += dt;
    if (t < 0 && age - dropped > 0.9 && (air.justBeat || age - dropped > 3.4)) {
      dropped = age;
      const a = rng() * 6.28,
        r = Math.sqrt(rng());
      dippers.dip(
        1.1 * hand + 5 * r * Math.cos(a),
        -10.8 + 2.8 * r * Math.sin(a),
        0.7 + 0.7 * w.meter.response.punch[0],
        rng() < 0.5 ? -1 : 1,
      );
    }
    dippers.step(dt, splash);
  });

  // The camera looks for the next animal over the water, lifts its eyes to the
  // stars that joined for it, and steps back.
  const shot = { name: 'wide', since: 0, seeks: -1, last: -1, focus: 0, stars: -1 };
  const figure = (i) => cast[i].kind !== 'stag' && atlas[cast[i].kind];
  const goal = { eye: [0, 2.3, 0.35], at: [0.3 * hand, 3, -18], fov: 41 };
  let turns = 0,
    // Where the present shot will come to rest, whatever way it goes there.
    stand = [...goal.eye];
  function cut(name) {
    shot.name = name;
    shot.since = age;
  }
  function direct(dt, magic) {
    // It lingers where a title stands, until the title has been read.
    const reading = w.inscription?.live && u.wordsTake.value.z > 0;
    if (reading) shot.since += dt;
    const old = age - shot.since;
    const along = cast[shot.focus];
    if (magic) {
      if (shot.name !== 'stag') cut('stag');
    } else if (owl.near) {
      if (shot.name !== 'owl') cut('owl');
      shot.seeks = shot.last = shot.stars = -1;
    } else if (shot.name === 'owl') cut('wide');
    else if (shot.name === 'stag') cut('wide');
    else if (reading);
    else if (shot.name === 'wide' && old > (turns ? 2.6 : 1.2) && held > 0.3) {
      // Someone new, or one that we have not looked at for a while.
      let who = next;
      if (!cast[who])
        do who = (shot.focus + 1 + Math.floor(3 * rng())) % cast.length;
        while (cast[who].together);
      shot.focus = who;
      shot.seeks = next === who ? who : -1;
      shot.last = who;
      while (cast[shot.last + 1]?.together) shot.last++;
      turns++;
      cut('near');
    } else if (
      shot.name === 'near' &&
      old > (along.found < 0 ? 9 : along.found > shot.since ? 2.6 + along.found - shot.since : 6)
    ) {
      shot.seeks = shot.last = -1;
      // Up to the stars of someone in this group.
      let i = shot.focus;
      do if (figure(i) && cast[i].found >= 0 && cast[i].risen < 0) shot.stars = i;
      while (cast[++i]?.together);
      cut(shot.stars >= 0 ? 'lift' : sky >= 0 && turns % 4 === 0 ? 'sky' : 'wide');
    } else if ((shot.name === 'lift' || shot.name === 'sky') && old > 9) {
      shot.stars = -1;
      cut('wide');
    }
    const up = shot.name === 'lift' || shot.name === 'sky' || (magic && omen.value.y > leaps + 0.6);
    u.raised.value += ((up ? 1 : 0.02) - u.raised.value) * -Math.expm1(-dt * 1.1);
    frame(omen.value.y);
    stand = [...goal.eye];
    // Past the boughs of the oak, not through them.
    if ((eye[2] + 10) * (goal.eye[2] + 10) < 0) goal.eye[0] = -5.5 * hand;
    const slow = shot.name !== 'stag' && !owl.near;
    const pace = -Math.expm1(-dt / (shot.name === 'stag' ? 0.62 : slow ? 1.05 : 0.85));
    // It walks and turns its head at the pace of somebody who does not want to
    // be heard: so many metres, and so much of a turn, in a second.
    const ease = (a, b, most) => {
      const by = b.map((v, i) => (v - a[i]) * pace),
        hold = Math.min(1, (most * dt) / (Math.hypot(...by) + 1e-9));
      for (let i = 0; i < 3; i++) a[i] += by[i] * hold;
    };
    ease(glide.eye, goal.eye, slow ? 3.6 : owl.near ? 6 : 9);
    ease(eye, glide.eye, 99);
    const to = goal.at.map((v, i) => v - glide.eye[i]),
      far = Math.hypot(...to);
    ease(
      glide.way,
      to.map((v) => v / far),
      slow ? 0.26 : owl.near ? 0.45 : 0.9,
    );
    ease(way, glide.way, 9);
    reach += (far - reach) * pace;
    const l = reach / Math.hypot(...way);
    for (let i = 0; i < 3; i++) at[i] = eye[i] + way[i] * l;
    calm += ((shot.name === 'wide' ? 1 : 0.35) - calm) * 0.5 * pace;
    glide.fov += (goal.fov - glide.fov) * pace;
    fov += (glide.fov - fov) * pace;
  }
  function splash(x, z, size) {
    drops[drop++ % drops.length].set(x, z, 0, size);
  }
  const eye = goal.eye.slice(),
    at = goal.at.slice(),
    gaze = at.map((v, i) => v - eye[i]),
    way = gaze.map((v) => v / Math.hypot(...gaze)),
    glide = { eye: eye.slice(), way: way.slice(), fov: 41 };
  let fov = 41,
    calm = 1,
    reach = Math.hypot(...gaze);
  function set(ex, ey, ez, ax, ay, az, angle) {
    goal.eye = [ex, ey, ez];
    goal.at = [ax, ay, az];
    goal.fov = angle;
  }
  function frame(t) {
    const c = cast[shot.focus];
    if (still) return set(0.2 * hand, 2.6, 0, 0.3 * hand, 4.4, -18, 50);
    if (shot.name === 'owl') return set(-2.2 * hand, 2.4, -2.7, -1.5 * hand, 3.3, owl.z, 51);
    if (shot.name === 'near') {
      if (c.perch)
        return set(2.6 * hand, 3.4, -4.6, perch[2][0] - 0.5 * hand, perch[2][1] + 0.6, perch[2][2], 26);
      return set(
        0.4 * c.x,
        2.35,
        -3.4,
        0.9 * c.x,
        c.guest.top * c.size * 0.3 - 0.2,
        c.z,
        c.kind === 'stag' ? 36 : 30,
      );
    }
    if (shot.name === 'sky')
      return set(0.8 * hand, eyrie[1], eyrie[2], 0, 0.58 * away + eyrie[1], eyrie[2] - away, 50);
    if (shot.name === 'lift') {
      const [x, y] = figure(shot.stars).top;
      return set(
        0,
        eyrie[1] - 0.5,
        eyrie[2] + 1,
        x * away,
        (y - 0.03) * away + eyrie[1],
        eyrie[2] - away,
        38,
      );
    }
    if (shot.name === 'stag') {
      const x = home[0];
      // With room for its antlers, until they go down and as soon as they rise.
      if (t < bends) return set(x * 0.4 - 0.4 * hand, 5, -1.8, 0.8 * x + 0.3 * hand, 1.6, -13, 50);
      if (t < bends + 1.2) return set(x + 0.4 * hand, 3.6, -4.4, x + 1.3 * hand, 0.7, -13, 50);
      if (t < leaps + 0.3) return set(x * 0.5 - 0.8 * hand, 3, -2, x + 0.4 * hand, 2.5, -13, 47);
      const q = smooth(leaps, leaps + flight - 2.4, t),
        out = smooth(leaps + flight, leaps + flight + 5, t);
      return set(
        mix(mix(-5.5, 0.9, smooth(0.12, 0.45, q)), 0.8, out) * hand,
        mix(3, eyrie[1], q * (0.8 + 0.2 * out)),
        mix(-3, eyrie[2], q * (0.86 + 0.14 * out)),
        ...lerp3(
          stag.middle(t + 0.3),
          [0, (0.56 + 0.02 * out) * away + eyrie[1], eyrie[2] - away],
          q,
        ),
        mix(mix(46, 36, q) + 9 * Math.sin(Math.PI * q), 50, out),
      );
    }
    return set(0, 2.4, 0.2, 0.3 * hand, 3.2, -18, 42);
  }

  // Where a title could stand in the present shot: a place on the screen and
  // how far away. Not while the camera follows the owl or the stag of light.
  const sight = () => {
    if (shot.name === 'owl' || shot.name === 'stag') return null;
    // Nor close under the oak, where the boughs would stand in front of it.
    if (shot.name === 'near' && cast[shot.focus].perch) return null;
    const near = shot.name === 'near',
      up = shot.name === 'sky' || shot.name === 'lift';
    const [ex, ey, ez] = stand,
      [ax, ay, az] = goal.at;
    // Not while it is still a long way off: what is seen from here is not what will be.
    const at = w.camera.position;
    if (Math.hypot(ex - at.x, ey - at.y, ez - at.z) > 6) return null;
    const to = Math.hypot(ax - ex, ay - ey, az - ez);
    return {
      eye: stand,
      at: goal.at,
      fov: goal.fov,
      x: near ? -0.34 * hand : 0,
      // Over the heads of those who stand there; under the stars, over the trees.
      y: near ? 0.64 : up ? -0.38 : 0.3,
      far: near ? to + 2 : up ? 9 : 13,
    };
  };

  // What the stag of light does: it gathers out of the grass, walks out over the
  // water, bows to the living stag in the mirror, turns, runs and leaps.
  function stagOfLight(t, dt) {
    if (t < 0) {
      stag.reset();
      herald.show(false, 0, 0);
      u.herald.value.w = 0;
      wake.age = -1;
      if (sky >= 0) sky += dt;
      atlas.stag.show(sky);
      return;
    }
    // Far enough to the left that its antlers clear the animals when it bows.
    if (!stag.act) {
      const at = [lake - 6.3 * hand, -12.6];
      wake.lay(stag.plan({ hand, at, bends, leaps, stars: atlas.stag, ground, eye: w.camera.position }), stag);
    }
    const bowed = stag.step(t, dt),
      { place } = stag,
      size = stag.now;
    // Its stars are unwritten, lines first, as the light gathers below.
    if (t < leaps && sky >= 0) atlas.stag.show(3.5 - 2.6 * t);
    if (t >= leaps && sky > t) sky = -1;
    home = stag.side;
    wake.age = t >= leaps ? t - leaps : -1;
    const landed = t - leaps - flight + 0.5;
    // The living one comes up out of the water under it, and leaps with it.
    herald.surface((1 - smooth(0.3, 2.6, t)) * 3.4 * size);
    herald.show(true, smooth(0.6, 2.4, landed), 1);
    if (landed >= 0) {
      const { own } = atlas.stag;
      for (const k of ['nod', 'gait', 'fold']) own[k].value.copy(herald.own[k].value);
      own.rear.value = herald.own.rear.value;
      sky = landed;
      // It is not alone up there: the others come out one after another.
      cast.forEach((c, i) => (c.risen = Math.max(c.risen, landed - 1.2 - 0.55 * i)));
      // The fox is only ever seen up there.
      foxRisen = Math.max(foxRisen, landed - 1.2 - 0.55 * cast.length);
      atlas.stag.show(sky);
    }
    const lamp = omen.value.x * (0.95 + 0.4 * w.meter.response.mass[0]);
    u.herald.value.set(
      place[0],
      place[1] + 1.2 * size,
      place[2],
      lamp * (1 - 0.75 * smooth(leaps + 0.6, leaps + flight, t)),
    );
    // Each step on the water makes a ring; the leap makes a great one.
    if (t < leaps) for (const [x, z] of stag.landed) splash(x, z, 1.1);
    if (t >= leaps && !splashed)
      for (const a of [0, 0.8])
        drops[drop++ % drops.length].set(place[0] - a * hand, place[2], -0.25 * a, 2.4);
    splashed = t >= leaps;
    if (bowed > 0.93 && !sipped) drops[drop++ % drops.length].set(place[0] + 2.35 * hand, place[2], 0, 1.3);
    sipped = bowed > 0.93;
  }
  const dusk = u.airs.value.map((c) => c.clone()),
    night = [0.42, 0.42, 0.4, 0.5, 0.22];
  w.updates.push((_, fraction) => {
    const hush = owl.draw(fraction);
    // The last daylight leaves while the song plays.
    const late_ = smooth(4, 50, age);
    u.airs.value.forEach((c, i) => c.copy(dusk[i]).multiplyScalar(mix(1, night[i], late_) * (1 - 0.45 * hush)));
    const v = w.movement.pose,
      t = still ? 0 : w.time;
    w.view(
      [eye[0] + calm * (0.4 * Math.sin(0.09 * t) + 0.2 * v[4]), eye[1] + 0.05 * v[5], eye[2]],
      [at[0] + 0.2 * calm * v[4], at[1] + 0.12 * v[6], at[2]],
      fov,
      1.45,
    );
  });
  // The stag, wherever the light last found it.
  w.hero = () => {
    const c = cast[0];
    return { at: [c.x, foot(c.x, c.z) + 1.9, c.z], radius: 1.9, turn: 0 };
  };
  return sight;
}
