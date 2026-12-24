import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { GAITS, MODES, Locomotion, Swimmers, froude, midline, twoBone } from '../src/radio/locomotion.js';

const bytes = new Uint8Array(readFileSync('models/gait/gait.pgn')),
  record = JSON.parse(readFileSync('models/gait/gait.json')),
  horses = new Locomotion(bytes, record);
const seeds = [1, 2, 3, 11, 439];
const each = (fn) => {
  for (const gait of GAITS)
    for (const seed of seeds) for (const speed of record.speeds[gait]) fn(gait, speed, seed);
};

test('the weights are small, recorded and run as in training', () => {
  assert.ok(bytes.length < 1.5e6);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.ok(record.sources.every((s) => s.licence && s.url && s.changes));
  const { row, cue, codes } = record.reference;
  const got = horses.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

test('a planted hoof goes back through the body at the speed of the body', () => {
  each((gait, speed, seed) => {
    const horse = horses.walker({ gait, speed, seed, withers: 2 });
    let before = horse.pose(),
      planted = 0;
    for (let k = 0; k < 600; k++) {
      horse.advance(0.013);
      const now = horse.pose();
      now.legs.forEach((leg, i) => {
        if (!leg.down || !before.legs[i].down) return;
        const ratio = (before.legs[i].x - leg.x) / (0.013 / 2);
        assert.ok(Math.abs(ratio - 1) < 0.1, `${gait} ${seed} leg ${i}: ${ratio}`);
        assert.equal(leg.y, 0);
        planted++;
      });
      before = now;
    }
    assert.ok(planted > 200, `${gait}: ${planted} planted samples`);
  });
});

test('the painted stance already moves close to the speed of the body', () => {
  for (const gait of GAITS) {
    const ratios = [];
    for (const seed of seeds) {
      const stride = horses.stride(gait, undefined, seed);
      for (let leg = 0; leg < 4; leg++) {
        const at = (u) => stride.read(4 * leg, stride.on[leg] + u * stride.duty[leg]);
        ratios.push((at(0.1) - at(0.8)) / (0.7 * stride.duty[leg] * stride.length));
      }
    }
    ratios.sort((a, b) => a - b);
    // canter and gallop are one and two hand-marked strides: their own legs
    // already differ by a fifth
    const slack = gait === 'canter' || gait === 'gallop' ? 0.2 : 0.1;
    assert.ok(Math.abs(ratios[ratios.length >> 1] - 1) < slack, `${gait}: ${ratios[ratios.length >> 1]}`);
    assert.ok(ratios[0] > 0, `${gait} paints a hoof that stands forward: ${ratios[0]}`);
  }
});

test('the phase follows the ground covered and never goes back', () => {
  const horse = horses.walker({ seed: 5, withers: 1.7 });
  let last = horse.phase;
  for (const d of [0.1, 0, -0.4, 0.02, NaN, 3, 0.001]) {
    horse.advance(d);
    assert.ok(horse.phase >= last);
    if (!(d > 0)) assert.equal(horse.phase, last);
    last = horse.phase;
  }
  const a = horses.walker({ seed: 5 }),
    start = a.phase,
    length = horses.stride('walk', undefined, 5).length;
  a.advance(length);
  assert.ok(Math.abs(a.phase - start - 1) < 1e-6);
});

const values = (pose) =>
  pose.legs.flatMap((l) => [l.x, l.y, ...l.knee, ...l.fetlock]).concat(pose.front, pose.rear, pose.pitch);

test('a stride closes without a jump', () => {
  each((gait, speed, seed) => {
    const stride = horses.stride(gait, speed, seed),
      step = 1 / 512;
    let usual = 0;
    for (let p = 0; p < 1 - step; p += step) {
      const a = values(stride.pose(p)),
        b = values(stride.pose(p + step));
      usual = Math.max(usual, ...a.map((v, i) => Math.abs(b[i] - v)));
    }
    const a = values(stride.pose(1 - 1e-6)),
      b = values(stride.pose(0));
    const jump = Math.max(...a.map((v, i) => Math.abs(b[i] - v)));
    assert.ok(jump < 1e-3 && usual < 0.08, `${gait} ${seed}: across the end ${jump}, inside ${usual}`);
  });
});

test('changing gait moves no joint by a jump', () => {
  for (const seed of seeds) {
    const horse = horses.walker({ seed });
    let before = values(horse.pose()),
      most = 0;
    for (const gait of ['walk', 'trot', 'canter', 'gallop', 'canter', 'trot', 'tolt', 'walk']) {
      horse.go(gait);
      for (let k = 0; k < 900; k++) {
        horse.advance(0.006);
        const now = values(horse.pose());
        most = Math.max(most, ...now.map((v, i) => Math.abs(v - before[i])));
        before = now;
      }
    }
    assert.ok(most < 0.15, `seed ${seed}: ${most}`);
  }
});

test('the same seed walks the same way; another seed is another horse', () => {
  const run = (seed) => {
    const horse = new Locomotion(bytes, record).walker({ seed, gait: 'trot' });
    for (let k = 0; k < 40; k++) horse.advance(0.07);
    return values(horse.pose());
  };
  assert.deepEqual(run(9), run(9));
  assert.notDeepEqual(run(9), run(10));
});

test('speed picks a gait and two bones reach the knee', () => {
  assert.equal(horses.gaitAt(froude(1.6, 1.36)), 'walk');
  assert.equal(horses.gaitAt(froude(3.7, 1.36)), 'trot');
  assert.equal(horses.gaitAt(froude(8.5, 1.55)), 'canter');
  assert.equal(horses.gaitAt(froude(14, 1.55)), 'gallop');
  const { first, second, middle } = twoBone([0, 1], [0.1, 0.4], 0.35, 0.4, 1);
  const end = [middle[0] + 0.4 * Math.sin(second), middle[1] - 0.4 * Math.cos(second)];
  assert.ok(Math.hypot(end[0] - 0.1, end[1] - 0.4) < 1e-6 && Number.isFinite(first));
});

const fish = new Uint8Array(readFileSync('models/gait/swim.pgn')),
  filmed = JSON.parse(readFileSync('models/gait/swim.json')),
  fishes = new Swimmers(fish, filmed);

test('the fish weights are small, recorded and run as in training', () => {
  assert.ok(fish.length < 1.5e6);
  assert.equal(createHash('sha256').update(fish).digest('hex'), filmed.sha256);
  const { row, cue, codes } = filmed.reference;
  const got = fishes.net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

// How much later, in beats, a point of the body reaches the same side.
const later = (stride, s) => {
  let c = 0,
    d = 0;
  for (let k = 0; k < 64; k++) {
    const y = midline(stride, s, k / 64);
    c += y * Math.cos((2 * Math.PI * k) / 64);
    d += y * Math.sin((2 * Math.PI * k) / 64);
  }
  return Math.atan2(d, c) / (2 * Math.PI);
};

test('the body wave runs from head to tail, and the beat closes', () => {
  for (const mode of MODES.filter((m) => filmed.speeds[m]))
    for (const seed of seeds)
      for (const speed of filmed.speeds[mode]) {
        const stride = fishes.stride(mode, speed, seed);
        let lag = 0;
        for (let s = 0.5; s < 0.99; s += 0.05) {
          const step = later(stride, s + 0.05) - later(stride, s);
          lag += step - Math.round(step);
        }
        assert.ok(lag > 0, `${mode} ${seed}: ${lag}`);
        assert.ok(Math.abs(midline(stride, 1, 0.999999) - midline(stride, 1, 0)) < 1e-4);
        assert.ok(stride.length > 0.15 && stride.length < 2, `${mode}: ${stride.length}`);
      }
});

test('a fish beats by the water it has crossed', () => {
  const swimmer = fishes.swimmer({ mode: 'Anguilliform', seed: 4, length: 2 }),
    start = swimmer.phase;
  swimmer.advance(-1);
  assert.equal(swimmer.phase, start);
  swimmer.advance(2 * swimmer.now().length);
  assert.ok(Math.abs(swimmer.phase - start - 1) < 1e-6);
});

// The other animals: one or two plates each, painted by the same network.
const animals = ['camel', 'cat', 'deer', 'dog', 'fox'];
const eachAnimal = (fn) => {
  for (const animal of animals) for (const gait of horses.gaitsOf(animal)) fn(animal, gait);
};

test('each animal has its gaits, its own or borrowed', () => {
  assert.deepEqual(horses.gaitsOf('camel'), ['walk']);
  for (const animal of ['cat', 'deer', 'dog', 'fox'])
    assert.deepEqual(horses.gaitsOf(animal), ['walk', 'trot', 'gallop']);
  assert.deepEqual(horses.gaitsOf(), horses.gaits);
  assert.throws(() => horses.walker({ animal: 'camel', gait: 'trot' }), /No recorded camel trot/);
  assert.throws(() => horses.walker({ animal: 'wolf' }), /No recorded wolf walk/);
  assert.ok(!('head' in horses.walker().pose()), 'a horse keeps its pose');
});

test("an animal's planted paw stays where it was put, and its head is carried", () => {
  eachAnimal((animal, gait) => {
    for (const seed of seeds) {
      const walker = horses.walker({ animal, gait, seed, withers: 2 });
      let before = walker.pose(),
        planted = 0;
      for (let k = 0; k < 900; k++) {
        walker.advance(0.013);
        const now = walker.pose();
        assert.ok(now.head.every(Number.isFinite) && Math.hypot(...now.head) < 2, `${animal} ${gait}: head`);
        now.legs.forEach((leg, i) => {
          assert.ok([leg.x, leg.y, ...leg.knee].every(Number.isFinite));
          if (!leg.down || !before.legs[i].down) return;
          const ratio = (before.legs[i].x - leg.x) / (0.013 / 2);
          assert.ok(Math.abs(ratio - 1) < 0.1, `${animal} ${gait} ${seed} leg ${i}: ${ratio}`);
          assert.equal(leg.y, 0);
          planted++;
        });
        before = now;
      }
      assert.ok(planted > 100, `${animal} ${gait}: ${planted} planted samples`);
    }
  });
});

test("an animal's painted stance goes back under it, close to the speed of the body", () => {
  eachAnimal((animal, gait) => {
    const ratios = [];
    for (const seed of seeds) {
      const stride = horses.stride(gait, undefined, seed, animal);
      for (let leg = 0; leg < 4; leg++) {
        const at = (u) => stride.read(4 * leg, stride.on[leg] + u * stride.duty[leg]);
        ratios.push((at(0.1) - at(0.8)) / (0.7 * stride.duty[leg] * stride.length));
      }
    }
    ratios.sort((a, b) => a - b);
    const middle = ratios[ratios.length >> 1];
    assert.ok(Math.abs(middle - 1) < 0.25, `${animal} ${gait}: ${middle}`);
    assert.ok(ratios[0] > 0, `${animal} ${gait} paints a paw that stands forward: ${ratios[0]}`);
  });
});

test("an animal's stride closes, and changing gait moves no joint by a jump", () => {
  eachAnimal((animal, gait) => {
    const stride = horses.stride(gait, undefined, 2, animal),
      a = values(stride.pose(1 - 1e-6)),
      b = values(stride.pose(0));
    assert.ok(Math.max(...a.map((v, i) => Math.abs(b[i] - v))) < 1e-3, `${animal} ${gait}`);
  });
  for (const animal of animals) {
    const gaits = horses.gaitsOf(animal);
    for (const seed of seeds) {
      const walker = horses.walker({ animal, seed });
      const all = () => [...values(walker.pose()), ...walker.pose().head];
      let before = all(),
        most = 0;
      for (const gait of [...gaits, ...[...gaits].reverse()]) {
        walker.go(gait);
        for (let k = 0; k < 900; k++) {
          walker.advance(0.006);
          const now = all();
          most = Math.max(most, ...now.map((v, i) => Math.abs(v - before[i])));
          before = now;
        }
      }
      assert.ok(most < 0.15, `${animal} ${seed}: ${most}`);
    }
  }
});

test('the plates are remembered: some draw comes close to each', () => {
  const fits = Object.entries(record.holdout['animals fit']);
  assert.equal(
    fits.length,
    Object.values(record.animals).flatMap((a) => Object.values(a.gaits).flatMap((g) => g.plates)).length
  );
  for (const [name, fit] of fits) {
    const [animal, gait] = name.split(' '),
      height = record.animals[animal].gaits[gait]['height m'];
    assert.ok(fit['closest draw paw cm'] < 8 * height, `${name}: ${fit['closest draw paw cm']} cm`);
    assert.equal(fit['backwards %'], 0, name);
  }
});
