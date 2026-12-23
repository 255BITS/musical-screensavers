// The rare set pieces wait for a peak in the music. They must also begin in
// the release build, where the switch that the QA films use does not exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (qa) => {
  const { outputFiles } = await build({
    stdin: { contents: "export { omens } from './src/radio/dream.js';", resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: 'esm',
    define: { MIDWINTER_QA: String(qa), MIDWINTER_METER: 'false' },
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
};

// Three minutes with a hard beat every half second. How many set pieces begin?
function count(omens, options) {
  const punch = [0, 0, 0, 0];
  const w = { uniforms: {}, simulations: [], meter: { response: { punch } } };
  const omen = omens(w, options);
  for (let i = 0; i < 180 * 30; i++) {
    punch.fill(i % 15 ? 0 : 1);
    for (const step of w.simulations) step(1 / 30);
  }
  return omen.value.z;
}

test('rare set pieces begin on peaks in the release build', async () => {
  const { omens } = await load(false);
  const seen = count(omens);
  assert.ok(seen >= 3 && seen <= 7, `${seen} in three minutes`);
  assert.equal(count(omens, { ready: () => false }), 0);
});

test('the release build ignores the switch of the QA films', async () => {
  const { omens } = await load(false);
  globalThis.midwinterOmen = false;
  try {
    assert.ok(count(omens) >= 3);
    assert.equal(count((await load(true)).omens), 0);
  } finally {
    delete globalThis.midwinterOmen;
  }
});

// When does the first set piece after `from` seconds begin, if a grand moment
// lands at `hit` and the player sees 30 s ahead?
function begins(omens, hit, grand = true) {
  const punch = [0, 0, 0, 0];
  const w = { uniforms: {}, simulations: [], meter: { response: { punch } } };
  const omen = omens(w, { rest: 20, first: 20 });
  for (let i = 0; i < 90 * 30; i++) {
    const t = i / 30,
      until = hit - t,
      known = until > 0 && until < 30;
    // A peak every half second, so the piece starts as soon as it may.
    punch.fill(i % 15 ? 0 : 1);
    w.foresight = {
      until: known ? until : Infinity,
      grandUntil: known && grand ? until : Infinity,
      grand: known && grand,
      force: 1.3,
      times: 0,
    };
    for (const step of w.simulations) step(1 / 30);
    if (omen.value.z) return t;
  }
}

test('a set piece that is due waits for a grand moment, but not for long', async () => {
  const { omens } = await load(false);
  const free = begins(omens, 1000);
  assert.ok(free >= 20 && free < 22, `${free}`);
  // Begins so that it is complete as the moment comes.
  assert.ok(Math.abs(begins(omens, 35) - (35 - 1.6)) < 0.1);
  // Too far off to be worth it, or nothing special.
  assert.ok(Math.abs(begins(omens, 60) - free) < 0.1);
  assert.ok(begins(omens, 35, false) < 22);
});
