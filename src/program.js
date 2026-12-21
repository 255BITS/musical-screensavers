import { mix, random, smooth, clamp } from './random.js';
import { Playlist } from './radio/playlist.js';
import { silence } from './audio.js';
import { listen, Phrase } from './score.js';

// Only scene names are kept. The candidate supplies the last name in
// a pair of identical sequences of up to 32 visits each.
const memory = 2 * 32 - 1;

export const menu = [
  ['wishes', 31, 51, 1.55],
  ['railway', 26, 37, 1.01],
  ['hearth', 26, 43, 0.95],
  ['illumination', 31, 44, 1.17],
];

// December 25 always opens with the special, even for a short visit.
// The other holidays use an uninterrupted world with new musical poses
// and camera moves inside each one. `banned` holds scenes that failed to
// draw earlier in this session.
export function programFor(entry, seed, only, nets, banned) {
  if (entry.name === 'music') return new Playlist(seed, only, nets.setlist, banned);
  let rows = [[entry.name, 1, 1]],
    director = nets[entry.name],
    guest;
  if (entry.name === 'christmas' || entry.name === 'musicbox') {
    rows = menu;
    director = nets.overture;
    if (entry.name === 'musicbox') {
      rows = [['musicbox', 34, 48, 1.5], ...menu];
      guest = nets.musicbox;
    }
  }
  return new Program(seed, rows, only, director, guest, banned);
}

// Every miniature keeps its own elapsed simulation time. It stops advancing
// when out of sight and can continue from its last state on the next visit.
export class Program {
  constructor(seed, menu, only, director, guest, banned = new Set()) {
    this.director = director;
    this.guest = guest;
    this.phrase = new Phrase();
    this.rng = random(seed ^ 0x1811227);
    this.banned = banned;
    this.entries = menu
      .filter(([name]) => !banned.has(name))
      .map(([name, min, max, weight = 1]) => ({
        name,
        min,
        max,
        weight,
        misses: 0,
        elapsed: 0,
        visits: 0,
      }));
    if (!this.entries.length) throw new Error('No scene left in this programme');
    this.still = this.entries.find((row) => row.name === only);
    this.opening = guest && this.entries[0];
    this.history = [];
    this.time = 0;
    this.current = this.select();
    this.outgoing = null;
    this.blend = 0;
    this.visits = 1;
  }
  select() {
    const cooldown = Math.min(2, Math.max(1, this.entries.length - 2));
    const recent = this.history.slice(0, cooldown);
    const eligible = this.entries.filter((e) => !recent.includes(e.name));
    const must = eligible.filter((e) => e.misses >= this.entries.length + 1);
    const firstTour = eligible.filter((e) => !e.visits);
    // A steady rhythm can favor two scenes so consistently that the
    // fairness rule puts the other two on alternate laps. Break an exact
    // repeating phrase when another scene can follow the same music.
    const options = must.length ? must : firstTour.length ? firstTour : eligible;
    // One joint sample directs both the cut and the incoming scene. Keep
    // the recent-history veto and a bounded wait even on a sustained note.
    const sound = this.phrase.sound.slice();
    // No music has arrived when the first scene is assembled. Draw a full
    // prior sample so a freshly opened saver doesn't always start at rest.
    const score = this.history.length
      ? listen(this.director, this.rng, sound)
      : this.director.sample(this.rng, 0.143);
    const channels = { wishes: 4, railway: 5, hearth: 6, illumination: 7, musicbox: 10 };
    // On Christmas Day the overture follows the song, while an
    // independent draw from the holiday director can take the same
    // sustained note somewhere new. Each world gets a different output.
    const guest = this.guest?.sample(this.rng, 0.213);
    const rank = (e) => {
      const k = channels[e.name] ?? 7;
      const weight = guest ? 0.423 * score[k] + 0.828 * guest[k] : score[k];
      return weight + 0.14 * e.misses + 0.22 * (e.weight - 1);
    };
    const pick =
      this.still ||
      (!this.history.length && this.opening) ||
      options.reduce((a, b) => {
        const x = this.period(a.name),
          y = this.period(b.name);
        // Prefer no loop, then the longer one if both would repeat.
        if (x !== y) return x > y ? a : b;
        return rank(a) > rank(b) ? a : b;
      });
    pick.score = score;
    pick.sound = sound;
    for (const entry of this.entries) entry.misses = entry === pick ? 0 : entry.misses + 1;
    this.history.unshift(pick.name);
    this.history.length = Math.min(this.history.length, memory);
    pick.visits++;
    pick.start = pick.elapsed;
    pick.age = 0;
    pick.length = mix(pick.min, pick.max, clamp(0.5 + 0.618 * score[8]));
    pick.fade = mix(2.29, 3.09, clamp(0.5 + 0.603 * score[9]));
    return pick;
  }
  // Take a failed scene off the bill. False if nothing else could play.
  reject(name) {
    const rest = this.entries.filter((e) => e.name !== name);
    if (!rest.length) return false;
    this.banned.add(name);
    this.entries = rest;
    if (this.outgoing?.name === name) {
      this.outgoing = null;
      this.blend = 0;
    }
    if (this.current.name === name) {
      this.outgoing = null;
      this.blend = 0;
      this.current = this.select();
      this.visits++;
    }
    return true;
  }
  period(name) {
    const past = this.history;
    for (let n = 3; 2 * n <= past.length + 1; n++) {
      if (past[n - 1] !== name) continue;
      let k = 0;
      while (k < n - 1 && past[k] === past[n + k]) k++;
      if (k === n - 1) return n;
    }
    return Infinity;
  }
  advance(time, music = silence, ready = true) {
    if (time < this.time) throw new Error('Simulation time must move forward');
    const dt = time - this.time;
    this.time = time;
    this.phrase.advance(dt, music);
    const a = this.current;
    a.age += dt;
    a.elapsed += dt;
    if (this.outgoing) {
      const b = this.outgoing;
      b.elapsed += Math.max(0, Math.min(dt, a.fade - (a.age - dt)));
      this.blend = 1 - smooth(0, a.fade, a.age);
      if (!this.blend) this.outgoing = null;
    }
    const wait = a.age - a.length;
    // Exit on a musical accent when possible. Let the current flock
    // finish coalescing before a dissolve, up to a bounded grace period.
    if (this.still || this.entries.length === 1 || wait < -1.25) return false;
    const hit = music.beat > 0.29 && music.level > 0.05;
    if (wait < 3.36 && (!ready || (!hit && wait < (music.level > 0.1 ? 1.12 : 0)))) return false;
    this.outgoing = a;
    this.current = this.select();
    this.blend = 1;
    this.visits++;
    return true;
  }
}
