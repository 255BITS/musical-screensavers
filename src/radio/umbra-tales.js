import { clamp, mix, smooth } from '../random.js';
import { stag, archer, arrowOf, swallow, wolf, night, owl } from './umbra-forest.js';
import { he, she, cat, clock, mouse, reach, flower, gentleman, ballerina } from './umbra-parlor.js';
import { dragon } from './umbra-dragon.js';

const { sin, cos, PI, floor, abs, max } = Math;

// The two walls meet at x = 0 of a path that runs along both. The middle of
// each picture lies this far from the corner.
export const CORNER = 2.92;
const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
// Up from a to b, down again from c to d.
const during = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

// Draw on one wall: 0 is the right one, where figures look to the left, 1 the
// left one, where they look to the right. So they face each other.
const facing = (pen, side, scale, x, draw) =>
  pen.at((side ? 1 : -1) * x, scale - 1, 0, [(side ? 1 : -1) * scale, scale], draw);
// Something that goes from wall to wall, at x on the path.
function passing(pen, side, x, y, angle, scale, draw) {
  const local = side ? x + CORNER : x - CORNER;
  if (abs(local) < 3) pen.at(local, y, angle, scale, draw);
}

// A dancer goes from pose to pose, a little beyond it and back.
function posed(list, poses, s) {
  const n = s.steps,
    q = clamp(s.stepAge / 0.6);
  const k = 1 - (1 - q) ** 3 * (1 - 1.3 * q);
  return lerp(poses[list[(n + list.length - 1) % list.length]], poses[list[n % list.length]], k);
}

// Each tale has two shadows that act together. Its cues wait for a beat:
// since('name') is how many seconds ago one came, or a negative number.
export const tales = {
  hunt: {
    cues: { draw: 1.6, loose: 4.4, bow: 7.6, away: 11.6 },
    draw(pen, side, s) {
      const pull = s.since('draw'),
        shot = s.since('loose'),
        bow = s.since('bow'),
        away = s.since('away');
      const flight = shot / 1.25;
      if (side)
        facing(pen, side, 1.04, -0.12, () =>
          archer(pen, {
            t: s.t,
            pull: shot < 0 ? clamp(pull / 1.3) : 1 - smooth(0, 0.07, shot),
            arrow: +(shot < 0),
            twang: shot < 0 ? 0 : Math.exp(-5 * shot),
            down: smooth(1.4, 2.4, shot),
          }),
        );
      let crown;
      // The left wall needs to know where the antlers are, but not to show them.
      const { count } = pen;
      facing(pen, 0, 1.06, 0.06, () => {
        crown = stag(pen, {
          t: s.t,
          graze: 1 - smooth(-0.4, 0.7, pull),
          alert: smooth(0, 0.5, pull) * (1 - smooth(2, 3, shot)),
          paw: during(0.3, 0.9, 1.6, 2.4, shot) + smooth(0, 0.7, away) * (0.7 + 0.3 * sin(4 * away)),
          bow: during(0, 1.1, 2.6, 3.6, bow),
        });
      });
      if (side) pen.count = count;
      if (shot < 0) return;
      // The arrow turns into a bird on its way round the corner.
      const seat = CORNER + crown[0],
        x = mix(0.6 - CORNER, seat, clamp(flight)),
        y = mix(0.45, crown[1], smooth(0.5, 1, flight)) + 0.25 * sin(PI * clamp(flight * 1.4 - 0.4));
      const change = smooth(0.42, 0.56, flight),
        gone = smooth(1.2, 3.4, away);
      if (change < 1) passing(pen, side, x, y, 0, 1 - change, () => arrowOf(pen));
      if (change > 0)
        passing(pen, side, x + 2.2 * gone, y + 0.03 + 1.5 * gone, 12 * gone, 1.25 * change, () =>
          swallow(pen, { flap: 21 * s.t, folded: smooth(1, 1.12, flight) * (1 - smooth(0.9, 1.2, away)) }),
        );
    },
  },
  howl: {
    cues: { first: 2.2, second: 6, third: 10.4 },
    draw(pen, side, s) {
      const cry = ['first', 'second', 'third'].reduce(
        (sum, name) => sum + during(0, 0.7, 2.2, 3, s.since(name)),
        0,
      );
      const off = s.since('second') - 0.5,
        fly = clamp(off / 5.2);
      if (side)
        facing(pen, side, 1.06, 0.02, () =>
          wolf(pen, { t: s.t, howl: cry, call: cry * (0.7 + 0.3 * sin(7 * s.t)) }),
        );
      else
        night(pen, {
          t: s.t,
          rise: clamp(0.15 + s.age / 5),
          wink: during(0.7, 0.9, 1.3, 1.5, s.since('first')) + during(1, 1.2, 1.7, 1.9, s.since('third')),
          bird: off < 0,
          look: sin(0.8 * s.t) - 1.2 * cry,
        });
      // The owl leaves its fir and crosses to the other wall.
      if (off >= 0 && fly < 1)
        passing(
          pen,
          side,
          mix(CORNER - 0.5, -CORNER - 2.4, fly),
          0.2 + 0.75 * smooth(0, 0.5, fly) - 0.25 * smooth(0.6, 1, fly) + 0.05 * sin(8 * s.t + 2),
          0,
          1.05,
          () => owl(pen, { spread: smooth(0, 0.07, fly), flap: 8 * s.t, look: -1 }),
        );
    },
  },
  dance: {
    cues: { toss: 4.6, turn: 6.6, hat: 9.4 },
    draw(pen, side, s) {
      const toss = s.since('toss'),
        turn = s.since('turn'),
        hat = s.since('hat');
      const q = clamp(toss / 1.35);
      if (side) {
        let pose = posed(['stroll', 'step', 'lean', 'spin'], gentleman, s);
        const bow = during(0, 0.5, 1.8, 2.3, hat);
        pose = lerp(pose, toss > 0 ? gentleman.reach : gentleman.offer, during(-0.9, -0.2, 0.9, 1.5, toss));
        pose = lerp(pose, gentleman.doff, bow);
        facing(pen, side, 1.02, 0, () =>
          he(pen, {
            t: s.t,
            pose,
            up: 0.05 * s.hop,
            doff: +(bow > 0.6),
            twirl: smooth(0, 1.2, turn),
            rose: +(toss < 0),
          }),
        );
      } else {
        const spin = clamp(turn / 2.4),
          whirl = max(0, sin(PI * spin)) ** 0.7,
          angle = 6 * PI * smooth(0, 1, spin);
        let pose = posed(['fourth', 'crown', 'arabesque', 'attitude'], ballerina, s);
        pose = lerp(pose, ballerina.reach, during(0.2, 0.9, 1.5, 2, toss));
        pose = lerp(pose, ballerina.crown, during(0, 0.4, 2.3, 2.8, turn));
        pose = lerp(pose, ballerina.curtsey, during(0.6, 1.2, 2.4, 3, hat));
        facing(pen, side, 1.02, 0, () =>
          she(pen, {
            t: s.t,
            pose,
            yaw: cos(angle),
            up: 0.03 * s.hop,
            spin: angle / PI,
            flare: whirl,
            rose: +(toss > 1.35),
          }),
        );
      }
      if (toss >= 0 && q < 1)
        passing(
          pen,
          side,
          mix(0.7 - CORNER, CORNER - 0.62, q),
          mix(0.45, 0.52, q) + 0.62 * sin(PI * q),
          -520 * q,
          1.15,
          () => flower(pen),
        );
    },
  },
  mouse: {
    cues: { run: 3.4, swat: 5.2, climb: 7.2 },
    draw(pen, side, s) {
      const run = s.since('run'),
        climb = s.since('climb');
      // It peeps from behind the clock, dashes round the corner, stops out of
      // reach, then goes up the back of the cat and sits down on its head.
      const way = [
        [0.95, -1],
        [0.3, -1],
        [-0.38, -0.98],
        [-0.52, -0.6],
        [-0.34, -0.12],
        [-0.12, 0.3],
        [-0.1, 0.7],
        [0.02, 0.74],
      ];
      let x = CORNER + 0.42 - 0.16 * smooth(0.6, 1.2, s.age) + 0.12 * smooth(1.9, 2.1, s.age),
        y = -1,
        angle = 0,
        sit = 0,
        ahead = -1,
        climbed = 0;
      // Ground covered at each pace: peeping out, the dash, the climb.
      const peep = 0.16 * smooth(0.6, 1.2, s.age) + 0.12 * smooth(1.9, 2.1, s.age),
        dash = run >= 0 ? (2 * CORNER - 0.57) * smooth(0, 1.9, run) : 0;
      if (run >= 0) x = mix(CORNER + 0.38, 0.95 - CORNER, smooth(0, 1.9, run));
      if (climb >= 0) {
        const p = clamp(climb / 2.3) * (way.length - 1),
          k = Math.min(way.length - 2, floor(p)),
          a = way[k],
          b = way[k + 1];
        for (let i = 0; i <= k; i++)
          climbed += (i < k ? 1 : p - k) * Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]);
        x = mix(a[0], b[0], p - k) - CORNER;
        y = mix(a[1], b[1], p - k);
        ahead = k < 2 ? -1 : 1;
        angle = k < 2 ? 0 : (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI;
        sit = smooth(2.3, 2.7, climb);
        if (sit) angle = 6;
      }
      // A stride is short at a walk and long in the dash, where it bounds.
      const bounding = run >= 0 && climb < 0,
        long = bounding ? 0.75 : 0.3,
        strides = peep / 0.3 + dash / 0.75 + climbed / 0.3,
        down = (2 * reach * 1.25) / long,
        moving =
          climb >= 0
            ? smooth(0, 0.2, climb) * (1 - smooth(2.1, 2.3, climb))
            : run >= 0
              ? smooth(0, 0.15, run) * (1 - smooth(1.7, 1.9, run))
              : during(0.6, 0.75, 1.1, 1.2, s.age) + during(1.9, 1.95, 2.05, 2.1, s.age);
      if (side) {
        const seen = smooth(0.8, 1.4, run);
        facing(pen, side, 1, -0.02, () =>
          cat(pen, {
            t: s.t,
            look:
              0.35 * smooth(1.4, 2.2, s.age) -
              0.95 * seen * (1 - smooth(0.2, 0.9, climb)) +
              0.3 * smooth(1.2, 2.3, climb) * (1 + 0.3 * sin(3 * s.t)),
            swipe: during(0, 0.16, 0.4, 0.8, s.since('swat')),
            crouch: 0.8 * seen * (1 - smooth(0.3, 1.2, climb)),
            blink: during(3.1, 3.2, 3.4, 3.5, climb) + during(3.8, 3.9, 4.1, 4.2, climb),
            swish: 1 + 0.6 * s.hit,
          }),
        );
      } else
        facing(pen, side, 1.06, 0, () =>
          clock(pen, { swing: sin(PI * s.beats), time: 0.93 + s.age / 200, chime: s.hit }),
        );
      passing(pen, side, x, y, angle, [ahead * 1.25, 1.25], () =>
        mouse(pen, { t: s.t, step: strides, sit, down, bound: bounding ? 1 : 0, moving }),
      );
    },
  },
};

// The rare one: a single beast on both walls.
export const beast = {
  long: 15,
  cues: { fire: 6.4, again: 11 },
  draw(pen, side, s) {
    const blaze = during(0, 0.5, 2, 2.6, s.since('fire')) + during(0, 0.5, 2, 2.6, s.since('again'));
    dragon(pen, {
      t: s.t,
      at: mix(-0.6, 2.25, smooth(0, 4.8, s.age)) + 0.25 * sin(0.7 * s.age),
      shift: side ? -CORNER : CORNER,
      roar: max(0.5 * s.hit, blaze),
      fire: blaze,
    });
  },
};

// Before a great moment both shadows curl into one dark shape that cannot be
// named. It draws tighter, and late two slits open in it.
const rim = Array.from({ length: 24 }, () => [0, 0]),
  ring = [...rim, rim[0]];
export const curled = {
  cues: {},
  draw(pen, side, s) {
    const { gather = 0, open = 0, breath = 0, tremble = 0, strain = 0, hush = 0 } = s.coil;
    // The whole of it swells and sinks as it breathes.
    const r =
      mix(0.98, 0.6, gather) * (1 - 0.14 * hush) * (1 - 0.22 * strain) * (1 + 0.05 * sin(1.3 * breath));
    // Under strain its knots stand out and every hair rises on end.
    const knot = 1 + 1.4 * strain;
    facing(pen, side, 1, 0, () =>
      pen.at(tremble * sin(37 * s.t), -0.02, 0, 1, () => {
        const edge = (grow) => {
          for (let i = 0; i < 24; i++) {
            const a = (2 * PI * i) / 24,
              k = grow * r * (1 + knot * (0.09 * sin(3 * a + breath) + 0.06 * sin(5 * a - 1.4 * breath + 2 * side)));
            rim[i][0] = 1.08 * k * cos(a);
            rim[i][1] = 0.9 * k * sin(a);
          }
        };
        // A soft edge: a gauze of long fine down round a solid heart.
        edge(1.04);
        pen.with(0.5, () => pen.fur(ring, 83, 0.15 * (1 - 0.5 * hush) * (1 + 0.5 * strain), 0.7));
        edge(1);
        pen.shape(rim);
        pen.fur(ring, 97, 0.045 + 0.17 * strain, 0.9);
        if (open < 0.02) return;
        // Two slits of light, no more.
        for (const x of [-0.06, 0.32]) pen.hole(() => pen.disc(x, 0.12, 0.1 + 0.05 * strain, 0.018 * open * (1 + strain), 12));
      }),
    );
  },
};
// What was in there. A passage that returns brings the same creature, larger.
const size = (s) => 1 + 0.07 * Math.min(3, s.coil.times);
export const reveals = [
  {
    cues: {},
    draw(pen, side, s) {
      const k = 2.15 * size(s);
      facing(pen, side, 1, 0, () =>
        pen.at(-0.05, -0.2, 0, k, () => {
          // It lands on a bough, so nothing hangs under it.
          pen.limb(
            [
              [-0.72, -0.2],
              [-0.25, -0.13],
              [0.2, -0.14],
              [0.72, -0.08],
            ],
            [0.02, 0.085, 0.08, 0.015],
          );
          owl(pen, { spread: smooth(0, 0.25, s.age), flap: 0.9 + 4.5 * s.age, look: 0.6 });
        }),
      );
    },
  },
  {
    cues: {},
    draw(pen, side, s) {
      const howl = smooth(0.1, 0.9, s.age);
      facing(pen, side, 1.22 * size(s), 0.02, () =>
        wolf(pen, { t: s.t, howl, call: howl * (0.7 + 0.3 * sin(7 * s.t)) }),
      );
    },
  },
  {
    cues: {},
    draw(pen, side, s) {
      facing(pen, side, 1.14 * size(s), 0.08, () =>
        stag(pen, { t: s.t, alert: 1, paw: during(0.3, 0.9, 2.2, 3, s.age), bow: during(3, 4, 5.4, 6.4, s.age) }),
      );
    },
  },
];
