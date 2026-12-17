import { mix, random, smooth, clamp } from './random.js';
import { silence } from './audio.js';

// Every miniature keeps its own elapsed simulation time. It stops advancing
// when out of sight and can continue from its last state on the next visit.
export class Program {
  constructor(seed, menu, only, director) {
    this.director = director;
    this.rng = random(seed ^ 0x1811227);
    this.entries = menu.map(([name, min, max, weight = 1]) => ({
      name,
      min,
      max,
      weight,
      misses: 0,
      elapsed: 0,
      visits: 0,
    }));
    this.still = this.entries.find((row) => row.name === only);
    this.history = [];
    this.time = 0;
    this.current = this.select(silence);
    this.outgoing = null;
    this.blend = 0;
    this.visits = 1;
  }
  select(music) {
    const eligible = this.entries.filter((e) => !this.history.includes(e.name));
    const must = eligible.filter((e) => e.misses >= this.entries.length + 1);
    const firstTour = eligible.filter((e) => !e.visits);
    const options = must.length ? must : firstTour.length ? firstTour : eligible;
    const scene = this.director?.sample(this.rng, 0.18);
    const score = (entry) => {
      let x = entry.weight + 0.23 * entry.misses;
      if (entry.name === 'wishes') x += this.history.length ? 0.86 * music.level : 2.6;
      if (entry.name === 'railway') x += music.mid * 0.82;
      if (entry.name === 'hearth') x += 0.31 * (1 - music.level);
      return scene ? x * clamp(1 + 0.46 * scene[this.entries.indexOf(entry) % 4], 0.5, 1.5) : x;
    };
    let ticket = this.rng() * options.reduce((v, e) => v + score(e), 0);
    const pick = this.still || options.find((e) => (ticket -= score(e)) < 0) || options.at(-1);
    for (const entry of this.entries) entry.misses = entry === pick ? 0 : entry.misses + 1;
    this.history.unshift(pick.name);
    this.history.length = Math.min(this.history.length, Math.min(2, Math.max(1, this.entries.length - 2)));
    pick.visits++;
    pick.start = pick.elapsed;
    pick.age = 0;
    pick.length = mix(pick.min, pick.max, scene ? clamp(0.5 + 0.601 * scene[4]) : this.rng());
    pick.fade = mix(1.42, 2.19, scene ? clamp(0.5 + 0.594 * scene[7]) : this.rng());
    return pick;
  }
  advance(time, music = silence, ready = true) {
    if (time < this.time) throw new Error('Simulation time must move forward');
    const dt = time - this.time;
    this.time = time;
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
    this.current = this.select(music);
    this.blend = 1;
    this.visits++;
    return true;
  }
}
