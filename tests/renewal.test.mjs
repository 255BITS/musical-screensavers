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
      'style_critic',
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
      if (group === 'response' || group === 'crossings') {
        assert.ok(run.spacing > 0 && run.gap > 0 && run.min_spacing > 0 && run.min_radius > 0, name);
      }
      assert.match(run.sha256, /^[0-9a-f]{64}$/);
    }
    if (winner !== 'gravity') {
      assert.ok(pick.score < fits.gravity.score, name);
      if (group === 'marks') {
        assert.ok(pick.valid <= 1.12 * fits.gravity.valid, name);
        assert.ok(pick.gap <= 1.04 * fits.gravity.gap, name);
        assert.ok(pick.spacing >= 0.85 * Math.min(1, fits.gravity.spacing), name);
        assert.ok(pick.spacing >= Math.min(0.5, fits.gravity.spacing), name);
        assert.ok(pick.gap <= Math.max(2, fits.gravity.gap), name);
      } else assert.ok(pick.valid < fits.gravity.valid, name);
      if (group === 'response' || group === 'crossings') {
        assert.ok(Math.abs(1 - pick.spacing) <= Math.abs(1 - fits.gravity.spacing) + 0.04, name);
        assert.ok(pick.gap <= 1.04 * fits.gravity.gap, name);
        assert.ok(pick.min_spacing >= 0.75 * fits.gravity.min_spacing, name);
        assert.ok(pick.min_radius >= 0.75 * fits.gravity.min_radius, name);
      }
    }
  }
  assert.deepEqual(totals, { motion: 106, points: 29, response: 2, crossings: 96, marks: 322 });
});
