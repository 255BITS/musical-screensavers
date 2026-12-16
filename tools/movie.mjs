import assert from 'node:assert/strict';
import { open as createFile, mkdir, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { launch, open } from './browser.mjs';

const width = 1920,
  height = 1080,
  fps = 30,
  count = 1584;
process.env.SEED = process.env.SEED || '709';
process.env.FILM = '1';
const output = 'build/demo.264';
const file = await createFile(output, 'w');
const browser = await launch();
try {
  const { page, errors } = await open(browser, width, height);
  await page.evaluate(
    ({ width, height, fps }) => {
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
        codec: 'avc1.4d4028',
        avc: { format: 'annexb' },
        width,
        height,
        framerate: fps,
        bitrate: 9150000,
        latencyMode: 'quality',
      });
      window.renderClip = async (start, amount, final) => {
        let status;
        for (let i = start; i < start + amount; i++) {
          if (failure) throw failure;
          status = window.preview.draw(i / fps);
          const image = new window.VideoFrame(canvas, {
            timestamp: Math.round((i / fps) * 1e6),
            duration: Math.round(1e6 / fps),
          });
          enc.encode(image, { keyFrame: i % 90 === 0 });
          image.close();
          if (enc.encodeQueueSize > 8)
            await new Promise((resolve) => enc.addEventListener('dequeue', resolve, { once: true }));
        }
        if (final) {
          await enc.flush();
          enc.close();
        }
        if (failure) throw failure;
        let s = '';
        for (const a of packets) {
          for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384));
        }
        packets.length = 0;
        return { frames, scene: status.scene, pose: status.pose, data: btoa(s) };
      };
    },
    { width, height, fps }
  );
  const step = 30,
    started = performance.now();
  for (let i = 0; i < count; i += step) {
    const n = Math.min(step, count - i);
    const r = await page.evaluate((a) => window.renderClip(...a), [i, n, i + n === count]);
    assert.deepEqual(errors, []);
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
    if (i + n === count) assert.equal(r.frames, count);
  }
} finally {
  await file.close();
  await browser.close();
}
await mkdir('previews', { recursive: true });
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-r',
  '30',
  '-f',
  'h264',
  '-i',
  output,
  '-i',
  'build/waltz.wav',
  '-c:v',
  'copy',
  '-c:a',
  'aac',
  '-b:a',
  '192k',
  '-movflags',
  '+faststart',
  '-metadata',
  'title=Midwinter Express',
  'build/demo.mp4',
]);
await rename('build/demo.mp4', 'previews/midwinter-express.mp4');
