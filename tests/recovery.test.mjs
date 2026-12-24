import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backoff, graphics, strikes } from '../src/recovery.js';
import { Program, menu, programFor } from '../src/program.js';
import { Playlist } from '../src/radio/playlist.js';
import { rotation } from '../src/radio/catalog.js';
import { models } from './load.mjs';

test('three failures within a minute, not three in a day', () => {
  const rare = strikes();
  for (const t of [0, 40000, 80000, 120000]) assert.equal(rare(t), false);
  const burst = strikes();
  assert.deepEqual([0, 1000, 59000].map(burst), [false, false, true]);
});

test('a failing renderer waits longer each time and recovers after a quiet spell', () => {
  const wait = backoff();
  assert.deepEqual([0, 1000, 3000].map(wait), [1000, 2000, 4000]);
  let t = 3000,
    last;
  for (let i = 0; i < 10; i++) last = wait((t += 60000));
  assert.equal(last, 60000);
  assert.equal(wait(t + 200000), 1000);
});

// A viewer with stand-ins for the two renderers, the canvas and the clock.
function stage({ accelerated = true, isolate = true, build, sketch } = {}) {
  const log = { theaters: [], papers: [], clock: 0 };
  let shown;
  function element() {
    const listeners = new Map();
    const node = {
      listeners,
      addEventListener: (type, call) => listeners.set(type, call),
      removeEventListener: (type) => listeners.delete(type),
      cloneNode: element,
      replaceWith(next) {
        assert.equal(shown, node, 'replaced a detached canvas');
        shown = next;
      },
    };
    return node;
  }
  const surface = (shown = element());
  const gl = { lost: false, isContextLost: () => gl.lost };
  function renderer(list, extra) {
    const r = {
      drawn: [],
      songs: 0,
      disposed: false,
      draw(t) {
        r.fail?.();
        r.drawn.push(t);
      },
      music: () => r.songs++,
      resize() {},
      ...extra,
    };
    list.push(r);
    return r;
  }
  const view = graphics({
    canvas: surface,
    gl,
    accelerated,
    isolate,
    now: () => log.clock,
    frameQueue: () => ({ ready: () => true, submitted() {} }),
    theater(canvas, hooks) {
      assert.equal(canvas, surface);
      assert.equal(shown, surface, 'WebGL must draw on the visible original canvas');
      build?.(hooks);
      const r = renderer(log.theaters, {
        hooks,
        rejected: [],
        reject(name) {
          r.rejected.push(name);
          r.fail = null;
          return true;
        },
        dispose: () => (r.disposed = true),
      });
      return r;
    },
    paper(canvas) {
      assert.notEqual(canvas, surface);
      sketch?.();
      return renderer(log.papers, { canvas });
    },
  });
  const event = (type) => {
    let prevented = false;
    surface.listeners.get(type)?.({ preventDefault: () => (prevented = true) });
    return prevented;
  };
  return {
    view,
    log,
    gl,
    surface,
    shown: () => shown,
    lose() {
      gl.lost = true;
      return event('webglcontextlost');
    },
    restore() {
      gl.lost = false;
      event('webglcontextrestored');
    },
  };
}
const broken = (scene) => () => {
  throw Object.assign(new Error('broken'), scene && { scene });
};

test('a broken scene is skipped and WebGL keeps drawing', (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const s = stage();
  const [gallery] = s.log.theaters;
  assert.equal(s.view.draw(1), true);
  gallery.fail = broken('koi');
  assert.equal(s.view.draw(2), true);
  assert.deepEqual(gallery.rejected, ['koi']);
  assert.deepEqual(gallery.drawn, [1, 2]);
  assert.equal(s.log.papers.length, 0);
  // Rare failures over a long session never add up to a fallback.
  for (const name of ['opal', 'manta', 'comb']) {
    s.log.clock += 61000;
    gallery.fail = broken(name);
    s.view.draw(3);
  }
  assert.equal(s.log.papers.length, 0);
  assert.equal(s.shown(), s.surface);
});

test('three broken scenes in a minute fall back to Canvas and release WebGL', (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const s = stage();
  const [gallery] = s.log.theaters;
  for (const name of ['koi', 'opal', 'manta']) {
    gallery.fail = broken(name);
    assert.equal(s.view.draw(5), true);
  }
  assert.equal(gallery.disposed, true);
  assert.equal(s.log.papers.length, 1);
  assert.deepEqual(s.log.papers[0].drawn, [0]);
  assert.notEqual(s.shown(), s.surface);
  assert.equal(s.surface.listeners.size, 0);
});

test('an exception without a scene, or any exception in QA, falls back at once', (t) => {
  t.mock.method(console, 'error', () => {});
  for (const [isolate, scene] of [
    [true, undefined],
    [false, 'koi'],
  ]) {
    const s = stage({ isolate });
    s.log.theaters[0].fail = broken(scene);
    s.view.draw(1);
    assert.equal(s.log.papers.length, 1);
    assert.equal(s.log.theaters[0].disposed, true);
  }
});

test('a scene that cannot be built is left out of the next attempt', (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const s = stage({
    build({ banned }) {
      if (!banned.has('koi')) broken('koi')();
    },
  });
  assert.equal(s.log.theaters.length, 1);
  assert.equal(s.log.papers.length, 0);
  assert.deepEqual([...s.log.theaters[0].hooks.banned], ['koi']);
});

test('a failure reported during idle warmup skips only that scene', (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const s = stage();
  const [gallery] = s.log.theaters;
  gallery.hooks.failed(Object.assign(new Error('compile'), { scene: 'vault' }));
  assert.deepEqual(gallery.rejected, ['vault']);
  assert.equal(s.log.papers.length, 0);
});

test('a lost context shows Canvas, then rebuilds WebGL as often as it is rare', (t) => {
  t.mock.method(console, 'warn', () => {});
  const s = stage();
  for (let round = 1; round <= 4; round++) {
    const theater = s.log.theaters.at(-1);
    s.view.draw(100 * round);
    assert.equal(s.lose(), true, 'preventDefault allows restoration');
    assert.equal(theater.disposed, true);
    assert.equal(s.view.draw(100 * round + 1), true);
    s.view.music();
    assert.equal(s.log.papers.length, round);
    assert.equal(s.log.papers.at(-1).songs, 1);
    s.restore();
    assert.equal(s.shown(), s.surface);
    assert.equal(s.view.draw(100 * round + 3), true);
    // The new show starts from its own time zero.
    assert.deepEqual(s.log.theaters.at(-1).drawn, [2]);
    s.log.clock += 61000;
  }
  assert.equal(s.log.theaters.length, 5);
  assert.equal(s.surface.listeners.size, 2);
});

test('a draw that notices the loss before its event does not blame a scene', (t) => {
  t.mock.method(console, 'error', () => {});
  const s = stage();
  s.gl.lost = true;
  s.log.theaters[0].fail = broken('koi');
  assert.equal(s.view.draw(1), true);
  assert.deepEqual(s.log.theaters[0].rejected, []);
  assert.equal(s.lose(), true);
  s.restore();
  assert.equal(s.log.theaters.length, 2);
  assert.equal(s.log.theaters[1].hooks.banned.size, 0);
});

test('repeated losses in a short time stay on Canvas', (t) => {
  t.mock.method(console, 'warn', () => {});
  const s = stage();
  for (let i = 0; i < 2; i++) {
    s.lose();
    s.restore();
    s.log.clock += 1000;
  }
  assert.equal(s.lose(), false);
  assert.equal(s.surface.listeners.size, 0);
  s.restore();
  assert.equal(s.log.theaters.length, 3);
  assert.equal(s.view.draw(9), true);
  assert.notEqual(s.shown(), s.surface);
});

test('a failing Canvas renderer is not rebuilt every frame', (t) => {
  t.mock.method(console, 'error', () => {});
  let builds = 0,
    healthy = false;
  const s = stage({
    accelerated: false,
    sketch() {
      builds++;
      if (!healthy) broken()();
    },
  });
  for (let frame = 0; frame < 300; frame++) {
    s.log.clock = frame * 33;
    assert.equal(s.view.draw(frame / 30), false);
    assert.equal(s.view.frameRate, 30);
    s.view.music();
    s.view.resize();
  }
  assert.equal(builds, 4);
  healthy = true;
  s.log.clock = 60000;
  assert.equal(s.view.draw(60), true);
  // A draw that throws is put aside in the same way.
  s.log.papers[0].fail = broken();
  assert.equal(s.view.draw(61), false);
  assert.equal(s.view.draw(61.1), false);
  assert.equal(builds, 5);
});

test('the gallery drops a current or upcoming piece and plays the rest', () => {
  const list = new Playlist(31, null, models.nets.setlist);
  const first = list.current.name;
  assert.equal(list.reject(first), true);
  assert.notEqual(list.current.name, first);
  assert.deepEqual(list.entries, [list.current]);
  list.skip();
  list.advance(1, undefined, false);
  const next = list.upcoming.name;
  assert.equal(list.reject(next), true);
  assert.equal(list.upcoming, null);
  assert.deepEqual(list.entries, [list.current]);
  const seen = new Set();
  let time = 1;
  for (let i = 0; i < 3 * rotation.length; i++) {
    list.skip();
    list.advance((time += 4));
    list.advance((time += 4));
    seen.add(list.current.name);
  }
  assert.equal(seen.size, rotation.length - 2);
  assert.ok(!seen.has(first) && !seen.has(next));
});

test('a holiday programme drops a failed scene, and a single scene cannot', () => {
  const show = new Program(5, menu, null, models.nets.overture);
  const gone = [show.current.name];
  assert.equal(show.reject(gone[0]), true);
  gone.push(menu.map((row) => row[0]).find((name) => name !== gone[0] && name !== show.current.name));
  assert.equal(show.reject(gone[1]), true);
  for (let time = 1; time < 2000; time++) {
    show.advance(time);
    assert.ok(!gone.includes(show.current.name));
  }
  const banned = new Set();
  const alone = programFor({ name: 'woodchuck' }, 5, null, models.nets, banned);
  assert.equal(alone.reject('woodchuck'), false);
  assert.throws(() => programFor({ name: 'woodchuck' }, 5, null, models.nets, new Set(['woodchuck'])), /scene/);
  const christmas = programFor({ name: 'christmas' }, 5, null, models.nets, new Set(['wishes']));
  assert.ok(christmas.entries.every((row) => row.name !== 'wishes'));
});
