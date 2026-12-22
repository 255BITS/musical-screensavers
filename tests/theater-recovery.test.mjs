// The real theater with stand-ins for the GPU and the scenes, so that a
// failing scene can be traced through building, upload and a crossing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { models } from './load.mjs';
import { names } from '../src/radio/catalog.js';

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
          filter: held(), end: held(), pass: { geometry: held() },
          crossing: { map: held(), scene: { traverse() {} } },
          tricks: { ready: () => false, prime: async () => {}, dispose() {} } });
      }
      resize() {}
      prime() {}
      hold() {}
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
