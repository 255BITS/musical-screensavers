import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

const width = 960,
  height = 540;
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
    const { page, errors } = await open(browser, width, height);
    const result = await page.evaluate((t) => {
      const p = window.preview;
      const first = p.effects(t, true);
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
    // Same music and timing with only the attack muted. Leave room for
    // small backend differences and the moving branches on the tree.
    const pixels = width * height;
    assert.ok(result.transient.changed > 500, name + ' has no visible musical accent');
    assert.ok(result.transient.changed < pixels * 0.3, name + ' lights too much of the frame on a beat');
    assert.ok(result.transient.error < pixels * 12, name + ' has excessive total color change on a beat');
    assert.deepEqual(result.lamps.steady, { changed: 0, error: 0 }, name + ' flashed steady lights');
    if (name === 'railway' || name === 'wishes') {
      assert.ok(result.lamps.house.changed > 50, name + ' has no musical windows');
    }
    if (name === 'railway') assert.ok(result.lamps.coach.changed > 50, 'missing carriage lights');
    else assert.equal(result.lamps.coach.changed, 0, name + ' has carriage lighting away from the train');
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
