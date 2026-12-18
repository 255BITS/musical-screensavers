// Film the same HTML controls as the offline demo. Each screenshot includes
// both the WebGL scene and the live, keyboard-operated DOM player.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, rename } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { excerpt, playScore } from './cut.mjs';

const fps = 30;
const levels = JSON.parse(await readFile('build/electric-reef.json', 'utf8'));
const cues = [
  { name: 'railway', in: 0, fade: 0, seed: 28, start: -3.14 },
  { name: 'medusa', in: 3.62, fade: 2.76, transition: 'wave', seed: 2191386903 },
  { name: 'octopus', in: 7.69, fade: 2.62, transition: 'fireflies', seed: 2067704634 },
  { name: 'stardust', in: 11.77, fade: 2.46, transition: 'spiral', seed: 2067704634 },
  { name: 'agate', in: 15.85, fade: 2.3, transition: 'honeycomb', seed: 2191386903 },
  { name: 'moonbell', in: 19.66, fade: 2.68, transition: 'ribbons', seed: 2067704634 },
];
// Press play at 1s. Favorite during the wave. Leave Cancel selected
// as the honeycomb opens, then return to playback with the arrows.
const keys = {
  30: 'Enter',
  111: 'ArrowRight',
  146: 'Enter',
  409: 'ArrowRight',
  431: 'Enter',
  504: 'Escape',
  544: 'ArrowLeft',
  569: 'ArrowLeft',
};

async function loadTimeline(page) {
  await page.clock.install({ time: new Date('2026-12-17T11:57:00') });
  await page.clock.pauseAt(new Date('2026-12-17T12:00:00'));
  await page.addInitScript({
    content: 'window.testCut=()=>(' + excerpt.toString() + ')(' + JSON.stringify(cues) + ')',
  });
  await page.addInitScript(playScore, { levels });
}

function startPlayer() {
  const canvas = document.querySelector('canvas');
  if (canvas.width !== 1920 || canvas.height !== 1080 || !window.preview.compare)
    throw new Error('Expected 1080p hardware WebGL');
  // Keep the score, meter and playback clock aligned. The film begins
  // paused at bar 21 and ends on the last chord of the original recording.
  const score = window.testMusic;
  const quiet = { bass: 0, mid: 0, high: 0, level: 0, beat: 0, edge: 0, detail: Array(12).fill(0) };
  window.testMusic = (t) => (t < 1 ? quiet : score(t + 39));
  const song = {
    id: 'reef',
    title: 'Electric Reef',
    artist: 'Midwinter Express',
    output: 'Soundbar',
    duration: 64,
    position: 40,
    playing: false,
    favorite: false,
  };
  window.Midwinter.connect({
    read: () => song,
    play: () => {
      song.playing = true;
    },
    pause: () => {
      song.playing = false;
    },
    favorite: (_, wanted) => {
      song.favorite = wanted;
    },
    trash: () => {
      throw new Error('Preview only');
    },
    trashNote: 'Removes this song from the queue. Your file stays on disk.',
  });
  const root = document.querySelector('.midwinter-player').shadowRoot;
  const starts = new WeakMap();
  window.renderPlayer = (t) => {
    if (song.playing) song.position = 39 + t;
    const { scene, transition } = window.preview.draw(t);
    // CSS and Web Animations run on the compositor clock. Sample them on
    // the same timeline as the page, regardless of how long encoding takes.
    for (const animation of root.getAnimations()) {
      if (!starts.has(animation)) {
        starts.set(animation, t);
        animation.pause();
      }
      animation.currentTime = (t - starts.get(animation)) * 1000;
    }
    const heart = root.querySelector('.favorite');
    const { x, y, width, height } = heart.getBoundingClientRect();
    return {
      scene,
      transition,
      rect: [x, y, width, height],
      playing: song.playing,
      favorite: song.favorite,
      position: song.position,
      extra: !!root.querySelector('.number,.artist,.source,.time'),
      confirming: !root.querySelector('.ask').hidden,
      cancel: root.activeElement?.classList.contains('cancel'),
    };
  };
}

function encoder() {
  return spawn(
    'ffmpeg',
    [
      '-nostdin',
      '-loglevel',
      'error',
      '-y',
      '-threads',
      '2',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-ss',
      '40',
      '-i',
      'build/electric-reef.wav',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-map_metadata',
      '-1',
      '-vf',
      'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,fade=t=out:st=24.15:d=0.83',
      '-c:v',
      'libx264',
      '-crf',
      '17',
      '-maxrate',
      '16M',
      '-bufsize',
      '24M',
      '-preset',
      'medium',
      '-threads',
      '5',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-af',
      'afade=t=in:st=0:d=0.1,adelay=1000:all=1',
      '-c:a',
      'aac',
      '-b:a',
      '224k',
      '-metadata',
      'title=Now Playing · Electric Reef',
      '-metadata',
      'artist=Musical Screensavers',
      '-movflags',
      '+faststart',
      'build/now-playing.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] }
  );
}

delete process.env.FILM;
delete process.env.MUSIC;
delete process.env.SCENE;
process.env.SEED = '709';
process.env.DATE = '2026-12-17';
const browser = await launch();
let movie;
try {
  const { page, errors } = await open(browser, 1920, 1080, 'build/qa/index.html', loadTimeline);
  const session = await page.context().newCDPSession(page);
  await page.evaluate(startPlayer);
  movie = encoder();
  const done = once(movie, 'close');
  let clock = 0,
    fixed,
    last = 40;
  const seen = new Set();
  for (let i = 0; i < 25 * fps; i++) {
    if (keys[i]) await page.keyboard.press(keys[i]);
    const row = await page.evaluate((t) => window.renderPlayer(t), i / fps);
    const next = Math.round(((i + 1) * 1000) / fps);
    await page.clock.fastForward(next - clock);
    clock = next;
    if (!seen.has(row.scene)) console.log('Frame', i, row.scene, row.transition || '', row.position);
    seen.add(row.scene);
    if (i >= fps) {
      fixed ??= row.rect;
      assert.deepEqual(row.rect, fixed);
      assert.ok(row.playing);
    }
    if (i === 146) assert.equal(row.transition, 'wave');
    if (i >= 146) assert.ok(row.favorite);
    assert.equal(row.confirming, i >= 431 && i < 504);
    if (row.confirming) assert.ok(row.cancel);
    assert.equal(row.extra, false);
    assert.ok(row.position >= last && row.position <= last + 1 / fps + 1e-6);
    last = row.position;
    assert.deepEqual(errors, []);
    const image = await session.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 97,
      fromSurface: true,
    });
    if (!movie.stdin.write(Buffer.from(image.data, 'base64'))) await once(movie.stdin, 'drain');
  }
  assert.deepEqual(
    [...seen],
    cues.map((c) => c.name)
  );
  assert.ok(Math.abs(last - (64 - 1 / fps)) < 1e-6);
  movie.stdin.end();
  assert.equal((await done)[0], 0, 'FFmpeg failed');
  await mkdir('previews', { recursive: true });
  await rename('build/now-playing.mp4', 'previews/now-playing.mp4');
} finally {
  if (movie && !movie.stdin.writableEnded) movie.stdin.destroy();
  await browser.close();
}
