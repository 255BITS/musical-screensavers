import { clamp } from './random.js';

export const silence = Object.freeze({ bass: 0, mid: 0, high: 0, beat: 0, level: 0, edge: 0 });
export function decode(record, now = Date.now()) {
  if (!Array.isArray(record) || ![7, 19].includes(record.length) || !record.every(Number.isFinite))
    return null;
  if (Math.abs(now - record[0]) > 500) return null;
  const [, bass, mid, high, beat, level, edge] = record;
  const decoded = {
    bass: clamp(bass),
    mid: clamp(mid),
    high: clamp(high),
    beat: clamp(beat),
    level: clamp(level),
    edge: clamp(edge),
  };
  if (record.length === 19) {
    const fine = record.slice(7);
    if (!fine.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)) return null;
    decoded.detail = Float32Array.from(fine, (x) => x / 255);
  }
  return decoded;
}

// The Bazzite launcher serves this same file in a sandboxed TV frame. Its
// per-launch path is also the only directory where it exposes the meter.
export function homeFrame(url, framed) {
  return (
    framed &&
    url.origin === 'http://127.0.0.2:18757' &&
    /^\/[a-f0-9]{48}\/index\.html$/.test(url.pathname)
  );
}

// No microphone or Web Audio permissions. Ordinary previews stay offline.
export function monitor() {
  const active =
    location.hostname === 'uioverride-midwinter-express.steamscreensavers.host' ||
    homeFrame(location, window.parent !== window);
  const current = { ...silence, detail: new Float32Array(12) };
  let target = silence,
    deadline = 0,
    next = 0,
    busy = false,
    received = 0;
  let seq = 0;
  async function read() {
    busy = true;
    try {
      const response = await fetch('./bands.json?v=' + ++seq, {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(520),
      });
      if (!response.ok) throw Error(String(response.status));
      const data = await response.json();
      const parsed = decode(data);
      if (parsed) {
        target = parsed;
        deadline = performance.now() + 280;
      }
      if (MIDWINTER_METER && [0, 10, 75].includes(received)) {
        console.info(
          'Midwinter meter',
          received,
          response.status,
          !!parsed,
          Math.round(Date.now() - data[0])
        );
      }
      received++;
      next = performance.now() + (parsed?.level > 0.01 ? 28 : 95);
    } catch (e) {
      if (MIDWINTER_METER && seq <= 3) console.info('Midwinter meter unavailable', String(e));
      next = performance.now() + 3000;
    } finally {
      busy = false;
    }
  }
  let then = performance.now();
  return (now) => {
    if (active && !busy && now >= next && !document.hidden) read();
    if (now > deadline) target = silence;
    const dt = clamp((now - then) / 1000, 0.001, 0.2);
    then = now;
    for (const key in silence) {
      const tau =
        target[key] > current[key] ? (key === 'beat' ? 0.018 : 0.048) : key === 'beat' ? 0.089 : 0.2;
      current[key] += (target[key] - current[key]) * (1 - Math.exp(-dt / tau));
    }
    for (let i = 0; i < 12; i++) {
      const x = target.detail?.[i] ?? (i < 3 ? target.bass : i < 8 ? target.mid : target.high);
      const tau = x > current.detail[i] ? 0.033 : 0.112;
      current.detail[i] += (x - current.detail[i]) * (1 - Math.exp(-dt / tau));
    }
    return current;
  };
}
