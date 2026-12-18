// Rebuild the two contact sheets from live scenes. No filters or overlays.
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';

const records = [
  {
    name: 'afterimages',
    paper: false,
    rows: [
      [
        ['polar', 709, 11.03],
        ['magnetar', 2067704634, 3.72],
        ['vault', 2067704634, 11.03],
      ],
      [
        ['koi', 709, 3.72],
        ['nautilus', 2067704634, 11.03],
      ],
      [
        ['tesla', 526, 11.03],
        ['opal', 526, 11.03],
        ['cymatics', 526, 23.6],
      ],
    ],
  },
  {
    name: 'paper-christmas',
    paper: true,
    rows: [
      [
        ['wishes', 526, 10.5],
        ['railway', 709, 24.2],
      ],
      [
        ['hearth', 16579, 22.87],
        ['illumination', 709, 10.5],
      ],
    ],
  },
];

async function photograph(browser, paper, [name, seed, time]) {
  process.env.SCENE = name;
  process.env.SEED = String(seed);
  const { page, errors } = await open(browser, 1280, 720);
  try {
    const frame = await page.evaluate(
      ({ times, paper }) => {
        const canvas = document.querySelector('canvas');
        if (Boolean(canvas.getContext('webgl2')) === paper) throw new Error('Wrong renderer');
        let shot;
        for (const at of times) {
          for (let j = 6; j >= 0; j--) shot = window.preview.draw(at - j / 30);
        }
        return [shot.scene, canvas.toDataURL()];
      },
      { times: [...(paper ? [4, 10.5] : [3.72, 11.03]).filter((t) => t < time), time], paper }
    );
    assert.deepEqual(errors, []);
    assert.equal(frame[0], name);
    return frame[1];
  } finally {
    await page.close();
  }
}

async function print(rows) {
  const sheet = document.createElement('canvas');
  sheet.width = 1926;
  sheet.height = rows.reduce((h, row) => h + 1080 / row.length + 3, -3);
  const c = sheet.getContext('2d');
  c.fillStyle = '#0b0d19';
  c.fillRect(0, 0, sheet.width, sheet.height);
  c.imageSmoothingQuality = 'high';
  let y = 0;
  for (const row of rows) {
    const width = 1920 / row.length;
    const height = 1080 / row.length;
    const gap = 6 / (row.length - 1);
    for (const [index, frame] of row.entries()) {
      const tile = new Image();
      tile.src = frame;
      await tile.decode();
      c.drawImage(tile, index * (width + gap), y, width, height);
    }
    y += height + 3;
  }
  return sheet.toDataURL('image/jpeg', 0.95);
}

await mkdir('previews', { recursive: true });
process.env.MUSIC = '1';
for (const { name, paper, rows } of records) {
  const browser = await launch({ disable: paper });
  process.env.DATE = paper ? '2026-12-17T19:00:00' : '2027-07-09T17:03:10';
  try {
    const page = await browser.newPage();
    const tiles = [];
    for (const row of rows) {
      const shots = [];
      for (const record of row) shots.push(await photograph(browser, paper, record));
      tiles.push(shots);
    }
    const image = await page.evaluate(print, tiles);
    await writeFile('previews/' + name + '.jpg', Buffer.from(image.split(',')[1], 'base64'));
  } finally {
    await browser.close();
  }
}
