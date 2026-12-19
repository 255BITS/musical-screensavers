// Draw a motion study with the real screensaver. The marks show the
// largest departure from rest at each pixel across a strike and release.
// They are diagnostic colours and never appear over a playing scene.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { silence } from '../src/audio.js';
import { attack, dates } from './scene-score.mjs';
import { contactPoints } from '../src/radio/soundboard.js';

const names = (process.env.SCENES || 'koi,iris,octopus,keys,medusa,hearth').split(',');
const software = process.argv.includes('--canvas');
const pose = Number(process.env.POSE || 3.125);
const columns = ['Bass', 'Midrange', 'Treble'];
const colours = [
  [255, 153, 76],
  [79, 245, 208],
  [140, 163, 255],
];
const score = ['bass', 'mid', 'high'].map((lane) =>
  Array.from({ length: 30 }, (_, i) => ({ ...silence, packet: attack(lane, i - 2) }))
);
const width = 768,
  height = 432;
delete process.env.MUSIC;
delete process.env.FILM;
process.env.SEED ||= '439';
function sample({ name, pose, score, silence, software, colours }) {
  window.testMute = ['pigment'];
  const view = window.preview,
    screen = document.querySelector('canvas');
  if (Boolean(screen.getContext('webgl2')) === software) throw Error('Unexpected renderer');
  const { width, height } = screen;
  const page = document.createElement('canvas');
  page.width = width;
  page.height = height;
  const c = page.getContext('2d', { willReadFrequently: true });
  let time = pose;
  const draw = (music) => {
    const info = view.draw(pose, music, time);
    if (info.scene !== name) throw Error(info.scene);
    time += 1 / 30;
    c.drawImage(screen, 0, 0);
    return c.getImageData(0, 0, width, height);
  };
  draw(silence);
  draw(silence);
  const rest = draw(silence).data;
  return score.map((part, lane) => {
    const ink = new Uint16Array(width * height);
    let final;
    for (const frame of part) {
      final = draw(frame);
      const p = final.data;
      for (let k = 0, i = 0; k < p.length; k += 4, i++) {
        const d =
          Math.abs(p[k] - rest[k]) + Math.abs(p[k + 1] - rest[k + 1]) + Math.abs(p[k + 2] - rest[k + 2]);
        if (d > ink[i]) ink[i] = d;
      }
    }
    const out = final.data;
    let area = 0,
      error = 0;
    for (let i = 0; i < ink.length; i++) {
      const k = 4 * i;
      if (ink[i] > 24) area++;
      const base = 0.2 * (0.2126 * rest[k] + 0.7152 * rest[k + 1] + 0.0722 * rest[k + 2]);
      const intensity = Math.pow(Math.min(1, ink[i] / 330), 0.79);
      for (let j = 0; j < 3; j++) {
        error += Math.abs(out[k + j] - rest[k + j]);
        out[k + j] =
          [3, 6, 15][j] + base + 0.1 * rest[k + j] + intensity * colours[lane][j] + 120 * intensity ** 3;
      }
    }
    c.putImageData(final, 0, 0);
    return { area, rest: error / (3 * ink.length), frame: page.toDataURL() };
  });
}

async function plate({ rows, colours, columns }) {
  const w = 576,
    h = 324,
    gap = 6,
    header = 68;
  const sheet = document.createElement('canvas');
  sheet.width = w * 3 + gap * 2;
  sheet.height = header + (h + gap) * rows.length - gap;
  const c = sheet.getContext('2d');
  c.fillStyle = '#0a0d18';
  c.fillRect(0, 0, sheet.width, sheet.height);
  c.font = 'bold 29px sans-serif';
  c.textAlign = 'center';
  c.imageSmoothingQuality = 'high';
  for (const [j, label] of columns.entries()) {
    const x = j * (w + gap);
    c.fillStyle = 'rgb(' + colours[j].join(',') + ')';
    c.fillText(label, x + w / 2, 44);
    for (const [i, row] of rows.entries()) {
      const frame = new Image();
      frame.src = row[j].frame;
      await frame.decode();
      c.drawImage(frame, x, header + i * (h + gap), w, h);
    }
  }
  return sheet.toDataURL('image/jpeg', 0.95);
}

const browser = await launch({ disable: software });
try {
  const rows = [];
  for (const name of names) {
    assert.ok(Object.hasOwn(contactPoints, name), 'Unknown scene ' + name);
    process.env.DATE = dates[name] ?? '2027-07-09';
    process.env.SCENE = name;
    const { page, errors } = await open(browser, width, height);
    try {
      const row = await page.evaluate(sample, { name, pose, score, silence, software, colours });
      assert.deepEqual(errors, []);
      for (const [j, part] of row.entries())
        assert.ok(part.area > 0 && part.rest < 0.01, name + ' ' + columns[j]);
      console.log(name, 'pixels over eight levels', ...row.map((p) => p.area));
      rows.push(row);
    } finally {
      await page.close();
    }
  }
  const page = await browser.newPage();
  const output = await page.evaluate(plate, { rows, colours, columns });
  const path = 'build/voices' + (software ? '-canvas' : '') + '.jpg';
  await writeFile(path, Buffer.from(output.split(',')[1], 'base64'));
  console.log(path);
} finally {
  await browser.close();
}
