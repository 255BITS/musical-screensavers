// Change the wall clock while advancing the animation clock independently.
// No force-date hook or preview API exists in the production file.
import assert from 'node:assert/strict';
import { launch, open } from './browser.mjs';
import { catalog } from '../src/holidays/catalog.js';

process.env.TZ = 'America/Denver';
process.env.MUSIC = '1';
process.env.SEED = '713';
delete process.env.SCENE;
delete process.env.FILM;
const dates = [
  ['2026-12-24T23:59:59', 'christmas-lead-2026', 1],
  ['2026-12-25T00:00:00', 'musicbox-day-2026', 0],
  ['2026-12-26T00:00:00', 'midnight-lead-2027', 6],
  ['2026-12-31T23:58:59', 'midnight-lead-2027', 1],
  ['2026-12-31T23:59:00', 'midnight-lead-2027', 1, 60],
  ['2026-12-31T23:59:50', 'midnight-lead-2027', 1, 10],
  ['2026-12-31T23:59:59', 'midnight-lead-2027', 1, 1],
  ['2027-01-01T00:00:00', 'midnight-day-2027', 0],
  ['2027-01-02T00:00:00', 'music', null],
  ['2027-01-24T00:00:00', 'courtship-lead-2027', 21],
  ['2027-02-01T23:59:59', 'courtship-lead-2027', 13],
  ['2027-02-02T00:00:00', 'woodchuck-day-2027', 0],
  ['2027-02-03T00:00:00', 'courtship-lead-2027', 11],
  ['2027-02-14T00:00:00', 'courtship-day-2027', 0],
  ['2027-02-15T00:00:00', 'music', null],
  ['2027-02-27T00:00:00', 'equinox-lead-2027', 21],
  ['2027-03-20T00:00:00', 'equinox-day-2027', 0],
  ['2027-03-21T00:00:00', 'music', null],
  ['2027-06-01T00:00:00', 'music', null],
  ['2027-09-01T00:00:00', 'music', null],
  ['2027-11-01T00:00:00', 'music', null],
  ['2027-12-03T23:59:59', 'music', null],
  ['2027-12-04T00:00:00', 'christmas-lead-2027', 21],
  ['2028-03-19T23:59:59', 'equinox-day-2028', 0],
  ['2028-03-20T00:00:00', 'music', null],
];
const width = 768,
  height = 432;

async function rollover(browser, canvas) {
  process.env.DATE = dates[0][0];
  const { page, errors } = await open(browser, width, height);
  const initial = await page.evaluate(() => {
    window.original = document.querySelector('canvas');
    return [window.preview.gpu, !!window.original.getContext('webgl2')];
  });
  console.log('Rollover', initial[0]);
  assert.equal(initial[1], !canvas);
  const sizes = new Map();
  let t = 0,
    last;
  for (let pass = 0; pass < (canvas ? 1 : 2); pass++) {
    for (const [iso, key, days, seconds] of dates) {
      await page.clock.setFixedTime(new Date(iso));
      if (last === 'music' && key !== last) {
        const live = await page.evaluate((t) => window.preview.draw(t), t);
        assert.equal(live.edition, 'music', iso + ' interrupted a general show');
        await page.reload();
        await page.evaluate(() => (window.original = document.querySelector('canvas')));
        t = 0;
        last = undefined;
      }
      const outcome = await page.evaluate(
        ({ t, canvas, still }) => {
          const p = window.preview;
          const first = p.draw(t);
          const changed = p.draw(t + 0.685);
          const final = p.draw(t + 1.911);
          const surface = document.querySelector('canvas');
          if (window.original !== surface) throw Error('Unexpected surface replacement');
          const gl = canvas ? null : surface.getContext('webgl2');
          const w = surface.width,
            h = surface.height;
          let pixels;
          if (gl) {
            pixels = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            if (gl.isContextLost() || gl.getError()) throw Error('GL error after date change');
          } else pixels = surface.getContext('2d').getImageData(0, 0, w, h).data;
          let min = 255,
            max = 0,
            mean = 0;
          for (let i = 0; i < pixels.length; i += 64) {
            const l = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
            min = Math.min(min, l);
            max = Math.max(max, l);
            mean += l;
          }
          return {
            first: first?.blend,
            half: changed?.blend,
            final,
            contrast: max - min,
            mean: (mean * 16) / (w * h),
            title: still ? first?.title : final?.title,
          };
        },
        { t, canvas, still: key === last }
      );
      assert.deepEqual(errors, []);
      const f = outcome.final;
      assert.ok(
        outcome.contrast > 67 && outcome.mean > 3 && outcome.mean < 248,
        key + ' empty or overexposed, mean ' + outcome.mean + ' contrast ' + outcome.contrast
      );
      if (canvas && key.startsWith('christmas-')) {
        assert.ok(['wishes', 'railway', 'hearth', 'illumination'].includes(f.scene));
        if (f.scene === 'illumination') assert.equal(f.title.script, 'Christmas');
      }
      assert.equal(f.edition, key, iso);
      assert.equal(f.days, days, iso);
      assert.equal(f.countdown ?? undefined, seconds, iso);
      if (days === null) assert.ok(!f.title);
      if (seconds)
        assert.match(outcome.title.words ?? outcome.title.script, new RegExp('\\b' + seconds + ' second'));
      if (days === 0 && !canvas) assert.equal(f.scene, key.split('-')[0]);
      if (!canvas) {
        if (last && last !== key) {
          assert.equal(outcome.first, 1, iso);
          if (key.startsWith('midnight-day')) assert.ok(outcome.half < 0.05);
          else assert.ok(outcome.half > 0.14 && outcome.half < 0.88);
        } else assert.equal(outcome.first, 0, iso);
        assert.equal(f.blend, 0);
        assert.equal(f.staged, iso.startsWith('2026-12-31T23:'), iso);
        if (key.startsWith('midnight-day')) assert.equal(f.title.words, 'Happy New Year');
        if (!key.startsWith('christmas-')) assert.ok(f.level > 0.03);
        const current = [f.geometries, f.textures, f.programs];
        if (pass) {
          const baseline = sizes.get(iso);
          for (let i = 0; i < 3; i++)
            assert.ok(
              current[i] <= baseline[i] + 3,
              'Growing resources ' + key + ' ' + baseline + ' → ' + current
            );
        } else sizes.set(iso, current);
      }
      if (!pass) console.log(iso, key, days, seconds ?? '', sizes.get(iso) ?? 'Canvas');
      last = key;
      t += 2.139;
    }
  }
  await page.close();
}

// A queued New Year must never become the active scene on a different date.
async function clockChange(browser) {
  process.env.DATE = '2026-12-31T23:59:48';
  const { page, errors } = await open(browser, width, height);
  let t = 0;
  async function at(date) {
    await page.clock.setFixedTime(new Date(date));
    const result = await page.evaluate((start) => {
      const p = window.preview;
      const first = p.draw(start);
      const gl = document.querySelector('canvas').getContext('webgl2');
      if (first.blend === 1) {
        const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let lit = 0;
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 120) lit++;
        if (lit < pixels.length * 0.002) throw Error('Empty first frame of the dissolve');
      }
      p.draw(start + 0.5);
      p.draw(start + 0.7);
      p.draw(start + 1.6);
      const last = p.draw(start + 2);
      if (gl.isContextLost() || gl.getError()) throw Error('GL error after skipped midnight');
      return last;
    }, t);
    t += 2.5;
    return result;
  }
  const queued = await at('2026-12-31T23:59:48');
  assert.ok(queued.staged);
  assert.equal(queued.countdown, 12);
  const earlier = await at('2026-12-31T23:47:00');
  assert.equal(earlier.edition, queued.edition);
  assert.equal(earlier.staged, false);
  assert.ok(earlier.geometries < queued.geometries);
  assert.ok(earlier.textures < queued.textures);
  const again = await at('2026-12-31T23:59:56');
  assert.ok(again.staged);
  assert.equal(again.countdown, 4);
  assert.ok(again.geometries <= queued.geometries + 1);
  assert.ok(again.textures <= queued.textures + 1);
  const skipped = await at('2027-01-02T06:00:00');
  assert.equal(skipped.edition, 'music');
  assert.equal(skipped.staged, false);
  assert.equal(skipped.days, null);
  const previous = await at('2027-12-30T19:00:00');
  assert.equal(previous.staged, false);
  assert.equal(previous.edition, 'music');
  await page.reload();
  t = 0;
  assert.equal((await at('2027-12-30T19:00:00')).edition, 'midnight-lead-2028');
  const woke = await at('2028-01-01T07:00:00');
  assert.equal(woke.edition, 'midnight-day-2028');
  assert.equal(woke.title.words, 'Happy New Year');
  assert.equal(woke.staged, false);
  assert.deepEqual(errors, []);
  console.log('Clock rewind, abandoned New Year and sleep across midnight passed.');
  await page.close();
}
async function christmasTour(browser, canvas) {
  process.env.DATE = '2026-12-25T23:55:00';
  const { page, errors } = await open(browser, width, height);
  const { order, crests, last, resources } = await page.evaluate(() => {
    const p = window.preview;
    const gl = document.querySelector('canvas').getContext('webgl2');
    const order = [],
      crests = [];
    let last = 0,
      resources;
    for (; last <= 376; last += 5) {
      const f = p.draw(last);
      if (f.scene !== order.at(-1)) order.push(f.scene);
      if (f.edition !== 'musicbox-day-2026' || gl?.isContextLost() || gl?.getError())
        throw Error('Christmas Day changed unexpectedly');
      if (f.scene === 'hearth' && f.cat && !crests.includes('hearth')) crests.push('hearth');
      if ((f.title?.words || f.title?.script) && !crests.includes(f.scene)) crests.push(f.scene);
      resources = [f.geometries, f.textures, f.programs];
      if (order.length > 5 && order.at(-1) === 'musicbox') break;
    }
    return { order, crests, last, resources };
  });
  const scenes = ['musicbox', 'wishes', 'railway', 'hearth', 'illumination'];
  assert.equal(order[0], scenes[0]);
  assert.deepEqual(new Set(order.slice(0, 5)), new Set(scenes));
  assert.ok(order.slice(5).includes(scenes[0]));
  for (const name of ['musicbox', 'wishes', 'railway', 'hearth']) assert.ok(crests.includes(name), name);
  await page.clock.setFixedTime(new Date(2026, 11, 26));
  const after = await page.evaluate((t) => {
    window.preview.draw(t);
    return window.preview.draw(t + 2);
  }, last + 1);
  assert.equal(after.scene, 'midnight');
  assert.equal(after.days, 6);
  if (canvas) {
    assert.deepEqual(errors, []);
    console.log('Christmas Day paper tour', order.join(' '));
    await page.close();
    return;
  }
  assert.ok(
    after.geometries < resources[0] / 2 && after.textures < resources[1] && after.programs < resources[2]
  );
  assert.deepEqual(errors, []);
  console.log('Christmas Day tour', order.join(' '), 'released', resources, '→', [
    after.geometries,
    after.textures,
    after.programs,
  ]);
  await page.close();
}

// Jump from a live two-plate cut into the general show, then change dates.
// In particular, an outgoing paper railway must not start another cut.
async function paperBudget(browser) {
  process.env.DATE = '2026-12-21';
  const { page, errors } = await open(browser, 1920, 1080);
  const frames = await page.evaluate(() => {
    const c = document.querySelector('canvas'),
      p = window.preview;
    const read = (t, display) => {
      const shot = p.draw(t, undefined, display);
      if (document.querySelector('canvas') !== c) throw Error('Lost canvas');
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      if (!pixels.some((x, i) => i % 4 !== 3 && x > 90)) throw Error('Empty software buffer');
      return [c.width, c.height, shot.edition, !!shot.transition];
    };
    const first = read(0, 0);
    // Accelerate the display clock, keeping the simulation clock smooth.
    for (let i = 1; i <= 20; i++) p.draw(i / 30, undefined, i * 0.247);
    const slow = read(1, 5.1);
    p.music();
    const mid = read(1.7, 5.8);
    const after = read(5, 9.1);
    return [first, slow, mid, after];
  });
  assert.deepEqual(frames, [
    [1600, 900, 'christmas-lead-2026', false],
    [960, 540, 'christmas-lead-2026', false],
    [736, 414, 'music', true],
    [960, 540, 'music', false],
  ]);
  assert.deepEqual(errors, []);
  await page.close();
}

async function paperTour(browser) {
  process.env.DATE = '2026-12-19T21:12:00';
  const { page, errors } = await open(browser, width, height);
  const { order, transitions, exit, when } = await page.evaluate(() => {
    const p = window.preview;
    window.testPlates = true;
    const order = [],
      transitions = [];
    for (let t = 0; t <= 225; t += 0.66) {
      const f = p.draw(t);
      if (f.scene === order.at(-1)) continue;
      if (f.edition !== 'christmas-lead-2026') throw Error('Lost Christmas program');
      order.push(f.scene);
      if (order.length < 2) continue;
      if (!f.transition || f.blend !== 1) throw Error('Missing paper passage');
      const [a, b] = p.plates();
      p.draw(t + 0.321);
      const [c, d] = p.plates();
      const diff = (u, v) => u.some((x, i) => Math.abs(x - v[i]) > 8);
      if (!diff(a, b) || !diff(a, c) || !diff(b, d)) throw Error('Stalled image in a live crossing');
      if (f.scene === 'hearth' && !f.cat) throw Error('Missing tabby performance');
      if (f.scene === 'illumination' && f.title?.script !== 'Christmas') throw Error('Missing countdown');
      transitions.push(f.transition);
      if (order.length >= 5) {
        p.music();
        const hold = p.draw(t + 0.55);
        const exit = p.draw(t + 4);
        if (hold.scene !== f.scene || exit.edition !== 'music' || !exit.transition)
          throw Error('Dropped queued skip');
        return { order, transitions, exit: exit.scene, when: t + 4 };
      }
    }
    throw Error('Incomplete Christmas tour');
  });
  assert.deepEqual(new Set(order.slice(0, 4)), new Set(['hearth', 'illumination', 'railway', 'wishes']));
  await page.clock.setFixedTime(new Date(2026, 11, 25));
  const check = await page.evaluate((t) => window.preview.draw(t + 4), when);
  assert.equal(check.edition, 'music');
  assert.equal(check.scene, exit);
  assert.deepEqual(errors, []);
  console.log('Canvas Christmas', order.join(' '), transitions.join(' '), '→', exit);
  await page.close();
}

async function effects(browser) {
  for (const [name, { fields }] of Object.entries(catalog)) {
    process.env.DATE = dates.find(([, key]) => key.startsWith(name + '-day'))[0];
    const { page, errors } = await open(browser, width, height);
    const result = await page.evaluate(() => {
      const p = window.preview;
      const origin = p.draw(0);
      const { writingAt } = origin.title;
      const info = p.draw(writingAt);
      const pen = p.effects(writingAt);
      const fx = p.effects(4);
      const after = p.draw(15.96);
      const gl = document.querySelector('canvas').getContext('webgl2');
      if (gl.isContextLost() || gl.getError()) throw Error('GL error during layer test');
      return { origin, info, pen, fx, after };
    });
    const { origin, info, pen, fx, after } = result;
    console.log(
      name,
      'accent',
      fx.transient,
      'fields',
      fx.layers.map(({ name, changed }) => [name, changed])
    );
    assert.deepEqual(errors, []);
    assert.equal(origin.scene, name);
    assert.ok(info.title.reveal > 0.34 && info.title.reveal < 0.87, 'Missed writing');
    assert.ok(pen.layers.find((v) => v.name === 'lace').changed > 0);
    assert.equal(pen.control.error, 0, 'Unstable pen');
    assert.equal(fx.control.error, 0, 'Scene moved at the same time');
    assert.ok(fx.transient.changed > 0, 'No response to a transient in ' + name);
    // Apply the same shimmer budget as the four original worlds.
    assert.ok(
      fx.transient.changed < width * height * 0.3,
      name + ' changes too much of the frame on an attack'
    );
    assert.ok(fx.transient.error < width * height * 12, name + ' exceeds the attack budget');
    for (const layer of fx.layers) {
      assert.ok(layer.changed > 0, name + ' has no visible ' + layer.name + ' layer');
    }
    for (const field of fields) {
      const layer = fx.layers.find((v) => v.name === field);
      assert.ok(layer.count === 2048 && layer.changed > 0, name + ' missing ' + field);
    }
    assert.ok(after.eye.every(Number.isFinite));
    assert.notDeepEqual(after.eye, origin.eye);
    assert.notDeepEqual(after.direction, origin.direction);
    assert.ok(after.movement >= 1);
    await page.close();
  }
}
for (const canvas of [false, true]) {
  const browser = await launch({ disable: canvas });
  try {
    await rollover(browser, canvas);
    if (!canvas) {
      await clockChange(browser);
      await effects(browser);
    } else {
      await paperTour(browser);
      await paperBudget(browser);
    }
    await christmasTour(browser, canvas);
  } finally {
    await browser.close();
  }
}
