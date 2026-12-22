import { mix, shuffled, smooth } from '../../random.js';
import { herd } from './cumulus-herd.js';
import { seeds } from './cumulus-meadow.js';

// A fold is drawn through its points, four short lines from one to the next.
const curves = new Map();
function curve(line) {
  if (curves.has(line)) return curves.get(line);
  const at = (i) => line[Math.max(0, Math.min(line.length - 1, i))];
  const row = [];
  for (let i = 0; i < line.length - 1; i++)
    for (let k = 0; k < 4; k++) {
      const t = k / 4;
      row.push(
        [0, 1].map((j) => {
          const [a, b, c, d] = [at(i - 1)[j], at(i)[j], at(i + 1)[j], at(i + 2)[j]];
          return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
        }),
      );
    }
  row.push(line[line.length - 1]);
  curves.set(line, row);
  return row;
}

// What the clouds do. One large cloud is an animal most of the time, does
// something, and is a cloud again. A guest comes out of what it did. Every step
// has a time after which it waits for a beat, and a time when it goes anyway.
export function tale(w, { sky, figure, pile, omen, hand, still }) {
  const { rng, design, uniforms: u, meter } = w;
  const [hero, guest, ...idle] = sky.clouds;
  const home = [0.24, 0.86];
  let clock = 0,
    age = 0,
    act = -1,
    steps = [],
    beat = 0,
    lead = 0,
    last = -9,
    lift = home[0],
    count = 0;

  // Idle clouds: three seats around the edge that drift and come back.
  idle.forEach((cloud, i) => {
    cloud.start(pile(cloud, 1.1));
    Object.assign(cloud.seat, {
      x: [-1.28, 1.24, 0.62 * hand][i] + 0.12 * design[i],
      y: [-0.2, -0.26, -0.4][i] + 0.04 * design[i + 4],
      z: -0.2 - 0.1 * i,
      scale: [0.36, 0.4, 0.27][i] * (1 + 0.1 * design[i + 7]),
      dir: rng() < 0.5 ? -1 : 1,
    });
    cloud.home = [cloud.seat.x, cloud.seat.y];
  });
  hero.start(pile(hero));
  Object.assign(hero.seat, { x: -0.1 * hand, y: home[0], scale: home[1], dir: design[1] > 0 ? 1 : -1 });
  guest.start(pile(guest, 1.2));
  Object.assign(guest.seat, { x: 1.24 * hand, y: 0.68, z: 0.12, scale: 0.24 });

  // Where a rabbit can sit: on the idle clouds and on the back of the hero.
  const perch = (k) => {
    if (k === 0) {
      const [x, y] = hero.at(...(hero.shape.back ?? [0, 0.3]));
      return { x, y: y + 0.1 };
    }
    const { seat } = idle[k - 1];
    return { x: seat.x, y: seat.y + 0.72 * seat.scale };
  };
  const hop = { on: false, at: 0, to: 0, from: null, t: 9, wait: 0, left: 0 };
  const visit = (x, y, size, hops) => {
    Object.assign(hop, {
      on: true,
      from: { x, y },
      t: 0,
      to: 1 + Math.floor(3 * rng()),
      wait: 0,
      left: hops,
    });
    guest.size = size;
  };

  const turnInto = (name, seconds) => hero.become(name ? figure(name, hero) : pile(hero), seconds);
  const burst = (n, x, y, dx, dy, wide, size, warm = 0) => {
    for (let i = 0; i < n; i++) {
      const a = (rng() - 0.5) * wide,
        v = 0.55 + 0.6 * rng();
      sky.puff(
        x,
        y,
        (dx * Math.cos(a) - dy * Math.sin(a)) * v,
        (dx * Math.sin(a) + dy * Math.cos(a)) * v,
        size * (0.6 + 0.7 * rng()),
        warm,
      );
    }
  };
  // The blow of a whale: up, and over to both sides.
  let fountain = null;
  const blow = (dt) => {
    fountain.left -= dt;
    const { cloud, size, left } = fountain;
    const [x, y] = cloud.at(fountain.x, fountain.y);
    for (const side of [-1, 1]) {
      const v = cloud.seat.scale * (0.75 + 0.35 * rng());
      sky.puff(
        x,
        y,
        side * v * (0.5 + 0.3 * rng()),
        2.1 * v,
        size * (0.6 + rng()),
        0,
        1.9 * cloud.seat.scale,
      );
    }
    if (left <= 0) fountain = null;
  };
  // [earliest, latest, what]. The first ones of an act are never late.
  const acts = {
    whale: () => [
      [0, 0, () => turnInto('whale', 3.4)],
      [
        5.6,
        7.6,
        () => {
          const [x, y] = hero.at(...hero.shape.blow);
          guest.seat.x = x;
          guest.seat.y = y;
          guest.show = 0;
          guest.become(pile(guest, 1.3), 0.1);
          fountain = { left: 1.7, x: 0.42, y: 0.4, cloud: hero, size: 0.045 };
        },
      ],
      [
        6.6,
        8.6,
        () => {
          guest.show = 1;
          guest.seat.scale = 0.22;
          guest.size = 0.27;
          guest.rise = 1.6;
        },
      ],
      [8.8, 10, () => guest.become(figure('rabbit', guest), 1.7)],
      [11, 13, () => visit(guest.seat.x, guest.seat.y, 0.34, 5)],
      [17.5, 19.5, () => turnInto(null, 2.6)],
      [20.4, 21, null],
    ],
    elephant: () => [
      [0, 0, () => turnInto('elephant', 3.4)],
      [6, 8, () => (hero.lift = 1)],
      ...[6.9, 7.7, 8.5, 9.3].map((t, i) => [
        t,
        t + 1.4,
        () => {
          const [x, y] = hero.at(...hero.shape.blow);
          burst(9, x, y, 0.55 * hero.seat.dir, 0.8, 0.7, 0.042 + 0.006 * i);
        },
      ]),
      [11.4, 12.8, () => (hero.lift = 0)],
      [15.5, 17.5, () => turnInto(null, 2.6)],
      [18.4, 19, null],
    ],
    cat: () => [
      [0, 0, () => turnInto('cat', 3.2)],
      // It snores small clouds.
      ...[4.4, 5.5, 6.6].map((t) => [
        t,
        t + 0.9,
        () => {
          const [x, y] = hero.at(0.86, -0.2);
          burst(3, x, y, 0.2 * hero.seat.dir, 0.36, 0.3, 0.032);
        },
      ]),
      [8, 10, () => turnInto('stretch', 1.9)],
      [12.6, 14, () => turnInto('cat', 1.7)],
      [18, 20, () => turnInto(null, 2.6)],
      [20.8, 21.4, null],
    ],
    dragon: () => [
      [0, 0, () => turnInto('dragon', 3.4)],
      ...[6.4, 9.4].flatMap((t) => [
        [t, t + 1.6, () => (hero.lift = 1)],
        ...[0.35, 0.6, 0.85, 1.1, 1.35].map((d) => [
          t + d,
          t + 1.6 + d,
          () => {
            const [x, y] = hero.at(...hero.shape.blow);
            burst(7, x, y, 1.15 * hero.seat.dir, -0.12, 0.4, 0.052, 1);
          },
        ]),
        [t + 2, t + 3.6, () => (hero.lift = 0)],
      ]),
      [15.5, 17.5, () => turnInto(null, 2.6)],
      [18.4, 19, null],
    ],
    ship: () => [
      [0, 0, () => turnInto('ship', 3.4)],
      [
        4.6,
        5.6,
        () => {
          hop.on = false;
          guest.become(figure('whale', guest), 1.8);
          guest.swim = 0;
          guest.size = 0.44;
        },
      ],
      [
        9.4,
        11,
        () => {
          fountain = { left: 1.6, x: 0.42, y: 0.4, cloud: guest, size: 0.028 };
        },
      ],
      [
        17,
        19,
        () => {
          turnInto(null, 2.6);
          guest.become(pile(guest, 1.2), 2.2);
          guest.swim = -1;
          guest.size = 0.24;
        },
      ],
      [20, 20.6, null],
    ],
  };
  // The first is always one that reads at a glance.
  const opening = ['whale', 'elephant', 'cat'][
    Math.floor(2.999 * Math.abs(Math.sin(5 * design[0] + 3 * design[8] + rng())))
  ];
  const order = [
    opening,
    ...shuffled(
      Object.keys(acts).filter((k) => k !== opening),
      rng,
    ),
  ];
  guest.swim = -1;
  guest.size = 0.24;

  const next = () => {
    act = (act + 1) % order.length;
    age = 0;
    count = 0;
    steps = acts[order[act]]();
    hero.lift = 0;
  };

  let giants = 0;
  const giant = { x: 0, y: 0.2, z: 0, scale: 1.12, dir: 1, turn: 0 };
  const kite = { x: 1.3 * -hand, y: 0.42, vx: 0, vy: 0, lean: 0 };
  const taps = [0, 0];
  let launched = 0;

  w.simulations.push((dt, air) => {
    clock += dt;
    lead += dt;
    beat *= Math.exp(-dt * 4.2);
    u.thump.value.z += dt;
    const punch = meter.response.punch[0];
    if (air.justBeat) {
      beat = Math.min(1, 0.55 + punch * 0.6);
      if (lead > 0.9) {
        // A swelling runs through the clouds from the middle of the largest.
        u.thump.value.set(hero.seat.x - 0.5 * hero.seat.dir, hero.seat.y - 0.3, 0, 0.5 + 0.6 * punch);
        lead = 0;
      }
      count++;
      taps[launched % 2] = 1;
      launched++;
      const f = u.fluff.value[launched % seeds];
      if (f.z < 0 || f.z > 11)
        f.set((rng() < 0.5 ? -1 : 1) * (0.5 + 1.1 * rng()), -0.7 + 0.24 * rng(), 0, rng());
    }
    for (const f of u.fluff.value) if (f.z >= 0) f.z += dt;
    for (let i = 0; i < 2; i++) taps[i] *= Math.exp(-dt * 5);
    u.toes.value.set(still ? 0 : taps[0], still ? 0 : taps[1], meter.response.mass[1], 0.42 * -hand);

    const rare = omen.value.x;
    if (act < 0 && clock > 0.7) next();
    if (rare <= 0 && act >= 0) {
      age += dt;
      while (steps.length && age > steps[0][0] && (air.justBeat || age > steps[0][1])) {
        // A step that had to wait makes the later ones wait as long.
        const [begin, , what] = steps.shift();
        const late = age - begin;
        for (const s of steps) {
          s[0] += late;
          s[1] += late;
        }
        if (!what) next();
        else what();
      }
    }
    // The hero drifts with the wind, always about the middle.
    const s = hero.seat;
    s.x += (0.13 * Math.sin(0.09 * clock + design[2]) - 0.08 * hand - s.x) * dt * 0.4;
    const [high, size] = hero.shape.seat ?? home;
    lift += (high - lift) * dt * 1.2;
    s.scale += (size - s.scale) * dt * 1.2;
    s.y = lift + 0.018 * Math.sin(0.5 * clock);
    s.turn = still
      ? 0
      : hero.shape === herd.ship
        ? 0.055 * Math.sin(1.1 * clock)
        : 0.025 * Math.sin(0.4 * clock);
    hero.act += ((hero.lift ?? 0) - hero.act) * dt * 3.2;
    idle.forEach((cloud, i) => {
      cloud.seat.x = cloud.home[0] + 0.09 * Math.sin(0.05 * clock + 2 * i);
      // They make room for the whale under the ship.
      const deep = cloud.home[1] - (guest.swim >= 0 ? 0.3 : 0);
      cloud.seat.y += (deep - cloud.seat.y) * dt * 0.7;
      cloud.seat.squash += (-cloud.seat.squash * 60 - (cloud.push ?? 0) * 9) * dt * 0.12;
      cloud.seat.squash = Math.max(-0.2, cloud.seat.squash);
    });
    company(dt, air);
    if (fountain) blow(dt);

    // The set piece.
    if (omen.value.z > giants) {
      giants = omen.value.z;
      giant.dir = giants % 2 ? hero.seat.dir : -hero.seat.dir;
      giant.x = -1.0 * giant.dir;
      sky.gather(herd.whale, w.models.nets[herd.whale.figure], giant);
      last = clock;
    }
    if (sky.giant) {
      const t = Math.max(0, clock - last);
      sky.giant.q = rare;
      giant.x = giant.dir * (-0.95 + 0.115 * t);
      giant.y = 0.2 + 0.05 * Math.sin(0.5 * t);
      giant.turn = giant.dir * 0.05 * Math.sin(0.5 * t + 1);
      if (omen.value.y < 0) {
        sky.giant = null;
        steps = [];
        turnInto(null, 2);
        guest.become(pile(guest), 2);
        hop.on = false;
        age = 0;
        steps = [[2.2, 3, null]];
      }
    }
    sky.step(dt, still ? 0.4 * clock : clock, beat);

    // The kite pulls at its string and dances on the beats.
    const gust = 0.12 * Math.sin(0.7 * clock) + 0.07 * Math.sin(1.9 * clock + 1);
    kite.vx += ((-hand * 1.34 + gust - kite.x) * 5 - 1.6 * kite.vx) * dt;
    kite.vy += ((0.5 + 0.1 * Math.sin(1.1 * clock) - kite.y) * 5 - 1.6 * kite.vy) * dt;
    if (air.justBeat) {
      kite.vx += (rng() - 0.5) * 0.5;
      kite.vy += 0.14 + 0.2 * punch;
    }
    kite.x += kite.vx * dt;
    kite.y += kite.vy * dt;
    kite.lean += (-1.1 * kite.vx + hand * 0.25 - kite.lean) * dt * 5;
    u.kite.value.set(kite.x, kite.y, kite.lean, 0.085);
  });

  // The guest: a puff that rises, a rabbit that hops, a whale under the ship.
  function company(dt, air) {
    const { seat } = guest;
    seat.scale += (guest.size - seat.scale) * dt * 0.8;
    if (guest.rise > 0) {
      guest.rise -= dt;
      seat.y += (0.74 - seat.y) * dt * 1.8;
      seat.x += dt * 0.08 * hero.seat.dir;
    }
    if (hop.on) {
      hop.t += dt;
      const flight = 0.95;
      const goal = perch(hop.to);
      if (hop.t < flight) {
        const k = hop.t / flight,
          high = 0.22 + 0.25 * Math.abs(goal.x - hop.from.x);
        seat.x = mix(hop.from.x, goal.x, k);
        seat.y = mix(hop.from.y, goal.y, k) + 4 * high * k * (1 - k);
        seat.dir = goal.x >= hop.from.x ? 1 : -1;
        seat.turn = seat.dir * mix(0.55, -0.5, k);
        seat.squash = 0;
      } else {
        if (hop.wait === 0) {
          // It lands: the cloud under it gives, the rabbit is a rabbit again.
          guest.become(figure('rabbit', guest), 0.4);
          seat.squash = 0.34;
          if (hop.to > 0) idle[hop.to - 1].seat.squash = 0.3;
        }
        hop.wait += dt;
        seat.x = goal.x;
        seat.y = goal.y;
        seat.turn *= Math.exp(-dt * 9);
        seat.squash *= Math.exp(-dt * 5);
        if (hop.wait > 1.5 && (air.justBeat || hop.wait > 2.6)) {
          if (hop.left-- <= 0) {
            hop.on = false;
            guest.become(pile(guest, 1.2), 2);
            guest.size = 0.24;
          } else {
            const to = [0, 1, 2, 3].filter((k) => k !== hop.to);
            Object.assign(hop, {
              from: { x: seat.x, y: seat.y },
              t: 0,
              wait: 0,
              to: to[Math.floor(3 * rng())],
            });
            guest.become(figure('leap', guest), 0.32);
          }
        }
      }
    } else if (guest.swim >= 0) {
      // Under the ship from behind, then up, and the ship rides on its back.
      guest.swim += dt;
      const t = guest.swim,
        d = hero.seat.dir;
      const gx = hero.seat.x + d * mix(1.35, 0.5, smooth(1, 9, t)),
        gy = mix(-0.55, -0.3, smooth(0.5, 5, t)) + 0.04 * Math.sin(1.1 * t);
      seat.x += (gx - seat.x) * dt * 1.6;
      seat.y += (gy - seat.y) * dt * 1.6;
      seat.dir = -d;
      seat.turn = 0.08 * Math.sin(1.1 * t);
    } else {
      seat.turn *= Math.exp(-dt * 2);
      if (!(guest.rise > 0) && guest.shape !== herd.rabbit) {
        seat.x += (1.28 * hand - seat.x) * dt * 0.12;
        seat.y += (0.7 - seat.y) * dt * 0.12;
      }
    }
  }

  // Eyes and folds follow their figures.
  const shut = [0, 0];
  return {
    show(t) {
      let e = 0,
        f = 0;
      const { eyes, folds, foldInk } = u;
      const list = sky.giant?.q > 0.55 ? [sky.giant] : [hero, guest];
      // A face fades out with the old figure and in with the new one.
      const faces = list.flatMap((cloud) => [
        [cloud, cloud.to, cloud.parts, smooth(0.62, 0.95, cloud.q)],
        [cloud, cloud.from, cloud.old, cloud.old ? smooth(0.3, 0.05, cloud.q) : 0],
      ]);
      for (const [cloud, figure, joints, clear] of faces) {
        const sure = clear * cloud.show;
        if (sure <= 0) continue;
        const { shape } = figure,
          { seat } = cloud;
        const wink = Math.abs(((0.23 * t + shut[0] + 0.37 * e) % 1) - 0.5) < 0.012 ? 0.1 : 1;
        for (const [x, y, r, part] of shape.eyes ?? []) {
          if (e > 3) break;
          const [a, b] = cloud.at(x, y, part, figure, joints);
          eyes.value[e++].set(a, b, r * seat.scale * sure, wink);
        }
        for (const line of shape.folds ?? []) {
          const row = curve(line);
          for (let i = 1; i < row.length && f < 24; i++) {
            const [a, b] = cloud.at(...row[i - 1], null, figure),
              [c, d] = cloud.at(...row[i], null, figure);
            folds.value[f].set(a, b, c, d);
            foldInk.value[f++].set(0.02 * seat.scale, 0.78 * sure);
          }
        }
      }
      while (e < 4) eyes.value[e++].set(9, 9, 0, 1);
      while (f < 24) foldInk.value[f++].set(1, 0);
    },
  };
}
