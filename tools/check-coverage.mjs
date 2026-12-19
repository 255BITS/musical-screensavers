import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { generate } from '../src/particle.js';
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
const file = new URL('../previews/reindeer.html', import.meta.url);
const ledger = JSON.parse(await readFile('training/renewal.json', 'utf8'));
const info = JSON.parse(await readFile('models/stag.json', 'utf8'));
const bytes = await readFile('models/stag.pgn');
assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
const last = ledger.stag.fits[ledger.stag.winner];
assert.equal(last.sha256, info.sha256);
assert.equal(info.selected, 8900);
assert.equal(info.steps, 9500);
const current = {
  sha256: info.sha256,
  error: info.holdout_w1[1],
  cloud: Buffer.from(generate(bytes).buffer).toString('base64'),
};
if (process.argv.includes('--update-stag')) {
  const html = await readFile(file, 'utf8');
  const plot = /<script id="stag-now" type="application\/json">[^<]+<\/script>/g;
  assert.equal(html.match(plot)?.length, 1);
  await writeFile(
    file,
    html.replace(
      plot,
      '<script id="stag-now" type="application/json">' + JSON.stringify(current) + '</script>'
    )
  );
}
const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1344, height: 965 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('file:')) errors.push(r.url());
  });
  await page.goto(file.href);
  assert.deepEqual(errors, []);
  const data = JSON.parse(await page.locator('#data').textContent());
  // The first tab is the historical comparison released in 1.1.
  assert.equal(data.sha256, ledger.stag.fits.gravity.sha256);
  assert.equal(data.error[2], ledger.stag.fits.gravity.test);
  assert.deepEqual(JSON.parse(await page.locator('#stag-now').textContent()), current);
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
  await page.locator('a[href="#overtones"]').click();
  await page.locator('a[href="#overtones"][aria-current]').waitFor();
  const percentage = (value) => (100 * value).toFixed(2) + '%';
  const recent = [
    ...normal.slice(3),
    percentage(last.coverage),
    percentage(last.precision),
    last.test.toFixed(5),
  ];
  assert.deepEqual(await stats(), recent);
  console.log('Overtones', recent.slice(-3));
  await page.locator('#guide').check();
  await page.locator('#far').check();
  await page.locator('#radius').fill('13');
  assert.ok(parseFloat((await stats())[7]) < parseFloat(recent[7]));
  await page.locator('#reset').click();
  assert.deepEqual(await stats(), recent);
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
  await page.locator('a[href="#overtones"]').click();
  await page.locator('a[href="#overtones"][aria-current]').waitFor();
  assert.deepEqual(await stats(), recent);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.deepEqual(errors, []);
  console.log('Independent coverage measurements, controls, mobile layout and offline checks passed.');
} finally {
  await browser.close();
}
