import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playlist } from '../tools/cut.mjs';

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
  const ok = recover();
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(recover().stderr, /EEXIST/);
  for (const { id } of songs)
    assert.equal(
      readFileSync(path('recorded/' + id + '.json'), 'utf8'),
      '[[' + Array(18).fill('0.0').join(',') + ']]'
    );
});
