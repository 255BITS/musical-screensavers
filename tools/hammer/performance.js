import { random } from '../../src/random.js';
import { record } from '../../training/ear-training.mjs';
import { Hammers } from '../../src/radio/attack.js';

export const studyBank = 1150000;

// The note times are used only to score emissions from the real player.
// Local files have no annotated notes, so report each strike without a grade.
export function performanceFor({ hear, felt, offset, j, frames, ticks, fps = 30, uneven, broad, unmarked }) {
  const detector = new Hammers(hear, offset + 121 + j * 47, felt);
  const notes = ticks?.map((note) => ({ ...note, done: false }));
  const strikes = [];
  // Two independent clocks. A late display frame can miss a packet,
  // or a recent packet can still be in transit for the next frame.
  // Keep exactly the same timing trace across competing generators.
  const elapsed = random(offset + 971 + j);
  const delivery = random(offset + 7727 + j);
  const arrivals = uneven ? frames.map((_, n) => ((n + 1) * 512) / 24000 + 0.012 * delivery()) : null;
  let t = 0,
    previous = 0,
    delivered = -1;
  for (let i = 0; ; i++) {
    if (!uneven) t = i / fps;
    else if (i) t += (0.74 + 0.52 * elapsed() + (i % 47 === 0 ? 1 : 0)) / fps;
    if (arrivals && t < arrivals.at(-1) + 1 / fps) {
      while (delivered + 1 < arrivals.length && arrivals[delivered + 1] <= t) delivered++;
    } else if (arrivals) break;
    const k = arrivals ? delivered : Math.floor((t * 24000) / 512) - 1;
    if (k < 0) continue;
    if (k >= frames.length) break;
    const packet = record(frames[k], true);
    if (broad) delete packet.detail;
    if (unmarked) packet.beat = packet.edge = 0;
    const dt = uneven ? t - previous : 1 / fps;
    previous = t;
    detector.step(dt, packet, (lane, key, first) => {
      if (!first || (notes && (t < 0.93 || t > 12.21))) return;
      const note = notes?.find((n) => n.lane === lane && !n.done && t >= n.at && t - n.at < 0.120001);
      if (note) note.done = true;
      strikes.push({ t, lane, force: key.force, note });
    });
  }
  return { notes, strikes };
}
