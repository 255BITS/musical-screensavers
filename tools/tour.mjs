// Exercise the real scene selector, dissolves and revisits. Advance the
// simulation clock in large increments to revisit each world several times.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';

process.env.MUSIC = '1';
process.env.SEED = '713';
delete process.env.SCENE;
delete process.env.FILM;
const browser = await launch();
try {
  const { page, errors } = await open(browser, 640, 360);
  const result = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const visits = [];
    const counts = { wishes: 0, hearth: 0, railway: 0, illumination: 0 };
    const warm = [];
    let visit, inventory;
    for (let t = 0; t < 930; ) {
      const f = window.preview.draw(t);
      if (f.visits !== visits.length) {
        counts[f.scene]++;
        visit = {
          scene: f.scene,
          blend: f.blend,
          train: f.train,
          side: f.title?.side,
          start: t,
          titleSeen: false,
          layout: f.site,
          gesture: f.cat?.action,
          words: f.title?.words,
          shot: f.shot,
          wake: 0,
          peak: 0,
          maxDistance: 0,
          minDistance: 1e3,
        };
        visits.push(visit);
        if (Object.values(counts).every((n) => n >= 3)) break;
      }
      if (!f.eye.every(Number.isFinite) || !f.site.every(Number.isFinite) || f.triangles <= 0)
        throw Error('Invalid world at ' + t);
      if (visit.scene !== f.scene || !(f.blend >= 0 && f.blend <= 1)) throw Error('Invalid cut at ' + t);
      const r = Math.hypot(f.eye[0], f.eye[2]);
      visit.maxDistance = Math.max(r, visit.maxDistance);
      visit.minDistance = Math.min(r, visit.minDistance);
      if (f.cat) {
        visit.peak = Math.max(visit.peak, f.cat.jaw);
        visit.wake = Math.max(visit.wake, f.cat.up);
      }
      if (f.title?.reveal > 1 && f.title.fade > 0.99) visit.titleSeen = true;
      if (f.visits >= 6 && f.blend === 0) {
        const current = window.preview.inventory().join(',');
        if (inventory && current !== inventory) throw Error('Geometry was rebuilt between visits');
        inventory = current;
        warm.push([f.geometries - f.shown, f.textures, f.geometries]);
      }
      t += f.scene === 'hearth' ? 0.5 : 2;
    }
    return { visits, counts, warm, glError: gl.getError() };
  });
  assert.deepEqual(errors, []);
  const { visits, counts, warm, glError } = result;
  console.log('Visits', counts, 'geometry overhead, textures, uploads', new Set(warm.map(String)));
  assert.equal(glError, 0);
  assert.ok(Object.values(counts).every((n) => n >= 3));
  assert.equal(new Set(visits.slice(0, 4).map((v) => v.scene)).size, 4);
  assert.ok(warm.length > 0);
  // Exhaust and snow should reuse the same buffers when a scene comes back.
  for (let i = 0; i < 2; i++) {
    const values = warm.map((pair) => pair[i]);
    assert.ok(Math.max(...values) - Math.min(...values) <= 2, 'growing GPU resource count');
  }
  const last = {};
  for (const v of visits.slice(0, -1)) {
    const previous = last[v.scene];
    if (v.start) assert.equal(v.blend, 1);
    if (previous) {
      assert.deepEqual(v.layout, previous.layout);
      assert.notDeepEqual(v.shot, previous.shot);
      if (v.words) assert.notEqual(v.words, previous.words);
    }
    if (v.words) assert.ok(v.titleSeen, v.scene + ' missed the greeting');
    if (v.scene === 'railway' && previous) {
      assert.notEqual(v.train.finish, previous.train.finish);
      assert.notEqual(v.train.style, previous.train.style);
    }
    if (v.scene === 'illumination') {
      assert.ok(v.titleSeen && v.maxDistance - v.minDistance > 3);
      if (previous) assert.equal(v.side, -previous.side);
    }
    if (v.scene === 'hearth') {
      assert.ok(v.wake > 0.41, 'cat never woke');
      if (v.gesture === 'yawn') assert.ok(v.peak > 0.62, 'missed the yawn');
      if (previous) assert.notEqual(v.gesture, previous.gesture);
    }
    last[v.scene] = v;
  }
  console.log('Rendered', visits.length, 'visits over', visits.at(-1).start, 'simulated seconds.');
} finally {
  await browser.close();
}
