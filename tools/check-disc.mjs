// On either side of the projected shadow center sample equal impact
// parameters, well inside the rim. Only the near side should contain gas.
// A circular mask over the gas would extinguish both samples. Isolate
// the disc while the foreground dragons cross it. Keep the moving lens.
import { PerspectiveCamera, Vector3 } from 'three';
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

delete process.env.FILM;
process.env.DATE = '2027-06-16';
process.env.MUSIC = '1';
process.env.SCENE = 'pulsar';
const browser = await launch();
try {
  for (const seed of [709, 6709, 1130317]) {
    process.env.SEED = String(seed);
    const { page, errors } = await open(browser, 768, 432, process.env.FILE);
    try {
      for (const t of [1, 2, 3, 5, 7, 9, 10, 13, 16, 19, 21, 24, 30, 38, 44]) {
        const { eye, direction: v, scene, fov, orientation } = await page.evaluate((t) => {
          window.testMute = ['dragons'];
          return window.preview.draw(t);
        }, t);
        assert.equal(scene, 'pulsar');
        const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 230);
        camera.position.fromArray(eye);
        camera.quaternion.fromArray(orientation);
        camera.updateMatrixWorld();
        const up = new Vector3(eye[0] - 0.82 * v[4], eye[1], 0).normalize();
        const axis = camera.position.clone().normalize();
        up.addScaledVector(axis, -up.dot(axis)).normalize();
        const right = new Vector3().crossVectors(up, axis);
        const paths = [1, -1].map((sign) => {
          const points = [];
          for (let i = 0; i < 32; i++) {
            for (let j = -4; j <= 4; j++) {
              const point = up
                .clone()
                .multiplyScalar(sign * (0.26 + 0.028 * i))
                .addScaledVector(right, j * 0.064);
              const { x, y } = point.project(camera);
              points.push([(1 + x) * 0.5, (1 + y) * 0.5]);
            }
          }
          return points;
        });
        const [back, front] = await page.evaluate(
          ({ t, paths }) => {
            const canvas = document.querySelector('canvas'),
              gl = canvas.getContext('webgl2');
            const w = canvas.width,
              h = canvas.height;
            window.preview.draw(t);
            if (!gl) throw Error('Pulsar needs WebGL2 for the shadow check');
            const pixels = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            if (gl.isContextLost() || gl.getError()) throw Error('Unusable readback');
            return paths.map((points) => {
              const values = points.map(([x, y]) => {
                const k = 4 * (Math.floor(x * w) + Math.floor(y * h) * w);
                return (pixels[k] + pixels[k + 1] + pixels[k + 2]) / 3;
              });
              return values.sort((a, b) => a - b)[Math.floor(0.88 * values.length)];
            });
          },
          { t, paths }
        );
        console.log(seed, t, 'inner shadow / near gas', Math.round(back), Math.round(front));
        assert.ok(back < 88 && front > back + 49, 'missing disk or overexposed shadow');
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
