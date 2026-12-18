// Let the paired release choose a whole show in real time. The browser is
// headless. Replay the five scores through the meter and change the title
// independently of the viewer so a stuck scene cannot stall the test clock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { movements } from './cut.mjs';
import { names } from '../src/radio/catalog.js';

function playing(songs, start) {
  const total = songs.reduce((n, s) => n + s.ticks, 0);
  let tick = Math.floor(((Date.now() - start) * 24) / 512) % total;
  for (const { id, title, ticks, chapters } of songs) {
    if (tick < ticks) {
      const position = (tick * 512) / 24000;
      return {
        id,
        title: chapters?.findLast(([t]) => t <= position)[1] ?? title,
        playing: true,
        position,
        duration: (ticks * 512) / 24000,
      };
    }
    tick -= ticks;
  }
}

export async function concert() {
  const scores = new Map();
  const songs = [];
  for (const [id, title, chapters] of [
    ['lightwriting', movements[0][1], movements],
    ['afterimages', 'Afterimages'],
    ['electric-reef', 'Electric Reef'],
    ['crossings', 'Crossings'],
    ['night-drive', 'Night Drive'],
  ]) {
    const rows = JSON.parse(await readFile('build/' + id + '.json', 'utf8'));
    scores.set(id, rows);
    songs.push({ id, title, chapters, ticks: rows.length });
  }
  let reads = 0;
  return {
    provider(start) {
      return '()=>(' + playing.toString() + ')(' + JSON.stringify(songs) + ',' + start + ')';
    },
    sample(start) {
      const { id, position } = playing(songs, start);
      const row = scores.get(id)[Math.round((position * 24000) / 512)];
      reads++;
      return [Date.now(), ...row.slice(0, 6), ...row.slice(6).map((x) => Math.round(x * 255))];
    },
    async observe(page, host, fallback) {
      const order = [],
        delays = [],
        titles = new Set();
      const frame = page.frames()[1];
      const report = (a) => {
        const sorted = a.toSorted((x, y) => x - y);
        return [0.5, 0.95, 0.99, 1].map((p) => Math.round(sorted[Math.ceil(a.length * p) - 1]));
      };
      const started = Date.now();
      // Keep focus on an idle button during every automatic handoff.
      const heart = host.locator('button.favorite');
      await page.keyboard.press('ArrowRight');
      await heart.evaluate((el) => (window.target = el));
      for (let i = 0; i < names.length; i++) {
        await page.waitForFunction(
          () => {
            const e = window.events.at(-1);
            return e && e.from !== e.to;
          },
          null,
          { polling: 200, timeout: 100000 }
        );
        await page.waitForFunction(() => {
          const e = window.events.at(-1);
          return e.from === e.to;
        });
        const rows = await page.evaluate(() => window.events.splice(0));
        const moving = rows.filter((r) => r.from !== r.to);
        const from = moving[0].from,
          to = moving[0].to;
        if (!order.length) order.push(from);
        assert.equal(from, order.at(-1));
        assert.equal(to, rows.at(-1).to);
        assert.ok(names.includes(to) && !order.slice(-6).includes(to), 'early repeat or holiday intrusion');
        order.push(to);
        assert.ok(moving.length > 10);
        assert.ok(
          moving.every(
            (e, j) =>
              e.from === from &&
              e.to === to &&
              e.phase >= (moving[j - 1]?.phase ?? 0) &&
              e.phase <= 1 &&
              e.length === 128 &&
              e.veil === 640 &&
              e.active
          )
        );
        assert.ok(await heart.evaluate((el) => el === window.target && el.matches(':focus')));
        assert.deepEqual(await page.evaluate(() => window.actions), []);
        const title = await host.locator('h2').textContent();
        const recording = songs.find(
          (s) => s.title === title || s.chapters?.some(([, name]) => name === title)
        );
        assert.ok(recording, title);
        titles.add(recording.id);
        const size = await frame.evaluate(() => {
          const canvas = document.querySelector('canvas');
          const gl = canvas.getContext('webgl2');
          return [canvas.width, canvas.height, !!gl && !gl.isContextLost()];
        });
        assert.equal(size[2], !fallback, 'renderer changed during playback');
        const gaps = moving.slice(1).map((r) => r.delay);
        delays.push(...gaps);
        console.log(i + 1, from, 'to', to, title, size.slice(0, 2), moving.length, 'cues', report(gaps));
      }
      assert.deepEqual(order.slice(0, -1).toSorted(), names.toSorted());
      assert.equal(titles.size, songs.length);
      assert.ok(reads > 10000);
      console.log(
        'Complete rotation in',
        Math.round((Date.now() - started) / 1000),
        'seconds,',
        reads,
        'meter reads'
      );
      console.log(
        delays.length,
        'intervals within automatic handoffs, median, p95, p99, max ms',
        report(delays)
      );
    },
  };
}
