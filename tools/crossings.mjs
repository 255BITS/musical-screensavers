// Compare the actual two moving views at the midpoint, not frozen
// endpoints. A conventional dissolve has one coefficient for every pixel.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { instruments } from '../src/transitions/direction.js';

delete process.env.FILM;
delete process.env.SCENE;
process.env.SEED = '16579'; // Overture picks Hearth then Railway on Christmas Eve.
process.env.MUSIC = '1';
process.env.DATE = '2027-07-04';
const file = process.argv[2] || 'build/qa/index.html';

async function verify(browser, canvas) {
  const { page, errors } = await open(browser, 640, 360, file);
  try {
    await page.evaluate((canvas) => {
      const surface = document.querySelector('canvas');
      const gl = surface.getContext('webgl2');
      if (Boolean(gl) === canvas) throw Error('Unexpected renderer');
      window.snap = () => {
        if (document.querySelector('canvas') !== surface) throw Error('Replaced drawing surface');
        const { width, height } = surface;
        if (!gl) return surface.getContext('2d').getImageData(0, 0, width, height).data;
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.isContextLost() || gl.getError()) throw Error('GPU error');
        return pixels;
      };
      window.diff = (a, b) => {
        let n = 0;
        for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]);
        return (n * 4) / (3 * a.length);
      };
      window.position = 5;
    }, canvas);
    for (const kind of instruments) {
      const data = await page.evaluate(
        ({ kind, dense, canvas }) => {
          const p = window.preview;
          const start = window.position;
          const before = p.draw(start);
          const old = window.snap();
          window.testTransition = kind;
          p.music();
          const opening = p.draw(start);
          const first = window.snap();
          if (before.scene === opening.scene || opening.transition !== kind)
            throw Error('Lost cue for ' + kind);
          const span = opening.duration;
          const half = start + span * 0.51;
          // Exercise the first real display tick. When little coverage is
          // due, the renderer uses this tick to upload a cold scene.
          const early = p.draw(start + 1 / 30);
          if (early.transition !== kind || early.route[0] <= 0) throw Error('Lost the opening tick');
          let previous = old,
            peakFlash = 0,
            peakStep = 0;
          function observe(bytes) {
            if (!dense) return;
            let change = 0;
            for (let i = 0; i < bytes.length; i += 4) {
              change +=
                (bytes[i] - previous[i]) * 0.21 +
                (bytes[i + 1] - previous[i + 1]) * 0.72 +
                (bytes[i + 2] - previous[i + 2]) * 0.07;
            }
            peakFlash = Math.max(peakFlash, (Math.abs(change) * 4) / bytes.length);
            peakStep = Math.max(peakStep, window.diff(previous, bytes));
            previous = bytes;
          }
          if (dense) {
            observe(first);
            observe(window.snap());
            for (let i = 2; i < 0.51 * span * 30; i++) {
              p.draw(start + i / 30);
              observe(window.snap());
            }
          } else p.draw(start + span * 0.28);
          window.testPlates = true;
          const center = p.draw(half);
          const result = window.snap();
          observe(result);
          const [a, b] = p.plates();
          window.testPlates = false;
          if (result.length !== a.length || result.length !== b.length)
            throw Error('Plate dimensions changed');
          let all = 0,
            departing = 0,
            incoming = 0,
            cov = 0,
            variance = 0,
            total = 0;
          for (let j = 0; j < result.length; j += 4) {
            let delta = 0,
              x = 0,
              y = 0;
            for (let k = 0; k < 3; k++) {
              const d = b[j + k] - a[j + k],
                u = result[j + k] - a[j + k];
              delta += Math.abs(d);
              x += Math.abs(u);
              y += Math.abs(d - u);
              cov += d * u;
              variance += d * d;
              total += u * u;
            }
            if (delta < 75) continue;
            all++;
            if (x < delta * 0.21) departing++;
            if (y < delta * 0.21) incoming++;
          }
          const residual = Math.sqrt(Math.max(0, (total - (cov * cov) / variance) / variance));
          // Several WebGL scenes accumulate detail on each draw. Check the
          // compositor against the exact images it used, including the
          // opening route (normally skipped while the next scene uploads).
          let entrance;
          if (canvas) entrance = window.diff(old, first);
          else {
            p.recompose(opening.route);
            entrance = window.diff(a, window.snap());
          }
          const repeat = () => (canvas ? p.draw(half).route : p.recompose());
          if (String(center.route) !== String(repeat())) throw Error('Moved on a repeated timestamp');
          const frozen = window.snap();
          const stable = window.diff(result, frozen);
          // Isolate the relay on this exact shot, timestamp and music.
          window.testNoRelay = true;
          repeat();
          const unlit = window.snap();
          delete window.testNoRelay;
          let relayed = 0;
          for (let j = 0; j < unlit.length; j += 4) {
            const delta =
              Math.abs(frozen[j] - unlit[j]) +
              Math.abs(frozen[j + 1] - unlit[j + 1]) +
              Math.abs(frozen[j + 2] - unlit[j + 2]);
            if (delta > 12) relayed++;
          }
          if (dense) {
            for (let i = Math.ceil(0.51 * span * 30); i < span * 30; i++) {
              p.draw(start + i / 30);
              observe(window.snap());
            }
          } else p.draw(start + span * 0.86);
          const last = p.draw(start + span - 1e-6);
          const almost = window.snap();
          const finalPlate = canvas ? null : p.plates()[1];
          const end = p.draw(start + span + 1e-6);
          observe(almost);
          const settled = window.snap();
          observe(settled);
          const exit = window.diff(almost, finalPlate ?? settled);
          window.position = start + 4.5;
          return {
            kind,
            ...(dense ? { peakFlash, peakStep } : {}),
            from: before.scene,
            to: end.scene,
            entrance,
            exit,
            stable,
            relayed,
            residual,
            pixels: all,
            outgoing: departing / all,
            incoming: incoming / all,
            first: opening.route[0],
            center: center.route[0],
            last: last.route?.[0],
            finished: !end.transition && end.layers === 1,
          };
        },
        { kind, dense: process.env.DENSE === '1', canvas }
      );
      console.log(
        canvas ? 'Canvas' : 'WebGL',
        JSON.stringify(data, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v))
      );
      assert.deepEqual(errors, []);
      if (process.env.DENSE === '1') {
        // Keep large-scale brightness changes below 5% of range per
        // tick, allowing considerably more contrast in moving detail.
        assert.ok(data.peakFlash < 255 * 0.05, kind + ' whole-frame flash');
        assert.ok(data.peakStep < 255 * 0.2, kind + ' abrupt change in detail');
      }
      assert.ok(data.finished && data.first === 0 && data.last > 0.9999);
      assert.ok(data.center > 0.17 && data.center < 0.84);
      assert.ok(data.entrance < 0.3 && data.exit < 0.3, kind + ' endpoint discontinuity');
      assert.ok(data.stable < 0.005, kind + ' flickered on a frozen frame');
      assert.ok(data.relayed > 48, kind + ' light relay missing from the composition');
      assert.ok(data.pixels > 4800, kind + ' insufficient contrast to measure');
      assert.ok(
        data.outgoing > 0.055 && data.incoming > 0.055,
        kind + ' did not retain detail from both views'
      );
      assert.ok(data.residual > 0.16, kind + ' too close to a flat dissolve');
    }
    const queue = await page.evaluate(() => {
      const p = window.preview;
      delete window.testTransition;
      const t = window.position;
      p.draw(t);
      p.music();
      const first = p.draw(t + 0.01);
      for (let k = 0; k < 3; k++) p.music();
      const hold = p.draw(t + 0.69);
      const second = p.draw(t + 1.4);
      const end = p.draw(t + 2.9);
      return [
        first.scene,
        hold.scene,
        second.scene,
        end.scene,
        end.layers,
        first.transition,
        second.transition,
      ];
    });
    assert.equal(queue[0], queue[1]);
    assert.notEqual(queue[1], queue[2]);
    assert.equal(queue[2], queue[3]);
    assert.equal(queue[4], 1);
    assert.notEqual(queue[5], queue[6]);
    await page.clock.setFixedTime(new Date(2026, 11, 21, 13));
    await page.reload();
    await page.evaluate(() => window.preview.draw(3.4));
    await page.keyboard.press('y');
    const handoff = await page.evaluate(() => window.preview.draw(3.5));
    assert.equal(handoff.edition, 'music');
    assert.ok(instruments.includes(handoff.transition));
    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => window.preview.resize());
    const at = await page.evaluate(() => window.preview.draw(4.41));
    assert.equal(at.transition, handoff.transition);
    await page.clock.setFixedTime(new Date(2026, 11, 25, 9));
    const final = await page.evaluate(() => window.preview.draw(5.52));
    assert.equal(final.edition, 'music');
    assert.equal(final.transition, undefined);
    assert.deepEqual(errors, []);
    if (canvas) return;
    // Let midnight interrupt a live hearth-to-railway crossing. The clock
    // changes while both moving images are still visible. There is no
    // title on this frame, so the first new frame should match it.
    await page.clock.setFixedTime(new Date(2026, 11, 24, 23, 59, 59));
    await page.reload();
    const cut = await page.evaluate(() => {
      const p = window.preview;
      const start = p.draw(0);
      const first = p.draw(54);
      const gl = document.querySelector('canvas').getContext('webgl2');
      window.snap = () => {
        const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
        const pixels = new Uint8Array(4 * w * h);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.getError() || gl.isContextLost()) throw Error('Graphics failure');
        return pixels;
      };
      window.at = 54 + 0.43 * first.duration;
      const middle = p.draw(window.at);
      window.midImage = window.snap();
      return [start.scene, middle.scene, middle.transition];
    });
    assert.deepEqual(cut.slice(0, 2), ['hearth', 'railway']);
    assert.ok(instruments.includes(cut[2]));
    await page.clock.setFixedTime(new Date(2026, 11, 25, 0, 0, 0));
    const day = await page.evaluate(() => {
      const first = window.preview.draw(window.at);
      const after = window.snap();
      const delta = after.reduce((s, v, i) => s + Math.abs(v - window.midImage[i]), 0);
      const last = window.preview.draw(window.at + 1.8);
      return [first.scene, first.transition, (delta * 4) / (after.length * 3), last.transition];
    });
    assert.equal(day[0], 'musicbox');
    assert.ok(instruments.includes(day[1]));
    assert.ok(day[2] < 0.3, 'Midnight cut through the previous transition ' + day[2]);
    assert.equal(day[3], undefined);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
for (const canvas of [false, true]) {
  const browser = await launch({ disable: canvas });
  try {
    await verify(browser, canvas);
  } finally {
    await browser.close();
  }
}
console.log('All twelve spatial crossings, both renderers, Y buffering, resize and holiday handoff passed.');
