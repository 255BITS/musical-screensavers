// Replay the deployed Hammer and Felt on unlabeled, mixed audio. Include
// late and repeated packets, three-band meters, and unmarked onsets.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { random } from '../src/random.js';
import { Hammers, performer } from '../src/radio/attack.js';
import { Antiphon } from '../src/radio/antiphon.js';
import { displayTicks, phrase, record } from './attacks.mjs';

const load = (name) =>
  performer(
    new ParticleGAN(readFileSync('models/' + name + '.pgn')),
    JSON.parse(readFileSync('models/' + name + '.json')).condition_scale
  );
const hammer = load('hammer'),
  felt = load('felt');
mkdirSync('build', { recursive: true });
for (const [part, seed, songs] of [
  ['train', 73000, 240],
  ['valid', 74000, 48],
  ['holdout', 75000, 48],
]) {
  const rows = [];
  for (let j = 0; j < songs; j++) {
    const rng = random(147 + seed + j);
    // Give duets and trios as much space as each soloist together.
    const piece = seed + 5 * j + [0, 1, 2, 3, 4, 3][j % 6];
    const { frames } = phrase(piece, 14, j % 4 === 0 ? 0 : 1);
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
