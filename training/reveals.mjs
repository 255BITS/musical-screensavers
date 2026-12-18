// Run the very same spatial shader against black and white. The measured
// proportion of incoming pixels at each point trains a separate clock GAN.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { launch } from '../tools/browser.mjs';
import { models } from '../tests/load.mjs';
import { random } from '../src/random.js';
import {
  Crossings,
  instruments,
  paceCondition,
  samplePath,
  mapClock,
  ease,
} from '../src/transitions/direction.js';
import { data, paperMasks, setupMasks } from './masks.mjs';
import cards from '../src/transitions/scenes.json' with { type: 'json' };

const compare = process.argv.includes('--compare');
const player = compare && !process.argv.includes('--linear');
const scenes = Object.keys(cards);
const ratios = [16 / 9, 16 / 9, 16 / 9, 4 / 3, 21 / 9, 1, 9 / 16];
// Archive only measured numbers. Shader precision can vary across GPUs,
// so keep the exact input matrix for reproducing the selected checkpoint.
const parts = ['train', 'valid', 'holdout', 'reef'];
const groups = process.env.QUICK ? [4, 2, 2, 2] : [672, 112, 112, 112];
const path = 'training/coverage.bin.gz';
const fresh = process.argv.includes('--afterimages');
if (fresh) {
  // Replay an independent score, seed and set of pictures. Never mix
  // these rows into the training archive or use them for selection.
  assert.ok(compare && !process.argv.includes('--record') && !process.argv.includes('--restore'));
  parts.push('afterimages');
  groups.push(process.env.QUICK ? 2 : 112);
}
const split = fresh ? 'afterimages' : process.env.SPLIT;
if (split) assert.ok(parts.includes(split) && !process.argv.includes('--record'));
function fingerprint() {
  const hash = createHash('sha256');
  for (const name of ['segue', ...instruments]) hash.update(readFileSync('models/' + name + '.pgn'));
  // Tie the measured clock corpus to the masks as well as the
  // checkpoints. Replacing a scene profile or changing the geometry
  // of an edge requires fresh measurements, even with the same paths.
  for (const file of ['subjects', 'scenes']) {
    hash.update(JSON.stringify(JSON.parse(readFileSync('src/transitions/' + file + '.json'))));
  }
  hash.update(data);
  hash.update(readFileSync('src/transitions/texture.js', 'utf8'));
  hash.update(readFileSync('src/transitions/paper.js', 'utf8').split('export class Paper')[0]);
  hash.update(readFileSync('src/transitions/direction.js', 'utf8'));
  return hash.digest();
}
if (process.argv.includes('--restore')) {
  assert.ok(!process.env.QUICK && !compare);
  const matrix = gunzipSync(readFileSync(path));
  assert.ok(matrix.subarray(0, 32).equals(fingerprint()), 'unexpected path, reveal mask or profile');
  let at = 32;
  for (const [i, part] of parts.entries()) {
    const count = groups[i] * instruments.length * 24 * 4;
    writeFileSync('build/reveal-' + part + '.bin', matrix.subarray(at, at + count));
    at += count;
  }
  assert.equal(at, matrix.length);
  process.exit(0);
}
// The image difference gives the clock more evidence at a bright subject
// than at a pair of almost black corners. The training example still puts
// some weight on the entire frame, including the space around that subject.
const directory = process.env.FRAMES_DIR || 'build/crossing';
const splits = JSON.parse(readFileSync(directory + '/pairs.json'));
function media(engine, id) {
  const source = JSON.parse(readFileSync(directory + '/' + engine + '-' + id + '.json'));
  return scenes.map((name) => source[name].data.map((row) => Buffer.from(row, 'base64')));
}
function differences(a, b) {
  const mass = Buffer.alloc(80 * 45);
  for (let i = 0; i < mass.length; i++) {
    const j = 3 * i;
    const d = Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]);
    mass[i] = Math.min(255, Math.max(0, (d - 18) * 0.86));
  }
  // If both views are almost dark or their differences are below the
  // noise floor, weight every part of the screen equally.
  if (!mass.some(Boolean)) mass.fill(1);
  return mass.toString('base64');
}

// This exact measurement runs on both Canvas and GPU masks. Record area,
// movement in either direction, and the two corresponding subject measures.
function census(masks, input) {
  const mass = Uint8Array.from(atob(input), (c) => c.charCodeAt(0));
  const total = mass.reduce((a, b) => a + b, 0);
  if (!total || mass.length !== masks[0].length) throw Error('Invalid subject map');
  const size = mass.length;
  const values = [],
    changes = [],
    weighted = [],
    travel = [];
  for (let t = 0; t < masks.length; t++) {
    let sum = 0,
      change = 0,
      interest = 0,
      dist = 0;
    const v = masks[t],
      prev = masks[t - 1] || v;
    for (let i = 0; i < size; i++) {
      const d = Math.abs(v[i] - prev[i]);
      sum += v[i];
      interest += mass[i] * v[i];
      change += d;
      dist += mass[i] * d;
    }
    values.push(sum / (255 * size));
    weighted.push(interest / (255 * total));
    if (t) {
      changes.push(change / (255 * size));
      travel.push(dist / (255 * total));
    }
  }
  return { values, changes, weighted, travel };
}

function increments(row) {
  return row.slice(1).map((v, j) => Math.max(0, v - row[j]));
}
function report(measured, part) {
  const mean = (rows, i) => rows.reduce((s, row) => s + row[i], 0) / rows.length;
  const table = measured.map(([old, now], i) => ({
    transition: instruments[i],
    cases: old.length,
    raw: mean(old, 0),
    retimed: mean(now, 0),
    peak: mean(old, 1),
    retimedPeak: mean(now, 1),
    subject: mean(old, 2),
    retimedSubject: mean(now, 2),
    peakSubject: mean(old, 3),
    retimedPeakSubject: mean(now, 3),
  }));
  console.log(part);
  console.table(
    table.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' ? v : +v.toFixed(4)]))
    )
  );
  writeFileSync(
    'build/pace-' + (player ? 'player-' : '') + part + '.json',
    JSON.stringify(table, null, 2) + '\n'
  );
  if (!process.env.QUICK)
    for (const row of table) {
      assert.ok(row.retimed < row.raw, row.transition + ' screen time');
      assert.ok(row.retimedPeak < row.peak, row.transition + ' peak change');
      assert.ok(row.retimedSubject < row.subject, row.transition + ' subject time');
      assert.ok(row.retimedPeakSubject < row.peakSubject, row.transition + ' peak subject change');
    }
}

const browser = await launch();
try {
  const page = await browser.newPage();
  await setupMasks(page, census);
  for (const [id, part] of parts.entries()) {
    if ((compare && id < 2) || (split && part !== split)) continue;
    const buf = readFileSync('build/sound-' + part + '.bin');
    const pairs = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
    const measured = instruments.map(() => [[], []]);
    const rng = random(17291 + id);
    const choices = splits[id >= 2 ? 'holdout' : part];
    const seeds = process.env.QUICK ? [19] : [[19, 232], [8831], [4106], [4106], [9307]][id];
    const sources = ['gl', 'canvas'].map((engine) => seeds.map((seed) => media(engine, seed)));
    const max = groups[id];
    const rows = [];
    for (let start = 0; start < max; start += 8) {
      const samples = [],
        inputs = [];
      for (let n = start; n < Math.min(max, start + 8); n++) {
        const paper = n % 3 === 1;
        const scenesAt = sources[Number(paper)][n % seeds.length];
        for (const kind of instruments) {
          const cue = new Crossings(models.nets, Math.floor(rng() * 4294967296));
          const frame = Math.floor((rng() * pairs.length) / 4) * 4;
          cue.phrase.sound.set(pairs.subarray(frame, frame + 4));
          const [a, b] = choices[Math.floor(rng() * choices.length)];
          const choose = (v) => v[Math.floor(rng() * v.length)];
          const weights = differences(choose(scenesAt[a]), choose(scenesAt[b]));
          const ratio = ratios[n % ratios.length];
          const shot = cue.begin(scenes[a], scenes[b], 1, { kind, aspect: ratio, paper, raw: !compare });
          const { choice, turn, hand, salt, motif } = shot;
          for (const clock of compare ? [false, true] : [false]) {
            const controls = Array.from({ length: 9 }, (_, i) => {
              const v = new Float32Array(8);
              // Measure either the clock alone or the complete player,
              // applying the same end easing on both sides of the test.
              const t = player ? ease(i / 8) : i / 8;
              samplePath(shot, clock ? mapClock(shot.knots, t) : t, v);
              return Array.from(v);
            });
            samples.push({
              choice,
              turn,
              hand,
              salt,
              motif: Array.from(motif),
              ratio,
              controls,
              weights,
              paper,
            });
            inputs.push(paceCondition(shot, ratio));
          }
        }
      }
      const gpu = await page.evaluate(
        (batch) => window.measure(batch),
        samples.filter((s) => !s.paper)
      );
      let j = 0;
      for (const [i, sample] of samples.entries()) {
        const { values, changes, weighted, travel } = sample.paper
          ? census(paperMasks(sample), sample.weights)
          : gpu[j++];
        for (const series of [values, weighted]) {
          assert.equal(series[0], 0, 'source endpoint');
          assert.equal(series[8], 1, 'destination endpoint');
        }
        const volume = increments(values),
          subject = increments(weighted);
        if (compare) {
          const error = (v) => v.reduce((a, b, k) => a + Math.abs(b - k / 8), 0) / 7;
          measured[sample.choice][i % 2].push([
            error(values),
            Math.max(...volume),
            error(weighted),
            Math.max(...subject),
          ]);
        } else {
          // Allocate time to the subject, to the whole surface, and to
          // a wave crest or ink edge which can temporarily reverse.
          const motion = volume.map(
            (v, k) => 0.17 * v + 0.1 * changes[k] + 0.43 * subject[k] + 0.3 * travel[k]
          );
          rows.push(...inputs[i], ...motion);
        }
      }
      if (!compare && start % 96 === 0) console.log(part, rows.length / 24, 'trajectories');
    }
    if (compare) report(measured, part);
    else
      writeFileSync(
        process.env.QUICK ? 'build/smoke-' + part + '.bin' : 'build/reveal-' + part + '.bin',
        new Float32Array(rows)
      );
  }
} finally {
  await browser.close();
}
if (process.argv.includes('--record')) {
  assert.ok(!process.env.QUICK && !compare);
  writeFileSync(
    path,
    gzipSync(
      Buffer.concat([fingerprint(), ...parts.map((p) => readFileSync('build/reveal-' + p + '.bin'))]),
      { level: 9 }
    )
  );
}
