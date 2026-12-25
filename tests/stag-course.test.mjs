// The stag of light: its hoofs stay where they are put, it goes the way it
// faces, stands on straight legs, bounds across the picture and stops where it
// covers its stars.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gaits } from '../src/radio/gaits.js';
import { StagLegs, flight } from '../src/radio/wonders/lampyris-stride.js';

const load = (name) => ({
  bytes: new Uint8Array(readFileSync(new URL(`../models/gait/${name}.pgn`, import.meta.url))),
  record: JSON.parse(readFileSync(new URL(`../models/gait/${name}.json`, import.meta.url))),
});
const gaits = new Gaits({ gait: load('gait'), leap: load('leap') });
const leaps = 14.2,
  bends = leaps - 5.6;
const eye = { x: 0.6, y: 8.95, z: -16.6 };

function act(hand) {
  const mesh = () => ({ material: { uniforms: {} } });
  const frames = [];
  const herald = {
    size: 1.95,
    dust: mesh(),
    strokes: mesh(),
    twin: { body: mesh(), eyes: mesh() },
    own: { nod: { value: { x: 0, y: 0, z: 0, w: 0 } } },
    pose: (limbs, a, b, bow, at, heading, size, pitch) => frames.push({ limbs, at, heading, size, pitch }),
  };
  const stag = new StagLegs(gaits, herald);
  const place = { x: 1.2 * hand, y: -79, z: hand > 0 ? -0.28 : 0.28 - Math.PI, w: 8.51 };
  stag.plan({
    hand,
    at: [-5.2 * hand, -12.6],
    bends,
    leaps,
    ground: () => 0.45,
    eye: { ...eye, x: eye.x * hand },
    stars: { own: { place: { value: place }, foot: { value: 31.5 } } },
  });
  for (let t = 0; t < leaps + flight + 0.2; t += 1 / 60) {
    stag.step(t, 1 / 60);
    Object.assign(frames.at(-1), { t, down: stag.feet.map((f) => f.down) });
  }
  return { frames, place };
}

// Where the rig puts a hoof ahead of the body, level ground, without the lean.
function ahead({ limbs, pitch }, i) {
  const [hx, hy, fx, lean] = i < 2 ? [0.32, 0.43, 0.36, -1] : [-0.55, 0.56, -0.62, 1];
  const turn = ([x, y], [a, b], by) => [
    a + Math.cos(by) * (x - a) - Math.sin(by) * (y - b),
    b + Math.sin(by) * (x - a) + Math.cos(by) * (y - b),
  ];
  const p = turn([fx, 0.03], [hx, hy], lean * limbs.fold[i]);
  return turn(turn(p, [hx, 0.9], limbs.gait[i]), [-0.1, 0.95], pitch)[0];
}

for (const hand of [1, -1])
  test(`the stag of light keeps its feet and its heading, hand ${hand}`, () => {
    const { frames, place } = act(hand);
    const slips = [];
    let worst = 1;
    for (let i = 1; i < frames.length; i++) {
      const [a, b] = [frames[i - 1], frames[i]];
      const gone = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]);
      assert.ok([...b.at, b.heading, b.pitch, ...b.limbs.gait, ...b.limbs.fold].every(Number.isFinite));
      if (gone < 0.25 / 60) continue;
      const nose =
        (Math.cos(b.heading) * (b.at[0] - a.at[0]) + Math.sin(b.heading) * (b.at[2] - a.at[2])) / gone;
      worst = Math.min(worst, nose);
      for (let k = 0; k < 4; k++)
        if (a.down[k] && b.down[k]) slips.push(1 + (b.size * ahead(b, k) - a.size * ahead(a, k)) / gone);
    }
    slips.sort((x, y) => x - y);
    const mean = slips.reduce((x, y) => x + y) / slips.length;
    assert.ok(Math.abs(slips[slips.length >> 1]) < 0.05 && Math.abs(mean) < 0.12, `slips ${mean}`);
    assert.ok(worst > 0.9, `nose against its way ${worst}`);
    // Between the eye and its stars, and as large as they look from there.
    const end = frames.at(-1),
      part = end.size / place.w;
    assert.ok(part > 0.3 && part < 0.7, `size ${end.size}`);
    ['x', 'y', 'z'].forEach((k, i) => {
      const star = [place.x, 31.5, place.y][i],
        from = k === 'x' ? eye.x * hand : eye[k];
      if (k !== 'y') assert.ok(Math.abs(end.at[i] - from - part * (star - from)) < 0.05, `${k} ${end.at[i]}`);
    });
  });

test('the stag of light stands on straight legs, and no joint snaps', () => {
  const { frames } = act(1);
  // The angle between the two bones of a hind leg, in degrees.
  const angles = frames
    .filter(({ t, down }) => t > bends - 0.1 && t < bends + 2.7 && down.every(Boolean))
    .flatMap(({ limbs }) => [2, 3].map((i) => 180 - (Math.abs(limbs.fold[i] - 0.154) * 180) / Math.PI));
  assert.ok(angles.length > 200);
  const mean = angles.reduce((a, b) => a + b) / angles.length;
  assert.ok(mean > 163 && Math.min(...angles) > 148, `hind legs ${mean}, at least ${Math.min(...angles)}`);
  for (let i = 3; i < frames.length; i++)
    for (const joint of ['gait', 'fold'])
      frames[i].limbs[joint].forEach((v, k) => {
        const by = Math.abs(v - frames[i - 2].limbs[joint][k]);
        assert.ok(by < 0.6, `${joint} ${k} turns ${by} in a thirtieth of a second at ${frames[i].t}`);
      });
});

test('the stag of light is mostly seen from the side as it bounds', () => {
  const { frames } = act(1);
  const off = frames
    .filter(({ t }) => t > leaps && t < leaps + flight)
    .map(({ at, heading }) => {
      const sight = Math.atan2(at[2] - eye.z, at[0] - eye.x);
      return Math.abs(Math.sin(heading - sight));
    });
  const ends = off.filter((v) => v < 0.5).length / off.length;
  assert.ok(ends < 0.45, `end-on ${ends}`);
});
