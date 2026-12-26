import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { Homecoming } from './calyx-home.js';
import { OPEN, RARE, SPREAD, each, flock, rings, visitor } from './calyx-tale.js';

// Where every petal, bird and chick is and how it is bent. One row of a small
// texture for each: six cells about the whole, then its spine from the root
// of the petal or the tail to the tip or the beak.
export const knots = 24;
export const cells = 6;
export const cast = flock + 1;
export const pond = -0.97;
const { sin, cos, PI, atan2, hypot, floor, abs, min, max } = Math;
const wrap = (a) => atan2(sin(a), cos(a));
const middle = Math.round(0.45 * (knots - 1));

// Places in the picture: across, up, and how far away compared to the flower.
const stations = [
  [-0.66, 0.42, 1.05],
  [-0.36, 0.08, 0.8],
  [0.7, 0.04, 0.8],
  [-0.68, -0.34, 0.86],
  [0.36, 0.52, 1.35],
  [0.62, -0.48, 0.82],
  [0.14, -0.6, 0.92],
  [0.7, 0.56, 1.12],
];

// The great flower in the sky has five petals. Each row: how many birds, how far
// out, how much farther in the middle of a petal, how far each leans toward us,
// how large it is.
const rows = [
  [20, 4.5, 0.72, 0.2, 0.74],
  [15, 3.25, 0.5, 0.4, 0.68],
  [5, 2.1, 0, 0.55, 0.86],
];
const aloft = 19.5;
const [axisF, axisU, axisZ, out, up, right] = Array.from({ length: 6 }, () => new T.Vector3());
const seenAt = new T.Vector3();
const frame = new T.Matrix4(),
  pose = new T.Quaternion(),
  goal = new T.Quaternion(),
  euler = new T.Euler();

// Before a great moment the lily shuts into a bud and leans; on the stroke it
// opens flat, from the middle, or round and round, or every other petal.
export class Bud {
  constructor() {
    this.shut = this.weight = this.power = this.was = 0;
    this.age = 9;
    this.times = this.kind = this.struck = 0;
    this.grand = this.seen = false;
    // The kind of opening, the returns and grand: of the coming and the paid.
    this.way = [0, 0, false];
    this.next = [0, 0, false];
  }
  step(dt, f, rare) {
    this.was = this.shut;
    this.age += dt;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      // Only what had begun to shut can open.
      if (this.shut > 0.2) {
        this.age = 0;
        this.power = Math.min(1, 1.15 * this.shut);
        for (let i = 0; i < 3; i++) this.way[i] = this.next[i];
      }
      this.seen = false;
    }
    let want = 0;
    if (f.until < 5) {
      // Seen too late, it only stirs.
      if (!this.seen) this.weight = smooth(0.8, 2.4, f.until);
      this.seen = true;
      this.next[0] = f.pick('garden', 3);
      this.next[1] = f.times;
      this.next[2] = f.grand;
      want = this.weight * smooth(5, 1.5, f.until);
    } else this.seen = false;
    // In a silence it holds its breath, half shut.
    want = Math.max(want, 0.55 * f.pause[0], 0.7 * f.pause[1], 0.08 * f.pause[3]);
    if (rare) want = 0;
    const down = this.age < 3.2 ? 0.12 + 0.3 * smooth(0, 1, this.age) : 0.6;
    this.shut += clamp(want - this.shut, -down * dt, 1.3 * dt);
  }
  // How far the petal at this seat and ring is flung open.
  flung(stay, ring) {
    if (this.age > 9) return 0;
    const [kind, times] = this.way;
    const late = kind === 1 ? 0.06 * stay : kind === 2 ? 0.3 * (stay % 2) : 0;
    const a = this.age - late - 0.16 * (1 - ring);
    if (a <= 0) return 0;
    const hold = 3.4 + 0.7 * Math.min(2, times);
    return this.power * smooth(0, 3.2, a) * (1 - smooth(hold, hold + 3.2, a));
  }
}

export class Flight {
  constructor(tale, rng, sample, moon, approaches) {
    this.tale = tale;
    this.moon = moon;
    this.bud = new Bud();
    this.home = new Homecoming(approaches);
    this.swell = this.push = 0;
    this.box = null;
    this.birds = Array.from({ length: flock + 1 }, (_, i) => {
      const v = sample(i % 2);
      const ring = i === visitor ? 0 : floor(i / each) / (rings - 1);
      const j = i % each;
      return {
        i,
        ring,
        v,
        seat: ((j + 0.5 * (floor(i / each) % 2)) * TAU) / each,
        size:
          i === visitor
            ? 0.84
            : clamp(0.95 + 0.17 * v[0] + 0.14 * (rng() - 0.5), 0.74, 1.2) * (1 - 0.3 * ring),
        big: 1 + 0.05 * v[1],
        rate: TAU * (1.75 + 0.5 * rng()),
        spot: j,
        side: rng() < 0.5 ? -1 : 1,
        at: [0, 0, 0],
        go: [0, 0, 0],
        yaw: 0,
        roll: 0,
        pitch: 0.7,
        nod: 0,
        amp: 1,
        phase: TAU * rng(),
        ready: 0,
        // How far it has taken its place in the great flower.
        show: 0,
        aloft: rows[i < 20 ? 0 : i < 35 ? 1 : 2][4],
        face: new T.Quaternion(),
        // The middle of what is drawn, and where that was while it was a petal.
        mid: new T.Vector3(),
        nest: null,
      };
    });
    for (const b of this.birds) this.sit(b);
    const guest = this.birds[visitor];
    guest.at = [3.4, 1.8, -2.6];
    this.last = this.birds.map((b) => this.keep(b));
    this.data = new Float32Array(cast * (cells + knots) * 4);
    this.map = new T.DataTexture(this.data, cells + knots, cast, T.RGBAFormat, T.FloatType);
    this.spine = new Float32Array(3 * knots);
    this.time = 0;
    this.gap = [0, 0, 0];
    // Where the tip of each petal is, as last drawn.
    this.tips = this.birds.map(() => new T.Vector3());
  }
  // A petal gives (amount above 0) or springs up (below): the time course of a
  // recorded knock.
  dip(i, amount) {
    const b = this.birds[i];
    if (!this.touch) return;
    b.gave = this.touch.knock(i, { vn: 0.8, size: 1, g: 9, slow: 1.3 }, b.gave);
    b.gaveAt = this.time;
    b.give = amount * (this.touch.calm ? 0.4 : 1);
  }
  gives(b) {
    if (!b.gave) return 0;
    const k = (this.time - b.gaveAt) / b.gave.duration;
    if (k >= 1 || k <= 0) return 0;
    const x = k * 47,
      j = Math.min(46, floor(x));
    return b.give * mix(b.gave.course[4 * j], b.gave.course[4 * j + 4], x - j);
  }
  sit(b) {
    b.at = [1.1 * cos(b.seat), -0.35 + 0.5 * b.ring, 1.1 * sin(b.seat)];
    b.go = [0, 0, 0];
    b.yaw = b.seat;
    b.show = 0;
  }
  keep({ at, yaw, roll, pitch, nod, amp, phase, show, face }) {
    return { at: [...at], yaw, roll, pitch, nod, amp, phase, show, face: face.clone() };
  }
  // The birds are petals once more, high up, and the moon is the heart. Rows
  // turn against each other and open on a beat.
  bloom(b, camera) {
    const { moon, rareAge: age, swell } = this;
    let n = b.i,
      row = 0;
    while (n >= rows[row][0]) n -= rows[row++][0];
    const [many, far, petal, lean] = rows[row];
    const open = smooth(1.8 - 0.5 * row, 4.6 - 0.5 * row, age);
    const seat = (n * TAU) / many;
    const a = seat + PI / 2 + 0.1 * age;
    const r = (far + petal * cos(5 * seat)) * mix(0.8, 1, open) + (0.3 - 0.08 * row) * swell;
    const tilt = mix(1.1, lean, open) - 0.22 * swell;
    right.set(-moon.z, 0, moon.x).normalize();
    up.crossVectors(right, moon);
    out.copy(right).multiplyScalar(cos(a)).addScaledVector(up, sin(a));
    // Along the body, and its back, which is turned to us.
    axisF.copy(out).multiplyScalar(cos(tilt)).addScaledVector(moon, -sin(tilt));
    axisU.copy(moon).multiplyScalar(-cos(tilt)).addScaledVector(out, -sin(tilt));
    const at = camera.position
      .clone()
      .addScaledVector(moon, aloft + 0.4 * row)
      .addScaledVector(out, r);
    // The body rises from its own axis by the pitch it is drawn with.
    const pitch = 0.5;
    out.copy(axisF);
    axisF.multiplyScalar(cos(pitch)).addScaledVector(axisU, -sin(pitch));
    axisU.multiplyScalar(cos(pitch)).addScaledVector(out, sin(pitch));
    b.face.setFromRotationMatrix(frame.makeBasis(axisF, axisU, axisZ.crossVectors(axisF, axisU)));
    return {
      at: at.toArray(),
      yaw: b.yaw,
      pitch,
      nod: -0.4,
      amp: 0.8,
      stiff: 2.4 + 0.25 * row,
      beat: 11.5 * this.time + 0.8 * row,
    };
  }
  // A place in the picture, in the world, well above the water.
  station(camera, [x, y, far], reach) {
    const up = Math.tan((camera.fov * PI) / 360);
    const e = camera.matrixWorld.elements;
    const wide = camera.aspect;
    const d = [0, 1, 2].map((k) => e[k] * x * up * wide + e[4 + k] * y * up - e[8 + k]);
    let l = far * reach;
    const { position: p } = camera;
    if (p.y + d[1] * l < 0.25) l = (0.25 - p.y) / min(-1e-3, d[1]);
    return [p.x + d[0] * l, p.y + d[1] * l, p.z + d[2] * l];
  }
  // Two of them change places.
  swap(n) {
    const a = this.birds[n % each],
      b = this.birds[(n * 3 + 5) % each];
    [a.spot, b.spot] = [b.spot, a.spot];
  }
  there = (i) => {
    const b = this.birds[i];
    return b.ready > 0.25;
  };
  // No bird flies across writing. box: left, foot, right, top in the picture.
  // Returns how far a bird at this place reaches into it (in half heights of the
  // picture) and the shortest way out, in the world.
  intrudes(at, size, camera, spare) {
    const p = seenAt.fromArray(at).applyMatrix4(camera.matrixWorldInverse);
    const deep = -p.z;
    if (deep < 0.5) return null;
    const half = deep * Math.tan((camera.fov * PI) / 360),
      wide = camera.aspect,
      r = (0.75 * size) / half + spare,
      x = p.x / half,
      y = p.y / half;
    const [x0, y0, x1, y1] = this.box;
    const ways = [
      [y1 + r - y, 0, 1],
      // Under the writing are the controls: round it or over it, sooner.
      [(y - (y0 - r)) * 1.6, 0, -1],
      [x - (x0 * wide - r), -1, 0],
      [x1 * wide + r - x, 1, 0],
    ];
    let least = ways[0];
    for (const way of ways) if (way[0] < least[0]) least = way;
    if (least[0] <= 0) return null;
    const e = camera.matrixWorld.elements,
      [deepest, i, j] = least;
    return {
      by: j < 0 ? deepest / 1.6 : deepest,
      out: [i * e[0] + j * e[4], i * e[1] + j * e[5], i * e[2] + j * e[6]],
      half,
    };
  }
  // Where it wants to be, which way it looks, how upright it hangs.
  plan(b, now, camera, side) {
    const want = this.aim(b, now, camera, side);
    // On its way out of the flower it shows us its side.
    if (b.i < each && this.tale.awake[b.i] && this.tale.t[b.i] < 0.85)
      want.yaw = b.seat + 0.95 * (b.i === this.tale.hero ? side : b.side);
    return want;
  }
  aim(b, now, camera, side) {
    const { tale, time } = this;
    const { i, v } = b;
    const reach = hypot(camera.position.x, camera.position.y, camera.position.z);
    const t = time * 0.6 + 3 * i;
    const seat = i === visitor ? tale.hero * (TAU / each) : b.seat;
    if (!tale.awake[i] && (i < each || i === visitor)) {
      const r = 2.15 + 0.5 * (1 - clamp(b.ready * 3));
      return { at: [r * cos(seat), 0.18, r * sin(seat)], yaw: seat, pitch: 0.62, stiff: 3.4, home: true };
    }
    if (i >= each && i < visitor) {
      // The whole flower goes up like smoke, round and round.
      if (now[RARE] < 0.02 || tale.t[i] < 0.4 || !this.rare)
        return {
          at: [1.7 * cos(b.seat), 0.4, 1.7 * sin(b.seat)],
          yaw: b.seat,
          pitch: 0.8,
          stiff: 3,
          home: true,
        };
    }
    if (this.rare && i < visitor) return this.bloom(b, camera);
    if (i === visitor) return this.guest(b, now, camera, side, reach);
    if (tale.act === 'first' || (i === tale.hero && tale.act === 'odd')) {
      // Beside its own gap, seen from the side, and it looks back at it.
      const poke = tale.act === 'odd' ? clamp(4 * (tale.wait - 2.9)) * +(tale.sat === 1) : 0;
      const at = this.station(camera, [-side * mix(0.6, 0.5, poke), 0.02 + 0.03 * sin(2 * t), 0.8], reach);
      const to = [1.5 * cos(b.seat) - at[0], 1.5 * sin(b.seat) - at[2]];
      return { at, yaw: atan2(to[1], to[0]) - 0.35 * side, pitch: 0.55, nod: 0.25, stiff: 2.3 };
    }
    const s = stations[b.spot];
    // Hold stations at different heights. A single hovering bird samples
    // one recorded wingbeat, with a slower drift between feeding passes.
    const hover = sin(time * (1.17 + 0.08 * sin(i)) + 2.4 * i + v[2]);
    const at = this.station(
      camera,
      [
        s[0] + 0.05 * sin(t + v[1]),
        s[1] + 0.055 * hover + 0.075 * sin(b.seat * 3 + 0.4),
        s[2] * (1 + 0.05 * v[3]),
      ],
      reach,
    );
    const inward = atan2(-at[2], -at[0]);
    const across = abs(s[0]) < 0.5 ? 0.95 * -Math.sign(s[0]) : 0.3 * b.side;
    return { at, yaw: inward + across + 0.25 * sin(0.7 * t), pitch: 0.62 + 0.12 * v[4] - 0.13 * hover, stiff: 1.9 };
  }
  // The one that is always up. It drinks and backs off to see what goes on.
  guest(b, now, camera, side, reach) {
    const { tale, time } = this;
    const { act } = tale;
    const az = atan2(camera.position.z, camera.position.x);
    if (this.rare) {
      // It stays behind and minds the fire.
      const a = az + 1.15 * side;
      return { at: [1.7 * cos(a), 0.85 + 0.1 * sin(time), 1.7 * sin(a)], yaw: a + PI, pitch: 0.5, stiff: 2 };
    }
    if (act === 'fly' || act === 'wake' || act === 'turn') {
      const at = this.station(camera, [-0.06 * side, 0.6 + 0.04 * sin(time), 1.15], reach);
      return { at, yaw: atan2(-at[2], -at[0]) + 1.05 * side, pitch: 0.6, stiff: 2 };
    }
    const shut = smooth(0, 0.3, this.bud.shut);
    const sip = act === 'bloom' ? clamp(0.5 + 0.9 * sin(1.1 * time - 0.6)) * (1 - shut) : 0;
    const a = az + (act === 'bloom' ? 1.2 : 1.9) * side;
    // It stays out past the petals while they are shut.
    const r = mix(mix(act === 'bloom' ? 1.25 : 2.4, 0.55, sip), 3, shut);
    return {
      tip: [r * cos(a), mix(act === 'bloom' ? 1.6 : 1.2, 1.3, sip), r * sin(a)],
      yaw: a + PI,
      pitch: 0.5,
      nod: 0.25,
      stiff: 3,
    };
  }
  step(dt, now, camera, { side, rare, beat, hit }) {
    this.time += dt;
    const over = this.rare && !rare;
    this.rare = rare;
    this.push = beat && rare ? 1 : this.push * Math.exp(-dt * 2.4);
    this.swell += (this.push - this.swell) * -Math.expm1(-7 * dt);
    this.rareAge = rare ? (this.rareAge ?? 0) + dt : 0;
    const { birds, tale } = this;
    if (beat && ['fly', 'turn'].includes(tale.act)) this.swap((this.swaps = (this.swaps ?? 0) + 1));
    this.last = birds.map((b) => this.keep(b));
    if (over) this.home.leave(birds);
    this.home.tick(dt);
    for (const b of birds) {
      const t = tale.t[b.i];
      if (t === 0) {
        if (b.i !== visitor) this.sit(b);
        this.home.stop(b.i);
        b.ready = 0;
        continue;
      }
      const want = this.plan(b, now, camera, side);
      if (rare) this.home.stop(b.i);
      const homing = this.home.move(b, dt);
      if (homing) {
        this.come(b, homing, dt, t, hit);
        continue;
      }
      // Those who are out gather round the bud, and are blown back when it opens.
      const { shut } = this.bud,
        blown = this.bud.flung(0, 1);
      if (!want.home && !want.tip && !rare && shut + blown > 0) {
        const at = want.at,
          a = atan2(at[2], at[0]),
          near = 0.9 * shut,
          wide = 1 + 0.45 * blown;
        // A wide ring on the far side, so that none of them hides the flower.
        const cx = camera.position.x,
          cz = camera.position.z,
          far = Math.hypot(cx, cz) || 1,
          front = (cos(a) * cx + sin(a) * cz) / far,
          back = front + Math.abs(front);
        at[0] = mix(at[0], 4.4 * (cos(a) - (back * cx) / far), near) * wide;
        at[1] = mix(at[1], 3.3 + 0.4 * sin(b.i), near) + 0.5 * blown;
        at[2] = mix(at[2], 4.4 * (sin(a) - (back * cz) / far), near) * wide;
      }
      if (want.tip) {
        // Bring the end of the beak there, not the middle of the bird.
        const l = 1.03 * b.size,
          e = want.pitch - 0.3 - (want.nod ?? 0);
        want.at = [
          want.tip[0] - l * cos(want.yaw) * cos(e),
          want.tip[1] - l * sin(e),
          want.tip[2] - l * sin(want.yaw) * cos(e),
        ];
      }
      // Its goal is never in the writing, and it steers round well before it.
      const near_ = this.box && !want.home && this.intrudes(want.at, b.size, camera, 0.06);
      if (near_) want.at = want.at.map((p, k) => p + near_.out[k] * near_.by * near_.half);
      const { stiff } = want;
      const push = want.at.map((p, k) => stiff * stiff * (p - b.at[k]) - 2 * stiff * b.go[k]);
      // Keep apart, and do not fly through the flower. One that is up backs off
      // from a newcomer while that is still half a petal.
      for (const o of birds) {
        const u = tale.t[o.i];
        // Until it is wholly out of its petal it is drawn elsewhere than it flies.
        const coming = u < 0.97 && tale.awake[o.i];
        // The one that drinks keeps drinking, except to let a newcomer by.
        if (o === b || want.home || (want.tip && !coming)) continue;
        if (coming ? !(t >= 0.97 && u > 0.02) : u < 0.6) continue;
        const d = this.gap;
        for (let k = 0; k < 3; k++) d[k] = b.at[k] - (coming ? o.mid.getComponent(k) : o.at[k]);
        if (coming) {
          // Out of its way as we see it: across the picture more than in depth.
          const e = camera.matrixWorld.elements,
            across = d[0] * e[0] + d[1] * e[1] + d[2] * e[2],
            up = d[0] * e[4] + d[1] * e[5] + d[2] * e[6],
            deep = d[0] * e[8] + d[1] * e[9] + d[2] * e[10];
          const l = hypot(across, up, 0.35 * deep) + 1e-3;
          if (l < 3.6)
            for (let k = 0; k < 3; k++) push[k] += ((across * e[k] + up * e[4 + k]) / l) * (3.6 - l) * 17;
          continue;
        }
        const l = hypot(...d) + 1e-3,
          room = this.rare ? 0.9 : 2;
        if (l < room) for (let k = 0; k < 3; k++) push[k] += ((d[k] / l) * (room - l) * 9) / (1 + l);
      }
      // None flies into our faces.
      const eye = camera.position,
        close = hypot(b.at[0] - eye.x, b.at[1] - eye.y, b.at[2] - eye.z) + 1e-3;
      if (close < 3.6)
        for (let k = 0; k < 3; k++)
          push[k] += ((b.at[k] - eye.getComponent(k)) / close) * (3.6 - close) * 22;
      const r = hypot(b.at[0], b.at[2]);
      if (!want.home && !want.tip && r < 2 && b.at[1] < 1.5) push[1] += 9 * (1.5 - b.at[1]);
      if (want.home) this.settled(b, t);
      if (b.at[1] < 0) push[1] += 8 * -b.at[1];
      const close_ = this.box && t > 0.6 && this.intrudes(b.at, b.size, camera, 0.14);
      if (close_) for (let k = 0; k < 3; k++) push[k] += close_.out[k] * close_.by * close_.half * 14;
      const limit = min(1, 34 / (hypot(...push) + 1e-3));
      for (let k = 0; k < 3; k++) {
        b.go[k] += push[k] * limit * dt;
        b.at[k] += b.go[k] * dt;
      }
      // Whatever else moves it, it does not go in: it is turned along the edge.
      const inside = this.box && t > 0.6 && this.intrudes(b.at, b.size, camera, 0);
      if (inside) {
        const { out, by, half } = inside;
        const step = min(by * half, 1.3 * half * dt),
          into = min(0, b.go[0] * out[0] + b.go[1] * out[1] + b.go[2] * out[2]);
        for (let k = 0; k < 3; k++) {
          b.at[k] += out[k] * step;
          b.go[k] -= out[k] * into;
        }
      }
      const speed = hypot(b.go[0], b.go[2]);
      // At speed it looks where it goes. It backs into its seat.
      // Even on the way home or to a drink, until it is nearly there.
      const near = want.home || want.tip ? hypot(want.at[0] - b.at[0], want.at[1] - b.at[1], want.at[2] - b.at[2]) : 9;
      const swift = b.show > 0.5 ? 0 : smooth(1.1, 2.6, speed) * smooth(0.35, 1.3, near);
      const ahead = wrap(atan2(b.go[2], b.go[0]) - want.yaw) * swift;
      const turned = wrap(want.yaw + ahead - b.yaw);
      b.yaw += turned * -Math.expm1(-dt * (4 + 8 * swift));
      const lateral = -sin(b.yaw) * push[0] + cos(b.yaw) * push[2];
      const ease = (key, goal, rate) => (b[key] += (goal - b[key]) * -Math.expm1(-dt * rate));
      ease('roll', clamp(-0.05 * lateral * limit, -0.6, 0.6), 4);
      ease('pitch', mix(want.pitch, 0.18, swift), 4);
      ease('nod', want.nod ?? 0, 4);
      ease('amp', want.amp ?? 1 - 0.25 * swift, 3);
      b.phase += dt * b.rate * (1 + 0.06 * hit);
      const gone = hypot(want.at[0] - b.at[0], want.at[1] - b.at[1], want.at[2] - b.at[2]);
      ease('show', want.beat ? smooth(4, 0.8, gone) : 0, 2.6);
      // In the great flower they beat their wings as one.
      if (want.beat) b.phase += wrap(want.beat - b.phase) * -Math.expm1(-dt * 5) * b.show;
      b.ready = want.home && (b.ready || (gone < 0.42 && abs(turned) < 0.35)) ? b.ready + dt : 0;
    }
  }
  // Coming down, it has settled when its petal forms.
  settled(b, t) {
    if (t >= 0.3 || this.tale.before.t[b.i] < 0.3) return;
    this.dip(b.i, 0.24);
    const row = floor(b.i / each) * each;
    if (b.i < flock) for (const n of [1, each - 1]) this.dip(row + ((b.i + n) % each), 0.09);
  }
  // A bird on its way down from the flower in the sky.
  come(b, homing, dt, t, hit) {
    const ease = (key, goal, rate) => (b[key] += (goal - b[key]) * -Math.expm1(-dt * rate));
    // It keeps its place in the sky, facing us, until it is its turn.
    ease('show', homing.wait ? 1 : 0, homing.wait ? 1 : 5);
    if (!homing.wait) {
      b.yaw = homing.yaw;
      ease('pitch', homing.pitch, 6);
      ease('roll', homing.roll, 4);
    }
    ease('nod', 0, 4);
    ease('amp', 0.9, 3);
    b.phase += dt * b.rate * (1 + 0.06 * hit);
    b.ready = homing.ready ? max(b.ready + dt, 0.3) : 0;
    this.settled(b, t);
  }
  read(f, now, { az, clock, beats }) {
    const { tale, birds, data, last } = this;
    const spread = now[SPREAD],
      open = now[OPEN];
    for (const b of birds) {
      const { i, ring } = b,
        was = last[i];
      const t = mix(tale.before.t[i], tale.t[i], f);
      const k = smooth(0.12, 0.72, t),
        free = smooth(0.52, 1, t),
        wing = smooth(0.3, 0.86, t),
        lift = smooth(0.02, 0.4, t);
      const guest = i === visitor;
      const seat = guest ? (tale.hero * TAU) / each : b.seat;
      const pitch = mix(was.pitch, b.pitch, f),
        nod = mix(was.nod, b.nod, f);
      // A petal: an arc, steeper toward the heart.
      const stay = i % each;
      let fold =
        mix(
          mix(0.1, 1.32, ring ** 0.85) + (1 - open) * (1.05 - 0.75 * ring),
          mix(-0.04, 0.4, ring) + 0.06 * (stay % 2),
          spread,
        ) +
        0.025 * sin(0.6 * clock - 2 * ring + stay) +
        0.045 * beats[(stay + 2) % 12] +
        0.32 * lift;
      let bend =
        mix(mix(0.95, -0.3, ring), 0.5 - 0.2 * ring, spread) + 0.45 * (1 - open) + 0.25 * lift * (1 - k);
      let long = 2.35 * b.big * mix(1.12, 0.6, ring);
      if (!guest) {
        const shut = mix(this.bud.was, this.bud.shut, f),
          open_ = this.bud.flung(stay, ring);
        fold = mix(fold, mix(0.5, 1.45, ring), shut);
        bend = mix(bend, mix(1.6, 0.75, ring), shut);
        // The whole bud tips to one side of the picture.
        fold -= 0.4 * shut * cos(seat - az - PI / 2);
        fold = mix(fold, mix(-0.12, 0.62, ring), open_);
        bend = mix(bend, mix(0.12, -0.25, ring), open_);
        long *= 1 + 0.3 * shut + 0.16 * open_;
      }
      fold += this.gives(b);
      const show = mix(was.show, b.show, f),
        size = mix(b.size, b.aloft, show);
      const length = mix(long, 1.9 * size, k),
        d = length / (knots - 1);
      const { spine } = this;
      let x = 0,
        y = 0;
      for (let j = 0; j < knots; j++) {
        const s = j / (knots - 1);
        const petal = fold + bend * s;
        const bird =
          pitch + 0.3 * (1 - free) - 0.28 * (1 - smooth(0.05, 0.3, s)) - (0.62 + nod) * smooth(0.52, 0.7, s);
        const a = mix(petal, bird, k);
        if (j) {
          const h = (a + spine[3 * j - 1]) / 2;
          x += d * cos(h);
          y += d * sin(h);
        }
        spine.set([x, y, a], 3 * j);
      }
      const yaw = seat + wrap(was.yaw + wrap(b.yaw - was.yaw) * f - seat) * smooth(0.1, 0.5, t);
      // It slips out of its row before it lets go.
      const slip =
        0.12 + (i < each || guest ? 1.25 : 0.3) * smooth(0.2, 0.62, t) + 0.25 * spread * mix(this.bud.was, this.bud.shut, f);
      const root = [
        slip * cos(seat),
        -0.78 + 0.3 * ring * (1 - 0.6 * spread) + 0.3 * smooth(0.2, 0.62, t),
        slip * sin(seat),
      ];
      const cx = spine[3 * middle],
        cy = spine[3 * middle + 1];
      const at = b.at.map((p, n) => mix(was.at[n], p, f));
      pose.setFromEuler(euler.set(mix(was.roll, b.roll, f) * free, -yaw, 0, 'YXZ'));
      if (show > 0) pose.slerp(goal.slerpQuaternions(was.face, b.face, f), show);
      axisF.set(1, 0, 0).applyQuaternion(pose);
      axisU.set(0, 1, 0).applyQuaternion(pose);
      const from = [0, 1, 2].map((n) => at[n] - axisF.getComponent(n) * cx - axisU.getComponent(n) * cy);
      const o = root.map((p, n) => mix(p, from[n], free));
      o[1] += 0.25 * sin(PI * free);
      const endX = spine[3 * knots - 3],
        endY = spine[3 * knots - 2];
      this.tips[i].set(o[0], o[1], o[2]).addScaledVector(axisF, endX).addScaledVector(axisU, endY);
      b.mid.set(o[0], o[1], o[2]).addScaledVector(axisF, cx).addScaledVector(axisU, cy);
      if (t < 0.02) b.nest = [b.mid.x, b.mid.y, b.mid.z];
      this.write(i, spine, d, [
        [...o, size],
        pose.toArray(),
        [mix(was.phase, b.phase, f), mix(was.amp, b.amp, f) * smooth(0.62, 1, t), free, smooth(0.04, 0.2, t)],
        [
          0.54 * b.big * mix(1.24, 0.82, ring),
          mix(0.24, 0.3, ring) + 0.35 * lift * (1 - k),
          seat / TAU,
          ring,
        ],
        [mix(tale.before.coat[i], tale.coat[i], f), guest ? 1 : 0, k, wing],
        [show, 0, 0, 0],
      ]);
    }
    this.map.needsUpdate = true;
  }
  write(row, spine, d, head) {
    const { data } = this,
      at = row * (cells + knots) * 4;
    head.forEach((v, k) => data.set(v, at + 4 * k));
    for (let j = 0; j < knots; j++) {
      const p = at + 4 * (cells + j);
      data[p] = spine[3 * j];
      data[p + 1] = spine[3 * j + 1];
      data[p + 2] = spine[3 * j + 2];
      data[p + 3] = d;
    }
  }
}
