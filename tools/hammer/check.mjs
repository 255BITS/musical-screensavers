import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { launch } from '../browser.mjs';

// Enough room to seek past the first excerpt. All the music is on the right.
function stereo() {
  const frames = 24000 * 17,
    size = frames * 4;
  const b = Buffer.alloc(44 + size);
  b.write('RIFF');
  b.writeUInt32LE(size + 36, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(24000, 24);
  b.writeUInt32LE(96000, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(size, 40);
  for (let i = 0; i < frames; i++) {
    const s = (i % 9000) / 24000;
    b.writeInt16LE(Math.round(16000 * Math.sin(s * 4100) * Math.exp(-20 * s)), 46 + i * 4);
  }
  return b;
}
const browser = await launch({ disable: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 955 }, offline: true });
  const url = pathToFileURL('build/hammer.html').href;
  const errors = [];
  page.on('request', (r) => {
    if (r.url() !== url) errors.push('Unexpected network request');
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 145));
  });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.played = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.played.push({
        when: args[0],
        offset: args[1],
        ch: this.buffer.numberOfChannels,
        sound: this.buffer.getChannelData(0).some((v) => Math.abs(v) > 0.001),
      });
      return start.apply(this, args);
    };
  });
  await page.goto(url);
  const $ = (s) => page.locator(s);
  const rows = $('.choose');
  const values = () => $('#tracks .number').allTextContents();
  await rows
    .first()
    .waitFor({ timeout: 8000 })
    .catch((e) => {
      throw Error(errors.join(' ') || e.message);
    });
  assert.equal(await rows.count(), 4);
  assert.equal(await $('#take option').count(), 64);
  assert.equal(await $('#seed option').count(), 8);
  assert.equal(await $('.metric').count(), 4);
  const original = await values();
  assert.ok(+original[0] > 20);
  assert.equal(original.length, 12);
  for (let i = 3; i < 12; i += 3) assert.equal(+original[i] + +original[i + 1], +original[0] + +original[1]);
  const initial = await $('#bars').textContent();
  const study = () => $('#results td').allTextContents();
  const average = await study();
  assert.equal(average.length, 12);
  assert.match(await $('#total').textContent(), /3,581 notes/);
  assert.match(await $('#difference').textContent(), /95% interval/);
  assert.equal(await $('#next').isEnabled(), true);
  await $('#next').click();
  assert.match(await $('#status').textContent(), /of 4/);
  const direction = await $('#status').textContent();
  assert.ok(+(await $('#seek').inputValue()) > 0.4);
  await rows.nth(2).click();
  await page.screenshot({ path: 'build/hammer.png', fullPage: true, animations: 'disabled' });
  await $('#study summary').click();
  assert.equal(await $('#review').inputValue(), '1');
  const former = await values();
  await $('#pass').evaluate((e) => {
    e.value = '4900';
    e.dispatchEvent(new Event('input'));
  });
  assert.match(await $('#best').textContent(), /Step 4,900/);
  await $('#pass').press('Home');
  assert.match(await $('#best').textContent(), /Step 100 .*at 100$/);
  await $('#pass').press('End');
  assert.match(await $('#best').textContent(), /Step 19,600/);
  assert.deepEqual(await values(), former);
  await $('#average').uncheck();
  assert.notDeepEqual(await study(), average);
  await page.selectOption('#review', '2');
  assert.equal(await $('#seed').inputValue(), '2');
  assert.match(await $('#selected').textContent(), /identical weights/);
  assert.match(await $('#picks').textContent(), /held the lead/);
  assert.deepEqual((await study()).slice(6, 9), (await study()).slice(9));
  await $('#average').check();
  assert.deepEqual(await study(), average);
  await page.selectOption('#seed', '1');
  await $('#next').click();
  await page.screenshot({ path: 'build/hammer-study.png', fullPage: true });
  await $('#play').click();
  await page.waitForFunction(() => document.getElementById('play').textContent === 'Pause');
  const first = await page.evaluate(() => window.played);
  assert.equal(first.length, 2);
  assert.ok(first.every((v) => v.sound));
  await rows.nth(1).click();
  await $('#dry').click();
  await page.selectOption('#seed', '2');
  await page.selectOption('#clock', 'broad');
  // Two click tracks, one uninterrupted music source.
  assert.equal(await page.evaluate(() => window.played.length), 3);
  await $('#play').click();
  assert.notEqual(await $('#bars').textContent(), initial);
  assert.notDeepEqual(await values(), original);
  assert.notDeepEqual(await study(), average);
  for (let i = 1; i <= 8; i++) {
    await page.selectOption('#seed', String(i));
    assert.equal(await $('#review').inputValue(), String(i));
    assert.equal((await values()).length, 12);
  }
  await page.selectOption('#clock', 'steady');
  for (const id of [0, 1, 2, 63]) await page.selectOption('#take', String(id));
  await page.selectOption('#seed', '1');
  await page.selectOption('#clock', 'uneven');
  await page.selectOption('#take', '3');
  assert.deepEqual(await values(), original);
  await $('#next').click();
  assert.equal(await $('#status').textContent(), direction);
  for (const width of [1024, 909, 760, 720, 605, 488, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Layout ' + width
    );
    assert.ok(
      await page.evaluate(() => [...document.querySelectorAll('canvas')].every((c) => c.clientWidth > 220)),
      'Plots ' + width
    );
    if (width === 390) await page.screenshot({ path: 'build/hammer-phone.png', fullPage: true });
  }
  await page.setInputFiles('#file', { name: 'right-only.wav', mimeType: 'audio/wav', buffer: stereo() });
  await $('#loaded').waitFor();
  assert.equal(await $('#key').isHidden(), true);
  assert.deepEqual(await study(), average);
  assert.ok((await values()).every((v) => +v > 15));
  await $('#start').evaluate((e) => {
    e.value = '2.5';
    e.dispatchEvent(new Event('change'));
  });
  assert.equal(await $('#offset').textContent(), '2.5 s');
  await $('#play').click();
  await page.waitForFunction(() => window.played.at(-1).ch === 2);
  await $('#play').click();
  await page.setInputFiles('#file', {
    name: 'broken.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from([0, 0, 4, 1]),
  });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('playable'));
  await page.selectOption('#take', '3');
  assert.deepEqual(await values(), original);
  assert.deepEqual(errors, []);
  console.log(
    'Verified all seeds, three meter modes, aligned audible markers, file playback, error recovery and ten widths offline.'
  );
} finally {
  await browser.close();
}
