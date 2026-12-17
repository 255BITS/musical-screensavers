import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

const scenes = {
  railway: [4, ['village', 'frost', 'swell', 'veil', 'draft', 'express']],
  hearth: [1, ['village', 'frost', 'veil', 'flame', 'kindle', 'draft']],
  wishes: [3.94, ['village', 'frost', 'swell', 'veil', 'kindle', 'draft']],
  illumination: [9.23, ['village', 'frost', 'swell', 'veil', 'bough', 'filament', 'lace']],
};
const browser = await launch();
try {
  process.env.MUSIC = '1';
  process.env.SEED = '713';
  for (const [name, [time, names]] of Object.entries(scenes)) {
    process.env.SCENE = name;
    const { page, errors } = await open(browser, 960, 540);
    const result = await page.evaluate((t) => window.preview.effects(t), time);
    console.log(name, result);
    assert.deepEqual(errors, []);
    assert.deepEqual(result.control, { changed: 0, error: 0 }, name + ' is unstable at identical timestamps');
    assert.deepEqual(
      result.layers.map((x) => x.name),
      names
    );
    for (const layer of result.layers) assert.ok(layer.changed > 0, name + ' has no visible ' + layer.name);
    await page.close();
  }
} finally {
  await browser.close();
}
