import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Cycles, Crab, Fin, Jelly, Turtle, Wing } from '../src/radio/sea.js';
import { Gaits } from '../src/radio/gaits.js';

const NAMES = ['crab', 'jelly', 'turtle', 'cuttle', 'ray', 'blubber', 'bout'];
const files = Object.fromEntries(
  NAMES.map((name) => [
    name,
    {
      bytes: new Uint8Array(readFileSync(`models/gait/${name}.pgn`)),
      record: JSON.parse(readFileSync(`models/gait/${name}.json`)),
    },
  ]),
);
const cycles = Object.fromEntries(NAMES.map((n) => [n, new Cycles(files[n].bytes, files[n].record)]));
const seeds = [1, 2, 3, 11, 439];

test('the weights are small, credited and run as in training', () => {
  let total = 0;
  for (const name of NAMES) {
    const { bytes, record } = files[name];
    total += bytes.length;
    assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256, name);
    assert.ok(record.sources.every((s) => s.licence && s.url && s.changes));
    const { row, cue, codes } = record.reference;
    const got = cycles[name].net.run(row, row, 0, cue);
    codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `${name} code ${i}`));
  }
  assert.ok(total < 1e6, `${total} bytes`);
});

test('the scenes reach them through w.gaits, the same seed the same animal', () => {
  const gaits = new Gaits(files, 7);
  assert.deepEqual(gaits.jelly({ seed: 3 }).profile(), gaits.jelly({ seed: 3 }).profile());
  assert.notDeepEqual(gaits.jelly().profile(), gaits.jelly().profile());
  assert.ok(gaits.crab().pose().length === 8 && gaits.turtle().pose() && gaits.cuttle().table().data);
});

test('a planted crab foot stays where it was put, going either way', () => {
  for (const seed of seeds)
    for (const speed of [-1.4, -0.5, 0.5, 0.9, 1.4]) {
      const half = 0.7,
        crab = new Crab(cycles.crab, { seed, half, speed }),
        way = Math.sign(speed),
        step = 0.01;
      let body = 0,
        before = crab.pose(),
        planted = 0;
      for (let k = 0; k < 500; k++) {
        crab.advance(step);
        body += way * step;
        const now = crab.pose();
        now.forEach((leg, i) => {
          assert.ok(Number.isFinite(leg.tip.out + leg.tip.ahead + leg.knee.out + leg.knee.ahead));
          if (!leg.down || !before[i].down) return;
          const side = leg.side === 'L' ? -1 : 1,
            moved = body + side * leg.tip.out - (body - way * step + side * before[i].tip.out);
          // a stance can end and the next begin between two looks
          if (Math.abs(moved) > step) return;
          assert.ok(Math.abs(moved) < 1e-5, `seed ${seed} speed ${speed} leg ${i}: ${moved}`);
          assert.ok(Math.abs(leg.tip.ahead - before[i].tip.ahead) < 1e-5);
          assert.equal(leg.tip.up, 0);
          planted++;
        });
        before = now;
      }
      assert.ok(planted > 500, `${seed} ${speed}: ${planted} planted samples`);
    }
});

test('crab legs stay on their own side and take turns on the ground', () => {
  for (const seed of seeds) {
    const crab = new Crab(cycles.crab, { seed, half: 1, speed: 0.9 });
    assert.ok(crab.stride > 0.3 && crab.stride < 2.5, `stride ${crab.stride}`);
    let fewest = 8,
      down = 0;
    for (let k = 0; k < 64; k++) {
      const legs = crab.pose(k / 64),
        now = legs.filter((l) => l.down).length;
      for (const leg of legs) assert.ok(leg.tip.out > 0.5, `${seed} ${leg.side}${leg.pair}: ${leg.tip.out}`);
      fewest = Math.min(fewest, now);
      down += now / 64;
    }
    assert.ok(fewest >= 1 && down >= 3, `${seed}: ${fewest} feet down at the worst, ${down} on average`);
  }
});

test('the jelly closes quickly, opens again and climbs', () => {
  for (const seed of seeds) {
    const jelly = new Jelly(cycles.jelly, { seed, radius: 2 });
    const widths = Array.from({ length: 64 }, (_, k) => {
      const p = jelly.profile(undefined, k / 64);
      return Math.max(...p.filter((_, i) => i % 2 === 0));
    });
    const wide = Math.max(...widths),
      narrow = Math.min(...widths);
    assert.ok(wide > 1.6 && wide < 2.6, `wide ${wide}`);
    assert.ok(narrow < 0.85 * wide, `${seed}: ${narrow} of ${wide}`);
    assert.ok(widths.indexOf(narrow) < 40, `narrowest at ${widths.indexOf(narrow)}`);
    let last = jelly.rise(),
      most = 0;
    for (let k = 0; k < 300; k++) {
      jelly.advance(jelly.seconds / 100);
      const now = jelly.rise();
      most = Math.max(most, Math.abs(now - last));
      last = now;
    }
    assert.ok(last > 0.6, `${seed}: climbed ${last} in three strokes`);
    assert.ok(most < 0.15, `${seed}: a jump of ${most}`);
  }
});

test('the turtle pushes on the way down, and speeds up with it', () => {
  for (const beat of [0.32, undefined, 0.44])
    for (const seed of seeds) {
      const turtle = new Turtle(cycles.turtle, { seed, beat });
      const at = Array.from({ length: 64 }, (_, k) => turtle.pose(k / 64));
      const high = Math.max(...at.map((p) => p.elevation)),
        low = Math.min(...at.map((p) => p.elevation));
      assert.ok(high - low > 1, `${seed}: sweeps ${high - low}`);
      // no further than straight up or straight down
      assert.ok(high < Math.PI / 2 && low > -Math.PI / 2, `${seed}: ${low} to ${high}`);
      const peak = at.reduce((best, p, k) => (p.thrust > at[best].thrust ? k : best), 0);
      assert.ok(
        at[(peak + 3) % 64].elevation < at[(peak + 61) % 64].elevation,
        `${seed}: thrust on the way up`,
      );
      assert.ok(at[peak].thrust > 2, `${seed}: peak ${at[peak].thrust}`);
      const surge = at.map((p) => p.surge);
      assert.ok(Math.abs(surge.reduce((a, b) => a + b) / 64 - 1) < 0.05);
      assert.ok(Math.min(...surge) > 0.6 && Math.max(...surge) < 1.4);
    }
});

// how many beats later the wave is at the head end than at the tail end
function lag(fin) {
  const phase = (s) => {
    let x = 0,
      y = 0;
    for (let k = 0; k < 32; k++) {
      const v = fin.flap(s, k / 32);
      x += v * Math.cos((2 * Math.PI * k) / 32);
      y += v * Math.sin((2 * Math.PI * k) / 32);
    }
    return Math.atan2(y, x);
  };
  let total = 0;
  for (let s = 0.08; s < 0.77; s += 0.05) {
    const d = phase(s + 0.05) - phase(s);
    total += Math.atan2(Math.sin(d), Math.cos(d));
  }
  return total / (2 * Math.PI);
}

test('the fin wave runs the way it is asked', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const forward = new Fin(cycles.cuttle, { seed }),
      back = new Fin(cycles.cuttle, { seed, towardTail: false });
    // a later phase at the tail end than at the head end: it runs head to tail
    assert.ok(lag(forward) < 0, `${seed}: ${lag(forward)}`);
    assert.ok(lag(back) > 0, `${seed}: ${lag(back)}`);
    const { data, width, height } = forward.table();
    assert.equal(data.length, width * height);
    assert.ok(data.every(Number.isFinite));
  }
});

test('a manta wing goes from near the top of its reach to near the bottom and back', () => {
  for (const seed of seeds) {
    const wing = new Wing(cycles.ray, { seed });
    assert.ok(wing.seconds >= 2.8 && wing.seconds <= 4.8);
    const heights = Array.from({ length: 32 }, (_, k) => wing.height(k / 32));
    assert.ok(Math.max(...heights) > 0.6 && Math.min(...heights) < -0.6, `${seed}`);
    assert.ok(wing.height(0) > 0.4, `top at phase 0, seed ${seed}: ${wing.height(0)}`);
    // one stroke a beat: up and down through the middle once each
    const crossings = heights.filter((v, k) => v > 0 !== heights[(k + 1) % 32] > 0).length;
    assert.ok(crossings >= 2 && crossings <= 4, `${crossings}`);
  }
});
