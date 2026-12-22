// At most three render browsers on one machine, across every process that
// uses these tools. A slot whose owner has died is taken over.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

export async function slot(count = Number(process.env.SLOT_COUNT ?? 3)) {
  const shelf = process.env.SLOTS ?? tmpdir() + '/midwinter-render-slots';
  await mkdir(shelf, { recursive: true });
  for (;;) {
    for (let i = 0; i < count; i++) {
      const path = `${shelf}/${i}`;
      try {
        await writeFile(path, String(process.pid), { flag: 'wx' });
        return path;
      } catch {
        const owner = Number(await readFile(path, 'utf8').catch(() => 0));
        try {
          if (owner) process.kill(owner, 0);
        } catch {
          await rm(path, { force: true });
        }
      }
    }
    await new Promise((done) => setTimeout(done, 400));
  }
}
