// Isolated note matching. Observe only FFT windows which have already
// finished at this display tick. Match like voices once within 120 ms.
import { existsSync, readFileSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { Hammers, performer } from '../src/radio/attack.js';
import { phrase } from '../training/ear-training.mjs';
import { performanceFor, studyBank } from './hammer/performance.js';
import { pairedChange } from './attack-score.mjs';
import { compareSeeds } from './replicate-attacks.mjs';
const replicate = process.argv.includes('--replicates');
const longer = process.argv.includes('--longer');
if (longer && !replicate) throw Error('Use --longer with --replicates');
if (replicate && process.argv.includes('--valid')) throw Error('Replicates use their own performances');
const extended = replicate || process.argv.includes('--extended');
const uneven = process.argv.includes('--uneven');
const valid = process.argv.includes('--valid');
const broad = process.argv.includes('--broad');
const unmarked = process.argv.includes('--unmarked');
// A separate longer performance. Reserve independent songs, style rows
// and arrival clocks for checking whether a ranking survives a new set.
const bank = replicate ? studyBank : extended ? (valid ? 91000 : 96000) : valid ? 5000 : 1000;
const clips = Array.from({ length: extended ? 64 : 8 }, (_, i) => phrase(bank + i));
const offset = extended ? bank : 0;
function check(folder, fps, feltDir = process.env.FELT ?? folder) {
  const info = JSON.parse(readFileSync(folder + '/hammer.json'));
  const net = new ParticleGAN(readFileSync(folder + '/hammer.pgn'));
  const hear = performer(net, info.condition_scale);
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
    const score = { id: bank + j, notes: ticks.length, hit: 0, extra: 0 };
    arrangements.push(score);
    const { notes, strikes } = performanceFor({
      hear,
      felt,
      offset,
      j,
      frames,
      ticks,
      fps,
      uneven,
      broad,
      unmarked,
    });
    for (const note of notes) truth[note.lane]++;
    for (const { t, lane, force, note } of strikes) {
      if (note) {
        hits[lane]++;
        score.hit++;
        delays.push(t - note.at);
      } else {
        extra[lane]++;
        score.extra++;
        if (notes.some((n) => t >= n.at && t - n.at < 0.120001)) duplicates++;
        else offbeat++;
        wrong.push([j, +t.toFixed(3), lane, +force.toFixed(3)]);
      }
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
  return { arrangements, offbeat };
}
console.log(
  valid ? 'validation' : 'held-out',
  uneven ? 'variable' : 'fixed',
  'fps reference matched extra missed false F1 p50_ms p95_ms overlap offbeat nuisance'
);
const folders = process.argv.slice(2).filter((x) => !x.startsWith('--'));
if (replicate) {
  if (folders.length !== 1) throw Error('Pass the parent of v20-1, v21-1, …, v21-8 after --replicates');
  compareSeeds(folders[0], check, longer);
} else {
  const base = new Map();
  for (const folder of folders.length ? folders : ['models']) {
    for (const fps of [30, 60, 24]) {
      const { arrangements: observations } = check(folder, fps);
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
}
