import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { launch } from '../browser.mjs';

const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const url = pathToFileURL('build/samara.html').href;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 130)));
  page.on('request', (r) => {
    if (r.url() !== url) errors.push(r.url().slice(0, 60));
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150));
  });
  await page.goto(url);
  assert.deepEqual(errors, []);
  const steps = await page.locator('#steps button').all();
  const count = steps.length;
  assert.ok(count >= 2);
  assert.equal(await page.locator('article').count(), 3);
  assert.equal(await page.locator('tbody tr').count(), 3 * count);
  await page.screenshot({ path: 'build/learning.png', fullPage: true });
  const image = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('article canvas'), (canvas) => {
        const pixels = canvas.getContext('2d').getImageData(0, 0, 744, 480).data;
        let hash = 0,
          hot = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 1] > 140 && pixels[i + 3] > 85) hot++;
          hash = Math.imul(hash ^ pixels[i + 1], 16777619);
        }
        return [hash, hot];
      })
    );
  const first = await image();
  assert.equal(new Set(first.map(([h]) => h)).size, 3);
  assert.ok(first.every(([, n]) => n > 1500));
  await page.click('#lens');
  assert.notDeepEqual(await image(), first);
  await page.screenshot({ path: 'build/learning-lens.png', fullPage: true });
  await page.click('#lens');
  assert.deepEqual(await image(), first);
  for (const key of ['last', 'best']) {
    await page.click('[data-view="' + key + '"]');
    for (const b of steps) {
      await b.click();
      assert.ok((await image()).every(([, n]) => n > 1000));
    }
  }
  await steps[1].click();
  assert.deepEqual(await image(), first);
  await page.click('#target');
  assert.notDeepEqual(await image(), first);
  await page.click('#target');
  for (const key of ['velocity_error', 'w1', 'center_error', 'spread_error', 'mean_rank', 'score'])
    await page.selectOption('#metric', key);
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#time').value > 30);
  await page.click('#play');
  assert.notDeepEqual(await image(), first);
  await page.locator('#time').evaluate((input) => {
    input.value = 27;
    input.dispatchEvent(new Event('input'));
  });
  assert.deepEqual(await image(), first);
  for (const width of [920, 744, 420, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth),
      0,
      'overflow at ' + width
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'Offline comparison, validation and final checkpoints, all ' +
      count +
      ' lengths and 6 metrics, repeatable seeks.'
  );
} finally {
  await browser.close();
}
