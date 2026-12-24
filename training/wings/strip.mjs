// Beats for strip.py: node training/wings/strip.mjs recorded.json > beats.json
// The recorded beat is read by the same code as the painted one.
import { readFileSync } from 'node:fs';
import { Beat, Wingbeats } from '../../src/radio/wingbeat.js';

const wings = new Wingbeats(
    new Uint8Array(readFileSync('models/gait/wings.pgn')),
    JSON.parse(readFileSync('models/gait/wings.json')),
  ),
  recorded = JSON.parse(readFileSync(process.argv[2]));

const read = (beat) => Array.from({ length: 32 }, (_, k) => Array.from(beat.read(k / 32)).slice(0, 10));
console.log(
  JSON.stringify(
    recorded.map(({ kind, block }) => ({
      recorded: read(new Beat(kind, Float32Array.from(block.flat()))),
      painted: read(wings.beat(kind, { seed: 3 })),
    })),
  ),
);
