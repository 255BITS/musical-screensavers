// How the fish of the pond keep out of one another, and how the small ones get
// up the falls. Staging throughout: nothing here comes from a network.
import { clamp, mix, TAU } from '../random.js';

const knots = 64,
  lip = 13,
  rise = 4,
  deep = 0.42;
const point = [0, 0];
const wrap = (a) => a - TAU * Math.round(a / TAU);

// Put each koi, and the wake it remembers, where the ring has it, and turn the
// wheel so that the place it will make for next is just ahead of it.
export function follow(tale) {
  const { leap, hand } = tale;
  for (const f of tale.fish) {
    const to = leap.place(f.k, 0, Math.min(f.size, 5), hand),
      dx = to[0] - leap.x,
      dy = to[1] - leap.y,
      r = Math.hypot(dx, dy),
      a = Math.atan2(dy, dx);
    f.x = to[0];
    f.y = to[1];
    f.z = -deep;
    f.h = a + (hand * Math.PI) / 2;
    f.v = 1.5;
    for (let i = 0; i < f.trail.length; i++) {
      const b = a - (hand * i * 0.07) / r,
        p = f.trail[i];
      p[0] = leap.x + r * Math.cos(b);
      p[1] = leap.y + r * Math.sin(b);
      p[2] = -deep;
    }
    if (!f.k) tale.wheel = a - tale.tip - hand * 0.1;
  }
}

// From (x, y) toward a point of the ring by angle and distance about its middle,
// never by the straight line, which leads both fish through the same spot.
export function round(tale, at, n, x, y, to, share) {
  const { leap, swung } = tale;
  const ax = x - leap.x,
    ay = y - leap.y,
    bx = to[0] - leap.x,
    by = to[1] - leap.y,
    from = Math.atan2(ay, ax);
  // The same way round as a moment ago, or as the knot before this one.
  const like = Number.isNaN(swung[at]) ? (n ? swung[at - 1] : 0) : swung[at],
    turn = like + wrap(Math.atan2(by, bx) - from - like);
  swung[at] = turn;
  const r = mix(Math.hypot(ax, ay), Math.hypot(bx, by), share),
    a = from + turn * share;
  point[0] = leap.x + r * Math.cos(a);
  point[1] = leap.y + r * Math.sin(a);
  return point;
}

// A small fish is pushed aside by the flank of a big one, and by its snout
// before it gets there. `half` is the small one's own reach.
export function giveWay(tale, s, half, dt) {
  const { now } = tale;
  for (let k = 0; k < 2; k++)
    for (let n = -3; n < 51; n += 3) {
      const o = (k * knots + Math.max(0, n)) * 8,
        lead = n < 0 ? 0.55 : 0,
        dx = s.x - now[o] - lead * now[o + 4],
        dy = s.y - now[o + 1] - lead * now[o + 5],
        // A head is wider than the tip of a nose, and the fins reach out past the flank.
        room = Math.max(now[o + 3] * (n >= 9 && n < 24 ? 1.45 : 1), n < 9 ? 0.45 : 0) + 0.12 + half,
        d = dx * dx + dy * dy;
      if (d >= room * room || Math.abs(s.z - now[o + 2]) > 1.1) continue;
      const far = Math.sqrt(d) || 0.01,
        deep_ = (room - far) / room,
        push = 78 * dt * deep_,
        aside = Math.min(room - far, 2.4 * dt * deep_);
      s.u += (dx / far) * push;
      s.v += (dy / far) * push;
      s.x += (dx / far) * aside;
      s.y += (dy / far) * aside;
    }
}

// The dragon behind looks where it will be, and where that is on the other's
// body it rises to pass over it. The one below ducks and swerves out from under,
// and the water between them is struck.
export function overtake(tale, f, other, dt) {
  const x = f.x + Math.cos(f.h) * 1.6,
    y = f.y + Math.sin(f.h) * 1.6;
  let over = -99;
  for (let i = 0; i < other.trail.length; i += 3) {
    const p = other.trail[i];
    if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < 6.8 || (p[0] - f.x) ** 2 + (p[1] - f.y) ** 2 < 2.6) over = Math.max(over, p[2]);
  }
  if (over <= -99) {
    f.over = false;
    return;
  }
  f.z += (Math.min(rise + 3.4, over + 1.5) - f.z) * -Math.expm1(-dt * 4.5);
  if (!f.over) tale.ripple(x, y, 1.3);
  f.over = true;
  const nx = -Math.sin(other.h),
    ny = Math.cos(other.h),
    away = (f.x - other.x) * nx + (f.y - other.y) * ny > 0 ? -1 : 1;
  other.x += away * nx * 2.2 * dt;
  other.y += away * ny * 2.2 * dt;
  other.z += (rise + 0.5 - other.z) * -Math.expm1(-dt * 3);
}

// When the koi have gone up, the small ones follow by the way they went: each
// in turn leaps from below the falls into the pond above. True while it leaps.
export function vaulting(tale, s, i, dt) {
  const { act, age } = tale;
  if (!(s.fly >= 0)) {
    const ready = act === 'fly' && s.y < lip && age > 1.9 + 0.09 * i;
    if (!ready || (s.y < lip - 5 && age < 7)) return false;
    s.fly = 0;
    s.x0 = s.x;
    s.y0 = s.y;
    s.z0 = s.z;
    s.x1 = clamp(s.x + 5 * s.dx, -5, 5);
    s.y1 = lip + 2.6 + 3 * (s.dy + 0.5);
    s.long = 0.55 + 0.07 * (s.y1 - s.y0);
    if (i % 4 === 0) tale.ripple(s.x, s.y, 0.6);
  }
  s.fly += dt / s.long;
  const u = Math.min(1, s.fly);
  s.x = mix(s.x0, s.x1, u);
  s.y = mix(s.y0, s.y1, u);
  s.z = mix(s.z0, rise - 0.62, u) + 10 * u * (1 - u);
  s.h = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
  s.stroke += dt * 16;
  s.hop = -1;
  if (u === 1) {
    s.fly = -1;
    s.u = (s.x1 - s.x0) / s.long / 3;
    s.v = (s.y1 - s.y0) / s.long / 3;
    if (i % 3 === 0) tale.ripple(s.x, s.y, 0.7);
  }
  return true;
}
