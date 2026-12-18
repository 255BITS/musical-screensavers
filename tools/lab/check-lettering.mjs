import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Hash the two halves separately. The raw generator should stay still
// through the reveal. Rewinding should recover the identical moving ink.
export async function inkAt(page, tick, weight = false) {
  return page.evaluate(
    ([i, weight]) => {
      const bar = document.querySelector('#position');
      bar.value = String(i);
      bar.dispatchEvent(new Event('input'));
      // Read a copy. Repeated getImageData calls on the live canvas can
      // switch its rasterizer halfway through this comparison in Chromium.
      const card = document.createElement('canvas');
      card.width = 960;
      card.height = 540;
      const c = card.getContext('2d', { willReadFrequently: true });
      c.globalCompositeOperation = 'copy';
      function pixels(key, x, width) {
        c.drawImage(document.querySelector(key), 0, 0);
        const rgba = c.getImageData(x, 0, width, 540).data;
        let hash = 0;
        let lit = 0;
        for (let k = 0; k < rgba.length; k += 4) {
          if (rgba[k + 3] > 95 && rgba[k + 1] > 120) lit++;
          hash = Math.imul(hash ^ ((rgba[k] << 16) | (rgba[k + 1] << 8) | rgba[k + 2]), 16777619);
        }
        return [hash, lit];
      }
      if (weight)
        return {
          linked: pixels('#writing', 0, 960),
          solo: pixels('#solo', 0, 960),
          wireA: pixels('#wireA', 0, 960),
          wireB: pixels('#wireB', 0, 960),
        };
      return {
        title: pixels('#writing', 0, 960),
        points: pixels('#proof', 0, 480),
        live: pixels('#proof', 480, 480),
      };
    },
    [tick, weight]
  );
}

export async function checkLettering(page, ready, preview) {
  const select = async (selector, value) => {
    await page.selectOption(selector, value);
    await ready();
  };
  const set = async (value) => {
    await page.fill('#line', value);
    await page.press('#line', 'Enter');
  };
  await select('#from', 'medusa');
  await select('#to', 'mirage');
  await select('#style', 'wave');
  await select('#music', '5');
  await page.click('#lettering');
  await ready();
  assert.equal(await page.locator('#mark option').count(), 9);
  assert.match(await page.locator('#recipe').innerText(), /4,855 particles.*7 character GANs/);
  assert.equal(await page.inputValue('#mark'), '1');
  assert.equal(await page.locator('#raw').innerText(), '2,048 learned points');
  assert.equal(await page.locator('#printed').innerText(), '682 live grains');
  assert.match(await page.locator('#mark option:checked').textContent(), /œ/);
  const first = await inkAt(page, 0);
  const mid = await inkAt(page, 43);
  const last = await inkAt(page, 90);
  assert.deepEqual(await inkAt(page, 43), mid);
  assert.deepEqual(mid.points, first.points);
  assert.deepEqual(mid.points, last.points);
  assert.notEqual(first.title[0], mid.title[0]);
  assert.notEqual(mid.title[0], last.title[0]);
  assert.notEqual(first.live[0], last.live[0]);
  assert.ok(mid.title[1] > 1000 && mid.points[1] > 700 && mid.live[1] > 350);
  if (preview) {
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: 'previews/lightwriting-lab.jpg',
      type: 'jpeg',
      quality: 94,
      fullPage: true,
      animations: 'disabled',
    });
  }
  await select('#music', '3');
  const quiet = await inkAt(page, 43);
  assert.deepEqual(quiet.points, mid.points);
  assert.notEqual(quiet.live[0], mid.live[0]);
  await select('#music', '5');
  assert.deepEqual(await inkAt(page, 43), mid);
  // Changing the lens must have no effect on the actual letters.
  await select('#mark', '0');
  const another = await inkAt(page, 43);
  assert.deepEqual(another.title, mid.title);
  assert.notEqual(another.points[0], mid.points[0]);
  await set('Éclipse');
  const acute = await inkAt(page, 31);
  await set('Éclipse'.normalize('NFD'));
  assert.deepEqual(await inkAt(page, 31), acute);
  for (const text of ['№ 9', '42°', 'Lumière d’hiver', 'An extremely long piece of music in two parts']) {
    await set(text);
    assert.doesNotMatch(await page.locator('#recipe').innerText(), /brush/);
  }
  await set('42°');
  await select('#mark', '2');
  assert.ok((await inkAt(page, 36)).live[1] > 100);
  await set('نجوم الليل في البحر');
  assert.match(await page.locator('#raw').innerText(), /brush points/);
  assert.ok((await inkAt(page, 60)).live[1] > 250);
  await set('🎵 L’été');
  assert.match(await page.locator('#recipe').innerText(), /brush/);
  for (const value of ['', '\u00ad', '\u200b']) {
    await set(value);
    assert.match(await page.locator('#recipe').innerText(), /Sample/);
    assert.ok((await inkAt(page, 40)).live[1] > 200);
  }
  for (const width of [1332, 940, 768, 701, 390, 320]) {
    await page.setViewportSize({ width, height: 810 });
    assert.ok(
      await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth),
      'Lettering overflow at ' + width
    );
    const [a, b, controls] = await Promise.all(
      ['#writing', '#proof', '.transport'].map((key) => page.locator(key).boundingBox())
    );
    assert.ok(a.y + a.height <= controls.y);
    assert.ok(width > 700 ? b.y + b.height <= controls.y : controls.y + controls.height <= b.y);
  }
  await page.setViewportSize({ width: 1332, height: 800 });
  await set('Cœur de mer');
  await page.click('#timing');
  await ready();
  assert.ok((await page.locator('#writing').isHidden()) && (await page.locator('#microscope').isHidden()));
}

export async function checkWeight(page, ready, preview) {
  await page.click('#weight');
  await ready();
  assert.equal(await page.locator('#lead').innerText(), 'Linked letters');
  assert.equal(await page.locator('#comparison').innerText(), 'Independent letters');
  assert.equal(await page.locator('#mark').isVisible(), false);
  assert.match(await page.locator('#recipe').innerText(), /Mantle .*4,855 particles/);
  const picture = (i) => inkAt(page, i, true);
  const before = await picture(0);
  assert.deepEqual(before.wireA, before.wireB);
  assert.ok(before.wireA[1] > 480, 'The prelude should already be on the wire');
  const pose = await picture(49);
  assert.notDeepEqual(pose.wireA, pose.wireB, 'Exchanging momentum must change the pluck');
  assert.notDeepEqual(pose.linked, pose.solo);
  const held = await picture(90);
  assert.deepEqual(held.linked, held.solo);
  assert.ok(held.linked[1] > 1000);
  assert.deepEqual(await picture(49), pose);
  if (preview) {
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: 'previews/gravity-lab.jpg',
      type: 'jpeg',
      quality: 94,
      fullPage: true,
      animations: 'disabled',
    });
  }
  await page.selectOption('#gesture', 'out');
  const leave = await picture(43);
  assert.notDeepEqual(leave.linked, leave.solo);
  assert.notDeepEqual(leave.linked, pose.linked);
  const gone = await picture(90);
  assert.deepEqual(gone.linked, gone.solo);
  assert.equal(gone.linked[1], 0);
  assert.ok(gone.wireA[1] > 600, 'The wire should outlast the title');
  await page.selectOption('#gesture', 'both');
  // A wave may still cover the local word in jellyfish even after the
  // global clock has crossed halfway. The local wipe decides the exit.
  assert.match(await page.locator('#recipe').innerText(), /Mantle → (Soundings|Infall)/);
  const rest = await picture(45);
  assert.deepEqual(rest.linked, rest.solo);
  for (const i of [22, 69]) {
    const { linked, solo } = await picture(i);
    assert.notDeepEqual(linked, solo);
    assert.ok(linked[1] > 20);
  }
  for (const width of [960, 701, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth),
      'Motion comparison overflow at ' + width
    );
    const [a, b, controls] = await Promise.all(
      ['#writing', '#solo', '.transport'].map((k) => page.locator(k).boundingBox())
    );
    assert.ok(a.y + a.height <= controls.y);
    assert.ok(width > 700 ? b.y + b.height <= controls.y : controls.y + controls.height <= b.y);
  }
  await page.setViewportSize({ width: 1332, height: 800 });
  await page.click('#timing');
  await ready();
  assert.ok(await page.locator('#solo').isHidden());
  assert.ok(await page.locator('#wireA').isHidden());
  assert.ok(await page.locator('#wireB').isHidden());
}

// An optional tour puts every serif mark under the lens once. Include the
// narrowest forms and detached accents, with every scene on both sides.
export async function checkAtlas(page, ready, names, styles) {
  const book = JSON.parse(await readFile('models/letterpress/marks.json', 'utf8'));
  const letters = Object.keys(book)
    .filter((name) => name.startsWith('roman'))
    .map((name) => String.fromCodePoint(Number(name.slice(5))));
  const fields = new Set();
  await page.click('#lettering');
  await ready();
  for (let i = 0; i < names.length; i++) {
    const line = letters.filter((_, j) => j % names.length === i);
    const from = names[i],
      to = names[(i + 19) % names.length],
      style = styles[i % styles.length];
    await page.evaluate(
      ({ from, to, style }) => {
        document.querySelector('#from').value = from;
        document.querySelector('#to').value = to;
        document.querySelector('#style').value = style;
        document.querySelector('#from').dispatchEvent(new Event('change'));
      },
      { from, to, style }
    );
    await ready();
    await page.fill('#line', line.join(''));
    await page.press('#line', 'Enter');
    const labels = await page.locator('#mark option').allTextContents();
    assert.deepEqual(
      labels,
      line.map((ch, j) => j + 1 + ' · ' + ch),
      from + ' → ' + to
    );
    let title;
    for (const [j, ch] of line.entries()) {
      await page.selectOption('#mark', String(j));
      const at = await inkAt(page, 27 + (i % 40));
      assert.equal(await page.locator('#raw').innerText(), '2,048 learned points', ch);
      assert.equal(at.title[0], title ?? at.title[0], ch);
      assert.ok(at.title[1] > 50 && at.live[1] > 30, ch + ' on ' + from + ' → ' + to);
      title = at.title[0];
      fields.add(at.points[0]);
    }
  }
  assert.equal(fields.size, letters.length);
  console.log('Lettering checked', fields.size, 'distinct character clouds across', names.length, 'pairs');
}

// Listen to the actual bytes supplied to the browser. Both the voice of
// the stroke and the movement of the scene must reach the PCM samples.
export async function checkInstrument(page, ready) {
  const sound = async () => {
    await ready();
    await page.waitForFunction(() => window.studyAudio.readyState >= 2);
    return page.evaluate(() => {
      const audio = window.studyAudio;
      const data = atob(audio.src.split(',')[1]);
      if (!audio.paused || !audio.muted || data.length !== 288044 || !data.startsWith('RIFF'))
        throw Error('Unexpected title audition');
      let hash = 0;
      for (let i = 44; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
      return hash;
    });
  };
  const change = async (text) => {
    await page.fill('#line', text);
    await page.press('#line', 'Enter');
    return sound();
  };
  await page.selectOption('#music', { label: 'Title music' });
  const initial = await sound();
  assert.ok(await page.isVisible('#line'));
  assert.match(await page.innerText('#recipe'), /9 voices/);
  await page.click('#weight');
  assert.equal(await sound(), initial);
  const first = await inkAt(page, 26, true);
  const other = await change('Éclipse');
  assert.notEqual(other, initial);
  assert.equal(await change('Éclipse'.normalize('NFD')), other);
  const current = await inkAt(page, 26, true);
  assert.notDeepEqual(first.wireA, current.wireA);
  await page.click('#swap');
  assert.notEqual(await sound(), other);
  await page.click('#swap');
  assert.equal(await sound(), other);
  assert.equal(await change('Cœur de mer'), initial);
  assert.deepEqual(await inkAt(page, 26, true), first);
  await page.click('#timing');
  await ready();
  assert.notEqual(await change('نجوم الليل'), initial);
  assert.equal(await change(''), initial);
  assert.match(await page.innerText('#recipe'), /Sample/);
  assert.equal(await change('Cœur de mer'), initial);
  await page.selectOption('#music', '5');
  await ready();
  assert.ok(await page.isHidden('#line'));
}
