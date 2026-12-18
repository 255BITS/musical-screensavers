// Replay each flight with independent, paired and word-level momentum.
// Evaluate projected ink centroids before the secondary lighting effects
// and count out-of-frame bodies separately.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { random } from '../src/random.js';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { readScene } from '../src/transport/art.js';
import { meter } from '../src/transport/light.js';
import { palette, pigments } from '../src/transport/lightwriting.js';
import { movement, move, project } from '../src/transport/inertia.js';
import { neighbours, bind } from '../src/transport/links.js';
import { gestures } from '../src/transport/materials.js';
import { scoreLines, cloud } from '../src/transport/phrase.js';
import { setting, stageSize } from '../src/transport/setting.js';
import { shore } from '../src/transport/cue.js';

const valid = process.argv.includes('--valid');
const widths = process.argv.includes('--widths');
assert.ok(!(widths && valid), 'The width test uses the held-out music.');
const part = valid ? 'valid' : 'holdout';
const file = readFileSync('build/memory-' + part + '.bin');
const music = new Float32Array(file.buffer, file.byteOffset, file.byteLength / 4);
const rng = random(valid ? 2403 : widths ? 17999 : 12417);
// Single marks have no neighbours. Repeated narrow and broad shapes make
// difficult gaps. Capture every subsequent line of each long title too.
const titles = widths
  ? [
      'Wii',
      'Æther & Étoiles',
      'Cœur de mer — Éclipse',
      '111.1',
      'MMMMiiii',
      'g',
      'Wildflower (Live at the Observatory)',
      'É',
      'Ångström — V',
    ]
  : valid
    ? ['Orchid', 'Café Bleu', 'Skylark']
    : ['Moonrise', 'Halcyon', 'Violet Tide'];
const layouts = widths
  ? [stageSize(1920, 1080, false), stageSize(360, 800, true)]
  : [stageSize(1280, 720, false), stageSize(390, 844, true)];
function* passages(stage) {
  for (const [i, title] of titles.entries()) {
    for (const line of scoreLines(title, stage.length, stage.compact)) {
      yield { title, line, figure: i % 3 };
    }
  }
}
installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
for (const title of titles) prepareType(title, true, Infinity);
const light = createCanvas(128, 72).getContext('2d');
const cases = [];
const data = (name) => ({
  name,
  clump: 0,
  reversed: 0,
  pairs: 0,
  slip: 0,
  accel: [],
  distance: [],
  bodies: 0,
  outside: 0,
});
const solo = data('independent'),
  pairs = data('neighbours'),
  linked = data('word');
const group = [solo, pairs, linked];
const summary = () => group.flatMap((s) => [s.clump, s.reversed, s.outside, s.pairs]);
const average = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const pct = (x) => Math.round(100000 * x) / 1000;
const quantile = (a, q) => a.sort((a, b) => a - b)[Math.floor(a.length * q)];
// A comparison of unshaded primary ink at the resting mark positions.
// Keep the same crops, prior and proposed colours. Omit the shadow and
// the glow from both samples. This is a palette probe, not pixel contrast.
const tones = [[], []],
  chroma = [[], []];
function luminance(rgb, k = 0) {
  const light = (v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * light(rgb[k]) + 0.7152 * light(rgb[k + 1]) + 0.0722 * light(rgb[k + 2]);
}
function examine(spot, frame, sound) {
  const { dots } = spot.line;
  const { width, height } = spot.stage;
  const { rgb } = frame.light;
  const [raw] = palette(spot, frame, sound);
  const current = pigments(spot, frame, sound);
  const light = [raw, current.first].map((tone, i) => {
    chroma[i].push(Math.max(...tone) - Math.min(...tone));
    return luminance(tone);
  });
  for (let j = 0; j < dots.length; j += 4 * 31) {
    const x = (spot.cx - spot.width / 2 + spot.scale * dots[j]) / width;
    const y = (spot.cy + spot.scale * dots[j + 1]) / height;
    const k = Math.floor(x * 32) + 32 * Math.floor(y * 18);
    const backdrop = luminance(rgb, k * 3);
    for (const [i, a] of light.entries())
      tones[i].push((0.05 + Math.max(a, backdrop)) / (0.05 + Math.min(a, backdrop)));
  }
}
let outside = 0;
function check(stats, last, motion, spot, title) {
  const { pose: v, mass } = motion;
  const em = spot.height;
  for (let i = 0; i < mass.length; i++) {
    const j = 16 * i;
    const x = v[j + 8],
      y = v[j + 9],
      p = v[j + 2];
    if (!Number.isFinite(x + y + p)) throw Error('nonfinite body');
    const old = last[i];
    const item = { x, y, p };
    if (old) {
      item.dx = x - old.x;
      item.dy = y - old.y;
      stats.distance.push(Math.hypot(item.dx, item.dy) / em);
      if (old.dx != null) stats.accel.push(Math.hypot(item.dx - old.dx, item.dy - old.dy) / em);
    }
    last[i] = item;
    if (p < 0.49) continue;
    stats.bodies++;
    if (x < 0 || x > spot.stage.width || y < 0 || y > spot.stage.height) {
      stats.outside++;
      if (stats === linked && process.env.DETAIL && outside++ < 12)
        console.log('Outside', motion.name, title, p.toFixed(2), x.toFixed(1), y.toFixed(1));
    }
    if (i === 0 || v[j - 14] < 0.49 || (p >= 0.95 && v[j - 14] >= 0.95)) continue;
    const gap = v[j] - v[j - 16],
      dx = x - v[j - 8],
      dy = y - v[j - 7];
    if (gap < 0.12 * em) continue;
    stats.pairs++;
    if (dx < 0) stats.reversed++;
    if (Math.abs(dx) < 0.55 * gap && Math.abs(dy) < 0.42 * em) stats.clump++;
    stats.slip += Math.abs(dx - gap) / em;
  }
}
function centre(motion) {
  let total = 0,
    x = 0,
    y = 0;
  for (let i = 0; i < motion.mass.length; i++) {
    const w = 0.42 + motion.mass[i].mass;
    x += w * motion.pose[i * 16 + 8];
    y += w * motion.pose[i * 16 + 9];
    total += w;
  }
  return [x / total, y / total];
}
let worst = 0,
  performances = 0;
const names = Object.keys(gestures);
for (const name of names) {
  if (process.env.SCENES && !process.env.SCENES.split(',').includes(name)) continue;
  const image = await loadImage('build/lab/' + name + '.webp');
  light.drawImage(image, 0, 0, 128, 72);
  const frame = readScene({
    type: 'midwinter-scene',
    from: name,
    to: name,
    phase: 1,
    shore: shore(name),
    light: meter(light.getImageData(0, 0, 128, 72).data),
  });
  const start = summary();
  for (const stage of layouts) {
    for (const { title, line, figure } of passages(stage)) {
      cloud(line);
      for (const out of [false, true]) {
        const sound = { dt: 1 / 30 };
        const index = Math.floor(rng() * (music.length / 32 - 61));
        const take = { line, figure, start: 11 * rng(), enter: 0, exit: 0 };
        const script = Float32Array.from({ length: 72 }, () => 0.45 * (2 * rng() - 1));
        const spot = setting(frame, stage, take, script);
        spot.line = line;
        spot.stage = stage;
        sound.memory = music.subarray(index * 32, index * 32 + 16);
        examine(spot, frame, { ...sound, voice: sound.memory });
        const m = movement(spot, frame, sound, take, out, name);
        const before = [],
          between = [],
          after = [];
        for (let t = 0; t < 60; t++) {
          const at = 32 * (index + t);
          sound.memory = music.subarray(at, at + 16);
          take.enter = out ? 1 : t / 60;
          take.exit = out ? t / 60 : 0;
          move(spot, m, sound, frame, take);
          const raw = m.pose.slice();
          const a = centre(m);
          project(m, spot);
          check(solo, before, m, spot, title);
          m.pose.set(raw);
          neighbours(m, spot.height);
          const pair = centre(m);
          worst = Math.max(worst, Math.hypot(a[0] - pair[0], a[1] - pair[1]));
          raw.set(m.pose);
          project(m, spot);
          check(pairs, between, m, spot, title);
          m.pose.set(raw);
          bind(m, spot.height);
          const b = centre(m);
          project(m, spot);
          check(linked, after, m, spot, title);
          worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
        }
        performances++;
      }
    }
  }
  cases.push([name, ...summary().map((v, i) => v - start[i])]);
}
console.log(part, 'performances', performances, 'largest centroid difference in stage pixels', worst);
console.log(
  'scene',
  ...group.flatMap((st) => ['crowded', 'reversed', 'outside', 'pairs'].map((k) => st.name + '_' + k))
);
for (const row of cases) console.log(...row);
console.log(
  'mode pairs crowded_% reversed_% horizontal_error_em movement_p95_em acceleration_p95_em acceleration_p99_em outside_%'
);
for (const st of group)
  console.log(
    st.name,
    st.pairs,
    pct(st.clump / st.pairs),
    pct(st.reversed / st.pairs),
    (st.slip / st.pairs).toFixed(5),
    quantile(st.distance, 0.95).toFixed(5),
    quantile(st.accel, 0.95).toFixed(5),
    quantile(st.accel, 0.99).toFixed(5),
    pct(st.outside / st.bodies)
  );
console.log('ink samples under_3_% ratio_p05 ratio_median median_chroma');
for (const [i, a] of tones.entries()) {
  assert.ok(a.every(Number.isFinite));
  console.log(
    i ? 'gesso' : 'proposed',
    a.length,
    pct(a.filter((g) => g < 3).length / a.length),
    quantile(a, 0.05).toFixed(3),
    quantile(a, 0.5).toFixed(3),
    quantile(chroma[i], 0.5).toFixed(3)
  );
}
assert.ok(worst < 0.0002);
assert.equal(solo.pairs, pairs.pairs);
assert.equal(solo.pairs, linked.pairs);
assert.ok(linked.pairs > 0);
if (!process.env.SCENES) {
  assert.equal(performances, (widths ? 44 : 12) * names.length);
  assert.ok(pairs.clump < 0.9 * solo.clump);
  assert.ok(linked.clump < 0.6 * pairs.clump);
  assert.ok(linked.reversed < 0.52 * pairs.reversed);
  assert.equal(linked.outside, 0);
  assert.ok(tones[1].filter((r) => r < 3).length < 0.85 * tones[0].filter((r) => r < 3).length);
  assert.ok(quantile(chroma[1], 0.5) > 0.65 * quantile(chroma[0], 0.5));
}
assert.ok(average(linked.accel) < 1.08 * average(solo.accel));
