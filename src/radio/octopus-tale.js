import { clamp, mix, smooth } from '../random.js';
import { slot, cargo } from './octopus-hold.js';

const { sin, max, min, exp } = Math;
const ease = (k) => smooth(0, 1, k);

// What happens, in order. A painted octopus looks at you, leaves its pot, pours
// itself into it, is a bunch of flowers while the shark goes by, walks off with
// the pot, and turns into the picture on the next one.

export class Tale {
  constructor(rng, order, still) {
    this.rng = rng;
    this.order = order;
    this.still = still;
    this.turn = 0;
    this.act = 'paint';
    this.age = 0;
    this.time = 0;
    this.first = true;
    this.beat = 9;
    this.ink = -1;
    this.inkAll = false;
    this.inkOn = 1;
    this.off = 0;
    this.blink = 0.9;
    this.dry = 1;
    this.way = Array.from({ length: 8 }, () => ['free', 'print']);
    this.arm = Array.from({ length: 8 }, () => ({ wait: 0, long: 1 }));
    // Each pot keeps its own wear as it moves down the line.
    this.pots = [null, { x: 0, kind: order[0], seed: 10 }, { x: slot, kind: order[1], seed: 20 }];
    this.owed = 0;
    this.stain = { at: 0, amount: 0, wet: 0 };
    this.sets = 0;
    this.hops = new Float32Array(cargo.length);
    const start = this.shot();
    this.now = {
      x: 0,
      y: 1.3,
      z: 1.6,
      size: 0.45,
      yaw: 0,
      pitch: 0,
      roll: 0,
      q: 0,
      tuck: 0,
      squeeze: 0,
      gx: 0,
      gy: 0,
      lid: 1,
      wide: 0,
      flood: 0,
      puff: 0,
      ghost: 0,
      dusk: 0,
      sharkX: -60,
      stir: 0,
      lift: 0,
      potX: 0,
      chorus: 0,
      wideLight: 0,
      tilt: 0,
      gait: 0,
      stride: 0,
      reach: 0,
      copies: 0,
      run: 0,
      pulse: 0,
      ex: start[0],
      ey: start[1],
      ez: start[2] + 0.8,
      tx: start[3],
      ty: start[4],
      tz: start[5],
    };
    for (let i = 0; i < 8; i++) this.now['k' + i] = this.now['g' + i] = this.now['b' + i] = 0;
    for (let i = 0; i < 8; i++) this.now['k' + i] = 1;
    this.last = { ...this.now };
    this.out = { ...this.now };
  }
  enter(act) {
    this.act = act;
    this.age = 0;
    this.count = 0;
  }
  // Send an arm from what it does now to something else.
  send(i, to, long = 1, wait = 0) {
    this.way[i] = [this.way[i][1], to];
    this.now['k' + i] = this.last['k' + i] = 0;
    this.arm[i] = { wait, long };
  }
  // Where the camera wants to be: from, to.
  shot() {
    const { act, age, now } = this,
      x = this.pots?.[1].x ?? 0,
      px = now?.potX ?? 0;
    const sway = this.still ? 0 : 1,
      s = sway * sin(0.21 * (this.time ?? 0));
    if (act === 'paint') return [x + 0.5 * s + 0.35, 1.62, 5.35 - 0.12 * min(age, 6), x + 0.02, 1.3, 0];
    if (act === 'peel') return [x + 1.0, 1.75, 6.1, x + 0.02, 1.45, 0.4];
    if (act === 'live') {
      const near = age > 1.5 && age < 6.6 && !this.still;
      // It does not crowd out a title which is being read.
      return near && !this.titled
        ? [x + 0.5, 2.1, 4.3, x + 0.28, 1.93, 1.4]
        : [x + 0.9, 1.9, 6.9, x + 0.15, 1.75, 1];
    }
    if (act === 'grand') return [x + 0.9 * s, 2.45, 8.0, x, 1.42, -1.6];
    if (act === 'pour') return [x + 0.7, 2.75, 7.7, x, 2.15, 0.2];
    if (act === 'bloom')
      return age > 1 && age < 11
        ? [x - 0.4 + 0.3 * s, 2.75, 7.9, x, 2.25, 0]
        : [x + 0.2, 2.9, 6.2, x, 2.2, 0];
    if (act === 'carry') return [px + 0.9, 1.85, 7.9, px + 0.55, 1.8, 0];
    return [px + 1.55, 2.0, 8.2, px + 1.5, 1.5, 0];
  }
  step(dt, { beat, hit, low }, calling) {
    const { now, last, still } = this;
    Object.assign(last, now);
    this.time += dt;
    this.age += dt;
    this.beat += dt;
    const { act, age } = this,
      home = this.pots[1].x;
    const tap = beat && this.beat > 0.24;
    if (tap) this.beat = 0;
    const party = act === 'grand' && age > 4.6 && age < 12;
    now.wideLight += ((act === 'grand') - now.wideLight) * -Math.expm1(-1.5 * dt);
    now.chorus += ((party ? 0.2 + 0.75 * now.pulse : 0) - now.chorus) * -Math.expm1(-(party ? 9 : 5) * dt);
    now.pulse = max(now.pulse * exp(-5 * dt), tap ? 1 : 0, 0.6 * hit);
    const cue = (from, to) => age > to || (age > from && (tap || hit > 0.5));
    const want = {
      q: 1,
      flood: 1,
      tuck: 0,
      squeeze: 0,
      gx: 0,
      gy: 0,
      wide: 0,
      puff: 0,
      stir: 1,
      lift: 0,
      reach: 0,
      ghost: 1,
      dusk: 0,
    };
    const at = [0, 1.3, 1.6];
    let fast = 5,
      lid = 1,
      yaw = 0,
      pitch = 0;
    const roll = 0.1 * sin(0.7 * this.time);
    if (act === 'paint') {
      Object.assign(want, {
        q: 0,
        flood: 0,
        ghost: 0,
        stir: smooth(1.4, 4, age),
      });
      now.q = 0;
      const start = this.first ? 1.1 : 3;
      // Two blinks and a look around. Did that pot just...?
      lid =
        1 - (age > start && age < start + 0.24 ? 1 : 0) - (age > start + 0.42 && age < start + 0.6 ? 1 : 0);
      if (age > start + 0.7) want.gx = age < start + 1.6 ? -0.26 : age < start + 2.5 ? 0.26 : 0;
      this.dry = this.first ? 1 : clamp(age / 2.6);
      if (cue(start + 2.3, start + 3.4)) this.enter('peel');
    } else if (act === 'peel') {
      Object.assign(want, { q: 0, flood: 0, stir: 1 });
      // Every beat takes another arm off the clay.
      const next = [7, 6, 5, 4, 3, 2, 1, 0][this.count];
      if (next != null && (tap || age > 0.45 * (this.count + 1))) {
        this.send(next, 'free', 1.6);
        this.count++;
      }
      if (age > 2.5) want.q = 1;
      if (age > 2.1) want.flood = 1;
      fast = 2.6;
      want.wide = 0.6 * smooth(1.8, 2.6, age);
      if (cue(4.7, 5.8)) {
        this.rushed = false;
        this.enter(this.short ? 'pour' : 'live');
      }
    } else if (act === 'live') {
      at[0] = -0.32 + 0.16 * sin(0.9 * this.time);
      at[1] = 1.62 + 0.12 * sin(1.3 * this.time) + 0.08 * now.pulse;
      at[2] = 1.95;
      yaw = 0.2 + 0.12 * sin(0.8 * this.time);
      want.reach = !still && age > 2 && age < 6.4 ? 1 : 0;
      want.gx = age > 2.6 && age < 6 ? 0.2 : 0.1 * sin(this.time);
      if (calling) {
        this.enter('grand');
        this.short = true;
      } else if (cue(7.4, 8.6)) this.enter('pour');
    } else if (act === 'grand') {
      want.puff = age < 0.5 ? 1 : 0;
      at[0] = -0.3;
      at[1] = 1.6;
      if (age > 0.45 && this.count === 0) {
        this.count = 1;
        this.squirt(true);
        for (let i = 0; i < 8; i++) this.send(i, 'print', 1.1, 0.35 + 0.05 * i);
      }
      if (age > 0.9) Object.assign(want, { q: 0, flood: 0 });
      want.wide = age < 1 ? 1 : 0;
      if (!now.run && !now.copies && age > 1.6) now.copies = 1e-3;
      if (age > 5) {
        want.gx = 0.24 * Math.sign(sin(1.1 * age));
        lid = 1 - (sin(2.3 * age) > 0.985 ? 1 : 0);
      }
      if (tap && age > 4.5) {
        const k = this.off++ % 2;
        for (let i = k; i < cargo.length; i += 2) this.hops[i] = 1;
      }
      if (cue(12, 13.4)) this.enter('peel');
    } else if (act === 'pour') {
      this.short = false;
      // Up over the pot, then down, as far as a soft body goes: all the way.
      const up = ease(age / 1.7),
        down = ease((age - 1.9) / 2.5);
      at[0] = mix(-0.3, 0, up);
      at[1] = mix(1.62, 3.3, up) + 0.25 * sin(Math.PI * up) - 2.75 * down;
      at[2] = mix(1.95, 0, ease((age - 0.2) / 1.7));
      fast = 9;
      pitch = -0.3 * sin(Math.PI * up);
      if (age > 0.7 && this.count === 0) {
        this.count = 1;
        for (let i = 0; i < 8; i++) this.send(i, 'funnel', 1.05, 0.03 * i);
      }
      want.squeeze = smooth(1.5, 2.1, age);
      want.wide = smooth(2, 3, age);
      want.tuck = smooth(3.8, 4.6, age);
      if (age > 5) this.enter('bloom');
    } else if (act === 'bloom') {
      this.vase(dt, age, want, tap);
      at[1] = this.height;
      at[2] = 0;
      fast = 6;
      if (this.height > 1.9) lid = 1;
      if (age > 13) this.enter('carry');
    } else if (act === 'carry') {
      const go = smooth(0.7, 1.5, age) * smooth(11.3, 10.5, age);
      at[1] = 2.5;
      at[2] = 0;
      // It is not lowered: it is dropped.
      const falling = clamp((age - 11) / 0.34);
      Object.assign(want, {
        squeeze: 1,
        tuck: 0.4,
        lift: 0.52 * smooth(0, 1, age) * smooth(11.6, 11, age),
        gx: 0.26,
        ghost: 0,
      });
      want.wide = 0.35 + 0.3 * now.pulse;
      now.stride += (go - now.stride) * -Math.expm1(-5 * dt);
      this.trip = min(1, (this.trip ?? 0) + (dt * go) / 9.4);
      // The arms step by the ground the pot covers, so that they do not slide.
      now.gait = (slot - 2.95) * this.trip;
      now.potX = home + this.walk.along(now.gait);
      now.tilt = this.walk.lean(now.gait) * now.stride;
      yaw = 0.35 * smooth(0.5, 2, age);
      if (falling > 0 && !this.count) this.high ??= now.lift;
      if (falling === 1 && !this.count) {
        this.count = 1;
        this.sets++;
      }
      // It may only stop where it meant to go.
      if (age > 11.6) {
        this.high = undefined;
        this.enter('ink');
      }
    } else if (act === 'ink') {
      Object.assign(want, {
        squeeze: 1,
        tuck: 0.5,
        gx: 0.28,
        gy: -0.03,
        ghost: 0,
      });
      at[2] = 0;
      at[1] = age < 1.15 ? 2.32 + 0.1 * smooth(0.2, 0.8, age) : 0.9;
      want.puff = age > 0.35 && age < 0.95 ? 1 : 0;
      want.wide = 1;
      yaw = 0.4;
      now.stride *= exp(-6 * dt);
      now.tilt *= exp(-6 * dt);
      if (age > 0.95 && this.count === 0) {
        this.count = 1;
        this.squirt(false);
        for (let i = 0; i < 8; i++) this.send(i, 'funnel', 0.9, 0.04 * i);
      }
      if (age > 3.3) return this.move(dt);
    }
    // Paint arrives on thrown drops, and leaves by running down the clay.
    // now.copies counts the seconds since the throw.
    this.owed = max(0, this.owed - dt);
    const hid = this.act === 'bloom';
    if (this.owed && !now.copies && (hid || this.act === 'live' || (this.act === 'peel' && this.age > 3))) {
      this.owed = 0;
      this.from = hid ? [now.potX, 2.72, 0.1] : [this.pots[1].x + now.x + 0.1, now.y + 0.1, now.z];
      now.copies = 1e-3;
    }
    if (now.copies > 0) {
      now.copies = min(30, now.copies + dt);
      if (now.run > 0 || (this.act !== 'grand' && now.copies > 8)) {
        // A pool that has not yet soaked away is run into again.
        const pool = this.stain;
        if (!now.run && (pool.at !== this.turn || !pool.wet))
          Object.assign(pool, { at: this.turn, amount: 0 });
        now.run = min(1, now.run + dt / 2.8);
        pool.amount = max(pool.amount, now.run);
        pool.wet = min(1, pool.wet + dt);
        if (now.run === 1) now.copies = now.run = last.run = last.copies = 0;
      }
    }
    // It soaks away in a few seconds.
    if (!now.run) this.stain.wet = max(0, this.stain.wet - dt / 6);
    for (let i = 0; i < cargo.length; i++) this.hops[i] = max(0, this.hops[i] - dt * 2.6);
    // Every arm follows its own clock.
    for (let i = 0; i < 8; i++) {
      const one = this.arm[i];
      one.wait -= dt;
      if (one.wait <= 0) now['k' + i] = min(1, now['k' + i] + dt / one.long);
    }
    const near = (key, goal, rate) => (now[key] += (goal - now[key]) * -Math.expm1(-rate * dt));
    for (const [key, rate] of Object.entries({
      tuck: 5,
      squeeze: 6,
      gx: 7,
      gy: 7,
      wide: 5,
      puff: 9,
      stir: 2,
      lift: 5,
      ghost: 2,
      dusk: 1.5,
    }))
      near(key, want[key], rate);
    if (this.act === 'carry' && this.high !== undefined) {
      const k = clamp((this.age - 11) / 0.34);
      now.lift = this.high * (1 - k * k);
    }
    // The body leaves and lands at an even pace.
    const pace = (key, long) => (now[key] = clamp(now[key] + (Math.sign(want[key] - now[key]) * dt) / long));
    // Startled, it is out in under a second, but it is never simply there.
    pace('q', want.q ? (this.rushed ? 0.95 : 1.3) : 0.7);
    pace('flood', want.flood ? (this.rushed ? 0.8 : 2.2) : 0.7);
    pace('reach', 1.3);
    near('x', at[0], fast);
    near('y', at[1], fast);
    near('z', at[2], fast);
    near('yaw', yaw, 3);
    near('pitch', pitch, 4);
    near('roll', act === 'bloom' || act === 'carry' ? 0 : roll, 3);
    this.blink -= dt;
    if (this.blink < 0 && act !== 'paint') {
      lid = 0;
      if (this.blink < -0.13) this.blink = 1.6 + 2.6 * this.rng();
    }
    near('lid', lid, 24);
    if (this.ink >= 0) {
      this.ink += dt;
      if (this.ink > 6) this.ink = -1;
    }
    const aim = this.shot(),
      slow = this.still ? 0.8 : act === 'live' ? 2.3 : act === 'carry' ? 3 : 1.7;
    ['ex', 'ey', 'ez', 'tx', 'ty', 'tz'].forEach((key, i) => {
      const v = (this.drift ??= {});
      v[key] = (v[key] ?? 0) + dt * (slow * slow * (aim[i] - now[key]) - 2 * slow * (v[key] ?? 0));
      now[key] += dt * v[key];
    });
  }
  // Every arm off the clay at once, in full color.
  burst() {
    for (let i = 0; i < 8; i++)
      if (this.way[i][1] === 'print') this.send(i, 'free', 0.75, 0.02 * ((5 * i) % 8));
    this.enter('peel');
    this.rushed = true;
    this.count = 8;
    this.age = 2.6;
  }
  // Drops of paint thrown at all the other pots, as soon as it is out in the
  // water, or out of the mouth of the pot it is hiding in. Not for long: a throw
  // that late would answer nothing.
  shower() {
    this.owed = 5;
  }
  squirt(all) {
    this.ink = 0;
    this.inkAll = all;
    this.inkOn = all ? 1 : 2;
    const { now } = this;
    this.from = all ? [this.pots[1].x + now.x + 0.1, now.y + 0.1, now.z] : [now.potX + 0.15, 2.72, 0.1];
  }
  // It looks out, sees who is coming, and is a bunch of flowers.
  vase(dt, age, want, tap) {
    const { now } = this;
    const seen = age > 0.05 && age < 1.75,
      peep = age > 5.6 && age < 8.8,
      over = age > 10.4;
    this.height = seen || over ? 2.3 : peep ? 2.17 : 1.25;
    Object.assign(want, {
      squeeze: 1,
      tuck: 1,
      wide: seen && age > 1 ? 1 : peep ? 1 : 0.2,
    });
    now.sharkX = age > 0.9 && age < 11.8 ? -10.5 + 2.15 * (age - 0.9) : -60;
    if (now.sharkX > -59 && this.last.sharkX < -59) this.last.sharkX = now.sharkX;
    want.dusk = age > 1.6 && age < 9.4 ? 0.75 : 0;
    want.gx = clamp(now.sharkX * 0.06, -0.28, 0.28);
    if (this.count < 8 && age > 1.75 && (tap || age > 1.95 + 0.27 * this.count))
      this.send(this.count++, 'bloom', 0.3);
    for (let i = 0; i < 8; i++) {
      const up = this.way[i][1] === 'bloom' && now['k' + i] >= 1 && !over;
      if (up) now['g' + i] = min(1, now['g' + i] + dt / 0.9);
      // The stalks sink back before the arms come out for another purpose.
      else if (over) now['g' + i] = max(0, now['g' + i] - dt / 0.8);
      const open = up && now['g' + i] > 0.7;
      now['b' + i] = clamp(now['b' + i] + (open ? dt / 0.8 : over ? -dt / 0.7 : 0));
    }
    if (over && this.count === 8 && age > 11.1) {
      this.count = 9;
      for (let i = 0; i < 8; i++) this.send(i, 'carry', 1.7, 0.05 * ((3 * i) % 8));
    }
  }
  // The ink has landed. What was in the pot is on the next one.
  move() {
    const { now, last, pots, order } = this;
    this.turn++;
    this.pots = [
      { x: now.potX, kind: pots[1].kind },
      pots[2],
      {
        x: (this.turn + 1) * slot,
        kind: order[(this.turn + 1) % order.length],
        seed: 10 * ((this.turn + 2) % 9),
      },
    ];
    this.trip = 0;
    this.first = false;
    this.dry = 0;
    this.inkOn = 1;
    now.potX = this.pots[1].x;
    now.gait = 0;
    this.walk.set(this.turn);
    Object.assign(now, {
      q: 0,
      flood: 0,
      lift: 0,
      tilt: 0,
      stride: 0,
      squeeze: 0,
      tuck: 0,
      x: 0,
      y: 1.3,
      z: 1.6,
      ghost: 0,
      stir: 0,
      puff: 0,
      lid: 1,
    });
    for (let i = 0; i < 8; i++) {
      this.way[i] = ['free', 'print'];
      now['k' + i] = 1;
      now['g' + i] = now['b' + i] = 0;
    }
    Object.assign(last, now);
    this.enter('paint');
  }
  read(f) {
    const { now, last, out } = this;
    for (const key in now) out[key] = mix(last[key], now[key], f);
    return out;
  }
}
