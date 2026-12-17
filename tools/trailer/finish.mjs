// Burn in the animated vector overlay and mix the finished stereo track.
// The private scene render is kept separate, so typography can be revised
// without asking the GPU for another three thousand frames.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, rename } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import { createCanvas } from '@napi-rs/canvas';
import { checkFonts, titles } from './titles.mjs';

const fps = 60,
  count = 3168,
  width = 1920,
  height = 1080;
const raw = 'build/trailer.264',
  assembled = 'build/trailer.mp4';
const numberFrames = (path) =>
  Number(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-count_packets',
        '-show_entries',
        'stream=nb_read_packets',
        '-of',
        'csv=p=0',
        path,
      ],
      { encoding: 'utf8' }
    ).trim()
  );
assert.equal(numberFrames(raw), count, 'Missing frames in scene render');
checkFonts();
const canvas = createCanvas(width, height);
const g = canvas.getContext('2d');
const empty = Buffer.alloc(width * height * 4);
const args = [
  '-y',
  '-nostdin',
  '-loglevel',
  'error',
  '-filter_complex_threads',
  '3',
  '-threads',
  '3',
  '-r',
  String(fps),
  '-f',
  'h264',
  '-i',
  raw,
  '-f',
  'rawvideo',
  '-pix_fmt',
  'rgba',
  '-video_size',
  width + 'x' + height,
  '-framerate',
  String(fps),
  '-i',
  'pipe:0',
  '-i',
  'build/trailer.wav',
  '-filter_complex',
  '[0:v]setpts=N/(60*TB),scale=in_color_matrix=bt709,format=rgba[base];' +
    '[base][1:v]overlay=shortest=1:format=rgb:alpha=straight,scale=out_color_matrix=bt709,format=yuv420p[v]',
  '-map',
  '[v]',
  '-map',
  '2:a:0',
  '-c:v',
  'libx264',
  '-threads',
  '4',
  '-preset',
  'medium',
  '-profile:v',
  'high',
  '-level:v',
  '4.2',
  '-crf',
  '16',
  '-maxrate',
  '15M',
  '-bufsize',
  '27M',
  '-g',
  '120',
  '-x264-params',
  'aq-mode=3',
  '-color_primaries',
  'bt709',
  '-colorspace',
  'bt709',
  '-color_trc',
  'iec61966-2-1',
  '-c:a',
  'aac',
  '-b:a',
  '224k',
  '-ar',
  '48000',
  '-movflags',
  '+faststart',
  '-metadata',
  'title=Midwinter Express | Musical Screensavers',
  '-metadata',
  'artist=255BITS',
  '-metadata',
  'comment=Original music and real-time ParticleGAN scenes rendered for the trailer.',
  assembled,
];
const film = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
const finished = once(film, 'close');
film.stdin.on('error', (error) => {
  if (error.code !== 'EPIPE') console.error(error.message);
});
const started = performance.now();
for (let i = 0; i < count; i++) {
  const t = i / fps;
  let chunk = empty;
  if (t < 3.2 || (t >= 6.28 && t < 11.9) || (t >= 32 && t < 37.8) || t >= 45.8) {
    g.clearRect(0, 0, width, height);
    titles(g, t);
    chunk = Buffer.from(g.getImageData(0, 0, width, height).data.buffer);
  }
  if (!film.stdin.write(chunk)) await once(film.stdin, 'drain');
  if (i % 300 === 0)
    console.log('Title pass', i, 'of', count, Math.round((performance.now() - started) / 1000) + 's');
}
film.stdin.end();
const [exit] = await finished;
assert.equal(exit, 0);
assert.equal(numberFrames(assembled), count, 'Wrong number of frames in final trailer');
await mkdir('previews', { recursive: true });
await rename(assembled, 'previews/midwinter-express-trailer.mp4');
console.log('Trailer complete', count, 'frames,', count / fps, 'seconds');
