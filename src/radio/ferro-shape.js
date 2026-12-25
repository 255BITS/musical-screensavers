import { TAU, clamp, mix, smooth } from '../random.js';
import { horizon, resting } from './foresight.js';
import { room, bulk, Splash } from './ferro-room.js';

const { sin, cos, exp, hypot, sqrt, max, min, PI } = Math;

// The liquid is one surface of revolution that is drawn anew thirty times a
// second. A lattice of hexagons lies on it from the rim to the very tip. Each
// row is as far from the next as the cells are wide where it lies, so they stay
// regular on a pool, up a tower and round a ball, and wind into spirals.
export const around = 42,
  rows = 132,
  samples = 2 * rows + 4;
export const rim = 2.7;
const steps = 200;

// Lathe a line through points [r, y]. Smooth, and it never overshoots.
function through(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const out = new Float32Array(2 * steps),
    long = at.at(-1);
  let i = 0;
  for (let k = 0; k < steps; k++) {
    const s = (long * k) / (steps - 1);
    while (i < at.length - 2 && at[i + 1] < s) i++;
    const u = clamp((s - at[i]) / (at[i + 1] - at[i]));
    for (let m = 0; m < 2; m++) {
      const p = [-1, 0, 1, 2].map((d) => points[clamp(i + d, 0, points.length - 1)][m]);
      const slope = (a, b, c) => ((a - b) * (b - c) > 0 ? (2 * (a - b) * (b - c)) / (a - c) : 0);
      const a = slope(p[2], p[1], p[0]),
        b = slope(p[3], p[2], p[1]),
        uu = u * u;
      out[2 * k + m] =
        p[1] * (2 * u * uu - 3 * uu + 1) +
        a * (u * uu - 2 * uu + u) +
        p[2] * (3 * uu - 2 * u * uu) +
        b * (u * uu - uu);
    }
  }
  return out;
}

// Level to the last digit, for it is a mirror.
const pool = through([
  [rim, 0],
  [2, 0],
  [1, 0],
  [0.02, 0],
]);
// A slender spire with two narrow galleries. The blades that wind up it, and
// stand out below like buttresses, are added in the shader.
const tower = through([
  [rim, 0],
  [2.0, 0.012],
  [1.45, 0.05],
  [1.04, 0.18],
  [0.76, 0.42],
  [0.58, 0.8],
  [0.52, 1.06],
  [0.6, 1.18],
  [0.45, 1.29],
  [0.37, 1.66],
  [0.34, 1.92],
  [0.41, 2.02],
  [0.29, 2.13],
  [0.22, 2.45],
  [0.16, 2.75],
  [0.085, 3.07],
  [0.02, 3.4],
]);
// On its way to a vase the liquid opens like a cup.
const cup = through([
  [rim, 0],
  [1.7, 0.08],
  [0.9, 0.3],
  [0.62, 0.7],
  [0.95, 1.3],
  [1.75, 1.85],
  [2.05, 2.1],
  [1.7, 1.95],
  [0.9, 1.35],
  [0.02, 1.1],
]);
const ball = through([
  [rim, 0],
  [1.6, 0.01],
  [0.8, 0.03],
  [0.44, 0.13],
  [0.28, 0.32],
  [0.24, 0.52],
  [0.32, 0.68],
  [0.62, 0.86],
  [0.98, 1.24],
  [1.08, 1.7],
  // The spikes at the pole are thin as hair, so the ball is a little drawn out there.
  [0.97, 2.19],
  [0.64, 2.58],
  [0.27, 2.8],
  [0.02, 2.86],
]);
// A wall round a fountain: the king's crown.
const crown = through([
  [rim, 0],
  [2.2, 0.02],
  [1.92, 0.16],
  [1.82, 0.5],
  [1.86, 0.95],
  [1.78, 1.12],
  [1.6, 1.02],
  [1.42, 0.6],
  [1.14, 0.42],
  [0.84, 0.5],
  [0.56, 0.86],
  [0.36, 1.4],
  [0.2, 1.95],
  [0.08, 2.2],
  [0.02, 2.24],
]);
// Three plates on one stem, each smaller than the one below.
const pagoda = through([
  [rim, 0],
  [1.7, 0.02],
  [0.9, 0.08],
  [0.42, 0.3],
  [0.36, 0.52],
  [1.1, 0.72],
  [1.42, 0.86],
  [1.1, 1.0],
  [0.4, 1.18],
  [0.3, 1.36],
  [0.78, 1.54],
  [1.0, 1.66],
  [0.76, 1.78],
  [0.28, 1.94],
  [0.22, 2.1],
  [0.44, 2.24],
  [0.58, 2.34],
  [0.42, 2.46],
  [0.14, 2.62],
  [0.02, 2.72],
]);
// Before a great moment all of the liquid draws up into one smooth drop. The
// magnet pulls it, the pool holds on to it, and between them stands a column
// that flares into both: liquid under tension, not a ball on a stick.
const orb = 1.05,
  seat = 1.8,
  drop = through([
    [rim, 0],
    [1.75, 0.012],
    [1.3, 0.05],
    [0.99, 0.14],
    [0.77, 0.28],
    [0.59, 0.46],
    [0.5, 0.62],
    [0.52, 0.76],
    [0.6, 0.9],
    [0.725, 1.05],
    // A true circle, for one sees every dent in a mirror.
    ...Array.from({ length: 28 }, (_, i) => {
      const a = mix(-0.62, PI / 2 - 0.02, i / 27);
      return [orb * cos(a), seat + orb * sin(a)];
    }),
  ]);
// Shapes that end in small cells, but not in small spikes.
const poles = { ball: true, pagoda: true, drop: true };
const shapes = { pool, tower, ball, crown, pagoda, drop };
// A vase, and the two people it is made of. Height, how far the profile stands
// out from the bridge of the nose, and how much of that belongs to the lower jaw.
export const face = { foot: 0.24, high: 3.55, gap: 0.52 };
const profile = [
  [0, -0.98, 0],
  [0.03, -0.72, 0],
  [0.08, -0.56, 0],
  [0.15, -0.5, 0],
  [0.2, -0.45, 0],
  [0.225, -0.34, 0.5],
  [0.242, -0.14, 1],
  [0.262, 0.06, 1],
  [0.282, 0.125, 1],
  [0.308, 0.13, 1],
  [0.334, 0.095, 1],
  [0.355, 0.06, 1],
  [0.374, 0.085, 1],
  [0.391, 0.143, 1],
  [0.405, 0.163, 0.97],
  [0.418, 0.158, 0.85],
  [0.4325, 0.122, 0.45],
  [0.445, 0.168, 0],
  [0.457, 0.18, 0],
  [0.474, 0.142, 0],
  [0.49, 0.095, 0],
  [0.508, 0.12, 0],
  [0.52, 0.27, 0],
  [0.536, 0.325, 0],
  [0.556, 0.315, 0],
  [0.6, 0.2, 0],
  [0.645, 0.085, 0],
  [0.672, 0.035, 0],
  [0.692, 0.022, 0],
  [0.715, 0.045, 0],
  [0.745, 0.085, 0],
  [0.79, 0.085, 0],
  [0.85, 0.045, 0],
  [0.91, -0.05, 0],
  [0.95, -0.2, 0],
  [0.98, -0.45, 0],
  [1, -0.72, 0],
];
// The same line as a function of the height: how far the face reaches there.
export function front(y) {
  let i = 0;
  while (i < profile.length - 2 && profile[i + 1][0] < y) i++;
  const q = clamp((y - profile[i][0]) / (profile[i + 1][0] - profile[i][0]));
  return mix(profile[i][1], profile[i + 1][1], q);
}
// Where the lips meet.
export const lips = 0.4325 * face.high;
// They lean back from the neck: a true turn about the lips, which dies away
// down the throat. The shader of the faces has the way back.
export function bow(x, y, tilt) {
  const dx = x - pivot,
    dy = y - lips;
  let out = [x, y];
  for (let i = 0; tilt && i < 6; i++) {
    const a = tilt * smooth(...throat, out[1]);
    out = [pivot + dx * cos(a) - dy * sin(a), lips + dy * cos(a) + dx * sin(a)];
  }
  return out;
}
export const pivot = 0.122,
  throat = [0.6, 1.7];
export function vase(open, near, tilt = 0, swell = 0, time = 0) {
  const points = [
    [rim, 0],
    [2.2, 0.01],
    [1.86, 0.05],
    [1.62, 0.14],
  ];
  for (const [y, reach, jaw] of profile) {
    const drop = 0.036 * open * jaw;
    // The corner of the mouth goes back as the lips part.
    const part = 1 - smooth(0, 0.015, Math.abs(y - 0.4325));
    // A column of liquid flares into what it hangs from, and beads run down it.
    const neck =
      0.02 +
      swell * (1 + 14 * (y - 0.45) ** 2) * (1 + 0.3 * sin(34 * y + 5 * time) + 0.15 * sin(19 * y + 3 * time));
    const [ahead, up] = bow(reach - open * (0.2 * part + 0.05 * jaw), face.high * (y - drop), tilt);
    points.push([max(neck, face.gap - near - ahead), face.foot + up]);
  }
  const [top, brim] = points.at(-1);
  points.push([0.85 * top, brim - 0.02], [0.5 * top, brim - 0.13], [0.02, brim - 0.17]);
  return through(points);
}

const sunk = 0.75; // Seconds until the old shape is gone

// Whatever comes later along the line lies on top of what came before it at the
// same radius. On its way from one shape to the next a bowl may fill up, but
// its inside never sinks through its outside.
function stand(line) {
  for (let k = 6; k < steps; k++) {
    const r = line[2 * k];
    let floor = -1;
    for (let i = 0; i < k - 4; i++) {
      const a = line[2 * i],
        b = line[2 * i + 2];
      if (r < a === r < b) continue;
      const y = mix(line[2 * i + 1], line[2 * i + 3], (r - a) / (b - a)) + 0.04 * min(1, (k - i) / 24);
      if (y > floor) floor = y;
    }
    if (floor > line[2 * k + 1]) line[2 * k + 1] = floor;
  }
}

const ease = (x) => smooth(0, 1, x);

export class Liquid {
  constructor(design, touch) {
    this.splashes = new Splash(touch);
    this.lead = 1; // How far the middle is ahead of the rim on the way to a shape
    this.fell = 0; // How much of a shape is about to strike the pool
    this.cap = new Float32Array(samples).fill(9); // How long each row's spikes may be
    // The director chooses what the magnet draws first, and how it winds.
    const [a, b] = design[6] + 0.5 * design[9] > 0 ? ['tower', 'ball'] : ['ball', 'tower'];
    const [c, d] = design[7] - 0.4 * design[4] > 0 ? ['crown', 'pagoda'] : ['pagoda', 'crown'];
    // Straight from one shape into the next. The still pool comes back once a round.
    this.order = [a, c, b, d];
    this.arms = [2, 3, 4, 5][min(3, Math.floor(2 + 2 * clamp(design[5], -1, 0.99)))];
    this.hand = design[8] < 0 ? -1 : 1;
    this.act = 'pool';
    this.since = 1;
    this.shown = 0;
    this.from = pool.slice();
    this.line = pool.slice();
    this.waves = [{ at: -0.2, force: 0.8 }];
    this.bed = 0;
    this.waited = 0;
    this.level = 0;
    this.open = 0;
    this.close = 0;
    this.tilt = 0;
    this.vase = 0;
    this.climb = 0;
    this.time = 0;
    this.rare = -1;
    this.table = new Float32Array(samples * 2 * 4);
    this.pull = new Float32Array(samples); // What the field asks of each row, with its memory
    this.stood = new Float32Array(samples); // and how far the spikes have followed
    this.bent = new Float32Array(2 * samples); // The directions of the spikes, at work
    this.last = this.table.slice();
    this.view = { tower: 0, ball: 0, crown: 0, pagoda: 0, vase: 0, drop: 0 };
    this.aim = { ...this.view };
    this.span = 3.4;
    this.wait = 0; // From 0 to 1 while a moment comes nearer
    this.ripe = 0; // Whether there was a drop to burst
    this.blown = Infinity; // Seconds since the last one
    this.burst = 0; // How hard the last one struck
    this.struck = -1;
    this.splash = 0; // How far the burst drop spreads on its way to the next shape
    this.growth = 0; // A passage that comes back stands larger
    this.fine = 0; // Whether spikes on small cells are drawn out
    this.loose = 0; // How far the rows at the top are stretched
    this.orb = [0, 0]; // The middle of the drop and how large it is,
    this.hangs = 0; // and whether it is there
    this.drawn = new Map(); // Which shape came out of which moment
  }
  begin(act, span = 3.4, late = 0) {
    if (act === this.act) return;
    if (act === 'drop') this.fell = bulk(this.line);
    this.from.set(this.line);
    // The magnet draws the middle of a pool first and the rest comes after it.
    // What stands up already moves as one, or the inside of a bowl would sink
    // through its wall and one saw the surface from behind.
    let top = 0;
    for (let i = 1; i < 2 * steps; i += 2) top = max(top, this.line[i]);
    this.lead = smooth(1.6, 0.4, top);
    this.act = act;
    this.since = -late;
    this.span = span;
    this.splash = 0;
  }
  // The drop bursts into the next shape. The same music brings the same one.
  strike({ theme, force, calm }) {
    let act = theme && this.drawn.get(theme);
    if (!act) {
      act = this.order[this.shown++ % 4];
      if (theme) this.drawn.set(theme, act);
    }
    this.burst = force * (calm ? 0.3 : 1);
    this.blown = 0;
    this.ripe = Number(this.act === 'drop');
    this.begin(act, 1.15, 0.22);
    this.splash = this.ripe * (calm ? 0.4 : 1);
  }
  step(dt, { punch, bands, voice, rare, calm, hold, foresight = resting }) {
    this.last.set(this.table);
    this.rare = rare;
    this.time += dt;
    this.since += dt;
    this.waited += dt;
    const hit = max(0, punch[0] - this.bed);
    this.bed += (punch[0] - this.bed) * -Math.expm1(-dt * 3.4);
    // A kick is one ring of spikes. It runs from the middle to the rim.
    const down = hit > 0.12 && this.waited > 0.3;
    if (down || this.waited > (calm ? 3 : 1.9)) {
      this.waves.push({ at: 0, force: down ? clamp(0.55 + 1.3 * hit) : 0.4 });
      this.waited = 0;
    }
    for (const wave of this.waves) wave.at += dt * (calm ? 0.45 : 0.78);
    this.waves = this.waves.filter((wave) => wave.at < 1.5);
    const strong = down && hit > 0.13;
    const { until, struck, times } = foresight,
      soon = until < horizon,
      now = this.struck >= 0 && struck !== this.struck;
    this.struck = struck;
    this.blown += dt;
    this.wait = soon ? 1 - max(0, until) / horizon : 0;
    if (soon) this.growth += (0.08 * min(3, times) - this.growth) * -Math.expm1(-dt * 1.5);
    if (rare >= 0) this.begin('vase');
    // While the liquid is away writing, none is left to stand up in the dish.
    else if (hold) this.begin('pool');
    else if (now) this.strike(foresight);
    // It needs that long to become round.
    else if (soon && (until > 1.8 || this.act === 'drop')) this.begin('drop', 2.7);
    else if (this.act === 'drop') {
      // The promise was taken back.
      this.begin(this.order[this.shown++ % 4]);
      this.splash = calm ? 0.4 : 0.7;
    }
    // No new shape that could not stand for a while.
    else if (until < horizon + 4 && this.act !== 'vase');
    else if (this.act === 'vase') this.begin(this.order[this.shown++ % 4]);
    else if ((this.since > 10.5 && strong) || this.since > 13)
      this.begin(this.act !== 'pool' && this.shown % 4 === 0 ? 'pool' : this.order[this.shown++ % 4]);
    this.level += (0.35 * punch[0] + 0.25 * punch[1] - this.level) * -Math.expm1(-dt * 5);
    this.open += (clamp(1.25 * voice) - this.open) * -Math.expm1(-dt * 13);
    this.climb += dt * (0.5 + 1.1 * this.level) * this.hand;
    // The camera follows these, so they set off as gently as they arrive.
    for (const key in this.view) {
      this.aim[key] += (Number(this.act === key) - this.aim[key]) * -Math.expm1(-dt * 1.5);
      this.view[key] += (this.aim[key] - this.view[key]) * -Math.expm1(-dt * 2.6);
    }
    // After a while they lean over to each other, tilt their heads, and the
    // vase that was between them is no more than a thread.
    const kiss = ease((rare - 11) / 2.6);
    this.tilt = 0.3 * kiss;
    this.close = 0.318 * kiss + 0.012 * punch[0] * (1 - kiss);
    // Once the light has left the faces, the thread between them swells to a column.
    const swell = 0.12 * smooth(16.4, 17.4, rare);
    const goal = shapes[this.act] ?? vase(this.open * (1 - kiss), this.close, this.tilt, swell, this.time);
    const q = this.since / this.span,
      tall = this.act === 'vase' || this.act === 'drop' ? 1 : 1 + this.growth;
    const late = 0.85 * this.splash * smooth(0.3, 0.75, this.blown) * smooth(1.75, 1.05, this.blown);
    if (this.act === 'drop') this.gulp();
    else
      for (let k = 0; k < steps; k++) {
        const lag = 0.6 * this.lead,
          u = ease(clamp(q * (1 + lag) - lag * (1 - k / steps)));
        for (let m = 0; m < 2; m++) {
          const i = 2 * k + m;
          this.line[i] = mix(this.from[i], goal[i] * (m ? tall : 1), u);
          if (this.act === 'vase') this.line[i] = mix(this.line[i], cup[i], this.lead * (4 * u * (1 - u)) ** 0.7);
        }
        if (this.splash && this.act !== 'vase') {
          // A burst drop does not sag. It splashes wide, and the next shape rises out of that.
          const i = 2 * k,
            h = 4 * u * (1 - u) * this.splash * smooth(0.1, 0.7, this.line[i + 1]);
          this.line[i] *= 1 + 0.4 * h;
          // The wall of the crown opens first, and only then its fountain shoots up.
          const held =
            this.act === 'crown' ? late * smooth(1.1, 0.7, goal[i]) * smooth(0.1, 0.7, this.line[i + 1]) : 0;
          this.line[i + 1] *= 1 - max(0.45 * h, held);
        }
      }
    this.hangs += (Number(this.act === 'drop') - this.hangs) * -Math.expm1(-dt / 0.12);
    if (this.act === 'drop') this.tense(calm ? 0.3 : 1);
    // The spikes at the pole are too fine to be seen, so the top itself is one.
    else if (this.blown < 4 && this.act !== 'vase') {
      const needle = 0.8 * this.ripe * this.burst * this.stab(0, 3);
      for (let i = 0; i < 2 * steps; i += 2)
        this.line[i + 1] += needle * max(0, 1 - this.line[i] / 0.24) ** 2 * smooth(0.5, 1.5, this.line[i + 1]);
    }
    // What sank strikes the pool.
    if (this.fell && this.act === 'drop' && this.since > 0.3) {
      this.splashes.strike(this.fell, this.time, calm);
      this.fell = 0;
    }
    this.splashes.raise(this.line, this.time, rim, calm);
    stand(this.line);
    this.lattice(dt, bands, q);
  }
  // The magnet lets go: what stood there sinks into the pool, the middle first.
  // Out of the level mirror the drop then grows, round and on its thread from
  // the start.
  gulp() {
    const { line, from, since, lead } = this,
      grown = smooth(0, 1, (since - sunk) / 1.7) ** 0.7;
    for (let k = 0; k < steps; k++) {
      const i = 2 * k;
      if (since < sunk) {
        const u = ease(clamp(((1 + 0.35 * lead) * since) / sunk - 0.35 * lead * (1 - k / steps)));
        line[i] = mix(from[i], pool[i], u);
        line[i + 1] = from[i + 1] * (1 - u);
      } else {
        line[i] = drop[i] * mix(grown, 1, smooth(0.13, rim, drop[i]) * smooth(0.5, 0.3, drop[i + 1]));
        line[i + 1] = drop[i + 1] * grown;
      }
    }
  }
  // One blow of the last moment, a little later here than there.
  stab(after, fall) {
    const age = this.blown - after;
    return smooth(0, 0.09, age) * exp(-fall * max(0, age - 0.12));
  }
  // Rings run in over the pool, faster and faster. Each feeds the drop, and the
  // last arrives with the moment. The drop swells and strains at its thread more and
  // more, trembles, and crouches at the end.
  tense(much) {
    const { line, wait, time } = this;
    const laps = 3 * wait * wait,
      lap = laps % 1,
      fed = min(3, Math.floor(laps) + smooth(0.8, 1, lap)) / 3;
    const ring = mix(rim, 0.3, lap),
      high = 0.075 * much * smooth(0, 0.15, lap) * smooth(1, 0.85, lap);
    const strain = smooth(0.55, 0.95, wait),
      shake = 0.02 * much * strain * strain * sin(34 * time),
      crouch = smooth(0.95, 1, wait),
      whole = 1 + this.growth + much * (mix(-0.28, 0.1, fed) + 0.14 * strain - 0.27 * crouch),
      size = mix(1, whole, smooth(sunk, 2.4, this.since)),
      pull = 0.14 * much * strain * (1 - crouch);
    // What a ring brought climbs up the neck as a bead, and the neck trembles
    // under the load.
    const bead = mix(0.15, 1, smooth(0.62, 1, lap)),
      gulped = 0.13 * much * smooth(0.6, 0.72, lap) * smooth(1, 0.9, lap),
      load = 0.022 * much * smooth(0.25, 0.9, wait);
    this.orb = [0, 0];
    for (let i = 0; i < 2 * steps; i += 2) {
      const h = line[i + 1],
        neck = smooth(0.1, 0.3, h) * smooth(1, 0.8, h);
      line[i] *= 1 + neck * (gulped * exp(-(((h - bead) / 0.19) ** 2)) + load * sin(17 * h - 21 * time));
      const on = smooth(0.1, 0.7, line[i + 1]);
      line[i + 1] += high * exp(-(((line[i] - ring) / 0.2) ** 2)) * (1 - on);
      line[i] *= mix(1, size - shake, on);
      line[i + 1] = line[i + 1] * mix(1, size + shake, on) + pull * on;
      // Where the ball is, for its image in the pool.
      if (line[i] > this.orb[1] && on === 1) this.orb = [line[i + 1], line[i]];
    }
  }
  // Lay the rows along the line, and give each its height.
  lattice(dt, bands, q) {
    const { line, table, act } = this;
    const near = (seconds) => -Math.expm1(-dt / seconds);
    const step = TAU / around;
    // Fewer rows on the way to the drop and out of it, or they would run out.
    this.loose = mix(this.loose, Number(act === 'drop' || this.blown < 1.2), 0.12);
    let i = 0,
      along = 0,
      r = line[0],
      y = line[1],
      end = samples;
    const seg = (k) => hypot(line[2 * k + 2] - line[2 * k], line[2 * k + 3] - line[2 * k + 1]);
    for (let n = 0; n < samples; n++) {
      const k = 4 * n;
      table[k] = r;
      table[k + 1] = y;
      // On the thread that holds the ball nothing grows, so the rows may stretch.
      const least = i > steps - 30 ? mix(0.05, 0.2, this.loose) : 0.3;
      let left = max(r, least) * step * sqrt(0.75) * 0.5;
      if (n === 0) left = 0;
      while (i < steps - 1 && left > 0) {
        const size = seg(i) - along;
        if (left < size) {
          along += left;
          left = 0;
        } else {
          left -= size;
          along = 0;
          i++;
        }
      }
      if (i >= steps - 1) {
        end = min(end, n);
        r = line[2 * steps - 2];
        y = line[2 * steps - 1];
      } else {
        const u = along / max(1e-6, seg(i));
        r = mix(line[2 * i], line[2 * i + 2], u);
        y = mix(line[2 * i + 1], line[2 * i + 3], u);
      }
    }
    this.used = min(rows, Math.ceil(end / 2) + 1);
    const settled = ease(q);
    // Out of the drop the spikes break all at once, from the top down, and then
    // in one wave over the pool. For that long they keep the size they had there.
    const drawn = poles[act] ? 1 : smooth(1.6, 0.9, this.blown);
    this.fine += (drawn - this.fine) * near(0.3);
    // A field has inertia: it takes a moment to build up, and iron remembers it
    // for a while. So a beat makes the spikes swell, and never switches them.
    const gather = near(0.09),
      follow = near(0.075),
      forget = near(act === 'drop' ? 0.3 : 0.5);
    for (let n = 0; n < samples; n++) {
      const k = 4 * n,
        a = 4 * max(0, n - 1),
        b = 4 * min(samples - 1, n + 1);
      let nr = table[b + 1] - table[a + 1],
        ny = -(table[b] - table[a]);
      const size = max(1e-5, hypot(nr, ny));
      table[k + 2] = nr / size;
      table[k + 3] = ny / size;
    }
    // Where spikes stand they fan out over an edge. The rows slide along the line
    // while a shape grows or sinks, and a row that slid over a sharp edge would
    // throw its whole ring of spikes from upright to level and back.
    const { bent } = this;
    for (let n = 0; n < samples; n++) {
      let nr = 0,
        ny = 0;
      for (let d = -5; d <= 5; d++) {
        const k = 4 * clamp(n + d, 0, samples - 1),
          share = 6 - Math.abs(d);
        nr += share * table[k + 2];
        ny += share * table[k + 3];
      }
      // The galleries of the spire keep their sharp edge: it stands still.
      const much = smooth(0.15, 0.8, this.stood[n]) * (1 - this.last[4 * (n + samples) + 2]),
        size = max(1e-5, hypot(nr, ny));
      bent[2 * n] = mix(table[4 * n + 2], nr / size, much);
      bent[2 * n + 1] = mix(table[4 * n + 3], ny / size, much);
    }
    for (let n = 0; n < samples; n++) {
      const size = max(1e-5, hypot(bent[2 * n], bent[2 * n + 1]));
      table[4 * n + 2] = bent[2 * n] / size;
      table[4 * n + 3] = bent[2 * n + 1] / size;
    }
    const tip = table[4 * (samples - 1) + 1];
    const smoothed = 1 - 0.9 * this.splashes.hush(this.time);
    for (let n = 0; n < samples; n++) {
      const k = 4 * n,
        out = k + 4 * samples;
      const radius = table[k],
        height = table[k + 1];
      // 0 in the middle or at the top, 1 at the rim.
      const far = act === 'pool' ? radius / rim : 0.5 * (radius / rim + clamp(1 - height / max(tip, 0.3)));
      let wave = 0;
      for (const { at, force } of this.waves) wave += force * exp(-(((far - at) / 0.1) ** 2));
      const note = bands[clamp(Math.floor(far * 12), 0, 11)];
      const quiet = radius < 0.03 ? 0 : 1;
      // While a figure stands, its magnet is on: the dish round it bristles all
      // the time, and a beat only runs through that as a swell.
      const field = 0.3 + 0.2 * wave;
      // At first the outer half stays flat, and shows what it reflects.
      const reach = 0.3 + 1.05 * smooth(4.5, 8.5, this.since);
      let up = 1.35 * wave * (1 - 0.4 * far) * smooth(reach + 0.12, reach - 0.1, far);
      up += 0.45 * note * smooth(0.4, 0.1, far);
      if (act === 'tower')
        up =
          smooth(0.1, 0.4, height) * (0.38 + 0.6 * wave + 0.42 * note) +
          field * smooth(0.4, 0.1, height);
      if (act === 'ball') {
        const on = smooth(0.6, 0.95, height);
        // The bass belongs to the crown of the head, which must stay round.
        const top = 1 - 0.6 * smooth(2.1, 2.6, height);
        up = mix(field * smooth(0.6, 1.4, radius), 0.85 + top * (0.9 * wave + 0.75 * note), on);
      }
      if (act === 'pagoda') {
        // The spikes stand on the edges of the plates, and point out.
        const out = Math.abs(table[k + 2]);
        up =
          field * smooth(0.8, 1.5, radius) * smooth(0.5, 0.2, height) +
          smooth(0.45, 0.62, height) * (0.25 + 0.75 * out ** 2) * (0.75 + 0.8 * wave + 0.8 * note);
      }
      if (act === 'crown') {
        // Rays on the wall, and a jet in the middle that has none.
        const wall = exp(-(((radius - 1.76) / 0.2) ** 2)) * smooth(0.3, 0.9, height);
        up = wall * (1.5 + 1 * wave + 1.1 * bands[1]) + (1 - wall) * field * smooth(0.9, 0.5, height);
      }
      if (act === 'vase') up = 1.3 * field * smooth(1.45, 1.8, radius) * smooth(0.6, 0.3, height);
      // Where the column leaves the pool the field is dense, and thorns follow it
      // up the column. The nearer the moment, the harder it pulls and the higher
      // they climb, till they take hold of the drop itself.
      if (act === 'drop') {
        const climb = mix(0.35, 1.5, this.wait ** 3);
        up =
          (0.5 + 0.9 * this.wait * this.wait) *
          smooth(1, 2.4, this.since) *
          smooth(1.5, 0.95, radius) *
          smooth(climb + 0.3, climb - 0.1, height);
      }
      up *= mix(0.45, 1, settled) * quiet * smooth(rim, rim - 0.25, radius);
      this.pull[n] += (up - this.pull[n]) * (up > this.pull[n] ? gather : forget);
      this.stood[n] += (this.pull[n] - this.stood[n]) * follow;
      // What is left of a spike goes flat, or its last trace would tear up the mirror.
      table[out] = this.stood[n] ** 2 / (this.stood[n] + 0.07);
      if (this.blown < 4) {
        const on = smooth(0.1, 0.5, height),
          flat = 2.6 * this.stab(0.08 + (0.55 * radius) / rim, 3.2) * smooth(rim, rim - 0.25, radius),
          round = 2.5 * this.stab(0.09 * (1 - height / max(tip, 0.3)), 1.3) * smooth(0.1, 0.24, radius);
        table[out] = max(table[out], this.burst * quiet * mix(flat, round, on));
      }
      table[out] *= smoothed;
      table[out + 1] = max(radius, 0.05) * step;
      // After a windup the thread ends below the tip, or it would leave the top open.
      const thin = this.blown < Infinity ? smooth(0.03, 0.3, radius) : 1,
        thread = act === 'tower' ? smooth(0.015, 0.3, height) * thin * settled : 0;
      table[out + 2] = this.last[out + 2] + (thread - this.last[out + 2]) * near(0.2);
      // The poles of the ball have small cells, but no small spikes.
      table[out + 3] = mix(1, max(1, 0.8 / max(radius, 0.05)), this.fine * smooth(0.6, 0.85, height));
      // No spike reaches further than there is room for (the shader makes each
      // longer by the screw of the thread, its grain and the voices).
      const long =
        2.2 * table[out + 1] * min(9, table[out + 3]) * (1.2 + 0.4 * table[out + 2]);
      const space = room(line, radius, height, table[k + 2], table[k + 3], rim) / long;
      const cap = min(9, space);
      this.cap[n] += (cap - this.cap[n]) * (cap < this.cap[n] ? 0.6 : 0.2);
      table[out] = min(table[out], this.cap[n]);
    }
  }
}
