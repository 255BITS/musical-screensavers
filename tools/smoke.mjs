import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';

const target = 'dist/midwinter-express/index.html';
const release = await readFile(target, 'utf8');
const code = release.match(/<script>([\s\S]+)<\/script>/)[1];
assert.ok(release.includes("'sha256-" + createHash('sha256').update(code).digest('base64') + "'"));
assert.ok(release.includes("connect-src 'self'"));
assert.ok(release.includes('bands.json'));
for (const forbidden of [
  'window.preview',
  'testScene',
  'testSeed',
  'testMusic',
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
  assert.ok(!release.includes(forbidden), forbidden);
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
      const sky = async () =>
        page.evaluate(async () => {
          await new Promise((resolve) => {
            let frames = 8;
            function next() {
              if (--frames === 0) resolve();
              else requestAnimationFrame(next);
            }
            requestAnimationFrame(next);
          });
          const canvas = document.querySelector('canvas');
          const ctx = canvas.getContext('2d');
          const data = ctx.getImageData(7, Math.floor(0.35 * canvas.height), 72, 12).data;
          let green = 0;
          for (let i = 1; i < data.length; i += 4) green += data[i];
          return (green * 4) / data.length;
        });
      const before = await sky();
      await page.clock.setFixedTime(new Date(2027, 1, 14));
      const after = await sky();
      assert.ok(before > after + 9 && after > 10, 'Canvas did not change palettes after context loss');
    }
    await surface.dispose();
    assert.deepEqual(errors, []);
    console.log(
      disable ? 'Canvas fallback' : 'WebGL2',
      'production startup, motion, resize, midnight, fallback and offline checks passed.'
    );
  } finally {
    await b.close();
  }
}
