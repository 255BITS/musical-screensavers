// Compare fixed seeds with identical timing. The only changes between
// bass and treble runs are the low and high bins in each generated hit.
import assert from 'node:assert/strict';
import { models } from '../tests/load.mjs';
import { Program, menu, programFor } from '../src/program.js';
import { beat } from './music.mjs';
import { silence } from '../src/audio.js';
import { rotation, families, pieces } from '../src/radio/catalog.js';
import { Playlist } from '../src/radio/playlist.js';

class WithoutLoopCheck extends Program {
  period() {
    return Infinity;
  }
}

function run(Director, seed, tone) {
  const p = new Director(seed, menu, null, models.nets.overture);
  const order = [p.current.name];
  let repeats = 0,
    length = 0;
  for (let step = 1; order.length < 80; step++) {
    const t = step / 8;
    const beat = Math.exp(-9 * (t % 0.5));
    const power = 0.5 + 0.4 * beat;
    const music =
      tone === 'quiet'
        ? silence
        : {
            bass: tone === 'bass' ? power : 0.04,
            mid: 0.29,
            high: tone === 'treble' ? power : 0.04,
            level: 0.75,
            beat,
            edge: beat,
          };
    if (!p.advance(t, music)) continue;
    const next = p.current;
    assert.ok(!order.slice(-2).includes(next.name));
    assert.ok(p.entries.every((e) => e.misses <= 6));
    order.push(next.name);
    length += next.length;
    if (order.length >= 12 && order.slice(-6).every((s, i) => s === order[order.length - 12 + i])) {
      repeats++;
    }
  }
  return { order, repeats, length };
}

const seeds = 24;
const totals = {};
for (const tone of ['quiet', 'bass', 'treble']) {
  const counts = Object.fromEntries(menu.map(([name]) => [name, 0]));
  let before = 0,
    after = 0,
    seconds = 0;
  const orders = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const control = run(WithoutLoopCheck, seed, tone);
    const current = run(Program, seed, tone);
    before += control.repeats;
    after += current.repeats;
    seconds += current.length;
    for (const name of current.order.slice(1)) counts[name]++;
    orders.push(current.order.slice(1, 25).join(' '));
  }
  assert.equal(new Set(orders).size, seeds);
  assert.ok(after < before);
  const average = seconds / (seeds * 79);
  totals[tone] = { counts, orders, average };
  console.log(tone, counts, 'mean seconds', average.toFixed(2), 'six-scene repeats', before, '→', after);
}
const { quiet, bass, treble } = totals;
assert.ok(quiet.average > bass.average);
assert.ok(quiet.counts.hearth > bass.counts.hearth);
assert.ok(bass.counts.railway > treble.counts.railway);
assert.ok(treble.counts.wishes > bass.counts.wishes);
const changed = bass.orders.filter((order, i) => order !== treble.orders[i]).length;
console.log('Different first 24 transitions at the same beat and level', changed, '/', seeds);
assert.ok(changed >= 0.9 * seeds);
// Stress the Christmas Day opening by sampling exactly on every other
// kick. Also exercise silence and a shifting point in the same music.
for (const [label, sound] of [
  ['on beat', beat],
  ['silent', () => silence],
  ['varying', (t) => beat(0.833 * t)],
]) {
  const order = new Set();
  const follows = new Map();
  for (let seed = 72; seed < 200; seed++) {
    const day = programFor({ name: 'musicbox' }, seed, null, models.nets);
    const next = [];
    for (let t = 1; t <= 400 && next.length < 4; t++)
      if (day.advance(t, sound(t))) next.push(day.current.name);
    assert.equal(new Set(next).size, 4);
    order.add(next.join());
    follows.set(next[0], (follows.get(next[0]) ?? 0) + 1);
  }
  console.log('Christmas Day', label, order.size, 'of 24 opening orders', Object.fromEntries(follows));
  assert.ok(order.size >= 15);
  assert.equal(follows.size, 4);
  assert.ok(Math.max(...follows.values()) < 0.73 * 128);
}
// A full rotation always reaches every piece. Most listening sessions
// are shorter, so compare just the first selection across fresh launches.
class FixedAngles extends Playlist {
  orientations() {
    return families.map(() => 0);
  }
}
const launches = 8192;
function openings(Director) {
  const counts = Object.fromEntries(rotation.map((n) => [n, 0]));
  for (let i = 1; i <= launches; i++) {
    const p = new Director(Math.imul(i, 4201333), null, models.nets.setlist);
    counts[p.current.name]++;
  }
  const shares = Object.values(counts).map((n) => n / launches);
  const effective = Math.exp(-shares.reduce((v, p) => v + (p ? p * Math.log(p) : 0), 0));
  const low = Math.min(...shares),
    high = Math.max(...shares);
  console.log(
    Director.name,
    launches,
    'openings',
    (100 * low).toFixed(2) + '% to',
    (100 * high).toFixed(2) + '%',
    'effective choices',
    effective.toFixed(2)
  );
  return effective;
}
const fixed = openings(FixedAngles);
const varied = openings(Playlist);
assert.ok(varied > 30 && varied > fixed);

// Keep the seed, loudness and beat fixed. Count the next five decisions
// before the constraint to finish the rotation starts dominating the music.
function firstFive(seed, bass, high) {
  const p = new Playlist(seed, null, models.nets.setlist);
  const next = [];
  const signal = { ...silence, level: 0.57, mid: 0.41, bass, high, beat: 0.61 };
  for (let t = 1; t <= 400 && next.length < 5; t++) {
    if (p.advance(t, signal)) next.push(pieces[p.current.name][0]);
  }
  assert.equal(next.length, 5);
  return next;
}
let shifted = 0;
const choices = 128;
const bins = () => Object.fromEntries(families.map((f) => [f, 0]));
const dark = bins(),
  bright = bins();
for (let i = 1; i <= choices; i++) {
  const seed = Math.imul(i, 4201333);
  const a = firstFive(seed, 0.94, 0.03),
    b = firstFive(seed, 0.03, 0.94);
  if (a.some((f, k) => f !== b[k])) shifted++;
  for (const f of a) dark[f]++;
  for (const f of b) bright[f]++;
}
console.log('Music choices by family, bass', dark, 'treble', bright, 'changed orders', shifted, '/', choices);
assert.ok(shifted > 0.9 * choices);
assert.ok(bright.light > dark.light && dark.kinetic > bright.kinetic);
