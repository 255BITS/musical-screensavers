// Exercise the actual isosurface and camera. Hold each director's initial
// pose while driving the wax with deliberately sustained, loud inputs.
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { models } from '../tests/load.mjs';
import { lava } from '../src/radio/sculptures.js';
import { circulation } from '../src/radio/wax.js';

const point = new Vector3();
const summaries = Array.from({ length: 4 }, () => ({
  views: 0,
  extent: 0,
  clipped: 0,
  screen: 0,
  triangles: 0,
}));
for (let i = 1; i <= 96; i++) {
  const w = lava(models, Math.imul(i, 1413959) >>> 0);
  const body = w.scene.children.find((c) => c.field);
  const stats = summaries[circulation(w.design).course];
  for (const aspect of [16 / 9, 1, 9 / 16]) {
    w.camera.aspect = aspect;
    for (let tick = 0; tick < 20; tick++) {
      w.time = tick * 2.772 + 0.076 * i;
      const response = w.movement.response;
      for (const key of Object.keys(response))
        response[key].fill(Math.cos(0.317 * tick + 0.12 * key.length + 1.57 * i));
      response.punch.fill(0.8);
      w.meter.lightBands.fill(0.89);
      // Stress the boundary at full travel, including directions where
      // the sideways motion reinforces a bend in the circulating flow.
      w.stroke = {
        part(lane, depth, seat) {
          const angle = (seat - tick / 20) * Math.PI * 2 + 0.9 * depth + lane * 0.38;
          return tick % 5 ? (0.5 + 0.5 * Math.cos(angle)) ** 2 : 1;
        },
      };
      // The last update reads the motion state, builds the mesh and poses
      // the camera. Do not let interpolation overwrite the synthetic inputs.
      w.updates.at(-1)();
      const xyz = body.geometry.attributes.position.array;
      assert.ok(body.count > 0 && body.count * 3 <= xyz.length, 'empty or truncated mesh');
      let extent = 0,
        screen = 0;
      for (let j = 0; j < body.count * 3; j += 3) {
        point.fromArray(xyz, j);
        extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y), Math.abs(point.z));
        point.project(w.camera);
        screen = Math.max(screen, Math.abs(point.x), Math.abs(point.y));
      }
      stats.triangles = Math.max(stats.triangles, body.count / 3);
      stats.views++;
      stats.clipped += Number(screen >= 1);
      stats.screen = Math.max(stats.screen, screen);
      stats.extent = Math.max(stats.extent, extent);
    }
  }
  w.scene.traverse((v) => {
    v.geometry?.dispose();
    v.material?.dispose();
  });
}
console.table(summaries);
for (const row of summaries) {
  assert.ok(row.views > 0, 'missing circulation pattern');
  assert.ok(row.extent < 0.915, 'reached the edge of the isosurface grid');
  assert.ok(row.screen < 1, 'a drop went outside the frame');
}
