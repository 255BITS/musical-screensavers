import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { instruments } from '../../src/transitions/direction.js';
import { names } from '../../src/radio/catalog.js';
import { launch } from '../browser.mjs';

for (const disable of [false, true]) {
  const browser = await launch({ disable });
  const page = await browser.newPage({ viewport: { width: 1332, height: 800 } });
  const url = pathToFileURL('build/crossings-lab.html').href;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160));
  });
  page.on('request', (r) => {
    if (r.url() !== url && !r.url().startsWith('data:'))
      errors.push('Unexpected request ' + r.url().slice(0, 90));
  });
  page.on('crash', () => errors.push('Tab crashed'));
  const ready = () => page.waitForFunction(() => !document.querySelector('#play').disabled);
  try {
    await page.addInitScript(() => {
      // Observe playback even when the test browser mutes device output.
      const AudioElement = window.Audio;
      window.Audio = class extends AudioElement {
        constructor(...args) {
          super(...args);
          window.studyAudio = this;
        }
      };
    });
    await page.goto(url);
    await ready();
    assert.equal(await page.locator('#from option').count(), names.length);
    assert.equal(await page.locator('#style option').count(), 1 + instruments.length);
    assert.equal(await page.locator('#music option').count(), 4);
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.studyAudio.muted), true);
    for (const [width, height] of [
      [1332, 800],
      [768, 1024],
      [390, 844],
      [320, 570],
    ]) {
      await page.setViewportSize({ width, height });
      const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 0, 'Page overflows at ' + width + 'px by ' + overflow);
    }
    await page.setViewportSize({ width: 1332, height: 800 });
    const inspect = () =>
      page.evaluate(() => {
        const slider = document.querySelector('#position');
        const readers = Array.from(document.querySelectorAll('#left,#right'), (c) => {
          const gl = c.getContext('webgl2');
          return {
            gl: !!gl,
            read: () => {
              if (!gl) return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
              const pixels = new Uint8Array(c.width * c.height * 4);
              gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
              if (gl.getError()) throw Error('Unreadable WebGL buffer');
              return pixels;
            },
          };
        });
        function at(n) {
          slider.value = String(n);
          slider.dispatchEvent(new Event('input'));
          return readers.map((r) => r.read());
        }
        function delta(a, b) {
          let d = 0;
          for (let i = 0; i < a.length; i += 28)
            d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
          return (d * 28) / (3 * a.length);
        }
        const start = at(0);
        const mid = at(38);
        const peak = Math.max(delta(...mid), ...[21, 53, 66].map((i) => delta(...at(i))));
        const end = at(90);
        const repeat = at(38);
        let fingerprint = 0;
        for (let i = 0; i < mid[0].length; i += 28)
          fingerprint = Math.imul(fingerprint ^ mid[0][i], 16777619);
        return {
          start: delta(...start),
          end: delta(...end),
          contrast: delta(start[0], end[0]),
          repeat: Math.max(...repeat.map((b, i) => delta(b, mid[i]))),
          peak,
          device: readers.every((r) => r.gl) ? 'webgl' : readers.every((r) => !r.gl) ? 'canvas' : 'mixed',
          fingerprint,
        };
      });
    const signal = [];
    for (const kind of instruments) {
      await page.selectOption('#style', kind);
      await ready();
      const p = await inspect();
      const info = kind + ' ' + JSON.stringify(p);
      assert.equal(p.device, disable ? 'canvas' : 'webgl', info);
      assert.ok(p.start < 0.01 && p.end < 0.01 && p.contrast > 6 && p.repeat < 0.01 && p.peak > 0.04, info);
      signal.push(p.peak);
    }
    const last = await inspect();
    await page.click('#take');
    await ready();
    assert.notEqual((await inspect()).fingerprint, last.fingerprint);
    await page.selectOption('#style', '');
    await ready();
    assert.match(await page.locator('#style option:checked').textContent(), /^Auto · /);
    const pair = async () => [await page.inputValue('#from'), await page.inputValue('#to')];
    const initial = await pair();
    await page.click('#swap');
    await ready();
    assert.deepEqual(await pair(), [initial[1], initial[0]]);
    await page.selectOption('#from', initial[0]);
    await ready();
    assert.deepEqual(await pair(), initial);
    // Decode the entire collection, including pairs changed in quick succession.
    for (const name of names) {
      await page.selectOption('#to', name);
      await ready();
      assert.notEqual(await page.inputValue('#from'), await page.inputValue('#to'));
      assert.match(await page.locator('#status').textContent(), /Variation 2/);
    }
    for (const n of ['0', '1', '2', '3']) {
      await page.selectOption('#music', n);
      await ready();
      const quiet = n === '3';
      assert.equal(await page.isDisabled('#sound'), quiet);
      if (!quiet) {
        await page.waitForFunction(() => window.studyAudio.readyState >= 2);
        assert.ok(Math.abs((await page.evaluate(() => window.studyAudio.duration)) - 3) < 0.005);
        await page.click('#sound');
        assert.equal(await page.evaluate(() => window.studyAudio.muted), false);
      }
      await page.click('#play');
      // Pause on the same animation frame as the position reading. Waiting
      // for a second round of layout checks can outlast a short clip.
      const state = await page.waitForFunction(() => {
        const at = Number(document.querySelector('#position').value);
        if (at < 3 || document.querySelector('#play span').textContent !== 'Pause') return false;
        document.querySelector('#play').click();
        return { at, seconds: window.studyAudio.currentTime };
      });
      const { at, seconds } = await state.jsonValue();
      if (!quiet) {
        const offset = seconds - at / 30;
        assert.ok(Math.abs(offset) < 0.25, 'Audio offset ' + offset);
        await page.click('#sound');
      }
      assert.equal(await page.locator('#play span').textContent(), 'Play');
      await page.evaluate(() => {
        const s = document.querySelector('#position');
        s.value = '71';
        s.dispatchEvent(new Event('input'));
      });
      await page.click('#play');
      await page.waitForFunction(() => document.querySelector('#play span').textContent === 'Replay', null, {
        timeout: 5000,
      });
      assert.equal(await page.inputValue('#position'), '90');
      assert.equal(await page.locator('#phaseA').textContent(), '100%');
      if (!quiet) {
        // The viewer pauses on the last decoded sample, which can land
        // just before the browser would dispatch its media ended event.
        const [atEnd, paused] = await page.evaluate(() => [
          window.studyAudio.currentTime,
          window.studyAudio.paused,
        ]);
        assert.ok(atEnd > 2.99 && paused, 'Incomplete clip ' + n + ' at ' + atEnd);
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      disable ? 'Canvas' : 'WebGL',
      names.length,
      'scenes. Peak pixel differences by effect',
      signal.map((x) => x.toFixed(2)).join(' ')
    );
  } finally {
    if (errors.length) console.error(errors.slice(0, 4));
    await browser.close();
  }
}
