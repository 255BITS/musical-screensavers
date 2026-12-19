// The two split interfaces, the presence of Felt and the choice of clock
// all matter. Reject an accidental change to the comparison before replay.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { replicatedChange } from './attack-score.mjs';

const commits = {
  20: '03ab6ad137bbc519f9ebe3217d55690718a15888',
  21: 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8',
};

function verified(folder, name) {
  const header = JSON.parse(readFileSync(folder + '/' + name + '.json'));
  assert.equal(header.name, name);
  const bytes = readFileSync(folder + '/' + name + '.pgn');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), header.sha256, folder);
  return header;
}

export function checkTrial(h, version, seed, steps, dir) {
  const expected = {
    seed,
    steps,
    batch: 64,
    pack: 4,
    temporal: 3.2,
    z_dim: 6,
    condition_scale: 0.73,
    recipe: 'unified_v' + version,
    particlegan: commits[version],
    interface: 'both',
    sampling: 'attack-pairs',
  };
  for (const [k, v] of Object.entries(expected)) assert.equal(h[k], v, dir + ' ' + k);
  assert.equal(h.coupling, undefined, 'Use the native bank');
  assert.equal(h.validation.length, steps / 100, dir);
  h.validation.forEach(([at, error], j) => {
    assert.equal(at, (j + 1) * 100, dir);
    assert.ok(Number.isFinite(error) && error > 0, dir);
  });
  const choice = h.validation.reduce((a, b) => (b[1] < a[1] ? b : a));
  assert.equal(choice[0], h.selected, dir);
}

export function compareSeeds(root, check, longer = false) {
  const felt = verified('models', 'felt');
  console.log('Felt', felt.sha256);
  const released = verified('models', 'hammer');
  const production = check('models', 30, 'models');
  const rows = [];
  function score({ arrangements, offbeat }) {
    const total = (key) => arrangements.reduce((a, b) => a + b[key], 0);
    const hit = total('hit'),
      extra = total('extra'),
      notes = total('notes');
    return { notes, hit, extra, offbeat, f1: (2 * hit) / (hit + notes + extra) };
  }
  function replay(version, seed, long = false) {
    const dir = root + '/' + (long ? 'long' : 'v' + version) + '-' + seed;
    const steps = long ? 19600 : 4900;
    const h = verified(dir, 'hammer');
    checkTrial(h, version, seed, steps, dir);
    const observations = check(dir, 30, 'models');
    rows.push({
      version,
      steps,
      seed,
      validation: h.validation.find(([step]) => step === h.selected)[1],
      w1: h.holdout.w1,
      selected: h.selected,
      sha256: h.sha256,
      ...score(observations),
    });
    return observations.arrangements;
  }
  // Seed zero motivated this study. Keep it out of the replication.
  const pairs = Array.from({ length: 8 }, (_, i) => {
    const seed = i + 1;
    return { seed, before: replay(longer ? 21 : 20, seed), after: replay(21, seed, longer) };
  });
  const [change, low, high] = replicatedChange(pairs);
  const player = { hammer: released.sha256, felt: felt.sha256, ...score(production) };
  console.log('Paired seeds', JSON.stringify({ player, rows, change, low, high }));
}
