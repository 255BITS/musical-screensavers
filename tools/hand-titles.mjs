// Sixty real song titles, each in its turn's hand, as one sheet to be read.
//   node tools/hand-titles.mjs  -> build/shots/hand-titles-{0,1}.png  (HAND=3 XH=26 NAME=hand3)
import { mkdir, writeFile } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';
import { handwrite, scale } from '../src/transport/cast/hand.js';

const titles = `Rain|Six Hundred Years of Gears|Don't Stop Believin'|(Live at the Greek Theatre)|Purple Rain
Bohemian Rhapsody|Dreams|Africa|Toxic|Fix You|Landslide|Jolene|Paint It Black|Riders on the Storm
Hey Jude|Good Vibrations|Dancing Queen|God Only Knows|Gimme Shelter|Golden Brown|Kashmir|Firework
Wichita Lineman|Sweet Child o' Mine|Smells Like Teen Spirit|Waterloo Sunset|Running Up That Hill
A Day in the Life|Wild Horses|Mr. Brightside|Under Pressure|Heart of Glass|Blue Monday|Karma Police
Superstition|Fly Me to the Moon|Here Comes the Sun|Perfect Day|Drive|Iris|Creep|Hallelujah
Enjoy the Silence|Life on Mars?|99 Red Balloons|Exit Music (For a Film)|Whiskey in the Jar|Gravity
Paper Boats|Yellow|Yesterday|Great Gig in the Sky|Ring of Fire|Kiss from a Rose|Zombie|Lovely Day
Sultans of Swing|Young Folks|Ocean Eyes|Video Games`.split(
  /[|\n]/,
);
const xh = Number(process.env.XH ?? 26),
  per = 24;
await mkdir('build/shots', { recursive: true });
for (let page = 0; page * per < titles.length; page++) {
  const list = titles.slice(page * per, (page + 1) * per);
  const canvas = createCanvas(1800, Math.ceil(list.length / 2) * 4.6 * xh);
  const c = canvas.getContext('2d');
  c.fillStyle = '#141225';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#e9ddc4';
  c.lineWidth = Math.max(2.5, xh * 0.13);
  list.forEach((title, k) => {
    const n = page * per + k,
      hand = process.env.HAND === undefined ? (n * 5) % 16 : Number(process.env.HAND);
    const line = handwrite([title], hand),
      d = line.data,
      size = Math.min(xh, 840 / line.width);
    const x0 = 30 + (k % 2) * 900,
      base = Math.floor(k / 2) * 4.6 * xh + 2.8 * xh;
    for (let i = 0; i < d.length; i += 4) {
      const j = d[i + 3] || !i ? i : i - 4;
      c.beginPath();
      c.moveTo(x0 + (d[j] / scale) * size, base - (d[j + 1] / scale) * size);
      c.lineTo(x0 + (d[i] / scale) * size + 0.01, base - (d[i + 1] / scale) * size);
      c.stroke();
    }
    c.fillStyle = '#776';
    c.font = '12px sans-serif';
    c.fillText(String(hand), x0 - 22, base);
  });
  const name = `hand-${process.env.NAME ?? 'titles'}-${page}.png`;
  await writeFile(`build/shots/${name}`, canvas.toBuffer('image/png'));
  console.log(name);
}
