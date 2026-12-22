import * as T from 'three';
import { uniform, shader, noCull } from '../world.js';
import { screenVertex } from '../shaders.js';
import { clamp, mix, smooth } from '../random.js';
import { studio, scatter } from './stage.js';
import { livery } from './encounters.js';
import { omens } from './dream.js';
import { cast, dress, giant } from './cuttle-skin.js';
import { span, seabed } from './cuttle-reef.js';

const ease = (x) => smooth(0, 1, clamp(x));

// Where the sleepers lie, around the place where the camera stops: x, z, the
// way they look, size, how high they swim, nose up, over on the side, arms.
const beds = [
  [-3.2, 1.9, 0.75, 0.46, 0.1, 0.1, 0.1, 0.2],
  [3.5, 2, 2.2, 0.36, 0.3, -0.25, -0.2, 0.9],
  [-4.9, -1, -0.5, 0.66, 0.2, 0.05, 0, 0],
  [4.6, -0.6, 3.7, 0.7, 0.5, 0.2, -0.15, 1],
  [-2.2, -3.6, 2.6, 0.62, 0.7, 0.35, 0.2, 0.7],
  [2.5, -3.6, -0.9, 0.8, 0.1, 0, 0.1, 0],
  [-6.2, -6.2, 0.35, 1.05, 0.7, -0.12, 0, 0.3],
  [6.6, -6.6, 2.75, 1.0, 0.8, 0.28, 0.1, 0.5],
  [0.2, -7, 4.2, 0.72, 1.1, 0.1, -0.3, 0.1],
  // A mother's three small ones.
  [1.35, 2.7, 2.7, 0.2, 0.35, 0.3, 0, 1],
  [0.75, 3.1, 2.35, 0.17, 0.1, -0.1, 0.2, 0.4],
  [0.1, 2.75, 2.95, 0.185, 0.5, 0.15, -0.2, 0.7],
  [-0.7, -1.7, 0.95, 0.44, 0.05, -0.05, 0.1, 0.2],
];
// What the rare event consists of, in seconds from its start.
const wake = 3.1,
  hush = 8.4,
  stir = 9.7,
  bloom = 12.4,
  rise = 14.4,
  gone = 19.6;

// The performance: it crosses to the next ground still wearing the last one,
// shows its colors, matches the new ground cell by cell, and is gone but for
// an eye. A beat can bring every step forward.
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
    this.trip = still ? 8 : 3.7;
  }
  enter(act) {
    this.act = act;
    this.begun = this.now;
  }
  step(dt, hit, rare) {
    this.now += dt;
    const age = this.now - this.begun;
    const cue = (from, to) => age > to || (age > from && hit > 0.52);
    if (this.act === 'show' && rare > 0 && age > 2.2) this.enter('match');
    else if (this.act === 'show' && cue(this.stop ? 6.4 : 4.1, this.stop ? 8.6 : 5.4)) this.enter('match');
    else if (this.act === 'match' && age > 2.9) this.enter('hidden');
    // Nobody leaves while the whole reef is looking.
    else if (this.act === 'hidden' && rare <= 0 && cue(3.2, 4.8)) {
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
    out.home = this.hand * span * this.stop;
    const { act } = this;
    // The ground is on it, but a tile too far to the left. It jumps home.
    const late = age - 1.35;
    out.slip = act === 'match' ? (late < 0 ? 1 : Math.exp(-6 * late) * Math.cos(15 * late)) : 0;
    out.near =
      act === 'match' ? ease((age - 0.2) / 2.6) : act === 'travel' ? 1 - ease(age / 1.6) : +(act === 'hidden');
    out.go = Math.sin(Math.PI * clamp(go * 1.06));
    out.fresh = act === 'travel' || (act === 'show' && age < 2 && this.stop > 0) ? 0 : 1;
    out.cloak =
      act === 'show' ? 1 - ease((age - (this.stop ? 0.7 : -2)) / 1.1) : act === 'match' ? ease(age / 1.1) : 1;
    out.flat =
      act === 'hidden'
        ? 1
        : act === 'match'
          ? ease((age - 1.6) / 1.1)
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
        { depthTest: false, depthWrite: false }
      ),
      -100
    )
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
export function cuttle(models, seed) {
  const w = studio(models, seed, 'cuttle', { bloom: 0.13, exposure: 0.98 });
  const ensemble = livery(w.design);
  if (ensemble.pattern === 1) w.palette([0x2b3fd0, 0x12c4c0, 0xffe28d], [0x3a24a0, 0x3f8cf2, 0x7bf7c8]);
  else if (ensemble.pattern === 2) w.palette([0x9b1d37, 0xff8c36, 0x91eced], [0xb01c4a, 0xf8543a, 0xffec91]);
  else
    w.palette([0x8a1690, 0xfc515c, 0xffcf52], [0x3a22a8, 0xf7369b, 0x5cffe1], [0x2a34ac, 0xff6a3c, 0x74f0fa]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const troupe = new Troupe(ensemble, still);
  const bed = new T.Scene();
  const u = w.uniforms;
  const list = () => uniform(Array.from({ length: cast }, () => new T.Vector4()));
  for (const key of ['places', 'wasAt', 'moods', 'airs', 'poses']) u[key] = list();
  // Where the great one lay, how bare the sand is there, and which way it lies.
  u.dent = uniform(new T.Vector4());
  seabed(w, bed, ensemble, seed);
  mirror(w, bed);
  dress(w);
  // Each sleeper opens an eye, then its colors. Then all of them hide, for a
  // much larger eye opens in the ground they were lying on.
  const omen = omens(w, { rest: 34, first: 12, rise: 2.4, hold: 16, fall: 2 });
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
    { points: true }
  );
  const pose = {},
    ghosts = new Float32Array(cast * 4);
  const [a, b] = ensemble.partner
    ? [
        [-1.75, 0.95, 0, 0.86],
        [2.35, -1.15, Math.PI, 0.8],
      ]
    : [[-0.35, 0.1, 0, 1.12]];
  w.simulations.push((dt) => {
    const { punch } = w.meter.response;
    troupe.step(dt, 0.6 * punch[0] + 0.4 * punch[3], omen.value.x);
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
    const shy = rare > 0 ? ease((age - hush - 0.6) / 0.5) * ease((gone + 0.7 - age) / 0.6) : 0;
    [a, b].forEach((seat, i) => {
      const place = u.places.value[i],
        air = u.airs.value[i];
      if (!seat) return place.set(0, -50, 0, 0);
      const [x, z, turn, size] = seat;
      const lag = i * 0.16;
      const bob = (1 - lie) * (0.1 * Math.sin(0.9 * t + 2 * i) + 0.09 * v[5]);
      const yaw =
        turn +
        (side < 0 ? Math.PI : 0) -
        side * (turn ? -1 : 1) * (0.22 + 0.13 * Math.sin(0.23 * t + i) + 0.08 * v[7]);
      place.set(
        pose.x + side * x - side * lag * pose.go * 3,
        -0.1 - 0.42 * lie + bob + 0.55 * pose.go,
        z + 0.1 * Math.sin(0.31 * t + 3 * i) * (1 - lie),
        shy > 0.99 ? 0 : size
      );
      if (shy > 0.99) place.y = -50;
      u.poses.value[i].set(0.06 * Math.sin(0.4 * t + 2 * i), 0, 0, pose.slip);
      u.moods.value[i].set(pose.cloak, pose.fresh, pose.flat, yaw);
      // One speaks, the other answers with the same words.
      const talk = b ? 0.5 + 0.5 * Math.sin(1.25 * t + Math.PI * i) : 1;
      const show = (ensemble.pattern + troupe.stop) % 4;
      air.set(show, talk, 1 - shy, pose.go);
    });
    beds.forEach(([x, z, yaw, size, high, nose, roll, arms], k) => {
      const i = k + 2;
      const wait = 0.17 * ((k * 5) % beds.length);
      const up = ease((hush + 0.9 - 0.04 * k - age) / 0.5);
      const awake = rare > 0 ? ease((age - wait) / 0.5) * up : 0;
      const bare = rare > 0 ? ease((age - wake - wait) / 1) * ease((hush + 0.03 * k - age) / 0.6) : 0;
      const swim = 0.5 * bare * Math.sin(0.4 * t + 1.7 * k);
      u.places.value[i].set(
        pose.home + side * (x + 0.4 * swim),
        awake > 0 ? -0.86 + 0.42 * size + (0.25 + high) * bare + 0.12 * swim : -50,
        z,
        size
      );
      u.moods.value[i].set(1 - bare, 1, 1 - bare, (side < 0 ? Math.PI - yaw : yaw) + 0.3 * swim);
      u.airs.value[i].set((ensemble.pattern + troupe.stop + 1 + (k % 3 === 1)) % 4, 1, awake, 0.3 * bare);
      u.poses.value[i].set(nose * bare, roll * bare * side, arms * bare, 0);
    });
    // It was under them all the time.
    const lifted = ease((age - rise) / 5),
      there = rare > 0 && age > stir && age < gone;
    if (rare > 0 && age < stir) u.dent.value.z = 0;
    else if (there) u.dent.value.set(pose.home - side * 3.3, -3.6, ease((age - bloom - 1.5) / 0.6), side);
    const color = ease((age - bloom) / 1.8);
    u.places.value[giant].set(
      pose.home - side * (2.3 - 19 * lifted ** 1.6),
      there ? -1.75 + 0.35 * color + 3.6 * lifted : -50,
      -3.4 + 1.2 * lifted,
      2.7
    );
    u.moods.value[giant].set(1 - color, 1, 1 - color, (side < 0 ? Math.PI : 0) - side * (0.3 - 0.1 * lifted));
    u.airs.value[giant].set((ensemble.pattern + troupe.stop) % 4, 1, ease((age - stir - 0.3) / 1.3), 0.7 * lifted);
    u.poses.value[giant].set(0.16 * Math.sin(Math.PI * lifted), 0, 0, 0);
    u.places.value.forEach((p, i) => p.toArray(ghosts, i * 4));
    const sway = still ? 0.3 : 1;
    const wide = 1 + 0.24 * rare;
    // It comes closer to see where they went.
    const close = pose.near * (1 - rare) * (still ? 0.4 : 1);
    w.view(
      [
        pose.eye + sway * (0.9 * Math.sin(0.17 * t) + 0.5 * v[4]),
        (3.75 - 1.1 * close + sway * (0.35 * Math.sin(0.13 * t) + 0.3 * v[6])) * wide,
        7.6 * wide - 2.3 * close,
      ],
      [pose.eye + 0.25 * v[7] * sway, -0.42, -0.35],
      39,
      1.5
    );
  });
  return w;
}
