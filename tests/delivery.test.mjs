import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, webcrypto } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { random } from '../src/random.js';
import { displayTicks } from '../training/attacks.mjs';
import { arrangements } from '../training/antiphon.mjs';

test('the same arrangement cannot cross a split with a different clock or meter', () => {
  const plan = arrangements();
  assert.deepEqual(
    plan.map(([part, , pieces]) => [part, pieces.length]),
    [
      ['train', 240],
      ['valid', 48],
      ['holdout', 48],
    ],
  );
  assert.equal(new Set(plan.flatMap(([, , pieces]) => pieces)).size, 336);
  for (const [, , pieces] of plan) {
    const modes = pieces.map((id) => id % 5);
    for (const solo of [0, 1, 2])
      assert.equal(modes.filter((mode) => mode === solo).length, pieces.length / 6);
    assert.equal(modes.filter((mode) => mode >= 3).length, pieces.length / 2);
  }
  // The first collision in the original rehearsal came 203 pieces into
  // training and only three pieces into validation.
  assert.throws(
    () =>
      arrangements([
        ['train', 73000, 240],
        ['valid', 74000, 48],
      ]),
    /Repeated piece 74018 in valid/,
  );
});

test('regular rehearsal reads exactly the original complete windows', () => {
  for (const fps of [24, 30, 60]) {
    const observed = [...displayTicks(431, fps, 0.23)];
    const expected = [];
    for (let f = 0; ; f++) {
      const t = (f + 0.23) / fps;
      const k = Math.floor((t * 24000) / 512) - 1;
      if (k >= 431) break;
      if (k >= 0) expected.push({ k, t, dt: 1 / fps });
    }
    assert.deepEqual(observed, expected);
  }
});

test('irregular rehearsal can miss or repeat readings but never sees the future', () => {
  for (const fps of [24, 30, 45, 60, 75]) {
    const play = () => [...displayTicks(1200, fps, 0.8, random(3139))];
    const trace = play();
    assert.deepEqual(play(), trace);
    assert.equal(trace.at(-1).k, 1199);
    for (const [i, { k, t, dt }] of trace.entries()) {
      assert.ok(k >= 0 && k < 1200 && ((k + 1) * 512) / 24000 <= t + 1e-12);
      assert.ok(t - ((k + 1) * 512) / 24000 <= 512 / 24000 + 0.018);
      assert.ok(dt > 0);
      if (i) {
        assert.ok(k >= trace[i - 1].k);
        assert.ok(Math.abs(t - trace[i - 1].t - dt) < 1e-12);
      }
    }
    if (fps >= 60) assert.ok(trace.some(({ k }, i) => k === trace[i - 1]?.k));
    if (fps <= 30) assert.ok(trace.some(({ k }, i) => i && k > trace[i - 1].k + 1));
  }
});

let release;
function editions() {
  if (release) return release;
  const out = mkdtempSync(join(tmpdir(), 'midwinter-'));
  try {
    execFileSync(process.execPath, ['tools/build.mjs', '--out=' + out]);
    const names = readdirSync(out).sort();
    const text = Object.fromEntries(names.map((name) => [name, readFileSync(join(out, name), 'utf8')]));
    return (release = { names, text, weights: names.find((name) => name.startsWith('weights-')) });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
const boot = (html) => html.match(/<script>([\s\S]+?)<\/script>/)[1];
const sha = (text) => createHash('sha256').update(text).digest();

test('one release build writes a small installed edition and a standalone one', () => {
  const { names, text, weights } = editions();
  assert.deepEqual(names, ['index.html', 'standalone.html', weights]);
  assert.equal(weights, 'weights-' + sha(text[weights]).toString('hex').slice(0, 16) + '.json');
  assert.ok(Buffer.byteLength(text[weights]) <= 32 * 1024 * 1024);
  assert.deepEqual(Object.keys(JSON.parse(text[weights])), [
    'models',
    'skins',
    'marks',
    'quills',
    'dark',
    'gait',
    'hand',
  ]);
  const index = text['index.html'],
    standalone = text['standalone.html'];
  // The program alone. Weights that slip into it are caught by the payload check below.
  assert.ok(Buffer.byteLength(index) < 2.75 * 1024 * 1024);
  assert.ok(index.includes(weights) && !standalone.includes(weights));
  assert.ok(standalone.includes(text[weights]) && !index.includes('"models":'));
  // The program, and not a table of weights that one string holds.
  const payload = (html) =>
    boot(html)
      .match(/"[^"\\]{100000,}"/g)
      .filter((s) => !text[weights].includes(s));
  assert.equal(payload(index).length, 1);
  assert.deepEqual(payload(index), payload(standalone));
  for (const html of [index, standalone]) {
    const head = html.slice(0, 1024);
    assert.ok(head.includes('<meta name="framework-home" content="midwinter-v1">'));
    assert.ok(head.includes('<meta name="framework-music" content="visuals-v1">'));
    assert.ok(html.includes("connect-src 'self';"));
    assert.ok(html.includes("script-src 'sha256-" + sha(boot(html)).toString('base64') + "'"));
  }
});

// Run the real starter script against a stand-in document and network.
function start(html, replies = [], subtle = webcrypto.subtle) {
  const run = { viewers: [], requests: [], waits: [], notices: [], notice: null };
  const entry = { dataset: { playerOrigin: 'https://player.example' } };
  const done = new Promise((resolve) => {
    const document = {
      currentScript: entry,
      createElement: () => ({
        dataset: {},
        style: {},
        setAttribute() {},
        remove() {
          if (run.notice === this) run.notice = null;
        },
      }),
      head: {
        appendChild(node) {
          run.viewers.push(node);
          resolve();
        },
      },
      body: {
        appendChild(node) {
          run.notices.push(node.textContent);
          run.notice = node;
        },
      },
    };
    runInNewContext(boot(html), {
      document,
      crypto: { subtle },
      TextDecoder,
      AbortSignal,
      console: { warn() {} },
      setTimeout: (next, delay) => {
        run.waits.push(delay);
        queueMicrotask(next);
      },
      fetch: async (url, options) => {
        run.requests.push([url, options.cache]);
        const body = replies[Math.min(run.requests.length, replies.length) - 1];
        if (body === undefined) return { ok: false, status: 404 };
        return { ok: true, arrayBuffer: async () => new TextEncoder().encode(body).buffer };
      },
    });
  });
  return Object.assign(run, { done });
}

test('the standalone edition still starts before the next script runs', () => {
  const { text, weights } = editions();
  const run = start(text['standalone.html']);
  assert.equal(run.viewers.length, 1);
  assert.equal(run.requests.length, 0);
  assert.equal(JSON.stringify(run.viewers[0].tables), text[weights]);
  assert.equal(run.viewers[0].dataset.playerOrigin, 'https://player.example');
});

test('the installed edition retries, explains a missing file and then recovers', async () => {
  const { text, weights } = editions();
  const good = text[weights];
  const run = start(text['index.html'], [undefined, undefined, undefined, undefined, undefined, good]);
  assert.equal(run.viewers.length, 0);
  await run.done;
  assert.deepEqual(run.requests[0], ['./' + weights, 'default']);
  assert.deepEqual(run.requests[5], ['./' + weights, 'reload']);
  assert.deepEqual(run.waits, [250, 750, 2000, 10000, 10000]);
  assert.equal(run.notices.length, 1);
  assert.match(run.notices[0], /could not load/);
  assert.equal(run.notice, null);
  assert.equal(JSON.stringify(run.viewers[0].tables), good);
  assert.equal(run.viewers[0].dataset.playerOrigin, 'https://player.example');
  const viewer = run.viewers[0].textContent;
  assert.ok(text['index.html'].includes("'sha256-" + sha(viewer).toString('base64') + "'"));
});

test('the installed edition refuses damaged weights', async () => {
  const { text, weights } = editions();
  const good = text[weights];
  // Same length and still valid JSON, so only the digest can tell.
  const changed = good.replace('"models":', '"modelz":');
  for (const bad of [good.slice(0, -1), changed]) {
    const run = start(text['index.html'], [bad, good]);
    await run.done;
    assert.equal(run.requests.length, 2);
  }
  // Without crypto.subtle the length and shape are still checked.
  for (const bad of [good.slice(0, -1), changed]) {
    const run = start(text['index.html'], [bad, good], null);
    await run.done;
    assert.equal(run.requests.length, 2);
  }
});
