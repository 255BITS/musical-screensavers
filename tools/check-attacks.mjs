// Isolated note matching. Observe only FFT windows which have already
// finished at this display tick. Match like voices once within 120 ms.
import { existsSync, readFileSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { Hammers, performer } from '../src/radio/attack.js';
import { phrase, record } from '../training/attacks.mjs';
const valid = process.argv.includes('--valid');
const broad = process.argv.includes('--broad');
const unmarked = process.argv.includes('--unmarked');
const clips = Array.from({ length: 8 }, (_, i) => phrase((valid ? 5000 : 1000) + i));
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
  let guards = 0;
  let duplicates = 0,
    offbeat = 0;
  for (const [j, { frames, ticks }] of clips.entries()) {
    const detector = new Hammers(hear, 121 + j * 47, felt);
    const notes = ticks.map((note) => ({ ...note, done: false }));
    for (const note of notes) truth[note.lane]++;
    for (let i = 0; ; i++) {
      const t = i / fps;
      const k = Math.floor((t * 24000) / 512) - 1;
      if (k < 0) continue;
      if (k >= frames.length) break;
      const packet = record(frames[k], true);
      if (broad) delete packet.detail;
      if (unmarked) packet.beat = packet.edge = 0;
      detector.step(1 / fps, packet, (lane, key, first) => {
        if (!first || t < 0.93 || t > 12.21) return;
        const note = notes.find((n) => n.lane === lane && !n.done && t >= n.at && t - n.at < 0.120001);
        if (note) {
          note.done = true;
          hits[lane]++;
          delays.push(t - note.at);
        } else {
          extra[lane]++;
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
}
console.log(
  valid ? 'validation' : 'held-out',
  'fps reference matched extra missed false F1 p50_ms p95_ms overlap offbeat nuisance'
);
const folders = process.argv.slice(2).filter((x) => !x.startsWith('--'));
for (const folder of folders.length ? folders : ['models'])
  for (const fps of [30, 60, 24]) check(folder, fps);
