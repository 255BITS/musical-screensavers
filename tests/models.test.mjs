import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { catalog, seasonalModels } from '../src/holidays/catalog.js';
import { emblems, painters, radioModels, fields, responseModels, wonders } from '../src/radio/catalog.js';
import {
  pens,
  trails,
  cardPens,
  surfaces,
  gestures,
  displacement,
  releases,
  pickups,
} from '../src/transport/materials.js';
import { tuning } from '../src/radio/overtones.js';
import { passageModels } from '../src/transitions/direction.js';
import { generate } from '../src/particle.js';
import { packModel } from '../tools/weights.mjs';
import { unpackModel } from '../src/weights.js';
import { unpackGlass } from '../src/radio/nave-glass.js';

const ledger = JSON.parse(readFileSync('training/renewal.json'));
const names = readdirSync('models')
  .filter((f) => f.endsWith('.json'))
  .map((n) => n.slice(0, -5))
  .filter((n) => !painters.includes(n));
test('painters that run on the graphics card come with their record', () => {
  for (const name of painters) {
    const bytes = readFileSync('models/' + name + '.bin'),
      info = JSON.parse(readFileSync('models/' + name + '.json'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
    assert.equal(info.recipe, name === 'nave-glass' ? 'unified_v21' : 'unified_v22');
    assert.ok(bytes.length < 1.5e6);
  }
  const net = unpackGlass(new Uint8Array(readFileSync('models/nave-glass.bin')));
  assert.equal(net.count, 1024);
  assert.equal(net.convs.at(-1).rows, 4);
  assert.ok(net.kin.every((k) => k < net.count));
});
test('all screen generators have matching weights and training records', () => {
  const files = readdirSync('models')
    .filter((f) => f.endsWith('.pgn'))
    .map((f) => f.slice(0, -4));
  assert.equal(names.length, 175 + pens.length);
  assert.equal(new Set(trails).size, 10);
  assert.ok(names.includes('counterpoint') && names.includes('calligraphy'));
  assert.equal(new Set(seasonalModels).size, 25);
  assert.equal(new Set(radioModels).size, 79);
  for (const name of [
    ...seasonalModels,
    ...Object.values(emblems),
    ...radioModels,
    ...responseModels,
    ...Object.keys(tuning),
    ...passageModels,
    ...pens,
  ])
    assert.ok(names.includes(name), name);
  assert.deepEqual(files.sort(), [...names].sort());
  assert.equal(
    names.filter((name) => JSON.parse(readFileSync('models/' + name + '.json')).out_dim).length,
    146 + pens.length
  );
});
// Steps and latent widths of the published calendar fits before the
// grouped discriminator. The comparison log must include each baseline.
const calendar = new Map();
for (const [steps, width, keys] of [
  [4200, 8, 'musicbox courtship woodchuck midnight equinox'],
  [4000, 8, 'overture verse mischief'],
  [2400, 6, 'express drowse veil frost swell flame village'],
  [4000, 6, 'vantage carillon filament bough'],
  [3200, 6, 'flight cadence kindle lace draft carousel plumage'],
  [3200, 8, 'skyline confetti streamer gilt meadow monarch catkin burrow pelt nectar lantern cascade petal'],
]) {
  for (const key of keys.split(' ')) calendar.set(key, { steps, width });
}

function galleryBudget(name, grouped) {
  if (calendar.has(name)) return grouped ? 1600 : calendar.get(name).steps;
  const newModel =
    Object.hasOwn(emblems, name) || ['fins', 'interference', 'plasma', 'quartz'].includes(name);
  if (grouped) return newModel ? 2400 : 1600;
  return newModel ? 4800 : fields.includes(name) ? 3200 : 3800;
}

test('the full gallery retains its paired baselines and selects by coverage, spacing and validation', () => {
  const records = (source) =>
    readFileSync('training/' + source + '.txt', 'utf8')
      .trim()
      .split('\n')
      .slice(1);
  const baselines = new Map();
  for (const source of ['music', 'reef', 'afterimages']) {
    for (const row of records(source + '-widths')) {
      const [name, ...columns] = row.split(/\s+/);
      const [width, ...stats] = columns.map(Number);
      assert.ok(radioModels.includes(name) && [6, 8].includes(width) && !baselines.has(name), name);
      assert.ok(stats.length === 8 && stats.every((n) => Number.isFinite(n) && n > 0), name);
      baselines.set(name, { width, test: stats[width === 6 ? 0 : 4] });
    }
  }
  // The scenes built on an illusion came after the published trials.
  const gallery = radioModels.filter((n) => !wonders.includes(n));
  assert.deepEqual([...baselines.keys()].sort(), gallery.slice().sort());
  const listeners = new Set([
    ...gallery.filter((n) => !fields.includes(n)),
    ...Object.keys(catalog),
    'overture',
    'vantage',
    'mischief',
    'carillon',
    'verse',
  ]);
  assert.equal(listeners.size, 55);
  for (const performance of ['listening', 'listening-score', 'listening-reef']) {
    const rows = records(performance);
    assert.equal(rows.length, listeners.size);
    const seen = new Set();
    for (const row of rows) {
      const [name, ...values] = row.split(/\s+/);
      const [width, alignment, shuffled, mean, spread, deviation] = values.map(Number);
      const meta = ledger[name].fits.gravity;
      assert.equal(width, meta.z_dim, name);
      assert.ok(alignment > 0.6 && alignment > Math.abs(shuffled) + 0.4, name + ' lost the cue');
      assert.ok(mean > 0 && mean < 0.21 && deviation > 0 && deviation < 0.16, name);
      assert.ok(spread > 0.75 && spread < 1.25, name + ' lost its range of movement');
      seen.add(name);
    }
    assert.deepEqual(seen, listeners);
  }
  const trials = new Map();
  for (const [file, expected] of [
    ['gallery', baselines],
    ['calendar', calendar],
  ]) {
    for (const row of records(file + '-trials')) {
      const [name, method, pick, ...values] = row.split(/\s+/);
      assert.ok(expected.has(name), name);
      const [width, steps, valid, test, gap, offset, spacing, rank, match, mean, spread, score] =
        values.map(Number);
      assert.equal(values.length, 12, name);
      assert.ok(
        [width, steps, valid, test, gap, offset, spacing, rank, score].every(
          (x) => Number.isFinite(x) && x > 0
        ),
        name
      );
      assert.equal(steps, galleryBudget(name, method !== 'previous'), name);
      assert.ok(['-', 'ship'].includes(pick));
      assert.ok(Math.abs(rank - (valid * gap) / Math.min(1, spacing) ** 0.35) < 0.00042, name);
      if (listeners.has(name)) {
        assert.ok(match > 0 && match <= 1 && mean > 0 && spread > 0, name);
        assert.ok(
          Math.abs(score - (rank + 0.55 * mean + 0.35 * spread + 0.24 * (1 - match))) < 0.00002,
          name
        );
      } else {
        assert.deepEqual(values.slice(8, 11), ['-', '-', '-'], name);
        assert.ok(Math.abs(score - rank) < 0.000006, name);
      }
      if (!trials.has(name)) trials.set(name, []);
      trials.get(name).push({ method, pick, width, steps, valid, test, gap, spacing, rank, score });
    }
  }
  assert.deepEqual(new Set(trials.keys()), new Set([...gallery, ...calendar.keys()]));
  for (const [name, entries] of trials) {
    const old = entries[0];
    const previous = baselines.get(name) ?? calendar.get(name);
    const pair = (method) => [
      [method, 6],
      [method, 8],
    ];
    const second = ['orrery', 'rings', 'dunes', 'pendulum', 'mosaic', 'musicbox', 'courtship'].includes(name)
      ? pair('forte')
      : ['flight', 'kindle', 'cadence'].includes(name)
        ? [...pair('moments'), ...pair('octet')]
        : [];
    assert.deepEqual(
      entries.map((e) => [e.method, e.width]),
      [
        ['previous', previous.width],
        ...pair('neighbors'),
        ...(listeners.has(name) ? pair('cross') : []),
        ...second,
        ...(name === 'flight' ? ['curves', 'accord', 'arcs', 'chords'].flatMap(pair) : []),
        ...(['flight', 'kindle'].includes(name) ? [...pair('slender'), ...pair('filament')] : []),
      ],
      name
    );
    if (baselines.has(name)) assert.equal(old.test, previous.test, name);
    assert.equal(entries.filter((e) => e.pick === 'ship').length, 1, name);
    const selected = entries.find((e) => e.pick === 'ship');
    if (selected !== old) {
      assert.ok(selected.valid < old.valid && selected.rank < old.rank, name);
      assert.ok(Math.abs(1 - selected.spacing) < Math.abs(1 - old.spacing), name);
      assert.ok(selected.gap <= 1.02 * old.gap + 0.0011, name);
    }
    // The audit prints gap and spacing to three places. Require the
    // winner to beat every unambiguously eligible alternative.
    const eligible = entries.filter(
      (e) =>
        e === old ||
        (e.valid < old.valid &&
          e.rank < old.rank &&
          Math.abs(1 - e.spacing) < Math.abs(1 - old.spacing) &&
          e.gap <= old.gap * 1.02 - 0.0011)
    );
    assert.ok(
      eligible.every((e) => e.score >= selected.score),
      name
    );
    const meta = ledger[name].fits.gravity;
    assert.equal(meta.z_dim, selected.width, name);
    assert.equal(meta.steps, selected.steps, name);
    assert.equal(meta.activation, selected === old ? undefined : 'tanh', name);
    assert.equal(meta.critic, selected === old ? undefined : selected.method, name);
    assert.ok(Math.abs(meta.test - selected.test) < 0.0000051, name);
    assert.ok(Math.abs(meta.valid - selected.valid) < 0.0000051, name);
  }
});
test('model format is checked', () => {
  assert.throws(() => generate(new Uint8Array(8192)), /Invalid/);
});
for (const name of names)
  test(name + ' matches PyTorch and improves on initialization', () => {
    const bytes = readFileSync('models/' + name + '.pgn');
    const info = JSON.parse(readFileSync('models/' + name + '.json'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
    const attack = Object.hasOwn(tuning, name);
    const modern = info.particlegan === 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8';
    assert.equal(info.recipe, modern ? 'unified_v21' : 'unified_v20');
    assert.ok(info.gan_prior_shift > 0);
    assert.equal(info.name, name);
    if (!modern) assert.equal(info.particlegan, '03ab6ad137bbc519f9ebe3217d55690718a15888');
    assert.equal(info.holdout_w1.length, 2);
    assert.ok(!Object.keys(info).some((key) => key.includes('refine')));
    const [untrained, gan] = info.holdout_w1;
    assert.ok(gan > 0 && gan < untrained * 0.7);
    assert.ok(info.validation.some(([step]) => step === info.selected));
    assert.equal(info.validation.at(-1)[0], info.steps);
    assert.equal(info.batch, 64);
    const lettering = pens.includes(name);
    const compact =
      attack ||
      lettering ||
      passageModels.includes(name) ||
      ['legato', 'undertow', 'counterpoint', 'calligraphy'].includes(name);
    assert.equal(info.count, compact ? 384 : info.out_dim ? 1536 : 2048);
    assert.equal(
      info.hidden,
      info.out_dim && !lettering && !attack && !['counterpoint', 'calligraphy'].includes(name) ? 48 : 32
    );
    if (!info.out_dim) {
      assert.equal(info.prior_sigma, 0);
      assert.ok(gan <= 0.022);
      assert.equal(info.sampling, 'stratified');
      if (
        [
          'crystal',
          'ribbon',
          'sparks',
          'dove',
          'sleigh',
          'stocking',
          'carol',
          'sunrise',
          'heart',
          'sunburst',
        ].includes(name)
      )
        assert.equal(info.recipe_options.rhbi_thermal_tau, 0.021);
      if (['dial', 'butterfly', 'bolt', 'bubbles'].includes(name))
        assert.equal(info.recipe_options.rhbi_thermal_tau, 0.00525);
    } else {
      assert.ok([8, 12].includes(info.out_dim));
      if (compact) {
        const sequence = ![
          'pace',
          'segue',
          'relay',
          'hairline',
          'glaze',
          'lightwell',
          'meniscus',
          'gesso',
          'felt',
          'soundboard',
        ].includes(name);
        assert.equal(info.condition_dim, 16);
        assert.equal(info.condition.length, 16);
        assert.equal(info.out_dim, name === 'segue' ? 12 : 8);
        assert.equal(
          info.sampling,
          {
            hammer: 'attack-pairs',
            antiphon: 'ensemble-attacks',
            tremolo: 'string-pressure',
            felt: 'scored-attacks',
            soundboard: 'scene-travel-times',
            drumhead: 'generated-strikes',
            bowed: 'generated-strikes',
            brushwire: 'generated-strikes',
            pace: 'rendered-coverage',
            relay: 'rendered-light',
            legato: 'score-history',
            undertow: 'score-history',
            counterpoint: 'scene-music-anchors',
            calligraphy: 'scene-music-anchors',
            hairline: 'learned-strokes',
            lightwell: 'rendered-crops',
            glaze: 'incident-light',
            swash: 'musical-baselines',
            rubato: 'song-phrasing',
            moonglade: 'musical-reflection',
            silkweed: 'tidal-filaments',
            dewfall: 'surface-impacts',
            crosslight: 'transition-ink',
            ...Object.fromEntries(
              Object.values(gestures).flatMap(([a, b, w]) => [
                [a, 'letter-arrival'],
                [b, 'letter-departure'],
                [w, 'letter-wake'],
              ])
            ),
            ripcord: 'letter-wake',
            stylus: 'musical-engraving',
            ...Object.fromEntries(Object.keys(pickups).map((n) => [n, 'engraved-strikes'])),
            ligature: 'generated-letter-pairs',
            meniscus: 'fine-exposure',
            gesso: 'measured-ink-contrast',
            binding: 'generated-word-motion',
            ...Object.fromEntries(
              [...Object.values(displacement), 'resonance'].map((n) => [n, 'generated-ink-momentum'])
            ),
            ...Object.fromEntries(Object.values(releases).map((n) => [n, 'letter-impacts'])),
            ...Object.fromEntries(surfaces.map((id) => [id, 'reflected-ink'])),
            ...Object.fromEntries(cardPens.map((id) => [id, 'holiday-ink'])),
            ...Object.fromEntries(trails.map((id) => [id, 'musical-trails'])),
          }[name] ?? 'scene-pairs'
        );
        assert.ok([6, 8].includes(info.z_dim));
        if (attack) {
          assert.equal(info.condition_scale, tuning[name]);
          assert.ok(info.steps >= 4000 && info.steps % 100 === 0);
          assert.equal(
            new Map(info.validation).get(info.selected),
            Math.min(...info.validation.map(([, v]) => v))
          );
          assert.ok(info.holdout.center_alignment > 0.8);
        } else if (lettering) {
          assert.ok(info.condition_scale > 0 && info.condition_scale <= 1);
          assert.ok(info.steps >= 4000 && info.steps % 100 === 0);
          assert.equal(
            new Map(info.validation).get(info.selected),
            Math.min(...info.validation.map(([, n]) => n)),
            name
          );
          assert.ok(gan < untrained * 0.2, name);
          assert.ok(info.holdout.center_alignment > 0.87, name);
          if (sequence) assert.ok(info.holdout.velocity_error < 0.34, name);
        } else {
          assert.ok([5000, 8200].includes(ledger[name].fits.gravity.steps));
          assert.ok(info.steps >= ledger[name].fits.gravity.steps && info.steps % 100 === 0);
        }
        assert.ok([4, 8].includes(info.pack));
        assert.equal(info.temporal > 0, sequence);
        const h = info.holdout;
        assert.ok(h.aligned > 0.58 && h.center_alignment > 0.77 && Math.abs(h.shuffled) < 0.05);
        assert.ok(h.center_error < 0.13 && h.spread_error < 0.12 && Math.abs(h.variation - 1) < 0.15);
        if (sequence) assert.ok(h.velocity_error < 0.56 && Math.abs(h.speed_ratio - 1) < 0.16);
        assert.throws(() => generate(bytes), /condition/);
      } else if (responseModels.includes(name)) {
        assert.equal(info.condition_dim, 16);
        assert.equal(info.condition.length, 16);
        assert.equal(info.out_dim, 8);
        assert.equal(info.sampling, 'measured-audio');
        assert.ok([6, 8].includes(info.z_dim));
        assert.equal(ledger[name].fits.gravity.steps, 6000);
        assert.ok(info.steps >= 6000 && info.steps % 100 === 0);
        assert.equal(info.pack, 8);
        assert.equal(info.distance, false);
        const { aligned, shuffled, variation, expected, center_error } = info.holdout;
        assert.equal(aligned.length, info.out_dim);
        assert.ok(aligned.every((value) => value > 0.4));
        assert.ok(Math.abs(shuffled) < 0.05);
        assert.ok(center_error < 0.11);
        assert.equal(variation.length, info.out_dim);
        assert.equal(expected.length, info.out_dim);
        variation.forEach((value, i) => {
          const ratio = value / expected[i];
          assert.ok(ratio > 0.72 && ratio < 1.32, name + ' channel ' + i + ' has collapsed or overshot');
        });
        assert.throws(() => generate(bytes, new Float32Array(12)), /condition/);
        assert.throws(() => generate(bytes), /condition/);
      } else {
        assert.ok(radioModels.includes(name) || calendar.has(name), name);
        const grouped = [
          'neighbors',
          'cross',
          'moments',
          'octet',
          'forte',
          'slender',
          'filament',
          'curvature',
          'listening',
          'answer',
          'sensitivity',
          'voicing',
          'phrasing',
          'null32',
        ].includes(info.critic);
        if (grouped || radioModels.includes(name) || seasonalModels.includes(name))
          assert.equal(info.sampling, 'latin-hypercube');
        const director = radioModels.includes(name)
          ? !fields.includes(name)
          : Object.hasOwn(catalog, name) ||
            ['overture', 'vantage', 'mischief', 'verse', 'carillon', 'flight', 'cadence'].includes(name);
        assert.equal(info.out_dim, director ? 12 : 8);
        if (!wonders.includes(name))
          assert.equal(ledger[name].fits.gravity.steps, galleryBudget(name, grouped));
        assert.ok(info.steps >= galleryBudget(name, grouped) && info.steps % 100 === 0);
        assert.equal(bytes.subarray(0, 4).toString(), grouped ? 'PGN4' : 'PGN2');
        if (grouped) assert.equal(info.activation, 'tanh');
        assert.ok([6, 8].includes(info.z_dim));
        if (!grouped && calendar.has(name)) assert.equal(info.z_dim, calendar.get(name).width);
      }
    }
    assert.equal(Buffer.compare(bytes, unpackModel(packModel(bytes))), 0, name + ' lost bytes');
    const points = generate(bytes, info.condition);
    const dim = info.out_dim || 2;
    assert.equal(points.length, info.count * dim);
    assert.ok(points.every((x) => Number.isFinite(x) && Math.abs(x) < (info.out_dim ? 2.6 : 1.35)));
    for (const [index, ref] of Object.entries(info.reference)) {
      for (let i = 0; i < dim; i++) assert.ok(Math.abs(points[dim * index + i] - ref[i]) < 1e-5);
    }
  });
