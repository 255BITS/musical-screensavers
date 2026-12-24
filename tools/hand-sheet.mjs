// Three titles in several hands, as the player's pen network writes them.
//   node tools/hand-sheet.mjs  -> build/figures/hand-pen.png  (HANDS=0,1 XH=30)
import { mkdir, writeFile } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';
import { handwrite, scale } from '../src/transport/cast/hand.js';

const titles = [
  ['Six Hundred Years of Gears'],
  ['Rain'],
  ["Don't Stop Believin'", '(Live at the Greek Theatre)'],
];
const sheets = (process.env.HANDS ?? '0,1,2,3,4,5')
  .split(',')
  .map(Number)
  .map((hand) => ({
    name: 'hand ' + hand,
    lines: titles.map((t) => handwrite(t, hand)),
  }));
const xh = Number(process.env.XH ?? 30);
const wide = Math.min(
  1900,
  40 + Math.ceil(Math.max(...sheets.flatMap((s) => s.lines.map((l) => l.width))) * xh),
);
const canvas = createCanvas(
  wide,
  sheets.reduce((n, s) => n + 40 + s.lines.reduce((m, l) => m + (l.rows * 3.3 + 1) * xh, 0), 0),
);
const c = canvas.getContext('2d');
c.fillStyle = '#efe4cd';
c.fillRect(0, 0, canvas.width, canvas.height);
c.lineCap = c.lineJoin = 'round';
let y = 0;
for (const sheet of sheets) {
  c.fillStyle = '#a33';
  c.font = '18px sans-serif';
  c.fillText(sheet.name, 8, (y += 26));
  for (const line of sheet.lines) {
    const base = y + 2.3 * xh;
    const d = line.data;
    c.strokeStyle = '#141a45';
    for (let i = 0; i < d.length; i += 4) {
      const j = d[i + 3] || !i ? i : i - 4;
      const dx = d[i] - d[j],
        dy = d[i + 1] - d[j + 1],
        turn = Math.abs(Math.sin(Math.atan2(dy, dx) - 0.6));
      c.lineWidth = xh * (0.07 + 0.08 * turn);
      c.beginPath();
      c.moveTo(20 + (d[j] / scale) * xh, base - (d[j + 1] / scale) * xh);
      c.lineTo(20 + (d[i] / scale) * xh + 0.01, base - (d[i + 1] / scale) * xh);
      c.stroke();
    }
    y += (line.rows * 3.3 + 1) * xh;
  }
}
await mkdir('build/figures', { recursive: true });
const name = process.env.NAME ?? 'pen';
await writeFile(`build/figures/hand-${name}.png`, canvas.toBuffer('image/png'));
console.log(
  name,
  canvas.width,
  canvas.height,
  sheets.map((s) => s.lines.map((l) => l.data.length / 4).join(',')).join(' '),
);
