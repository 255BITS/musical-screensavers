// Record what the frozen motion generators propose for pairs of real
// ParticleGAN marks, before the neighbour network has a chance to act.
// Only the conditioning vectors are recorded. No rendered titles or audio.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { cloud, scoreLines } from '../src/transport/phrase.js';
import { movement, move, project, loadCue } from '../src/transport/inertia.js';
import { contactCue, neighbours, words, exchange } from '../src/transport/links.js';
import { hasGenerator } from '../src/transport/nibs.js';
import { gestures } from '../src/transport/materials.js';
import { random } from '../src/random.js';

installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const worlds = [
  ['mirage', false],
  ['koi', true],
  ['eclipse', false],
  ['pulsar', true],
  ['keys', false],
  ['hearth', false],
];
// Generate contacts first to train Ligature. Freeze those weights before
// recording the whole-word observations for Binding.
const pairsOnly = process.argv.includes('--pairs');
const loads = process.argv.includes('--loads');
if (loads)
  assert.ok(!pairsOnly && hasGenerator('binding'), 'Install the Binding weights before recording loads');
for (const [name, out] of worlds)
  assert.ok(hasGenerator(gestures[name][+out]), 'Install the ' + gestures[name][+out] + ' weights first');
if (!pairsOnly) assert.ok(hasGenerator('ligature'), 'Install the Ligature weights or pass --pairs');
const groups = [
  [
    'train',
    1904,
    [
      'Winter Light',
      'Upbeat',
      'Brass & Air',
      '1945',
      'Deep Sky',
      'Firefly',
      'Starling',
      'Rumba',
      'Radiant',
      'Silver',
      'Thrum',
      'Little Giant',
    ],
  ],
  ['valid', 220, ['Orchid', 'Café Bleu', 'Skylark']],
  ['holdout', 220, ['Moonrise', 'Halcyon', 'Violet Tide']],
  ['reef', 220, ['Octopus', 'Thalassa', 'Whalesong']],
  ['afterimages', 220, ['Distant Sun', 'Toccata', 'Aria']],
  ['lightwriting', 220, ['First Light', 'November', 'Velvet Rain']],
];

for (const [index, [part, n, titles]] of groups.entries()) {
  const rand = random(73191 + index * 163);
  const file = readFileSync('build/memory-' + part + '.bin');
  const rows = new Float32Array(file.buffer, file.byteOffset, file.byteLength / 4);
  assert.ok(rows.length > 0 && rows.length % 32 === 0);
  const lines = titles.map((title) => {
    prepareType(title, true, Infinity);
    const [line] = scoreLines(title, 720, false);
    cloud(line);
    return line;
  });
  if (loads) {
    performanceLoads(rows, lines, part, n === 1904 ? 492 : 98, rand);
    continue;
  }
  const table = [],
    bound = [];
  const sample = new Float32Array(16);
  for (let j = 0; j < n; j++) {
    const line = lines[Math.floor(rand() * lines.length)];
    const [name, out] = worlds[Math.floor(rand() * worlds.length)];
    const height = 720,
      width = 1280,
      x = 0.27 + 0.46 * rand(),
      y = 0.18 + 0.48 * rand();
    const spot = {
      x,
      y,
      span: line.width / width,
      hand: rand() > 0.5 ? 1 : -1,
      stage: { width, height },
      ratio: line.em / height,
      height: line.em,
      width: line.width,
      cx: x * width,
      cy: y * height,
      seed: Math.floor(2 ** 28 * rand()),
      line,
      scale: 1,
      aspect: width / height,
    };
    const frame = { shore: 0.56 + 0.12 * rand() };
    const time = 0.21 + 0.57 * rand();
    const take = { figure: j % 3, enter: time, exit: time };
    const offset = 32 * Math.floor((rand() * rows.length) / 32);
    const sound = { memory: rows.subarray(offset + 16, offset + 32), dt: 1 / 30 };
    const motion = movement(spot, frame, sound, take, out, name);
    function sampleAll() {
      move(spot, motion, sound, frame, take);
      const batch = [];
      for (let i = 0; i < motion.mass.length - 1; i++)
        batch.push(contactCue(motion, i, line.em, sample).slice());
      const word = [];
      if (pairsOnly) return { batch, word };
      neighbours(motion, line.em);
      words(motion, line.em, (x) => word.push(x.slice()));
      return { batch, word };
    }
    const before = sampleAll();
    take.enter = take.exit = time + 0.014 + 0.016 * rand();
    sound.memory = rows.subarray(offset, offset + 16);
    const now = sampleAll();
    for (let i = 0; i < before.batch.length; i++) table.push(...now.batch[i], ...before.batch[i]);
    for (let i = 0; i < before.word.length; i++) bound.push(...now.word[i], ...before.word[i]);
  }
  assert.ok(table.every(Number.isFinite) && bound.every(Number.isFinite));
  if (!pairsOnly) {
    console.log(part, bound.length / 32, 'places in words');
    writeFileSync('build/binding-' + part + '.bin', new Float32Array(bound));
  }
  console.log(part, table.length / 32, 'pairs');
  writeFileSync('build/contacts-' + part + '.bin', new Float32Array(table));
}

// On the last pass run entire words forward at 30 Hz. Each observation
// depends on the frozen body, Ligature and Binding. Keep consecutive
// samples of the same word and score. Never straddle score boundaries.
function performanceLoads(music, lines, part, count, rand) {
  const book = [];
  for (let j = 0; j < count; j++) {
    const line = lines[Math.floor(rand() * lines.length)];
    const [name, out] = worlds[j % worlds.length];
    const tall = rand() < 0.36;
    const width = tall ? 390 : 1280,
      height = tall ? 844 : 720;
    const scale = Math.min(1, (0.78 * width) / line.width),
      em = scale * line.em;
    const x = 0.25 + 0.5 * rand(),
      y = 0.14 + 0.52 * rand();
    const spot = {
      x,
      y,
      span: (scale * line.width) / width,
      hand: rand() > 0.5 ? 1 : -1,
      stage: { width, height },
      ratio: em / height,
      height: em,
      width: scale * line.width,
      cx: x * width,
      cy: y * height,
      seed: Math.floor(2 ** 28 * rand()),
      line,
      scale,
      aspect: width / height,
    };
    const frame = { shore: 0.56 + 0.12 * rand() };
    const take = { figure: j % 3, enter: 0, exit: 0 };
    const frames = 36 + Math.floor(32 * rand());
    // Each row contains [now, previous]. Verify adjacency, also for
    // held out snippets that come from different source recordings.
    let base = 0;
    for (let tries = 0; tries < 100; tries++) {
      base = 32 * Math.floor(rand() * (music.length / 32 - frames));
      let ok = true;
      for (let i = 1; i < frames && ok; i++)
        for (let k = 0; k < 16; k++) {
          const pos = base + 32 * i + k;
          if (music[pos + 16] !== music[pos - 32]) {
            ok = false;
            break;
          }
        }
      if (ok) break;
      assert.ok(tries < 99, 'No continuous music fragment');
    }
    const sound = { memory: music.subarray(base, base + 16), dt: 1 / 30 };
    const motion = movement(spot, frame, sound, take, out, name);
    let prev;
    for (let i = 0; i < frames; i++) {
      sound.memory = music.subarray(base + 32 * i, base + 32 * i + 16);
      take.enter = take.exit = i / frames;
      move(spot, motion, sound, frame, take);
      exchange(motion, em);
      project(motion, spot);
      const sample = loadCue(motion, em, sound.dt).cue;
      if (prev && sample[1] > -0.94) book.push(...sample, ...prev);
      prev = sample.slice();
    }
  }
  assert.ok(book.length > 0 && book.every(Number.isFinite));
  console.log(part, book.length / 32, 'loads');
  writeFileSync('build/loads-' + part + '.bin', new Float32Array(book));
}
