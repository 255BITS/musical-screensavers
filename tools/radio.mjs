// One real viewer, a complete bag, regular cues and rapid manual skips.
// Check the images as well as the counters. All instrumentation is QA-only.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { names, pieces, responseModels } from '../src/radio/catalog.js';

process.env.TZ = 'America/Denver';
process.env.DATE = '2027-07-09T18:47:00';
process.env.SEED = '634830';
process.env.MUSIC = '1';
delete process.env.FILM;
delete process.env.SCENE;
const width = 640,
  height = 360;

// Revisit the first rotation with different staging and clock choices.
// Each check removes exactly one network at the same instant, with all
// other inputs held fixed. A quiet score by itself can't pass this test.
const survey = process.argv.includes('--gestures');
const failures = [];
async function gallery(browser, canvas) {
  const { page, errors } = await open(browser, width, height);
  const order = [],
    resources = new Map();
  try {
    const initial = await page.evaluate(() => {
      window.surface = document.querySelector('canvas');
      window.at = 0;
      const gl = window.surface.getContext('webgl2');
      window.pixels = () => {
        const c = window.surface;
        if (c !== document.querySelector('canvas')) throw Error('Unexpected change of renderer');
        if (!gl) return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const p = new Uint8Array(c.width * c.height * 4);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, p);
        if (gl.isContextLost() || gl.getError()) throw Error('Invalid gallery frame');
        return p;
      };
      return { gl: !!gl, frame: window.preview.draw(0) };
    });
    assert.equal(initial.gl, !canvas);
    assert.equal(initial.frame.edition, 'music');
    assert.equal(initial.frame.layers, 1);
    for (let i = 0; i < names.length * (survey ? 1 : 2); i++) {
      const { info, luma, contrast, white, change, fx, pose, transition, start, end, preload } =
        await page.evaluate(
          ({ index, canvas, count }) => {
            const p = window.preview;
            const snap = p.draw(window.at + 3.34);
            const first = window.pixels();
            const info = p.draw(window.at + 3.78);
            const second = window.pixels();
            let luma = 0,
              max = 0,
              min = 255,
              white = 0,
              change = 0;
            // Subsample uniformly, avoiding the alpha channel.
            for (let i = 0; i < first.length; i += 16) {
              const l = (second[i] + second[i + 1] + second[i + 2]) / 3;
              luma += l;
              min = Math.min(min, l);
              max = Math.max(max, l);
              white += Number(l >= 249);
              const d =
                Math.abs(first[i] - second[i]) +
                Math.abs(first[i + 1] - second[i + 1]) +
                Math.abs(first[i + 2] - second[i + 2]);
              if (d > 5) change++;
            }
            const n = first.length / 16;
            const fx = canvas || index >= count ? null : p.effects(window.at + 3.78);
            const next = p.draw(window.at + 4.03);
            let preload, transition, start, end;
            if (index % 7 === 0) {
              // Exercise the asynchronous prepare, near-beat cut and silent
              // deadline with a large gap between synthetic frame timestamps.
              window.at += 4.03 + next.remaining;
              preload = p.draw(window.at - 3.88);
              transition = p.draw(window.at + 1.49);
              window.at += 1.49;
            } else {
              // Real DOM shortcut on a local preview, including key-up guard.
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y' }));
              window.at += 4.18;
              transition = p.draw(window.at);
            }
            start = p.draw(window.at + 0.34);
            end = p.draw(window.at + 3.21);
            window.pixels();
            return {
              info,
              luma: luma / n,
              contrast: max - min,
              white: white / n,
              change: change / n,
              fx,
              pose: snap.direction,
              transition,
              start,
              end,
              preload,
            };
          },
          { index: i, canvas, count: names.length }
        );
      const name = info.scene;
      if (i < names.length)
        console.log(
          canvas ? 'Canvas' : 'WebGL',
          name,
          'luma',
          luma.toFixed(1),
          'change',
          change.toFixed(3),
          'white',
          white.toFixed(4),
          'resources',
          info.textures,
          info.geometries,
          info.programs,
          fx
            ? Object.values(fx.gestures)
                .map((g) => g.changed)
                .join('/')
            : '',
          fx?.layers.map((field) => field.name + ' ' + field.changed).join(' ') ?? ''
        );
      assert.deepEqual(errors, []);
      assert.equal(info.edition, 'music');
      assert.equal(info.days, null);
      assert.ok(!info.title);
      assert.ok(info.level > 0.025);
      assert.ok(luma > 3 && luma < 212 && contrast > 66, name + ' exposure');
      assert.ok(white < 0.14, name + ' too much white');
      assert.ok(change > 0.008, name + ' motion');
      assert.ok(names.includes(name));
      assert.ok(!order.slice(-6).includes(name));
      assert.notEqual(pieces[name][0], pieces[order.at(-1)]?.[0]);
      order.push(name);
      if (fx) {
        assert.notDeepEqual(pose, info.direction);
        assert.ok(info.spectrum.some((x) => x > 0.2));
        assert.equal(fx.control.error, 0, name + ' changes on the same tick');
        assert.deepEqual(Object.keys(fx.gestures), responseModels);
        for (const model of responseModels) {
          const changed = fx.gestures[model].changed / (width * height);
          const visible = changed > (pieces[name][0] === 'light' ? 0.1 : 0.02);
          if (survey && changed < (pieces[name][0] === 'light' ? 0.15 : 0.03)) {
            const signal = fx.gestures[model].signal.flat().map((x) => x.toFixed(3));
            console.log('Quiet', name, model, changed.toFixed(3), ...signal);
          }
          if (!visible) {
            const error = name + ' lost its direct ' + model + ' response ' + changed;
            if (survey) failures.push('Seed ' + process.env.SEED + ' ' + error);
            else assert.fail(error);
          }
        }
        assert.deepEqual(
          fx.layers.map((layer) => layer.name),
          pieces[name].slice(1)
        );
        assert.deepEqual(
          fx.layers.map((layer) => layer.count),
          [2048, 1024, 1024]
        );
        for (const layer of fx.layers)
          assert.ok(layer.changed > 0, name + ' has no visible ' + layer.name + ' effect');
      }
      assert.equal(info.layers, 1);
      assert.equal(transition.blend, 1);
      assert.equal(transition.layers, 2);
      assert.notEqual(transition.scene, name);
      if (preload) {
        assert.equal(preload.upcoming, transition.scene);
        assert.equal(preload.layers, 2);
      }
      assert.ok(start.blend > 0 && start.blend < 1);
      assert.equal(end.layers, 1);
      assert.equal(end.blend, 0);
      if (!canvas) {
        const size = [info.geometries, info.textures, info.programs];
        assert.ok(size[0] < 170 && size[1] < 28 && size[2] < 30, name + ' too many resources ' + size);
        const prior = resources.get(name);
        if (prior)
          for (let j = 0; j < size.length; j++)
            // Textures of the neighbouring scenes come and go with the preload.
            assert.ok(size[j] <= prior[j] + (j === 1 ? 4 : 2), name + ' grew ' + prior + ' to ' + size);
        resources.set(name, size);
      }
    }
    assert.equal(new Set(order.slice(0, names.length)).size, names.length);
    if (!survey) assert.equal(new Set(order.slice(names.length)).size, names.length);
    // A manual selection is scoped to the active viewer, even when the
    // wall clock moves to a special date while the music is playing.
    await page.clock.setFixedTime(new Date(2027, 11, 25, 12));
    const locked = await page.evaluate(() => window.preview.draw(window.at + 3.45));
    assert.equal(locked.edition, 'music');
    assert.deepEqual(errors, []);
    return order;
  } finally {
    await page.close();
  }
}

async function shortcut(browser) {
  process.env.DATE = '2026-12-21T13:20:00';
  const { page, errors } = await open(browser, 640, 360);
  try {
    await page.evaluate(() => window.preview.draw(0));
    await page.keyboard.press('Control+y');
    assert.notEqual((await page.evaluate(() => window.preview.draw(1.2)))?.edition, 'music');
    await page.keyboard.down('y');
    const first = await page.evaluate(() => window.preview.draw(1.6));
    assert.equal(first.edition, 'music');
    await page.keyboard.down('y');
    const held = await page.evaluate(() => window.preview.draw(3.2));
    assert.equal(held.scene, first.scene);
    await page.keyboard.up('y');
    await page.keyboard.press('y');
    const next = await page.evaluate(() => window.preview.draw(3.4));
    assert.equal(next.blend, 1);
    assert.notEqual(held.scene, next.scene);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
    process.env.DATE = '2027-07-09T18:47:00';
  }
}
// Route every request in memory. These are the real permitted hostnames
// and parser, with a controlled meter record instead of a real audio device.
async function playback(browser, paired) {
  const page = await browser.newPage({ viewport: { width, height } });
  const home = 'http://127.0.0.1:18757/';
  const base = paired
    ? 'http://127.0.0.2:18757/' + 'ab'.repeat(24) + '/'
    : 'https://uioverride-midwinter-express.steamscreensavers.host/';
  const day = new Date(paired ? '2026-12-25T10:00:00' : '2027-07-07T10:00:00');
  await page.clock.setFixedTime(day);
  const html = await readFile('build/qa/index.html');
  const bad = [];
  let band = 0,
    reads = 0;
  try {
    page.on('pageerror', (e) => bad.push(e.message));
    await page.addInitScript(() => {
      window.testScene = 'keys';
    });
    await page.route('**/*', (route) => {
      const path = route.request().url();
      if (paired && path === home)
        return route.fulfill({
          contentType: 'text/html',
          body:
            '<iframe sandbox="allow-scripts allow-same-origin" src="' +
            base +
            'index.html#music" width="600" height="340"></iframe>',
        });
      if (path === base + 'index.html') return route.fulfill({ contentType: 'text/html', body: html });
      if (path.startsWith(base + 'bands.json?v=')) {
        if (path.endsWith('&music=1') !== paired) bad.push('Unexpected TV activity marker');
        reads++;
        const stamp = day.getTime() - (band < 0 ? 5000 : 0);
        const bins = Array.from({ length: 12 }, (_, i) => (i === band ? 255 : 0));
        return route.fulfill({ json: [stamp, 0.57, 0.57, 0.57, 0.12, 0.65, 0.21, ...bins] });
      }
      bad.push(path);
      return route.abort();
    });
    await page.goto(paired ? home : base + 'index.html');
    const frame = paired ? page.frames()[1] : page.mainFrame();
    let tick = 0;
    for (band of [0, 5, 11, -1]) {
      const old = reads;
      const sample = await frame.waitForFunction(
        (index) => {
          const { listen } = window.preview;
          const { detail, level, ...rest } = listen(performance.now());
          if (index < 0 ? level > 0.01 : detail[index] < 0.93) return false;
          if (detail.some((v, i) => i !== index && v > 0.016)) return false;
          return { ...rest, level, detail: Array.from(detail) };
        },
        band,
        { polling: 24, timeout: 10000 }
      );
      const music = await sample.jsonValue();
      // Exercise the attack and release at the live cadence. A single seek
      // of over a second looks like a wake from sleep to the Canvas clock.
      const info = await frame.evaluate(
        ({ tick, music }) => {
          let result;
          for (let i = 1; i <= 40; i++) result = window.preview.draw((tick + i) / 30, music);
          return result;
        },
        { tick, music }
      );
      tick += 40;
      assert.ok(reads > old);
      assert.equal(info.edition, 'music');
      assert.equal(info.scene, 'keys');
      assert.equal(info.spectrum.length, 12);
      info.spectrum.forEach((v, i) =>
        assert.ok(i === band ? v > 0.9 : v < 0.05, band + ' / ' + i + ' / ' + v)
      );
    }
    assert.deepEqual(bad, []);
    console.log(
      paired ? 'TV' : 'Steam',
      'meter followed three isolated bands and returned to silence on stale records'
    );
  } finally {
    await page.close();
  }
}

async function secondViewer(browser) {
  const page = await browser.newPage({ viewport: { width, height } });
  const base = 'https://uioverride-midwinter-express.steamscreensavers.host/';
  const day = new Date('2026-12-25T10:00:00');
  await page.clock.setFixedTime(day);
  const html = await readFile('build/qa/index.html');
  const bad = [];
  let expiry,
    reads = 0;
  page.on('pageerror', (e) => bad.push(e.message));
  await page.route('**/*', (route) => {
    const path = route.request().url();
    if (path === base + 'index.html') return route.fulfill({ contentType: 'text/html', body: html });
    if (path === base + 'playing.json') {
      reads++;
      return expiry === null ? route.abort() : route.fulfill({ json: expiry });
    }
    bad.push(path);
    return route.abort();
  });
  try {
    for (const delta of [2400, -100, 900000, null]) {
      expiry = delta === null ? null : day.getTime() + delta;
      await page.goto(base + 'index.html');
      await page.waitForFunction(() => !!window.preview);
      const info = await page.evaluate(() => window.preview.draw(0));
      assert.equal(info.edition, delta === 2400 ? 'music' : 'musicbox-day-2026');
    }
    assert.deepEqual(bad, []);
    assert.equal(reads, 4);
    console.log('Steam respected an active general show and ignored missing or expired timestamps.');
  } finally {
    await page.close();
  }
}

async function spectrumProbe(browser, canvas) {
  // Keep all six broad controls identical. Change only the detailed bins
  // so the whole setlist follows the same cues in both runs.
  const shots = new Map();
  let least = 1;
  for (const bass of [true, false]) {
    const { page, errors } = await open(browser, 384, 216);
    try {
      for (let i = 0; i < names.length; i++) {
        const { scene, pixels, spectrum } = await page.evaluate(
          ({ i, bass }) => {
            const p = window.preview;
            delete window.testMusic;
            const start = i * 4;
            if (i) p.music();
            p.draw(start);
            p.draw(start + 2.8);
            const detail = Array.from({ length: 12 }, (_, j) => ((bass ? j < 3 : j > 8) ? 0.91 : 0.06));
            const cue = { level: 0.55, bass: 0.44, mid: 0.42, high: 0.44, edge: 0.82, beat: 0.72, detail };
            const info = p.draw(start + 3.15, cue);
            const surface = document.querySelector('canvas');
            const gl = surface.getContext('webgl2');
            const { width: w, height: h } = surface;
            const data = gl
              ? new Uint8Array(w * h * 4)
              : surface.getContext('2d').getImageData(0, 0, w, h).data;
            if (gl) gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
            const pixels = [];
            for (let y = 2; y < h; y += 4)
              for (let x = 2; x < w; x += 4) {
                const k = (y * w + x) * 4;
                pixels.push(data[k], data[k + 1], data[k + 2]);
              }
            return {
              scene: info.scene,
              pixels: btoa(String.fromCharCode(...pixels)),
              spectrum: info.spectrum,
            };
          },
          { i, bass }
        );
        const frame = Buffer.from(pixels, 'base64');
        if (bass) shots.set(scene, { i, frame });
        else {
          const reference = shots.get(scene);
          assert.equal(reference.i, i, scene);
          let changed = 0;
          for (let j = 0; j < frame.length; j += 3) {
            const d =
              Math.abs(frame[j] - reference.frame[j]) +
              Math.abs(frame[j + 1] - reference.frame[j + 1]) +
              Math.abs(frame[j + 2] - reference.frame[j + 2]);
            if (d > 8) changed++;
          }
          const fraction = (3 * changed) / frame.length;
          assert.ok(fraction > 0.008, scene + ' barely responds to different bands ' + fraction);
          least = Math.min(least, fraction);
        }
        assert.ok(spectrum[bass ? 0 : 11] > 0.9);
        assert.deepEqual(errors, []);
      }
    } finally {
      await page.close();
    }
    assert.equal(shots.size, names.length);
  }
  console.log(
    canvas ? 'Canvas' : 'WebGL',
    'all ' + names.length + ' responded to the detailed bands, minimum pixel change',
    (100 * least).toFixed(2) + '%'
  );
}

if (survey) {
  const seeds = process.argv.slice(3).map(Number);
  if (!seeds.length)
    seeds.push(
      946,
      880245,
      8092,
      27972,
      8182,
      83493,
      615,
      634830,
      339,
      776,
      2301,
      29565,
      1097,
      719,
      45800,
      931,
      211,
      239430,
      74307,
      388,
      5593,
      319,
      148383,
      8119
    );
  const browser = await launch();
  try {
    for (const seed of seeds) {
      assert.ok(Number.isSafeInteger(seed));
      console.log('Seed ' + seed);
      process.env.SEED = String(seed);
      await gallery(browser, false);
    }
  } finally {
    await browser.close();
  }
  assert.deepEqual(failures, []);
  console.log(
    seeds.length * names.length,
    'scene visits,',
    seeds.length * names.length * responseModels.length,
    'network checks passed.'
  );
} else {
  let order;
  for (const canvas of [false, true]) {
    const browser = await launch({ disable: canvas });
    try {
      const cycle = await gallery(browser, canvas);
      if (order) assert.deepEqual(cycle, order);
      order = cycle;
      await spectrumProbe(browser, canvas);
      await shortcut(browser);
      await playback(browser, false);
      await playback(browser, true);
      await secondViewer(browser);
    } finally {
      await browser.close();
    }
  }
  console.log('Two full rotations, field masking, handoffs and manual shortcuts passed.');
}
