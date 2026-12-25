import { bloom } from './lighting.js';
import * as T from 'three';
import { world } from './world.js';
import { dedication } from './inscription.js';
import { Parts, stone, wood, snow, iron, CANDLE, PI, RIGHT, bow } from './craft.js';
import { random, mix, clamp, smooth } from './random.js';
import { sky, lake, peaks, snowfall } from './weather.js';
import { fir, forest, garland, lantern } from './greens.js';
import { train } from './engine.js';
import { trainMotion } from './track.js';
import { chalet, clockTower, hamlet } from './village.js';
import { steamAnimals } from './steam.js';
import { bolts, caught, giantCat, visit as stay } from './giant-cat.js';
import { omens } from './radio/dream.js';
import { gradual } from './gradual.js';
const { cos, sin } = Math;
const track = 3.3,
  span = 5.01;
const blocks = [0x946457, 0xa66e4d, 0x875452, 0x875849, 0xb27657, 0x8f584d].map(stone);

function* viaduct(b) {
  // A continuous deck with true arched openings, individual wedge stones,
  // ice on the coping and a lit evergreen swag hung between each pair.
  const r = 1.943,
    h = 0.485,
    half = span / 2;
  const cut = [
    [-half, -0.361],
    [-half, 2.881],
    [half, 2.881],
    [half, -0.361],
    [r, -0.361],
  ];
  for (let j = 0; j <= 28; j++) cut.push([cos((j * PI) / 28) * r, h + sin((j * PI) / 28) * r]);
  cut.push([-r, -0.361]);
  for (let arch = -6; arch <= 6; arch++) {
    yield;
    b.at(arch * span, 0, 0, null, () => {
      b.polygon(stone(0x664542), cut, 0, 1.687);
      for (let j = 0; j < 17; j++) {
        const a = ((j + 0.5) * PI) / 17,
          p = blocks[(arch * 13 + j + 170) % 6];
        b.at(0, h, 0, [0, 0, a - RIGHT], () => {
          const k = j === 8;
          b.polygon(
            k ? stone(0xc99365) : p,
            [
              [-0.173, r - 0.027],
              [0.173, r - 0.027],
              [0.204, r + 0.31],
              [-0.204, r + 0.31],
            ],
            0,
            k ? 1.931 : 1.807,
            0.008,
          );
        });
      }
      b.box(stone(0x735657), -half, 0.223, 0, 1.321, 0.894, 1.836);
      b.box(stone(0x8b6b68), -half, 0.689, 0, 1.411, 0.183, 1.974);
      b.box(snow, -half, 0.811, 0.963, 1.328, 0.094, 0.192);
      b.box(stone(0x9a6a58), -half, 1.688, 0.956, 0.449, 2.117, 0.408);
      b.box(stone(0x936755), -half, 2.724, 1.014, 0.648, 0.278, 0.477);
      b.box(snow, -half, 2.884, 1.014, 0.69, 0.111, 0.462);
      for (let j = 0; j < 9; j++)
        b.box(blocks[j % 6], ((j - 4) * span) / 9, 2.78, 0.91, span / 9 - 0.021, 0.315, 0.218);
      b.box(0x463641, 0, 2.918, 0, span, 0.185, 2.064);
      b.box(snow, 0, 3.041, 0, span, 0.156, 2.027);
      for (let j = 0; j < 14; j++) {
        const x = ((j - 6.5) * span) / 14;
        b.box(wood(0x62362c), x, 3.151, 0, 0.169, 0.113, 1.476);
        if (b.random() < 0.78) {
          const drop = 0.11 + b.random() ** 2 * 0.38;
          b.cyl(snow, x, 2.993 - 0.47 * drop, 1.031, 0.012, drop, null, 5, 3.5);
        }
      }
      for (const s of [-1, 1]) b.box(iron, 0, 3.249, 0.455 * s, span, 0.102, 0.1);
      garland(b, (u) => [(u - 0.5) * span, 2.964 - 0.509 * sin(u * PI), 1.113], 39, 0.101);
      bow(b, -half, 2.843, 1.243, 0.325);
      if (Math.abs(arch) < 5) {
        for (let j = 0; j < 21; j++) {
          const u = (j + 0.5) / 21,
            a = u * PI;
          b.lamp(
            (u - 0.5) * span,
            2.96 - 0.509 * sin(a),
            1.26,
            0.027,
            j % 3 ? CANDLE : 0xffe593,
            3.42,
            9,
            18 + arch * 1.36 + u * 1.36,
          );
        }
        lantern(b, -half, 3.091, -0.887, 0.575);
      }
    });
  }
}
function* hills(w, b) {
  const chimneys = [];
  forest(b, -49, 49, -23, 3.5, 122, 2.69, 8.55, 5);
  b.ball(snow, 0, 0.31, -20, 61, 4.63, 8.44, null, 48);
  yield;
  hamlet(b, { z: -17.3, y: 4.34, n: 15, step: 3.9, scale: 0.9, seed: w.seed + 319 });
  yield;
  forest(b, -30, 30, -13.36, 3.46, 29, 2.62, 5.232, 1.8);
  b.ball(snow, 0, -0.52, -9.701, 52, 4.081, 6.713, null, 48);
  for (let j = -6; j <= 6; j++) {
    if (j === -2 || j === 1) continue;
    yield;
    const lot = w.models.nets.village.sample(b.random, 0.19);
    const x = j * 4.25 + 0.66 + 0.32 * lot[3];
    const s = 0.993 + 0.153 * lot[4];
    const z = -9.087 - 0.73 * lot[7];
    const y = 2.869 - 0.13 * (x / 12) ** 2;
    const yaw = lot[5] * 0.345;
    chalet(b, x, y, z, s, yaw, { fancy: true, smoke: false });
    chimneys.push(
      new T.Vector3(
        x + s * (0.984 * cos(yaw) - 0.533 * sin(yaw)),
        y + 4.3 * s,
        z - s * (0.984 * sin(yaw) + 0.533 * cos(yaw)),
      ),
    );
    fir(b, x + 1.877, y, z + 1.32, 2.623 + b.random() * 1.93, { detail: 1, broad: 0.213 });
  }
  for (let j = -21; j <= 21; j++) {
    if (j % 6 === 0) yield;
    const x = j * 1.37 + 0.539;
    const z = -4.061 - b.random() * 1.167;
    fir(b, x, 1.216, z, 1.775 + b.random() * 1.691, { detail: 1, broad: 0.21 });
    if (j % 2 === 1) lantern(b, x, 1.876, z + 0.529, 0.491);
    b.ball(
      snow,
      x + 0.3 * (b.random() - 0.5),
      0.462,
      -4.893 + b.random() * 0.931,
      1.66 + b.random() * 0.76,
      1.503 + b.random() * 0.42,
      1.79,
    );
    for (let k = 0; k < 3; k++) {
      const r = 0.44 + b.random() * 0.93;
      const ox = x + (b.random() - 0.5) * 1.353,
        oz = -2.634 + b.random() * 0.81;
      const yf = r * (0.46 + b.random() * 0.49);
      b.pebble(stone(0x3d3d53), ox, 0.235, oz, r, yf, r * 0.824, [0.11, 0.389 * k, 0.116]);
      b.ball(snow, ox, 0.243 + yf * 0.64, oz, r * 0.755, 0.153 + 0.134 * r, r * 0.604, null, 8);
    }
    if (j % 2 === 0) {
      b.box(wood(0x43222a), x, 0.435, -1.849, 0.14, 0.921, 0.19);
      b.lamp(x, 0.978, -1.849, 0.072, CANDLE, 4.5, 11, j * 0.212);
    }
  }
  yield;
  const towerX = -7.7 + 0.734 * w.layout[3],
    towerScale = 0.913 + 0.072 * w.layout[1];
  const firX = 4.831 + 0.661 * w.layout[4],
    firHeight = 7.302 + 0.921 * w.layout[0];
  clockTower(w, b, towerX, 2.91, -9.101, towerScale, 0.24 + 0.099 * w.layout[5]);
  yield;
  fir(b, firX, 2.87, -7.216, firHeight, { festive: true, iced: true, hero: true, broad: 0.25 });
  yield;
  w.point(2, towerX + 0.207, 2.91 + 4.425 * towerScale, -6.65, 0xffb447, 1.58, 6);
  w.point(3, firX + 0.233, 2.87 + 0.345 * firHeight, -5.15, CANDLE, 2.148, 5);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const x = s * (12.29 + 1.74 * k);
      b.ball(snow, x, -0.938, 4.323, 3.481, 1.908, 3.207);
      fir(b, x, 0.628, 3.83 + 0.42 * b.random(), 3.465 + b.random() * 4.16, { detail: 1, broad: 0.275 });
    }
    b.ball(snow, s * 10.897, -0.53, 5.044, 2.679, 1.009, 1.596);
    lantern(b, s * 10.04, 0.38, 4.814, 0.773);
    w.point(s < 0 ? 4 : 5, s * 10.04, 2.102, 5.098, CANDLE, 3.035, 4);
  }
  // The stars on the tower and on the great fir.
  const stars = [
    [towerX, 2.91 + 10.1 * towerScale, -9.101],
    [firX, 2.87 + 1.1 * firHeight, -7.216],
  ].map((p) => new T.Vector3(...p));
  return { stars, chimneys };
}

export const railway = gradual(function* (models, seed, showTitle = true, edition) {
  const w = yield* world.steps(models, {
    seed,
    fields: { village: 2, frost: 40, swell: 16, veil: 8, draft: 4, express: 2, lace: 16 },
    sky: 0x6677b1,
    fill: 0x41254c,
    light: 0xd78c65,
    dir: [0.41, 0.31, 0.79],
    fog: 0x423861,
    fade: [13.51, 36.54],
  });
  w.uniforms.viaduct.value = 1;
  const heavens = sky(w, {
    moon: [-0.053, 0.252, -1],
    radius: 0.034,
    dawn: 0xfda17d,
    twilight: 0x4e558d,
    midnight: 0x090e35,
    aurora: 0.401,
  });
  yield;
  yield* peaks.steps(w, { h: 14.7, y: -2.48, z: -37, seed: seed ^ 99 });
  yield;
  const b = new Parts(w, seed ^ 88);
  // Keep the clock hands, smoke and local lights anchored to their lots.
  // Only the hill moves when the valley is resampled. Rails stay fixed.
  const first = w.scene.children.length;
  const { stars, chimneys } = yield* hills(w, b);
  const props = w.scene.children.slice(first);
  yield;
  const hill = yield* b.baking();
  yield;
  hill.name = 'Village';
  hill.add(...props);
  const lamps = w.uniforms.localPos.value.slice(2, 6).map((lamp) => [lamp, lamp.clone()]);
  yield* viaduct(b);
  yield* b.baking();
  yield;
  const engine = yield* train.steps(w);
  yield;
  lake(w, { level: 0, z: 6, depth: 23, waves: 0.73, tint: 0x101b38 });
  // None of it falls right before the lens.
  snowfall(w, { count: 4760, speed: 0.724, size: 0.94, offset: [0, 0, -20] });
  const head = w.point(0, 0, track + 1.5, 0.319, 0xffc764, 4.21, 4.072);
  const cabin = w.point(1, 0, track + 1.454, 1.871, 0xffaf58, 1.269, 5.176);
  w.exposure = 0.818;
  const pen = showTitle && dedication(w, 'railway', edition);
  w.bloom = bloom.railway;
  const stack = new T.Vector3(),
    away = new T.Vector3();
  const steam = steamAnimals(w);
  // The animals are the smoke of the engine now.
  engine.root.getObjectByName('Smoke').visible = false;
  yield;
  const kitten = yield* giantCat(w);
  // Rare: the cat looks in. He waits for a peak while a train is well under way.
  const punch = [0, 0, 0, 0];
  w.simulations.push((dt, air) => {
    punch[0] = air.accent.body;
    punch[1] = air.accent.glint;
    punch[3] = air.pulse;
    // If no peak comes in time he comes without one.
    if (last) punch[0] = 2;
  });
  let early = false,
    last = false;
  const visit = omens(
    { uniforms: w.uniforms, simulations: w.simulations, meter: { response: { punch } } },
    { rest: 58, first: 5.5, ...stay, ready: () => early },
  );
  let time = 0,
    duration = 30,
    motion,
    sign = 1,
    origin = 0,
    style = 0,
    alone = false,
    abeam = 0, // where on the screen the engine is
    shy = null, // how far aside the cat sits, for the animal he has come for
    opens = Infinity, // when the greeting begins
    passes = 0,
    seam = -100;
  const route = random(seed ^ 0x5de41);
  const valley = random(seed ^ 0x76b25d);
  const skyColor = w.uniforms.skyLight.value.clone();
  const sunlight = w.uniforms.keyLight.value.clone();
  const eye = new T.Vector3(),
    aim = new T.Vector3(),
    lastEye = new T.Vector3(),
    lastAim = new T.Vector3(),
    shot = { eye: new T.Vector3(), aim: new T.Vector3(), lens: 40 };
  let lastStyle = -1,
    lastLens = 40,
    opened = 0,
    profile,
    site;
  w.begin = (start = 0, length = 30) => {
    alone = false;
    passes = 0;
    seam = -100;
    site = models.nets.village.sample(valley, 0.19);
    hill.position.set(1.41 * site[3], 0, -0.456 * site[7]);
    hill.scale.set(1 + 0.062 * site[0], 1 + 0.047 * site[1], 1);
    for (const [lamp, p] of lamps) {
      lamp.x = hill.position.x + p.x * hill.scale.x;
      lamp.y = p.y * hill.scale.y;
      lamp.z = hill.position.z + p.z;
    }
    w.uniforms.skyLight.value.copy(skyColor).multiplyScalar(1 + 0.221 * site[5]);
    w.uniforms.keyLight.value.copy(sunlight).multiplyScalar(1 + 0.19 * site[2]);
    opened = start;
    abeam = 0;
    shy = null;
    opens = Infinity;
    board(start, length);
    steam.empty();
    steam.begin(start - 1.2, sign, null, null, -Infinity);
  };
  // One train. It opens a visit on the bridge; later ones have to arrive.
  function board(start, length, arriving = false) {
    time = start;
    duration = length;
    profile = models.nets.express.sample(route, 0.27);
    sign = arriving ? -sign : profile[7] < 0 ? 1 : -1;
    style = Math.floor(clamp(0.5 + 0.576 * profile[5] + 0.204 * w.take.shot[7], 0, 0.99999) * 5);
    if (style === lastStyle) style = (style + (profile[4] > 0 ? 1 : 4)) % 5;
    lastStyle = style;
    motion = trainMotion(time, duration, profile[4]);
    origin = arriving ? -15 : -5.516 - 0.875 * profile[2];
    w.consist = { ...engine.configure(profile), style, sign, pace: profile[4] };
    head.w = 1 / (4.072 + 0.686 * profile[6]) ** 2;
    cabin.w = 1 / (5.176 + 0.513 * profile[6]) ** 2;
    engine.root.rotation.y = sign > 0 ? 0 : PI;
  }
  // The chimney the next animal comes from, near `spot` in the picture: the
  // engine's, or a house clear of the tower, now this one and now that one, if the
  // engine is so far ahead that there is no room to run. (null is the engine.)
  function hearth(way, spot = -0.4 * way) {
    if (way * abeam > -0.9 && way * (abeam - spot) < 0.45) return null;
    const seen = chimneys
      .map((place) => {
        const p = away.copy(place).multiply(hill.scale).add(hill.position).project(w.camera);
        const { x } = p;
        const tower = p.copy(stars[0]).multiply(hill.scale).add(hill.position).project(w.camera).x;
        return [
          Math.abs(x - spot) + smooth(0.5, 0.1, Math.abs(x + 0.2 * way - tower)),
          place,
        ];
      })
      .sort((a, b) => a[0] - b[0]);
    return seen[0][1] === steam.front.house ? seen[1][1] : seen[0][1];
  }
  // The place of a chimney now.
  const chimney = (house) =>
    house
      ? stack.copy(house).multiply(hill.scale).add(hill.position)
      : stack.copy(engine.root.position).add(away.set(sign * 1.307, 2.42, 0));
  const smoke = (house) =>
    0.95 *
    (house
      ? smooth(1.15, 0.9, Math.abs(away.copy(chimney(house)).project(w.camera).x))
      : smooth(1.3, 1.05, Math.abs(abeam)));
  const mouth = (house) => (house ? 0.2 : 0.17);
  let written = 0;
  w.begin();
  alone = true;
  w.simulations.push((dt, air, t) => {
    motion.update(t, air);
    // He must be gone again before the greeting is written.
    const left = (passes ? 1.45 : 1) * duration - 20.5 - (t - time);
    early = t - time > 5 && left > 0;
    last = left < 0.5 && left > 0;
    const age = visit.value.y,
      { front } = steam;
    if (age < 0) shy = null;
    else if (shy === null) {
      // He sits down where the animal can come to a stand before him. One that is
      // past that runs on, and the next one gathers there.
      const wish = 4.4 * front.way * Math.min(1, w.camera.aspect / 1.6),
        place = front.meet(t, wish, caught - age - 0.5, 13);
      shy = place === null ? 0 : place - wish;
      if (place === null) {
        steam.begin(t, front.way, hearth(front.way, 0.05 * front.way), wish - 2.6 * front.way);
        steam.front.meet(t, wish, caught - age - 0.5, 13);
      }
    }
    if (age > caught) front.animal.strike(t, 0.1, 0.05);
    if (age > bolts) front.release();
    // The greeting has the sky to itself, and nobody sets out just before it.
    if (age < 0 && written > 0) steam.clear(t);
    if (age < 0 && written <= 0 && !(opens > t && opens < t + 8) && steam.ready(t, sign))
      steam.begin(t, sign, hearth(sign));
    // When the last lantern has left the picture the next train comes back the other way.
    if (!alone || origin + motion.at(t) < 32.6) return;
    lastEye.copy(shot.eye);
    lastAim.copy(shot.aim);
    lastLens = shot.lens;
    board(t, 30, true);
    passes++;
    seam = t;
  });
  w.updates.push((t) => {
    // Use one continuous axle position for the train, lamps and reflection.
    // A train that has to arrive needs longer to cross.
    const long = passes ? 1.45 * duration : duration;
    const u = clamp((t - time) / long),
      dist = motion.at(t),
      x = sign * (origin + dist);
    engine.root.position.set(x, track, 0);
    engine.drive(dist);
    head.x = x + sign * 2.639;
    cabin.x = x - sign * 0.287;
    const view = w.take.shot;
    const width = Math.min(0.56 / w.camera.aspect, 0.5);
    const title = (w.titleState = pen
      ? pen(t, t - time, long, {
          x: 0.5 - sign * Math.min(0.259, 0.46 - width / 2),
          y: 0.775,
          width,
          height: 0.625 * width * w.camera.aspect,
        })
      : null);
    const present = (written = title?.cover || 0);
    opens = title ? time + title.opensAt : Infinity;
    const follow = style === 3 && !passes ? 1 - smooth(0.23, 0.65, u) : 0;
    const water = style === 4 ? 1 - 0.79 * present : 0;
    w.clarity.value = 0.21 + water * 0.24;
    const glide = smooth(0, 1, u),
      angle = sin(PI * u);
    const eyeX = sign * (mix(-0.28, 5.66, glide) + (style === 1 ? 1.52 : 4.05) * (1 - glide));
    const targetX = sign * mix(-2.86, 4.63, glide);
    const close = style === 1 ? sin(PI * u * 0.94) : 1 - glide;
    const z = style === 2 ? 18.051 - 2.671 * angle : 17.16 - 4.73 * close;
    const y = style === 0 ? 5.684 - 3.181 * glide : style === 1 ? 2.87 + 2.18 * angle : 6.31 - 2.35 * angle;
    // Track from ahead of the engine, or see the arches from the bank.
    // Blend out of the tracking shot before the final carriage clears.
    const depth = mix(mix(z + 0.876 * profile[3] + 1.484 * view[6], 8.19, follow), 16.97, water);
    const focusX = mix(targetX + 0.598 * w.director[0] + 0.877 * view[7], x + sign * 0.527, follow);
    const focusY = mix(3.94 + 0.409 * glide + 0.32 * profile[3] + 0.673 * view[8], 4.62, follow);
    const high = mix(Math.max(1.153, y + 0.881 * profile[5] + 1.548 * view[5]), 5.42, follow);
    // Leave the animals the upper half of the picture.
    const sky = 2 * smooth(1.4, 5, t - opened) * (1 - 0.35 * follow) * (1 - 0.7 * water) * (1 - present);
    eye.set(
      mix(eyeX + profile[1] * 1.187 + 2.19 * view[4], x + sign * (8.16 - 3.1 * angle), follow),
      mix(high, 2.52 + 0.49 * view[5], water),
      depth,
    );
    aim.set(focusX, mix(focusY, 2.65 + 0.34 * view[8], water) + present * 2.24 + sky, 0);
    let lens = (style === 1 ? 37.746 : 39.921) + 4.93 * water;
    // Draw back far enough and the valley turns out to lie under somebody's tree.
    const peek = visit.value.x;
    if (peek > 0) {
      const back = smooth(0, 0.85, peek);
      eye.lerp(away.set(0.12 * eye.x, 9.6, 32.5), back);
      aim.lerp(away.set(0.1 * aim.x, 8.7, 0), back);
      lens = mix(lens, 39, back);
    }
    // The next train finds the camera where the last one left it.
    const carried = 1 - smooth(0, 7, t - seam);
    if (carried > 0) {
      eye.lerp(lastEye, carried);
      aim.lerp(lastAim, carried);
      lens = mix(lens, lastLens, carried);
    }
    shot.eye.copy(eye);
    shot.aim.copy(aim);
    shot.lens = lens;
    w.look([eye.x, eye.y, eye.z], [aim.x, aim.y, aim.z], lens);
    // The words need clear sky: look higher until no star reaches into them.
    if (present > 0) {
      let over = 0;
      for (const star of stars) {
        away.copy(star).multiply(hill.scale).add(hill.position).project(w.camera);
        const aside = Math.abs(0.5 + 0.5 * away.x - title.x) - title.width / 2;
        over = Math.max(
          over,
          (0.5 + 0.5 * away.y - (title.y - 0.54 * title.height)) * (1 - smooth(0.02, 0.1, aside)),
        );
      }
      shot.aim.y += present * over * 2 * eye.distanceTo(aim) * Math.tan((lens * PI) / 360);
      w.look([eye.x, eye.y, eye.z], [aim.x, shot.aim.y, aim.z], lens);
    }
    // The animals run in the open sky behind the hills, within reach of the cat, and
    // count as before the town and the train, so that their legs are seen to go,
    // until he comes.
    w.camera.updateMatrixWorld();
    abeam = chimney(null).project(w.camera).x;
    const { front } = steam,
      tall = (w.camera.position.z + 19) * Math.tan((lens * PI) / 360),
      broad = tall * w.camera.aspect,
      free = Math.min(1, w.camera.aspect / 1.55),
      wide = Math.min(1, w.camera.aspect / 1.6);
    const cat = kitten(t, visit.value.y, front.way, 0.12 * eye.x + (shy || 0), front.course, wide);
    steam.pose(
      t,
      {
        size: 0.32 * tall * free * (1 - 0.54 * peek),
        high: mix(0.57, 0.36, peek) + 0.015 * sin(0.5 * t),
        fore: w.camera.position.z + mix(-1.5, 19, peek),
        broad,
        chimney,
        smoke,
        mouth,
      },
      cat ? 4.2 * cat.duck : 0,
    );
    w.focus = Math.hypot(depth, w.camera.position.x - focusX);
    w.focus = mix(w.focus, 31, peek);
    w.aperture = 0.82 + 1.5 * peek;
    heavens.uniforms.aurora.value =
      0.6 * (1 - 0.7 * peek) * (0.295 + 0.135 * w.layout[6] + 0.145 * site[6]) + 0.106 * w.air.phrase.energy;
  });
  return w;
});
