// Replay the deployed Hammer and Felt on unlabeled, mixed audio. Include
// late and repeated packets, three-band meters, and unmarked onsets.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { random } from '../src/random.js';
import { Hammers, performer } from '../src/radio/attack.js';
import { Antiphon } from '../src/radio/antiphon.js';
import { displayTicks, phrase, record } from './attacks.mjs';

// A performance consumes five possible piece IDs. Keep whole pieces
// apart even if they get different meters, display clocks or listening styles.
export function arrangements(
  splits = [
    ['train', 73000, 240],
    ['valid', 76000, 48],
    ['holdout', 75000, 48],
  ]
) {
  const seen = new Set();
  return splits.map(([part, seed, count]) => {
    const pieces = Array.from({ length: count }, (_, j) => {
      // Three solo modes and three mixed voices per group of six.
      const id = seed + 5 * j + [0, 1, 2, 3, 4, 3][j % 6];
      if (seen.has(id)) throw Error('Repeated piece ' + id + ' in ' + part);
      seen.add(id);
      return id;
    });
    return [part, seed, pieces];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const load = (name) =>
    performer(
      new ParticleGAN(readFileSync('models/' + name + '.pgn')),
      JSON.parse(readFileSync('models/' + name + '.json')).condition_scale
    );
  const hammer = load('hammer'),
    felt = load('felt');
  mkdirSync('build', { recursive: true });
  const heard = new Set();
  for (const [part, seed, pieces] of arrangements()) {
    const songs = pieces.length;
    const rows = [];
    for (let j = 0; j < songs; j++) {
      const rng = random(147 + seed + j);
      const { x, frames } = phrase(pieces[j], 14, j % 4 === 0 ? 0 : 1);
      // Catch identical sound even if a future synthesizer maps several
      // seeds to the same recording. Check before jitter or omissions.
      const digest = createHash('sha256').update(x).digest('hex');
      if (heard.has(digest)) throw Error('Repeated audio in ' + part);
      heard.add(digest);
      const fps = [24, 30, 45, 60, 75][j % 5];
      const listen = new Hammers(hammer, seed + j, felt);
      const history = new Antiphon((x) => {
        rows.push(...x);
        return new Float32Array(8);
      });
      for (const { k, t, dt } of displayTicks(frames.length, fps, rng(), j % 3 ? rng : null)) {
        const music = record(frames[k], j % 2 === 0);
        if (part === 'train') {
          if (j % 7 < 2) delete music.detail;
          if (j % 11 < 3) music.edge = music.beat = 0;
        }
        listen.step(dt, music, (lane, key, cue) => {
          if (cue) history.place(t, lane, cue, key.id);
        });
      }
    }
    if (!rows.length || !rows.every((v) => Math.abs(v) <= 1)) throw Error('Invalid call and response cues');
    const raw = Float32Array.from(rows);
    writeFileSync('build/antiphon-' + part + '.bin', new Uint8Array(raw.buffer));
    console.log(part, songs, 'performances,', raw.length / 16, 'attacks');
  }
}
