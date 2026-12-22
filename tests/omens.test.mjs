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
