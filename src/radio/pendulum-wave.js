import { chimes, chimeRank, chimeSpan } from './encounters.js';
import { clamp, mix, TAU } from '../random.js';

export const count = 24,
  // Height of the rail above a bob for the longest thread.
  reach = 4.72;
const slow = 4.4,
  fast = 6.98;
export const armOf = (f) => reach * (slow / mix(slow, fast, f)) ** 2;

// Where neighbours are p/q of a swing apart, every q-th pendulum swings
// together: the row falls into q strands.
const stations = [
  [0, 1],
  [1, 4],
  [1, 3],
  [1, 2],
  [2, 3],
  [3, 4],
  [1, 1],
];
export function strands(spread) {
  let best;
  for (const [p, q] of stations) {
    const off = Math.abs(spread / TAU - p / q) * q;
    if (!best || off < best.off) best = { p, q, off };
  }
  const u = clamp((0.18 - best.off) / 0.07);
  return { ...best, weight: u * u * (3 - 2 * u) };
}
// In a ring one thread runs through all of them and draws a rose, however many
// petals it has. Only close to half a swing are there two again.
export function petals(spread) {
  const p = Math.round(spread / TAU);
  const off = Math.abs(spread / TAU - p);
  return off < 0.41 ? { p, q: 1, weight: 1 } : { p: 1, q: 2, weight: 1 };
}

// All pendulums are let go together. Each gains the same small angle on the
// one before it in every swing, so all the figures between two straight lines
// follow by themselves. Only the pace belongs to the music: a figure is
// allowed to linger, and the row falls back in line on a hit.
export class Wave {
  constructor(design, still) {
    this.plan = chimes(design);
    this.span = chimeSpan[this.plan.shape];
    this.ranks = Float32Array.from({ length: count }, (_, i) => chimeRank(this.plan, i));
    this.still = still;
    this.phase = this.plan.lead;
    this.spread = 0.07 * (23 / this.span) ** 0.5;
    this.push = new Float32Array(count);
    this.wait = 0;
    this.unison = 0;
    this.reunions = 0;
    this.beat = 0;
    this.bed = 0;
    this.group = { ...strands(this.spread) };
    this.clear = this.group.weight;
    this.last = {
      clear: this.clear,
      phase: this.phase,
      spread: this.spread,
      push: this.push.slice(),
      unison: 0,
    };
  }
  step(dt, meter, ring) {
    const { last, push } = this;
    last.phase = this.phase;
    last.spread = this.spread;
    last.unison = this.unison;
    last.clear = this.clear;
    last.push.set(push);
    const { punch } = meter.response;
    const force = 0.6 * punch[0] + 0.4 * punch[3];
    const hit = force - this.bed > 0.2;
    this.bed = mix(this.bed, force, -Math.expm1(-dt * 3));
    this.phase += dt * (this.still ? 0.6 : 1) * (slow + 0.35 * meter.drive);
    if (this.unison > 0) {
      // In step for a few swings, then the row lets go again.
      this.unison -= dt;
      if (this.unison <= 0) {
        this.unison = 0;
        this.spread = 0;
      }
    } else {
      const { q, weight } = strands(this.spread);
      let pace = (TAU / 50) * mix(1.5, q === 1 ? 1 : 0.5, weight);
      if (ring > 0.5) {
        // A closed rose waits a little at every whole number of petals.
        const leaves = (this.spread * count) / TAU;
        pace *= 0.35 + 1.5 * Math.abs(leaves - Math.round(leaves)) + 0.9 * force;
      }
      pace *= 0.8 + 0.5 * meter.drive;
      const left = TAU - this.spread,
        near = 1.1 / this.span;
      if (left < near) {
        // Almost a line. A hit closes the last of it.
        this.wait += dt;
        if (hit || this.wait > 2.6 || this.closing) {
          this.closing = true;
          this.spread += Math.max(0.35 * near, left * 6) * dt;
        } else this.spread += left * 0.25 * dt;
      } else this.spread += pace * dt;
      if (this.spread >= TAU - 1e-4) {
        this.spread = TAU;
        this.unison = 3.1;
        this.wait = 0;
        this.closing = false;
        this.reunions++;
      }
    }
    // A thread fades before it takes other partners.
    const next = ring > 0.5 ? petals(this.spread) : strands(this.spread);
    const same = next.q === this.group.q && next.p === this.group.p;
    this.clear += clamp((same ? next.weight : 0) - this.clear, -2.6 * dt, 1.7 * dt);
    if (!same && this.clear <= 0.001) this.group = next;
    // A band lifts its own pendulums. They come to rest slowly.
    for (let i = 0; i < count; i++) {
      const goal = 0.8 * meter.values[i % 12] + 0.35 * meter.attacks[i % 12];
      push[i] = mix(push[i], goal, -Math.expm1(-dt * (goal > push[i] ? 3.6 : 0.9)));
    }
  }
  read(k, out) {
    const { last } = this;
    // One whole turn is the same picture as none.
    const from = last.spread - this.spread > 1 ? this.spread : last.spread;
    out.phase = mix(last.phase, this.phase, k) % TAU;
    out.spread = mix(from, this.spread, k);
    out.clear = mix(last.clear, this.clear, k);
    out.unison = mix(last.unison, this.unison, k);
    for (let i = 0; i < count; i++) out.push[i] = mix(last.push[i], this.push[i], k);
    return out;
  }
}
