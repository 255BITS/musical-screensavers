// A film strip with a hare in every picture, and every picture is from another film. One
// of them pulls the moon off the sky of the silent film and jumps out with it. He runs
// along the strip with the moon on its thread, dives back in, and takes something out of
// every film into the next: a hat, a scarf, a few fish. In the end it was a matinee for
// hares in red and blue glasses, and all of it comes out of the screen.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth, wrap } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { concourse } from './encounters.js';
import { spineTexture } from './hide.js';
import { scatter, sheet, studio } from './stage.js';
import { booth } from './redshift-booth.js';
import { theater } from './redshift-hall.js';
import { hare, lines, rig, stations } from './redshift-hare.js';
import { loot } from './redshift-loot.js';
import { lights } from './redshift-worlds.js';
import { ground, inside, lane, lap, orders, pitch, road } from './redshift-plan.js';
import {
  bowed,
  coatFragment,
  coatVertex,
  houseGLSL,
  pictureGLSL,
  skinFragment,
  skinVertex,
  stripGLSL,
} from './redshift-glsl.js';

const { cos, exp, floor, max, PI, sin } = Math;
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);
// A hare in a picture, and one that got out.
const cream = [1.05, 0.86, 0.62],
  warm = new T.Vector3(...cream);
const small = 0.42,
  large = 0.56;
// The moon in the first picture: where, and how large.
const hung = [1.35, 0.72, -1.46, 0.98],
  // He runs a little behind it at first.
  before = 0.95;
// Where the others run when they all get out: beside him and behind.
const places = [
  [-4.9, 2.2],
  [-2.8, 6.4],
  [-8.3, 5],
  [4.9, 2.2],
  [-9.8, 1.9],
];

class Hare {
  constructor(w, skin, coat) {
    const { put, texture } = spineTexture(stations, lines);
    Object.assign(this, { put, texture });
    const own = (this.own = {
      spine: uniform(texture),
      skull: uniform(new T.Vector3()),
      ahead: uniform(new T.Vector3()),
      over: uniform(new T.Vector3()),
      stand: uniform(new T.Vector4()),
      state: uniform(new T.Vector4()),
      roll: uniform(new T.Vector2()),
      worn: uniform(new T.Vector4()),
      glow: uniform(new T.Vector3(1, 0.8, 0.6)),
    });
    const u = { ...w.uniforms, ...own },
      both = { side: T.DoubleSide, forceSinglePass: true };
    this.group = new T.Group();
    this.group.add(
      noCull(skin, shader(u, skinVertex, skinFragment, both), 0),
      noCull(coat, shader(u, coatVertex, coatFragment, both), 1),
    );
    w.scene.add(this.group);
  }
  // Returns where its mouth is.
  draw(pose, [x, y, z], free, [film, held, lids, gaze], worn, light, roll = 0, yaw = 0) {
    const { own } = this,
      { skull, fwd, up, mouth } = rig(this.put, pose),
      size = mix(small, large, free);
    this.texture.needsUpdate = true;
    own.skull.value.set(...skull);
    own.ahead.value.set(...fwd);
    own.over.value.set(...up);
    own.stand.value.set(x, y, z, size);
    own.state.value.set(film, held, lids, gaze);
    own.roll.value.set(roll, yaw);
    own.worn.value.set(...worn);
    own.glow.value.set(...light);
    const a = size * (mouth[2] * cos(roll) - mouth[1] * sin(roll)),
      b = -size * mouth[0];
    return [
      x + a * cos(yaw) - b * sin(yaw),
      y + size * (mouth[2] * sin(roll) + mouth[1] * cos(roll)),
      z + a * sin(yaw) + b * cos(yaw),
    ];
  }
}

export const redshift = gradual(function* (models, seed) {
  const w = studio(models, seed, 'redshift', { bloom: 0.13, exposure: 0.97 });
  w.palette([0xffb45e, 0xd8482c, 0x7fb4ff], [0xff9a4a, 0xb8305c, 0x8fd0ff], [0xffd08a, 0xc83a2a, 0x9a9cff]);
  const { design: v, rng, uniforms: u } = w,
    { hall, side } = concourse(v);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const films = orders[hall];
  u.reel = uniform(new T.Vector4());
  u.anchor = uniform(new T.Vector4(0, road, 0, 1));
  u.runner = uniform(new T.Vector3());
  u.order = uniform(films);
  u.loot = uniform(new T.Vector4(-1e6));
  u.lights = uniform(lights.map((c) => new T.Vector3(...c)));
  u.screenGlow = uniform(new T.Vector3());
  u.moon = uniform(new T.Vector4());
  u.mouth = uniform(new T.Vector3());
  u.tip = uniform(0);
  u.school = uniform(new T.Vector4());
  u.ahead_ = uniform(new T.Vector2(1, 0));
  u.free = uniform(0);
  // Who throws a shadow: 0 all, 1 only the hare that got out, -1 all but him.
  u.shade = uniform(new T.Vector2());
  u.scope = uniform(new T.Vector2(0, 0));
  const omen = omens(w, {
    rest: 42,
    first: 24,
    rise: 1.4,
    hold: 8,
    fall: 2,
    ready: () => act === 'road' && age < 2.5,
  });
  booth(w);
  const screen = (o, n, order, material = {}) =>
    sheet(w, 1, n, n === 1 ? 1 : 2, o.vertex, { ...o, order, material: { side: T.DoubleSide, ...material } });
  screen(pictureGLSL, 90, -3);
  screen(stripGLSL(false), 90, -2);
  const way = screen(stripGLSL(true), 120, -1);
  const house = screen(houseGLSL, 1, 3, { transparent: true });
  yield;
  const parts = yield* hare.steps();
  yield;
  const crowd = theater(w, parts.crowd);
  const taken = loot(w);
  motes(w);
  yield;
  const hero = new Hare(w, parts.skin, parts.coat),
    others = places.map(() => new Hare(w, parts.skin, parts.thin));

  // The picture he lives in, which is also the first of the six films; screening: the one
  // that they see in the house. at.cam: where the camera looks; run: how far the films have run.
  let home = 0,
    screening = 6,
    act = 'pictures',
    age = 0,
    reel = 0,
    phase = 0,
    run = 0,
    beatAge = 9,
    bed = 0,
    from = -1.3 * pitch,
    goal = 0,
    speed = 0,
    hop = 9,
    lamp = 0.4,
    shut = 0,
    out = 0,
    sit = 0,
    grab = 0,
    nod = 0,
    turn = 0,
    alive = 0,
    blink = 9,
    wait = 3,
    // The picture that he has left for good.
    empty = -1e6,
    level = road - 9,
    // What he has: the moon (2: it hangs in the house, 3: it has left), hat, scarf, fish.
    moonHeld = 0,
    // The second time around it is seen from the other side.
    second = false,
    specs = 0,
    reach = -1e6;
  const own = { hat: 0, scarf: 0, fish: 0 },
    has = { hat: 0, scarf: 0, fish: 0 },
    moon = { x: hung[0], y: hung[1], z: hung[2], r: hung[3] },
    pull = { x: 0, y: 0, z: 0 },
    school = { x: 0, y: 0, z: 0 },
    glow = [1, 0.8, 0.6];
  let goalOfMoon = null;
  const at = { x: -before, y: ground, z: inside, roll: 0, yaw: 0, cam: from };
  const now = () => ({
    ...at,
    ...has,
    phase,
    run,
    lamp,
    shut,
    sit,
    grab,
    nod,
    turn,
    alive,
    level,
    reel,
    specs,
    mx: moon.x,
    my: moon.y,
    mz: moon.z,
    mr: moon.r,
    sx: school.x,
    sy: school.y,
    sz: school.z,
  });
  const film = (n) => films[wrap(n - home, 6)],
    filmAt = (x) => film(act === 'house' ? screening : floor(x / pitch + 0.5));
  const drift = () => (still ? 0.3 : 1) * (0.05 * sin(0.31 * w.time) + 0.03 * w.movement.pose[4]);
  // The camera and what it looks at, both from at.cam.
  const around = (angle, far, high, [x, y, z]) => [
    x + far * sin(angle),
    y + high,
    z + far * cos(angle),
    x,
    y,
    z,
  ];
  const aims = () => {
    const { pose } = w.movement,
      sway = drift(),
      tall = 0.25 * pose[5];
    if (act === 'house' && age > 0.7) return seat(sway);
    if (act === 'leap') return around(0.16 + sway, 13.6, 2.2 + tall, [0.6, -0.6, 1]);
    if (act === 'road') {
      // Beside him, then ahead of him with the lights of the pictures between us, then low.
      const angle = second
          ? mix(-0.55, 1, smooth(0.6, 4.6, age))
          : mix(0.25, 1.02, smooth(0.2, 2.6, age)) - 1.35 * smooth(3.4, 6, age),
        far = mix(12.6, 11, smooth(0, 3, age)) + 2.8 * out;
      return around(
        mix(angle, 0.38 + 0.4 * sin(0.45 * age), out) + sway,
        far,
        1.5 + 1.1 * smooth(3.4, 6, age) + 0.7 * out + tall,
        [at.x - at.cam + 0.1, road + 3.15 + 0.6 * (at.y - road), lane],
      );
    }
    if (act === 'films' || act === 'dive') {
      // Past him from the front to the side, close, so that the pictures have a depth.
      const k = act === 'dive' ? 0 : smooth(0.4, 4.2, age),
        far = act === 'dive' ? mix(14, 10.6, smooth(0.2, 1.1, age)) : mix(10.6, 8.8, sin(PI * k));
      return around(mix(0.62, -0.5, still ? 0.5 : k) + sway, far, 0.9 + tall, [0.2, -0.1, -0.5]);
    }
    if (act === 'pictures' || (act === 'alive' && age < 0.5))
      return still
        ? [1.2 * side, 0.35, 12.2, 0, -0.1, -0.4]
        : around(second ? 0.7 + sway : sway - 0.62, 10, 1.2 + tall, [second ? -0.2 : 0.7, -0.1, -0.6]);
    // Close to him and the moon.
    const near = act === 'alive' ? smooth(0.5, 1.6, age) : 0;
    return around(0.18 * side + sway, mix(12, 9.3, near), 0.35 + tall, [0.5 * near, 0, -0.5]);
  };
  // In the house: from the last row over their ears, around to the side, where film and
  // faces are in one picture, on in front of them while he hangs in the air, and from the
  // last row again to see what stays there.
  const leaps = still ? 7.4 : 6.2,
    hangs = leaps + 4,
    leaves = hangs + 4.1,
    cuts = leaves - 1.8;
  const rowsBack = [0, 2.1, 11.6, 0, -0.35, 0],
    aside = [11, 2.4, 5.6, -1.7, 0.85, 2.6],
    ahead = [0.9, 0.95, 1.3, -0.1, 1.15, 8];
  const seat = (sway) => {
    const there = still ? 0 : ease(clamp((age - 2.9) / 1.9)),
      front = still ? 0 : ease(clamp((age - leaps - 3.1) / 1.5));
    if (age > cuts || still) return rowsBack.map((x, i) => x + (i ? 0 : 6 * sway));
    return rowsBack.map((x, i) => {
      const y = mix(mix(x, aside[i], there), ahead[i], front);
      return i % 3 ? y + (i === 1 ? 0.8 * sin(PI * front) : 0) : side * y + (i ? 0 : 4 * sway);
    });
  };
  const shot = aims();
  let last = now(),
    lastShot = shot.slice();
  const go = (x, to, rate, dt) => x + (to - x) * -Math.expm1(-rate * dt);
  const enter = (next) => {
    act = next;
    age = 0;
  };
  // Which part of the bound picture n shows.
  const frameOf = (n) => wrap(0.1 + n / 12, 1);
  phase = frameOf(home);
  const pace = still ? 0.6 : 1;
  // A moment in which time nearly stops, while he hangs over them.
  const flight = (t) =>
    0.27 * (1 - (1 - clamp(t / 0.9)) ** 2) + 0.15 * clamp((t - 0.4) / 3) + 0.58 * clamp((t - 3) / 1.1) ** 2;
  const takes = (n) => {
    const kind = film(n);
    if (kind === 1) own.hat = 1;
    if (kind === 3) own.scarf = 1;
    if (kind === 2) own.fish = 1;
  };
  w.simulations.push((dt) => {
    last = now();
    lastShot = shot.slice();
    const { response, drive } = w.meter,
      hit = 0.6 * response.punch[0] + 0.4 * response.punch[3],
      struck = hit - bed > 0.2 && beatAge > 0.36;
    bed += (hit - bed) * -Math.expm1(-3 * dt);
    beatAge = struck ? 0 : beatAge + dt;
    age += dt;
    blink += dt;
    hop += dt;
    if (blink > wait) {
      blink = 0;
      wait = 2 + 2.6 * rng();
    }
    let tempo = (1.5 + 0.35 * drive) * (still ? 0.6 : 1);
    const cx = home * pitch;
    if (act === 'pictures') {
      // Pictures that stand still, one after the other.
      at.cam = mix(from, cx - 0.35, ease(clamp(age / 3.4)));
      if ((age > 1.6 && struck) || age > 2.2) {
        lamp = 1.35;
        enter('alive');
        from = at.cam;
      }
    } else if (act === 'alive') {
      at.cam = mix(from, cx, ease(clamp(age / 1.6)));
      at.x = cx - before * (1 - smooth(0.5, 1.4, age));
      alive = go(alive, 1, 5, dt);
      // He stops under the moon, takes hold of it, and then he has seen us.
      const has_ = moonHeld === 1;
      sit = go(sit, age > 1 ? 1 : 0, 7, dt);
      grab = go(grab, age > 1.7 && !has_ ? 1 : has_ ? 0.25 : 0, 9, dt);
      nod = go(nod, age > 1.3 && !has_ ? 0.55 : 0, 7, dt);
      turn = go(turn, has_ ? 1.12 : 0.1, 7, dt);
      if (!moonHeld && ((age > 2.3 && struck) || age > 2.8)) {
        moonHeld = 1;
        goalOfMoon = null;
        from = at.cam;
        wait = age + 1.4;
        blink = 0;
        goal = age;
      }
      if (moonHeld && age > goal + 1.5) {
        enter('leap');
        phase = 0.86;
        from = at.x;
      }
    } else if (act === 'leap') {
      const k = clamp(age / 1.25);
      sit = go(sit, 0, 9, dt);
      turn = go(turn, 0.25, 6, dt);
      at.x = from + 6.2 * k * k;
      at.z = mix(inside, lane, smooth(0, 0.85, k));
      at.y = mix(ground, road + 0.03, k * k) + 1.5 * sin(PI * k);
      at.roll = 0.28 * cos(PI * k);
      at.cam = go(at.cam, at.x, 3.5, dt);
      if (k === 1) {
        enter('road');
        speed = 10;
        hop = 9;
      }
    } else if (act === 'road') {
      speed = go(speed, 14.5 * pace, 1.5, dt);
      turn = go(turn, 0.16 + 0.5 * smooth(1.2, 1.7, age) * smooth(3.6, 3.1, age), 5, dt);
      // A strong beat sends him higher.
      if (struck && hop > 1.3 && age > 0.8) hop = 0;
      const k = clamp(hop / 0.85);
      at.y = road + 0.03 + (k < 1 ? 5.6 * k * (1 - k) : 0);
      at.roll = k < 1 ? 0.24 * cos(PI * k) : go(at.roll, 0, 12, dt);
      at.x += speed * dt;
      at.cam = go(at.cam, at.x, 9, dt);
      // Back in, where the second film begins and is right in front of him.
      const there = (at.x + 6.2) / pitch,
        n = floor(there);
      if (
        n >= home + (still ? 7 : 13) &&
        wrap(n - home, 6) === 1 &&
        hop > 0.6 &&
        omen.value.y < 0 &&
        there - n < 0.12
      ) {
        enter('dive');
        from = at.x;
        goal = n * pitch;
        screening = n + 4;
      }
    } else if (act === 'dive') {
      const k = clamp(age / 1.1);
      at.x = mix(from, goal, k) + 1.2 * k * k * k;
      at.z = mix(lane, inside, smooth(0.25, 1, k));
      at.y = mix(road, ground, smooth(0, 0.7, k)) + 1.35 * sin(PI * k);
      at.roll = 0.3 * cos(PI * k);
      at.cam = go(at.cam, at.x, 5, dt);
      if (k === 1) {
        enter('films');
        speed = 6.6;
      }
    } else if (act === 'films') {
      speed = go(speed, 6 * pace, 2, dt);
      tempo *= 0.85;
      turn = go(turn, 0.3, 4, dt);
      at.roll = go(at.roll, 0, 9, dt);
      at.y = ground;
      at.x += speed * dt;
      at.cam = go(at.cam, at.x + 0.7, 6, dt);
      // Whatever he passes goes with him.
      reach = at.x + 0.2;
      const n = floor(at.x / pitch + 0.5);
      if (reach > n * pitch + 1.5) takes(n);
      if (at.x > (screening - 0.62) * pitch) {
        enter('house');
        from = at.x;
      }
    } else if (act === 'house') {
      const middle = screening * pitch;
      // The film holds him in its middle and runs under him instead.
      at.x = from + (middle - from) * (1 - (1 - clamp(age / 1.6)) ** 2);
      at.cam = go(at.cam, middle, 4, dt);
      if (age > 1.4) {
        reach = max(reach, middle + 1.7);
        takes(screening);
      }
      // He stops once more, and this time he has seen who is looking at him.
      const sees = age > 3.6 && age < leaps;
      sit = go(sit, sees ? 1 : 0, 7, dt);
      turn = go(turn, sees ? 1.2 : 0.1, 6, dt);
      // Out of the screen, over all the ears, and past us.
      if (age > leaps) {
        const q = flight(age - leaps);
        at.x = middle + side * (0.6 * smooth(0.1, 0.4, q) + 9 * smooth(0.4, 0.9, q));
        at.z = mix(inside, 11.5, q);
        at.y = mix(ground, -0.95, smooth(0, 0.35, q)) + 0.9 * sin(PI * clamp(q)) + 8 * smooth(0.48, 0.95, q);
        at.yaw =
          (PI / 2) * smooth(0, 0.16, q) - side * (0.25 * smooth(0.15, 0.35, q) + 0.5 * smooth(0.4, 0.7, q));
        at.roll = 0.3 * cos(PI * q) * (1 - q);
      }
      // The moon stays with them.
      if (age > hangs - 0.6 && moonHeld === 1) moonHeld = 2;
      if (age > leaves - 0.5 && moonHeld === 2) moonHeld = 3;
      if (age > leaves + 0.5) {
        // All the hares are back in their pictures, and it starts again with the next one.
        empty = screening;
        second = !second;
        from = at.cam;
        home = screening + 1;
        Object.assign(at, { x: home * pitch - before, y: ground, z: inside, roll: 0, yaw: 0 });
        Object.assign(own, { hat: 0, scarf: 0, fish: 0 });
        Object.assign(has, own);
        moonHeld = specs = alive = reel = sit = nod = grab = 0;
        phase = frameOf(home);
        last = now();
        enter('again');
      }
    } else {
      at.cam = mix(from, home * pitch - 0.35, ease(clamp(age / 2.2)));
      if (age > 1.6) {
        from = at.cam;
        enter('pictures');
        age = 0.6;
      }
    }
    const housed = act === 'house' && age < leaps,
      running = act === 'pictures' || act === 'again' ? 0 : 1;
    reel += 1.5 * alive * dt * pace;
    shut = clamp(shut + dt * (act === 'house' && age > 0.5 ? 0.85 : -0.8));
    lamp = go(lamp, act === 'pictures' ? 0.75 : 1, 2.5, dt);
    level = go(level, act === 'leap' || act === 'road' ? road : road - 11, act === 'leap' ? 6 : 2.4, dt);
    out = omen.value.x;
    const aloft =
      (act === 'house' && age > leaps) || act === 'leap' || act === 'dive' || (act === 'road' && hop < 0.85);
    // In the air he hangs stretched for a moment.
    if (!aloft) phase = (phase + dt * tempo * running * (1 - sit) * (act === 'alive' ? alive : 1)) % 1;
    else {
      const k =
        act === 'road' ? hop / 0.85 : act === 'house' ? 0.45 + 0.35 * sin(1.1 * (age - leaps)) : age / 1.2;
      phase = go(phase, 0.9 + 0.22 * k, 12, dt);
    }
    // While he runs through the pictures they stand, each with its hat or scarf in the
    // same place; otherwise the ground runs under him.
    if (act === 'dive' || act === 'films') run = go(run, Math.round(run / lap) * lap, 4, dt);
    else run += (housed ? 7.4 * (1 - sit) : act === 'alive' ? 7.4 * alive * (1 - sit) : 0) * dt * pace;
    for (const key in own) has[key] = go(has[key], own[key], 9, dt);
    follow(dt);
    const light = lights[filmAt(at.x)];
    for (let i = 0; i < 3; i++)
      glow[i] = go(glow[i], aloft && act === 'house' ? mix(light[i], cream[i], 0.65) : light[i], 7, dt);
    const rate =
      act === 'road'
        ? 2.6
        : act === 'house'
          ? age > 2.6
            ? 30
            : 3.2
          : act === 'again'
            ? 1.5
            : act === 'pictures'
              ? 2.2
              : 3;
    aims().forEach((x, i) => (shot[i] = go(shot[i], x, rate, dt)));
    // The one cut of the whole film.
    if (act === 'house' && !still && age > cuts && age - dt <= cuts) {
      Object.assign(moon, { y: 1.3, z: 2.6 });
      shot.splice(0, 6, ...aims());
      lastShot = shot.slice();
    }
  });
  // Everything that he has pulls along behind him, a little late.
  const follow = (dt) => {
    const f = smooth(inside, lane, at.z),
      [ahead, over] = [cos(at.yaw), sin(at.yaw)],
      behind = mix(1.35, 2.7 - 0.5 * over, f) + 0.45 * sit;
    let to = [
      at.x - behind * ahead,
      at.y + 0.25 * sit + mix(2.7, 5.15 - 0.95 * over, f) + 0.12 * sin(1.7 * w.time),
      at.z - (behind - 1) * over - 0.35 * (1 - over),
      mix(0.52, 0.98 - 0.12 * over, f),
    ];
    if (moonHeld === 0) to = [home * pitch + hung[0], hung[1], hung[2], hung[3]];
    if (moonHeld > 1)
      to = [
        at.cam,
        moonHeld === 3 ? 11 : 0.12 * sin(1.3 * w.time) + (!still && age < cuts ? 2.05 : 1),
        !still && age < cuts ? 8 : 2.6,
        !still && age < cuts ? 0.98 : 1.15,
      ];
    const speeds = goalOfMoon ? [0, 2].map((i) => clamp((to[i] - goalOfMoon[i]) / dt, -30, 30)) : [0, 0];
    goalOfMoon = moonHeld === 1 ? to : null;
    if (moonHeld === 0) [moon.x, moon.y, moon.z, moon.r] = to;
    else {
      const stiff = moonHeld === 1 ? 24 : 7;
      ['x', 'y', 'z'].forEach((key, i) => {
        pull[key] +=
          (stiff * (to[i] - moon[key]) +
            (moonHeld === 1 ? 5.5 : 4) * ((i === 1 ? 0 : speeds[i / 2]) - pull[key])) *
          dt;
        moon[key] += pull[key] * dt;
      });
      // Out of the screen it has to come under the curtain.
      if (act === 'house' && moonHeld === 1) moon.y = Math.min(moon.y, mix(0.95, 6, smooth(1, 1.9, moon.z)));
      moon.r = go(moon.r, to[3], 3, dt);
    }
    if (moonHeld === 0) Object.assign(pull, { x: 0, y: 0, z: 0 });
    specs = go(specs, moonHeld > 1 && age > hangs + 0.4 ? 1 : 0, 5, dt);
    // The fish come after him.
    if (has.fish < 0.02) Object.assign(school, { x: at.x, y: at.y, z: at.z });
    school.x = go(school.x, at.x, 14, dt);
    school.y = go(school.y, at.y, 3, dt);
    school.z = go(school.z, at.z, 5, dt);
  };
  w.updates.push((_, fraction) => {
    const s = now();
    for (const key in s)
      s[key] =
        key === 'phase'
          ? wrap(last.phase + (wrap(s.phase - last.phase + 0.5, 1) - 0.5) * fraction, 1)
          : mix(last[key], s[key], fraction);
    const time = w.time,
      { pose } = w.movement,
      held = s.z < 0.4 ? 1 : 0,
      free = smooth(inside, lane, s.z),
      wind = sin(9 * time) * 0.6 + sin(5.3 * time) * 0.4;
    const lids = blink < 0.16 ? 0 : 1;
    u.reel.value.set(home, home, s.run, s.lamp);
    u.anchor.value.set(s.cam, s.level, ease(s.shut), 1);
    u.runner.value.set(s.x, s.y, s.z);
    u.loot.value.set(reach, moonHeld ? 1 : 0, s.specs, 0);
    u.scope.value.set(screening, smooth(0.3, 0.8, s.shut));
    u.screenGlow.value.fromArray(lights[film(screening)]).lerp(warm, 0.42).multiplyScalar(1.1);
    const film_ = act === 'films' || act === 'house' || (act === 'dive' && held);
    u.shade.value.set(film_ ? 1 : act === 'leap' || act === 'road' || act === 'dive' ? -1 : 0, home);
    const fast = act === 'road' || act === 'leap' || act === 'dive' || (act === 'house' && age > leaps),
      speeds = fast ? 1 : 0.55 * s.alive;
    const mouth = hero.draw(
      {
        phase: s.phase,
        sit: s.sit,
        grab: s.grab,
        nod: s.nod,
        turn: s.turn,
        ears: mix(0.12 + 0.8 * speeds, 0.03 + 0.05 * sin(1.7 * time), s.sit),
        flap: speeds * wind * (1 - s.sit) + 0.25 * sin(20 * beatAge) * exp(-5 * beatAge),
      },
      [s.x, s.y, s.z],
      free,
      [filmAt(s.x), held, lids, 0.4 * s.sit],
      [s.hat, s.scarf, mix(0.55 + 0.45 * speeds, 0.05, s.sit), 0],
      glow,
      s.roll,
      s.yaw,
    );
    u.mouth.value.set(...mouth);
    u.moon.value.set(s.mx, s.my, s.mz, s.mr);
    u.tip.value = 0.12 * sin(1.3 * time) + 0.02 * pull.x;
    taken.moon.visible = moonHeld > 0;
    taken.thread.visible = moonHeld === 1;
    taken.fish.visible = s.fish > 0.02;
    u.school.value.set(s.sx, s.sy + mix(0.7, 1.6, free), s.sz, s.fish * mix(0.62, 1.1, free));
    u.ahead_.value.set(cos(s.yaw), sin(s.yaw));
    u.free.value = free;
    // The hares of the pictures around us, each of them a little further on. Beyond
    // the picture that he left there are no others.
    const { y: herd } = omen.value,
      middle = floor(s.cam / pitch + 0.5),
      inFilm = act !== 'dive' && act !== 'films' && act !== 'house';
    others.forEach((one, i) => {
      const [dx, z] = places[i],
        k = ease(clamp((herd - 0.25 * i - 0.1) / 1.1)),
        gone = ease(clamp((herd - 9.4 - 0.12 * i) / 1.6)),
        loose = herd >= 0;
      if (!loose || one.n === undefined) one.n = middle + wrap(i - middle + 2, 5) - 2;
      // Those for whom there is no picture come from further back.
      else if (one.n === home || one.n === empty || one.n > home + 2) one.n -= 6;
      const { n } = one,
        x = n * pitch;
      one.group.visible = inFilm && n <= home + 2 && n !== home && n !== empty && s.shut < 0.5 && gone < 1;
      if (!one.group.visible) return;
      const [y1, z1] = bowed(x, s.cam),
        kind = film(n);
      one.draw(
        {
          phase: wrap(frameOf(n) + (k > 0 ? 1.75 * time : floor(12 * s.reel) / 12), 1),
          sit: 0,
          turn: 0.05 + 0.15 * k,
          ears: 0.12 + 0.8 * max(k, 0.55 * s.alive),
          flap: wind * max(k, 0.4 * s.alive),
        },
        [
          mix(x, s.x + dx, k),
          mix(ground + y1, road + 0.03, k) + 2.2 * sin(PI * k) - 14 * gone * gone + 3 * gone,
          mix(inside + z1, z, k) + 8 * gone,
        ],
        k,
        [kind, k > 0.4 ? 0 : 1, 1, 0],
        [kind === 1 ? 1 : 0, kind === 3 ? 1 : 0, 1, 1],
        k > 0.4 ? glow : lights[kind],
      );
    });
    house.visible = s.shut > 0;
    for (const mesh of crowd) mesh.visible = house.visible;
    way.visible = s.level > road - 9;
    const [x, y, z, ...aim] = shot.map((to, i) => mix(lastShot[i], to, fraction)),
      shake = still ? 0 : 0.03 * w.meter.response.punch[0];
    w.view([s.cam + x, y + shake, z], [s.cam + aim[0], aim[1], aim[2]], 40 + 1.2 * pose[6], 1.4);
  });
  // The bones are textures, which nobody else gives back.
  const { dispose } = w;
  w.dispose = () => {
    for (const { texture } of [hero, ...others]) texture.dispose();
    dispose?.call(w);
  };
  return w;
});

// Dust in the light between the strips and us.
function motes(w) {
  scatter(
    w,
    900,
    /* glsl */ `
    vec3 q=vec3(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)));
    p.x=anchor.x+mod(q.x*44.-anchor.x+.5*A.x+.3*clock*(q.y-.3),44.)-22.;
    p.y=(q.y-.45)*13.+.5*C.y+.3*sin(.4*clock+id);
    p.z=1.+13.*q.z+.4*E.x;
    size=.012+.03*q.y*q.y;
    // Blue comes, red goes.
    paint=mix(vec3(1.4,.45,.25),vec3(.5,.8,1.5),smoothstep(-9.,9.,p.x-anchor.x+3.*D.x));
    alpha=(.12+.5*q.x*q.x)*shimmer(pluck[idx%12])*smoothstep(1.,4.,distance(p,cameraPosition));
  `,
    { points: true, code: 'uniform vec4 anchor;', order: 6 },
  );
}
