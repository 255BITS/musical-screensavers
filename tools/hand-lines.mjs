// Lines written by the pen exactly as the player sends them, for a reader to
// judge (training/hand_read.py).
//   node tools/hand-lines.mjs phrases.txt out.json   (HANDS=0,5,9)
import { readFile, writeFile } from 'node:fs/promises';
import { handwrite, hands, scale } from '../src/transport/cast/hand.js';

const [from, to] = process.argv.slice(2);
const phrases = (await readFile(from, 'utf8')).split('\n').filter(Boolean);
const which = process.env.HANDS?.split(',').map(Number);
const out = phrases.map((text, i) => {
  const hand = which ? which[i % which.length] : i % hands.length;
  const made = handwrite([text], hand);
  const points = [];
  for (let k = 0; k < made.data.length; k += 4)
    points.push([made.data[k] / scale, made.data[k + 1] / scale, made.data[k + 2] / 500, made.data[k + 3]]);
  return { text, hand, points };
});
await writeFile(to, JSON.stringify(out));
