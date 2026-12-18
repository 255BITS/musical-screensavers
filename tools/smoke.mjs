import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { decodePairs } from '../src/digits.js';
import { launch, open } from './browser.mjs';

const target = 'dist/midwinter-express/index.html';
const release = await readFile(target, 'utf8');
assert.ok(release.slice(0, 1024).includes('<meta name="framework-music" content="visuals-v1">'));
assert.ok(Buffer.byteLength(release) <= 8 * 1024 * 1024);
const code = release.match(/<script>([\s\S]+)<\/script>/)[1];
assert.ok(release.includes("'sha256-" + createHash('sha256').update(code).digest('base64') + "'"));
assert.ok(release.includes("connect-src 'self'"));
// Inspect the exact second script a browser will execute, too.
const literals = code.match(/"[^"\\]{100000,}"/g);
assert.equal(literals?.length, 1);
const viewer = inflateRawSync(decodePairs(JSON.parse(literals[0]))).toString();
assert.ok(release.includes("'sha256-" + createHash('sha256').update(viewer).digest('base64') + "'"));
assert.ok(viewer.includes('bands.json'));
for (const forbidden of [
  'window.preview',
  'testScene',
  'testSeed',
  'testMusic',
  'testTransition',
  'testPlates',
  'omitBlock',
  'muteLamp',
  'testCut',
  'Midwinter performance',
  'Midwinter GPU deviations',
  'waltz.wav',
  'getUserMedia',
  '<video',
  '<audio',
  '<iframe',
  '<img',
]) {
  assert.ok(!release.includes(forbidden) && !viewer.includes(forbidden), forbidden);
}
// Exercise the production timing loop under a controlled slow display.
// Drive the browser callbacks without adding debug hooks to the release.
async function slowDisplay(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  try {
    await page.clock.setFixedTime(new Date(2027, 6, 3));
    await page.addInitScript(() => {
      let callbacks = [],
        time;
      window.requestAnimationFrame = (callback) => callbacks.push(callback);
      window.advance = async (frames) => {
        const context = document.querySelector('canvas').getContext('webgl2');
        const sample = new Uint8Array(4);
        time ??= performance.now();
        for (let i = 0; i < frames; i++) {
          const next = callbacks;
          callbacks = [];
          time += 125;
          for (const callback of next) callback(time);
          // Deliver each synthetic refresh in its own task and drain the
          // GPU, as an 8 Hz display would between these simulated ticks.
          context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, sample);
          // Read the last frame below before the browser presents and
          // discards its drawing buffer.
          if (i + 1 < frames) await new Promise((resolve) => setTimeout(resolve, 0));
        }
        const canvas = document.querySelector('canvas');
        const gl = canvas.getContext('webgl2');
        if (!gl || gl.isContextLost() || gl.getError()) throw Error('Lost the production canvas');
        const pixels = new Uint8Array(128 * 128 * 4);
        gl.readPixels(
          canvas.width / 2 - 64,
          canvas.height / 2 - 64,
          128,
          128,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels
        );
        if (!pixels.some((value, i) => i % 4 !== 3 && value > 10)) throw Error('Empty frame after resize');
        return [canvas.width, canvas.height];
      };
    });
    await page.goto(pathToFileURL(target).href);
    assert.deepEqual(await page.evaluate(() => window.advance(20)), [1600, 900]);
    assert.deepEqual(await page.evaluate(() => window.advance(24)), [1280, 720]);
    // Keep the general show and its performance setting through a calendar
    // change. The next launch opens the holiday at the original size.
    await page.clock.setFixedTime(new Date(2027, 11, 22));
    assert.deepEqual(await page.evaluate(() => window.advance(15)), [1280, 720]);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => window.advance(1)), [1600, 900]);
    assert.deepEqual(errors, []);
    console.log('Music stayed adapted until the holiday opened on a fresh launch.');
  } finally {
    await page.close();
  }
}

// Only the browser clock changes. Leave the release code, its CSP and
// the independent animation clock untouched throughout.
process.env.DATE = '2026-12-31T23:59:59';
for (const disable of [false, true]) {
  const b = await launch({ disable });
  try {
    const { page, errors } = await open(b, 960, 540, target);
    assert.equal(await page.evaluate(() => typeof window.preview), 'undefined');
    await page.waitForFunction(() => document.querySelector('canvas').width === 960);
    const first = await page.screenshot();
    await page.waitForFunction(() => performance.now() > 1950);
    const second = await page.screenshot();
    assert.ok(first.length > 28000 && second.length > 28000);
    assert.notDeepEqual(
      createHash('sha256').update(first).digest('hex'),
      createHash('sha256').update(second).digest('hex')
    );
    await page.setViewportSize({ width: 1152, height: 648 });
    await page.waitForFunction(() => document.querySelector('canvas').width === 1152);
    const gl = await page.evaluate(() => !!document.querySelector('canvas').getContext('webgl2'));
    assert.equal(gl, !disable);
    const surface = await page.locator('canvas').elementHandle();
    await page.clock.setFixedTime(new Date(2027, 0, 1));
    await page.waitForFunction(
      (start) => performance.now() > start + 1900,
      await page.evaluate(() => performance.now())
    );
    const celebration = await page.screenshot();
    assert.ok(celebration.length > 28000);
    assert.ok(await surface.evaluate((canvas) => canvas === document.querySelector('canvas')));
    assert.equal(
      await page.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')),
      !disable
    );
    if (gl) {
      await surface.evaluate((canvas) =>
        canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
      );
      await page.waitForFunction((old) => document.querySelector('canvas') !== old, surface);
      // Compare a small patch of sky well clear of the lettering and
      // the moving figure. Its palette must change with the calendar.
      await page.evaluate(() => {
        window.sky = () => {
          const canvas = document.querySelector('canvas');
          const ctx = canvas.getContext('2d');
          const data = ctx.getImageData(7, Math.floor(0.35 * canvas.height), 72, 12).data;
          let green = 0;
          for (let i = 1; i < data.length; i += 4) green += data[i];
          return (green * 4) / data.length;
        };
      });
      await page.waitForFunction(() => window.sky() > 19);
      const before = await page.evaluate(() => window.sky());
      await page.clock.setFixedTime(new Date(2027, 1, 14));
      // A holiday change travels across the picture. Eight refreshes
      // in, this patch can still be on the departing side. Require a
      // sustained change even after a slow fallback completes.
      const after = await page.evaluate(async (before) => {
        const start = performance.now();
        let since;
        while (performance.now() - start < 15000) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const now = performance.now();
          if (now - start < 1800) continue;
          const value = window.sky();
          if (value > 10 && value < before - 9) {
            since ??= now;
            if (now - since > 180) return value;
          } else since = undefined;
        }
        throw Error('Sky failed to settle, green channel ' + before + ' to ' + window.sky());
      }, before);
      assert.ok(before > after + 9 && after > 10, 'Canvas did not change palettes after context loss');
    }
    await surface.dispose();
    assert.deepEqual(errors, []);
    await page.close();
    if (!disable) await slowDisplay(b);
    console.log(
      disable ? 'Canvas fallback' : 'WebGL2',
      'production startup, motion, resize, midnight, fallback and offline checks passed.'
    );
  } finally {
    await b.close();
  }
}
