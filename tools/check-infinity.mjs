// The inlaid beetle and the prism now follow their own clocks. Repainting
// at one timestamp must hold the pose, and advancing must move the subject.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

delete process.env.FILM;
process.env.MUSIC = '1';
process.env.DATE = '2027-06-15';
for (const disable of [false, true]) {
  const browser = await launch({ disable });
  try {
    for (const name of ['mosaic', 'prism']) {
      process.env.SCENE = name;
      for (const [width, height, seed] of [
        [640, 360, 2067704634],
        [320, 508, 475],
        [872, 280, 891],
      ]) {
        process.env.SEED = String(seed);
        // Check the regular flight before the occasional extra flock.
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
            // Render the intervening wing beats. A multi-second jump makes
            // a poor stand-in for a flight that steers on every frame.
            let now = 0;
            function pixels(t) {
              while (now + 1 / 12 < t) p.draw((now += 1 / 12));
              now = t;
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
              const start = pixels(t),
                repeat = pixels(t),
                next = pixels(t + 0.57);
              // A beat moves a few feathers against a dark sky. Follow the
              // whole flight from one pose into the next as well.
              const later = pixels(t + 10.5);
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
                repaint: distance(start, repeat),
                beat: distance(start, next),
                travel: distance(start, later),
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
            'repaint / beat / motion / dimmest edge',
            samples
              .map(
                ({ repaint, beat, travel, edge }) =>
                  [repaint.toFixed(3), beat.toFixed(1), travel.toFixed(1), edge.toFixed(1)].join('/')
              )
              .join(' ')
          );
          for (const { gl, repaint, beat, travel, edge } of samples) {
            assert.equal(gl, !disable);
            assert.ok(beat > (name === 'mosaic' ? 5 : 0.5), 'no motion over a beat');
            assert.ok(travel > 5, 'frozen pattern');
            assert.ok(edge > 12, 'blank edge');
            assert.ok(repaint < 0.5 && repaint < Math.min(beat, travel) * 0.03, 'visible jump on repaint');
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
