import * as T from 'three';
import { clamp, mix, smooth, random, shuffled } from '../random.js';
import { uniform } from '../world.js';
import { gradual } from '../gradual.js';
import { studio, backdrop, scatter } from './stage.js';
import { tracery } from './encounters.js';
import { omens } from './dream.js';
import { onGlass } from './subject.js';
import { figures, glaze } from './vitrail-art.js';
import { beasts } from './vitrail-beasts.js';
import { bones, seated, visit, walkSize } from './vitrail-cat.js';
import { glassGLSL } from './vitrail-glass.js';
import { scroll } from './vitrail-words.js';

const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const { exp, log, sin, cos, min, max, PI } = Math;

// Off gently, then at one speed: a faster middle would make the rings flicker.
const glide = (e, a, b) => {
  const top = 1 / (1 - (a + b) / 2);
  if (e < a) return (0.5 * top * e * e) / a;
  return e > 1 - b ? 1 - (0.5 * top * (1 - e) ** 2) / b : top * (e - a / 2);
};
const start = 2.7, // the zoom at which a tunnel hides its own edge
  lap = 6; // rings after which the pattern repeats
const rare = { rest: 44, first: 18, rise: 0.8, hold: 28, fall: 1.5 };

export const wide = (name) => log(0.63 / figures[name].frame);
// Low behind the cat, whose head then stands before the face in the window.
const low = (name) => log(0.87 / figures[name].frame);
const shown = 13.6, // seconds in the church
  round = 9.6, // when the cat looks round
  dive = 8.5,
  homeward = 9.2; // back out of a tunnel

// We fly down a tunnel of colored glass. Drawing back, the tunnel turns out to
// be the wheel of a peacock, the mane of a lion or the feathers round the eye
// of an owl, in the window of a church, with the sun behind it and its colors on
// the floor. A cat comes in and sits down before it, and wears the mane. Then into
// an eye, and on.
export const vitrail = gradual(function* (models, seed) {
  const w = studio(models, seed, 'vitrail', { bloom: 0.1, exposure: 0.95 });
  const { uniforms: u, design } = w;
  const rng = random(seed ^ 0x51a55);
  w.palette(
    [0x00c2d1, 0x3a35ff, 0xffb23c],
    [0xff3d6e, 0x5a1fe0, 0x22e0c4],
    [0x14d69a, 0x1553ff, 0xff5a4a],
    [0xf02bb0, 0x2b3dff, 0xffc23a]
  );
  const { twist } = tracery(design);
  // The owl rests: too round and too friendly for this church.
  const names = ['peacock', 'lion'];
  const cartoons = {};
  yield;
  for (const name of names) {
    const map = new T.CanvasTexture(yield* glaze.steps(name, 1536));
    map.colorSpace = T.NoColorSpace;
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.anisotropy = 4;
    cartoons[name] = map;
    yield;
  }
  // The owl never opens, for the cat does not sit in its face.
  const order = shuffled(names, rng);
  if (order[0] === 'owl') order.push(order.shift());
  const omen = omens(w, rare);
  const pulse = Array.from({ length: 4 }, () => new T.Vector2(99, 0));
  Object.assign(u, {
    cartoon: uniform(cartoons[order[0]]),
    sheet_: uniform(new T.Vector4()),
    // Where we look in the space of the creature, the zoom and the roll.
    gaze: uniform(new T.Vector4()),
    bend_: uniform(new T.Vector2()),
    beast: uniform(new T.Vector4()),
    after: uniform(new T.Vector4()),
    // The next tunnel: its place, its width, the size it has there.
    door: uniform(new T.Vector4(0, 0, 0, 0)),
    // How much of the creature is there, the hole in the pattern, lids, gaze.
    born: uniform(new T.Vector4()),
    window_: uniform(new T.Vector4()),
    pulse: uniform(pulse),
    flight: uniform(new T.Vector4()),
    // How far the motes hang in the church rather than fly down a tunnel.
    aloft: uniform(0),
    nod: uniform(new T.Vector4()),
    prey: uniform(new T.Vector4()),
    sunIn: uniform(new T.Vector3(0.3, 0.4, 1.15)),
    fur_: uniform(Array.from({ length: bones }, () => new T.Vector4())),
    girth: uniform(Array.from({ length: bones }, () => new T.Vector2(0.01, 0.01))),
    stand_: uniform(new T.Vector4(0, -1.4, 0.6, 0)),
    gleam: uniform([new T.Vector4(), new T.Vector4()]),
    lids_: uniform(0),
    many_: uniform(bones),
    room_: uniform(new T.Vector3(-1, 1, 1.2)),
    lay_: uniform(new T.Vector2(0, -0.6)),
    // How fast the rings come: the logarithm of the zoom, per second.
    haste: uniform(0),
  });
  // The glass can be written in while the window stands whole before us.
  scroll(w, () => stage === 'show' || (stage === 'back' && age > 0.6 * homeward * calmly()));

  let stage = 'tunnel',
    age = 0,
    long = 3.6,
    zoom = start + 0.6,
    pace = 0,
    from = zoom,
    special = false,
    asked = false,
    beatAge = 9,
    beats = 0,
    ring = 0,
    tilt = 0,
    lean = 0,
    lastLean = 0,
    lastZoom = zoom,
    lidAge = 9,
    close = 0,
    bed = 0,
    side = rng() < 0.5 ? -1 : 1,
    twitch = 0,
    lastTwitch = 0,
    // The tail is long and heavy: it follows every twitch gently.
    wag = 0,
    lastWag = 0;
  let now = order[0],
    next = order[1];
  let left = shown; // how old the show was when we left it
  const put = (name) => {
    if (name === 'dive') left = age;
    stage = name;
    age = 0;
    from = zoom;
  };
  const calmly = () => (still?.matches ? 1.5 : 1);
  w.simulations.push((dt, air) => {
    const { punch } = w.meter.response,
      hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1],
      peak = hit - bed;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    age += dt;
    beatAge += dt;
    lidAge += dt;
    for (const p of pulse) p.x += dt;
    if (air.justBeat && beatAge > 0.3) {
      // Every beat sends a ring of light from the far end toward us.
      beatAge = 0;
      beats++;
      pulse[ring++ % 4].set(0, clamp(0.45 + 1.4 * peak));
      if (stage === 'show') {
        tilt = beats % 2 ? 1 : -1;
        if (beats % 5 === 0) lidAge = 0;
      }
    }
    lastLean = lean;
    lean += (tilt - lean) * -Math.expm1(-dt * 4.2);
    lastTwitch = twitch;
    twitch += ((beatAge < 0.12 ? 1 : 0) - twitch) * -Math.expm1(-dt * (beatAge < 0.12 ? 16 : 5));
    lastWag = wag;
    wag += (twitch - wag) * -Math.expm1(-dt * 4);
    if (omen.value.y >= 0 && !special && !asked) {
      asked = true;
    }
    // The rare thing happens to the peacock. Go there first, but never change
    // the tunnel that can already be seen in the eye.
    if (asked && now !== 'peacock' && stage !== 'dive') next = 'peacock';
    // Whoever is there now makes room.
    if (asked && now !== 'peacock') long = min(long, stage === 'tunnel' ? 1.5 : 11.4);
    if (omen.value.y < 0) asked = false;
    if (stage !== 'show' && stage !== 'dive') special = false;
    lastZoom = zoom;
    const { step } = beasts[now],
      slow = calmly();
    if (stage === 'tunnel') {
      pace += (0.21 / slow - pace) * -Math.expm1(-dt * 2.4);
      zoom += dt * pace * (1 + 0.3 * w.meter.drive + 0.3 * max(0, peak));
      if (zoom > start + lap * step) {
        zoom -= lap * step;
        lastZoom -= lap * step;
      }
      if (age > long || (age > long - 2 && peak > 0.26)) put('back');
    } else if (stage === 'back') {
      const e = clamp(age / (homeward * slow));
      zoom = mix(from, wide(now), glide(e, 0.28, 0.28));
      if (e === 1) {
        put('show');
        close = 0;
        special = asked && now === 'peacock';
        long = shown;
        lidAge = 0;
      }
    } else if (stage === 'show') {
      pace = 0;
      // First the whole church, then down behind the cat. The owl looks at it from above.
      const down = now === 'owl' ? 0.5 : 1;
      close = down * (low(now) - wide(now)) * smooth(6.2, 9, age) + 0.03 * smooth(0, 6, age);
      zoom = wide(now) + close;
      // The cat waits while the title is in the glass.
      if (u.wordsTake.value.z <= 0 && (age > long || (age > long - 1.2 && peak > 0.26))) put('dive');
    } else {
      const last = log(2.3 / door()[2]),
        e = clamp(age / (dive * slow));
      zoom = mix(from, last, glide(e, 0.42, 0));
      if (e === 1) {
        // Through the door: what was small in there is now all around.
        const shift = log(door()[2]) + start;
        zoom += shift;
        lastZoom = zoom - (0.5 / slow) * dt;
        pace = 0.5 / slow;
        now = next;
        // Whoever has been away longest comes next.
        order.push(...order.splice(order.indexOf(now), 1));
        next = order[0];
        put('tunnel');
        long = asked ? 2 : 2.2;
        side = -side;
      }
    }
    // Eased, since the speed drops at the door.
    const speed = Math.abs(zoom - lastZoom) / dt;
    u.haste.value += (speed - u.haste.value) * -Math.expm1(-dt * 3);
  });

  const stride = w.gaits.stride('walk', undefined, seed, 'gait', 'cat');
  // The cat, on the glass: where it stands and how large, before and after we come down to it.
  const seen = { eye: [0, 0, 0.03] };
  // The way out: into the eye of the owl, or of the cat.
  function door() {
    return now === 'owl' ? beasts.owl.eye : seen.eye;
  }
  const follow = (later, fraction) => {
    const there = stage === 'show' ? later : stage === 'dive' ? left + later : -1;
    const owl = now === 'owl';
    if (there < 0) {
      u.stand_.value.w = 0;
      u.prey.value.set(0, -1, 0, 0);
      return;
    }
    const { frame, window } = figures[now],
      down = smooth(6.2, 9, there),
      { x, sit, away, back, pose } = visit(there, side, owl ? 7.5 : round, mix(lastTwitch, twitch, fraction), stride, mix(lastWag, wag, fraction));
    const size = mix(walkSize, owl ? 0.95 : 2.2, down),
      foot = mix(-1.42, owl ? -1.62 : 0.03 - 0.79 * 2.2, down);
    // Its head stays before the middle of the window, however it sits.
    u.stand_.value.set(x * (1 - down) - pose.head[0] * size * down, foot, size, 1);
    pose.list.forEach(([a, b, c, d, r0, r1], i) => {
      u.fur_.value[i].set(a, b, c, d);
      u.girth.value[i].set(r0, r1);
    });
    const room = [9, -9, 0];
    for (const [a, b, c, d, r0, r1] of pose.list) {
      room[0] = min(room[0], a - r0, c - r1);
      room[1] = max(room[1], a + r0, c + r1);
      room[2] = max(room[2], b + r0, d + r1);
    }
    const spare = 0.07 + 0.2 * back;
    u.room_.value.set(room[0] - spare, room[1] + spare, room[2] + 0.07);
    u.many_.value = sit < 1 ? bones : seated;
    // Its coat lies toward the tail, and hangs down when it sits.
    u.lay_.value.set(0.75 * side * (1 - sit), mix(-0.3, -0.62, sit));
    const wink = stage === 'dive' ? 0 : exp(-(((lidAge + fraction / 30 - 0.16) * 11) ** 2));
    u.lids_.value = max(back, 1 - away) * (1 - 0.95 * wink) * 0.96;
    const wideOpen = stage === 'dive' ? smooth(0, 3.7, later) : 0;
    pose.eyes.forEach(([ex, ey, facing], i) => {
      // Both pupils open, as they do in the dark; behind one of them is the way on.
      const last = i === (side < 0 ? 0 : 1) ? 0.6 : 0.42;
      u.gleam.value[i].set(ex, ey, facing, mix(0.13 + 0.05 * twitch, last, wideOpen));
    });
    const [ex, ey] = pose.eyes[side < 0 ? 0 : 1];
    seen.eye = [
      window[0] + frame * (u.stand_.value.x + size * ex),
      window[1] + frame * (foot + size * ey),
      frame * size * 0.04 * 0.6,
    ];
    // Every eye in the window follows it.
    const [hx, hy] = pose.head;
    u.prey.value.set(
      window[0] + frame * (u.stand_.value.x + size * hx),
      window[1] + frame * (foot + size * hy) * (1 - 0.6 * down),
      smooth(0.4, 1.6, there) * (stage === 'dive' && owl ? 1 - smooth(0, 0.7, later) : 1),
      0
    );
  };

  let look = [0, 0],
    fit = 1;
  w.updates.push((t, fraction) => {
    const v = w.movement.pose,
      s = w.time,
      slow = calmly();
    const { kind, around, step } = beasts[now],
      { at, reach, size, window, frame } = figures[now],
      other = beasts[next];
    const z = mix(lastZoom, zoom, fraction),
      later = age + fraction / 30;
    follow(later, fraction);
    const eye = door();
    const far = smooth(start - 0.2, wide(now) + 0.6, z);
    // Home is well under the window, so that the light on the floor is seen.
    const sunk = stage === 'back' ? 0 : clamp(close / (low(now) - wide(now)));
    const home = [window[0], window[1] - mix(0.5, 0.1, sunk) * frame];
    const k = stage === 'dive' ? smooth(0, 0.72, later / (dive * slow)) : 0;
    const back = exp(-z);
    if (stage === 'dive') {
      const out = back * exp(from) * (1 - k);
      look = [0, 1].map((i) => eye[i] - out * (eye[i] - home[i]));
    } else look = home.map((x) => x * far);
    const roll = (1 - far) * twist * (0.6 * sin(0.083 * s) + 0.4 * v[4]) + 0.012 * sin(0.4 * s) * far;
    // On a narrow screen the whole window needs more room.
    fit = mix(1, max(1, 0.8 / w.camera.aspect), far);
    u.gaze.value.set(look[0], look[1], back * fit, roll);
    const sway = (1 - far) * (still?.matches ? 0.3 : 1);
    u.bend_.value.set(
      sway * (0.34 * sin(0.31 * s + design[8]) + 0.16 * v[8]),
      sway * (0.22 * cos(0.37 * s + design[9]) + 0.1 * v[9])
    );
    u.beast.value.set(kind, around, step, twist);
    u.after.value.set(other.kind, other.around, other.step, twist);
    u.door.value.set(eye[0], eye[1], eye[2], exp(-start) / eye[2]);
    if (stage !== 'dive') u.door.value.z = 0;
    const grown = stage === 'tunnel' ? 0 : stage === 'back' ? smooth(0.38, 0.93, later / (homeward * slow)) : 1;
    const blink = exp(-(((lidAge + fraction / 30 - 0.16) * 11) ** 2));
    const open = !special ? 0 : stage === 'dive' ? 1 : stage === 'show' ? smooth(0.6, 3, later) : 0;
    // It is late in the day, and the sun goes by behind the glass.
    const day = 0.09 * s + design[6];
    u.sunIn.value.set(0.62 * sin(day), 0.3 + 0.12 * cos(0.7 * day), 1.15);
    u.born.value.set(grown, stage === 'tunnel' ? 0 : 1, blink, open);
    u.flight.value.set(stage === 'dive' ? 1 : far, stage === 'dive' ? later : -1, later, special ? 1 : 0);
    // They take to the air again on the way through the eye.
    u.aloft.value = stage === 'dive' ? 1 - smooth(0.45, 1, later / (dive * slow)) : far;
    const sheet = cartoons[now];
    if (u.cartoon.value !== sheet) u.cartoon.value = sheet;
    u.sheet_.value.set(at[0], at[1], 0.5 / reach, size);
    u.window_.value.set(window[0], window[1], frame, 0);
    const swing = mix(lastLean, lean, fraction) * far * (stage === 'dive' ? 1 - smooth(0, 0.8, later) : 1);
    u.nod.value.set((now === 'owl' ? 0.2 : 0.07) * swing, now === 'owl' ? 0 : 1, swing, 0);
    w.view([0, 0, 6], [0, 0, 0], 40, 1.2);
  });

  yield;
  backdrop(w, glassGLSL);
  scatter(
    w,
    420,
    /* glsl */ `
    float k=fract(id*.61803+.02*swift*(1.+.5*B.x));
    float a=id*2.39996+.05*swift+.4*A.y;
    // In the tunnel they fly past us, in the church they hang in the light.
    vec2 fly=vec2(cos(a),sin(a))*(.12+2.9*k*k);
    vec2 hang_=vec2((fract(id*.7548)-.5)*7.4+.3*sin(.2*swift+id),mix(-2.2,2.2,fract(id*.5698+.006*swift)));
    p=vec3(mix(fly,hang_,aloft),.4+1.2*D.x);
    size=(.008+.014*sq(fract(id*.317)))*mix(.5+1.4*k,1.,aloft);
    paint=mix(vec3(1.,.86,.62),ramp(.5+.5*E.x),.5);
    alpha=(.12+.55*glintHit.z)*mix(sin(pi*k),1.,aloft)*(.5+.5*sin(id+swift));
  `,
    { points: true, order: 9, code: 'uniform float aloft;' }
  );
  const { dispose } = w;
  w.dispose = () => {
    for (const map of Object.values(cartoons)) map.dispose();
    dispose?.call(w);
  };
  w.hero = () => {
    const { frame, window } = figures[now],
      k = exp(zoom) / fit,
      near = min(1, smooth(start, wide(now), zoom) * 1.4);
    const at = [0, 1].map((i) => (window[i] - look[i]) * k * near);
    // In the tunnel the light at its end, then the window itself.
    return onGlass(w, at[0], at[1], clamp(frame * k * near, 0.24, 1.1));
  };
  return w;
});
