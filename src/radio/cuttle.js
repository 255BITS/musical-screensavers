import * as T from 'three';
import { uniform, shader, noCull } from '../world.js';
import { screenVertex } from '../shaders.js';
import { clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, scatter } from './stage.js';
import { livery } from './encounters.js';
import { unseen } from './contact.js';
import { omens } from './dream.js';
import { cast, dress, giant, ground } from './cuttle-skin.js';
import { Shoal, climbAt, crabAt, fright } from './cuttle-guests.js';
import { guests } from './cuttle-wild.js';
import { span, seabed } from './cuttle-reef.js';
import { voice } from './cuttle-words.js';
import { helm, crabwalk } from './cuttle-gait.js';

const ease = (x) => smooth(0, 1, clamp(x));
// The wave keeps nearly the same pace all the way.
const even = (x) => mix(clamp(x), ease(x), 0.35);

// Where the sleepers lie, around the place where the camera stops: x, z, the
// way they look, size, how high they swim, nose up, over on the side, arms.
// The left front is kept free of them, for there the crab walks in.
const beds = [
  [-2.3, 2.35, 0.75, 0.52, 0.1, 0.1, 0.1, 0.2],
  [3.6, 1.9, 2.2, 0.5, 0.3, -0.25, -0.2, 0.9],
  [-5.9, -2.3, 0.2, 0.66, 0.2, 0.05, 0, 0],
  [4.59, -0.34, 3.46, 0.7, 0.5, 0.2, -0.15, 1],
  [-2.33, -4.05, 2.62, 0.64, 0.7, 0.35, 0.2, 0.7],
  [2.62, -3.55, -0.93, 0.72, 0.1, 0, 0.1, 0],
  [-5.75, -4.97, 0.59, 0.76, 0.7, -0.12, 0, 0.3],
  [5.8, -4.9, 2.75, 0.74, 0.8, 0.28, 0.1, 0.5],
  [0.07, -5.86, 4.28, 0.68, 1.1, 0.1, -0.3, 0.1],
  [-0.61, -1.51, 0.9, 0.5, 0.05, -0.05, 0.1, 0.2],
];
// What the rare event consists of, in seconds from its start.
const wake = 2.2,
  hush = 8,
  stir = 9.5,
  bloom = 10.6,
  rise = 12.7,
  gone = 17.7;
// How long a change of skin takes, and until the animal lies flat.
const turning = 2.6,
  settling = 3.3;

// The performance: it crosses to the next ground still wearing the last one,
// shows its colors, puts on the new ground in one wave, and is gone but for an
// eye. Somebody small comes by and has a fright. A beat can bring every step
// forward.
class Troupe {
  constructor({ partner, direction, pattern }, still) {
    this.pair = partner;
    this.hand = direction;
    this.pattern = pattern;
    this.still = still;
    this.stop = 0;
    this.now = 0;
    this.begun = 0;
    this.act = 'show';
    this.left = false;
    this.trip = still ? 8 : 4;
    // Since the last glimpse of color, and since it began to hide.
    this.glimpse = 9;
    this.hiding = 0;
  }
  enter(act) {
    if (act === 'match') this.hiding = 0;
    this.act = act;
    this.begun = this.now;
  }
  step(dt, hit, rare) {
    this.now += dt;
    this.glimpse += dt;
    this.hiding += dt;
    const age = this.now - this.begun;
    if (this.act === 'hidden' && hit > 0.5 && !rare && this.glimpse > 2.2 && this.hiding > fright)
      this.glimpse = 0;
    const cue = (from, to) => age > to || (age > from && hit > 0.52);
    if (this.act === 'show' && rare && age > 2.2) this.enter('match');
    else if (this.act === 'show' && cue(this.stop ? 5.4 : 3.8, this.stop ? 7 : 4.8)) this.enter('match');
    else if (this.act === 'match' && age > settling) this.enter('hidden');
    // Nobody leaves while the whole reef is looking.
    else if (this.act === 'hidden' && !rare && cue(5.1, 6)) {
      this.enter('travel');
      this.left = true;
      this.stop++;
    } else if (this.act === 'travel' && age > this.trip) this.enter('show');
  }
  // x of the animal, x of the camera, and what its skin is doing.
  read(fraction, out) {
    const age = Math.max(0, this.now - this.begun + (fraction - 1) / 30);
    const go = this.act === 'travel' ? age / this.trip : 1;
    const at = (k) => this.hand * span * (this.stop - 1 + k);
    out.x = this.stop ? at(ease(go * 1.12)) : 0;
    out.eye = this.stop ? at(ease(go * 1.1 - 0.1)) : 0;
    // The one that has to turn round first sets off after the other.
    out.late = this.stop ? at(ease(go * 1.45 - 0.3)) : 0;
    out.home = this.hand * span * this.stop;
    const { act } = this;
    out.near =
      act === 'match'
        ? ease((age - 0.2) / 2.6)
        : act === 'travel'
          ? 1 - ease(age / 1.6)
          : +(act === 'hidden');
    out.go = Math.sin(Math.PI * clamp(go * 1.06));
    // One look melts into the other, for the two are not equally bright.
    out.fresh =
      act === 'travel' ? 1 - ease(age / 1.1) : act === 'show' && this.stop > 0 ? ease((age - 1.6) / 1) : 1;
    out.cloak =
      act === 'show'
        ? 1 - even((age - (this.stop ? 0.4 : -4)) / turning)
        : act === 'match'
          ? even(age / turning)
          : 1;
    out.flat =
      act === 'hidden'
        ? 1
        : act === 'match'
          ? ease((age - 1.6) / 1.7)
          : act === 'travel'
            ? 1 - ease(age / 0.5)
            : 0;
    out.age = age;
    return out;
  }
}

// The ground is drawn first, into a picture of its own. The skin looks itself
// up in that picture, so it can match anything at all. When the animal leaves,
// the picture is kept, and it wears the old place until it finds the new one.
function mirror(w, bed) {
  const make = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  let live = make(),
    kept = make();
  const u = w.uniforms;
  const shot = new T.Matrix4();
  u.reefNow = uniform(live.texture);
  u.reefWas = uniform(kept.texture);
  u.wasView = uniform(new T.Matrix4());
  w.scene.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        u,
        screenVertex,
        'varying vec2 st;uniform sampler2D reefNow;void main(){gl_FragColor=vec4(texture2D(reefNow,st).rgb,1.);}',
        { depthTest: false, depthWrite: false },
      ),
      -100,
    ),
  );
  const draw = (renderer, target) => {
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(bed, w.camera);
  };
  w.prepass = (renderer, width, height) => {
    if (w.leaving) {
      [live, kept] = [kept, live];
      u.wasView.value.copy(shot);
      u.reefNow.value = live.texture;
      u.reefWas.value = kept.texture;
      w.leaving = false;
    }
    live.setSize(width, height);
    if (kept.width !== width || kept.height !== height) {
      kept.setSize(width, height);
      draw(renderer, kept);
    }
    draw(renderer, live);
    shot.multiplyMatrices(w.camera.projectionMatrix, w.camera.matrixWorldInverse);
  };
  w.dispose = () => {
    live.dispose();
    kept.dispose();
    bed.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  };
}

// The greatest camouflage artist alive, and a reef that is more than it seems.
export const cuttle = gradual(function* (models, seed) {
  const w = studio(models, seed, 'cuttle', { bloom: 0.13, exposure: 1.06 });
  yield;
  const ensemble = livery(w.design);
  if (ensemble.pattern === 1) w.palette([0x2b3fd0, 0x12c4c0, 0xffe28d], [0x3a24a0, 0x3f8cf2, 0x7bf7c8]);
  else if (ensemble.pattern === 2) w.palette([0x9b1d37, 0xff8c36, 0x91eced], [0xb01c4a, 0xf8543a, 0xffec91]);
  else
    w.palette([0x8a1690, 0xfc515c, 0xffcf52], [0x3a22a8, 0xf7369b, 0x5cffe1], [0x2a34ac, 0xff6a3c, 0x74f0fa]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const troupe = new Troupe(ensemble, still);
  const bed = new T.Scene();
  const u = w.uniforms;
  // Who the hidden ones have their eyes on, and how fixedly.
  u.quarry = uniform(new T.Vector4(0, ground, 2, 0));
  // The light in the tiles: it swells and sinks with the notes, but slower.
  u.tiles = uniform(new Float32Array(12));
  const swell = new Float32Array(12);
  const list = () => uniform(Array.from({ length: cast }, () => new T.Vector4()));
  for (const key of ['places', 'wasAt', 'moods', 'airs', 'poses', 'stroke']) u[key] = list();
  // Where the great one lay, how bare the sand is there, and which way it lies.
  u.dent = uniform(new T.Vector4());
  yield* seabed(w, bed, seed);
  yield;
  mirror(w, bed);
  dress(w);
  yield;
  guests(w);
  voice(w);
  const school = new Shoal(w.rng(), w.gaits);
  // Each sleeper opens an eye, then its colors. Then all of them hide, for a
  // much larger eye opens in the ground they were lying on.
  const omen = omens(w, {
    rest: 34,
    first: 17,
    rise: 2.4,
    hold: 13.8,
    fall: 1.8,
    // And not while a crab of an ordinary day is still about.
    ready: () => troupe.act !== 'travel' && !crabOut,
  });
  scatter(
    w,
    420,
    `
    float k=fract(id*.0742+swift*.021+.03*C.y);
    p=vec3(cameraPosition.x+15.*(fract(id*.85192-cameraPosition.x/15.)-.5),6.*k-1.3,6.4-9.*fract(id*.17361));
    p.xy+=.5*A.xy+.3*D.xy;
    float near=smoothstep(1.5,5.,p.z);
    size=.008+.013*fract(id*.734)+.02*near;
    paint=mix(vec3(.5,.9,1.),dye[2],.3);
    alpha=falloff(k)*(.2+.2*D.z+.4*lightBand(idx))*(1.-.6*near);
  `,
    { points: true },
  );
  const busy = () => troupe.act === 'match' || troupe.act === 'hidden';
  const away = () => busy() && troupe.stop % 2 === 1;
  // Two of the crowd are there all along, for those who look closely.
  const first = Math.floor(2 * w.rng()),
    early = [4 + first, 7 - 4 * first];
  const helms = [helm(w.gaits, 2), helm(w.gaits, 2)],
    legs = crabwalk(w.gaits, (rock, x, z) => climbAt(rock.place, rock.yaw, rock.pitch, x, z)),
    ahead = ensemble.direction < 0 ? Math.PI : 0;
  // An ordinary crab has its own time: once out, it stays in the world until
  // the view has left it behind, whatever its sitter does.
  let crabOut = false,
    footing,
    watched;
  const crabSpot = new T.Vector3();
  const pose = {},
    ghosts = new Float32Array(cast * 4);
  // Where the great one sleeps.
  let nest = 0;
  const [a, b] = ensemble.partner
    ? [
        [-1.3, 0.75, 0, 0.84],
        [1.95, -1.55, Math.PI, 0.8],
      ]
    : [[-0.35, 0.1, 0, 1.12]];
  w.simulations.push((dt) => {
    const { punch } = w.meter.response;
    const before = troupe.hiding;
    // Twice softened, so that no tile starts with a jolt.
    const soft = 1 - Math.exp(-dt / 0.15),
      tiles = u.tiles.value;
    for (let i = 0; i < 12; i++) {
      swell[i] += (clamp(2.5 * (u.pluck.value[i] - 0.13)) - swell[i]) * soft;
      tiles[i] += (swell[i] - tiles[i]) * soft;
    }
    troupe.step(dt, 0.6 * punch[0] + 0.4 * punch[3], omen.value.x > 0 && omen.value.y < rise + 3.4);
    // Every other time it is the shoal that comes to graze, near the head.
    const graze = away() && omen.value.x <= 0 && troupe.hiding > 1 && troupe.hiding < fright;
    school.step(dt, w.time, graze ? [ensemble.direction * (a[0] + 0.5), -0.05, a[1] + 0.1] : null);
    if (before < fright && troupe.hiding >= fright && omen.value.x <= 0 && busy()) {
      troupe.glimpse = 0;
      if (away()) school.bolt = 0;
    }
  });
  w.updates.push((_, fraction) => {
    const v = w.movement.pose,
      t = w.time,
      { hand } = ensemble;
    const side = ensemble.direction;
    troupe.read(fraction, pose);
    if (troupe.left) {
      troupe.left = false;
      w.leaving = true;
      for (let i = 0; i < cast; i++) u.wasAt.value[i].fromArray(ghosts, i * 4);
    }
    const lie = pose.flat;
    const { x: rare, y: age } = omen.value;
    // Even the performers shut their eyes while the great one is about.
    const shy = rare > 0 ? ease((age - hush + 0.5) / 0.5) * ease((rise + 2.8 - age) / 0.8) : 0;
    [a, b].forEach((seat, i) => {
      const place = u.places.value[i],
        air = u.airs.value[i];
      if (!seat) return place.set(0, -50, 0, 0);
      const [x, z, turn, size] = seat;
      const bob = (1 - lie) * (0.1 * Math.sin(0.9 * t + 2 * i) + 0.09 * v[5]);
      const rest =
        turn +
        (side < 0 ? Math.PI : 0) -
        side * (turn ? -1 : 1) * (0.22 + 0.13 * Math.sin(0.23 * t + i) + 0.08 * v[7]);
      place.set(
        (turn ? pose.late : pose.x) + side * x,
        0.05 - 0.6 * lie + bob + 0.55 * pose.go,
        z + 0.1 * Math.sin(0.31 * t + 3 * i) * (1 - lie),
        shy > 0.99 ? 0 : size,
      );
      const leaving = troupe.act === 'travel' && pose.age < 3 ? ahead : null;
      const clock = troupe.now + (fraction - 1) / 30;
      const way = helms[i](place.x, place.y, place.z, rest, leaving, clock);
      const fast = clamp(way.speed / 4);
      u.stroke.value[i].x = way.swum;
      if (shy > 0.99) place.y = -50;
      // Nose down as it gathers speed, up as it brakes; banked into the turn,
      // the arms drawn together behind the way it goes.
      u.poses.value[i].set(
        0.06 * Math.sin(0.4 * t + 2 * i) * (1 - lie) + 0.035 * clamp(way.gain, -6, 6),
        -0.09 * way.rate,
        -0.55 * fast,
        -0.4 + 1.1 * troupe.glimpse - 0.1 * i,
      );
      u.moods.value[i].set(pose.cloak, pose.fresh, pose.flat, way.yaw);
      // One speaks, the other answers with the same words.
      const talk = b ? 0.5 + 0.5 * Math.sin(1.25 * t + Math.PI * i) : 1;
      const show = (ensemble.pattern + troupe.stop) % 4;
      air.set(show, talk, 1 - shy, pose.go);
    });
    // The crab comes to the first animal, and climbs what it takes for a rock.
    school.read(fraction, pose.eye, { school: u.school.value, course: u.course.value });
    school.swim(u, troupe.now + (fraction - 1) / 30);
    // While the others cross over, those who watched them stay behind.
    const crossing = troupe.act === 'travel',
      parting = crossing && pose.age < 1.2;
    const watch = crossing
      ? parting
        ? 1 - ease(pose.age / 1.1)
        : 0
      : ease((pose.age - (troupe.act === 'show' ? 1.5 : -3)) / 1.5);
    const here = pose.home - (parting ? side * span : 0);
    beds.forEach(([x, z, yaw, size, high, nose, roll, arms], k) => {
      const i = k + 2;
      const wait = 0.17 * ((k * 3) % beds.length);
      // The fright runs inward: the outermost are gone first, and those over
      // the eye last. Each goes down in its colors and lies flat; the floor
      // runs over it; an eye still looks out for a moment, and shuts.
      const hide = hush - 1.3 - 1.5 * clamp(Math.hypot(x, z) / 7.6);
      const up = ease((hide + 4.4 - age) / 0.95);
      const seen = early.includes(i) ? watch * (rare > 0 ? up : 1) : 0;
      const awake = Math.max(seen, rare > 0 ? ease((age - wait) / 0.7) * up : 0);
      const out = rare > 0 ? ease((age - wake - wait) / 1.4) : 0,
        bare = out * even((hide + 3.4 - age) / 2.8),
        aloft = out * ease((hide + 1.5 - age) / 1.5);
      const swim = 0.5 * aloft * Math.sin(0.4 * t + 1.7 * k);
      // First it comes up out of the sand, matched to it, and only then opens
      // its eyes; it goes back down the same way.
      const risen = ease(awake / 0.7),
        open = ease((awake - 0.45) / 0.55);
      u.places.value[i].set(
        here + side * (x + 0.4 * swim),
        awake > 0
          ? ground + 0.36 * size + 0.1 + (0.5 + high) * aloft + 0.12 * swim - (size + 0.15) * (1 - risen)
          : -50,
        z,
        size,
      );
      u.moods.value[i].set(1 - bare, 1, 1 - aloft, (side < 0 ? Math.PI - yaw : yaw) + 0.3 * swim);
      u.airs.value[i].set((ensemble.pattern + troupe.stop + 1 + (k % 3 === 1)) % 4, 1, open, 0.3 * aloft);
      u.poses.value[i].set(nose * aloft, roll * aloft * side, arms * aloft, -1);
    });
    // It was under them all the time.
    if (rare <= 0 || age < stir) nest = pose.home;
    const lifted = ease((age - rise) / 5),
      there = rare > 0 && age > stir && age < gone;
    if (rare > 0 && age < stir) u.dent.value.z = 0;
    else if (there) u.dent.value.set(nest - side * 3.3, -3.6, ease((age - bloom - 1.5) / 0.6), side);
    const color = ease((age - bloom) / 2.2),
      swell = ease((age - stir) / 1.5);
    u.places.value[giant].set(
      nest - side * (2.3 - 19 * lifted ** 1.6),
      there ? -1.3 - 2.7 * (1 - swell) + 0.2 * color + 3.3 * lifted : -50,
      -3.4 + 1.2 * lifted,
      2.7,
    );
    u.moods.value[giant].set(1 - color, 1, 1 - color, (side < 0 ? Math.PI : 0) - side * (0.3 - 0.1 * lifted));
    u.airs.value[giant].set((ensemble.pattern + troupe.stop) % 4, 1, swell, 0.7 * lifted);
    u.poses.value[giant].set(0.16 * Math.sin(Math.PI * lifted), 0, 0, -1);
    // The crab climbs the first animal, which it takes for a rock. On the rare
    // day it climbs the great one, and has to come along.
    const riding = rare > 0,
      steed = riding ? giant : 0;
    const rock = {
      place: u.places.value[steed].toArray(),
      yaw: u.moods.value[steed].w,
      pitch: 0.05 + 0.12 * u.airs.value[steed].w + u.poses.value[steed].x,
      side,
      rides: riding,
    };
    if (riding) {
      rock.x = nest + side * (-0.1 + 19 * lifted ** 1.6);
      rock.z = -2.9 + 1.2 * lifted;
    } else [rock.x, , rock.z] = rock.place;
    const written = u.wordsTake.value;
    if (!riding && u.sayWho.value === 0) rock.aside = 1.15 * written.x * (1 - written.y) * +(written.z > 0);
    let since = -9,
      under = rock;
    if (riding) {
      crabOut = false;
      if (age < gone) since = age - bloom - 1.1 + fright;
    } else {
      const sitting = busy() && !away();
      if (sitting && troupe.hiding < 1.5) crabOut = true;
      if (crabOut) {
        if (sitting) footing = rock;
        else if (unseen(w.camera, crabSpot, 1)) crabOut = false;
      }
      if (crabOut) {
        since = troupe.hiding + (fraction - 1) / 30;
        under = footing;
      }
    }
    crabAt(since, under, { crab: u.crab.value, gait: u.gait.value, tilt: u.tilt.value });
    // Those who lie still follow the crab with their eyes, or else the shoal.
    // They take a moment to look over from one to the other.
    const small = since > 0.8 ? u.crab.value : u.school.value,
      quarry = u.quarry.value,
      clock = troupe.now + (fraction - 1) / 30,
      over = watched === undefined ? 1 : 1 - Math.exp(-5 * Math.max(0, clock - watched));
    watched = clock;
    for (const k of ['x', 'y', 'z']) quarry[k] += (small[k] - quarry[k]) * over;
    quarry.w = 1;
    if (crabOut) crabSpot.set(u.crab.value.x, u.crab.value.y, u.crab.value.z);
    legs(u.crab.value, u.gait.value, u.tilt.value, u.feet.value, u.knees.value, under);
    u.places.value.forEach((p, i) => p.toArray(ghosts, i * 4));
    const sway = still ? 0.3 : 1;
    const wide = 1 + 0.24 * rare;
    // It comes closer to see where they went.
    const close = pose.near * (1 - rare) * (still ? 0.5 : 1);
    // Low over the ground while they show off, to see the arches and the
    // light; from above when there is something to look for.
    const above = Math.max(close, rare);
    w.view(
      [
        pose.eye + sway * (0.9 * Math.sin(0.17 * t) + 0.5 * v[4]),
        (2.3 + 1.5 * above + sway * (0.2 * Math.sin(0.13 * t) + 0.2 * v[6])) * wide,
        7.9 * wide - 1.5 * close,
      ],
      [pose.eye + 0.25 * v[7] * sway, 0.3 - 0.9 * above, -0.8 + 0.4 * above],
      39,
      1.5,
    );
  });
  return w;
});
