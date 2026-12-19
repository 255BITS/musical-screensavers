import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const reports = JSON.parse(readFileSync('training/renewal.json'));
const alphabet = JSON.parse(readFileSync('models/letterpress/marks.json'));

test('every Gravity generator has a decision and its intact winner is installed', () => {
  const totals = { motion: 0, points: 0, response: 0, crossings: 0, marks: 0 };
  for (const [name, { group, winner, fits }] of Object.entries(reports)) {
    totals[group]++;
    const meta = group === 'marks' ? alphabet[name] : JSON.parse(readFileSync('models/' + name + '.json'));
    const pick = fits[winner];
    assert.equal(meta.name, name);
    for (const field of [
      'steps',
      'selected',
      'sha256',
      'recipe',
      'z_dim',
      'activation',
      'distance',
      'temporal',
      'pack',
      'interface',
      'critic_view',
      'coupling',
      'phase_critic',
      'balance_rate',
      'critic',
      'condition_scale',
    ]) {
      assert.equal(pick[field], meta[field], name + ' ' + field);
    }
    assert.equal(pick.valid, new Map(meta.validation).get(meta.selected), name);
    assert.equal(pick.test, meta.holdout_w1[1], name);
    for (const [trial, run] of Object.entries(fits)) {
      assert.equal(run.recipe, trial === 'gravity' ? 'unified_v20' : 'unified_v21', name);
      assert.ok(
        run.score > 0 && run.valid > 0 && run.test > 0 && run.selected > 0 && run.selected <= run.steps,
        name
      );
      assert.match(run.sha256, /^[0-9a-f]{64}$/);
    }
    if (winner !== 'gravity') {
      assert.ok(pick.score < fits.gravity.score, name);
      if (group !== 'marks') assert.ok(pick.valid < fits.gravity.valid, name);
    }
  }
  assert.deepEqual(totals, { motion: 106, points: 29, response: 2, crossings: 96, marks: 322 });
});
