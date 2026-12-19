import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { instruments } from '../../src/transitions/direction.js';
import cards from '../../src/transitions/scenes.json' with { type: 'json' };
import { launch } from '../browser.mjs';
import { checkAtlas, checkInstrument, checkLettering, checkWeight, inkAt } from './check-lettering.mjs';

const names = Object.keys(cards);
for (const disable of process.argv.includes('--canvas') ? [true] : [false, true]) {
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
    if (!disable && process.argv.includes('--antiphon-preview')) {
      await page.goto(url + '#antiphon');
      await ready();
      assert.equal(await page.locator('#antiphon').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#to').inputValue(), 'octopus');
      assert.equal(await page.locator('#position').inputValue(), '63');
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: 'previews/antiphon-lab.jpg',
        quality: 93,
        fullPage: true,
        animations: 'disabled',
      });
      await page.goto('about:blank');
    }
    await page.goto(url);
    await ready();
    assert.equal(await page.locator('#from option').count(), names.length);
    assert.equal(await page.locator('#style option').count(), 1 + instruments.length);
    assert.equal(await page.locator('#music option').count(), 10);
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
    const panels = async (study) => {
      await page.click('#' + study);
      await ready();
      assert.equal(await page.locator('#' + study).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#paths').isVisible(), study === 'flights');
      return inspect();
    };
    const full = await inspect();
    const diagram = await panels('flights');
    assert.equal(diagram.fingerprint, full.fingerprint);
    assert.ok(diagram.peak < 0.01, 'both draws must agree behind the overlay');
    assert.ok(
      await page.evaluate(() => {
        const c = document.getElementById('paths').getContext('2d');
        return c.getImageData(0, 0, 960, 540).data.filter((v, i) => i % 4 === 1 && v > 135).length > 800;
      })
    );
    if (!disable && process.argv.includes('--preview')) {
      await page.locator('#position').evaluate((bar) => {
        bar.value = '43';
        bar.dispatchEvent(new Event('input'));
      });
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: 'previews/afterimages-lab.jpg',
        type: 'jpeg',
        quality: 93,
        fullPage: true,
        animations: 'disabled',
      });
    }
    const ringing = await panels('overtone');
    assert.ok(
      ringing.peak > 0.2 && ringing.repeat < 0.01,
      'Seekable attack response ' + JSON.stringify(ringing)
    );
    const keys = page.locator('#frets button');
    assert.equal(await keys.count(), 3);
    for (const key of await keys.all()) await key.click();
    const muted = await inspect();
    assert.ok(
      muted.peak < 0.01 && muted.fingerprint === full.fingerprint,
      'Damping all notes must fully restore the original'
    );
    for (const key of await keys.all()) await key.click();
    const reprise = await inspect();
    assert.equal(reprise.fingerprint, ringing.fingerprint, 'Changing the mix must preserve the performance');
    await page.selectOption('#music', '3');
    await ready();
    assert.ok((await inspect()).peak < 0.01, 'Silence must not strike the soundboard');
    await page.selectOption('#music', { label: 'Overtones' });
    await ready();
    const solo = await inspect();
    assert.ok(solo.peak > 0.2 && solo.repeat < 0.01, 'The break and its reply must replay exactly');
    assert.notEqual(solo.fingerprint, ringing.fingerprint, 'The music changes the response');
    if (!disable && process.argv.includes('--overtone-preview')) {
      await page.locator('#position').evaluate((slider) => {
        // Capture the propagating attack just after the kick at 1.25 s.
        slider.value = 42;
        slider.dispatchEvent(new Event('input'));
      });
      await page.screenshot({
        path: 'previews/overtones-lab.jpg',
        quality: 93,
        fullPage: true,
        animations: 'disabled',
      });
    }
    const history = await panels('antiphon');
    assert.equal(history.fingerprint, solo.fingerprint, 'The live side plays the very same score');
    assert.ok(history.peak > 0.01 && history.repeat < 0.01, JSON.stringify(history));
    const sameDial = () =>
      page.evaluate(
        () => document.querySelector('#earA').toDataURL() === document.querySelector('#earB').toDataURL()
      );
    for (const id of ['earA', 'earB']) assert.ok(await page.locator('#' + id).isVisible());
    const atTick = async (n) =>
      page.locator('#position').evaluate((slider, n) => {
        slider.value = n;
        slider.dispatchEvent(new Event('input'));
      }, n);
    const equalScores = () =>
      page.evaluate(
        () =>
          document.querySelector('#durationA').toDataURL() ===
          document.querySelector('#durationB').toDataURL()
      );
    assert.equal(await equalScores(), false);
    for (const name of ['durationA', 'durationB']) {
      const ruler = page.locator('#' + name);
      await ruler.scrollIntoViewIfNeeded();
      const { x, y, width, height } = await ruler.boundingBox();
      assert.ok(height >= 48);
      const t = () => page.locator('#position').inputValue();
      const seekTo = (index) => page.mouse.move(x + ((index + 0.5) * width) / 91, y + height / 2);
      await seekTo(14);
      await page.mouse.down();
      assert.equal(await t(), '14');
      await seekTo(64);
      assert.equal(await t(), '64');
      await seekTo(38);
      await page.mouse.up();
      assert.equal(await t(), '38');
    }
    await atTick(43);
    assert.equal(await sameDial(), false);
    for (const key of await keys.all()) await key.click();
    assert.ok((await inspect()).peak < 0.01);
    assert.equal(await sameDial(), true);
    assert.equal(await equalScores(), true);
    for (const key of await keys.all()) await key.click();
    assert.deepEqual(await inspect(), history);
    assert.equal(await equalScores(), false);
    await page.selectOption('#music', '3');
    await ready();
    assert.ok((await inspect()).peak < 0.01);
    assert.equal(await sameDial(), true);
    assert.equal(await equalScores(), true);
    console.log('Antiphon', history.device, history.peak, history.repeat);
    await page.click('#overtone');
    await ready();
    assert.equal(await page.locator('.arm-score').count(), 0);
    assert.equal(await page.locator('#durationA').getAttribute('height'), '10');
    await page.selectOption('#music', '0');
    await ready();
    assert.deepEqual(errors, []);
    console.log('Overtones', ringing.device, ringing.peak, ringing.repeat);
    if (process.argv.includes('--overtone-only')) continue;
    const music = await panels('musicInput');
    assert.equal(music.fingerprint, full.fingerprint);
    assert.ok(music.peak > 0.04, 'music reaches the transition');
    await page.selectOption('#music', '3');
    await ready();
    assert.ok((await inspect()).peak < 0.01, 'silence against silence');
    await page.selectOption('#music', '0');
    await ready();
    assert.equal((await panels('timing')).fingerprint, full.fingerprint);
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
    for (const n of ['0', '1', '2', '3', '4', '5', '6', '7', '8']) {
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
    await checkLettering(page, ready, !disable && process.argv.includes('--preview'));
    await checkWeight(
      page,
      ready,
      !disable && (process.argv.includes('--preview') || process.argv.includes('--weight-preview'))
    );
    await checkInstrument(page, ready);
    // Try a file of our own with the picker and then drop another one.
    // The first three seconds are silent, the rest have opposite stereo phases.
    const inputName = 'Song <for two> & one very long shared performance.wav';
    const wav = Buffer.alloc(44 + 8000 * 6 * 4);
    wav.write('RIFF');
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(2, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(32000, 28);
    wav.writeUInt16LE(4, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(wav.length - 44, 40);
    for (let j = 24000; j < 48000; j++) {
      const x = Math.trunc(9400 * Math.sin(j * 0.086));
      wav.writeInt16LE(x, 44 + 4 * j);
      wav.writeInt16LE(-x, 46 + 4 * j);
    }
    await page.setInputFiles('#file', { name: inputName, mimeType: 'audio/wav', buffer: wav });
    await page.locator('.song').waitFor();
    await ready();
    assert.equal(await page.locator('#track').textContent(), inputName);
    assert.ok(+(await page.inputValue('#cue')) > 0);
    for (const width of [1332, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 880 });
      assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 1332, height: 800 });
    const localSound = async (start) => {
      await page.evaluate((start) => {
        const selector = document.querySelector('#cue');
        window.lastClip = window.studyAudio.src;
        selector.value = start;
        selector.dispatchEvent(new Event('input'));
      }, start);
      await page.waitForFunction(
        () => window.studyAudio.src !== window.lastClip && window.studyAudio.readyState >= 2
      );
      await ready();
      return page.evaluate(() => {
        const wav = atob(window.studyAudio.src.split(',')[1]);
        if (wav.length !== 288044 || wav.slice(0, 4) !== 'RIFF')
          throw Error('Expected three seconds of stereo PCM');
        return [...wav.slice(24044, 256044)].some((v) => v.charCodeAt(0) !== 0);
      });
    };
    await page.click('#lettering');
    await ready();
    assert.equal(await localSound('0'), false);
    const silence = await inkAt(page, 40);
    assert.equal(await localSound('30'), true);
    const playing = await inkAt(page, 40);
    assert.deepEqual(silence.points, playing.points);
    assert.notEqual(silence.live[0], playing.live[0]);
    await page.click('#timing');
    await ready();
    await page.selectOption('#music', '1');
    await ready();
    assert.ok(await page.isHidden('.song'));
    await page.selectOption('#music', { label: 'My excerpt' });
    await ready();
    assert.equal(await page.inputValue('#cue'), '30');
    await page.evaluate(() => {
      const files = new DataTransfer();
      files.items.add(new File([new Uint8Array(12)], 'unreadable.wav', { type: 'audio/wav' }));
      dispatchEvent(new DragEvent('drop', { dataTransfer: files }));
    });
    await page.waitForFunction(() =>
      document.querySelector('#local').textContent.startsWith('Could not read')
    );
    assert.equal(await page.locator('#music option:checked').textContent(), 'My excerpt');
    await page.click('#forget');
    await ready();
    assert.equal(await page.inputValue('#music'), '0');
    assert.equal(await page.locator('#music option').count(), 10);
    assert.equal(await page.locator('#track').textContent(), '');
    if (process.argv.includes('--atlas')) await checkAtlas(page, ready, names, instruments);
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
