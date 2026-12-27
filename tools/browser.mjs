import { excerpt, crossingClips, galleryClips, reefClips, playScore } from './cut.mjs';
import { trailerCut } from './trailer/cut.mjs';
import { readFileSync } from 'node:fs';
import { beat } from './music.mjs';
import { chromium, firefox } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function launch({ disable = false } = {}) {
  // The browser on the TV. FIREFOX is the path of a Playwright build.
  if (process.env.FIREFOX)
    return firefox.launch({
      executablePath: process.env.FIREFOX,
      headless: !process.env.DISPLAY,
      firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': disable },
    });
  const root = process.env.HOME + '/.cache/ms-playwright';
  const cache =
    existsSync(root) &&
    readdirSync(root)
      .filter((x) => x.startsWith('chromium_headless_shell-'))
      .sort()
      .at(-1);
  const executablePath =
    process.env.CHROME_BIN ||
    (cache ? join(root, cache, 'chrome-headless-shell-linux64/chrome-headless-shell') : undefined);
  const args = disable
    ? ['--disable-webgl']
    : ['gl', 'metal'].includes(process.env.ANGLE_BACKEND)
      ? [
          '--enable-gpu',
          '--ignore-gpu-blocklist',
          '--use-angle=' + process.env.ANGLE_BACKEND,
          '--use-gl=angle',
          '--ozone-platform=headless',
        ]
      : [
          '--enable-gpu',
          '--ignore-gpu-blocklist',
          '--use-angle=vulkan',
          '--enable-features=Vulkan',
          '--disable-vulkan-surface',
          '--use-gl=angle',
          '--ozone-platform=headless',
        ];
  return chromium.launch({ executablePath, headless: true, args });
}
export async function open(browser, width, height, file = 'build/qa/index.html', setup) {
  const page = await browser.newPage({ viewport: { width, height } });
  if (file === 'build/qa/index.html' || process.env.DATE) {
    // QA fixtures must still exercise the original winter tour in July.
    // The production bundle always reads the real local wall clock.
    const value = process.env.DATE || '2026-12-17';
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value);
    await page.clock.setFixedTime(date);
  }
  if (['1', 'trailer', 'music', 'reef', 'crossings'].includes(process.env.FILM)) {
    // The scenic cut takes place on Christmas Eve. Freeze the calendar
    // for this render only, leaving the frame clock and live saver alone.
    if (process.env.FILM === '1') {
      await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
    }
    const reef = process.env.FILM === 'reef';
    const crossings = process.env.FILM === 'crossings';
    const gallery = crossings || reef || process.env.FILM === 'music';
    if (gallery) await page.clock.setFixedTime(new Date(2027, 6, 9, 12));
    const director = process.env.FILM === 'trailer' ? trailerCut : excerpt;
    const cut = gallery
      ? `() => (${director})(${JSON.stringify(crossings ? crossingClips : reef ? reefClips : galleryClips)}, 63)`
      : director.toString();
    await page.addInitScript({ content: 'window.testCut=' + cut });
    const score = crossings ? 'crossings' : reef ? 'electric-reef' : gallery ? 'night-drive' : 'waltz';
    const levels = JSON.parse(readFileSync('build/' + score + '.json', 'utf8'));
    await page.addInitScript(playScore, { levels });
  }
  if (process.env.SEED)
    await page.addInitScript((seed) => {
      window.testSeed = seed;
    }, Number(process.env.SEED));
  if (process.env.MUSIC === '1') await page.addInitScript({ content: 'window.testMusic=' + beat.toString() });
  if (process.env.SCENE)
    await page.addInitScript((name) => {
      window.testScene = name;
    }, process.env.SCENE);
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
    console.log(msg.type(), msg.text().slice(0, 2000));
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on('request', (req) => {
    if (!req.url().startsWith('file:')) errors.push('Network request ' + req.url());
  });
  if (setup) await setup(page);
  await page.goto(pathToFileURL(file).href);
  if (errors.length) throw new Error(errors.join('\n'));
  return { page, errors };
}
