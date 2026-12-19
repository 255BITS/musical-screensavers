// Draw the actual deforming wings against black with extra camera
// margin. Count both leads in a pair, allow distant followers to exit.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { attack } from './scene-score.mjs';

process.env.DATE = '2027-07-08';
process.env.MUSIC = '1';
const scene = (process.env.SCENE ||= 'manta');
const complete = { manta: [0, 1, 2], silks: [1], helix: [1, 2] }[scene];
assert.ok(complete, 'Use SCENE=manta, silks or helix');
delete process.env.FILM;
const browser = await launch();
const cases = [];
const chord =
  process.env.STRIKE === '1' ? Array.from({ length: 13 }, (_, i) => attack('chord', i - 3)) : null;
try {
  for (const ratio of (process.env.ASPECTS || '16:9 4:3 9:16').split(' ')) {
    const [w, h] = ratio.split(':').map(Number);
    const scale = Math.ceil(456 / Math.max(w, h));
    for (let i = 0; i < Number(process.env.SEEDS || 24); i++) {
      const seed = 101 + i;
      process.env.SEED = String(seed);
      const { page, errors } = await open(browser, w * scale, h * scale, process.argv[2]);
      try {
        const sample = await page.evaluate(
          ({ expected, complete, chord }) => {
            const canvas = document.querySelector('canvas');
            const gl = canvas.getContext('webgl2');
            const { width: w, height: h } = canvas;
            const data = new Uint8Array(w * h * 4);
            const results = [];
            for (let i = 0; i < 20; i++) {
              const time = 0.21 + i * 2.239;
              // The long jump between views clears the attack detector.
              // Hold the same pose and bring all three voices into play
              // through the independent meter clock, at 30 Hz.
              let scene;
              if (chord) {
                const music = window.testMusic;
                for (let tick = 0; tick <= 6 + (i % 7); tick++) {
                  window.testMusic = (t) => ({ ...music(t), packet: chord[tick] });
                  scene = window.preview.draw(time, undefined, time + tick / 30).scene;
                }
                window.testMusic = music;
              } else scene = window.preview.draw(time).scene;
              if (scene !== expected) throw Error(scene);
              const { kind, scale, pressure } = window.preview.silhouette();
              if (chord && !pressure.every((p) => p > 0))
                throw Error('Expected a chord at ' + time + ' got ' + pressure);
              // A plain helix and ribbons flowing in from the sides are
              // deliberately wider than the screen. Check the closed forms.
              if (!complete.includes(kind)) return [];
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
              if (gl.getError() || gl.isContextLost()) throw Error('Invalid silhouette');
              let left = w,
                right = -1,
                top = h,
                bottom = -1,
                pixels = 0;
              for (let y = 0, k = 0; y < h; y++)
                for (let x = 0; x < w; x++, k += 4) {
                  if (!(data[k] | data[k + 1] | data[k + 2])) continue;
                  pixels++;
                  left = Math.min(left, x);
                  right = Math.max(right, x);
                  top = Math.min(top, y);
                  bottom = Math.max(bottom, y);
                }
              const x = Math.max(1 - (2 * (left + 0.5)) / w, (2 * (right + 0.5)) / w - 1) / scale;
              const y = Math.max(1 - (2 * (top + 0.5)) / h, (2 * (bottom + 0.5)) / h - 1) / scale;
              results.push({ kind, time, x, y, area: pixels / (w * h * scale * scale) });
            }
            return results;
          },
          { expected: scene, complete, chord }
        );
        assert.deepEqual(errors, []);
        if (!sample.length) continue;
        for (const item of sample) cases.push({ ...item, seed, ratio });
        console.log(
          ratio,
          seed,
          sample[0].kind,
          Math.max(...sample.map((c) => c.x)).toFixed(3),
          Math.max(...sample.map((c) => c.y)).toFixed(3),
          Math.min(...sample.map((c) => c.area)).toFixed(3)
        );
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
const worst = (get) => cases.reduce((a, b) => (get(a) > get(b) ? a : b));
const extent = (c) => Math.max(c.x, c.y);
const clips = cases.filter((c) => extent(c) >= 1);
console.log(cases.length, 'views', clips.length, 'clipped', JSON.stringify(worst(extent)));
console.log('Smallest silhouette', JSON.stringify(worst((c) => -c.area)));
assert.deepEqual(new Set(cases.map((c) => c.kind)), new Set(complete));
assert.ok(cases.every((c) => c.area > 0));
assert.equal(clips.length, 0);
