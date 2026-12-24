// The recorded wing beats (training/wings.md) for a scene's world: one reader
// for each set of weights, shared so that painted beats are reused.
import { STEPS, Wingbeats } from './wingbeat.js';

const made = new WeakMap();
export function wingbeats(w) {
  const entry = w.gaits.model('wings');
  let wings = made.get(entry);
  if (!wings) made.set(entry, (wings = new Wingbeats(entry.bytes, entry.record)));
  return wings;
}

// The shape of one painted beat, for rigs that only take a stroke and a height:
// both run from -1 to 1. The caller sets the pace, one unit of phase a beat,
// from the top of the stroke.
export class BeatShape {
  constructor(wings, kind, seed = 0) {
    this.beat = wings.beat(kind, { seed });
    const strokes = [],
      rises = [];
    for (let k = 0; k < STEPS; k++) {
      const row = this.beat.read(k / STEPS);
      strokes.push(Math.atan2(row[2], row[1]));
      rises.push(row[7]);
    }
    const low = Math.min(...strokes),
      high = Math.max(...strokes);
    this.middle = (low + high) / 2;
    this.half = (high - low) / 2 || 1;
    this.lift = Math.max(...rises.map(Math.abs)) || 1;
  }
  stroke(phase) {
    const row = this.beat.read(phase);
    return (Math.atan2(row[2], row[1]) - this.middle) / this.half;
  }
  rise(phase) {
    return this.beat.read(phase)[7] / this.lift;
  }
}
