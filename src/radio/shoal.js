import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { studio } from './stage.js';
import { omens } from './dream.js';
import { shoaling } from './encounters.js';
import { bodies, girths } from './shoal-bodies.js';
import { boat } from './shoal-boat.js';
import { beasts, school } from './shoal-fish.js';
import { hulk, spray } from './shoal-leap.js';
import { SEA, surfAt, water } from './shoal-water.js';
import { Tale, partOf, slots, spineOf, GIANT, SHARK, BLUE, ORANGE, WHALE } from './shoal-tale.js';

const { sin, cos, PI, max, min, abs } = Math;
const ease = (x) => smooth(0, 1, x);

// Half over and half under water: a man in a boat, and what the small fish make
// him believe. See shoal-tale.js for what happens.
export function shoal(models, seed) {
  const w = studio(models, seed, 'shoal', { bloom: 0.085, exposure: 1.02 });
  // The dark and the light of the golden ones, and the silver.
  w.palette([0xe2321a, 0xffab26, 0x9fd4ff], [0xd2244e, 0xff9548, 0x9df0ee], [0xec4a12, 0xffcb45, 0xb4c2ff]);
  const { course, hand, tilt, space, below } = shoaling(w.design);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const u = w.uniforms;
  const vectors = (n) => Array.from({ length: n }, () => new T.Vector4());
  bodies(u);
  const tale = new Tale(w.rng, still);
  const hour = 3 * ((0.35 * abs(w.design[7]) + w.rng()) % 1);
  Object.assign(u, {
    currentPlan: uniform(new T.Vector4(course, hand, tilt, space)),
    currentSide: uniform(hand),
    seat: uniform(vectors(slots)),
    way: uniform(vectors(slots)),
    how: uniform(vectors(slots)),
    spine: uniform(vectors(girths.length)),
    acts: uniform(new T.Vector4()),
    ball: uniform(new T.Vector4()),
    turnOf: uniform(new T.Vector4(-1, 0, 9, 0)),
    spout_: uniform(new T.Vector4()),
    fall_: uniform(new T.Vector4()),
    fins: uniform(new T.Vector4()),
    swash: uniform(vectors(3)),
    stream: uniform(0),
    night: uniform(0),
    mood: uniform(min(2, hour)),
    sunX: uniform(-hand * (2.2 + 1.4 * w.rng())),
    orb: uniform(new T.Vector3()),
    leap_: uniform(new T.Vector4()),
    place: uniform(vectors(6)),
    state: uniform(vectors(6)),
  });
  omens(w, { rest: 60, first: 24, rise: 3, hold: 12.4, fall: 3, ready: () => tale.idle });
  w.simulations.push((dt, air) => tale.step(dt, air, u.omen.value.y, w.foresight));
  water(w);
  school(w);
  beasts(w);
  hulk(w);
  spray(w);
  const he = boat(w);

  const free = new T.Vector3(),
    spot = new T.Vector3(),
    look = new T.Vector3();
  const seats = u.seat.value,
    ways = u.way.value,
    hows = u.how.value;
  const put = (slot, a, strong) => {
    seats[slot].set(hand * a.x, a.y, a.z, 0);
    ways[slot].set(hand > 0 ? a.yaw : PI - a.yaw, a.pitch, hand * a.roll, a.gape);
    hows[slot].set(a.size, a.stroke, strong, a.bend);
  };
  let before = 0,
    afloat = SEA;
  w.updates.push((_, fraction) => {
    const { giant, shark, whale, man, state: s } = tale.show(fraction),
      t = w.time,
      pose = w.movement.pose,
      dt = clamp(t - before, 0, 0.1);
    before = t;
    // Two evenings long it gets dark, and light again.
    const night = max(smooth(0.08, 0.8, 0.5 - 0.5 * cos((t * PI) / 88)), 0.92 * s.climb);
    u.night.value = night;
    put(GIANT, giant, 0.07 + 0.05 * s.rush);
    put(SHARK, shark, 0.07 + 0.05 * s.rush);
    put(WHALE, whale, 1);
    u.acts.value.set(s.gold, s.apart, s.worm, s.whale);
    u.turnOf.value.set(s.rain, s.meet, s.beat, s.rush);
    u.fall_.value.set(hand * 1.3, 0.4, 0, 0);
    u.stream.value = hand * s.drift;
    u.swash.value.forEach((v, i) =>
      v.set(hand * tale.swash[i].x, tale.swash[i].y, tale.swash[i].z, i ? 0 : s.heave),
    );
    u.ball.value.set(s.ball, s.wound, hand * s.spun, s.burst);
    // Foam where a fin cuts the surface.
    const cuts = (a, there) => there * smooth(SEA - 1.75, SEA - 1.2, a.y);
    u.fins.value.set(
      hand * (giant.x - 0.1 * giant.size * cos(giant.yaw)),
      0.75 * cuts(giant, smooth(1, 1.5, s.gold)),
      hand * (shark.x - 0.1 * shark.size * cos(shark.yaw)),
      0.75 * cuts(shark, 1 - smooth(0.2, 0.6, s.apart)),
    );
    spineOf(u.spine.value, girths, hand, t, s);

    // The boat rides on the sea, or on the whale.
    const onBack = s.rain >= 0 ? 0 : smooth(1, 1.5, s.whale) * (whale.z > -1 ? 1 : 0);
    const float = surfAt(hand * -1.2, t, u.swash.value),
      other = surfAt(hand * 1.2, t, u.swash.value);
    const sea = 0.5 * (float + other) + 0.02,
      back = whale.y + 0.168 * whale.size + 0.36;
    afloat = max(sea, mix(sea, back, onBack));
    const riding = afloat - sea > 0.02 ? min(1, (afloat - sea) * 3) : 0;
    const lie =
      clamp(mix((other - float) / 2.4, 0.8 * whale.pitch, riding), -0.3, 0.3) +
      (still ? 0 : 0.012 * sin(1.7 * t));

    // The two odd ones: free, at the hook, as an eye, face to face.
    const near = ease(s.nose),
      met = ease(s.meet);
    const hook = u.hookAt.value;
    hook.set(
      hand * (2.62 - 0.4 * man.bent + 0.06 * sin(0.8 * t)),
      SEA - man.hook + riding * (afloat - sea),
      0.1,
      0,
    );
    for (const [slot, side] of [
      [BLUE, 1],
      [ORANGE, -1],
    ]) {
      const p = 0.43 * t + side * 1.3 + tale.phase;
      free.set(3.1 * cos(p) * side, 0.7 * sin(1.3 * p) - 0.1, 1.3 + 0.6 * sin(p));
      let yaw = sin(p) * side > 0 ? PI : 0,
        size = 0.42,
        pitch = 0.25 * cos(1.3 * p),
        gape = 0;
      const hold = (to, k, y, z, big) => {
        free.lerp(to, k);
        yaw = mix(yaw, y, k);
        pitch = mix(pitch, z, k);
        size = mix(size, big, k);
      };
      if (side > 0 && near > 0) {
        // It has the hook in its mouth.
        const wild = man.haul * 0.3 * sin(11 * t);
        const pull = 0.9 * man.haul;
        spot.set(hook.x - hand * 0.46 * cos(pull), hook.y - 0.1 - 0.46 * sin(pull), 0.12);
        if (man.worm > 0.5) spot.x -= hand * (0.16 + 0.1 * sin(2.2 * t));
        hold(spot, near, hand > 0 ? 0 : PI, pull + wild, 0.5);
        gape = near * (man.worm > 0.5 ? 0.3 + 0.3 * sin(5 * t) : 0.35);
      }
      if (s.ball > 0 && !still) {
        // They race round the ball, one on each side. The tighter it winds, the
        // more their ring faces us, and the middle of the whirl stays clear.
        const q = s.spun + (side * PI) / 2,
          r = mix(3.2, 2.3, s.wound),
          face = smooth(0.2, 0.6, s.wound),
          high = r * mix(0.45, 0.8, face),
          lag = 1 - face,
          deep = r * mix(0.9, 0.2, face);
        spot.set(hand * r * cos(q), -0.4 + high * sin(q - lag), -1.1 + 1.3 * face + deep * sin(q));
        // They look along their way, without a jump from one turn to the next.
        const round = hand > 0 ? q + PI / 2 : PI / 2 - q,
          along = Math.atan2(deep * cos(q), -hand * r * sin(q)),
          climb = Math.atan2(high * cos(q - lag), Math.hypot(r * sin(q), deep * cos(q)));
        hold(
          spot,
          ease(s.ball),
          mix(round, along + 2 * PI * Math.round((round - along) / (2 * PI)), face),
          mix(0.4 * cos(q - 1), climb, face),
          0.42,
        );
      }
      const eye = ease(s.eye);
      if (side > 0 && eye > 0) {
        if (s.worm > 0) {
          const [a, b] = [u.spine.value[1], u.spine.value[0]];
          spot.set(a.x + 0.1 * (b.x - a.x), a.y + 0.1, a.z + a.w * 0.92);
          hold(spot, eye, hand > 0 ? PI : 0, 0, 0.21);
        } else {
          const facing = ways[GIANT].x;
          partOf(
            spot,
            { ...giant, x: hand * giant.x, yaw: facing },
            0.93,
            0.05,
            cos(facing) >= 0 ? 0.225 : -0.225,
          );
          hold(spot, eye, facing, giant.pitch, 0.062 * giant.size);
        }
      }
      if (side < 0) size *= smooth(0.9, 1.6, s.apart);
      if (met > 0) {
        // Nose to nose, and round each other.
        const swing = 0.5 * sin(0.8 * t);
        spot.set(
          -side * 1.02 * cos(swing),
          0.75 - side * 0.3 * sin(swing) + 0.05 * sin(2 * t + side),
          1.2 + 0.5 * side * sin(swing),
        );
        hold(spot, met, side > 0 ? 0 : PI, side * 0.12 * sin(2.3 * t), 0.74);
        gape = mix(gape, max(0, sin(5 * t + 2 * side)) * 0.5, met);
      }
      if (s.whale > 0) {
        // One is the whale's eye, the other swims ahead.
        const { x: whither, y: rise } = ways[WHALE];
        const beast = { ...whale, x: hand * whale.x, yaw: whither };
        const flank = cos(whither) >= 0 ? 0.215 : -0.215;
        const bow = s.arch * 0.585,
          deep = s.arch > 0.01 ? (1 - cos(bow)) / s.arch : 0;
        if (side > 0) {
          const up = (0.055 - 0.3 * Math.abs(sin(ways[WHALE].z))) * cos(bow) - deep,
            rolled = ways[WHALE].z;
          const [cr, sr] = [cos(rolled), sin(rolled)];
          partOf(spot, beast, 0.585 - 0.055 * sin(bow), up * cr + flank * sr, flank * cr - up * sr);
        } else partOf(spot, beast, 1.26, 0.04 + 0.05 * sin(1.7 * t), 0.1);
        hold(
          spot,
          ease(s.whale) * (1 - smooth(0.8, 1.5, s.rain)),
          whither,
          rise - (side > 0 ? bow : 0),
          side > 0 ? 0.055 * whale.size : 0.42,
        );
      }
      if (side > 0 && s.crown > 0) {
        // Down it comes, flips about on his hat, and jumps.
        const down = smooth(0.9, 2.1, s.crown),
          off = clamp((s.crown - 7.2) / 1.5);
        const lands = he.crown;
        spot.set(lands.x, lands.y + 0.12 + 3.2 * (1 - down) ** 1.5, lands.z + 0.05);
        hold(
          spot,
          smooth(0.7, 1.4, s.crown),
          hand > 0 ? 0 : PI,
          0.5 * sin(13 * t) * (1 - off) * (0.4 + 0.6 * abs(sin(1.3 * t))),
          0.4,
        );
        gape = 0.4 * max(0, sin(6 * t));
        if (off > 0) {
          free.x += hand * 2.6 * off;
          free.y += 3.4 * off - 6.6 * off * off;
          pitch = mix(1, -1.1, off);
        }
      }
      seats[slot].set(free.x, free.y, free.z, 0);
      ways[slot].set(yaw, pitch, 0, gape);
      hows[slot].set(size, 7 * t + side, 0.12, 0);
    }
    // Water that the whale blows, and what he looks at.
    partOf(spot, { ...whale, x: hand * whale.x, yaw: ways[WHALE].x }, 0.56, 0.14, 0);
    u.spout_.value.set(spot.x, spot.y, spot.z, ease(s.spout));
    if (tale.gaze === 'us') look.copy(w.camera.position);
    else if (tale.gaze === 'giant') look.set(hand * giant.x, SEA + 0.4, giant.z);
    else if (tale.gaze === 'shark') look.set(hand * shark.x, SEA + 0.4, shark.z);
    else if (tale.gaze === 'meet') look.set(0, 0.8, 1.2);
    else if (tale.gaze === 'whale')
      look.set(hand * (whale.x + (s.flown ? 2 : 1.5)), whale.y + (s.flown ? 0 : 1), s.flown ? 1.5 : 0);
    else if (tale.gaze === 'ahead') look.set(hand * 9, SEA + 3, 1);
    else if (tale.gaze === 'hat') look.set(he.crown.x + hand * 1.4, he.crown.y + 2, he.crown.z + 1);
    else if (s.lift > 0.3) look.set(u.spine.value[1].x, u.spine.value[1].y, -0.35);
    else look.set(hook.x, hook.y, 1);
    he.pose(hand, 0, afloat, lie, man, look, dt, t, s.beat);

    const swing = still ? 0.3 : 1;
    const az = hand * s.round + swing * (0.07 * sin(0.21 * t) + 0.05 * pose[4]),
      high = SEA + 0.42 + swing * (0.1 * sin(0.17 * t) + 0.08 * pose[5]) + (below ? -0.3 : 0) + s.low;
    w.view([hand * s.cx + s.far * sin(az), high, s.far * cos(az)], [hand * s.cx, s.cy, 0], 41, 1.6);
    // The moon comes up behind the leap, and it is a great one.
    const { position: from } = w.camera,
      orb = u.orb.value;
    const k = ease(s.climb);
    orb.set(
      mix(0.09 * u.sunX.value, (hand * 0.6 - from.x) / (from.z + 3), k),
      mix(0.115, (SEA + 4.5 - from.y) / (from.z + 3), k),
      mix(0.035, 0.17, k),
    );
    u.leap_.value.set(
      s.arch,
      s.flown,
      s.flown > 0 ? 1 - smooth(3.2, 5.2, s.rain) : 0,
      k * (s.flown > 0 ? 1 : 0),
    );
  });
  const disc = new T.Vector3();
  w.hero = () => {
    // The sun, or the moon, low over the sea.
    const { position } = w.camera;
    disc.set(u.orb.value.x, u.orb.value.y, -1).multiplyScalar(60).add(position);
    return { at: disc.toArray(), radius: 60 * u.orb.value.z, turn: 0 };
  };
  return w;
}
