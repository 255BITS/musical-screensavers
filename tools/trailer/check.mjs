// Decode every frame. The winter trailer alternates 30 and 60 Hz scenes.
// Each music film draws a new frame every 1/30 second for the whole film.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';

const reef = process.argv[2] === '--reef';
const crossings = process.argv[2] === '--crossings';
const afterimages = process.argv[2] === '--afterimages';
const lightwriting = process.argv[2] === '--lightwriting';
const gravity = process.argv[2] === '--gravity';
const overtones = process.argv[2] === '--overtones';
const player = overtones || gravity || lightwriting || afterimages || process.argv[2] === '--player';
const gallery = player || crossings || reef || process.argv[2] === '--music';
const film = overtones
  ? 'overtones'
  : gravity
    ? 'gravity'
    : lightwriting
      ? 'lightwriting'
      : afterimages
        ? 'afterimages'
        : player
          ? 'now-playing'
          : crossings
            ? 'crossings'
            : reef
              ? 'electric-reef'
              : 'music-visuals';
const path = gallery
  ? process.argv[3] || 'previews/' + film + '.mp4'
  : process.argv[2] || 'previews/midwinter-express-trailer.mp4';
const fps = gallery ? 30 : 60;
const duration =
  overtones || gravity || lightwriting ? 61 : afterimages ? 53 : player ? 25 : gallery ? 64 : 52.8;
const frameCount = fps * duration;
const probe = JSON.parse(
  execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path], { encoding: 'utf8' })
);
const video = probe.streams.find((s) => s.codec_type === 'video');
const audio = probe.streams.find((s) => s.codec_type === 'audio');
assert.deepEqual(
  [video.codec_name, video.width, video.height, video.avg_frame_rate, Number(video.nb_frames)],
  ['h264', 1920, 1080, fps + '/1', frameCount]
);
assert.deepEqual([audio.codec_name, audio.channels, Number(audio.sample_rate)], ['aac', 2, 48000]);
for (const stream of [video, audio]) {
  assert.equal(Number(stream.start_time), 0);
  assert.ok(Math.abs(Number(stream.duration) - duration) < 1 / fps);
}
const report = spawnSync(
  'ffmpeg',
  [
    '-nostats',
    '-nostdin',
    '-hide_banner',
    '-xerror',
    '-threads',
    '3',
    '-filter_threads',
    '2',
    '-i',
    path,
    '-vf',
    'scale=320:180,freezedetect=n=-55dB:d=0.25,blackdetect=d=0.2:pix_th=0.045,' +
      'signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-',
    '-af',
    'silencedetect=n=-54dB:d=0.3,volumedetect',
    '-fps_mode',
    'passthrough',
    '-threads',
    '2',
    '-f',
    'null',
    '-',
  ],
  { encoding: 'utf8', maxBuffer: 4000000 }
);
if (report.error) throw report.error;
assert.equal(report.status, 0, report.stderr);
const decoded = [...report.stdout.matchAll(/pts_time:([\d.e+-]+)\s+lavfi.signalstats.YDIF=([\d.e+-]+)/g)];
assert.equal(decoded.length, frameCount);
let moving = 0;
for (let i = 0; i < decoded.length; ++i) {
  const [, pts, difference] = decoded[i];
  assert.ok(Math.abs(Number(pts) - i / fps) < 0.0001, 'Unexpected timestamp at frame ' + i);
  if (gallery ? i > 0 : i >= 768 && i < 1536) {
    assert.ok(Number(difference) > 0, 'Repeated frame at ' + pts + ' seconds');
    moving++;
  }
}
assert.equal(moving, gallery ? frameCount - 1 : 768);
for (const [, event, time] of report.stderr.matchAll(
  /(freeze_start|silence_start|black_start)\s*[:=]\s*([\d.e+-]+)/g
)) {
  // Now Playing opens with the track paused. Check for a one-second
  // lead-in and verify that the first note lands on the Play press.
  if (player && event === 'silence_start' && Number(time) === 0) continue;
  // Allow only the closing fade and the tail of the last chord.
  assert.ok(Number(time) >= duration - 1.06, event + ' at ' + time + ' seconds');
}
if (player) {
  const onset = Number(report.stderr.match(/silence_end:\s*([\d.e+-]+)/)?.[1]);
  assert.ok(Math.abs(onset - 1) < 1 / fps, 'Music should start on frame 30');
}
const peak = Number(report.stderr.match(/max_volume:\s*([-0-9.]+) dB/)?.[1]);
assert.ok(peak > -12 && peak < 0, 'Unexpected audio peak ' + peak);
console.log(decoded.length, 'frames at', fps, 'fps,', moving, 'motion checks, peak', peak, 'dBFS');
