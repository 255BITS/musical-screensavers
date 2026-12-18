import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { withPlayer } from './attach-player.mjs';

import { movements } from './cut.mjs';

const tracks = [];
for (const [id, title, chapters] of [
  ['lightwriting', movements[0][1], movements],
  ['afterimages', 'Afterimages'],
  ['electric-reef', 'Electric Reef'],
  ['crossings', 'Crossings'],
  ['night-drive', 'Night Drive'],
]) {
  const music = execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-i',
      'build/' + id + '.wav',
      '-map_metadata',
      '-1',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '160k',
      '-f',
      'mp3',
      'pipe:1',
    ],
    { maxBuffer: 4 * 1024 * 1024 }
  );
  const score = JSON.parse(await readFile('build/' + id + '.json', 'utf8'));
  tracks.push({
    id,
    title,
    chapters,
    artist: 'Midwinter Express',
    url: 'data:audio/mpeg;base64,' + music.toString('base64'),
    score,
    duration: (score.length * 512) / 24000,
  });
}
const adapter = await readFile('examples/playlist.js', 'utf8');
const player = await withPlayer('globalThis.exampleTracks=' + JSON.stringify(tracks) + ';\n' + adapter, {
  media: true,
});
await writeFile('build/now-playing.html', player);
console.log('build/now-playing.html', Buffer.byteLength(player), 'bytes');
