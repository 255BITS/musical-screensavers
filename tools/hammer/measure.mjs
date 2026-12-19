// Replay the browser's four detectors on the generated phrases. The
// browser can then show the whole study without delaying playback.
import { phrase } from '../../training/ear-training.mjs';
import { listen, playRows } from './music.js';
import { studyBank } from './performance.js';
import { replicatedChange } from '../attack-score.mjs';

export function measure(models) {
  const felt = listen(models.felt);
  const clips = Array.from({ length: 64 }, (_, i) => {
    const { frames, ticks } = phrase(studyBank + i);
    return { frames, ticks };
  });
  const notes = clips.reduce((n, c) => n + c.ticks.length, 0);
  const sources = { player: [models.player], v20: models.v20, v21: models.v21, long: models.long };
  const entries = Object.entries(sources);
  const list = entries.flatMap(([, items]) => items);
  const results = { notes, felt: models.felt.sha256, weights: list.map((v) => v.sha256) };
  for (const clock of ['steady', 'uneven', 'broad']) {
    const songs = list.map(() => []);
    for (const [i, clip] of clips.entries()) {
      const rows = playRows(clip, i, clock, list, felt);
      rows.forEach(({ hit, extra, strikes, notes }, n) => {
        const offbeat = strikes.filter(
          (s) => !s.note && !notes.some((v) => s.t >= v.at && s.t - v.at < 0.120001)
        ).length;
        songs[n].push({ id: studyBank + i, notes: notes.length, hit, extra, offbeat });
      });
    }
    let index = 0;
    const sets = Object.fromEntries(entries.map(([key, items]) => [key, items.map(() => songs[index++])]));
    const compare = (a, b) => {
      const pairs = sets[a].map((before, j) => ({ before, after: sets[b][j], seed: j + 1 }));
      const [change, low, high] = replicatedChange(pairs);
      return { change, low, high };
    };
    const totals = (arrangements) => {
      const sum = (key) => arrangements.reduce((s, row) => s + row[key], 0);
      const hit = sum('hit');
      const extra = sum('extra');
      return { hit, extra, offbeat: sum('offbeat'), f1: (2 * hit) / (notes + hit + extra) };
    };
    results[clock] = {
      ...Object.fromEntries(entries.map(([key]) => [key, sets[key].map(totals)])),
      release: compare('v20', 'v21'),
      budget: compare('v21', 'long'),
    };
  }
  return results;
}
