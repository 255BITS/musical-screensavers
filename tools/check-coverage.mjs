import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1344, height: 965 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('file:')) errors.push(r.url());
  });
  await page.goto(new URL('../previews/reindeer.html', import.meta.url).href);
  assert.deepEqual(errors, []);
  const info = JSON.parse(await readFile('models/stag.json', 'utf8'));
  const data = JSON.parse(await page.locator('#data').textContent());
  assert.equal(data.sha256, info.sha256);
  assert.equal(data.error[2], info.holdout_w1[1]);
  const stats = () => page.locator('article li b').allTextContents();
  const normal = await stats();
  console.log('Reindeer', normal);
  assert.deepEqual(normal, [
    '90.52%',
    '67.53%',
    '0.02283',
    '97.52%',
    '88.04%',
    '0.00519',
    '97.06%',
    '91.50%',
    '0.01059',
  ]);
  if (process.argv.includes('--cover')) {
    await page.addStyleTag({ content: '#paper{padding:24px 28px;background:#061220}' });
    await page.locator('#paper').screenshot({ path: 'previews/reindeer.png' });
  }
  await page.locator('#guide').check();
  await page.locator('#far').check();
  await page.locator('#radius').fill('12');
  assert.ok(parseFloat((await stats())[6]) < parseFloat(normal[6]));
  await page.locator('summary').click();
  const lines = page.locator('details canvas').first();
  const initial = await lines.evaluate((c) => c.toDataURL());
  await page.locator('#angle').fill('55');
  assert.notEqual(await lines.evaluate((c) => c.toDataURL()), initial);
  await page.locator('#reset').click();
  assert.deepEqual(await stats(), normal);
  assert.equal(await lines.evaluate((c) => c.toDataURL()), initial);
  const snow = JSON.parse(await page.locator('#snow-data').textContent());
  const snowInfo = JSON.parse(await readFile('models/snowman.json', 'utf8'));
  assert.equal(snow.sha256, snowInfo.sha256);
  assert.equal(snow.error[2], snowInfo.holdout_w1[1]);
  await page.locator('a[href="#snowman"]').click();
  await page.locator('a[href="#snowman"][aria-current]').waitFor();
  const snowStats = await stats();
  console.log('Snowman', snowStats);
  assert.deepEqual(snowStats, [
    '100.00%',
    '99.71%',
    '0.00895',
    '60.47%',
    '94.19%',
    '0.01930',
    '97.47%',
    '91.99%',
    '0.00970',
  ]);
  if (process.argv.includes('--cover'))
    await page.locator('#paper').screenshot({ path: 'previews/snowman.png' });
  await page.locator('#guide').check();
  await page.locator('#radius').fill('18');
  assert.ok(parseFloat((await stats())[3]) < parseFloat(snowStats[3]));
  await page.setViewportSize({ width: 375, height: 900 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.locator('a[href="#reindeer"]').click();
  await page.locator('a[href="#reindeer"][aria-current]').waitFor();
  assert.deepEqual(await stats(), normal);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.deepEqual(errors, []);
  console.log('Independent coverage measurements, controls, mobile layout and offline checks passed.');
} finally {
  await browser.close();
}
