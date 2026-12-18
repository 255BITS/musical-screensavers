import { test } from 'node:test';
import assert from 'node:assert/strict';
import { excerpt } from '../tools/cut.mjs';
import { trailerCut } from '../tools/trailer/cut.mjs';
import { models } from './load.mjs';
import { tabbyPerformance } from '../src/tabby.js';

test('the trailer cuts exactly on the score and preserves every rail frame', () => {
  // The test renderer injects this function into the page without module scope.
  const cut = trailerCut();
  const frames = [];
  const starts = [];
  for (let i = 0; i < 3168; ) {
    const changed = cut.advance(i / 60);
    const s = cut.current;
    if (changed || !i) {
      starts.push([s.name, i]);
      assert.equal(s.elapsed, 0);
    }
    assert.ok(s.elapsed >= 0 && s.elapsed < s.length);
    if (s.name === 'railway') {
      frames.push(i);
      i++;
    } else {
      i += 2;
    }
  }
  assert.deepEqual(starts, [
    ['illumination', 0],
    ['wishes', 192],
    ['railway', 768],
    ['railway', 1152],
    ['hearth', 1536],
    ['illumination', 2304],
  ]);
  assert.deepEqual(
    frames,
    Array.from({ length: 768 }, (_, i) => 768 + i)
  );
  assert.equal(cut.visits, starts.length);
});

test('all camera moves have finite coordinates and follow the locomotive both ways', () => {
  for (const direction of [0, Math.PI]) {
    const cut = trailerCut();
    let looks = 0;
    const offsets = [];
    const engine = { rotation: { y: direction }, position: { x: 0 } };
    for (const shot of cut.entries) {
      shot.world = {
        scene: {
          getObjectByName(name) {
            assert.equal(name, 'Midwinter Express');
            return engine;
          },
        },
        camera: {
          position: { x: -0.28, z: 7.3 },
          setViewOffset(...args) {
            offsets.push(args[2]);
          },
        },
        updates: [],
        look(eye, target, fov) {
          assert.ok([...eye, ...target, fov].every(Number.isFinite));
          assert.ok(fov > 0 && fov < 90);
          looks++;
        },
      };
      assert.equal(shot.world.updates.length, 1);
    }
    for (let i = 0; i < 3168; i++) {
      cut.advance(i / 60);
      const s = cut.current;
      engine.position.x = Math.cos(direction) * (s.elapsed - 6.4);
      s.world.updates[0](s.elapsed);
    }
    assert.equal(looks, 3168);
    assert.equal(offsets.length, 864);
    assert.equal(offsets[0], 0);
    assert.equal(offsets.at(-1), 451);
    assert.ok(offsets.every((x, i) => !i || x >= offsets[i - 1]));
  }
});

test('the scenic cut keeps both train trips continuous through every rail frame', () => {
  const cut = excerpt();
  const starts = [];
  const frames = [];
  for (let i = 0; i < 3168; ) {
    const t = i / 60;
    const changed = cut.advance(t);
    const shot = cut.current;
    if (changed || i === 0) starts.push([shot.name, i]);
    if (shot.name === 'railway') {
      if (i === 1152) assert.equal(cut.outgoing, null);
      frames.push(i);
      i++;
    } else i += 2;
    assert.ok(shot.elapsed >= 0 && shot.elapsed - shot.start < shot.length);
    if (cut.outgoing) assert.ok(cut.outgoing.elapsed > 0);
    assert.ok(cut.blend >= 0 && cut.blend <= 1);
  }
  assert.deepEqual(starts, [
    ['wishes', 0],
    ['railway', 768],
    ['railway', 1152],
    ['hearth', 1536],
    ['hearth', 1920],
    ['illumination', 2304],
  ]);
  assert.deepEqual(
    frames,
    Array.from({ length: 768 }, (_, i) => i + 768)
  );
  assert.notEqual(cut.entries[1].seed, cut.entries[2].seed);
  assert.equal(trailerCut().titles, false);
  assert.notEqual(cut.titles, false);
});

test('the two previews show different tabby behavior on the quiet opening draw', () => {
  function gestures(cut) {
    return cut.entries
      .filter((s) => s.name === 'hearth')
      .map((s) => {
        const cat = tabbyPerformance(models.nets, s.seed);
        cat.begin(s.start, s.length);
        const pose = cat.pose(0);
        assert.ok(pose.start > 0 && pose.start + pose.pace * 3.5 < 5);
        return pose.action;
      });
  }
  assert.deepEqual(gestures(excerpt()), ['wash', 'bat']);
  assert.deepEqual(gestures(trailerCut()), ['yawn']);
});

test('long benchmark cuts keep their exposure across cold and warm arrivals', () => {
  const clips = [
    { name: 'polar', in: 0 },
    { name: 'koi', in: 66 },
  ];
  const live = excerpt(clips);
  live.current.world = { exposure: 0.95 };
  live.advance(64);
  assert.equal(live.current.world.exposure, 0.95);
  assert.equal(live.advance(66), true);
  assert.equal(live.current.name, 'koi');
  assert.equal(live.current.world, undefined);
  const film = excerpt(clips, 63);
  film.current.world = { exposure: 0.95 };
  film.advance(63.5);
  assert.equal(film.current.world.exposure, 0.95 * 0.5 ** 2.4);
  film.advance(64);
  assert.equal(film.current.world.exposure, 0);
});
