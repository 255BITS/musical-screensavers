import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { lamp, bloom } from '../src/lighting.js';
import { lit, Parts, CANDLE } from '../src/craft.js';
import { world } from '../src/world.js';
import { railway } from '../src/railway.js';
import { wishes } from '../src/wishes.js';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';

test('identical bulbs opt in by role and carry their phase and role into the halo', () => {
  const w = world(models);
  const b = new Parts(w);
  b.lamp(0, 0, 0, 0.1, CANDLE, 4, 6, 5);
  b.lamp(0, 0, 0, 0.1, CANDLE, 4, 6, 5, 0, lamp.house);
  b.lamp(0, 0, 0, 0.1, CANDLE, 4, 6, 5, 0, lamp.coach);
  b.glow(0, 0, 0, 0.5, lit(CANDLE, 1.2, -6, lamp.house));
  b.glow(0, 0, 0, 0.5, CANDLE, 1.2, -6);
  const [bulbs, halos] = b.bake().children;
  const glass = bulbs.geometry.attributes.finish;
  const halo = halos.geometry.attributes.config;
  assert.deepEqual([glass.count, halo.count], [3, 5]);
  for (const [index, role] of [lamp.steady, lamp.house, lamp.coach].entries()) {
    assert.equal(glass.getX(index), role);
    assert.equal(halo.getW(index), role);
    assert.equal(glass.getZ(index), halo.getY(index));
  }
  assert.equal(halo.getW(3), lamp.house);
  assert.equal(halo.getW(4), lamp.steady);
  assert.equal(halo.getY(3), -6);
});

test('lake and low railway cameras leave room for ripples without splitting the picture in half', () => {
  globalThis.MIDWINTER_QA = false;
  try {
    for (const [name, make, bank] of [
      ['wishes', wishes, -10],
      ['railway', railway, 1],
    ]) {
      const w = make(models, 713, false);
      const shore = new Vector3();
      const heights = [];
      for (let visit = 0; visit < 32; visit++) {
        const start = visit * 30;
        w.take.begin(start);
        w.begin(start, 30);
        for (const at of [0, 10, 21]) {
          w.music = beat(start + at);
          w.animate(start + at, 16 / 9);
          assert.equal(w.bloom, bloom[name]);
          if (w.consist && w.consist.style !== 4) continue;
          heights.push(w.camera.position.y);
          const water = (1 + shore.set(0, 0, bank).project(w.camera).y) / 2;
          assert.ok(water > 0.24 && water < 0.41, name + ' water fraction ' + water);
          assert.ok(w.clarity.value <= 0.5);
        }
      }
      assert.ok(heights.length >= 3);
      assert.ok(Math.min(...heights) > 1.7);
      assert.ok(Math.max(...heights) - Math.min(...heights) > 0.24);
    }
  } finally {
    delete globalThis.MIDWINTER_QA;
  }
});
