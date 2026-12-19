import { silence, follow } from '../src/audio.js';
import { beat } from './music.mjs';

export const dates = {
  wishes: '2026-12-17',
  railway: '2026-12-17',
  hearth: '2026-12-17',
  illumination: '2026-12-17',
  musicbox: '2026-12-25',
  midnight: '2027-01-01',
  woodchuck: '2027-02-02',
  courtship: '2027-02-14',
  equinox: '2027-03-20',
};

export function attack(lane, i) {
  const f = i < 0 ? 0 : Math.exp(-0.33 * i);
  const packet = {
    ...silence,
    level: 0.71 * f,
    beat: { bass: 0.9, mid: 0.49, high: 0.16, chord: 1 }[lane] * f,
    edge: { bass: 0, mid: 0.45, high: 0.86, chord: 0.92 }[lane] * f,
  };
  for (const band of ['bass', 'mid', 'high']) if (lane === band || lane === 'chord') packet[band] = 0.91 * f;
  return packet;
}

// Feed the raw attack path and the same envelope followers as Steam.
// The driver clock is 30 Hz. A recorded meter at 24 kHz advances in
// 512-sample hops. Use only the latest complete sample at each time.
export function performanceFrames(count, guide, start = 0, tutti = false) {
  const frames = [];
  let last = { ...silence, detail: Array(12).fill(0) };
  for (let i = 0; i < count; i++) {
    const t = start + i / 30;
    let packet;
    // Worst-case synchrony. At 150 bpm every band starts together
    // and follows the same envelope, including the twelve fine bands.
    if (tutti) {
      packet = attack('chord', i % 12);
      packet.detail = Array(12).fill(packet.bass);
    } else if (!guide) packet = beat(t);
    else {
      const [bass, mid, high, kick, level, edge, ...detail] =
        guide[Math.floor((t * 24000) / 512) % guide.length];
      packet = { bass, mid, high, beat: kick, level, edge, detail };
    }
    const m = { packet };
    for (const key in silence) m[key] = follow(last[key], packet[key], 1 / 30, false, key === 'beat');
    m.detail = packet.detail.map((x, k) => follow(last.detail[k], x, 1 / 30, true, false));
    last = m;
    frames.push(m);
  }
  return frames;
}

// For a periodic test score, ask whether the same patch repeatedly
// brightens AND darkens at the same two phases of a beat. Either phase
// can come first. Ignore a passing reflection or a one-way reveal.
// Each row contains signed 100 ms luma changes in 12 × 12 pixel tiles.
export function repeated(rows, period) {
  const count = Math.floor(rows.length / period);
  if (!Number.isInteger(period) || period < 2 || count < 4) throw Error('Need four complete beats');
  const trim = Math.floor(count / 4);
  const cells = rows[0].length;
  const values = new Float32Array(count);
  const paired = Array.from({ length: cells }, (_, k) => {
    let rise = 0,
      fall = 0;
    for (let phase = 0; phase < period; phase++) {
      for (let j = 0; j < count; j++) values[j] = rows[j * period + phase][k];
      values.sort();
      rise = Math.max(rise, values[trim]);
      fall = Math.max(fall, -values[count - 1 - trim]);
    }
    return Math.min(rise, fall);
  }).sort((a, b) => a - b);
  return {
    count,
    patches: cells,
    over6: paired.filter((v) => v > 6).length,
    p95: paired[Math.ceil(0.95 * cells) - 1],
    peak: paired.at(-1),
  };
}

// Larger changes may simply reveal a lighter or darker scene. Measure
// how much of a rise or fall is reversed within reach frames on each side.
export function reversal(series, reach) {
  if (!Number.isInteger(reach) || reach < 1 || series.length < 3 || !series.every(Number.isFinite))
    throw Error('Expected three or more readings and a positive reach');
  let peak = 0;
  for (let i = 1; i < series.length - 1; i++) {
    const left = series.slice(Math.max(0, i - reach), i);
    const right = series.slice(i + 1, i + 1 + reach);
    const rise = series[i] - Math.max(Math.min(...left), Math.min(...right));
    const dip = Math.min(Math.max(...left), Math.max(...right)) - series[i];
    peak = Math.max(peak, rise, dip);
  }
  return peak;
}
