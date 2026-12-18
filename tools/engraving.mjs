// The same interval of the master, played into six materials. Exercise
// the real string and both passes of the groove without a seek or a
// local playlist. No track data is needed from the viewing machine.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { models } from '../tests/load.mjs';
import { sceneCues } from '../src/transport/cue.js';
import { rail, readScene } from '../src/transport/art.js';
import { engraving, material } from '../src/transport/groove.js';
import { tension } from '../src/transport/inertia.js';
import { generator } from '../src/transport/nibs.js';
import { pickups } from '../src/transport/materials.js';

globalThis.Path2D = Path2D;
const scores = JSON.parse(readFileSync('build/gravity.json'));
const worlds = ['eclipse', 'medusa', 'vitrail', 'bloom', 'railway', 'hearth'];
const width = 1152,
  height = 68;
const stage = createCanvas(width, worlds.length * height);
const c = stage.getContext('2d');
c.fillStyle = '#0b0e22';
c.fillRect(0, 0, stage.width, stage.height);
const dt = 1 / 30,
  end = 52;
const bars = [];
let latest;
const listen = sceneCues(
  (sample) => {
    latest = sample;
  },
  models.nets,
  587
);
const performance = [];
for (let j = 0; j <= end / dt; j++) {
  const t = j * dt;
  const [bass, mid, high, beat, level, edge, ...detail] = scores[Math.floor((t * 24000) / 512)];
  listen(t, 'eclipse', null, { bass, mid, high, beat, level, edge, detail }, 16 / 9);
  performance.push({ ...latest, time: t, signal: Float32Array.from(latest.memory, (v) => v / 127) });
}
const css = (rgb) => '#' + rgb.toString(16).padStart(6, '0');
for (const [index, name] of worlds.entries()) {
  const frame = readScene({ ...latest, from: name, to: name, phase: 1 });
  const pen = material(frame.a);
  const start = generator(pen).net.evaluations;
  const string = tension(),
    groove = engraving();
  let wire, cuts;
  for (const now of performance) {
    wire = string(now.time, dt, frame, now.signal, false, true);
    cuts = groove(1, now.signal, wire, now.time / 60, true, dt, frame);
  }
  const marks = cuts.filter(Boolean);
  assert.ok(generator(pen).net.evaluations > start && marks.length > 135);
  const collect = (k) => marks.map((cut) => Array.from(cut[k]));
  const bar = { pen, ink: collect('ink'), response: collect('response') };
  for (const other of bars) {
    assert.deepEqual(bar.ink, other.ink);
    const diff = bar.response.flatMap((row, i) => row.map((v, k) => Math.abs(v - other.response[i][k])));
    const delta = diff.reduce((a, b) => a + b, 0) / diff.length;
    console.log(pen, other.pen, marks.length, 'notes, mean response difference', delta.toFixed(5));
    assert.ok(delta > 0.12);
  }
  bars.push(bar);
  const { tone, flare } = frame.a;
  const notes = Float32Array.from(latest.notes, (x) => x / 128);
  rail(
    c,
    frame,
    notes,
    30,
    1122,
    (index + 0.5) * height,
    end,
    end / 60,
    frame.level,
    css(tone),
    css(flare),
    1,
    wire,
    cuts
  );
}
assert.deepEqual(new Set(bars.map((b) => b.pen)), new Set(Object.keys(pickups)));
if (process.argv.includes('--preview'))
  writeFileSync('previews/gravity-string.png', stage.toBuffer('image/png'));
else writeFileSync('build/gravity-string.png', stage.toBuffer('image/png'));
