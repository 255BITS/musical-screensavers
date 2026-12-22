import { clamp, mix, random, smooth, TAU } from '../../random.js';
import { string } from './cumulus-herd.js';

// Clouds as heaps of balls in three sizes. A cloud changes its shape by giving
// every ball a place in the next one, chosen so that none has far to go. They
// hang on soft springs, so everything arrives late and settles.
// The drawings are a quarter smaller than the figures (and training/figures.py
// leaves a margin of three percent).
const span = 1.25 / 0.97;
const spring = 7.5,
  loss = 13;

// Lay balls on a figure: the large ones are its body, the others sit where the
// learned particles of the drawing are.
export function sculpt(shape, sizes, rng, net) {
  const n = sizes[0] + sizes[1] + sizes[2];
  const names = Object.keys(shape.parts);
  const out = {
    shape,
    names,
    x: new Float32Array(n),
    y: new Float32Array(n),
    z: new Float32Array(n),
    r: new Float32Array(n),
    s: new Float32Array(n),
    part: new Uint8Array(n),
  };
  const put = (i, x, y, z, r, s, part) => {
    out.x[i] = x;
    out.y[i] = y;
    out.z[i] = z;
    out.r[i] = r;
    out.s[i] = s;
    out.part[i] = part;
  };
  const weight = names.map((name) => {
    const row = shape.parts[name];
    let sum = 0;
    for (let i = 1; i < row.length; i++)
      sum +=
        Math.hypot(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1]) / (row[i][3] + row[i - 1][3] + 0.02);
    return 2 * sum + 0.6;
  });
  const total = weight.reduce((a, b) => a + b, 0);
  const balls = [];
  let used = 0,
    sum = 0;
  names.forEach((name, part) => {
    sum += weight[part];
    // Too many in a row would show as ribs. What is left over goes to the skin.
    const until = Math.max(used + 2, Math.round((sizes[0] * sum) / total));
    const count = Math.min(
      Math.ceil((shape.parts[name][0][3] < 0.2 ? 3.8 : 2.6) * weight[part]) + 1,
      Math.min(sizes[0] - 2 * (names.length - 1 - part), until) - used,
    );
    for (const { ball, s } of string(shape.parts[name], count)) {
      // Not quite in line, or their rims would show as rings.
      if (ball[3] > 0.15)
        for (let j = 0; j < 4; j++) ball[j] += (rng() - (j < 3 ? 0.5 : 0.7)) * 0.2 * ball[3];
      put(used++, ...ball, s, part);
      balls.push([...ball, s, part]);
    }
  });
  // The skin.
  const dot = new Float32Array(2),
    code = new Float32Array(2),
    start = Math.floor(rng() * 2048);
  for (let i = used; i < n; i++) {
    const small = i >= sizes[0] + sizes[1];
    let ball, x, y, z;
    if (net) {
      const row = (start + (i - used) * 787) % net.count;
      code[0] = net.prior[2 * row];
      code[1] = net.prior[2 * row + 1];
      net.run(code, 0, dot, 0);
      [x, y] = dot;
      x *= span;
      y *= span;
      z = -9;
      let near = 9;
      for (const b of balls) {
        const d = Math.hypot(x - b[0], y - b[1]) / b[3];
        // The front ball at this place, or else the nearest.
        if (d < 0.97) {
          const top = b[2] + b[3] * Math.sqrt(1 - d * d);
          if (near >= 0.97 || top > z) {
            z = top;
            ball = b;
          }
        }
        if (d < near) {
          near = d;
          if (d >= 0.97) ball = b;
        }
      }
    } else {
      ball = balls[Math.floor(rng() * balls.length)];
      const a = TAU * rng(),
        d = Math.sqrt(rng());
      x = ball[0] + ball[3] * d * Math.cos(a);
      y = ball[1] + ball[3] * d * Math.sin(a);
    }
    const [bx, by, bz, br, s, part] = ball;
    const r = br * (small ? 0.2 + 0.14 * rng() : 0.4 + 0.2 * rng()) + (small ? 0.006 : 0.004);
    let dx = x - bx,
      dy = y - by;
    const d = Math.hypot(dx, dy) || 1,
      reach = br - (small ? 0.45 : 0.62) * r;
    if (d > reach) {
      dx *= reach / d;
      dy *= reach / d;
    }
    z = bz + Math.sqrt(Math.max(0, br * br - dx * dx - dy * dy)) - 0.45 * r;
    put(i, bx + dx, by + dy, z, r, s, part);
  }
  return out;
}

// Reorder `to` so that ball i goes to a place near where ball i is now.
// Sliced transport first: it moves the whole crowd in one smooth flow.
function match(px, py, to, sizes, rng) {
  const order = new Uint16Array(to.x.length);
  let at = 0;
  for (const n of sizes) {
    const x = new Float32Array(n),
      y = new Float32Array(n),
      a = new Uint16Array(n).map((_, i) => i),
      b = a.slice(),
      u = new Float32Array(n),
      v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      x[i] = px[at + i];
      y[i] = py[at + i];
    }
    for (let k = 0; k < 14; k++) {
      const t = Math.PI * rng(),
        c = Math.cos(t),
        s = Math.sin(t);
      for (let i = 0; i < n; i++) {
        u[i] = x[i] * c + y[i] * s;
        v[i] = to.x[at + i] * c + to.y[at + i] * s;
      }
      a.sort((i, j) => u[i] - u[j]);
      b.sort((i, j) => v[i] - v[j]);
      for (let i = 0; i < n; i++) {
        const d = v[b[i]] - u[a[i]];
        x[a[i]] += d * c;
        y[a[i]] += d * s;
      }
    }
    const free = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) {
      let best = 0,
        low = Infinity;
      for (let j = 0; j < free.length; j++) {
        const d = (to.x[at + free[j]] - x[i]) ** 2 + (to.y[at + free[j]] - y[i]) ** 2;
        if (d < low) {
          low = d;
          best = j;
        }
      }
      order[at + i] = at + free[best];
      free[best] = free[free.length - 1];
      free.pop();
    }
    at += n;
  }
  const out = { ...to };
  for (const key of ['x', 'y', 'z', 'r', 's', 'part']) out[key] = to[key].map((_, i) => to[key][order[i]]);
  return out;
}

// Where the joints of a figure are at this moment.
function pose(target, t, act, beat) {
  const { shape, names } = target;
  const parts = names.map((name) => {
    const { turn = 0, x = 0, y = 0 } = shape.sway(name, t, act, beat) ?? {};
    const [px, py] = shape.parts[name][0];
    return { turn, x, y, px, py, up: -1 };
  });
  for (const [name, parent] of Object.entries(shape.joints ?? {}))
    parts[names.indexOf(name)].up = names.indexOf(parent);
  return parts;
}
const spot = [0, 0];
function bend(parts, part, s, x, y) {
  let p = parts[part];
  for (;;) {
    const a = p.turn * s,
      c = Math.cos(a),
      q = Math.sin(a),
      dx = x - p.px,
      dy = y - p.py;
    x = p.px + c * dx - q * dy + p.x * s;
    y = p.py + q * dx + c * dy + p.y * s;
    if (p.up < 0) break;
    p = parts[p.up];
    s = 1;
  }
  spot[0] = x;
  spot[1] = y;
  return spot;
}

// Balls that stand for something, `to`, at a seat in the sky.
class Figure {
  get shape() {
    return this.to.shape;
  }
  // From a point of the figure to the sky.
  at(x, y, part, figure = this.to, joints = this.parts) {
    const i = part ? figure.names.indexOf(part) : -1;
    if (i >= 0 && joints) [x, y] = bend(joints, i, 1, x, y);
    const { seat } = this;
    x *= seat.scale * seat.dir;
    y *= seat.scale;
    const c = Math.cos(seat.turn),
      q = Math.sin(seat.turn);
    return [seat.x + c * x - q * y, seat.y + q * x + c * y];
  }
}

// One cloud: the balls [first, first + count) of the sky, a seat, and the figure
// it is or is turning into.
class Cloud extends Figure {
  constructor(sky, first, sizes) {
    super();
    Object.assign(this, { sky, first, sizes });
    this.count = sizes[0] + sizes[1] + sizes[2];
    this.seat = { x: 0, y: 0, z: 0, scale: 1, dir: 1, turn: 0, squash: 0 };
    this.q = 1;
    this.act = 0;
    this.show = 1;
    this.warm = 0;
  }
  start(target) {
    this.from = this.to = target;
  }
  // Turn into another figure within some seconds.
  become(target, seconds) {
    if (this.shape === target.shape) return;
    const { sky } = this;
    this.settle();
    this.to = match(this.from.x, this.from.y, target, this.sizes, sky.rng);
    this.q = 0;
    this.rate = 1 / seconds;
    // Neighbours leave together, one side of the cloud first.
    this.delay = this.to.x.map((x, i) =>
      clamp(0.5 + 0.34 * x + 0.2 * this.to.y[i] + 0.16 * (sky.rng() - 0.5)),
    );
  }
  // Take the halfway shape as the new beginning if a change comes early.
  settle() {
    const { from, to } = this;
    if (this.q >= 1) {
      this.from = to;
      return;
    }
    const now = { ...to, x: to.x.slice(), y: to.y.slice(), z: to.z.slice(), r: to.r.slice() };
    for (let i = 0; i < this.count; i++) {
      const k = this.ease(this.delay[i]);
      for (const key of 'xyzr') now[key][i] = mix(from[key][i], to[key][i], k);
    }
    this.from = now;
  }
  ease(delay) {
    return smooth(0, 1, 1.45 * this.q - 0.45 * delay);
  }
  step(dt, t, beat) {
    const { sky, first, from, to, seat } = this;
    this.q = Math.min(1, this.q + dt * (this.rate ?? 1));
    this.parts = pose(to, t, this.act, beat);
    const old = (this.old = this.q < 1 ? pose(from, t, 0, beat) : null);
    const c = Math.cos(seat.turn),
      q = Math.sin(seat.turn),
      wide = 1 + 0.5 * seat.squash,
      high = 1 - seat.squash;
    for (let i = 0; i < this.count; i++) {
      let [x, y] = bend(this.parts, to.part[i], to.s[i], to.x[i], to.y[i]);
      let z = to.z[i],
        r = to.r[i];
      if (old) {
        const k = this.ease(this.delay[i]);
        const [a, b] = bend(old, from.part[i], from.s[i], from.x[i], from.y[i]);
        x = mix(a, x, k);
        y = mix(b, y, k);
        z = mix(from.z[i], z, k);
        // Halfway the large ones swell and the small ones sink into them, so it
        // stays one cloud.
        r = mix(from.r[i], r, k) * (1 + (i < this.sizes[0] ? 1.1 : -1.3) * k * (1 - k));
      }
      x *= seat.scale * seat.dir * wide;
      y = (y + 0.6) * high * seat.scale - 0.6 * seat.scale;
      const g = 4 * (first + i);
      sky.goal[g] = seat.x + c * x - q * y;
      sky.goal[g + 1] = seat.y + q * x + c * y;
      sky.goal[g + 2] = seat.z + z * seat.scale;
      sky.goal[g + 3] = r * seat.scale * this.show;
      sky.warm[first + i] = this.warm;
    }
  }
}

export class Sky {
  constructor(groups, spray, rng) {
    this.rng = rng;
    let n = 0;
    this.clouds = groups.map((sizes) => {
      const cloud = new Cloud(this, n, sizes);
      n += cloud.count;
      return cloud;
    });
    this.moving = n;
    this.count = n + spray;
    this.spray = {
      count: spray,
      next: 0,
      life: new Float32Array(spray),
      size: new Float32Array(spray),
      fall: new Float32Array(spray),
    };
    for (const key of ['now', 'last', 'speed', 'goal']) this[key] = new Float32Array(4 * this.count);
    this.warm = new Float32Array(this.count);
    this.delay = this.warm.map(() => rng());
    this.giant = null;
  }
  // All clouds of the sky become one. Balls of a size do the work of that size.
  gather(shape, net, seat) {
    const sizes = [0, 1, 2].map((k) => this.clouds.reduce((sum, c) => sum + c.sizes[k], 0));
    const place = [];
    // A body needs no more large balls when it is larger. The rest are skin.
    const large = Math.min(sizes[0], 78);
    sizes[1] += sizes[0] - large;
    sizes[0] = large;
    for (let k = 0; k < 3; k++)
      for (const c of this.clouds) {
        const from = c.first + c.sizes.slice(0, k).reduce((a, b) => a + b, 0);
        for (let j = 0; j < c.sizes[k]; j++) place.push(from + j);
      }
    const x = place.map((i) => (this.now[4 * i] / seat.scale) * 0.7 * seat.dir),
      y = place.map((i) => ((this.now[4 * i + 1] - 0.25) / seat.scale) * 0.8);
    const to = match(x, y, sculpt(shape, sizes, this.rng, net), sizes, this.rng);
    this.giant = Object.assign(new Figure(), { to, place, seat, q: 0, show: 1 });
  }
  puff(x, y, vx, vy, size, warm = 0, fall = 0.05) {
    const { spray, now, last, speed } = this;
    const k = spray.next++ % spray.count,
      i = this.moving + k;
    now.set([x, y, 0.35 + 0.1 * this.rng(), 0], 4 * i);
    last.set(now.subarray(4 * i, 4 * i + 4), 4 * i);
    speed.set([vx, vy], 4 * i);
    this.warm[i] = warm;
    spray.life[k] = 1e-4;
    spray.size[k] = size;
    spray.fall[k] = fall;
  }
  step(dt, t, beat) {
    const { now, last, speed, goal, giant, spray } = this;
    last.set(now);
    for (const cloud of this.clouds) cloud.step(dt, t, beat);
    if (giant) {
      const { to: target, place, seat } = giant;
      const parts = (giant.parts = pose(target, t * 0.62, 0, 0.4 * beat));
      const c = Math.cos(seat.turn),
        s = Math.sin(seat.turn);
      for (let j = 0; j < place.length; j++) {
        const i = place[j],
          q = smooth(0, 1, 1.5 * giant.q - 0.5 * this.delay[i]);
        if (q <= 0) continue;
        const [bx, by] = bend(parts, target.part[j], target.s[j], target.x[j], target.y[j]);
        const x = bx * seat.scale * seat.dir,
          y = by * seat.scale,
          g = 4 * i;
        goal[g] = mix(goal[g], seat.x + c * x - s * y, q);
        goal[g + 1] = mix(goal[g + 1], seat.y + s * x + c * y, q);
        goal[g + 2] = mix(goal[g + 2], target.z[j] * seat.scale, q);
        goal[g + 3] = mix(goal[g + 3], target.r[j] * seat.scale, q);
        this.warm[i] *= 1 - q;
      }
    }
    for (let i = 0; i < 4 * this.moving; i++) {
      speed[i] += (spring * spring * (goal[i] - now[i]) - loss * speed[i]) * dt;
      now[i] += speed[i] * dt;
    }
    const drag = Math.exp(-dt * 1.7);
    for (let k = 0; k < spray.count; k++) {
      if (!spray.life[k]) continue;
      const g = 4 * (this.moving + k),
        age = (spray.life[k] += dt);
      speed[g] *= drag;
      speed[g + 1] = speed[g + 1] * drag - dt * spray.fall[k];
      now[g] += speed[g] * dt;
      now[g + 1] += speed[g + 1] * dt;
      // What falls back is gone before it lands, and fire is there at once.
      const brief = spray.fall[k] > 0.3 ? 0.5 : 1,
        quick = this.warm[this.moving + k] ? 0.25 : 0.6;
      now[g + 3] =
        spray.size[k] * smooth(0, quick * brief, age) * (1 - smooth(1.2 * brief, 3.2 * brief, age));
      if (age > 3.2) spray.life[k] = 0;
    }
  }
  // Without a journey: for the first picture.
  rest() {
    this.step(1 / 30, 0, 0);
    this.now.set(this.goal);
    this.last.set(this.goal);
    this.speed.fill(0);
  }
  read(out, fraction) {
    const { now, last } = this;
    for (let i = 0; i < out.length; i++) out[i] = last[i] + (now[i] - last[i]) * fraction;
  }
}
