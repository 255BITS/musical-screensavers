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
import { glassGLSL } from './vitrail-glass.js';

const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const { exp, log, sin, cos, min, max, PI } = Math;

const start = 3.4, // the zoom at which a tunnel hides its own edge
  lap = 6; // rings after which the pattern repeats
const rare = { rest: 44, first: 18, rise: 0.8, hold: 28, fall: 1.5 };

export const wide = (name) => log(0.76 / figures[name].frame);

// We fly down a tunnel of colored glass. Drawing back, the tunnel turns out to
// be the wheel of a peacock, the mane of a lion or the feathers round the eye
// of an owl, in the window of a dark church. Then into an eye, and on.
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
  const { twist, petals } = tracery(design);
  const names = Object.keys(beasts);
  const cartoons = {};
  for (const name of names) {
    const map = new T.CanvasTexture(glaze(name, 1536));
    map.colorSpace = T.NoColorSpace;
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.anisotropy = 4;
    cartoons[name] = map;
    yield;
  }
  const order = shuffled(names, rng);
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
    nod: uniform(new T.Vector4()),
    roundels: uniform(petals + 4),
  });

  let turn = 0,
    stage = 'tunnel',
    age = 0,
    long = 5.2,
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
    bed = 0;
  let now = order[0],
    next = order[1];
  const put = (name) => {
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
    if (omen.value.y >= 0 && !special && !asked) {
      asked = true;
    }
    // The rare thing happens to the peacock. Go there first, but never change
    // the tunnel that can already be seen in the eye.
    if (asked && now !== 'peacock' && stage !== 'dive') next = 'peacock';
    // Whoever is there now makes room.
    if (asked && now !== 'peacock') long = min(long, stage === 'tunnel' ? 1.5 : 3);
    if (omen.value.y < 0) asked = special = false;
    lastZoom = zoom;
    const { step, eye } = beasts[now],
      slow = calmly();
    if (stage === 'tunnel') {
      pace += (0.3 / slow - pace) * -Math.expm1(-dt * 2.4);
      zoom += dt * pace * (1 + 0.3 * w.meter.drive + 0.3 * max(0, peak));
      if (zoom > start + lap * step) {
        zoom -= lap * step;
        lastZoom -= lap * step;
      }
      if (age > long || (age > long - 2 && peak > 0.26)) put('back');
    } else if (stage === 'back') {
      const e = clamp(age / (4.4 * slow));
      zoom = mix(from, wide(now), e * e * e * (e * (6 * e - 15) + 10));
      if (e === 1) {
        put('show');
        special = asked && now === 'peacock';
        long = special ? 13 : 9.5;
        lidAge = 0;
      }
    } else if (stage === 'show') {
      pace = 0;
      // Never quite still, and close to the hundred eyes when they open.
      close = special
        ? 0.55 * smooth(2.2, 6.5, age) * (1 - 0.8 * smooth(long - 3, long, age))
        : 0.12 * smooth(0, 8, age);
      close /= slow;
      zoom = wide(now) + close;
      if (age > long || (age > long - 2.5 && !special && peak > 0.26)) put('dive');
    } else {
      const last = log(2.3 / eye[2]),
        e = clamp(age / (3.6 * slow));
      zoom = mix(from, last, e * e * (e < 1 ? 1.55 - 0.55 * e : 1));
      if (e === 1) {
        // Through the door: what was small in there is now all around.
        const shift = log(eye[2]) + start;
        zoom += shift;
        lastZoom = zoom - (0.5 / slow) * dt;
        pace = 0.5 / slow;
        now = next;
        turn++;
        next = order[(turn + 1) % order.length];
        if (next === now) next = order[(turn + 2) % order.length];
        put('tunnel');
        long = asked ? 3.2 : 6.5;
      }
    }
  });

  let look = [0, 0],
    fit = 1;
  w.updates.push((t, fraction) => {
    const v = w.movement.pose,
      s = w.time,
      slow = calmly();
    const { kind, around, step, eye } = beasts[now],
      { at, reach, size, window, frame } = figures[now],
      other = beasts[next];
    const z = mix(lastZoom, zoom, fraction),
      later = age + fraction / 30;
    const far = smooth(start - 0.2, wide(now) + 0.5, z);
    // Home is a little under the window, so that the floor is seen.
    const home = [window[0], window[1] - (stage === 'back' ? 0.27 : mix(0.27, -0.05, close / 0.55)) * frame];
    const k = stage === 'dive' ? smooth(0, 0.72, later / (3.6 * slow)) : 0;
    const back = exp(-z);
    if (stage === 'dive') {
      const out = back * exp(from) * (1 - k);
      look = [0, 1].map((i) => eye[i] - out * (eye[i] - home[i]));
    } else look = home.map((x) => x * far);
    const roll = (1 - far) * twist * (0.05 * s + 0.4 * v[4]) + 0.012 * sin(0.4 * s) * far;
    // On a narrow screen the whole window needs more room.
    fit = mix(1, max(1, 0.86 / w.camera.aspect), far);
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
    const grown = stage === 'tunnel' ? 0 : stage === 'back' ? smooth(0.38, 0.93, later / (4.4 * slow)) : 1;
    const blink = exp(-(((lidAge + fraction / 30 - 0.16) * 11) ** 2));
    const open = special ? smooth(1.2, 3.6, later) * (1 - smooth(long - 1.6, long - 0.4, later)) : 0;
    u.born.value.set(grown, stage === 'tunnel' ? 0 : 1, blink, open);
    u.flight.value.set(stage === 'dive' ? 1 : far, stage === 'dive' ? later : -1, later, special ? 1 : 0);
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
    p=vec3(mix(fly,hang_,flight.x),.4+1.2*D.x);
    size=(.008+.014*sq(fract(id*.317)))*mix(.5+1.4*k,1.,flight.x);
    paint=mix(vec3(1.,.86,.62),ramp(.5+.5*E.x),.5);
    alpha=(.12+.55*glintHit.z)*mix(sin(pi*k),1.,flight.x)*(.5+.5*sin(id+swift));
  `,
    { points: true, order: 9, code: 'uniform vec4 flight;' }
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
