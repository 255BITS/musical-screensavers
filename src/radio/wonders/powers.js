import * as T from 'three';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { uniform } from '../../world.js';
import { horizon } from '../foresight.js';
import { clamp, mix, smooth, wrap, TAU } from '../../random.js';
import { pane } from './powers-kit.js';
import { glass } from './powers-glass.js';
import { galaxy, star, planet, atom } from './powers-heavens.js';
import { city, garden, flower, seeds } from './powers-earth.js';
import { pollen, cell, nucleus } from './powers-within.js';

// Eleven worlds, each inside a feature of the one before, and the first inside
// the last. size: radius of the next world in this one. rim: how far a world
// reaches, solid: the radius within which nothing behind it shows.
const chain = [
  { name: 'galaxy', body: galaxy, size: 0.03, rim: 1.35, solid: 0.32 },
  { name: 'star', body: star, size: 0.06, rim: 2.5, solid: 0.97 },
  { name: 'planet', body: planet, size: 0.07, rim: 1.24, solid: 0.97 },
  { name: 'city', body: city, size: 0.085, rim: 1.24, solid: 0.72 },
  { name: 'garden', body: garden, size: 0.13, rim: 1.02, solid: 0.96 },
  { name: 'flower', body: flower, size: 0.34, rim: 1.24, solid: 0.36 },
  { name: 'seeds', body: seeds, size: 0.05, rim: 1.2, solid: 0.9 },
  { name: 'pollen', body: pollen, size: 0.18, rim: 1.38, solid: 0.77 },
  { name: 'cell', body: cell, size: 0.22, rim: 1.02, solid: 0.95 },
  { name: 'nucleus', body: nucleus, size: 0.0205, rim: 1.02, solid: 0.95 },
  { name: 'atom', body: atom, size: 0.035, rim: 1.02, solid: 0.95 },
];
const count = chain.length;
// The set piece parts two whirls, which takes this many seconds, and as many to return.
// In the middle of the way a small step sweeps many worlds across the screen, at either
// end hardly any. The steps are shared out so that the worlds pass at an even pace.
const parting = 8.5;
const steps = [0];
for (let i = 0; i < 128; i++) steps.push(steps[i] + 2 + 30 * Math.exp(-(((i + 0.5) / 128 - 0.44) ** 2) / 0.0576));
const evenly = (x) => {
  const at = clamp(x) * steps[128];
  let i = 0;
  while (i < 127 && steps[i + 1] < at) i++;
  return (i + (at - steps[i]) / (steps[i + 1] - steps[i])) / 128;
};
// It sets off and arrives gently and keeps its speed between.
const gently = (x) => (x < 0.2 ? (x * x) / 0.32 : x > 0.8 ? 1 - ((1 - x) * (1 - x)) / 0.32 : (x - 0.1) / 0.8);
const part = (age) => evenly(gently(clamp(Math.min(age, 2 * parting + 6 - age) / parting)));
const spin = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

export function powers(models, seed) {
  const w = studio(models, seed, 'powers', { bloom: 0.15, exposure: 1.02 });
  // The notes flushed the whole sun pink and olive about every second: here they color it
  // a third as much. The worlds answer them in their own light.
  w.stain = 0.3;
  w.palette(
    [0x1c4cff, 0xe81e6a, 0xff9a1e],
    [0x0a8ab8, 0xf03418, 0xffb83a],
    [0x5a2cff, 0xff5a14, 0xffc050],
    [0x0aa07a, 0xb81eff, 0xff8a24],
  );
  w.scene.background = new T.Color(0.001, 0.002, 0.006);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const omen = omens(w, { rest: 35, first: 21, rise: parting, hold: 6, fall: parting });
  // How far the whirls have parted, 0 to 1, at a pace the eye can follow.
  const parted = () => (still.matches || omen.value.x <= 0 ? 0 : part(omen.value.y));
  const v = w.design,
    { rng } = w;
  const hand = v[3] > 0 ? 1 : -1;
  const place = (r, spread = 0.2) => {
    const a = TAU * rng();
    return [r * (1 + spread * (rng() - 0.5)) * Math.cos(a), r * (1 + spread * (rng() - 0.5)) * Math.sin(a)];
  };
  const worlds = chain.map((row) => ({
    ...row,
    child: [0, 0],
    turn: 0,
    plan: [0, 0, 0, 0],
    from: 0,
    bend: 0,
    passed: true,
  }));
  const [milky, sun, earth, town, park, bloom, disc, grain, body, library, shell] = worlds;
  const start = TAU * rng();
  const bay = uniform(new T.Vector4());
  const pick = (list) => list[Math.floor(list.length * rng())];
  // How each world is laid out. A world that has been left behind is laid out
  // anew, so the next lap comes to another flower and another town.
  const lay = {
    galaxy: () => (milky.plan = [0.5 + 0.9 * v[6] + rng(), 0, hand, pick([2, 2, 3])]),
    star() {
      sun.child = place(0.36);
      sun.plan = [TAU * rng(), TAU * rng(), 0, 0];
    },
    planet() {
      earth.child = place(0.16);
      earth.plan = [Math.atan2(sun.child[1], sun.child[0]) + 2.6 + v[2], 40 * rng(), 0, 0];
      bay.value.set(TAU * rng(), 0, 30 * rng(), 0);
    },
    city() {
      town.child = place(0.1);
      town.plan = [40 * rng(), Math.floor(50 * rng()), 0, 0];
    },
    garden: () => (park.plan = [pick([3, 4, 5]), 9 * rng(), 0, 0]),
    flower: () => (bloom.plan = [pick([13, 17, 21]), 40 * rng(), +(v[9] > 0), pick([0, 0, 1, 2])]),
    seeds: () => (disc.child = place(0.52)),
    pollen() {
      grain.child = place(0.24);
      grain.plan = [TAU * rng(), TAU * rng(), 0, 0];
    },
    cell: () => (body.child = place(0.2)),
    nucleus() {
      library.child = place(0.13);
      library.plan = [TAU * rng(), 9 * rng(), TAU * rng(), 0];
    },
    atom: () => (shell.plan = [Math.floor(3 * rng()), TAU * rng(), 0, 0]),
  };
  for (const one of worlds) lay[one.name]();
  // The town, the park and the flower share their axes. Elsewhere turn freely.
  for (const one of [milky, sun, earth, disc, grain, body, library, shell]) one.turn = 1.1 * (rng() - 0.5);

  const shared = {
    aim: uniform(new T.Vector2()),
    whirl: uniform(new T.Vector4()),
    whole: uniform(new T.Vector2()),
    coil: uniform(new T.Vector2()),
    slide: uniform(new T.Vector2()),
    bay,
    pixel: uniform(1 / 540),
    rush: uniform(0), // of the fall, in a sixtieth of a second
    whirling: uniform(0),
    wide: uniform(new T.Vector2()),
    marble: uniform(new T.Vector2()),
  };
  let depth = 0,
    lap = 0;
  for (const one of worlds) {
    one.from = depth;
    one.bend = lap;
    depth -= Math.log(one.size);
    lap += one.turn;
  }
  shared.whole.value.set(depth, -lap);
  let fit = 1;
  const measure = (renderer) => {
    const to = renderer.getRenderTarget() || renderer.domElement;
    shared.pixel.value = (2 * fit) / (to.screen ?? to.height);
  };
  // In the set piece the galaxy is both outermost and innermost. Its middle is
  // drawn first and its surroundings last.
  for (const one of [...worlds, { ...milky, copy: true }]) {
    const { mesh, own } = pane(w, one.body, shared);
    mesh.onBeforeRender = measure;
    if (one.copy) milky.again = { mesh, own };
    else Object.assign(one, { mesh, own });
  }

  const breaking = glass(w, models, seed, shared);

  // The fall. It lingers where a world fills the screen, bars push it, and now
  // and then it stops and goes back out for a while.
  const opening = [0, 2, 4, 5, 7, 9];
  const first = worlds[opening[Math.floor(rng() * opening.length)]];
  let height = first.from - 0.9,
    before = height,
    speed = 0.3,
    push = 0,
    heading = 1,
    since = 0,
    back = 0,
    beatBefore = 0;
  // Logarithm of a world's scale, 0 when it fills the screen, less when it is
  // behind the eye.
  const distance = (one, z) => wrap(one.from - z + depth / 2, depth) - depth / 2;
  const linger = (z) => {
    let near = 9;
    for (const one of worlds)
      near = Math.min(near, Math.abs(wrap(z - one.from - 0.35 + depth / 2, depth) - depth / 2));
    return 1 - 0.55 * Math.exp(-near * near * 2.4);
  };
  // The spots where a world fills the screen lie ahead; which one the glass opens on.
  const far = () => {
    const ahead = worlds
      .map((one) => wrap(one.from + 0.35 - height, depth))
      .filter((d) => d > 1.5)
      .sort((a, b) => a - b);
    return height + ahead[Math.min(ahead.length, down) - 1];
  };
  // Before a great moment the whole world draws up into a marble of glass, alone
  // in the dark. On the stroke the glass breaks and flies apart, and behind it
  // is a world far below: two or three down, one more for a passage that returns, four for a grand one.
  const drop = 1.1; // how far below the opened world lies at the stroke: small enough to be hidden by the glass
  let drawn = 0,
    drawnBefore = 0,
    burst = null,
    met = 0,
    down = 2,
    small = 0.5,
    dest = null, // the world the marble will open on, chosen as it begins to close
    due = 9, // seconds until the marble gives way
    strained = 0, // how much of its cracks is to be seen
    tick = 0;
  const gather = (dt) => {
    const f = w.foresight;
    if (f.struck !== met) {
      met = f.struck;
      if (drawn > 0.3) {
        const to = dest !== null && dest - height > 0.5 ? dest : far();
        burst = { from: height, to, age: 0, held: drawn, shot: f.calm };
      }
    }
    drawnBefore = drawn;
    // Nothing moves until the marble's picture has been taken.
    if (burst?.shot) {
      const first = !burst.age;
      burst.age += dt;
      // It opens at once, and the eye is still arriving as it does. Under
      // reduced motion nothing breaks: it sinks there instead.
      if (f.calm) height = mix(burst.from, burst.to, smooth(0, 2.4, burst.age));
      else {
        if (first) breaking.strike();
        height = burst.to - drop * (1 - clamp(burst.age / 2.8)) ** 2;
        // The pieces hide the leap from one height to the other.
        if (first) before = height;
      }
      drawn = burst.held * smooth(3.4, 0, burst.age);
      // Arrived. The ordinary fall takes over from a standstill.
      if (burst.age >= (f.calm ? 2.4 : 3.4)) {
        burst = null;
        dest = null;
        speed = 0;
      }
    } else if (!burst) {
      const soon = f.until < horizon && omen.value.x <= 0 && (drawn > 0.01 || f.until > 1.8);
      const want = soon ? clamp(1 - f.until / horizon) ** 0.8 : 0;
      if (soon) {
        down = f.calm ? 1 : (f.grand ? 4 : 2 + f.pick('powers', 2)) + Math.min(1, f.times);
        small = f.grand ? 0.34 : 0.5;
      }
      drawn += (want - drawn) * -Math.expm1(-dt * (want > drawn ? 7 : 2.5));
      if (drawn < 1e-3 && !want) drawn = 0;
      if (soon && want > 0) dest ??= far();
      else if (!drawn) dest = null;
    }
  };
  w.simulations.push((dt) => {
    const rare = parted();
    const { meter } = w;
    const hit = meter.response.punch[0];
    push += 0.55 * Math.max(0, hit - beatBefore) + 0.5 * dt * meter.response.emphasis;
    beatBefore = hit;
    push *= Math.exp(-dt * 2.6);
    since += dt;
    if (back > 0) {
      back -= dt;
      if (back <= 0) since = 0;
    } else if (!still.matches && !rare && since > 33 && (hit > 0.62 || since > 41)) back = 6.5;
    const goal = back > 0 ? -1.15 : 1;
    heading += (goal - heading) * -Math.expm1(-dt * 1.15);
    const calm = still.matches ? 0.35 : 1;
    if (rare > 0) since = Math.min(since, 14);
    const pace = mix(linger(height), 1.05, rare) * heading * calm;
    const aim = (0.27 + 0.3 * meter.drive + (still.matches ? 0 : 0.55 * push)) * pace;
    speed += (aim - speed) * -Math.expm1(-dt * 3);
    before = height;
    // It slows as the marble closes, and stands still in a silence.
    if (!burst) height += speed * dt * (1 - drawn) * (1 - w.foresight.pause[1]);
    gather(dt);
    // How fast things pass: by the fall, and by the marble closing.
    const passing = Math.abs(speed) * (1 - drawn) + (1.5 * Math.abs(drawn - drawnBefore)) / dt;
    shared.rush.value += (passing / 60 - shared.rush.value) * -Math.expm1(-dt * 2);
    // The cracks run in the last second.
    tick = dt;
    if (burst) due = 0;
    else due = w.foresight.until < 1.5 ? w.foresight.until : Math.max(0, due - dt);
    const set = !w.foresight.calm && !burst && drawn > 0.4 && w.foresight.until < 1.5;
    strained = burst && !burst.shot ? strained : burst ? 0 : clamp(strained + (set ? 6 : -3) * dt);
    breaking.step(w.time + dt, w.foresight.calm);
    if (!rare)
      for (const one of worlds) {
        const log = distance(one, height);
        if (log > -6) one.passed = false;
        else if (log < -8 && !one.passed) {
          one.passed = true;
          lay[one.name]();
        }
      }
  });

  const aim = [0, 0];
  let subject = null;
  const layout = (z, spinning) => {
    const disk = spin([0.52, 0], start + 0.035 * hand * w.time);
    milky.plan[1] = -0.035 * hand * w.time;
    milky.child = spin([disk[0], disk[1] * 0.66], milky.plan[0]);
    // The point all worlds share, seen from each of them.
    let t = [0, 0];
    for (let i = 2 * count - 1; i >= 0; i--) {
      const one = worlds[i % count];
      const [x, y] = spin(t, one.turn);
      t = one.eye = [one.child[0] + one.size * x, one.child[1] + one.size * y];
    }
    aim[0] = aim[1] = 0;
    for (const one of worlds) {
      one.log = distance(one, z);
      one.angle = spinning - one.bend - lap * Math.round((z - one.from + one.log) / depth);
      const share = Math.exp(-1.1 * (one.log + 0.15) ** 2);
      const [x, y] = spin(one.eye, -one.angle);
      const k = (share * Math.exp(-one.log)) / (1 + 0.6 * Math.exp(-2 * one.log));
      aim[0] += x * k;
      aim[1] += y * k;
    }
  };

  // Everything on the screen at one height: the marble (or none) and every world.
  const compose = ({ z, held, radius, sphere, aimed, rare, onto, centred }) => {
    const { pose } = w.movement,
      { aspect } = w.camera;
    shared.marble.value.set(radius, sphere);
    layout(z, 0.35 * v[4] + 0.03 * hand * w.time + 0.16 * pose[4] - 0.6 * hand * held);
    const drift = still.matches ? 0 : 0.05;
    const whirling = rare > 0;
    aim[0] = (aim[0] + drift * Math.sin(0.31 * w.time) + 0.05 * pose[5]) * (1 - rare);
    aim[1] = (aim[1] + drift * Math.cos(0.23 * w.time) + 0.04 * pose[6]) * (1 - rare);
    // The marble hangs in the middle.
    aim[0] *= aimed;
    aim[1] *= aimed;
    // And the world it opens on waits straight behind it, not off to one side.
    if (centred > 0) {
      const one = opened(onto),
        scale = Math.exp(one.log),
        [x, y] = spin([-one.eye[0] / scale, -one.eye[1] / scale], -one.angle);
      aim[0] -= x * centred;
      aim[1] -= y * centred;
    }
    shared.aim.value.set(...aim);
    shared.whirling.value = whirling ? 1 : 0;
    if (whirling) {
      // Part the pair of whirls. Their distance grows by the same factor each second,
      // slowly enough for the eye to hold on to the bands.
      const part = rare;
      const side = hand * 0.9,
        far = 0.02 * Math.expm1(7.6 * part);
      const ax = 0.75 * side * (1 - smooth(0, 0.75, part)),
        ay = 0.3 * (1 - smooth(0, 0.75, part));
      const bx = 0.75 * side + side * far,
        by = 0.3 + 0.4 * far;
      shared.whirl.value.set(ax, ay, bx, by);
      // Two more windings of the picture itself make the bands curl.
      const cx = 2 - (hand * lap) / TAU,
        cy = (-hand * depth) / TAU;
      shared.coil.value.set(cx, cy);
      // Keep the picture from spinning round while the second one leaves.
      const l = Math.log((0.6 + Math.hypot(ax, ay)) / (0.6 + Math.hypot(bx, by)));
      shared.slide.value.set(-cx * l, -cy * l);
    }
    // What the corners of the screen see decides which worlds are hidden.
    const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => [x * aspect * fit - aim[0], y * fit - aim[1]]));
    let top = 0,
      best = 9;
    subject = null;
    worlds.forEach((one) => {
      const scale = Math.exp(one.log);
      one.hides =
        one.solid > 0 &&
        corners.every((c) => {
          const [x, y] = spin(c, one.angle);
          return Math.hypot(one.eye[0] + scale * x, one.eye[1] + scale * y) < one.solid;
        });
      const [x, y] = spin([-one.eye[0] / scale, -one.eye[1] / scale], -one.angle);
      one.centre = [aim[0] + x, aim[1] + y];
      one.reach = one.rim / scale;
      const off = Math.abs(Math.log(0.6 * scale));
      if (off < best && one !== town) {
        best = off;
        subject = one;
      }
    });
    // Start with the innermost world that covers everything.
    let nearest = -Infinity;
    worlds.forEach((one, i) => {
      if (one.hides && one.log > nearest) {
        nearest = one.log;
        top = i;
      }
    });
    worlds.forEach((one, i) => {
      const { mesh, own } = one;
      mesh.renderOrder = whirling ? i : wrap(i - top, count);
      mesh.visible = whirling || (one.reach > 0.002 && one.log >= worlds[top].log);
      own.at.value.set(...one.eye, one.log, one.angle);
      own.rim.value.set(one.rim, 0);
      own.child.value.set(...one.child, one.size, 0);
      own.plan.value.set(...one.plan);
      const next = worlds[(i + 1) % count];
      own.hole.value.set(...one.child, one.size * next.solid);
      if (whirling) own.frame.value.set(-1, -1, 1, 1);
      else if (sphere > 0) {
        // Only the marble is drawn.
        const a = aspect * fit,
          far = radius * 1.04 + 0.01;
        own.frame.value.set(
          clamp((aim[0] - far) / a, -1, 1),
          clamp((aim[1] - far) / fit, -1, 1),
          clamp((aim[0] + far) / a, -1, 1),
          clamp((aim[1] + far) / fit, -1, 1),
        );
      } else {
        const [x, y] = one.centre,
          a = aspect * fit;
        own.frame.value.set(
          clamp((x - one.reach) / a, -1, 1),
          clamp((y - one.reach) / fit, -1, 1),
          clamp((x + one.reach) / a, -1, 1),
          clamp((y + one.reach) / fit, -1, 1),
        );
      }
    });
    const { mesh, own } = milky.again;
    mesh.visible = whirling;
    if (whirling) {
      for (const key of ['at', 'child', 'plan', 'hole']) own[key].value.copy(milky.own[key].value);
      mesh.renderOrder = count;
      own.rim.value.set(milky.rim, -0.1);
      milky.own.rim.value.set(milky.rim, 0.1);
      shell.own.hole.value.set(...shell.eye, 0.12 * shell.size);
    }
  };
  // The world that fills the screen at a height the marble opens on.
  const opened = (to) => {
    let best = worlds[0],
      near = Infinity;
    for (const one of worlds) {
      const off = Math.abs(wrap(to - one.from - 0.35 + depth / 2, depth) - depth / 2);
      if (off < near) {
        near = off;
        best = one;
      }
    }
    return best;
  };
  const here = {},
    there = { sphere: 0, aimed: 0, rare: 0 };
  breaking.round(
    () => compose(there),
    () => compose(here),
  );
  w.updates.push((_, fraction) => {
    const rare = parted();
    // The pieces cover the marble while it is still the old one.
    const broken = burst && !w.foresight.calm,
      age = broken && burst.shot ? burst.age : null,
      z = mix(before, height, fraction) + (age === null ? 0 : breaking.give(w.time) * smooth(0, 0.2, age));
    const { aspect } = w.camera;
    fit = Math.max(1, 1.25 / aspect);
    shared.wide.value.set(aspect * fit, fit);
    const held = mix(drawnBefore, drawn, fraction) * (w.foresight.calm ? 0.3 : 1);
    let radius = mix(2.3 * fit, small, held),
      sphere = held > 0 ? smooth(2.2 * fit, 1.1, radius) : 0,
      aimed = 1 - sphere;
    if (age !== null) {
      // Broken: no ball any more, only the world behind.
      sphere = 0;
      aimed = smooth(1.2, 2.8, age);
    }
    // Round the closed marble lies the world it will open on, as it will be at the stroke.
    const to = burst ? burst.to : dest,
      seen = !w.foresight.calm && age === null && sphere > 0 && to !== null;
    if (seen) Object.assign(there, { z: to - drop, held, radius: 2.3 * fit, onto: to, centred: 1 });
    breaking.behind(seen);
    const centred = age === null ? 0 : 1 - aimed;
    compose(Object.assign(here, { z, held, radius, sphere, aimed, rare, onto: to, centred }));
    if (broken && !burst.shot) breaking.take(burst, shared.aim.value, radius);
    if (age === null) breaking.strain(burst ? 0 : due + (1 - fraction) * tick, strained, shared.aim.value, radius);
    breaking.show(age);
    w.view([0, 0, 6], [0, 0, 0], 41, 1.25);
  });
  w.hero = () => {
    if (!subject || shared.whirling.value) return null;
    const h = 6 / w.camera.projectionMatrix.elements[5] / fit;
    const [x, y] = subject.centre;
    return { at: [x * h, y * h, 0], radius: h / Math.exp(subject.log), turn: -subject.angle };
  };
  return w;
}
