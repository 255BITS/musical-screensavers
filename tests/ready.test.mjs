import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { shows } from '../src/radio/index.js';
import { stages } from '../src/post.js';

// The player draws a scene once, out of sight, before its first update. A list
// of colors that is still empty then makes it skip the scene.
test('every scene can be drawn before its first update', () => {
  // Some scenes paint their textures on a canvas. Here nobody looks at them.
  const pen = new Proxy(function () {}, {
    get: (_, key) =>
      key === Symbol.toPrimitive
        ? () => 0
        : key === 'getImageData'
          ? (x, y, width, height) => ({ width, height, data: new Uint8ClampedArray(4 * width * height) })
          : pen,
    apply: () => pen,
    set: () => true,
  });
  const canvas = () => ({ width: 1, height: 1, style: {}, getContext: () => pen });
  globalThis.document = { createElement: canvas, fonts: { load: async () => [], ready: Promise.resolve() } };
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.Path2D = function () {
    return pen;
  };
  try {
    for (const [name, make] of Object.entries(shows)) {
      const w = make(models, 709);
      for (const stage of stages(w))
        stage.traverse(({ material }) => {
          for (const m of [material].flat())
            for (const [key, { value }] of Object.entries(m?.uniforms ?? {}))
              assert.ok(
                value !== undefined && !(Array.isArray(value) && (!value.length || value.includes(undefined))),
                `${name}: ${key} is empty`,
              );
        });
    }
  } finally {
    delete globalThis.matchMedia;
    delete globalThis.document;
    delete globalThis.Path2D;
  }
});
