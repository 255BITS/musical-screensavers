import assert from 'node:assert/strict';
import test from 'node:test';
import { finish } from '../src/gradual.js';
import { random } from '../src/random.js';
import { opalGLSL } from '../src/radio/opal-light.js';
import { galleon, isle, lie, village } from '../src/radio/opal-worlds.js';
import { beasts } from '../src/radio/vitrail-beasts.js';
import { figures } from '../src/radio/vitrail-art.js';

test('the worlds in the bubbles are whole, and the same for one seed', () => {
  for (const build of [galleon, village, isle]) {
    const [a, b] = [5, 5].map((seed) => {
      const made = finish(build(random(seed)));
      return made.geometry ?? made;
    });
    const count = a.attributes.position.count;
    for (const { array } of Object.values(a.attributes)) assert.ok(array.every(Number.isFinite));
    assert.ok(a.index.array.every((i) => i < count));
    assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  }
});

test('the film cuts the snow where the snow lies', () => {
  const body = opalGLSL.match(/float lie\(vec2 p\)\{return (.+?);\}/)[1];
  const shader = new Function(
    'x',
    'z',
    'const {sin,cos}=Math; return ' + body.replaceAll('p.x', 'x').replaceAll('p.y', 'z')
  );
  for (const [x, z] of [
    [0, 0],
    [3.1, -4.2],
    [-7, 2.5],
  ])
    assert.ok(Math.abs(shader(x, z) - lie(x, z)) < 1e-12);
});

test('every beast in the window has a drawing and an eye to fly into', () => {
  assert.deepEqual(Object.keys(beasts).sort(), Object.keys(figures).sort());
  for (const { eye, step } of Object.values(beasts)) assert.ok(eye[2] > 0 && step > 0);
});
