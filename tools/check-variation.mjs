// Measure variation at two points in the actual player. At the bounded
// outputs, sweep all 384 rows. At the projected letter centres, change
// only the learned rows or the music and measure the resulting motion.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { models } from '../tests/load.mjs';
import { random } from '../src/random.js';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { readScene } from '../src/transport/art.js';
import { scoreLines, cloud } from '../src/transport/phrase.js';
import { setting, stageSize } from '../src/transport/setting.js';
import { meter } from '../src/transport/light.js';
import { pigments } from '../src/transport/lightwriting.js';
import { movement, move, tension } from '../src/transport/inertia.js';
import { resolveInk } from '../src/transport/release.js';
import { graze } from '../src/transport/links.js';
import { reaction } from '../src/transport/wake.js';
import { engraving } from '../src/transport/groove.js';
import { gestures, movements } from '../src/transport/materials.js';
import { sceneCues, shore } from '../src/transport/cue.js';
import { generator, phrasing } from '../src/transport/nibs.js';

// Take a uniform reservoir of calls for each exported model, including
// the less common scene-specific exits. No use of the training code.
let record = false;
const taps = movements.map((name, index) => {
  const pen = generator(name),
    run = pen.run;
  const cues = [],
    rng = random(5971 + index);
  let seen = 0;
  pen.run = function (x, row, dst, offset) {
    if (record) {
      const i = seen < 24 ? seen : Math.floor(rng() * (seen + 1));
      seen++;
      if (i < 24) cues[i] = x.slice();
    }
    return run(x, row, dst, offset);
  };
  return { name, cues, run, pen };
});

// Make the same 30 Hz meter tape available to every experiment. Gravity
// was composed after the models were frozen. Retain the paired player's
// rounding and its repeated readings between attacks.
const dt = 1 / 30;
const music = JSON.parse(readFileSync('build/gravity.json'));
let packet;
const listen = sceneCues(
  (f) => {
    packet = f;
  },
  models.nets,
  587
);
const words = phrasing();
const sound = Array.from({ length: 1800 }, (_, i) => {
  const clock = i / 30;
  const [bass, mid, high, beat, level, edge, ...detail] = music[Math.floor((clock * 24000) / 512)];
  listen(clock, 'eclipse', null, { bass, mid, high, beat, level, edge, detail }, 16 / 9);
  const { memory, voice } = words(packet, dt, false);
  return {
    clock,
    dt,
    memory: memory.slice(),
    voice: voice.slice(),
    flash: packet.strike,
    bass: packet.bass,
    script: Float32Array.from(packet.script, (x) => x / 128),
  };
});
installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const stage = stageSize(1280, 720, false);
const title = 'Wild Iris';
prepareType(title, true, Infinity);
const [line] = scoreLines(title, stage.length, false);
cloud(line);
const c = createCanvas(128, 72).getContext('2d');
const surface = createCanvas(128, 72).getContext('2d');
const frames = 45;
const average = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const p95 = (a) => a.toSorted((x, y) => x - y)[Math.floor(0.95 * a.length)];
const total = { prior: [], music: [], fixed: [], redraw: [] };
function play(scene, frame, out, first, figure) {
  const take = { line, figure, start: first * dt, enter: 0, exit: 0 };
  const spot = { ...setting(frame, stage, take, sound[first].script), stage, line };
  const string = tension(),
    cut = engraving();
  // New prior with the same music. Same prior with the tape advanced
  // 5.7 seconds. Finally keep the original timing but redraw the row
  // every frame, the jitter control. The original draws once per gesture.
  const make = (i, step = 0) =>
    movement({ ...spot, seed: spot.seed + step }, frame, sound[first + i], take, out, scene);
  record = true;
  const original = make(0);
  record = false;
  const actors = [original, make(0, 137), make(171), make(0)];
  const stats = { prior: [], music: [], fixed: [], redraw: [] };
  const history = [];
  const rng = random(first + 37);
  for (let i = 0; i < frames; i++) {
    take.enter = out ? 1 : i / frames;
    take.exit = out ? i / frames : 0;
    take.pluck = null;
    actors[3].row = Math.floor(384 * rng());
    for (const [j, m] of actors.entries()) {
      record = j === 0;
      const a = sound[first + i + (j === 2 ? 171 : 0)];
      move(spot, m, a, frame, take);
      resolveInk(m, spot);
      if (record) {
        graze(m, frame.light, stage, dt);
        const paint = pigments(spot, frame, a);
        reaction(surface, spot, m, paint, a, take, 1);
        const wire = string(a.clock, dt, frame, a.memory, false, true, take.pluck);
        cut(1, a.memory, wire, a.clock / 61, true, dt, frame);
      }
    }
    // Compare at identical wall-clock instants. Choose only by reference
    // phase. Stay clear of both endpoints where all hands must agree.
    for (let k = 0; k < original.pose.length; k += 16) {
      const phase = original.pose[k + 2];
      if (phase < 0.18 || phase > 0.72) continue;
      const delta = (a, b) => Math.hypot(a[k + 8] - b[k + 8], a[k + 9] - b[k + 9]) / spot.height;
      stats.prior.push(delta(original.pose, actors[1].pose));
      stats.music.push(delta(original.pose, actors[2].pose));
      if (history.length === 2)
        for (const [j, key] of ['fixed', 'redraw'].entries()) {
          const acceleration = (pos) => actors[j * 3].pose[pos] - 2 * history[1][j][pos] + history[0][j][pos];
          stats[key].push(Math.hypot(acceleration(k + 8), acceleration(k + 9)) / spot.height);
        }
    }
    history.push([original.pose.slice(), actors[3].pose.slice()]);
    if (history.length > 2) history.shift();
  }
  for (const k of Object.keys(total)) total[k].push(...stats[k]);
  return [average(stats.prior), average(stats.music), p95(stats.fixed), p95(stats.redraw)];
}
console.log('scene direction mean_prior_em mean_music_em fixed_p95_em redraw_p95_em');
for (const [i, scene] of Object.keys(gestures).entries()) {
  c.drawImage(await loadImage('build/lab/' + scene + '.webp'), 0, 0, 128, 72);
  const light = meter(c.getImageData(0, 0, 128, 72).data);
  const frame = readScene({
    type: 'midwinter-scene',
    from: scene,
    to: scene,
    phase: 1,
    shore: shore(scene),
    light,
  });
  for (const out of [false, true]) {
    const row = play(scene, frame, out, 60 + (((2 * i + Number(out)) * 137) % 1500), i % 3);
    assert.ok(row.every(Number.isFinite) && row[0] > 0.01 && row[1] > 0.01 && row[2] < row[3], scene);
    console.log(scene, out ? 'out' : 'in', ...row.map((v) => v.toFixed(5)));
  }
}
console.log(
  'combined',
  total.prior.length,
  ...[average(total.prior), average(total.music), p95(total.fixed), p95(total.redraw)].map((v) =>
    v.toFixed(5)
  )
);
assert.ok(p95(total.fixed) < p95(total.redraw));

// Sweep all exported rows through one fixed cue at a time. Quantising the
// already bounded outputs catches variation confined to the very last bits.
// This probe measures controls, not how many visible images they produce.
console.log('model min_unique min_unique_8bit min_unique_4bit min_rms_spread');
for (const { name, cues, run, pen } of taps) {
  assert.equal(cues.length, 24, name);
  const n = pen.net.count;
  assert.equal(n, 384, name);
  const minima = [n, n, n, Infinity];
  for (const cue of cues) {
    const bins = [new Set(), new Set(), new Set()];
    const mean = new Float64Array(8),
      out = new Float32Array(8);
    let square = 0;
    for (let i = 0; i < n; i++) {
      run(cue, i, out);
      bins[0].add(out.join(','));
      for (const [k, levels] of [255, 15].entries())
        bins[k + 1].add(String.fromCharCode(...out.map((v) => Math.round(((1 + v) * levels) / 2))));
      for (let k = 0; k < 8; k++) {
        mean[k] += out[k] / n;
        square += out[k] ** 2 / n;
      }
    }
    for (const [k, set] of bins.entries()) minima[k] = Math.min(minima[k], set.size);
    minima[3] = Math.min(minima[3], Math.sqrt((square - mean.reduce((s, x) => s + x * x, 0)) / 8));
  }
  assert.ok(minima[0] === n && minima[1] > 0.98 * n && minima[3] > 0.01, name);
  console.log(name, ...minima.slice(0, 3), minima[3].toFixed(6));
}
