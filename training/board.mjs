// Ask the actual player for its two byte volumes, including the trained
// latent row and its conditioning scale. Keep one hand across a scene.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performer } from '../src/radio/attack.js';
import { makeBoard, width, height, depth, tuning } from '../src/radio/overtones.js';
import { contactPoints } from '../src/radio/soundboard.js';
import { ParticleGAN } from '../src/transport/network.js';

const [folder, split, voices] = process.argv.slice(2);
const count = Number(voices);
const bytes = readFileSync(join(folder, 'soundboard.pgn'));
const info = JSON.parse(readFileSync(join(folder, 'soundboard.json')));
if (
  !['valid', 'holdout'].includes(split) ||
  !Number.isInteger(count) ||
  count < 1 ||
  count > 384 ||
  info.name !== 'soundboard' ||
  info.condition_scale !== tuning.soundboard ||
  info.sha256 !== createHash('sha256').update(bytes).digest('hex')
)
  throw Error('Invalid Soundboard replay');
const net = new ParticleGAN(bytes);
if (net.count !== 384) throw Error('Unexpected style table');
const play = performer(net, info.condition_scale);
const scenes = Object.keys(contactPoints).filter((_, i) => i % 7 === (split === 'valid' ? 2 : 5));
const header = Buffer.alloc(20);
[scenes.length, count, depth, height, width].forEach((n, i) => header.writeUInt32LE(n, i * 4));
process.stdout.write(header);
for (const scene of scenes) {
  for (let i = 0; i < count; i++) {
    const seed = (split === 'valid' ? 41 : 89) + i * 73;
    const { time, tone } = makeBoard(play, scene, seed);
    process.stdout.write(time);
    process.stdout.write(tone);
  }
}
