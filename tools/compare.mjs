import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { fields } from '../src/radio/catalog.js';
import { catalog } from '../src/holidays/catalog.js';
const names = process.argv.slice(2);
const browser = await launch();
try {
  const { page, errors } = await open(browser, 640, 360);
  const { gpu, results } = await page.evaluate(
    (names) => {
      const p = window.preview;
      return {
        gpu: p.gpu,
        results: [0, 2.836, 8.629].map((t) => {
          p.draw(t, { bass: 0.819, mid: 0.462, high: 0.675, level: 0.816, beat: 0.37, edge: 0.089 });
          return p.compare(names);
        }),
      };
    },
    names.length
      ? names
      : [
          'bough',
          'filament',
          'frost',
          'veil',
          'swell',
          'flame',
          'drowse',
          'express',
          'village',
          'kindle',
          'lace',
          'draft',
          ...Object.values(catalog).flatMap(({ fields }) => fields),
          ...fields,
        ]
  );
  console.log(gpu, results);
  assert.equal(errors.length, 0);
  for (const { delta, name } of results.flat()) {
    assert.ok(Number.isFinite(delta) && delta < 0.00005, name + ' GPU deviation ' + delta);
  }
} finally {
  await browser.close();
}
