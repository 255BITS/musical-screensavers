import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Crossings,
  choosePath,
  routeScores,
  instruments,
  lanes,
  mapClock,
  paceCondition,
  samplePath,
} from '../src/transitions/direction.js';
import { bevel, grid, trace } from '../src/transitions/paper.js';
import { relay, flight } from '../src/transitions/relay.js';
import signatures from '../src/transitions/relay.json' with { type: 'json' };
import cards from '../src/transitions/scenes.json' with { type: 'json' };
import { names } from '../src/radio/catalog.js';
import { menu } from '../src/program.js';
import { catalog } from '../src/holidays/catalog.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import { silence } from '../src/audio.js';
import { paperMasks } from '../training/masks.mjs';

const scenes = Object.keys(cards);
const nets = models.nets;
const loud = { bass: 0.88, mid: 0.36, high: 0.13, beat: 0.9, level: 0.86, edge: 0.9 };
function play(kind, { seed = 3345, from = 'octopus', to = 'pulsar', input = loud, aspect = 16 / 9 } = {}) {
  const show = new Crossings(nets, seed);
  for (let i = 1; i <= 146; i++) show.listen(i / 30, input);
  const pass = show.begin(from, to, 2.65, { kind, aspect });
  return { pass, show };
}
function distance(x, y) {
  return Math.hypot(...x.map((v, i) => v - y[i])) / Math.sqrt(x.length);
}

test('a played transition follows the same rankings as the alternates study', () => {
  const scores = Float32Array.from(instruments, (_, i) => 1 - i / 8);
  assert.equal(choosePath(scores, []), 0);
  assert.equal(choosePath(scores, [2, 1, 0]), 3);
  const seen = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 1, 2, 3, 4, 5];
  assert.equal(choosePath(scores, seen), 11);
  assert.equal(seen.length, 17);
  const cue = Float32Array.from({ length: 16 }, (_, i) => Math.sin(i));
  const expected = nets.segue.between(51, 23, 0.16, new Float32Array(12), 0, cue);
  assert.deepEqual(routeScores(nets.segue, 51, 23, cue), expected);
});

test('every ordered scene pair gets a complete, monotone crossing with a repeat guard', () => {
  assert.deepEqual(
    scenes.toSorted(),
    [...names, ...menu.map((row) => row[0]), ...Object.keys(catalog)].toSorted()
  );
  assert.equal(scenes.length, 65);
  for (const row of Object.values(cards)) assert.ok(row.length === 8 && row.every((x) => Math.abs(x) <= 1));
  const show = new Crossings(nets, 111);
  const prior = [];
  const uses = new Map(instruments.map((s) => [s, 0]));
  let t = 0;
  for (const from of scenes)
    for (const to of scenes) {
      if (from === to) continue;
      t += 6.37;
      show.listen(t, beat(t));
      const cue = show.begin(from, to, 2.4);
      assert.ok(!prior.slice(-3).includes(cue.kind));
      prior.push(cue.kind);
      if (prior.length >= 18) assert.equal(new Set(prior.slice(-18)).size, instruments.length);
      uses.set(cue.kind, uses.get(cue.kind) + 1);
      assert.equal(cue.source, from);
      assert.equal(cue.destination, to);
      assert.equal(cue.controls[0], 0);
      assert.equal(cue.strands.length, lanes * 16);
      assert.ok(cue.strands.every(Number.isFinite));
      assert.equal(cue.trails.length, lanes * 8);
      assert.ok(cue.trails.every((v, i) => Math.abs(v) <= 1 && (i % 8 >= 4 || (v > 0 && v < 1))));
      let prev = 0;
      for (let i = 1; i < 72; i++) {
        show.now = t + i / 30;
        const { controls: c } = show.sample();
        assert.ok(c[0] >= prev && c[0] - prev < 0.092);
        assert.ok(c.every((v) => Math.abs(v) <= 1));
        prev = c[0];
      }
      assert.ok(prev > 0.97);
      show.now = t + 2.4;
      assert.equal(show.sample(), null);
      assert.equal(show.active, null);
    }
  assert.equal(show.count, 65 * 64);
  for (const [kind, count] of uses)
    assert.ok(count > 166 && count < 740, kind + ' selected ' + count + ' times');
});

test('the timing network can distinguish every instrument and renderer without losing the camera', () => {
  const codes = new Set();
  for (const kind of instruments) {
    const { pass } = play(kind);
    for (const paper of [false, true]) {
      const cue = { ...pass, paper };
      const screen = paceCondition(cue, 16 / 9);
      const portrait = paceCondition(cue, 9 / 16);
      assert.ok(screen.every((v) => Math.abs(v) <= 1));
      assert.deepEqual(screen.slice(0, 8), portrait.slice(0, 8));
      assert.ok(screen[8] > 0 && portrait[8] < 0);
      assert.equal(screen[15], Math.fround(pass.urgency));
      codes.add(String(screen.slice(0, 8)));
    }
  }
  assert.equal(codes.size, 2 * instruments.length);
});

test('clock inversion is continuous at knots and cannot overshoot', () => {
  const points = [0, 0.02, 0.17, 0.35, 0.61, 0.7, 0.81, 0.95, 1];
  for (let i = 1; i < 8; i++) {
    const q = points[i];
    assert.equal(mapClock(points, q), i / 8);
    const e = 1e-7;
    const a = (mapClock(points, q) - mapClock(points, q - e)) / e;
    const b = (mapClock(points, q + e) - mapClock(points, q)) / e;
    assert.ok(Math.abs(a - b) < 0.001);
  }
  assert.equal(mapClock(points, 0), 0);
  assert.equal(mapClock(points, 1), 1);
  let at = 0;
  for (let j = 1; j <= 10000; j++) {
    const next = mapClock(points, j / 10000);
    assert.ok(next > at && next <= 1);
    at = next;
  }
});

for (const kind of instruments) {
  test(kind + ' holds its latent through a gesture and responds to both views and the music', () => {
    const base = play(kind).pass;
    assert.deepEqual(base, play(kind).pass);
    for (const change of [{ from: 'railway' }, { to: 'garden' }, { input: silence }, { seed: 6246 }]) {
      const other = play(kind, change).pass;
      assert.ok(
        distance(base.points, other.points) > 0.065,
        'weak trajectory response ' + JSON.stringify(change)
      );
      assert.ok(distance(base.scores, other.scores) > 0.05, 'weak route response');
      assert.ok(distance(base.strands, other.strands) > 0.06);
    }
    const portrait = play(kind, { aspect: 9 / 16 }).pass;
    assert.deepEqual(portrait.points, base.points);
    assert.ok(distance(base.knots, portrait.knots) > 0.0005);
    assert.ok(paceCondition(base, 16 / 9).every((x) => Math.abs(x) <= 1));
    const end = new Float32Array(8);
    samplePath(base, 1, end);
    assert.equal(end[0], 1);
    const { show, pass } = play(kind, { input: silence });
    const reference = play(kind, { input: silence });
    const evaluated = nets[kind].evaluations;
    let highlights = 0;
    for (let j = 1; j < 78; j++) {
      show.listen(pass.start + j / 30, loud);
      reference.show.listen(pass.start + j / 30, silence);
      const a = show.sample().controls,
        b = reference.show.sample().controls;
      assert.deepEqual(a.slice(0, 6), b.slice(0, 6));
      highlights += Math.abs(a[6] - b[6]) + Math.abs(a[7] - b[7]);
      assert.strictEqual(show.sample(), pass);
      assert.ok(pass.sound[3] > reference.pass.sound[3]);
    }
    assert.ok(highlights > 3, kind + ' missed a change during the passage');
    assert.equal(nets[kind].evaluations - evaluated, 154);
  });
}

test('a known cue consumes exactly one routing draw, one clock, and one family of trajectories', () => {
  const used = () =>
    [nets.segue, nets.pace, nets.relay, ...instruments.map((k) => nets[k])].map((n) => n.evaluations);
  const before = used();
  const { pass } = play(undefined);
  assert.deepEqual(
    used().map((n, i) => n - before[i]),
    [1, 1, lanes, ...instruments.map((k) => (k === pass.kind ? 25 + 2 * lanes : 0))]
  );
  assert.throws(() => play('unknown'), /Unknown transition/);
  const show = new Crossings(nets, 8);
  show.listen(15, beat(15));
  assert.equal(show.begin('hearth', 'illumination', 2, { kind: 'ink', elapsed: 3, aspect: 1.5 }), null);
});

// Taking the magnitude after averaging circular differences catches a
// repeated pattern even when one of the two is turned or reversed.
test('all twelve crossings assign different places to the eight directions', () => {
  function agreement(a, b, sign = 1) {
    let x = 0,
      y = 0;
    for (let j = 0; j < a.length; j++) {
      const phase = ((a[j] - sign * (b?.[j] ?? 0)) * 2 * Math.PI) / 255;
      x += Math.cos(phase);
      y += Math.sin(phase);
    }
    return Math.hypot(x, y) / a.length;
  }
  for (const ratio of [16 / 9, 1, 9 / 16]) {
    const others = new Map();
    for (const kind of instruments) {
      const show = new Crossings(nets, 45677);
      const pass = show.begin('koi', 'polar', 2.75, { kind, aspect: ratio, raw: true });
      const controls = new Float32Array(8);
      samplePath(pass, 0.5, controls);
      const [map] = paperMasks({ ...pass, ratio, controls: [controls] }, true);
      const name = kind + ' at ' + ratio;
      assert.equal(new Set(map.map((angle) => angle >>> 5)).size, 8, name);
      assert.ok(agreement(map) < 0.55, name);
      for (const [key, other] of others)
        for (const sign of [1, -1]) assert.ok(agreement(map, other, sign) < 0.6, name + ' repeated ' + key);
      others.set(kind, map);
    }
  }
});

test('all three voices play the paper bevel without moving the reveal under the controls', () => {
  const ratio = 16 / 9;
  const width = 160,
    height = 90;
  const make = () => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
  const mask = make(),
    bare = make(),
    rim = make();
  const profile = new Float32Array(256 * 3);
  for (const kind of instruments) {
    const { pass } = play(kind);
    const field = grid(pass, width, height);
    samplePath(pass, 0.5, pass.controls);
    trace(pass, field, bare, null);
    trace(pass, field, mask, rim);
    assert.deepEqual(bare.data, mask.data);
    const rest = rim.data.slice();
    for (const voice of [0, 1, 2]) {
      const stroke = {
        part: (lane, position, seat) =>
          lane === voice ? 0.55 + 0.25 * position + 0.2 * Math.cos(2 * Math.PI * seat) : 0,
      };
      assert.equal(bevel(pass.controls, stroke, profile), profile);
      assert.deepEqual(profile.subarray(0, 3), profile.subarray(-3));
      for (let i = 0; i < profile.length; i += 3) {
        if (voice === 2) assert.ok(profile[i + 1] === 0 && profile[i + 2] > 0);
        else assert.ok(profile[i + 1] * (voice === 0 ? 1 : -1) > 0 && profile[i + 2] === 0);
      }
      trace(pass, field, mask, rim, ratio, profile);
      assert.deepEqual(bare.data, mask.data, kind + ' changed its reveal');
      const moved = rim.data.reduce((sum, x, j) => sum + Number(j % 4 === 3 && x !== rest[j]), 0);
      assert.ok(moved > 50, kind + ' missed voice ' + voice);
    }
    bevel(pass.controls, null, profile);
    trace(pass, field, mask, rim, ratio, profile);
    assert.deepEqual(rim.data, rest, kind + ' failed to settle');
    for (const phase of [0, 1]) {
      pass.controls[0] = phase;
      trace(pass, field, mask, rim);
      assert.equal(
        rim.data.some((v, j) => j % 4 === 3 && v !== 0),
        false,
        kind + ' lit an endpoint'
      );
    }
  }
});

test('light trails use the correct shot, score and renderer and survive the handoff', () => {
  assert.deepEqual(Object.keys(signatures), scenes);
  const { show, pass } = play('droplets');
  const before = pass.trails.slice();
  const readings = nets.relay.evaluations;
  for (let i = 0; i < 64; i++) {
    show.listen(show.now + 1 / 30, beat(i / 30));
    assert.deepEqual(show.sample().trails, before);
  }
  assert.equal(nets.relay.evaluations, readings);
  const cue = [0.3, 0.2, 0.8, -0.2];
  const path = relay(nets.relay, pass, cue);
  assert.deepEqual(path, relay(nets.relay, pass, cue));
  const changed = (overrides, sound = cue) => relay(nets.relay, { ...pass, ...overrides }, sound);
  for (const other of [
    changed({ source: 'vitrail' }),
    changed({ destination: 'mosaic' }),
    changed({ paper: true }),
    changed({}, [-0.8, -0.5, -0.79, 0.7]),
  ])
    assert.ok(distance(path, other) > 0.025);
  for (let i = 0; i < lanes; i++) {
    const k = i * 8;
    for (const j of [k, k + 2]) {
      assert.ok(Math.abs(path[j] * 8 - ((i % 8) + 0.5)) < 2.3);
      assert.ok(Math.abs(path[j + 1] * 5 - ((Math.floor(i / 8) % 5) + 0.5)) < 2.3);
    }
  }
});

test('flight coordinates match the shader in portrait, landscape and coincident lines', () => {
  const pass = {
    choice: 8,
    hand: 1,
    trails: [0.25, 0.15, 0.75, 0.15, -0.5, 1, 1, -1],
    strands: new Float32Array(16),
    controls: [0.5],
  };
  pass.strands[11] = 1;
  pass.strands[13] = -0.5;
  const bow = 0.077 + 0.041 * (0.38 + 0.39 * 0.5) - 0.027 * 0.25 + 0.024;
  for (const [w, h] of [
    [320, 700],
    [960, 540],
    [480, 480],
  ]) {
    const reach = bow * Math.min(w, h);
    const ray = flight(pass, 0, w, h, {});
    assert.equal(ray.x0, 0.25 * w);
    assert.equal(ray.x1, 0.75 * w);
    assert.equal(ray.y0, h * 0.85);
    assert.equal(ray.nx, 0);
    assert.ok(Math.abs(ray.ny + reach) < 1e-10);
    assert.equal(ray.head, 0.56 - 0.087);
    assert.equal(ray.warm, false);
    flight({ ...pass, trails: [0.5, 0.5, 0.5, 0.5, 0, 1, 0, 1] }, 0, w, h, ray);
    assert.ok(Math.abs(ray.ny + reach) < 1e-10);
    assert.equal(ray.nx, 0);
    assert.equal(ray.warm, true);
  }
});
