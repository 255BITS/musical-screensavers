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
// The tiger gallops on a recorded cat's stride and leaps on a recorded cat's
// bound (w.gaits). The field shows it in pictures, POSES to a stride, and holds
// each one, so that every picture is a clean pose.
const tall = 22, // cells to a height of the withers
  poses = 6,
  ground = 61.5,
  rise = 1.3 * tall, // cells the trunk goes up for a height of the withers
  home = 50, // where it runs on the spot
  from = -52,
  entry = 2 * (home - from), // cells of ground it takes to get there
  away = 80,
  set = 25, // the picture at which it gathers to leap
  log = 54, // how far before it the log then lies: no paw stands or swings there
  tail = [0, 1, 2, 3, 4, 5];

// The poses of the whole visit, by the cells of ground covered since it set out.
export class Tiger {
  constructor(gaits, seed, still) {
    this.stride = gaits.stride('gallop', undefined, seed, 'gait', 'cat');
    this.jump = gaits.leaper({ animal: 'tiger', withers: tall, length: 2.3, height: 0.55, seed });
    this.long = this.stride.length * tall;
    this.step = this.long / poses;
    this.still = still;
    this.leaps = still ? Infinity : set * this.step;
    this.lands = this.leaps + this.jump.total;
    this.goes = still ? Infinity : this.lands + 9 * this.step;
    // Come out of the leap into the part of the stride nearest its last pose.
    const end = this.jump.pose(1).legs;
    let least = Infinity;
    for (let k = 0; k < 64; k++) {
      const d = this.stride
        .pose(k / 64)
        .legs.reduce((sum, l, i) => sum + (l.x - end[i].x) ** 2 + (l.y - end[i].y) ** 2, 0);
      if (d < least) [this.after, least] = [k / 64, d];
    }
    this.shots = [];
  }
  // Its place on the board and how far the ground has gone by under it. The
  // two always add up to the cells covered, so a planted paw goes with the grass.
  course(D) {
    if (this.still) return { place: 60, way: 0 };
    let place = D < entry ? from + D - (D * D) / (2 * entry) : home;
    const e = D - this.goes;
    if (e > 0) place += e < away ? (e * e) / (2 * away) : e - away / 2;
    return { place, way: D - (place - from) };
  }
  pose(D) {
    const run = (cells) => this.stride.pose(cells / this.long);
    if (D <= this.leaps) return run(D);
    if (D >= this.lands) return run(D - this.lands + this.after * this.long);
    const p = this.jump.progressAt(D - this.leaps);
    return this.jump.pose(p, {
      from: run(this.leaps),
      to: run(D - this.lands + this.after * this.long),
    });
  }
  // The pose of picture n. A paw that was down in the picture before and still
  // is stays on the same spot of the ground, also where the stride changes into
  // the leap and back; a lifted one eases to where its own pose has it.
  shot(n) {
    while (this.shots.length <= n) {
      const k = this.shots.length,
        pose = this.pose(k * this.step),
        { place, way } = this.course(k * this.step),
        before = this.shots[k - 1];
      const legs = pose.legs.map((leg, i) => {
        const ground = place + tall * leg.x + way;
        let off = 0;
        if (before) off = leg.down && before.down[i] ? before.ground[i] - ground : 0.3 * before.off[i];
        return { off, ground: ground + off, down: leg.down };
      });
      this.shots.push({
        off: legs.map((l) => l.off),
        ground: legs.map((l) => l.ground),
        down: legs.map((l) => l.down),
        pose: {
          ...pose,
          legs: pose.legs.map((leg, i) => ({
            ...leg,
            x: leg.x + legs[i].off / tall,
            knee: [leg.knee[0] + legs[i].off / tall, leg.knee[1]],
          })),
        },
      });
    }
    return this.shots[n].pose;
  }
  // The log it clears, on the ground: where it is on the board.
  log(way) {
    return home + log + this.course(this.leaps).way - way;
  }
}

// Two bones from a to b, bent to one side.
function knee(a, b, l, m, side) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = clamp(hypot(dx, dy), 0.1, l + m - 0.05);
  const bend = Math.acos(clamp((l * l + d * d - m * m) / (2 * l * d), -1, 1));
  const t = atan2(dy, dx) + side * bend;
  return [a[0] + l * cos(t), a[1] + l * sin(t)];
}

// Where the parts of a pose are on the board: the two roots of the legs, and
// for each leg the knee or elbow, the hock or wrist and the paw.
export function limbs(pose, place) {
  const { legs, front, rear } = pose;
  // The back arches when the feet come together and stretches in the leap.
  const pull = clamp((legs[1].x + legs[3].x - legs[0].x - legs[2].x) / 1.6, -1, 1);
  const reach = 17 + 2.6 * pull;
  const hip = [place - reach, 40.2 - rise * rear],
    chest = [place + reach - 2, 39 - rise * front];
  const parts = legs.map((step, i) => {
    const back = i % 2 === 0,
      // The far pair stands a little inward.
      at = place + (back ? -18 : 17) + (i < 2 ? 0 : back ? 1.5 : -1.5),
      root = back ? hip : chest;
    // Paw and hock (or wrist) as recorded, from under the shoulder or hip.
    const on = ([u, v]) => [at + tall * u, ground - 1.2 * tall * v];
    const foot = on([step.x, step.y]),
      hock = on(step.knee);
    return { root, joint: knee(root, hock, 12, back ? 12.5 : 11.5, back ? -1 : 1), hock, foot };
  });
  return { pull, hip, chest, parts };
}

// pose: the stride now; trail: the same a little earlier for each part of the
// tail; late: earlier still for the head.
function tigerFrame(pose, late, trail, way, place, timber) {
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
  // The hills are far off and hardly move.
  ridge('#2b2470', 50, 10, 15, 0.05);
  ridge('#17335f', 57, 7, 9, 0.1);
  c.fillStyle = '#0d5a58';
  c.fillRect(0, 58.5, COLS, 12);
  // Few things on the ground and far apart: it goes by many cells a picture.
  for (let i = 0; i < 4; i++) {
    const x = ((((i * 47 + 9 - way) % 188) + 188) % 188) - 34;
    for (let n = 0; n < 5; n++)
      wedge(
        c,
        ['#2fae7c', '#7ed67a', '#1a8a72'][(i + n) % 3],
        [0, 1, 2, 3].map((k) => [x + 2.6 * n - 0.7 * k * k, 69 - (2.4 + ((n + i) % 3) * 0.8) * k]),
        3,
      );
  }
  if (timber > -16 && timber < COLS + 16) {
    // A fallen trunk, its sawn end toward the tiger.
    line(c, '#2a1420', 6.8, [
      [timber - 6, ground - 2.6],
      [timber + 8, ground - 3],
    ]);
    line(c, '#8a5236', 1.8, [
      [timber - 5, ground - 4.9],
      [timber + 8, ground - 5.3],
    ]);
    oval(c, '#e0b074', timber - 6, ground - 2.6, 2.6, 3.4);
    oval(c, '#8a5236', timber - 6, ground - 2.6, 1.1, 1.6);
  }

  const { pull, hip, chest, parts } = limbs(pose, place);
  const y = 39 - rise * pose.rise,
    spine = [place - 1, y - 4.4 + 2.6 * pull];
  const leg = (which, near) => {
    const { root, joint, hock, foot } = parts[which];
    const hide = near ? '#ff8a1c' : '#a84310';
    const thick = which % 2 ? 7.2 : 8.6;
    line(c, hide, thick, [root, [mix(root[0], joint[0], 0.6), mix(root[1], joint[1], 0.6)]]);
    line(c, hide, 5, [root, joint, [mix(joint[0], hock[0], 0.55), mix(joint[1], hock[1], 0.55)]]);
    line(c, hide, 4, [joint, hock, foot]);
    line(c, near ? '#fff0d0' : '#c89a78', 3.8, [foot, [foot[0] + 2.6, foot[1] + 0.2]]);
    if (near)
      for (const k of [0.25, 0.6]) {
        const p = [mix(root[0], joint[0], k + 0.2), mix(root[1], joint[1], k + 0.2)];
        line(c, ink, 1.2, [
          [p[0] - 2.6, p[1] - 0.4],
          [p[0] + 2.2, p[1] + 0.5],
        ]);
      }
  };
  // The tail follows the haunches late.
  const whip = tail.map((k) => [
    hip[0] - 4 - 5.2 * k,
    hip[1] - 2 - 1.6 * k - (k > 3 ? 2 : 0) + (0.4 + 0.25 * k) * rise * (pose.rear - trail[k]),
  ]);
  line(c, '#f27a18', 3.4, whip);
  for (let k = 2; k < 6; k++) oval(c, ink, whip[k][0], whip[k][1], k === 5 ? 2.2 : 1.1, 2);
  leg(3, false);
  leg(2, false);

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
  leg(0, true);
  leg(1, true);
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
  const [ahead, above] = pose.head;
  const h = [
    chest[0] + 13.5 + 6 * (ahead - 0.7),
    mix(chest[1], 36 - rise * late.front, 0.5) - 7.5 - 0.4 * tall * (above + 0.2),
  ];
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
    this.shot = 0; // pictures since the tiger set out
    this.tiger = new Tiger(game.w.gaits, game.seed, game.still);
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
    // As many pictures to the beat as keeps each near a sixth of a second.
    const each = Math.max(1, Math.round(this.game.beats.length / 0.17));
    const k = Math.floor(each * beat);
    if (k === this.frame && this.now) return;
    this.frame = k;
    if (t >= 3) this.shot++;
    const { tiger } = this,
      D = this.shot * tiger.step,
      { place, way } = tiger.course(D);
    this.now = tigerFrame(
      tiger.shot(this.shot),
      tiger.pose(Math.max(0, D - 6)),
      tail.map((i) => tiger.pose(Math.max(0, D - 3 * i)).rear),
      way,
      place,
      tiger.still ? -99 : tiger.log(way),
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
          // A quick nod, over well before the next picture.
          jump[i] = 2 - 0.015 * ((i * 0.6180339) % 1);
          struck[i] = 0.08;
        }
      }
      const k = (jump[i] += dt);
      if (k < 1.5) angle[i] = -flat * clamp(k / 0.24) ** 1.7;
      else {
        // Up in one frame, over in the new color, down in two.
        const u = Math.max(0, k - 2);
        const up = u < 0.035 ? smooth(0, 0.035, u) : 1 - clamp((u - 0.035) / 0.06) ** 1.5;
        angle[i] = -flat * (1 - 0.3 * up);
        // The new color comes in over two frames, not in one.
        const part = dt / Math.max(dt, 0.065 - u + dt);
        for (let j = 0; j < 4; j++) face[o + j] += part * (color[o + j] - face[o + j]);
      }
    }
    game.front.needsUpdate = true;
  }
}
