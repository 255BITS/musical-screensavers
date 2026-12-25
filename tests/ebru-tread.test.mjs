import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Tread, tread } from '../src/radio/ebru-tread.js';
import { Gaits } from '../src/radio/gaits.js';
import { Skeleton } from '../src/radio/ebru-puppets.js';
import { strides } from '../src/radio/ebru-stride.js';

const model = (name) => ({
  bytes: new Uint8Array(readFileSync(`models/gait/${name}.pgn`)),
  record: JSON.parse(readFileSync(`models/gait/${name}.json`)),
});
const amble = model('amble');

// Where the end of each lower leg bone is in the drawing now.
function paws(skeleton) {
  const { rig, move } = skeleton;
  return [0, 1, 2, 3].map((leg) => {
    const { a, b } = rig.bones[5 + 2 * leg],
      q = 4 * (5 + 2 * leg),
      t = move[q + 2];
    return [
      move[q] + (b[0] - a[0]) * Math.cos(t) - (b[1] - a[1]) * Math.sin(t),
      move[q + 1] + (b[0] - a[0]) * Math.sin(t) + (b[1] - a[1]) * Math.cos(t),
    ];
  });
}

// A point of a bone, u of the way along it.
function point(skeleton, bone, u) {
  const { a, b } = skeleton.rig.bones[bone],
    [x, y, t] = skeleton.move.subarray(4 * bone, 4 * bone + 3),
    [p, q] = [u * (b[0] - a[0]), u * (b[1] - a[1])];
  return [x + p * Math.cos(t) - q * Math.sin(t), y + p * Math.sin(t) + q * Math.cos(t)];
}

// How much water there is between the end of the trunk and the head.
function open(skeleton) {
  const [a, b] = [point(skeleton, 2, 0), point(skeleton, 2, 1)],
    d = [b[0] - a[0], b[1] - a[1]];
  let least = Infinity;
  for (const bone of [12, 13])
    for (let u = 0; u <= 1; u += 0.25) {
      const p = point(skeleton, bone, u),
        r = [p[0] - a[0], p[1] - a[1]],
        t = Math.min(1, Math.max(0, (d[0] * r[0] + d[1] * r[1]) / (d[0] ** 2 + d[1] ** 2)));
      least = Math.min(least, Math.hypot(r[0] - d[0] * t, r[1] - d[1] * t));
    }
  return least - skeleton.rig.bones[2].thick - skeleton.rig.bones[13].thick;
}

test('its trunk never closes on its head, and every foot leaves the ground', () => {
  const gaits = new Gaits({ amble });
  for (const seed of [709, 4242, 28, 11, 3, 8, 1, 2, 12, 31]) {
    const walk = new Tread(gaits, seed),
      peaks = [0, 0, 0, 0];
    walk.begin();
    // Also while it stands and the trunk swings to rest.
    for (let i = 0; i < 180; i++) {
      walk.step(1 / 30, { walking: true, undo: false });
      const { move } = walk.pose();
      assert.ok(open(walk.skeleton) > 0.02, `seed ${seed}: the trunk is at the head at step ${i}`);
      assert.ok(move[4 * 13 + 2] - move[4 * 2 + 2] < tread.curl[1], 'the trunk stays open');
      const [x, y] = point(walk.skeleton, 13, 1);
      assert.ok(x < 1.7 && y < 0.97, 'the end of the trunk is inside the rim');
      walk.feet.forEach((foot, leg) => (peaks[leg] = Math.max(peaks[leg], foot.y - walk.legs[leg].foot[1])));
    }
    peaks.forEach((peak, leg) =>
      assert.ok(peak > (leg < 2 ? 0.055 : 0.04) && peak < 0.07, `seed ${seed}: leg ${leg} is lifted ${peak}`),
    );
  }
});

for (const seed of [709, 11, 3])
  test(`the tray elephant walks from its drawing and its planted feet stay (seed ${seed})`, () => {
    const walk = new Tread(new Gaits({ amble }), seed);
    walk.begin();
    const drawn = walk.skeleton.rig.bones.filter((_, i) => i > 3 && i < 12 && i % 2).map((bone) => bone.b);
    for (const [leg, [x, y]] of paws(walk.pose()).entries())
      assert.ok(Math.hypot(x - drawn[leg][0], y - drawn[leg][1]) < 0.01, `leg ${leg} starts as drawn`);
    let last = null,
      planted = 0,
      highest = 0,
      ahead = 0;
    for (let i = 0; i < 135; i++) {
      walk.step(1 / 30, { walking: true, undo: false });
      walk.pose();
      const now = paws(walk.skeleton),
        down = walk.feet.map((foot) => foot.down);
      // No leg folds under it, and none is pulled out of shape.
      for (const foot of walk.feet) {
        assert.ok(Math.abs(foot.fold) < (foot.down ? 1e-6 : 0.95), 'a leg that stands is a pillar');
        assert.ok(foot.long > 0.75 && foot.long < 1.15);
      }
      assert.ok(down.filter(Boolean).length >= 2, 'it is never in the air');
      for (const bone of [3, 12, 13]) ahead = Math.max(ahead, walk.skeleton.move[4 * bone]);
      now.forEach(([x, y], leg) => {
        highest = Math.max(highest, y - drawn[leg][1]);
        if (!last || !down[leg] || !last.down[leg]) return;
        assert.ok(Math.abs(x - last.now[leg][0]) < 1e-4, `leg ${leg} slid at step ${i}`);
        planted++;
      });
      last = { now, down };
    }
    assert.ok(walk.way > 0.95 * tread.far, 'it goes forward');
    assert.ok(ahead < 1.7, 'its trunk stays inside the rim');
    for (const [leg, [x, y]] of paws(walk.skeleton).entries())
      assert.ok(Math.hypot(x - walk.way - drawn[leg][0], y - drawn[leg][1]) < 0.02, `leg ${leg} ends as drawn`);
    assert.ok(planted > 100);
    assert.ok(highest > 0.02 && highest < 0.12, 'a foot is lifted, a little');
  });

test('the paper elephant stands on straight legs, and what stands goes back with the ground', () => {
  const { elephant: trot } = strides(new Gaits({ amble, gait: model('gait') })),
    skeleton = new Skeleton();
  skeleton.take('elephant');
  const drawn = skeleton.rig.bones.filter((_, i) => i > 3 && i < 12 && i % 2).map((bone) => bone.b);
  let last = null,
    planted = 0;
  for (let i = 0; i <= 64; i++) {
    const cycles = i / 64;
    skeleton.pose(0, 1, { trot, cycles, legs: 1, rise: 0 });
    const now = paws(skeleton),
      down = [1, 3, 0, 2].map((leg) => trot.stride.foot(leg, cycles).down);
    now.forEach(([x, y], leg) => {
      if (!down[leg]) return;
      assert.ok(Math.abs(y - drawn[leg][1]) < 1e-5, 'it stands on the line');
      const q = 4 * (4 + 2 * leg),
        bend = skeleton.move[q + 6] - skeleton.move[q + 2];
      assert.ok(Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend))) < 0.4, `leg ${leg} is straight`);
      if (!last?.down[leg]) return;
      assert.ok(Math.abs(x - last.now[leg][0] + trot.long / 64) < 1e-4, `leg ${leg} slid`);
      planted++;
    });
    last = { now, down };
  }
  assert.ok(planted > 120);
});
