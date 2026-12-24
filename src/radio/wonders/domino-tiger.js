import { TAU, clamp, mix, smooth } from '../../random.js';
import { fall, flat } from './domino-fall.js';
import { COLS, ROWS, blob, grain, line, oval, sheet, wash, wedge } from './domino-pictures.js';

// The set piece. All dominoes fall at once in rings from the middle, and from
// then on the field is a mechanical display. Whatever changes in the picture
// makes a domino jump up; upright it hides its face, and it comes down again in
// another color. So a tiger can run across the table.
const { sin, cos, PI, hypot, atan2 } = Math;
const fine = 4;
const ink = '#1b0a12';
// The tiger canters on a horse's recorded canter (w.gaits), this many cells to a
// height of the withers. The grass goes by as fast as its planted paws go back.
const tall = 16,
  pictures = 8;

// Two bones from a to b, bent to one side.
function knee(a, b, l, m, side) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = clamp(hypot(dx, dy), 0.1, l + m - 0.05);
  const bend = Math.acos(clamp((l * l + d * d - m * m) / (2 * l * d), -1, 1));
  const t = atan2(dy, dx) + side * bend;
  return [a[0] + l * cos(t), a[1] + l * sin(t)];
}

// pose: the stride at this moment; late: its trunk a little earlier.
function tigerFrame(pose, late, way, place, lift, crouch) {
  const c = sheet(fine);
  c.fillStyle = wash(c, ['#0a1550', '#1c2f8c', '#4a3fa0', '#a8508c'], 0, 0, 0, 56);
  c.fillRect(0, 0, COLS, ROWS);
  oval(c, '#ffe9a6', 88, 19, 14.5);
  oval(c, '#f3cd74', 84, 16, 3.2);
  oval(c, '#f3cd74', 92, 24, 2.4);
  oval(c, '#f3cd74', 94, 13, 1.7);
  for (let i = 0; i < 17; i++)
    oval(c, '#fff3c4', (7 + i * 47.3) % 120, 2 + ((i * 19.7) % 30), i % 3 ? 0.55 : 0.85);
  // Hills and grass go by, the near ones faster.
  const ridge = (paint, base, high, wide, speed) => {
    const p = [];
    for (let x = -6; x <= 126; x += 4) {
      const k = (x + way * speed) / wide;
      p.push([x, base - high * (0.5 + 0.5 * sin(k) + 0.35 * sin(2.3 * k + 1))]);
    }
    blob(c, paint, [...p, [130, 90], [-10, 90]]);
  };
  ridge('#2b2470', 50, 10, 15, 0.25);
  ridge('#17335f', 57, 7, 9, 0.5);
  c.fillStyle = '#0d5a58';
  c.fillRect(0, 58.5, COLS, 12);
  for (let i = 0; i < 26; i++) {
    const x = ((((i * 21.7 - way) % 150) + 150) % 150) - 15,
      s = i % 3;
    wedge(
      c,
      ['#2fae7c', '#7ed67a', '#1a8a72'][s],
      [0, 1, 2, 3].map((k) => [x - 1.1 * k * k * 0.5, 69 - (2.6 + s) * k]),
      2.4,
    );
  }

  const { legs, rise, front, rear } = pose;
  const a = TAU * pose.phase;
  // The back arches when the feet come together and stretches in the leap.
  const pull = clamp((legs[1].x + legs[3].x - legs[0].x - legs[2].x) / 1.2, -1, 1);
  const x = place,
    y = 36 - lift + crouch - 1.6 * tall * rise;
  const reach = 17 + 2.6 * pull;
  const hip = [x - reach, y + 1.2 - 1.6 * tall * (rear - rise)],
    chest = [x + reach - 2, y - 1.6 * tall * (front - rise)],
    spine = [x - 1, y - 4.4 + 2.6 * pull];
  const ground = 61.5 - 0.92 * lift;
  const leg = (root, which, back, near) => {
    // Under where the shoulder or hip is on average, so a planted paw stays.
    const step = legs[which];
    const foot = [
      x + (back ? -19 : 18) + tall * step.x + (near ? 0 : back ? 1.5 : -1.5),
      ground - 1.4 * tall * step.y - (lift > 1 ? 3 : 0),
    ];
    const l = back ? 11.5 : 10.5,
      m = back ? 13 : 12.5;
    const joint = knee(root, foot, l, m, back ? -1 : 1);
    const hide = near ? '#ff8a1c' : '#a84310';
    const thick = back ? 8.6 : 7.2;
    line(c, hide, thick, [root, [mix(root[0], joint[0], 0.6), mix(root[1], joint[1], 0.6)]]);
    line(c, hide, 5, [root, joint, [mix(joint[0], foot[0], 0.55), mix(joint[1], foot[1], 0.55)]]);
    line(c, hide, 3.6, [joint, foot]);
    line(c, near ? '#fff0d0' : '#c89a78', 3.6, [foot, [foot[0] + 2.4, foot[1] + 0.2]]);
    if (near)
      for (const k of [0.25, 0.6]) {
        const p = [mix(root[0], joint[0], k + 0.2), mix(root[1], joint[1], k + 0.2)];
        line(c, ink, 1.2, [
          [p[0] - 2.6, p[1] - 0.4],
          [p[0] + 2.2, p[1] + 0.5],
        ]);
      }
  };
  const tail = [0, 1, 2, 3, 4, 5].map((k) => [
    hip[0] - 4 - 5.2 * k,
    hip[1] - 2 - 1.6 * k + (1 + 0.9 * k) * sin(a - 0.8 * k) - (k > 3 ? 2 : 0),
  ]);
  line(c, '#f27a18', 3.4, tail);
  for (let k = 2; k < 6; k++) oval(c, ink, tail[k][0], tail[k][1], k === 5 ? 2.2 : 1.1, 2);
  leg(chest, 3, false, false);
  leg(hip, 2, true, false);

  const fur = wash(c, ['#ffb02e', '#ff8a1c', '#f0640f'], 0, y - 11, 0, y + 10);
  const body = [
    [hip[0] - 7, hip[1] - 2],
    [hip[0] - 1, hip[1] - 8],
    [spine[0], spine[1] - 4.4],
    [chest[0] - 1, chest[1] - 8.6],
    [chest[0] + 8, chest[1] - 8.6],
    [chest[0] + 8.5, chest[1] + 2],
    [chest[0] + 1, chest[1] + 8.4],
    [spine[0] + 2, spine[1] + 11 - pull],
    [hip[0] + 4, hip[1] + 6.4],
    [hip[0] - 5, hip[1] + 5],
  ];
  blob(c, fur, body);
  line(c, '#fff0d0', 3, [
    [chest[0] + 6, chest[1] + 4.4],
    [chest[0], chest[1] + 7],
    [spine[0] + 2, spine[1] + 9.6 - pull],
    [hip[0] + 5, hip[1] + 5.4],
  ]);
  leg(hip, 0, true, true);
  leg(chest, 1, false, true);
  for (let i = 0; i < 8; i++) {
    const k = i / 7;
    const px = mix(hip[0] - 3, chest[0] + 3, k),
      top = mix(mix(hip[1], spine[1] + 3, sin(PI * k)), mix(spine[1] + 3, chest[1], k), k) - 8.6;
    wedge(
      c,
      ink,
      [
        [px - 1.4, top],
        [px + 0.4, top + 4],
        [px - 0.2, top + 8],
        [px - 1.6, top + 11],
      ],
      2.7,
    );
  }
  // The head keeps level, as the head of a hunter does.
  // It is heavy, and follows the shoulders a little late.
  const h = [chest[0] + 13.5, mix(chest[1], 33 - lift + crouch - 1.6 * tall * late.front, 0.6) - 7.5];
  oval(c, '#e2660f', h[0] - 4.4, h[1] - 6, 2.7);
  oval(c, ink, h[0] - 4.2, h[1] - 5.8, 1.4);
  oval(c, fur, h[0], h[1], 8, 7.2, 0.12);
  oval(c, '#fff0d0', h[0] + 1.6, h[1] + 4, 5.2, 3.6, 0.1);
  oval(c, '#fffaf0', h[0] + 7, h[1] + 2.2, 4, 3.3);
  oval(c, '#d8506a', h[0] + 10.2, h[1] + 0.4, 1.4, 1.2);
  line(c, ink, 0.9, [
    [h[0] + 9.6, h[1] + 3.4],
    [h[0] + 6.6, h[1] + 4.6],
    [h[0] + 4.4, h[1] + 3.8],
  ]);
  oval(c, '#fff3b0', h[0] + 3.6, h[1] - 1.8, 1.9, 1.5);
  oval(c, ink, h[0] + 4.2, h[1] - 1.7, 0.95);
  for (const [u, v] of [
    [-1, -7],
    [2, -6.6],
    [-6.6, -0.6],
    [-5.4, 3],
  ])
    line(c, ink, 1.3, [
      [h[0] + u, h[1] + v],
      [h[0] + u * 0.62, h[1] + v * 0.55],
    ]);
  return grain(c, fine);
}

export class Hunt {
  constructor(game, beat) {
    this.game = game;
    this.from = beat;
    this.age = 0;
    this.frame = -1;
    this.color = new Uint8Array(4 * fall.field);
    // Seconds since a domino last jumped, or below 0 while it stands.
    this.jump = new Float32Array(fall.field).fill(-1);
    this.ring = Float32Array.from({ length: fall.field }, (_, i) =>
      hypot((i % COLS) - (COLS - 1) / 2, Math.floor(i / COLS) - (ROWS - 1) / 2),
    );
    this.quiet = false;
  }
  over() {
    return this.quiet;
  }
  picture(t, beat) {
    // A picture every quarter beat: two beats to a stride on the spot.
    const k = Math.floor(4 * beat);
    if (k === this.frame && this.now) return;
    this.frame = k;
    const run = smooth(3, 5.6, t),
      gone = smooth(11, 13, t);
    const jump = Math.max(0, sin(PI * clamp((t - 7.4) / 1.5)));
    const place = this.game.still ? 60 : mix(-46, 57, run) + 112 * gone ** 1.5;
    const stride = this.game.w.gaits.stride('canter'),
      long = stride.length * tall,
      way = this.game.still ? 0 : (long / pictures) * (k - Math.floor(4 * this.from));
    // The legs go by the ground covered: the grass gone by and its own way.
    const phase = this.game.still ? k / pictures : (way + place + 46) / long;
    // It gathers before the leap and gives at the knees on landing.
    const sink = (at) => Math.max(0, 1 - ((t - at) / 0.3) ** 2);
    this.now = tigerFrame(
      stride.pose(phase),
      stride.trunk(phase - 0.12),
      way,
      place,
      10 * jump,
      3 * (sink(7.25) + sink(9.15)),
    );
  }
  step(dt, beat, age) {
    const { game, jump, ring, color, now: before } = this;
    const { angle, struck } = game;
    this.age = age >= 0 ? age : this.age + dt;
    const t = this.age;
    this.picture(t, beat);
    const { now } = this;
    const face = game.front.image.data;
    this.quiet = t > 14.4;
    for (let i = 0; i < fall.field; i++) {
      const o = 4 * i;
      struck[i] *= 0.8;
      if ((t - 1.35) * 64 < ring[i] || (14.2 - t) * 64 < ring[i]) {
        // It gets up, or waits for its turn.
        jump[i] = -1;
        if (t * 90 > ring[i]) angle[i] *= Math.exp(-dt * 13);
        if (Math.abs(angle[i]) < 0.02) angle[i] = 0;
        else this.quiet = false;
        continue;
      }
      if (jump[i] < 0) {
        jump[i] = 0;
        face.set(now.subarray(o, o + 4), o);
        color.set(now.subarray(o, o + 4), o);
        struck[i] = 0.25;
      } else if (now !== before) {
        const far =
          Math.abs(now[o] - color[o]) +
          Math.abs(now[o + 1] - color[o + 1]) +
          Math.abs(now[o + 2] - color[o + 2]);
        if (far > 70) {
          color.set(now.subarray(o, o + 4), o);
          // Not all at once, or the whole animal would show its edges.
          jump[i] = 2 - 0.07 * ((i * 0.6180339) % 1);
          struck[i] = 0.2;
        }
      }
      const k = (jump[i] += dt);
      if (k < 1.5) angle[i] = -flat * clamp(k / 0.24) ** 1.7;
      else {
        // Up in two frames, down in four, with a small knock at the end.
        const u = Math.max(0, k - 2);
        const up = u < 0.07 ? smooth(0, 0.07, u) : 1 - clamp((u - 0.07) / 0.13) ** 1.6;
        angle[i] = -flat * (1 - 0.55 * up - 0.05 * sin(PI * clamp((u - 0.2) / 0.1)));
        if (u > 0.05) face.set(color.subarray(o, o + 4), o);
      }
    }
    game.front.needsUpdate = true;
  }
}
