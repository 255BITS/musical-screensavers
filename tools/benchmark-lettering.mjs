// Measure CPU work by phase at the real playback cadence. The release
// checks separately measure the paired page with the scenery running.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch } from './browser.mjs';
import { beat } from './music.mjs';
import { sceneCues } from '../src/transport/cue.js';
import { models } from '../tests/load.mjs';

const width = +(process.env.WIDTH || 1920);
const scene = process.env.SCENE || 'medusa';
const title = process.env.TITLE || 'Electric Reef';
const light = Uint8Array.from({ length: 32 * 18 * 3 }, (_, i) => (i % 177 === 0 ? 248 : 32 + (i % 37)));
const frames = [];
const notify = sceneCues(
  (data) =>
    frames.push({
      script: Array.from(data.script),
      memory: Array.from(data.memory),
      notes: Array.from(data.notes),
      direction: Array.from(data.direction),
      level: data.level,
      bass: data.bass,
      high: data.high,
      strike: data.strike,
      sparkle: data.sparkle,
    }),
  models.nets,
  1901
);
for (let k = 0; k < 30 * 13; k++) notify(k / 30, scene, null, beat(k / 30), 16 / 9);

const browser = await launch({ disable: !!process.env.CANVAS });
try {
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path)
      return route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><body><canvas></canvas>' });
    if (!/^(cast\/)?[a-z]+\.js$/.test(path) && path !== 'alphabets.bin') return route.abort();
    const data = await readFile((path.endsWith('bin') ? 'models/letterpress/' : 'src/transport/') + path);
    return route.fulfill({
      contentType: path.endsWith('bin') ? 'application/octet-stream' : 'text/javascript',
      body: data,
    });
  });
  await page.goto('http://127.0.0.1/');
  const report = await page.evaluate(
    async ({ title, frames, scene, light }) => {
      const { installAlphabet } = await import('./press.js');
      const { performanceForTitle } = await import('./phrase.js');
      const { readScene, rail } = await import('./art.js');
      const { engraving, divisions } = await import('./groove.js');
      const { tension } = await import('./inertia.js');
      const { stageSize } = await import('./setting.js');
      const { generator, phrasing } = await import('./nibs.js');
      const { lightwriting } = await import('./lightwriting.js');
      const { pens } = await import('./materials.js');
      installAlphabet(new Uint8Array(await (await fetch('alphabets.bin')).arrayBuffer()));
      const stage = stageSize(1280, 720, false);
      stage.density = Math.min(2, innerWidth / 1280);
      const canvas = document.querySelector('canvas');
      const glass = document.body.appendChild(document.createElement('canvas'));
      const paint = lightwriting(canvas, glass);
      const hear = phrasing();
      paint.resize(stage);
      const script = new Float32Array(72);
      const player = performanceForTitle();
      const s = { title, serial: 1, playing: true, recall: 0 };
      const image = new Uint8Array(light);
      const times = { start: [], gather: [], read: [], release: [], rest: [], wire: [] };
      // A full groove is the most expensive case. Seed it with the
      // excerpt, then leave the playhead near the end of the track.
      const string = tension(),
        groove = engraving();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.canvas.width = innerWidth;
      ctx.canvas.height = Math.ceil(88 * stage.density);
      ctx.scale(stage.density, stage.density);
      const zeros = new Float32Array(25 * 8);
      const startFrame = readScene({ type: 'midwinter-scene', from: scene, to: scene, phase: 1 });
      for (let i = 0; i < divisions; i++) {
        groove(
          1,
          Float32Array.from(frames[i % frames.length].memory, (x) => x / 127),
          zeros,
          (i + 0.5) / divisions,
          true,
          1 / 30,
          startFrame
        );
      }
      const dt = 1 / 30;
      let first, ink, initial, fast, marks;
      for (let k = 0; k < 316; k++) {
        const { memory, notes, direction, script: pen, ...rest } = frames[Math.floor(k * 0.5)];
        const frame = readScene({
          ...rest,
          type: 'midwinter-scene',
          from: scene,
          to: scene,
          phase: 1,
          direction: new Int8Array(direction),
          script: new Int8Array(pen),
          memory: new Int8Array(memory),
          notes: new Int8Array(notes),
          light: image,
        });
        const start = performance.now();
        for (let i = 0; i < script.length; i++) script[i] += 0.21 * (pen[i] / 127 - script[i]);
        const sound = {
          ...hear(frame, dt, false),
          clock: k * dt,
          script,
          dt,
          bass: frame.bass,
          air: frame.sparkle,
          flash: frame.strike,
          level: frame.level,
          crossing: () => 1,
        };
        const take = player.step(dt, s, script, sound, stage.length, false, false);
        paint.draw(take, frame, sound);
        const elapsed = performance.now() - start;
        const bar = performance.now();
        const wire = string(k * dt, dt, frame, sound.memory, false, true, take?.pluck);
        const cuts = groove(1, sound.memory, wire, 0.999, true, dt, frame);
        ctx.clearRect(0, 0, 1280, 88);
        rail(
          ctx,
          frame,
          Float32Array.from(notes, (x) => x / 128),
          38,
          1242,
          44,
          k * dt,
          0.999,
          sound.level,
          '#ffe888',
          '#82e2ef',
          1,
          wire,
          cuts
        );
        times.wire.push(performance.now() - bar);
        marks ??= cuts.filter(Boolean).length;
        const phase = take
          ? take.enter === 0
            ? 'start'
            : take.enter < 1
              ? 'gather'
              : take.exit > 0
                ? 'release'
                : 'read'
          : 'rest';
        if (take && first == null) {
          first = k;
          fast = take.spot.gl;
          ink = take.line.dots.length / 4;
          initial = { x: take.spot.x, y: take.spot.y };
        }
        times[phase].push(elapsed);
        if (k % 3 === 0) await new Promise(requestAnimationFrame);
      }
      const summary = {};
      for (const [key, list] of Object.entries(times)) {
        list.sort((a, b) => a - b);
        const n = list.length;
        summary[key] = [
          n,
          ...[0.5, 0.95, 1].map((q) => Number(list[Math.min(n - 1, Math.floor(q * n))]?.toFixed(2))),
        ];
      }
      const calls = Object.fromEntries(
        pens.map((p) => [p, generator(p).net.evaluations]).filter(([, n]) => n)
      );
      paint.destroy();
      return { first, ink, fast, initial, summary, calls, marks, divisions };
    },
    { title, frames, scene, light: Array.from(light) }
  );
  assert.deepEqual(errors, []);
  assert.equal(report.marks, report.divisions, 'Need every note for the full-groove benchmark');
  assert.ok(report.first >= 0 && report.ink > 0);
  console.log(scene, width, title, JSON.stringify(report));
} finally {
  await browser.close();
}
