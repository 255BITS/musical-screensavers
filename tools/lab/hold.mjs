// Isolate moving type during a crossing. The two passes keep the same
// seed, four-second lead-in, transition geometry, light fields and title.
// In the second pass only the lettering goes quiet at the first frame.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { Crossings, instruments } from '../../src/transitions/direction.js';
import { Exposure } from '../../src/transport/exposure.js';
import { drawLine } from '../../src/transport/lightwriting.js';
import { installAlphabet } from '../../src/transport/press.js';
import { grains } from '../../src/transport/pressure.js';
import { models } from '../../tests/load.mjs';
import { lightwritingClips as schedule } from '../cut.mjs';
import { cues, sequence, stage } from './lettering.js';

globalThis.document = { createElement: () => createCanvas(1, 1) };
installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const { nets } = models;
const score = JSON.parse(readFileSync('build/lightwriting.json', 'utf8'));
const blank = Array(18).fill(0);
const paper = createCanvas(960, 540).getContext('2d');
paper.scale(stage.density, stage.density);
const pixels = 1920 / stage.width;
const title = 'Cœur de mer';

function crossing(from, to, levels) {
  const change = new Crossings(nets, to.seed);
  const path = [];
  for (let i = 0; i < levels.length; i++) {
    const [bass, mid, high, beat, level, edge] = levels[i];
    // Keep the endpoint on the last instant before the director
    // retires the outgoing scene, just as the lab does when seeking.
    const time = Math.min((i + 1) / 30, levels.length / 30 - 1e-6);
    change.listen(time, { bass, mid, high, beat, level, edge });
    if (i < 120) continue;
    if (i === 120) change.begin(from.name, to.name, 3, { kind: to.transition });
    const pass = change.sample();
    path.push({ ...pass, controls: pass.controls.slice(), sound: pass.sound.slice() });
  }
  return path;
}

// Read deposit coordinates before blur. The player submits every grain
// in line order during a hold. A reflection reuses these same deposits.
class Probe extends Exposure {
  begin(...args) {
    super.begin(...args);
    this.n = 0;
    this.centres = [];
    this.x = this.y = this.l = 0;
  }
  grain(x, y, r, p, tx, ty, red, green, blue) {
    super.grain(x, y, r, p, tx, ty, red, green, blue);
    this.x += x;
    this.y += y;
    this.l += 0.21 * red + 0.72 * green + 0.07 * blue;
    if (++this.n === this.lastGrain[this.centres.length]) this.centres.push([this.x, this.y]);
  }
  measure(line) {
    let n = 0;
    this.lastGrain = line.spans.map(({ mark }) => (n += grains(line.em, mark)));
  }
  read() {
    assert.equal(this.n, this.lastGrain.at(-1));
    assert.equal(this.centres.length, this.lastGrain.length);
    const positions = this.centres.map(([x, y], i) => {
      const [u, v] = this.centres[i - 1] ?? [0, 0];
      const count = this.lastGrain[i] - (this.lastGrain[i - 1] ?? 0);
      return [(pixels * (x - u)) / count, (pixels * (y - v)) / count];
    });
    return {
      letters: positions,
      centre: [(pixels * this.x) / this.n, (pixels * this.y) / this.n],
      luma: this.l / this.n,
    };
  }
}
const gap = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
const metrics = () => ({ lines: [], letters: [] });
function replay(seed, levels, path, a, b, measurements) {
  const recording = cues(nets, seed, { levels }, path, a, b);
  const takes = sequence(paper, title, recording);
  const probe = new Probe(createCanvas(1, 1));
  probe.measure(takes[0].line);
  const samples = [];
  assert.equal(takes.length, 91);
  for (const [i, take] of takes.entries()) {
    const { frame, sound } = recording[i + 120];
    assert.equal(take.spot.cx, takes[0].spot.cx);
    assert.equal(take.spot.cy, takes[0].spot.cy);
    paper.clearRect(0, 0, stage.width, stage.height);
    drawLine(paper, take, stage, frame, sound, probe);
    const entry = probe.read();
    const last = samples.at(-1);
    if (last) {
      measurements.lines.push(gap(entry.centre, last.centre));
      entry.letters.forEach((value, k) => measurements.letters.push(gap(value, last.letters[k])));
    }
    samples.push(entry);
  }
  return samples;
}

function report(values) {
  assert.ok(values.length && values.every(Number.isFinite));
  const ranked = values.toSorted((a, b) => a - b);
  return [0.5, 0.95, 0.99, 1].map((p) => +ranked[Math.ceil(p * ranked.length) - 1].toFixed(4));
}
const music = metrics(),
  quiet = metrics(),
  light = [];
const used = new Set();
for (let k = 1; k < schedule.length; k++) {
  const from = schedule[k - 1],
    to = schedule[k];
  const [a, b] = await Promise.all([from, to].map(({ name }) => loadImage('build/lab/' + name + '.webp')));
  const start = to.in - 1;
  const levels = Array.from(
    { length: 211 },
    (_, i) => score[Math.floor(((start - 4 + i / 30) * 24000) / 512)] ?? blank
  );
  const path = crossing(from, to, levels);
  assert.equal(path[0].kind, to.transition);
  used.add(to.transition);
  const live = replay(to.seed, levels, path, a, b, music);
  const muted = replay(
    to.seed,
    levels.map((s, i) => (i < 120 ? s : blank)),
    path,
    a,
    b,
    quiet
  );
  const difference = live.map((p, i) => Math.abs(p.luma - muted[i].luma));
  assert.ok(report(difference)[0] > 0.1, 'No response in ' + to.transition);
  light.push(...difference);
  console.log(
    to.transition,
    'line movement',
    report(music.lines.slice(-90)),
    'light change',
    report(difference)
  );
}
assert.deepEqual(used, new Set(instruments));
console.log('1080p at 30 Hz · median, 95th, 99th and maximum');
for (const [label, set] of [
  ['Music', music],
  ['Muted', quiet],
]) {
  console.log(
    label,
    'line',
    set.lines.length,
    report(set.lines),
    'letters',
    set.letters.length,
    report(set.letters)
  );
}
console.log('Change in mean particle luma', report(light));
// Catch a sudden relocation while leaving room for a travelling accent.
// Check individual letters too. Opposing movements can cancel in a line.
const em = 48 * pixels;
for (const run of [music, quiet]) {
  assert.ok(run.lines.every((d) => d < em / 20));
  assert.ok(run.letters.every((d) => d < em / 8));
}
