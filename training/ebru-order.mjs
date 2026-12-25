// Put the strokes of every animal in an order in which two hands lose little time
// on their way. Only strokes that do not touch one another change places: the
// drawing stays the same to within a hundredth of the tray's height.
//   node training/ebru-order.mjs [names]        rewrites src/radio/ebru-sheets.js
import { readFileSync, writeFileSync } from 'node:fs';
import { random } from '../src/random.js';

const file = new URL('../src/radio/ebru-sheets.js', import.meta.url);
const { sheets } = await import(file);
const { exp, hypot, max, min } = Math;
const names = process.argv.slice(2),
  fastest = 6.5;

// Where the ink now at p was before a stroke: see traceGLSL.
function drag([x, y], [u, v, a, b, wide]) {
  const far = hypot(a, b) || 1e-6,
    wx = a / far,
    wy = b / far,
    rx = x - u,
    ry = y - v,
    along = rx * wx + ry * wy,
    across = (rx * wy - ry * wx) / wide,
    ahead = max(0, along) / wide,
    k = min(1, max(0, -along / (2.2 * far + wide))),
    pull = exp(-across * across - ahead * ahead) * (1 - k * k * (3 - 2 * k));
  return [x - a * pull, y - b * pull];
}
const places = [];
for (let j = 0; j < 50; j++) for (let i = 0; i < 89; i++) places.push([(i - 44) * 0.0404, (j - 24.5) * 0.0408]);
const most = (one, two) => {
  let worst = 0;
  for (const p of places) {
    const a = one(p),
      b = two(p);
    worst = max(worst, hypot(a[0] - b[0], a[1] - b[1]));
  }
  return worst;
};
const back = (list) => (p) => list.reduceRight(drag, p);

// How long two hands take, each stroke by the one that is there first.
function takes(strokes) {
  const hands = [
    { free: 0, x: 2.2, y: 1.15 },
    { free: 0, x: -2.2, y: 1.15 },
  ];
  let clear = 0;
  for (const [x, y, a, b] of strokes) {
    const at = hands.map((h) => max(clear, h.free + max(0.13, (1.5 * hypot(x - a - h.x, y - b - h.y)) / fastest))),
      i = at[1] < at[0] ? 1 : 0,
      long = 0.11 + 0.25 * hypot(a, b);
    Object.assign(hands[i], { free: at[i] + long, x, y });
    clear = at[i] + 0.5 * long;
  }
  return clear;
}

let text = readFileSync(file, 'utf8');
for (const [name, { strokes }] of Object.entries(sheets)) {
  if (names.length && !names.includes(name)) continue;
  const n = strokes.length,
    rng = random(709),
    free = strokes.map((a, i) =>
      strokes.map((b, j) => i !== j && most(back([a, b]), back([b, a])) < 0.0025),
    );
  let order = strokes.map((_, i) => i),
    now = takes(strokes),
    best = [now, order];
  const first = now,
    rounds = 160000;
  for (let r = 0; r < rounds; r++) {
    // Take one stroke along as far as nothing it touches is in the way.
    const from = Math.floor(rng() * n),
      way = rng() < 0.5 ? -1 : 1,
      far = 1 + Math.floor(rng() * 7),
      next = [...order];
    let i = from;
    for (let k = 0; k < far && next[i + way] !== undefined && free[next[i]][next[i + way]]; k++, i += way)
      [next[i], next[i + way]] = [next[i + way], next[i]];
    if (i === from) continue;
    const then = takes(next.map((q) => strokes[q]));
    if (then < now || rng() < exp((now - then) / (0.12 * (1 - r / rounds) + 1e-4))) {
      order = next;
      now = then;
      if (now < best[0]) best = [now, order];
    }
  }
  const list = best[1].map((q) => strokes[q]);
  console.log(name, first.toFixed(1), 's, now', best[0].toFixed(1), 's; moved', most(back(strokes), back(list)).toFixed(4));
  const row = (v) => `      [${v.join(', ')}],\n`,
    was = strokes.map(row).join('');
  if (!text.includes(was)) throw Error(`${name} is not written as expected`);
  text = text.replace(was, list.map(row).join(''));
}
writeFileSync(file, text);
