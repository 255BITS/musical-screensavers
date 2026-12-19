// Freeze the winning hammer before teaching the strings. Replay its
// paired readings on the same music splits, without any new labels.
import { readFileSync, writeFileSync } from 'node:fs';
import { ParticleGAN } from '../src/transport/network.js';
import { hammering, performer, noteCue } from '../src/radio/attack.js';
import { random } from '../src/random.js';
const dir = process.argv[2] || 'models';
const hammer = new ParticleGAN(readFileSync(dir + '/hammer.pgn'));
const scale = JSON.parse(readFileSync(dir + '/hammer.json')).condition_scale;
const hear = hammering(performer(hammer, scale));
for (const [index, part] of [
  'train',
  'valid',
  'holdout',
  'reef',
  'afterimages',
  'lightwriting',
  'gravity',
].entries()) {
  const raw = readFileSync('build/attacks-' + part + '.bin');
  const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const rng = random(34871 + 8 * index);
  const cues = [[], [], []];
  const all = [[], [], []];
  const cue = new Float32Array(16);
  for (let j = 0; j < data.length; j += 48) {
    const x = data.subarray(j, j + 16);
    const hit = hear(x, data.subarray(j + 16, j + 32), Math.floor(rng() * hammer.count));
    for (let i = 0; i < 3; i++) {
      all[i].push(hit.gain[i]);
      if (hit.gain[i] < 0.18) continue;
      noteCue(i, x, hit, cue);
      cues[i].push(...cue.subarray(6));
    }
  }
  for (const [i, p] of cues.entries()) {
    const arr = Float32Array.from(p);
    if (arr.length < 300 || !arr.every((x) => Math.abs(x) <= 1)) throw Error('Insufficient notes in ' + part);
    writeFileSync('build/strikes' + i + '-' + part + '.bin', new Uint8Array(arr.buffer));
  }
  console.log(
    part,
    cues.map((x) => x.length / 10),
    'p50 p75 p90 p95 p99',
    ...all.map((x) => {
      x.sort((a, b) => a - b);
      return [50, 75, 90, 95, 99].map((v) => x[Math.floor((v * x.length) / 100)].toFixed(2)).join(' ');
    })
  );
}
