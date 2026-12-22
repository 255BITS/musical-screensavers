import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { HATCH, OPEN, RARE, SPREAD, each, flock, rings, visitor } from './calyx-tale.js';

// Where every petal, bird and chick is and how it is bent. One row of a small
// texture for each: five cells about the whole, then its spine from the root
// of the petal or the tail to the tip or the beak.
export const knots = 24;
export const cells = 5;
export const chicks = [flock + 1, flock + 2];
export const cast = flock + 3;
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

export class Flight {
  constructor(tale, rng, sample) {
    this.tale = tale;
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
  }
  sit(b) {
    b.at = [1.1 * cos(b.seat), -0.35 + 0.5 * b.ring, 1.1 * sin(b.seat)];
    b.go = [0, 0, 0];
    b.yaw = b.seat;
  }
  keep({ at, yaw, roll, pitch, nod, amp, phase }) {
    return { at: [...at], yaw, roll, pitch, nod, amp, phase };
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
    if (this.rare && i < visitor) {
      const n = (i * 7) % flock,
        k = (n + 0.5) / flock,
        arm = n % 2;
      const a = arm * PI + 6.6 * k + 0.62 * this.rareAge + 0.08 * v[2];
      const r = 1.5 + 1.5 * k;
      return {
        at: [r * cos(a), 0.5 + 4.3 * k + 0.12 * sin(t * 2), r * sin(a)],
        yaw: a + PI / 2 + 0.25,
        pitch: 0.55,
        stiff: 2.4,
      };
    }
    if (i === visitor) return this.guest(b, now, camera, side, reach);
    if (tale.act === 'first' || (i === tale.hero && tale.act === 'odd')) {
      // Beside its own gap, seen from the side, and it looks back at it.
      const poke = tale.act === 'odd' ? clamp(4 * (tale.wait - 2.9)) * +(tale.sat === 1) : 0;
      const at = this.station(camera, [-side * mix(0.6, 0.5, poke), 0.02 + 0.03 * sin(2 * t), 0.8], reach);
      const to = [1.5 * cos(b.seat) - at[0], 1.5 * sin(b.seat) - at[2]];
      return { at, yaw: atan2(to[1], to[0]) - 0.35 * side, pitch: 0.55, nod: 0.25, stiff: 2.3 };
    }
    const s = stations[b.spot];
    if (tale.act === 'nest') {
      // Out of the way of the nest, and not past our nose.
      const az = atan2(camera.position.z, camera.position.x),
        off = wrap(b.seat - az);
      const a = az + (off < 0 ? -1 : 1) * max(1.6, abs(off));
      return { at: [13 * cos(a), 3 + v[0], 13 * sin(a)], yaw: a, pitch: 0.3, stiff: 1.5 };
    }
    const at = this.station(
      camera,
      [s[0] + 0.05 * sin(t + v[1]), s[1] + 0.045 * sin(1.3 * t + v[2]), s[2] * (1 + 0.05 * v[3])],
      reach,
    );
    const inward = atan2(-at[2], -at[0]);
    const across = abs(s[0]) < 0.5 ? 0.95 * -Math.sign(s[0]) : 0.3 * b.side;
    return { at, yaw: inward + across + 0.25 * sin(0.7 * t), pitch: 0.62 + 0.12 * v[4], stiff: 1.9 };
  }
  // The one that is always up. It drinks, backs off to see what goes on, and
  // brings the chicks their supper.
  guest(b, now, camera, side, reach) {
    const { tale, time } = this;
    const { act } = tale;
    const az = atan2(camera.position.z, camera.position.x);
    if (act === 'nest' && tale.age > 1.2) {
      const turn_ = 0.5 * time,
        which = floor(turn_) % 2 ? 1 : -1,
        dip = now[HATCH] > 0.85 ? smooth(0.12, 0.42, turn_ % 1) * (1 - smooth(0.72, 0.95, turn_ % 1)) : 0;
      const a = az - 1.5 * side;
      const mouth = this.mouths?.[which > 0 ? 0 : 1] ?? [0, 0.1, 0];
      const beak = [
        mix(0.62 * cos(a), mouth[0], dip),
        mix(0.55, mouth[1] - 0.02, dip),
        mix(0.62 * sin(a), mouth[2], dip),
      ];
      // It is away for food until they are out.
      if (now[HATCH] < 0.7) return { at: [8 * cos(a), 3, 8 * sin(a)], yaw: a, pitch: 0.3, stiff: 1.2 };
      return { tip: beak, yaw: a + PI, pitch: 0.2, nod: 0.3, amp: 0.72, stiff: 4.6 };
    }
    if (act === 'fly' || act === 'wake' || act === 'turn') {
      const at = this.station(camera, [-0.06 * side, 0.6 + 0.04 * sin(time), 1.15], reach);
      return { at, yaw: atan2(-at[2], -at[0]) + 1.05 * side, pitch: 0.6, stiff: 2 };
    }
    const sip = act === 'bloom' ? clamp(0.5 + 0.9 * sin(1.1 * time - 0.6)) : 0;
    const a = az + (act === 'bloom' ? 1.2 : 1.9) * side;
    const r = mix(act === 'bloom' ? 1.25 : 2.4, 0.55, sip);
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
    this.rare = rare;
    this.rareAge = rare ? (this.rareAge ?? 0) + dt : 0;
    const { birds, tale } = this;
    if (beat && ['fly', 'turn'].includes(tale.act)) this.swap((this.swaps = (this.swaps ?? 0) + 1));
    this.last = birds.map((b) => this.keep(b));
    for (const b of birds) {
      const t = tale.t[b.i];
      if (t === 0) {
        if (b.i !== visitor) this.sit(b);
        b.ready = 0;
        continue;
      }
      const want = this.plan(b, now, camera, side);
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
      const { stiff } = want;
      const push = want.at.map((p, k) => stiff * stiff * (p - b.at[k]) - 2 * stiff * b.go[k]);
      // Keep apart, and do not fly through the flower.
      for (const o of birds) {
        if (o === b || tale.t[o.i] < 0.6 || want.home || want.tip) continue;
        const d = b.at.map((p, k) => p - o.at[k]);
        const l = hypot(...d) + 1e-3,
          room = this.rare ? 0.9 : 2;
        if (l < room) for (let k = 0; k < 3; k++) push[k] += ((d[k] / l) * (room - l) * 9) / (1 + l);
      }
      const r = hypot(b.at[0], b.at[2]);
      if (!want.home && !want.tip && r < 2 && b.at[1] < 1.5) push[1] += 9 * (1.5 - b.at[1]);
      if (b.at[1] < 0) push[1] += 8 * -b.at[1];
      const limit = min(1, 34 / (hypot(...push) + 1e-3));
      for (let k = 0; k < 3; k++) {
        b.go[k] += push[k] * limit * dt;
        b.at[k] += b.go[k] * dt;
      }
      const speed = hypot(b.go[0], b.go[2]);
      // At speed it looks where it goes. It backs into its seat.
      const swift = want.home || want.tip ? 0 : smooth(1.1, 2.6, speed);
      const ahead = wrap(atan2(b.go[2], b.go[0]) - want.yaw) * swift;
      const turned = wrap(want.yaw + ahead - b.yaw);
      b.yaw += turned * -Math.expm1(-dt * 4);
      const lateral = -sin(b.yaw) * push[0] + cos(b.yaw) * push[2];
      const ease = (key, goal, rate) => (b[key] += (goal - b[key]) * -Math.expm1(-dt * rate));
      ease('roll', clamp(-0.05 * lateral * limit, -0.6, 0.6), 4);
      ease('pitch', mix(want.pitch, 0.18, swift), 4);
      ease('nod', want.nod ?? 0, 4);
      ease('amp', want.amp ?? 1 - 0.25 * swift, 3);
      b.phase += dt * b.rate * (1 + 0.06 * hit);
      const gone = hypot(want.at[0] - b.at[0], want.at[1] - b.at[1], want.at[2] - b.at[2]);
      b.ready = want.home && (b.ready || (gone < 0.42 && abs(turned) < 0.35)) ? b.ready + dt : 0;
    }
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
      const fold =
        mix(
          mix(0.1, 1.32, ring ** 0.85) + (1 - open) * (1.05 - 0.75 * ring),
          mix(-0.04, 0.4, ring) + 0.06 * (stay % 2),
          spread,
        ) +
        0.025 * sin(0.6 * clock - 2 * ring + stay) +
        0.045 * beats[(stay + 2) % 12] +
        0.32 * lift;
      const bend =
        mix(mix(0.95, -0.3, ring), 0.5 - 0.2 * ring, spread) + 0.45 * (1 - open) + 0.25 * lift * (1 - k);
      const long = 2.35 * b.big * mix(1.12, 0.6, ring);
      const length = mix(long, 1.9 * b.size, k),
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
      const slip = 0.12 + (i < each || guest ? 1.25 : 0.3) * smooth(0.2, 0.62, t);
      const root = [
        slip * cos(seat),
        -0.78 + 0.3 * ring * (1 - 0.6 * spread) + 0.3 * smooth(0.2, 0.62, t),
        slip * sin(seat),
      ];
      const cx = spine[3 * middle],
        cy = spine[3 * middle + 1];
      const at = b.at.map((p, n) => mix(was.at[n], p, f));
      const from = [at[0] - cos(yaw) * cx, at[1] - cy, at[2] - sin(yaw) * cx];
      const o = root.map((p, n) => mix(p, from[n], free));
      o[1] += 0.25 * sin(PI * free);
      this.write(i, spine, d, [
        [...o, b.size],
        [yaw, mix(was.roll, b.roll, f) * free, k, wing],
        [mix(was.phase, b.phase, f), mix(was.amp, b.amp, f) * smooth(0.62, 1, t), free, smooth(0.04, 0.2, t)],
        [
          0.54 * b.big * mix(1.24, 0.82, ring),
          mix(0.24, 0.3, ring) + 0.35 * lift * (1 - k),
          seat / TAU,
          ring,
        ],
        [mix(tale.before.coat[i], tale.coat[i], f), guest ? 1 : 0, 0, 0],
      ]);
    }
    this.nestlings(now[HATCH], az, clock);
    this.map.needsUpdate = true;
  }
  // The young have the same body, a third of the size, most of it in the nest.
  nestlings(hatch, g, clock) {
    this.mouths = chicks.map((row, n) => {
      const hand = n ? -1 : 1,
        out = smooth(0.4, 0.86, hatch - 0.08 * n);
      const size = 0.8 * mix(0.6, 1, out);
      const hungry = 0.5 + 0.5 * sin(1.3 * clock + 2.2 * n);
      const yaw = g + hand * 0.6 + 0.16 * sin(0.6 * clock + 2 * n);
      const pitch = 1.1 + 0.08 * sin(0.9 * clock + n);
      const { spine } = this,
        d = (1.9 * size) / (knots - 1);
      let x = 0,
        y = 0;
      for (let j = 0; j < knots; j++) {
        const s = j / (knots - 1);
        const a = pitch - (0.5 - 0.35 * hungry) * smooth(0.5, 0.68, s);
        // The beak has yet to grow.
        const step = d * (s > 0.76 ? 0.42 : 1);
        if (j) {
          x += step * cos(a);
          y += step * sin(a);
        }
        spine.set([x, y, a], 3 * j);
      }
      const o = [
        -sin(g) * hand * 0.2 - cos(yaw) * 0.24,
        mix(-1.0, -0.64, out) + 0.02 * hungry,
        cos(g) * hand * 0.2 - sin(yaw) * 0.24,
      ];
      const gape = (0.2 + 0.8 * hungry) * smooth(0.8, 0.95, hatch);
      this.write(row, spine, d, [
        [...o, size],
        [yaw, 0.1 * hand * sin(0.7 * clock), 1, 0.4],
        [0, 0, 1, hatch > 0.42 ? 1 - 0.9 * smooth(0.97, 0.985, (0.27 * clock + 0.4 * n) % 1) : 0],
        [0.3, 0.1, 0.13 * n, 0],
        [this.tale.coat[flock - 1], 2, gape, hatch > 0.4 ? 1 : 0],
      ]);
      return [o[0] + x * cos(yaw), o[1] + y, o[2] + x * sin(yaw)];
    });
  }
  write(row, spine, d, head) {
    const { data } = this,
      at = row * (cells + knots) * 4;
    head.forEach((v, k) => data.set(v, at + 4 * k));
    for (let j = 0; j < knots; j++) {
      const p = at + 4 * (cells + j);
      const tight = row > flock && j / (knots - 1) >= 0.74 ? 0.42 : 1;
      data[p] = spine[3 * j];
      data[p + 1] = spine[3 * j + 1];
      data[p + 2] = spine[3 * j + 2];
      data[p + 3] = d * tight;
    }
  }
}
