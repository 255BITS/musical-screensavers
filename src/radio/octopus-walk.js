// How a heavy pot is walked off on eight arms. When each arm steps and the shape
// it goes through come from recorded octopuses (w.gaits.octopus, sea.js); here
// their round is laid out over the ground the pot has to cover, so that feet
// stand still on the sand and all eight stand at both ends of the way.
import { smooth, mix } from '../random.js';

const { max, min, abs, cos, sin, sign, atan2, ceil, floor, PI } = Math;

export const grip = 1.15, // how high on the clay the arms let go of it
  LENGTH = 1.72, // of an arm from where it leaves the clay to its foot
  WAY = 7.05, // from one stand to the next
  GAP = 2.95; // left between the middles of two pots
const BESIDE = 1.2, // how near the middle of another pot a foot may stand
  SWEEP = 1.75, // the furthest a foot may be left behind in one stand
  SWING = [0.95, 1.3], // ground covered while an arm is in the air
  STAND = 0.75, // and at least so much while it stands
  ALOFT = 4, // the most arms off the ground at once
  SAMPLES = 180,
  FEELS = [WAY - 1.7, WAY - 0.5], // an arm that feels ahead comes down over this
  FAN = [16, 62, 118, 170].map((a) => (a * PI) / 180); // where the ends point, from ahead

// The seat of arm i round the pot, from the front on the near side to the front
// on the far side: how far ahead, how far out.
export const seat = (i) => ((i + 0.5) * Math.PI) / 4;
// How far beside the way its foot stands: wider than the arm hangs on the clay.
export const aside = (i, belly) => {
  const s = sin(seat(i));
  return (belly + 0.07 + 0.15 * abs(s)) * s + 0.2 * sign(s);
};

export class Walk {
  // octopus: a painted animal; belly: the radius of the clay at the grip.
  constructor(octopus, belly = 1.14) {
    this.octopus = octopus;
    this.belly = belly;
    this.foot = new Float32Array(5);
    this.end = new Float32Array(4);
    const home = (this.home = Float32Array.from({ length: 8 }, (_, i) => {
      const ahead = octopus.stance(i);
      return belly * cos(seat(i)) + LENGTH * max(-0.42, min(0.42, ahead));
    }));
    // The two arms in the middle of a side share the ground: each keeps its half.
    for (const [front, back] of [
      [1, 2],
      [6, 5],
    ]) {
      const more = max(0, SWEEP + 0.35 - home[front] + home[back]) / 2;
      home[front] += more;
      home[back] -= more;
    }
    this.turn = -1;
    this.set(0);
  }
  // Another walk for every pot.
  set(turn) {
    if (turn === this.turn) return this;
    this.turn = turn;
    let best = null;
    for (let k = 0; k < 24; k++) {
      const steps = settle(this.lay(this.octopus.round(7 * turn + k))),
        held = support(steps);
      if (best && held <= best.held) continue;
      const clear = held - crossed(steps, this.home);
      if (!best || clear > best.held) best = { steps, held: clear };
    }
    this.steps = best.steps;
    this.weigh();
    const feet = (this.feet = this.steps.map((swings, i) =>
      Array.from({ length: (swings?.length ?? 0) + 1 }, (_, n) => this.stands(i, n)),
    ));
    // Of the two arms in the middle of a side the back one stands well behind.
    const [walks, ends] = [(i) => this.steps[i], (i, n) => this.steps[i][n]?.[0] ?? WAY];
    for (const [front, back] of [
      [1, 2],
      [6, 5],
    ])
      feet[back].forEach((x, n) => {
        const on = n ? walks(back)[n - 1][1] : 0;
        feet[front].forEach((there, m) => {
          const from = m ? walks(front)[m - 1][1] : 0;
          if (from < ends(back, n) && ends(front, m) > on - 0.4) x = min(x, max(x - 0.6, there - 0.55));
        });
        feet[back][n] = x;
      });
    return this;
  }
  // The painted turns of each arm as swings [lets go, touches down] along the way.
  lay({ turns, seconds }) {
    return turns.map((phase, i) => {
      const swings = [],
        scale = WAY / seconds,
        down = this.octopus.down,
        last = phase.length - 1,
        when = (goal) => {
          for (let k = 0; k < last; k++)
            if (phase[k] < goal && phase[k + 1] >= goal)
              return ((k + (goal - phase[k]) / (phase[k + 1] - phase[k])) / last) * WAY;
          return null;
        };
      // An arm that goes through no round at all is held out to feel the ground.
      if ((i === 0 || i === 7) && phase[last] - phase[0] < 0.7) return null;
      for (let n = floor(phase[0]); n <= phase[last]; n++) {
        const off = when(n);
        if (off === null) continue;
        const on = when(n + down) ?? off + 10 * scale,
          long = max(SWING[0], min(SWING[1], on - off));
        swings.push([off, off + long]);
      }
      // Every arm stands when the pot sets off and when it stops.
      const kept = swings.filter(([a, b]) => a > 0.12 + 0.05 * i && b < WAY - 0.1);
      const out = [];
      let from = 0;
      for (const [a, b] of [...kept, [WAY, WAY]]) {
        // Left too far behind, it takes a step in between.
        const ends = from && a < WAY ? 1 : 0.75,
          gap = a - from,
          parts = max(0, ceil((gap - ends * SWEEP) / (SWEEP + SWING[0]))),
          stand = (gap - parts * SWING[0]) / (parts + 1);
        for (let k = 0; k < parts; k++) {
          out.push([from + stand, from + stand + SWING[0]]);
          from += stand + SWING[0];
        }
        if (a < WAY && a - from >= (from ? STAND : 0)) {
          out.push([a, b]);
          from = b;
        }
      }
      return out;
    });
  }
  // What the load does: it sinks and rises with the arms under it, leans to where
  // fewest hold it, and comes on by heaves. From the recorded height and pace of
  // a body over a standing foot.
  weigh() {
    const sink = (this.sinks = new Float32Array(SAMPLES + 1)),
      lean = (this.leans = new Float32Array(SAMPLES + 1)),
      along = (this.ways = new Float32Array(SAMPLES + 1)),
      pace = new Float32Array(SAMPLES + 1);
    let mean = 0;
    for (let k = 0; k <= SAMPLES; k++) {
      const way = (WAY * k) / SAMPLES;
      let load = 0,
        high = 0,
        ahead = 0,
        speed = 0;
      for (let i = 0; i < 8; i++) {
        const { stand, phase } = this.state(i, way);
        if (stand < 0) continue;
        const held = 0.02 + smooth(0, 0.16, stand) * smooth(1, 0.84, stand);
        load += held;
        high += held * this.octopus.height(i, phase);
        speed += held * this.octopus.pace(i, phase);
        ahead += held * cos(seat(i));
      }
      sink[k] = high / load;
      pace[k] = mix(1, max(0.35, speed / load), 0.62);
      lean[k] = ahead / load;
      mean += sink[k] / (SAMPLES + 1);
    }
    soft(pace, 3);
    let sum = 0;
    for (let k = 1; k <= SAMPLES; k++) sum += pace[k];
    for (let k = 1; k <= SAMPLES; k++) along[k] = along[k - 1] + (WAY * pace[k]) / sum;
    for (let k = 0; k <= SAMPLES; k++) {
      const edge = smooth(0, 0.5, (WAY * k) / SAMPLES) * smooth(WAY, WAY - 0.5, (WAY * k) / SAMPLES);
      sink[k] = (sink[k] - mean) * edge;
      lean[k] *= edge;
    }
    soft(sink, 3);
    soft(lean, 4);
  }
  read(table, way) {
    const x = (max(0, min(WAY, way)) / WAY) * SAMPLES,
      k = min(SAMPLES - 1, floor(x));
    return mix(table[k], table[k + 1], x - k);
  }
  // How far the pot has come when `way` of its journey is done.
  along(way) {
    return this.read(this.ways, way);
  }
  // How far the load hangs below its middle height, and which way it leans.
  sink(way) {
    return -1.15 * LENGTH * this.read(this.sinks, way);
  }
  lean(way) {
    return -0.16 * this.read(this.leans, way);
  }
  // Which part of its step arm i is in. stand: 0 to 1 through a stand, else -1.
  state(i, way) {
    const swings = this.steps[i];
    const { down } = this.octopus;
    if (!swings) {
      // Held out in front, it goes to and fro through the swing, and comes down in
      // time for the pot to be set down on eight.
      const [a, b] = FEELS,
        feels = down * (0.5 + 0.42 * sin(1.7 * way + i)),
        q = smooth(a, b, way);
      if (way < b) return { stand: -1, phase: mix(feels, down, q), feels: 1 - q };
      return { stand: mix(0.05, 0.5, (way - b) / (WAY - b)), phase: down + 0.3 * (way - b), n: 0 };
    }
    let from = 0,
      n = 0;
    for (; n < swings.length && way >= swings[n][0]; n++) {
      const [a, b] = swings[n];
      if (way < b) return { stand: -1, phase: (down * (way - a)) / (b - a), swing: (way - a) / (b - a), n };
      from = b;
    }
    const to = swings[n]?.[0] ?? WAY;
    // The first stand begins in the middle of one, the last ends there.
    const a = n ? 0 : swings[n] ? max(0.4, 1 - to / 1.6) : 0.4,
      b = swings[n] ? 1 : min(0.6, a + (to - from) / 2),
      stand = to > from ? mix(a, b, (way - from) / (to - from)) : a;
    return { stand, phase: down + (1 - down) * stand, n };
  }
  // Where on the way the n-th stand of arm i has its foot.
  planted(i, n) {
    return this.feet[i][n];
  }
  stands(i, n) {
    const swings = this.steps[i] ?? [[0, FEELS[1]]],
      m = this.steps[i] ? n : 1,
      a = m ? this.along(swings[m - 1][1]) : 0,
      b = this.along(swings[m]?.[0] ?? WAY);
    const x = this.home[i] + (m ? (a + b) / 2 : min(0.5 * b, 0.45));
    // not where a pot stands, behind at the start and ahead at the end
    return cos(seat(i)) ** 2 < 0.5 ? x : max(BESIDE - GAP, min(WAY + GAP - BESIDE, x));
  }
  // The foot of arm i against the middle of the pot: ahead, up, the part of its
  // step it is in (0 lets go, `down` touches down, 1 lets go again), whether it
  // stands, and how far out of its lane it is.
  at(i, way) {
    const { foot, octopus } = this,
      s = this.state(i, way),
      here = this.along(way);
    foot[2] = s.phase;
    foot[3] = s.stand >= 0 ? 1 : 0;
    foot[1] = foot[4] = 0;
    if (s.stand >= 0) {
      foot[0] = this.planted(i, s.n) - here;
      return foot;
    }
    const [x, y] = octopus.foot(i, s.phase);
    if (s.feels !== undefined) {
      const { feels } = s;
      foot[0] = mix(
        this.planted(i, 0) - here,
        this.belly * cos(seat(i)) + LENGTH * (0.3 + 0.55 * max(0.2, x)) + 0.2 * sin(2.3 * way + i),
        feels,
      );
      foot[1] = max(0.02 * feels, mix(0.5 * feels, LENGTH * (0.95 + y), feels) * min(1, 3 * feels));
      foot[4] = feels * (0.2 + 0.3 * sin(1.25 * way + 2 * i));
      return foot;
    }
    // The painted swing, bent only as much as joins the two stands.
    const [a, b] = this.steps[i][s.n],
      q = s.swing,
      e = smooth(0, 1, q),
      [x0, y0] = octopus.foot(i, 0),
      [x1, y1] = octopus.foot(i, octopus.down),
      p0 = this.planted(i, s.n) - this.along(a),
      p1 = this.planted(i, s.n + 1) - this.along(b);
    foot[0] = LENGTH * x + (1 - e) * (p0 - LENGTH * x0) + e * (p1 - LENGTH * x1);
    // As high as it was seen to go, but not past the middle of the pot.
    foot[1] = max(0.8 * Math.tanh((LENGTH / 0.8) * (y - mix(y0, y1, q))), 1.1 * q * (1 - q));
    // The front one of the two on a side goes by outside the other, which keeps
    // in while they are close.
    if (i === 1 || i === 6) foot[4] = 0.36 * sin(PI * q ** 0.7);
    if (i === 2 || i === 5) {
      const { n, stand } = this.state(i === 2 ? 1 : 6, way),
        there = stand < 0 ? -0.2 : this.planted(i === 2 ? 1 : 6, n) - here;
      foot[4] = -0.34 * smooth(0, 0.3, q) * smooth(1, 0.75, q) * smooth(0.9, 0.3, there - foot[0]);
    }
    return foot;
  }
  // How the free end of arm i lies: which way it points round the pot, its two
  // painted bends, and how fast its foot goes over the ground.
  lies(i, way) {
    const { end, octopus, belly } = this,
      a = seat(i),
      out = sign(sin(a)),
      e = 0.02,
      w = max(e, min(WAY - e, way)),
      on = this.at(i, w + e)[0] + this.along(w + e),
      off = this.at(i, w - e)[0] + this.along(w - e),
      foot = this.at(i, w),
      base = FAN[i < 4 ? i : 7 - i],
      // The arm that pulls at it turns it, but not all the way.
      arm = atan2(abs(aside(i, belly)) + foot[4] - belly * abs(sin(a)), foot[0] - belly * cos(a));
    end[0] = out * (base + (sin(base) < 0.6 ? 0.15 : 0.4) * (arm - base));
    end[1] = octopus.bend(i, 0, foot[2]);
    end[2] = octopus.bend(i, 1, foot[2]);
    end[3] = (on - off) / (2 * e);
    return end;
  }
  // The two pots which stand still, against the one that is carried.
  others(way) {
    const here = this.along(way);
    return [-GAP - here, WAY + GAP - here];
  }
  // Every arm that has touched down since the last look, for the sand.
  landed(i, before, way) {
    const swings = this.steps[i];
    if (!swings) return before < FEELS[1] && way >= FEELS[1] ? this.planted(i, 0) : null;
    for (let n = 0; n < swings.length; n++)
      if (before < swings[n][1] && way >= swings[n][1]) return this.planted(i, n + 1);
    return null;
  }
}

// The load wants arms under it: a step that would be one too many waits until
// another arm has come down.
function settle(steps) {
  const all = steps.flatMap((swings, i) => (swings ?? []).map((swing) => ({ i, swing })));
  const most = ALOFT - steps.filter((swings) => !swings).length;
  const placed = [];
  while (all.length) {
    all.sort((a, b) => a.swing[0] - b.swing[0]);
    const { i, swing } = all.shift(),
      [a, b] = swing,
      own = placed.findLast((p) => p.i === i),
      up = placed.filter((p) => p.swing[0] <= a && p.swing[1] > a);
    let wait = own ? max(0, own.swing[1] + STAND - a) : 0;
    // The two that share a side do not swing through each other.
    const beside = up.find((p) => p.i + i === 3 || p.i + i === 11);
    if (beside && i % 7 && beside.i % 7) wait = max(wait, beside.swing[1] - 0.15 - a);
    if (up.length >= most) wait = max(wait, min(...up.map((p) => p.swing[1])) - a + 0.01);
    if (b + wait > WAY - 0.08) continue;
    if (wait > 0) all.push({ i, swing: [a + wait, b + wait] });
    else placed.push({ i, swing });
  }
  return steps.map((swings, i) => swings && placed.filter((p) => p.i === i).map((p) => p.swing));
}

// The fewest arms under the pot at any time, how evenly they are spread, and
// whether any is left behind too long.
function support(steps) {
  let fewest = 8,
    lop = 0;
  for (let k = 0; k <= 90; k++) {
    const way = (WAY * k) / 90;
    let down = 0,
      x = 0,
      z = 0;
    steps.forEach((swings, i) => {
      if (!swings || swings.some(([a, b]) => way >= a && way < b)) return;
      down++;
      x += cos(seat(i));
      z += sin(seat(i));
    });
    fewest = min(fewest, down);
    lop += (abs(x) + abs(z)) / max(1, down) / 91;
  }
  const longest = steps.map((swings) => {
    let from = 0,
      most = 0;
    for (const [a, b] of swings ? [...swings, [WAY, WAY]] : []) {
      most = max(most, a - from);
      from = b;
    }
    return max(0, most - SWEEP);
  });
  return fewest - lop - 2 * longest.reduce((a, b) => a + b, 0);
}

// How much the two middle arms of a side get in each other's way, by roughly where
// their feet are in the time of the walk.
function crossed(steps, home) {
  const count = 40,
    line = (i) => {
      const swings = steps[i],
        out = new Float32Array(count + 1),
        stand = (n) => {
          const from = n ? swings[n - 1][1] : 0;
          return home[i] + (n ? (from + (swings[n]?.[0] ?? WAY)) / 2 : 0.4);
        };
      for (let k = 0, n = 0; k <= count; k++) {
        const way = (WAY * k) / count;
        while (n < swings.length && way >= swings[n][1]) n++;
        const [a, b] = swings[n] ?? [WAY, WAY];
        out[k] = way > a ? mix(stand(n), stand(n + 1), smooth(a, b, way)) : stand(n);
      }
      return out;
    };
  let sum = 0;
  for (const [front, back] of [
    [1, 2],
    [6, 5],
  ]) {
    const ahead = line(front),
      behind = line(back);
    for (let k = 0; k <= count; k++) sum += max(0, 0.45 - ahead[k] + behind[k]) ** 1.5;
  }
  return sum;
}

function soft(v, turns) {
  for (let n = 0; n < turns; n++) {
    let last = v[0];
    for (let k = 1; k < v.length - 1; k++) {
      const now = v[k];
      v[k] = (last + 2 * now + v[k + 1]) / 4;
      last = now;
    }
  }
}
