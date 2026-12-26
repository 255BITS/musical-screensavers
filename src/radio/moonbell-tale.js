import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { omens } from './dream.js';
import { cast, facts, great, guests, high, lamp, moon, pairs, wide } from './moonbell-cast.js';
import { danced, lowered, turned } from './moonbell-steps.js';
import { Floor } from './moonbell-room.js';

// The evening, act by act and the least seconds each takes. A beat ends it.
const plan = [
  ['jelly', 3.4],
  ['lady', 5.2],
  ['suitor', 4.4],
  ['waltz', 6.5],
  ['ball', 8],
  ['above', 8],
  ['close', 8],
  ['ball', 9],
  ['above', 9],
];
const lampHigh = 5;
const leave = 18.2; // seconds into the rare event
const swimOut = (since) => smooth(19.8, 23.4, since);
// Azimuth, elevation, distance, and the point in the middle of the picture.
const views = {
  jelly: [0.25, -0.4, 3.3, 0, 0.72, 0],
  lady: [-0.2, 0.17, 3.6, 0, 0.88, 0],
  suitor: [0.1, 0.12, 3.8, 0.1, 0.93, 0],
  waltz: [0.35, 0.2, 4.1, 0, 1.03, 0],
  close: [0.9, 0.3, 4.6, 0, 1, 0],
  ball: [0.6, 0.27, 10.6, 0, 1.9, 0],
  above: [0.8, 1.2, 20.3, 0, 0.4, 0],
};
const { sin, cos, hypot, exp, log, PI, floor, max, min } = Math;
const ease = (x) => smooth(0, 1, x);
const own = 0.8 / wide; // the great jelly, once it is as small as the first one

// Where the pairs dance: in two rings, in a star, and in the four rings of a jelly.
const figures = {
  rings(i, t) {
    const inner = i < 8,
      n = inner ? 8 : 16,
      a = (TAU * (inner ? i : i - 8)) / n + (inner ? 0.1 : -0.07) * t;
    const r = inner ? 2.8 : 5.2;
    return [r * sin(a), r * cos(a)];
  },
  // Out of the way of the first pair, and of whoever looks at it.
  apart(i, t) {
    const inner = i < 10,
      n = inner ? 10 : 14,
      a = (TAU * (inner ? i : i - 10)) / n + (inner ? 0.06 : -0.05) * t;
    const r = inner ? 6.1 : 8.5;
    return [r * sin(a), r * cos(a)];
  },
  star(i, t) {
    const n = floor(i / 8),
      a = (TAU * (i + 0.5 * n)) / 8 + 0.06 * t;
    return [(2.45 + 1.75 * n) * sin(a), (2.45 + 1.75 * n) * cos(a)];
  },
  // Each ring is open on the outside, as on the animal.
  loops(i, t) {
    const a = (TAU * floor(i / 6)) / 4,
      b = a + PI + ((i % 6) - 2.5) + 0.1 * sin(0.5 * t);
    return [5 * sin(a) + 2.05 * sin(b), 5 * cos(a) + 2.05 * cos(b)];
  },
};
// Every figure has its own colors: 0 and .5 for the blues, 1 for coral.
const dyes = {
  apart: (i) => (i % 3) / 2,
  rings: (i) => (i < 8 ? 1 : (i % 2) / 2),
  star: (i) => [0.5, 1, 0][floor(i / 8)],
  loops: () => 1,
};

export class Tale {
  constructor(w, models, seed) {
    this.w = w;
    const { rng, design } = w;
    this.still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    omens(w, { rest: 40, first: 35, rise: 2, hold: 22, fall: 3, ready: () => w.musicActivity > 0.5 });
    const size = 4 * cast * facts;
    this.now = new Float32Array(size + 28);
    this.last = this.now.slice();
    this.table = new Float32Array(size);
    this.chart = new T.DataTexture(this.table, cast, facts, T.RGBAFormat, T.FloatType);
    this.chart.needsUpdate = true;
    Object.assign(w.uniforms, {
      ball: uniform(this.chart),
      hall: uniform([new T.Vector4(0, 0, 0, 1), new T.Vector4()]),
      acts: uniform(new T.Vector4()), // how far we are outside, how bright its rings on the floor are, how far we look down from above, whether the great one has rings of its own
      glow: uniform(new T.Vector4(0, 5, 0, 0)), // the lamp
      lunar: uniform(new T.Vector4(0, 1, 0, 0)), // which way the moon is, how bright
      diver: uniform(new T.Vector3()),
      murk: uniform(1),
      struck: uniform(9),
      laid: uniform(0), // how far the light has run over the floor
      drop: uniform(0), // how far the great bell has still to come down
    });
    this.side = design[8] < 0 ? -1 : 1; // where the moon is
    this.hand = this.side; // and where the gentleman comes from
    this.turning = design[9] < 0 ? -1 : 1;
    this.time = 40 * rng();
    this.act = 0;
    this.age = 0.6;
    this.beat = 9;
    this.whirl = 99;
    this.since = -1;
    this.room = this.lit = 0;
    this.figure = 'apart';
    this.down = this.front = 0;
    this.lean = this.hand; // the side he comes from, swum over rather than flipped
    const order = Array.from({ length: pairs }, (_, i) => i / pairs + 0.6 * rng());
    this.order = order.map((_, i) => i).sort((a, b) => order[a] - order[b]);
    this.pairs = order.map((_, i) => ({
      i,
      place: i - 1,
      at: [0, 0],
      speed: [0, 0],
      angle: TAU * rng(),
      spin: 1,
      k: 0, // how far it has come from the open sea to the floor
      called: false,
      shown: 1,
      melting: false, // on the way to the floor unseen
      two: this.strangers(i, rng),
    }));
    this.floor = new Floor(models, seed, this.pairs);
    this.view = views.jelly.slice();
    this.step(1 / 30, { justBeat: false, level: 0 });
    this.last.set(this.now);
    w.simulations.push((dt, air) => this.step(dt, air));
    this.show(0);
  }
  // A jelly somewhere in the open sea, with the small one that will be its hat.
  strangers(i, rng) {
    const [a, b] = [0, 1].map(() => this.w.sample(1, 0.2));
    return [this.stranger(2 * i, rng, a, b), this.stranger(2 * i + 1, rng, b, a)];
  }
  stranger(n, rng, a, b) {
    const far = (n + 0.5) / guests,
      side = floor(n / 2) % 2 ? 1 : -1;
    return {
      home: [
        side * (1.5 + 9 * far * rng() ** 0.5 + 0.5 * a[0]),
        -1.6 + 5.2 * rng() + 0.4 * a[1],
        -1.6 - 11 * far,
      ],
      size: 0.32 + 0.3 * rng() + 0.06 * b[0],
      tilt: [0.5 * b[1], 0.5 * b[2]],
      hat: [0.8 * rng() - 0.4, 0.9 + 0.3 * rng(), 0.5 * rng()],
      phase: TAU * rng(),
      tint: dyes.apart(floor(n / 2)),
      flare: 0,
      flying: 0,
      spin: 0,
      drag: [0, 0],
      drift: [0, 0],
      was: null,
    };
  }
  enter(k) {
    this.act = k;
    this.age = 0;
  }
  // Everyone goes to the nearest place in the new figure.
  form(name) {
    if (this.figure === name) return;
    this.figure = name;
    const free = new Set(Array.from({ length: pairs - 1 }, (_, i) => i));
    for (const p of this.pairs.slice(1).sort((a, b) => hypot(...b.at) - hypot(...a.at))) {
      let best,
        least = Infinity;
      for (const i of free) {
        const [x, z] = figures[name](i, this.time);
        const far = hypot(x - p.at[0], z - p.at[1]);
        if (far < least) [best, least] = [i, far];
      }
      free.delete(best);
      p.place = best;
    }
  }
  step(dt, air) {
    const { still, w } = this;
    this.last.set(this.now);
    const slow = still ? 0.55 : 1;
    // In the open sea let the bells breathe indefinitely. A pause after
    // the invitation slows the waltz, without cutting away from a turn.
    const activity = w.musicActivity;
    this.time += dt * (0.5 + 0.3 * activity + 0.5 * (air.level ?? 0)) * slow;
    const least = plan[this.act][1];
    // A pause may last all night. End the current camera move in its
    // intended pose rather than accumulating turns to unwind on resume.
    const pace = this.act === 0 ? activity : mix(0.23, 1, activity);
    this.age = Math.min(least + 2.1, this.age + dt * pace);
    this.beat = air.justBeat && this.beat > 0.3 ? 0 : this.beat + dt;
    this.whirl += dt * slow;
    const since = w.uniforms.omen.value.y;
    const was = this.since;
    this.since = since;
    if (since >= 0 && was < 0) this.whirl = 99;
    // The great jelly has become the first one, and the evening starts again.
    if (was >= 0 && since < 0) this.enter(0);
    if (since < 0) {
      if (activity > 0.5 && (this.age > least + 2 || (this.age > least && this.beat === 0)))
        this.enter(this.act + 1 < plan.length ? this.act + 1 : 4);
    }
    this.name = since >= 0 ? 'omen' : plan[this.act][0];
    this.cast(dt);
    this.dance(dt);
    this.house(dt);
    this.look(dt);
    this.now[this.extra + 20] = smooth(2.6, 7.4, since);
    this.now[this.extra + 22] = this.beat;
    if (!this.beat) this.last[this.extra + 22] = 0;
  }
  get extra() {
    return 4 * cast * facts;
  }
  // Who is on the floor by now.
  cast(dt) {
    const { age, name, since, pairs: all } = this,
      onBeat = this.beat === 0;
    const lead = all[0];
    const early = this.act < 3 && since < 0;
    // At the end of the rare event they go back the way they came.
    const leaving = since >= leave;
    lead.called = name !== 'jelly' && !leaving;
    if (!early && !leaving) {
      const waiting = this.order.filter((i) => i && !all[i].called);
      const many = since >= 0 ? 6 : onBeat ? 3 : 0;
      if (since < 0 || floor(since * 6) !== floor((since - dt) * 6))
        for (const i of waiting.slice(0, many)) all[i].called = true;
    }
    this.gone = smooth(leave, 20.4, since);
    // Whoever is still far out in the sea when the four rings are called does not
    // cross the picture: it goes out there, and comes up as a gown in its place.
    for (const p of all) {
      if (!p.i) continue;
      if (since >= 0 && since < dt * 1.5) p.melting = p.k < 0.2;
      if (!p.melting) p.shown = min(1, p.shown + 0.7 * dt);
      else if (p.shown > 0) p.shown = max(0, p.shown - (since > 0.06 * (p.i % 12) ? 1.1 : 0) * dt);
      else if (since > 1.6 + 0.09 * (p.i % 12)) {
        p.melting = false;
        p.called = true;
        p.k = 0.6;
        for (const one of p.two) {
          one.was = null;
          one.drag.fill(0);
          one.drift.fill(0);
        }
      }
    }
    if (leaving)
      for (const p of all) {
        p.called = false;
        if (since < leave + 0.05 * (p.i % 12)) continue;
        p.k = max(0, p.k - 0.36 * dt);
        if (!p.i) {
          this.second = max(0, this.second - 0.45 * dt);
          p.joined = max(0, p.joined - 0.8 * dt);
        }
      }
    // Once they are all jellies again the figures may be forgotten.
    if (since > 22.5 && since - dt <= 22.5) {
      this.hand *= -1;
      for (const p of all) {
        p.joined = 0;
        p.at = [0, 0];
        p.speed = [0, 0];
      }
    }
    this.lean += (this.hand - this.lean) * -Math.expm1(-0.7 * dt);
    const hurry = since >= 0 ? 1.7 : 1;
    for (const p of all) {
      // The guests take their time: some of them come in right past the lens.
      const pace = p.i ? 0.23 : name === 'lady' && age < 0.3 ? 0.2 : 0.4;
      if (p.i || since >= 0) p.k = clamp(p.k + (p.called && !p.melting ? 1 : 0) * dt * pace * hurry);
      else p.k = clamp(p.k + (p.called ? dt * 0.36 : 0));
    }
    // The gentleman of the first pair is late.
    const { act } = this;
    this.second = clamp((this.second ?? 0) + dt * (!leaving && (since >= 0 || act > 1) ? 0.42 * hurry : 0));
    if (since < 0 && act < 2) this.second = 0;
    const joined = !leaving && (since >= 0 || act > 2 || (act === 2 && age > 3.7));
    lead.joined = clamp((lead.joined ?? 0) + (joined ? dt * 0.6 * hurry : 0));
    if (since < 0 && act < 2) lead.joined = 0;
  }
  dance(dt) {
    const { name, age, time, still, since, beat } = this;
    if (since >= 0) this.form(since < 0.4 && this.figure === 'star' ? 'star' : 'loops');
    else if (name === 'above') this.form(age > 4 ? 'star' : 'rings');
    else if (name === 'ball') this.form(age > 2.6 ? 'rings' : 'apart');
    else if (name === 'waltz' || name === 'close') this.form('apart');
    // Now and then all the ladies turn under an arm, one after another.
    const free =
      this.whirl > 5.2 && (name === 'waltz' || name === 'ball' || name === 'above' || name === 'close');
    if ((free && beat === 0 && age > 2.4) || (since >= 0 && this.whirl > 6 && since < 17 && since > 2))
      this.whirl = 0;
    for (const p of this.pairs) {
      const { at, speed, i } = p;
      const [x, z] = i ? figures[this.figure](p.place, time) : [0, 0];
      if (p.k === 0 && i) [at[0], at[1]] = [x, z];
      for (const [j, goal] of [x, z].entries()) {
        speed[j] += (3.2 * (goal - at[j]) - 3.4 * speed[j]) * dt;
        at[j] += speed[j] * dt;
      }
      const tint = p.k > 0.3 ? dyes[this.figure](p.place) : dyes.apart(p.i);
      for (const one of p.two) one.tint += (tint - one.tint) * -Math.expm1(-dt * 2.4);
      // The waltz turns with the beat.
      if (beat === 0) p.spin += still ? 0.35 : 0.9;
      p.spin += (mix(0.16, 0.95, this.w.musicActivity) - p.spin) * -Math.expm1(-dt * 2.2);
      const way = (i % 2 ? -1 : 1) * this.turning;
      const joined = i ? 1 : ease(p.joined);
      p.angle += turned(this.w.gaits, this.pairs, p, dt * way * p.spin * (still ? 0.5 : 1.15) * joined);
      if (!i && !p.joined && since < leave) p.angle = -0.5 * PI;
    }
    this.floor.keepClear(this.pairs);
    for (const p of this.pairs) {
      const { at, i } = p;
      const way = (i % 2 ? -1 : 1) * this.turning;
      const joined = i ? 1 : ease(p.joined);
      const lag = i ? 0.09 * hypot(...at) : 0;
      const q = clamp((this.whirl - lag) / 2.5);
      this.pair(p, q >= 1 ? 0 : q, way, joined, dt);
    }
  }
  pair(p, turn, way, joined, dt) {
    const { time, name, age, since } = this,
      lead = p.i === 0;
    const over = lead && joined < 1 ? 0 : smooth(0, 0.22, turn) * smooth(1, 0.78, turn);
    const half = mix(0.32, 0.48, over);
    const [ux, uz] = [sin(p.angle), cos(p.angle)];
    const ladies = [0, 1].map((j) => {
      const one = p.two[j],
        sign = j ? -1 : 1;
      let k = j && lead ? this.second : p.k;
      const travel = smooth(0, 0.62, k),
        gown = smooth(0.34, 0.86, k);
      // Free in the sea.
      const t = 0.8 * time + one.phase,
        breath = 1.75 * time + one.phase;
      let home, tilt;
      if (lead && !j) ({ home, tilt } = this.first(time));
      else {
        home = lead ? [1.75 * this.lean, 0.9, -1.4] : one.home;
        home = [
          home[0] + 0.25 * sin(0.4 * t),
          home[1] + 0.3 * sin(0.31 * t) + 0.05 * sin(breath),
          home[2] + 0.2 * cos(0.3 * t),
        ];
        tilt = [one.tilt[0] + 0.2 * sin(0.4 * t), one.tilt[1] + 0.2 * cos(0.33 * t), 0.2 * time];
      }
      const small = lead && !j ? 1 : one.size;
      // On the floor, facing the other.
      const gap = lead ? mix(0.72, half, joined) : half;
      let x = p.at[0] + sign * gap * ux,
        z = p.at[1] + sign * gap * uz;
      let face = p.angle + (j ? 0 : PI);
      if (lead && joined < 1) {
        // Before they dance she is alone in the middle, and turns to us.
        const alone = 1 - smooth(0.05, 0.7, this.second);
        const [px, pz] = j ? [1.02 * this.hand, 0.05] : [mix(-0.42 * this.hand, 0, alone), 0.05];
        const mine = j ? -0.62 * this.hand : mix(0.5 * this.hand, 0.12 * sin(0.7 * time) - 0.15, alone);
        x = mix(px, x, joined);
        z = mix(pz, z, joined);
        let to = face;
        while (to - mine > PI) to -= TAU;
        while (mine - to > PI) to += TAU;
        face = mix(mine, to, joined);
      }
      // She turns once under the arm.
      const extra = j ? 0 : way * TAU * ease(clamp((turn - 0.12) / 0.74));
      const dip = lead && !j ? this.curtsy() : 0,
        bow = lead && j ? this.bow() : 0;
      const spin = mix(tilt[2], face, travel) + extra;
      // A guest rises over the heads of those already there, and lets itself
      // down on its own place as it opens into a gown.
      const across = lead ? travel : smooth(0, 0.78, travel);
      const seat = [
        mix(home[0], x, across),
        lead
          ? mix(home[1] - 0.8, 0, travel) + 0.5 * sin(PI * travel)
          : mix(mix(home[1] - 0.8, 2.5, smooth(0, 0.3, travel)), 0, smooth(0.68, 1, travel)),
        mix(home[2], z, across),
      ];
      const size = mix(small, j ? 1.06 : 1, travel);
      // Silk: the hem is thrown outward by the turn and comes after it.
      const place = [seat[0], seat[2]];
      one.was ??= [place, spin];
      const rate = clamp((spin - one.was[1]) / dt, -9, 9);
      one.flying += ((clamp(Math.abs(rate) / 4.6) - one.flare) * 22 - one.flying * 5) * dt;
      one.flare = clamp(one.flare + one.flying * dt, 0, 1.1);
      one.twist =
        (one.twist ?? 0) + (clamp(-0.11 * rate, -0.7, 0.7) - (one.twist ?? 0)) * -Math.expm1(-dt * 5);
      for (const m of [0, 1]) {
        const v = clamp((place[m] - one.was[0][m]) / dt, -2.5, 2.5);
        one.drift[m] += ((-0.13 * v - one.drag[m]) * 26 - one.drift[m] * 4.5) * dt;
        one.drag[m] = clamp(one.drag[m] + one.drift[m] * dt, -0.3, 0.3);
      }
      one.was = [place, spin];
      const [s, c] = [sin(spin), cos(spin)];
      const swing = [c * one.drag[0] - s * one.drag[1], s * one.drag[0] + c * one.drag[1]];
      const lean = 1 - travel;
      const rot = [tilt[0] * lean, tilt[1] * lean, spin];
      const n = 2 * p.i + j;
      // As the hall shrinks to the size of a jelly, they swim out of it again
      // to their own places in the sea.
      const loose = since >= 0 ? 1 - swimOut(since - 0.04 * (p.i % 12)) : 1;
      return { shown: ease(p.shown), j, one, seat, size, rot, gown, dip, bow, swing, breath, loose, n, k, spin };
    });
    const [she, he] = ladies;
    // Once he is on the floor his feet keep it, and the two rise and fall with his steps.
    danced(this.w.gaits, p, she, he, joined, dt);
    // Where their hands meet, in the hall.
    const mid = [0, 1, 2].map((m) => 0.5 * (she.seat[m] + he.seat[m]));
    const out = [uz, -ux];
    const held = [
      mid[0] + 0.44 * out[0] * (1 - over) + 0.4 * (she.seat[0] - mid[0]) * over,
      mix(1.4 + 0.04 * sin(2 * time), 2.03, over),
      mid[2] + 0.44 * out[1] * (1 - over) + 0.4 * (she.seat[2] - mid[2]) * over,
    ];
    for (const g of ladies) {
      const { j } = g;
      const meet = local(g, held);
      const meets = lead ? smooth(0.25, 0.9, joined) : smooth(0.8, 1, g.k);
      let right, left;
      if (!j) {
        const wing = 0.5 + 0.5 * sin(0.8 * time);
        const rest = [-0.4 - 0.14 * g.dip, 0.98 + 0.05 * wing - 0.2 * g.dip, 0.16];
        const ask = lead ? this.reach() : 0;
        const give = [-0.42, 1.24, 0.38];
        // While she turns nobody holds her: an arm across would go through her veil.
        const wide = [-0.47, 1.5 + 0.08 * wing, 0.12];
        right = rest.map((q, m) =>
          mix(mix(q, this.hand < 0 ? q : give[m], ask), mix(meet[m], wide[m], over), meets),
        );
        const other = [-rest[0], rest[1], rest[2]];
        const gift = other.map((q, m) => mix(q, this.hand > 0 ? q : m ? give[m] : -give[0], ask));
        const his = local(g, world(he, [-0.2, 1.56, 0.08]));
        const open = [0.52, 1.36 + 0.1 * wing, 0.1];
        left = gift.map((q, m) => mix(q, mix(his[m], open[m], over), meets));
      } else {
        const b = g.bow;
        const rest = [-0.27, 0.86, 0.1],
          heart = [-0.02, 1.2, 0.2],
          back = [0.5, 1.1, -0.28];
        right = rest.map((q, m) => mix(q, heart[m], b));
        left = [0.27, 0.86, 0.1].map((q, m) => mix(q, back[m], b));
        const ask = lead ? this.reach() : 0;
        const give = [0.4, 1.26, 0.42];
        left = left.map((q, m) => mix(q, give[m], ask));
        const waist = local(g, world(she, [0.17, 1.2, -0.1]));
        const open = [-0.5, 1.26, 0.06];
        right = right.map((q, m) => mix(q, mix(waist[m], open[m], over), meets));
        left = left.map((q, m) => mix(q, meet[m], meets));
      }
      this.write(g, lowered(right, g), lowered(left, g));
    }
  }
  write(g, right, left) {
    const { now } = this;
    const { j, one, seat, size, rot, gown, dip, bow, swing, breath, loose, n, k, spin } = g;
    const sit = 0.36 * dip,
      worn = smooth(0.55, 0.98, k);
    // The hat, on its own way to a head that is not there.
    const [hx, hy] = j ? [0, 1.715] : [0, 1.7];
    const y0 = 1 - sit,
      up = hy - sit - y0;
    const top = posed(g, [hx, y0 + up * cos(bow), up * sin(bow)]);
    const t = 0.9 * this.time + one.phase;
    const lost = n === 0 ? [-0.95 * this.lean, 1.75, -0.5] : [0, 1, 2].map((m) => seat[m] + one.hat[m]);
    const free = lost.map((q, m) => q + 0.12 * sin(t + 2 * m));
    const at = free.map((q, m) => mix(q, top[m], worn) + (m === 1 ? 0.35 * sin(PI * worn) : 0));
    const tip = j ? 0.06 * this.side : 0.1 * this.side;
    const lean = [
      mix(0.4 * sin(t), rot[0] + bow - (j ? 0.04 : 0.1), worn),
      mix(0.4 * cos(1.1 * t), rot[1] + tip, worn),
      spin,
    ];
    const cap = mix(0.16, j ? 0.165 : 0.172, worn) * size;
    const rows = [
      [...seat, size],
      [...rot, gown],
      [one.flare * smooth(0.6, 1, gown), one.twist, breath, g.shown],
      [...at, cap],
      [...lean, one.tint],
      [...right, bow],
      [...left, dip],
      [...swing, g.steps?.lift ?? 0, loose],
      g.steps ? this.feet(g) : [-0.085, 0, 0.085, 0],
    ];
    rows.forEach((row, f) => now.set(row, 4 * (f * cast + n)));
  }
  // His two feet, in his own frame.
  feet(g) {
    return g.steps.feet.flatMap(([x, z], i) => {
      const [a, , c] = local(g, [x, 0, z]);
      return [mix(i ? 0.085 : -0.085, a, g.steps.set), c * g.steps.set];
    });
  }
  // The first jelly, and at the end of the rare event the great one.
  first(t) {
    return {
      home: [0.1 * sin(0.29 * t), 0.8 + 0.07 * cos(0.5 * t), 0],
      tilt: [0.3 + 0.16 * sin(0.31 * t), 0.24 * sin(0.23 * t + 1.4) + 0.1 * this.side, 0.15 * t],
    };
  }
  curtsy() {
    const { name, age } = this;
    return name === 'lady'
      ? smooth(3.1, 3.9, age) * smooth(5.3, 4.5, age)
      : name === 'suitor'
        ? 0.75 * smooth(2.7, 3.2, age) * smooth(4.1, 3.6, age)
        : 0;
  }
  bow() {
    const { name, age } = this;
    return name === 'suitor' ? 0.95 * smooth(2.3, 2.9, age) * smooth(3.9, 3.3, age) : 0;
  }
  reach() {
    const { name, age } = this;
    return name === 'suitor' ? smooth(3.3, 3.9, age) : name === 'waltz' ? 1 : 0;
  }
  // The great jelly round the ball, the lamp in it, and the moon.
  house(dt) {
    const { name, act, since, now, time, extra } = this;
    const rare = since >= 0;
    // It is always there, but the lights go on when the ball begins. From above
    // the glass is too thin to see, until its rim lights up.
    const goal = rare
      ? mix(0.12, 1, smooth(3, 7.4, since))
      : act < 3
        ? 0
        : name === 'above'
          ? 0.7
          : name === 'waltz' || name === 'close'
            ? 0.4
            : 0.62;
    // The great bell comes down over them, and light runs out over the floor
    // from the feet of the first pair. At the end it runs back.
    const wanted = rare || act >= 3;
    if (!wanted) this.down = 0;
    else {
      if (!this.down) this.room = goal;
      this.down = min(1, this.down + dt / (rare ? 1.7 : 3.2)); // in the rare event they come down on it at once
    }
    this.front = 1.25 * ease(clamp(1.15 * this.down - 0.08)) * (rare ? 1 - smooth(18.6, 22, since) : 1);
    const drop = rare ? 0 : 22 * (1 - ease(this.down)) * (wanted ? 1 : 0);
    this.room += (goal - this.room) * -Math.expm1(-dt * (rare ? 3 : 1.4));
    if (!wanted) this.room = 0;
    if (!rare) this.lit += (1 - this.lit) * -Math.expm1(-dt);
    else this.lit = mix(this.lit, smooth(3.6, 7.2, since), since < 3.6 ? clamp(dt * 3) : 1);
    const first = this.first(time);
    const breath = 1.75 * time + this.pairs[0].two[0].phase;
    // It shrinks as we go away, so that the sea keeps its measure.
    const away = ease(clamp((since - 8) / 4.2)),
      home = smooth(18.6, 23, since);
    const see = rare ? smooth(11, 15, since) * (1 - home) : 0;
    const size = exp(mix(mix(0, log(0.17), away), log(own), home));
    const bob = 0.12 * sin(0.7 * time) * away;
    let at = [0, mix(high, 1.6, away) + bob + 0.5 * see, 0];
    let tilt = [0.5 * see, -0.62 * this.side * see, mix(0, 0.5 * see, away)];
    at = at.map((q, i) => mix(q, first.home[i], home));
    tilt = tilt.map((q, i) => mix(q, i === 2 ? first.tilt[2] % TAU : first.tilt[i], home));
    if (!rare) [at[0], at[1], at[2]] = [0, high, 0];
    const lowered = [at[0], at[1] + drop, at[2]];
    now.set(rare ? [...at, size, ...tilt, this.lit] : [...lowered, 1, 0, 0, 0, this.lit], extra);
    this.hall = { at, size: rare ? size : 1 };
    this.over = (this.over ?? 0) + (+(name === 'above') - (this.over ?? 0)) * -Math.expm1(-dt * 1.6);
    now.set([this.front, drop, ease(this.over)], extra + 23);
    const put = (n, rows) => rows.forEach((row, f) => now.set(row, 4 * (f * cast + n)));
    const none = [0, 0, 0, 0];
    const seat = (x, y, z, s) => [x, y - 0.8 * s, z, s];
    const over = rare ? 1 - smooth(23, 24.4, since) : 1;
    // Its bell is .8 of a unit, as in a gown.
    put(great, [
      seat(0, high, 0, wide / 0.8),
      none,
      [0, 0, breath, this.room * over],
      none,
      none,
      none,
      none,
      [0, 0, 0, 1],
    ]);
        const lampOn = clamp(
      rare ? +(since < 22) : act < 3 ? 0 : clamp(1.7 * this.room),
    );
    // When it is over the golden one swims out of the hall and away.
    const off = rare ? swimOut(since) : 0;
    this.lampOn = (this.lampOn ?? 0) + (lampOn - (this.lampOn ?? 0)) * -Math.expm1(-dt * 2);
    put(lamp, [
      seat(40 * off * this.side, lampHigh + drop + 9 * off + 0.12 * sin(0.6 * time), -6 * off, 1.15),
      [0, 0, 0.1 * time, 0],
      [0, 0, 1.3 * time, this.lampOn],
      none,
      [0, 0, 0, this.lampOn], // its light, also where it does not hang in the way
      none,
      none,
      [0, 0, 0, 1 - off],
    ]);
    // The moon, looked at, turns out to be one of them.
    const answer = rare
      ? smooth(15.2, 16.5, since) * smooth(20, 18.7, since) * (0.9 + 0.1 * sin(3 * since))
      : 0;
    // It swims down into view in strokes, and back up out of it.
    const up = rare ? smooth(10.4, 14.4, since) * (1 - smooth(18.8, 22.6, since)) : 0;
    const eye = this.moonAt(up);
    put(moon, [
      seat(...eye, 2.9),
      [0.5 * PI - 1.15 * answer, 0.3 * this.side * answer, 0.4, answer],
      [0, 0, 2.2 * time, +(up > 0)],
      none,
      none,
      none,
      none,
      none,
    ]);
    now.set([rare ? home : 0, up, eye[0], eye[1], eye[2]], extra + 8);
  }
  moonAt(up) {
    const stroke = up - (0.7 * sin(8 * PI * up)) / (8 * PI);
    return [3.3 * this.side, 6.1 + 20 * (1 - stroke), -9];
  }
  look(dt) {
    const { name, age, since, view, still, time, now, extra, w } = this,
      v = w.movement.pose;
    let to;
    if (since >= 0) {
      const top = [0.8, 1.49, 19, 0, 0, 0];
      const { at, size } = this.hall;
      if (still) top[1] = 0.8;
      top[2] = mix(20.5, 34, smooth(4, 8, since));
      const side = [0.15 * this.side, 0.16, 33, 0, 0, 0],
        seen = [0.1 * this.side, -0.08, 50, 0, 0, 0];
      const a = ease(clamp((since - 7.6) / 4.6)),
        b = smooth(11.5, 15.5, since),
        c = smooth(18.6, 23, since);
      to = top.map((q, i) => mix(mix(q, side[i], a), seen[i], b));
      to[2] *= size;
      // Between the two, a little nearer to her than to the moon.
      const middle = [mix(at[0], 1.05 * this.side, b), mix(mix(0, at[1], a), 2.75, b), at[2]];
      to = to.map((q, i) => mix(i < 3 ? q : middle[i - 3], views.jelly[i], c));
      const early = smooth(0, 4.2, since);
      if (since < dt * 1.5) this.from = view.slice();
      to = to.map((q, i) => mix(this.from?.[i] ?? q, q, early));
      to.forEach((q, i) => (view[i] = q));
      this.speeds = null;
    } else {
      to = views[name].slice();
      if (name === 'ball') {
        // Over the heads of the others.
        to[0] += 0.05 * age * this.turning;
        to[1] += 0.5 * smooth(3.4, 1.4, age);
      }
      if (name === 'waltz' || name === 'close') to[0] += 0.09 * age * this.turning;
      if (name === 'waltz') to[2] = mix(3.75, 4.6, smooth(0, 6, age));
      if (name === 'above' && still) to[1] = 0.75;
      if (name === 'above') to[0] += 0.03 * age;
      this.speeds ??= [0, 0, 0, 0, 0, 0];
      const pull = still ? 0.7 : 1.1;
      to.forEach((q, i) => {
        const goal = i === 2 ? log(q) : q,
          here = i === 2 ? log(view[i]) : view[i];
        this.speeds[i] += (pull * pull * (goal - here) - 2 * pull * this.speeds[i]) * dt;
        const next = here + this.speeds[i] * dt;
        view[i] = i === 2 ? exp(next) : next;
      });
    }
    const calm = smooth(1.2, 0.8, view[1]);
    now.set(
      [
        view[0] + (0.1 * sin(0.21 * time) + 0.08 * v[7]) * calm,
        view[1] + 0.03 * sin(0.33 * time) * calm,
        log(view[2] * (1 + 0.02 * sin(0.35 * time))),
        view[3],
        view[4],
        view[5],
      ],
      extra + 14,
    );
  }
  show(fraction) {
    const { w, last, now, table, extra } = this,
      u = w.uniforms;
    const at = (i) => mix(last[i], now[i], fraction);
    for (let i = 0; i < table.length; i++) table[i] = at(i);
    this.chart.needsUpdate = true;
    const get = (from, n) => Array.from({ length: n }, (_, i) => at(extra + from + i));
    u.hall.value[0].fromArray(get(0, 4));
    u.hall.value[1].fromArray(get(4, 4));
    const [home, up, mx, my, mz] = get(8, 5);
    u.acts.value.set(1 - smooth(0.2, 0.9, u.hall.value[0].w), at(extra + 20), at(extra + 25), home);
    const [a, e, far, x, y, z] = get(14, 6),
      d = exp(far);
    u.struck.value = at(extra + 22);
    u.laid.value = at(extra + 23);
    u.drop.value = at(extra + 24);
    const eye = [x + d * cos(e) * sin(a), y + d * sin(e), z + d * cos(e) * cos(a)];
    w.view(eye, [x, y, z], 41, 1.3);
    // The sea is as wide as the picture: near a gown it is near, too.
    const k = 6.4 / d;
    u.murk.value = 1 / k;
    u.diver.value.set(...eye).multiplyScalar(k);
    u.lunar.value.set(mx - eye[0], my - eye[1], mz - eye[2], 0);
    u.lunar.value.multiplyScalar(1 / hypot(mx - eye[0], my - eye[1], mz - eye[2])).setW(up);
    const [hx, hy, hz, size] = u.hall.value[0].toArray();
    const lit = table[4 * (4 * cast + lamp) + 3];
    u.glow.value.set(hx, hy + size * (lampHigh - high), hz, lit);
    this.inside = lit > 0.004;
  }
  // The gown of the first lady, or the jelly all are in.
  hero() {
    const { x, y, z, w: size } = this.w.uniforms.hall.value[0];
    const { table } = this;
    if (this.since > 7) return { at: [x, y, z], radius: wide * size, turn: 0.15 * this.w.time };
    return { at: [table[0], table[1] + 0.8 * table[3], table[2]], radius: 0.8, turn: 0.15 * this.w.time };
  }
}
// From a guest to the hall and back.
function world({ seat, size, spin }, [x, y, z]) {
  const [s, c] = [sin(spin), cos(spin)];
  return [seat[0] + size * (c * x + s * z), seat[1] + size * y, seat[2] + size * (c * z - s * x)];
}
// The same for what leans with the body.
function posed({ seat, size, rot }, [x, y, z]) {
  const [[sp, cp], [sr, cr], [s, c]] = rot.map((a) => [sin(a), cos(a)]);
  y -= 0.8;
  [x, z] = [c * x + s * z, c * z - s * x];
  [y, z] = [cp * y - sp * z, sp * y + cp * z];
  [x, y] = [cr * x - sr * y, sr * x + cr * y];
  return [seat[0] + size * x, seat[1] + size * (y + 0.8), seat[2] + size * z];
}
function local({ seat, size, spin }, [x, y, z]) {
  const [s, c] = [sin(spin), cos(spin)];
  const [p, q] = [(x - seat[0]) / size, (z - seat[2]) / size];
  return [c * p - s * q, (y - seat[1]) / size, s * p + c * q];
}
