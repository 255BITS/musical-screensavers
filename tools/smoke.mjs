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
    assert.deepEqual(errors, []);
    console.log(
      disable ? 'Canvas fallback' : 'WebGL2',
      'production startup, motion, resize and offline checks passed.'
    );
  } finally {
    await b.close();
  }
}
