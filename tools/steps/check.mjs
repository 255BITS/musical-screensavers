import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { launch } from '../browser.mjs';

const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1270, height: 994 }, offline: true });
  const errors = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('file:')) errors.push('Unexpected external request');
  });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.goto(pathToFileURL('build/steps.html').href);
  const $ = (s) => page.locator(s);
  await $('#list button')
    .first()
    .waitFor({ timeout: 6000 })
    .catch((e) => {
      throw Error(errors.join(' ') || e.message);
    });
  assert.equal(await $('#list button').count(), 555);
  assert.equal(await $('#name').innerText(), 'Billow');
  assert.equal(await $('#late').innerText(), '454');
  assert.equal(await $('#chart circle').count(), 2);
  assert.equal(await $('#tip').isVisible(), false);
  await page.screenshot({ path: 'build/steps.png' });
  await $('#filter').selectOption('matched');
  assert.equal(await $('#list button').count(), 18);
  await $('#list [data-name="samara"]').click();
  assert.equal(await $('#fit').inputValue(), 'matched');
  assert.match(page.url(), /#samara\/matched$/);
  await page.reload();
  assert.equal(await $('#reference').innerText(), 'Control');
  assert.equal(await $('#fit').inputValue(), 'matched');
  assert.match(await $('#decision').textContent(), /Every validation reading matches/);
  assert.match(await $('#decision').textContent(), /different CPU/);
  assert.equal(await $('tbody tr').count(), 4);
  assert.equal(await $('#chart path[stroke-dasharray]').count(), 1);
  await $('#filter').selectOption('matched');
  await $('#list [data-name="star"]').click();
  assert.equal(await $('#fit').inputValue(), 'matched');
  assert.doesNotMatch(await $('#decision').textContent(), /different CPU/);
  await $('#fit').selectOption('renew');
  assert.equal(await $('#reference').innerText(), 'Gravity');
  await $('#filter').selectOption('more');
  assert.ok((await $('#list button').count()) > 50);
  await $('#filter').selectOption('late');
  assert.equal(await $('#list button').count(), 454);
  await $('#filter').selectOption('early');
  assert.equal(await $('#list button').count(), 101);
  await $('#clear').click();
  await $('#search').fill('rubato');
  await $('#list [data-name="rubato"]').click();
  assert.equal(await $('#fit').inputValue(), 'contrast');
  assert.equal(await $('#stamp').textContent(), 'Gravity retained');
  assert.match(await $('#decision').innerText(), /Spread error.*0\.12/);
  await $('#clear').click();
  await $('#family').selectOption('marks');
  assert.equal(await $('#list button').count(), 322);
  await $('#search').fill('=');
  await $('#list [data-name="roman61"]').click();
  assert.match(await $('#name').textContent(), /=/);
  await $('#fit').selectOption('renew');
  const slider = $('#step');
  await slider.press('End');
  assert.equal(await slider.inputValue(), '7600');
  assert.match(await $('#tip').textContent(), /Finished/);
  await slider.press('Home');
  assert.equal(await slider.inputValue(), '100');
  assert.deepEqual(await $('.readout b').allTextContents(), ['0.04130', '0.04130']);
  await $('#plot').click({ position: { x: 300, y: 79 } });
  assert.ok(Number(await slider.inputValue()) > 100);
  await $('#inspect').click();
  assert.equal(await $('#tip').isVisible(), false);
  await $('#search').fill('not-in-the-archive');
  assert.equal(await $('#list button').count(), 0);
  assert.ok(await $('#next').isDisabled());
  await $('#clear').click();
  await $('#search').fill('samara');
  assert.equal(await $('#list button').count(), 1);
  await $('#fit').selectOption('extended-21');
  assert.equal(await slider.getAttribute('max'), '68800');
  const url = page.url();
  assert.match(url, /#samara\/extended-21$/);
  await page.reload();
  assert.equal(await $('#name').innerText(), 'Samara');
  assert.equal(await $('#fit').inputValue(), 'extended-21');
  await $('summary').click();
  assert.equal(await $('tbody tr').first().locator('td').last().textContent(), '68,800');
  for (const width of [1024, 900, 761, 760, 480, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const result = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      bad: [...document.querySelectorAll('article,.versus,table,.readout,figure')]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.nodeName + e.className),
      bounds: [...document.querySelectorAll('#chart text')].every(
        (e) => e.getBoundingClientRect().left >= 0 && e.getBoundingClientRect().right <= innerWidth
      ),
    }));
    assert.deepEqual(result, { width, bad: [], bounds: true });
    if (width === 390) await page.screenshot({ path: 'build/steps-small.png', fullPage: true });
  }
  await $('#search').fill('segue');
  const trials = await $('#fit option').evaluateAll((o) => o.map((x) => x.value));
  for (const trial of trials) {
    await $('#fit').selectOption(trial);
    assert.equal(await $('#fit').inputValue(), trial);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await $('#clear').click();
  await page.setViewportSize({ width: 1215, height: 940 });
  await $('#filter').selectOption('kept');
  const kept = await $('#list button').count();
  await $('#filter').selectOption('changed');
  assert.equal(kept + (await $('#list button').count()), 555);
  await $('#clear').click();
  await $('#next').click();
  const id = await $('#name').innerText();
  await $('#previous').click();
  assert.notEqual(id, await $('#name').innerText());
  assert.deepEqual(errors, []);
  console.log('555 curves, 454 later picks, every filter, slider, URL state and 8 widths checked');
} finally {
  await browser.close();
}
