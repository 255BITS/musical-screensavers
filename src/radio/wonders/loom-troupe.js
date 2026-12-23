import { TAU, clamp, mix, smooth } from '../../random.js';
import { COLS, EDGE, PANEL } from './loom-cartoon.js';

const { sin, hypot, min, max, abs } = Math;
const mid = COLS / 2,
  reach = mid - EDGE;

// The creature of every picture and what it is doing, in rows and columns of
// the cloth. Now and then one leaves the cloth and runs on over the strings.
export class Troupe {
  constructor(order, design, rng) {
    this.order = order;
    this.rng = rng;
    this.design = design;
    this.beasts = new Map();
    this.asked = false;
    this.touches = [];
    this.last = 0;
    this.crouch = 0; // Gathered for a spring, 0 to 1
  }
  beast(n) {
    let o = this.beasts.get(n);
    if (o) return o;
    for (const key of this.beasts.keys()) if (key < n - 2) this.beasts.delete(key);
    const kind = this.order[n % this.order.length];
    const way = this.rng() < 0.3 ? -1 : 1;
    o = {
      n,
      kind,
      way,
      x: mid - way * 60,
      y: 0,
      phase: this.rng(),
      angle: 0,
      size: 100,
      leap: 0,
      act: 'home',
      age: 0,
      clock: 9 * this.rng(),
    };
    if (kind === 'sea') {
      o.size = 125;
      o.trail = [];
    }
    if (kind === 'night') o.size = 106;
    this.beasts.set(n, o);
    this.move(o, 0, 0, 0);
    return o;
  }
  ground(n) {
    return n * PANEL + 168;
  }
  // Who is in the picture that is nearly finished?
  lead(head) {
    return this.beast(max(0, Math.floor((head - 175) / PANEL)));
  }
  ask() {
    this.asked = true;
  }
  step(dt, head, energy, calm) {
    const lead = this.lead(head);
    const next = this.beast(lead.n + 1);
    this.head = head;
    if (this.asked && lead.act === 'home') {
      const near = abs(lead.x - mid) < 130;
      if (near) {
        lead.act = 'leap';
        lead.age = 0;
        lead.from = [lead.x, lead.y];
        this.asked = false;
      }
    }
    for (const o of [lead, next]) this.move(o, dt * (calm ? 0.5 : 1), energy, head);
    for (const o of this.touches) o[1] += dt;
    this.last += dt;
    if (lead.act === 'strings' && this.last > 0.13) {
      this.last = 0;
      const [x, y] = lead.trail ? lead.trail[0] : [lead.x + 40 * lead.way * sin(9 * lead.age), lead.y - 70];
      this.touch(x, y, 0.7 + 0.5 * energy);
    }
    return lead;
  }
  // Out of the cloth at once.
  spring(head) {
    const lead = this.lead(head);
    if (lead.act !== 'home') return;
    [lead.act, lead.age, lead.from] = ['leap', 0.25, [lead.x, lead.y]];
  }
  touch(x, y, strength) {
    this.touches.unshift([x, 0, strength, y]);
    this.touches.length = min(8, this.touches.length);
  }
  move(o, dt, energy, head) {
    const home = this.ground(o.n);
    o.age += dt;
    const crouch = o.act === 'home' ? this.crouch : 0;
    // It comes in from the edge, to be seen while it gathers itself.
    if (crouch) o.x += (clamp(o.x, mid - 120, mid + 120) - o.x) * -Math.expm1(-3 * dt * crouch);
    dt *= 1 - 0.85 * crouch;
    o.clock += dt * (0.8 + 0.5 * energy);
    const up = head + (o.kind === 'meadow' ? 84 : 78);
    if (o.act === 'leap' && o.age > (o.kind === 'meadow' ? 1.5 : 1.7)) [o.act, o.age] = ['strings', 0];
    else if (o.act === 'strings' && o.age > 4.2) [o.act, o.age] = ['down', 0];
    else if (o.act === 'down' && o.age > 1.6) [o.act, o.age] = ['home', 0];
    const high =
      o.act === 'leap'
        ? smooth(0, 1.4, o.age)
        : o.act === 'strings'
          ? 1
          : o.act === 'down'
            ? 1 - smooth(0, 1.6, o.age)
            : 0;
    if (o.kind === 'sea') return this.swim(o, dt, energy, home, up, high);
    if (o.kind === 'meadow') {
      const speed = (52 + 46 * energy) * (o.act === 'home' ? 1 : 0.8);
      o.x += o.way * speed * dt;
      o.phase += dt * (1.15 + 0.75 * energy);
      if (o.act === 'home' && abs(o.x - mid) > reach + 40) o.way = o.x > mid ? -1 : 1;
      if (o.act !== 'home' && (o.x - mid) * o.way > reach - 105) o.way *= -1;
      const arc =
        o.act === 'leap'
          ? sin(Math.PI * clamp(o.age / 1.5))
          : o.act === 'down'
            ? sin(Math.PI * clamp(o.age / 1.6))
            : 0;
      o.y = mix(home, up, high) + 24 * arc + 7 * abs(sin(TAU * o.phase));
      o.leap = smooth(0, 0.7, arc) * 0.9;
      const slope = o.act === 'leap' ? 0.55 * arc : o.act === 'down' ? -0.4 * arc : 0;
      // It sits back on its haunches, nose up.
      o.y -= 6 * crouch;
      o.angle = o.way * (slope + 0.05 * sin(TAU * o.phase + 0.6) + 0.3 * crouch);
    } else {
      const a = 0.42 * o.clock;
      const before = o.x;
      o.x = mid + 0.42 * reach * sin(a);
      const d = o.x - before;
      if (abs(d) > 1e-4) o.way = d > 0 ? 1 : -1;
      const y = home + 12 + 24 * sin(1.7 * a);
      o.y = mix(y, up, high);
      o.phase += dt * (0.55 + 0.7 * energy + 0.6 * sin(Math.PI * high));
      o.angle = o.way * (0.12 * sin(1.3 * a) + (o.act === 'leap' ? 0.5 * sin(Math.PI * high) : 0));
    }
  }
  // The dragon goes where its head has gone before.
  swim(o, dt, energy, home, up, high) {
    const step = 6.4,
      size = 60;
    const at = (c) => {
      const a = 0.62 * c + this.design[3];
      const x = mid + 0.74 * reach * sin(a),
        y = home + 6 + 62 * sin(2 * a + 0.6) + 14 * sin(5 * a);
      return [x, mix(y, up + 34 * sin(3.1 * c), high)];
    };
    const { trail } = o;
    if (!trail.length) {
      for (let c = o.clock - 9; c < o.clock; c += 0.02) this.follow(trail, at(c), step, size);
    }
    o.turned = (o.turned ?? o.clock) + dt * (0.75 + 0.7 * energy);
    this.follow(trail, at(o.turned), step, size);
    o.spine = trail.map(([x, y]) => [x / o.size, y / o.size]);
    [o.x, o.y] = trail[0];
    const [px, py] = at(o.turned + 1.05);
    o.pearl = [px / o.size, py / o.size + 0.12];
  }
  follow(trail, to, step, size) {
    if (!trail.length) trail.push(to);
    for (let guard = 0; guard < 40; guard++) {
      const [x, y] = trail[0],
        far = hypot(to[0] - x, to[1] - y);
      if (far < step) break;
      trail.unshift([x + ((to[0] - x) * step) / far, y + ((to[1] - y) * step) / far]);
    }
    trail.length = min(trail.length, size);
  }
}
