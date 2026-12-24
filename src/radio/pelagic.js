import * as T from 'three';
import { studio, sheet, scatter, backdrop, batch } from './stage.js';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { squadron } from './encounters.js';
import { omens } from './dream.js';
import { gradual } from '../gradual.js';
import { turtleGLSL, turtleParts } from './pelagic-turtle.js';
import { sunwrite } from './pelagic-words.js';
import { grower } from './grown.js';
import { stations, bodiesGLSL, RAY, WHALE, TURTLE } from './pelagic-bodies.js';
import { before, backOf, findCrown } from './pelagic-front.js';
import { seaGLSL, hideCode, rayHide, whaleHide, turtleHide } from './pelagic-skin.js';

// A manta ray flies over the sand of the sea floor. The sand opens an eye: it
// lies on the back of a whale. The view draws back until the whale is as small
// as the ray was, and it swims over the shell of a turtle, which swims over the
// back of a ray, and so on without end.
const wider = 20; // how much larger the next animal is
const size = [2.9, 4.5, 3.7];
const clear = [1.35, 1.75, 1.25]; // water under the belly
// The way across the back of the one below: from, to (x, z), and its height.
const ways = {
  [RAY]: [0.05, 0.02, 0.1, 0.5, 0.15, 0.125],
  [WHALE]: [0.02, 0.4, 0.13, 0.6, 0.16, 0.085],
  [TURTLE]: [0.02, 0.3, 0.1, 0.9, 0.27, 0.122],
};
// Where the eyes are.
const eyes = [
  [0.225, 0.045, 0.43],
  [0.18, 0.052, 0.585],
  [0.115, 0.062, 0.957],
];
const levels = 6;

export const manta = gradual(function* (models, seed) {
  const w = studio(models, seed, 'manta', { bloom: 0.11, exposure: 0.98 });
  w.palette([0x0a4d8c, 0x1595b0, 0xffe0a6], [0x27459a, 0x3388b8, 0xffd3a0], [0x07557c, 0x1ca3a8, 0xfff0b4]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const group = squadron(w.design);
  const hand = group.lead,
    u = w.uniforms;
  const vectors = (n) => Array.from({ length: n }, () => new T.Vector4());
  Object.assign(u, {
    stations: uniform(stations.map((s) => new T.Vector4(...s))),
    place: uniform(vectors(levels)),
    state: uniform(vectors(levels)),
    cast_: uniform(vectors(levels)),
    shoals: uniform(vectors(2)),
    grown: uniform(new Int32Array(2)),
    swimmer: uniform(new T.Vector4()),
    swell: uniform(new T.Vector4()),
    tone4: uniform(new T.Vector4(...w.design.slice(4, 8))),
    sunDir: uniform(new T.Vector3(0.34 * hand, 0.66, 0.62).normalize()),
    reachOfView: uniform(40),
    eyeSide: uniform(hand),
    leaper: uniform(-1), // the swimmer's slot, while it is night for a great moment
    lit_: uniform(new T.Vector4()), // how far the light has run, its strength, the second wave
    lamp_: uniform(new T.Vector3()), // its colour
    fish_: uniform(new T.Vector4()), // the ring, its scattering, its turning
    // How near the eye each is drawn, so that no back below cuts it: the
    // animals by slot; the two schools, and the height of the back under them.
    ahead: uniform(new Float32Array(levels).fill(1)),
    fore_: uniform(new T.Vector4(1, 1, -1e5, -1e5)),
  });
  findCrown();
  yield;
  const near = new Float64Array(levels),
    stroke = new Float64Array(levels),
    move = new Float64Array(levels),
    slotOf = new Int32Array(levels),
    eye = new T.Vector3();
  omens(w, { rest: 40, first: 16, rise: 3.6, hold: 9, fall: 4, ready: () => !play.titled });
  // The ladder of animals. Whole numbers of zoom: one of them fills the view.
  const kindOf = (j) => (((j * group.above) % 3) + 3) % 3;
  const hush = new Hush();
  const play = { zoom: 0, last: 0, rest: 0, before: 0, pull: 0, beat: 9, prior: 9, bare: 0, close: 0, eye: new T.Vector3(), kin: 0 };
  const pace = still ? 0.6 : 1;
  w.simulations.push((dt, air) => {
    hush.step(dt, w.foresight, u.omen.value.x > 0);
    play.last = play.zoom;
    play.before = play.rest;
    play.prior = play.beat;
    play.beat = air.justBeat && play.beat > 0.42 ? 0 : play.beat + dt;
    if (play.beat === 0) play.prior = 0;
    const { x: tower, y: age } = u.omen.value;
    if (play.pull > 0) {
      // The view comes to rest before the night, so that the light has ground to run over.
      const soon = (1 - play.pull) / Math.max(0.3, w.foresight.until - 3.5);
      play.pull = Math.min(1, play.pull + dt * Math.max(pace / (tower > 0.5 ? 2.8 : 5.6), Math.min(0.7, soon)));
      const x = play.pull;
      play.zoom = play.level + x * x * x * (x * (6 * x - 15) + 10);
      if (x === 1) {
        play.pull = 0;
        play.rest = play.before = tower > 0 ? 7.5 : 0;
        play.zoom = play.last = Math.round(play.zoom);
      }
      return;
    }
    // All the animals at once, one step further down with every bar.
    if (tower > 0) {
      if (tower > 0.96) {
        // The next one keeps its hide bare when the others are gone.
        play.bare = Math.round(play.zoom) + 1;
        play.rest = play.before = 7.5;
      }
      if (tower > 0.96 && age < 9.4) {
        play.level = play.zoom;
        play.pull = 0.001;
      }
      return;
    }
    // With a title waiting, the view settles on the eye twice as fast.
    play.rest += dt * pace * (1 + 2 * hush.lit + (play.titled && play.rest < 6.2 ? 1 : 0));
    // And comes nearer, so that one plate of the hide is wide enough to hold it.
    play.close += clamp((play.titled ? 1 : 0) - play.close, -0.3 * dt, 0.45 * dt);
    // The view draws back on a beat, once the eye has been seen, and never
    // just before or during a great moment.
    if (w.foresight.until < 9 || hush.busy || play.titled) return;
    if (play.rest > 10.5 || (play.rest > 8.6 && air.justBeat)) {
      play.level = play.zoom;
      play.pull = 0.001;
    }
  });
  // Before a great moment, and in the tower, the sun has other business.
  sunwrite(w, play, () => u.omen.value.x <= 0 && u.swell.value.y < 0.2);
  animals(w, yield* turtleParts());
  yield;
  garden(w);
  company(w);

  const at = vectors(levels),
    dir = new T.Vector3(),
    focus = new T.Vector3();
  const pose = w.movement.pose;
  w.updates.push((time, fraction) => {
    const zoom = mix(play.last, play.zoom, fraction),
      rest = mix(play.before, play.rest, fraction);
    const here = Math.floor(zoom + 1e-6),
      f = zoom - here;
    const omen = u.omen.value,
      tower = omen.x;
    hush.read(u.lit_.value, u.lamp_.value, u.fish_.value);
    const { night, lit, wide } = hush;
    const step = mix(Math.log(wider), Math.log(2.1), tower);
    const scaleOf = (j) => size[kindOf(j)] * Math.exp((j - zoom) * step);
    // Everybody's place follows from the one above.
    const first = here - 2;
    at[2].set(0, 0, 0, 0);
    const down = (j, out) => {
      const [x0, z0, x1, z1, y0, y1] = ways[kindOf(j + 1)];
      // The next one down has not begun its way yet: or it would leap back to
      // the beginning of it on the frame that it becomes the swimmer.
      const go = j < here || (j === here && f > 0) ? 1 : smooth(0, 7.4, j === here ? rest : 0);
      const big = scaleOf(j + 1);
      out.set(
        -hand * mix(mix(x0, x1, go), 0, tower) * big,
        -mix(mix(y0, y1, go), y0, tower) * big -
          (clear[kindOf(j)] * mix(1, 1.1, tower) * scaleOf(j)) / size[kindOf(j)],
        -mix(mix(z0, z1, go), 0.02, tower) * big,
      );
      return out;
    };
    for (let i = 2; i < levels - 1; i++) at[i + 1].copy(at[i]).add(down(first + i, focusStep));
    for (let i = 1; i >= 0; i--) at[i].copy(at[i + 1]).sub(down(first + i, focusStep));
    // Look at the swimmer, and in the tower at those further down.
    const seen = f + 0.86 * tower ** 3,
      floor = Math.min(2, Math.floor(seen));
    const k = (Math.exp((seen - floor) * step) - 1) / (Math.exp(step) - 1);
    focus.lerpVectors(at[2 + floor], at[3 + floor], k);
    // While the eye opens it shares the picture with the swimmer.
    const kin = kindOf(here + 1),
      met = play.bare === here + 1 ? 1 : smooth(3.3, 6, rest);
    const share = (f > 0 ? 1 - smooth(0.12, 0.6, f) : met) * (1 - tower) * 0.56;
    dir.set(hand * eyes[kin][0], eyes[kin][1], eyes[kin][2]).multiplyScalar(scaleOf(here + 1)).add(at[3]);
    const apart = dir.distanceTo(at[2]) * Math.exp(-f * step);
    focus.x = mix(focus.x, dir.x, share);
    focus.y = mix(focus.y, dir.y, share);
    focus.z = mix(focus.z, dir.z, share);
    const lowered = 0.95 * (1 - tower) * (1 - share) * (1 - 0.6 * Math.sin(Math.PI * f));
    focus.y -= lowered;
    play.eye.copy(dir).sub(focus);
    play.kin = kin;
    for (let i = 0; i < levels; i++) {
      const j = first + i,
        kind = kindOf(j),
        big = scaleOf(j);
      const slot = 2 * kind + (((Math.floor((j * group.above) / 3) % 2) + 2) % 2);
      const small = Math.min(1, size[kind] / big);
      const own = time * (0.4 + 0.6 * small) * [1.9, 1.05, 1.5][kind] + 2.3 * j + 0.5 * w.movement.travel;
      const p = at[i];
      u.place.value[slot].set(p.x - focus.x, p.y - focus.y, p.z - focus.z, big);
      const awake = j <= here ? 1 : j === here + 1 ? (f > 0 || play.bare === j ? 1 : smooth(5.5, 7, rest)) : 0;
      const wink = 1 - 0.96 * Math.exp(-60 * (((time + 1.7 * j) % 7.3) - 3.6) ** 2);
      // How far the sand is gone, from the eye outward: behind the horizon
      // before the view draws back.
      const wave = Math.max(0.022 * Math.expm1(1.32 * (rest - 3.6)), 0);
      const sand =
        j <= here || play.bare === j || (tower > 0.96 && j > here)
          ? 9
          : j === here + 1
            ? f > 0
              ? 9
              : Math.max(wave, tower > 0 ? 0.03 * Math.expm1(1.7 * omen.y) : 0)
            : tower > 0 && omen.y < 5
              ? 0.03 * Math.expm1(1.7 * omen.y)
              : 0;
      stroke[i] = own;
      slotOf[i] = slot;
      u.state.value[slot].set(
        sand,
        // The one below shuts its eye for the night, and opens it on the stroke.
        j === here + 1 ? mix(Math.max(awake, tower) * wink * (1 - smooth(0.15, 0.7, night)), 1, lit) : Math.max(awake, tower) * wink,
        own,
        (move[i] = mix(small ** (kind === RAY ? 1.5 : 0.8) * (0.86 + 0.24 * u.mass.value[0]), 1, 0.6 * tower)),
      );
      const above = i ? at[i - 1] : null;
      if (i === 2) u.leaper.value = night > 0 ? slot : -1;
      if (above)
{
        // Its shadow falls away from the sun.
        const { x, y, z } = u.sunDir.value,
          drop = (0.75 * clear[kindOf(j - 1)] * scaleOf(j - 1)) / size[kindOf(j - 1)] / y;
        u.cast_.value[slot].set(
          (above.x - p.x - x * drop) / big,
          0,
          (above.z - p.z - z * drop) / big,
          scaleOf(j - 1) / big,
        );
      }
      else u.cast_.value[slot].set(0, 0, 0, 0);
      if (j === here || j === here + 1) {
        u.grown.value[j - here] = slot;
        u.shoals.value[j - here].set(
          p.x - focus.x,
          p.y - focus.y,
          p.z - focus.z,
          Math.exp((j - zoom) * step),
        );
      }
    }
    u.swimmer.value.set(at[2].x - focus.x, at[2].y - focus.y, at[2].z - focus.z, f);
    const beat = play.prior > play.beat ? play.beat : mix(play.prior, play.beat, fraction);
    u.swell.value.set(zoom, Math.max(0.16 * tower, 0.86 * night), tower, beat);
    u.reachOfView.value = mix(mix(25 + 22 * share, 31, Math.sin(Math.PI * f)), 74, tower);

    const slow = still ? 0.4 : 1;
    const az = mix(
      0.5 + slow * (0.3 * Math.sin(0.19 * w.time + group.phase) + 0.12 * pose[4]),
      0.32 + 0.16 * Math.sin(0.2 * time),
      tower,
    );
    const el = mix(
      0.36 + slow * (0.07 * Math.sin(0.16 * w.time) + 0.05 * pose[5]) - 0.12 * Math.sin(Math.PI * f) - 0.2 * share + 0.2 * wide,
      0.1,
      tower,
    );
    const far = mix(mix(10.6 + 0.5 * pose[6], clamp(6 + 1.05 * apart, 12.5, 17.5), share / 0.56), 22, tower);
    dir.set(hand * Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const back = (far + 6 * wide) * (1 - 0.27 * smooth(0, 1, play.close) * (1 - tower));
    w.view([back * dir.x, back * dir.y, back * dir.z], [0, 0, 0], 41, 1.45);
    // From the bottom up: what rides on an animal comes forward with it.
    // The two largest ride on nothing that can be seen.
    near[levels - 1] = near[levels - 2] = 1;
    for (let i = levels - 3; i >= 0; i--) {
      const below = at[i + 1],
        j = first + i,
        big = scaleOf(j + 1),
        rel = scaleOf(j) / big;
      let s = 1;
      if (i > 0 && scaleOf(j) > 0.3 && scaleOf(j) < 200) {
        eye.copy(w.camera.position).add(focus).sub(below).divideScalar(big);
        s = before(
          kindOf(j),
          stroke[i],
          move[i],
          rel,
          (at[i].x - below.x) / big,
          (at[i].y - below.y) / big,
          (at[i].z - below.z) / big,
          kindOf(j + 1),
          stroke[i + 1],
          move[i + 1],
          eye,
        );
      }
      near[i] = Math.max(0.45, s * near[i + 1]);
    }
    for (let i = 0; i < levels; i++) u.ahead.value[slotOf[i]] = near[i];
    // The schools go with their animals, and skim the back under those.
    for (let who = 0; who < 2; who++) {
      const i = 2 + who,
        below = at[i + 1],
        big = scaleOf(first + i + 1);
      const under = backOf(
        kindOf(first + i + 1),
        (at[i].x - below.x) / big,
        (at[i].z - below.z) / big,
        stroke[i + 1],
        move[i + 1],
      );
      u.fore_.value.setComponent(who, near[i]);
      u.fore_.value.setComponent(2 + who, under > -1 ? below.y - focus.y + under * big : -1e5);
    }
  });
  // It wraps the dispose above.
  grower(w, models.nets['growth-manta']);
  w.hero = () => {
    const { x, y, z } = u.swimmer.value;
    return { at: [x, y, z], radius: 2.2, turn: 0 };
  };
  return w;
});
// Before a great moment night falls on the sea and the fish close into a ring of
// lamps round the swimmer. On the stroke light runs out from under it over the
// ground, and shows that all of it is one living thing.
const lamps = [new T.Vector3(0.1, 0.85, 1), new T.Vector3(1, 0.62, 0.08), new T.Vector3(0.85, 0.25, 1)];
class Hush {
  constructor() {
    this.night = this.weight = this.power = this.spin = this.lit = this.wide = 0;
    this.age = 9;
    this.struck = 0;
    this.seen = false;
    this.calm = false;
    // Colour, returning and grand: of the moment that comes, and of the one paid.
    this.next = { colour: 0, twice: false, grand: false };
    this.paid = { colour: 0, twice: false, grand: false };
  }
  get busy() {
    return this.night > 0.02 || this.age < 4.5;
  }
  step(dt, f, tower) {
    this.age += dt;
    this.calm = f.calm;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (this.night > 0.2) {
        this.age = 0;
        this.power = Math.min(1, 1.2 * this.night);
        Object.assign(this.paid, this.next);
      }
      this.seen = false;
    }
    let want = 0;
    if (f.until < 5) {
      // Seen too late, only dusk.
      if (!this.seen) this.weight = smooth(0.8, 2.4, f.until);
      this.seen = true;
      this.next.colour = f.pick('manta', 3);
      this.next.twice = f.times > 0;
      this.next.grand = f.grand;
      want = this.weight * smooth(5, 1.8, f.until);
    } else this.seen = false;
    // A silence is dark too. The night stays while the light runs.
    want = tower
      ? 0
      : Math.max(want, 0.75 * f.pause[0], 0.75 * f.pause[1], this.power * (1 - smooth(2.2, 4.2, this.age)));
    this.night += clamp(want - this.night, -0.8 * dt, 1.1 * dt);
    this.spin += 1.7 * dt * this.night * (1 - f.pause[1]);
    this.lit = this.age < 6 ? this.power * smooth(0, 1.4, this.age) * (1 - smooth(2.4, 4.8, this.age)) : 0;
  }
  read(light, lamp, fish) {
    const { night, lit, age, power } = this;
    const shown = lit > 0 ? this.paid : this.next;
    const run = this.calm ? 25 : 38;
    // A returning passage and the greatest moment send a second wave after it.
    const second = (shown.twice || shown.grand) && age > 1 && age < 6 ? -14 + 34 * (age - 1) : -100;
    light.set(3 + run * Math.min(age, 9), (this.calm ? 0.5 : 1) * lit, second, 0.86 * night);
    lamp.lerp(lamps[shown.colour] ?? lamps[0], 0.08);
    const burst = power * smooth(0, 0.7, age) * (1 - smooth(1.4, 4.2, age));
    fish.set(night, burst * (this.calm ? 0.3 : 1), this.spin, 0);
    // How far the view rises and draws back: further for the greatest.
    this.wide = night * (shown.grand ? 1.8 : 0.7) * (this.calm ? 0.3 : 1);
  }
}
const focusStep = new T.Vector4();
// Only the depth changes: nearer along the line of sight, the same in the picture.
const nearerGLSL = /* glsl */ `
void nearer(vec3 p,float s){
  if(s>=1.)return;
  vec4 q=projectionMatrix*viewMatrix*vec4(cameraPosition+(p-cameraPosition)*s,1.);
  gl_Position.z=q.z/q.w*gl_Position.w;
}
`;
const skinVaryings = /* glsl */ `
  varying vec3 nrm;
  varying vec3 hide;
  varying vec4 how;
  varying float big;
  flat varying int species;
  flat varying int slot;
  flat varying int limb;
`;

function animals(w, turtle) {
  // The normal of a curved surface from two neighbors on it.
  const skinned = (body, slot, limb = '-1') => /* glsl */ `
    slot=${slot};
    limb=${limb};
    species=slot/2;
    how=state[slot];
    vec4 seat=place[slot];
    big=seat.w;
    if(big<.02||big>1400.)p=vec3(0.,0.,1e5);
    else{
      vec2 g=vec2(st.x,clamp(st.y,.002,.998));
      vec3 q,other;
      p=${body}(${limb === '-1' ? '' : 'limb,'}g,how,q);
      vec2 e=vec2(.0015,g.y>.97?-.0015:.0015);
      vec3 a=${body}(${limb === '-1' ? '' : 'limb,'}g+vec2(e.x,0.),how,other)-p;
      vec3 b=${body}(${limb === '-1' ? '' : 'limb,'}g+vec2(0.,e.y),how,other)-p;
      nrm=cross(a,b)*sign(e.y)*1e6;
      hide=q;
      p=seat.xyz+p*big;
    }
  `;
  const code = skinVaryings + bodiesGLSL + 'uniform float ahead[6];' + nearerGLSL;
  const hides = (fragment) => ({ code, fragmentCode: hideCode, fragment, order: 0, after: 'nearer(p,ahead[slot]);' });
  sheet(w, 2, 48, 200, skinned('rayBody', `${2 * RAY}+idx%2`), hides(rayHide));
  sheet(w, 8, 20, 40, skinned('rayLimb', `${2 * RAY}+idx%2`, 'idx/2'), hides(rayHide));
  sheet(w, 2, 128, 200, skinned('whaleBody', `${2 * WHALE}+idx%2`), hides(whaleHide));
  sheet(w, 8, 24, 90, skinned('whaleLimb', `${2 * WHALE}+idx%2`, 'idx/2'), hides(whaleHide));
  sheet(w, 2, 160, 80, skinned('turtleBody', `${2 * TURTLE}+idx%2`), hides(turtleHide));
  sheet(w, 2, 16, 12, skinned('turtleTail', `${2 * TURTLE}+idx%2`).replace('limb=-1', 'limb=5'), hides(turtleHide));
  turtle.forEach((solid, i) =>
    batch(
      w,
      solid,
      i ? 4 : 2,
      /* glsl */ `
    slot=${2 * TURTLE}+idx%2;
    limb=${i ? 2 * i - 1 : 0}+idx/2;
    species=${TURTLE};
    how=state[slot];
    vec4 seat=place[slot];
    big=seat.w;
    float side=idx/2==1?-1.:1.;
    hide=position*vec3(side,1.,1.);
    if(big<.02||big>1400.)p=vec3(0.,0.,1e5);
    else{
      vec3 a=normalize(cross(normal,abs(normal.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.))),b=cross(normal,a);
      p=turtleBend(limb,position,how);
      vec3 da=turtleBend(limb,position+.004*a,how)-p,db=turtleBend(limb,position+.004*b,how)-p;
      nrm=cross(da,db)*1e5*vec3(side,1.,1.);
      p=seat.xyz+p*vec3(side,1.,1.)*big;
    }
  `,
      { ...hides(turtleHide), code: code + turtleGLSL },
    ),
  );
}

// What grows on the ground: sponges, brain corals and barnacles. When the sand
// slides away they hold on to the hide.
function garden(w) {
  sheet(
    w,
    520,
    26,
    10,
    /* glsl */ `
    slot=grown[idx%2];
    vec4 seat=place[slot];
    int kind=slot/2,n=idx/2;
    float a0=fract(float(n)*.75488+.03*A.x),b0=fract(float(n)*.56984+.03*C.y);
    // They stand in clumps.
    float clump=floor(b0*17.);
    vec2 g=vec2(fract(clump*.618+.1*a0*a0),fract(clump*.414+.06*fract(b0*17.)));
    vec2 uv=kind==${RAY}?vec2(mix(.06,.42,g.x),mix(.27,.73,g.y)):kind==${WHALE}?vec2(mix(.03,.47,g.x),mix(.2,.64,g.y))
      :vec2(g.x,mix(.07,.43,g.y));
    vec3 q,other;
    vec3 base=kind==${RAY}?rayBody(uv,state[slot],q):kind==${WHALE}?whaleBody(uv,state[slot],q):turtleBody(uv,state[slot],q);
    vec2 e=vec2(.003,0.);
    vec3 dx=(kind==${RAY}?rayBody(uv+e,state[slot],other):kind==${WHALE}?whaleBody(uv+e,state[slot],other):turtleBody(uv+e,state[slot],other))-base;
    vec3 dy=(kind==${RAY}?rayBody(uv+e.yx,state[slot],other):kind==${WHALE}?whaleBody(uv+e.yx,state[slot],other):turtleBody(uv+e.yx,state[slot],other))-base;
    vec3 up=normalize(cross(dx,dy));
    if(up.y<0.)up=-up;
    up=normalize(up+.35*vec3(B.x,1.,B.y));
    vec3 side=normalize(cross(up,vec3(.3,.1,1.))),fore=cross(side,up);
    float w0=tau*st.x,k=st.y,sort=fract(float(n)*.3819),luck=fract(float(n)*.2361);
    float r,h;
    if(sort<.4){
      // A tube: out, over the lip and down inside.
      h=k<.7?k/.7:1.-(k-.7)*1.6;
      r=(.2+.11*h*h)*(k<.7?1.:.74)*(1.+.05*sin(6.*w0));
      h*=1.1+1.5*luck;
    }else if(sort<.72){
      h=cos(.5*pi*k)*.55;
      r=.62*sin(.5*pi*k)*(1.+.05*sin(5.*w0+luck*9.));
    }else{
      h=k<.62?.42*k/.62:.42-(k-.62)*.8;
      r=(k<.62?mix(.5,.24,k/.62):.24*(1.-.7*(k-.62)/.38))*(1.+.09*cos(9.*w0));
    }
    float grown_=(.006+.007*luck)*.8*(kind==${TURTLE}?1.15:1.);
    vec3 off=vec3(abs(q.x),q.yz)-vec3(.2,.05,kind==${RAY}?.44:.585);
    grown_*=smoothstep(.045,.085,length(off));
    // Nothing may stand between us and the swimmer.
    vec3 stem=seat.xyz+seat.w*base,sight=cameraPosition-swimmer.xyz;
    float along=sat(dot(stem-swimmer.xyz,sight)/dot(sight,sight));
    if(seat.w>25.)grown_*=smoothstep(1.8,3.6,distance(stem,swimmer.xyz+along*sight));
    float sway=.12*h*sin(1.1*clock+3.*luck+8.*q.z);
    vec3 way=side*cos(w0)+fore*sin(w0);
    p=base+grown_*(way*r+up*(h-.05)+side*sway);
    p=seat.xyz+seat.w*p;
    nrm=normalize(way*(sort<.72&&sort>=.4?sin(.5*pi*k)+.1:1.)+up*(sort<.4?.1:cos(.5*pi*k)))*(k>.72&&sort<.4?-1.:1.);
    if(seat.w<3.||seat.w>400.)p=vec3(0.,0.,1e5);
    big=seat.w;
    vec3 hueA=mix(vec3(.9,.16,.1),vec3(.95,.42,.08),step(.5,fract(clump*.27)));
    vec3 hueB=mix(vec3(.3,.12,.34),vec3(.82,.3,.34),step(.5,fract(clump*.31)));
    paint=mix(hueA,hueB,step(.5,fract(clump*.73)));
    paint=sort>=.72?vec3(.66,.6,.5):paint*(.55+.5*luck);
    paint*=k>.72&&sort!=.5&&(sort<.4||sort>=.72)?.22:1.;
    hide=vec3(st,sort);
    alpha=.6*lightBand(n)+.4*glintHit.y;
  `,
    {
      code: `uniform int grown[2];\nuniform vec4 swimmer;\nuniform float ahead[6];\n${skinVaryings}\n${bodiesGLSL}${nearerGLSL}`,
      after: 'nearer(p,ahead[slot]);',
      fragmentCode: hideCode,
      fragment: /* glsl */ `
      vec3 n=normalize(nrm);
      float maze=sin(38.*hide.x+3.*sin(19.*hide.y+4.*hide.x))*sin(26.*hide.y+2.*sin(31.*hide.x));
      float tube=step(hide.z,.4);
      // Ribs with pores between them, a dark foot, and a pale lip.
      vec2 pore=vec2(hide.x*40.,hide.y*26.);
      pore.x+=.5*mod(floor(pore.y),2.);
      vec2 den=fract(sin(floor(pore)*mat2(12.7,31.1,26.9,18.3))*43.7);
      float hole=smoothstep(.1,.34,length(fract(pore)-.32-.36*den)+.25*den.x*den.y);
      float ribs=.62+.2*sin(60.*hide.x+2.*sin(9.*hide.y))+.26*hole;
      vec3 skin=paint*mix(.8+.28*maze,ribs*mix(.45,1.1,smoothstep(0.,.5,hide.y)),tube);
      skin=mix(skin,paint*.6+vec3(.34,.3,.26),tube*bell((hide.y-.7)*13.));
      gl_FragColor=vec4(inWater(skin,n,.25,paint*alpha*.35*smoothstep(.2,.7,hide.y)),1.);
    `,
    },
  );
}

function company(w) {
  backdrop(
    w,
    /* glsl */ `
    ${seaGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=sea(ray);
      // Light comes down in shafts that lean away from the sun.
      float up=smoothstep(-.35,.5,ray.y);
      vec2 a=ray.xz-sunDir.xz*(ray.y+.4);
      float turnTo=atan(a.x,a.y);
      float s=noise(vec2(turnTo*9.,.31*clock))*noise(vec2(turnTo*23.+4.,.47*clock+9.));
      c+=mix(dye[2],vec3(.6,.95,1.),.55)*s*up*(.4+.35*mass.x)*(1.-.75*swell.y);
      float roof=smoothstep(.12,.7,ray.y);
      vec2 q=ray.xz/max(.1,ray.y);
      c+=dye[2]*roof*.5*caustic(mod(q*2.,6.2831853)-250.,clock)*(1.-.8*swell.y);
      return c;
    }`,
  );
  // Little fish around whoever is in the middle of the picture. They give
  // the measure of the next one.
  sheet(
    w,
    420,
    10,
    6,
    /* glsl */ `
    vec4 a=A,b=B,c=C,d=D;
    int who=idx%2;
    vec4 seat=shoals[who];
    float n=float(idx/2);
    float flock=floor(3.*fract(n*.61803));
    float dirn=flock==1.?-1.:1.;
    float t=.16*swift*(1.+.2*flock)+2.1*flock+.9*fract(n*.7548)+.1*a.x+fish_.z;
    float r=4.1+1.3*flock+.7*b.x+.5*punch.z*sin(n);
    // Before a great moment they close into one even ring, and then fly apart.
    float tight=who==1?0.:fish_.x;
    t=mix(t,floor(t/tau)*tau+tau*fract(n*.0047619)+fish_.z,tight*tight);
    r=mix(r,3.9+.2*b.x+.15*d.x,tight)*(1.+1.2*fish_.y);
    vec3 way=vec3(cos(dirn*t),0.,sin(dirn*t));
    vec3 at0=way*r*vec3(.8,1.,1.15);
    at0.y=mix(.9*sin(1.7*t+flock)+.9*flock-1.+.6*c.y+.3*d.y,.2*(flock-1.)+.1*c.y-.3,tight)+3.*fish_.y*(c.y+.4);
    vec3 fore=normalize(vec3(-sin(dirn*t)*dirn,.22*cos(1.7*t+flock),cos(dirn*t)*dirn));
    vec3 side=normalize(cross(vec3(0.,1.,0.),fore)),top=cross(fore,side);
    float k=st.x,w0=st.y*tau;
    float body=k<.8?pow(sin(pi*pow(k/.8,.7)),.8)*.17+.02:.02+.8*(k-.8);
    float thin=k<.8?.45:.05;
    float wag=.12*sin(9.*swift+n-5.*k)*k*k;
    vec3 q=fore*(.5-k)+side*(body*thin*cos(w0)+wag)+top*body*sin(w0);
    float len=.16*(.8+.4*fract(n*.33))*(1.-.45*swell.z)*(1.+.9*fish_.x+.4*fish_.y);
    len*=smoothstep(3.,6.5,distance(seat.xyz+seat.w*at0,cameraPosition));
    p=seat.xyz+seat.w*(at0+q*len);
    if(seat.w<.03||seat.w>12.)p=vec3(0.,0.,1e5);
    paint=mix(mix(dye[2],vec3(1.),.4),vec3(1.,.55,.14),step(1.5,flock)*.85)*(.35+.65*(.5+.5*sin(w0)));
    paint*=.55+.45*step(.12,abs(fract(k*3.)-.5))+.6*lightBand(idx/2)*bell(6.*(k-.4));
    // At night they are lamps.
    paint=mix(paint,lamp_*(1.6+.6*step(1.5,flock)),sat(1.4*fish_.x));
    alpha=fish_.x;
  `,
    {
      code: 'uniform vec4 shoals[2],swell,fish_,fore_,scarSea;uniform vec3 lamp_;' + nearerGLSL,
      // A fish lower than the back would be lost in it: it is drawn over it.
      after: `{
        // They part round writing in the hide below.
        if(scarSea.w>0.){
          vec4 c_=projectionMatrix*viewMatrix*vec4(seat.xyz+seat.w*at0,1.);
          vec2 d_=c_.xy/c_.w-scarSea.xy;
          float high_=scarSea.w+.05,near_=smoothstep(1.5,1.,abs(d_.x)/scarSea.z);
          float aside_=(d_.y<0.?-1.:1.)*sqrt(d_.y*d_.y+high_*high_)-d_.y;
          if(c_.w>0.)p+=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*aside_*near_*c_.w/projectionMatrix[1][1];
        }
        int w_=idx%2;
        float s=fore_[w_],low=fore_[2+w_];
        if(p.y<low&&cameraPosition.y>low)s=min(s,.98*(cameraPosition.y-low)/(cameraPosition.y-p.y));
        nearer(p,s);
      }`,
      fragmentCode: seaGLSL,
      fragment: `
      vec3 v=at-cameraPosition;float far=length(v);
      gl_FragColor=vec4(mix(sea(v/far),paint*(1.-.7*swell.y*(1.-sat(1.4*alpha))),exp(-pow(far/reachOfView,1.7))),1.);`,
    },
  );
  // Specks in the water stream together as the view draws back.
  scatter(
    w,
    2600,
    /* glsl */ `
    float h=fract(id*.61803+.03*A.x);
    float k=fract(h*7.13-swell.x*.75-.006*swift);
    float r=2.2*exp(2.6*k);
    float z=1.-2.*fract(id*.7548),t=id*2.39996+.05*swift;
    p=r*vec3(sqrt(1.-z*z)*cos(t),z,sqrt(1.-z*z)*sin(t))+.3*vec3(B.x,C.y,D.z);
    size=.012+.022*pow(fract(id*.387),5.);
    size*=1.+.05*r;
    paint=mix(dye[1],dye[2],.7);
    alpha=falloff(k)*(.2+.35*lightBand(idx)+.8*swell.y)*smoothstep(1.,4.,distance(p,cameraPosition));
  `,
    { points: true, code: 'uniform vec4 swell;' },
  );
}
