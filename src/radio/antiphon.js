import { clamp, TAU } from '../random.js';

// A listening test for the lab and the motion audit. Only the three
// recencies, regularity and tempo change are neutralized. Preserve pitch.
export function restTiming(x) {
  const flat = x.slice();
  flat.fill(-1, 6, 10);
  flat[10] = 0;
  return flat;
}

// A short memory of *attacks*, never the loudness between them. Snapshot
// just before a chord: the order that Hammers emits its keys must not
// decide whether one voice is answering another.
export class Antiphon {
  constructor(play) {
    this.play = play;
    this.reset();
  }
  reset() {
    this.time = undefined;
    this.last = [null, null, null];
  }
  place(t, lane, cue, row) {
    if (this.time !== t) {
      this.time = t;
      this.before = this.last.slice();
    }
    const prior = this.before[lane];
    const left = this.before[(lane + 1) % 3],
      right = this.before[(lane + 2) % 3];
    const other = (left?.t ?? -Infinity) > (right?.t ?? -Infinity) ? left : right;
    const gap = prior ? t - prior.t : Infinity;
    const continuing = gap < 1.4;
    const interval = continuing && prior.gap < 1.4 ? Math.log(gap / prior.gap) : null;
    const recency = (n) => (n ? 2 * Math.exp(-2.8 * (t - n.t)) - 1 : -1);
    const x = new Float32Array(16);
    x[0] = lane - 1;
    x[1] = cue[7];
    x[2] = continuing ? clamp(cue[7] - prior.pitch, -1, 1) : 0;
    x[3] = cue[6];
    x[4] = cue[8];
    x[5] = cue[9];
    x[6] = recency(prior);
    x[7] = recency(left);
    x[8] = recency(right);
    x[9] = interval === null ? -1 : 2 * Math.exp(-4.2 * Math.abs(interval)) - 1;
    x[10] = interval === null ? 0 : Math.tanh(-1.7 * interval);
    x.set(cue.subarray(11), 11);
    // Keep a style for a run, releasing it on a rest. Only the new
    // performer takes instructions. Notes already in flight keep theirs.
    const hand = continuing ? prior.hand : row;
    const voice = this.play(x, hand);
    let angle = (prior?.angle ?? (lane * TAU) / 3) + 1.82 + 1.16 * voice[0] + 1.32 * voice[2];
    if (other && t - other.t < 0.68) {
      // Take the shorter path to a responding arm or petal.
      const d = other.angle + 0.37 * voice[3] - angle;
      angle += Math.atan2(Math.sin(d), Math.cos(d)) * (0.4 + 0.38 * voice[5]);
    }
    angle %= TAU;
    this.last[lane] = { angle, pitch: cue[7], gap, t, hand };
    return { angle, voice };
  }
}
