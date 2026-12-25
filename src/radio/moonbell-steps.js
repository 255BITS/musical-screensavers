// The dancing at the ball: what two networks painted, put on the empty clothes.
// How a pair sinks and rises, sways and turns is filmed waltzing (waltz.js), read
// by how far it has turned. The gentleman's feet are walking steps of motion
// capture under that turning body (dancer.js), three to a bar, so that a foot
// comes down as both sink. A foot that is down stays where it was put, and a pair
// that does not turn does not dance.
import { clamp, mix, smooth, TAU } from '../random.js';
import { waltz } from './waltz.js';

const { sin, cos, hypot, abs, sign, max, min, floor, round, sqrt, tanh, expm1 } = Math;
const reach = 0.97, // hip to sole of his trousers, at size 1
  bar = 2.7, // radians the pairs turn in one
  // how much further they rise, sway into the turn and lean to each other than
  // those who were filmed, to be seen from a sofa
  tall = 1.6,
  sway = 4,
  most = 0.27, // radians to a side
  lean = 2.2,
  toes = 0.07, // above this rise he is on his toes, below it his knees bend
  bend = 0.36, // what a whole curtsy takes off the height of a gown
  hem = 0.04, // and how far she goes down before her skirt gives way
  longest = 1.02, // hip to standing sole
  heart = 0.8; // clothes are tilted about this height, dancers about their feet
// max(0, x) without a corner
const over = (x, soft = 0.02) => (x + hypot(x, soft)) / 2;

// The pair turns by `step` in this frame, or a little more or less: a filmed turn
// hurries and waits. All dance to one band, and who comes late falls in with it.
export function turned(gaits, pairs, p, step) {
  if (!step) return 0;
  const band = pairs[0].waltz ?? pairs.find((o) => o.waltz)?.waltz;
  p.waltz ??= waltz(gaits.model('waltz'), {
    style: p.i % 3 === 1 ? 'standard' : 'mid',
    seed: gaits.next(),
    turn: bar,
    bar: band?.bar ?? 0,
  });
  p.way = sign(step);
  const late = band ? band.bar - p.waltz.bar : 0;
  return step + p.waltz.turn(step, 1 + 0.5 * (late - floor(late + 0.5)));
}

const begin = (gaits, he) => ({
  legs: gaits.dancer({ leg: reach * he.size, style: 'together', floor: 0, span: 0.24, reach: 0.3 }),
  age: 0,
  heavy: [],
  bar: null,
  at: null,
});

// Three steps to a bar, each foot down on its beat. Returns how much of a step
// `more` of a bar is: a little faster or slower while his steps are not yet with
// the music of their turning, and quicker where he would leave a foot behind.
function beat({ bar, legs }, more) {
  const off = 3 * bar - legs.u,
    { x, z } = legs.feet[1 - (legs.step?.swing ?? 0)],
    behind = hypot(x - legs.at.x, z - legs.at.z) / legs.leg;
  return 3 * more * min(3, 1 + 0.6 * (off - round(off)) + 8 * max(0, behind - 0.3));
}

// Both are on the floor, joined hand in hand as far as `joined`. Moves and leans
// their clothes, bends their knees, and gives him his feet: he.steps, on the floor
// (the left of the picture first, as the gown wants them), and how high one is
// lifted (the sign says which).
export function danced(gaits, p, she, he, joined, dt) {
  const there = smooth(0.8, 0.97, he.k);
  if (!(there > 0)) return (p.steps = undefined);
  const s = (p.steps ??= begin(gaits, he));
  s.age += dt;
  const set = there * smooth(0, 0.8, s.age);
  if (p.waltz) swayed(p, she, he, set * joined);
  const [x, , z] = (he.under ??= he.seat.slice());
  she.under ??= she.seat;
  let share;
  if (p.waltz) {
    const now = p.waltz.bar,
      more = now - (s.bar ?? now);
    // (until they have hold of each other he walks to her, by the floor he covers)
    if (more > 0 && joined > 0.98) {
      // the floor he covers in a step, for where the next foot is to land
      const turn = he.spin - s.at[2],
        far = hypot(x - s.at[0], z - s.at[1]) / (reach * he.size),
        covered = far + 0.25 * abs(turn - TAU * round(turn / TAU));
      s.legs.fixed += (clamp(covered / (3 * more), 0.15, 0.35) - s.legs.fixed) * -expm1(-3 * dt);
      // no step is longer than he can take: who crosses the floor takes more than three
      share = max(beat(s, more), covered / (p.i ? 0.42 : 0.6));
    }
    s.bar = now;
  }
  s.at = [x, z, he.spin];
  const far = hypot(she.under[0] - x, she.under[2] - z) / (reach * he.size);
  s.legs.partner = far < 1 ? { off: far, clear: 0.36 } : null;
  s.legs.move(x, z, he.spin, share);
  he.steps = { ...trodden(s, he, dt), set };
}

// How a filmed pair would hold itself here: each as high, bent and tilted as
// painted, he as far off as her skirt needs.
function swayed(p, she, he, w) {
  const pose = p.waltz.pose(),
    { trunk, posture } = p.waltz.record,
    on = [sin(p.angle), cos(p.angle)],
    out = [p.way * on[1], -p.way * on[0]],
    high = { she: tall * pose.she.rise - 0.02, he: 0.95 * tall * pose.he.rise - toes },
    // She has no feet to stand on, so that her gown floats down and up with her,
    // until it would sweep the floor. He goes down by his knees, and up on his toes.
    given = { she: over(-hem - high.she), he: 0.7 * over(high.he) - high.he };
  she.dip += (given.she * w) / bend;
  he.dip += (given.he * w) / bend;
  // Low skirts are wide, and wide ones are in his way: he keeps off as far as
  // their arms reach, which is further when she turns under one.
  const apart = hypot(she.seat[0] - he.seat[0], she.seat[2] - he.seat[2]),
    wide = 0.6 * she.dip + 0.25 * max(0, he.dip) + 0.4 * max(0, she.one.flare - 0.35),
    room = mix(0.68, 0.93, smooth(0.6, 0.8, apart)) - apart,
    back = room > 0 ? room * tanh(wide / room) * w : 0;
  for (const k of [0, 1]) he.seat[2 * k] -= back * on[k];
  for (const g of [she, he]) {
    const who = g.j ? 'he' : 'she',
      { on: ahead, out: aside } = pose[who],
      usual = posture[who].on,
      // where the shoulders go, as an angle: sideways all of the dancer, to and
      // from each other the trunk alone, from the hips
      side = most * tanh((sway * aside) / trunk / most) * w,
      tilt = out.map((q) => side * q);
    g.under = g.seat.slice();
    g.seat[0] += heart * g.size * tilt[0];
    // (a wide skirt that tilts stands on its rim)
    g.seat[1] += (high[who] + given[who]) * w + (g.j ? 0 : (0.25 * side * side) / most);
    g.seat[2] += heart * g.size * tilt[1];
    g.rot[0] += tilt[1];
    g.rot[1] -= tilt[0];
    g.tilt = tilt;
    g.bow += (((g.j ? 1 : -1) * (usual + lean * (ahead - usual))) / trunk) * w;
  }
  she.sunk = he.sunk = (-(high.she + high.he) / 2) * w;
}

// Where his feet are drawn. The network says which one is in the air, and paints
// how high the middle of its sole is.
function trodden(s, he, dt) {
  const { legs } = s.legs.pose(),
    { step, u } = s.legs,
    [left, right] = legs,
    k = heart * he.size,
    [rx, rz] = he.tilt ?? [0, 0],
    feet = [right, left].map(({ ankle, toe }) => [
      (ankle[0] + toe[0]) / 2 + k * rx,
      (ankle[2] + toe[2]) / 2 + k * rz,
    ]);
  if (!step) return { feet, lift: 0 };
  // The heel it goes up from and comes down on is let go and found again on the
  // floor. It is raised twice as far as recorded, or it would seem to slide.
  const off = [step.lift + 0.04, step.set - 0.04],
    up = 2 * legs[step.swing].sole * smooth(0, off[0], u) * smooth(1, off[1], u);
  let needs = 0,
    floats = 0,
    stood = 0;
  for (const [i, [x, z]] of feet.entries()) {
    const [dx, dz] = [(x - he.seat[0]) / he.size, (z - he.seat[2]) / he.size],
      // how much he stands on it: he goes over from one to the other in half a
      // step, or his hips would jerk
      weight = 1 - i === step.swing ? max(smooth(0.5, 0, u), smooth(0.5, 1, u)) : 1,
      down = sqrt(max(0, longest ** 2 - dx * dx - dz * dz));
    // His hips come down to a foot that is left behind,
    needs = max(needs, weight * over(reach - 0.3 * he.dip - down));
    // and one that he leans away from stays on the floor.
    floats += weight * (heart * (1 - cos(hypot(rx, rz))) - rx * dx - rz * dz);
    stood += weight;
  }
  // (hips are heavy: they follow, they do not jump)
  const [knees, hips] = [needs / 0.3, floats / stood].map((goal, i) => {
    const h = (s.heavy[i] ??= { at: goal, speed: 0 });
    h.speed += ((goal - h.at) * 484 - 44 * h.speed) * dt;
    return (h.at += h.speed * dt);
  });
  he.dip += knees;
  he.seat[1] -= hips * he.size;
  return { feet, lift: step.swing ? up : -up };
}

// Hands that hold each other go down with those they belong to.
export const lowered = ([x, y, z], { sunk = 0, size }) => [x, y - sunk / size, z];
