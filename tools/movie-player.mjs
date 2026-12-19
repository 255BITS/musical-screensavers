// Film the same HTML controls as the offline demo. Each screenshot includes
// both the WebGL scene and the live, keyboard-operated DOM player.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, rename } from 'node:fs/promises';
import { launch, open } from './browser.mjs';
import { performanceFrames } from './scene-score.mjs';
import {
  excerpt,
  playScore,
  afterimagesClips,
  lightwritingClips,
  movements,
  gravity,
  gravityClips,
  antiphonClips,
  overtoneClips,
  overtones,
} from './cut.mjs';

const fps = 30;
const afterimages = process.argv.includes('--afterimages');
const lightwriting = process.argv.includes('--lightwriting');
const mass = process.argv.includes('--gravity');
const antiphon = process.argv.includes('--antiphon');
const live = antiphon || process.argv.includes('--overtones');
const chapters = live || mass || lightwriting;
const cut = live
  ? {
      name: antiphon ? 'antiphon' : 'overtones',
      title: antiphon ? 'Antiphon · Overtones' : 'Overtones',
      audio: 'overtones',
      start: 0,
      duration: 60,
      movements: overtones,
    }
  : mass
    ? { name: 'gravity', title: 'Gravity', audio: 'gravity', start: 0, duration: 60, movements: gravity }
    : lightwriting
      ? {
          name: 'lightwriting',
          title: 'Lightwriting',
          audio: 'lightwriting',
          start: 0,
          duration: 60,
          movements,
        }
      : afterimages
        ? { name: 'afterimages', title: 'Afterimages', audio: 'afterimages', start: 0, duration: 52 }
        : { name: 'now-playing', title: 'Electric Reef', audio: 'electric-reef', start: 40, duration: 64 };
const length = cut.duration - cut.start + 1;
const levels = JSON.parse(await readFile('build/' + cut.audio + '.json', 'utf8'));
const cues = antiphon
  ? antiphonClips
  : live
    ? overtoneClips
    : mass
      ? gravityClips
      : lightwriting
        ? lightwritingClips
        : afterimages
          ? afterimagesClips
          : [
              { name: 'railway', in: 0, fade: 0, seed: 28, start: -3.14 },
              { name: 'medusa', in: 3.62, fade: 2.76, transition: 'wave', seed: 2191386903 },
              { name: 'octopus', in: 7.69, fade: 2.62, transition: 'fireflies', seed: 2067704634 },
              { name: 'mosaic', in: 11.77, fade: 2.46, transition: 'spiral', seed: 2067704634 },
              { name: 'julia', in: 15.85, fade: 2.3, transition: 'honeycomb', seed: 2067704634 },
              { name: 'pulsar', in: 19.66, fade: 2.68, transition: 'ribbons', seed: 6709 },
            ];
// Press play at 1s. Favorite during the wave. Leave Cancel selected
// as the honeycomb opens, then return to playback with the arrows.
// In the new film the controls fall idle before the first reveal.
// Wake the favorite on a crossing, let it settle, then return to play.
const keys = antiphon
  ? { 30: 'Enter', 299: 'ArrowRight', 321: 'Enter', 496: 'ArrowLeft', 1191: 'ArrowRight', 1420: 'ArrowLeft' }
  : live
    ? {
        30: 'Enter',
        146: 'ArrowRight',
        177: 'Enter',
        498: 'ArrowLeft',
        1004: 'ArrowRight',
        1353: 'ArrowLeft',
      }
    : mass
      ? {
          30: 'Enter',
          139: 'ArrowRight',
          173: 'Enter',
          565: 'ArrowLeft',
          1008: 'ArrowRight',
          1348: 'ArrowLeft',
        }
      : lightwriting
        ? { 30: 'Enter', 128: 'ArrowRight', 160: 'Enter', 492: 'ArrowLeft', 963: 'ArrowRight' }
        : afterimages
          ? {
              30: 'Enter',
              217: 'ArrowRight',
              268: 'Enter',
              633: 'ArrowLeft',
              1160: 'ArrowRight',
              1280: 'ArrowLeft',
            }
          : {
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
  if (antiphon) {
    // Clock both streams as the live meter does. The fast path hears
    // raw packets, large shapes and lighting hear the followers.
    await page.addInitScript(
      (frames) => {
        window.testMusic = (t) => frames[Math.min(frames.length - 1, Math.max(0, Math.round(t * 30)))];
      },
      performanceFrames(fps * cut.duration, levels)
    );
  } else await page.addInitScript(playScore, { levels });
}

function startPlayer(cut) {
  const canvas = document.querySelector('canvas');
  if (canvas.width !== 1920 || canvas.height !== 1080 || !window.preview.compare)
    throw new Error('Expected 1080p hardware WebGL');
  // Play on frame 30. The score, meter and transport share a timeline.
  const score = window.testMusic;
  const quiet = { bass: 0, mid: 0, high: 0, level: 0, beat: 0, edge: 0, detail: Array(12).fill(0) };
  window.testMusic = (t) => (t < 1 ? quiet : score(t + cut.start - 1));
  const song = {
    id: cut.audio,
    title: cut.movements?.[0][1] ?? cut.title,
    artist: 'Midwinter Express',
    output: 'Soundbar',
    duration: cut.duration,
    position: cut.start,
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
    if (song.playing) song.position = cut.start + t - 1;
    if (cut.movements) song.title = cut.movements.findLast(([start]) => start <= song.position)[1];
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
      title: root.querySelector('h2')?.textContent,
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
      String(cut.start),
      '-i',
      'build/' + cut.audio + '.wav',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-map_metadata',
      '-1',
      '-vf',
      'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,fade=t=out:st=' + (length - 0.85) + ':d=0.83',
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
      'title=Now Playing · ' + cut.title,
      '-metadata',
      'artist=Musical Screensavers',
      '-movflags',
      '+faststart',
      'build/' + cut.name + '.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] }
  );
}

delete process.env.FILM;
delete process.env.MUSIC;
delete process.env.SCENE;
process.env.SEED = '709';
process.env.DATE = afterimages ? '2027-07-09' : '2026-12-17';
const browser = await launch();
let movie;
try {
  const { page, errors } = await open(browser, 1920, 1080, 'build/qa/index.html', loadTimeline);
  const session = await page.context().newCDPSession(page);
  await page.evaluate(startPlayer, cut);
  movie = encoder();
  const done = once(movie, 'close');
  let clock = 0,
    fixed,
    last = cut.start;
  const seen = new Set();
  const crossings = new Set();
  const titles = new Set();
  for (let i = 0; i < length * fps; i++) {
    if (keys[i]) await page.keyboard.press(keys[i]);
    const row = await page.evaluate((t) => window.renderPlayer(t), i / fps);
    const next = Math.round(((i + 1) * 1000) / fps);
    await page.clock.fastForward(next - clock);
    clock = next;
    if (!seen.has(row.scene)) console.log('Frame', i, row.scene, row.transition || '', row.position);
    seen.add(row.scene);
    if (row.title) titles.add(row.title);
    if (i >= fps) {
      fixed ??= row.rect;
      assert.deepEqual(row.rect, fixed);
      assert.ok(row.playing);
    }
    if (row.transition) crossings.add(row.transition);
    const heart = antiphon ? 321 : live ? 177 : mass ? 173 : lightwriting ? 160 : afterimages ? 268 : 146;
    if (i === heart)
      assert.equal(row.transition, live ? 'ink' : mass ? 'wormhole' : afterimages ? 'droplets' : 'wave');
    if (i >= heart) assert.ok(row.favorite);
    assert.equal(row.confirming, !chapters && !afterimages && i >= 431 && i < 504);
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
  assert.deepEqual(
    [...crossings],
    cues.slice(1).map((c) => c.transition)
  );
  assert.deepEqual([...titles], cut.movements?.map(([, name]) => name) ?? [cut.title]);
  assert.ok(Math.abs(last - (cut.duration - 1 / fps)) < 1e-6);
  movie.stdin.end();
  assert.equal((await done)[0], 0, 'FFmpeg failed');
  await mkdir('previews', { recursive: true });
  await rename('build/' + cut.name + '.mp4', 'previews/' + cut.name + '.mp4');
} finally {
  if (movie && !movie.stdin.writableEnded) movie.stdin.destroy();
  await browser.close();
}
