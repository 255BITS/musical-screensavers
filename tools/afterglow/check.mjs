import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { launch } from '../browser.mjs';

const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 920 } });
  const url = pathToFileURL('build/afterglow.html').href;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180));
  });
  page.on('request', (r) => {
    if (r.url() !== url && !r.url().startsWith('data:audio/wav')) errors.push(r.url().slice(0, 80));
  });
  await page.goto(url);
  assert.deepEqual(errors, []);
  const frame = () =>
    page.locator('article canvas').evaluateAll((list) =>
      list.map((canvas) => {
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let n = 0,
          hash = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 1] > 100 && data[i + 3] > 100) n++;
          hash = Math.imul(hash ^ data[i + 1], 16777619);
        }
        return [hash, n];
      })
    );
  const initial = await frame();
  assert.equal(new Set(initial.map(([h]) => h)).size, 3);
  assert.ok(initial.every(([, n]) => n > 1700));
  await page.screenshot({ path: 'build/afterglow.png', fullPage: true });
  const variants = await page.locator('#variant option').count();
  assert.equal(variants, 4);
  assert.equal(await page.locator('tbody tr').count(), 2 + variants);
  for (let i = 3; i < 2 + variants; i++) {
    await page.selectOption('#variant', String(i));
    const now = await frame();
    assert.deepEqual(initial.slice(0, 2), now.slice(0, 2));
    assert.notDeepEqual(initial[2], now[2]);
  }
  await page.selectOption('#variant', '2');
  assert.deepEqual(initial, await frame());
  const table = page.locator('tbody');
  const referenceTable = await table.textContent();
  const start = await page.inputValue('#tick');
  await page.click('#swap');
  assert.equal(await page.locator('h1').textContent(), 'Downbeat');
  assert.equal(await page.inputValue('#tick'), start);
  assert.equal(await page.inputValue('#variant'), '4');
  assert.equal(await page.locator('#x option:checked').textContent(), 'Shear');
  assert.notEqual(referenceTable, await table.textContent());
  const fast = await frame();
  assert.ok(fast.every(([h, n], i) => n > 1700 && h !== initial[i][0]));
  await page.screenshot({ path: 'build/downbeat.png', fullPage: true });
  for (let i = 2; i < 2 + variants; i++) {
    await page.selectOption('#variant', String(i));
    const now = await frame();
    assert.deepEqual(fast.slice(0, 2), now.slice(0, 2));
    if (i !== 4) assert.notDeepEqual(fast[2], now[2]);
  }
  await page.selectOption('#x', '1');
  await page.click('#swap');
  assert.equal(await page.inputValue('#variant'), '2');
  assert.equal(referenceTable, await table.textContent());
  assert.deepEqual(initial, await frame());
  await page.click('#swap');
  assert.equal(await page.inputValue('#variant'), '5');
  assert.equal(await page.inputValue('#x'), '1');
  await page.click('#swap');
  await page.check('#follow');
  const traced = await frame();
  assert.ok(traced.every(([h], i) => initial[i][0] !== h));
  await page.locator('article canvas').first().press('ArrowRight');
  const moved = await frame();
  assert.notDeepEqual(moved[0], traced[0]);
  assert.deepEqual(moved.slice(1), traced.slice(1));
  await page
    .locator('article canvas')
    .nth(1)
    .click({ position: { x: 101, y: 126 } });
  await page.screenshot({ path: 'build/afterglow-picked.png', fullPage: true });
  await page.uncheck('#follow');
  assert.deepEqual(initial, await frame());
  await page.uncheck('#center');
  assert.notDeepEqual(initial, await frame());
  await page.selectOption('#x', '7');
  assert.notEqual(await page.inputValue('#x'), await page.inputValue('#y'));
  await page.selectOption('#y', '6');
  const before = await frame();
  await page.selectOption('#clip', '1');
  assert.notDeepEqual(before, await frame());
  const slider = page.locator('#tick');
  await slider.press('Home');
  await page.click('#play');
  await page.waitForFunction(() => +document.getElementById('tick').value >= 4);
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('play').textContent.includes('Play'));
  const cue = await slider.inputValue();
  assert.ok(+cue > 0 && +cue < 90);
  await slider.press('End');
  await page.click('#play');
  await page.waitForFunction(() => +document.getElementById('tick').value < 45);
  await page.click('#play');
  await page.setInputFiles('#file', { name: 'bad.wav', mimeType: 'audio/wav', buffer: Buffer.from('bad') });
  await page.waitForFunction(() => document.getElementById('message').textContent.includes('decoded'));
  await page.setInputFiles('#file', 'build/overtones.wav');
  await page.waitForFunction(() => document.getElementById('clip').value === '3');
  assert.equal(await page.locator('#message').textContent(), '');
  const local = await frame();
  await page.selectOption('#clip', '0');
  assert.notDeepEqual(local, await frame());
  await page.locator('summary').click();
  for (const width of [970, 795, 720, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow at ' + width
    );
    await page.click('#swap');
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow in Downbeat at ' + width
    );
    await page.click('#swap');
    if (width === 390) await page.screenshot({ path: 'build/afterglow-phone.png', fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log('Afterglow and Downbeat passed all critic, sound, motion, privacy and viewport checks.');
} finally {
  await browser.close();
}
