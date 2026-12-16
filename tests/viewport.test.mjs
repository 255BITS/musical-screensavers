import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewport } from '../src/viewport.js';

test('Steam BrowserView can start almost invisible', () => {
  for (const [w, h] of [
    [0, 0],
    [1, 1],
    [30, 870],
  ]) {
    assert.deepEqual(viewport(2560, w, h, 2.56), [2560, 1440]);
  }
});
test('bounds Steam scale and follows real display aspect', () => {
  assert.deepEqual(viewport(2560, 1500, 845, 2.55999994), [2560, 1442]);
  assert.deepEqual(viewport(2560, 1280, 800, 1), [1280, 800]);
  assert.deepEqual(viewport(2560, 3840, 2160, 1), [2560, 1440]);
});
