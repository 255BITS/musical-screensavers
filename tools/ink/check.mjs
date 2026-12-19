import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { launch } from '../browser.mjs';

const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 940 } });
  const errors = [];
  const file = pathToFileURL('build/ink.html').href;
  page.on('pageerror', (err) => errors.push(String(err).slice(0, 100)));
  page.on('request', (r) => {
    if (r.url() !== file) errors.push(r.url().slice(0, 90));
  });
  await page.goto(file);
  assert.deepEqual(errors, []);
  const canvases = page.locator('#pair canvas');
  const views = page.locator('#pair select');
  const marks = page.locator('#marks button');
  const count = await marks.count();
  if (!process.argv.includes('--partial')) assert.equal(count, 16);
  const read = () =>
    canvases.evaluateAll((cs) =>
      cs.map((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let heat = 0,
          ink = 0,
          sum = 0;
        for (let j = 0; j < d.length; j += 4) {
          if (d[j + 3] > 128) {
            if (d[j + 1] < 140 && d[j] > 225) heat++;
            else ink++;
          }
          sum = (sum + (j + 1) * d[j + 3]) >>> 0;
        }
        return [heat, ink, sum];
      })
    );
  const start = await read();
  assert.ok(start[0][0] > 300 && start[1][0] === 0);
  const measure = page.locator('[data-k=coverage]');
  assert.deepEqual(await measure.allTextContents(), ['73.75%', '100.00%']);
  await page.screenshot({ path: 'build/ink.png' });
  await page.locator('#audit').click();
  assert.equal((await read())[0][0], 0);
  await page.locator('#audit').click();
  assert.deepEqual(await read(), start);
  await page.locator('#lens').click();
  const middle = await read();
  assert.notDeepEqual(middle, start);
  await canvases.first().press('ArrowDown');
  const moved = await read();
  for (let j = 0; j < 2; j++) assert.notDeepEqual(moved[j], middle[j]);
  await canvases.first().press('Escape');
  assert.deepEqual(await read(), start);
  await canvases.last().click({ position: { x: 120, y: 110 } });
  assert.equal(await page.locator('#lens').getAttribute('aria-pressed'), 'true');
  const offCentre = await read();
  for (let i = 0; i < 2; i++) assert.notDeepEqual(offCentre[i], middle[i]);
  await canvases.last().press('Escape');
  assert.deepEqual(await read(), start);
  await page.locator('#crowd').click();
  const crowded = await read();
  assert.ok(crowded[0][0] > 0 && crowded[1][0] > 0);
  await page.locator('#audit').click();
  assert.deepEqual(await read(), start);
  let tested = 0;
  for (let m = 0; m < count; m++) {
    await marks.nth(m).click();
    const checks = new Set();
    const modes = await views.first().locator('option').count();
    let qualified = 0;
    for (let j = 0; j < modes; j++) {
      if (
        await views
          .first()
          .locator('option')
          .nth(j)
          .evaluate((o) => o.disabled)
      ) {
        assert.match(await page.locator('#omitted').textContent(), /did not qualify/);
        continue;
      }
      qualified++;
      tested++;
      await views.first().selectOption({ index: j });
      await views.last().selectOption({ index: j });
      assert.match(await page.locator('.intro').textContent(), /same weights/);
      const [a, b] = await read();
      assert.ok(a[1] + a[0] > 1000);
      assert.equal(a[2], b[2]);
      checks.add(a[2]);
    }
    assert.ok(qualified >= 2 && checks.size >= qualified - 1);
  }
  await page.locator('#reset').click();
  assert.deepEqual(await read(), start);
  const replay = page.locator('#trace');
  if (await replay.isVisible()) {
    const step = replay.locator('#step');
    const labels = replay.locator('.count');
    const devices = replay.locator('.machines button');
    const total = await devices.count();
    assert.ok(total > 0);
    for (let i = 0; i < total; i++) {
      await devices.nth(i).click();
      assert.equal(await devices.nth(i).getAttribute('aria-pressed'), 'true');
      await step.press('Home');
      assert.equal(await step.inputValue(), '0');
      const startRows = await labels.allTextContents();
      await step.press('ArrowRight');
      assert.match(await replay.locator('#when').innerText(), /Step 400 /);
      assert.notDeepEqual(await labels.allTextContents(), startRows);
      assert.equal(await replay.locator('.count .below').first().innerText(), 'Lower 0');
      await step.press('End');
      assert.equal(await step.inputValue(), await step.getAttribute('max'));
      assert.match(await replay.locator('#when').innerText(), /7,600/);
      const finalRows = await labels.allTextContents();
      const jump = replay.locator('.pickstep').last();
      await jump.click();
      assert.equal(await jump.getAttribute('aria-pressed'), 'true');
      if (!i) {
        assert.match(await replay.locator('#when').innerText(), /5,700/);
        assert.match(await labels.last().textContent(), /Upper 995Lower 1,024/);
        await replay
          .locator('svg')
          .first()
          .click({ position: { x: 2, y: 10 } });
        assert.equal(await step.inputValue(), '0');
      }
      await step.press('End');
      const right = replay.locator('select').last();
      for (const choice of ['local-balance', 'transverse', 'relief', 'balance']) {
        await right.selectOption(choice);
        if (choice === 'relief') assert.equal(await labels.last().textContent(), finalRows[0]);
      }
      assert.deepEqual(await labels.allTextContents(), finalRows);
      await replay.locator('#run').click();
      assert.equal(await replay.locator('#run').innerText(), 'Pause');
      await page.waitForFunction(() => document.querySelector('#step').valueAsNumber >= 1);
      await step.press('End');
      assert.equal(await replay.locator('#run').innerText(), 'Play');
      assert.deepEqual(await labels.allTextContents(), finalRows);
    }
    await devices.first().click();
    await replay.screenshot({ path: 'build/ink-trace.png' });
    const repeated = page.locator('#streams');
    if (await repeated.isVisible()) {
      const sample = repeated.locator('tbody tr').first();
      if (!process.argv.includes('--partial')) assert.equal(await repeated.locator('tbody tr').count(), 8);
      assert.deepEqual(await sample.locator('th,td').allTextContents(), ['1729', '12', '41', '995', '1,017']);
      await repeated.locator('#follow').click();
      await step.press('Home');
      await step.press('ArrowRight');
      assert.equal(await sample.locator('td').first().textContent(), '0');
      assert.match(await repeated.locator('caption').textContent(), /step 400/);
      await repeated.locator('#pick').click();
      assert.equal(await sample.locator('td').first().textContent(), '12');
      await repeated.screenshot({ path: 'build/ink-streams.png' });
    } else if (!process.argv.includes('--partial')) {
      throw Error('Missing repeated trials');
    }
  } else if (!process.argv.includes('--partial')) {
    throw Error('Missing equality replay');
  }
  for (const width of [1080, 900, 768, 620, 430, 375, 320]) {
    await page.setViewportSize({ width, height: 890 });
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('article,.result,.plan,#marks,#streams')].every(
            (n) => n.scrollWidth <= n.clientWidth + 1
          )
      ),
      String(width)
    );
    if (width === 375) await page.screenshot({ path: 'build/ink-phone.png' });
  }
  assert.deepEqual(errors, []);
  console.log('Compared', tested, 'frozen marks, linked focus, gaps, reset and 7 display widths offline');
} finally {
  await browser.close();
}
