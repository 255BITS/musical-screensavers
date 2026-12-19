// Measure the spatial extent of the actual emitted title particles.
// Use both occupied and detached grains. Decoration (glints on the
// glass, the wake, reflections and the shadow) cannot pad the width.
// Run this same file in a previous checkout to compare departures.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { random } from '../src/random.js';
import { readScene } from '../src/transport/art.js';
import { shore } from '../src/transport/cue.js';
import { Exposure } from '../src/transport/exposure.js';
import { meter } from '../src/transport/light.js';
import { drawLine } from '../src/transport/lightwriting.js';
import { gestures } from '../src/transport/materials.js';
import { scoreLines, cloud } from '../src/transport/phrase.js';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { stageSize } from '../src/transport/setting.js';

const frames = process.env.STILLS;
if (frames) mkdirSync(frames, { recursive: true });
const music = readFileSync('build/memory-holdout.bin');
const rows = new Float32Array(music.buffer, music.byteOffset, music.length / 4);
const randomRow = random(8023);
const light = createCanvas(128, 72).getContext('2d');
const samples = [0, 0.25, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const titles = ['Night Bloom', 'Rivers', 'g'];
installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
for (const title of titles) prepareType(title, true, Infinity);

class Measure extends Exposure {
  begin(...args) {
    super.begin(...args);
    this.weight = 0;
    this.x = this.squares = 0;
    this.outside = 0;
  }
  capture(x, y, r, a) {
    const w = r * r * a;
    this.weight += w;
    this.x += w * x;
    this.squares += w * x * x;
    if (x < 0 || x > this.width || y < 0 || y > this.height) this.outside += w;
  }
  grain(x, y, r, a, ...rest) {
    this.capture(x, y, r, a);
    if (frames) super.grain(x, y, r, a, ...rest);
  }
  jet(k, x, y, r, a) {
    this.capture(x, y, r, a);
    if (frames) super.jet(k, x, y, r, a);
  }
  develop(...args) {
    if (frames) super.develop(...args);
  }
  span() {
    if (!this.weight) return 0;
    return Math.sqrt(Math.max(0, this.squares / this.weight - (this.x / this.weight) ** 2));
  }
}
const stages = [
  [1280, 720],
  [390, 844],
];
const result = [];
const scenes = process.env.SCENES?.split(',') ?? Object.keys(gestures);
for (const name of scenes) {
  const image = await loadImage('build/lab/' + name + '.webp');
  light.drawImage(image, 0, 0, 128, 72);
  const frame = readScene({
    type: 'midwinter-scene',
    from: name,
    to: name,
    phase: 1,
    shore: shore(name),
    light: meter(light.getImageData(0, 0, 128, 72).data),
  });
  for (const [width, height] of stages) {
    const stage = { ...stageSize(width, height, height > width), density: 1 };
    const screen = createCanvas(width, height);
    const c = screen.getContext('2d');
    const plate = new Measure(createCanvas(4, 4));
    Object.assign(plate, { width, height });
    for (const [figure, title] of titles.entries()) {
      const [line] = scoreLines(title, stage.length, stage.compact);
      cloud(line);
      const start = 36 * randomRow();
      const take = { line, figure, start, enter: 1, wave: 0, amount: 1 };
      const at = Math.floor(randomRow() * (rows.length / 32 - 60));
      const script = Float32Array.from({ length: 72 }, () => 0.5 * (2 * randomRow() - 1));
      let rest, total;
      for (const exit of samples) {
        c.clearRect(0, 0, width, height);
        if (frames) c.drawImage(image, 0, 0, width, height);
        const index = 32 * (at + Math.floor(45 * exit));
        const memory = rows.subarray(index, index + 16);
        const sound = {
          script,
          memory,
          voice: memory,
          level: 0.4,
          air: 0.48,
          bass: 0.59,
          flash: 0.4,
          clock: start + exit * 1.5,
          dt: 1 / 30,
          crossing: (x) => x,
        };
        take.exit = exit;
        drawLine(c, take, stage, frame, sound, plate);
        const span = plate.span();
        assert.ok(Number.isFinite(span + plate.weight));
        if (!exit) {
          rest = span;
          total = plate.weight;
          assert.ok(total > 0 && span > 0);
        }
        if (exit === 1) assert.equal(plate.weight, 0);
        result.push({
          name,
          width,
          title,
          exit,
          span: span / rest,
          weight: plate.weight / total,
          outside: plate.outside / total,
        });
        if (frames && !figure && width === 1280) {
          writeFileSync(
            frames + '/' + name + '-' + Math.round(exit * 100) + '.png',
            screen.toBuffer('image/png')
          );
        }
      }
    }
  }
}
if (process.env.RECORD) writeFileSync(process.env.RECORD, JSON.stringify(result));
const median = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log('Scenes', scenes.length, 'departures', result.length / samples.length);
console.log('Exit   Width (word / single)    Light (word / single)    Lost peak');
for (const exit of samples) {
  const cells = result.filter((r) => r.exit === exit);
  const stats = ['span', 'weight'].flatMap((key) =>
    [false, true].map((single) =>
      median(cells.filter((r) => (r.title.length === 1) === single).map((r) => r[key]))
    )
  );
  stats.push(Math.max(...cells.map((r) => r.outside)));
  console.log(exit.toFixed(2), ...stats.map((x) => x.toFixed(5).padStart(11)));
}

if (process.argv.includes('--check')) {
  // A handful of escaping sparks must not be able to pass on behalf
  // of a disappearing word. Check the light left as well as its span.
  const words = result.filter(({ title }) => title.length > 1);
  for (const { name, width, exit, span, weight, outside } of words) {
    const tag = [name, width, exit].join(' ');
    if (exit <= 0.8) assert.ok(span > 0.48, tag + ' pinched');
    if (exit === 0.5) assert.ok(weight > 0.24, tag + ' disappeared early');
    if (exit === 0.9) assert.ok(weight < 0.09, tag + ' left too much ink');
    assert.ok(outside < 0.005, tag + ' lost ink offscreen');
  }
  const middle = words.filter((x) => x.exit === 0.5);
  const late = words.filter((x) => x.exit === 0.8);
  assert.ok(median(middle.map((x) => x.weight)) > 0.55);
  assert.ok(median(late.map((x) => x.span)) > 0.89);
  assert.ok(median(late.map((x) => x.weight)) > 0.045);
}
