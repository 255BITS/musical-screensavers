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
const HALL = 3;
// Who is in the cast: 0 the chameleon, 1 the owl, 2 the dragon. The owl rests.
const cast = [0, 2];
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);

export const iris = gradual(function* (models, seed) {
  const w = studio(models, seed, 'iris', { bloom: 0.09, exposure: 0.98 });
  const { design: v, rng, uniforms: u } = w;
  const first = Math.floor(cast.length * ((((0.35 * v[2] + rng()) % 1) + 1) % 1));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    live = still ? 0.3 : 1;
  const omen = omens(w, { rest: 34, first: 12, rise: 1, hold: 9, fall: 1 });

  const kinds = [];
  for (const i of cast) kinds.push(yield* beast(i));
  const piece = new T.PlaneGeometry(2, 1, 6, 12).translate(0, 0.5, 0),
    ball = domeMesh(),
    wall = new T.PlaneGeometry(60, 40);
  yield;
  const both = { side: T.DoubleSide, forceSinglePass: true };
  const heads = kinds.map((kind, k) => {
    const i = cast[k];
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
      flare: uniform(new T.Vector3()),
      close: uniform(0),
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
    return { ...kind, own, group, blink: 1.2, wait: 3 + 2 * rng(), look: [0, 0], aim: [0, 0], wide: 0.4, i };
  });
  // What the animal sees when it is watched: three who stand in a dark hall.
  const hall = {
    own: {
      ...heads[0].own,
      kind: uniform(HALL),
      place: uniform(new T.Matrix4()),
      port: uniform(new T.Vector4()),
      layer: uniform(-0.5),
      dim: uniform(1),
      cheer: uniform(0),
      glow: uniform(new T.Color()),
    },
  };
  hall.group = noCull(wall, shader({ ...u, ...hall.own }, sheetVertex(false, true), worldFragment), 9);
  w.scene.add(hall.group);

  // Only the chameleon changes color.
  const { gust } = heads.find((one) => one.i === 0).own;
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
    cheer = 0,
    // Before a great moment the view closes on the eye, which narrows to a
    // pinhole; on the stroke it opens, with someone in it.
    zoom = 0,
    zoomed = 0,
    pinch = 0,
    lid = 0,
    strain = 0,
    open = 0,
    after = Infinity,
    seen = null,
    paid = false,
    hits = w.foresight.struck;
  // The passages that once found the watchers.
  const found = new Set();
  const toward = (v, to, rate, dt) => v + (to - v) * -Math.expm1(-rate * dt);
  // See src/radio/foresight.js.
  const foresee = (dt) => {
    const f = w.foresight,
      { until } = f,
      [ebb, still] = f.pause;
    const struck = f.struck !== hits;
    hits = f.struck;
    after += dt;
    // Seen too late, or in the middle of a fall, it is left alone.
    const coming = until < 5 && !dive && stay < 0 && (zoom > 0 || until > 1.8);
    if (struck && seen) {
      // A passage keeps its animal; the song's largest moment finds the watchers.
      if (f.landedGrand && seen.theme) found.add(seen.theme);
      seen.grand = f.landedGrand || found.has(seen.theme);
      paid = seen;
      seen = null;
      after = 0;
    } else if (coming) {
      // A new stream numbers its passages anew.
      if (!f.times) found.delete(f.theme);
      seen ||= {};
      seen.times = f.times;
      seen.theme = f.theme;
    }
    else seen = null;
    const p = seen ? clamp(1 - until / 5) : 0,
      hush = Math.max(ebb, still),
      shown = after < 5.8;
    zoomed = zoom;
    zoom = toward(zoom, shown ? smooth(5.8, 2.8, after) : smooth(0, 0.6, p), shown ? 4 : seen ? 5 : 2.5, dt);
    if (zoom < 0.001 && !seen) zoom = 0;
    pinch = toward(pinch, smooth(0.15, 0.8, p), after < 1 ? 5 : 4, dt);
    // The last two seconds go on squeezing right up to the stroke.
    strain = toward(strain, seen ? clamp(1 - until / 2) ** 1.3 : 0, seen ? 14 : after < 1 ? 0.3 + 3 * smooth(0, 0.6, after) : 9, dt);
    // It narrows its eye, and lowers the lid while the song holds its breath.
    lid = toward(lid, seen ? Math.max(0.3 * smooth(0.4, 0.95, p), 0.4 * hush) + 0.14 * strain : 0, after < 1 ? 0.5 + 3 * smooth(0, 0.5, after) : 7, dt);
    open = shown ? smooth(0, 1.5, after) * smooth(3.4, 2.4, after) : toward(open, 0, 6, dt);
  };
  const next = () => heads[(count + 1) % heads.length];
  const paint = () => w.palette(now.iris.map((c) => c.getHex()));
  paint();
  w.simulations.push((dt) => {
    foresee(dt);
    const { response, drive } = w.meter;
    const { until } = w.foresight;
    const hit = response.punch[0] > 0.45 && since > 0.9;
    since += dt;
    age += dt;
    dived = dive;
    visited = visit;
    rolled = roll;
    if (hit) {
      since = 0;
      tilt = [0, 0.3, -0.25, 0.18, 0, -0.32][Math.floor(6 * rng())];
      // The chameleon takes another color, from the eye outward.
      const { value } = gust;
      if (value.x > 3.4) value.set(0, value.z, [0, 0.75, -0.9, 2.3, 3.6, -1.9][Math.floor(6 * rng())], 0);
    }
    gust.value.x += dt;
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
    roll += ((now.i === 1 && !dive && !visit && age > 9 ? tilt * live : 0) - roll) * -Math.expm1(-0.7 * dt);
    // The rare event: the animal looks at who is looking.
    const { x: shown, y: began } = omen.value;
    if (stay < 0 && shown > 0 && began < 0.4 && age > 8.5 && !dive && until > 14) stay = 0;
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
    if (!dive && stay < 0 && !zoom && until > 12 && age > (still ? 28.6 : 19.1) && (hit || age > 23.6)) dive = 1e-4;
    if (dive) {
      dive += dt / (still ? 12 : 9.5);
      if (dive >= 1) {
        count += 1;
        now = heads[count % heads.length];
        paint();
        // The one in the pupil was whole already, so the way out is behind us.
        age = 10.6;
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
      sway * live * (0.045 * Math.sin(0.23 * t) + 0.03 * pose[5]),
      sway * live * (0.12 * Math.sin(0.15 * t + v[4]) + 0.035 * pose[4]),
      sway * live * 0.03 * Math.sin(0.13 * t),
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
    const out = ease(clamp((age + (dive ? 0 : fraction / 30) - 1.6) / 9));
    let half = Math.exp(mix(near, Math.log(whole), out));
    half = Math.exp(mix(Math.log(half), Math.log(0.6 * Math.min(1, 0.6 + 0.4 * room)), ease(see)));
    half = Math.exp(mix(Math.log(half), Math.log(floor), k * k * (3 - 2 * k)));
    // Reduced motion comes less close.
    const near_ = ease(mix(zoomed, zoom, fraction)) * (still ? 0.7 : 1);
    half = Math.exp(mix(Math.log(half), Math.log(Math.min(half, 1.75 * room)), near_));
    // And the view never stops creeping in on the eye.
    half *= 1 - 0.2 * strain * (still ? 0.5 : 1);
    const q = clamp((half - floor) / (whole - floor)),
      sway = smooth(0.1, 0.6, q);
    const inside = !dive && open > 0.01 && paid;
    const other = dive ? next() : inside && !paid.grand ? next() : null;
    for (const one of heads) {
      one.group.visible = one === now || one === other;
      const wink = one.blink < 1.2 ? Math.sin((Math.PI * one.blink) / 1.2) ** 2 : 0;
      const mine = one === now;
      const round = mine ? Math.max(smooth(0, 0.35, k), smooth(0.1, 0.7, see), open) : 0;
      // The pinhole quivers; then the pupil takes nearly the whole eye.
      const tense = mine ? pinch : 0;
      const squeeze = mine ? strain : 0;
      let pupil = mix(mix(one.wide, 0.13, tense), 0.035, squeeze);
      // The quiver gets finer as the hole closes.
      if (!still)
        pupil +=
          0.022 * (1 - 0.65 * squeeze) * smooth(0.6, 1, tense) * (1 - w.foresight.pause[1]) * Math.sin(43 * w.time);
      let twin = pupil;
      if (mine && open > 0) {
        twin = mix(pupil, Math.min(pupil, 0.44), open);
        pupil = mix(pupil, 0.8 + 0.05 * Math.min(3, paid.times), open);
      }
      if (mine) now.pupil = pupil;
      const at = mine ? 1 - near_ : 1;
      one.own.eye.value.set(at * one.look[0], at * one.look[1], pupil, Math.max(wink * (mine ? 1 - near_ : 1), mine ? lid : 0));
      const ring = mine && after < 1.4 ? (1.4 - after) * smooth(0, 0.4, after) * live : 0;
      one.own.flare.value.set(after * 1.7, ring, twin);
      one.own.slit.value = one.i === 2 ? round : 0.4 + 0.6 * round;
      one.own.fire.value = fire;
      one.own.close.value = near_;
    }
    // Close up, the swaying head would make the whole picture swim.
    put(now.own, fx * q, fy * q, now.top, half, sway * (1 - 0.85 * near_));
    const nod = (now.own.roll.value = now.i === 1 ? mix(rolled, roll, fraction) * (1 - near_) : 0);
    now.own.port.value.set(0, 0, 9, 9);
    now.own.layer.value = 0;
    now.own.dim.value = 1;
    // The pupil on the glass.
    spot
      .set((1 - near_) * now.look[0] - neck[0], (1 - near_) * now.look[1] - neck[1], now.top)
      .applyAxisAngle(ahead, -nod)
      .add(shift)
      .applyMatrix4(now.own.place.value);
    const wide = (now.pupil * 0.985) / half;
    const port = (own, slit) =>
      own.port.value.set(spot.x / H, spot.y / H, wide * mix(0.4, 1, slit), wide * mix(1.6, 1, slit));
    if (other && !inside) {
      port(other.own, now.own.slit.value);
      other.own.layer.value = -0.5;
      other.own.dim.value = smooth(0.06, 0.4, k);
      const [x, y, size] = other.frame;
      put(other.own, x, y, other.top, (size * room * half) / floor, 1, [spot.x, spot.y]);
    } else if (other) {
      // Whole, in the pupil, and looking out of it: seen only through the pupil, which it pushes open.
      port(other.own, now.own.slit.value);
      other.own.layer.value = -0.5;
      other.own.dim.value = open;
      const [x, y, size] = other.frame;
      put(other.own, x, y, other.top, (size * 0.72 * half) / now.pupil, 0, [spot.x, spot.y]);
    }
    hall.group.visible = see > 0.2;
    if (inside && paid.grand) {
      // Who it has been looking at all along.
      hall.group.visible = true;
      port(hall.own, now.own.slit.value);
      hall.own.dim.value = open;
      hall.own.cheer.value = smooth(0.2, 1, after);
      hall.own.glow.value.copy(now.iris[0]);
      put(hall.own, 0, 0, 0, (4.3 * half) / now.pupil, 0, [spot.x, spot.y]);
    }
    if (see > 0.2) {
      port(hall.own, now.own.slit.value);
      hall.own.dim.value = smooth(0.25, 0.75, see);
      hall.own.cheer.value = cheer;
      hall.own.glow.value.copy(now.iris[0]);
      put(hall.own, 0, 0, 0, (5 * half) / 0.62, 0, [spot.x, spot.y]);
    }
  });
  w.hero = () => {
    if (dive || visit || zoom || age < 8) return null;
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
