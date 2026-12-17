import assert from 'node:assert/strict';
import { open as createFile, mkdir, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launch, open } from './browser.mjs';

const trailer = process.argv.includes('--trailer');
const reef = process.argv.includes('--reef');
const crossings = process.argv.includes('--crossings');
const gallery = crossings || reef || process.argv.includes('--music');
const preview = crossings ? 'crossings' : reef ? 'electric-reef' : 'music-visuals';
assert(!(gallery && trailer), 'Choose one film per render');
const film = crossings ? 'crossings' : reef ? 'reef' : gallery ? 'music' : trailer ? 'trailer' : 'demo';
const width = 1920,
  height = 1080,
  fps = gallery ? 30 : 60,
  count = Math.round(fps * (gallery ? 64 : 52.8));
process.env.SEED = process.env.SEED || (trailer ? '103' : '709');
process.env.FILM = film === 'demo' ? '1' : film;
const output = `build/${film}.264`;
const file = await createFile(output, 'w');
const browser = await launch();
try {
  const { page, errors } = await open(browser, width, height);
  await page.evaluate(
    ({ width, height, fps, bitrate }) => {
      const canvas = document.querySelector('canvas');
      if (canvas.width !== width || canvas.height !== height) throw Error('unexpected frame size');
      if (!window.preview.compare || !window.testMusic) throw Error('missing WebGL or score');
      const packets = [];
      let frames = 0,
        failure;
      const enc = new window.VideoEncoder({
        output(chunk) {
          const a = new Uint8Array(chunk.byteLength);
          chunk.copyTo(a);
          packets.push(a);
          frames++;
        },
        error(e) {
          failure = e;
          console.error(e.message);
        },
      });
      enc.configure({
        codec: 'avc1.4d402a',
        avc: { format: 'annexb' },
        width,
        height,
        framerate: fps,
        bitrate,
        latencyMode: 'quality',
      });
      window.renderClip = async (start, amount, final) => {
        let status;
        for (let i = start; i < start + amount; ) {
          if (failure) throw failure;
          status = window.preview.draw(i / fps);
          // Preserve in-engine cadence on the 60 Hz trailer timeline. All
          // changes land on even frames. Each rail frame is a separate draw.
          const copies = fps === 60 && status.scene !== 'railway' ? 2 : 1;
          for (let j = 0; j < copies; j++, i++) {
            const image = new window.VideoFrame(canvas, {
              timestamp: Math.round((i / fps) * 1e6),
              duration: Math.round(1e6 / fps),
            });
            enc.encode(image, { keyFrame: i % (fps * 2) === 0 });
            image.close();
          }
          if (enc.encodeQueueSize > 8)
            await new Promise((resolve) => enc.addEventListener('dequeue', resolve, { once: true }));
        }
        // Some hardware encoders keep consuming frames faster than the
        // browser can return compressed packets. Bound the queued output
        // before sending the next batch across the browser connection.
        await enc.flush();
        if (final) enc.close();
        if (failure) throw failure;
        let s = '';
        for (const a of packets) {
          for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384));
        }
        packets.length = 0;
        return { frames, scene: status.scene, pose: status.pose, data: btoa(s) };
      };
    },
    {
      width,
      height,
      fps,
      bitrate: trailer ? 32800000 : crossings ? 21400000 : reef ? 19700000 : gallery ? 14500000 : 12300000,
    }
  );
  const step = fps,
    started = performance.now();
  for (let i = 0; i < count; i += step) {
    const n = Math.min(step, count - i);
    const r = await page.evaluate((a) => window.renderClip(...a), [i, n, i + n === count]);
    assert.deepEqual(errors, []);
    assert.equal(r.frames, i + n);
    const bytes = Buffer.from(r.data, 'base64');
    if (bytes.length) await file.writeFile(bytes);
    console.log(
      'Frame',
      i + n,
      'of',
      count,
      r.scene,
      r.pose || '',
      Math.round((performance.now() - started) * 0.001) + 's'
    );
  }
} finally {
  await file.close();
  await browser.close();
}
if (!trailer) {
  await mkdir('previews', { recursive: true });
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-r',
    String(fps),
    '-f',
    'h264',
    '-i',
    output,
    '-i',
    crossings
      ? 'build/crossings.wav'
      : reef
        ? 'build/electric-reef.wav'
        : gallery
          ? 'build/night-drive.wav'
          : 'build/waltz.wav',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-metadata',
    crossings
      ? 'title=Crossings · Musical Screensavers'
      : reef
        ? 'title=Electric Reef · Musical Screensavers'
        : gallery
          ? 'title=Night Drive · Musical Screensavers'
          : 'title=Midwinter Express',
    `build/${film}.mp4`,
  ]);
  if (gallery) {
    const select = (
      crossings
        ? [4, 10, 16, 20, 24, 30, 36, 42, 48]
        : reef
          ? [2, 10, 18, 22, 26.5, 29, 38, 42, 58]
          : [1.5, 15, 19, 29, 34, 39, 43, 49, 61]
    )
      .map((t) => 'eq(n,' + Math.round(t * fps) + ')')
      .join('+');
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-threads',
      '3',
      '-i',
      `build/${film}.mp4`,
      '-vf',
      `select='${select}',scale=512:288:flags=lanczos,tile=3x3:padding=2:color=0x0b0d19`,
      '-frames:v',
      '1',
      '-quality',
      '92',
      `build/${preview}.webp`,
    ]);
    await rename(`build/${preview}.webp`, `previews/${preview}.webp`);
  }
  await rename(`build/${film}.mp4`, gallery ? `previews/${preview}.mp4` : 'previews/midwinter-express.mp4');
}
