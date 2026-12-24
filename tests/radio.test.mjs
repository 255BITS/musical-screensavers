import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { Wave, armOf, reach, strands } from '../src/radio/pendulum-wave.js';
import { random } from '../src/random.js';
import { silence } from '../src/audio.js';
import { Playlist, patience, stay } from '../src/radio/playlist.js';
import { infer } from '../src/particle.js';
import { programFor } from '../src/program.js';
import { music } from '../src/holidays/calendar.js';
import { Movement, musicalPose } from '../src/holidays/direction.js';
import { pieces, names, families, fields, newest, radioModels, rotation, share, shelved, undersea } from '../src/radio/catalog.js';
import { shows } from '../src/radio/index.js';
import { sketches, coilEcho } from '../src/radio/sketches.js';
import { Spectrum } from '../src/radio/meter.js';
import {
  school,
  chimes,
  chimeRank,
  chimeSpan,
  chimePitch,
  satellites,
  transit,
  voyage,
  jet,
  lantern,
  watch,
  orbit,
  foam,
  rosette,
  resonators,
  modes,
  visitors,
  pursuit,
  procession,
  tracery,
  concourse,
  roost,
  squadron,
  livery,
  winding,
  loom,
  marble,
  caravan,
  altitude,
} from '../src/radio/encounters.js';
import { circulation, waxDrop } from '../src/radio/wax.js';
import { Overtones } from '../src/radio/overtones.js';
import { poseArms } from '../src/radio/octopus.js';
import { Phrase } from '../src/score.js';

const { nets } = models;
const list = (seed) => programFor(music, seed, null, nets);

test('each musical piece has a director and a unique trio of parallel fields on both renderers', () => {
  assert.equal(names.length, 56);
  assert.equal(families.length, 4);
  assert.equal(fields.length, 22);
  assert.equal(new Set(names.map((name) => pieces[name].slice(1).sort().join('/'))).size, names.length);
  for (const map of [shows, sketches]) assert.deepEqual(Object.keys(map).sort(), [...names].sort());
  for (const name of names) assert.equal(new Set(pieces[name].slice(1)).size, 3, name);
  const hashes = new Set();
  for (const name of radioModels) {
    assert.equal(nets[name].outputs, fields.includes(name) ? 8 : 12, name);
    hashes.add(JSON.parse(readFileSync('models/' + name + '.json')).sha256);
  }
  assert.equal(hashes.size, radioModels.length);
});

test('deferred networks decode once on first access, and keep their full context', () => {
  const data = {};
  for (const name of ['orrery', 'orbit'])
    data[name] = readFileSync('models/' + name + '.pgn').toString('base64');
  const { nets: deferred } = infer(data);
  assert.deepEqual(Object.keys(deferred), Object.keys(data));
  const a = deferred.orrery;
  assert.equal(a, deferred.orrery);
  assert.deepEqual(a.context, nets.orrery.context);
  assert.equal(a.evaluations, a.count);
  assert.equal(deferred.orbit.evaluations, 0);
  const one = infer({ frost: readFileSync('models/frost.pgn').toString('base64') });
  assert.equal(one.nets.frost.evaluations, 0);
  assert.equal(one.frost, one.frost);
  assert.equal(one.nets.frost.evaluations, one.nets.frost.count);
  assert.doesNotThrow(() => infer({ unloaded: '' }));
  assert.throws(() => infer({ unloaded: '' }).nets.unloaded);
});

test('brief launches also give every piece that is not shelved a chance to open', () => {
  const count = 4096;
  const hits = new Map(rotation.map((n) => [n, 0]));
  for (let seed = 1; seed <= count; seed++) {
    const name = list(Math.imul(4201333, seed)).current.name;
    hits.set(name, hits.get(name) + 1);
  }
  for (const [name, total] of hits) {
    // A scene that comes half as often also opens half as often. Families take
    // turns, so a scene of a small one opens a little more than its share.
    const fair = share(name) / rotation.reduce((sum, n) => sum + share(n), 0),
      got = total / count;
    assert.ok(got > 0.4 * fair && got < 1.9 * fair, name + ' opening share ' + got);
  }
});

test('long shuffled shows never repeat a family or replay a recent visual, and space out the sea', () => {
  const openings = new Set(),
    sequences = new Set();
  for (let i = 0; i < 64; i++) {
    const playlist = list(i * 6719 + 544);
    let t = 0;
    const order = [];
    const seeds = new Set();
    const plays = new Map(names.map((name) => [name, 0]));
    const pass = rotation.reduce((sum, name) => sum + share(name), 0);
    for (let cycle = 0; cycle < 6; cycle++) {
      for (let k = 0; k < pass; k++) {
        const row = playlist.current;
        if (undersea.includes(row.name))
          assert.ok(!order.slice(-3).some((name) => undersea.includes(name)), 'the sea came back too soon');
        assert.ok(!order.slice(-6).includes(row.name), row.name + ' repeated too soon');
        assert.notEqual(pieces[row.name][0], pieces[order.at(-1)]?.[0]);
        assert.ok(row.length >= stay[0] && row.length <= stay[1]);
        assert.ok(row.fade >= 2.28 && row.fade <= 3.16);
        assert.ok(!seeds.has(row.seed));
        seeds.add(row.seed);
        plays.set(row.name, plays.get(row.name) + 1);
        order.push(row.name);
        assert.equal(playlist.entries.length, 1);
        t += row.length - row.elapsed - 4;
        assert.ok(!playlist.advance(t, i % 2 ? beat(t) : silence));
        assert.equal(playlist.entries.length, 2);
        const pending = playlist.upcoming;
        assert.ok(pending && pending.name !== row.name);
        t += 4.01;
        assert.ok(playlist.advance(t, i % 2 ? beat(0) : silence));
        assert.equal(playlist.current, pending);
        assert.equal(playlist.outgoing, row);
        assert.equal(playlist.blend, 1);
        t += pending.fade / 2;
        assert.ok(!playlist.advance(t));
        assert.ok(Math.abs(playlist.blend - 0.5) < 0.00001);
        t += pending.fade / 2 + 0.01;
        assert.ok(!playlist.advance(t));
        assert.equal(playlist.outgoing, null);
        assert.equal(playlist.blend, 0);
      }
    }
    // Six passes: everybody is in every one of them, the sea in every other.
    // A turn at either end may fall into the neighboring pass, and a share that
    // is not whole after six passes may round either way.
    for (const [name, count] of plays) {
      if (shelved.includes(name)) assert.equal(count, 0, name + ' is shelved');
      else assert.ok(Math.abs(count - 6 * share(name)) <= ((6 * share(name)) % 1 ? 2 : 1), name + ' came ' + count + ' times');
    }
    openings.add(order[0]);
    sequences.add(order.join(','));
  }
  assert.ok(openings.size >= 23);
  assert.equal(sequences.size, 64);
});

test('a shelved scene can still be asked for by name, and new names need no scene yet', () => {
  assert.equal(shelved.length + rotation.length, names.length);
  for (const name of [...shelved, ...undersea]) assert.ok(names.includes(name), name);
  for (const name of shelved) {
    const p = new Playlist(7, name, nets.setlist);
    p.skip();
    p.advance(80);
    assert.deepEqual([p.current.name, p.current.length > 0], [name, true]);
  }
  for (const name of newest) {
    assert.equal(share(name), 1.4);
    if (!names.includes(name)) assert.ok(!rotation.includes(name));
  }
});

test('the network, not the shuffle, chooses among the scenes that may come', () => {
  // The same seed with a network that has learned something else.
  const follow = (net) => {
    const p = new Playlist(5150, null, net);
    const order = [];
    for (let t = 4; order.length < 30; t += 4) {
      order.push(p.current.name);
      p.skip();
      p.advance(t);
    }
    return order;
  };
  const order = follow(nets.setlist),
    other = follow(nets.koi);
  assert.deepEqual(order, follow(nets.setlist));
  assert.ok(order.filter((name, i) => name !== other[i]).length > 20);
});

test('preparation happens once, skips coalesce, and at most two pieces are held', () => {
  const p = list(16),
    first = p.current;
  const t = first.length - 3.83;
  assert.equal(p.advance(t, beat(0)), false);
  const queued = p.upcoming;
  p.skip();
  p.skip();
  assert.equal(p.advance(t + 0.01), true);
  assert.equal(p.current, queued);
  assert.equal(p.current.fade, 1.34);
  assert.equal(p.visits, 2);
  p.skip();
  p.skip();
  assert.equal(p.advance(t + 0.42), false);
  assert.equal(p.advance(t + 1.39), true);
  assert.equal(p.outgoing, queued);
  assert.equal(p.visits, 3);
  assert.ok(!p.entries.includes(first));
  p.advance(t + 2.76);
  assert.equal(p.entries.length, 1);
  assert.throws(() => p.advance(0), /forward/);
});

test('the setlist waits for a beat with an upper bound even for a sustained note', () => {
  const sustained = { ...beat(0.1), beat: 0 };
  const a = list(667),
    b = list(667);
  const t = a.current.length;
  for (const p of [a, b]) {
    assert.ok(!p.advance(t - 2.01, beat(0)));
    assert.ok(!p.advance(t - 0.81, sustained));
  }
  assert.ok(a.advance(t - 0.7, beat(0)));
  assert.ok(!b.advance(t + 0.65, sustained));
  assert.ok(b.advance(t + 1.28, sustained));
  assert.equal(a.current.name, b.current.name);
});

test('a queued scene borrows one musical phrase until its first frame, without narrowing silent starts', () => {
  const p = list(6708);
  assert.equal(p.current.arrival, undefined);
  p.skip();
  p.advance(1, silence);
  assert.equal(p.current.arrival, undefined);
  const bass = { ...silence, level: 0.51, beat: 0.63, bass: 0.91, mid: 0.37 };
  const high = { ...bass, high: bass.bass, bass: 0 };
  p.advance(5, bass);
  p.skip();
  assert.equal(p.advance(6, bass, false), false);
  const { name, seed, arrival } = p.upcoming;
  const fromMusic = new Movement(nets[name], seed, arrival).pose;
  assert.deepEqual(fromMusic, musicalPose(nets[name], random(seed ^ 0x763aea), arrival));
  assert.deepEqual(arrival, p.phrase.sound);
  assert.notDeepEqual(fromMusic, new Movement(nets[name], seed).pose);
  assert.equal(p.advance(8, high, true), true);
  assert.notDeepEqual(arrival, p.phrase.sound);
  assert.deepEqual(new Movement(nets[name], seed, p.current.arrival).pose, fromMusic);
});

test('equally loud music steers the order and all individual performances', () => {
  const bass = { ...silence, bass: 0.94, high: 0.03, mid: 0.41, level: 0.57, beat: 0.61 };
  const high = { ...bass, high: bass.bass, bass: bass.high };
  const order = (music) => {
    const p = list(9111);
    let t = 0;
    const result = [];
    for (let i = 0; i < rotation.length; i++) {
      result.push(p.current.name);
      for (let j = 0; j < 8; j++) p.advance(++t, music);
      p.skip();
      p.advance(++t, music);
    }
    return result;
  };
  const order1 = order(bass),
    order2 = order(high);
  assert.deepEqual(order1, order(bass));
  assert.ok(order1.filter((n, i) => n !== order2[i]).length >= rotation.length / 2);
  for (const name of ['setlist', ...names]) {
    const net = nets[name];
    const average = (tone) => {
      const acc = new Float64Array(12);
      for (let i = 0; i < 96; i++) {
        const row = new Movement(net, 261 + i * 7177, [0.44, tone, 0.67, 0.15]).pose;
        for (let j = 0; j < 12; j++) acc[j] += row[j] / 96;
      }
      return acc;
    };
    const a = average(-0.93),
      b = average(0.93);
    assert.ok(b[1] - a[1] > 0.81, name + ' sound channel collapsed');
    assert.ok(
      a.some((x, i) => i >= 4 && Math.abs(x - b[i]) > 0.1),
      name + ' staging ignored sound'
    );
    const director = new Movement(net, 233);
    const before = director.pose.slice();
    for (let i = 0; i < 660; i++)
      director.step(1 / 30, {
        phrase: { sound: [0.49, 0.71, -0.55, 0.4] },
        level: 0.74,
        accent: { body: 0.22, fresh: i % 41 === 0 },
      });
    assert.ok(director.index > 0 && director.pose.every(Number.isFinite));
    assert.notDeepEqual(director.pose.slice(4), before.slice(4));
  }
});

test('a helix splits the music at its centre and the two echoes meet across the seam', () => {
  const meter = new Spectrum();
  const write = (band, delay, value) => {
    meter.history[12 * ((meter.head - delay) & 127) + band] = value;
  };
  // Exactly one low band, 55 ticks old. Only one quarter-turn can hear it.
  write(1, 55, 1);
  const low = coilEcho(meter, 0.25, 1);
  assert.ok(low > 0.4 && low <= 0.47);
  assert.equal(coilEcho(meter, 0.75, 1), 0);
  write(10, 55, 1);
  assert.ok(Math.abs(coilEcho(meter, 0.75, 1) - low) < 1e-6);
  // The new centroid and analysis tick cannot move previous notes.
  meter.centroid = 0.91;
  write(10, 0, 1);
  assert.equal(coilEcho(meter, 0.25, 1), low);
  meter.head = (meter.head + 1) & 127;
  assert.equal(coilEcho(meter, 0.25, 0), low);
  // The same row is still ringing on the second tap of the filter.
  const second = coilEcho(meter, 0.25, 1);
  assert.ok(Math.abs(second - (low * 0.35) / 0.47) < 1e-6);
  assert.ok(Math.abs(coilEcho(meter, 0.25, 0.5) - (low + second) / 2) < 1e-6);
  write(5, 110, 1);
  for (const f of [0.1, 0.42, 1]) {
    assert.ok(coilEcho(meter, 0, f) > 0);
    assert.ok(Math.abs(coilEcho(meter, 0, f) - coilEcho(meter, 1, f)) < 1e-6);
  }
});

test('a single band travels through the history and decays without spilling into the others', () => {
  const spectrum = new Spectrum();
  const step = (music) => spectrum.step(1 / 30, { spectrum: music, level: music.level, accent: { body: 0 } });
  const detail = new Float32Array(12);
  detail[10] = 0.79;
  step({ ...silence, level: 0.3, detail });
  assert.equal(spectrum.low, 0);
  assert.equal(spectrum.mid, 0);
  assert.ok(spectrum.high > 0.1);
  assert.ok(spectrum.attacks[10] > 0.7);
  const value = spectrum.values[10];
  assert.equal(spectrum.ago(10, 0), value);
  for (let i = 1; i <= 127; i++) step(silence);
  assert.equal(spectrum.ago(10, 127), value);
  assert.ok(spectrum.values.every((x) => x < 0.0001));
  step(silence);
  assert.ok(spectrum.ago(10, 127) < value);
  for (let i = 0; i < 180; i++) step({ ...silence, bass: 0.89, mid: 0.2 });
  assert.ok(spectrum.low > 0.82 && spectrum.mid < 0.5 && spectrum.high < 0.001);
  assert.ok(spectrum.centroid < 0.38);
});

test('eight arms curl independently without stretching the segments or flipping their local frames', () => {
  const knots = 97,
    stride = knots * 4;
  for (const seed of [19, 353, 7107]) {
    const rng = random(seed);
    const arms = Array.from({ length: 8 }, () => nets.tendril.sample(rng, 0.19));
    const data = new Float32Array(16 * stride).fill(NaN);
    const lengths = new Float64Array(8);
    const sound = new Overtones(nets, seed);
    const meter = new Spectrum(nets, seed);
    const director = new Movement(nets.octopus, seed);
    const visitor = visitors(director.pose);
    const phrase = new Phrase();
    const reach = new Float32Array(8);
    const swing = new Float32Array(8);
    for (let tick = 0; tick < 480; tick++) {
      const t = tick / 30;
      const spectrum = tick < 90 || tick > 380 ? silence : beat(t);
      phrase.advance(1 / 30, spectrum);
      const air = {
        spectrum,
        phrase,
        level: spectrum.level,
        accent: { body: spectrum.beat, fresh: spectrum.beat > 0.9 },
      };
      meter.step(1 / 30, air);
      director.step(1 / 30, air);
      sound.step(t, spectrum);
      if (tick % 5) continue;
      poseArms(data, arms, t, director.pose, meter, pursuit(visitor, t, meter.response.tideIn), sound.stroke);
      assert.ok(data.every(Number.isFinite));
      for (let arm = 0; arm < 8; arm++) {
        const base = 2 * arm * stride;
        for (let k = 1; k < knots; k++) {
          const i = base + k * 4,
            j = i + stride;
          const d = Math.hypot(data[i] - data[i - 4], data[i + 1] - data[i - 3], data[i + 2] - data[i - 2]);
          if (!tick && k === 1) lengths[arm] = d;
          assert.ok(d > 0.02 && Math.abs(d - lengths[arm]) < 1e-6);
          assert.ok(data[i + 3] > 0 && data[i + 3] < data[i - 1]);
          // The shader crosses this axis with Z to orient the suction cups.
          assert.ok(Math.hypot(data[j], data[j + 1]) > 0.25);
          assert.ok(Math.abs(Math.hypot(data[j], data[j + 1], data[j + 2]) - 1) < 1e-6);
          const dot = data[j] * data[j - 4] + data[j + 1] * data[j - 3] + data[j + 2] * data[j - 2];
          assert.ok(dot > 0.9);
        }
        const tip = base + stride - 4;
        if (!tick) reach[arm] = data[tip];
        swing[arm] = Math.max(swing[arm], Math.abs(data[tip] - reach[arm]));
      }
    }
    assert.equal(new Set(lengths).size, 8);
    assert.ok(swing.every((d) => d > 0.5));
  }
});
test('an unlinked skip never freezes the old world or consumes an extra selection', () => {
  const p = list(119),
    old = p.current;
  p.skip();
  assert.equal(p.advance(2, beat(0), false), false);
  const incoming = p.upcoming;
  for (let tick = 1; tick <= 45; tick++) {
    if (tick % 9 === 0) p.skip();
    assert.equal(p.advance(2 + tick / 30, beat(1), false), false);
    assert.equal(p.current, old);
    assert.equal(p.upcoming, incoming);
    assert.equal(p.entries.length, 2);
    assert.equal(p.blend, 0);
    assert.equal(incoming.elapsed, 0);
  }
  assert.equal(old.elapsed, 3.5);
  assert.equal(p.advance(3.55, beat(0), true), true);
  assert.equal(p.outgoing, old);
  assert.equal(p.current, incoming);
  assert.equal(p.current.fade, 1.34);
  assert.equal(p.advance(3.55, beat(1), true), false);
  assert.equal(p.blend, 1);
  assert.equal(p.advance(5, beat(0), false), false);
  assert.equal(p.upcoming, null);
  assert.equal(p.entries.length, 1);
  assert.equal(p.visits, 2);
});

test('the pond director varies the cast and the current between visits', () => {
  const formations = new Set(),
    sizes = new Set(),
    headings = new Set(),
    types = new Set();
  for (let seed = 1; seed <= 2048; seed++) {
    const pose = new Movement(nets.koi, seed).pose;
    const cast = school(pose);
    assert.deepEqual(school(pose), cast);
    const { count, inner, outer, markings, current, direction, offset } = cast;
    assert.ok(count === inner + outer && inner >= 2 && inner <= 4 && outer >= 3 && outer <= 6);
    assert.ok(offset >= 0 && offset <= 8);
    types.add(markings);
    sizes.add(count);
    headings.add([direction, current].join());
    formations.add([inner, outer, markings, current, direction].join());
  }
  assert.equal(types.size, 2);
  assert.equal(headings.size, 4);
  assert.ok(sizes.size >= 4);
  assert.ok(formations.size >= 24);
});

test('chambered shells coast through each jet without a change of course or a step at rollover', () => {
  const seen = new Set(),
    tide = [0.56, -0.91, 0.43, 0.37];
  for (let seed = 1; seed <= 512; seed++) {
    const route = voyage(new Movement(nets.nautilus, seed).pose);
    seen.add([route.companion, route.facing].join());
    const cycle = (2 * Math.PI) / route.current;
    const lamp = lantern(route, 0, tide);
    assert.ok(Math.abs(lamp - lantern(route, cycle, tide)) < 1e-9);
    const levels = Array.from({ length: 241 }, (_, i) => lantern(route, (cycle * i) / 240, tide));
    assert.ok(Math.max(...levels) > 0.83 && Math.min(...levels) < -0.16);
    for (let i = 1; i < levels.length; i++) assert.ok(Math.abs(levels[i] - levels[i - 1]) < 0.027);
    const period = (2 * Math.PI) / route.beat;
    const start = jet(route, 0, tide),
      finish = jet(route, period, tide);
    for (const key in start) assert.ok(Math.abs(start[key] - finish[key]) < 1e-9, key);
    let last = start;
    for (let i = 1; i <= 240; i++) {
      const next = jet(route, (period * i) / 240, tide);
      assert.ok(Math.abs(next.glide - last.glide) < 0.011);
      assert.ok(Math.abs(next.tilt - last.tilt) < 0.002);
      assert.ok(Math.abs(next.lift - last.lift) < 0.003);
      last = next;
    }
  }
  assert.equal(seen.size, 4);
});

test('discrete art direction varies across visits and remains bounded for a full scene', () => {
  const designs = {
    pendulum: [chimes, ({ shape, reverse }) => [shape, reverse], 8],
    lava: [circulation, ({ course, hand }) => [course, hand], 7],
    polar: [watch, ({ radius, x }) => [radius > 0, Math.sign(x)], 4],
    magnetar: [orbit, ({ side, satellites }) => [side, satellites], 4],
    opal: [foam, ({ twin, turn }) => [twin, Math.sign(turn)], 4],
    vault: [rosette, ({ sectors, hand }) => [sectors, hand], 8],
    cymatics: [modes, ({ petals, rotation }) => [petals, rotation], 8],
    tesla: [resonators, ({ order, depth }) => [order, Math.sign(depth)], 4],
    octopus: [visitors, ({ count, side, rings }) => [count, side, rings], 12],
    vitrail: [tracery, ({ petals, twist, tips }) => [petals, twist, tips], 10],
    medusa: [procession, ({ duet, side }) => [duet, side], 4],
    helix: [winding, ({ knot, turns }) => [knot, knot ? turns : 0], 13],
    dunes: [caravan, ({ hour, side, two, weave }) => [hour, side, two, weave], 24],
    agate: [marble, ({ cut, stroke }) => [cut, cut ? stroke : 0], 5],
    silks: [loom, ({ fold, wind }) => [fold, fold === 2 ? wind : 0], 4],
    redshift: [concourse, ({ hall, side }) => [hall, side], 6],
    murmuration: [roost, ({ light, flock }) => [light, flock], 9],
    manta: [squadron, ({ formation, above }) => [formation, above], 6],
    cuttle: [livery, ({ partner, pattern, direction }) => [partner, pattern, direction], 12],
  };
  for (const [name, [stage, choices, minimum]] of Object.entries(designs)) {
    const combinations = new Set();
    for (let seed = 0; seed < 1536; seed++) {
      const pose = new Movement(nets[name], seed).pose;
      const cast = stage(pose);
      assert.deepEqual(cast, stage(pose));
      assert.ok(
        Object.values(cast).every((x) => typeof x === 'boolean' || Number.isFinite(x)),
        name
      );
      combinations.add(choices(cast).join());
      if (name === 'magnetar') assert.ok([1, 3, 4].includes(cast.satellites));
      if (name === 'dunes') {
        for (let j = 0; j < 8; j++) {
          const radius = j === 0 ? 1.09 : j === 1 && cast.two ? 1.19 : 1.24;
          const y = altitude(cast, j, radius, -1.6 - j * 3.83, -1);
          assert.ok(y - 0.346 - radius * 1.95 > 3.45, 'Basket touches a crest');
        }
      }
      if (name === 'vault') assert.ok(cast.sectors >= 6 && cast.sectors <= 13);
      if (name === 'cymatics') assert.ok(cast.petals >= 2 && cast.petals <= 8);
      if (name === 'tesla') assert.ok(cast.height >= -0.04 && cast.span >= 2.27);
      if (name === 'octopus') assert.ok([6, 7].includes(cast.arm) && [0, 1, 3, 5].includes(cast.count));
    }
    assert.ok(combinations.size >= minimum, name + ' has ' + combinations.size + ' stage arrangements');
  }
});

test('sea angels wind up and release a reaching arm smoothly on both sides', () => {
  const tide = [-0.84, 0.43, 0.82, -0.91],
    sides = new Set();
  for (let seed = 0; seed < 64; seed++) {
    const group = visitors(new Movement(nets.octopus, seed).pose);
    let last = pursuit(group, 0, tide);
    let high = 0,
      low = 1;
    for (let i = 1; i < 960; i++) {
      const step = pursuit(group, i / 60, tide);
      assert.ok(step.x * group.side > 2.6);
      assert.ok(Math.abs(step.look - last.look) < 0.018);
      assert.ok(Math.abs(step.depth - last.depth) < 0.012);
      assert.ok(Math.abs(step.angle - last.angle) < 0.018);
      high = Math.max(high, step.look);
      low = Math.min(low, step.look);
      last = step;
    }
    assert.ok(low < 0.01 && (group.count ? high > 0.99 : high === 0));
    if (group.count) sides.add(group.side);
  }
  assert.equal(sides.size, 2);
});

test('the ring gap stays clear and each moon keeps its orbit through the transit', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 384; seed++) {
    const route = satellites(new Movement(nets.rings, seed).pose);
    assert.ok(route.separation - route.radius > 5.72);
    assert.ok(route.conjunction > 0 && route.conjunction < 27);
    assert.ok(Math.abs(transit(route, route.conjunction)[0]) < 1e-8);
    assert.ok(Math.abs(route.latitude) + route.width < 0.87);
    kinds.add([route.shepherd, route.circulation].join());
    for (let small of [true, false]) {
      let prev = transit(route, 0, small);
      for (let i = 1; i <= 128; i++) {
        const point = transit(route, i / 30, small);
        const [x, y, z, r] = point;
        const distance = Math.hypot(x, y, z);
        assert.ok(Math.abs(distance - (small ? 4.435 : route.separation)) < 1e-8);
        if (small) assert.ok(distance - r > 4.34 && distance + r < 4.53);
        assert.ok(Math.hypot(x - prev[0], y - prev[1], z - prev[2]) < 0.018);
        prev = point;
      }
    }
  }
  assert.equal(kinds.size, 4);
});

test('all pendulum tunings stay clear of the floor, fall into strands and meet again in one line', () => {
  const turns = (x) => Math.abs(x / (2 * Math.PI) - Math.round(x / (2 * Math.PI)));
  for (let shape = 0; shape < 4; shape++) {
    for (const reverse of [false, true]) {
      const plan = { shape, reverse };
      const ranks = Array.from({ length: 24 }, (_, i) => chimeRank(plan, i));
      assert.equal(Math.min(...ranks), 0);
      assert.equal(Math.max(...ranks), chimeSpan[shape]);
      for (let i = 0; i < 24; i++) {
        const f = chimePitch(plan, i);
        assert.ok(f >= 0 && f <= 1);
        assert.ok(Math.abs(f + chimePitch({ shape, reverse: !reverse }, i) - 1) < 1e-12);
        assert.ok(armOf(f) > 1.8 && armOf(f) <= reach, 'A thread is shorter than its swing');
        // Whole numbers only, or the line would never be straight again.
        assert.ok(Number.isInteger(ranks[i]));
        if (i) assert.ok(Math.abs(ranks[i] - ranks[i - 1]) <= 1);
        assert.ok(turns(ranks[i] * 2 * Math.PI) < 1e-9);
      }
    }
  }
  for (const [p, q] of [
    [1, 2],
    [1, 3],
    [3, 4],
  ]) {
    const group = strands((2 * Math.PI * p) / q);
    assert.deepEqual([group.p, group.q, group.weight], [p, q, 1]);
  }
  assert.equal(strands(2 * Math.PI * 0.19).weight < 1, true);
});

test('the pendulum wave returns to one line in under a minute and a half, without a jump', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const wave = new Wave(new Movement(nets.pendulum, seed).pose, false);
    const meter = {
      drive: 0.4,
      values: new Float32Array(12).fill(0.4),
      attacks: new Float32Array(12),
      response: { punch: new Float32Array(4) },
    };
    const out = { push: new Float32Array(24) };
    let last;
    for (let i = 0; i < 90 * 30; i++) {
      meter.response.punch.fill(i % 15 ? 0 : 0.9);
      wave.step(1 / 30, meter, 0);
      const { phase, spread } = wave.read(1, out);
      const at = [0, 7, 23].map((k) => Math.sin(phase + wave.ranks[k] * spread));
      if (last) at.forEach((x, k) => assert.ok(Math.abs(x - last[k]) < 0.5, 'A bob jumps'));
      last = at;
      if (wave.unison > 0.1) {
        const line = Array.from(wave.ranks, (r) => Math.sin(phase + r * spread));
        assert.ok(Math.max(...line) - Math.min(...line) < 0.05);
      }
    }
    assert.ok(wave.reunions >= 1);
  }
});

test('wax flows keep their identity between frames and use the supplied particle fields', () => {
  const rng = random(628),
    out = new Float32Array(4);
  const r = {
    wash: [0.45, -0.12, 0.43, 0.71],
    reverb: [0.17, 0.1, 0.08, 0.14],
    inflect: [0.24, 0.01, 0.29, 0.16],
    tideIn: [0.19, -0.31, 0.29, 0.16],
    tideOut: [0.17, 0.14, -0.24, 0.02],
  };
  for (const course of [0, 1, 2, 3]) {
    for (let seed = 0; seed < 24; seed++) {
      const v = nets.lava.sample(rng, 0.19);
      const plan = { ...circulation(v), course };
      const location = (a, t, slot) => waxDrop(plan, t, a, seed % 21, v, r, slot);
      const net = nets[pieces.lava[1 + (seed % 3)]];
      const a = net.sample(rng, 0.19);
      const start = location(a, seed, []);
      assert.notDeepEqual(start, location(net.sample(rng, 0.19), seed, []));
      let last = start;
      for (let j = 1; j < 120; j++) {
        const next = location(a, seed + j / 30, out);
        assert.equal(next, out);
        for (let k = 0; k < 3; k++) {
          assert.ok(next[k] > 0.18 && next[k] < 0.82);
          assert.ok(Math.abs(next[k] - last[k]) < 0.014);
        }
        last = Array.from(next);
      }
    }
  }
});

test('a scene is not left in the middle of its set piece', () => {
  const playlist = list(77);
  const row = playlist.current;
  playlist.advance(row.length - 4);
  assert.ok(!playlist.advance(row.length + 10, silence, true, true));
  assert.equal(playlist.current, row);
  assert.ok(playlist.advance(row.length + 10.1, silence, true, false));
  // It cannot keep the gallery waiting for good, nor against a wish to move on.
  const next = playlist.current;
  playlist.advance(playlist.time + next.fade + 0.1);
  playlist.skip();
  playlist.advance(playlist.time + 0.1, silence, false, true);
  assert.ok(playlist.advance(playlist.time + 0.1, silence, true, true));
  const last = playlist.current;
  playlist.advance(playlist.time + last.length - 4, silence, true, true);
  playlist.advance(playlist.time + 0.1, silence, true, true);
  assert.ok(playlist.advance(playlist.time + patience + 5, silence, true, true));
});

test('every set piece is due within a visit', () => {
  const folder = new URL('../src/radio/', import.meta.url);
  let found = 0;
  for (const file of readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.js'))) {
    const source = readFileSync(new URL(file, folder), 'utf8');
    for (const [, options] of source.matchAll(/= omens\(w(?:,\s*\{(.*?)\})?,?\s*\)/gs)) {
      found++;
      const first = options?.match(/first: (?:seed % \d \? \d+ : )?(-?\d+)/)?.[1] ?? 9;
      assert.ok(first <= 50, file + ' waits ' + first + ' s');
    }
  }
  assert.ok(found > 40, String(found));
});
