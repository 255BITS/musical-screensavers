// Measure how each of the twelve actual scene changes travels through a
// position on screen. A training row keeps two observations of that spot.
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { Features } from '../src/radio/features.js';
import { Memory } from '../src/radio/memory.js';
import { random } from '../src/random.js';
import { Crossings, instruments } from '../src/transitions/direction.js';
import { scanLines } from '../src/transport/cue.js';
import { edgeInputs } from '../src/transport/light.js';
import { models } from '../tests/load.mjs';
import scenes from '../src/transitions/scenes.json' with { type: 'json' };

const names = Object.keys(scenes);
const records = [];
const sizes = Buffer.alloc(5 * 4);
const music = [
  ['night-drive', 'waltz'],
  ['crossings'],
  ['night-drive', 'waltz'],
  ['electric-reef'],
  ['afterimages'],
];
const ratios = [16 / 9, 4 / 3, 21 / 9, 1, 9 / 16, 32 / 9];
const pairs = names.flatMap((a) => names.filter((b) => a !== b).map((b) => [a, b]));
const pick = random(92641);
for (let n = pairs.length; n > 1; n--) {
  const j = Math.floor(n * pick());
  [pairs[n - 1], pairs[j]] = [pairs[j], pairs[n - 1]];
}
function recording(name, part) {
  const frames = JSON.parse(readFileSync('build/' + name + '.json'));
  const levels =
    part === 0
      ? frames.slice(0, Math.floor(0.75 * frames.length))
      : part === 2
        ? frames.slice(Math.floor(0.875 * frames.length))
        : frames;
  return (t) => {
    const i = Math.floor((t * 24000) / 512) % levels.length;
    const [bass, mid, high, beat, level, edge, ...detail] = levels[i];
    return { bass, mid, high, beat, level, edge, detail };
  };
}
for (const [part, runs] of [18, 4, 4, 4, 4].entries()) {
  const rng = random(84291 + part);
  const start = records.length;
  const draws = music[part].map((name) => recording(name, part));
  for (let i = 0; i < runs; i++) {
    for (const kind of instruments) {
      const [from, to] = pairs.pop();
      const aspect = ratios[i % ratios.length];
      const score = draws[i % draws.length];
      const offset = 1 + rng() * 45;
      const director = new Crossings(models.nets, Math.floor(2 ** 31 * rng()));
      const scan = scanLines();
      const duration = 2.52 + 1.18 * rng();
      const features = new Features(),
        memory = new Memory();
      function listen(k) {
        const m = score(offset + k / 30);
        director.listen(k / 30, m);
        const now = memory.read(1 / 30, features.read(1 / 30, m));
        return [4, 5, 6, 3, 15].map((i) => now[i]);
      }
      for (let k = 0; k < 50; k++) listen(k);
      director.begin(from, to, duration, { kind, aspect });
      let previous;
      for (let k = 50; k < 50 + 30 * duration; k++) {
        const audio = listen(k);
        const pass = director.sample();
        if (!pass) break;
        const veil = scan(pass, aspect);
        const phase = pass.controls[0];
        if (previous && k % 2 === 0) {
          // Keep the moving edge well represented alongside still regions.
          for (let j = 0; j < 6; j++) {
            const x = 0.04 + 0.92 * rng(),
              y = 0.075 + 0.696 * rng();
            const now = edgeInputs(veil, x, y, phase);
            if (j < 5 && Math.abs(now[0]) > 0.984 && Math.hypot(now[5], now[6]) < 0.08) continue;
            const before = edgeInputs(previous.veil, x, y, previous.phase);
            records.push(
              Buffer.from(
                Int8Array.from([...now, ...audio, ...before, ...previous.audio], (v) =>
                  Math.round(Math.min(1, Math.max(-1, v)) * 127)
                )
              )
            );
            break;
          }
        }
        previous = { veil, phase, audio };
      }
    }
  }
  const n = records.length - start;
  console.log(music[part], n, 'pairs');
  assert.ok(n > 1500);
  sizes.writeUInt32LE(n, part * 4);
}
writeFileSync('training/ink-edge.bin.gz', gzipSync(Buffer.concat([sizes, ...records]), { level: 9 }));
