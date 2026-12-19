// Isolated note matching. Observe only FFT windows which have already
// finished at this display tick. Match like voices once within 120 ms.
import { existsSync, readFileSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { Hammers, performer } from '../src/radio/attack.js';
import { phrase, record } from '../training/attacks.mjs';
import { random } from '../src/random.js';
import { pairedChange } from './attack-score.mjs';
const extended = process.argv.includes('--extended');
const uneven = process.argv.includes('--uneven');
const valid = process.argv.includes('--valid');
const broad = process.argv.includes('--broad');
const unmarked = process.argv.includes('--unmarked');
// A separate longer performance. Reserve independent songs, style rows
// and arrival clocks for checking whether a ranking survives a new set.
const bank = extended ? (valid ? 91000 : 96000) : valid ? 5000 : 1000;
const clips = Array.from({ length: extended ? 64 : 8 }, (_, i) => phrase(bank + i));
const offset = extended ? bank : 0;
function check(folder, fps) {
  const info = JSON.parse(readFileSync(folder + '/hammer.json'));
  const net = new ParticleGAN(readFileSync(folder + '/hammer.pgn'));
  const hear = performer(net, info.condition_scale);
  const feltDir = process.env.FELT ?? folder;
  const felt = existsSync(feltDir + '/felt.pgn')
    ? performer(
        new ParticleGAN(readFileSync(feltDir + '/felt.pgn')),
        JSON.parse(readFileSync(feltDir + '/felt.json')).condition_scale
      )
    : null;
  const truth = [0, 0, 0],
    hits = [0, 0, 0],
    extra = [0, 0, 0],
    delays = [],
    misses = [],
    wrong = [];
  const arrangements = [];
  let guards = 0;
  let duplicates = 0,
    offbeat = 0;
  for (const [j, { frames, ticks }] of clips.entries()) {
    const detector = new Hammers(hear, offset + 121 + j * 47, felt);
    const score = { id: bank + j, notes: ticks.length, hit: 0, extra: 0 };
    arrangements.push(score);
    const notes = ticks.map((note) => ({ ...note, done: false }));
    for (const note of notes) truth[note.lane]++;
    // Two independent clocks. A late display frame can miss a packet,
    // or a recent packet can still be in transit for the next frame.
    // Keep exactly the same timing trace across competing generators.
    const elapsed = random(offset + 971 + j);
    const delivery = random(offset + 7727 + j);
    const arrivals = uneven ? frames.map((_, n) => ((n + 1) * 512) / 24000 + 0.012 * delivery()) : null;
    let t = 0,
      previous = 0,
      delivered = -1;
    for (let i = 0; ; i++) {
      if (!uneven) t = i / fps;
      else if (i) t += (0.74 + 0.52 * elapsed() + (i % 47 === 0 ? 1 : 0)) / fps;
      if (arrivals && t < arrivals.at(-1) + 1 / fps) {
        while (delivered + 1 < arrivals.length && arrivals[delivered + 1] <= t) delivered++;
      } else if (arrivals) break;
      const k = arrivals ? delivered : Math.floor((t * 24000) / 512) - 1;
      if (k < 0) continue;
      if (k >= frames.length) break;
      const packet = record(frames[k], true);
      if (broad) delete packet.detail;
      if (unmarked) packet.beat = packet.edge = 0;
      const dt = uneven ? t - previous : 1 / fps;
      previous = t;
      detector.step(dt, packet, (lane, key, first) => {
        if (!first || t < 0.93 || t > 12.21) return;
        const note = notes.find((n) => n.lane === lane && !n.done && t >= n.at && t - n.at < 0.120001);
        if (note) {
          note.done = true;
          hits[lane]++;
          score.hit++;
          delays.push(t - note.at);
        } else {
          extra[lane]++;
          score.extra++;
          if (notes.some((n) => t >= n.at && t - n.at < 0.120001)) duplicates++;
          else offbeat++;
          wrong.push([j, +t.toFixed(3), lane, +key.force.toFixed(3)]);
        }
      });
    }
    for (const n of notes) if (!n.done) misses.push([j, +n.at.toFixed(3), n.lane, +n.amp.toFixed(3)]);
  }
  for (const level of [0, 0.35, 0.97]) {
    const detector = new Hammers(hear, 731, felt);
    for (let i = 0; i < fps * 6; i++)
      detector.step(
        1 / fps,
        { bass: level, mid: level, high: level, level, beat: level, edge: level },
        (_, key, first) => {
          if (first && i > fps * 0.25) guards++;
        }
      );
  }
  const sum = (a) => a.reduce((s, v) => s + v);
  const found = sum(hits),
    total = sum(truth),
    spurious = sum(extra);
  delays.sort((a, b) => a - b);
  const gap = (q) => Math.round(1000 * delays[Math.floor(q * delays.length)]);
  if (process.env.DETAIL && fps === 30)
    console.log('misses', JSON.stringify(misses.slice(0, 22)), 'extra', JSON.stringify(wrong.slice(0, 22)));
  console.log(
    folder.split('/').at(-1),
    fps,
    truth.join('/'),
    hits.join('/'),
    extra.join('/'),
    total - found,
    spurious,
    ((2 * found) / (found + total + spurious)).toFixed(4),
    gap(0.5),
    gap(0.95),
    duplicates,
    offbeat,
    guards
  );
  if (guards) throw Error('Repeated trigger during stationary input');
  return arrangements;
}
console.log(
  valid ? 'validation' : 'held-out',
  uneven ? 'variable' : 'fixed',
  'fps reference matched extra missed false F1 p50_ms p95_ms overlap offbeat nuisance'
);
const folders = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const base = new Map();
for (const folder of folders.length ? folders : ['models']) {
  for (const fps of [30, 60, 24]) {
    const observations = check(folder, fps);
    if (!base.has(fps)) base.set(fps, observations);
    else if (extended) {
      const [delta, lo, hi] = pairedChange(base.get(fps), observations);
      console.log(
        'paired',
        folder.split('/').at(-1),
        fps,
        'F1 change',
        delta.toFixed(5),
        '95% interval',
        lo.toFixed(5),
        hi.toFixed(5)
      );
    }
  }
}
