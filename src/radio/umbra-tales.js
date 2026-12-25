import { clamp, mix, smooth } from '../random.js';
import { stag, archer, arrowOf, swallow, wolf } from './umbra-forest.js';
import { raven, ruin } from './umbra-crypt.js';
import { serpent, fiend } from './umbra-idols.js';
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
        facing(pen, side, 1, 0, () =>
          ruin(pen, {
            t: s.t,
            rise: clamp(0.15 + s.age / 5),
            bird: off < 0,
            look: sin(0.8 * s.t) - 1.2 * cry,
            call: during(0.7, 0.9, 1.3, 1.5, s.since('first')),
          }),
        );
      // The raven leaves its tree and crosses to the other wall.
      if (off >= 0 && fly < 1)
        passing(
          pen,
          side,
          mix(CORNER + 0.5, -CORNER - 2.4, fly),
          0.2 + 0.75 * smooth(0, 0.5, fly) - 0.25 * smooth(0.6, 1, fly) + 0.05 * sin(8 * s.t + 2),
          0,
          [-1.05, 1.05],
          () => raven(pen, { spread: smooth(0, 0.07, fly), flap: 6.5 * s.t, call: during(0.3, 0.33, 0.4, 0.43, fly) }),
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
  pose(s) {
    const blaze = during(0, 0.5, 2, 2.6, s.since('fire')) + during(0, 0.5, 2, 2.6, s.since('again'));
    return {
      t: s.t,
      at: mix(-0.6, 2.25, smooth(0, 4.8, s.age)) + 0.25 * sin(0.7 * s.age),
      roar: max(0.5 * s.hit, blaze),
      fire: blaze,
    };
  },
  draw(pen, side, s) {
    dragon(pen, { ...beast.pose(s), shift: side ? -CORNER : CORNER });
  },
};

// Before a great moment the heap ties itself into a serpent that slides through
// its own knot. It draws tighter, and its head never lets the room out of sight.
export const curled = {
  cues: {},
  model: serpent,
  // It grows from its tail to its head, and goes the same way: its eyes go last.
  spine: 162,
  pose(s) {
    const { gather, open, breath, tremble, strain, hush } = s.coil;
    return {
      slide: 1.3 * breath,
      turn: 0.8 * breath,
      tight: gather,
      bristle: strain,
      open,
      // From one wall to the other, and at the end straight ahead.
      look: 0.95 * sin(0.9 * s.age - 0.6) * (1 - smooth(0.2, 0.9, strain)),
      sway: sin(1.3 * s.age) * (1 - 0.7 * strain),
      gape: clamp(0.28 + 0.08 * sin(1.7 * s.age) + 0.3 * open + 0.45 * strain),
      tremble: 0.4 * tremble * sin(19 * s.t),
      size: mix(1.06, 0.9, gather) * (1 - 0.05 * hush) * (1 - 0.05 * strain) * (1 + 0.012 * sin(1.3 * breath)),
    };
  },
};
// What was in there. A passage that returns brings the same creature, larger.
const size = (s) => 1 + 0.05 * Math.min(3, s.coil.times);
// A lone figure stands before both lamps at once, so both walls show it alike.
const lone = (pen, scale, draw) => pen.at(0, scale - 1, 0, [0.86 * scale, scale], draw);
export const reveals = [
  {
    cues: {},
    model: fiend,
    pose(s) {
      // It is there wrapped in its wings, and opens them; it wraps itself up
      // again before it goes.
      const shut = s.leaving < 0 ? 0 : smooth(0, 0.9, s.leaving);
      const wide = smooth(1.7, 3.1, s.age) * (1 - shut),
        cry = during(2.5, 3.2, 4.6, 5.4, s.age) + 0.2 * s.hit;
      return {
        t: s.t,
        open: wide * (1 - 0.1 * during(5, 5.6, 6.2, 7, s.age)),
        roar: clamp(cry) * (1 - shut),
        look: mix(0.2, 0.75 * sin(0.8 * (s.age - 4)), smooth(4.2, 5.4, s.age)),
        turn: 0.34 * sin(0.42 * s.age - 0.9),
        beat: (0.8 * sin(PI * smooth(2.8, 4.1, s.age)) + 0.16 * sin(1.5 * s.t)) * wide,
        size: size(s),
      };
    },
  },
  {
    cues: {},
    twin: true,
    draw(pen, side, s) {
      const howl = smooth(0.1, 0.9, s.age);
      lone(pen, 1.16 * size(s), () =>
        wolf(pen, { t: s.t, howl, call: howl * (0.7 + 0.3 * sin(7 * s.t)) }),
      );
    },
  },
  {
    cues: {},
    twin: true,
    draw(pen, side, s) {
      lone(pen, 1.12 * size(s), () =>
        stag(pen, { t: s.t, alert: 1, paw: during(0.3, 0.9, 2.2, 3, s.age), bow: during(3, 4, 5.4, 6.4, s.age) }),
      );
    },
  },
];
