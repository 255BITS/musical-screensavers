// These observations use the player's actual network, interpolation and projection.
// Python independently predicts both the strand centre and a rotating grain.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { passage } from '../src/transport/flight.js';
import { quills } from '../src/transport/quills.js';

const { folder, name, sha256, cues } = JSON.parse(readFileSync(0, 'utf8'));
const meta = JSON.parse(readFileSync(join(folder, name + '.json'), 'utf8'));
const rows = readFileSync(join(folder, name + '.pgn'));
assert.equal(meta.sha256, sha256);
assert.equal(createHash('sha256').update(rows).digest('hex'), sha256);
assert.equal(meta.name, name);
assert.equal(meta.count, 384);
const voice = 'trial-' + sha256;
quills[voice] = [meta.condition_scale, new Uint8Array(rows)];
const result = [];
const source = { x: 0, y: 0 };
const stage = { width: 1, height: 1 };
for (const { geometry, seed, hand, sign } of cues) {
  const [hy, release, light, ...music] = geometry;
  const memory = new Float32Array(16);
  [memory[4], memory[5], memory[6], memory[3], memory[15]] = music;
  const cx = sign * Math.sqrt(1 - hy * hy);
  const spot = { source, height: 1, cx, cy: hy, sourcePower: 0.5 + 0.5 * light, hand, seed };
  const trace = passage(spot, stage, memory, release > 0, voice);
  const [hx, dy, normal, span] = trace.axes;
  for (let lane = 0; lane < 5; lane++) {
    // Include half steps to catch an error in interpolating q before the projection.
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      for (const [clock, scatter, grain] of [
        [0, 0, 0],
        [0, 1, 0],
        [0.47, 0.37, 0.13],
      ]) {
        const { x, y } = trace(u, lane, source, cx, hy, clock, scatter, grain);
        // Bring the actual projected position back to units of one local span.
        const a = (x - u * cx) / span,
          b = (y - u * hy) / span;
        result.push(a * hx + b * dy, normal * (b * hx - a * dy));
      }
    }
  }
}
process.stdout.write(Buffer.from(new Float64Array(result).buffer));
