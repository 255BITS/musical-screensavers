import { TAU, clamp, mix, smooth } from '../random.js';
import { armOf, count, reach } from './pendulum-wave.js';
import { Wings, leaf, lift } from './pendulum-wings.js';

const { sin, cos, min, max, PI, exp } = Math;

// The bough everything happens on.
export const bough = (x) => [
  2.35 + 0.3 * sin(0.21 * x + 0.9) + 0.07 * sin(0.63 * x),
  0.25 * sin(0.3 * x + 2),
  0.34 - 0.01 * x + 0.03 * sin(1.7 * x),
];
export const boughGLSL = /* glsl */ `
vec3 bough(float x){return vec3(x,2.35+.3*sin(.21*x+.9)+.07*sin(.63*x),.25*sin(.3*x+2.));}
float girth(float x){return .34-.01*x+.03*sin(1.7*x);}
`;

// When the acts begin, in seconds of the story.
const at = {
  reel: 10,
  crawl: 14,
  turn: 19.5,
  wrap: 23,
  hatch: 29.5,
  fly: 32.6,
  land: 37,
  leave: 41.2,
  sow: 47.5,
  end: 53.5,
};
// Where it sits down among the leaves.
const seat = -2.3;
export const nest = 5.4; // where on the bough it hangs itself up
const space = 0.55;

// eye, target and lens for a moment of the story
const shots = [
  [0, 0.5, -4.5, 14.7, 0, 0.05, 0, 35],
  [8, -0.9, -3.7, 14.4, 0, 0.25, 0, 35],
  [11.5, 0, 1.4, 13.6, 0, 1.2, 0, 34],
  [14.5, -0.4, 3.7, 11.4, -0.4, 2.8, 0, 34],
  [19, 2.4, 3.3, 11.4, 1, 2.4, 0, 34],
  [22.5, 4.3, 1.4, 9.4, 5, 1.2, 0, 34],
  [28.5, 6.5, 0.3, 7.4, 5.3, 0.75, 0, 34],
  [31.4, 5.8, -0.2, 9.6, 4.8, 0.6, 0, 35],
  [35, 0.4, -0.4, 15.4, 0, 0.5, 0, 36],
  [38.4, -1.4, 3.1, 8.6, -2.1, 3.1, 0, 33],
  [41.2, -1.9, 3.2, 8, -2.1, 3.15, 0, 33],
  [43.2, 0.3, 0.2, 15.6, 0, 0.4, 0, 36],
  [48.5, 0.6, -2.6, 16, 0, 0.2, 0, 36],
  [53.5, 0.5, -4.5, 14.7, 0, 0.05, 0, 35],
];

// The balls of a pendulum wave are reeled in to the bough, where they are the
// body of a caterpillar. It hangs itself up and sleeps in a shell; a butterfly
// comes out, with the same balls as the spots on its wings. It sits down, folds
// them, and is a leaf; and when it goes it leaves the balls on their threads.
export class Tale {
  constructor(design, still) {
    this.still = still;
    this.time = this.last = 0;
    this.round = 0;
    this.lastWave = 0;
    this.playing = false;
    this.first = design[6];
    this.bed = 0;
    this.balls = Array.from({ length: count }, () => ({
      at: [0, 0, 0],
      size: 0.262,
      way: [1, 0, 0],
      skin: 0,
      flat: 0,
      thread: 1,
    }));
    this.fly = { at: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, size: 0, open: 0, spent: 0, leaf: 0 };
    this.dress();
  }
  dress() {
    const f = (0.35 * (this.first + 2) + 0.35 * this.round + 3) % 1;
    this.wings = new Wings(Math.floor(3 * f));
    this.spots = Array.from({ length: count }, (_, i) => this.wings.spot(i));
  }
  // Let a complete wave pass before a musical accent can release the row.
  // Both renderers use the same timing, including a pause during the story.
  perform(dt, wave, meter, rare = false) {
    const music = meter.activity;
    const { punch } = meter.response;
    const force = 0.6 * punch[0] + 0.4 * punch[3];
    wave.step(dt * (0.17 + 0.83 * music), meter);
    if (!rare && wave.reunions > this.lastWave && music > 0.65 && force - this.bed > 0.13) this.playing = true;
    const round = this.round;
    this.step(this.playing ? dt * music : dt, force, rare || (!this.playing && this.time >= 2));
    if (this.round !== round) {
      this.playing = false;
      this.lastWave = wave.reunions;
    }
  }
  // Beats decide when the next thing happens; without one it happens anyway.
  step(dt, force, held) {
    this.last = this.time;
    const hit = force - this.bed > 0.2;
    this.bed = mix(this.bed, force, 1 - exp(-3 * dt));
    if (held && this.time < at.reel) return;
    const gate = [at.reel, at.hatch, at.leave, at.sow].find((x) => this.time < x && this.time + dt >= x);
    this.wait = gate && !hit ? (this.wait ?? 0) + dt : 0;
    if (gate && !hit && this.wait < 1.6) return;
    this.time += dt * (this.still ? 0.8 : 1);
    if (this.time >= at.end) {
      this.time -= at.end;
      this.last -= at.end;
      this.round++;
      this.dress();
    }
  }
  get resting() {
    return this.time < 3 || (this.round === 0 && this.time < at.reel - 1);
  }
  // Along the bough, over its front and down, with a hook at the end.
  path(q, out) {
    if (q < 0) {
      const x = nest + q,
        [y, z, r] = bough(x);
      return out.splice(0, 3, x, y + r + 0.27, z);
    }
    const [y, z, r] = bough(nest),
      wide = r + 0.27,
      over = (wide * PI) / 2,
      down = over + 2.75;
    if (q < over) {
      const a = q / wide;
      return out.splice(0, 3, nest + 0.1 * sin(a), y + wide * cos(a), z + wide * sin(a));
    }
    const drop = min(q, down) - over,
      a = max(0, q - down) / 0.55;
    out.splice(0, 3, nest + 0.1 + 0.55 * (1 - cos(a)), y - drop - 0.55 * sin(a), z + wide * exp(-0.7 * drop));
  }
  read(k, swing) {
    const t = mix(this.last, this.time, k),
      { balls, fly } = this;
    const reel = (i) => smooth(at.reel + 0.09 * i, at.reel + 2.1 + 0.09 * i, t);
    const wrap = smooth(at.wrap, at.wrap + 2.6, t);
    // The butterfly.
    const out = smooth(at.hatch, at.fly, t),
      free = smooth(at.fly - 0.6, at.fly + 3, t),
      gone = smooth(at.sow + 1.2, at.end - 1.2, t);
    const [by] = bough(nest);
    const a = t - at.fly;
    fly.open = smooth(at.hatch + 0.9, at.fly, t);
    fly.size =
      0.4 * smooth(at.hatch - 0.3, at.hatch + 0.6, t) +
      0.16 * fly.open +
      (this.wings.kind > 1 ? 0.13 : 0.16) * free;
    const leave = gone * gone;
    fly.at[0] = mix(nest, 1.5 * sin(0.62 * a), free) + 7 * leave;
    fly.at[1] =
      mix(
        by - 2.2 - 0.2 * out,
        (this.wings.kind > 1 ? 0.45 : 0.3) + 0.45 * sin(0.9 * a) + 0.13 * sin(swing.phase),
        free,
      ) +
      10 * leave;
    fly.at[2] = mix(0.1 + 0.6 * fly.open, 2.1 + 0.4 * sin(0.47 * a), free) + 1.5 * leave;
    fly.yaw = free * (0.2 * sin(0.55 * a + 0.6)) * (1 - gone);
    fly.pitch = free * (-0.3 + 0.14 * sin(0.4 * a)) - 0.5 * leave;
    fly.roll = -free * 0.17 * cos(0.62 * a) - 0.5 * leave;
    fly.phase = swing.phase;
    // It comes down on the bough, head along it, and shuts its wings.
    const sit = smooth(at.land - 1, at.land + 0.7, t) * smooth(at.leave + 1.5, at.leave + 0.1, t);
    fly.leaf = smooth(at.land + 0.4, at.land + 1.3, t) * smooth(at.leave + 0.65, at.leave, t);
    if (sit > 0) {
      const [sy, sz, sr] = bough(seat);
      const spot = [seat, sy + sr + 0.09, sz + 0.12];
      for (let c = 0; c < 3; c++) fly.at[c] = mix(fly.at[c], spot[c], sit);
      fly.at[2] += 1.1 * sin(PI * sit);
      fly.pitch = mix(fly.pitch, -PI / 2 + 0.2, sit);
      fly.yaw = mix(fly.yaw, -PI / 2 + 0.16, sit);
      fly.roll = mix(fly.roll, 0.03 * sin(1.3 * t), sit);
      fly.size = mix(fly.size, 0.4, sit);
    }
    // Colorless once the spots have left it.
    fly.spent = smooth(at.sow, at.sow + 1.6, t);
    // How far the head has come.
    const gap = mix(0.4, 0.2, smooth(at.turn, at.wrap, t));
    const head = mix(-1.9, 0, smooth(at.crawl - 1, at.turn, t)) + 5.7 * smooth(at.turn, at.wrap, t);
    const creep = smooth(at.crawl, at.crawl + 1, t) * (1 - smooth(at.turn + 1, at.wrap, t));
    // The body goes on in the swing of the row.
    const step = (i) => sin(swing.phase - 0.46 * i);
    const loose = smooth(-1, 1.6, t < at.sow ? t : t - at.end);
    for (let i = 0; i < count; i++) {
      const ball = balls[i],
        p = ball.at,
        up = reel(i);
      const x = (i - 11.5) * space;
      // 1. In the row.
      const [y, z] = bough(x);
      const arm = armOf(swing.ranks[i] / (count - 1));
      const phase = swing.phase + swing.ranks[i] * swing.spread;
      const angle = (swing.wide / reach) * sin(phase) * (0.86 + 0.3 * swing.push[i]) * (1 - up) * loose;
      const hang = [x, y - arm * cos(angle), z + arm * sin(angle)];
      ball.size = 0.262;
      ball.skin = ball.flat = 0;
      ball.thread = 1;
      ball.way.splice(0, 3, 1, 0, 0);
      p.splice(0, 3, ...hang);
      // 2. On the bough, or hanging from it.
      if (up > 0 && t < at.hatch + 1) {
        const spot = [0, 0, 0],
          next = [0, 0, 0];
        const q = head - (23 - i) * gap;
        this.path(q, spot);
        this.path(q + 0.12, next);
        // It creeps as a wave that runs through it.
        const hump =
          creep * 0.5 * (0.5 + 0.5 * step(i)) * smooth(23, 19, i) * smooth(-1, 5, i);
        const slope = creep * 0.23 * (step(i + 0.5) - step(i - 0.5));
        spot[2] += creep * 0.14 * cos(swing.phase - 0.46 * i);
        spot[1] += hump * (q < 0 ? 1 : 0.2);
        const rear =
          smooth(17.5, 23, i) * creep * (0.42 + 0.2 * sin(1.1 * t)) * smooth(0.6, -0.6, head - 0.3);
        spot[1] += rear;
        spot[0] -= 0.25 * rear;
        // First in front of the bough, then over it.
        const reach = up * (2 - up);
        p[0] = mix(p[0], spot[0], up);
        p[1] = mix(hang[1], spot[1], reach) + 0.35 * sin(PI * up);
        p[2] = mix(p[2], spot[2], up) + 0.75 * sin(PI * up) ** 1.5;
        ball.way.splice(
          0,
          3,
          next[0] - spot[0],
          next[1] - spot[1] + hump + rear + 0.3 * slope,
          next[2] - spot[2],
        );
        ball.skin = smooth(0.7, 1, up);
        const body = i === 23 ? 0.45 : mix(0.25, 0.37, smooth(-1, 5, i)) * (1 - 0.12 * smooth(18, 22, i));
        ball.size = mix(0.262, body, smooth(0.45, 1, up)) * (1 + 0.08 * swing.push[i] * creep);
        ball.thread = 1 - smooth(0.75, 0.97, up);
        // 3. In the shell.
        if (wrap > 0) {
          const u = i / 23,
            w = smooth(0.1 * u, 0.7 + 0.3 * u, wrap),
            s = 2.4 * i + 0.5 * t;
          const [ty, tz, tr] = bough(nest);
          p[0] = mix(p[0], nest + 0.16 * cos(s), w);
          p[1] = mix(p[1], ty - tr - 0.72 - 1.95 * u, w);
          p[2] = mix(p[2], tz + 0.16 * sin(s), w);
          ball.size = mix(ball.size, 0.13 + 0.2 * sin(PI * min(1, u * 0.9 + 0.12)), w);
          ball.skin = 1 - w;
        }
      }
      // 4. On the wings, and back to the threads one by one.
      if (t > at.hatch - 0.3) {
        const late = Math.abs(i - 11.5) / 11.5;
        const back = smooth(at.sow + 1.3 * late, at.sow + 2.6 + 1.6 * late, t);
        const put = this.place(this.spots[i], [0, 0, 0]);
        const on = smooth(at.hatch - 0.3, at.hatch + 0.6, t) * (1 - back);
        for (let c = 0; c < 3; c++) p[c] = mix(p[c], put.at[c], on);
        p[1] += -0.5 * sin(PI * back);
        ball.size = mix(ball.size, this.spots[i].size * fly.size * 1.05, on);
        // On the leaf they are drops of dew.
        ball.size *= 1 - 0.72 * on * fly.leaf;
        ball.flat = on * smooth(0, 0.8, fly.open);
        ball.skin *= 1 - on;
        ball.thread = t < at.sow ? 0 : smooth(0.35, 0.9, back);
        ball.way = mixWay(ball.way, put.normal, on);
      }
    }
    return t;
  }
  // A place on the flat wing, in the world.
  place(spot) {
    const { fly } = this;
    const a = mix(lift(spot.x, spot.wing, fly.phase, fly.open), 1.5, fly.leaf);
    const [lx, ly] = leaf(spot.wing, spot.s, spot.t);
    const x0 = mix(spot.x, lx, fly.leaf),
      y0 = mix(spot.y, ly, fly.leaf);
    const turn = ([x, y, z]) => {
      const [cr, sr, cp, sp, cy, sy] = [fly.roll, fly.pitch, fly.yaw].flatMap((v) => [cos(v), sin(v)]);
      [x, y] = [x * cr - y * sr, x * sr + y * cr];
      [y, z] = [y * cp - z * sp, y * sp + z * cp];
      return [x * cy + z * sy, y, z * cy - x * sy];
    };
    // The same ripple as in the shader.
    const s2 = spot.s ** 2,
      ripple =
        (1 - fly.leaf) * s2 * (0.035 * sin(8 * TAU * spot.t) + 0.13 * fly.open * sin(fly.phase - 6 * spot.t)) + 0.05;
    const p = turn([
      spot.side * (x0 * cos(a) - ripple * sin(a)),
      y0,
      x0 * sin(a) + ripple * cos(a),
    ]);
    return {
      at: p.map((v, c) => v * fly.size + fly.at[c]),
      normal: turn([-spot.side * sin(a), 0, cos(a)]),
    };
  }
  // The shell: how much of it is there, how far it is open, how ripe it is.
  shell(t) {
    return [
      smooth(at.wrap + 0.4, at.wrap + 2.8, t),
      smooth(at.hatch - 0.1, at.hatch + 1.5, t),
      smooth(at.wrap + 3, at.hatch, t),
      smooth(at.hatch + 1, at.fly + 0.6, t),
    ];
  }
  camera(t, out) {
    let i = 0;
    while (i < shots.length - 2 && t >= shots[i + 1][0]) i++;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => shots[clamp(i + k, 0, shots.length - 1)]);
    const long = c[0] - b[0],
      f = clamp((t - b[0]) / long);
    for (let n = 1; n < 8; n++) {
      const from = i ? ((c[n] - a[n]) / (c[0] - a[0])) * long : 0,
        to = i < shots.length - 2 ? ((d[n] - b[n]) / (d[0] - b[0])) * long : 0;
      const g = 1 - f;
      out[n - 1] =
        g * g * (1 + 2 * f) * b[n] + f * g * g * from + f * f * (3 - 2 * f) * c[n] - f * f * g * to;
    }
    return out;
  }
  // Where the picture is about the row alone.
  hanging(t) {
    return t < at.reel ? 1 : smooth(at.end - 1.5, at.end, t);
  }
}
const mixWay = (a, b, f) => a.map((x, i) => mix(x, b[i], f));
