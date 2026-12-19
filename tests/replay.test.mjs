import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playlist, overtones, overtoneClips } from '../tools/cut.mjs';
import { gestures } from '../src/transport/materials.js';
import { names } from '../src/radio/catalog.js';
import { instruments } from '../src/transitions/direction.js';

test('the new performance uses each exit surface and carries one recording over all eleven crossings', () => {
  assert.deepEqual(playlist[0], ['overtones', 'Overtones', overtones]);
  assert.equal(overtones.length, 6);
  assert.equal(overtoneClips.length, 12);
  assert.equal(new Set(overtoneClips.map((c) => c.name)).size, 12);
  const transitions = new Set(),
    media = new Set();
  for (const [i, clip] of overtoneClips.entries()) {
    assert.ok(names.includes(clip.name), clip.name);
    if (i % 2 === 1) media.add(gestures[clip.name][2]);
    else assert.equal(overtones[i / 2][0], i * 5);
    if (!i) continue;
    assert.ok(instruments.includes(clip.transition));
    assert.ok(Math.abs(clip.in + clip.fade / 2 - (1 + i * 5)) < 1e-6);
    assert.ok(clip.in > overtoneClips[i - 1].in + overtoneClips[i - 1].fade);
    transitions.add(clip.transition);
  }
  assert.equal(transitions.size, 11);
  assert.equal(media.size, 6);
});

test('recover only verified meter readings and preserve the previous export', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'midwinter-score-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const path = (name) => join(cwd, name);
  mkdirSync(path('build'));
  // One silent hop of 48 kHz stereo per song.
  const wav = Buffer.alloc(44 + 4096);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(48000, 24);
  wav.writeUInt32LE(192000, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(4096, 40);
  const songs = playlist.map(([id]) => {
    writeFileSync(path('build/' + id + '.wav'), wav);
    return { id, score: [Array(18).fill(0)] };
  });
  function recover() {
    const input = "throw Error('Do not execute');\nglobalThis.exampleTracks=" + JSON.stringify(songs) + ';\n';
    writeFileSync(path('demo.html'), input);
    const script = fileURLToPath(new URL('../tools/check-scores.mjs', import.meta.url));
    return spawnSync(process.execPath, [script, '--player', 'demo.html', '--out', 'recorded'], {
      cwd,
      encoding: 'utf8',
    });
  }
  const last = songs.at(-1);
  last.score[0][17] = 1;
  assert.match(recover().stderr, /Expected agreement/);
  assert.ok(!existsSync(path('recorded')));
  last.score[0][17] = 0;
  const newest = songs.shift();
  assert.equal(newest.id, 'overtones');
  // The previous six-track player is still a supported source for
  // the original 1.12 recordings. An arbitrary subset must fail.
  const original = songs.shift();
  assert.notEqual(recover().status, 0);
  songs.unshift(original);
  const previous = recover();
  assert.equal(previous.status, 0, previous.stderr);
  assert.ok(!existsSync(path('recorded/overtones.json')));
  rmSync(path('recorded'), { recursive: true });
  songs.unshift(newest);
  const ok = recover();
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(recover().stderr, /EEXIST/);
  for (const { id } of songs)
    assert.equal(
      readFileSync(path('recorded/' + id + '.json'), 'utf8'),
      '[[' + Array(18).fill('0.0').join(',') + ']]'
    );
});
