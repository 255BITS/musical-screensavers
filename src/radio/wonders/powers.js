import * as T from 'three';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { uniform } from '../../world.js';
import { horizon } from '../foresight.js';
import { clamp, mix, smooth, wrap, TAU } from '../../random.js';
import { pane } from './powers-kit.js';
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
  { name: 'seeds', body: seeds, size: 0.05, rim: 1.08, solid: 0.9 },
  { name: 'pollen', body: pollen, size: 0.18, rim: 1.38, solid: 0.77 },
  { name: 'cell', body: cell, size: 0.22, rim: 1.02, solid: 0.95 },
  { name: 'nucleus', body: nucleus, size: 0.0205, rim: 1.02, solid: 0.95 },
  { name: 'atom', body: atom, size: 0.035, rim: 1.02, solid: 0.95 },
];
const count = chain.length;
const spin = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

export function powers(models, seed) {
  const w = studio(models, seed, 'powers', { bloom: 0.15, exposure: 1.02 });
  w.palette(
    [0x1c4cff, 0xe81e6a, 0xff9a1e],
    [0x0a8ab8, 0xf03418, 0xffb83a],
    [0x5a2cff, 0xff5a14, 0xffc050],
    [0x0aa07a, 0xb81eff, 0xff8a24],
  );
  w.scene.background = new T.Color(0.001, 0.002, 0.006);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const omen = omens(w, { rest: 38, first: 21, rise: 4.2, hold: 8.5, fall: 4.2 });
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
    shared.pixel.value = (2 * fit) / (renderer.getRenderTarget() || renderer.domElement).height;
  };
  // In the set piece the galaxy is both outermost and innermost. Its middle is
  // drawn first and its surroundings last.
  for (const one of [...worlds, { ...milky, copy: true }]) {
    const { mesh, own } = pane(w, one.body, shared);
    mesh.onBeforeRender = measure;
    if (one.copy) milky.again = { mesh, own };
    else Object.assign(one, { mesh, own });
  }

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
  // Before a great moment the whole world draws up into a marble of glass, alone
  // in the dark. On the stroke the marble bursts open on a world far below: two
  // or three down, one more for a passage that returns, four for a grand one.
  let drawn = 0,
    drawnBefore = 0,
    burst = null,
    met = 0,
    down = 2,
    small = 0.5;
  const gather = (dt) => {
    const f = w.foresight;
    if (f.struck !== met) {
      met = f.struck;
      if (drawn > 0.3) {
        // The spots where a world fills the screen, the nearest first.
        const ahead = worlds
          .map((one) => wrap(one.from + 0.35 - height, depth))
          .filter((d) => d > 1.5)
          .sort((a, b) => a - b);
        const to = height + ahead[Math.min(ahead.length, down) - 1];
        burst = { from: height, to, age: 0, held: drawn };
        if (!f.calm) w.melt(1.5);
      }
    }
    drawnBefore = drawn;
    if (burst) {
      burst.age += dt;
      // It opens at once, and the eye is still arriving as it does. Under
      // reduced motion there is no cut: it sinks there instead.
      if (f.calm) height = mix(burst.from, burst.to, smooth(0, 2.4, burst.age));
      else {
        height = burst.to - 0.6 * (1 - clamp(burst.age / 2.8)) ** 2;
        if (burst.age <= dt) before = height;
      }
      drawn = burst.held * smooth(3.4, 0, burst.age);
      // Arrived. The ordinary fall takes over from a standstill.
      if (burst.age >= (f.calm ? 2.4 : 3.4)) {
        burst = null;
        speed = 0;
      }
    } else {
      const soon = f.until < horizon && omen.value.x <= 0 && (drawn > 0.01 || f.until > 1.8);
      const want = soon ? clamp(1 - f.until / horizon) ** 0.8 : 0;
      if (soon) {
        down = f.calm ? 1 : (f.grand ? 4 : 2 + f.pick('powers', 2)) + Math.min(1, f.times);
        small = f.grand ? 0.34 : 0.5;
      }
      drawn += (want - drawn) * -Math.expm1(-dt * (want > drawn ? 7 : 2.5));
      if (drawn < 1e-3 && !want) drawn = 0;
    }
  };
  w.simulations.push((dt) => {
    const rare = still.matches ? 0 : omen.value.x;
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

  w.updates.push((_, fraction) => {
    const { pose } = w.movement;
    const rare = still.matches ? 0 : omen.value.x;
    const z = mix(before, height, fraction);
    const aspect = w.camera.aspect;
    fit = Math.max(1, 1.25 / aspect);
    shared.wide.value.set(aspect * fit, fit);
    const held = mix(drawnBefore, drawn, fraction) * (w.foresight.calm ? 0.3 : 1);
    const radius = mix(2.3 * fit, small, held),
      glass = held > 0 ? smooth(2.2 * fit, 1.1, radius) : 0;
    shared.marble.value.set(radius, glass);
    layout(z, 0.35 * v[4] + 0.03 * hand * w.time + 0.16 * pose[4] - 0.6 * hand * held);
    const drift = still.matches ? 0 : 0.05;
    const whirling = rare > 0;
    aim[0] = (aim[0] + drift * Math.sin(0.31 * w.time) + 0.05 * pose[5]) * (1 - rare);
    aim[1] = (aim[1] + drift * Math.cos(0.23 * w.time) + 0.04 * pose[6]) * (1 - rare);
    // The marble hangs in the middle.
    aim[0] *= 1 - glass;
    aim[1] *= 1 - glass;
    shared.aim.value.set(...aim);
    shared.whirling.value = whirling ? 1 : 0;
    if (whirling) {
      // Part the pair of whirls.
      const part = smooth(0, 1, rare);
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
      else if (glass > 0) {
        // Only the marble is drawn.
        const a = aspect * fit,
          far = radius + 0.01;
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
