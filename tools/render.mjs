import { launch, open } from './browser.mjs';
import { mkdir } from 'node:fs/promises';
const [w = '1440', h = '810', ...times] = process.argv.slice(2);
const browser = await launch({ disable: process.env.NO_GL === '1' });
try {
  const { page, errors } = await open(browser, Number(w), Number(h));
  const output = process.env.OUT || 'build/frames';
  await mkdir(output, { recursive: true });
  for (const t of times.length ? times : ['0']) {
    const now = performance.now();
    console.log(await page.evaluate((t) => window.preview.draw(t), Number(t)));
    await page.screenshot({ path: output + '/' + t + '.png', timeout: 20000 });
    console.log(output + '/' + t + '.png', Math.round(performance.now() - now) + ' ms');
    if (errors.length) throw new Error(errors.join('\n'));
  }
} finally {
  await browser.close();
}
