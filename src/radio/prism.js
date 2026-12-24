import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { studio, backdrop, batch, sheet, additive } from './stage.js';
import { omens } from './dream.js';
import { dove, mote, flight, plumage } from './prism-bird.js';
import { wingbeats } from './fliers.js';
import { FLOOR, Play, bow, cast, exit, gate, heart, lane, split, wire } from './prism-play.js';
import { facing, knocks } from './prism-glass.js';
import { lift, staved, writer } from './prism-words.js';

// Newton's experiment with birds. A white dove flies along a ray of light into a
// glass prism, and seven come out, each in one color. They sit on their seven
// rays as on wires and hop to the notes; then they fly so closely that they are
// one white bird again. Now and then a whole flock comes, and leaves as a rainbow.
const TRAIL = 44;
const FLOCK = 812;
// When the last of a poured flock is out of the picture.
const GONE = 14.3;
const PERCHED = 0.88;

export function prism(models, seed) {
  const w = studio(models, seed, 'prism', { bloom: 0.13, exposure: 1 });
  w.palette([0x2447b8, 0x6a4bd0, 0xffc890], [0x14607a, 0x3b6fd0, 0xffb0a0], [0x53308f, 0xb0487a, 0xffd0a0]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const u = w.uniforms;
  const omen = omens(w, { rest: 40, first: 34, rise: 1, hold: 19, fall: 2, ready: () => play.ready() });
  // One recorded dove's beat for each bird, at half its pace: a real one is too
  // quick to be seen from a sofa.
  const painted = wingbeats(w).table('dove', cast, { seed, most: 20 });
  const rates = Float32Array.from({ length: cast }, (_, k) => 0.45 * painted.data[4 * 32 * (3 * k + 2) + 2]);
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
    beatOf: four(cast),
    // The ray in, the seven out, how far they have come; how open they are to notes.
    light: uniform(new T.Vector4()),
    // For each of the two flocks, the seconds since it came (less than nothing when
    // there is none), then whether it pours out of the glass at once.
    flocks: uniform(new T.Vector4(-1, 0, -1, 0)),
    // Each bird going into the glass (1), where only what has not passed its middle
    // is drawn, or coming out of it (-1), where only what has.
    through: uniform(new Float32Array(cast)),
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
  birds(w);
  const drove = flock(w);
  const words = staved(w, play, () => tense);
  // The view lifts a little while the string writes.
  let reading = 0,
    seenAt = 0;

  const stood = Array.from({ length: cast }, () => [heart[0], heart[1], 0]);
  const now = new Float32Array(6),
    then = new Float32Array(6),
    lean = new Float32Array(cast),
    face = Array.from({ length: cast }, () => [1, 0, 0]);
  let last = 0;
  const go = new T.Vector3();
  // See src/radio/foresight.js.
  let tense = 0,
    strain = 0,
    held = null,
    paid = null,
    after = 99,
    near = 0,
    huddle = 0,
    burst = 0,
    due = 9,
    // Birds that have left the picture set out for home before a stroke.
    recall = 0,
    // The round that has had its flock.
    spent = -1,
    pourer = null,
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
      { until } = f,
      [ebb, still_] = f.pause;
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
        launch[k] = waiting(k);
      }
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
    huddle += (Math.max(ebb, still_) - huddle) * -Math.expm1(-4 * dt);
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
  // Each takes the seat that matches its perch, so none passes through another on
  // the way, and a bird's length lies between neighbors. The white one is nearest.
  const seat = new Uint8Array(cast);
  const seats = () => {
    for (let k = 0; k < 7; k++) seat[k] = play.order[k] + 1;
  };
  seats();
  const thread = (k, out) => {
    let x = mix(1.2 + 0.99 * seat[k], 4.7 + 0.95 * (seat[k] - 3.5), huddle);
    // They crowd together where it sags.
    x = mix(x, 4.7 + 0.96 * (seat[k] - 3.5), strain);
    out[0] = x;
    out[1] = exit[1] + 0.07 * (x - exit[0]) + 0.19 - 0.7 * strain * Math.sin((Math.PI * clamp((x - 0.8) / 6.8)));
  };
  const roost = [0, 0],
    thrown = [0, 0];
  // How far a bird that was in the glass has come out to its place on the thread.
  const waiting = (k) => smooth(0, 1, clamp((tense - 0.18 - 0.08 * (7 - seat[k])) / 0.28));
  const borne = new Uint8Array(cast),
    launch = new Float32Array(cast);
  const stage = (k, now) => {
    thread(k, roost);
    const flown = paid && after <= 5;
    if (tense > 0 && !(flown && borne[k])) {
      // No bird is made out of nothing: one with no place flies out of the glass.
      // On the stroke it holds its seat until the fan has taken it: its story may
      // be far off, and it must not start back there.
      const had = now[4] > 0,
        q = !had ? waiting(k) : flown ? Math.max(tense, smooth(0.7, 0.35, after)) : tense;
      now[3] = mix(now[3], 1, tense);
      // A little smaller on the thread, so that wing does not lie over wing.
      now[4] = had ? mix(now[4], PERCHED, tense) : q > 0 ? PERCHED : 0;
      // One from inside shows nothing behind it.
      if (!had) u.through.value[k] = -1;
      if (k === 7 && !flown && had && now[0] < 0.1) {
        // The white bird does not fly through the glass: it goes in, is gone
        // inside, and comes out of the far face.
        const inside = q < 0.5,
          p = inside ? smooth(0, 0.5, q) : smooth(0.5, 1, q),
          from = inside ? now : heart,
          to = inside ? heart : roost;
        now[0] = mix(from[0], to[0], p);
        now[1] = mix(from[1], to[1], p);
        now[2] = mix(inside ? now[2] : 0, 0, p);
        now[4] = inside ? mix(1.6, 1, smooth(0.8, 1, p)) : mix(1, PERCHED, p);
        u.through.value[k] = inside ? 1 : -1;
      } else {
        // They leave one after another, the farthest first, fanned apart.
        const fan = had ? 0 : Math.sin(Math.PI * q);
        // One far above the picture has longer to come, and starts sooner.
        const come = now[0] < -6 && now[1] > 5 ? Math.max(q, recall) : q;
        now[0] = mix(now[0], roost[0], come);
        now[1] = mix(now[1], roost[1], come) + 0.3 * fan * Math.cos(2.4 * k);
        now[2] = mix(now[2], 0, come) + 0.7 * fan * Math.sin(2.4 * k);
      }
      now[5] = mix(now[5], 1, had ? smooth(0.6, 0.95, tense) : smooth(0.85, 0.98, q));
    }
    if (!flown) return 0;
    // Home one after another, the nearest first, not all in one heap.
    const back = borne[k] ? smooth(2.4 + 0.14 * k, 4 + 0.14 * k, after) : smooth(2.6, 5, after),
      e = smooth(0, 1.5, after);
    const x = k < 7 ? 3.1 + 0.62 * k : 6.4;
    thrown[0] = x;
    thrown[1] = k < 7 ? exit[1] + 0.3 + (lane(k, 7) - exit[1]) * 1.3 : 3;
    if (borne[k]) {
      if (k < 7 || play.age > split + 0.2) u.through.value[k] = -1;
      const q = launch[k],
        from0 = mix(heart[0], roost[0], q),
        from1 = mix(heart[1], roost[1], q);
      const x0 = mix(from0, thrown[0], e) + 0.25 * after * (1 - back),
        y0 = mix(from1, thrown[1], e) + 0.14 * Math.sin(3 * after + k) * e;
      // Home again: to wherever its story has it by now, the glass if nowhere.
      const there = now[4] > 0 ? now[4] : 1;
      now[0] = mix(x0, now[0], back);
      now[1] = mix(y0, now[1], back);
      now[2] = mix(0.7 * Math.sin(1.9 * k) * e, now[2], back);
      now[3] = k < 7 ? mix(1 - e, now[3], back) : 1;
      now[4] = q > 0 ? mix(mix(PERCHED, 1.3, e), there, back) : 0;
      now[5] = 0;
      return q > 0 ? smooth(0, 0.35, after) * (1 - back) : 0;
    }
    const free = smooth(0, 0.35, after) * (1 - back);
    now[0] = mix(now[0], mix(roost[0], thrown[0], e) + 0.25 * after, free);
    now[1] = mix(now[1], mix(roost[1], thrown[1], e) + 0.14 * Math.sin(3 * after + k), free);
    now[2] = mix(now[2], 0.7 * Math.sin(1.9 * k), free);
    now[3] = mix(now[3], k < 7 ? 0 : 1, free);
    // One whose story has put it away keeps its size until it is inside the glass.
    now[4] = mix(now[4] || 1, 1.45, free);
    now[5] = mix(now[5], 0, free);
    return free;
  };
  w.updates.push((clock) => {
    const dt = clamp(clock - last, 0, 0.1),
      t = play.age;
    last = clock;
    foresee(dt);
    recall += ((due < 5 ? smooth(5, 3, due) : 0) - recall) * -Math.expm1(-7 * dt);
    if (tense === 0) seats();
    for (let k = 0; k < cast; k++) {
      play.at(k, t, now);
      play.at(k, t + 0.04, then);
      go.set(then[0] - now[0], then[1] - now[1], then[2] - now[2]);
      const since = play.since(k, t);
      u.through.value[k] =
        k < 7 ? (since >= 0 && since < 1 ? -1 : 0) : t < split + 0.2 && !(paid && after <= 5) ? 1 : 0;
      const pace = go.length() / 0.04,
        flung = stage(k, now),
        sits = now[5];
      // Sitting birds look along their wire, this way or that. On the one thread
      // they all watch the glass.
      const side = tense > 0.5 ? -1 : k < 7 && play.look[k] ? -1 : 1;
      const hop = k < 7 ? Math.max(0, Math.sin(Math.PI * clamp(play.hopped[k] / 0.34))) * sits : 0;
      if (k < 7 && t > play.lift + 5.6)
        go.lerp(new T.Vector3(-1, 0.05, 0.25), smooth(5.6, 7.2, t - play.lift));
      if (k === 7 && t > split + 1) go.set(-1, 0.05, 0.25 - 0.2 * smooth(2.4, 5, t - play.merge));
      if (flung > 0.5) go.set(thrown[0] - roost[0], 0.6 * (thrown[1] - roost[1]), 0.5);
      // One that is only staged looks where it is going.
      const moved = stood[k];
      const staged = then[4] <= 0 || borne[k] || (paid && after > 1.5 && after <= 5);
      if (dt > 0 && staged && Math.hypot(now[0] - moved[0], now[1] - moved[1]) > 0.4 * dt)
        go.set(now[0] - moved[0], now[1] - moved[1], now[2] - moved[2]);
      moved[0] = now[0];
      moved[1] = now[1];
      moved[2] = now[2];
      if (go.lengthSq() < 1e-9) go.set(1, 0, 0);
      go.normalize();
      go.lerp(new T.Vector3(side * 0.8, 0.36 - 0.75 * strain, 0.36), smooth(0.5, 1, sits)).normalize();
      const f = face[k],
        ease = -Math.expm1(-dt * (sits > 0.5 || after < 1 ? 6 : 14));
      const swing = f[0] * go.z - f[2] * go.x;
      for (const [i, v] of [go.x, go.y, go.z].entries()) f[i] = mix(f[i], v, ease || (dt ? 0 : 1));
      const n = Math.hypot(...f) || 1;
      lean[k] += (clamp(1.6 * swing, -0.7, 0.7) * (1 - sits) - lean[k]) * -Math.expm1(-3 * dt);
      // Wings in to pass the faces of the glass.
      const tuck = now[1] < 1.3 ? smooth(1.9, 0.9, now[0]) * smooth(-2.4, -1.2, now[0]) : 0;
      glassware.pass(k, now, 0.98 * now[4], clock);
      const wire_ = k < 7 ? pluck(k, clock) * sits * 0.6 : 0;
      u.spot.value[k].set(now[0], now[1] + 0.17 * hop + wire_, now[2], 0.98 * now[4]);
      // Seen from the side a level wing is only a line, so it shows us its back.
      const tip = k === 7 ? 0.42 * Math.sign(f[0]) : -0.42 * smooth(5.6, 7.6, t - play.lift);
      u.ahead.value[k].set(f[0] / n, f[1] / n, f[2] / n, lean[k] + tip);
      // Now and then, going level or down, it sets its wings and glides.
      const glide = smooth(0.6, 0.9, Math.sin(0.9 * t + play.phase[k])) * smooth(0.4, -0.2, go.y);
      const near = k === 7 || t > play.lift + 5.6;
      // All in step when they are one.
      const step = near ? play.flap[7] * 0.82 : play.flap[k] + play.phase[k];
      // Sitting, they lift their wings more and more, ready to be loosed.
      const ready = strain * (1 - flung);
      const shake = still ? 0 : 0.3 * ready * Math.sin(38 * clock + 2 * k);
      u.beatOf.value[k].set(
        ready > 0 ? shake - 0.3 : step,
        mix(mix(clamp(0.6 + 0.14 * pace, 0, 1) * (1 - glide), 1, hop), 1, ready),
        Math.max(sits * (1 - 0.75 * hop) * (1 - 0.75 * ready), 0.85 * tuck),
        now[3],
      );
    }
    let at = 0;
    const away = t - play.lift,
      drawn = smooth(0.5, 2, away) * (1 - smooth(6.6, 8, away));
    if (drawn > 0) {
      for (let k = 0; k < 7; k++)
        for (let i = 0; i < TRAIL; i++) {
          play.at(k, Math.max(play.lift, t - 0.035 * i), then);
          trail.image.data.set([then[0], then[1], then[2], 1 - i / (TRAIL - 1)], 4 * at++);
        }
      trail.needsUpdate = true;
    }
    u.trailOn.value = drawn * (1 - smooth(0, 0.35, tense)) * (1 - burst);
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
    drove.geometry.instanceCount = two.age < 0 ? FLOCK : 2 * FLOCK;
    // It flares where they leave it.
    if (flocks.some((f) => f.loosed && f.age > 0.05 && f.age < 1.5)) glassware.flare(exit, 0.05);
    // On the clock the shaders read: w.time is the music's, and runs apart from it.
    glassware.step(clock);
    u.turnOf.value = 0.16 * Math.sin(0.21 * w.time + 2 * w.design[3]) + 0.05 * w.design[6];
    look(t);
  });
  // A wire that a note has struck.
  const pluck = (k, clock) =>
    0.045 * Math.exp(-3.2 * play.hopped[k]) * Math.sin(38 * play.hopped[k]) +
    0.01 * Math.sin(1.3 * clock + k);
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
    const y = mix(mix(-0.05, 0.85, out), 1.45, wide);
    // By the visit's clock, not the round's: it must not leap when a round begins.
    const sway = k * (0.7 * Math.sin(0.13 * w.time + 1) + 0.25 * v[4]) * (1 - 0.6 * wide) * (1 - 0.85 * reading);
    // The whole fan has to be seen, from the glass to its far end.
    const cx = mix(x, 2.9, near),
      cy = mix(y, 1.0, near);
    reading += ((words.live || words.due ? 1 : 0) - reading) * -Math.expm1(-1.6 * clamp(w.time - seenAt, 0, 0.1));
    seenAt = w.time;
    w.view(
      [
        cx + sway * (1 - 0.6 * near),
        cy + 0.35 + 0.12 * k * v[5] + lift * reading,
        mix(mix(mix(7.6, 7.3, out), 11.6, wide) - 1.5 * close + 0.25 * v[6], 10.6, near),
      ],
      [cx, cy + lift * reading, 0],
      40,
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
      float pass=bell(1.6*(light.z*.19-.15))*step(.01,light.z);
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
      float y=mix(${exit[1].toFixed(2)},2.3-.5*k,f*(1.5-.5*f*f));
      float in_=smoothstep(${gate[0].toFixed(2)},${exit[0].toFixed(2)},X);
      if(X<${exit[0].toFixed(2)})y=mix(${gate[1].toFixed(2)},${exit[1].toFixed(2)}-.045*(k-3.),in_);
      else y-=.045*(k-3.)*(1.-f);
      // The note that struck it still runs in it.
      float age=struck[n];
      y+=light.w*f*(.045*exp(-3.2*age)*sin(38.*age)*(.6+.4*sin(X*1.7+k))+.01*sin(1.3*clock+k));
      q=vec2(X,y);on=vec2(1.,f<1.?.1*(2.3-.5*k):0.);
      c=seventh(n)*(.6+1.5*spectrum[voice(n)]*spectrum[voice(n)]);
      float past=max(0.,X-${exit[0].toFixed(2)}),ends=1.;
      if(surge.y>0.){
        float g=surge.y*(1.+surge.w),open_=sat(past/4.);
        // A wide fan, a bow of rainbows, or seven rippling streamers.
        if(surge.z<.5)q.y+=(q.y-(${exit[1].toFixed(2)}))*.75*g;
        else if(surge.z<1.5){
          float R=4.4-.34*k;
          q.y=mix(q.y,${exit[1].toFixed(2)}+R*sin(min(past*1.3/R,3.34)),sat(g)*step(0.,X-${exit[0].toFixed(2)}));
          // Each bow fades out where it comes down.
          ends=mix(1.,smoothstep(3.3,2.7,past*1.3/R),sat(4.*g));
        }else{
          q.y+=(q.y-(${exit[1].toFixed(2)}))*.3*g+g*.42*open_*sin(X*1.6-clock*7.+k*.45);
          on.y+=g*.6*open_*cos(X*1.6-clock*7.+k*.45);
        }
        wide+=.09*g;
        c*=1.+.7*surge.y;
      }
      if(surge.x>0.){
        float taut=surge.x*in_,mid=${exit[1].toFixed(2)}+.07*past+(.02+.015*pull.x)*pull.y*surge.x*(1.-pause.y)*sin(X*7.+47.*clock)
          -.7*pull.x*sin(3.14159*sat((X-.8)/6.8));
        q.y=mix(q.y,mid,taut);
        on=mix(on,vec2(1.,.07),taut);
        // Seven laid on one another are white enough.
        c=mix(c,vec3(.3,.29,.27),surge.x);
      }
      c=mix(vec3(.9)*(1.-.7*surge.x),c,smoothstep(.1,.7,in_))*max(light.y,charged);
      alpha=max(smoothstep(0.,1.,light.z-(X-(${gate[0].toFixed(2)}))),smoothstep(0.,.3,charged))*mix(.35,1.,in_)*ends;
      wide=mix(wide,.055,f*(1.-surge.y));
    }
    on=normalize(on);
    q+=vec2(-on.y,on.x)*x*wide;
    p=vec3(q,-.12);
    p.y=floor_+down*(p.y-floor_);
    paint=c*(down<0.?.16:1.);
    gone=vec2(n==${writer}&&down>0.?1.:0.,q.x);
  `,
    {
      order: 3,
      material: additive,
      code: light + 'uniform float struck[7];varying vec2 gone;',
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

const lamp = light + plumage;
const show = /* glsl */ `
  // Past the middle of the glass, what went in is light now.
  if(eats*(at.x-.1)>0.)discard;
  vec3 c=bird(at);
  if(tint.a<.5)c*=tint.a*exp(1.1*(at.y-floor_));
  gl_FragColor=vec4(c,1.);
`;
function birds(w) {
  batch(
    w,
    dove(),
    2 * cast,
    /* glsl */ `
    int k=idx%${cast};
    vec4 s=spot[k],a=ahead[k],b=beatOf[k];
    vec3 n;
    p=limb(k,b.x,b.y,b.z,n);
    eyeOn=part<.5?length(position.xy-vec2(.425,.078))+.2*step(abs(position.z),.02):1.;
    pose(p,n,a.xyz,a.w);
    p=s.xyz+p*s.w;
    tint=vec4(mix(k<7?seventh(k)*1.05+.035:vec3(1.),vec3(.8,.8,.79),k<7?b.w:1.),1.);
    if(idx>=${cast}){p.y=2.*floor_-p.y;tint.a=.22;}
    if(s.w<.002)p=vec3(0.,0.,99.);
    eats=through[k];
    face=n;feather=plume;piece=part;
  `,
    {
      order: -2,
      code: `${light}varying float eats;uniform float through[${cast}];uniform vec4 spot[${cast}],ahead[${cast}],beatOf[${cast}];${flight}`,
      fragmentCode: `varying float eats;${lamp}`,
      fragment: show,
    },
  );
}

function flock(w) {
  return batch(
    w,
    mote(),
    2 * FLOCK,
    /* glsl */ `
    vec4 own=A,more=C;
    int two=idx/${FLOCK};
    float one=mod(id,${FLOCK}.),flockAge=two>0?flocks.z:flocks.x,loosed=two>0?flocks.w:flocks.y;
    int k=(idx-two*${FLOCK})%7;
    float K=float(k),dice=fract(one*.618034),d2=fract(one*.754878),d3=fract(one*.569840);
    float born=7.*(one/${FLOCK}.)+.5*dice;
    float s=2.7*(flockAge-born);
    // Poured out, the first are already inside the glass; the rest come in along the ray.
    bool poured=loosed>.5&&born<3.6;
    if(loosed>.5)s=poured?8.1+2.7*(flockAge-.4*born):2.7*(flockAge-born+3.6);
    vec3 a=way(K,s),b=way(K,s+.12);
    if(poured&&s<9.){
      float u=(s-8.1)/.9;
      a=vec3(mix(vec2(${heart[0].toFixed(2)},${heart[1].toFixed(2)}),vec2(${exit[0].toFixed(2)},${exit[1].toFixed(2)}),u),0.);
      b=a+vec3(.12,.02,0.);
    }
    float open=smoothstep(.0,3.,abs(s-9.3));
    vec3 off=vec3((dice-.5)*.4,(d2-.5)*.24+.06*own.y,(d3-.5)*1.5+.2*own.x);
    off.y+=.05*sin(2.*clock+one);
    vec3 center=a+off*(.15+.85*open);
    vec3 n;
    p=limb(k,6.2831853*.45*wingbeatHz(doveBeats,k)*(.9+.2*d3)*clock+one*2.4,1.,0.,n);
    eyeOn=1.;
    pose(p,n,normalize(b-a+vec3(1e-4,.05*sin(3.*clock+one)*.12,.0)),.2*own.z);
    // Eight past the top of its bow it is far outside the picture.
    float end_=17.+(1.25+1.5708-.87)*bow_(K);
    float size=(.36+.12*d2)*smoothstep(-.2,.6,s)*mix(.45,1.,open);
    p=center+p*size;
    if(flockAge<0.||size<.002||s>end_+1.||(poured&&s<8.1))p=vec3(0.,0.,99.);
    float white=max(smoothstep(9.9,9.2,s),smoothstep(end_-6.,end_-3.,s));
    float loud=spectrum[voice(k)];
    tint=vec4(mix(seventh(k)*(.8+.6*loud)+.03,vec3(.95),white),1.);
    face=n;feather=plume;piece=part<.5?0.:.7;
  `,
    {
      order: -1,
      code: `${light}${flight}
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
          return vec3(p,-.6*u);
        }
        float q=.87+(s-first)/R;
        if(q<1.5708)return vec3(R*cos(q),floor_+R*sin(q),-.6);
        // From the top of the bow on and up, out of the top left of the picture.
        float d=min(12.,(q-1.5708)*R),top=floor_+R;
        return vec3(-d,top+(7.-top)/49.*d*d,-.6);
      }`,
      fragmentCode: lamp,
      fragment: /* glsl */ `
      vec3 n=normalize(face),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float lam=sat(dot(n,normalize(vec3(-.35,.85,.5)))*.62+.38);
      float quill=piece>.5?mix(.62,1.,smoothstep(-.4,.4,feather.x)):.95;
      gl_FragColor=vec4(tint.rgb*quill*(.28+.75*lam),1.);
    `,
    },
  );
}
