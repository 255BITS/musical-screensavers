import { TAU, clamp, mix, smooth } from '../random.js';
import { sheets } from './ebru-sheets.js';
import { grounds } from './ebru-inks.js';

const { sin, cos, hypot, sqrt, exp, floor, abs } = Math;

// Marbling is a list of maps of the plane. A drop moves the ink around it
// outward without losing any, a comb shears it, a needle drags it along. To know
// the ink at a point, follow the point back through the list until it lies in a
// drop: see traceGLSL. This is the marbler, who only ever writes that list.
export const most = 128;
export const pond = { x: 1.7778, y: 1 };
const rows = 2;
export const kinds = { drop: 0, comb: 1, needle: 2, whirl: 3 };
export const styles = { figure: 8, eye: 9 };
export const paper = { start: 0.5, down: 1.7, soak: 2.7, peel: 4.4, show: 6.3, hung: 7.3 };

const settle = (t) => (t >= 1 ? 1 : 1 - exp(-5.2 * t) * (1 - t) * (cos(5 * t) + 0.6 * sin(5 * t)));

export class Marbler {
  // plan: cut, stroke, slant, spacing from the director. samples: drawn from the
  // three learned fields, one row of eight numbers for every drop of a ground.
  constructor(plan, samples, rng, seed = 0) {
    this.seed = seed >>> 0;
    this.plan = plan;
    this.samples = samples;
    this.rng = rng;
    this.ops = [];
    this.data = new Float32Array(most * rows * 4);
    this.ripples = Array.from({ length: 6 }, () => [0, 0, 9, 0]);
    this.floor = new Float32Array(12);
    this.waited = 0;
    this.lately = grounds.map((_, i) => (i + (seed >>> 3)) % grounds.length);
    this.sheet = 0;
    this.version = 0;
    this.kick = 0;
    this.bed = 0;
    this.time = 0;
    this.hand = 1;
    this.tool = { kind: 'none', x: 0, y: 0, high: 1, angle: 0, pitch: 0.3 };
    this.order = Object.keys(sheets);
    this.next = (seed >>> 2) % this.order.length;
    // Which way the animals look: 1 as they were drawn, -1 the other way.
    this.hand = seed & 32 ? 1 : -1;
    // Three sheets from this morning hang on the line already.
    this.past = [0, 1, 2].map((slot) => {
      const set = (slot + (seed >>> 6)) % 4;
      this.begin(false, set, slot === 1 ? this.hand : slot - 1);
      this.ops = [this.ops, this.ground, this.combs, this.wells, this.strokes, this.eyes].flat();
      for (const op of this.ops) op.t = 1;
      this.sheet++;
      const { ink, name, hand } = this;
      return { data: this.write().slice(), count: this.ops.length, ink, name, hand, set };
    });
    // The first to jump is the one that has the longest way to run.
    this.start = seed & 32 ? 2 : 0;
    this.begin(true, this.past[this.start].set, this.start - 1);
  }
  // set: the inks of the animal that will jump into this sheet.
  // They look left and right in turn, so that every end of the line gets a new sheet.
  begin(first, set, hand = -this.hand) {
    this.ops = [];
    this.version++;
    this.set = set;
    this.count = 1;
    const fit = grounds.flatMap((g, i) => (g.under.includes(set) ? [i] : []));
    // The one that has not been there for the longest time.
    this.ink = fit.sort((a, b) => this.lately.indexOf(a) - this.lately.indexOf(b))[0];
    this.lately = [...this.lately.filter((i) => i !== this.ink), this.ink];
    this.ground = [];
    const { samples, rng, plan } = this,
      shift = this.sheet * 7;
    // Lay the drops on a loose grid, in a shuffled order, so that they fill the tray.
    const places = [];
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 8; i++) places.push([(i + (j % 2 ? 0.75 : 0.25)) / 8, (j + 0.5) / 5]);
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [places[i], places[j]] = [places[j], places[i]];
    }
    places.forEach(([u, v], i) => {
      const s = samples[(i + shift) % samples.length];
      const style = (i + Math.floor(2 + 1.4 * s[3])) % 4;
      this.ground.push({
        kind: 'drop',
        x: (2 * u - 1) * 1.8 + 0.13 * s[0],
        y: (2 * v - 1) * 1.02 + 0.1 * s[1],
        r: 0.25 + 0.05 * clamp(s[2], -1.4, 1.4) + 0.09 * (i % 3 === 0) - 0.07 * (style === 3),
        style,
        seed: rng() * 40,
        bands: 1 + ((i * 3 + shift) % 5),
        t: 0,
        long: 0.62,
      });
    });
    this.combs = this.patterns(plan, (plan.cut + 3 + this.sheet) % 3);
    this.hand = hand;
    this.pick();
    // Never open on an empty tray.
    const ready = first ? 40 : 9;
    for (const op of this.ground.splice(0, ready)) this.ops.push({ ...op, t: 1 });
    this.enter('pour');
  }
  patterns({ stroke, slant, spacing }, cut) {
    const comb = (angle, pitch, reach, sharp, phase) => ({
      kind: 'comb',
      angle,
      freq: TAU / pitch,
      reach,
      sharp,
      phase,
      t: 0,
      long: 1.2,
    });
    const tilt = 0.12 * clamp(slant, -1, 1),
      pitch = 0.36 / spacing;
    if (cut === 0) {
      // Nightingale's nests: a needle winds each one up from its middle.
      return Array.from({ length: 8 }, (_, i) => {
        const j = stroke > 0 ? i : 7 - i;
        return {
          kind: 'whirl',
          x: -1.34 + 0.9 * (j >> 1) + (j & 1 ? 0.0 : 0.22),
          y: j & 1 ? -0.47 : 0.49,
          r: 0.34,
          turn: (i % 2 ? 1 : -1) * 5.4 * stroke,
          t: 0,
          long: 0.44,
        };
      });
    }
    // There and back: the comb goes down the sheet, then across it.
    if (cut === 2)
      return [
        comb((stroke * TAU) / 4 + tilt, pitch, 0.42, 5, 0),
        comb(tilt, pitch * 0.8, 0.3, 5, 1),
        comb(tilt + TAU / 2, pitch * 0.8, 0.3, 5, 1 + TAU / 2),
      ];
    return [
      comb((stroke * TAU) / 4 + 3 * tilt, 0.62 / spacing, 0.5, 3, 0.4),
      comb((-stroke * TAU) / 4 + 3 * tilt, 0.155, 0.2, 6, 0),
    ];
  }
  pick(name = this.order[this.next++ % this.order.length]) {
    this.name = name;
    const { well, strokes, eyes } = sheets[name],
      h = this.hand;
    this.well = [h * well[0], well[1], well[2]];
    this.wells = [this.pool(this.well, this.set, 8, 1)];
    this.strokes = strokes.map(([x, y, u, v, wide]) => ({
      kind: 'needle',
      x: h * x,
      y,
      u: h * u,
      v,
      wide,
      t: 0,
      long: 0.13 + 0.3 * hypot(u, v),
    }));
    this.eyes = eyes.map(([x, y, r]) => ({
      kind: 'drop',
      x: h * x,
      y,
      r,
      style: styles.eye,
      set: this.set,
      seed: 7,
      bands: 0,
      full: 4,
      t: 0,
      long: 0.4,
    }));
  }
  // A drop in which rings open, one inside the other.
  pool([x, y, r], set, full, share) {
    return {
      kind: 'drop',
      x,
      y,
      r: r * sqrt(share),
      style: styles.figure,
      set,
      seed: 3,
      bands: 0,
      full,
      t: 1,
      long: 1,
    };
  }
  enter(stage) {
    this.stage = stage;
    this.since = 0;
    this.waited = 0;
  }
  ripple(x, y, force) {
    this.ripples.pop();
    this.ripples.unshift([x, y, 0, force]);
  }
  add(op) {
    this.ops.push(op);
    if (op.kind === 'drop') this.ripple(op.x, op.y, op.r > 0.1 ? 1 : 0.5);
    this.waited = 0;
  }
  get last() {
    return this.ops[this.ops.length - 1];
  }
  // How many operations at the start of the list will not change any more.
  get done() {
    const i = this.ops.findIndex((op) => op.t < 1 || op.moving);
    return i < 0 ? this.ops.length : i;
  }
  listen(dt, { attacks, punch }) {
    let beat = 0;
    for (let i = 0; i < 12; i++) {
      const rise = attacks[i] - this.floor[i];
      if (rise > 0.2) beat = Math.max(beat, rise);
      this.floor[i] += rise * -Math.expm1(-dt * (rise > 0 ? 20 : 7));
    }
    const hit = Math.max(0, punch[0] - this.bed);
    this.bed += (punch[0] - this.bed) * -Math.expm1(-dt * 3.4);
    this.kick += (hit - this.kick) * -Math.expm1(-dt * (hit > this.kick ? 34 : 5));
    return beat || hit > 0.14;
  }
  step(dt, u) {
    this.dt = dt;
    const beat = (this.beat = this.listen(dt, u)),
      pace = u.calm ? 0.6 : 1;
    dt *= pace;
    this.time += dt;
    this.since += dt;
    this.waited += dt;
    for (const r of this.ripples) r[2] += dt;
    const back = this.stage === 'unmix';
    for (const op of this.ops) if (op.t < 1 && !back) op.t = Math.min(1, op.t + dt / op.long);
    this[this.stage](dt, beat, u);
    if (beat && this.stage === 'alive') this.ripple(this.well[0], this.well[1], 0.35 + 0.5 * this.kick);
    this.handle(dt);
  }
  ready(beat, soon, late) {
    return (beat && this.waited > soon) || this.waited > late;
  }
  pour(dt, beat) {
    if (this.ground.length) {
      if (this.ready(beat, 0.05, 0.13)) this.add(this.ground.shift());
    } else if (this.last.t >= 1) this.enter('rake');
  }
  rake(dt, beat) {
    if (this.last.kind !== 'drop' && this.last.t < 1) return;
    if (!this.combs.length) {
      if (this.waited > 0.1) this.enter('wait');
    } else if (this.combs[0].kind === 'comb' || this.ready(beat, 0.04, 0.16)) this.add(this.combs.shift());
  }
  // An animal jumps in, and its ink opens on the water as rings inside rings.
  wait() {}
  // All of them jump, and together they make the great horse.
  gather(count) {
    this.set = 4;
    this.grand = true;
    this.pick('horse');
    this.count = count;
  }
  land(set) {
    if (this.stage === 'wait') this.wells = [];
    const { well, count } = this,
      k = this.wells.length;
    const op = this.pool(well, set, count > 1 ? 3 : 8, 1 / count);
    Object.assign(op, { moving: true, amount: 0, aim: 0, age: -0.12 * k });
    this.wells.push(op);
    this.ops.push(op);
    this.enter('sink');
  }
  sink(dt, beat) {
    for (const op of this.wells) {
      if (!op.moving) continue;
      op.age += dt;
      const aim = Math.min(op.full, floor(op.age / 0.13));
      if (aim > op.aim) {
        op.aim = aim;
        this.ripple(op.x, op.y, aim === 1 ? 1.5 : 0.8);
      }
      op.amount += (op.aim - op.amount) * -Math.expm1(-dt * 9);
      if (op.aim === op.full && op.full - op.amount < 0.02)
        Object.assign(op, { amount: op.full, moving: false });
    }
    if (
      this.wells.length === this.count &&
      !this.wells.some((op) => op.moving) &&
      this.ready(beat, 0.05, 0.3)
    )
      this.enter('draw');
  }
  draw(dt, beat) {
    const { last } = this,
      { strokes } = this;
    // Short touches near the end run into one another.
    const free = last.kind !== 'needle' || last.t >= (strokes.length < 30 && last.long < 0.2 ? 0.35 : 0.86);
    if (!free) return;
    if (strokes.length) {
      // The beat calls for the next stroke, or the hand goes on by itself.
      if (this.ready(beat, 0, last.kind === 'needle' ? 0.05 : 0.3)) this.add(strokes.shift());
    } else if (last.t >= 1 && this.ready(beat, 0.2, 0.45)) this.enter('open');
  }
  open(dt, beat) {
    if (this.eyes.length) {
      if (this.ready(beat, 0.1, 0.4)) this.add(this.eyes.shift());
    } else if (this.last.t >= 1) this.enter('alive');
  }
  alive() {
    // On every second sheet the first drawing is only a try.
    if (this.since < 2.6) return;
    if (this.grand) return this.enter('rise');
    const again = this.sheet % 2 === 0 && !this.again;
    this.again = again;
    this.enter(again ? 'unmix' : 'lift');
  }
  // The figure stands up from the water: see Troupe.
  rise() {}
  // Honey does this too: take back every stroke in the opposite order, and what
  // was mixed is as it was. Then the same rings become something else.
  unmix(dt) {
    let left = dt * (0.75 + 1.5 * smooth(0, 1.4, this.since));
    while (left > 0) {
      const { last } = this;
      if (!last || this.wells.includes(last)) break;
      const some = Math.min(left, last.t * last.long);
      last.t -= some / last.long;
      left -= some;
      if (last.t <= 1e-4) this.ops.pop();
    }
    if (!this.wells.includes(this.last)) return;
    this.held = (this.held ?? 0) + dt;
    if (this.held < 0.7) return;
    this.held = 0;
    this.change();
  }
  change() {
    const old = this.well,
      { wells } = this;
    this.pick();
    this.wells = wells;
    const from = wells.map((op) => op.r);
    this.slide = { old, from, ratio: this.well[2] / old[2] };
    for (const op of wells) op.moving = true;
    this.enter('shift');
  }
  shift() {
    const k = smooth(0, 0.8, this.since),
      { old, from, ratio } = this.slide;
    this.wells.forEach((op, i) => {
      op.x = mix(old[0], this.well[0], k);
      op.y = mix(old[1], this.well[1], k);
      op.r = from[i] * mix(1, ratio, k);
      if (k >= 1) op.moving = false;
    });
    if (k >= 1) this.enter('draw');
  }
  lift() {
    if (this.since > paper.peel - 1.7 && !this.lifted) {
      // The tray is made ready under the paper, where nobody sees it.
      this.lifted = true;
      this.sheet++;
      const { stage, since } = this;
      this.begin(false, this.wells.length > 1 ? 4 : this.set);
      this.enter(stage);
      this.since = since;
    }
    if (this.lifted && this.since > paper.peel + 0.2 && this.ground.length && this.waited > 0.17)
      this.add(this.ground.shift());
    if (this.since > paper.hung) {
      this.lifted = this.grand = false;
      this.enter(this.ground.length ? 'pour' : 'rake');
    }
  }
  // Where the tool is that the hand holds.
  handle(dt) {
    const { tool, last, stage } = this;
    let kind = 'none',
      x = 0.3,
      y = -0.4,
      high = 0.5;
    if (last && last.kind !== 'drop' && last.t < 1 && stage !== 'lift') {
      kind = last.kind === 'comb' ? 'comb' : 'needle';
      high = 0;
      if (last.kind === 'needle') {
        x = last.x - last.u * (1 - last.t);
        y = last.y - last.v * (1 - last.t);
      } else if (last.kind === 'whirl') {
        const a = last.turn * last.t * 2.2;
        x = last.x + 0.17 * last.t * cos(a);
        y = last.y + 0.17 * last.t * sin(a);
      } else {
        tool.angle = last.angle;
        tool.pitch = TAU / last.freq;
        tool.phase = last.phase / last.freq;
        x = reach(last);
        y = 0;
        // Over the rim, not through it.
        const edge = abs(cos(last.angle)) > 0.5 ? 1.7 : 0.94,
          over = abs(x) - edge;
        high = 0.34 * smooth(0, 0.16, over);
        x = clamp(x, -edge - 0.3, edge + 0.3);
      }
    } else if (stage === 'draw' && this.strokes.length) {
      kind = 'needle';
      const s = this.strokes[0];
      x = s.x - s.u;
      y = s.y - s.v;
      high = 0.05;
    }
    if (kind !== tool.kind) {
      if (tool.high < 0.45 && tool.kind !== 'none') {
        // Take the old tool away first.
        tool.high = Math.min(0.5, tool.high + 3.2 * dt);
        return;
      }
      Object.assign(tool, { kind, x, y, high: kind === 'comb' ? 0 : 0.5 });
      return;
    }
    const quick = kind === 'needle' ? -Math.expm1(-dt * (high ? 16 : 60)) : 1;
    tool.x += (x - tool.x) * quick;
    tool.y += (y - tool.y) * quick;
    tool.high += (high - tool.high) * -Math.expm1(-dt * 16);
  }
  // Numbers for traceGLSL. late: how much of the last step has not happened yet.
  write(late = 0) {
    const { data } = this;
    this.ops.forEach((op, k) => {
      const t = op.t >= 1 ? 1 : Math.max(0, op.t - (this.stage === 'unmix' ? 0 : (late * this.dt) / op.long));
      const a = 4 * k,
        b = a + 4 * most;
      data[a] = kinds[op.kind];
      if (op.kind === 'drop') {
        const amount = op.full ? (op.amount ?? op.full * settle(t)) : op.bands;
        data.set([op.x, op.y, op.r * sqrt(op.full ? amount / op.full : settle(t))], a + 1);
        data.set([op.style, op.seed, amount, op.set ?? 0], b);
      } else if (op.kind === 'comb') {
        data.set([cos(op.angle), sin(op.angle), op.reach], a + 1);
        data.set([op.freq, op.phase, op.sharp, reach({ ...op, t })], b);
      } else if (op.kind === 'needle') {
        // Quick in the middle, slow where it is put down and taken up.
        const s = t * t * (3 - 2 * t),
          back = 1 - s;
        data.set([op.x - op.u * back, op.y - op.v * back, op.wide], a + 1);
        data.set([op.u * s, op.v * s, 0, 0], b);
      } else {
        data.set([op.x, op.y, op.r], a + 1);
        data.set([op.turn * t * t * (3 - 2 * t), 0, 0, 0], b);
      }
    });
    return data;
  }
}
// How far a comb has come along its way.
function reach(op) {
  return mix(-2.2, 2.5, op.t);
}
