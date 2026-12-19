// Check the motion of the SAME grain on consecutive frames. The existing
// pen check also compares these Canvas coordinates to the WebGL vertex output.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createCanvas, loadImage } from '@napi-rs/canvas';

import { random } from '../src/random.js';
import { readScene } from '../src/transport/art.js';
import { shore } from '../src/transport/cue.js';
import { Exposure } from '../src/transport/exposure.js';
import { meter } from '../src/transport/light.js';
import { materials, trails } from '../src/transport/materials.js';
import { cloud, scoreLines } from '../src/transport/phrase.js';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { generator } from '../src/transport/nibs.js';
import { quills } from '../src/transport/quills.js';
import { smooth, stageSize } from '../src/transport/setting.js';

const { values: args } = parseArgs({
  options: {
    name: { type: 'string', default: 'lattice' },
    weights: { type: 'string', default: 'models' },
    out: { type: 'string' },
    frames: { type: 'string' },
    scene: { type: 'string' },
    compare: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});
if (args.help) {
  console.log('node tools/check-trails.mjs [--name lattice] [--weights models] [--scene vitrail]');
  console.log('  [--frames build/stills] [--out readings.json] [--compare earlier.json]');
  console.log('Run npm run lab:crossings and prepare the memory observations first.');
  process.exit(0);
}
assert.ok(trails.includes(args.name));
// The browser images, meter tape and other networks must be the same
// for both passes. --weights swaps one network in memory, after hashing.
const environment = createHash('sha256');
for (const filename of readdirSync('src/transport')
  .filter((f) => f.endsWith('.js'))
  .sort())
  environment.update(readFileSync(join('src/transport', filename)));
for (const filename of ['src/random.js', 'models/letterpress/alphabets.bin', 'build/memory-holdout.bin'])
  environment.update(readFileSync(filename));
const bytes = readFileSync(join(args.weights, args.name + '.pgn'));
const meta = JSON.parse(readFileSync(join(args.weights, args.name + '.json')));
assert.equal(meta.name, args.name);
assert.equal(createHash('sha256').update(bytes).digest('hex'), meta.sha256);
// Only the named pen changes. The rest of the rendering code, the alphabet,
// lighting, music, particle indices and every other network stay fixed.
quills[args.name] = [meta.condition_scale, new Uint8Array(bytes)];
const pen = generator(args.name);
assert.equal(pen.scale, meta.condition_scale);
assert.deepEqual(
  Buffer.from(pen.net.weights.buffer, pen.net.weights.byteOffset, pen.net.weights.byteLength),
  bytes.subarray(12)
);
const moduleURL = new URL('../src/transport/lightwriting.js?record', import.meta.url);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== moduleURL.href) return nextLoad(url, context);
    const raw = readFileSync(moduleURL, 'utf8');
    const anchor = 'const settled = smooth(';
    assert.equal(raw.split(anchor).length, 2);
    return {
      shortCircuit: true,
      format: 'module',
      source: raw.replace(anchor, 'plate.index = i; ' + anchor),
    };
  },
});
const { drawLine } = await import(moduleURL.href);
hook.deregister();

class Distribution {
  bins = new Float64Array(4097);
  power = 0;
  weight = 0;
  pairs = 0;
  add(distance, light) {
    assert.ok(Number.isFinite(distance + light));
    this.bins[Math.min(4096, Math.round(1024 * distance))] += light;
    this.power += light * distance * distance;
    this.weight += light;
    this.pairs++;
  }
  estimate() {
    assert.ok(this.weight > 0 && this.pairs > 0);
    const quantile = (q) => {
      let cut = this.weight * q;
      for (let j = 0; j < this.bins.length; j++) if ((cut -= this.bins[j]) <= 0) return j / 1024;
      throw Error('Missing quantile');
    };
    return {
      pairs: this.pairs,
      rms: Math.sqrt(this.power / this.weight),
      p95: quantile(0.95),
      p99: quantile(0.99),
      p999: quantile(0.999),
    };
  }
}

// An entering dot is invisible until it emits light. Match the common
// deposit across frames, so spawning and disappearance do not count as
// jumps. Combining the grain and its jets gives one location per particle.
class Recorder extends Exposure {
  constructor(length) {
    super(createCanvas(4, 4));
    this.data = Array.from({ length: 3 }, () => new Float64Array(length));
    this.speed = new Distribution();
    this.acceleration = new Distribution();
  }
  start() {
    this.data.unshift(this.data.pop());
    this.data[0].fill(0);
  }
  deposit(x, y, r, a) {
    const p = this.data[0],
      i = this.index;
    if (!Number.isInteger(i) || i < 0 || i >= p.length) throw Error('Unmapped live particle');
    p[i] = x;
    p[i + 1] = y;
    p[i + 2] += Math.max(0, r * r * a);
  }
  grain(x, y, r, a, ...rest) {
    this.deposit(x, y, r, a);
    if (args.frames) super.grain(x, y, r, a, ...rest);
  }
  jet(k, x, y, r, a) {
    this.deposit(x, y, r, a);
    if (args.frames) super.jet(k, x, y, r, a);
  }
  scatter(...args0) {
    if (args.frames) super.scatter(...args0);
  }
  develop(...args0) {
    if (args.frames) super.develop(...args0);
  }
  measure(height) {
    const [p, q, r] = this.data;
    for (let i = 0; i < p.length; i += 4) {
      const weight = Math.min(p[i + 2], q[i + 2]);
      if (weight <= 0) continue;
      const dx = p[i] - q[i],
        dy = p[i + 1] - q[i + 1];
      this.speed.add(Math.hypot(dx, dy) / height, weight);
      const older = Math.min(weight, r[i + 2]);
      if (older > 0)
        this.acceleration.add(Math.hypot(dx - q[i] + r[i], dy - q[i + 1] + r[i + 1]) / height, older);
    }
  }
}

installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const audio = readFileSync('build/memory-holdout.bin');
const readings = new Float32Array(audio.buffer, audio.byteOffset, audio.length / 4);
const light = createCanvas(128, 72).getContext('2d');
const results = [];
const fps = 30;
if (args.frames) mkdirSync(args.frames, { recursive: true });
for (const [scene, pair] of Object.entries(materials)) {
  if (args.scene && args.scene !== scene) continue;
  if (!pair.slice(0, 2).includes(args.name)) continue;
  const still = readFileSync('build/lab/' + scene + '.webp');
  environment.update(still);
  const image = await loadImage(still);
  light.drawImage(image, 0, 0, 128, 72);
  const frame = readScene({
    type: 'midwinter-scene',
    from: scene,
    to: scene,
    phase: 1,
    shore: shore(scene),
    light: meter(light.getImageData(0, 0, 128, 72).data),
  });
  for (const [width, height, title] of [
    [1280, 720, 'Bell Glass'],
    [390, 844, 'Ink'],
  ]) {
    const seed = Array.from(scene).reduce((s, c) => (Math.imul(31, s) + c.charCodeAt(0)) >>> 0, width);
    const rand = random(seed);
    const stage = { ...stageSize(width, height, height > width), density: 1 };
    const canvas = createCanvas(width, height);
    const c = canvas.getContext('2d');
    prepareType(title, true, Infinity);
    const [line] = scoreLines(title, stage.length, stage.compact);
    cloud(line);
    const out = pair[1] === args.name;
    const frames = out ? 54 : 60;
    const start = 36 * rand();
    const at = Math.floor(rand() * (readings.length / 32 - frames - 2));
    const script = Float32Array.from({ length: 72 }, () => rand() - 0.5);
    const take = { line, figure: 0, start, wave: 0 };
    const plate = new Recorder(line.dots.length);
    Object.assign(plate, { width, height });
    for (let j = 0; j <= frames; j++) {
      const k = 32 * (at + j);
      const memory = readings.subarray(k, k + 16);
      const sound = {
        script,
        memory,
        voice: memory,
        level: 0.4,
        air: 0.48,
        bass: 0.59,
        flash: 0.4,
        clock: start + j / fps,
        dt: 1 / fps,
        crossing: (x) => x,
      };
      take.enter = out ? 1 : j / frames;
      take.exit = out ? j / frames : 0;
      take.amount = smooth(take.enter * 2.15) * smooth((1 - take.exit) * 2.4);
      c.clearRect(0, 0, width, height);
      if (args.frames) c.drawImage(image, 0, 0, width, height);
      plate.start();
      const spot = drawLine(c, take, stage, frame, sound, plate);
      if (j > 0) assert.equal(out ? spot.finish : spot.start, args.name);
      plate.measure(spot.height);
      if (args.frames)
        writeFileSync(
          join(args.frames, scene + '-' + width + '-' + String(j).padStart(3, '0') + '.jpg'),
          canvas.toBuffer('image/jpeg', 91)
        );
    }
    const row = {
      scene,
      width,
      out,
      speed: plate.speed.estimate(),
      acceleration: plate.acceleration.estimate(),
    };
    assert.ok(row.speed.p999 < 4 && row.acceleration.p999 < 4, 'Increase the measurement range');
    results.push(row);
    console.log(
      scene,
      width,
      out ? 'leaving' : 'arriving',
      row.speed.p99.toFixed(4),
      row.acceleration.p99.toFixed(4)
    );
  }
}
assert.ok(results.length > 0 && pen.net.evaluations >= results.length * 5 * 25);
const inputs = environment.digest('hex');
if (args.compare) {
  const base = JSON.parse(readFileSync(args.compare, 'utf8'));
  assert.equal(base.inputs, inputs, 'Repeat both passes on the same build with the same data');
  assert.equal(base.name, args.name);
  assert.equal(base.fps, fps);
  const cases = (rows) => rows.map((r) => [r.scene, r.width, r.out]);
  assert.deepEqual(cases(base.results), cases(results));
  for (const kind of ['speed', 'acceleration'])
    for (const stat of ['rms', 'p99', 'p999']) {
      const ratios = results.map((r, i) => ({
        value: r[kind][stat] / base.results[i][kind][stat],
        scene: r.scene,
        width: r.width,
      }));
      assert.ok(ratios.every(({ value }) => Number.isFinite(value) && value > 0));
      ratios.sort((a, b) => a.value - b.value);
      const centre = 0.5 * (ratios[(ratios.length - 1) >> 1].value + ratios[ratios.length >> 1].value);
      const worst = ratios.at(-1);
      console.log(
        kind,
        stat,
        'median ratio',
        centre.toFixed(4),
        'largest',
        worst.value.toFixed(4),
        worst.scene,
        worst.width
      );
    }
}
if (args.out)
  writeFileSync(
    args.out,
    JSON.stringify({ name: args.name, sha256: meta.sha256, inputs, fps, results }, null, 2) + '\n'
  );
