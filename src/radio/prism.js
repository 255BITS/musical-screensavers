import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { studio, backdrop, batch, sheet, additive } from './stage.js';
import { omens } from './dream.js';
import { edges, flight, fringe, mote, plumage, raven, toe, whole } from './prism-bird.js';
import { Airs, lasting } from './prism-air.js';
import { Wings } from './prism-wings.js';
import { wingbeats } from './fliers.js';
import { FLOOR, Play, bow, cast, exit, gate, heart, highRay, lane, perchHeight, spacing, split, wire } from './prism-play.js';
import { facing, knocks } from './prism-glass.js';
import { lift, staved, writer } from './prism-words.js';

// Newton's experiment with birds. A white raven flies along a ray of light into a
// glass prism, and seven black ones come out, each with one color in its feathers. They sit on their seven
// rays as on wires and hop to the notes; then they fly so closely that they are
// one white bird again. Now and then a whole flock comes, and leaves as a rainbow.
const TRAIL = 44;
const FLOCK = 560;
// When the last of a poured flock is out of the picture.
const GONE = 14.3;
const PERCHED = 0.88;
// How far the thread gives before a stroke: light does not hang like a rope.
const SAG = 0.14;
const wireDepth = -0.12;

export function prism(models, seed) {
  const w = studio(models, seed, 'prism', { bloom: 0.13, exposure: 1 });
  w.palette([0x2447b8, 0x6a4bd0, 0xffc890], [0x14607a, 0x3b6fd0, 0xffb0a0], [0x53308f, 0xb0487a, 0xffd0a0]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const u = w.uniforms;
  const omen = omens(w, { rest: 40, first: 34, rise: 1, hold: 19, fall: 2, ready: () => w.musicActivity > 0.55 && play.ready() });
  // One recorded beat for each bird, slowed to a raven's: a large bird beats slowly.
  const painted = wingbeats(w).table('dove', cast, { seed, most: 20 });
  const rates = Float32Array.from({ length: cast }, (_, k) => 0.17 * painted.data[4 * 32 * (3 * k + 2) + 2]);
  const beats = new T.DataTexture(painted.data, painted.width, painted.height, T.RGBAFormat, T.FloatType);
  beats.needsUpdate = true;
  const play = new Play(w, omen, still, rates);
  const four = (n) => uniform(Array.from({ length: n }, () => new T.Vector4()));
  const trail = new T.DataTexture(new Float32Array(TRAIL * 7 * 4), TRAIL, 7, T.RGBAFormat, T.FloatType);
  Object.assign(u, {
    // Where a bird is and how big; where it looks and how it leans; its wings: the
    // phase, the power, folded; how white.
    doveBeats: uniform(beats),
    spot: four(cast),
    ahead: four(cast),
    // Where its back is, and how far it has turned its head.
    above: four(cast),
    beatOf: four(cast),
    // The ray in, the seven out, how far they have come; how open they are to notes.
    light: uniform(new T.Vector4()),
    wireLoad: uniform(Array.from({ length: 7 }, () => new T.Vector2())),
    // For each of the two flocks, the seconds since it came (less than nothing when
    // there is none), then whether it pours out of the glass at once.
    flocks: uniform(new T.Vector4(-1, 0, -1, 0)),
    // Each bird going into the glass (1), where only what has not passed its middle
    // is drawn, or coming out of it (-1), where only what has.
    through: uniform(new Float32Array(cast)),
    // How much of each bird there is: it comes out of light and goes back into it.
    grown: uniform(new Float32Array(cast).fill(1)),
    // The light of its wire on each that sits: how much.
    beam: uniform(new Float32Array(cast)),
    dot_: uniform(0.001),
    trail: uniform(trail),
    trailOn: uniform(0),
    turnOf: uniform(0),
    // Before a great moment the colors close into one white thread, and on the
    // stroke they fan open: how far each, which fan, and how large.
    surge: uniform(new T.Vector4()),
    // The thread drawn like a bowstring: how far, and how much it may quiver.
    pull: uniform(new T.Vector2()),
  });
  w.dispose = () => [trail, beats, glassware].forEach((t) => t.dispose());
  const glassware = knocks(w, models, seed);
  room(w);
  glass(w);
  rays(w);
  ribbons(w);
  const drove = flock(w);
  birds(w);
  const words = staved(w, play, () => tense);
  // The view lifts a little while the string writes.
  let reading = 0,
    seenAt = 0;

  const then = new Float32Array(6),
    wings = new Wings(cast);
  let last;
  const go = new T.Vector3();
  // See src/radio/foresight.js.
  let tense = 0,
    strain = 0,
    held = null,
    paid = null,
    after = 99,
    near = 0,
    burst = 0,
    due = 9,
    // The round that has had its flock.
    spent = -1,
    pourer = null,
    leaves = false,
    gone = false,
    hits = w.foresight.struck;
  // The passages that once let the flock out.
  const hoard = new Set();
  // Two, so that one can come while the last is still leaving: neither is begun
  // again or taken away in view. rush is how much faster than its own pace.
  const flocks = [0, 1].map(() => ({ age: -1, loosed: 0, rush: 0 }));
  const send = (age, loosed) => {
    const f = flocks.find((f) => f.age < 0);
    if (f) Object.assign(f, { age, loosed, rush: 0 });
    return f;
  };
  const foresee = (dt) => {
    const f = w.foresight,
      { until } = f;
    const struck = f.struck !== hits;
    hits = f.struck;
    after += dt;
    if (struck && held) {
      if (f.landedGrand && held.theme) hoard.add(held.theme);
      paid = { ...held, grand: f.landedGrand || hoard.has(held.theme) };
      for (let k = 0; k < cast; k++) {
        // Those that had no place go out from the glass, and back into it.
        play.at(k, play.age, then);
        borne[k] = then[4] > 0 ? 0 : 1;
      }
      // Unless it was on its way in, or was the great one.
      leaves = borne[7] ? airs.birds[7].seen : tense > 0.6 && play.age < split + 0.2 && play.age + 2.6 > split + 0.2;
      gone = false;
      after = 0;
      held = null;
    } else if (until < 5 && (held || until > 1.8)) {
      // A new stream numbers its passages anew.
      if (!f.times) hoard.delete(f.theme);
      held ||= {};
      held.shape = f.pick('prism', 3);
      held.times = f.times;
      held.theme = f.theme;
    } else held = null;
    due = held ? until : 9;
    const want = held ? smooth(0, 0.7, 1 - until / 5) : 0;
    tense += (want - tense) * -Math.expm1(-dt * (after < 0.9 ? 1 + 8 * smooth(0, 0.4, after) : held ? 7 : 2.5));
    if (tense < 0.001 && !held) tense = 0;
    // The last two seconds draw the thread down, right up to the stroke, where it snaps.
    const late = held ? clamp(1 - until / 2) ** 1.5 : 0;
    strain += (late - strain) * -Math.expm1(-dt * (after < 0.9 ? 1 + 8 * smooth(0, 0.4, after) : held ? 14 : 4));
    if (strain < 0.001 && !held) strain = 0;
    u.pull.value.set(strain, still ? 0 : 1);
    burst = smooth(0, 0.7, after) * smooth(5.4, 3, after);
    near += (Math.max(tense, after < 3.6 ? 1 : 0) - near) * -Math.expm1(-(held ? 3 : 1.6) * dt);
    u.surge.value.set(
      tense * (still ? 0.6 : 1),
      burst * (still ? 0.5 : 1),
      paid?.grand ? 1 : (paid?.shape ?? 0),
      paid ? 0.2 * Math.min(3, paid.times) + (paid.grand ? 0.45 : 0) : 0,
    );
  };
  // Where bird k waits on the thread, and where the fan throws it.
  // Each takes the seat that matches where it is, so none passes through another on
  // the way, and a bird's length lies between neighbors. The white one is nearest.
  const seat = Uint8Array.from({ length: cast }, (_, k) => (k + 1) % cast);
  let seated = false;
  const seats = () => {
    const from = Array.from({ length: 7 }, (_, k) => {
      const b = airs.birds[k];
      if (!b.seen) return play.order[k] / 10;
      // In the wheel they change sides before they are called. Out of the picture many
      // wait at one x: the higher goes further.
      play.at(k, play.age + 0.4, then);
      return 20 + (b.to === 'tale' && then[4] > 0 ? then[0] : b.p[0]) + 0.02 * b.p[1] + 1e-4 * k;
    });
    for (let k = 0; k < 7; k++) seat[k] = 1 + from.filter((x) => x < from[k]).length;
    seated = true;
  };
  const thread = (k, out) => {
    const x = 4.7 + 0.96 * (seat[k] - 3.5);
    out[0] = x;
    out[1] = exit[1] + 0.07 * (x - exit[0]) + 0.19 - SAG * strain * Math.sin((Math.PI * clamp((x - 0.8) / 6.8)));
    return out;
  };
  const roost = [0, 0, 0, 1, PERCHED],
    thrown = [0, 0],
    goal = [0, 0, 0, 0, 0],
    drift = [0, 0, 0];
  const airs = new Airs(cast),
    eats = new Int8Array(cast);
  // Who had no place outside the glass when the stroke came.
  const borne = new Uint8Array(cast);
  // How far each has turned already to where it goes next.
  const leaving = new Float32Array(cast);
  const inGlass = [heart[0], heart[1], 0];
  // Bird k's story, or what the music wants of it instead. pace: of its story.
  const stage = (k, now, pace, dt, u) => {
    const b = airs.birds[k],
      had = now[4] > 0,
      flown = paid && after <= 5 && !held;
    thread(k, roost);
    const go = (to, at, how) => airs.follow(k, to, at, dt, how);
    // One swings out toward us, one away, the third goes between them.
    const bow = [0, 0.4 + 0.4 * (seat[k] % 2), [-1.1, 0.1, 1.1][seat[k] % 3]];
    if (held && after > 1.4) {
      const thread_ = b.to === 'thread';
      let called = thread_ || b.to === 'in';
      if (!called) {
        // One after another, in such an order that none passes over one that sits. One
        // far above the picture has longer to come.
        const at = b.seen ? b.p : inGlass,
          right = at[0] > roost[0],
          left = k === 7 && b.seen && at[0] < -0.4 && at[1] < 3;
        called = due < (left || (b.seen && at[1] > 5) ? 4.95 : b.seen ? 4.35 - 0.08 * (right ? seat[k] : 7 - seat[k]) : 4.6 - 0.2 * (7 - seat[k]));
        // Too late for some, when the stroke was not known in time.
        if (!b.seen && due < 1.4) called = false;
        if (called && left) {
          // The white bird does not fly round the glass: it goes in, is gone inside,
          // and comes out of the far face.
          go('in', [...inGlass, 1, 1], { long: lasting(b.p, inGlass, 3.4, 0.8, Math.max(0.8, due - 2)), last: [2.6, 0.1, 0] });
          eats[k] = 1;
          return 0;
        }
        if (called && !b.seen) {
          airs.put(k, inGlass, [2.3, 0.15, 0], PERCHED, 1);
          eats[k] = -1;
        }
      }
      if (b.to === 'in') {
        go('in', [...inGlass, 1, 1]);
        eats[k] = b.q < 1 ? 1 : -1;
        if (b.q < 1) return 0;
      }
      if (called) {
        // Those that come from far on the left sit down one after another, the furthest first.
        const way = Math.sign(roost[0] - b.p[0]);
        go('thread', roost, { seat: true, long: lasting(b.p, roost, 2.2, 1.5, Math.max(0.8, due - (b.p[1] > 5 ? (b.p[0] < -1 ? 0.7 + 0.15 * seat[k] : 1.3) : 0.6))), bow, last: [0.35 * way, -0.3, 0] });
        return 0;
      }
    }
    if (flown && b.seen && k === 7 && leaves) {
      // The white one was all their light, and is not needed now: up over the glass
      // and away, out of the top of the picture.
      const s = Math.max(0, after - 0.1);
      go('away', [roost[0] - 1.1 * s - 0.5 * s * s, roost[1] + 1.5 * s + 0.75 * s * s, 1.5 * smooth(0, 1, s), 1, PERCHED], { long: 0.6 });
      if (b.p[1] > 9) {
        leaves = false;
        gone = true;
        airs.hide(k);
      }
      return 1;
    }
    // Home one after another, the nearest first, not all in one heap. Sooner when the
    // wheel is waiting for them.
    const place = k < 7 ? play.order[k] : 7,
      home = (play.age > play.lift ? 2.2 : 2.7) + 0.17 * place;
    if (flown && b.seen && after < home && (b.to === 'thread' || b.to === 'fan' || b.to === 'in')) {
      if (b.to === 'in') eats[k] = 1;
      // Side by side as they sat, so that none crosses another's way.
      const e = smooth(0, 1.5, after),
        x = k === 7 ? 7.9 : 2.6 + 0.9 * seat[k];
      thrown[0] = x;
      thrown[1] = k < 7 ? exit[1] + 0.1 + (lane(k, 7) - exit[1]) * 1.45 : 3.5;
      goal[0] = mix(roost[0], thrown[0], e) + 0.25 * after;
      goal[1] = mix(roost[1], thrown[1], e) + 0.14 * Math.sin(3 * after + k) * e;
      goal[2] = (0.9 + 0.7 * Math.sin(1.9 * k)) * e;
      goal[3] = k < 7 ? 0 : 1;
      goal[4] = 1.1;
      go('fan', goal, { long: 1.3 });
      leaving[k] = smooth(home - 0.55, home - 0.15, after);
      return smooth(0, 0.35, after);
    }
    if (!had) {
      if (!b.seen) return 0;
      // Its story has put it away: back into the glass with it, if anybody sees it.
      const inside = Math.abs(b.p[0] - heart[0]) < 1.3 && b.p[1] < 1 && Math.abs(b.p[2]) < 0.9;
      if (inside || b.p[1] > 6 || b.p[0] < -6 || u.grown.value[k] <= 0.01) airs.hide(k);
      else {
        eats[k] = -1;
        go('glass', [...inGlass, b.white > 0.5 ? 1 : 0, 1], { long: lasting(b.p, inGlass, 2.8, 1.2), bow: [0, 0.3, 0.4], last: [-2, 0, 0] });
      }
      return 0;
    }
    if (play.rests(k, play.age)) {
      const [x, y] = play.perch(k),
        way = Math.sign(x - b.p[0]) || 1;
      goal[0] = x;
      goal[1] = y + perchHeight;
      goal[2] = wireDepth;
      goal[3] = 0;
      goal[4] = now[4];
      go('perch', goal, { seat: true, long: lasting(b.p, goal, 1.9, 1.5, 3), bow: [0, 0.35 + 0.2 * (place % 3), [-1.1, 0, 0.9][k % 3]], last: [0.35 * way, -0.35, 0] });
      return 0;
    }
    // Back into the story: over the glass, if it goes on beyond it.
    // All to one point out of the picture, each goes there on a way of its own.
    const over = b.p[0] > 0.8 && now[0] < -0.8 && now[1] < 3,
      off = b.p[0] > 0.8 && now[0] < -5 ? [0, 0.3 * (seat[k] - 4), [-1, 0.3, 1.6][seat[k] % 3]] : [0, 0, 0];
    go('tale', now, { pace, long: over ? 2.4 : b.to === 'perch' ? 0.9 : lasting(b.p, now, 2.6, 1.7, 3.8), bow: over ? [0, 2.2, 1.4] : off });
    return 0;
  };
  // Where each is this moment, and what it is doing.
  const places = Array.from({ length: cast }, () => new Float32Array(7)),
    ways = Array.from({ length: cast }, () => [1, 0, 0]),
    stroke = Float32Array.from(play.phase),
    flapped = new Float32Array(cast),
    looked = new Float32Array(cast),
    along = new T.Vector3(),
    // Where each was shown last, and how it really moves, pushes and all.
    shown = Array.from({ length: cast }, () => [0, 0, 0, 0]),
    moves = Array.from({ length: cast }, () => new T.Vector3()),
    flights = new Float32Array(cast);
  w.updates.push((clock) => {
    const dt = clamp(clock - (last ?? 0), 0, 0.1),
      t = play.age;
    // A redraw can change the viewport but cannot advance a landing.
    if (last === clock) return look(t);
    last = clock;
    foresee(dt);
    if (!held) seated = false;
    else if (!seated && after > 1.4 && (due < 4.4 || airs.birds.some((b) => b.seen && b.p[1] > 5))) seats();
    for (let k = 0; k < cast; k++) {
      const now = places[k],
        b = airs.birds[k];
      play.at(k, t, now);
      play.at(k, t + 0.04, then);
      for (let i = 0; i < 3; i++) drift[i] = then[4] > 0 && now[4] > 0 ? (then[i] - now[i]) / 0.04 : 0;
      const lit = u.grown.value[k],
        was = b.seen;
      // The last of its light is still on its way in when its story is over.
      if (k < 7 && now[4] === 0 && !held && t > play.lift && lit > 0 && was) now[4] = 1.25;
      eats[k] = leaving[k] = 0;
      const flung = (flights[k] = stage(k, now, drift, dt, u)),
        since = play.since(k, t);
      // Whoever is wanted on the thread or in the fan is all there. The white one
      // comes out of their light, so not before they are light.
      let mostly = 0;
      if (k === 7 && t > play.lift) for (let i = 0; i < 7; i++) if (airs.birds[i].seen) mostly = Math.max(mostly, u.grown.value[i]);
      const wanted = b.to !== 'tale' ? 1 : Math.min(play.grown(k, t), smooth(0.8, 0.3, mostly));
      u.grown.value[k] = was ? lit + clamp(wanted - lit, -0.95 * dt, 0.8 * dt) : k === 7 && t > play.lift && t < play.end && b.to === 'tale' ? 0 : wanted;
      u.through.value[k] = eats[k] || (b.to !== 'tale' && b.to !== 'thread' ? 0 : b.p[0] < 1.6 && b.p[0] > -1.6 && (k < 7 || b.to === 'thread') && b.p[1] < 1 ? -1 : k === 7 && t < split + 0.2 && b.q >= 1 ? 1 : 0);
      go.fromArray(b.pace);
      if (b.to === 'tale') {
        // The wheel is over: they all look the way the white one will go.
        const same = k === 7 ? +(t > split + 1) : t > play.lift ? play.abreast(t) : 0;
        if (same > 0) {
          if (go.lengthSq() > 1e-6) go.normalize();
          go.lerp(along.set(-1, 0.05, 0.25 - 0.2 * smooth(2.4, 5, t - play.merge)), smooth(0.1, 0.75, same));
        }
        // What of it is light already is drawn in to where the white one will be.
        const drawnIn = k < 7 && t > play.lift ? smooth(0.6, 0.1, u.grown.value[k]) : 0;
        if (drawnIn > 0) {
          play.together(t, then);
          for (let i = 0; i < 3; i++) b.p[i] = mix(b.p[i], then[i], drawnIn);
        }
      } else if (b.seat) {
        // It comes down with its breast to the air, and then sits level.
        const s = Math.max(1e-3, Math.hypot(go.x, go.z));
        go.set(go.x / s, clamp(go.y / s, -0.5, 0.6), go.z / s).lerp(along.set(b.side, 0.85, 0.2), 0.9 * Math.max(b.brake, b.near));
      } else if (flung > 0 && go.lengthSq() < 0.05) go.set(0.8, 0.5, 0.3);
      if (leaving[k] > 0 && now[4] > 0) go.normalize().lerp(along.set(now[0] - b.p[0], now[1] - b.p[1], now[2] - b.p[2]).normalize(), leaving[k]);
      if (go.lengthSq() < 1e-6) go.set(1, 0, 0);
      go.normalize();
      // Sitting birds look along their wire, this way or that.
      if (b.folded <= 0) looked[k] = play.look[k];
      const side = b.side * (b.to === 'thread' || play.look[k] === looked[k] ? 1 : -1);
      go.lerp(along.set(side * 0.8, 0.3 - 0.65 * strain, 0.36), smooth(0.1, 0.9, b.folded)).normalize();
      go.toArray(ways[k]);
      now.set(b.p);
      now[3] = b.white;
      now[4] = b.seen ? b.size : 0;
      now[6] = b.down;
      // Side by side they keep their places.
      now[5] = Math.max(b.firm, b.to === 'tale' && k < 7 && t > play.lift ? play.abreast(t) * smooth(0, 1, b.q) : 0);
    }
    wings.part(places, u.grown.value, dt);
    for (let k = 0; k < cast; k++) {
      const now = places[k],
        b = airs.birds[k],
        sits = smooth(0, 1, b.folded),
        flung = flights[k];
      // Whatever it means to look at, it looks where it flies until it is slow.
      const was = shown[k],
        real = moves[k];
      if (!was[3] || !b.seen) real.fromArray(b.pace);
      else if (dt > 0) real.lerp(along.set(now[0] - was[0], now[1] - was[1], now[2] - was[2]).divideScalar(dt), -Math.expm1(-16 * dt));
      for (let i = 0; i < 3; i++) was[i] = now[i];
      was[3] = +b.seen;
      const speed = real.length();
      let astray = 0,
        behind = 0;
      if (speed > 1e-3) {
        along.copy(real).divideScalar(speed);
        behind = smooth(0.5, 1.1, speed) * smooth(0.2, -0.3, go.fromArray(wings.birds[k].face).dot(along));
        go.fromArray(ways[k]);
        astray = smooth(0.5, 1.1, speed) * (1 - sits) * smooth(0.6, 0.1, go.dot(along));
        go.lerp(along, astray).toArray(ways[k]);
      }
      const { face, back, off } = wings.steer(k, ways[k], dt, {
        rate: Math.max(b.near > 0.5 || astray > 0.5 ? 6 : k === 7 ? 2.5 : 4.5, k < 7 ? 7 * behind : 0),
        sits,
        seen: b.seen,
      });
      if (b.seen) wings.carry(k, 1.6 * dt * off * (1 - b.firm));
      const hop = k < 7 && b.to === 'perch' ? Math.max(0, Math.sin(Math.PI * clamp(play.hopped[k] / 0.42))) * smooth(0.9, 1, sits) : 0;
      // Wings in to pass the faces of the glass.
      const tuck = now[1] < 1.3 ? smooth(1.9, 0.9, now[0]) * smooth(-2.4, -1.2, now[0]) * smooth(1.7, 1.1, now[2]) : 0;
      glassware.pass(k, now, 0.98 * now[4], clock);
      const size = 0.98 * now[4];
      let wire_ = 0, depth = now[2];
      if (k < 7) {
        const down = b.to === 'perch' ? sits * (1 - hop) : 0,
          bend = play.bend(k, dt, down);
        u.wireLoad.value[k].set(play.perch(k)[0], bend);
        // Keep the midpoint of the two shanks on the ray when the bird
        // pitches to look around. Use the same axes and scale as pose().
        const footY = (toe[0] * face[1] + toe[1] * back[1]) * size;
        const footZ = (toe[0] * face[2] + toe[1] * back[2]) * size;
        wire_ = (bend + pluck(k, clock) * u.light.value.w - footY - perchHeight) * down;
        depth -= footZ * down;
      }
      u.beam.value[k] = Math.max(sits, 0.6 * b.brake * b.near) * (b.to === 'thread' ? mix(0.5, 1, tense) : u.light.value.y * 0.36);
      u.spot.value[k].set(now[0], now[1] + 0.13 * hop + wire_, depth, size);
      u.ahead.value[k].set(...face, Math.max(0.25 * smooth(0.5, 0.9, hop) , b.feet) );
      // It looks about, now here, now there.
      const about = Math.sin(0.83 * clock + play.phase[k]) + Math.sin(0.47 * clock + 2.3 * play.phase[k]);
      u.above.value[k].set(...back, sits * (1 - strain) * 0.62 * clamp(1.7 * about, -1, 1));
      // Now and then, going level or down, it sets its wings and glides.
      const glide = smooth(0.35, 0.8, Math.sin(0.8 * t + play.phase[k])) * smooth(0.45, -0.1, face[1]) * (1 - b.brake);
      // Sitting, they lift their wings more and more, ready to be loosed.
      const ready = strain * (1 - flung) * sits * +(b.to === 'thread' || b.to === 'fan');
      const shake = still ? 0 : 0.16 * ready * Math.sin(27 * clock + 2 * k);
      // Braking it beats faster; the first beat of the flight begins with the wings up.
      stroke[k] += (play.flap[k] - flapped[k]) * (k === 7 ? 0.82 : 1) * (1 + 0.5 * b.brake);
      flapped[k] = play.flap[k];
      if (sits >= 0.99) stroke[k] = -0.3;
      const paces = Math.hypot(...b.pace);
      u.beatOf.value[k].set(
        stroke[k] + shake,
        mix(mix(Math.max(clamp(0.6 + 0.14 * paces, 0, 1) * (1 - glide), b.brake), 1, hop), 1, ready),
        Math.max(sits * (1 - 0.05 * hop) * (1 - 0.75 * ready), 0.62 * tuck),
        now[3],
      );
    }
    let at = 0;
    const away = t - play.lift,
      drawn = smooth(0.5, 2, away) * (1 - smooth(7.4, 9.2, away));
    if (drawn > 0) {
      for (let k = 0; k < 7; k++)
        for (let i = 0; i < TRAIL; i++) {
          play.at(k, Math.max(play.lift, t - 0.035 * i), then);
          const { off } = wings.birds[k],
            near = 1 - play.abreast(t),
            // Abreast they stand still in the picture, and their light streams back.
            on = 0.035 * i;
          trail.image.data.set(
            [then[0] + near * off[0] + 2.4 * on * play.abreast(t), then[1] + near * off[1], then[2] + near * off[2], 1 - i / (TRAIL - 1)],
            4 * at++,
          );
        }
      trail.needsUpdate = true;
    }
    // Not until all are back in the wheel, and then by and by.
    const trailing = drawn * (1 - smooth(0, 0.35, tense)) * (1 - Math.max(...flights)) * Math.min(...airs.birds.slice(0, 7).map((b) => (b.to === 'tale' ? smooth(0.7, 1, b.q) : 0)));
    u.trailOn.value = Math.min(trailing, u.trailOn.value + 0.7 * dt);
    const dark = play.many ? smooth(split + 15, split + 18, t) : smooth(play.lift + 1, play.lift + 3.5, t);
    u.light.value.set(
      smooth(-0.6, 1.4, t) * (1 - dark),
      (1 - dark) * (play.many ? 0.55 : 1),
      Math.max(0, t - split + 0.12) * 5.2,
      smooth(split + 3, split + 6, t) * (1 - smooth(play.end - 3, play.end, t)),
    );
    // The greatest moment pours a whole flock out of the glass. A flock still in the
    // air when a stroke gathers hurries away.
    for (const f of flocks) {
      if (f.age < 0) continue;
      const haste = due < 5 ? clamp((GONE - f.age) / Math.max(0.5, due - 2) - 1, 0, 4) : 0;
      f.rush += (haste - f.rush) * -Math.expm1(-3 * dt);
      f.age += dt * (1 + f.rush);
      if (f.age >= GONE) f.age = -1;
    }
    if (paid?.grand && paid !== pourer) {
      pourer = paid;
      // Close before the omen round's own flock is due, this one is that flock.
      if (send(after, 1) && t > split - 3.1) spent = play.round;
    }
    // An omen round has a flock of its own, which flies in along the ray.
    if (play.many && spent !== play.round && t > split + 0.9 && t < split + 9 && due >= 5 && send(0, 0))
      spent = play.round;
    const [one, two] = flocks;
    u.flocks.value.set(one.age, one.loosed, two.age, two.loosed);
    for (const mesh of drove) {
      mesh.geometry.instanceCount = two.age < 0 ? FLOCK : 2 * FLOCK;
      mesh.visible = one.age >= 0 || two.age >= 0;
    }
    // It flares where they leave it.
    if (flocks.some((f) => f.loosed && f.age > 0.05 && f.age < 1.5)) glassware.flare(exit, 0.05);
    // On the clock the shaders read: w.time is the music's, and runs apart from it.
    glassware.step(clock);
    u.turnOf.value = 0.16 * Math.sin(0.21 * w.time + 2 * w.design[3]) + 0.05 * w.design[6];
    look(t);
  });
  // A wire that a note has struck.
  const pluck = (k, clock) =>
    0.016 * Math.exp(-3.2 * play.hopped[k]) * Math.sin(38 * play.hopped[k]) +
    0.004 * Math.sin(1.3 * clock + k);
  u.struck = uniform(play.hopped);
  function look(t) {
    const v = w.movement.pose,
      k = still ? 0.25 : 1;
    // To the wires with the birds, and home with the white one.
    const out = play.many
      ? 0
      : smooth(split + 0.7, split + 5.6, t) * (1 - smooth(play.merge + 2.6, play.merge + 7, t));
    const wide = play.many
      ? smooth(split - 0.5, split + 3.5, t) * (1 - smooth(split + 16, split + 19.4, t))
      : 0;
    const close = smooth(play.lift + 5, play.lift + 9, t) * (1 - smooth(play.merge + 2.2, play.merge + 5, t));
    // The last shot eases back into the first, so that the next round begins without a leap.
    const early = Math.max(1 - smooth(split - 2.6, split + 0.6, t), smooth(play.end - 2.8, play.end, t));
    const x = mix(mix(0.35, -1.35, early), 8.1, out);
    const y = mix(mix(-0.05, 1.47, out), 1.45, wide);
    // By the visit's clock, not the round's: it must not leap when a round begins.
    const sway = k * (0.7 * Math.sin(0.13 * w.time + 1) + 0.25 * v[4]) * (1 - 0.6 * wide) * (1 - 0.85 * reading);
    // The whole fan has to be seen, from the glass to its far end.
    const spread = play.spread * (1 - near),
      cx = mix(x, 2.9, near),
      cy = mix(mix(y, 1.85, spread), 1.26, near),
      range = mix(mix(7.6, 9.2, out), 11.6, wide) - 1.5 * close + 0.25 * v[6];
    reading += ((words.live || words.due ? 1 : 0) - reading) * -Math.expm1(-1.6 * clamp(w.time - seenAt, 0, 0.1));
    seenAt = w.time;
    w.view(
      [
        cx + sway * (1 - 0.6 * near),
        cy + 0.35 + 0.12 * k * v[5] + lift * reading,
        mix(mix(range, 10.4, spread), 10.6, near),
      ],
      [cx, cy + lift * reading, 0],
      40 + 2.4 * spread,
      1.45,
    );
  }
  w.hero = () => ({ at: [0, -0.5, 0], radius: 1.25, turn: 0 });
  return w;
}

const light = /* glsl */ `
uniform vec4 light,surge;
uniform vec2 pull;
uniform float trailOn,turnOf;
uniform vec4 flocks;
const float floor_=${FLOOR.toFixed(2)};
// Seven colors that make white together.
vec3 seventh(int k){
  return k==0?vec3(1.,.07,.05):k==1?vec3(1.,.3,.02):k==2?vec3(1.,.72,.05):k==3?vec3(.1,.85,.2)
    :k==4?vec3(.05,.72,.95):k==5?vec3(.1,.22,1.):vec3(.56,.13,1.);
}
int voice(int k){return k*17/10;}
`;

function room(w) {
  backdrop(
    w,
    light +
      /* glsl */ `
    vec3 sky(vec3 dir,vec2 xy){
      // A dark room, a polished black table, one lamp somewhere above.
      vec3 c=vec3(.003,.003,.007)+dye[0]*.02;
      vec2 glow=vec2(dir.x/max(.2,-dir.z)*8.6+cameraPosition.x,abs(dir.y)/max(.2,-dir.z)*8.6);
      c+=mix(dye[0],dye[1],sat(.5+.06*glow.x))*.17*exp(-.055*sq(glow.x-1.5*light.w*4.)-.16*glow.y*glow.y)*(.7+.3*light.x);
      vec4 own=fieldAt(neuralB,field2,8,xy*.6+.012*clock+salt);
      c+=dye[1]*.018*(.5+.5*own.x)*bell(1.2*(xy.y-.35-.2*own.y))*bell(.7*(xy.x+.3*own.z));
      if(dir.y<-.004){
        vec3 p=cameraPosition+dir*((floor_-cameraPosition.y)/dir.y);
        float far=length(p.xz-vec2(cameraPosition.x,0.));
        c=mix(c,vec3(.0025,.0025,.005)+dye[0]*.02*exp(-.12*far),smoothstep(26.,9.,far)*.72);
        // The light of the glass lies on it: caustics, and the seven colors beside them.
        vec4 swim=fieldAt(neuralA,field1,16,p.xz*.55+salt);
        vec2 q=p.xz*1.5+.5*swim.xy;
        float net=pow(1.-abs(2.*noise(q*1.3+.06*clock)-1.),7.)+.6*pow(1.-abs(2.*noise(q*2.6-.05*clock)-1.),9.);
        float r=length(p.xz*vec2(1.,1.4));
        c+=dye[2]*light.x*(.07*exp(-.5*r)+.3*net*exp(-.6*r));
        vec2 from=p.xz-vec2(.4,.2);
        float a=atan(from.y-.25*from.x,from.x),l=length(from),x=(a+.42)/.84;
        if(x>0.&&x<1.&&light.z>0.){
          float s=x*7.,f=fract(s);
          int k=int(s);
          float edge=smoothstep(0.,.25,f)*smoothstep(1.,.75,f);
          c+=seventh(k)*edge*(.07+.2*spectrum[voice(k)])*light.y*exp(-.16*l)*smoothstep(.6,2.,l)
            *smoothstep(0.,2.,light.z-l)*(.7+.6*net);
        }
      }
      return c;
    }
  `,
  );
}

function glass(w) {
  // Local z is the length of the prism; it stands on one of its sides.
  const R = 1.7,
    deep = 0.95;
  const shape = new T.Shape();
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
    shape[i ? 'lineTo' : 'moveTo'](0.965 * R * Math.cos(a), 0.965 * R * Math.sin(a));
  }
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: 2 * deep - 0.06,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  });
  g.translate(0, 0, -deep + 0.03);
  batch(
    w,
    g,
    2,
    /* glsl */ `
    float flip=idx==0?1.:-1.;
    inner=p;
    vec3 n=normal;
    mat2 m=turn(-turnOf);
    p.xz=m*p.xz;n.xz=m*n.xz;
    p.y+=${(FLOOR + R / 2).toFixed(3)};
    // A blow rocks it on the table.
    mat2 rock_=turn(rock);
    vec2 edge=vec2(${(R * 0.866).toFixed(2)},floor_);
    p.xy=rock_*(p.xy-edge)+edge;n.xy=rock_*n.xy;
    facing=n;
    upright=p;
    p.y=floor_+flip*(p.y-floor_);
    alpha=flip;
  `,
    {
      order: -5,
      code: light + 'uniform float rock;varying vec3 inner,facing,upright;',
      fragmentCode:
        light +
        facing +
        /* glsl */ `
      varying vec3 inner,facing,upright;
      const vec2 sides[3]=vec2[3](vec2(.8660254,.5),vec2(-.8660254,.5),vec2(0.,-1.));
      // What the glass sees: two tall lamps, the dark, the table.
      vec3 studio_(vec3 d){
        vec2 pane=abs(fract(vec2(d.x*4.2+.1,d.y*3.2+.35))-.5);
        float window_=smoothstep(.46,.42,max(pane.x,pane.y))*smoothstep(.75,.6,abs(d.x-.18))*smoothstep(.62,.5,abs(d.y-.42))*step(.0,d.z);
        float tall=smoothstep(.9,.5,abs(d.y-.25));
        float lampA=smoothstep(.2,.13,abs(d.x+.62-.1*d.y))*tall*step(-.4,d.z);
        float lampB=smoothstep(.06,.03,abs(d.x-.72))*tall;
        float top=smoothstep(.86,.95,d.y);
        vec3 c=mix(vec3(.004,.004,.01),dye[0]*.16,exp(-5.*d.y*d.y));
        c+=mix(vec3(.75,.88,1.),dye[1],.3)*.42*window_*(.4+.6*d.y);
        c+=vec3(1.,.95,.88)*(.62*lampA+.9*lampB+.55*top);
        c+=dye[1]*.12*bell(5.*(d.y+.1));
        return c;
      }
      float through(vec3 p,vec3 d,float ior,int channel){
        // Into the glass, round inside it, and out.
        vec3 n=vec3(0.);
        float lines=0.,left_=1.;
        for(int i=0;i<5;i++){
          float t=9.;
          for(int k=0;k<3;k++){
            float s=dot(d.xy,sides[k]);
            if(s>1e-4){float q=(${(R / 2).toFixed(3)}-dot(p.xy,sides[k]))/s;if(q<t&&q>-.05){t=q;n=vec3(sides[k],0.);}}
          }
          if(abs(d.z)>1e-4){float q=(sign(d.z)*${deep.toFixed(2)}-p.z)/d.z;if(q<t&&q>-.05){t=q;n=vec3(0.,0.,sign(d.z));}}
          p+=d*max(t,.0);
          // The other edges, seen through the glass.
          vec3 to=${(R / 2).toFixed(3)}-vec3(dot(p.xy,sides[0]),dot(p.xy,sides[1]),dot(p.xy,sides[2]));
          float z_=${deep.toFixed(2)}-abs(p.z),a=min(to.x,min(to.y,to.z)),b=max(min(to.x,to.y),min(max(to.x,to.y),to.z));
          float second=max(min(a,z_),min(max(a,z_),b));
          lines+=left_*smoothstep(.045,.012,second);
          left_*=.55;
          vec3 o=refract(d,-n,ior);
          if(dot(o,o)>.01||i==4){
            vec3 e=studio_(dot(o,o)>.01?o:d);
            return (channel==0?e.r:channel==1?e.g:e.b)+.3*lines;
          }
          d=reflect(d,-n);
        }
        return 0.;
      }
    `,
      fragment: /* glsl */ `
      vec3 eye=cameraPosition;
      if(alpha<0.)eye.y=2.*floor_-eye.y;
      vec3 v=normalize(eye-upright),n=normalize(facing);
      mat2 back=turn(turnOf);
      vec3 vl=v,nl=n;
      vl.xz=back*vl.xz;nl.xz=back*nl.xz;
      float fres=.04+.96*pow(1.-sat(dot(n,v)),5.);
      // What struck it runs on through the glass: a ring that bends what is seen.
      vec3 hit=touched(vec3(upright.xy,${deep.toFixed(2)}),clock);
      vec3 seen=inner+vec3(.6,.35,0.)*(hit.x+hit.y);
      vec3 c;
      for(int k=0;k<3;k++){
        float ior=1.45+.07*float(k);
        c[k]=through(seen,refract(-vl,nl,1./ior),ior,k);
      }
      c+=mix(vec3(1.,.96,.88),dye[2],.2)*(1.4*max(0.,hit.z-.012)+.32*abs(hit.y)+.15*abs(hit.x));
      c*=vec3(.82,.9,.95);
      c+=studio_(reflect(-vl,nl))*(fres+.03);
      // The edges are cut, and catch the light.
      float cut=smoothstep(.985,.93,max(max(abs(nl.z),dot(nl.xy,sides[0])),max(dot(nl.xy,sides[1]),dot(nl.xy,sides[2]))));
      c+=mix(vec3(1.),dye[2],.3)*cut*(.14+.3*light.x);
      // Drawn shut, all the light there is gathers inside it.
      if(surge.x>0.)c+=vec3(1.,.97,.9)*surge.x*(1.+.9*pull.x)*(.55*exp(-2.4*length(inner.xy))+.5*cut);
      // It fills with white where the ray goes in, and glows when a bird does.
      float in_=length((inner.xy-vec2(-.75,.26))*vec2(1.,1.)),out_=length(inner.xy-vec2(.75,.3));
      float pass=bell(1.6*(light.z*.19-.15))*smoothstep(0.,2.6,light.z);
      c+=vec3(1.,.97,.9)*light.x*(.3*exp(-3.6*in_)+.55*pass*exp(-1.6*in_));
      float x=sat(.5-(inner.y-.3)*2.2);
      c+=seventh(int(min(6.,x*7.)))*light.y*min(1.,light.z)*.2*exp(-3.4*out_);
      float mirror_=alpha<0.?.2*exp(.5*(at.y-floor_)):1.;
      gl_FragColor=vec4(c*mirror_,1.);
    `,
    },
  );
}

// One ray in; seven out, that bend until they run side by side. Each is a string.
function rays(w) {
  sheet(
    w,
    16,
    90,
    1,
    /* glsl */ `
    int n=idx%8;
    float down=idx<8?1.:-1.,x=st.y*2.-1.,s=st.x;
    vec2 q,on;
    vec3 c;
    float wide=.075,charged=max(surge.x,surge.y),lit=max(light.x,charged);
    if(n==7){
      // From the left edge, through the first face.
      float X=mix(-15.,${gate[0].toFixed(2)},s);
      q=vec2(X,${gate[1].toFixed(2)}+.085*(X-(${gate[0].toFixed(2)})));
      on=vec2(1.,.085);
      c=vec3(1.,.97,.9)*(.55+.8*spectrum[0]+.6*surge.x)*lit;
      alpha=smoothstep(0.,.05,lit*1.05-s);
      wide=.1+.07*surge.x;
    }else{
      float X=mix(${gate[0].toFixed(2)},24.,s*s*.6+.4*s),k=float(n);
      float f=sat((X-${exit[0].toFixed(2)})/${(wire - exit[0]).toFixed(2)});
      float line_=${highRay}-${spacing}*k;
      float y=mix(${exit[1].toFixed(2)},line_,f*(1.5-.5*f*f));
      float in_=smoothstep(${gate[0].toFixed(2)},${exit[0].toFixed(2)},X);
      if(X<${exit[0].toFixed(2)})y=mix(${gate[1].toFixed(2)},${exit[1].toFixed(2)}-.045*(k-3.),in_);
      else y-=.045*(k-3.)*(1.-f);
      // The note that struck it still runs in it.
      float age=struck[n];
      y+=light.w*f*(.016*exp(-3.2*age)*sin(38.*age)+.004*sin(1.3*clock+k));
      vec2 load_=wireLoad[n];
      y+=load_.y*bell((X-load_.x)*.94)*f;
      q=vec2(X,y);on=vec2(1.,f<1.?.1*line_:0.);
      c=seventh(n)*(.6+1.5*spectrum[voice(n)]*spectrum[voice(n)])*(1.+.7*exp(-3.2*age));
      float past=max(0.,X-${exit[0].toFixed(2)}),ends=1.;
      if(surge.y>0.){
        float g=surge.y*(1.+surge.w),open_=sat(past/4.);
        // A wide fan, a bow of rainbows, or seven beams that sweep like lamps.
        if(surge.z<.5)q.y+=(q.y-(${exit[1].toFixed(2)}))*.75*g;
        else if(surge.z<1.5){
          float R=4.4-.34*k;
          q.y=mix(q.y,${exit[1].toFixed(2)}+R*sin(min(past*1.3/R,3.34)),sat(g)*step(0.,X-${exit[0].toFixed(2)}));
          // Each bow fades out where it comes down.
          ends=mix(1.,smoothstep(3.3,2.7,past*1.3/R),sat(4.*g));
        }else{
          q.y+=(q.y-(${exit[1].toFixed(2)}))*.45*g+g*.11*past*sin(1.1*clock+k*.5);
        }
        wide+=.09*g;
        c*=1.+.7*surge.y;
      }
      if(surge.x>0.){
        float taut=surge.x*in_,mid=${exit[1].toFixed(2)}+.07*past-${SAG}*pull.x*sin(3.14159*sat((X-.8)/6.8));
        q.y=mix(q.y,mid,taut);
        on=mix(on,vec2(1.,.07),taut);
        // Seven laid on one another are white enough.
        c=mix(c,vec3(.3,.29,.27)*(1.+.5*pull.x),surge.x);
        // What gathers runs home along it to the glass.
        c*=1.+.5*pull.x*pull.y*bell(3.*(fract(X*.22+.9*clock)-.5));
      }
      c=mix(vec3(.9)*(1.-.7*surge.x),c,smoothstep(.1,.7,in_))*max(light.y,charged);
      alpha=max(smoothstep(0.,1.,light.z-(X-(${gate[0].toFixed(2)}))),smoothstep(0.,.3,charged))*mix(.35,1.,in_)*ends;
      wide=mix(wide,.055,f*(1.-surge.y));
    }
    on=normalize(on);
    q+=vec2(-on.y,on.x)*x*wide;
    p=vec3(q,${wireDepth});
    p.y=floor_+down*(p.y-floor_);
    paint=c*(down<0.?.16:1.);
    gone=vec2(n==${writer}&&down>0.?1.:0.,q.x);
  `,
    {
      order: 3,
      material: additive,
      code: light + 'uniform float struck[7];uniform vec2 wireLoad[7];varying vec2 gone;',
      fragmentCode: 'uniform vec3 stave;varying vec2 gone;',
      fragment: /* glsl */ `
      float x=st.y*2.-1.;
      // What has left to write is not also on the line.
      float here=1.-stave.z*step(.5,gone.x)*step(stave.x,gone.y)*step(gone.y,stave.y);
      gl_FragColor=vec4(paint*(bell(x*9.)*1.3+.2*bell(x*2.6)),alpha*here*smoothstep(1.,.8,abs(x)));
    `,
    },
  );
}

// Where the birds have been when they wheel.
function ribbons(w) {
  sheet(
    w,
    14,
    TRAIL - 1,
    1,
    /* glsl */ `
    int k=idx%7,i=int(st.x*${TRAIL - 1}.+.5);
    vec4 a=texelFetch(trail,ivec2(i,k),0),b=texelFetch(trail,ivec2(min(i+1,${TRAIL - 1}),k),0),
      z=texelFetch(trail,ivec2(max(i-1,0),k),0);
    vec3 on=z.xyz-b.xyz+vec3(1e-4,0.,0.);
    p=a.xyz+normalize(cross(on,cameraPosition-a.xyz))*(st.y*2.-1.)*(.03+.2*sq(a.w));
    if(idx>6)p.y=2.*floor_-p.y;
    paint=seventh(k)*(.35+.9*spectrum[voice(k)])*(idx>6?.16:1.);
    alpha=a.w*a.w*trailOn*smoothstep(0.,.1,st.x);
  `,
    {
      order: 4,
      material: additive,
      code: light + 'uniform highp sampler2D trail;',
      fragment:
        'float x=st.y*2.-1.;gl_FragColor=vec4(paint*(.6*bell(x*2.)+.5*bell(x*8.)),alpha*smoothstep(1.,.7,abs(x)));',
    },
  );
}

const lamp = `${light}${plumage}${edges}`;
// A raven is five thousand points: only those that are there and in the picture are
// worked out. Which they are, in their order, is told to the shader.
const across_ = new T.Vector2();
function pixel(w, renderer, camera) {
  const high = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(across_).y;
  w.uniforms.dot_.value = 2 / (camera.projectionMatrix.elements[5] * high);
}
function inView(w, mesh, name, n) {
  const list = w.uniforms[name].value,
    { spot, grown } = w.uniforms,
    turned = new T.Matrix4(),
    frame = new T.Frustum(),
    round = new T.Sphere();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    pixel(w, renderer, camera);
    frame.setFromProjectionMatrix(turned.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let count = 0;
    for (let i = 0; i < n; i++) {
      const k = cast - 1 - (i % cast),
        s = spot.value[k];
      if (s.w < 0.002 || grown.value[k] <= 0) continue;
      round.center.set(s.x, i < cast ? s.y : 2 * FLOOR - s.y, s.z);
      round.radius = 1.5 * s.w;
      if (frame.intersectsSphere(round)) list[count++] = i;
    }
    mesh.geometry.instanceCount = count;
  };
}
function birds(w) {
  w.uniforms.shown = uniform(new Array(2 * cast).fill(0));
  w.uniforms.rimmed = uniform(new Array(cast).fill(0));
  const shape = raven(),
    body = (list) => /* glsl */ `
    // The white one first: what fades is laid over it, and must not cut it out.
    int one=${list}[gl_InstanceID],k=${cast - 1}-one%${cast};
    vec4 s=spot[k],b=beatOf[k];
    vec3 n,wide=vec3(0.);
    bool here=s.w>=.002&&grown[k]>0.;
    if(here){
      p=limb(k,b.x,b.y,b.z,ahead[k].w,grown[k],above[k].w,n,wide);
      vec3 none=vec3(0.);
      pose(p,n,ahead[k].xyz,above[k].xyz);
      pose(wide,none,ahead[k].xyz,above[k].xyz);
      p=stout(s.xyz+p*s.w,n,wide,s.w);
    }
    tint=vec4(float(min(k,6)),k<7?b.w:1.,1.,0.);
    loud=k<7?spectrum[voice(k)]:0.;
    if(one>=${cast}){p.y=2.*floor_-p.y;tint.z=.22;}
    there=grown[k];
    under=beam[k];from_=s.y-.22*s.w;
    if(!here)p=vec3(0.,0.,99.);
    eats=through[k];
    face=n;feather=plume;piece=part;
  `,
    code = `uniform int shown[${2 * cast}],rimmed[${cast}];${light}varying float eats,loud,there,under,from_;uniform float through[${cast}],grown[${cast}],beam[${cast}];uniform vec4 spot[${cast}],ahead[${cast}],above[${cast}],beatOf[${cast}];${flight}`,
    fragmentCode = `varying float eats,loud,there,under,from_;${lamp}`,
    fragment = /* glsl */ `
      // Past the middle of the glass, what went in is light now.
      if(eats*(at.x-.1)>0.)discard;
      vec3 wire_=under>.01?mix(seventh(int(tint.x+.5)),vec3(1.,.97,.9),tint.y)*under*(.85*exp(-5.*max(0.,at.y-from_))):vec3(0.);
      closed=sat(3.*under)*(1.-tint.y);
      vec3 c=bird(at,loud,there,wire_);
      if(tint.z<.5)c*=tint.z*exp(1.1*(at.y-floor_));
      float covers=covered(at,there);
    `;
  const solid = batch(w, shape, 2 * cast, body('shown'), {
    order: -2,
    code,
    fragmentCode,
    fragment: whole.early + fragment + whole.fragment,
  });
  // Nobody sees the edges of what is in the table.
  const rims = batch(w, shape, cast, body('rimmed'), {
    order: 1,
    code,
    fragmentCode,
    fragment: fringe.early + fragment + fringe.fragment,
    material: fringe.material,
  });
  inView(w, solid, 'shown', 2 * cast);
  inView(w, rims, 'rimmed', cast);
}

function flock(w) {
  const shape = mote(),
    body = /* glsl */ `
    vec4 own=A,more=C;
    int two=idx/${FLOCK};
    float one=mod(id,${FLOCK}.),flockAge=two>0?flocks.z:flocks.x,loosed=two>0?flocks.w:flocks.y;
    int k=(idx-two*${FLOCK})%7;
    float K=float(k),dice=chance(one),d2=chance(one+.31),d3=chance(one+.67);
    // Four abreast in each of seven streams, which are ragged and run into each other.
    int file=(idx-two*${FLOCK})/7%4;
    float born=7.*(one/${FLOCK}.)+.75*dice;
    float K_=K+(1.7*(d3-.5)+.45*sin(1.3*born+2.1*K))*smoothstep(9.4,12.,2.7*(flockAge-born));
    float s=2.7*(flockAge-born);
    // Poured out, the first are already inside the glass; the rest come in along the ray.
    bool poured=loosed>.5&&born<3.6;
    if(loosed>.5)s=poured?8.1+2.7*(flockAge-.7*born):2.7*(flockAge-born+3.6);
    vec3 a=way(K_,s),b=way(K_,s+.12);
    if(poured&&s<9.){
      float u=(s-8.1)/.9;
      a=vec3(mix(vec2(${heart[0].toFixed(2)},${heart[1].toFixed(2)}),vec2(${exit[0].toFixed(2)},${exit[1].toFixed(2)}),u),0.);
      b=a+vec3(.12,.02,0.);
    }
    // The prism is long, and they pass it side by side; only their heights draw together.
    float open=smoothstep(.0,3.,abs(s-9.3));
    vec3 off=vec3((dice-.5)*.12,(d2-.5)*.42+.05*own.y+.09*(float(file%2)-.5),(float(file)-1.5)*.56+(d3-.5)*.8*open+.05*own.x);
    off.y=mix(.05*(3.-K)+.07*(float(file%2)-.5),off.y,open)+.03*sin(1.1*clock+one);
    off.z*=mix(.72,1.,open);
    vec3 center=a+off;
    vec3 n=vec3(0.,1.,0.),wide=vec3(0.);
    // Eight past the top of its bow it is far outside the picture.
    float end_=17.+(1.25+1.5708-.87)*bow_(K_);
    float size=mix(.27,.5,d2*d2)*smoothstep(-.2,.6,s)*mix(.55,1.,open);
    // Those that are not there, or not in the picture, are not worked out.
    vec4 on_=projectionMatrix*modelViewMatrix*vec4(center,1.);
    vec2 past_=abs(on_.xy)-1.1*size*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    if(flockAge<0.||size<.002||s>end_+1.||(poured&&s<8.1)||max(past_.x,past_.y)>on_.w){p=vec3(0.,0.,99.);thin=1.;reach=0.;}
    else{
      // The beat runs down the flock as a wave; most of it glides.
      float hz=.075*wingbeatHz(doveBeats,k);
      p=limb(k,6.2831853*(hz*clock-.55*born+.1*dice),mix(.04,.5,smoothstep(.1,.9,sin(1.7*born-.5*clock+.35*K+1.5*dice))),0.,0.,1.,0.,n,wide);
      vec3 on=normalize(b-a+vec3(1e-4,0.,0.)),none=vec3(0.);
      // They lean into the bow. A back that is only up would flip where they climb
      // straight up, all of them in a moment.
      vec3 back=vec3(-.55,.75,.5)+.22*vec3(d3-.5,0.,sin(.5*clock+6.28*dice));
      p*=vec3(mix(.92,1.1,d3),1.,mix(.88,1.12,dice));
      back=normalize(back-on*dot(back,on));
      pose(p,n,on,back);
      pose(wide,none,on,back);
      p=stout(center+p*size,n,wide,size);
    }
    float white=max(smoothstep(9.9,9.2,s),smoothstep(end_-6.,end_-3.,s));
    // Its color is its place in the bow, and not one of seven.
    tint=vec4(clamp(K_,0.,6.),white,1.,own.z);
    loud=spectrum[voice(k)];
    face=n;feather=plume;piece=part;
  `,
    code = `${light}varying float loud;${flight}
      // In no order: numbers spread evenly would set them in rows.
      float chance(float x){return fract(sin(12.9898*x+4.1)*43758.5453);}
      float bow_(float k){return ${bow(0).toFixed(2)}-.43*k;}
      // The same way as in prism-play.js, with the ray before it.
      vec3 way(float k,float s){
        if(s<9.){
          float x=${gate[0].toFixed(2)}-9.+s;
          return vec3(x,${gate[1].toFixed(2)}+.085*(s-9.),0.);
        }
        s-=9.;
        float R=bow_(k),first=1.25*R;
        if(s<first){
          float u=s/first;
          vec2 p=sq(1.-u)*vec2(${exit[0].toFixed(2)},${exit[1].toFixed(2)})+2.*u*(1.-u)*vec2(1.02*R,-.95)+u*u*vec2(R*.645,floor_+R*.764);
          return vec3(p,-1.6*u);
        }
        float q=.87+(s-first)/R;
        if(q<1.5708)return vec3(R*cos(q),floor_+R*sin(q),-1.6);
        // From the top of the bow on and up, out of the top left of the picture.
        float d=min(12.,(q-1.5708)*R),top=floor_+R;
        return vec3(-d,top+(7.-top)/49.*d*d,-1.6);
      }`,
    fragmentCode = `varying float loud;const float there=1.;${lamp}`,
      // The same plumage, as much of it as can be seen from there.
    fragment = /* glsl */ `
      vec3 n=normalize(face),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      const vec3 key=vec3(-.336,.816,.48);
      float ndv=dot(n,v),lam=sat(dot(n,key)*.62+.38),shine=pow(sat(dot(n,normalize(key+v))),7.),graze=pow(1.-ndv,2.6);
      float wing_=step(.5,piece),t=feather.y,burn=wing_*max(smoothstep(.5,1.2,reach),.4*smoothstep(.6,.85,t));
      // The quills of a spread wing, for as long as there is room for them.
      float quills=reach*24.,fine=wing_*smoothstep(.5,.15,fwidth(quills));
      float shade=mix(1.,mix(.35,1.1,abs(fract(quills)*2.-1.)),fine*.8);
      // Dark at the shoulder, with the coverts lying in rows over the quills, and light
      // coming through the quills.
      shade*=wing_>0.?mix(.2,1.02,smoothstep(.12,.75,reach))*mix(.5,1.,smoothstep(0.,.35,fract(t*3.+.1))):.4;
      // The smaller it is on the screen, the evener.
      shade=mix(shade,.72,smoothstep(.03,.1,fwidth(reach)+fwidth(feather.x)*.02));
      vec3 hue=band(tint.x+.5*(ndv-.6)+.25*tint.w)*(1.+.7*smoothstep(4.,5.,tint.x));
      vec3 dark=vec3(0.),pale=vec3(0.);
      if(tint.y<.999)dark=vec3(.0085,.009,.0125)*(.35+lam)+hue*shade*(.006+.2*shine*shine+.01*lam+.3*graze*graze+.34*burn*burn*burn*(.3+.7*lam))*(.85+.4*loud);
      if(tint.y>.001){
        shade=mix(.55,1.,shade);
        pale=vec3(.62,.61,.64)*shade*(.12+.75*lam)+(band(6.*sat(reach*.8))*.5+.1)*(.3*burn+.3*graze);
      }
      vec3 c=mix(dark,pale,tint.y);
      float covers=covered(at,there);
    `;
  return [
    batch(w, shape, 2 * FLOCK, body, { order: -1, code, fragmentCode, fragment: whole.early + fragment + whole.fragment }),
    batch(w, shape, 2 * FLOCK, body, {
      order: 0,
      code,
      fragmentCode,
      fragment: fringe.early + fragment + fringe.fragment,
      material: fringe.material,
    }),
  ];
}
