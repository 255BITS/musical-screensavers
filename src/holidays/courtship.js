import { gradual } from '../gradual.js';
import * as T from 'three';
import { mix, smooth } from '../random.js';
import { color, uniform } from '../world.js';
import { lake } from '../weather.js';
import { omens } from '../radio/dream.js';
import { flutter } from './atmosphere.js';
import { drip, dusk, lanterns, mist, reeds, wakes } from './courtship-lake.js';
import { meet } from './courtship-poses.js';
import { swan } from './courtship-swan.js';
import { lane } from './lane.js';
import { frame, stage, titles } from './stage.js';

const { sin, cos, PI } = Math;
const little = 0.46;

// A white swan is alone on the lake, but its reflection is black, and does as
// it likes. They bow to each other across the water, one half of a heart each.
// Then the black one swims out from under it and comes up. The heart they make
// in the air, the lake makes twice. Their young are gray, and come up the same
// way. In the end the black one goes back to being a reflection.
export const courtship = gradual(function* (models, seed, showTitle, edition) {
  const w = yield* stage.steps(models, seed, edition, {
    sky: 0x9e9dd7,
    fill: 0x604383,
    light: 0xffcfae,
    dir: [0, 0.2, -1],
    fog: 0x2a1330,
    fade: [18, 34],
    fields: { swell: 16 },
  });
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const orb = new T.Vector3(0, 0.09, -1);
  w.uniforms.orb = uniform(orb);
  w.uniforms.dawn = uniform(color(0xffb48e, 1.25));
  w.uniforms.flush = uniform(0);
  w.uniforms.glint = uniform(0);
  w.titleHalo = 0.55;
  dusk(w);
  yield;
  reeds(w);
  yield;
  lanterns(w, w.special ? 120 : 70);
  mist(w);
  // The one above the water and the one in it are two birds each: the first is
  // seen by us, the other only by the lake.
  const everyone = [];
  for (const coat of ['white', 'black', ...Array(5).fill('gray')]) {
    const kind = { coat, young: coat === 'gray' };
    const above = swan(w, kind);
    yield;
    everyone.push({ above, below: swan(w, kind) });
    yield;
  }
  const [white, black, ...young] = everyone;
  for (const { above, below } of everyone) above.here = below.here = below.root.visible = false;
  white.above.here = black.below.here = true;
  const rings = wakes(w, 7);
  const emerge = drip(w);
  flutter(w, 'petal', {
    kind: 'petal',
    count: w.special ? 150 : 80,
    extent: [15, 8, 9, 1.413],
    center: [0, 3.2, -1.4],
    size: 0.05,
    rate: 0.6,
    palette: [0xb33a62, 0xff8fa8, 0xffc9bd],
  });
  lake(w, { level: 0, z: -4, depth: 34, waves: 0.62, tint: 0x120a20, gleam: 1.9 });
  const { reflect } = w;
  w.reflect = (...size) => {
    for (const { above, below } of everyone) {
      above.root.visible = false;
      below.root.visible = below.here;
    }
    reflect(...size);
    for (const { above, below } of everyone) {
      above.root.visible = above.here;
      below.root.visible = false;
    }
  };
  w.clarity.value = 0.9;
  w.mirrorScale = 0.5;
  w.bloom = 0.16;
  w.exposure = 1;

  // The white one lives on the left, clear of the greeting.
  const home = -1;
  let act = 'alone',
    age = 0;
  // Rare: the rest of the brood swims past while the wings are up.
  const punch = [0, 0, 0, 0];
  const omen = omens(Object.assign(Object.create(w), { meter: { response: { punch } } }), {
    first: 40,
    rest: 90,
    rise: 0.4,
    hold: 10,
    fall: 0.6,
    ready: () => act === 'rise' && age < 2,
  });
  // across: the black one has left its place under the white one. up: it is out
  // of the water. own: the white one has a reflection like anybody else.
  const now = {
    apart: 1.4,
    heart: 0,
    bow: 0,
    busk: 0.4,
    low: 1,
    near: 0,
    raise: 0,
    spread: 0,
    across: 0,
    up: 0,
    own: 0,
  };
  const speed = { ...now };
  for (const k in speed) speed[k] = 0;
  // A bird has weight: it starts slowly and stops slowly.
  function seek(key, to, rate, dt) {
    speed[key] += (rate * rate * (to - now[key]) - 2 * rate * speed[key]) * dt;
    now[key] += speed[key] * dt;
  }
  w.simulations.push((dt, air) => {
    age += dt;
    punch[0] = punch[3] = air.accent.body;
    const over = (least, most) => age > most || (age > least && air.accent.fresh);
    const next = (name) => ([act, age] = [name, 0]);
    if (act === 'alone' && over(10.6, 11.8)) next('cross');
    else if (act === 'cross' && over(6.6, 7.6)) next('meet');
    else if (act === 'meet' && over(7.5, 9)) next('young');
    else if (act === 'young' && over(16.8, 18)) next('rise');
    else if (act === 'rise' && over(10, 11.5)) next('sink');
    else if (act === 'sink' && over(6.4, 7.2)) next('alone');
    const alone = act === 'alone',
      cross = act === 'cross',
      sink = act === 'sink';
    // The pair makes room for the little heart, then closes the great one round it.
    const room = act === 'young' && age > 0.8 && age < 12.4;
    const paired = act === 'meet' || (act === 'young' && !room);
    seek('apart', paired ? meet : room ? 1.72 : alone ? 1.4 : 1.62, 1.15, dt);
    seek('heart', paired && now.apart < 1.75 ? 1 : 0, 1.7, dt);
    // What the reflection does on its own, and what they do together.
    seek(
      'spread',
      (alone && age > 1.4 && age < 3.7) || (act === 'rise' && age > 0.8 && age < 7.8) ? 1 : 0,
      2,
      dt,
    );
    seek('bow', alone && age > 4.6 && age < 10 ? 1 : 0, 1.6, dt);
    seek('across', alone || (sink && age > 3) || (cross && age < 0.4) ? 0 : 1, 1.7, dt);
    seek('own', alone || (sink && age > 2.4) || (cross && age < 1.4) ? 0 : 1, 2.2, dt);
    seek('up', alone || sink || (cross && age < 3) ? 0 : 1, 1.7, dt);
    seek('low', alone || sink || (cross && age < 4.6) ? 1 : 0, 0.8, dt);
    seek('near', act === 'young' && age > 1 && age < 15.8 ? 1 : 0, 0.8, dt);
    seek('raise', act === 'rise' && age > 0.8 && age < 7.8 ? 1 : 0, 1.5, dt);
    seek('busk', act === 'rise' ? 0.95 : act === 'meet' && age > 1 ? 0.72 : 0.4, 1.3, dt);
    w.uniforms.flush.value += (air.accent.body - w.uniforms.flush.value) * -Math.expm1(-5 * dt);
    w.uniforms.glint.value += (air.level - w.uniforms.glint.value) * -Math.expm1(-2 * dt);
  });

  const write = titles(
    w,
    w.special
      ? [
          ['Yours', 'Always'],
          ['Two of', 'a Kind'],
          ['With', 'Love'],
          ['Save this', 'Dance'],
          ['My heart', 'is Yours'],
        ]
      : [
          ['Be my', 'Valentine'],
          ['Side by', 'Side'],
          ['Better', 'Together'],
          ['Under the', 'Same Moon'],
          ['Just us', 'Two'],
        ],
    { y: 0.735, width: 0.352, ready: () => (act === 'meet' || act === 'alone') && age > 0.5 && age < 3 },
  );
  w.perch = lane(w, { at: 0.15, tall: 0.115 });

  const place = (bird, x, y, z, yaw, size) => {
    bird.here = size > 0.001 && y > -2.38;
    bird.root.position.set(x, y, z);
    bird.root.rotation.y = yaw;
    bird.root.scale.setScalar(Math.max(size, 0.001));
  };
  // Up to its neck, then all of it. A cork bobs a little when it is out.
  const depth = (up) => -2.4 * (1 - up);
  const wave = (i, x, z, size, more = 0) =>
    rings[i].set(x, z, size, 0.6 * w.stroke.part(i % 3, 0.3, 0.2 * i) + more);
  // The first two do what they have just seen. The others only swim past.
  function brood(t) {
    young.forEach(({ above, below }, i) => {
      const bobbing = 0.012 * sin(4.2 * t + i * 1.9);
      const both = [above, below];
      if (i > 1) {
        const v = omen.value.y;
        const x = 5.6 - 1.2 * v + 0.95 * (i - 2);
        const size = v < 0 ? 0 : smooth(8, 6.6, Math.abs(x)) * 0.4;
        for (const bird of both) {
          if (size) bird.trace(0, 0, 0.5 * sin(1.1 * t + i), 0.6 * sin(5 * t + i));
          bird.fan.value = 0.1;
          place(bird, x, bobbing, 1.75 + 0.1 * sin(i * 2 + t * 0.7), PI, size);
        }
        return wave(i + 2, x, 1.75, size);
      }
      const v = act === 'young' ? age : -1;
      const s = i ? -1 : 1;
      const lag = 0.55 * i;
      const seen = smooth(0.5 + lag, 2.3 + lag, v) * (1 - smooth(15.6, 17.2, v));
      const out = smooth(3 + lag, 4.2 + lag, v) * (1 - smooth(14.3 + lag, 15.6 + lag, v));
      const spring = v > 4.2 + lag ? 0.09 * Math.exp(-1.6 * (v - 4.2 - lag)) * sin(7 * (v - 4.2 - lag)) : 0;
      const heart = smooth(6, 8, v) - smooth(12.8, 14.2, v);
      const x = s * mix(1.15, meet * little, smooth(4.6, 7, v));
      for (const bird of both) {
        if (seen) bird.trace(heart * (1 + 0.012 * sin(1.7 * t)), 0, 0.3 * (1 - heart) * sin(1.7 * t + i), 0);
        bird.fan.value = 0.8 * heart + 0.12 * w.stroke.part(1, 0.2, 0.2 * s);
      }
      const yaw = s > 0 ? PI : 0;
      place(above, x, little * depth(out) + spring + bobbing, 1.5, yaw, out && little);
      place(below, x, little * depth(seen) + bobbing, 1.5, yaw, seen && little);
      wave(i + 2, x, 1.5, seen * little, 1.4 * out * (1 - out) * 4);
    });
  }

  const eye = new T.Vector3();
  const view = { x: 0, y: 1 };
  w.updates.push((t) => {
    const a = w.movement.pose;
    const q = write(t);
    const { apart, heart, bow, low, near, raise, across, up, own } = now;
    const free = 1 - Math.max(heart, 0);
    const beat = 0.5 + 0.5 * sin(2.6 * w.uniforms.clock.value);
    const bob = (side) => 0.018 * sin(1.35 * t + 2 * side) - 0.02 + raise * (0.05 + 0.05 * beat);
    // The last of the way up it shakes the water off.
    const drops = 4 * up * (1 - up);
    [white, black].forEach((pair, i) => {
      const side = i ? -home : home;
      const nod = Math.max(0, bow);
      const note = w.stroke.part(0, 0.15, 0.25 * side);
      const x = side * (apart + 0.05 * free * (1 - nod) * sin(0.6 * t + side));
      // Always seen from the side: they only ever turn a little.
      const turn = 0.07 * free * sin(0.43 * t + 2 * side);
      const yaw = (side > 0 ? PI : 0) + turn;
      const glance = free * (0.8 * sin(0.37 * t + side) + 0.5 * a[9] * side);
      const reach = free * (0.6 * sin(0.9 * t + side) + 0.9 * note);
      const fan =
        now.busk +
        0.1 * a[8] +
        0.16 * w.stroke.part(1, 0.31, 0.25 * side) -
        0.25 * nod +
        0.04 * sin(1.2 * t + i);
      for (const bird of [pair.above, pair.below]) {
        bird.trace(heart * (1 + 0.012 * sin(1.1 * t)), nod, glance, reach);
        bird.fan.value = fan;
        bird.raise.value = i ? Math.max(raise, now.spread * (1 - across)) : raise;
        bird.root.rotation.z = 0.2 * bird.raise.value;
      }
      const y = bob(side);
      if (i) {
        // Under the white one it stands as a reflection should. Then it swims
        // out, turns round and waits face to face.
        const q = Math.min(1, Math.max(0, across));
        place(pair.above, x, y + depth(up), 0, yaw, up > 0.002 ? 1 : 0);
        // It crosses head first and only then turns round.
        const gone = smooth(0, 0.65, q),
          round = smooth(0.65, 1, q);
        place(pair.below, mix(home * apart, x, gone), y, -1.1 * sin(PI * q), yaw + PI * (1 - round) * home, 1);
      } else {
        place(pair.above, x, y, 0, yaw, 1);
        place(pair.below, x, y + depth(own), 0, yaw, own > 0.002 ? 1 : 0);
      }
      wave(i, i ? mix(home * apart, x, across) : x, 0, i ? Math.max(0.3, across) : 1, i ? 1.6 * drops : 0);
    });
    emerge.value.set(-home * apart, drops * (speed.up > 0 ? 1 : 0.4), up, 0);
    brood(t);

    // Where the heart is. It must stand before the moon, whoever makes it.
    view.x = (0.3 - 0.75 * q) * low;
    const range = mix(mix(9.1 + 0.35 * a[6], 8.3, low), 5.6 + 0.2 * a[6], near);
    const sway = (calm ? 0.25 : 1) * (0.075 * a[4] + 0.05 * sin(0.17 * t)) * (1 - 0.6 * low);
    eye.set(view.x + range * sin(sway), mix(mix(0.62 + 0.1 * a[5], 0.8, low), 0.62, near), range * cos(sway));
    // The heart is at another distance each time.
    const far = 1.5 * near;
    const middle = mix(mix(1.24, 0.34, low), 0.56, near);
    orb.set(mix(view.x, 0.2, low) - eye.x, 0, far - eye.z).normalize();
    orb.y = mix((middle - eye.y) / (range - far), 0.03, low) + 0.05 * near + 0.05 * raise;
    orb.normalize();
    const look = mix(mix(0.52, 0.02, low), 0.36, near) + 0.3 * raise;
    frame(w, eye.toArray(), [view.x, look, 0], mix(35.6, 35, low), 0.19 * q * (1 - near), 1.75);
    w.focus = range - far;
    w.aperture = 1.1;
  });
  w.hero = () => ({
    at: [mix(view.x, 0.2, now.low), mix(mix(1.35, 0.2, now.low), 0.5, now.near), 1.5 * now.near],
    radius: 1,
    normal: [0, 0, 1],
  });
  return w;
});
