import { clamp, mix, random, smooth } from '../random.js';

// What the song is about to do, as slow signals that every material can read.
// One instance outlives the scenes, as the overtones do, so a windup continues
// across a cut.
//   signal: gather, release, familiar, afterglow
//   manner: coil (signed: which way it turns), hush, reach, tinge (signed)
// music.ahead lists the next big moments of the song: { at, until, size, turn,
// theme, times }. Without it everything here stays at exactly zero.
export const horizon = 5;
const rest = 3.2; // Seconds between one stroke and the next windup, at least

// The next arrival that is large enough to get ready for.
export const arrival = (ahead, after = -Infinity) =>
  ahead?.find((x) => x.turn > 0 && x.size >= 28 && x.until > -0.25 && x.at > after);

// How one performer spends the wait: p runs from 0 to 1 at the arrival. It may
// breathe in slowly, hold and tremble, or coil up and crouch at the last instant.
export function windup(p, [kind, pace, way, shake], size) {
  let gather, coil, hush, reach;
  if (kind < 0.4) {
    gather = p ** (1.1 * Math.exp(0.35 * pace));
    [coil, hush, reach] = [0.75 * gather, 0.5 * gather, 0.75 * gather];
  } else if (kind < 0.7) {
    const hold = smooth(0.02, 0.5 + 0.12 * pace, p),
      tremble = Math.sin(6.283 * (1.6 * p + shake)) * smooth(0.1, 0.5, p) * (1 - smooth(0.85, 1, p));
    [gather, coil, hush, reach] = [0.85 * hold + 0.15 * smooth(0.85, 1, p) + 0.08 * tremble, 0.7 * hold + 0.2 * tremble, 0.85 * hold, 0.25 * tremble];
  } else {
    gather = 0.35 * smooth(0, 0.6, p) + 0.65 * smooth(0.6 + 0.08 * pace, 0.95, p);
    [coil, hush, reach] = [smooth(0, 0.75, p), 0.65 * p, -0.65 * p];
  }
  return [gather * size, coil * Math.min(1, size) * way, hush, reach * size];
}

export class Foresight {
  constructor(seed = 1) {
    this.rng = random(seed ^ 0x51f0a3);
    this.signal = new Float32Array(4);
    this.manner = new Float32Array(4);
    this.until = Infinity;
    this.force = 0; // How large the coming moment will be performed, 0 to 1.4
    this.struck = 0; // Counts the moments that did arrive
    this.theme = 0; // The one that is coming or came last
    this.times = 0; // and how often it was performed before
    this.age = Infinity; // Seconds since the last stroke
    this.blow = this.tinge = 0;
    this.last = -Infinity;
    this.next = null;
    this.styles = new Map();
  }
  // The same music is always performed in the same way.
  style(theme) {
    let style = theme && this.styles.get(theme);
    if (!style) {
      const { rng } = this;
      style = { shape: [rng(), 2 * rng() - 1, rng() < 0.5 ? -1 : 1, rng()], times: 0 };
      if (this.styles.size > 200) this.styles.clear();
      if (theme) this.styles.set(theme, style);
    }
    return style;
  }
  step(t, music, calm = false) {
    const dt = clamp(t - (this.time ?? t), 0, 0.2);
    this.time = t;
    this.calm = calm;
    this.age += dt;
    const { signal: s, manner: m } = this;
    // Times are corrected by a few milliseconds as the clocks agree.
    const next = arrival(music.ahead, this.last + 1000 * rest);
    if (next && (!this.next || Math.abs(next.at - this.next.at) > 400)) {
      this.perform = this.style(next.theme);
      this.theme = next.theme;
      this.times = this.perform.times;
      this.force = Math.min(1.35, (0.62 + 0.005 * next.size) * (1 + 0.16 * Math.min(3, this.times)));
    }
    this.next = next ?? null;
    this.until = next ? next.until : Infinity;
    let want = [0, 0, 0, 0];
    if (next && next.until <= 0.008) {
      // Now. A skip or a pause would have taken the promise back before this.
      this.last = next.at;
      this.perform.times++;
      this.blow = this.force;
      this.tinge = 0.42 * this.perform.shape[2] * Math.min(1.2, this.force);
      this.age = 0;
      this.struck++;
      this.next = null;
      this.until = Infinity;
    } else if (next && next.until < horizon) {
      want = windup(1 - Math.max(0, next.until) / horizon, this.perform.shape, this.force);
    }
    const ease = (rate) => -Math.expm1(-dt * rate);
    const go = ease(this.age < 1 ? 15 : this.until < horizon ? 9 : 1.6);
    s[0] = mix(s[0], want[0], go);
    for (let i = 0; i < 3; i++) m[i] = mix(m[i], want[i + 1], go);
    const { age, blow } = this;
    s[1] = blow * smooth(-0.02, 0.09, age) * Math.exp(-2.4 * Math.max(0, age - 0.09));
    s[3] = blow * smooth(0, 0.7, age) * Math.exp(-0.75 * Math.max(0, age - 0.7));
    const known = this.times > 0 && (this.until < horizon || age < 9);
    s[2] = mix(s[2], +known, ease(0.9));
    this.tinge *= Math.exp(-dt / 30);
    m[3] = mix(m[3], this.tinge, ease(2));
    return s;
  }
}
export const resting = new Foresight();

// Whether to keep a scene on screen: while it gets ready for a moment, and
// until the audience has seen what came of it.
export class Suspense {
  constructor() {
    this.moment = -Infinity;
  }
  holds(time, ahead) {
    const next = arrival(ahead);
    if (next) this.moment = time + next.until;
    // A promise that a skip took back holds nothing.
    else if (time < this.moment) this.moment = -Infinity;
    return time > this.moment - 7 && time < this.moment + 3.6;
  }
}
