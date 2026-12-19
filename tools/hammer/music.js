import { musicMeter } from '../../examples/meter.mjs';
import { performer } from '../../src/radio/attack.js';
import { ParticleGAN } from '../../src/transport/network.js';
import { performanceFor, studyBank } from './performance.js';

export const rate = 24000;
export const length = 14;

// The same FFT windows as the generated recordings. Keep stereo power
// when a bass or treble part is panned to one side of a recording.
export function fromFile(buffer, seconds) {
  const index = Math.min(Math.round(seconds * rate), buffer.length - 1);
  const copy = (n) => buffer.getChannelData(n).slice(index, index + rate * length);
  const x = copy(0),
    right = buffer.numberOfChannels > 1 ? copy(1) : x;
  const meter = musicMeter(rate);
  const frames = [];
  for (let k = meter.hop; k <= x.length; k += meter.hop) frames.push(Array.from(meter.read(x, right, k)));
  return { x, right, frames };
}

export function listen(row) {
  const bytes = Uint8Array.from(atob(row.raw), (ch) => ch.charCodeAt(0));
  return performer(new ParticleGAN(bytes), row.scale);
}
export function playRows(source, index, clock, fits, felt) {
  return fits.map((fit) => {
    const { notes, strikes } = performanceFor({
      hear: listen(fit),
      felt,
      j: index,
      offset: studyBank,
      frames: source.frames,
      ticks: source.ticks,
      uneven: clock !== 'steady',
      broad: clock === 'broad',
      unmarked: clock === 'broad',
    });
    const hit = strikes.filter((s) => s.note).length;
    return notes
      ? { strikes, notes, hit, miss: notes.length - hit, extra: strikes.length - hit }
      : { strikes };
  });
}

// Only compare like registers. On unannotated music mark differences
// between rows, without declaring any one detector to be ground truth.
export function disagreements(source, rows) {
  const events = [];
  for (const [i, n] of (source.ticks || []).entries()) {
    const count = rows.filter((r) => r.notes[i].done).length;
    if (count > 0 && count < rows.length) events.push({ t: n.at, lane: n.lane, count, matched: true });
  }
  for (const row of rows)
    for (const s of row.strikes) {
      if (s.note) continue;
      const near = (p) => s.lane === p.lane && Math.abs(s.t - p.t) < 0.08;
      if (events.some((e) => !e.matched && near(e))) continue;
      const count = rows.filter((r) => r.strikes.some((p) => !p.note && near(p))).length;
      if (count !== rows.length) events.push({ t: s.t, lane: s.lane, count, matched: false });
    }
  return events.sort((a, b) => a.t - b.t || a.lane - b.lane);
}

// The clicks are an optional listening aid. They are mixed in after
// detection and can never feed back into the meter.
export function soundtrack(source) {
  let peak = 1;
  for (const channel of new Set([source.x, source.right]))
    if (channel) for (const v of channel) peak = Math.max(peak, Math.abs(v));
  const mix = (ch) => ch.map((v) => (v * 0.66) / peak);
  const left = mix(source.x);
  const right = source.right && source.right !== source.x ? mix(source.right) : null;
  return right ? [left, right] : [left];
}

export function clicks(samples, strikes) {
  const sound = new Float32Array(samples);
  for (const { t, lane } of strikes) {
    const first = Math.round(t * rate);
    const w = (2 * Math.PI * [410, 850, 1700][lane]) / rate;
    for (let i = 0; i < 0.049 * rate && first + i < sound.length; i++) {
      const tone = 0.105 * Math.sin(w * i) * Math.exp(-i / 221) * Math.min(1, i / 11);
      sound[first + i] += tone;
    }
  }
  return sound;
}
