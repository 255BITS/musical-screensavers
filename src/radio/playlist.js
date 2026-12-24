import { clamp, mix, random, smooth, TAU } from '../random.js';
import { listen, Phrase } from '../score.js';
import { silence } from '../audio.js';
import { names, rotation, share, undersea, families, pieces } from './catalog.js';

// How long a visit lasts, in seconds: time for a story and its set piece. A
// set piece that began late may keep the scene for this much longer.
export const stay = [45, 75];
export const patience = 65;

// Other visits between two scenes under the sea.
export const ashore = 3;

const groups = families.map((f) => rotation.filter((n) => pieces[n][0] === f));
const affinity = rotation.map((name) => {
  const group = groups.findIndex((g) => g.includes(name));
  const siblings = groups[group];
  return { name, group, angle: (TAU * siblings.indexOf(name)) / siblings.length };
});

// A fixed mapping of angle to piece makes the same few openings recur.
// Give each group a fresh orientation per rotation. Summing independent
// draws after turning one by 90 degrees balances their directional spread
// while the music can still steer between pieces within the group.
function orientation(net, rng) {
  const a = net.sample(rng, 0.22),
    b = net.sample(rng, 0.22);
  return Math.atan2(a[10] + b[11], a[11] - b[10]);
}

// Each pass visits the whole gallery, except that half of the sea waits for the
// next one. Between passes avoid the most recent six pieces. Reserve enough
// slots to interleave even the last few families, and to space out the sea.
export class Playlist {
  constructor(seed, only, net, banned = new Set()) {
    this.rng = random(seed ^ 0x387b32e1);
    this.rotation = random(seed ^ 0x07e1da19);
    this.net = net;
    this.phrase = new Phrase();
    this.time = 0;
    this.history = [];
    // The turns that each scene still has in this pass. A share that is not whole
    // adds up from pass to pass, from a random start so that anyone can open.
    this.turns = new Map(rotation.map((name) => [name, share(name) % 1 ? this.rotation() : 0]));
    this.banned = banned;
    this.still = names.includes(only) && !banned.has(only) ? only : null;
    this.visits = 1;
    this.current = this.select();
    this.blend = 0;
    this.entries = [this.current];
    this.outgoing = this.upcoming = null;
  }
  orientations() {
    return groups.map(() => orientation(this.net, this.rotation));
  }
  select() {
    const { rng, history, net } = this;
    // The audience is still hearing this phrase as we assemble the
    // next set. Freeze it for both renderers, including a delayed link.
    // Silence and cold starts keep access to the entire learned prior.
    const sound = this.phrase.sound.slice();
    const arrival = history.length && this.phrase.energy > 0.018 ? sound : undefined;
    const score = history.length ? listen(net, rng, sound, undefined, 0.225) : net.sample(rng, 0.192);
    const variation = net.sample(rng, 0.29);
    let { left, fits } = this.remaining();
    // Two passes are enough for anything that can play. With almost everything
    // banned, let the rules go.
    for (let i = 0; i < 2 && !fits.length; i++) {
      for (const name of rotation) this.turns.set(name, this.turns.get(name) + share(name));
      this.offset = this.orientations();
      ({ left, fits } = this.remaining());
    }
    const count = (test) => left.reduce((sum, row) => sum + (test(row) ? row.turns : 0), 0);
    const total = count(() => true);
    const due = (ashore + 1) * count(({ name }) => undersea.includes(name)) - ashore >= total;
    const largest = groups.findIndex((_, i) => count(({ group }) => group === i) > total / 2);
    // What will not fit any more unless it comes now goes first.
    const eligible = [
      fits.filter(({ name }) => due && undersea.includes(name)),
      fits.filter(({ group }) => group === largest),
      fits,
      affinity.filter(({ name }) => !this.banned.has(name)),
    ].find((rows) => rows.length);
    const turn = Math.atan2(score[10] + 0.69 * variation[6], score[11] + 0.83 * variation[4]);
    let best = -Infinity,
      chosen;
    for (const row of eligible ?? affinity) {
      const { group, angle } = row;
      const vote =
        0.81 * score[group + 4] +
        0.65 * variation[group + 4] +
        0.72 * Math.cos(angle + this.offset[group] - turn);
      if (vote > best) {
        best = vote;
        chosen = row.name;
      }
    }
    const name = this.still || chosen;
    if (!this.still) this.turns.set(name, this.turns.get(name) - 1);
    history.unshift(name);
    history.length = Math.min(history.length, names.length);
    return {
      name,
      score,
      sound,
      arrival,
      elapsed: 0,
      start: 0,
      visits: 1,
      seed: Math.floor(rng() * 4294967296),
      length: mix(...stay, clamp(0.5 + 0.48 * score[8])),
      fade: mix(2.28, 3.16, clamp(0.5 + 0.48 * score[9])),
    };
  }
  // The turns still to come in this pass, and which of them can follow what has
  // just played. If none can, the next pass begins and takes them along.
  remaining() {
    const { turns, banned, history } = this;
    const recent = history.slice(0, 6);
    const wet = history.slice(0, ashore).some((name) => undersea.includes(name));
    const left = affinity
      .map((row) => ({ ...row, turns: Math.floor(turns.get(row.name)) }))
      .filter((row) => row.turns > 0 && !banned.has(row.name));
    const fits = left.filter(
      ({ name, group }) =>
        families[group] !== pieces[history[0]]?.[0] && !recent.includes(name) && !(wet && undersea.includes(name))
    );
    return { left, fits };
  }
  skip() {
    if (!this.still) this.requested = true;
  }
  // Take a failed scene out of the gallery. False if none remain.
  reject(name) {
    if (rotation.every((n) => n === name || this.banned.has(n))) return false;
    this.banned.add(name);
    if (this.still === name) this.still = null;
    if (this.upcoming?.name === name) this.upcoming = null;
    if (this.outgoing?.name === name) {
      this.outgoing = null;
      this.blend = 0;
    }
    if (this.current.name === name) {
      this.current = this.upcoming ?? this.select();
      this.upcoming = this.outgoing = null;
      this.requested = false;
      this.blend = 0;
      this.visits++;
    }
    this.entries = [this.outgoing, this.current, this.upcoming].filter(Boolean);
    return true;
  }
  advance(time, music = silence, ready = true, holding = false) {
    if (time < this.time) throw Error('Simulation time must move forward');
    const dt = time - this.time;
    this.time = time;
    this.phrase.advance(dt, music);
    const active = this.current;
    active.elapsed += dt;
    if (this.outgoing) {
      this.outgoing.elapsed += Math.max(0, Math.min(dt, active.fade + dt - active.elapsed));
      this.blend = 1 - smooth(0, active.fade, active.elapsed);
      if (this.blend > 0) return false;
      this.outgoing = null;
      this.entries = [active];
    }
    const wait = active.elapsed - active.length;
    if (this.still || (!this.requested && wait < -4.5)) return false;
    if (!this.upcoming) {
      this.upcoming = this.select();
      this.entries.push(this.upcoming);
    }
    // The current world keeps advancing until its successor can draw.
    if (!ready) return false;
    // Nobody leaves in the middle of a set piece, unless asked to.
    if (holding && !this.requested && wait < patience) return false;
    // Cut near a transient, with a short deadline even in silence.
    if (!this.requested && (wait < -1.5 || (wait < (music.level > 0.04 ? 1.23 : 0) && music.beat < 0.28)))
      return false;
    this.current = this.upcoming;
    this.upcoming = null;
    if (this.requested) this.current.fade = 1.34;
    this.requested = false;
    this.outgoing = active;
    this.blend = 1;
    this.visits++;
    return true;
  }
}
