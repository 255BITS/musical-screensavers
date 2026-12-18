import { musicMeter } from '../../examples/meter.mjs';

const rate = 24000;
const samples = 3 * rate;
const columns = 1200;

// Decode once. Retain one local song in memory, with no file handles,
// history or network access. Short clips have silence after the last sample.
export async function unpack(file) {
  const decoder = new OfflineAudioContext(2, 1, rate);
  const data = await decoder.decodeAudioData(await file.arrayBuffer());
  const left = data.getChannelData(0);
  const right = data.numberOfChannels > 1 ? data.getChannelData(1) : left;
  return { left, right, name: file.name };
}

// Pick a starting cue near a strong attack with music on its tail. An
// overview in tenths of a second also lets the listener choose a quiet spot.
export function survey({ left, right }) {
  const bars = new Float32Array(columns);
  const count = Math.ceil(left.length / (rate / 10)),
    level = new Float64Array(count);
  const last = Math.max(0, Math.floor((left.length - samples) / (rate / 10)));
  const scale = columns / Math.max(left.length, samples);
  for (let i = 0; i < left.length; i++) {
    const amplitude = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    const bin = Math.min(columns - 1, Math.floor(i * scale));
    if (amplitude > bars[bin]) bars[bin] = amplitude;
    level[Math.floor(i / (rate / 10))] += amplitude * amplitude;
  }
  let floor = 0,
    best = 0,
    cue = 0;
  for (let i = 0; i < level.length; i++) {
    const attack = Math.max(0, level[i] - floor);
    const tail = (level[i + 1] ?? 0) + (level[i + 2] ?? 0) + (level[i + 3] ?? 0);
    const weight = Math.sqrt(attack) * (tail + level[i]);
    if (weight > best) {
      cue = Math.min(last, Math.max(0, i - 8));
      best = weight;
    }
    floor += 0.24 * (level[i] - floor);
  }
  const top = Math.max(1e-4, ...bars);
  return { bars: bars.map((v) => Math.sqrt(v / top)), cue, last };
}

function wav({ left, right }, start) {
  // Encode just the audition window. The leading and trailing ramps stop
  // clicks on replay without changing the levels fed to the networks.
  const bytes = new Uint8Array(44 + 4 * samples);
  const view = new DataView(bytes.buffer);
  const word = (offset, word) => bytes.set(new TextEncoder().encode(word), offset);
  word(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples * 4, true);
  const peaks = new Float32Array(91);
  const length = Math.min(samples, left.length - start);
  for (let i = 0; i < length; i++) {
    const gain = Math.min(1, i / (rate * 0.015), (length - 1 - i) / (rate * 0.08));
    const l = gain * Math.max(-1, Math.min(1, left[start + i]));
    const r = gain * Math.max(-1, Math.min(1, right[start + i]));
    const j = Math.round(i / 800);
    peaks[j] = Math.max(peaks[j], Math.abs(l), Math.abs(r));
    view.setInt16(44 + i * 4, Math.round(32767 * l), true);
    view.setInt16(46 + i * 4, Math.round(32767 * r), true);
  }
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { sound: 'data:audio/wav;base64,' + btoa(raw), peaks };
}

export function readings(song, start) {
  const meter = musicMeter(rate);
  // Match the bundled score's index, with four seconds to warm up the
  // envelope, the beat detector and the networks ahead of the visible cue.
  let next = Math.floor((start - 4 * rate) / meter.hop) * meter.hop;
  let controls;
  return Array.from({ length: 211 }, (_, i) => {
    const at = start - 4 * rate + i * 800;
    while (next <= at) {
      next += meter.hop;
      controls = meter.read(song.left, song.right, next);
    }
    return controls.slice();
  });
}

export function excerpt(song, tenths) {
  const start = Math.round((tenths / 10) * rate);
  return { name: song.name, levels: readings(song, start), ...wav(song, start) };
}
