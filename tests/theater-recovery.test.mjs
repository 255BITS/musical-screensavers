// The real theater with stand-ins for the GPU and the scenes, so that a
// failing scene can be traced through building, upload and a crossing.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { models } from './load.mjs';
import { names } from '../src/radio/catalog.js';
import { gradual } from '../src/gradual.js';
import { menu } from '../src/program.js';

const stubs = {
  three: `export * from ${JSON.stringify(resolve('node_modules/three/build/three.module.js'))};
    export class WebGLRenderer {
      info = { programs: [], render: {}, memory: {}, reset() {} };
      renderLists = { dispose() {} };
      getRenderTarget() { return null; }
      setRenderTarget() {}
      setSize() {}
      compile() {}
      compileAsync() { return Promise.resolve(); }
      forceContextLoss() {}
      dispose() {}
    }`,
  './post.js': `const held = () => ({ width: 1, height: 1, dispose() {} });
    export const stages = (world) => [world.scene];
    export class Pipeline {
      constructor() {
        Object.assign(this, { source: held(), last: held(), front: held(), mips: [], cut: held(),
          none: held(), melts: held(), filter: held(), end: held(), pass: { geometry: held() },
          crossing: { map: held(), scene: { traverse() {} } },
          tricks: { ready: () => false, prime: async () => {}, dispose() {} } });
      }
      resize() {}
      prime() {}
      hold() {}
      forget() {}
      upload(world) { world.use('upload'); }
      *uploads(world) { world.use('upload'); }
      *rehearse() {}
      draw(world) { world.use('draw'); }
    }`,
  './viewport.js': 'export const viewport = () => [16, 9];',
  './radio/index.js': 'export const shows = globalThis.fakeSets;',
  './holidays/index.js': 'export const holidays = {};',
};
for (const name of ['illumination', 'hearth', 'railway', 'wishes'])
  stubs[`./${name}.js`] = `export const ${name} = null;`;

const bundle = await build({
  entryPoints: ['src/theater.js'],
  bundle: true,
  format: 'esm',
  write: false,
  define: { MIDWINTER_QA: 'false', MIDWINTER_METER: 'false' },
  plugins: [
    {
      name: 'stubs',
      setup(b) {
        b.onResolve({ filter: /.*/ }, (args) =>
          /src\/theater\.js$/.test(args.importer) && stubs[args.path]
            ? { path: args.path, namespace: 'stub' }
            : null
        );
        b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({
          contents: stubs[args.path],
          resolveDir: resolve('.'),
          loader: 'js',
        }));
      },
    },
  ],
});

const worlds = [];
const faults = new Map();
function world(name) {
  const w = {
    name,
    disposed: false,
    take: { begin() {}, shot: [] },
    scene: { traverse() {} },
    camera: {},
    use(stage) {
      if (faults.get(name) === stage) throw new Error(`${name} cannot ${stage}`);
    },
    animate() {},
    dispose: () => (w.disposed = true),
  };
  w.use('build');
  worlds.push(w);
  return w;
}
globalThis.fakeSets = Object.fromEntries(names.map((name) => [name, () => world(name)]));
// The scenes of the holidays take five steps, each as long as one slice.
const pieces = 5,
  work = [];
let frame = 0;
for (const name of [...menu.map(([name]) => name), 'midnight'])
  fakeSets[name] = gradual(function* () {
    for (let i = 0; i < pieces; i++) {
      for (const end = performance.now() + 7; performance.now() < end; );
      work.push([name, frame]);
      if (i === 2 && faults.get(name) === 'halfway') throw new Error(`${name} cannot halfway`);
      yield;
    }
    return world(name);
  });
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = { hidden: false };
globalThis.requestIdleCallback = () => {};
const { theater } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

// A gallery drawing at 30 fps, with every failure handled as the viewer does.
function gallery() {
  worlds.length = 0;
  faults.clear();
  const show = theater({ width: 16, height: 9 }, { isContextLost: () => false, getExtension: () => ({}) }, models, 713, {
    musicOnly: true,
  });
  let time = 0,
    on;
  const rejected = [];
  return {
    show,
    rejected,
    get on() {
      return on;
    },
    // Shader links settle between frames, as they do in the browser.
    async step(frames = 1) {
      for (let i = 0; i < frames; i++) {
        await new Promise(setImmediate);
        time += 1 / 30;
        for (;;) {
          try {
            show.draw(time);
            break;
          } catch (error) {
            assert.ok(error.scene, error.stack);
            rejected.push(error.scene);
            assert.equal(show.reject(error.scene), true);
          }
        }
      }
    },
  };
}
// The worlds still holding GPU memory.
const alive = () => worlds.filter((w) => !w.disposed).map((w) => w.name);

for (const stage of ['build', 'upload', 'draw']) {
  test(`an upcoming scene that cannot ${stage} is skipped and nothing is left behind`, async () => {
    // Learn which scene follows, then break it and start again.
    const probe = gallery();
    await probe.step(2);
    probe.show.music();
    await probe.step(30);
    const next = worlds[1].name;
    const g = gallery();
    faults.set(next, stage);
    await g.step(2);
    g.show.music();
    await g.step(600);
    assert.ok(g.rejected.length >= 1 && g.rejected.every((name) => name === next), String(g.rejected));
    assert.deepEqual(alive().length, 1, String(alive()));
    assert.notEqual(alive()[0], next);
    g.show.dispose();
    assert.deepEqual(alive(), []);
  });
}

test('rejecting the incoming scene mid-crossing releases the outgoing one too', async () => {
  const g = gallery();
  await g.step(2);
  g.show.music();
  // Until the handoff: the incoming scene is current and the old one is on its way out.
  await g.step(8);
  assert.equal(alive().length, 2, String(alive()));
  const [departing, incoming] = alive();
  assert.equal(g.show.reject(incoming), true);
  await g.step(5);
  assert.ok(!alive().includes(departing), `${departing} was never released`);
  assert.equal(alive().length, 1, String(alive()));
});

// The show of a holiday at 30 fps. `date` is the wall clock when it opens.
function holiday(date, seed, fault = {}) {
  worlds.length = work.length = frame = 0;
  faults.clear();
  for (const [name, stage] of Object.entries(fault)) faults.set(name, stage);
  const reported = [];
  const show = theater(
    { width: 16, height: 9 },
    { isContextLost: () => false, getExtension: () => ({}) },
    models,
    seed,
    {},
    { failed: (error) => reported.push(error.scene) }
  );
  const opening = worlds[0].name;
  return {
    show,
    opening,
    reported,
    async run(seconds, { until } = {}) {
      for (const end = frame + seconds * 30; frame < end && !until?.(); ) {
        await new Promise(setImmediate);
        frame++;
        mock.timers.setTime(date.getTime() + frame * (1000 / 30));
        show.draw(frame / 30);
      }
    },
    // The steps that were taken in each frame.
    slices(name) {
      const count = new Map();
      for (const [own, at] of work) if (own === name) count.set(at, (count.get(at) ?? 0) + 1);
      return [...count.values()];
    },
  };
}
const inDecember = new Date(2026, 11, 22, 20);
function clock(date) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: date });
  return date;
}

test('the other scenes of a holiday are built a slice at a time while the first one plays', async () => {
  // Seed 1 opens by the hearth.
  const g = holiday(clock(inDecember), 1);
  assert.equal(g.opening, 'hearth');
  await g.run(3.5);
  assert.deepEqual(alive(), ['hearth']);
  await g.run(18);
  assert.deepEqual(alive().sort(), menu.map(([name]) => name).sort());
  for (const name of alive().slice(1)) assert.deepEqual(g.slices(name), Array(pieces).fill(1), name);
  g.show.dispose();
  assert.deepEqual(alive(), []);
});

test('nothing is prepared while nobody can see the show', async () => {
  const g = holiday(clock(inDecember), 1);
  document.hidden = true;
  try {
    await g.run(12);
    assert.deepEqual(alive(), ['hearth']);
  } finally {
    document.hidden = false;
  }
  await g.run(12);
  assert.equal(alive().length, 4);
  g.show.dispose();
});

test('a scene that is needed before it is finished is completed, not begun again', async () => {
  // January is prepared in the last two minutes, and the year turns too soon.
  const date = clock(new Date(2026, 11, 31, 23, 58, 0));
  const g = holiday(date, 1);
  assert.deepEqual(g.slices('midnight'), [pieces]);
  work.length = 0;
  await g.run(5, { until: () => work.length === 2 });
  assert.deepEqual(alive(), ['midnight']);
  const opened = frame;
  mock.timers.setTime(new Date(2027, 0, 1).getTime() - 1);
  date.setTime(new Date(2027, 0, 1).getTime() - (opened * 1000) / 30);
  await g.run(1);
  assert.equal(work.length, pieces);
  assert.equal(worlds.length, 2);
  assert.deepEqual(alive(), ['midnight']);
  g.show.dispose();
  assert.deepEqual(alive(), []);
});

test('a scene that breaks half way is reported once and leaves the show running', async () => {
  const g = holiday(clock(inDecember), 1, { wishes: 'halfway' });
  await g.run(22);
  assert.deepEqual(g.reported, ['wishes']);
  assert.deepEqual(alive().sort(), ['hearth', 'illumination', 'railway']);
  // The next attempt starts from the beginning.
  faults.clear();
  work.length = 0;
  await g.run(200, { until: () => alive().includes('wishes') });
  assert.deepEqual(g.slices('wishes'), [pieces]);
  g.show.dispose();
});

test('a change of date drops what was half built for the old one', async () => {
  const date = clock(new Date(2026, 11, 22, 20));
  const g = holiday(date, 1);
  await g.run(5, { until: () => work.length === pieces + 2 });
  const half = work.at(-1)[0];
  date.setTime(new Date(2026, 11, 27, 9).getTime());
  await g.run(20);
  assert.deepEqual(alive(), ['midnight']);
  assert.equal(work.filter(([name]) => name === half).length, 2);
  g.show.dispose();
  assert.deepEqual(alive(), []);
  mock.timers.reset();
});
