// Every hand's letters, each sign a column of its own, to find the ones which read wrong.
//   SIGNS=itsGDdxf node tools/hand-glyphs.mjs  -> build/shots/hand-glyphs.png
import { mkdir, writeFile } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';
import { handwrite, hands, scale } from '../src/transport/cast/hand.js';

const signs = [...(process.env.SIGNS ?? 'itsGDdxfk')];
const xh = 30,
  wide = 100,
  high = 110;
const canvas = createCanvas(30 + signs.length * wide, hands.length * high);
const c = canvas.getContext('2d');
c.fillStyle = '#141225';
c.fillRect(0, 0, canvas.width, canvas.height);
c.lineCap = c.lineJoin = 'round';
for (let h = 0; h < hands.length; h++) {
  c.fillStyle = '#887';
  c.fillText(String(h), 6, h * high + 70);
  signs.forEach((sign, k) => {
    const d = handwrite([sign], h).data,
      x0 = 40 + k * wide,
      base = h * high + 75;
    c.fillStyle = '#334';
    c.fillRect(x0 - 8, base, 70, 1);
    c.fillRect(x0 - 8, base - xh, 70, 1);
    for (let i = 0; i < d.length; i += 4) {
      const j = d[i + 3] || !i ? i : i - 4;
      c.strokeStyle = d[i + 3] ? '#ff9a7a' : '#e9ddc4';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x0 + (d[j] / scale) * xh, base - (d[j + 1] / scale) * xh);
      c.lineTo(x0 + (d[i] / scale) * xh + 0.01, base - (d[i + 1] / scale) * xh);
      c.stroke();
    }
  });
}
await mkdir('build/shots', { recursive: true });
await writeFile(`build/shots/hand-glyphs${process.env.NAME ?? ''}.png`, canvas.toBuffer('image/png'));
