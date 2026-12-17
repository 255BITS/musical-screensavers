import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

const scenes = {
  railway: [4, ['village', 'frost', 'swell', 'veil', 'draft', 'express', 'lace']],
  hearth: [1, ['village', 'frost', 'veil', 'flame', 'kindle', 'draft']],
  wishes: [3.94, ['village', 'frost', 'swell', 'veil', 'kindle', 'draft', 'lace']],
  illumination: [9.23, ['village', 'frost', 'swell', 'veil', 'bough', 'filament', 'lace']],
};
const browser = await launch();
try {
  process.env.MUSIC = '1';
  process.env.SEED = '713';
  for (const [name, [time, names]] of Object.entries(scenes)) {
    process.env.SCENE = name;
    const { page, errors } = await open(browser, 960, 540);
    const result = await page.evaluate((t) => {
      const p = window.preview;
      const first = p.effects(t);
      // Rail and lake greetings arrive at a different time on every visit.
      // Isolate lace while the pen is actually writing and test the other
      // fields with an unobscured view of the scene.
      const at = p.draw(t).title?.writingAt;
      if (at !== undefined) {
        const { title } = p.draw(at);
        if (!(title.reveal > 0.34 && title.reveal < 0.87)) throw Error('Missed the particle writing');
        const during = p.effects(at);
        first.layers[first.layers.length - 1] = during.layers.at(-1);
        first.control.changed += during.control.changed;
        first.control.error += during.control.error;
      }
      const gl = document.querySelector('canvas').getContext('webgl2');
      if (gl.isContextLost() || gl.getError()) throw Error('WebGL error during layer checks');
      return first;
    }, time);
    console.log(name, result);
    assert.deepEqual(errors, []);
    assert.deepEqual(result.control, { changed: 0, error: 0 }, name + ' is unstable at identical timestamps');
    assert.ok(result.transient.changed > 500, name + ' has no visible musical accent');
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
