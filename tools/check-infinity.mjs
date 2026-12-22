// Hold the music, director, light and time still. The last and first
// coordinate charts must show the same picture, yet a half turn must not.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

delete process.env.FILM;
process.env.MUSIC = '1';
process.env.DATE = '2027-06-15';
for (const disable of [false, true]) {
  const browser = await launch({ disable });
  try {
    for (const name of ['julia', 'mosaic', 'prism', 'vault']) {
      process.env.SCENE = name;
      for (const [width, height, seed] of [
        [640, 360, 2067704634],
        [320, 508, 475],
        [872, 280, 891],
      ]) {
        process.env.SEED = String(seed);
        // The set piece keeps its own time, so leave it asleep: this is about
        // the pattern meeting itself.
        const { page, errors } = await open(browser, width, height, undefined, (page) =>
          page.addInitScript(() => (window.midwinterOmen = false))
        );
        try {
          const samples = await page.evaluate(() => {
            const p = window.preview,
              canvas = document.querySelector('canvas');
            const gl = canvas.getContext('webgl2'),
              w = canvas.width,
              h = canvas.height;
            function pixels(t, u) {
              window.testPassage = u;
              const { scene } = p.draw(t);
              if (scene !== window.testScene) throw Error('Wrong scene');
              if (!gl) return canvas.getContext('2d').getImageData(0, 0, w, h).data;
              const data = new Uint8Array(w * h * 4);
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
              if (gl.isContextLost() || gl.getError()) throw Error('Invalid gallery frame');
              return data;
            }
            const distance = (a, b) => {
              let total = 0;
              for (let i = 0; i < a.length; i += 4)
                for (let ch = 0; ch < 3; ch++) total += Math.abs(a[i + ch] - b[i + ch]);
              return total / (3 * w * h);
            };
            p.draw(0);
            return [2.8, 13.61, 34.5].map((t) => {
              // The Canvas mosaic carries its integer scroll count into
              // the tile identity. Compare just before and after rollover.
              const tile = !gl && window.testScene === 'mosaic';
              const end = pixels(t, tile ? 1 - 1e-8 : 1),
                start = pixels(t, tile ? 1 : 0);
              // The rose is continuous in radius, with no time rollover.
              const next = pixels(t + (window.testScene === 'prism' ? 0.57 : 0), 0.5);
              const edges = Array.from({ length: 4 }, (_, i) => {
                let sum = 0,
                  count = 0;
                for (let y = 0; y < h; y += 2)
                  for (let x = 0; x < w; x += 2) {
                    if ([x / w, 1 - x / w, y / h, 1 - y / h][i] > 0.083) continue;
                    const k = (y * w + x) * 4;
                    sum += Math.max(start[k], start[k + 1], start[k + 2]);
                    count++;
                  }
                return sum / count;
              });
              return {
                gl: !!gl,
                seam: distance(end, start),
                travel: distance(start, next),
                edge: Math.min(...edges),
              };
            });
          });
          assert.deepEqual(errors, []);
          console.log(
            disable ? 'Canvas' : 'WebGL',
            name,
            width,
            height,
            'join / motion / dimmest edge',
            samples
              .map(
                ({ seam, travel, edge }) => seam.toFixed(3) + '/' + travel.toFixed(1) + '/' + edge.toFixed(1)
              )
              .join(' ')
          );
          for (const { gl, seam, travel, edge } of samples) {
            assert.equal(gl, !disable);
            assert.ok(travel > 5, 'frozen pattern');
            assert.ok(edge > 12, 'blank edge');
            assert.ok(seam < 0.5 && seam < travel * 0.03, 'visible jump at the join');
          }
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}
