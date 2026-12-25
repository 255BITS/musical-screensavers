// The stag of light, from its first step to its place in the stars. It walks by
// the gait network's walk (a horse's, there being no walking deer) and crouches,
// springs, bounds and lands by the leap network's deer (training/gait.md); where
// it goes is lampyris-course.js. The painted legs are read by the way covered. A
// hoof that is down stays where it came down on the ground, also in a turn: the
// leg is found from there. The rig has a swing at the hip and a fold at the knee.
import { clamp, mix, smooth, wrap } from '../../random.js';
import { uniform } from '../../world.js';
import { twoBone } from '../locomotion.js';
import { beats, flight, going, route, rowAt, skyward, strides } from './lampyris-course.js';

export { flight };

// The rig (lampyris-beasts.js): withers height, the pivot that rears it, and
// for each pair of legs the hip, the two bones down to the hoof, the hoof's
// place ahead of the hip when standing, the way the knee or hock points, and
// how far a leg folds up at most, with the hoof down and in the air.
const tall = 1.3,
  pivot = [-0.1, 0.95],
  hoof = 0.03,
  wide = 0.115;
const fore = {
  hip: [0.32, 0.9],
  a: 0.47,
  b: 0.402,
  ahead: 0.04,
  lean: 0.0997,
  side: 1,
  least: 0.6,
  tuck: 0.64,
};
const hind = {
  hip: [-0.55, 0.9],
  a: 0.42,
  b: 0.455,
  ahead: -0.07,
  lean: -0.154,
  side: -1,
  least: 0.62,
  tuck: 0.9,
};
// Rig legs are right and left fore, right and left hind; the networks' LH LF RH RF.
const order = [3, 1, 2, 0];
// The phase of the walk at which all four hoofs are down.
const square = 0.185;
// How much higher than a horse on a hard road it lifts its hoofs, in grass.
const lifted = 1.7;
// It steps this much shorter than the horse, whose shoulder slides where the
// rig's hip is fixed.
const step = 0.66;
// Where its hoofs stand ahead of their places when it stands at ease, and when it
// has brought its hind legs under it for the leap.
const rest = [0.03, -0.04, -0.03, 0.05],
  under = [0.03, -0.04, 0.2, 0.27];
// It stops between us and its stars, at this part of the way to them, where it
// covers them exactly: so it need not run off into the distance. The eye is
// about there by then; what is missing is made up on the last leap.
const part = 0.46,
  lookout = [0.6, 8.95, -16.6];
// The fastest a joint turns, in radians a second.
const quick = 17;
const near = (a, b) => wrap(b - a + Math.PI, 2 * Math.PI) - Math.PI;
const ease = (dt, tau) => -Math.expm1(-dt / tau);

// The swing at the hip and the fold at the knee that put a hoof at [ax, ay] from
// the hip.
function bend(bone, ax, ay) {
  const { hip, a, b, side, lean } = bone,
    at = [hip[0] + ax, hip[1] + ay],
    bent = twoBone(hip, at, a, b, side),
    // the skin of the thigh tears if it is swung further back: the shank goes on
    first = clamp(bent.first, side > 0 ? -1.6 : -1, 1.6),
    second =
      first === bent.first ? bent.second : Math.atan2(ax - a * Math.sin(first), -ay - a * Math.cos(first)),
    fold = side > 0 ? lean + first - second : second - first - lean;
  return [first, clamp(fold, 0, 1.9)];
}
// The same for a hoof at [x, y] (rig units, from the ground) with the body
// raised by `rise` and pitched by `pitch`.
function reach(bone, x, y, rise, pitch) {
  const dx = x - pivot[0],
    dy = y - rise - pivot[1],
    c = Math.cos(pitch),
    s = Math.sin(pitch),
    ax = pivot[0] + c * dx + s * dy - bone.hip[0],
    ay = pivot[1] - s * dx + c * dy - bone.hip[1],
    out = Math.max(1, (bone.least * (bone.a + bone.b)) / Math.max(0.05, Math.hypot(ax, ay)));
  return bend(bone, out * ax, out * ay);
}
// A leg in the air as it was painted: which way it points from its hip, and how
// far it is drawn up. The fawn's go up into what on these lines is a knot. high:
// of the hip over the ground; up: of the painted hoof.
function carried(bone, { way, drawn }, up, pitch, high) {
  const long = mix(bone.tuck, 0.995, smooth(0.35, 1, drawn)) * (bone.a + bone.b),
    to = clamp(way, -0.95, 1.45),
    most = (y) => (high - hoof - y) / Math.max(0.1, Math.cos(to)),
    out = Math.min(long, Math.max(0.5, most(0)), Math.max(bone.tuck * (bone.a + bone.b), most(0.8 * up)));
  return bend(bone, out * Math.sin(to - pitch), -out * Math.cos(to - pitch));
}
// How high the body can be over a hoof x ahead of the hip and y above the
// ground, for the leg to be all but straight.
const over = (bone, x, y) =>
  y +
  hoof -
  bone.hip[1] +
  Math.sqrt(Math.max(0.3, (0.998 * (bone.a + bone.b)) ** 2 - (x - bone.hip[0]) ** 2));
// The least of some numbers, without a corner.
const least = (list, soft) => -soft * Math.log(list.reduce((sum, v) => sum + Math.exp(-v / soft), 0));

// Part of the way from one painted pose to another.
function between(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    front: mix(a.front, b.front, k),
    rear: mix(a.rear, b.rear, k),
    head: mix(a.head, b.head, k),
    legs: a.legs.map((l, i) => {
      const m = b.legs[i],
        out = { down: k < 0.5 ? l.down : m.down };
      for (const key of ['x', 'y', 'way', 'drawn']) out[key] = mix(l[key] ?? m[key], m[key], k);
      return out;
    }),
  };
}

export class StagLegs {
  constructor(gaits, herald) {
    this.herald = herald;
    this.size = herald.size;
    const withers = tall * this.size;
    this.walker = gaits.walker({ animal: 'deer', gait: 'walk', withers, seed: 5, phase: square });
    this.leaper = (length) => gaits.leaper({ animal: 'deer', withers: 1, seed: 5, length });
    // It leans into its turns; the rig takes it from here (lampyris-beasts.js).
    this.bank = uniform(0);
    for (const { material } of [herald.dust, herald.strokes, herald.twin.body, herald.twin.eyes])
      material.uniforms.bank = this.bank;
    this.reset();
  }
  reset() {
    this.act = null;
    this.landed = [];
  }

  // Lays the whole act out: when it bows and leaps, and the figure of stars.
  // hand: 1 goes right. at: where it bows. ground(x, z): height of the meadow.
  // eye: the camera's place, live.
  plan({ hand, at, bends, leaps, stars, ground, eye }) {
    const { length } = this.walker.real.now,
      stride = step * length * tall * this.size,
      walk = strides({ count: 5, stride, from: 0.7, to: 0, turn: [0.3, 0.98], ends: 0.3 }),
      away = strides({ count: 2, stride, from: 0, to: route.ways[0], turn: [0, 0.9], ends: 0.35, full: 0.6 }),
      x = hand * at[0],
      z = at[1],
      from = [x + away.end[0], 0, z + away.end[1]],
      { place, foot } = stars.own,
      size = part * place.value.w;
    this.leap = this.leaper(route.long);
    const heights = [...route.steps, 0],
      sizes = [...route.sizes, size];
    heights[1] = Math.max(0, ground(hand * 3, -23));
    // How high each is thrown, in withers: enough to come down on the next ground.
    this.thrownTo = route.ways.map((_, i) =>
      Math.max(0.55, (0.36 * (heights[i + 1] - heights[i])) / (tall * mix(sizes[i], sizes[i + 1], 0.5))),
    );
    this.thrownTo[route.ways.length - 1] = 0.6;
    const end = this.thrown(this.stretch(this.leap.ahead(beats.held)), route.ways.length - 1),
      rise = ((end.front + end.rear) / 2) * tall;
    // Where it stops, seen from an eye.
    this.goal = ([ex, ey, ez]) => [
      mix(ex, hand * place.value.x, part),
      mix(ey, foot.value, part) - rise * size,
      mix(ez, place.value.y, part),
    ];
    const run = skyward(this.leap, { from, tall, size, to: this.goal(lookout), ground: heights[1] });
    const star = hand > 0 ? place.value.z : Math.PI - place.value.z;
    const off = Math.atan2(run[9].z - run[0].z, run[9].x - run[0].x);
    this.act = { hand, x, z, bends, leaps, walk, away, run, star, off, begin: 2.3 };
    this.heading = walk.at(0).way;
    this.feet = this.last = this.level = null;
    this.lean = this.look = this.still = 0;
    this.eye = eye;
    this.nose = null;
    this.landed.length = 0;
    return this.act;
  }

  // The leap at a progress, as the walk's poses are.
  leapt(p) {
    const { legs, front, rear, head } = this.leap.pose(p);
    return {
      legs: legs.map((l, i) => {
        const up = i % 2 ? 0.75 + front : 0.8 + rear;
        return {
          ...l,
          way: Math.atan2(l.x, Math.max(0.2, up - l.y)),
          drawn: Math.hypot(l.x, up - l.y) / 0.8,
        };
      }),
      front,
      rear,
      head: Math.atan2(head[1], head[0]),
    };
  }
  // The body goes as something thrown does: up from where the push ended and down
  // onto its fore feet, which give. (On the plates the fawn is never seen to come
  // down: the painted trunk is still high when the fore hoofs are on the ground.)
  thrown(a, bound) {
    const { leap } = this,
      [off, down, again] = [beats.off, beats.down, beats.again].map((p) => leap.ahead(p)),
      pose = this.leapt(leap.progressAt(a));
    if (a <= off) return pose;
    const from = this.leapt(beats.off),
      start = (from.front + from.rear) / 2,
      u = (a - off) / (down - off),
      met = clamp((a - down) / (again - down)),
      high =
        u < 1
          ? mix(start, 0.02, u) + 4 * this.thrownTo[bound] * u * (1 - u)
          : mix(0.02, -0.07, Math.sin((Math.PI / 2) * met)),
      by = high - (pose.front + pose.rear) / 2,
      // the croup comes down last
      tip = 0.04 * Math.sin(Math.PI * clamp((a - down + 0.4) / (again - down + 0.4)));
    pose.front += by - tip;
    // It does not go down on its knees.
    if (a > down) pose.front = Math.max(pose.front, -0.08);
    pose.rear += by + tip;
    pose.legs = pose.legs.map((l, i) =>
      l.down ? l : { ...l, y: Math.max(0, l.y + by + (i % 2 ? -tip : tip)) },
    );
    return pose;
  }
  // The last leap is held at its fullest stretch, as the old atlases draw a stag.
  stretch(a) {
    const full = this.leap.ahead(0.235),
      soft = 0.3,
      over = a - full + soft;
    return over > 0 ? full - soft * Math.exp(-over / soft) : a;
  }
  bounding({ bound, a }) {
    const { leap } = this;
    if (bound === this.act.run.at(-1).bound) a = this.stretch(a);
    const now = this.thrown(a, bound);
    if (!bound) {
      // It springs from standing, off both hind legs.
      const push = leap.progressAt(a) < beats.off,
        deep = mix(0.68, 1, smooth(0, 0.4, a));
      now.front *= deep;
      now.rear *= deep;
      now.legs = now.legs.map((l, i) => (i % 2 || !push ? l : { ...l, y: 0, down: true }));
      return now;
    }
    // The end of one leap is the beginning of the next.
    const again = leap.ahead(beats.again),
      over = leap.ahead(1) - again;
    return a < over ? between(this.thrown(again + a, bound - 1), now, smooth(0, over, a)) : now;
  }
  walking(cycles, short) {
    const stride = this.walker.real.now,
      { legs, front, rear } = stride.pose(square + cycles);
    return {
      front: front * smooth(0.3, 0.8, short),
      rear: rear * smooth(0.3, 0.8, short),
      head: 0.32,
      legs: legs.map((l) => ({
        x: l.x * step * short,
        y: mix(0.5, 1, short) * (lifted * l.y + 0.03 * (1 - Math.exp(-l.y / 0.01))),
        down: l.down,
      })),
    };
  }

  // The place of a hoof along the body when it stands.
  stood(i, stand) {
    const { hip, ahead } = i < 2 ? fore : hind;
    return hip[0] + ahead + stand[i];
  }

  // Where it is and what its body does at a time of the act.
  at(t) {
    const { act } = this,
      { bends, leaps, walk, away, run, x, z } = act;
    if (t < leaps - 1.1) {
      const second = t > bends + 1,
        path = second ? away : walk,
        k = second
          ? going((t - bends - 2.8) / (leaps - 1.1 - bends - 2.8), 0.25)
          : going((t - act.begin) / (bends - 0.2 - act.begin)),
        p = path.at(k),
        [ox, oz] = second ? [0, 0] : walk.end;
      return {
        place: [x + p.x - ox, 0, z + p.z - oz],
        way: p.way,
        size: this.size,
        pose: this.walking(p.cycles, p.short),
        still: k <= 0 || k >= 1,
        stand: rest,
        give: 0.04,
        climb: 0,
      };
    }
    const s = t - leaps,
      row = rowAt(run, s),
      stood = this.walking(1, 0.3),
      way = (() => {
        const p = rowAt(run, s - 0.03),
          q = rowAt(run, s + 0.03);
        const free = Math.hypot(q.x - p.x, q.z - p.z) > 0.02;
        return free ? Math.atan2(q.z - p.z, q.x - p.x) : s < 0 ? act.off : act.star;
      })(),
      // Down on its haunches, and there it waits a moment.
      g = smooth(-0.95, -0.45, s);
    const { bound, a } = row,
      last = bound === run.at(-1).bound,
      off = this.leap.ahead(beats.off),
      down = this.leap.ahead(last ? beats.held : beats.down),
      air = clamp((a - off) / (down - off)),
      b = rowAt(run, s + 0.05),
      climb = Math.atan2(b.y - row.y, Math.max(0.05, Math.hypot(b.x - row.x, b.z - row.z)));
    // Among the stars it comes round to where they look.
    const home = last ? smooth(0.25, 1, a / down) : 0,
      goes = s < 0 ? mix(away.at(1).way, way, smooth(-0.9, 0, s)) : way;
    const place = [row.x, row.y, row.z];
    if (last && this.eye) {
      const { x: ex, y: ey, z: ez } = this.eye,
        [was, now] = [this.goal(lookout), this.goal([act.hand * ex, ey, ez])],
        k = smooth(0, 1, a / down);
      for (let i = 0; i < 3; i++) place[i] += k * (now[i] - was[i]);
    }
    return {
      place,
      way: goes + near(goes, act.star) * home,
      size: row.size,
      pose: between(stood, this.bounding(row), g),
      still: s < -0.35,
      stand: under,
      give: 0.07,
      climb:
        clamp(0.5 * climb, -0.1, 0.18) *
        (last ? smooth(0, 0.3, air) * smooth(1.1, 0.4, air) : smooth(0, 0.3, air) * smooth(1, 0.65, air)),
      row,
    };
  }

  // One step of time: the body, then the hoofs, then what lags behind them.
  step(t, dt) {
    const { act } = this,
      { hand } = act,
      now = this.at(t),
      { place, size, pose } = now;
    const was = this.heading;
    this.heading += near(this.heading, now.way) * (dt > 0 ? ease(dt, 0.09) : 0);
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading),
      gone = this.last ? Math.hypot(place[0] - this.last[0], place[2] - this.last[2]) : 0,
      speed = dt > 0 ? gone / dt : 0;
    this.last = place;
    this.landed.length = 0;
    const first = !this.feet;
    this.feet ??= order.map(() => ({ down: false, off: 0, y: 0, x: 0, bent: null, late: [0, 0] }));
    const { still, stand } = now;
    // It stops with its feet apart, and brings them under it one by one.
    if (!still || first) this.stepping = null;
    else if (!this.stepping) {
      const i = (stand === under ? [2, 3] : [2, 3, 1, 0]).find(
        (k) => Math.abs(this.feet[k].x - this.stood(k, stand)) > 0.06,
      );
      if (i !== undefined)
        this.stepping = { i, from: this.feet[i].x, at: 0, long: stand === under ? 0.2 : 0.36 };
    }
    const moved = this.stepping;
    if (moved && (moved.at += dt / moved.long) >= 1) this.stepping = null;
    order.forEach((from, i) => {
      const bone = i < 2 ? fore : hind,
        leg = { ...pose.legs[from] };
      if (still) {
        const up = moved?.i === i && moved.at < 1,
          x = this.stood(i, stand);
        leg.down = !up;
        leg.x = ((up ? mix(moved.from, x, smooth(0, 1, moved.at)) : x) - bone.hip[0] - bone.ahead) / tall;
        leg.y = up ? 0.07 * Math.sin(Math.PI * moved.at) : 0;
        if (up) this.feet[i].off = 0;
      }
      pose.legs[from] = leg;
      const side = i % 2 ? -wide : wide,
        foot = this.feet[i],
        x = bone.hip[0] + bone.ahead + leg.x * tall;
      const over = (at) => [place[0] + size * (c * at - s * side), place[2] + size * (s * at + c * side)];
      if (leg.down) {
        if (!foot.down) {
          foot.at = over(foot.x || x);
          if (!first && speed > 0.3) this.landed.push([hand * foot.at[0], foot.at[1]]);
        }
        // Back along the body, as far as the body has gone on.
        const [dx, dz] = [(foot.at[0] - place[0]) / size, (foot.at[1] - place[2]) / size];
        foot.x = c * dx + s * dz;
        foot.off = foot.x - x;
        foot.y += (0 - foot.y) * ease(dt, 0.02);
      } else {
        foot.off *= Math.exp(-gone / size / (0.3 * tall) - 3 * dt);
        foot.x = x + foot.off;
        foot.y += (leg.y * tall - foot.y) * ease(dt, 0.03);
      }
      foot.down = leg.down;
    });

    // Its legs carry it all but straight: walking it rises over each of them and
    // sinks as far as the two that share the weight have to spread.
    const ends = [
        [fore, pose.front, 0],
        [hind, pose.rear, 2],
      ].map(([bone, high, i]) => {
        const most = [0, 1].map((k) =>
          Math.max(-now.give, over(bone, this.feet[i + k].x, this.feet[i + k].y)),
        );
        return least([high * tall, ...most], 0.002);
      }),
      level = this.level ?? ends;
    this.level = ends.map((v, i) => level[i] + (v - level[i]) * ease(dt, 0.04));
    const [front, rear] = this.level,
      rise = (front + rear) / 2,
      pitch = Math.atan2(front - rear, fore.hip[0] - hind.hip[0]);
    const limbs = { gait: [], fold: [], rise, pitch: pitch + now.climb };
    this.feet.forEach((foot, i) => {
      const bone = i < 2 ? fore : hind,
        leg = pose.legs[order[i]],
        stands = foot.down || leg.way === undefined || still,
        high = pivot[1] + rise + Math.sin(pitch) * (bone.hip[0] - pivot[0]) + bone.hip[1] - pivot[1],
        goal = stands
          ? reach(bone, foot.x, hoof + foot.y, rise, pitch)
          : carried(bone, leg, foot.y, pitch, high);
      // From one to the other no faster than muscle and sinew.
      foot.bent ??= goal;
      if (stands !== foot.held) foot.late = goal.map((v, k) => foot.bent[k] - v);
      foot.held = stands;
      foot.late = foot.late.map((v) => v * Math.exp(-dt / 0.06));
      foot.bent = goal.map((v, k) => {
        const by = stands ? v + foot.late[k] - foot.bent[k] : (v - foot.bent[k]) * ease(dt, 0.06);
        return foot.bent[k] + clamp(by, -quick * dt, quick * dt);
      });
      [limbs.gait[i], limbs.fold[i]] = foot.bent;
    });

    // It leans into a turn as far as its speed asks, looks where it is going to
    // go, and its head comes after the body as it rises and falls.
    const soon = this.at(t + 0.45).way,
      turning = dt > 0 ? near(was, this.heading) / dt : 0;
    const pull = (turning * speed) / (11 * size);
    this.lean += (clamp(0.8 * Math.atan(pull), -0.34, 0.34) - this.lean) * ease(dt, 0.14);
    this.look += (clamp(0.9 * near(this.heading, soon), -0.6, 0.6) - this.look) * ease(dt, 0.2);
    const run = smooth(act.leaps - 0.5, act.leaps + 0.3, t),
      carry = 0.7 * (pose.head - 0.32) - 0.55 * limbs.pitch - 0.16 * run - 3 * (1 - run) * pose.front;
    this.nose ??= carry;
    this.nose += (carry - this.nose) * ease(dt, 0.11);
    const bow = smooth(act.bends, act.bends + 1.3, t) * smooth(act.bends + 3.2, act.bends + 2.2, t);

    const at = (this.place = [hand * place[0], place[1], place[2]]),
      { herald } = this,
      heading = hand > 0 ? this.heading : Math.PI - this.heading;
    herald.pose({ ...limbs, pitch: 0 }, 0, 0, bow, at, heading, size, limbs.pitch);
    const { nod } = herald.own;
    nod.value.x += this.nose * (1 - bow);
    nod.value.y += 0.6 * this.nose * (1 - bow);
    nod.value.w += -hand * this.look * (1 - bow) - 0.2 * run * (1 - bow);
    // Standing, it shifts its weight from side to side.
    this.still += ((still ? 1 : 0) - this.still) * ease(dt, 0.5);
    this.bank.value = hand * (this.lean + 0.014 * this.still * Math.sin(0.9 * t));
    this.now = size;
    return bow;
  }

  // How far to the side the camera follows it: not to where the meadow ends.
  get side() {
    const [x, y, z] = this.place;
    return [this.act.hand * Math.max(-7.2, this.act.hand * x), y, z];
  }
  // The middle of it a moment from now, for the camera.
  middle(t) {
    const r = rowAt(this.act.run, t - this.act.leaps);
    return [this.act.hand * r.x, r.y + 1.5 * r.size, r.z];
  }

  // When and where its hoofs strike in the bounds: [x, y, z, size, seconds
  // after it left]. Two for each landing.
  strikes() {
    const { act, leap } = this,
      out = [];
    for (const [p, ahead] of [
      [beats.down, 0.75],
      [beats.again - 0.04, 0.05],
    ])
      for (const r of act.run)
        if (
          r.bound < act.run.at(-1).bound &&
          r.a >= leap.ahead(p) &&
          !out.some((o) => o[5] === r.bound + p)
        ) {
          const next = rowAt(act.run, r.t + 0.02),
            way = Math.atan2(next.z - r.z, next.x - r.x);
          out.push([
            act.hand * (r.x + ahead * r.size * Math.cos(way)),
            r.y,
            r.z + ahead * r.size * Math.sin(way),
            r.size,
            r.t,
            r.bound + p,
          ]);
        }
    return out;
  }
}
