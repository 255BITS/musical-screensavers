/* global MIDWINTER_SOURCE, MIDWINTER_TABLES, MIDWINTER_FILE, MIDWINTER_BYTES */
import { inflateSync } from 'three/addons/libs/fflate.module.js';
import { decodePairs } from './digits.js';

// Both scripts are authorized by their exact CSP digests. The standalone
// edition carries its tables and loads synchronously, so a player adapter
// immediately following this code can call connect(). The installed edition
// reads the same tables from a sibling file named after their digest.
// Hand the tables to the viewer by reference, never as executable text.
const entry = document.currentScript;
function run(tables) {
  const application = document.createElement('script');
  if (entry.dataset.playerOrigin) application.dataset.playerOrigin = entry.dataset.playerOrigin;
  application.textContent = new TextDecoder().decode(inflateSync(decodePairs(MIDWINTER_SOURCE)));
  application.tables = tables;
  document.head.appendChild(application);
  application.remove();
}

async function download(attempt) {
  const response = await fetch('./' + MIDWINTER_FILE, {
    // A retry must not be answered by the response that just failed.
    cache: attempt ? 'reload' : 'default',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error('Status ' + response.status);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== MIDWINTER_BYTES) throw Error('Wrong length');
  if (crypto.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hex = Array.from(hash.subarray(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
    if (MIDWINTER_FILE !== 'weights-' + hex + '.json') throw Error('Wrong digest');
  }
  const tables = JSON.parse(new TextDecoder().decode(bytes));
  for (const name of ['models', 'skins', 'marks', 'quills', 'dark']) {
    const group = tables?.[name];
    if (!group || typeof group !== 'object' || !Object.keys(group).length) throw Error('Wrong shape');
  }
  return tables;
}

async function load() {
  const delays = [250, 750, 2000];
  let notice, tables;
  for (let attempt = 0; !tables; attempt++) {
    try {
      tables = await download(attempt);
    } catch (error) {
      console.warn('Midwinter Express weights unavailable', String(error));
      if (attempt >= delays.length && !notice) {
        notice = document.createElement('p');
        notice.setAttribute('role', 'alert');
        notice.style.cssText =
          'position:fixed;inset:0;margin:auto;height:max-content;padding:8vmin;' +
          'text-align:center;color:#eee6d2;font:4vmin/1.5 sans-serif';
        notice.textContent = 'Midwinter Express could not load its artwork file. Trying again…';
        document.body.appendChild(notice);
      }
      await new Promise((resolve) => setTimeout(resolve, delays[attempt] ?? 10000));
    }
  }
  notice?.remove();
  run(tables);
}

if (MIDWINTER_FILE) load();
else run(MIDWINTER_TABLES);
