import * as T from 'three';
import { studio, backdrop, scatter, batch } from './stage.js';
import { modes } from './encounters.js';
import { wingbeats } from './fliers.js';
import { Travel } from './locomotion.js';
import { omens } from './dream.js';
import { mirror } from './mirror.js';
import { uniform } from '../world.js';
import { gradual } from '../gradual.js';
import { clamp, mix, shuffled, smooth } from '../random.js';
import {
  GRAINS,
  ROW,
  Sand,
  bridgeX,
  creatures,
  fHole,
  kinds,
  nutX,
  outline,
  stringAt,
} from './cymatics-figures.js';
import { strewn } from './cymatics-words.js';

// Ernst Chladni strewed sand on a plate and made it sound: the sand leaves the
// places that shake and draws the ones that do not. Violin makers do the same
// with the back of a violin. So this plate is one. It lies on the black stage of
// an empty hall with one lamp low at the side. The lines bend until they are an
// animal, and at the peak the sand builds what the plate lacks: a neck, strings,
// a scroll. Then a bow comes and the violin rises to be played.
const table = -0.42;
const key = new T.Vector3(-0.8, 0.4, 0.22).normalize();

export const cymatics = gradual(function* (models, seed) {
  const w = studio(models, seed, 'cymatics', { bloom: 0.13, exposure: 1.0 });
  const u = w.uniforms;
  w.palette(
    [0x123a6b, 0x4aa0c6, 0xffb95e],
    [0x4a1a5c, 0xc05f8c, 0xffc163],
    [0x0f4a44, 0x4aa88c, 0xffc66a],
    [0x2c2470, 0x7f78c8, 0xffbc66],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const writing = () => !!(w.inscription?.due || w.inscription?.live);
  // The solo takes the whole stage, so it does not begin while sand is writing.
  const omen = omens(w, {
    rest: 46,
    first: 14,
    rise: 2,
    hold: 17,
    fall: 3,
    ready: () => !writing(),
  });
  const sand = new Sand();
  yield* sand.build(w.rng);

  const textures = [];
  const load = function* ({ name, at, lie, steps = [] }) {
    const pair = [];
    for (const data of [at, lie]) {
      // Half the memory, and still finer than a grain.
      const half = new Uint16Array(data.length);
      for (let i = 0; i < half.length; i++) {
        half[i] = T.DataUtils.toHalfFloat(data[i]);
        if (i % 131072 === 131071) yield;
      }
      const t = new T.DataTexture(half, ROW, GRAINS / ROW, T.RGBAFormat, T.HalfFloatType);
      t.needsUpdate = true;
      textures.push(t);
      pair.push(t);
      yield;
    }
    const before = [];
    for (const step of steps) before.push(yield* load(step));
    return { kind: kinds[name], at: pair[0], lie: pair[1], steps: before };
  };
  // Which notes the plate knows is up to the generators.
  const plan = modes(w.design),
    notes = [];
  for (let i = 0; i < 5; i++) {
    const v = w.sample(1),
      q = w.sample(0);
    const m = 2 + ((i * 2 + plan.petals) % 5),
      n = 2 + ((i + plan.petals) % 3);
    const field = yield* sand.notes([
      m,
      n,
      m + 1 + ((i + 1) % 3),
      Math.max(0, n - 2 + (i % 2)),
      0.75 + 0.25 * v[0],
      0.45 * q[1] + 0.2 * v[2],
    ]);
    yield;
    notes.push([field, yield* load(yield* sand.deal(null, field))]);
  }
  const zoo = [];
  for (const [i, name] of shuffled(creatures, w.rng).entries())
    zoo.push(yield* load(yield* sand.deal(name, notes[i][0])));
  const violin = yield* load(yield* sand.violin());

  const show = new Show({
    notes: notes.map((n) => n[1]),
    zoo,
    violin,
    omen,
    air: w.air,
    still,
    wings: wingbeats(w),
    gaits: w.gaits,
    seed,
  });
  const plate = plateMap();
  yield;
  const four = () => uniform(new T.Vector4());
  Object.assign(u, {
    fromAt: uniform(null),
    fromLie: uniform(null),
    toAt: uniform(null),
    toLie: uniform(null),
    fromKind: uniform(0),
    toKind: uniform(0),
    fromPose: four(),
    fromAct: four(),
    toPose: four(),
    toAct: four(),
    fromFly: uniform(new T.Vector2()),
    toFly: uniform(new T.Vector2()),
    go: four(),
    bow: four(),
    ring: four(),
    hold: uniform(new T.Matrix4()),
    unhold: uniform(new T.Matrix4()),
    aloft: uniform(0),
    keyWay: uniform(key),
    keyEye: uniform(new T.Vector3()),
    plateMap: uniform(plate),
  });
  w.dispose = () => [...textures, plate].forEach((t) => t.dispose());

  const floor = ground(w);
  wood(w);
  bow(w);
  yield;
  grains(w);
  strewn(w, show, table);
  show.writing = writing;
  mirror(w, [floor], table);

  let last = 0;
  w.updates.push((t) => {
    const { punch, mass } = w.movement.response;
    show.step(clamp(t - last, 0, 0.05), punch, mass);
    last = t;
    const { from, to } = show;
    u.fromAt.value = from.sand.at;
    u.fromLie.value = from.sand.lie;
    u.toAt.value = to.sand.at;
    u.toLie.value = to.sand.lie;
    u.fromKind.value = from.sand.kind;
    u.toKind.value = to.sand.kind;
    u.fromPose.value.fromArray(from.pose);
    u.fromAct.value.fromArray(from.act);
    u.toPose.value.fromArray(to.pose);
    u.toAct.value.fromArray(to.act);
    u.fromFly.value.fromArray(from.fly);
    u.toFly.value.fromArray(to.fly);
    u.go.value.set(show.go, show.high, show.shake, show.time);
    u.bow.value.set(show.stroke, show.lean, show.bowed, show.played);
    u.ring.value.set(plan.harmonic, plan.overtone, show.ring, show.played);
    lift(u, show, w.time);
    look(t);
    u.keyEye.value.copy(key).transformDirection(w.camera.matrixWorldInverse);
  });
  function look(t) {
    const v = w.movement.pose,
      k = still ? 0.3 : 1,
      o = smooth(0, 1, show.wide),
      stands = smooth(0, 1, show.stands),
      close = smooth(0, 1, show.close) * (1 - o),
      c = smooth(0, 1, show.near) * (1 - stands);
    const sway = k * (0.1 * Math.sin(0.13 * t + 1) + 0.06 * v[5]);
    const drift = k * (0.26 * Math.sin(0.09 * t * plan.rotation + 2 * w.design[8]) + 0.1 * v[4]);
    // turn, tilt, distance, what it looks at, lens
    let s = [drift, 0.92 + sway - 0.12 * c, 4.15 + 0.2 * v[6], 0, 0.05 + 0.22 * c, 0.05, 40];
    // A tree is looked at from where one stands, not from above.
    s = blend(s, [drift, 0.3 + 0.5 * sway, 5, 0, 0.95, 0, 40], stands);
    // Down among the ridges, with the lamp behind them.
    const pass = k * 0.5 * Math.sin(0.21 * t + 3 * w.design[6]);
    s = blend(s, [0.75 + 0.5 * drift, 0.4 + 0.3 * sway, 2.15, -0.3 + pass, 0.02, 0.05, 38], close);
    if (o > 0) {
      const T_ = show.since;
      const along = smooth(2.6, 6.4, T_);
      let solo = [0.1 + 0.5 * drift, 0.8, 6.1, 1.05, 0.05, 0.1, 40];
      const walk = [mix(1.2, 0.5, along), mix(0.2, 0.3, along), 2.7, mix(3.0, 0.7, along), 0.12, 0, 42];
      solo = blend(solo, walk, smooth(1.9, 3.6, T_));
      solo = blend(solo, [-0.62 + 0.4 * drift, 0.42, 2.7, 0.05, 0.22, 0, 38], smooth(6, 7.8, T_));
      solo = blend(solo, [0.35 * drift, 0.1, 6.9, 0.7, 1.12, 0, 41], smooth(9.6, 11.8, T_));
      solo = blend(solo, [0.1 + 0.5 * drift, 0.75, 5.6, 0.8, 0.05, 0.1, 40], smooth(17.6, 19.6, T_));
      s = blend(s, solo, o);
    }
    const [turn, tilt, far, x, y, z, fov] = s;
    const r = Math.cos(tilt) * far;
    w.view(
      [x + r * Math.sin(turn), y + far * Math.sin(tilt), z + r * Math.cos(turn)],
      [x, y, z],
      fov + 1.5 * v[6],
      1.5,
    );
  }
  w.hero = () => ({
    at: [show.to.pose[0], 0.1 + show.to.pose[3], show.to.pose[1]],
    radius: 0.95,
    normal: [0, 1, 0],
    turn: show.to.pose[2],
  });
  return w;
});

const blend = (a, b, k) => a.map((x, i) => mix(x, b[i], k));

// Nobody holds it, but it is held the way a player would: up, the scroll high,
// leaning into every long note.
const middle = new T.Vector3(0.9, 0, 0),
  parts = [0, 1, 2].map(() => new T.Matrix4());
function lift(u, show, t) {
  const up = smooth(0, 1, show.aloft);
  const [move, roll, face] = parts;
  const sway = up * (0.1 * Math.sin(1.55 * show.time) + 0.05 * Math.sin(0.6 * t));
  move.makeTranslation(middle.x - 0.25 * up, 1.35 * up + 0.05 * sway, 0.15 * up);
  roll.makeRotationZ(0.42 * up + sway);
  face.makeRotationX(1.12 * up + 0.4 * sway);
  u.hold.value.copy(move).multiply(roll).multiply(face);
  u.hold.value.multiply(move.makeTranslation(-middle.x, 0, 0));
  u.unhold.value.copy(u.hold.value).invert();
  u.aloft.value = up;
}

// What is on the plate and for how long. Beats change it.
export class Show {
  constructor({ notes, zoo, violin, omen, air, still, wings, gaits, seed = 0 }) {
    Object.assign(this, { notes, zoo, violin, omen, air, still, wings, gaits, seed, writing: () => false });
    const seat = (s) => ({ sand: s, pose: [0, 0, 0, 0], act: [0, 0, 0, 1], fly: [0, 0], age: 0, beat: 0 });
    this.seat = seat;
    this.from = seat(notes[0]);
    this.to = seat(notes[1]);
    this.go = 1;
    this.high = 0.3;
    this.pace = 1.8;
    this.time = this.shake = this.ring = this.near = this.wide = this.stands = 0;
    this.stroke = this.lean = this.bowed = this.played = 0;
    this.close = this.closely = this.aloft = this.raised = 0;
    this.since = 0;
    this.beats = this.met = 0;
    this.nearly = this.widely = this.bowing = 0;
    this.note = 1;
    this.next = 0;
    this.script = this.acts();
  }
  // Throw all of it into the air. It comes down as something else.
  throw(s, high, seconds) {
    this.from = this.to;
    this.to = this.seat(s);
    this.go = 0;
    this.high = high;
    this.pace = 1 / seconds;
    this.ring = 1;
  }
  *wait(least, most = least) {
    for (let t = 0; t < most; t += this.dt) {
      yield;
      if (t > least && this.beat) return;
    }
  }
  *figures(n) {
    for (let i = 0; i < n; i++) {
      this.note = (this.note + 1) % this.notes.length;
      this.throw(this.notes[this.note], 0.34, 0.62);
      yield* this.wait(1.5, 2.3);
    }
  }
  *acts() {
    yield* this.wait(1.2, 2);
    for (;;) {
      yield* this.figures(2);
      // While sand is writing beside the plate there is no beast and no coming
      // closer: one would cover the words, the other the room for them.
      if (this.writing()) continue;
      // The lines bend towards it, once with each beat, before it stirs.
      const beast = this.zoo[this.next++ % this.zoo.length];
      this.nearly = 1;
      for (const step of beast.steps) {
        this.throw(step, 0.05, 0.85);
        yield* this.wait(0.9, 1.3);
      }
      this.throw(beast, 0.05, 0.9);
      // It makes room early if there is something to write.
      for (let t = 0; t < 9.2 && !this.writing(); t += this.dt) yield;
      this.nearly = 0;
      this.closely = this.writing() ? 0 : 1;
      yield* this.figures(this.closely ? 4 : 1);
      this.closely = 0;
    }
  }
  *solo() {
    this.nearly = this.closely = 0;
    this.widely = 1;
    this.throw(this.violin, 0.3, 3.3);
    yield* this.wait(2.7);
    this.bowing = 1;
    const until = function* (omen, t) {
      while (omen.value.y >= 0 && omen.value.y < t) yield;
    };
    yield* until(this.omen, 9.4);
    this.raised = 1;
    yield* until(this.omen, 17.4);
    this.raised = this.bowing = 0;
    yield* this.wait(2.2);
    yield* this.figures(1);
    this.widely = 0;
    yield* this.acts();
  }
  step(dt, punch, mass) {
    this.dt = dt;
    this.time += dt;
    this.beat = this.air.beats !== this.beats;
    this.beats = this.air.beats;
    if (this.beat) this.shake = 0.5 + 0.5 * punch[0];
    this.shake *= Math.exp(-5.5 * dt);
    this.ring *= Math.exp(-2.4 * dt);
    if (this.omen.value.y >= 0 && this.omen.value.z > this.met && this.go >= 1) {
      this.met = this.omen.value.z;
      this.script = this.solo();
    }
    this.script.next();
    this.go = Math.min(1, this.go + dt * this.pace);
    const ease = (now, goal, rate) => now + (goal - now) * -Math.expm1(-rate * dt);
    this.since = this.widely ? (this.omen.value.y < 0 ? this.since + dt : this.omen.value.y) : this.since;
    this.near = ease(this.near, this.nearly, 0.9);
    this.close = ease(this.close, this.closely, 1.1);
    this.aloft = clamp(this.aloft + (this.raised ? dt / 2.6 : -dt / 2));
    this.wide = ease(this.wide, this.widely, 1.5);
    this.stands = ease(this.stands, this.to.sand.kind === kinds.tree ? 1 : 0, 1.1);
    this.bowed = clamp(this.bowed + (this.bowing ? dt / 1.1 : -dt / 0.8));
    // Down bow and up bow, one for each long note.
    const sway = Math.sin(1.55 * this.time + 0.5 * Math.sin(0.8 * this.time));
    this.played = ease(this.played, this.bowed > 0.9 ? 0.35 + 0.65 * mass[1] : 0, 5);
    this.stroke = 1.15 * sway;
    this.lean = 0.26 * Math.sin(0.55 * this.time);
    for (const s of [this.from, this.to]) this.live(s, dt, punch);
  }
  live(s, dt, punch) {
    const { pose, act, sand } = s,
      calm = this.still ? 0.5 : 1;
    s.age += dt;
    if (this.beat) s.beat = 1;
    s.beat *= Math.exp(-4 * dt);
    const t = s.age,
      up = smooth(1.5, 4.2, t);
    if (sand.kind === kinds.butterfly) this.flutter(s, dt, up, calm);
    else if (sand.kind === kinds.turtle) this.row(s, dt, up, calm);
    else if (sand.kind === kinds.tree) {
      act[0] = 0.4 + 0.5 * punch[0] + 0.8 * s.beat;
      act[1] = t;
      act[2] = smooth(0.5, 3, t);
      act[3] = 1;
    } else {
      act[0] = t;
      act[3] = 1;
    }
  }
  // Round a ring, nose first: the heading is taken from the way it moved, and it
  // leans into its turn. Returns the lean.
  head(s, x, z, dt) {
    s.trail ??= new Travel({ size: 1, heading: 0 });
    const last = s.trail.heading;
    s.trail.move([x, 0, z], dt);
    s.pose[0] = x;
    s.pose[1] = z;
    s.pose[2] = -s.trail.heading;
    const turned = Math.atan2(Math.sin(s.trail.heading - last), Math.cos(s.trail.heading - last));
    s.lean = (s.lean ?? 0) + (clamp(dt > 0 ? (0.55 * turned) / dt : 0, -0.4, 0.4) - (s.lean ?? 0)) * clamp(3 * dt);
    return s.lean;
  }
  // act: angle of the wings, their bend, bank, size. The beat is one painted by
  // the network from a recorded butterfly: the stroke lifts the body, pitches
  // it and drives it on. It is slowed to a pace that suits something this big.
  flutter(s, dt, up, calm) {
    const { pose, act, fly } = s,
      go = smooth(1.3, 2.8, s.age);
    s.bird ??= this.wings?.flier({ kind: 'butterfly', seed: this.seed, wing: 0.9, most: 0.95, phase: 0.9 });
    let angle, bend, rise, surge, sweep, pitch;
    if (s.bird) {
      s.bird.tempo = calm * (0.95 + 0.7 * s.beat);
      s.bird.advance(dt * go);
      const now = s.bird.pose(),
        { phase } = now;
      // the tips and the hind wings follow a little behind
      s.bird.phase = phase - 0.09;
      const before = s.bird.pose().stroke;
      s.bird.phase = phase;
      angle = 0.78 * now.stroke;
      bend = 0.45 * (before - now.stroke);
      ({ rise, surge } = now);
      sweep = 0.3 * (now.sweep - 0.55);
      pitch = 0.8 * (now.pitch - s.bird.beat.pitch) + 0.1;
    } else {
      // on paper, where the networks are not at hand
      s.turned = (s.turned ?? 0) + dt * go * (3.6 + 5.5 * s.beat) * calm;
      angle = 0.42 + 0.62 * Math.sin(s.turned);
      bend = -0.18 * Math.cos(s.turned);
      rise = -0.1 * Math.sin(s.turned);
      surge = sweep = pitch = 0;
    }
    act[0] = mix(0.02, angle, go);
    act[1] = bend * go;
    fly[0] = sweep * go;
    fly[1] = pitch * go;
    s.way = (s.way ?? 0) + dt * 0.62 * up * calm;
    const a = s.way,
      nose = pose[2];
    act[2] = this.head(s, 0.62 * Math.sin(a), 0.3 * (Math.cos(a) - 1), dt);
    pose[0] += 0.25 * surge * go * Math.cos(nose);
    pose[1] += 0.25 * surge * go * Math.sin(nose);
    pose[3] = 0.06 + up * (0.5 + 1.5 * rise * go + 0.08 * Math.sin(0.7 * s.age));
    act[3] = 0.86 + 0.06 * up;
  }
  // act: elevation of the flippers, the stroke's turns, heading, size. The beat
  // is painted by the network fitted to recorded turtle hatchlings (slowed to
  // suit a large one): it sets when the flippers pull, how they come back and
  // how much each pull drives the turtle on. The body rides up on the pull.
  row(s, dt, up, calm) {
    const { pose, act, fly } = s;
    s.oar ??= this.gaits?.turtle({ seed: this.seed, beat: 0.38, surge: 0.6 });
    let lift, tip, nod, drive;
    if (s.oar) {
      s.oar.advance(dt * smooth(0.5, 1.2, s.age), (calm * (1 + 0.7 * s.beat) * s.oar.seconds) / 2.6);
      const { phase } = s.oar,
        now = s.oar.pose();
      // the tips and the head come after
      lift = now.elevation;
      tip = s.oar.pose(phase - 0.09).elevation;
      nod = s.oar.pose(phase - 0.17).elevation;
      drive = now.surge;
      s.turned = 2 * Math.PI * s.oar.turns;
    } else {
      // on paper, where the networks are not at hand
      s.turned = (s.turned ?? 0) + dt * (1.7 + 2.2 * s.beat) * calm;
      lift = tip = Math.cos(s.turned);
      nod = Math.cos(s.turned - 1);
      drive = 1;
    }
    const begun = smooth(0.7, 2, s.age);
    act[0] = 0.55 * lift * begun;
    fly[0] = 0.55 * tip * begun;
    act[1] = s.turned;
    s.way = (s.way ?? 0) + dt * 0.42 * up * calm * drive;
    const a = s.way;
    act[2] = this.head(s, 0.56 * Math.sin(a), 0.3 * (Math.cos(a) - 1), dt);
    pose[3] = 0.1 + up * (0.42 - 0.06 * lift);
    fly[1] = 0.08 * up * nod;
    act[3] = 0.84;
  }
}

// Red: the inlaid line along the edge. Green: the plate itself. Blue: its holes.
function plateMap() {
  const size = 2048,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, size, size);
  c.setTransform(size / 4.2, 0, 0, size / 4.2, size / 2, size / 2);
  c.beginPath();
  outline().forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
  c.closePath();
  c.fillStyle = '#0f0';
  c.fill();
  c.clip();
  for (const [wide, color] of [
    [0.142, '#ff0'],
    [0.116, '#7f0'],
    [0.1, '#ff0'],
    [0.075, '#0f0'],
  ]) {
    c.strokeStyle = color;
    c.lineWidth = wide;
    c.lineCap = 'round';
    c.stroke();
  }
  // The two holes in the shape of an f, in blue.
  c.strokeStyle = c.fillStyle = '#0ff';
  for (const side of [1, -1]) {
    const line = fHole(side);
    line.slice(1).forEach(([x, z], i) => {
      c.lineWidth = 0.026 + 0.028 * Math.sin((Math.PI * i) / (line.length - 2)) ** 2;
      c.beginPath();
      c.moveTo(...line[i]);
      c.lineTo(x, z);
      c.stroke();
    });
    for (const [[x, z], r] of [
      [line[0], 0.052],
      [line.at(-1), 0.042],
    ]) {
      c.beginPath();
      c.arc(x, z, r, 0, 7);
      c.fill();
    }
    c.lineWidth = 0.016;
    c.beginPath();
    c.moveTo(-0.13, side * 0.42);
    c.lineTo(-0.06, side * 0.51);
    c.stroke();
  }
  const t = new T.CanvasTexture(canvas);
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}

const varnish = /* glsl */ `
  uniform vec3 keyWay;
  uniform highp sampler2D plateMap;
  uniform vec4 ring,go,bow;
  uniform mat4 hold,unhold;
  uniform float aloft;
  vec3 room(vec3 r){
    // One tall lamp low at the side, the cold hall and nothing else.
    float lampAt=bell(3.4*length(r-keyWay));
    float strip=bell(6.*(r.z+.6))*smoothstep(-.1,.4,r.y)*smoothstep(1.,.5,r.y);
    return vec3(1.,.74,.44)*2.1*lampAt+mix(vec3(.25,.4,.7),dye[1],.5)*.3*strip+vec3(.012,.012,.018)+dye[0]*.07*sat(r.y);
  }
  // Where the light that arrives here has passed the plate, on its map.
  vec4 past(vec3 p){
    vec3 o=(unhold*vec4(p,1.)).xyz,d=mat3(unhold)*keyWay;
    float t=-o.y/(abs(d.y)<.02?.02:d.y);
    return vec4((o+d*t).xz/4.2+.5,t,0.);
  }
`;

function ground(w) {
  return backdrop(
    w,
    varnish +
      /* glsl */ `
    uniform sampler2D mirrorImage;
    uniform vec2 frame;
    // Tiers of a dark hall. Here and there the lamp of a box is lit.
    vec3 hall(vec3 ray){
      float a=atan(ray.x,-ray.z),e=asin(clamp(ray.y,-1.,1.));
      vec3 c=vec3(.0035,.0025,.0035)+dye[0]*.02*bell(2.*(e-.25));
      for(int i=0;i<3;i++){
        float k=float(i),line_=.075+.115*k+.012*k*k-.05*a*a;
        float rail=e-line_;
        c+=vec3(1.,.5,.2)*(.016*exp(-14.*abs(rail+.02))*step(rail,0.)+.03*bell(rail*420.));
        float x=a*(19.-2.*k)+3.*k,n=floor(x);
        vec2 q=vec2((fract(x)-.5)/(19.-2.*k),rail-.012);
        float on=hash21(vec2(n,k+salt));
        float r=length(q);
        c+=mix(vec3(1.,.5,.18),dye[1],.12)*(.03+.24*on*on)*(smoothstep(.0125,.009,r)+.2*exp(-70.*r)*(1.-smoothstep(.25,.5,abs(fract(x)-.5))))*(.75+.4*lightBand(int(on*11.9)));
      }
      return c;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 dark=hall(ray);
      // The beam of the lamp in the dust of the stage.
      vec2 way=xy-vec2(-2.3,.9);
      float across=way.y+.52*way.x;
      dark+=vec3(1.,.66,.34)*.075*bell(across*2.1/(.35+.35*length(way)))*exp(-.45*length(way))*smoothstep(-.2,.15,ray.y);
      if(ray.y>-.012)return dark;
      vec3 p=cameraPosition+ray*((${table.toFixed(2)}-cameraPosition.y)/ray.y);
      // Black lacquer over broad boards.
      vec4 own=fieldAt(neuralB,field3,8,p.xz*.7+salt);
      float board=p.z/1.15+.31,row=floor(board),f=fract(board);
      float seam=min(f,1.-f)*1.15,sharp=fwidth(p.z);
      float gap=bell(seam/(.005+sharp));
      float wave=noise(vec2(p.x*.7+9.*row,p.z*3.))-.5;
      vec3 n=normalize(vec3(.006*wave+.004*own.x,1.,.012*wave+.03*(hash21(vec2(row,7.))-.5)+.025*sign(f-.5)*bell(seam/.02)));
      vec2 d_=p.xz-vec2(-1.1,.3);
      float pool=exp(-.05*dot(d_*vec2(.8,1.),d_*vec2(.8,1.)));
      vec4 on=past(p);
      float soft=clamp(3.2+1.1*on.z,3.,6.5);
      float shade=on.z>0.?textureLod(plateMap,on.xy,soft).g*.55+textureLod(plateMap,on.xy,soft+1.4).g*.45:0.;
      vec3 c=vec3(.011,.0085,.0085)*(.2+.7*pool)+dye[0]*.008;
      vec3 back=reflect(ray,n);
      // The lamp lies long in the polish.
      float glow=pow(sat(dot(back,keyWay)),5.);
      c+=vec3(1.,.62,.3)*(.07*glow+.011*pool*(.7+.6*wave))*(1.-.85*shade);
      float fresnel=.24+.7*pow(1.-sat(-ray.y),4.);
      vec2 uv=gl_FragCoord.xy*frame+n.xz*vec2(.9,.5);
      vec3 image=texture2D(mirrorImage,uv).rgb*.6+texture2D(mirrorImage,uv+vec2(.0012,.002)).rgb*.2+texture2D(mirrorImage,uv-vec2(.0012,.002)).rgb*.2;
      c+=image*fresnel*1.25+hall(back)*fresnel;
      c*=1.-.8*gap;
      // Grains that have hopped off.
      vec2 cell_=p.xz*95.;
      float dot_=hash21(floor(cell_));
      c+=vec3(1.,.68,.3)*step(1.-.02*exp(-.3*dot(p.xz,p.xz)),dot_)*bell(3.6*length(fract(cell_)-.5))*(.15+.6*pool)*(1.-.8*shade);
      c=mix(c,dark,smoothstep(5.,15.,length(p.xz-vec2(cameraPosition.x,0.))));
      // Sound leaves the plate.
      float r=length(p.xz*vec2(.8,1.));
      c+=vec3(1.,.7,.36)*.02*ring.z*bell(3.*sin(4.*r-9.*clock))*exp(-.5*r)*(1.-shade);
      return c;
    }
  `,
  );
}

function wood(w) {
  const shape = new T.Shape(outline().map(([x, z]) => new T.Vector2(x, z)));
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.27,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelOffset: -0.02,
    bevelSegments: 3,
    curveSegments: 4,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, -0.03, 0);
  batch(w, g, 1, 'loc=position;facing=normal;p=(hold*vec4(position,1.)).xyz;', {
    code: 'uniform mat4 hold;varying vec3 facing,loc;',
    fragmentCode: 'varying vec3 facing,loc;' + varnish,
    fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    vec2 q=loc.xz;
    float top=step(.8,n.y);
    vec4 own=fieldAt(neuralA,field1,16,q*vec2(1.5,3.)+salt);
    // Spruce under a dark varnish: straight lines from end to end.
    float year=q.y*210.+4.*noise(q*vec2(1.2,3.))+.5*own.x;
    float line_=pow(.5+.5*sin(year),2.2)*(1.-smoothstep(.3,1.2,fwidth(year)));
    float fleck=noise(q*vec2(34.,170.))*noise(q*vec2(9.,30.));
    vec3 base=mix(vec3(.045,.005,.004),vec3(.15,.02,.008),.3+.4*noise(q*vec2(1.3,2.6)+3.)+.35*fleck);
    base*=1.-.35*line_;
    vec4 map=texture2D(plateMap,q/4.2+.5);
    base=mix(base,vec3(.55,.36,.14),smoothstep(.45,.95,map.r)*top);
    float hole=smoothstep(.42,.58,map.b)*top;
    if(top>.5){
      // It is carved in an arch: the edge falls away from the light.
      vec2 e=vec2(.05,0.);
      vec2 u=q/4.2+.5;
      vec2 fall=vec2(textureLod(plateMap,u+e.xy,5.6).g-textureLod(plateMap,u-e.xy,5.6).g,
        textureLod(plateMap,u+e.yx,5.6).g-textureLod(plateMap,u-e.yx,5.6).g);
      n.xz-=fall*.62;
      // The plate itself moves: the lamp swims in its varnish.
      vec2 k=ring.xy*2.4;
      vec2 slope=vec2(sin(k.x*q.x)*cos(k.y*q.y),cos(k.x*q.x)*sin(k.y*q.y));
      float hum=.028*go.z+.035*ring.z+.02*ring.w;
      n.xz+=slope*hum*sin(21.*clock)+.012*(vec2(noise(q*7.),noise(q*7.+9.))-.5);
      n=normalize(n);
    }else{
      // The ribs are of maple, with flames across.
      float flame=.5+.5*sin(60.*(q.x+q.y)+4.*noise(q*9.));
      base=mix(vec3(.05,.007,.0035),vec3(.24,.05,.014),.25+.6*flame*sat(-loc.y*6.));
    }
    n=normalize(mat3(hold)*n);
    float lam=sat(dot(n,keyWay)*1.15);
    float pool=.3+1.1*exp(-.3*dot(q-vec2(-.8,.1),q-vec2(-.8,.1)));
    pool=mix(pool,1.15,aloft);
    vec3 c=base*(vec3(2.3,1.85,1.4)*lam*pool+vec3(.05)+dye[0]*.3);
    vec3 r=reflect(-v,n);
    float fresnel=.045+.75*pow(1.-sat(dot(n,v)),5.);
    c+=room(r)*fresnel*(.7+.5*pool);
    // Through the hole one sees the edge of the wood, and then nothing.
    float lip=smoothstep(.42,.58,texture2D(plateMap,(q+vec2(-.012,.02))/4.2+.5).b);
    c=mix(c,vec3(.12,.034,.01)*(1.-lip),hole);
    gl_FragColor=vec4(c,1.);
  `,
  });
}

const alive = /* glsl */ `
  uniform highp sampler2D fromAt,fromLie,toAt,toLie;
  uniform int fromKind,toKind;
  uniform vec4 fromPose,fromAct,toPose,toAct,go,bow,ring;
  uniform vec2 fromFly,toFly;
  uniform vec3 keyWay,keyEye;
  uniform mat4 hold,unhold;
  uniform float aloft;
  uniform highp sampler2D plateMap;
  void swing(inout vec2 p,inout vec2 n,vec2 pivot,float a){
    mat2 m=turn(a);p=pivot+m*(p-pivot);n=m*n;
  }
  // One grain in one picture, and what that picture is doing at the moment.
  vec3 place(vec4 at,vec4 lie,int kind,vec4 pose,vec4 act,vec2 fly,float dice,out vec3 n){
    vec3 p=vec3(at.x,at.z,at.y);
    n=normalize(vec3(lie.x,1.,lie.y));
    if(at.w<.5){
      if(kind==5){
        // The strings make the sand run away from the bridge in waves.
        float r=length((p.xz-vec2(${bridgeX.toFixed(2)},0.))*vec2(1.,1.25));
        float wave=sin(30.*r-11.*clock);
        p.y+=bow.w*(.012+.05*exp(-1.4*r))*(.5+.5*wave);
        n.x+=.5*bow.w*cos(30.*r-11.*clock);
      }
      return p;
    }
    float s=p.z<0.?-1.:1.,side=abs(p.z);
    if(kind==1){
      float body=smoothstep(.05,.1,side);
      float a=act.x+act.y*(side+.6*smoothstep(.0,-.5,p.x));
      a*=body;
      float hinge=side-.05*body;
      p.y+=hinge*sin(a);p.z=s*(.05*body+hinge*cos(a));
      p.x+=hinge*sin(fly.x);
      n.yz=vec2(cos(a),-s*sin(a));
      if(body<.5){p.y+=.03;p.y-=.2*(act.x-.35)*max(0.,-p.x);}
    }else if(kind==2){
      bool out_=sq((p.x+.1)/.91)+sq(side/.665)>1.;
      if(out_&&p.x>-.15&&side>.3){
        // The fore flippers beat from the shoulder, the tips a little late, and
        // are swept back at the bottom of the stroke.
        float lift=mix(act.x,fly.x,smoothstep(.45,1.2,side)),hinge=max(0.,side-.42);
        p.y+=hinge*sin(lift)+.05;
        p.z=s*(min(side,.42)+hinge*cos(lift));
        n.yz=turn(-s*lift*smoothstep(0.,.2,hinge))*n.yz;
        swing(p.xz,n.xz,vec2(.42,s*.42),s*(.05-.45*act.x));
      }else if(out_&&p.x<-.4&&side>.12){
        swing(p.xz,n.xz,vec2(-.68,s*.24),-s*.5*act.x);
      }else if(p.x>.7){
        swing(p.xz,n.xz,vec2(.7,0.),.16*sin(.5*act.y));
      }
    }else if(kind==4){
      // It grows out of the wood, the limbs after the trunk, and then there is wind in it.
      float late=at.w-1.,leaf=step(-.9,lie.z);
      float up_=smoothstep(.55*late,.55*late+.45,act.z);
      float far=smoothstep(.3,2.3,p.y);
      p*=up_*vec3(.4+.6*up_,1.,.4+.6*up_);
      float gust=sin(1.1*act.y-1.4*p.y+.8*p.x)+.5*sin(2.3*act.y+3.*p.z);
      p.xz+=act.x*far*vec2(.045,.03)*gust*up_;
      p.y+=leaf*act.x*.02*sin(4.1*act.y+17.*p.x+11.*p.z);
      n.xz+=leaf*.6*sin(vec2(4.,5.)*act.y+p.zx*30.);
      // Now and then a leaf lets go. A grain is enough to show it.
      if(leaf>.5&&fract(dice*71.3)>.985&&act.z>=1.){
        float fall=fract(.11*act.y+dice*29.);
        p.y=mix(p.y,.01,smoothstep(.15,.9,fall));
        p.xz+=.5*fall*vec2(.7+.3*sin(5.*fall+dice*50.),.4*sin(9.*fall+dice*90.));
      }
      p.xz+=vec2(-.12,.1);
    }else if(kind==5&&at.w>1.5){
      float k=at.w-2.;
      float f=clamp((p.x-(${bridgeX.toFixed(2)}))/${(nutX - bridgeX).toFixed(2)},0.,1.);
      float on=bell(1.4*(k-1.5-bow.y*5.));
      float loud=bow.w*(.25+.75*on)*(.4+.8*beat(int(k)*3));
      p.z+=.05*loud*sin(pi*f)*sin((47.+9.*k)*clock);
      p.y+=.03*loud*sin(2.*pi*f)*cos((39.+7.*k)*clock);
      return p;
    }
    if(kind==1||kind==2){
      p.xy=turn(fly.y)*p.xy;n.xy=turn(fly.y)*n.xy;
      p.yz=turn(-act.z)*p.yz;n.yz=turn(-act.z)*n.yz;
    }
    p*=act.w;
    p.xz=turn(pose.z)*p.xz;n.xz=turn(pose.z)*n.xz;
    p+=vec3(pose.x,pose.w,pose.y);
    return p;
  }
  vec3 seat(vec4 at,vec4 lie,int kind,vec4 pose,vec4 act,vec2 fly,float dice,out vec3 n){
    vec3 p=place(at,lie,kind,pose,act,fly,dice,n);
    if(kind!=5)return p;
    p=(hold*vec4(p,1.)).xyz;n=mat3(hold)*n;
    // While it is up, some of the sand trickles down through the light.
    float loose=fract(dice*173.3);
    if(aloft>.2&&loose>.965){
      float fall=fract(clock*.31+dice*77.);
      p+=smoothstep(.2,.6,aloft)*vec3(.3*sin(6.*fall+dice*90.)*fall,-1.9*fall*fall,.25*cos(5.*fall+dice*70.)*fall);
      p.y=max(p.y,${(table + 0.01).toFixed(2)});
    }
    return p;
  }
  vec3 grain(out vec3 n,out vec4 lie,out float dice){
    ivec2 cell=ivec2(gl_VertexID&${ROW - 1},gl_VertexID/${ROW});
    dice=fract(float(gl_VertexID)*.754877666);
    vec4 goal=texelFetch(toAt,cell,0);
    // The violin grows from its body outwards, up to the scroll.
    float late=toKind==5?sat((goal.x+.6)/4.6)*.8+.2*dice:dice,spread=toKind==5?5.:1.7;
    float e=smoothstep(0.,1.,go.x*(1.+spread)-spread*late);
    vec3 a=vec3(0.),b=vec3(0.),na=vec3(0.,1.,0.),nb=na;
    vec4 la=vec4(0.),lb=la;
    if(e<1.){la=texelFetch(fromLie,cell,0);a=seat(texelFetch(fromAt,cell,0),la,fromKind,fromPose,fromAct,fromFly,dice,na);}
    if(e>0.){lb=texelFetch(toLie,cell,0);b=seat(goal,lb,toKind,toPose,toAct,toFly,dice,nb);}
    vec3 p=mix(a,b,e);
    lie=mix(la,lb,e);n=normalize(mix(na,nb,e));
    float fly=4.*e*(1.-e);
    p.y+=fly*go.y*(.25+fract(dice*7.31));
    vec4 gust=fieldAt(neuralA,field2,8,p.xz*2.+vec2(salt,.3*clock));
    p+=.14*fly*vec3(gust.x,.4*gust.z,gust.y);
    // What lies loose jumps on the beat.
    float hop=go.z*sq(fract(dice*13.7))*(1.-fly);
    p.y+=.085*hop*abs(sin(17.*clock+dice*31.))*(.4+gust.w*gust.w);
    return p;
  }
`;

function grains(w) {
  // Every grain has its own shadow, on the plate or on the bench under it.
  const shadow = scatter(
    w,
    GRAINS,
    /* glsl */ `
    vec3 n;vec4 lie;float dice;
    p=grain(n,lie,dice);
    // On the plate, however it is held, or else on the floor.
    vec3 o=(unhold*vec4(p,1.)).xyz,d=mat3(unhold)*keyWay;
    float high=(o.y-.004)/max(.05,d.y);
    vec3 on=o-d*high;
    float weak=.62;
    if(o.y<-.02||d.y<.05||textureLod(plateMap,on.xz/4.2+.5,0.).g<.5){
      high=(p.y+${(-table - 0.006).toFixed(3)})/keyWay.y;
      p-=keyWay*high;
      // What lies flat on the plate is lost in the shadow of the plate.
      weak=o.y<-.02?.5:.4*smoothstep(.08,.35,o.y);
    }else p=(hold*vec4(on,1.)).xyz;
    high=max(0.,high*.5);
    size=.0062*(1.+3.6*min(1.,high));
    alpha=weak/(1.+7.*min(1.,high)*min(1.,high)+2.*high);
  `,
    {
      points: true,
      order: 1,
      glow: false,
      code: alive,
      fragment: 'gl_FragColor=vec4(0.,0.,0.,alpha*smoothstep(1.,.3,dot(st,st)));',
    },
  );
  shadow.material.polygonOffset = true;
  const cloud = scatter(
    w,
    GRAINS,
    /* glsl */ `
    vec3 n;vec4 lie;float dice;
    p=grain(n,lie,dice);
    size=.0043*(.8+.5*fract(dice*5.3))*mix(.52,1.,smoothstep(1.,4.6,distance(p,cameraPosition)));
    // Gold: pale where the pen pressed, bronze in the hollows.
    vec3 tone=mix(vec3(1.,.47,.12),dye[2],.3);
    tone=mix(tone,vec3(1.,.74,.4),smoothstep(.1,.8,lie.z));
    tone=mix(tone,vec3(.74,.31,.075),sat(-lie.z));
    tone*=.7+.55*fract(dice*91.7);
    float lam=dot(n,keyWay);
    paint=tone*lie.w*(vec3(1.85,1.6,1.3)*sat(lam*.95+.05)+vec3(.13,.1,.09)+dye[0]*.25);
    // Every grain glows a little when the plate is loud.
    paint+=tone*(.05+.1*ring.z+.08*go.z);
    // Quartz: here and there one flashes, more of them with the high notes.
    alpha=step(.985,fract(dice*37.+.13*floor(clock*5.+dice*9.)))*(.5+3.*beat(9+int(dice*3.)));
  `,
    {
      points: true,
      order: 2,
      glow: false,
      code: alive,
      fragment: /* glsl */ `
    float r2=dot(st,st);
    if(r2>1.)discard;
    vec3 n=vec3(st.x,-st.y,sqrt(1.-r2));
    float lit=max(0.,dot(n,keyEye));
    vec3 c=paint*(.34+1.*lit)+paint*.16*n.y+vec3(1.,.95,.85)*alpha*smoothstep(.55,.0,r2);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  cloud.material.fragmentShader = 'uniform vec3 keyEye;\n' + cloud.material.fragmentShader;
  cloud.material.transparent = false;
  cloud.material.depthWrite = true;
}

// A bow: a stick that bends towards the hair, the frog, the tip. Its hair runs
// along z at y = 0.
function bow(w) {
  const position = [],
    normal = [],
    uv = [],
    index = [];
  const long = 2.15;
  const tube = (part, points, round = 14) => {
    const from = position.length / 3;
    points.forEach(([x, y, z, rx, ry], j) => {
      for (let i = 0; i <= round; i++) {
        const a = (i / round) * Math.PI * 2;
        position.push(x + rx * Math.cos(a), y + ry * Math.sin(a), z);
        normal.push(Math.cos(a) / rx, Math.sin(a) / ry, 0);
        uv.push(j / points.length, part);
        if (j === points.length - 1 || i === round) continue;
        const k = from + j * (round + 1) + i;
        index.push(k, k + 1, k + round + 1, k + 1, k + round + 2, k + round + 1);
      }
    });
  };
  const box = (part, [x0, x1], [y0, y1], [z0, z1], taper = 1) => {
    const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0),
      from = position.length / 3;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + (y0 + y1) / 2;
      position.push(p.getX(i), y, p.getZ(i) * (y > (y0 + y1) / 2 ? taper : 1) + (z0 + z1) / 2);
      normal.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
      uv.push(0.5, part);
    }
    for (const i of g.index.array) index.push(from + i);
  };
  const stick = (z) => 0.205 - 0.125 * (1 - (z / long) ** 2);
  tube(
    0,
    Array.from({ length: 40 }, (_, i) => {
      const z = mix(-long, long + 0.32, i / 39);
      return [0, z > long - 0.1 ? 0.2 : stick(z), z, mix(0.018, 0.027, i / 39), mix(0.018, 0.027, i / 39)];
    }),
  );
  tube(
    1,
    [
      [0, 0, -long + 0.05, 0.042, 0.005],
      [0, 0, long - 0.05, 0.05, 0.005],
    ],
    10,
  );
  box(2, [-0.045, 0.045], [-0.012, 0.18], [long - 0.12, long + 0.2], 0.8);
  box(4, [-0.047, 0.047], [0.05, 0.11], [long + 0.02, long + 0.08]);
  box(3, [-0.048, 0.048], [-0.016, 0.02], [long - 0.15, long - 0.08]);
  tube(3, [
    [0, 0.2, long + 0.32, 0.028, 0.028],
    [0, 0.2, long + 0.44, 0.028, 0.028],
    [0, 0.2, long + 0.46, 0.004, 0.004],
  ]);
  tube(
    0,
    [
      [0, 0.2, -long + 0.02, 0.02, 0.022],
      [0, 0.12, -long - 0.03, 0.024, 0.09],
      [0, 0.07, -long - 0.09, 0.02, 0.09],
      [0, 0.03, -long - 0.14, 0.004, 0.05],
    ],
    12,
  );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const [top] = stringAt(1.5, 0.08);
  batch(
    w,
    g,
    1,
    /* glsl */ `
    // It comes from the right of the player and rests on the strings.
    float in_=smoothstep(0.,1.,bow.z);
    p=position;
    p.z+=bow.x+(1.-in_)*4.5;
    p.yz=turn(bow.y)*p.yz;
    facing=normalize(normal);facing.yz=turn(bow.y)*facing.yz;
    p+=vec3(.1,${(top + 0.012).toFixed(3)}+(1.-in_)*1.4,0.);
    p=(hold*vec4(p,1.)).xyz;facing=mat3(hold)*facing;
    if(bow.z<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: 'uniform vec4 bow;uniform mat4 hold;varying vec3 facing;',
      fragmentCode: 'varying vec3 facing;' + varnish,
      fragment: /* glsl */ `
    int part=int(st.y+.5);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 base=vec3(.24,.055,.018);float gloss=.09;
    if(part==1){base=vec3(.86,.8,.68)*(.75+.35*noise(vec2(at.x*900.,at.z*2.)));gloss=.02;}
    if(part==2){base=vec3(.018,.015,.016);gloss=.12;}
    if(part==3){base=vec3(.55,.56,.6);gloss=.7;}
    if(part==4){base=mix(vec3(.75,.85,.8),vec3(.9,.7,.85),noise(at.yz*30.));gloss=.25;}
    vec3 c=base*(vec3(1.25,1.1,.92)*sat(dot(n,keyWay)*.8+.2)+.08+dye[0]*.1);
    c+=room(reflect(-v,n))*(gloss+.5*pow(1.-sat(dot(n,v)),4.));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
