// Exercise cold skips in the production requestAnimationFrame loop. Measure
// draw submissions, not physical display scanout. Read no pixels in this test.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';
import { rotation } from '../src/radio/catalog.js';
import { Playlist } from '../src/radio/playlist.js';
import { lanes } from '../src/transitions/direction.js';
import { models } from '../tests/load.mjs';

const width = Number(process.env.WIDTH || 2560);
const count = Number(process.env.SKIPS || rotation.length);
const seed = Number(process.env.SEED || 4106);
const interval = 2100;
const holiday = Boolean(process.env.HOLIDAY);
const file = process.argv[2] || 'dist/midwinter-express/standalone.html';
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } });
  if (holiday) await page.clock.setFixedTime(new Date(2026, 11, 17, 12));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(
    ({ count, interval, seed, particles }) => {
      // Replay a known playlist on this file page only.
      const getRandomValues = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (values) => {
        if (values instanceof Uint32Array && values.length === 1) {
          crypto.getRandomValues = getRandomValues;
          values[0] = seed;
          return values;
        }
        return getRandomValues(values);
      };
      const records = (window.records = []);
      let drawing = false,
        visible = false,
        width;
      const p = WebGL2RenderingContext.prototype;
      const clear = p.clear;
      p.clear = function (...args) {
        drawing = true;
        width = this.drawingBufferWidth;
        return clear.apply(this, args);
      };
      for (const name of ['drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = p[name];
        p[name] = function (...args) {
          if (args.at(-1) === particles) visible = true;
          return draw.apply(this, args);
        };
      }
      let start,
        index = 0,
        at,
        seen = false,
        settled;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) =>
        raf((now) => {
          start ??= now;
          at ??= start + 3200;
          if (now >= at && (!index || now >= settled + 450)) {
            if (index === count) {
              window.done = true;
              return callback(now);
            }
            index++;
            seen = false;
            settled = undefined;
            at = now + interval;
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y' }));
          }
          drawing = visible = false;
          const before = performance.now();
          callback(now);
          if (drawing)
            records.push({
              index,
              at: now - start,
              dt: now - at + interval,
              cost: performance.now() - before,
              visible,
              width,
            });
          if (drawing && index) {
            if (visible) seen = true;
            else if (seen) settled ??= now;
          }
        });
    },
    { count, interval, seed, particles: lanes * 96 }
  );
  await page.goto(pathToFileURL(file).href + (holiday ? '' : '#music'));
  await page.waitForFunction(() => window.done, null, { polling: 300, timeout: interval * (count + 4) * 5 });
  const frames = await page.evaluate(() => window.records);
  assert.deepEqual(errors, []);
  console.log(
    'GPU',
    await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      if (!gl || gl.isContextLost() || gl.getError()) throw Error('Lost WebGL');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL 2';
    })
  );
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(frames));
  const playlist = new Playlist(seed, null, models.nets.setlist);
  playlist.advance(3.2);
  function q(data, p) {
    const a = data.toSorted((a, b) => a - b);
    return +a[Math.floor((a.length - 1) * p)].toFixed(2);
  }
  function summarize(frames) {
    const steps = frames.slice(1).map((r, i) => r.at - frames[i].at);
    const cpu = frames.map((r) => r.cost);
    return {
      draws: steps.length + 1,
      fps: +((1000 * steps.length) / (frames.at(-1).at - frames[0].at)).toFixed(2),
      gap: [q(steps, 0.5), q(steps, 0.95), q(steps, 0.99), q(steps, 1)],
      late: steps.filter((dt) => dt > 42).length,
      cpu: [q(cpu, 0.5), q(cpu, 0.95), q(cpu, 0.99), q(cpu, 1)],
      minWidth: Math.min(...frames.map((r) => r.width)),
    };
  }
  console.log('Draw intervals and submission time (ms) at p50, p95, p99 and max.');
  for (let index = 1; index <= count; index++) {
    if (!holiday || index > 1) {
      playlist.skip();
      assert.ok(playlist.advance((index * interval) / 1000 + 3.2));
    }
    const rows = frames.filter((r) => r.index === index);
    assert.ok(rows.length > 2 && rows.some((r) => r.visible), 'Missing crossing ' + index);
    console.log(
      index,
      playlist.current.name,
      JSON.stringify({ ...summarize(rows), onset: +rows.find((r) => r.visible).dt.toFixed(1) })
    );
  }
  console.log('Overall', JSON.stringify(summarize(frames.filter((r) => r.index > 0))));
} finally {
  await browser.close();
}
