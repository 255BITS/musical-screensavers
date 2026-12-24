import { clamp, mix, random, smooth } from '../random.js';

// What the song is about to do, as slow signals that every material can read.
// One instance outlives the scenes, as the overtones do, so a windup continues
// across a cut.
//   signal: gather, release, familiar, afterglow
//   manner: coil (signed: which way it turns), hush, reach, tinge (signed)
//   pause: ebb, still, wake, nod (the silences and the small arrivals)
// music.ahead lists the next big moments of the song: { at, until, size, turn,
// theme, times }, and as ahead.epoch the number of the stream they belong to.
// Without it everything here stays at exactly zero.
export const horizon = 5;
// Nothing snaps. The moment is known ahead, so the stroke begins this much
// before it: what swells from there for half a second is felt as on the beat.
export const early = 0.12;
const crest = 0.4; // Seconds from the beginning of a blow to its peak
export const swell = (age) => smooth(0, crest, age) * Math.exp(-2.1 * Math.max(0, age - crest));
const rest = 3.2; // Seconds between one stroke and the next windup, at least
const large = 28, // The smallest arrival to get ready for,
  small = 10, // the smallest one to look up for,
  gone = 12, // and the smallest drop-out that leaves a silence.
  huge = 60; // Below this nothing is grand.

// How large a small arrival is played that ends a silence.
const answer = ({ size }) => Math.min(1.2, 1.15 * (0.62 + 0.005 * size));

// The next arrival that is large enough to get ready for.
export const arrival = (ahead, after = -Infinity) =>
  ahead?.find((x) => x.turn > 0 && x.size >= large && x.until > -0.25 && x.at > after);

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
    this.force = 0; // How large the coming moment will be performed, 0 to 1.5
    this.grand = false; // The coming or last moment is the song's largest
    this.held = false; // and it comes out of a silence.
    this.grandUntil = Infinity; // Seconds to the next grand one on the list
    this.landedGrand = this.landedHeld = false; // Of the last stroke only
    this.pause = new Float32Array(4);
    this.quiet = Infinity; // Seconds to the next drop-out
    this.stilled = false;
    this.stillAge = this.wakeAge = this.nodUntil = Infinity;
    this.wakeBlow = 0;
    this.dropAt = -Infinity;
    this.epoch = undefined;
    this.record = 0; // The largest size that has arrived in this stream
    this.struck = 0; // Counts the moments that did arrive
    this.theme = 0; // The one that is coming or came last
    this.times = 0; // and how often it was performed before
    this.age = Infinity; // Seconds since the last stroke
    this.blow = this.tinge = 0;
    this.last = -Infinity;
    this.next = null;
    this.styles = new Map();
    this.shown = new Map(); // The picture that each scene was last given
  }
  // A new stream numbers its themes from 1 again: nothing of the old one holds.
  forget() {
    this.styles.clear();
    this.shown.clear();
    this.record = 0;
    this.next = null;
    this.stilled = false;
    this.dropAt = -Infinity;
  }
  // The same music is always performed in the same way.
  style(theme) {
    let style = theme && this.styles.get(theme);
    if (!style) {
      const { rng } = this;
      style = { shape: [rng(), 2 * rng() - 1, rng() < 0.5 ? -1 : 1, rng()], times: 0, grand: false, picks: new Map() };
      if (this.styles.size > 200) this.styles.clear();
      if (theme) this.styles.set(theme, style);
    }
    return style;
  }
  // The same passage gets the same picture, 0 to n - 1, in the scene named key,
  // and a passage that is new to that scene not the one it was just showing.
  pick(key, n) {
    const style = this.perform;
    if (!style || !(n > 1)) return 0;
    let k = style.picks.get(key);
    if (k === undefined || k >= n) {
      let h = (style.shape[0] * 0x7fffffff) | 0;
      for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
      k = ((h ^ (h >>> 15)) >>> 0) % n;
      if (k === this.shown.get(key)) k = (k + 1 + ((h >>> 3) % (n - 1))) % n;
      style.picks.set(key, k);
    }
    this.shown.set(key, k);
    return k;
  }
  // The largest so far, give or take 5%. After the first such moment only a
  // still larger one, or the return of a grand passage, is grand again.
  isGrand(x) {
    return (
      x.size >= huge &&
      x.size >= 0.95 * this.record &&
      (this.record < huge || x.size > this.record || !!this.styles.get(x.theme)?.grand)
    );
  }
  // Whether x comes out of a silence, or close after one.
  isHeld(x, ahead) {
    let drop = this.dropAt;
    for (const y of ahead) if (y.turn < 0 && y.size >= gone && y.at < x.at && y.at > drop) drop = y.at;
    const gap = x.at - drop;
    if (!(gap > 0 && gap <= 5000)) return false;
    if (gap <= 3000) return true;
    for (const y of ahead) if (y.turn > 0 && y.size >= small && y.at > drop && y.at < x.at) return false;
    return drop > this.dropAt || this.stilled;
  }
  step(t, music, calm = false) {
    const dt = clamp(t - (this.time ?? t), 0, 0.2);
    this.time = t;
    this.calm = calm;
    this.age += dt;
    const { signal: s, manner: m } = this;
    const { ahead } = music;
    const epoch = ahead?.epoch;
    if (epoch !== undefined && epoch !== this.epoch) {
      if (this.epoch !== undefined) this.forget();
      this.epoch = epoch;
    }
    // Times are corrected by a few milliseconds as the clocks agree.
    const next = arrival(ahead, this.last + 1000 * rest);
    const fresh = next && (!this.next || Math.abs(next.at - this.next.at) > 400);
    if (fresh) {
      this.perform = this.style(next.theme);
      this.theme = next.theme;
      this.times = this.perform.times;
    }
    // Judged anew until the windup begins, then left alone.
    if (next && (fresh || next.until - early > horizon)) {
      this.grand = this.isGrand(next);
      this.held = this.isHeld(next, ahead);
      const size = (0.62 + 0.005 * next.size) * (1 + 0.16 * Math.min(3, this.times));
      this.force = Math.min(this.grand ? 1.5 : 1.2, size * (this.grand ? 1.15 : 1) * (this.held ? 1.15 : 1));
    }
    this.next = next ?? null;
    this.until = next ? next.until - early : Infinity; // to the stroke, not to the beat
    let want = [0, 0, 0, 0],
      hit = false;
    if (next && this.until <= 0.008) {
      // Now. A skip or a pause would have taken the promise back before this.
      this.last = next.at;
      this.perform.times++;
      this.blow = this.force;
      this.tinge = 0.42 * this.perform.shape[2] * Math.min(1.2, this.force);
      this.age = 0;
      this.struck++;
      hit = true;
      this.record = Math.max(this.record, next.size);
      this.perform.grand ||= this.grand;
      this.landedGrand = this.grand;
      this.landedHeld = this.held;
      this.next = null;
      this.until = Infinity;
    } else if (this.until < horizon) {
      want = windup(1 - Math.max(0, this.until) / horizon, this.perform.shape, this.force);
    }
    const ease = (rate) => -Math.expm1(-dt * rate);
    // Letting go begins gently too, and is over in about half a second.
    const go = ease(this.age < 1 ? 2.5 + 7.5 * smooth(0, 0.35, this.age) : this.until < horizon ? 9 : 1.6);
    s[0] = mix(s[0], want[0], go);
    for (let i = 0; i < 3; i++) m[i] = mix(m[i], want[i + 1], go);
    const { age, blow } = this;
    s[1] = Math.max(blow * swell(age), s[1] - 4 * dt);
    s[3] = blow * smooth(0, 0.7, age) * Math.exp(-0.75 * Math.max(0, age - 0.7));
    const known = this.times > 0 && (this.until < horizon || age < 9);
    s[2] = mix(s[2], +known, ease(0.9));
    this.tinge *= Math.exp(-dt / 30);
    m[3] = mix(m[3], this.tinge, ease(2));
    // A promise that was taken back hands both back to the last stroke,
    // once the windup has relaxed.
    if (!next && s[0] < 0.02) {
      this.grand = this.landedGrand;
      this.held = this.landedHeld;
    }
    this.grandUntil = Infinity;
    for (const x of ahead ?? [])
      if (x.turn > 0 && x.until > early + 0.008 && x.at > this.last + 1000 * rest && this.isGrand(x)) {
        this.grandUntil = x.until;
        break;
      }
    this.silences(dt, ahead, hit);
    return s;
  }
  // Drop-outs, the stillness after them, and the arrivals too small to wind up
  // for. Every level moves at a limited pace, so nothing can jump or stick.
  silences(dt, ahead, hit) {
    let drop = null,
      minor = null,
      landed = null;
    this.quiet = Infinity;
    for (const x of ahead ?? []) {
      if (x.turn < 0 && x.size >= gone) {
        if (!drop && x.until > -0.25 && x.at > this.dropAt + 400) drop = x;
        if (x.until > 0.008) this.quiet = Math.min(this.quiet, x.until);
      } else if (x.turn > 0 && x.size >= small) {
        if (x.until > early + 0.008) {
          if (!minor && x.size < large) minor = x;
        } else if (x.until > -0.25 && x.at > this.dropAt) landed = x;
      }
    }
    this.stillAge += dt;
    if (drop && drop.until <= 0.008) {
      this.dropAt = drop.at;
      this.stilled = true;
      this.stillAge = 0;
    }
    this.wakeAge += dt;
    if (this.stilled && landed && landed.at > this.dropAt) {
      this.stilled = false;
      this.wakeAge = 0;
      this.wakeBlow = hit && Math.abs(landed.at - this.last) < 400 ? this.blow : answer(landed);
    }
    // Five seconds at most. Without a preview there is nothing to wait for.
    if (this.stillAge > 5 || !ahead) this.stilled = false;
    const p = this.pause;
    const move = (i, to, up, down) => (p[i] += clamp(to - p[i], -down * dt, up * dt));
    // The ebb stays until the stillness has taken over.
    let ebb = drop && drop.until < 1.6 ? smooth(0, 1, 1 - Math.max(0, drop.until) / 1.6) : 0;
    if (this.stilled && this.stillAge < 0.25) ebb = 1;
    move(0, ebb, 4, 1.2);
    move(1, +this.stilled, 4.2, 1);
    p[2] = Math.max(this.wakeBlow * swell(this.wakeAge), p[2] - 4 * dt);
    this.nodUntil -= dt;
    let nod = 0;
    if (minor && minor.until < 1.2) {
      nod = 0.35 * smooth(0, 1, 1 - minor.until / 1.2);
      this.nodUntil = minor.until;
    }
    // Quickly back after its arrival, gently when the promise was taken back.
    move(3, nod, 1, this.nodUntil < 0.1 ? 1.4 : 0.35);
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

// The scenes that get ready for a great moment in a way of their own. A
// transition leaves that moment to them.
export const staged = new Set(
  `
  medusa ferro mycelium lampyris domino eclipse orrery rings pulsar powers comb mirage fractal
  freighter garden manta octopus koi keys turntable marbles zoetrope metropolis tesla lava
  harmonograph reliquary solstice mosaic helix umbra iris loom prism
  `
    .trim()
    .split(/\s+/)
);
