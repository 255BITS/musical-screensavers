// Replay all 384 primary style rows using the player's own blending,
// neural inference and repeat guard. Keep the same secondary row when
// swapping the music or excluding recently played movements.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { choosePath, instruments, routeScores } from '../src/transitions/direction.js';
import { ParticleGAN } from '../src/transport/network.js';

const { cues, recent, partners, paths, digest } = JSON.parse(readFileSync(0, 'utf8'));
assert.deepEqual(paths, instruments);
const bytes = readFileSync(join(process.argv[2], 'segue.pgn'));
assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
const router = new ParticleGAN(bytes);
assert.equal(router.count, 384);
assert.equal(router.outputs, instruments.length);
assert.equal(recent.length, cues.length);
assert.equal(partners.length, router.count);
assert.equal(new Set(partners).size, router.count);
const output = Buffer.alloc(cues.length * router.count * 4);
let at = 0;
for (let i = 0; i < cues.length; i++) {
  assert.equal(cues[i].length, 2);
  assert.equal(recent[i].length, 3);
  for (const cue of cues[i]) {
    for (let j = 0; j < router.count; j++) {
      const scores = routeScores(router, j, partners[j], cue);
      output[at++] = choosePath(scores, []);
      output[at++] = choosePath(scores, recent[i]);
    }
  }
}
assert.equal(at, output.length);
process.stdout.write(output);
