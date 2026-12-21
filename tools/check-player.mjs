// Exercise the real local player bridge and release CSP. The provider below
// is in memory. A failed action or a changed track must never redirect an edit.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';
import { withPlayer } from './attach-player.mjs';

const browser = await launch({ disable: true });
const errors = [];
const at = (path) => pathToFileURL(path).href;
const wait = (n) => new Promise((ok) => setTimeout(ok, n));
async function check(fn) {
  for (let i = 0; i < 60; i++) {
    if (await fn()) return;
    await wait(80);
  }
  assert.fail('Timed out waiting for ' + fn);
}
async function open(file, setup) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150));
  });
  p.setDefaultTimeout(6500);
  if (setup) await p.addInitScript(setup);
  await p.goto(at(file));
  return p;
}

async function titleOnly(ui) {
  assert.equal(await ui.locator('.number,.time,.artist,.source').count(), 0);
  assert.doesNotMatch(await ui.locator('.deck').textContent(), /An artist|Phone speakers|\d+%/);
  assert.equal(await ui.locator('h2').evaluate((el) => getComputedStyle(el).clipPath), 'inset(50%)');
  await check(
    async () =>
      await ui.locator('.score').evaluate((el) => {
        const { width: w, height: h } = el;
        if (w < 300) return false;
        const pixels = el.getContext('2d').getImageData(0, 0, w, h).data;
        let lit = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] > 174 && pixels[i] + pixels[i + 1] + pixels[i + 2] > 290 && ++lit > 300)
            return true;
        }
        return false;
      })
  );
}
async function provider() {
  const p = await open('dist/midwinter-express/standalone.html');
  try {
    const ui = p.locator('.midwinter-player');
    const toggle = ui.locator('.toggle'),
      heart = ui.locator('button.favorite'),
      trash = ui.locator('button.trash');
    const ask = ui.locator('.ask');
    assert.equal(await ui.count(), 0);
    await p.evaluate(() => {
      window.track = {
        id: 'one',
        source: 'screen',
        title: 'The <title> & the <b>moon</b>',
        artist: 'An artist',
        output: 'Phone speakers',
        playing: false,
        favorite: false,
        position: 15,
        duration: 60,
      };
      window.calls = [];
      window.attach = (star = false, bin = false) => {
        window.detach = window.Midwinter.connect({
          read: () => window.track,
          play: (s) => {
            window.calls.push(['play', s.id]);
            window.track.playing = true;
          },
          pause: (s) => {
            window.calls.push(['pause', s.id]);
            window.track.playing = false;
          },
          ...(star
            ? {
                favorite: (s, on) => {
                  if (window.fail) throw Error('Not saved');
                  window.calls.push(['favorite', s.id, on]);
                  window.track.favorite = on;
                },
              }
            : {}),
          ...(bin
            ? {
                trash: (s) => {
                  window.calls.push(['trash', s.id]);
                  window.track = null;
                },
              }
            : {}),
        });
      };
      window.attach();
    });
    await toggle.waitFor();
    assert.equal(await ui.locator('h2').textContent(), 'The <title> & the <b>moon</b>');
    assert.equal(await ui.locator('h2 b').count(), 0);
    await titleOnly(ui);
    assert.ok(
      await p.evaluate(() => {
        try {
          window.Midwinter.connect({ read: () => null });
        } catch (e) {
          return /play/.test(e.message);
        }
        return false;
      })
    );
    await p.keyboard.press('Tab');
    assert.ok(await toggle.evaluate((b) => b.matches(':focus')));
    await p.evaluate(() => {
      window.firstDetach = window.detach;
    });
    for (const [favorite, bin] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ]) {
      await p.evaluate(([fav, trash]) => window.attach(fav, trash), [favorite, bin]);
      assert.equal(await ui.count(), 1);
      assert.equal(await heart.isVisible(), favorite);
      assert.equal(await trash.isVisible(), bin);
      await p.keyboard.press('ArrowRight');
      assert.equal(await ui.locator('button.picked').count(), 1);
      assert.equal(
        await (favorite ? heart : bin ? trash : toggle).evaluate((b) => b.matches(':focus')),
        true
      );
    }
    await p.evaluate(() => window.firstDetach());
    assert.equal(await ui.count(), 1);
    await p.keyboard.press('Space');
    await check(async () => (await toggle.getAttribute('aria-label')) === 'Pause');
    await p.keyboard.press('y');
    await p.keyboard.press('Enter');
    await check(async () => (await heart.getAttribute('aria-pressed')) === 'true');
    await p.evaluate(() => {
      window.fail = true;
    });
    await heart.click();
    await check(async () => (await ui.locator('.notice').textContent()) === 'Not saved');
    assert.equal(await heart.getAttribute('aria-pressed'), 'true');
    await p.keyboard.press('Space');
    await check(async () => (await toggle.getAttribute('aria-label')) === 'Play');
    await trash.click();
    await ask.waitFor();
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Space');
    await p.keyboard.press('MediaPlayPause');
    assert.ok(await ask.isVisible());
    await p.evaluate(() => {
      window.track = { ...window.track, source: 'another player' };
    });
    await ask.waitFor({ state: 'hidden' });
    assert.equal(await ui.locator('.notice').textContent(), 'Song changed. Nothing was removed.');
    assert.deepEqual(await p.evaluate(() => window.calls), [
      ['play', 'one'],
      ['favorite', 'one', true],
      ['pause', 'one'],
    ]);
    await p.evaluate(() => {
      window.track = { ...window.track, id: 'two', duration: NaN, title: 'In the wings '.repeat(17) };
    });
    await check(async () => (await ui.locator('h2').textContent()).startsWith('In the wings'));
    await titleOnly(ui);
    await trash.click();
    await p.keyboard.press('Escape');
    assert.ok(!(await ask.isVisible()));
    await trash.click();
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('y');
    await p.keyboard.press('Enter');
    await check(async () => await ui.locator('.deck').isHidden());
    assert.deepEqual(await p.evaluate(() => window.calls.filter(([kind]) => kind === 'trash')), [
      ['trash', 'two'],
    ]);
    await p.evaluate(() => {
      window.track = { id: 5, playing: true, position: 0, duration: 0, title: 'Radio', live: true };
    });
    await check(async () => (await ui.locator('h2').textContent()) === 'Radio');
    for (const [width, height] of [
      [320, 568],
      [360, 720],
      [390, 844],
      [540, 550],
      [844, 390],
      [1280, 720],
      [1920, 1080],
      [3840, 2160],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );
      const bounds = await ui.evaluate((host) =>
        Array.from(host.shadowRoot.querySelectorAll('.song,.actions button')).map((el) =>
          el.getBoundingClientRect().toJSON()
        )
      );
      assert.equal(bounds.length, 4);
      if (width < 710) assert.ok(Math.abs(bounds[0].top - bounds[1].top) < 12, 'one row on phones');
      for (const [i, r] of bounds.entries()) {
        assert.ok(r.left >= 0 && r.right <= width && r.top > 0 && r.bottom <= height);
        for (const q of bounds.slice(0, i))
          assert.ok(
            q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom,
            'overlap at ' + width
          );
      }
    }
    await p.evaluate(() => {
      window.track = { ...window.track, canTrash: false, canFavorite: false };
    });
    await trash.waitFor({ state: 'hidden' });
    assert.ok(!(await heart.isVisible()));
    assert.ok(await toggle.isVisible());
    await p.evaluate(() => window.detach());
    assert.equal(await ui.count(), 0);
  } finally {
    await p.close();
  }
}

async function demo() {
  const p = await open('build/now-playing.html', () => {
    // Seek the demo's real media element without exposing a test hook
    // in the downloadable page or substituting a simulated player.
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.recording = this;
      return play.call(this);
    };
  });
  try {
    const ui = p.locator('.midwinter-player');
    const title = ui.locator('h2');
    await title.waitFor();
    assert.equal(await title.innerText(), 'Overtones');
    await titleOnly(ui);
    await p.keyboard.press('Enter');
    await check(async () => (await ui.locator('.toggle').getAttribute('aria-label')) === 'Pause');
    await p.keyboard.press('y');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    await check(async () => (await ui.locator('.favorite').getAttribute('aria-pressed')) === 'true');
    await p.evaluate(() => {
      window.original = window.recording;
    });
    for (const [time, name] of [
      [10.21, 'Moonbow'],
      [20.35, 'Bell Glass'],
      [30.21, 'Afterburn'],
      [40.29, 'Night Bloom'],
      [50.3, 'Rain Rings'],
      [2, 'Overtones'],
    ]) {
      await p.evaluate((t) => {
        window.recording.currentTime = t;
      }, time);
      await check(async () => (await title.innerText()) === name);
      assert.ok(await p.evaluate(() => !window.original.paused && window.original === window.recording));
      assert.ok(
        await ui
          .locator('.favorite')
          .evaluate((el) => el.matches(':focus') && el.getAttribute('aria-pressed') === 'true')
      );
    }
    await p.keyboard.press('n');
    await check(async () => (await title.innerText()) === 'Gravity');
    await p.keyboard.press('Enter');
    await check(async () => (await ui.locator('.favorite').getAttribute('aria-pressed')) === 'true');
    await p.evaluate(() => {
      window.original = window.recording;
    });
    for (const [time, name] of [
      [9.9, 'Sea Silk'],
      [19.5, 'Cathedral'],
      [29.2, 'Night Train'],
      [38.8, 'Heartbeat'],
      [48.4, 'Moonfall'],
      [1.2, 'Gravity'],
    ]) {
      await p.evaluate((t) => {
        window.recording.currentTime = t;
      }, time);
      await check(async () => (await title.innerText()) === name);
      assert.ok(await p.evaluate(() => !window.original.paused && window.original === window.recording));
      assert.ok(
        await ui
          .locator('.favorite')
          .evaluate((el) => el.matches(':focus') && el.getAttribute('aria-pressed') === 'true')
      );
    }
    await p.keyboard.press('n');
    await check(async () => (await title.innerText()) === 'Cœur de mer');
    await p.keyboard.press('Enter');
    await check(async () => (await ui.locator('.favorite').getAttribute('aria-pressed')) === 'true');
    await p.evaluate(() => {
      window.original = window.recording;
    });
    for (const [time, name] of [
      [20.3, 'Éclipse'],
      [40.3, 'Lumière d’hiver'],
      [2.2, 'Cœur de mer'],
    ]) {
      await p.evaluate((t) => {
        window.recording.currentTime = t;
      }, time);
      await check(async () => (await title.innerText()) === name);
      assert.ok(await p.evaluate(() => !window.original.paused && window.original === window.recording));
      assert.ok(
        await ui
          .locator('.favorite')
          .evaluate((el) => el.matches(':focus') && el.getAttribute('aria-pressed') === 'true')
      );
    }
    await p.keyboard.press('n');
    await check(async () => (await title.innerText()) === 'Afterimages');
    await p.keyboard.press('n');
    await check(async () => (await title.innerText()) === 'Electric Reef');
    await p.keyboard.press('n');
    await check(async () => (await title.innerText()) === 'Crossings');
    await ui.locator('button.trash').click();
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    await check(async () => (await title.innerText()) === 'Night Drive');
    await p.keyboard.press('z');
    await check(async () => (await title.innerText()) === 'Crossings');
    await p.keyboard.press('Space');
    await check(async () => (await ui.locator('.toggle').getAttribute('aria-label')) === 'Play');
    // Feed an actual File through the drop handler, including a metacharacter
    // in the title. An inverted stereo note goes silent if the input is
    // mixed to mono. Check the actual levels sent to the screensaver.
    await p.evaluate(() => {
      const create = window.Midwinter.musicMeter;
      window.Midwinter.musicMeter = (rate) => {
        const meter = create(rate),
          read = meter.read;
        meter.read = (...args) => {
          const levels = read(...args);
          if (levels[1] > 0.6 && levels[10] > 0.7) window.heardStereo = true;
          return levels;
        };
        return meter;
      };
      const samples = 24000,
        wav = new Uint8Array(44 + 4 * samples);
      const v = new DataView(wav.buffer);
      const str = (offset, s) => wav.set(new TextEncoder().encode(s), offset);
      str(0, 'RIFF');
      v.setUint32(4, wav.length - 8, true);
      str(8, 'WAVEfmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 2, true);
      v.setUint32(24, 8000, true);
      v.setUint32(28, 32000, true);
      v.setUint16(32, 4, true);
      v.setUint16(34, 16, true);
      str(36, 'data');
      v.setUint32(40, 4 * samples, true);
      for (let j = 0; j < samples; j++) {
        const x = 4000 * Math.sin(j * Math.PI * 0.11);
        v.setInt16(44 + 4 * j, x, true);
        v.setInt16(46 + 4 * j, -x, true);
      }
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([wav], 'Glass & Brass.wav', { type: 'audio/wav' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer }));
    });
    await check(async () => (await title.innerText()) === 'Glass & Brass');
    await p.keyboard.press('Space');
    await check(async () => (await ui.locator('.toggle').getAttribute('aria-label')) === 'Pause');
    await titleOnly(ui);
    await check(() => p.evaluate(() => window.heardStereo));
    await p.keyboard.press('Space');
    await check(async () => (await ui.locator('.toggle').getAttribute('aria-label')) === 'Play');
    await ui.locator('.favorite').click();
    await check(async () => (await ui.locator('.favorite').getAttribute('aria-pressed')) === 'true');
    await ui.locator('button.trash').click();
    await ui.locator('.confirm').click();
    await check(async () => (await title.innerText()) !== 'Glass & Brass');
    await p.keyboard.press('z');
    await check(async () => (await title.innerText()) === 'Glass & Brass');
    assert.equal(await ui.locator('.favorite').getAttribute('aria-pressed'), 'true');
  } finally {
    await p.close();
  }
}

async function selfHosted() {
  const origin = 'https://player.example:8742';
  const other = 'https://elsewhere.example';
  const adapter = `window.Midwinter.connect({
    read:()=>({id:9,title:'A </script> tag',playing:true,duration:90,position:45}),
    play:()=>{},pause:()=>fetch('/pause',{method:'POST'}),
  });`;
  const html = await withPlayer(adapter.replaceAll('\n', '\r\n'), { origin });
  assert.ok(!html.includes('name="framework-home"') && !html.includes('name="framework-music"'));
  assert.ok(html.includes("connect-src 'self'") && html.includes("media-src 'self'"));
  assert.equal(html.match(/<\/script>/gi).length, 1);
  for (const url of ['file:///tmp', 'data:,test', 'https://u:p@example.org/', origin + '/subpath']) {
    await assert.rejects(withPlayer('', { origin: url }));
  }
  const p = await browser.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const actions = [];
  await p.route('**/*', (route) => {
    const request = route.request();
    if (request.method() === 'GET' && request.url().endsWith('/show'))
      return route.fulfill({ contentType: 'text/html', body: html });
    actions.push([request.method(), request.url()]);
    return route.fulfill({ json: {} });
  });
  try {
    await p.goto(other + '/show');
    assert.equal(await p.evaluate(() => typeof window.Midwinter), 'undefined');
    assert.equal(await p.locator('.midwinter-player').count(), 0);
    await p.goto(origin + '/show');
    const ui = p.locator('.midwinter-player');
    assert.equal(await ui.locator('h2').innerText(), 'A </script> tag');
    await titleOnly(ui);
    await ui.locator('button.toggle').click();
    await check(async () => actions.length > 0);
    assert.deepEqual(actions, [['POST', origin + '/pause']]);
  } finally {
    await p.close();
  }
}

try {
  await provider();
  await selfHosted();
  if (process.argv.includes('--demo')) await demo();
  assert.deepEqual(errors, []);
  console.log(
    'Provider callbacks, focus, optional actions, handoffs, title art, confirmation and layout passed.'
  );
} finally {
  await browser.close();
}
