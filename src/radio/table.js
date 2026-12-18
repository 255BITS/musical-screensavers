import { TAU, clamp } from '../random.js';

export const radius = 0.202,
  bumper = 0.401,
  width = 5.84,
  depth = 3.27;
const wall = [width - radius, depth - radius];
function bounce(ball, x, y, min, boost) {
  const ax = ball.x - x,
    ay = ball.y - y;
  const r = Math.hypot(ax, ay);
  if (r >= min) return 0;
  const nx = r ? ax / r : 1,
    ny = r ? ay / r : 0;
  ball.x = x + min * nx;
  ball.y = y + min * ny;
  const inwards = ball.u * nx + ball.v * ny;
  if (inwards >= 0) return 0;
  const impulse = boost - 1.93 * inwards;
  ball.u += impulse * nx;
  ball.v += impulse * ny;
  return impulse;
}

// A level glass bed with hidden magnetic pickups. Enforce contact first,
// then add the local musical kick along the bumper normal. A struck post
// keeps ringing for a few ticks even if its ball has already moved away.
export class Table {
  constructor(sample) {
    this.posts = Array.from({ length: 12 }, (_, i) => {
      const a = sample(2);
      const theta = (i * TAU) / 8 + Math.PI / 8;
      const outside = i < 8;
      const x = outside ? 4.3 * Math.cos(theta) : (i - 9.5) * 1.84;
      const y = outside ? 2.26 * Math.sin(theta) : i % 2 ? -0.46 : 0.46;
      return { x: x + 0.19 * a[2], y: y + 0.18 * a[3], w: 1 + 0.34 * a[4], phase: Math.PI * a[5], hit: 0 };
    });
    this.balls = Array.from({ length: 16 }, (_, i) => {
      const v = sample(0),
        orbit = sample(1);
      const t = (TAU * i) / 16 + v[1];
      const speed = 1.86 + 0.75 * v[0];
      return {
        x: ((i % 8) - 3.5) * 1.47,
        y: i < 8 ? -2.91 : 2.91,
        u: Math.cos(t) * speed,
        v: Math.sin(t) * speed,
        spin: 0.47 * orbit[1] + 0.79 * v[3],
        flow: 0.56 * orbit[3] + 0.71 * v[2],
        rotation: 0,
        phase: Math.PI * orbit[0],
      };
    });
    this.path = new Float32Array(4 * 16 * 32);
    this.head = 0;
    for (let j = 0; j < 32; j++) this.record();
  }
  // Each bumper carries two luminous arcs. Circuit sets their phase
  // and speed. A note opens them without moving the collision surface.
  rim(i, time, punch, inflect) {
    const p = this.posts[i];
    const note = punch[i % 3];
    const angle = p.phase + (i % 2 ? -1 : 1) * time * p.w + 0.72 * inflect[i % 4];
    const reach = 0.59 + 0.098 * note + 0.047 * inflect[1];
    return { angle, reach, note };
  }
  record() {
    this.head = (this.head + 1) & 31;
    this.balls.forEach(({ x, y, rotation }, i) => {
      const p = (this.head * 16 + i) * 4;
      this.path[p] = x;
      this.path[p + 1] = y;
      this.path[p + 2] = rotation;
    });
  }
  advance(dt, time, meter, pose) {
    const { posts, balls } = this;
    posts.forEach((post) => (post.hit *= Math.exp(-dt * 7.6)));
    const n = Math.ceil(dt * 120);
    const step = dt / n;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        const phase = a.phase + time * (0.85 + 0.18 * a.flow);
        const strength = 0.97 + meter.values[i % 12] * 1.43;
        const lift = 0.38 * pose[8] + 0.47 * a.spin;
        a.u += step * (strength * Math.sin(phase) + a.v * lift);
        a.v += step * (strength * Math.cos(phase * 1.31) - a.u * lift);
        const speed = Math.hypot(a.u, a.v);
        // Gentle drag and a bounded motor keep quiet passages alive.
        const drag = Math.min(1 + step * clamp(1.89 - speed, -0.68, 0.72), 5.86 / Math.max(0.001, speed));
        a.u *= drag;
        a.v *= drag;
        a.x += step * a.u;
        a.y += step * a.v;
        a.rotation += (step * speed) / radius;
        for (let j = 0; j < i; j++) {
          const b = balls[j];
          const dx = a.x - b.x,
            dy = a.y - b.y;
          if (Math.abs(dx) > 2 * radius || Math.abs(dy) > 2 * radius) continue;
          const r = Math.hypot(dx, dy);
          if (r >= 2 * radius) continue;
          const nx = r ? dx / r : 1,
            ny = r ? dy / r : 0;
          const d = radius - 0.5 * r;
          a.x += nx * d;
          a.y += ny * d;
          b.x -= nx * d;
          b.y -= ny * d;
          const q = Math.min(0, (a.u - b.u) * nx + (a.v - b.v) * ny) * 0.976;
          a.u -= q * nx;
          a.v -= q * ny;
          b.u += q * nx;
          b.v += q * ny;
        }
      }
      for (const a of balls) {
        for (let j = 0; j < posts.length; j++) {
          const p = posts[j];
          const impulse = bounce(
            a,
            p.x,
            p.y,
            radius + bumper,
            0.29 + p.w * (meter.values[j] * 0.92 + meter.attacks[j] * 1.33)
          );
          if (impulse > 0) p.hit = Math.max(p.hit, clamp(impulse * 0.22));
        }
        if (Math.abs(a.x) > wall[0]) {
          a.x = clamp(a.x, -wall[0], wall[0]);
          a.u = -0.96 * a.u;
        }
        if (Math.abs(a.y) > wall[1]) {
          a.y = clamp(a.y, -wall[1], wall[1]);
          a.v = -0.96 * a.v;
        }
      }
    }
    this.record();
  }
}
