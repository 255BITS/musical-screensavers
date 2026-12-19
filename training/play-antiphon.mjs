// How much of a change in latent style survives playback? Hold the
// detector, string table, loudness and preceding notes fixed. Vary only
// Antiphon's learned row. Measure what would move eight arms at four
// distances along each arm, after both the texture and seat assignment.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { silence } from '../src/audio.js';
import { ParticleGAN } from '../src/transport/network.js';
import { performer } from '../src/radio/attack.js';
import { Antiphon, restTiming } from '../src/radio/antiphon.js';
import { Overtones, tuning } from '../src/radio/overtones.js';
import { Strokes } from '../src/radio/stroke.js';
import { attack, performanceFrames } from '../tools/scene-score.mjs';
import { playlist } from '../tools/cut.mjs';

function read(name, folder = 'models') {
  return new ParticleGAN(readFileSync(folder + '/' + name + '.pgn'));
}
const folder = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || 'models';
const nets = Object.fromEntries(
  Object.keys(tuning).map((name) => [name, read(name, name === 'antiphon' ? folder : 'models')])
);
const { condition_scale: scale } = JSON.parse(readFileSync(folder + '/antiphon.json'));
const choose = performer(nets.antiphon, scale);
const count = nets.antiphon.count;
const keys = ['bass', 'mid', 'high'];

function strike(lane) {
  const sound = new Overtones(nets, 439);
  const original = sound.ensemble.place.bind(sound.ensemble);
  let captured;
  sound.ensemble.place = (t, i, cue, row) => {
    if (i === lane) captured = cue.slice();
    return original(t, i, cue, row);
  };
  sound.step(0, silence);
  sound.step(1 / 30, attack(keys[lane], 0));
  return { cue: captured, note: sound.notes[lane][0] };
}
const strikes = keys.map((_, i) => strike(i));
const setups = ['alone', 'run', 'answer'];
const stroke = new Strokes();
const frames = 25,
  joints = 4,
  seats = 8;

function score(lane, setup) {
  const { note, cue } = strikes[lane];
  const tracks = new Set(),
    coarse = new Set();
  const avg = new Float64Array(frames * joints * seats);
  let square = 0;
  for (let row = 0; row < count; row++) {
    const player = new Antiphon(choose);
    if (setup === 'run') {
      // A separate, fixed history for all styles. Leave the first two
      // placements in place and change only the next generator call.
      player.place(0.2, lane, cue, 29);
      player.place(0.4, lane, cue, 29);
    }
    if (setup === 'answer') {
      const prior = (lane + 2) % 3;
      player.place(0.51, prior, strikes[prior].cue, 29);
    }
    player.play = (x) => choose(x, row);
    const solo = { ...note, ...player.place(0.6, lane, cue, row) };
    const parts = [[], [], []];
    parts[lane].push(solo);
    const values = new Uint8Array(avg.length);
    let p = 0;
    for (let i = 0; i < frames; i++) {
      solo.age = i / 30;
      stroke.update(parts, solo.age);
      for (let j = 0; j < joints; j++)
        for (let k = 0; k < seats; k++) {
          const value = Math.round(255 * stroke.part(lane, j / (joints - 1), k / seats));
          square += value * value;
          avg[p] += value / count;
          values[p++] = value;
        }
    }
    tracks.add(Buffer.from(values).toString('base64'));
    coarse.add(Buffer.from(values.map((v) => Math.round(v / 17))).toString('base64'));
  }
  const meanEnergy = avg.reduce((sum, x) => sum + x * x, 0);
  return {
    register: keys[lane],
    setup,
    styles: count,
    distinct: tracks.size,
    distinct16: coarse.size,
    varianceShare: 1 - meanEnergy / (square / count),
  };
}

for (const setup of setups)
  for (let i = 0; i < keys.length; i++) {
    const result = score(i, setup);
    console.log(JSON.stringify(result));
    assert.ok(result.distinct === count && result.varianceShare > 0);
  }

// Does a direction change survive the placement rules, propagation delays,
// quantization and seat assignment? Measure the direction of each note
// separately, before superposition. Compare one style with itself. Reset
// only the last note’s timing inputs. Both hear the same preceding pitches.
function where(i, placement) {
  const parts = [[], [], []];
  const note = { ...strikes[i].note, ...placement };
  parts[i].push(note);
  let x = 0,
    y = 0;
  for (let frame = 0; frame < frames; frame++) {
    note.age = frame / 30;
    stroke.update(parts, note.age);
    for (let k = 0; k < seats; k++) {
      const angle = (2 * Math.PI * k) / seats;
      for (let j = 0; j < joints; j++) {
        const amount = stroke.part(i, j / (joints - 1), k / seats);
        x += amount * Math.cos(angle);
        y += amount * Math.sin(angle);
      }
    }
  }
  assert.ok(Math.hypot(x, y) > 0.1);
  return Math.atan2(y, x);
}
function arcs(lane, setup) {
  let played = 0,
    reset = 0,
    closer = 0;
  const prev = setup === 'run' ? lane : (lane + 2) % 3;
  for (let row = 0; row < count; row++) {
    const live = new Antiphon(choose);
    const rest = new Antiphon(choose);
    const put = (p, t, i) => p.place(t, i, strikes[i].cue, row);
    const lead = (p) => {
      if (setup === 'run') put(p, 0.2, prev);
      return put(p, setup === 'run' ? 0.4 : 0.51, prev);
    };
    const origin = where(prev, lead(live));
    lead(rest);
    rest.play = (cue, style) => choose(restTiming(cue), style);
    const distance = (p) => {
      const d = where(lane, put(p, 0.6, lane)) - origin;
      return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    };
    const a = distance(live),
      b = distance(rest);
    played += a;
    reset += b;
    if (a < b) closer++;
  }
  const degrees = 180 / Math.PI / count;
  return {
    register: keys[lane],
    setup,
    playedDegrees: played * degrees,
    resetDegrees: reset * degrees,
    closer,
    styles: count,
  };
}

for (const setup of ['run', 'answer'])
  for (let i = 0; i < keys.length; i++) {
    const result = arcs(i, setup);
    console.log(JSON.stringify(result));
    assert.ok(result.playedDegrees < result.resetDegrees && result.closer > count / 2);
  }

// Replay whole recordings through the deployed meter path. A control
// inherits the actual players' positions, styles and pitches up to the
// moment of each attack. No drift can accumulate between A and B.
// Keep each note at the force it had when the detector first fired.
function playSong(song, seed) {
  const data = JSON.parse(readFileSync('build/' + song + '.json'));
  const performance = performanceFrames(Math.floor((data.length * 512 * 30) / 24000), data);
  const band = new Overtones(nets, seed);
  const live = band.ensemble;
  let heard;
  live.play = (x, row) => {
    heard = x;
    return choose(x, row);
  };
  const control = new Antiphon((x, row) => choose(restTiming(x), row));
  const noteOn = live.place.bind(live);
  const pending = [];
  live.place = (t, lane, cue, row) => {
    const placement = noteOn(t, lane, cue, row);
    control.reset();
    control.last = live.before.slice();
    const rest = control.place(t, lane, cue, row);
    const run = heard[6] > -0.2 && heard[9] > 0.1;
    const answer = heard[6] < -0.4 && Math.max(heard[7], heard[8]) > 0.2;
    const prior = run ? lane : (lane + (heard[7] > heard[8] ? 1 : 2)) % 3;
    pending.push({ lane, rest, prior, run, answer });
    return placement;
  };
  const row = () => ({ n: 0, played: 0, reset: 0, closer: 0 });
  const results = { run: row(), answer: row() };
  const centres = [null, null, null];
  let notes = 0;
  const degrees = (d) => (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180) / Math.PI;
  for (const [frame, music] of performance.entries()) {
    band.step(frame / 30, music);
    if (!pending.length) continue;
    const before = centres.slice();
    for (const { lane, prior, run, answer, rest } of pending) {
      notes++;
      const note = band.notes[lane].at(-1);
      assert.equal(note.age, 0);
      const angle = where(lane, note);
      centres[lane] = angle;
      if (!run && !answer) continue;
      assert.ok(Number.isFinite(before[prior]));
      const a = degrees(angle - before[prior]);
      const b = degrees(where(lane, { ...note, ...rest }) - before[prior]);
      const record = run ? results.run : results.answer;
      record.n++;
      record.played += a;
      record.reset += b;
      record.closer += Number(a < b);
    }
    pending.length = 0;
  }
  return { song, seed, notes, ...results };
}

if (process.argv.includes('--songs')) {
  const trials = playlist.map(([song]) => playSong(song, 1709));
  const report = (rows) => {
    const mean = (key) => {
      const sum = (field) => rows.reduce((a, b) => a + b[key][field], 0);
      const n = sum('n');
      assert.ok(n > 0);
      return { n, closer: sum('closer'), playedDegrees: sum('played') / n, resetDegrees: sum('reset') / n };
    };
    console.log(
      JSON.stringify({
        song: rows.length === 1 ? rows[0].song : 'all',
        seed: rows[0].seed,
        notes: rows.reduce((n, row) => n + row.notes, 0),
        run: mean('run'),
        answer: mean('answer'),
      })
    );
  };
  for (const track of trials) report([track]);
  report(trials);
}
