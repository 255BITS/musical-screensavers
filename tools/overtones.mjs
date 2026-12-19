// The rhythm section goes through the live meter once before the solo.
// Leave all onset decisions and propagation to the runtime generators.
// This records the same 64 taps that the television would have sampled.
import { readFileSync } from 'node:fs';
import { Overtones, taps, tuning } from '../src/radio/overtones.js';
import { ParticleGAN } from '../src/transport/network.js';

const guide = JSON.parse(readFileSync('build/overtones-guide.json'));
const nets = Object.fromEntries(
  Object.keys(tuning).map((name) => [name, new ParticleGAN(readFileSync('models/' + name + '.pgn'))])
);
const sound = new Overtones(nets, 15647);
const frames = [];
for (let tick = 0; tick < 1800; tick++) {
  const window = Math.floor((tick * 800) / 512) - 1;
  const [bass, mid, high, beat, level, edge, ...detail] = guide[window] ?? Array(18).fill(0);
  const packet = { bass, mid, high, beat, level, edge, detail };
  sound.step(tick / 30, packet);
  const row = [];
  for (let i = 0; i < 3; i++) {
    // A pickup near either end of a virtual string. Write the
    // travelling displacement as well as the power and colour.
    for (const tap of [8, 53]) {
      const k = 4 * (i * taps + tap);
      row.push(...sound.pixels.subarray(k, k + 4));
    }
  }
  frames.push(row);
}
if (!frames.every((row) => row.length === 24) || sound.keys.serial < 48) throw Error('Silent rhythm section');
process.stdout.write(JSON.stringify({ frames, notes: sound.keys.serial }));
