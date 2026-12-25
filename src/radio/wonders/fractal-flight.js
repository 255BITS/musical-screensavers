import { mix, smooth, TAU } from '../../random.js';

// The rooms, and how the camera goes through each. Every number may slide to any other.
//   order, tight, scale, between: how space is folded (shape in fractal-space.js)
//   out, side, twist: where in the lattice of balls the axis runs, and how it turns
//   x, y, wide, high: the way that is cut through it, off the axis or on it
//   yaw, pitch, tilt: where the camera looks, straight ahead being 0
//   fine: how small the domes may get, large panes or lace
const names = 'order tight scale between out side twist x y wide high yaw pitch tilt fine'.split(' ');
const rooms = [
  // A road through a grove of bone, with a floor and a roof.
  [1, 1.15, 0.6, 0.5, 0.5, 0, 0, 0, 0, 1, 0.8, 0.5, 0, 0, 0.17],
  // Over an abyss, along a spine.
  [1, 1.15, 0.6, 0.3, 0.5, 0.5, 0, 0, 0, 0.8, 1.4, 0.4, -0.5, 0, 0.22],
  // Along a wall of coral, past round doors.
  [1, 1.3, 0.6, 0.3, 0.5, 0, 0, 0.5, 0, 0.8, 0.8, 0.5, 0, 0, 0.2],
  // Up into hearts within hearts of light.
  [2, 1.35, 0.7, 0.2, 0.5, 0, 0, 0, 0, 0.8, 0.8, 0.5, 0.3, 0, 0.2],
  // Three horns meet round the light.
  [3, 1.35, 0.5, 0.4, 0.5, 0, 0, 0, 0, 0.8, 0.8, 0.4, 0, 0, 0.2],
  // The rim of a huge crown, looking down on it.
  [16, 1.2, 0.35, 0.2, 0.5, 0, 0, 0, 0, 1.8, 1.8, 0.3, -0.5, 0, 0.14],
  // Between piers in a hall that winds like a screw.
  [4, 1.15, 0.5, 0.8, 0.5, 0, 0.3, 0, 0, 0.8, 0.8, 0.3, 0, 0, 0.2],
  // Close along hoops as thick as towers.
  [5, 1.4, 0.6, 1.2, 0.2, 0, 0, 0, 0, 0.8, 0.8, 0.55, -0.3, 0, 0.2],
  // A side aisle, with clover windows into the next.
  [7, 1.24, 0.8, 0.1, 0, 0, 0.03, 0.9, 0, 0.6, 0.75, 0.35, 0, 0, 0.2],
  // The nave itself, straight ahead through ring after ring.
  [5, 1.15, 1, 0, 0, 0, 0, 0, 0, 0.42, 0.42, 0, 0, 0, 0.22],
  // From the side into a bay as wide as a harbor.
  [6, 1.2, 0.6, 0.6, 0, 0, 0, 0.9, 0, 1.25, 1.1, -0.2, 0, 0, 0.2],
];
const at = Object.fromEntries(names.map((k, i) => [k, i]));
// From two mirrors to three all of space is folded anew, from fifteen to sixteen hardly
// anything moves: so the order slides by its ratio, and between one and two, where a single
// dome fills half the sky, more slowly still.
const track = (order) => Math.log(order) - 0.5 / order ** 2;
const orderOf = (x) => {
  let l = Math.max(0, x);
  for (let i = 0; i < 6; i++) l -= (l - 0.5 * Math.exp(-2 * l) - x) / (1 + Math.exp(-2 * l));
  return Math.exp(l);
};
for (const room of rooms) room[at.order] = track(room[at.order]);
// Space folds at an even pace and then is whole: a slide that only ever comes closer would
// leave every rose with a crooked arm. The order takes the longer the further it has to go,
// or whole domes would dissolve within a blink. The camera just drifts towards the next room.
const even = 0.28, // how far the order slides in a second, at most
  camera = names.map((k) => ['x', 'y', 'wide', 'high', 'yaw', 'pitch', 'tilt'].includes(k));
export class Flight {
  constructor(rng, design, still) {
    Object.assign(this, { rng, still });
    this.bag = [];
    this.to = this.draw();
    // Three followers, each after the one before: whatever happens, even in the middle of
    // a change, the last one never starts or stops abruptly.
    this.trail = [0, 1, 2].map(() => this.to.slice());
    this.goal = this.to.slice();
    this.pace = this.to.map(() => 0);
    this.lag = this.age = 1;
    this.rest = 6 + 3 * rng();
    this.along = 4 * rng();
    this.clock = 40 * rng();
    this.roll = TAU * rng();
    this.hand = design[3] > 0 ? 1 : -1;
    this.bass = this.body = this.surge = this.gather = this.speed = 0;
    this.front = -9;
    this.glow = this.due = 0;
    this.struck = null;
    this.next = this.now();
    this.last = this.next;
  }
  // Every room once before any comes again, and never the same one twice running.
  draw() {
    const { bag, rng } = this;
    if (!bag.length) bag.push(...rooms.keys());
    let i = Math.floor(rng() * bag.length);
    if (rooms[bag[i]] === this.drawn && bag.length > 1) i = (i + 1) % bag.length;
    return (this.drawn = rooms[bag.splice(i, 1)[0]]);
  }
  move(lag) {
    const now = this.room();
    // The lattice repeats after 2: take the short way round.
    this.to = this.draw().map((v, i) =>
      i === at.out || i === at.side ? v - 2 * Math.round((v - now[i]) / 2) : v,
    );
    this.pace = this.to.map((v, i) => {
      const way = Math.abs(v - this.goal[i]);
      return ((way / (i === at.order ? Math.max(5, 2 + way / even) : 7.5)) * 1.7) / lag;
    });
    this.lag = lag;
    this.age = 0;
    this.rest = 16 + 5 * this.rng();
  }
  room() {
    return this.trail[2];
  }
  step(dt, { low, mid, foresight }) {
    const { still } = this,
      pace = still ? 0.35 : 1;
    const { signal, struck } = foresight;
    const soft = (now, want, up, down) => now + (want - now) * -Math.expm1(-dt / (want > now ? up : down));
    this.bass = soft(this.bass, low, 0.17, 0.9);
    this.body = soft(this.body, mid, 0.4, 1.4);
    this.gather = soft(this.gather, signal[0], 0.5, 1.1);
    this.surge = soft(this.surge, signal[1], 0.25, 1.8);
    if (this.struck !== null && struck !== this.struck) {
      // The next room opens, and a light runs through the nave towards us.
      this.move(still ? 2.6 : 1.7);
      this.due = foresight.landedGrand ? 1.3 : 1;
    }
    // The light before it has to have passed.
    if (this.due && this.front < -4) {
      this.front = 13;
      this.glow = this.due;
      this.due = 0;
    }
    this.struck = struck;
    if (this.front > -9) this.front -= dt * (4.2 + 0.25 * this.front) * (still ? 0.6 : 1);
    this.age += dt;
    if (this.age > this.rest && foresight.until > 7) this.move(still ? 3 : 1.9);
    this.goal.forEach((v, k) => {
      const way = this.to[k] - v;
      this.goal[k] = camera[k] ? this.to[k] : v + Math.sign(way) * Math.min(Math.abs(way), dt * this.pace[k]);
    });
    this.trail.forEach((v, i) => {
      const goal = i ? this.trail[i - 1] : this.goal;
      goal.forEach((x, k) => (v[k] += (x - v[k]) * -Math.expm1(-dt / (camera[k] ? 1.1 * this.lag : 0.5))));
    });
    this.clock += dt * pace;
    const speed =
      pace *
      (0.18 + 0.1 * this.bass + 0.06 * this.body + 0.05 * this.surge) *
      (1 - 0.55 * Math.min(1, this.gather));
    this.speed = soft(this.speed, speed, 0.5, 0.8);
    // The lattice repeats after 2, the two skins on it after 4.
    this.along = (this.along + dt * this.speed * this.next.shape[2]) % 4;
    this.roll += dt * pace * this.hand * (0.018 + 0.05 * this.body * Math.sin(0.11 * this.clock));
    this.last = this.next;
    this.next = this.now();
  }
  now() {
    const v = this.room(),
      { clock, bass, gather, hand } = this;
    const get = (k) => v[at[k]];
    const g = Math.min(1, gather),
      calm = 1 - 0.6 * g,
      breath = (1 - 0.14 * g) * (1 + 0.04 * bass);
    const wide = get('wide') * breath,
      high = get('high') * breath,
      x = hand * get('x'),
      y = get('y');
    return {
      shape: [
        orderOf(get('order')),
        get('tight') + 0.04 * bass + 0.05 * g + 0.02 * Math.sin(0.23 * clock),
        get('scale'),
        get('between') + 0.06 * Math.sin(0.19 * clock),
      ],
      shift: [
        this.along,
        get('out') + 0.05 * Math.sin(0.17 * clock) - 0.03 * bass,
        get('side') + 0.05 * Math.sin(0.13 * clock + 2),
        get('twist'),
      ],
      way: [0.028 * Math.sin(0.119 * clock), 0.022 * Math.sin(0.153 * clock + 1), this.roll],
      aisle: [x, y, wide, high],
      stand: [x + 0.36 * wide * Math.sin(0.21 * clock + 1), y + 0.36 * high * Math.sin(0.17 * clock), 0],
      fine: get('fine'),
      yaw: hand * get('yaw') + (0.16 * Math.sin(0.127 * clock) + 0.1 * Math.sin(0.071 * clock + 2)) * calm,
      pitch: get('pitch') + 0.12 * Math.sin(0.097 * clock + 1) * calm,
      tilt: hand * get('tilt') + 0.1 * Math.sin(0.083 * clock),
      light: [this.front, this.glow * smooth(13, 10, this.front) * smooth(-4, 0.5, this.front), g, bass],
    };
  }
  // Between two steps of the clock.
  view(k) {
    const { last, next } = this,
      out = {};
    for (const key in next) {
      const a = last[key],
        b = next[key];
      out[key] = Array.isArray(b)
        ? b.map((v, i) => {
            const d = v - a[i];
            return key === 'shift' && !i ? a[i] + k * (d - 4 * Math.round(d / 4)) : mix(a[i], v, k);
          })
        : mix(a, b, k);
    }
    return out;
  }
}
