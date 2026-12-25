// Two awls, one for each hand of the marbler. While one draws, the other is
// already on its way to where the next stroke begins. An awl is never anywhere
// without having gone there: it is lifted, carried over the ink no faster than a
// hand goes, and set down. With nothing to draw it is taken back beside the tray.
import { clamp, mix, smooth } from '../random.js';

const { cos, sin, hypot, max, min, PI } = Math;

// The tray's half size (see pond in ebru.js), and the greatest speed of a hand.
const rim = 1.7778 + 0.42,
  fastest = 6;
// Beside the far corners of the tray, clear of the paper that is laid on it.
const rests = [
  [rim, 1.15, -0.05],
  [-rim, 1.15, -0.05],
];

// Where the point of an awl is when a stroke or a whirl has come to t.
export function along(op, t) {
  if (op.kind === 'needle') {
    const back = 1 - t * t * (3 - 2 * t);
    return [op.x - op.u * back, op.y - op.v * back, 0];
  }
  const a = op.turn * t * 2.2;
  return [op.x + 0.17 * t * cos(a), op.y + 0.17 * t * sin(a), 0];
}

// How long the way is. The curve is one and a half times as fast in the middle.
const lasts = (far) => max(0.13, (1.5 * far) / fastest);

export class Awls {
  constructor() {
    // held: 0 it waits beside the tray, 1 it is over the ink.
    this.both = rests.map((rest) => ({ rest, at: [...rest], held: 0, op: null, trip: null, state: 'rest' }));
  }
  send(awl, to, held, state) {
    const far = hypot(...to.map((v, i) => v - awl.at[i]));
    awl.trip = {
      from: [...awl.at],
      to,
      was: awl.held,
      held,
      t: 0,
      long: lasts(far),
      high: min(0.42, 0.07 + 0.2 * far),
    };
    awl.state = state;
  }
  // Which hand takes the next stroke that nobody has, so that the ones after it
  // come soonest too. A hand that is still drawing may be the better one.
  choose(soon, begun) {
    const hands = this.both.map(({ op, trip, at }) => {
      if (!op) return { free: 0, at };
      const left = op.t > 0 ? 0 : trip ? (1 - clamp(trip.t)) * trip.long : 0;
      return { free: left + (1 - op.t) * op.long, at: along(op, 1) };
    });
    const next = soon.filter((op) => !this.both.some((awl) => awl.op === op)),
      start = begun ? (1 - begun.t) * begun.long * 0.4 : 0;
    let best = Infinity,
      first = null;
    // An arm that reaches across the tray covers the drawing: it costs a little.
    const across = (i, x) => 0.16 * max(0, (i ? x : -x) - 0.2);
    const plan = (k, hands, clear, pick, extra = 0) => {
      if (k === next.length) {
        if (clear + extra < best) [best, first] = [clear + extra, pick];
        return;
      }
      const op = next[k],
        to = along(op, 0);
      hands.forEach((hand, i) => {
        const begins = max(clear, hand.free + lasts(hypot(to[0] - hand.at[0], to[1] - hand.at[1]))),
          then = [...hands];
        then[i] = { free: begins + op.long, at: along(op, 1) };
        plan(k + 1, then, begins + 0.5 * op.long, pick ?? this.both[i], extra + across(i, op.x));
      });
    };
    plan(0, hands, start, null);
    return first;
  }
  // Is an awl there, or will it be with this step?
  ready(op, dt = 0) {
    return this.both.some(
      (awl) =>
        awl.op === op &&
        (awl.state === 'ready' || (awl.state === 'go' && awl.trip.t + dt / awl.trip.long >= 1)),
    );
  }
  // soon: the next strokes, in order. begun: the last one begun. touch(x, y): a point meets the water.
  step(dt, soon, begun, touch) {
    for (const awl of this.both) {
      if (awl.op && awl.op.t > 0) awl.state = 'work';
      // The drawing was given up.
      else if (awl.op && !soon.includes(awl.op) && awl.op !== begun) awl.op = null;
      if (awl.state === 'work' && awl.op.t >= 1) {
        this.place(awl, 0);
        Object.assign(awl, { op: null, state: 'idle' });
      }
    }
    for (const op of soon) {
      if (this.both.some((awl) => awl.op === op)) continue;
      const awl = this.choose(soon, begun);
      if (!awl || awl.op) break;
      awl.op = op;
      this.send(awl, along(op, 0), 1, 'go');
    }
    for (const awl of this.both) {
      if (!awl.op && awl.state !== 'rest' && awl.state !== 'back') this.send(awl, awl.rest, 0, 'back');
      const { trip } = awl;
      if (trip) {
        trip.t += dt / trip.long;
        if (trip.t >= 1) {
          if (awl.state === 'go') {
            awl.state = 'ready';
            if (trip.was < 1) touch(trip.to[0], trip.to[1]);
          } else if (awl.state === 'back') awl.state = 'rest';
        }
      }
      this.place(awl, 0);
    }
  }
  // Where it was `late` seconds ago: its point in `at`, and how far it is held.
  place(awl, late, at = awl.at) {
    const { trip, op } = awl;
    if (awl.state === 'work') {
      along(op, clamp(op.t - late / op.long)).forEach((v, i) => (at[i] = v));
      return (awl.held = 1);
    }
    if (!trip) {
      awl.rest.forEach((v, i) => (at[i] = v));
      return 0;
    }
    const t = clamp(trip.t - late / trip.long),
      k = smooth(0, 1, t);
    for (let i = 0; i < 3; i++) at[i] = mix(trip.from[i], trip.to[i], k);
    at[2] += trip.high * sin(PI * k);
    return (awl.held = mix(trip.was, trip.held, k));
  }
}
