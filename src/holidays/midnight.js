import { gradual } from '../gradual.js';
import { Vector3 } from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { color } from '../world.js';
import { lake } from '../weather.js';
import { clockHands, countdown } from './calendar.js';
import { lane } from './lane.js';
import { city } from './midnight-city.js';
import { apex, radius, skyClock } from './midnight-dial.js';
import { launches } from './midnight-fire.js';
import { away, homeward, isle, touch } from './midnight-isle.js';
import { flyingWindows, homing, storeys } from './midnight-panes.js';
import { clockTower, floor, houses, layout, never, plan, stand, wait } from './midnight-plan.js';
import { hues, night, shells } from './midnight-shells.js';
import { dial, tower } from './midnight-tower.js';
import { frame, stage, titles } from './stage.js';

const { sin, cos } = Math;
const climb = 2.1, // a house, and the clock tower
  climbLast = 3,
  leaving = 19.4; // seconds the whole island stays away
const settled = homing + 1.4 * storeys + 0.3; // from the call home until all stand
const rows = [
  [3, 1, 4, 0, 5, 2, 6, 8, 7],
  [3, 5, 1, 6, 2, 8, 0, 4, 7],
];

// The windows of the town count down. At midnight the houses themselves are
// the fireworks: one after another they take off and break into their own lit
// windows, the clock tower last. The windows float on the harbor, write the
// new year, and come home; the town is built of them again.
export const midnight = gradual(function* (models, seed, showTitle, edition) {
  const day = edition.phase === 'day';
  const w = yield* stage.steps(models, seed, edition, {
    sky: 0x56689f,
    fill: 0x3a2452,
    light: 0xf3bd86,
    dir: [0.34, 0.5, 0.8],
    fog: 0x0a0b1e,
    fade: [70, 130],
    fields: { swell: 16 },
  });
  w.uniforms.villageRow = w.uniforms.skylineRow;
  w.titleHalo = 0.5;
  const rng = random(seed ^ 14078);
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const blocks = layout(w);
  const course = plan(w, blocks);
  const { flights, act: clocks } = course;
  yield;
  const fire = shells(w);
  night(w);
  yield;
  const town = yield* city(w, blocks);
  yield;
  const rocket = tower(w, town.land);
  const towers = [...town.towers, rocket];
  const burning = launches(w);
  yield;
  const lanterns = flyingWindows(w, blocks, town.panes, edition.year);
  yield;
  const float = yield* isle(w, town.land);
  yield;
  let island = { rise: 0, burn: 0, yaw: 0 };
  const face = skyClock(w);
  lake(w, { level: 0, z: -2, width: 300, depth: 126, waves: 0.8, tint: 0x02040b, gleam: 1.75 });
  w.clarity.value = 0.5;
  w.mirrorScale = 0.5;
  w.bloom = 0.2;
  w.exposure = 1.02;

  const forced = Boolean(MIDWINTER_QA && globalThis.midwinterOmen);
  const inks = blocks.map((o) => [color(o.tint), color(0xffcf8a)]);
  let round = 0,
    act = 'count',
    left = 9,
    ticked = 0, // when the last number came
    zero = never, // midnight
    queue = [],
    next = 0,
    broken = 0, // which towers have burst, as bits
    lastBurst = never,
    broke = never, // when the clock tower bursts
    hours = 0,
    struck = 0,
    met = never, // when the hands meet
    home = never, // when everything is called back
    rested = 0,
    wanted = false,
    rare = forced,
    last = -9,
    volley = 0;
  const say = { words: null, spell: 0, dance: 0.4 };
  const cascade = (at) => w.models.nets.cascade.sample(rng, 0.22, at);
  const v = cascade();

  // One of the last evenings of the old year ends for real.
  const evening = (minute) =>
    !day &&
    w.date.getMonth() === 11 &&
    w.date.getDate() === 31 &&
    w.date.getHours() === 23 &&
    w.date.getMinutes() >= minute;

  function count(t, n) {
    act = 'count';
    left = n;
    ticked = t;
    wanted = false;
    fire.clear();
  }
  function launch(t) {
    act = 'sky';
    zero = t;
    queue = rare ? [] : rows[round % 2].slice();
    next = day && round === 0 ? 0.8 : 0.25;
    broken = hours = 0;
    lastBurst = broke = met = home = never;
    course.clear();
    fire.clear();
  }
  function rest(t) {
    act = 'rest';
    rested = t;
    fire.clear();
    course.clear();
    broke = met = home = never;
    zero = never;
  }

  function leave(k, z) {
    cascade(v);
    const reach = 3.2 + 0.26 * blocks[k].high;
    let x = blocks[k].x * 0.95 + 0.9 * v[1];
    // Leave the greeting its own half of the sky.
    const edge = 1.2 - reach;
    if ((w.caption > 0.05 || (day && round === 0)) && x > edge) x = edge - 0.2 * (x - edge);
    const y = 12.4 + 0.8 * v[2] + (queue.length % 2 ? 0.8 : -0.8);
    flights[k].set(z, z + wait + climb, x, Math.min(y, 17.8 - reach));
  }
  function burst(t, k) {
    const f = flights[k];
    if (k === clockTower) {
      broke = t;
      struck = t + 0.5;
      fire.fire(t, apex, { size: 8.6, style: 2, ink: 7, life: 5.4, power: 0.42, light: 0.5 });
      fire.fire(t, apex, { size: 6.4, style: 0, ink: 7, life: 3.2, power: 0.16, light: 0.5 });
      return;
    }
    lastBurst = t;
    fire.fire(t, [f.z, f.w, 2.2], {
      size: 3.9 + 0.28 * blocks[k].high,
      style: k % 3 === 1 ? 2 : 0,
      ink: inks[k],
      life: k % 3 === 1 ? 3.6 : 2.4,
      power: 0.36,
      light: 0.45,
    });
  }

  function show(t, beat) {
    const z = t - zero;
    if (rare) {
      if (home === never && z > leaving) home = t;
      // Great shells on either side keep the floating town company.
      if (z > 4.6 && t < home + 6 && (t - last > 1.9 || (t - last > 1.3 && beat))) {
        last = t;
        cascade(v);
        // While it goes past us the open sky is on the right.
        const s = (volley++ % 2 || (z < 11 && !calm)) && w.caption < 0.05 ? 1 : -1;
        fire.grand(t, [s * (21 + 4 * v[1]), 19 + 3 * v[2], -17 + 3 * v[4]], 9.5 + 1.5 * v[3], volley * 3 + (volley >> 1) + round);
      }
      return;
    }
    if (queue.length && (z > next + 0.4 || (z > next && beat))) {
      const first = queue.length === houses;
      leave(queue.shift(), z);
      next = z + (first ? 1.9 : calm ? 1.5 : 1.02);
    }
    // Everything is quiet for a moment, and only the clock is left.
    if (!queue.length && flights[clockTower].x === never && home === never && z > next + wait + climb + 0.4)
      flights[clockTower].set(z, z + wait + climbLast, apex[0], apex[1]);
    for (let k = 0; k <= houses; k++)
      if (!(broken & (1 << k)) && z >= flights[k].y) {
        broken |= 1 << k;
        burst(t, k);
      }
    if (t > broke + 0.7 && hours < 12 && t - struck > 0.23) {
      struck = t;
      const a = (TAU * ++hours) / 12;
      fire.fire(t, [apex[0] + radius * sin(a), apex[1] + radius * cos(a), apex[2]], {
        size: hours % 3 ? 1 : 1.35,
        style: 4,
        ink: hours % 3 ? 7 : 2,
        life: 60,
        power: 0.8,
        slot: hours - 1,
        light: 0.9,
      });
      if (hours === 12) met = t + 1.1;
    }
    if (home === never && t > met + 5.4) home = t;
  }

  w.simulations.push((dt, air, t) => {
    const beat = air.accent.fresh;
    const final = countdown(w.date);
    if (t < 0.05 && day) launch(t);
    if (t < 0.05 && evening(58)) rest(t);
    if (act === 'count') {
      const gap = t - ticked;
      if (final !== null) rest(t);
      else if (gap > 1.12 || (gap > 0.78 && beat)) {
        ticked = t;
        if (--left === 0) launch(t);
      }
      Object.assign(say, { words: String(Math.max(left, 1)), spell: act === 'count' ? 1 : 0, dance: 0.3 });
    }
    if (act === 'sky') {
      show(t, beat);
      // The town turns its back on the old year, and there is the new one.
      const year = rare && (calm ? t - zero > 7 : island.yaw > 1.3) && t < home;
      Object.assign(say, { words: year ? String(edition.year) : null, spell: Number(year), dance: 0.6 });
      // The true last minute of the year needs its windows back.
      if (final !== null && home === never) {
        queue = [];
        const busy = flights.reduce((m, f) => Math.max(m, f.y < never ? f.y : 0), 0);
        if (t - zero > busy + 0.1) home = t;
      }
      if (t > home + (rare ? 8.6 : settled)) {
        rest(t);
        round++;
        rare = forced || round % 3 === 2;
      }
    } else if (act === 'rest') {
      const age = t - rested;
      Object.assign(say, { words: null, spell: 0, dance: 1 });
      // The far shore has a party of its own.
      if (final === null && t - last > 1.9 - 0.5 * air.level && beat) {
        last = t;
        cascade(v);
        volley++;
        fire.grand(
          t,
          [(w.caption > 0.05 || volley % 3 === 0 ? -31 : 22) + 6 * v[1], 17.5 + 2.5 * v[2], -44],
          9 + 1.5 * v[3],
          volley * 3 + (volley >> 1) + round,
        );
      }
      if (final === null && !evening(57) && ((wanted && age > (day ? 13 : 8)) || age > 17)) count(t, 10);
    }
    if (final !== null) Object.assign(say, { words: String(final), spell: 1, dance: 0.3 });
    town.set(t, dt, say);
  });

  const write = titles(
    w,
    day
      ? [
          ['To new', 'Beginnings'],
          ['Here we', 'Go!'],
          ['The year', 'is ours'],
          ['Hello', String(edition.year)],
          ['A fresh', 'Start'],
        ]
      : [
          ['Almost', 'Midnight'],
          ['See you in', String(edition.year)],
          ['Make a', 'Wish'],
          ['One last', 'Dance'],
          ['Counting', 'the Stars'],
        ],
    {
      y: 0.775,
      width: 0.345,
      ready: () => {
        wanted = true;
        // On the day itself the wish belongs to the party, not to the count.
        return (
          countdown(w.date) !== null ||
          (day ? act === 'rest' && w.uniforms.clock.value - rested < 3 : act === 'count' && left > 7)
        );
      },
    },
  );
  w.perch = lane(w, { at: 0.16, tall: 0.115 });

  const at = [0, 0, 0],
    ahead = [0, 0, 0],
    shot = [0, 0, 0];
  const toward = (x, y, dist, k) => {
    shot[0] = mix(shot[0], x, k);
    shot[1] = mix(shot[1], y, k);
    shot[2] = mix(shot[2], dist, k);
  };
  w.updates.push((t) => {
    const a = w.movement.pose;
    write(t);
    const z = act === 'sky' ? t - zero : -1,
      back = act === 'sky' && t > home ? t - home : -99;
    const lifted = rare && z > 0;
    clocks.set(z, !rare && broke < never ? t - broke - 1.6 : -99, rare ? -99 : back, 0);
    burning();
    lanterns();
    island = float(lifted ? z : -1, lifted ? back : -99, calm, t);
    const { rise, burn } = island;
    clocks.w = town.land.position.y;

    // The hands race to twelve while the windows count, then tell the time.
    const turns = clockHands(w.date);
    if (act === 'count') {
      const still = Math.max(0, left - smooth(0.05, 0.6, clamp(t - ticked)) + 1);
      turns[1] = (-TAU * still) / 60;
      turns[0] = turns[1] / 12;
      turns[2] = -TAU * still;
    } else if (z >= 0 && back < 0) turns.fill(0);
    rocket.turn(turns);

    for (const torch of fire.torches) torch.w = 0;
    let lamp = 0;
    for (let k = 0; k <= houses; k++) {
      const { group, own, high, glows } = towers[k],
        f = flights[k];
      const gone = z >= f.y,
        standing = floor + (high * (back - homing)) / storeys;
      group.visible = !gone || back > homing;
      own.x = gone && back < settled - 0.2 ? standing : 40;
      own.y = gone ? 0 : smooth(0, 0.9, z - f.x);
      for (const g of glows) g.visible = own.x > 30;
      const flying = z > f.x && !gone;
      const s = course.way(k, flying ? z : -9, at);
      course.way(k, flying ? z + 0.05 : -9, ahead);
      const shake = flying && !calm ? 0.022 * smooth(0, 0.6, z - f.x) * (1 - s) : 0;
      group.position.set(at[0] + shake * sin(71 * t + k), at[1], at[2]);
      group.rotation.z =
        s > 0
          ? clamp(-0.45 * Math.atan2(ahead[0] - at[0], ahead[1] - at[1] + 0.03), -0.32, 0.32) *
            smooth(0.2, 0.6, s)
          : 0;
      if (flying && lamp < 3)
        fire.torches[lamp++].set(
          at[0],
          Math.max(0.6, at[1] - 0.7),
          at[2] + 2,
          1.15 * smooth(0, 0.8, z - f.x),
        );
    }
    if (burn > 0)
      for (const [i, x] of [-7, 0, 7].entries())
        fire.torches[i].set(x * cos(island.yaw), Math.max(0.5, rise - 6.5), 2.5 - x * sin(island.yaw), 0.6 * burn);
    fire.letGo.value = back > 0 && !rare ? back : 0;

    const swept = smooth(met - 1.1, met, t);
    const settle = t > met ? 0.05 * Math.exp(-4 * (t - met)) * sin(19 * (t - met)) : 0;
    face.set(
      act === 'sky' && !rare && back < 4
        ? hours + (hours && hours < 12 ? smooth(0, 0.2, t - struck) - 1 : 0)
        : 0,
      -0.78 * (1 - swept * swept) + settle,
      1.95 * (1 - swept) - settle,
      Math.max(0, back),
    );

    // Close to the first that goes, close to the last, and wide in between.
    const wide = z < 0 ? 0 : smooth(rare ? 0.8 : 2, rare ? 6.5 : 5, z) * (1 - smooth(1.4, 6.2, back));
    shot[0] = 0;
    shot[1] = 5.1;
    shot[2] = 36.5;
    toward(0, rare ? 8.5 : 7.4, rare ? 62 : 45, wide);
    if (!calm && !rare && z > 0) {
      const f = flights[rows[round % 2][0]],
        g = flights[clockTower].x;
      const rising = clamp((z - f.x - wait) / climb);
      toward(
        -2 + 4.5 * w.caption,
        4.9 + 3 * rising * rising,
        26 + 5 * w.caption,
        smooth(0, 1.5, z) * (1 - smooth(2.1, 4.8, z)),
      );
      toward(-6.6, 6.7, 29.5, smooth(g - 1.9, g + 0.4, z) * (1 - smooth(g + 1.5, g + 4.1, z)));
    }
    const sway = calm ? 0.2 : 1;
    const yaw = sway * (0.045 * a[4] + 0.025 * sin(t * 0.133));
    const dist = shot[2] + 0.8 * a[6] * sway;
    frame(
      w,
      [shot[0] + dist * sin(yaw), mix(2.5, 5.6, wide) + 0.4 * a[5] * sway, 1 + dist * cos(yaw)],
      [shot[0] + 0.3 * a[7] * sway, shot[1] + 0.12 * a[8] * sway, 1],
      rare ? mix(27.6, 38, wide) : 27.6,
      0,
      1.619,
    );
    w.focus = dist;
    w.aperture = 0;
    if (lifted && !calm) follow(z, back, t, a);
  });
  // Low beside it while it goes past, under its engines, far back for the whole
  // of it and its mirror image, above the roofs, and by the water when it lands.
  function follow(z, back, t, a) {
    const p = away(Math.min(z, leaving)),
      q = homeward(Math.max(0, back));
    const k = back > 0 ? smooth(0, 1.4, back) : 0;
    const s = p.map((v, i) => mix(v, q[i], k));
    const near = smooth(1, 4, z) * smooth(8.6, 6.5, back);
    // The greeting has the right of the picture.
    const aside = (w.camera.aspect < 1.21 ? 0 : 9) * w.caption * near;
    const jolt = 0.1 * Math.exp(-2.2 * Math.max(0, back - touch)) * smooth(touch - 0.02, touch + 0.1, back);
    frame(
      w,
      [s[0] + aside + 0.35 * near * a[4] + 0.3 * sin(t * 0.31), s[1] + 0.12 * near * a[5], s[2]],
      [s[3] + aside + 0.3 * a[7], s[4] + jolt * sin(31 * t), s[5]],
      s[6],
      0,
      1.619,
    );
    w.still.value = 0.95 * smooth(11, 13, z) * smooth(19, 17, z);
    w.focus = Math.hypot(s[0] - s[3], s[1] - s[4], s[2] - s[5]);
  }
  w.hero = () =>
    act === 'sky' && !rare && hours > 6
      ? { at: apex, radius: radius * 1.05, normal: [0, 0, 1] }
      : {
          at: clockFace(),
          radius: dial.radius,
          normal: [0, 0, 1],
        };
  // The dial that looks at us, wherever the island has carried it.
  function clockFace() {
    const side = cos(island.yaw) < 0 ? -0.95 : 0.95;
    return new Vector3(stand[0], floor + dial.y, stand[2] + side)
      .applyMatrix4(w.uniforms.ground.value)
      .toArray();
  }
  return w;
});
