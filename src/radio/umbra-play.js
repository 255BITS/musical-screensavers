import * as T from 'three';
import { clamp, mix, shuffled, smooth } from '../random.js';
import { Pen } from './umbra-pen.js';
import { deal, hang, Ink } from './umbra-shards.js';
import { tales, beast, curled, reveals } from './umbra-tales.js';
import { horizon } from './foresight.js';

const { sin, cos, exp, floor, sqrt, PI } = Math;
const COUNT = 2300,
  LONG = 13.4;
// How far to each side a picture reaches, for a pair and for the beast.
export const NARROW = 1.7,
  BROAD = 3.1;

// The sculpture is one heap of shards. This decides which two pictures it has
// to throw, moves every shard to where they need it, and lets the heap turn or
// fly apart between two tales.
export function shadowPlay(w, far, omen, calm) {
  const { rng } = w;
  const shards = deal(COUNT, rng, () => w.sample(1, 0.3));
  const pen = new Pen(),
    inks = [new Ink(), new Ink()];
  const seats = new Float32Array(6 * COUNT),
    left = seats.slice(),
    goal = seats.slice();
  const place = new T.InstancedBufferAttribute(new Float32Array(4 * COUNT), 4).setUsage(T.DynamicDrawUsage),
    reach = new T.InstancedBufferAttribute(new Float32Array(4 * COUNT), 4).setUsage(T.DynamicDrawUsage);
  const card = new T.InterleavedBuffer(pen.data, 4).setUsage(T.DynamicDrawUsage);

  const play = {
    shards,
    place,
    reach,
    card,
    // Where the triangles of the second picture begin, and their end.
    split: 0,
    size: 0,
    wide: NARROW,
    // The angle the heap has turned by between two tales.
    angle: 0,
    broad: 0,
  };
  const order = shuffled(Object.keys(tales), rng);
  let act = null,
    next = null,
    change = null,
    acts = 0,
    seen = 0,
    clock = 0,
    beats = 0,
    steps = 0,
    stepped = 0,
    hit = 0,
    armed = false,
    quiet = 0,
    aimed = -9,
    last = 0,
    // What the shadows do before and after a great moment.
    held = null,
    hits = w.foresight.struck;
  // The passages that once brought the dragon out.
  const lairs = new Set();
  const coil = { gather: 0, open: 0, breath: 0, tremble: 0, strain: 0, hush: 0, times: 0 };

  const begin = (tale) => ({ tale, began: clock, came: {} });
  const stage = (o, t) => ({
    t: calm ? 0.55 * w.time : w.time,
    age: Math.max(0, t - o.began),
    since: (name) => t - (o.came[name] ?? Infinity),
    beats,
    steps,
    stepAge: Math.max(0, t - stepped),
    hit: calm ? 0.3 * hit : hit,
    hop: calm ? 0 : hit * sin(PI * clamp((t - quiet) / 0.42)),
    coil,
  });
  // Cut both pictures out of card and find out where their ink is.
  const cut = (o, t, read = true) => {
    const s = stage(o, t);
    play.wide = o.tale === beast ? BROAD : NARROW;
    pen.clear();
    o.tale.draw(pen, 0, s);
    play.split = pen.count;
    o.tale.draw(pen, 1, s);
    play.size = pen.count;
    if (!read) return;
    inks[0].read(pen.data, 0, play.split, play.wide);
    inks[1].read(pen.data, play.split, play.size, play.wide);
  };
  const upcoming = () => {
    const name = order.shift();
    order.push(name);
    return tales[name];
  };
  const turnTo = (tale, how, quick) => {
    const long = quick ?? (how === 'fly' ? 4.2 : 3.4) * (calm ? 1.5 : 1);
    next = begin(tale);
    next.began = clock + 0.62 * long;
    change = { how, at: clock, long, way: acts++ % 2 ? -1 : 1 };
    if (quick) catchAll();
    else {
      left.set(seats);
      aloft.fill(0);
    }
    cut(next, clock);
    hang(shards, inks[0], inks[1], far, goal);
  };

  // Everything leaves from wherever it is now.
  // A piece already on the wing stays on it.
  const aloft = new Float32Array(COUNT);
  const catchAll = () => {
    for (let i = 0; i < COUNT; i++) {
      for (let j = 0; j < 3; j++) {
        left[6 * i + j] = place.array[4 * i + j];
        left[6 * i + 3 + j] = reach.array[4 * i + j];
      }
      aloft[i] = place.array[4 * i + 3];
    }
  };
  // The creature is out on the stroke: a flock of pieces flies from the lump.
  const burst = (tale) => {
    catchAll();
    // The old picture stays on the pieces until they are all on the wing.
    next = begin(tale);
    change = { how: 'burst', at: clock, long: 1.4, way: acts++ % 2 ? -1 : 1 };
    if (tale === beast) {
      next.began = clock - 4.8;
      next.came.fire = clock;
    }
    cut(next, clock);
    hang(shards, inks[0], inks[1], far, goal);
    seats.set(goal);
  };
  // Get ready: see src/radio/foresight.js.
  const foresee = (dt) => {
    const f = w.foresight,
      { until } = f,
      [ebb, still] = f.pause;
    const struck = f.struck !== hits;
    hits = f.struck;
    // A new stream numbers its passages anew.
    if (f.times === 0 && f.until < Infinity) lairs.delete(f.theme);
    const hush = Math.max(ebb, still);
    coil.hush = hush;
    coil.breath += dt * (1 - hush) * (1.5 + 5 * coil.gather + 9 * coil.strain);
    if (held) {
      if (struck) {
        coil.times = held.times;
        if (f.landedGrand && held.theme) lairs.add(held.theme);
        burst(f.landedGrand || lairs.has(held.theme) ? beast : reveals[held.pick]);
        held = null;
      } else if (until > horizon + 1) {
        // The promise is gone: back to what was being told.
        turnTo(held.back, 'fly', 1.8);
        held = null;
      } else {
        const p = clamp(1 - until / horizon);
        // Eased, so that a promise that moves does not make the lump jump.
        const near = -Math.expm1(-8 * dt);
        coil.gather += (smooth(0, 1, p) - coil.gather) * near;
        // The eyes open late, or at once to stare when the song holds its breath.
        const stare = Math.max(smooth(0.6, 0.78, p), smooth(0.3, 0.8, hush) * smooth(0.2, 0.4, p));
        coil.open += (stare - coil.open) * near;
        // The last two seconds build all the way to the stroke, so nothing holds still.
        const late = clamp(1 - until / 2) ** 1.5;
        coil.strain += (late - coil.strain) * -Math.expm1(-14 * dt);
        coil.tremble = calm ? 0 : (0.022 * smooth(0.65, 1, p) + 0.022 * coil.strain) * (1 - hush);
      }
    } else if (until < horizon && until > 1.8 && !change) {
      held = { back: act.tale, theme: f.theme, times: f.times, pick: f.pick('umbra', reveals.length) };
      coil.gather = coil.open = coil.tremble = coil.strain = 0;
      turnTo(curled, 'gather', Math.min(2.6, until - 0.7));
    }
  };

  // It begins in the middle of a turn, so the first thing to see is a heap of
  // splinters becoming two pictures.
  act = begin(upcoming());
  cut(act, 0);
  hang(shards, inks[0], inks[1], far, seats);
  change = { how: 'turn', at: -2.45, long: 3.9, way: 1 };
  left.set(seats);
  goal.set(seats);
  next = act;

  w.simulations.push((dt, air, t) => {
    clock = t;
    const { beat = 0 } = air.spectrum;
    if (beat < 0.35) armed = true;
    const struck = armed && beat > 0.6;
    if (struck) {
      armed = false;
      beats = Math.round(beats + 0.5);
      quiet = t;
    } else beats = Math.min(floor(beats) + 0.98, beats + dt * 1.7) + (t - quiet > 0.95 ? 0.021 : 0);
    hit = Math.max(hit * exp(-3.6 * dt), struck ? 1 : 0);
    if (t - stepped > (calm ? 2.4 : 0.95) && (struck || t - stepped > 1.9)) {
      steps++;
      stepped = t;
    }
    foresee(dt);
    if (change || held) return;
    const age = t - act.began;
    let waits = 0;
    for (const [name, at] of Object.entries(act.tale.cues)) {
      if (name in act.came) waits = t - act.came[name];
      else if (age > at && (struck || age > at + 0.9)) act.came[name] = t;
    }
    // No new tale may begin in the way of a moment.
    if (w.foresight.until < horizon + 3) return;
    if (reveals.includes(act.tale)) {
      if (age > 7.5) turnTo(upcoming(), 'fly');
    } else if (act.tale === beast) {
      if (age > beast.long) turnTo(upcoming(), 'fly');
    } else if (omen.value.z > seen && age > 1) {
      seen = omen.value.z;
      turnTo(beast, 'fly');
    } else if (age > LONG && waits > 1.6 && (struck || age > LONG + 1.5))
      turnTo(upcoming(), acts % 2 ? 'turn' : 'fly');
  });

  play.read = (t) => {
    const dt = clamp(t - last, 0, 0.1);
    last = t;
    let q = 1;
    if (change) {
      q = clamp((t - change.at) / change.long);
      // The next picture is taken up only while every piece is loose, so the
      // flock makes the shadows all the way and closes into the new figure.
      if (q >= (change.how === 'burst' ? 0.25 : 0.5) && act !== next) act = next;
    }
    const open = act.tale === beast && (q > 0.45 || change?.how === 'burst');
    play.broad += (+open - play.broad) * -Math.expm1(-dt * (open && change?.how === 'burst' ? 3 : 1.7));
    // The outlines move with every frame. The shards may follow at half the rate.
    // Where the pieces are bound keeps up with the picture to come, or the flock
    // would jump when that picture is taken up.
    const aim = t < aimed || t - aimed > 0.024;
    if (aim) {
      aimed = t;
      cut(next, t);
      hang(shards, inks[0], inks[1], far, goal);
    }
    if (!aim || act !== next) cut(act, t, false);
    const turning = change?.how === 'turn',
      flying = change?.how === 'fly',
      gathering = change?.how === 'gather',
      bursting = change?.how === 'burst';
    const way = change?.way ?? 1;
    // The pictures belong to the heap, so they turn with it. Half way round the
    // heap takes the next two for its own.
    const spin = turning ? way * (PI / 2) * smooth(0, 1, q) : 0,
      before = spin,
      after = turning ? spin - way * (PI / 2) : 0;
    play.angle = q < 0.5 ? before : after;
    const ca = cos(before),
      sa = sin(before),
      cb = cos(after),
      sb = sin(after);
    // A limb that moves takes its shards along, not quite at once.
    const follow = -Math.expm1(-dt * 16);
    // Few enough stragglers that half way round all of them are in the air.
    const lag = turning || bursting ? 0.3 : 0.45;
    for (let i = 0; i < COUNT; i++) {
      const o = 6 * i,
        p = 4 * i,
        s = shards[i];
      let e = 1,
        loose = 0;
      if (change) {
        // A flock's figure grows outward from where the flock flies, so no part of it
        // stands alone on the bare wall.
        const late = turning
          ? s.rank
          : clamp((flying ? 0.55 * Math.abs(s.y - 0.25) : 0.62 * (0.5 - 0.42 * s.y)) + 0.38 * s.rank);
        const k = clamp((turning ? (q - 0.36) / 0.28 : q) * (1 + lag) - lag * late);
        e = smooth(0, 1, k);
        // On the stroke they are wings at once, and stones only when they land.
        loose = bursting
          ? smooth(0, 0.4, q) * (1 - smooth(0.55, 1, k))
          : smooth(0, 0.16, k) * (1 - smooth(0.8, 1, k)) * (turning ? 0.8 : 1);
        loose = Math.max(loose, aloft[i] * (1 - smooth(0.55, 1, k)));
      }
      if (!change || q >= 0.5) {
        // Nobody should see a shard cross from the middle to a lamp.
        const jump = Math.abs(goal[o] - seats[o]) + Math.abs(goal[o + 2] - seats[o + 2]) > 3;
        const k = loose > 0 || jump ? 1 : follow;
        for (let j = o; j < o + 6; j++) seats[j] = mix(seats[j], goal[j], k);
      }
      const to = change && q < 0.5 ? goal : seats;
      let x = mix(left[o] * ca + left[o + 2] * sa, to[o] * cb + to[o + 2] * sb, e),
        y = mix(left[o + 1], to[o + 1], e),
        z = mix(left[o + 2] * ca - left[o] * sa, to[o + 2] * cb - to[o] * sb, e);
      if ((gathering || bursting) && loose > 0) {
        // Round on the way in; thrown outward on the way out.
        const lift = sin(PI * e),
          a = way * (gathering ? 1.5 : 0.7) * lift,
          grow = bursting ? 1 + lift * (0.25 + 0.5 * s.a) : 1,
          c = cos(a),
          d = sin(a);
        [x, z] = [(x * c + z * d) * grow, (z * c - x * d) * grow];
        y = y * grow;
      }
      if (flying && loose > 0) {
        // Up and round, like a flock.
        const lift = sin(PI * e),
          a = way * (2.6 + 1.6 * s.rank) * (e - 0.5) * 1.9 * lift + way * 0.9 * lift,
          grow = 1 + lift * (0.1 + 0.5 * s.a),
          c = cos(a),
          d = sin(a);
        [x, z] = [
          (x * c + z * d) * grow + 0.25 * lift * cos(6.3 * s.b),
          (z * c - x * d) * grow + 0.25 * lift * sin(6.3 * s.b),
        ];
        y = mix(y, 0.25 + 1.5 * (s.b - 0.5) + 0.22 * sin(6.3 * s.a + 2.2 * a), 0.8 * lift);
      }
      // The pieces close to a lamp must not sweep through the room.
      const near = Math.max(Math.abs(x), Math.abs(z)) > 3.6;
      const tuck = near ? (1 - smooth(0.04, 0.2, Math.abs(play.angle))) * (1 - smooth(0, 0.2, loose)) : 1;
      // A loose shard flies nose first: its heading is the way it has just moved.
      const vx = x - place.array[p],
        vz = z - place.array[p + 2],
        going = vx * vx + vz * vz > 1e-8 ? Math.atan2(vx, vz) : null;
      place.array[p] = x;
      place.array[p + 1] = y;
      place.array[p + 2] = z;
      place.array[p + 3] = loose;
      for (let j = 0; j < 3; j++) reach.array[p + j] = tuck * mix(left[o + 3 + j], to[o + 3 + j], e);
      // Which way a loose shard flies, turning no faster than a small bird.
      if (going !== null && dt > 0) {
        const off = Math.atan2(sin(going - reach.array[p + 3]), cos(going - reach.array[p + 3]));
        reach.array[p + 3] += loose > 0.05 ? off * -Math.expm1(-dt * 14) : off;
      }
    }
    place.needsUpdate = reach.needsUpdate = card.needsUpdate = true;
    card.clearUpdateRanges();
    card.addUpdateRange(0, 4 * play.size);
    if (q >= 1) change = null;
  };
  play.radius = () => 0.9 + 0.2 * sqrt(play.broad);
  return play;
}
