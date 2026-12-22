import { TAU, clamp, mix, smooth } from '../random.js';
import { sheets } from './ebru-sheets.js';

const { sin, cos, hypot, sqrt, exp } = Math;

// Marbling is a list of maps of the plane. A drop moves the ink around it
// outward without losing any, a comb shears it, a needle drags it along. To know
// the ink at a point, follow the point back through the list until it lies in a
// drop: see traceGLSL. This is the marbler, who only ever writes that list.
export const most = 128;
export const pond = { x: 1.7778, y: 1 };
const rows = 2;
export const kinds = { drop: 0, comb: 1, needle: 2, whirl: 3 };
export const styles = { figure: 8, leaf: 9, eye: 10 };
export const paper = { start: 0.7, down: 2.1, soak: 3.3, peel: 5.3, show: 7.7 };

const settle = (t) => (t >= 1 ? 1 : 1 - exp(-5.2 * t) * (1 - t) * (cos(5 * t) + 0.6 * sin(5 * t)));

export class Marbler {
  // plan: cut, stroke, slant, spacing from the director. samples: drawn from the
  // three learned fields, one row of eight numbers for every drop of a ground.
  constructor(plan, samples, rng, seed = 0) {
    this.plan = plan;
    this.samples = samples;
    this.rng = rng;
    this.ops = [];
    this.data = new Float32Array(most * rows * 4);
    this.ripples = Array.from({ length: 6 }, () => [0, 0, 9, 0]);
    this.floor = new Float32Array(12);
    this.waited = 0;
    this.sheet = 0;
    this.version = 0;
    this.kick = 0;
    this.bed = 0;
    this.time = 0;
    this.hand = 1;
    this.tool = { kind: 'none', x: 0, y: 0, high: 1, angle: 0, pitch: 0.3 };
    this.order = Object.keys(sheets);
    this.next = (seed >>> 2) % this.order.length;
    // Three sheets from this morning hang on the line already.
    this.past = [0, 1, 2].map(() => {
      this.begin(false);
      this.ops = [this.ops, this.ground, this.combs, this.wells, this.strokes, this.eyes].flat();
      for (const op of this.ops) op.t = 1;
      this.sheet++;
      return { data: this.write().slice(), count: this.ops.length };
    });
    this.begin(true);
  }
  begin(first) {
    this.ops = [];
    this.version++;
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
    this.pick();
    // Never open on an empty tray.
    const ready = first ? 34 : 9;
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
      long: 1.45,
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
  pick() {
    this.name = this.order[this.next % this.order.length];
    this.hand = this.rng() < 0.5 ? -1 : 1;
    this.next++;
    const { wells, strokes, eyes } = sheets[this.name],
      h = this.hand;
    this.wells = wells.map(([x, y, r], i) => ({
      kind: 'drop',
      x: h * x,
      y,
      r,
      style: i ? styles.leaf : styles.figure,
      seed: 3 + i,
      bands: 0,
      full: i ? 4 : 8,
      t: 0,
      long: 1,
    }));
    this.strokes = strokes.map(([x, y, u, v, wide]) => ({
      kind: 'needle',
      x: h * x,
      y,
      u: h * u,
      v,
      wide,
      t: 0,
      long: 0.17 + 0.36 * hypot(u, v),
    }));
    this.eyes = eyes.map(([x, y, r]) => ({
      kind: 'drop',
      x: h * x,
      y,
      r,
      style: styles.eye,
      seed: 7,
      bands: 0,
      full: 4,
      t: 0,
      long: 0.4,
    }));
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
    const beat = this.listen(dt, u),
      pace = u.calm ? 0.6 : 1;
    dt *= pace;
    this.time += dt;
    this.since += dt;
    this.waited += dt;
    for (const r of this.ripples) r[2] += dt;
    const back = this.stage === 'unmix';
    for (const op of this.ops) if (op.t < 1 && !back) op.t = Math.min(1, op.t + dt / op.long);
    if (u.rare >= 0 && !this.called) this.wish = true;
    this.called = u.rare >= 0;
    this[this.stage](dt, beat, u);
    if (beat && this.stage === 'alive') this.ripple(this.wells[0].x, this.wells[0].y, 0.35 + 0.5 * this.kick);
    this.handle(dt);
  }
  ready(beat, soon, late) {
    return (beat && this.waited > soon) || this.waited > late;
  }
  pour(dt, beat) {
    if (this.ground.length) {
      if (this.ready(beat, 0.07, 0.19)) this.add(this.ground.shift());
    } else if (this.last.t >= 1) this.enter('rake');
  }
  rake(dt, beat) {
    if (this.last.kind !== 'drop' && this.last.t < 1) return;
    if (!this.combs.length) {
      if (this.waited > 0.1) this.enter('pool');
    } else if (this.combs[0].kind === 'comb' || this.ready(beat, 0.04, 0.16)) this.add(this.combs.shift());
  }
  // One drop falls into the last one, again and again: rings inside rings.
  pool(dt, beat) {
    let open = this.ops.find((op) => this.wells.includes(op) && op.aim < op.full);
    const { last } = this;
    if (!open && this.wells.some((op) => !this.ops.includes(op))) {
      open = this.wells.find((op) => !this.ops.includes(op));
      Object.assign(open, { t: 1, moving: true, amount: 0, aim: 0 });
      if (this.ready(beat, 0.1, 0.45)) this.ops.push(open);
      else return;
    }
    for (const op of this.wells)
      if (op.aim) {
        op.amount += (op.aim - op.amount) * -Math.expm1(-dt * 9);
        if (op.aim === op.full && op.full - op.amount < 0.01)
          Object.assign(op, { amount: op.full, moving: false });
      }
    if (open && this.ready(beat, 0.13, 0.42)) {
      open.aim++;
      this.ripple(open.x, open.y, 1);
      this.waited = 0;
    }
    if (!open && last && !this.wells.some((op) => op.moving)) this.enter('draw');
  }
  draw(dt, beat) {
    const { last } = this;
    if (last.kind === 'needle' && last.t < 1) return;
    if (this.strokes.length) {
      // The beat calls for the next stroke, or the hand goes on by itself.
      if (this.ready(beat, 0.03, last.kind === 'needle' ? 0.12 : 0.35)) this.add(this.strokes.shift());
    } else if (this.ready(beat, 0.2, 0.5)) this.enter('open');
  }
  open(dt, beat) {
    if (this.eyes.length) {
      if (this.ready(beat, 0.1, 0.4)) this.add(this.eyes.shift());
    } else if (this.last.t >= 1) this.enter('alive');
  }
  alive() {
    if (this.wish && this.since > 1.6) {
      this.wish = false;
      this.enter('unmix');
    } else if (this.since > (this.wish ? 1.6 : 4.4)) this.enter('lift');
  }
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
    const old = this.wells,
      at = this.ops.length - old.length;
    this.ops.length = at;
    this.pick();
    // Only a sheet with one pool can follow on from another.
    while (this.wells.length > old.length) this.pick();
    this.ops.push(...this.wells);
    this.wells.forEach((op, i) =>
      Object.assign(op, {
        t: 1,
        moving: true,
        amount: op.full,
        aim: op.full,
        from: [old[i].x, old[i].y, old[i].r],
        to: [op.x, op.y, op.r],
      }),
    );
    this.enter('shift');
  }
  shift() {
    const k = smooth(0, 0.8, this.since);
    for (const op of this.wells) {
      [op.x, op.y, op.r] = op.from.map((v, i) => mix(v, op.to[i], k));
      if (k >= 1) op.moving = false;
    }
    if (k >= 1) this.enter('draw');
  }
  lift() {
    if (this.since > paper.peel - 1.9 && !this.lifted) {
      // The tray is made ready under the paper, where nobody sees it.
      this.lifted = true;
      this.sheet++;
      const { stage, since } = this;
      this.begin(false);
      this.enter(stage);
      this.since = since;
    }
    if (this.lifted && this.since > paper.peel + 0.2 && this.ground.length && this.waited > 0.24)
      this.add(this.ground.shift());
    if (this.since > paper.show + 0.9) {
      this.lifted = false;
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
        data.set([op.style, op.seed, amount, 0], b);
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
