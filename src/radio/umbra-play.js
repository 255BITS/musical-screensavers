import * as T from 'three';
import { clamp, mix, shuffled, smooth } from '../random.js';
import { Pen } from './umbra-pen.js';
import { deal, hang, Ink } from './umbra-shards.js';
import { Ride } from './umbra-ride.js';
import { Statue } from './umbra-statue.js';
import { tales, beast, curled, reveals } from './umbra-tales.js';
import { horizon } from './foresight.js';

const { sin, cos, exp, floor, sqrt, hypot, PI } = Math;
const COUNT = 2300,
  LONG = 13.4;
// How far to each side a picture reaches, for a pair and for the beast.
export const NARROW = 1.7,
  BROAD = 3.1;

// A few of the shards are ravens when they are loose, and wheel about the rest.
export const WINGED = 0.02;
const winged = (shard) => (shard.rank * 7) % 1 < WINGED;

// Between two figures the heap is not a cloud of splinters: it is wrung into two
// strands that wind about each other with light between them, all in one turn. Gives the place of
// shard `s` in them when they have turned by `angle`, and which way it faces.
const STRANDS = 2;
function wrung(s, angle, out) {
  if (winged(s)) {
    const a = 2 * PI * s.a + 1.35 * angle,
      r = 1.0 + 0.35 * s.b;
    out[0] = r * cos(a);
    out[1] = -0.3 + 1.2 * ((s.b * 7.3) % 1) + 0.12 * sin(2 * a);
    out[2] = -r * sin(a);
    out[3] = out[4] = out[5] = 0;
    return;
  }
  const h = 2 * s.b - 1,
    strand = floor(s.rank * 97) % STRANDS,
    a = (2 * PI * strand) / STRANDS + 4.3 * h + angle,
    round = 2 * PI * s.a,
    // Thick in the middle and drawn out to a point above and below.
    full = cos(0.5 * PI * h) ** 0.6,
    from = 0.01 + 0.29 * full,
    thick = 0.014 + 0.072 * full;
  const u = cos(round),
    v = sin(round),
    // Across the strand, and up along the axis it leans from.
    nx = u * cos(a) + 0.55 * v * sin(a),
    nz = -u * sin(a) + 0.55 * v * cos(a),
    ny = 0.83 * v;
  out[0] = from * cos(a) + thick * nx;
  out[1] = 0.06 + 1.0 * h + thick * ny;
  out[2] = -from * sin(a) + thick * nz;
  out[3] = nx;
  out[4] = ny;
  out[5] = nz;
}

// The sculpture is one heap of shards. This decides which two pictures it has
// to throw, moves every shard to where they need it, and lets the heap turn or
// fly apart between two tales.
export function shadowPlay(w, far, omen, calm) {
  const { rng } = w;
  const shards = deal(COUNT, rng, () => w.sample(1, 0.3));
  const pen = new Pen(),
    inks = [new Ink(), new Ink()],
    ride = new Ride(shards);
  const seats = new Float32Array(6 * COUNT),
    left = seats.slice(),
    goal = seats.slice();
  // Which way the pieces of a figure in the round face.
  const facing = new Float32Array(4 * COUNT),
    facedLeft = facing.slice(),
    facedGoal = facing.slice();
  // Which pieces are skin.
  const made = new Float32Array(COUNT),
    madeLeft = made.slice(),
    // and how the others lie along their limb.
    way = made.slice(),
    wayLeft = made.slice();
  const place = new T.InstancedBufferAttribute(new Float32Array(4 * COUNT), 4).setUsage(T.DynamicDrawUsage),
    reach = new T.InstancedBufferAttribute(new Float32Array(4 * COUNT), 4).setUsage(T.DynamicDrawUsage);
  // Where a shard sits on the beast, how far it has taken that seat, and its size.
  const role = new T.InstancedBufferAttribute(new Float32Array(4 * COUNT), 4).setUsage(T.DynamicDrawUsage),
    ridden = new Float32Array(COUNT);
  const skin = new T.InstancedBufferAttribute(new Float32Array(4 * COUNT), 4).setUsage(T.DynamicDrawUsage);
  const card = new T.InterleavedBuffer(pen.data, 4).setUsage(T.DynamicDrawUsage);

  const play = {
    shards,
    place,
    reach,
    role,
    skin,
    // How much of the heap is loose.
    loosened: 0,
    // 1 while the pictures are those of the beast.
    riding: 0,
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
    stilled = 1,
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
    // Seconds since the next one was called for, or -1.
    leaving: change && o === act && o !== next ? Math.max(0, t - change.at) : -1,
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
    const statue = statues.get(o.tale);
    statue?.pose(o.tale.pose(s));
    for (const side of [0, 1]) {
      if (statue) statue.draw(pen, side, far);
      else o.tale.draw(pen, side, s);
      if (!side) play.split = pen.count;
    }
    play.size = pen.count;
    if (!read || o.tale === beast || statue) return;
    inks[0].read(pen.data, 0, play.split, play.wide);
    inks[1].read(pen.data, play.split, play.size, play.wide);
  };
  // Where every shard belongs in a tale whose pictures were just cut.
  const seat = (o, t, out, faces) => {
    const statue = statues.get(o.tale);
    const matter = faces === facedLeft ? madeLeft : made;
    if (statue) {
      statue.sit(spots.get(o.tale), shards, out, faces, faces === facedLeft ? wayLeft : way);
      spots.get(o.tale).forEach((spot, i) => (matter[i] = +(spot.skin?.[4] === 0)));
      return;
    }
    matter.fill(0);
    shards.forEach((s, i) => ((faces === facedLeft ? wayLeft : way)[i] = 40 * s.rank));
    // A flat figure looks at the audience, a heap nowhere.
    const w = o.tale.twin ? 1 : 0;
    for (let k = 0; k < 4 * COUNT; k += 4) {
      faces[k] = faces[k + 2] = Math.SQRT1_2;
      faces[k + 1] = 0;
      faces[k + 3] = w;
    }
    if (o.tale === beast) ride.sit(shards, beast.pose(stage(o, t)), out, role.array);
    else hang(shards, inks[0], inks[1], far, out, o.tale.twin, faces);
  };
  // The figures in the round, and every shard's spot on them.
  const statues = new Map(),
    turns = new Map(),
    spots = new Map();
  for (const tale of [curled, ...reveals])
    if (tale.model) {
      const statue = new Statue(tale.model, tale.pose({ ...stage({ tale, began: 0, came: {} }, 3), t: 0 }));
      statues.set(tale, statue);
      const seats = statue.seats(shards);
      spots.set(tale, seats);
      turns.set(tale, statue.order(seats, tale.spine));
    }
  const upcoming = () => {
    const name = order.shift();
    order.push(name);
    return tales[name];
  };
  const turnTo = (tale, how, quick) => {
    const long = quick ?? (how === 'fly' ? 3.8 : 3.4) * (calm ? 1.5 : 1);
    next = begin(tale);
    next.began = clock + 0.62 * long;
    change = { how, at: clock, long, way: acts++ % 2 ? -1 : 1 };
    if (quick) catchAll();
    else {
      left.set(seats);
      facedLeft.set(facing);
      madeLeft.set(made);
      wayLeft.set(way);
      aloft.fill(0);
      ridden.fill(+(act.tale === beast));
    }
    cut(next, clock);
    seat(next, clock, goal, facedGoal);
  };

  // Everything leaves from wherever it is now.
  // A piece already on the wing stays on it.
  const aloft = new Float32Array(COUNT),
    core = [0, 0, 0, 0, 0, 0];
  const catchAll = () => {
    for (let i = 0; i < COUNT; i++) {
      for (let j = 0; j < 3; j++) {
        left[6 * i + j] = place.array[4 * i + j];
        left[6 * i + 3 + j] = reach.array[4 * i + j];
      }
      aloft[i] = place.array[4 * i + 3];
      ridden[i] = role.array[4 * i + 2];
    }
    facedLeft.set(skin.array);
    madeLeft.set(made);
    wayLeft.set(way);
  };
  // The creature is out on the stroke: a flock of pieces flies from the lump.
  const burst = (tale) => {
    catchAll();
    // The old picture stays on the pieces until they are all on the wing.
    next = begin(tale);
    change = { how: 'burst', from: act.tale, at: clock, long: 2.1, way: acts++ % 2 ? -1 : 1 };
    if (tale === beast) {
      next.began = clock - 4.8;
      next.came.fire = clock;
    }
    cut(next, clock);
    seat(next, clock, goal, facedGoal);
    seats.set(goal);
    facing.set(facedGoal);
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
    coil.breath += dt * (1 - hush) * (1.3 + 2.2 * coil.gather + 4 * coil.strain);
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
  seat(act, 0, seats, facing);
  change = { how: 'turn', at: -2.45, long: 3.9, way: 1 };
  left.set(seats);
  goal.set(seats);
  facedLeft.set(facing);
  facedGoal.set(facing);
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
      if (q >= (change.how === 'burst' ? 0.44 : 0.5) && act !== next) act = next;
    }
    const open = act.tale === beast && (q > 0.45 || change?.how === 'burst');
    play.broad += (+open - play.broad) * -Math.expm1(-dt * (open && change?.how === 'burst' ? 3 : 1.7));
    play.riding = +(act.tale === beast);
    // The outlines move with every frame. The shards may follow at half the rate.
    // Where the pieces are bound keeps up with the picture to come, or the flock
    // would jump when that picture is taken up.
    const solid = next.tale === beast || statues.has(next.tale);
    const aim = solid || t < aimed || t - aimed > 0.024;
    if (aim) {
      aimed = t;
      cut(next, t);
      seat(next, t, goal, facedGoal);
    }
    if (!aim || act !== next) cut(act, t, false);
    // The old figure lives on until the last shard has left it.
    if (act !== next && change.how !== 'burst' && (act.tale === beast || statues.has(act.tale))) seat(act, t, left, facedLeft);
    const turning = change?.how === 'turn',
      bursting = change?.how === 'burst';
    const hand = change?.way ?? 1;
    // The pictures belong to the heap, so they turn with it. Half way round the
    // heap takes the next two for its own.
    const spin = turning ? hand * (PI / 2) * smooth(0, 1, q) : 0,
      before = spin,
      after = turning ? spin - hand * (PI / 2) : 0;
    play.angle = q < 0.5 ? before : after;
    // While the heap turns, a piece beside a lamp would throw a second figure. It
    // goes as the turn begins and grows again once the heap stands still.
    stilled = Math.min(stilled + 3.5 * dt, 1 - smooth(0.0001, 0.0015, Math.abs(play.angle)));
    const ca = cos(before),
      sa = sin(before),
      cb = cos(after),
      sb = sin(after);
    // A limb that moves takes its shards along, not quite at once.
    const follow = solid ? 1 : -Math.expm1(-dt * 16);
    // The mass between two figures turns as a whole.
    const whirl = turning ? spin : hand * (bursting ? 3 * q : 0.5 + 4.2 * q),
      swell =
        (bursting ? 1 + 0.3 * sin(PI * clamp(q / 0.6)) : 1) *
        // The long beast winds out of a small knot, and back into one.
        (next.tale === beast && act !== next ? 1 - 0.3 * smooth(0.14, 0.44, q) : 1) *
        (act.tale === beast && change ? (act === next ? 0.7 - 0.52 * smooth(0.5, 0.7, q) : 0.18 + 0.82 * smooth(0.16, 0.5, q)) : 1);
    // Who goes and comes when.
    const old = change?.how === 'burst' ? change.from : act.tale,
      turnsLeft = turns.get(old),
      turnsNext = turns.get(next.tale),
      tailFirst = !!old.spine,
      leavesBeast = act.tale === beast && next.tale !== beast;
    let adrift = 0;
    for (let i = 0; i < COUNT; i++) {
      const o = 6 * i,
        p = 4 * i,
        s = shards[i];
      if (!change || q >= 0.5) {
        // Nobody should see a shard cross from the middle to a lamp.
        const jump = Math.abs(goal[o] - seats[o]) + Math.abs(goal[o + 2] - seats[o + 2]) > 3;
        const k = change || jump ? 1 : follow;
        for (let j = o; j < o + 6; j++) seats[j] = mix(seats[j], goal[j], k);
        for (let j = p; j < p + 4; j++) facing[j] = mix(facing[j], facedGoal[j], k);
      }
      const to = change ? goal : seats,
        faced = change ? facedGoal : facing;
      let gone = 1,
        home = 1;
      if (change) {
        // What is far out comes in first and goes out last: limbs are drawn into
        // the strands and grow out of them, and nothing crosses the bare wall alone.
        const goes = turnsLeft?.[i],
          comes = turnsNext?.[i];
        const first = goes === undefined ? 1 - clamp(leavesBeast ? Math.abs(role.array[p]) / 3.4 : hypot(left[o], left[o + 1], left[o + 2]) / 1.4) : tailFirst ? goes : 1 - goes,
          last = comes ?? clamp(next.tale === beast ? Math.abs(role.array[p]) / 3.4 : hypot(to[o], to[o + 1], to[o + 2]) / 1.4);
        if (turning) {
          gone = smooth(0.2, 0.42, q - 0.06 * s.rank);
          home = smooth(0.5, 0.74, q - 0.1 * last);
        } else if (bursting) {
          gone = smooth(0, 0.22, q - 0.12 * first - 0.08 * s.rank);
          home = smooth(0.44, 0.62, q - 0.33 * last - 0.05 * s.rank);
        } else {
          gone = smooth(0, 0.24, q - 0.2 * first - 0.05 * s.rank);
          home = smooth(0.5, 0.66, q - 0.3 * last - 0.04 * s.rank);
        }
      }
      // It comes from one figure while the next has no hold on it.
      const leaves = home <= 0,
        from = leaves ? left : to,
        aim_ = leaves ? facedLeft : faced,
        held_ = leaves ? 1 - gone : home;
      const c = leaves ? ca : change ? cb : 1,
        d = leaves ? sa : change ? sb : 0;
      let x = from[o] * c + from[o + 2] * d,
        y = from[o + 1],
        z = from[o + 2] * c - from[o] * d,
        loose = 0,
        size = 1;
      const hidden = Math.max(Math.abs(x), Math.abs(z)) > 3.6;
      if (held_ < 1) {
        loose = 1 - smooth(0.55, 1, held_);
        if (leaves) loose = Math.max(loose, aloft[i]);
        wrung(s, whirl, core);
        // A piece close to a lamp does not sweep through the room. It dwindles where
        // it hangs, and another grows in the mass.
        if (hidden) {
          size = Math.abs(2 * held_ - 1);
          if (held_ < 0.5) (x = core[0] * swell), (y = core[1] * swell), (z = core[2] * swell);
          else loose = 0;
        } else {
          x = mix(core[0] * swell, x, held_);
          y = mix(core[1] * swell, y, held_);
          z = mix(core[2] * swell, z, held_);
        }
      }
      if (hidden && loose === 0) size *= smooth(0, 1, stilled);
      adrift += loose;
      if (act.tale === beast || next.tale === beast) {
        // Its shadow is so large that a loose piece would be a blot on the wall: on
        // the way there and back they are no more than dust.
        if ((leaves ? act : next).tale === beast) size *= 1 - 0.68 * smooth(0, 0.3, held_) * smooth(0.95, 0.65, held_);
        const r = leaves ? ridden[i] * smooth(0.45, 1, held_) : next.tale === beast ? smooth(0.3, 1, held_) : 0;
        role.array[p + 2] = change ? r : play.riding;
      } else role.array[p + 2] = 0;
      // Two more is what marks the skin of a wing.
      role.array[p + 3] = size + 2 * (leaves ? madeLeft : made)[i];
      skin.array[p] = mix(aim_[p] * c + aim_[p + 2] * d, core[3], loose);
      skin.array[p + 1] = mix(aim_[p + 1], core[4], loose);
      skin.array[p + 2] = mix(aim_[p + 2] * c - aim_[p] * d, core[5], loose);
      skin.array[p + 3] = mix(aim_[p + 3], 1, loose);
      // A raven flies beak first: its heading is the way it has just moved.
      const vx = x - place.array[p],
        vz = z - place.array[p + 2],
        going = vx * vx + vz * vz > 1e-8 ? Math.atan2(vx, vz) : null;
      place.array[p] = x;
      place.array[p + 1] = y;
      place.array[p + 2] = z;
      // Above 1 it says how far the piece has settled into its strand.
      place.array[p + 3] = loose < 1 ? loose : 1 + smooth(0.55, 0.1, held_);
      for (let j = 0; j < 3; j++) reach.array[p + j] = from[o + 3 + j];
      if (!winged(s)) reach.array[p + 3] = (leaves ? wayLeft : way)[i];
      else if (going !== null && dt > 0) {
        const off = Math.atan2(sin(going - reach.array[p + 3]), cos(going - reach.array[p + 3]));
        reach.array[p + 3] += loose > 0.05 ? off * -Math.expm1(-dt * 14) : off;
      }
    }
    play.loosened = (adrift / COUNT) ** 0.6;
    place.needsUpdate = reach.needsUpdate = role.needsUpdate = skin.needsUpdate = card.needsUpdate = true;
    card.clearUpdateRanges();
    card.addUpdateRange(0, 4 * play.size);
    if (q >= 1) change = null;
  };
  play.radius = () => 0.9 + 0.2 * sqrt(play.broad);
  return play;
}
