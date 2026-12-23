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

// The next big moments of the song, from the player that already holds them:
// [now, epoch, [at, size, turn, theme, times], ...]. See bazzite/foresight.py in
// Framework Home. Other players and games have none, and the file is missing.
export function decodeAhead(record, now = Date.now()) {
  if (!Array.isArray(record) || record.length > 10 || !record.slice(0, 2).every(Number.isSafeInteger)) return [];
  // While it promises something the helper repeats it every two seconds.
  if (Math.abs(now - record[0]) > 5000) return [];
  const moments = [];
  for (const row of record.slice(2)) {
    if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isSafeInteger)) return [];
    const [at, size, turn, theme, times] = row;
    if (at < now + 60000) moments.push({ at, size, turn, theme, times });
  }
  // Themes are numbered anew when this changes. Hidden, as it is not a moment.
  return Object.defineProperty(moments, 'epoch', { value: record[1] });
}

// The Bazzite launcher serves this same file in a sandboxed TV frame. Its
// per-launch path is also the only directory where it exposes the meter.
export function homeFrame(url, framed) {
  return (
    framed && url.origin === 'http://127.0.0.2:18757' && /^\/[a-f0-9]{48}\/index\.html$/.test(url.pathname)
  );
}

export const steamViewer = (url) => url.hostname === 'uioverride-midwinter-express.steamscreensavers.host';

// Steam may start a second viewer over Framework Home. Only that Steam
// origin can consult this short lease, once at startup. Missing and
// expired files both leave the calendar in charge.
export async function playing() {
  try {
    const response = await fetch('./playing.json', {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(1200),
    });
    if (!response.ok) return false;
    const expiry = await response.json();
    const left = expiry - Date.now();
    return Number.isSafeInteger(expiry) && left > 0 && left <= 5000;
  } catch {
    return false;
  }
}

export function follow(from, to, dt, fine, beat) {
  const tau = fine ? (to > from ? 0.033 : 0.112) : to > from ? (beat ? 0.018 : 0.048) : beat ? 0.089 : 0.2;
  return from + (to - from) * (1 - Math.exp(-dt / tau));
}

// A running helper refreshes the timestamp at least twice a second while it
// is read. An old record that stays old means nobody is writing it.
const STALE_AGE = 3000,
  STALE_FOR = 6000;

function helperHint() {
  const hint = document.createElement('div');
  hint.textContent = 'Audio helper not running';
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-hidden', 'false');
  hint.style.cssText =
    'position:fixed;right:2vmin;bottom:2vmin;z-index:10;pointer-events:none;padding:.4em .8em;' +
    'border-radius:.5em;background:#030918b3;color:#dce6f5;font:max(13px,1.7vmin) system-ui,sans-serif;' +
    'opacity:0;transition:opacity 1.5s';
  document.body.appendChild(hint);
  void hint.offsetWidth; // Settle the transparent style so the change below fades.
  hint.style.opacity = '.8';
  return hint;
}

// No microphone or Web Audio permissions. Ordinary previews stay offline.
export function monitor(mode) {
  const home = homeFrame(location, window.parent !== window);
  const active = steamViewer(location) || home;
  const current = { ...silence, detail: new Float32Array(12) };
  let target = silence,
    deadline = 0,
    next = 0,
    busy = false,
    received = 0;
  let seq = 0,
    failures = 0,
    staleSince = null,
    staleSeen = 0,
    hint = null;
  function forget() {
    staleSince = null;
    hint?.remove();
    hint = null;
  }
  function watch(data) {
    // Well formed at its own timestamp, whatever its age.
    if (!decode(data, data?.[0])) return;
    if (Date.now() - data[0] <= STALE_AGE) return forget();
    const t = performance.now();
    // A pause in reading (hidden page, sleeping machine) starts the count again.
    if (staleSince === null || t - staleSeen > 1500) staleSince = t;
    staleSeen = t;
    if (!hint && t - staleSince > STALE_FOR) hint = helperHint();
  }
  async function read() {
    busy = true;
    const started = performance.now();
    try {
      const mark = home && mode.musicOnly ? '&music=1' : '';
      const response = await fetch('./bands.json?v=' + ++seq + mark, {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(520),
      });
      if (!response.ok) throw Error(String(response.status));
      const data = await response.json();
      failures = 0;
      watch(data);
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
      if (parsed && received > 20 && !asking && started >= ask) look(started);
      // Count the round trip as part of the interval. At 30 Hz a 6 ms
      // read would otherwise leave a whole extra frame between attacks.
      next = started + (parsed?.level > 0.01 ? 26 : 44);
    } catch (e) {
      if (MIDWINTER_METER && seq <= 3) console.info('Midwinter meter unavailable', String(e));
      // Retry a single bad read at once, then back off. Counting from the start
      // of the read keeps even timed-out requests no more than 3 s apart.
      const wait = Math.min(3000, 50 * 2 ** failures++);
      next = started + wait;
      // A file that stays unreadable is an optional helper that is not installed.
      if (wait >= 1000) forget();
    } finally {
      busy = false;
    }
  }
  // The next moments change a few times a minute. Ask twice a second, once the
  // levels run and just after a read, and seldom where there is no such helper.
  let moments = [],
    ask = 0,
    asking = false,
    asked = 0,
    absent = 0,
    heard = 0;
  async function look(now) {
    asking = true;
    try {
      const response = await fetch('./ahead.json?v=' + ++asked, {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(520),
      });
      if (!response.ok) throw Error(String(response.status));
      moments = decodeAhead(await response.json());
      heard = performance.now();
      absent = 0;
    } catch {
      absent++;
    } finally {
      ask = now + Math.min(15000, 480 * 2 ** absent);
      asking = false;
    }
  }
  Object.defineProperty(current, 'ahead', {
    get() {
      const now = Date.now();
      for (const x of moments) x.until = (x.at - now) / 1000;
      return moments;
    },
  });
  let then = performance.now();
  // Never serialize a second set of raw levels in the player protocol.
  // The score, motion and camera still see the normal meter followers.
  Object.defineProperty(current, 'packet', { get: () => target });
  function poll(now, lead = 0) {
    if (active && !busy && now + lead >= next && !document.hidden) read();
  }
  function listen(now) {
    poll(now);
    if (moments.length && now - heard > 4000) moments = [];
    if (now > deadline) target = silence;
    const dt = clamp((now - then) / 1000, 0.001, 0.2);
    then = now;
    for (const key in silence) {
      current[key] = follow(current[key], target[key], dt, false, key === 'beat');
    }
    for (let i = 0; i < 12; i++) {
      const x = target.detail?.[i] ?? (i < 3 ? target.bass : i < 8 ? target.mid : target.high);
      current.detail[i] = follow(current.detail[i], x, dt, true, false);
    }
    return current;
  }
  Object.defineProperty(listen, 'stale', { get: () => hint !== null });
  // At 30 fps on a 60 Hz display, move the read to the spare animation
  // frame. The response can already be waiting when the picture starts.
  listen.prefetch = (now, until) => {
    if (until > 0 && until <= 19) poll(now, Math.min(10, until));
  };
  return listen;
}
