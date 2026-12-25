import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, smooth } from '../random.js';
import { uniform } from '../world.js';
import { studio } from './stage.js';
import { visitors } from './encounters.js';
import { omens } from './dream.js';
import { hold, slot, sun } from './octopus-hold.js';
import { beast, knots } from './octopus-body.js';
import { Grip } from './octopus-grip.js';
import { Walk } from './octopus-walk.js';
import { Tale } from './octopus-tale.js';
import { frieze } from './octopus-words.js';
import { sandContact } from './octopus-sand.js';

// The model stores the arms in mirrored pairs. Play in the order
// around the web, from right to left as in the Canvas drawing. A
// short step should land on a neighbour, including on the suckers.
const seats = [4, 3, 5, 2, 6, 1, 7, 0];

// Integrate *directions*, not displacements. Each segment retains its
// length as a wave travels from the muscular crown into a coiled tip.
// Arms, cups and the interbrachial web read a single spine texture.
// surge: how far the arms are gathered in, and how far they are flung out.
export function poseArms(coords, arms, time, pose, meter, visitor, stroke, surge) {
  const gather = surge?.[0] ?? 0,
    burst = surge?.[1] ?? 0;
  const { mass: punch, wash, lean: inflect, tideOut, tideIn } = meter.response;
  const stride = 4 * knots;
  for (let i = 0; i < 8; i++) {
    const seat = seats[i] / 8;
    const reach = visitor?.arm === i ? visitor.look : 0;
    const j = i >> 1,
      side = i % 2 ? 1 : -1;
    const v = arms[i];
    const angle =
      0.29 +
      j * 0.498 +
      0.115 * v[1] +
      0.142 * Math.cos(i * 2.2 + time * 0.53) +
      0.097 * pose[4] +
      0.17 * pose[9];
    const length = (3.57 + [-0.21, 0.77, 1.02, 0.45][j] + 0.43 * v[4]) / (knots - 1);
    const phase = i * 2.87 + 1.53 * v[0] - time * (0.83 + 0.107 * v[7]);
    const twist = 0.28 * Math.sin(0.55 * time + 2.1 * i) + 0.49 * v[2] + 0.21 * wash[1] + 0.17 * tideOut[1];
    const curve = (j % 2 ? -1 : 1) * (0.72 + 0.28 * Math.sin(time * 0.49 + 1.7 * i) + 0.21 * pose[8]);
    const start = 2 * i * stride;
    let x = side * (0.057 + 0.402 * Math.sin(angle));
    let y = 0.09 - 0.365 * Math.cos(angle),
      z = 0.47 - 0.28 * j;
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1);
      const wave = Math.sin(phase + u * 7.11);
      const roll = smooth(0.48 + 0.103 * v[3], 1, u);
      const swell = smooth(0.04, 0.41, u);
      let theta =
        angle +
        0.12 * Math.cos(phase * 0.6 + u * 3) +
        (0.32 + 0.19 * meter.resonance[(i + 2) % 12]) * wave * swell +
        0.26 * pose[9] * swell +
        curve * roll * 5.53 +
        0.191 * wash[3] * swell +
        0.101 * (tideIn[0] * (1 - u) - tideOut[0] * u) * swell +
        0.15 * punch[0] * Math.sin(phase * 0.79 + u * 3);
      let forward =
        0.36 -
        0.184 * j +
        0.24 * Math.sin(phase * 0.66 + u * 4.28) +
        0.24 * pose[11] +
        0.17 * v[5] +
        0.15 * roll * Math.cos(theta) +
        0.14 * swell * inflect[1];
      // The crown folds on a kick. Bowed notes bend a group of elbows
      // out of plane. The answering curl moves around to a different tip.
      if (stroke) {
        const bass = stroke.part(0, 0.7 * u, seat);
        const bow = stroke.part(1, u, seat);
        const flick = stroke.part(2, u, seat);
        // Opposing bends at the elbow and tip keep the arm in the
        // web while making the kick readable through the drifting body.
        theta += swell * (bass * (0.39 - 0.61 * u) + 0.28 * bow * wave + 0.96 * flick * curve * roll);
        forward += swell * (0.32 * bow * (1 - 0.73 * u) + 0.103 * flick * wave);
      }
      // Unroll the outer arm toward the swimmer. Bend from the shoulder
      // and retain a small curl at the tip. Segment lengths stay fixed.
      if (gather > 0) {
        theta += (0.42 + 0.16 * j + curve * roll * 7.5 - theta) * 0.9 * gather * swell;
        forward += (0.5 - 0.15 * j - forward) * 0.8 * gather * swell;
      }
      if (burst > 0) {
        theta += (0.55 + 0.7 * j + 0.12 * wave + curve * roll * 1.6 - theta) * 0.92 * burst * swell;
        forward += (0.12 - forward) * 0.8 * burst * swell;
      }
      if (reach > 0) {
        const weight = reach * smooth(0, 0.23, u);
        theta += (visitor.angle + 0.14 * wave + 0.87 * curve * roll - theta) * 0.95 * weight;
        forward += (visitor.depth - forward + 0.082 * wave) * 0.91 * weight;
      }
      const dx = side * Math.sin(theta) * Math.cos(forward);
      const dy = -Math.cos(theta) * Math.cos(forward);
      const dz = Math.sin(forward);
      if (k) {
        const long = length * (1 - 0.42 * gather + 0.2 * burst);
        x += long * dx;
        y += long * dy;
        z += long * dz;
      }
      const r = (0.336 + 0.049 * v[6]) * (1 + 0.12 * punch[0] * (1 - u)) * Math.pow(1 - u, 1.19) + 0.012;
      const rollAngle = side * (0.69 + 0.54 * Math.cos(phase * 0.75 + u * 3.76) + twist + roll * 1.58);
      let index = start + 4 * k;
      coords[index] = x;
      coords[index + 1] = y;
      coords[index + 2] = z;
      coords[index + 3] = r;
      index += stride;
      coords[index] = dx;
      coords[index + 1] = dy;
      coords[index + 2] = dz;
      coords[index + 3] = rollAngle;
    }
  }
}
// The skin it puts on when it comes to life: the dark of it, its color, and
// what glows in the pigment cells.
const coats = [
  [0x2b0a0c, 0xa83a20, 0xffa64a],
  [0x170b2a, 0x68224c, 0x6fdcff],
  [0x07222a, 0x2c7a62, 0xe8c45a],
  [0x2a1207, 0xa05a1e, 0x7fe6e0],
];

export const octopus = gradual(function* (models, seed) {
  const w = studio(models, seed, 'octopus', { bloom: 0.12, exposure: 1.08 });
  const { rng, design, uniforms: u } = w;
  w.palette([0x5d137b, 0xff6935, 0x4dffec], [0xa01759, 0xff9141, 0x6efdff], [0x271391, 0xf44886, 0x6efcff]);
  const guest = visitors(design);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pick = (n, k) => Math.floor((n * (((3.1 * design[k] + rng()) % 1) + 1)) % n);
  const first = pick(3, 9),
    order =
      guest.side > 0 ? [first, (first + 1) % 3, (first + 2) % 3] : [first, (first + 2) % 3, (first + 1) % 3];
  const dressed = pick(coats.length, 5);
  const omen = omens(w, {
    rest: 44,
    first: 10,
    rise: 0.5,
    hold: 14,
    fall: 1,
    ready: () => tale.act === 'live' && tale.age > 6.2 && !tale.titled,
  });
  const tale = new Tale(rng, order, still);
  tale.walk = new Walk(w.gaits.octopus());
  const surge = new Surge();
  const sand = sandContact(w, models, seed);
  frieze(w, tale);
  const { casters, crowd } = hold(w);
  yield;
  const animal = beast(w, crowd);
  casters.push(...animal.casters);
  yield;
  u.potKinds.value.set(...order);
  u.petals = uniform([0x7a1c30, 0x6b2348, 0xa89a84, 0x472a72].map((c) => new T.Color(c)));
  const shapes = Array.from({ length: 8 }, () => w.sample(0));
  const arms = new Grip(animal.cords, shapes, poseArms);
  const show = shadows(w, casters);
  yield;

  w.simulations.push((dt, air, t) => {
    const { response } = w.meter;
    tale.step(
      dt,
      {
        beat: air.justBeat,
        hit: 0.6 * response.punch[0] + 0.4 * response.punch[3],
        low: w.meter.low,
      },
      omen.value.x > 0 && omen.value.y < 2,
    );
    // A painting that had hidden itself comes off the clay all at once.
    if (surge.step(dt, w.foresight) && (tale.act === 'paint' || (tale.act === 'peel' && tale.age < 2.5)))
      tale.burst();
    // For the greatest passages it spits ink at every pot.
    if (surge.age === 0 && surge.big && surge.power > 0.4) tale.shower();
    sand.step(t, tale);
  });
  const turn = new T.Matrix4(),
    angles = new T.Euler(),
    right = new T.Vector3(),
    above = new T.Vector3(),
    ahead = new T.Vector3();
  const pose = {
    k: new Float32Array(8),
    grown: new Float32Array(8),
    at: [0, 0, 0],
    pot: [0, 0, 0],
    eye: [0, 0, 0],
  };
  w.updates.push((_, fraction) => {
    const s = tale.read(fraction);
    const [before, here, next] = tale.pots;
    const place = (i, pot, x, y, tilt) => {
      u.potAt.value[i].set(pot ? x : 0, pot ? y : -50, 0, 1);
      u.potIs.value[i].set(tilt, pot?.kind ?? 0, 0, pot?.seed ?? 0);
    };
    place(0, before, before?.x, -0.03, 0);
    // It sinks onto each new set of arms.
    const dip = tale.walk.sink(s.gait),
      nod = tale.walk.sink(s.gait - 0.3),
      bounce = sand.carried(fraction) - dip;
    place(1, here, s.potX, s.lift - 0.03 + bounce, s.tilt);
    place(2, next, next.x, -0.03, 0);
    u.stage0.value = Math.round(here.x / slot);
    for (let k = 0; k < tale.hops.length; k++) u.hop.value[k] = sand.hop(k, tale.hops[k]);
    const coat = coats[(dressed + tale.turn) % coats.length];
    u.coatDye.value.forEach((c, i) => c.set(coat[i]));
    u.coat.value = (guest.rings + tale.turn) % 3;
    const { coil, fling, spread, way } = surge;
    surge.arms[0] = coil * (1 - fling);
    surge.arms[1] = fling;
    // Each passage flings out a pattern of its own, which it keeps until the pot is changed.
    if (surge.turn < 0) surge.turn = tale.turn;
    if (surge.turn !== tale.turn) surge.paid = false;
    if (surge.paid) {
      u.coat.value = way[0];
      u.coatDye.value.forEach((c, i) => c.set(coats[way[1]][i]));
    }
    u.hidden.value = coil * (1 - fling);
    const folded = surge.folded(fraction);
    let held = 0;
    for (let i = 0; i < 8; i++) {
      const [from, to] = tale.way[i];
      held += (to === 'carry' ? s['k' + i] : from === 'carry' ? 1 - s['k' + i] : 0) / 8;
    }
    u.cling.value = smooth(0.6, 1, held);
    u.charge.value.set(coats[surge.next[1]][1]);
    u.bodyAt.value.set(s.x, s.y - nod, s.z, s.size * (1 - 0.2 * coil + 0.16 * fling));
    angles.set(s.pitch, s.yaw, s.roll);
    turn.makeRotationFromEuler(angles);
    u.bodyTurn.value.setFromMatrix4(turn);
    u.mood.value.set(smooth(0, 1, s.q), s.tuck, s.squeeze, tale.dry);
    u.look.value.set(s.gx, s.gy, s.lid, s.wide);
    u.flood.value = Math.max(s.flood, fling);
    u.puff.value = Math.max(s.puff, fling);
    u.dusk.value = s.dusk;
    u.spot.value.set(s.tx, 0.075 - 0.05 * Math.max(s.wideLight, 0.75 * smooth(0, 2.5, s.copies) * (1 - s.run)));
    u.shark.value.set(
      here.x + s.sharkX,
      s.sharkX < -59 ? -50 : 3.5 + 0.25 * Math.sin(0.5 * s.sharkX),
      -3.6,
      1.12,
    );
    // A returning passage, or the greatest, throws the picture onto every pot.
    u.copies.value.set(s.copies, 0.9 * s.ghost * smooth(0.5, 1, s.q), s.run, Math.max(s.chorus, spread));
    u.stain.value.set(tale.stain.at, tale.stain.amount, tale.stain.wet);
    u.look.value.w = Math.max(s.wide, fling);
    u.wetInk.value.set(tale.ink < 0 ? -1 : tale.ink + (fraction - 1) / 30, +tale.inkAll, 1, tale.inkOn);
    if (tale.from) u.inkFrom.value.fromArray(tale.from);

    w.view([s.ex, s.ey, s.ez], [s.tx, s.ty, s.tz], 40, 1.3);
    w.camera.matrixWorld.extractBasis(right, above, ahead);
    ahead.negate();
    for (let i = 0; i < 8; i++) {
      // The root of an arm that peels off stays with the painting until the body leaves it too.
      pose.k[i] = tale.way[i][0] === 'print' && s.q < 1 ? Math.min(s['k' + i], 0.9999) : s['k' + i];
      // As a bunch of flowers it sinks to buds, then shoots up in full bloom.
      // One after another, so that the eye can follow it.
      const bud = smooth(0, 1, 1.45 * folded - (0.45 * ((3 * i) % 8)) / 7);
      pose.grown[i] = smooth(0, 1, s['g' + i]) * (1 - 0.6 * bud + 0.22 * fling);
      u.stalk.value[i] = tale.way[i][1] === 'bloom' ? smooth(0.05, 0.6, s['g' + i]) : 0;
      u.bloomK.value[i] = s['b' + i] * (1 - 0.9 * bud);
    }
    Object.assign(pose, {
      way: tale.way,
      walk: tale.walk,
      kind: here.kind,
      at: [s.x, s.y - nod, s.z],
      pot: [s.potX, s.lift - 0.03 + bounce, 0],
      eye: [s.ex, s.ey, s.ez],
      right: right.toArray(),
      above: above.toArray(),
      ahead: ahead.toArray(),
      turn: u.bodyTurn.value.elements,
      size: s.size,
      squeeze: s.squeeze,
      time: w.time,
      beat: s.pulse,
      q: smooth(0, 1, s.q),
      gait: s.gait,
      stride: s.stride,
      tilt: s.tilt,
      bounce,
      lift: s.lift,
      reach: s.reach,
      stir: s.stir,
      chorus: s.chorus,
      surge: surge.arms,
    });
    arms.write(pose, w.time, w.movement.pose, w.movement, w.stroke);
    animal.texture.needsUpdate = true;
    show.at.set(s.tx, 1.1, 0);
  });
  w.hero = () => ({
    at: [tale.out.potX, 1.2 + tale.out.lift, 0],
    radius: 1.12,
    turn: 0,
  });
  return w;
});

// It draws itself in and pales before a great moment, and on the stroke throws
// every arm out in full color.
class Surge {
  constructor() {
    this.coil = this.weight = this.fling = this.spread = this.power = this.struck = this.turn = 0;
    this.fold = this.foldWas = 0;
    this.age = 9;
    this.seen = this.paid = this.big = this.more = false;
    // Pattern and dye: of the coming moment, and of the one paid.
    this.next = [0, 0];
    this.way = [0, 0];
    this.arms = [0, 0];
  }
  step(dt, f) {
    this.age += dt;
    let hit = false;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (this.coil > 0.2) {
        hit = this.coil > 0.5;
        this.age = 0;
        this.power = Math.min(1, 1.15 * this.coil) * (f.calm ? 0.3 : 1);
        this.way[0] = this.next[0];
        this.way[1] = this.next[1];
        this.paid = true;
        this.turn = -1;
        this.big = this.more;
      }
      this.seen = false;
    }
    let want = 0;
    if (f.until < 5) {
      // Seen too late, it only stirs.
      if (!this.seen) this.weight = smooth(0.8, 2.4, f.until);
      this.seen = true;
      this.next[0] = f.pick('octopus', 3);
      this.next[1] = f.pick('octopus:dye', coats.length);
      this.more = f.grand || f.times > 0;
      want = this.weight * smooth(5, 1.5, f.until);
    } else this.seen = false;
    // It holds its breath through a silence.
    want = Math.max(want, 0.6 * f.pause[0], 0.75 * f.pause[1], 0.15 * f.pause[3]);
    this.coil += clamp(want - this.coil, -(this.age < 0.6 ? 3.5 : 0.9) * dt, 1.3 * dt);
    const a = this.age;
    this.fling = this.power * smooth(0, 0.6, a) * (1 - smooth(1.6, 4, a));
    this.spread = this.big ? this.power * smooth(0, 1.6, a) * (1 - smooth(3.5, 5.5, a)) : 0;
    // Flowers fold as it does, but take their time to open.
    this.foldWas = this.fold;
    this.fold += clamp(this.coil * (1 - this.fling) - this.fold, -1.25 * dt, 1.3 * dt);
    return hit;
  }
  folded(k) {
    return this.foldWas + (this.fold - this.foldWas) * k;
  }
}

// The shadows of the pots and of the animal, seen from the sun.
function shadows(w, casters) {
  const u = w.uniforms,
    wide = 1536,
    half = 6.2;
  const target = new T.WebGLRenderTarget(wide, wide, { stencilBuffer: false });
  target.depthTexture = new T.DepthTexture(wide, wide, T.UnsignedIntType);
  target.depthTexture.compareFunction = T.LessEqualCompare;
  target.depthTexture.minFilter = target.depthTexture.magFilter = T.LinearFilter;
  u.shade.value = target.depthTexture;
  const stage = new T.Scene();
  for (const { geometry, material } of casters) {
    const plain = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: material.vertexShader,
      fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 4,
    });
    const mesh = new T.Mesh(geometry, plain);
    mesh.frustumCulled = false;
    stage.add(mesh);
  }
  w.offstage = [stage];
  const light = new T.OrthographicCamera(-half, half, half, -half, 1, 40),
    bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const show = { at: new T.Vector3() };
  w.prepass = (renderer) => {
    const saved = renderer.getRenderTarget();
    light.position.copy(show.at).addScaledVector(sun, 18);
    light.lookAt(show.at);
    light.updateMatrixWorld();
    u.toShade.value.copy(bias).multiply(light.projectionMatrix).multiply(light.matrixWorldInverse);
    // A picture cannot be read while it is painted.
    u.shade.value = null;
    renderer.setRenderTarget(target);
    renderer.render(stage, light);
    renderer.setRenderTarget(saved);
    u.shade.value = target.depthTexture;
  };
  const { dispose, generate } = w;
  w.generate = (renderer) => {
    generate?.call(w, renderer);
    renderer.initRenderTarget(target);
  };
  w.dispose = () => {
    target.dispose();
    dispose?.call(w);
  };
  return show;
}
