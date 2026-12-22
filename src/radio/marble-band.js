import { TAU, clamp, mix, smooth } from '../random.js';
import { drawSilhouette } from './wonders/silhouette.js';

const { sin, cos, abs, hypot, PI, exp } = Math;

// The bed: small marbles in rows, as close as they go. Each has a dark side and
// a bright one, so a marble that has rolled half a turn is a dot of a picture.
export const columns = 73,
  lines = 45,
  pitch = 0.165;
export const bed = { x: (columns * pitch) / 2, z: (lines * pitch * 0.866) / 2 };
export const seat = (i) => {
  const row = Math.floor(i / columns),
    column = i % columns;
  return [
    (column - (columns - 1) / 2 + (row & 1 ? 0.25 : -0.25)) * pitch,
    (row - (lines - 1) / 2) * pitch * 0.8660254,
  ];
};
const count = columns * lines;

// The instruments. x, height of the skin, z, radius.
export const drums = [
  [0, 0.86, -5.15, 1.32],
  [-2.55, 1.12, -4.75, 0.86],
  [2.5, 1.2, -4.8, 0.76],
  [4.75, 0.8, -4.45, 1.0],
  [-4.6, 1.72, -4.5, 0.72],
  [-1.5, 2.36, -6.3, 0.92],
  [1.75, 2.62, -6.4, 0.98],
];
// Twelve bars of a vibraphone, six on either side, one for every band.
export const bars = Array.from({ length: 12 }, (_, i) => {
  const side = i < 6 ? -1 : 1,
    k = i % 6;
  return [side * 7.0, 0.56 + 0.035 * k, 2.35 - 0.86 * k, 1.05 - 0.06 * k];
});
export const pads = drums.concat(bars);
const voices = [
  { pads: [0, 3, 0, 2], balls: 2 },
  { pads: [1, 2, 1, 3], balls: 3 },
  { pads: [4, 5, 6, 5], balls: 3 },
  { pads: null, balls: 4 },
];
export const flyers = 12,
  rollers = 5;
const ball = 0.24,
  pen = 0.31;

// What the marbles draw. How each one moves is a bend of the picture.
const shows = {
  moth: {
    size: 1,
    move: (x, y, t, hit) => [x / (0.42 + 0.58 * abs(cos(2.6 * t)) + 0.1 * hit), y - 0.1 * sin(5.2 * t)],
  },
  whale: {
    size: 0.92,
    move: (x, y, t, hit) => [x, y - (0.1 + 0.08 * hit) * sin(2.4 * x - 2.6 * t) * (1 - 0.55 * x)],
  },
  crab: {
    size: 1,
    move: (x, y, t, hit) => [
      x - 0.32 * sin(1.3 * t),
      y + 0.09 * abs(sin(9 * x + 7 * t)) * (y < -0.3) - 0.12 * hit * (y > 0.2) * abs(x),
    ],
  },
  luckycat: {
    size: 1.02,
    move: (x, y, t, hit) => [
      x - 0.22 * hit * smooth(0.45, 0.6, x) * smooth(-0.2, 0.5, y),
      y + 0.05 * sin(2.2 * t) * (abs(x) < 0.5 && y > 0.2),
    ],
  },
  hare: {
    size: 0.95,
    move: (x, y, t, hit) => {
      const a = 0.13 * sin(5 * t),
        c = cos(a),
        s = sin(a);
      return [x * c - y * s, x * s + y * c - 0.2 * abs(sin(2.5 * t)) * (0.6 + hit) + 0.1];
    },
  },
  turtle: {
    size: 0.95,
    move: (x, y, t, hit) => {
      const s = (0.12 + 0.12 * hit) * sin(2.4 * t) * smooth(0.35, 0.9, abs(y));
      return [x + s, y];
    },
  },
};
const gait = ['steeda', 'steedb', 'steedc', 'steedd'];

// Is this point in the figure? A row lists where the outline is crossed.
function inside(rows, x, y) {
  const r = Math.floor((0.5 + 0.5 * y) * rows.length);
  if (r < 0 || r >= rows.length) return false;
  let n = 0;
  for (const cross of rows[r]) if (cross < x) n++;
  return n % 2 === 1;
}

// Every ball has its own place on a pad, so two can wait on one.
export function spot({ tint }, pad) {
  const [x, y, z, size] = pads[pad],
    turn = tint * 40;
  return [x + 0.24 * size * cos(turn), y + ball, z + 0.24 * Math.min(size, 0.9) * sin(turn)];
}

export class Band {
  constructor(nets, design, rng, samples) {
    this.nets = nets;
    this.rng = rng;
    this.samples = samples;
    // rolled, how far it means to roll, hop, spark
    this.marbles = new Float32Array(4 * count);
    this.state = new Float32Array(4 * count);
    this.old = new Float32Array(4 * count);
    this.goal = new Uint8Array(count);
    this.touched = new Uint8Array(count);
    this.seats = Array.from({ length: count }, (_, i) => seat(i));
    this.hits = new Float32Array(pads.length);
    this.floor = new Float32Array(12);
    this.rested = new Float32Array(12).fill(1);
    this.order = Object.keys(shows);
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    this.hand = design[8] < 0 ? -1 : 1;
    this.lively = 1 + 0.25 * clamp(design[4], -1, 1);
    this.drawn = {};
    this.wanted = [this.order[0], this.order[1], ...gait, ...this.order.slice(2)];
    while (!this.drawn[this.order[0]]) this.sketch();
    this.time = 0;
    this.shown = 0;
    this.stage = 'draw';
    this.since = 0;
    this.gallop = 0;
    this.beats = 0;
    this.bed = 0;
    this.kick = 0;
    this.waves = [];
    this.view = 0;
    this.voices = voices.map(({ pads: list, balls }, v) => ({
      pads: list,
      long: 0.5,
      waited: 0.5,
      turn: 0,
      balls: Array.from({ length: balls }, (_, i) => this.flyer(v, i)),
    }));
    this.air = this.voices.flatMap(({ balls }) => balls);
    this.pens = Array.from({ length: rollers }, (_, i) => {
      const a = samples[i];
      return {
        x: (i - 2) * 2.1 + 0.3 * a[0],
        z: (i % 2 ? 1 : -1) * 1.5 + 0.4 * a[1],
        u: sin(3 * a[2]),
        v: cos(3 * a[2]),
        target: -1,
        spin: [1, 0, 0, 0],
        roll: 0,
      };
    });
    this.places = new Float32Array(4 * (flyers + rollers));
    this.placesOld = this.places.slice();
    this.write();
    this.placesOld.set(this.places);
    this.aim();
  }
  flyer(v, i) {
    const list = voices[v].pads ?? [7 + 3 * i, 8 + 3 * i];
    const at = list[i % list.length];
    return { from: at, to: at, u: 1, long: 0.5, high: 0.2, rest: 1, tint: (v + 0.3 * i) / 4.2, arc: 0 };
  }
  // Read one figure a little further out of its generator.
  sketch() {
    if (!this.pencil && this.wanted.length)
      this.pencil = [this.wanted[0], drawSilhouette(this.nets[this.wanted[0]])];
    if (!this.pencil) return;
    const { done, value } = this.pencil[1].next();
    if (!done) return;
    this.drawn[this.pencil[0]] = value;
    this.wanted.shift();
    this.pencil = null;
  }
  // Which side every marble should show now.
  aim(hit = 0) {
    const { goal, seats } = this;
    let rows, move, size, name;
    if (this.stage === 'gallop') {
      name = gait[this.gallop % 4];
      size = 0.94;
      rows = this.drawn[name];
      const up = 0.05 * sin((this.gallop % 4) * 1.6);
      move = (x, y) => [x, y - up];
    } else {
      name = this.order[this.shown % this.order.length];
      rows = this.drawn[name];
      ({ move, size } = shows[name]);
    }
    if (!rows) return false;
    const t = this.stage === 'live' ? this.since : 0,
      scale = 1 / (bed.z * 0.94 * size);
    for (let i = 0; i < count; i++) {
      const [x, z] = seats[i];
      const [a, b] = move(x * scale, -z * scale, t, hit);
      goal[i] = inside(rows, a, b) ? 1 : 0;
    }
    return true;
  }
  strike(pad, force) {
    this.hits[pad] = Math.max(this.hits[pad], force);
    if (pad < 7) this.waves.push({ x: pads[pad][0], z: -bed.z, at: 0, force: force * (pad ? 0.6 : 1) });
  }
  launch(v, force, pad) {
    const voice = this.voices[v];
    // How long until the next one? As long as since the last, or twice that.
    voice.long = mix(voice.long, clamp(voice.waited, 0.2, 1.4), 0.5);
    voice.waited = 0;
    const free =
      voice.balls
        .filter((b) => b.u > 0.72)
        .sort((a, b) => b.u - a.u || b.rest - a.rest)
        .find((b) => pad === undefined || b.to === pad) ?? voice.balls.find((b) => b.u > 0.72);
    const from = free?.to ?? pad ?? voice.pads[voice.turn % voice.pads.length];
    this.strike(pad ?? from, force);
    if (!free) return;
    voice.turn++;
    let to;
    if (voice.pads) to = voice.pads[voice.turn % voice.pads.length];
    else to = 7 + ((from - 7 + (this.rng() < 0.45 ? 6 : 1 + Math.floor(this.rng() * 3))) % 12);
    if (to === from)
      to = voice.pads ? voice.pads[(voice.turn + 1) % voice.pads.length] : 7 + ((from - 6) % 12);
    let long = voice.long;
    const far = hypot(pads[from][0] - pads[to][0], pads[from][2] - pads[to][2]);
    while (long < 0.34 + 0.05 * far) long += voice.long;
    Object.assign(free, {
      from,
      to,
      u: 0,
      long,
      high: 0.45 + 2.3 * long * long * this.lively,
      rest: 0,
      arc: 1,
    });
  }
  step(dt, { attacks, punch, rare, calm }) {
    this.old.set(this.state);
    this.placesOld.set(this.places);
    this.time += dt;
    this.since += dt;
    this.sketch();
    for (let i = 0; i < this.hits.length; i++) this.hits[i] *= exp(-dt * 5.2);
    for (const voice of this.voices) voice.waited += dt;
    // A note is a rise of its band above what has been going on in it.
    const fresh = [];
    for (let i = 0; i < 12; i++) {
      this.rested[i] += dt;
      if (attacks[i] - this.floor[i] > 0.2 && this.rested[i] > 0.17) {
        fresh.push([attacks[i] - this.floor[i], i]);
        this.rested[i] = 0;
      }
      this.floor[i] +=
        (attacks[i] - this.floor[i]) * -Math.expm1(-dt * (attacks[i] > this.floor[i] ? 20 : 7));
    }
    const loudest = (a, b) => fresh.reduce((m, [f, i]) => (i >= a && i < b ? Math.max(m, f) : m), 0);
    const kick = loudest(0, 3),
      snare = loudest(3, 8),
      hat = loudest(8, 12);
    if (kick) this.launch(0, clamp(0.5 + kick));
    if (snare) this.launch(1, clamp(0.45 + snare));
    if (hat) this.launch(2, clamp(0.45 + hat));
    fresh.sort((a, b) => b[0] - a[0]);
    for (const [force, i] of fresh.slice(0, 2)) this.launch(3, clamp(0.4 + force), 7 + i);
    for (const b of this.air) {
      b.u += dt / b.long;
      if (b.u >= 1) {
        if (!b.rest) this.hits[b.to] = Math.max(this.hits[b.to], 0.45);
        b.rest += dt;
      }
      b.arc *= exp(-dt * (b.u < 1 ? 0.2 : 3.4));
    }
    const hit = Math.max(0, punch[0] - this.bed);
    this.bed += (punch[0] - this.bed) * -Math.expm1(-dt * 3.4);
    this.kick += (hit - this.kick) * -Math.expm1(-dt * (hit > this.kick ? 36 : 6));
    this.perform(dt, kick || hit > 0.14, rare, calm);
    this.roll(dt, calm);
    this.turnOver(dt);
    this.write();
  }
  // Draw something, let it live, wipe it away.
  perform(dt, beat, rare, calm) {
    if (rare >= 0 && this.stage !== 'gallop' && gait.every((name) => this.drawn[name])) {
      this.stage = 'gallop';
      this.since = 0;
      this.paced = 0;
    }
    let high = 0;
    if (this.stage === 'draw') {
      const left = this.goal.reduce((n, g, i) => n + (g && !this.touched[i] ? 1 : 0), 0),
        all = this.goal.reduce((n, g) => n + g, 0);
      this.done = 1 - left / Math.max(1, all);
      high = smooth(0.45, 0.95, this.done);
      if (this.done > 0.985 || this.since > 15) {
        this.stage = 'live';
        this.since = 0;
        this.pulse = { x: 0, z: 0, at: 0 };
      }
    } else if (this.stage === 'live') {
      this.aim(this.kick);
      high = 1;
      if (this.since > 7.5) this.wipe();
    } else if (this.stage === 'gallop') {
      this.paced += dt;
      // Four strides to a bar. A beat may bring the next one forward.
      if (this.paced > (calm ? 0.45 : 0.24) || (beat && this.paced > 0.15)) {
        this.gallop++;
        this.paced = 0;
      }
      this.aim();
      high = 1;
      if (rare < 0) this.wipe();
    } else {
      high = 1 - smooth(0.3, 1, this.since);
      if (this.since > 1.5) {
        this.stage = 'draw';
        this.since = 0;
        this.shown++;
        this.touched.fill(0);
        this.aim();
      }
    }
    this.view += (high - this.view) * -Math.expm1(-dt * 1.15);
  }
  wipe() {
    this.stage = 'wipe';
    this.since = 0;
    this.goal.fill(0);
  }
  roll(dt, calm) {
    const { pens, seats, goal, touched } = this;
    for (const [n, p] of pens.entries()) {
      if (this.stage === 'draw') {
        // Go to a dot that is missing, near by and more or less straight on.
        if (p.target < 0 || touched[p.target]) {
          let best = Infinity;
          p.target = -1;
          for (let i = (n * 7) % 3; i < count; i += 3) {
            if (!goal[i] || touched[i]) continue;
            const dx = seats[i][0] - p.x,
              dz = seats[i][1] - p.z,
              d = hypot(dx, dz);
            let cost = d - (0.55 * (dx * p.u + dz * p.v)) / Math.max(0.2, hypot(p.u, p.v));
            for (const q of pens)
              if (q !== p && q.target >= 0)
                cost +=
                  1.6 * exp(-2 * hypot(seats[i][0] - seats[q.target][0], seats[i][1] - seats[q.target][1]));
            if (cost < best) {
              best = cost;
              p.target = i;
            }
          }
        }
      } else p.target = -1;
      let ax, az;
      if (p.target >= 0) {
        ax = seats[p.target][0] - p.x;
        az = seats[p.target][1] - p.z;
      } else {
        // Nothing to do: go round the edge and watch.
        const a = 0.22 * this.time * this.hand + (n * TAU) / rollers;
        ax = 5.55 * cos(a) - p.x;
        az = 2.92 * sin(a) - p.z;
      }
      const d = Math.max(0.05, hypot(ax, az));
      const pace = (calm ? 1.2 : 2.5 + 2.6 * this.kick) * (p.target >= 0 ? 1 : 0.8 * Math.min(1, d));
      const grip = -Math.expm1(-dt * 6.5);
      p.u += ((ax / d) * pace - p.u) * grip;
      p.v += ((az / d) * pace - p.v) * grip;
      for (const q of pens) {
        const dx = p.x - q.x,
          dz = p.z - q.z,
          r = hypot(dx, dz);
        if (q === p || r >= 2 * pen) continue;
        const push = (2 * pen - r) / Math.max(r, 0.01);
        p.x += 0.5 * push * dx;
        p.z += 0.5 * push * dz;
      }
      p.x = clamp(p.x + p.u * dt, pen - bed.x, bed.x - pen);
      p.z = clamp(p.z + p.v * dt, pen - bed.z, bed.z - pen);
      p.roll += (hypot(p.u, p.v) * dt) / pen;
      if (this.stage !== 'draw') continue;
      for (let i = 0; i < count; i++) {
        const dx = seats[i][0] - p.x,
          dz = seats[i][1] - p.z;
        if (dx * dx + dz * dz > 0.062) continue;
        if (!touched[i]) this.marbles[4 * i + 3] = 1;
        touched[i] = 1;
      }
    }
  }
  turnOver(dt) {
    const { marbles, goal, touched, seats, state, stage } = this;
    for (const wave of this.waves) wave.at += 7.5 * dt;
    this.waves = this.waves.filter(({ at }) => at < 9);
    if (this.pulse && (this.pulse.at += dt * 9) > 9) this.pulse = null;
    for (let i = 0; i < count; i++) {
      const k = 4 * i,
        [x, z] = seats[i];
      let want = goal[i] && (stage !== 'draw' || touched[i]) ? 1 : 0;
      // A wipe goes over the bed from one side to the other.
      if (stage === 'wipe')
        want = (0.5 + (0.5 * this.hand * x) / bed.x) * 1.1 > this.since ? marbles[k + 1] : 0;
      marbles[k + 1] = want;
      const speed = dt * (stage === 'gallop' ? 26 : stage === 'live' ? 17 : 9);
      marbles[k] += clamp(want * PI - marbles[k], -speed, speed);
      let hop = 0;
      for (const wave of this.waves) {
        const d = hypot(x - wave.x, z - wave.z) - wave.at;
        if (abs(d) < 0.7) hop += wave.force * exp(-9 * d * d) * exp(-0.22 * wave.at);
      }
      if (this.pulse) {
        const d = hypot(x, z) - this.pulse.at;
        if (abs(d) < 0.8) hop += 1.1 * exp(-7 * d * d);
      }
      marbles[k + 2] = hop;
      marbles[k + 3] *= exp(-dt * 3);
    }
    state.set(marbles);
  }
  write() {
    let k = 0;
    const put = (x, y, z, r) => {
      this.places.set([x, y, z, r], k);
      k += 4;
    };
    for (const b of this.air) {
      const a = spot(b, b.from),
        c = spot(b, b.to),
        u = clamp(b.u);
      let y = mix(a[1], c[1], u) + 4 * b.high * u * (1 - u);
      // It waits for its note on the skin, and each hop is lower.
      if (b.rest) y += 0.2 * abs(sin(9 * b.rest)) * exp(-3.4 * b.rest);
      put(mix(a[0], c[0], u), y, mix(a[2], c[2], u), ball);
    }
    for (const p of this.pens) put(p.x, 0.1 + pen, p.z, pen);
  }
}
