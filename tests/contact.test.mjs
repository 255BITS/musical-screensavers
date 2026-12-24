import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import * as T from 'three';
import { models } from './load.mjs';
import { Contact, Passage, unseen, contactGLSL, kinds, ranges, steps, marks } from '../src/radio/contact.js';
import { random } from '../src/random.js';

const make = (seed = 709, uniforms = {}) => new Contact(models, seed, uniforms);
const asked = {
  knock: { vn: 0.6, vt: 0.6, tilt: 0.2, spin: 0.5, size: 2 },
  land: { speed: 0.6, size: 2 },
  launch: { height: 0.25, size: 2 },
};
const read = (e, age) => [...e.at(age, new Float64Array(6)).slice(0, e.channels)];
const near = (a, b, within, what) =>
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= within, `${what}: ${v} and ${b[i]}`));

test('a trained contact network keeps its clamping range in contact.js', () => {
  for (const kind of Object.keys(kinds)) {
    const path = `models/contact/${kind}.json`;
    assert.deepEqual(ranges[kind], JSON.parse(readFileSync(path, 'utf8')).cue_range, kind);
  }
});

test('the same seed and id give the same answer', () => {
  for (const kind of Object.keys(kinds)) {
    const a = make()[kind]('cup', asked[kind]),
      b = make()[kind]('cup', asked[kind]),
      c = make(710)[kind]('cup', asked[kind]),
      d = make()[kind](8, asked[kind]);
    assert.deepEqual(a.block, b.block, kind);
    assert.notDeepEqual(a.block, c.block, kind);
    assert.notDeepEqual(a.block, d.block, kind);
  }
});

test('sizes are body sizes, and cues are clamped to the training range', () => {
  const touch = make();
  const one = read(touch.knock(1, { ...asked.knock, size: 1 }), 0.3),
    two = read(touch.knock(1, { ...asked.knock, size: 3 }), 0.3);
  near(two.slice(0, 3), one.slice(0, 3).map((v) => 3 * v), 1e-5, 'lengths');
  near(two.slice(3), one.slice(3), 1e-6, 'axis');
  assert.ok(Math.abs(Math.hypot(...one.slice(3)) - 1) < 1e-6);
  const was = ranges.knock;
  ranges.knock = [
    [0.2, 0, 0, 0],
    [1, 1, 1, 1],
  ];
  try {
    const far = touch.knock(1, { ...asked.knock, vn: 40 }),
      edge = touch.knock(1, { ...asked.knock, vn: 1 });
    assert.ok(far.clamped && !edge.clamped);
    assert.deepEqual(far.block, edge.block);
  } finally {
    ranges.knock = was;
  }
});

test('a knocked box ends flat on the table and never dips into it', () => {
  const touch = make(),
    [low, high] = ranges.knock,
    spread = [0.618, 0.414, 0.732, 0.236],
    way = new T.Vector3(0.6, 0, -0.8),
    pose = new T.Quaternion(),
    out = new Float64Array(6),
    corner = new T.Vector3();
  let rolled = 0;
  for (let n = 0; n < 1000; n++) {
    // Every other one with reduced motion, and read between the steps as well.
    touch.step(0, n % 2 === 1);
    const [vn, vt, tilt, spin] = low.map((v, k) => v + (high[k] - v) * ((n * spread[k]) % 1));
    const e = touch.knock(n, { vn, vt, tilt, spin });
    for (let s = 0; s <= 3 * (steps - 1); s++) {
      e.at((s / (3 * (steps - 1))) * e.duration, out);
      e.turn(out, way, pose);
      let lowest = 0;
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? 0.5 : -0.5, k & 2 ? 0.5 : -0.5, k & 4 ? 0.5 : -0.5);
        lowest = Math.min(lowest, corner.applyQuaternion(pose).y);
      }
      // The centre is half a size over the table, plus `up`.
      assert.ok(0.5 + out[2] + lowest > -1e-5, 'into the table ' + (0.5 + out[2] + lowest));
    }
    assert.ok(Math.abs(out[2]) < 1e-5, 'left in the air ' + out[2]);
    // At rest one of its faces is down.
    for (let k = 0; k < 3; k++) {
      const up = Math.abs(corner.set(+(k === 0), +(k === 1), +(k === 2)).applyQuaternion(pose).y);
      assert.ok(up < 1e-4 || up > 1 - 1e-6, 'not on a face ' + up);
    }
    rolled += out[5] < 0.5;
  }
  assert.ok(rolled > 100, 'rolled ' + rolled);
});

test("with the scene's gravity, larger things take longer", () => {
  const touch = make();
  for (const [kind, shape] of Object.entries(kinds)) {
    const one = touch[kind](1, { ...asked[kind], size: 1, g: 10 }).duration,
      four = touch[kind](1, { ...asked[kind], size: 4, g: 10 }).duration;
    assert.ok(Math.abs(one - shape.units * Math.sqrt(0.1)) < 1e-9 && Math.abs(four - 2 * one) < 1e-9, kind);
    assert.equal(touch[kind](1, asked[kind]).duration, shape.seconds);
  }
});

test('an answer ends without a jump and stays there', () => {
  const touch = make();
  for (const kind of Object.keys(kinds))
    for (let id = 0; id < 40; id++) {
      const e = touch[kind](id, asked[kind]),
        end = read(e, e.duration);
      assert.deepEqual(read(e, e.duration + 100), end);
      // The last hundredth of a second hardly moves, in body sizes.
      near(read(e, e.duration - 0.01), end, 0.01 * e.size, kind);
      // Nor is there a step anywhere: a millisecond moves less than a fifth of a size.
      for (let age = 0; age < e.duration; age += 0.001)
        near(read(e, age + 0.001), read(e, age), 0.2 * e.size, kind);
    }
});

test('reduced motion keeps the timing and a third of the size', () => {
  const touch = make(),
    e = touch.land(3, asked.land),
    full = [0.1, 0.5, 1.2].map((age) => read(e, age));
  touch.mark([0, 0, 0], 1, 2, e);
  touch.step(0.5, true);
  assert.equal(e.duration, kinds.land.seconds);
  [0.1, 0.5, 1.2].forEach((age, i) => near(read(e, age), full[i].map((v) => v / 3), 1e-6, 'calm'));
  assert.ok(Math.abs(touch.touchHow[0].x - 1 / 3) < 1e-6);
  touch.step(0.6, false);
  assert.equal(touch.touchHow[0].x, 1);
});

test('surfaces are ready before the first step, and dispose frees the strip', () => {
  const uniforms = {},
    touch = make(709, uniforms);
  assert.equal(uniforms.touchAt.value.length, marks);
  assert.equal(uniforms.touchHow.value.length, marks);
  assert.ok(uniforms.touchStrip.value.isDataTexture && uniforms.touchStrip.value.version > 0);
  assert.ok(uniforms.touchStrip.value.image.data.every((v) => v === 0));
  assert.deepEqual([...touch.touched(0, 0, 0, 5, [9, 9, 9])], [0, 0, 0]);
  let freed = 0;
  uniforms.touchStrip.value.addEventListener('dispose', () => freed++);
  touch.dispose();
  assert.equal(freed, 1);
});

test('a mark rings, spreads, and leaves without a step; live ones are not cut short', () => {
  const touch = make(),
    e = touch.knock(5, asked.knock);
  touch.step(1);
  const at = [1, 0, -2];
  assert.equal(touch.mark(at, 0.7, 2, e), 0);
  const course = e.course.filter((_, i) => i % 4 === 0);
  assert.equal(course[0], 0);
  assert.ok(Math.abs(course[steps - 1]) < 1e-6);
  assert.ok(Math.abs(Math.max(...course.map(Math.abs)) - 1) < 1e-6);
  assert.ok(course.find((v) => Math.abs(v) > 0.25) < 0, 'gives way first');
  const out = [0, 0, 0];
  for (const far of [0, 1, 5, 11, 20]) {
    let was = [0, 0, 0],
      most = [0, 0, 0];
    // An impact is sharp, but never a step: a fifth of a millisecond apart.
    for (let t = 0.9; t < 5; t += 0.0002) {
      touch.touched(1 + far, 0, -2, t, out);
      near(out, was, 0.02, 'step in time at ' + far);
      most = most.map((v, i) => Math.max(v, Math.abs(out[i])));
      was = [...out];
    }
    near(was, [0, 0, 0], 1e-6, 'rest');
    if (far === 0) assert.ok(most[0] > 0.7, 'push ' + most);
    if (far === 5) assert.ok(most[1] > 0.05 && most[2] > 0.01 && most[0] < 0.02, 'ring ' + most);
    if (far === 20) near(most, [0, 0, 0], 1e-3, 'out of reach');
  }
  for (let i = 1; i < marks; i++) assert.equal(touch.mark(at, 1, 2, e), i);
  assert.equal(touch.mark(at, 1, 2, e), -1, 'all are still ringing');
  touch.step(1 + e.duration + 6 / 5 + 0.01);
  assert.ok(touch.touchHow.every((how) => how.x === 0));
  assert.equal(touch.mark(at, 1, 2, e), 0);
});

const overlap = (bodies, gap = 0) => {
  let worst = 0;
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i],
        b = bodies[j],
        d = Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y, a.at.z - b.at.z);
      worst = Math.max(worst, a.radius + b.radius + gap - d);
    }
  return worst;
};

// Scripted paths that run through each other; what clear() makes of them.
function run(paths, { gap = 0, dt = 1 / 30, seconds = 4, radius, mass } = {}) {
  const touch = make(),
    bodies = paths.map((_, i) => ({ at: new T.Vector3(), radius: radius?.[i] ?? 1, mass: mass?.[i] })),
    before = bodies.map(() => new T.Vector3()),
    meant = bodies.map(() => new T.Vector3());
  let worst = 0,
    jump = 0,
    fresh = 0,
    gape = 0;
  for (let s = 0, t = 0; t <= seconds; t = ++s * dt) {
    let input = 0;
    paths.forEach((path, i) => {
      const next = new T.Vector3(...path(t));
      if (s) input = Math.max(input, next.distanceTo(meant[i]));
      meant[i].copy(next);
      bodies[i].at.copy(next);
    });
    const meets = touch.clear(bodies, gap);
    for (let k = 0; k < meets.count; k++) fresh += meets.pairs[k].fresh;
    worst = Math.max(worst, overlap(bodies, gap));
    // Two that were meant to overlap end up touching, not further apart.
    const width = bodies[0].radius + bodies[1].radius + gap;
    if (bodies.length === 2 && meant[0].distanceTo(meant[1]) < width)
      gape = Math.max(gape, bodies[0].at.distanceTo(bodies[1].at) - width);
    bodies.forEach((body, i) => {
      if (s) jump = Math.max(jump, body.at.distanceTo(before[i]) / Math.max(input, 1e-9));
      before[i].copy(body.at);
    });
  }
  return { worst, jump, fresh, gape, bodies, meant };
}

test('clear() parts bodies without overlap or jumps, head on and three at once', (t) => {
  const cases = {
    'exactly head on': [(t) => [-4 + 2 * t, 0, 0], (t) => [4 - 2 * t, 0, 0]],
    'nearly head on': [(t) => [-4 + 2 * t, 0.01, 0], (t) => [4 - 2 * t, -0.01, 0]],
    'a glance': [(t) => [-4 + 2 * t, 0.8, 0], (t) => [4 - 2 * t, -0.8, 0]],
    'three at one point': [0, 1, 2].map((i) => {
      const a = (i * 2 * Math.PI) / 3 + 0.1;
      return (t) => [(4 - 2 * t) * Math.cos(a), (4 - 2 * t) * Math.sin(a), 0];
    }),
    'three in a line': [(t) => [-4 + 2 * t, 0, 0], () => [0, 0, 0], (t) => [4 - 2 * t, 0, 0]],
    'five, curved': [0, 1, 2, 3, 4].map((i) => (t) => [
      3 * Math.sin(0.9 * t + 1.7 * i),
      2 * Math.sin(1.3 * t + 2.9 * i),
      1.5 * Math.cos(0.7 * t + i),
    ]),
  };
  for (const [name, paths] of Object.entries(cases))
    for (const dt of [1 / 30, 1 / 240]) {
      const got = run(paths, { gap: 0.1, dt });
      assert.ok(got.worst < 1e-5, `${name}: overlap ${got.worst}`);
      // No body moves much more in a step than the scripted paths do.
      assert.ok(got.jump < 9, `${name} at ${dt}: ${got.jump} times the path`);
      assert.ok(got.fresh >= 1, name);
      t.diagnostic(`${name} at ${Math.round(1 / dt)} Hz: step ${got.jump.toFixed(2)} x, overlap ${got.worst.toExponential(1)}`);
    }
  // And afterwards everyone is back where the scene put them.
  const got = run(cases['exactly head on']);
  got.bodies.forEach((body, i) => assert.ok(body.at.distanceTo(got.meant[i]) < 1e-9));
  assert.equal(got.fresh, 1);
});

test('clear() parts crowds of any sizes and masses', () => {
  const rng = random(5),
    touch = make();
  let worst = 0;
  for (let trial = 0; trial < 3000; trial++) {
    const n = 2 + Math.floor(5 * rng());
    const bodies = Array.from({ length: n }, () => ({
      at: { x: 4 * rng() - 2, y: 4 * rng() - 2, z: 4 * rng() - 2 },
      radius: 0.2 + rng(),
      mass: rng() < 0.15 ? Infinity : undefined,
    }));
    if (bodies.filter((b) => b.mass === Infinity).length > 1) continue;
    touch.apart.fill(-1);
    touch.clear(bodies, 0.05);
    worst = Math.max(worst, overlap(bodies, 0.05));
  }
  assert.ok(worst < 1e-4, 'overlap ' + worst);
});

test('the heavier of two gives less', () => {
  const touch = make(),
    bodies = [
      { at: { x: 0, y: 0, z: 0 }, radius: 1, mass: 3 },
      { at: { x: 1, y: 0, z: 0 }, radius: 1, mass: 1 },
    ];
  const meets = touch.clear(bodies);
  assert.equal(meets.count, 1);
  assert.ok(Math.abs(bodies[0].at.x + 0.25) < 1e-6 && Math.abs(bodies[1].at.x - 1.75) < 1e-6);
  assert.equal(meets.pairs[0].share, 0.25);
});

test('an answer is its owner’s: nothing overwrites it, and it can be refilled', () => {
  const touch = make(),
    e = touch.knock('mine', asked.knock),
    kept = e.block.slice(),
    rest = read(e, 100);
  let other;
  for (let n = 0; n < 5000; n++) other = touch.knock(n, asked.knock, other);
  assert.deepEqual(e.block, kept);
  assert.deepEqual(read(e, 100), rest);
  for (const kind of Object.keys(kinds)) {
    const fresh = touch[kind]('again', asked[kind]);
    assert.equal(touch[kind]('again', asked[kind], other), other);
    for (const part of ['block', 'course']) assert.deepEqual(other[part], fresh[part], kind);
    assert.deepEqual([other.kind, other.duration, other.yaw], [fresh.kind, fresh.duration, fresh.yaw], kind);
  }
});

test('a mark asked for late starts at its own beginning', () => {
  const touch = make(),
    e = touch.knock(5, asked.knock),
    out = [0, 0, 0];
  touch.step(1 - 1 / 30);
  touch.step(1);
  // On time: the contact was within the step just taken, and keeps its moment.
  assert.equal(touch.mark([0, 0, 0], 1, 2, e, 10, 0.98), 0);
  assert.equal(touch.touchAt[0].w, 0.98);
  for (let i = 1; i < marks; i++) touch.mark([9, 0, 0], 1, 2, e);
  assert.equal(touch.mark([0, 0, 0], 1, 2, e, 10, 1), -1);
  let t = 1,
    slot = -1;
  while (slot < 0) {
    touch.step((t += 1 / 30));
    slot = touch.mark([30, 0, 0], 1, 2, e, 10, 1);
  }
  assert.ok(t > 1.5, 'the retry came late');
  assert.equal(touch.touchAt[slot].w, t);
  let was = 0,
    step = 0,
    most = 0;
  for (let age = 0; age < 1; age += 0.001) {
    const push = touch.touched(30, 0, 0, t + age, out)[0];
    step = Math.max(step, Math.abs(push - was));
    most = Math.max(most, Math.abs(push));
    was = push;
  }
  assert.ok(step < 0.1 && most > 1.5, `step ${step}, most ${most}`);
});

test('a launch sets out from standing', (t) => {
  const touch = make(),
    [[low], [high]] = ranges.launch,
    raw = new Float32Array(steps * 4);
  let e,
    off = 0;
  for (let n = 0; n < 500; n++) {
    e = touch.launch(n, { height: low + (high - low) * ((n * 0.618) % 1) }, e);
    touch.nets.launch.block(e.codes, raw);
    for (let c = 0; c < 4; c++) off = Math.max(off, Math.abs(raw[c]));
    near(read(e, 0), [0, 0, 0, 0], 1e-6, 'standing');
    // Staging only in the first half: the push off is as the network gave it.
    for (let i = 4 * 24; i < 4 * 39; i++) assert.equal(e.block[i], raw[i]);
  }
  t.diagnostic(`network alone starts up to ${off.toFixed(2)} sizes from standing`);
});

test('a landing can rise again to standing, without a step', () => {
  const touch = make(),
    e = touch.land(3, asked.land),
    out = new Float64Array(4);
  near([...e.stand(0, out)], read(e, 0), 0, 'as recorded at first');
  near([...e.stand(0.3 * e.duration, out)], read(e, 0.3 * e.duration), 0, 'still as recorded');
  near([...e.stand(e.duration, out)], [0, 0, 0, 0], 1e-12, 'standing');
  // Rising adds no more than a size a second to what was recorded.
  const added = (age) => [...e.stand(age, out)].map((v, i) => v - read(e, age)[i]);
  let was = added(0);
  for (let age = 0.001; age < e.duration; age += 0.001) {
    const now = added(age);
    near(now, was, 0.001 * e.size, 'a step at ' + age);
    was = now;
  }
  assert.throws(() => touch.knock(1, asked.knock).stand(0, out), /landing/);
});

test('below the recorded speeds a box slides in proportion, and not at all straight down', () => {
  const touch = make(),
    low = ranges.knock[0][1],
    cues = { vn: 1.2, tilt: 0.3, spin: 0.6, size: 1.7 },
    ids = Array.from({ length: 200 }, (_, i) => i);
  let far = 0;
  for (const id of ids) {
    const edge = touch.knock(id, { ...cues, vt: low }),
      half = touch.knock(id, { ...cues, vt: low / 2 }),
      none = touch.knock(id, { ...cues, vt: 0 }),
      unsaid = touch.knock(id, cues);
    assert.ok(half.clamped && none.clamped && !edge.clamped);
    for (let s = 0; s < steps; s++) {
      for (let c = 0; c < 2; c++) {
        assert.ok(Math.abs(half.block[6 * s + c] - edge.block[6 * s + c] / 2) < 1e-6);
        assert.equal(Math.abs(none.block[6 * s + c]), 0);
        assert.equal(Math.abs(unsaid.block[6 * s + c]), 0);
      }
      for (let c = 2; c < 6; c++) assert.equal(none.block[6 * s + c], edge.block[6 * s + c]);
    }
    far = Math.max(far, Math.abs(edge.block[6 * steps - 6]));
  }
  assert.ok(far > 0.5, 'at the edge of the range they do slide: ' + far);
});

// A box that lingers on a corner does so in the network's answer (and recorded
// cubes do): the geometric steps after it never touch how it is tipped.
test('how a knocked box tips is the network’s, settled and brought to rest', () => {
  const touch = make(),
    raw = new Float32Array(steps * 6);
  let e;
  for (let n = 0; n < 200; n++) {
    e = touch.knock(n, asked.knock, e);
    touch.nets.knock.block(e.codes, raw);
    touch.settle({ block: raw });
    touch.rest({ block: raw, channels: 6 });
    for (let i = 0; i < raw.length; i++) if (i % 6 !== 2) assert.equal(e.block[i], raw[i]);
  }
});

// Two that meet head on, or nearly: the most either moves in a step, in steps
// of the path it was given.
function whip(radii, mass) {
  let worst = 0,
    over = 0;
  for (const dt of [1 / 30, 1 / 60, 1 / 240])
    for (const miss of [0, 1e-4, 0.01, 0.1, 0.3, 0.6, 1, 1.5, 1.9])
      for (const want of radii)
        for (const phase of [0, 0.31, 0.77]) {
          const width = want[0] + want[1];
          const got = run(
            [0, 1].map((i) => (t) => [(i ? 1 : -1) * (6 - 2 * (t + phase * dt)), ((i ? -1 : 1) * miss * width) / 4, 0]),
            { dt, seconds: 6, radius: want, mass }
          );
          worst = Math.max(worst, got.jump);
          over = Math.max(over, got.worst);
          assert.ok(got.gape < 1e-6, 'parted further than touching ' + got.gape);
        }
  assert.ok(over < 1e-5, 'overlap ' + over);
  return worst;
}

test('clear() turns a head-on pair aside at about its own speed', (t) => {
  const equal = whip([[1, 1]]),
    unequal = whip([
      [1, 0.3],
      [2, 0.5],
    ]);
  t.diagnostic(`equal sizes ${equal.toFixed(2)} x the path, unequal ${unequal.toFixed(2)} x`);
  assert.ok(equal < 3.2 && unequal < 5.2, `${equal} ${unequal}`);
});

test('a Passage leaves from where stay() took the thing', () => {
  const place = (x) => (k, out) => out.set(x * k, 0, 0);
  const passage = new Passage({
    camera: camera(),
    radius: 1,
    enter: (k, out) => out.set(-30 * (1 - k), 0, 0),
    exit: place(30),
    stay: (t, out) => out.set(3 * Math.sin(t), 2, 0),
    goes: 2,
  });
  passage.come(0);
  passage.step(2);
  passage.step(4.5);
  const last = passage.at.clone();
  passage.leave(4.5);
  let was = last.clone(),
    most = 0;
  for (let i = 0; i <= 61; i++) {
    passage.step(4.5 + i / 30);
    most = Math.max(most, passage.at.distanceTo(was));
    if (!i) assert.ok(passage.at.distanceTo(last) < 1e-12, 'jumped');
    was.copy(passage.at);
  }
  assert.ok(most < 1, 'leap ' + most);
  assert.equal(passage.state, 'away');
  assert.ok(passage.at.distanceTo(new T.Vector3(30, 0, 0)) < 1e-12);
});

const camera = () => {
  const c = new T.PerspectiveCamera(43, 16 / 9, 0.1, 230);
  c.position.set(0, 0, 10);
  c.lookAt(0, 0, 0);
  return c;
};

test('unseen() is true only when the whole thing is out of the picture', () => {
  const c = camera();
  assert.ok(!unseen(c, [0, 0, 0], 1));
  assert.ok(unseen(c, [30, 0, 0], 1));
  assert.ok(unseen(c, [0, 0, 20], 1), 'behind the lens');
  assert.ok(!unseen(c, [7.5, 0, 0], 1), 'half in');
  assert.ok(unseen(c, [0, 0, 0], 1, () => true), 'covered');
});

test('a Passage never switches while the thing can be seen', () => {
  const rng = random(11);
  let switches = 0,
    waits = 0;
  for (let trial = 0; trial < 300; trial++) {
    const c = camera(),
      side = () => [(rng() - 0.5) * 60, (rng() - 0.5) * 30, 0],
      a = side(),
      b = side(),
      sway = 25 * rng();
    const passage = new Passage({
      camera: c,
      radius: 0.5 + rng(),
      enter: (k, out) => out.set(a[0] * (1 - k), a[1] * (1 - k), a[2] * (1 - k)),
      exit: (k, out) => out.set(b[0] * k, b[1] * k, b[2] * k),
      strict: false,
    });
    let was = false,
      last = null;
    for (let i = 0; i < 600; i++) {
      const t = i / 30;
      // The camera swings, so that either end of a way is at times in view.
      c.position.set(sway * Math.sin(0.7 * t), 0, 10 + 0.5 * sway);
      c.lookAt(sway * Math.sin(0.7 * t), 0, 0);
      if (passage.state === 'away' && !passage.come(t)) waits++;
      else if (i % 90 === 0) passage.leave(t);
      passage.step(t);
      if (passage.visible !== was) {
        assert.ok(unseen(c, passage.at, passage.radius), passage.state);
        switches++;
      } else if (was) assert.ok(passage.at.distanceTo(last) < 12, 'a leap');
      was = passage.visible;
      last = passage.at.clone();
    }
  }
  assert.ok(switches > 100 && waits > 100, `${switches} ${waits}`);
});

test('a strict Passage throws rather than switch in open view', () => {
  const still = (k, out) => out.set(0, 0, 0);
  const come = new Passage({ camera: camera(), radius: 1, enter: still, exit: still, strict: true });
  assert.throws(() => come.come(0), /Appearing in open view/);
  assert.ok(!come.visible);
  const go = new Passage({
    camera: camera(),
    radius: 1,
    enter: (k, out) => out.set(30 * (1 - k), 0, 0),
    exit: still,
    strict: true,
  });
  go.come(0);
  go.step(3);
  assert.ok(go.leave(3));
  assert.throws(() => go.step(9), /Vanishing in open view/);
});

// No object of ours is made in a frame: all are made in the constructor. What
// is left is the engine boxing numbers, and three's own matrix work in unseen().
test('a frame allocates next to nothing', (t) => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc');
  const touch = make(),
    e = touch.knock(1, asked.knock),
    out = new Float32Array(6),
    seen = [0, 0, 0],
    bodies = [0, 1, 2].map((i) => ({ at: { x: i, y: 0, z: 0 }, radius: 1 })),
    c = camera(),
    place = [0, 0, 0],
    passage = new Passage({
      camera: c,
      radius: 1,
      enter: (k, v) => v.set(30 * (1 - k), 0, 0),
      exit: (k, v) => v.set(30 * k, 0, 0),
    });
  touch.mark([0, 0, 0], 1, 1, e);
  passage.come(0);
  // Bytes a call, and how many are allowed.
  const parts = {
    step: [(i) => touch.step((i % 60) / 30), 48],
    at: [(i) => e.at((i % 30) / 30, out), 48],
    'Passage.step': [(i) => passage.step(i / 30), 48],
    touched: [(i) => touch.touched(1, 0, 0, (i % 60) / 30, seen), 80],
    'clear, 3 bodies': [
      (i) => {
        for (let k = 0; k < 3; k++) bodies[k].at.x = k + Math.sin(i + k);
        touch.clear(bodies, 0.1);
      },
      320,
    ],
    unseen: [() => unseen(c, place, 1), 240],
  };
  for (const [name, [frame, allowed]] of Object.entries(parts)) {
    for (let i = 0; i < 50000; i++) frame(i);
    gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 3000; i++) frame(i);
    const each = (process.memoryUsage().heapUsed - before) / 3000;
    t.diagnostic(`${name}: ${each.toFixed(1)} bytes`);
    assert.ok(each < allowed, `${name}: ${each} bytes a call`);
  }
});

test('the shader is only there when a surface includes it', async () => {
  assert.match(contactGLSL, /vec3 touched\(vec3 p,float t\)/);
  const { stageGLSL } = await import('../src/radio/stage.js');
  assert.doesNotMatch(stageGLSL, /touchStrip/);
});

test('time of a knock and of a step', (t) => {
  const touch = make();
  const time = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i);
    const from = performance.now();
    for (let i = 0; i < n; i++) fn(i);
    return ((performance.now() - from) / n) * 1000;
  };
  const out = new Float32Array(6),
    e = touch.knock(0, asked.knock),
    bodies = Array.from({ length: 12 }, () => ({ at: { x: 0, y: 0, z: 0 }, radius: 1 }));
  for (let i = 0; i < marks; i++) touch.mark([i, 0, 0], 1, 1, e);
  t.diagnostic(`knock ${time(2000, (i) => touch.knock(i, asked.knock)).toFixed(1)} us`);
  t.diagnostic(`step ${time(1e5, (i) => touch.step((i % 30) / 30)).toFixed(3)} us`);
  t.diagnostic(`at ${time(1e5, (i) => e.at((i % 30) / 40, out)).toFixed(3)} us`);
  t.diagnostic(
    `clear, 12 bodies in a heap ${time(2000, (i) => {
      bodies.forEach((b, k) => ((b.at.x = Math.sin(i + 2 * k)), (b.at.y = Math.cos(i + 3 * k)), (b.at.z = 0)));
      touch.clear(bodies);
    }).toFixed(1)} us`
  );
});
