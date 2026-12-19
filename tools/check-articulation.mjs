// Does each register move the picture without driving its exposure?
// Hold the scene clock to isolate the gesture. --beats lets both clocks
// run and checks whether the same accent accumulates on repeated notes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch, open } from './browser.mjs';
import { contactPoints } from '../src/radio/soundboard.js';
import { silence } from '../src/audio.js';
import { dates, attack, performanceFrames, repeated, reversal } from './scene-score.mjs';

const option = (key) => process.argv.includes('--' + key);
const all = Object.keys(contactPoints);
const canvas = option('canvas');
const scenes = option('all')
  ? all
  : (process.env.SCENES || 'medusa,octopus,koi,julia,keys,eclipse,railway,hearth').split(',');
const moving = option('beats') || option('tutti');
const guide = process.env.GUIDE && JSON.parse(readFileSync(process.env.GUIDE));
const score = moving
  ? performanceFrames(147, guide, Number(process.env.START || 0), option('tutti'))
  : ['bass', 'mid', 'high', 'chord'].flatMap((lane) =>
      Array.from({ length: 30 }, (_, j) => ({ lane, i: j - 2, packet: attack(lane, j - 2) }))
    );
const pose = Number(process.env.POSE || (moving ? 2.51 : 3.125));
delete process.env.MUSIC;
delete process.env.FILM;
process.env.SEED ||= '439';

const period = option('tutti') ? 12 : moving && !guide ? 15 : 0;

function listen({ name, canvas, silence, pose, score, moving, period, mute }) {
  window.testMute = mute;
  const v = window.preview,
    screen = document.querySelector('canvas');
  if (!!screen.getContext('webgl2') === canvas) throw Error('Renderer mismatch');
  const small = document.createElement('canvas');
  const w = (small.width = 192),
    h = (small.height = 108);
  const ctx = small.getContext('2d', { willReadFrequently: true });
  const local = [];
  const y = [];
  let tick = 0;
  function image(music) {
    const at = pose + tick++ / 30;
    const event = v.draw(moving ? at : pose, music, at);
    if (event.scene !== name) throw Error(name + ' became ' + event.scene);
    ctx.drawImage(screen, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  }
  function difference(a, b) {
    let net = 0,
      activity = 0,
      bright = 0,
      dark = 0;
    const tiles = new Float32Array(16 * 9);
    for (let i = 0; i < a.length; i += 4) {
      const r = a[i] - b[i],
        g = a[i + 1] - b[i + 1],
        blue = a[i + 2] - b[i + 2];
      // Code values of the delivered sRGB frame, not a light meter.
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * blue;
      net += y;
      activity += (Math.abs(r) + Math.abs(g) + Math.abs(blue)) / 3;
      if (y > 10) bright++;
      if (y < -10) dark++;
      const p = i >> 2;
      tiles[Math.floor((p % w) / 12) + 16 * Math.floor(p / (12 * w))] += y / 144;
    }
    // Direction matters. A moving edge darkens one side while it
    // lightens the other. A broad exposure change does not.
    if (period) local.push(Array.from(tiles));
    let imbalance = 0;
    for (const v of tiles) if (Math.abs(v) > 6) imbalance += Math.sign(v);
    const n = w * h;
    return {
      net: Math.abs(net) / n,
      activity: activity / n,
      bright: bright / n,
      dark: dark / n,
      wide: Math.abs(imbalance) / tiles.length,
    };
  }
  const rows = [];
  const overlap = [];
  if (moving) {
    const prior = [];
    for (const [i, music] of score.entries()) {
      const frame = image(music);
      if (i >= 21) {
        let sum = 0;
        for (let k = 0; k < frame.length; k += 4)
          sum += 0.2126 * frame[k] + 0.7152 * frame[k + 1] + 0.0722 * frame[k + 2];
        y.push(sum / (w * h));
        rows.push({ lane: '100ms', i, ...difference(frame, prior[0]) });
      }
      prior.push(frame);
      if (prior.length > 3) prior.shift();
    }
  } else {
    image(silence);
    image(silence);
    const base = image(silence);
    const peaks = {};
    for (const { lane, i, packet } of score) {
      const frame = image({ ...silence, packet });
      const sample = { lane, i, ...difference(frame, base) };
      rows.push(sample);
      if (lane !== 'chord' && (!peaks[lane] || sample.activity > peaks[lane].sample.activity))
        peaks[lane] = { frame, sample };
    }
    // A single ripple with three different gains can score well on
    // strength alone. Compare signed RGB differences from the same
    // resting pose at the most active instant of each isolated stroke.
    for (const [left, right] of [
      ['bass', 'mid'],
      ['mid', 'high'],
      ['high', 'bass'],
    ]) {
      const a = peaks[left].frame,
        b = peaks[right].frame;
      let dot = 0,
        aa = 0,
        bb = 0;
      for (let i = 0; i < base.length; i++) {
        if (i % 4 === 3) continue;
        const u = a[i] - base[i],
          v = b[i] - base[i];
        dot += u * v;
        aa += u * u;
        bb += v * v;
      }
      overlap.push({ left, right, cosine: aa && bb ? dot / Math.sqrt(aa * bb) : 1 });
    }
  }
  return { rows, overlap, local, y };
}

function summarize(name, rows) {
  return [...new Set(rows.map((r) => r.lane))].map((lane) => {
    const group = rows.filter((r) => r.lane === lane);
    const peak = (key) => Math.max(...group.map((r) => r[key]));
    const early = group.filter((r) => r.i >= 0 && r.i <= 7);
    // How much of a stroke is already on screen on the attack frame?
    // Measure departure from the resting picture. This measures a snap
    // in the response envelope, not an optical flow or a frame rate.
    const activity = peak('activity');
    const shares = moving ? [] : group.map((r) => (activity ? r.activity / activity : 0));
    const changes = shares.slice(1).map((v, i) => Math.abs(v - shares[i]));
    return {
      name,
      lane,
      net: peak('net'),
      bright: peak('bright'),
      dark: peak('dark'),
      wide: peak('wide'),
      activity,
      ...(!moving && {
        initial: shares[group.findIndex((r) => r.i === 0)],
        step: Math.max(...changes),
        crest: group[shares.indexOf(1)]?.i,
      }),
      first: early.find((r) => r.activity > 0.01)?.i,
      rest: moving ? 0 : Math.max(group[0].activity, group.at(-1).activity),
    };
  });
}
function report(rows, label) {
  const keys = ['net', 'bright', 'dark', 'wide', 'activity'];
  const format = (fn) =>
    keys.map((key) => fn(rows.map((r) => r[key]).sort((a, b) => a - b)).toFixed(4)).join(' ');
  const median = (v) => (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
  console.log(label, rows.length, 'peaks', keys.join(' '));
  console.log('median', format(median));
  console.log(
    'max',
    format((v) => v.at(-1))
  );
}
const browser = await launch({ disable: canvas });
const results = [],
  pulses = [],
  pairs = [];
try {
  for (const name of scenes) {
    assert.ok(all.includes(name), 'Unknown scene ' + name);
    process.env.SCENE = name;
    process.env.DATE = dates[name] || '2027-07-09';
    const { page, errors } = await open(browser, 768, 432, process.env.VIEWER);
    try {
      const { rows, overlap, local, y } = await page.evaluate(listen, {
        name,
        canvas,
        silence,
        pose,
        score,
        moving,
        period,
        mute: option('mute') ? ['overtones'] : option('motion') ? ['pigment'] : [],
      });
      assert.deepEqual(errors, []);
      if (moving) {
        const peak = reversal(y, 6);
        console.log('reversal', name, peak);
        if (period && !option('report')) assert.ok(peak < 6, name + ' repeated score pulse ' + peak);
        if (option('trace')) console.log('luma', name, JSON.stringify(y));
      }
      if (period) {
        const pulsesHere = { name, ...repeated(local, period) };
        console.log('repeat', JSON.stringify(pulsesHere));
        pulses.push(pulsesHere);
      }
      if (overlap.length) {
        console.log('overlap', JSON.stringify({ name, overlap }));
        for (const pair of overlap) pairs.push({ name, ...pair });
      }
      if (option('trace')) console.log('samples', name, JSON.stringify(rows));
      for (const summary of summarize(name, rows)) {
        results.push(summary);
        console.log('peak', JSON.stringify(summary));
      }
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
for (const lane of new Set(results.map((r) => r.lane)))
  report(
    results.filter((r) => r.lane === lane),
    lane
  );
if (pairs.length)
  console.log('register pairs', pairs.length, 'max cosine', Math.max(...pairs.map((x) => x.cosine)));
// These are regression tolerances for this fixed set of pictures and
// scores. They are not calibrated thresholds for a physical display.
if (!option('report')) {
  // Local moving edges can pass the same patch on successive beats.
  // Fail when a quarter of the view or more keeps pulsing in place.
  for (const row of pulses) assert.ok(row.over6 < row.patches / 4, JSON.stringify(row));
  if (option('motion'))
    for (const pair of pairs)
      assert.ok(pair.cosine < 0.94, 'Registers repeat the same motion ' + JSON.stringify(pair));
  for (const row of results) {
    const reason = JSON.stringify(row);
    if (moving) {
      assert.ok(row.net < 8 && row.wide < 0.6, reason);
    } else {
      assert.ok(row.first !== undefined && row.rest < 0.01, reason);
      // Keep both halves of the timing contract. The first movement
      // comes by 100 ms. Don't land most of it on the attack frame
      // or jump from rest to full displacement on a subsequent frame.
      if (option('motion')) {
        assert.ok(row.first <= 3 && row.crest > 0, reason);
        assert.ok(row.initial < 0.4 && row.step < 0.93, reason);
      }
      assert.ok(row.net < 4 && row.wide < 0.36 && row.bright < 0.36, reason);
    }
  }
}
