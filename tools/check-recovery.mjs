// Break the release viewer from outside and watch it recover: throw from a
// draw call, take the WebGL context away and give it back, then make Canvas
// fail too. The faults are injected before load, so the build has no hooks.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

const target = 'dist/midwinter-express/standalone.html';
function faults() {
  window.draws = 0;
  window.breakDraws = 0;
  window.breakPaper = false;
  const gl = window.WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = gl[name];
    gl[name] = function (...args) {
      if (window.breakDraws) {
        window.breakDraws--;
        throw Error('Injected scene failure');
      }
      window.draws++;
      return draw.apply(this, args);
    };
  }
  const paper = window.CanvasRenderingContext2D.prototype;
  const fill = paper.fillRect;
  window.fills = 0;
  paper.fillRect = function (...args) {
    if (window.breakPaper) throw Error('Injected Canvas failure');
    window.fills++;
    return fill.apply(this, args);
  };
}
const waitFor = (page, test, arg) => page.waitForFunction(test, arg, { timeout: 40000 });
// Another burst of pictures from whichever renderer counts under `key`.
async function moving(page, key) {
  await waitFor(page, ([key, past]) => window[key] > past + 200, [
    key,
    await page.evaluate((key) => window[key], key),
  ]);
  assert.ok((await page.screenshot()).length > 28000, 'Empty picture');
}

async function viewer(disable, check) {
  const browser = await launch({ disable });
  try {
    const messages = [],
      crashes = [];
    const { page } = await open(browser, 960, 540, target, async (page) => {
      page.on('console', (message) => messages.push(message.text()));
      page.on('pageerror', (error) => crashes.push(error.message));
      await page.addInitScript(faults);
    });
    await check(page, messages);
    assert.deepEqual(crashes, []);
  } finally {
    await browser.close();
  }
}

// A summer day opens the music gallery.
process.env.DATE = '2027-07-03';
await viewer(false, async (page, messages) => {
  const webgl = await page.evaluate(() => {
    window.original = document.querySelector('canvas');
    return !!window.original.getContext('webgl2');
  });
  if (!webgl) {
    console.log('GPU path NOT checked. This browser has no accelerated WebGL2.');
    process.exitCode = 1;
    return;
  }
  const original = () => page.evaluate(() => document.querySelector('canvas') === window.original);
  const skipped = () => messages.filter((m) => m.startsWith('Midwinter skips the scene'));
  const breakScene = async () => {
    const count = skipped().length;
    await page.evaluate(() => (window.breakDraws = 1));
    await waitFor(page, () => !window.breakDraws);
    await moving(page, 'draws');
    return skipped().length - count;
  };
  await moving(page, 'draws');
  assert.equal(await breakScene(), 1);
  assert.ok(await original(), 'One broken scene left WebGL');
  console.log('Skipped a broken scene and kept WebGL:', skipped()[0]);

  for (const round of [1, 2]) {
    await page.evaluate(() => {
      window.context = window.original.getContext('webgl2').getExtension('WEBGL_lose_context');
      window.context.loseContext();
    });
    await waitFor(page, () => document.querySelector('canvas') !== window.original);
    await moving(page, 'fills');
    await page.evaluate(() => window.context.restoreContext());
    await waitFor(page, () => document.querySelector('canvas') === window.original);
    await moving(page, 'draws');
    assert.equal(await page.evaluate(() => window.original.getContext('webgl2').getError()), 0);
    console.log('WebGL drawing resumed after context loss', round);
  }

  assert.equal(await breakScene(), 1);
  assert.ok(await original());
  await page.evaluate(() => (window.breakDraws = 1));
  await waitFor(page, () => document.querySelector('canvas') !== window.original);
  await moving(page, 'fills');
  console.log('A third broken scene within a minute fell back to Canvas.');
});

await viewer(true, async (page) => {
  await moving(page, 'fills');
  await page.evaluate(() => (window.breakPaper = true));
  await page.waitForTimeout(2500);
  await page.evaluate(() => (window.breakPaper = false));
  await moving(page, 'fills');
  console.log('Canvas drew again after failing for a while.');
});
