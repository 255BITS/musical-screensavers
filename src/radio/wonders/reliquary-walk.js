import * as T from 'three';
import { clamp, mix, smooth } from '../../random.js';

const { sin, cos, exp, min, max, tan, PI, expm1 } = Math;

// How each sculpture likes to be seen: the side it shows, how far its head stands out to us, how much of its foot crumbles to dust, and
// for a close look the middle of its head (x, y) and the reach around it. Its size and its place in
// the picture follow from its measured bounds.
export const figures = {
  deathhead: { yaw: 0.45, crumbles: 0.7, kin: 'skull' },
  alexander: { yaw: 0.25, crumbles: 1, kin: 'head' },
  medusa: { yaw: 0.15, crumbles: 0.3, kin: 'head' },
  'hermanubis-restored': { yaw: 0.45, fore: 0.3, crumbles: 1, near: [0.05, 0.5, 0.5], kin: 'beast' },
  dragon_1: { yaw: 0.3, fore: 0.4, crumbles: 0.3, near: [-0.53, 0.36, 0.45], kin: 'dragon' },
  sphinx_2: { yaw: 0.1, fore: 0.7, crumbles: 0.3, near: [-0.35, 0.62, 0.42], kin: 'wing' },
  'striding-eagle': { yaw: 0.2, fore: 0.6, crumbles: 0.3, near: [0.3, 0.6, 0.46], kin: 'wing' },
};
// In the order of the network.
export const names = [...Object.keys(figures), 'galaxy'].sort();
export const FOV = 34;
const high = 2 * tan((FOV * PI) / 360), // How much one meter away fills the picture
  air = 0.1; // above a head

// A spring without overshoot: the camera never starts or stops with a jerk.
class Follow {
  constructor(x, rate) {
    Object.assign(this, { x, was: x, v: 0, rate });
  }
  step(dt, to) {
    this.was = this.x;
    const { rate: r } = this;
    this.v += (r * r * (to - this.x) - 2 * r * this.v) * dt;
    this.x += this.v * dt;
  }
  at(f) {
    return mix(this.was, this.x, f);
  }
}

// Which figure, for how long; and where we stand.
export class Walk {
  constructor(w, cloud, { rng, calm, order, materials }) {
    Object.assign(this, { w, cloud, rng, calm, materials });
    this.space = names.indexOf('galaxy');
    this.time = 0;
    this.attack = 0;
    this.luck = Array.from({ length: 4 }, () => 2 * PI * rng());
    this.deck = [];
    this.shape = this.draw(true);
    this.next = this.draw();
    // The slots of the cloud: where we are, and where we go.
    this.from = this.to = 0;
    this.show = [this.shape, this.next, this.space];
    this.show.forEach((figure, i) => cloud.want(i, figure));
    this.u = this.uWas = 0;
    this.long = 1;
    this.turnWay = 1;
    this.held = 0;
    this.stay = calm ? 9 : 6;
    this.since = 99;
    this.bursting = false;
    this.force = 0;
    this.now = { was: order, is: order };
    this.dye = this.dyeWas = 1;
    this.swell = this.swellWas = 0;
    this.spin = this.spinWas = 0;
    this.struck = w.foresight.struck;
    this.wave = 0;
    this.side = rng() < 0.5 ? -1 : 1;
    this.close = false;
    this.poses = [0, 1, 2].map(() => new T.Matrix4());
    this.tilt = 0.34 * this.side;
    const f = this.frame(this.shape, false);
    this.eye = {
      yaw: new Follow(0.16 * this.side, 0.4),
      pitch: new Follow(0.02, 0.4),
      far: new Follow(1.12 * f.far, 0.5),
      x: new Follow(f.x, 0.6),
      y: new Follow(f.y, 0.6),
      space: new Follow(0, 0.9),
      lamp: new Follow(0, 0.4),
    };
    this.lift = new Follow(0, 1.1);
    this.writing = false;
    this.rows = 1;
  }
  // Bounds of a figure as it stands before us, and the size that suits the picture.
  bounds(i) {
    const [left, right, foot, top] = this.cloud.net.reach[i];
    const size = min(3.1 / (top - foot), 3.7 / (right - left));
    return { size, x: (left + right) / 2, y: (foot + top) / 2, tall: (top - foot) * size, foot, top };
  }
  // Where to stand so that it fills the picture and has air above.
  frame(i, close) {
    if (i === this.space) return { far: 6.6, x: 0, y: 0 };
    const b = this.bounds(i),
      { near, yaw, fore = 0 } = figures[names[i]];
    if (!close || !near) return { far: b.tall / (high * (1 - 2 * air)) + fore, x: 0, y: 0 };
    const [x, y, r] = near;
    const head = min(b.top, y + r),
      see = (2 * r * b.size) / (1 - air);
    return {
      far: max(3, see / high) + fore,
      x: (x - b.x) * b.size * cos(yaw),
      // The top of the head is as far below the edge as `air` says, also when we could not come nearer.
      y: (head - b.y) * b.size - max(3 * high, see) * (0.5 - air),
    };
  }
  // Every figure once before any comes back, and never two of a kind in a row.
  draw(first) {
    const kin = (i) => figures[names[i]]?.kin,
      last = this.next ?? this.shape;
    for (let tries = 0; !this.deck.length && tries < 40; tries++) {
      const deck = names.flatMap((name, i) =>
        figures[name] ? [[first && name === 'deathhead' ? -1 : this.rng(), i]] : [],
      );
      const cards = deck.sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      if (cards.every((i, k) => kin(i) !== kin(k ? cards[k - 1] : last)) || tries === 39) this.deck = cards;
    }
    return this.deck.shift();
  }
  go(slot, long, force = 0) {
    this.to = slot;
    this.long = long;
    this.force = force;
    this.u = this.uWas = 0;
    this.held = 0;
    this.turnWay = -this.turnWay;
    if (slot === 2) return;
    this.shape = this.next;
    this.stay = (this.calm ? 10 : 5) + 3 * this.rng();
    this.close = !this.close && !this.calm && !!figures[names[this.shape]].near && this.rng() < 0.75;
    this.side = -this.side;
    this.now.was = this.now.is;
    this.now.is = (this.now.is + 1 + Math.floor(this.rng() * (this.materials - 1))) % this.materials;
    this.dye = this.dyeWas = 0;
  }
  // It stands. The slot that is free now learns the figure after it.
  arrive() {
    this.from = this.to;
    this.u = this.uWas = 0;
    if (this.from === 2) return;
    this.next = this.draw();
    this.show[1 - this.from] = this.next;
    this.cloud.want(1 - this.from, this.next);
  }
  get other() {
    return this.show.indexOf(this.next);
  }
  get moving() {
    return this.from !== this.to;
  }
  // The figure, whole or on its way there, with the air below it clear.
  get room() {
    return !this.bursting && this.to !== 2 && this.lift.x > 0.9;
  }
  get free() {
    return !this.bursting && !this.moving && this.held > 2;
  }
  step(dt, omen) {
    const { w, eye, calm } = this,
      f = w.foresight;
    const active = w.musicActivity ?? clamp((w.air?.level ?? 0) / 0.3),
      pace = 0.12 + 0.88 * active;
    this.time += dt * pace;
    // Follow the attack above its recent level. A sustained pad or room
    // noise cannot start an endless series of dissolves.
    const punch = w.meter?.response.punch,
      level = punch ? 0.7 * punch[0] + 0.3 * punch[3] : w.air?.level ?? 0,
      accent = punch ? level - this.attack : level;
    this.attack += (level - this.attack) * -expm1(-dt * 1.9);
    this.uWas = this.u;
    if (this.moving) {
      const pace = 1 + 0.25 * clamp(w.air?.level ?? 0) + 0.2 * f.signal[1];
      this.u += (dt * pace) / this.long;
      if (this.u >= 1.15) this.arrive();
    } else this.held += dt;
    // The great moment. omens() calls a little ahead of it, when the song is known.
    const age = omen.x > 0 || omen.y > 0 ? omen.y : -1;
    if (age >= 0 && active > 0.48 && !this.bursting && !this.moving) {
      this.bursting = true;
      this.healing = false;
      this.since = 0;
      this.go(2, 4.6, 1);
    }
    if (this.bursting) {
      this.since += dt;
      if (this.since > 10 && !this.healing && !this.moving) {
        this.healing = true;
        this.go(this.other, 6.5);
      }
      if (this.healing && !this.moving) {
        this.bursting = false;
        this.since = 99;
      }
    } else if (!this.moving) {
      // Let one intact relic hold the room until a phrase or accent
      // gives the next one a reason to form.
      const arrival = f.struck !== this.struck || (f.until < 0.45 && f.force > 0.6);
      const ready = this.held > this.stay && (arrival || accent > 0.26);
      if (!this.writing && active > 0.48 && ready) this.go(this.other, calm ? 10 : 7.5);
    }
    this.dyeWas = this.dye;
    this.dye = min(1, this.dye + dt / 5);
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      this.wave = 1;
    }
    this.wave *= exp(-1.6 * dt);
    this.swellWas = this.swell;
    this.swell += (this.wave - this.swell) * -expm1(-6 * dt);

    const dusty = this.to === 2,
      t = this.time * (calm ? 0.45 : 1);
    this.spinWas = this.spin;
    this.spin += dt * pace * (calm ? 0.075 : 0.17);
    // We begin to follow only when the next figure takes shape.
    if (!this.moving || this.u > 0.3 || !this.seen) this.seen = this.frame(this.shape, this.close);
    if (dusty) this.seen = this.frame(this.space);
    // Room for a title: farther off, and higher in the picture.
    this.lift.step(dt, this.writing && !dusty ? 1 : 0);
    const room = this.lift.x,
      more = this.rows > 1 ? 0.14 : 0,
      { x } = this.seen,
      whole = room > 0.01 ? this.frame(this.shape, false) : this.seen,
      near = mix(this.seen.far, whole.far, room),
      far = near * (1 + (0.66 + more) * room),
      y = mix(this.seen.y, whole.y, room) - room * (0.3 + more / 4) * far * high;
    eye.space.step(dt, dusty && (this.u > 0.2 || !this.moving) ? 1 : 0);
    eye.far.step(dt, far * (1.04 + 0.04 * sin(0.21 * t + this.luck[2])));
    eye.x.step(dt, x * (1 - room));
    eye.y.step(dt, y);
    eye.yaw.step(dt, (calm ? 0.5 : 1) * (0.2 * this.side + 0.06 * sin(0.17 * t + this.luck[0])));
    // For a title we rise a little, to see more of the floor it is poured on.
    eye.pitch.step(dt, dusty ? 0.42 : 0.03 + 0.05 * sin(0.19 * t + this.luck[1]) + 0.24 * room);
    eye.lamp.step(dt, 0.35 * sin(0.13 * t + this.luck[3]));
  }
  // A slow turn to and fro on the spot; the galaxy goes round and round.
  pose(slot, f, out) {
    const i = this.show[slot],
      spin = mix(this.spinWas, this.spin, f);
    if (slot === 2) {
      out.makeRotationZ(this.tilt).multiply(turn.makeRotationX(0.45)).multiply(turn.makeRotationY(spin));
      return out.multiply(turn.makeScale(2.2, 2.2, 2.2));
    }
    const { size, x, y } = this.bounds(i);
    out.makeRotationY(figures[names[i]].yaw + (this.calm ? 0.1 : 0.2) * sin(1.15 * spin + 1.3 * i));
    return out.multiply(turn.makeScale(size, size, size)).multiply(turn.makeTranslation(-x, -y, 0));
  }
  read(f) {
    const { eye, now } = this,
      at = (k) => eye[k].at(f);
    return Object.assign(now, {
      dye: smooth(0, 1, mix(this.dyeWas, this.dye, f)),
      change: mix(this.uWas, this.u, f),
      way: this.turnWay,
      force: this.force,
      space: clamp(at('space')),
      swell: mix(this.swellWas, this.swell, f),
      yaw: at('yaw'),
      pitch: at('pitch'),
      far: at('far'),
      lamp: at('lamp'),
      at: [at('x'), at('y'), 0],
    });
  }
}
const turn = new T.Matrix4();
