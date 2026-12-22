import * as T from 'three';
import { clamp, mix, smooth, wrap } from '../../random.js';
import { color, uniform } from '../../world.js';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { Swarm, constellations, lanterns, stars, toMap } from './lampyris-swarm.js';
import * as valley from './lampyris-valley.js';
import { Guest, Herald } from './lampyris-guests.js';
import { raise } from './lampyris-beasts.js';
import { gradual } from '../../gradual.js';

// A meadow at dusk. The lanterns of the fireflies are coupled oscillators
// (lampyris-swarm.js); the song draws them together. Their waves are the only
// lamp in the valley, and each one finds an animal that was not there before.
const skies = [
  // Zenith, upper sky, horizon, haze, afterglow.
  [0x07123a, 0x1c3f80, 0x5a7fb8, 0x263f6e, 0xff8f6a],
  [0x0c1140, 0x2e3f8a, 0x7f78b8, 0x33406f, 0xff8090],
  [0x051a3a, 0x164d78, 0x5793ab, 0x204a68, 0xffa466],
];

export const lampyris = gradual(function* (models, seed) {
  for (const kind of ['stag', 'fox', 'owl', 'doe', 'hare', 'heron']) yield* raise(kind);
  const w = studio(models, seed, 'lampyris', { bloom: 0.24, exposure: 1.02 });
  const u = w.uniforms,
    { rng, design } = w;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  w.palette([0xa6f02c, 0xffcf3a, 0xfff0c4], [0x59e88a, 0xd9f64a, 0xfff4c8], [0xd8d62a, 0xffab36, 0xffe9c0]);
  const hand = design[1] + 0.8 * (rng() - 0.5) > 0 ? 1 : -1;
  const sky = skies[Math.floor(rng() * skies.length)];
  const land = valley.terrain(rng, hand);
  const omen = omens(w, { rest: 44, first: 20, rise: 1.5, hold: 13, fall: 2.5 });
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
  lanterns(w, 1500);
  constellations(
    w,
    [
      [0.15, 0.31, 0.066, -1],
      [0.205, 0.165, 0.036, -1],
      [0.2, 0.235, 0.03, 1],
      [0.05, 0.185, 0.036, 1],
      [0.13, 0.165, 0.04, 1],
    ].map(([x, y, s, f]) => [-x * hand, y, s, f * hand]),
  );
  yield;
  timeline(w, { rng, hand, lairs, land, omen, perch, drops, swarm, still });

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
  w.dispose = () => {
    for (const thing of [target, map, swarm, forest]) thing.dispose();
  };
  return w;
});

// Three places for each animal, in the order in which they are found: across,
// behind the far shore, and which way it looks; 0 is right.
function haunts({ shore }, hand) {
  const right = hand > 0 ? 0 : Math.PI,
    left = Math.PI - right;
  return [
    // Stag
    [1.7, 0.9, left + 0.35 * hand],
    [0.2, 0.7, left - 0.15 * hand],
    [-1.6, 0.9, right + 0.3 * hand],
    // Fox
    [-4.4, 0.35, right - 0.3 * hand],
    [-3.2, 0.3, right + 0.15 * hand],
    [-5.4, 0.6, right],
    // Doe
    [-4.4, 4.6, right + 0.2 * hand],
    [-5.6, 3.4, right - 0.4 * hand],
    [-3.2, 5, left],
    // Hare
    [-0.9, 0.3, right - 0.5 * hand],
    [3.4, 0.3, left + 0.3 * hand],
    [-1.9, 0.3, right + 0.2 * hand],
    // Heron, in the water
    [4.4, -1.3, left + 0.2 * hand],
    [3.7, -1.1, left - 0.3 * hand],
    [4.9, -1.2, right + 0.6 * hand],
    // Fawn
    [-6, 4.2, right - 0.3 * hand],
    [-4.2, 3.2, right],
    [-4.9, 4.4, right + 0.5 * hand],
    // Another fox
    [5.6, 1.6, left],
    [4.6, 2.4, left + 0.4 * hand],
    [6.3, 2.2, left - 0.3 * hand],
  ].map(([x, back, heading]) => {
    let z = -11;
    while (shore(x * hand, z) < 0.45 && z > -24) z -= 0.1;
    return [x * hand, z - back, heading];
  });
}

function timeline(w, { rng, hand, lairs, land, omen, perch, drops, swarm, still }) {
  const u = w.uniforms;
  const { ground } = land;
  const foot = (x, z) => Math.max(-0.12, ground(x, z)) - 0.02;
  const cast = [
    { guest: new Guest(w, 'stag', { size: 1.3, glow: 1.7 }), figure: 0, at: lairs.slice(0, 3) },
    { guest: new Guest(w, 'fox', { size: 1.5, glow: 1.6 }), figure: 1, at: lairs.slice(3, 6) },
    { guest: new Guest(w, 'owl', { size: 1.6, glow: 7 }), figure: 2, perch: true },
    { guest: new Guest(w, 'doe', { size: 1.2, glow: 1.5 }), at: lairs.slice(6, 9) },
    { guest: new Guest(w, 'hare', { size: 1.05, glow: 1.6 }), figure: 3, at: lairs.slice(9, 12) },
    { guest: new Guest(w, 'heron', { size: 1.25, glow: 1.6 }), figure: 4, at: lairs.slice(12, 15) },
    { guest: new Guest(w, 'doe', { size: 0.72, glow: 1.5 }), at: lairs.slice(15, 18) },
    { guest: new Guest(w, 'fox', { size: 1.35, glow: 1.6 }), at: lairs.slice(18, 21) },
  ];
  for (const c of cast)
    Object.assign(c, { stop: 0, here: 0, eyes: 0, down: 0, look: 0, until: 0, found: -1 });
  const herald = new Herald(w);
  const settle = (c) => {
    if (c.perch) {
      const [x, y, z] = perch[2];
      // It faces the viewer; only its head will turn.
      c.heading = -Math.atan2(-z, -x);
      c.guest.put(x, z + 0.34, -c.heading, y + 0.3);
      return;
    }
    const [x, z, heading] = c.at[c.stop];
    c.x = x;
    c.z = z;
    c.heading = heading;
    c.guest.put(x, z, -heading, c.guest.kind === 'heron' ? -0.1 : foot(x, z));
  };
  cast.forEach(settle);

  // The song as an oscillator that locks onto its beats. The swarm answers
  // every second one, about once a second.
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
    const name = plan[chapter % plan.length];
    const magic = omen.value.x > 0.02;
    if (held > 0.5 && !magic && age - begun > spans[name] && (air.justBeat || age - begun > spans[name] + 2))
      turnTo(chapter + 1);
    if (magic && name !== 'rings') turnTo(2);
    if (held < 0.05 && chapter % plan.length) chapter = begun = 0;
    const goal = held < 0.3 ? bonds.apart : bonds[name];
    for (let i = 0; i < 5; i++) now[i] += (goal[i] - now[i]) * -Math.expm1(-dt * (i === 3 ? 1.6 : 1.1));
    const pace = still ? 0.5 : 1;
    const rate = pace * (0.5 / period) * (1 + 0.06 * w.movement.pose[3]);
    const phase = 0.5 * pace * beat;
    swarm.push(
      [now[0], now[1], rate, now[2]],
      [now[3] * (0.35 + 0.65 * trust) * held, wrap(phase, 1), 0, dt],
      front.slice(),
    );

    // Finding the animals. They come and go only in the dark between waves.
    for (const c of cast) {
      const x = c.perch ? 3 * hand : c.x,
        z = c.perch ? -13 : c.z;
      const local = wrap(phase - late(x, z), 1);
      c.dark = local > 0.6 && local < 0.9;
      c.lit = local < 0.45;
    }
    const first = cast[next];
    if (first && age > 3.2 && held > 0.3 && age - foundAt > (next < 2 ? 2.4 : 3.6) && first.dark) {
      first.found = age;
      first.until = age + 11 + 5 * rng();
      foundAt = age;
      next++;
    }
    for (const [i, c] of cast.entries()) {
      const seen = c.found >= 0;
      const old = age - c.found;
      if (c.figure !== undefined && seen) u.found.value[c.figure] = Math.max(-1, old - 1.6);
      // In the dark it has moved. Nobody saw it go.
      if (seen && !c.leaving && age > c.until && !magic && c.dark) c.leaving = age;
      if (c.leaving && age - c.leaving > 0.24 && !c.moved) {
        c.moved = true;
        c.down = c.perch || magic ? 0 : (rng() < 0.45) * 1;
        c.look = 1.5 * (rng() - 0.5);
        if (!c.perch) c.stop = (c.stop + 1) % c.at.length;
        settle(c);
      }
      if (c.moved && age - c.leaving > 0.3) {
        c.leaving = 0;
        c.moved = false;
        c.until = age + 9 + 7 * rng();
      }
      c.here += ((seen && !c.leaving ? 1 : 0) - c.here) * -Math.expm1(-dt * 14);
      const want = seen ? (old < 0.5 ? 0 : c.lit ? 1 : 0.75) * (old < 5 || magic ? 1 : 0.5) : 0;
      c.eyes += (want - c.eyes) * -Math.expm1(-dt * 4);
      c.sway = i;
    }

    // The creature of light crosses behind the water.
    const t = omen.value.y;
    herald.show(t >= 0);
    if (t >= 0) {
      const k = Math.min(1, t / 15);
      const x = hand * mix(-6.6, 5.4, k),
        z = -17.5 - 1.6 * Math.sin(Math.PI * k);
      const pace_ = still ? 0.35 : 1;
      herald.walk((pace_ * t) / 1.75, x, z, hand > 0 ? 0 : Math.PI, foot(x, z));
      u.herald.value.set(x + 0.8 * hand, 3.2, z, omen.value.x * (0.9 + 0.3 * w.meter.response.mass[0]));
    } else u.herald.value.w = 0;
    for (const c of cast) {
      const { nod } = c.guest.own;
      const { value: v } = nod;
      const e = -Math.expm1(-dt * 2.6);
      let pitch = -c.down,
        yaw = c.look + 0.12 * Math.sin(0.4 * age + 2 * c.sway);
      if (t >= 0.6 && t < 15) {
        // Everyone looks up and follows it.
        const at = c.perch ? [perch[2][0], perch[2][2]] : [c.x, c.z];
        const way = Math.atan2(u.herald.value.z - at[1] + 0.001, u.herald.value.x - at[0]);
        yaw = clamp(wrap(Math.PI - c.heading - way, 2 * Math.PI) - Math.PI, -1.7, 1.7);
        pitch = 0.12;
      }
      const small = c.guest.kind === 'hare' || c.guest.kind === 'owl' || c.guest.kind === 'heron';
      v.x += ((small ? 0.05 : 1.25) * pitch - v.x) * e;
      v.y += ((small ? 0.05 : 0.6) * pitch - v.y) * e;
      v.z += ((small ? 0.1 : -0.25) * pitch - v.z) * e;
      v.w += (yaw - v.w) * e;
      c.guest.show(c.here, c.eyes);
    }
    for (const d of drops) d.z += dt;
    if (age - dropped > 0.9 && (air.justBeat || age - dropped > 3.4)) {
      dropped = age;
      const a = rng() * 6.28,
        r = Math.sqrt(rng());
      drops[drop++ % drops.length].set(
        1.1 * hand + 5 * r * Math.cos(a),
        -10.8 + 2.8 * r * Math.sin(a),
        0,
        0.5 + 0.7 * w.meter.response.punch[0],
      );
    }
  });
  const dusk = u.airs.value.map((c) => c.clone()),
    night = [0.42, 0.42, 0.4, 0.5, 0.22];
  w.updates.push(() => {
    // The last daylight leaves while the song plays.
    const late_ = smooth(6, 95, age);
    u.airs.value.forEach((c, i) => c.copy(dusk[i]).multiplyScalar(mix(1, night[i], late_)));
    const v = w.movement.pose,
      t = still ? 0 : w.time;
    const ease = still ? 0 : smooth(0, 26, w.time);
    w.view(
      [0.55 * Math.sin(0.06 * t) + 0.25 * v[4], 2.3 + 0.06 * v[5], 0.35 - 0.75 * ease],
      [0.3 * hand + 0.25 * v[4], 3 + 0.12 * v[6], -18],
      41,
      1.45,
    );
  });
  // The stag, wherever the light last found it.
  w.hero = () => {
    const c = cast[0];
    return { at: [c.x, foot(c.x, c.z) + 1.7, c.z], radius: 1.7, turn: 0 };
  };
}
