import { clamp, mix, smooth } from '../../random.js';
import { herd, stand } from './cumulus-flock.js';
import { seeds } from './cumulus-meadow.js';

// What happens on the hill. Sheep let go of the grass and are clouds, the black
// one is the storm, a cloud comes down and grazes, and the dog brings the sky home.
const { sin, cos, PI, min, max, abs, sign, exp, hypot } = Math;
// Across the picture up the hill, and away from us.
const lawn = [
  [0.4, -5.5],
  [1.2, -6.2],
  [1.06, -9.3],
  [-0.4, -7.9],
  [1.62, -8.6],
  [0.74, -8.9],
  [-0.86, -6.4],
  [-0.1, -8.9],
  [-1.3, -5.6],
  [0.8, -7.4],
  [-0.45, -5.6],
  [-0.62, -8.6],
  [0.1, -6.9],
  [1.4, -7.3],
  [-1.05, -7.6],
];
// Across, up, away and how large, all as seen on the picture. A flock that goes
// on to the horizon.
const pasture = [
  [0.98, 0.56, -9, 0.42],
  [-0.05, 0.63, -10, 0.36],
  [-1.12, 0.6, -9, 0.42],
  [0.42, 0.42, -11, 0.29],
  [-0.52, 0.4, -11, 0.31],
  [1.38, 0.27, -12, 0.25],
  [-1.4, 0.4, -12, 0.25],
  [0.02, 0.2, -12.5, 0.2],
  [0.82, 0.12, -13, 0.17],
  [-0.24, 0.24, -12.8, 0.17],
  [0.34, 0.03, -13.4, 0.13],
  [1.3, -0.01, -13.6, 0.12],
  [-0.3, 0.06, -13.4, 0.13],
];
const lying = 0.98;

export function tale(w, { flock, ground, hand, still, omen }) {
  const { rng, uniforms: u, meter, design } = w,
    { beasts, giant } = flock;
  const [hero, black] = beasts;
  const onHill = ([a, z], b) => {
    const x = (-hand * a * (4 - z)) / 4,
      size = lying * b.breed.big;
    return { at: [x, ground(x, z) + stand * size, z], size };
  };
  const inSky = ([x, y, z, wide]) => {
    const d = (4 - z) / 4;
    return { at: [x * hand * d, y * d, z], size: wide * d };
  };
  const spots = lawn.map((s, i) => [
    s[0] + (i ? 0.04 * design[i % 12] : 0),
    s[1] + (i ? 0.12 * w.sample(0)[2] : 0),
  ]);
  const seats = pasture.map((s) =>
    inSky([
      s[0] + 0.05 * w.sample(1)[0],
      s[1] + 0.03 * w.sample(2)[1],
      s[2],
      s[3] * (1 + 0.1 * w.sample(1)[2]),
    ]),
  );
  const free = new Set(spots.map((_, i) => i)),
    // The largest seat is kept for the first one.
    open = new Set(seats.map((_, i) => i).slice(1));
  const take = (set, i) => {
    if (i === undefined || !set.has(i)) i = [...set][Math.floor(rng() * set.size)];
    set.delete(i);
    return i;
  };
  const leave = (b) => {
    if (b.spot >= 0) free.add(b.spot);
    if (b.seat >= 0) open.add(b.seat);
    b.spot = b.seat = -1;
  };
  beasts.forEach((b, i) => {
    b.spot = b.seat = -1;
    b.face = null;
    b.side = rng() < 0.5 ? 0 : PI;
    b.yaw = (b.side || 1e-3) + 0.5 * (rng() - 0.5);
    b.t = 0;
    if (i < 9) {
      b.spot = take(free, i);
      Object.assign(b, { mode: 'graze', k: 0, ...onHill(spots[b.spot], b) });
    } else {
      b.seat = take(open, i === 9 ? 1 : i === 10 ? 4 : undefined);
      Object.assign(b, { mode: 'sky', k: 1, at: [...seats[b.seat].at], size: seats[b.seat].size });
    }
  });
  open.add(0);
  // The first one looks toward the sun and a little at us.
  hero.side = hand > 0 ? 0 : PI;
  hero.yaw = hand > 0 ? -0.42 : PI + 0.42;

  const go = (b, mode, to, long) => {
    Object.assign(b, {
      mode,
      t: 0,
      long,
      from: [...b.at],
      first: b.size,
      was: b.k,
      to: to.at,
      last: to.size,
    });
  };
  const lift = (b) => {
    leave(b);
    b.seat = take(open, b === hero ? 0 : undefined);
    go(b, 'rise', seats[b.seat], still || b === star ? 11 : 7.6);
  };
  const land = (b, spot, long = 7.5) => {
    leave(b);
    b.spot = take(free, spot);
    go(b, 'fall', onHill(spots[b.spot], b), long);
  };

  // Someone always comes to graze in the middle.
  const stroll = () => {
    const spot = [0, 12, 7, 5].find((i) => free.has(i)),
      list = grazing().filter((b) => ![0, 12, 7, 5].includes(b.spot) && b !== star);
    if (spot === undefined || !list.length) return;
    const b = pick(list);
    leave(b);
    b.spot = take(free, spot);
    const to = onHill(spots[spot], b);
    go(b, 'walk', to, 1 + 1.1 * hypot(to.at[0] - b.at[0], to.at[2] - b.at[2]));
    b.side = to.at[0] > b.at[0] ? 0 : PI;
  };

  const dog = { on: false, x: 0, z: -5, speed: 0, way: 0, dir: -hand, bark: 0, sit: 0, goal: 0 };
  let age = 0,
    round = 0,
    steps = [],
    shot = 'close',
    star = hero,
    lead = 9,
    wind = 0,
    flash = 0,
    dark = 9,
    raining = 0,
    wet = 0,
    clock = 0,
    begun = 0,
    giants = 0,
    caught = 0,
    gust = 0,
    seenBy = 0;
  const calm = (list) => list.filter((b) => b !== black);
  const grazing = () => calm(beasts).filter((b) => b.mode === 'graze');
  const flying = () => calm(beasts).filter((b) => b.mode === 'sky');
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const inView = (b) => abs(b.at[0] / (4 - b.at[2])) * 4;
  // A grown one that has room around it on the picture.
  const centered = () =>
    grazing().sort((a, b) => inView(a) - inView(b) + 2 * ((a.size < 0.8) - (b.size < 0.8)))[0];

  const acts = {
    lift: () => [
      [0, 0, () => ((shot = 'close'), (star = round ? centered() : hero), (star.head.goal = 1))],
      [round ? 2.6 : 0.5, round ? 3.4 : 1, () => (star.head.goal = 0)],
      [round ? 3.6 : 1.3, round ? 4.4 : 2, () => lift(star)],
      [round ? 5 : 2.8, round ? 6 : 3.6, () => (shot = 'follow')],
      ...[12.2, 13.2, 14.4, 15.6].map((t, i) => [
        t + (round ? 2 : 0),
        t + (round ? 2.8 : 0.8),
        () => {
          if (!i) shot = 'wide';
          // The hill is never left bare.
          const list = grazing();
          if (list.length > 5) lift(pick(list));
        },
      ]),
      [7, 7.6, stroll],
      [round ? 21 : 19, round ? 21.8 : 19.8, null],
    ],
    storm: () => [
      [
        0,
        0.6,
        () => {
          shot = 'wide';
          leave(black);
          const d = 1.9;
          go(black, 'rise', { at: [-hand * 0.34 * d, 0.39 * d, 4 - 4 * d], size: 1.75 }, 5.6);
        },
      ],
      [2.6, 3.2, () => (shot = 'rain')],
      [3.4, 4, stroll],
      [4.6, 5.4, () => (raining = 1)],
      [
        13.4,
        14.4,
        () => {
          raining = 0;
          black.seat = take(open);
          go(black, 'rise', seats[black.seat], 7);
        },
      ],
      [15.6, 16.4, null],
    ],
    home: () => [
      [
        0,
        0.6,
        () => {
          const list = flying();
          // The one that is easiest to follow.
          list.sort((a, b) => b.size - a.size + 0.6 * (inView(a) - inView(b)));
          star = list[0] ?? hero;
          land(star, 0, 8.2);
          shot = 'land';
        },
      ],
      [11, 11.8, null],
    ],
    dog: () => [
      [
        0,
        0.6,
        () => {
          shot = 'dog';
          Object.assign(dog, { on: true, x: hand * 5.6, dir: -hand, goal: -hand * 1.7, speed: 0, sit: 0 });
          for (const b of flying()) Object.assign(b, { mode: 'run', t: 0, back: [...b.at] });
        },
      ],
      ...[5.2, 5.9, 6.6, 7.3, 8].map((t, i) => [
        t,
        t + 0.7,
        () => {
          dog.bark = 1;
          const list = beasts.filter((b) => b.mode === 'run');
          if (!i) shot = 'wide';
          if (list.length && grazing().length < 9) land(pick(list), undefined, 5.4);
        },
      ]),
      [
        11,
        12,
        () => {
          for (const b of beasts.filter((x) => x.mode === 'run'))
            go(b, 'rise', { at: b.back, size: seats[b.seat].size }, 5);
          dog.goal = -hand * 9;
        },
      ],
      [15.4, 16.2, null],
    ],
  };
  const middle = rng() < 0.5 ? ['storm', 'home'] : ['home', 'storm'];
  let order = ['lift', ...middle, 'dog'],
    act = -1;
  const next = () => {
    act++;
    if (act === order.length) {
      act = 0;
      round++;
      order = ['lift', order[2], order[1], 'dog'];
    }
    // The storm needs its sheep on the ground, or it comes out of the sky.
    age = 0;
    steps = acts[order[act]]();
  };

  // It blows the seeds off the clocks and itself to pieces, and they are sheep.
  const sneeze = () => {
    giant.burst = 0.01;
    gust = 1;
    kite.vx -= 2.4 * hand;
    kite.vy += 1.6;
    u.fluff.value.forEach((f, i) => {
      const a = i * 2.39996,
        r = 0.25 + 1.2 * ((i * 0.618) % 1);
      f.set(r * cos(a), -0.45 + 0.4 * r * sin(a), 0.25 * rng(), 0.4 + 0.6 * rng());
    });
    const list = beasts.filter((b) => ['sky', 'hang', 'rise'].includes(b.mode) && !b.hill);
    list.forEach((b, i) => {
      const x = (2 * (i + 0.5)) / list.length - 1,
        d = 2.5 + 0.7 * ((i * 0.618) % 1);
      b.at = [1.25 * x * d, (0.5 + 0.28 * ((i * 0.755) % 1)) * d, 4 - 4 * d];
      Object.assign(b, { k: 0.12, size: lying * b.breed.big, side: x > 0 ? 0 : PI, stretch: 0 });
      land(
        b,
        [0, 12, 7, 5].find((k) => free.has(k)),
        6 + 2.2 * ((i * 0.618) % 1),
      );
    });
  };

  const ease = (a, b, x) => smooth(a, b, x);
  const move = (b, dt) => {
    b.t += dt;
    b.stretch *= exp(-dt * 5);
    b.steps += dt * (3 + 5 * b.run);
    const sway = still ? 0.4 : 1;
    const { head } = b;
    head.wait -= dt;
    if (head.wait < 0 && b.mode === 'graze' && !(b === star && order[act] === 'lift' && age < 3)) {
      head.goal = head.goal > 0.5 && rng() < 0.4 ? 0 : 1;
      head.wait = 2.4 + 4 * rng();
      head.look = 0.9 * (rng() - 0.35) * (b.side ? 1 : -1);
    }
    if (b.mode === 'graze') {
      b.run *= exp(-dt * 5);
      b.k = 0;
      b.hill = 1;
    } else if (b.mode === 'rise') {
      const a = min(1, b.t / b.long);
      const across = ease(0.2, 1, a),
        up = ease(b.was > 0.5 ? 0 : 0.05, 1, a);
      b.at[0] = mix(b.from[0], b.to[0], across) + 0.12 * sin(2.2 * b.t + b.phase) * sin(PI * a);
      b.at[1] = mix(b.from[1], b.to[1], up) - (b.was < 0.5 ? 0.09 * sin(PI * smooth(0, 0.09, a)) : 0);
      b.at[2] = mix(b.from[2], b.to[2], across);
      // The one we follow takes its time, so that every step can be seen.
      b.k = mix(
        b.was,
        1,
        b.long > 9 ? 0.44 * clamp((a - 0.12) / 0.56) + 0.56 * smooth(0.66, 1, a) : ease(0.16, 0.84, a),
      );
      b.size = mix(b.first, b.last, ease(0.12, 1, a));
      b.hill = a < 0.42 && b.was < 0.5 ? 1 : 0;
      head.goal = 0;
      head.look = 0.55 * (b.side ? 1 : -1);
      b.run += ((a < 0.6 ? 0.7 : 0) - b.run) * dt * 3;
      if (a >= 1) Object.assign(b, { mode: b.seat >= 0 ? 'sky' : 'hang', base: [...b.at], t: 0 });
    } else if (b.mode === 'walk') {
      const a = min(1, b.t / b.long);
      b.at[0] = mix(b.from[0], b.to[0], a);
      b.at[2] = mix(b.from[2], b.to[2], a);
      b.at[1] = ground(b.at[0], b.at[2]) + stand * b.size + 0.012 * abs(sin(b.steps));
      b.run += ((a < 0.94 ? 0.55 : 0) - b.run) * min(1, dt * 5);
      b.hill = 1;
      head.goal = 0.12;
      head.look = 0.3 * (b.side ? 1 : -1);
      if (a >= 1) Object.assign(b, { mode: 'graze', t: 0 });
    } else if (b.mode === 'fall') {
      const a = min(1, b.t / b.long);
      const across = ease(0, 0.8, a),
        down = ease(0.02, 1, a) ** 1.15;
      b.at[0] = mix(b.from[0], b.to[0], across) + 0.1 * sin(2 * b.t) * sin(PI * a);
      b.at[1] = mix(b.from[1], b.to[1], down) + 0.45 * sin(PI * a) * (1 - a);
      b.at[2] = mix(b.from[2], b.to[2], across);
      b.k = mix(b.was, 0, ease(0.22, 0.74, a));
      b.size = mix(b.first, b.last, ease(0.05, 0.82, a));
      b.hill = a > 0.5 ? 1 : 0;
      b.run += ((a > 0.3 && a < 0.92 ? 0.8 : 0) - b.run) * dt * 4;
      head.goal = a < 0.9 ? 0.35 : 0;
      if (a >= 1) {
        Object.assign(b, { mode: 'graze', t: 0, stretch: 0.16 });
        head.goal = 0;
        head.wait = 1.1;
        head.look = 0.8 * (b.side ? 1 : -1);
      }
    } else if (b.mode === 'run') {
      // They gallop ahead of the dog, on cloud legs.
      const d = (4 - b.at[2]) / 4,
        lane = (b.i * 0.618) % 1,
        dogAt = (dog.x / (4 - dog.z)) * 4;
      const gx = dog.dir * min(dog.dir * dogAt + 0.3 + 0.95 * lane, 1.2 - 0.85 * ((b.i * 0.382) % 1)) * d,
        gy = (0.1 + 0.5 * ((b.i * 0.755) % 1)) * d;
      const pull = min(1, dt * 1.5) * smooth(0, 1.5, b.t),
        before = b.at[0];
      b.at[0] += (gx - b.at[0]) * pull;
      b.at[1] += (gy + 0.13 * d * abs(sin(b.steps)) - b.at[1]) * min(1, dt * 3) * smooth(0, 1.5, b.t);
      b.k += (0.2 - b.k) * dt * 2;
      b.run += (clamp(abs(b.at[0] - before) / dt / 1.6, 0.25, 1) - b.run) * dt * 4;
      b.side = (b.at[0] > before ? 0 : PI) || 0;
      b.hill = 0;
      head.goal = 0;
      head.look = 0.3 * (b.side ? 1 : -1);
    } else {
      const { base = (b.base = [...b.at]) } = b,
        s = 1 - exp(-0.5 * b.t);
      b.k += (1 - b.k) * dt;
      b.hill = 0;
      b.run *= exp(-dt * 3);
      b.at[0] = base[0] + 0.14 * s * sway * sin(0.21 * b.t + b.phase) - 0.14 * s * sway * sin(b.phase);
      b.at[1] = base[1] + 0.07 * s * sway * sin(0.37 * b.t);
    }
    const goal = (b.side || 1e-3) + (b.side ? 0.32 : -0.32) * (b.i % 3 ? 1 : 1.6);
    if (b.mode !== 'graze' || b !== hero) b.yaw += (goal - b.yaw) * min(1, dt * 2.5);
    head.low += (head.goal - head.low) * min(1, dt * 2.6);
    head.turn += ((head.goal > 0.5 ? 0 : head.look) - head.turn) * min(1, dt * 2.4);
  };

  const kite = { x: 1.3 * -hand, y: 0.42, vx: 0, vy: 0, lean: 0 },
    taps = [0, 0];
  let beats = 0;
  const seen = ([x, y, z]) => [(4 * x) / (4 - z), (4 * y) / (4 - z)];
  const camera = { x: 0, y: 0, f: 1, set: false };

  w.simulations.push((dt, air) => {
    clock += dt;
    lead += dt;
    dark += dt;
    flash *= exp(-dt * 5.5);
    u.thump.value.z += dt;
    const punch = meter.response.punch[0];
    if (air.justBeat) {
      beats++;
      if (lead > 0.8) {
        const at = pick(beasts).at;
        u.thump.value.set(at[0], at[1], 0, 0.5 + 0.6 * punch);
        lead = 0;
      }
      taps[beats % 2] = 1;
      if (raining && dark > 1.1) {
        flash = 0.8 + 0.5 * punch;
        dark = 0;
      }
      const f = u.fluff.value[beats % seeds];
      if (f.z < 0 || f.z > 11)
        f.set((rng() < 0.5 ? -1 : 1) * (0.5 + 1.1 * rng()), -0.7 + 0.24 * rng(), 0, rng());
    }
    for (const f of u.fluff.value) if (f.z >= 0) f.z += dt;

    const rare = omen.value.x;
    if (act < 0) next();
    if (rare <= 0) {
      age += dt;
      while (steps.length && age > steps[0][0] && (air.justBeat || age > steps[0][1])) {
        // A step that had to wait makes the later ones wait as long.
        const [begin, , what] = steps.shift(),
          late = age - begin;
        for (const s of steps) {
          s[0] += late;
          s[1] += late;
        }
        if (what) what();
        else next();
      }
    }
    for (const b of beasts) move(b, dt);

    // Rain.
    const pour = raining && rare <= 0 ? 1 : 0;
    u.storm.value.w += (pour - u.storm.value.w) * dt * 1.8;
    u.storm.value.x = black.at[0];
    u.storm.value.y = black.at[1];
    u.storm.value.z = black.at[2];
    wet += (pour ? 0.13 : -0.012) * dt;
    u.wet.value = wet = clamp(wet);

    // The dog runs, stops and barks at the sky.
    if (dog.on) {
      const rest = dog.goal - dog.x,
        want = sign(rest) * min(2.9, 2.2 * abs(rest));
      dog.speed += (want - dog.speed) * dt * 4;
      dog.x += dog.speed * dt;
      dog.way += dog.speed * dt;
      if (abs(dog.speed) > 0.4) dog.dir = sign(dog.speed);
      dog.sit += ((abs(dog.speed) < 0.5 ? 1 : 0) - dog.sit) * dt * 4;
      dog.bark *= exp(-dt * 6);
      if (abs(dog.x) > 8.5) dog.on = false;
    }

    // All of them are one.
    if (omen.value.z > giants) {
      giants = omen.value.z;
      begun = clock;
      raining = 0;
      dog.goal = -hand * 9;
      Object.assign(giant, { at: [hand * 0.95, 0.4, -11.2], size: 4.9, burst: 0, near: 0, back: 0 });
      Object.assign(giant, {
        yaw: hand > 0 ? PI + 0.4 : -0.4,
        turn: 0.5 * hand,
        reach: [-hand * 0.3, 0.74, -4.7],
      });
      // Whoever is on the way down turns back.
      for (const b of beasts) if (b.mode === 'fall' && !b.hill) lift(b);
      for (const b of beasts) if (b.mode === 'run') Object.assign(b, { mode: 'sky', t: 0, base: [...b.at] });
      giant.gather();
      shot = 'giant';
    }
    giant.show = rare;
    for (const b of beasts) b.grounded = b.hill > 0 && b.mode !== 'fall';
    if (rare > 0) {
      const t = clock - begun,
        turn = hand > 0 ? 1 : -1;
      // It bends down over the hill and takes the kite. Then it sees who holds the
      // string, comes and smells at our shoes. The grass tickles its nose.
      const low = smooth(8, 9.8, t) * (1 - smooth(11.6, 13.4, t)),
        look = smooth(13, 14.6, t),
        near = smooth(14, 16.6, t),
        draw = smooth(18.6, 20.5, t) * (1 - smooth(20.75, 20.95, t));
      giant.low += (low - giant.low) * dt * 3;
      giant.turn +=
        (turn * mix(mix(0.5, 0.36, low), 1.1 + 0.07 * sin(1.3 * t), look) - giant.turn) * dt * 2.4;
      giant.near = near;
      giant.back += (draw - 0.6 * smooth(20.75, 20.95, t) - giant.back) * min(1, dt * (t > 20.7 ? 14 : 5));
      giant.chew += ((air.justBeat ? 1 : 0) * (t > 10 ? 8 : 0) - 4 * giant.chew) * dt;
      giant.perk += ((air.justBeat ? 7 : 0) + 2.4 * look - 4 * giant.perk) * dt;
      giant.made = giant.burst ? 1 - smooth(0, 0.12, giant.burst) : smooth(0.78, 1, rare);
      seenBy = near;
      caught += ((t > 10 && t < 14 ? 1 : 0) - caught) * dt * 3;
      if (t > 21 && !giant.burst) sneeze();
      if (giant.burst) giant.burst = min(1, giant.burst + dt / 2.6);
    } else {
      caught *= exp(-dt * 2);
      giant.made = seenBy = 0;
      if (shot === 'giant') {
        shot = 'wide';
        // The day starts again.
        act = order.length - 1;
        next();
        age = -4.5;
      }
    }
    gust *= exp(-dt * 1.5);
    u.gust.value = still ? 0.3 * gust : gust;
    flock.fill(clock);

    // The kite pulls at its string and dances on the beats.
    const breeze = 0.12 * sin(0.7 * clock) + 0.07 * sin(1.9 * clock + 1);
    kite.vx += ((-hand * 1.38 + breeze - kite.x) * 5 - 1.6 * kite.vx) * dt;
    kite.vy += ((0.5 + 0.1 * sin(1.1 * clock) - kite.y) * 5 - 1.6 * kite.vy) * dt;
    if (air.justBeat) {
      kite.vx += (rng() - 0.5) * 0.5;
      kite.vy += 0.14 + 0.2 * punch;
    }
    kite.x += kite.vx * dt;
    kite.y += kite.vy * dt;
    kite.lean += (-1.1 * kite.vx + hand * 0.25 - kite.lean) * dt * 5;
    const [mx, my] = seen(giant.crown(0.245, -0.135, 0));
    u.kite.value.set(
      mix(kite.x, mx, caught),
      mix(kite.y, my - 0.03, caught),
      kite.lean + 1.2 * hand * caught,
      0.085,
    );

    // Our toes tap, and curl up in the rain and under that look.
    for (let i = 0; i < 2; i++) taps[i] *= exp(-dt * 5);
    u.toes.value.x = still ? 0 : taps[0];
    u.toes.value.y = still ? 0 : taps[1];
    u.toes.value.z += (max(u.storm.value.w, 0.8 * seenBy) - u.toes.value.z) * dt * 2.5;
    u.toes.value.w = 0.42 * -hand;

    // Where we look.
    let x = 0,
      y = 0,
      f = 1;
    if (!still) {
      const [sx, sy] = seen(star.at);
      if (shot === 'close') [x, y, f] = [sx + 0.12 * hand, sy + 0.23, 0.38];
      else if (shot === 'follow')
        [x, y, f] = [sx, sy + 0.02, mix(0.38, 0.52, smooth(5, 11, star.t + (star.mode === 'sky' ? 11 : 0)))];
      else if (shot === 'land')
        [x, y, f] = [
          sx,
          sy + mix(0.05, 0.23, smooth(4, 8, star.t + (star.mode === 'graze' ? 9 : 0))),
          mix(0.62, 0.36, smooth(3, 9, star.t + (star.mode === 'graze' ? 9 : 0))),
        ];
      else if (shot === 'dog') [x, y, f] = [(0.6 * 4 * dog.x) / (4 - dog.z), 0.12, 0.78];
      else if (shot === 'rain') [x, y, f] = [-hand * 0.12, -0.04, 0.96];
      else if (shot === 'giant') {
        // From our own toes up and up to its face.
        const t = clock - begun,
          up = smooth(1.6, 7, t) * (1 - 0.7 * smooth(8.2, 10, t)) + 0.7 * smooth(11.6, 13.4, t),
          back = smooth(20.8, 22, t);
        [x, y, f] = [
          -hand * 0.16 * (1 - up),
          mix(mix(-0.3, 0.25, up), 0.02, back),
          mix(0.74, 1, smooth(1.6, 6.5, t)),
        ];
      }
    }
    const room = max(0, 1 - f);
    x = clamp(x, -1.78 * room - 0.08, 1.78 * room + 0.08);
    y = clamp(y, -room - 0.02, 0.7);
    const k = camera.set ? 1 - exp(-dt * (shot === 'follow' || shot === 'land' ? 2.6 : 1.25)) : 1;
    camera.set = true;
    camera.vx = mix(camera.vx ?? x, x, k);
    camera.vy = mix(camera.vy ?? y, y, k);
    camera.vf = mix(camera.vf ?? f, f, k);
    const soft = 1 - exp(-dt * 3);
    camera.lx = camera.x;
    camera.ly = camera.y;
    camera.lf = camera.f;
    camera.x = clock < 0.2 ? x : mix(camera.x, camera.vx, soft);
    camera.y = clock < 0.2 ? y : mix(camera.y, camera.vy, soft);
    camera.f = clock < 0.2 ? f : mix(camera.f, camera.vf, soft);
    wind += dt;
  });
  flock.fill(0);
  return {
    dog,
    camera,
    view(fraction) {
      const { x, y, f, lx = x, ly = y, lf = f } = camera,
        s = still ? 0 : 1;
      const at = [mix(lx, x, fraction), mix(ly, y, fraction)],
        eye = [0.16 * s * sin(0.13 * wind), 0.03 * s * cos(0.17 * wind), 4];
      return { eye, aim: [at[0], at[1], 0], half: mix(lf, f, fraction) };
    },
    get flash() {
      return [...black.at, flash];
    },
  };
}
