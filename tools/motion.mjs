// Compare the viewer at fixed timestamps using the same music, viewport and seeds.
// Profiles come from the image on screen, including tone mapping and the glow pass.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, open } from './browser.mjs';
import { names } from '../src/radio/catalog.js';
import { menu } from '../src/program.js';
import { silence, follow } from '../src/audio.js';

const dates = {
  musicbox: '2026-12-25',
  midnight: '2027-01-01',
  woodchuck: '2027-02-02',
  courtship: '2027-02-14',
  equinox: '2027-03-15',
};
const scenes = [...names, ...menu.map(([n]) => n), ...Object.keys(dates)];
const source = process.argv[2] || 'build/qa/index.html';
const dest = process.argv[3] || 'build/motion.json';
const browser = await launch({ disable: !!process.env.CANVAS });
const dataset = {};
const score = JSON.parse(readFileSync('build/' + (process.env.SCORE || 'electric-reef') + '.json'));
const select = process.env.PIECES?.split(',') || scenes;
const n = Number(process.env.TICKS || 120);
const period = Number(process.env.OFFSET ?? 23);
const rate = 30;
const lead = Number(process.env.LEAD ?? 60);
const maps = process.env.MAPS === '1';
const profiles = maps || process.env.PROFILES === '1';
const length = lead + (profiles ? n : 3 * n);
const tape = [];
const cur = new Float64Array(18);
for (let i = 0; i <= length; i++) {
  if (i < lead || (!profiles && i < lead + n)) {
    tape.push(silence);
    continue;
  }
  const t = (i - lead) / rate;
  const row = score[Math.floor(((period + t - (profiles ? 0 : n / rate)) * 24000) / 512) % score.length];
  for (let j = 0; j < 18; j++) {
    const target = j >= 6 ? Math.round(row[j] * 255) / 255 : row[j];
    cur[j] = follow(cur[j], target, 1 / rate, j >= 6, j === 3);
  }
  const [bass, mid, high, beat, level, edge, ...detail] = cur;
  tape.push({ bass, mid, high, beat, level, edge, detail });
}
delete process.env.FILM;
delete process.env.MUSIC;
try {
  for (const scene of select) {
    assert.ok(scenes.includes(scene));
    process.env.SCENE = scene;
    process.env.DATE = dates[scene] || (names.includes(scene) ? '2027-07-10' : '2026-12-17');
    process.env.SEED = process.env.SEED || '6711';
    const { page, errors } = await open(browser, 320, 180, source);
    try {
      const result = await page.evaluate(
        ({ tape, lead, profiles, maps }) => {
          const p = window.preview;
          window.testMusic = (t) => tape[Math.min(tape.length - 1, Math.max(0, Math.round(t * 30)))];
          const surface = document.querySelector('canvas');
          const gl = surface.getContext('webgl2');
          const { width: w, height: h } = surface;
          const count = w * h;
          const bytes = new Uint8Array(count * 4);
          const frames = [];
          const data = [];
          const channels = (count * 3) / 16;
          let previous, prevStep, prevEye, prevMove;
          const round = (v) => Math.round(v * 1e4) / 1e4;
          for (
            let i = lead;
            i < tape.length;
            i += profiles ? Math.max(1, Math.floor((tape.length - lead) / 5)) : 1
          ) {
            const info = p.draw(i / 30) ?? {};
            if (gl) gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            else bytes.set(surface.getContext('2d').getImageData(0, 0, w, h).data);
            const pixels = new Float32Array(channels);
            for (let j = 0; j < count; j++) {
              const x = j % w >> 2,
                y = (j / w) >> 2;
              const q = 3 * ((y * w) / 4 + x);
              for (let k = 0; k < 3; k++) pixels[q + k] += bytes[j * 4 + k] / 16;
            }
            if (maps) {
              // Orient both sets with y upwards. The offline clock trainer
              // can then replay the same camera in the signed reveal field.
              const bytes = new Uint8ClampedArray(pixels.length);
              for (let j = 0; j < 45; j++)
                bytes.set(pixels.subarray(j * 240, (j + 1) * 240), (gl ? j : 44 - j) * 240);
              data.push(btoa(String.fromCharCode(...bytes)));
              continue;
            }
            let weight = 0,
              cx = 0,
              cy = 0,
              r = 0,
              heat = 0,
              bright = 0,
              edge = 0,
              sat = 0;
            for (let j = 0; j < channels; j += 3) {
              const a = pixels[j],
                b = pixels[j + 1],
                c = pixels[j + 2];
              const lum = a * 0.25 + b * 0.59 + c * 0.16;
              const x = ((((j / 3) % (w / 4)) + 0.5) * 8) / w - 1;
              const y = ((Math.floor(j / 3 / (w / 4)) + 0.5) * 8) / h - 1;
              const mass = lum * lum;
              weight += mass;
              cx += x * mass;
              cy += (gl ? y : -y) * mass;
              r += (x * x + y * y) * mass;
              heat += a - c;
              sat += Math.max(a, b, c) - Math.min(a, b, c);
              bright += lum;
              if (j >= (3 * w) / 4) edge += Math.abs(b - pixels[j - (3 * w) / 4 + 1]);
            }
            weight = Math.max(weight, 1);
            const m = channels / 3;
            if (profiles || i % 15 === 0)
              data.push(
                [
                  cx / weight,
                  cy / weight,
                  Math.sqrt(r / weight),
                  bright / m,
                  heat / m,
                  edge / m,
                  sat / m,
                ].map(round)
              );
            const step = new Float32Array(channels);
            let mean = 0,
              impulse = 0,
              hard = 0;
            if (previous) {
              for (let j = 0; j < channels; j++) {
                const d = (step[j] = pixels[j] - previous[j]);
                mean += Math.abs(d);
                if (prevStep) impulse += Math.abs(d - prevStep[j]);
                if (Math.abs(d) > 45) hard++;
              }
            }
            const eye = info.eye || [0, 0, 0];
            const move = eye.map((v, j) => v - (prevEye || eye)[j]);
            const jerk = Math.hypot(...move.map((v, j) => v - (prevMove || move)[j]));
            if (previous)
              frames.push(
                [
                  i,
                  mean / channels,
                  impulse / channels,
                  hard / channels,
                  bright / m,
                  Math.hypot(...move),
                  jerk,
                  tape[i].beat,
                  tape[i].edge,
                ].map(round)
              );
            prevStep = previous ? step : null;
            previous = pixels;
            prevMove = move;
            prevEye = eye;
            if (!info.scene) throw Error('No scene');
          }
          return { scene: p.draw((tape.length - 1) / 30)?.scene, frames, data, webgl: !!gl };
        },
        { tape, lead, profiles, maps }
      );
      assert.deepEqual(errors, []);
      if (!process.env.CANVAS) assert.equal(result.scene, scene);
      assert.equal(result.webgl, !process.env.CANVAS);
      const f = result.frames;
      const max = (key) => Math.max(...f.map((x) => x[key])).toFixed(3);
      if (maps) console.log(scene, result.data.length, 'frames');
      else console.log(scene, 'max motion / acceleration / hard / eye', max(1), max(2), max(3), max(6));
      dataset[scene] = result;
      if (!maps) writeFileSync(dest, JSON.stringify(dataset));
    } finally {
      await page.close();
    }
  }
  if (maps) writeFileSync(dest, JSON.stringify(dataset));
} finally {
  await browser.close();
}
