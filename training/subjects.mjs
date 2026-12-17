// Downsampled frames measure which parts of each piece draw the eye.
// Store only five spatial moments per view in the offline viewer.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import cards from '../src/transitions/scenes.json' with { type: 'json' };

const directory = process.env.FRAMES_DIR || 'build/crossing';
const entries = Object.keys(cards);
function moments(rgb) {
  assert.equal(rgb.length, 80 * 45 * 3);
  const result = [0, 0, 0, 0, 0];
  let total = 0;
  for (let p = 0; p < 80 * 45; p++) {
    const x = ((p % 80) + 0.5) / 40 - 1,
      y = (Math.floor(p / 80) + 0.5) / 22.5 - 1;
    const at = p * 3;
    const bright = Math.max(rgb[at], rgb[at + 1], rgb[at + 2]);
    const border = Math.max(0, bright - 40);
    const weight = 3 + border * (0.66 + 0.004 * border);
    total += weight;
    result[0] += x * weight;
    result[1] += y * weight;
    result[2] += x * x * weight;
    result[3] += y * y * weight;
    result[4] += x * y * weight;
  }
  return result.map((v) => v / total);
}
const signatures = {};
for (const engine of ['gl', 'canvas']) {
  const sources = [19, 232].map((id) =>
    JSON.parse(readFileSync(directory + '/' + engine + '-' + id + '.json'))
  );
  for (const name of entries) {
    const rows = sources.flatMap((s) =>
      s[name].data.map((encoded) => moments(Buffer.from(encoded, 'base64')))
    );
    const mean = rows[0].map((_, i) =>
      Math.round((1000 * rows.reduce((sum, r) => sum + r[i], 0)) / rows.length)
    );
    (signatures[name] ??= []).push(...mean);
  }
}
writeFileSync(
  'src/transitions/subjects.json',
  '{\n' +
    Object.entries(signatures)
      .map(([k, row]) => '  "' + k + '": ' + JSON.stringify(row))
      .join(',\n') +
    '\n}\n'
);
