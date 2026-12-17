// Compare fixed seeds with identical timing. The only changes between
// bass and treble runs are the low and high bins in each generated hit.
import assert from 'node:assert/strict';
import { models } from '../tests/load.mjs';
import { Program, menu } from '../src/program.js';
import { silence } from '../src/audio.js';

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
