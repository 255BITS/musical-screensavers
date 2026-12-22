// Whose eye is this? The view draws back from an iris until the whole animal
// is there, and then falls into its pupil, where the next one looks back.
import * as T from 'three';
import { studio } from './stage.js';
import { omens } from './dream.js';
import { onGlass } from './subject.js';
import { beast, stride } from './iris-beasts.js';
import {
  neck,
  eyeFragment,
  pieceFragment,
  pieceVertex,
  sheetFragment,
  sheetVertex,
  worldFragment,
} from './iris-glsl.js';
import { gradual } from '../gradual.js';
import { shader, uniform, noCull } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';

const H = 6 * Math.tan((41 * TAU) / 720);
const ROOM = 3;
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);

export const iris = gradual(function* (models, seed) {
  const w = studio(models, seed, 'iris', { bloom: 0.09, exposure: 0.98 });
  const { design: v, rng, uniforms: u } = w;
  const first = Math.floor(3 * ((((0.35 * v[2] + rng()) % 1) + 1) % 1)),
    way = v[7] > 0 ? 1 : 2;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    live = still ? 0.3 : 1;
  const omen = omens(w, { rest: 34, first: 12, rise: 1, hold: 9, fall: 1 });

  const kinds = [];
  for (let i = 0; i < 3; i++) kinds.push(yield* beast(i));
  const piece = new T.PlaneGeometry(2, 1, 6, 12).translate(0, 0.5, 0),
    ball = domeMesh(),
    wall = new T.PlaneGeometry(60, 40);
  yield;
  const both = { side: T.DoubleSide, forceSinglePass: true };
  const heads = kinds.map((kind, i) => {
    const own = {
      kind: uniform(i),
      place: uniform(new T.Matrix4()),
      port: uniform(new T.Vector4(0, 0, 9, 9)),
      layer: uniform(0),
      dim: uniform(1),
      eye: uniform(new T.Vector4(0, 0, 0.4, 0)),
      slit: uniform(1),
      gust: uniform(new T.Vector4(9, 0, 0, 0)),
      fire: uniform(0),
      roll: uniform(0),
      irisInk: uniform(kind.iris),
      sea: uniform(kind.sea),
      skin: uniform(kind.skin),
    };
    const uniforms = { ...u, ...own };
    const g = new T.InstancedBufferGeometry();
    g.index = piece.index;
    g.setAttribute('position', piece.attributes.position);
    const rows = new T.InstancedInterleavedBuffer(kind.rows, stride);
    ['foot', 'way', 'face', 'form', 'coat'].forEach((name, k) =>
      g.setAttribute(name, new T.InterleavedBufferAttribute(rows, 4, 4 * k)),
    );
    g.instanceCount = kind.count;
    const eyes = new T.InstancedBufferGeometry();
    eyes.index = ball.index;
    eyes.setAttribute('position', ball.attributes.position);
    const spots = kind.twin ? [0, 0, kind.top, kind.twin, 0, kind.top] : [0, 0, kind.top];
    eyes.setAttribute('foot', new T.InstancedBufferAttribute(new Float32Array(spots), 3));
    eyes.instanceCount = spots.length / 3;
    const group = new T.Group();
    group.add(
      noCull(eyes, shader(uniforms, sheetVertex(true), eyeFragment), 1),
      noCull(g, shader(uniforms, pieceVertex, pieceFragment, both), 2),
      noCull(kind.ground, shader(uniforms, sheetVertex(false), sheetFragment), 3),
      noCull(wall, shader(uniforms, sheetVertex(false, true), worldFragment), 4),
    );
    w.scene.add(group);
    return { ...kind, own, group, blink: 9, wait: 3 + 2 * rng(), look: [0, 0], aim: [0, 0], wide: 0.4, i };
  });
  // What the animal sees when it is watched: the people on the sofa.
  const sofa = {
    own: {
      ...heads[0].own,
      kind: uniform(ROOM),
      place: uniform(new T.Matrix4()),
      port: uniform(new T.Vector4()),
      layer: uniform(-0.5),
      dim: uniform(1),
      cheer: uniform(0),
      glow: uniform(new T.Color()),
    },
  };
  sofa.group = noCull(wall, shader({ ...u, ...sofa.own }, sheetVertex(false, true), worldFragment), 9);
  w.scene.add(sofa.group);

  let count = first,
    now = heads[first],
    age = 0,
    dive = 0,
    dived = 0,
    visit = 0,
    visited = 0,
    stay = -1,
    since = 9,
    fire = 0,
    roll = 0,
    rolled = 0,
    tilt = 0,
    cheer = 0;
  const next = () => heads[(count + way) % 3];
  const paint = () => w.palette(now.iris.map((c) => c.getHex()));
  paint();
  w.simulations.push((dt) => {
    const { response, drive } = w.meter;
    const hit = response.punch[0] > 0.45 && since > 0.9;
    since += dt;
    age += dt;
    dived = dive;
    visited = visit;
    rolled = roll;
    if (hit) {
      since = 0;
      tilt = [0, 0.55, -0.45, 0.3, 0, -0.6][Math.floor(6 * rng())];
      // The chameleon takes another color, from the eye outward.
      const { value } = heads[0].own.gust;
      if (value.x > 3.4) value.set(0, value.z, [0, 0.75, -0.9, 2.3, 3.6, -1.9][Math.floor(6 * rng())], 0);
    }
    heads[0].own.gust.value.x += dt;
    for (const one of heads) {
      one.own.gust.value.w = since;
      one.blink += dt;
      if (one.blink > one.wait && !dive && !visit) {
        one.blink = 0;
        one.wait = 4 + 5 * rng();
        one.aim = [0.2 * (rng() - 0.5), 0.16 * (rng() - 0.5)];
      }
      const away = one === now && (dive || visit || age < 5) ? 0 : 1;
      for (const k of [0, 1]) one.look[k] += (one.aim[k] * away - one.look[k]) * -Math.expm1(-7 * dt);
      const open =
        one === now && (dive || visit > 0) ? 0.62 : 0.36 + 0.13 * response.mass[0] + 0.05 * response.punch[0];
      one.wide += (open - one.wide) * -Math.expm1(-(dive || visit ? 1.6 : 5) * dt);
    }
    fire += dt * (0.25 + 0.5 * drive);
    roll += ((now.i === 1 && !dive && !visit && age > 9 ? tilt * live : 0) - roll) * -Math.expm1(-2.6 * dt);
    // The rare event: the animal looks at who is looking.
    const { x: shown, y: began } = omen.value;
    if (stay < 0 && shown > 0 && began < 0.4 && age > 8.5 && !dive) stay = 0;
    if (stay >= 0) {
      stay += dt;
      visit = smooth(0, still ? 6 : 3.6, stay) * smooth(still ? 16 : 13, 9.2, stay);
      if (stay > 16) {
        stay = -1;
        age = Math.max(age, 12);
        now.blink = 0;
      }
    }
    cheer += (clamp(1.4 * response.punch[0]) * smooth(4, 6, stay) - cheer) * -Math.expm1(-9 * dt);
    if (!dive && stay < 0 && age > (still ? 26 : 16.5) && (hit || age > 21)) dive = 1e-4;
    if (dive) {
      dive += dt / (still ? 11 : 6.6);
      if (dive >= 1) {
        count += way;
        now = heads[count % 3];
        paint();
        age = 8;
        dive = dived = 0;
        roll = rolled = 0;
      }
    }
  });

  const step = new T.Matrix4(),
    angles = new T.Euler(),
    spot = new T.Vector3(),
    ahead = new T.Vector3(0, 0, 1),
    shift = new T.Vector3(...neck, 0);
  // The point (x, y) of a head goes to the middle, with half a frame of size half.
  const put = (own, x, y, z, half, sway, at = [0, 0]) => {
    const t = w.time,
      { pose } = w.movement,
      s = H / half;
    angles.set(
      sway * live * (0.05 * Math.sin(0.41 * t) + 0.04 * pose[5]),
      sway * live * (0.13 * Math.sin(0.29 * t + v[4]) + 0.05 * pose[4]),
      sway * live * 0.03 * Math.sin(0.23 * t),
    );
    own.place.value
      .makeTranslation(at[0], at[1], 0)
      .multiply(step.makeScale(s, s, s))
      .multiply(step.makeRotationFromEuler(angles))
      .multiply(step.makeTranslation(-x, -y, -z));
  };
  w.updates.push((_, fraction) => {
    const { aspect } = w.camera,
      room = Math.max(1, 1.6 / aspect);
    w.view([0, 0, 6], [0, 0, 0], 41, 0);
    const k = dive ? mix(Math.min(dived, dive), dive, fraction) : 0,
      see = mix(visited, visit, fraction);
    const [fx, fy, far] = now.frame,
      whole = far * room,
      floor = (0.97 * 0.62) / Math.hypot(1, aspect);
    const near = Math.log(1.02);
    const out = ease(clamp((age + (dive ? 0 : fraction / 30) - 3.4) / 4.6));
    let half = Math.exp(mix(near, Math.log(whole), out));
    half = Math.exp(mix(Math.log(half), Math.log(0.6 * Math.min(1, 0.6 + 0.4 * room)), ease(see)));
    half = Math.exp(mix(Math.log(half), Math.log(floor), k * k * (3 - 2 * k)));
    const q = clamp((half - floor) / (whole - floor)),
      sway = smooth(0.1, 0.6, q);
    const other = dive ? next() : null;
    for (const one of heads) {
      one.group.visible = one === now || one === other;
      const wink = one.blink < 0.34 ? Math.sin((Math.PI * one.blink) / 0.34) ** 0.7 : 0;
      const round = one === now ? Math.max(smooth(0, 0.35, k), smooth(0.1, 0.7, see)) : 0;
      one.own.eye.value.set(one.look[0], one.look[1], one.wide, wink);
      one.own.slit.value = one.i === 2 ? round : 1;
      one.own.fire.value = fire;
    }
    put(now.own, fx * q, fy * q, now.top, half, sway);
    const nod = (heads[1].own.roll.value = now.i === 1 ? mix(rolled, roll, fraction) : 0);
    now.own.port.value.set(0, 0, 9, 9);
    now.own.layer.value = 0;
    now.own.dim.value = 1;
    // The pupil on the glass.
    spot
      .set(now.look[0] - neck[0], now.look[1] - neck[1], now.top)
      .applyAxisAngle(ahead, -nod)
      .add(shift)
      .applyMatrix4(now.own.place.value);
    const wide = (now.wide * 0.985) / half;
    const port = (own, slit) =>
      own.port.value.set(spot.x / H, spot.y / H, wide * mix(0.4, 1, slit), wide * mix(1.6, 1, slit));
    if (other) {
      port(other.own, now.own.slit.value);
      other.own.layer.value = -0.5;
      other.own.dim.value = smooth(0.06, 0.4, k);
      const [x, y, size] = other.frame;
      put(other.own, x, y, other.top, (size * room * half) / floor, 1, [spot.x, spot.y]);
    }
    sofa.group.visible = see > 0.2;
    if (see > 0.2) {
      port(sofa.own, now.own.slit.value);
      sofa.own.dim.value = smooth(0.25, 0.75, see);
      sofa.own.cheer.value = cheer;
      sofa.own.glow.value.copy(now.iris[0]);
      put(sofa.own, 0, 0, 0, (5 * half) / 0.62, 0, [spot.x, spot.y]);
    }
  });
  w.hero = () => {
    if (dive || visit || age < 8) return null;
    const [x, y, far] = now.frame;
    return onGlass(w, -x / far, -y / far, 1.05 / far, 0);
  };
  return w;
});
function domeMesh() {
  const g = new T.RingGeometry(0.0001, 1.2, 64, 12),
    at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const r = Math.hypot(at.getX(i), at.getY(i));
    at.setZ(i, 0.1 + Math.sqrt(2.25 - r * r) - 1.5);
  }
  return g;
}
