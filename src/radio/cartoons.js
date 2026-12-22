import * as T from 'three';
import { drawSilhouette, ROWS } from './wonders/silhouette.js';

// Learned figures as small distance maps, for shaders that ask whether a point lies in one.
const cell = 128;
export const across = 4;

// Distances to the outline of a figure, for a square two units wide.
function* outline(net) {
  const rows = yield* drawSilhouette(net);
  let left = Infinity,
    right = -Infinity;
  for (const row of rows)
    for (const x of row) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  const scale = Math.max(1, (right - left) / 2.6) * 1.12,
    middle = (left + right) / 2;
  const inside = new Uint8Array(cell * cell);
  for (let j = 0; j < cell; j++) {
    const row = rows[Math.floor((0.5 + ((j + 0.5) / cell - 0.5) * scale) * ROWS)] ?? [];
    for (let i = 0; i < cell; i++) {
      const x = ((2 * (i + 0.5)) / cell - 1) * 1.3 * scale + middle;
      let n = 0;
      for (const edge of row) if (edge < x) n++;
      inside[j * cell + i] = n % 2;
    }
  }
  yield;
  const far = 14,
    out = new Uint8Array(cell * cell);
  for (let j = 0; j < cell; j++) {
    for (let i = 0; i < cell; i++) {
      const own = inside[j * cell + i];
      let best = far * far;
      for (let y = Math.max(0, j - far); y <= Math.min(cell - 1, j + far); y++)
        for (let x = Math.max(0, i - far); x <= Math.min(cell - 1, i + far); x++)
          if (inside[y * cell + x] !== own) best = Math.min(best, (1.3 * (x - i)) ** 2 + (y - j) ** 2);
      out[j * cell + i] = 128 + ((own ? 1 : -1) * 127 * (Math.sqrt(best) - 0.5)) / far;
    }
    if (j % 16 === 15) yield;
  }
  // Smooth, so that a large figure has no ragged edge.
  yield;
  const even = out.slice();
  for (let j = 2; j < cell - 2; j++)
    for (let i = 2; i < cell - 2; i++) {
      let sum = 0;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) sum += out[(j + y) * cell + i + x];
      even[j * cell + i] = sum / 25;
    }
  return even;
}

// The figures are worked out a little at a time while the music plays.
export class Cartoons {
  constructor(models, order) {
    this.models = models;
    this.wanted = order.slice();
    this.ready = [];
    this.texture = new T.DataTexture(
      new Uint8Array(cell * cell * across * across).fill(0),
      cell * across,
      cell * across,
      T.RedFormat,
      T.UnsignedByteType,
    );
    this.texture.minFilter = this.texture.magFilter = T.LinearFilter;
    this.texture.needsUpdate = true;
  }
  step() {
    if (!this.wanted.length) return;
    this.pen ??= outline(this.models.nets[this.wanted[0]]);
    const { done, value } = this.pen.next();
    if (!done) return;
    const k = this.ready.length,
      { data } = this.texture.image,
      at = (k % across) * cell + Math.floor(k / across) * cell * cell * across;
    for (let j = 0; j < cell; j++) data.set(value.subarray(j * cell, (j + 1) * cell), at + j * cell * across);
    this.texture.needsUpdate = true;
    this.ready.push(this.wanted.shift());
    this.pen = null;
  }
}
