// Exercise the release in the same two origins as the paired TV. Playwright
// fulfills every request in memory. There is no server, room API or sound.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { launch } from './browser.mjs';
import { beat } from './music.mjs';
import { concert } from './rotation.mjs';
import { rotation as gallery } from '../src/radio/catalog.js';

const parent = 'http://127.0.0.1:18757';
const child = 'http://127.0.0.2:18757';
const path = child + '/' + 'f0'.repeat(24) + '/';
const modules = (await readdir('src/transport', { recursive: true })).filter((name) => name.endsWith('.js'));
const files = new Map(
  await Promise.all(
    modules.map(async (name) => [parent + '/' + name, await readFile('src/transport/' + name)])
  )
);
const books = new Map(
  await Promise.all(
    ['letterpress/alphabets.bin', 'faces/faces.bin', 'grafts/grafts.bin'].map(async (name) => [
      parent + '/' + name.split('/')[1],
      await readFile('models/' + name),
    ])
  )
);
const source = process.env.VIEWER || 'dist/midwinter-express/index.html';
const viewer = await readFile(source);
// The installed edition asks for its tables beside itself.
const weights = viewer.toString().match(/weights-[0-9a-f]{16}\.json/)?.[0];
const fallback = process.argv.includes('--canvas');
const tour = process.argv.includes('--tour');
const rotation = process.argv.includes('--rotation') && (await concert());
const width = Number(process.env.WIDTH || (fallback ? 960 : 1920));
const height = Math.round((width * 9) / 16);
const browser = await launch({ disable: fallback });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    errors.push(m.text().slice(0, 160));
    console.log('Error in the page:', m.text().slice(0, 6000));
  });
  const start = Date.now();
  await page.route('**/*', (route) => {
    const url = route.request().url().split('#', 1)[0];
    if (url === parent + '/')
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#080a1a}iframe{display:block;width:100vw;height:100vh;border:0}</style>
       <script type=module>
       import {mountPlayer,warmPlayer} from './controls.js';
       warmPlayer();
       import {installAlphabet,letter} from './press.js';
       import {installFaces,installGrafts} from './cast/archive.js';
       const book=async name=>new Uint8Array(await (await fetch('./'+name+'.bin')).arrayBuffer());
       installAlphabet(await book('alphabets'));
       installFaces(await book('faces'));
       installGrafts(await book('grafts'));
       window.readyType = !!letter('E',true) && !!letter('E',false) && !!letter('É',true) && !!letter('œ',true);
       const viewer=document.createElement('iframe');
       viewer.inert=true;
       viewer.sandbox='allow-scripts allow-same-origin';
       viewer.src='${path}index.html#music';
       const track={id:'test',title:'Electric Reef',artist:'Midwinter Express',output:'Soundbar',duration:64,position:21,playing:true};
       const actions=[];
       let controls, last;
       window.events=[];
       window.actions=actions;
       window.track=track;
       window.meter={frames:0,readings:0,peaks:new Set(),memory:0,packets:0,
                     first:null,changed:false,plates:new Set(),takes:new Set(),live:new Set()};
       addEventListener('keydown',e=>{
         if(e.key==='y') viewer.contentWindow.postMessage('midwinter-music','${child}');
         else if(controls?.key(e.key,e.repeat)) e.preventDefault();
       });
       addEventListener('message',e=>{
         if(e.origin!=='${child}' || e.source!==viewer.contentWindow)return;
         if(e.data==='midwinter-ready'){
           controls=mountPlayer(document.body,{
             read:${rotation ? rotation.provider(start) : '()=>track'},
             play:()=>{track.playing=true;actions.push('play')},
             pause:()=>{track.playing=false;actions.push('pause')},
             favorite:(_,wanted)=>{track.favorite=wanted;actions.push('heart')},
             trash:()=>actions.push('trash'),
           },lens=>{
             if(lens?.type==='midwinter-words'){
               // As the TV does: only to a viewer that builds titles into its scenes, and never the text.
               if(JSON.stringify(Object.keys(lens)).match(/title|text|id"/))throw Error('A title must not cross as text');
               if(!window.lettering)return;
               if(lens.take){if(lens.take[2]>.5)window.meter.takes.add(lens.name)}
               else window.meter.plates.add(lens.name);
               viewer.contentWindow.postMessage(lens,'${child}');
               return;
             }
             if(!(lens instanceof Uint8Array) || lens.length!==16) throw Error('Invalid scene pressure');
             if(lens[3])window.meter.wakes=(window.meter.wakes||0)+1;
             if(lens[11])window.meter.bends=(window.meter.bends||0)+1;
             viewer.contentWindow.postMessage({type:'midwinter-wake',lens},'${child}');
           });
         } else if(e.data?.type==='midwinter-scene' && controls){
           window.lettering=e.data.lettering===1;
           controls.scene(e.data);
           // What the scene itself says: it is showing the title now.
           if(e.data.from===e.data.to && e.data.words?.[2])window.meter.live.add(e.data.to);
           const {from,to,phase,reveal,veil,notes,script,direction,light,memory}=e.data;
           const meter=window.meter;
           meter.frames++;
           if(e.data.strings!=null){
             const notes=e.data.strings;
             if(!(notes instanceof Uint8Array) || notes.length!==108) throw Error('Invalid string samples');
             if(!meter.first)meter.first=notes.slice();
             if(notes.some((v,i)=>v!==meter.first[i]))meter.changed=true;
             meter.packets++;
           }
           if(memory instanceof Int8Array && memory.length===16)meter.memory++;
           if(light instanceof Uint8Array && light.length===1728) {
             meter.readings++;
             meter.peaks.add(light.reduce((s,v)=>s+v,0));
           }
           const now=performance.now();
           window.events.push({from,to,phase,now,delay:now-last,length:reveal?.length,veil:veil?.length,active:direction?.length===12&&direction.some(x=>x!==0)&&notes?.some(x=>x!==0)&&script?.length===72&&script?.some(x=>x!==0)});
           last=now;
         }
       });
       document.body.append(viewer);
       </script>`,
      });
    if (books.has(url))
      return route.fulfill({ contentType: 'application/octet-stream', body: books.get(url) });
    if (files.has(url)) return route.fulfill({ contentType: 'text/javascript', body: files.get(url) });
    if (url === path + 'index.html') return route.fulfill({ contentType: 'text/html', body: viewer });
    if (weights && url === path + weights)
      return route.fulfill({ contentType: 'application/json', path: resolve(dirname(source), weights) });
    if (url.startsWith(path + 'bands.json?')) {
      if (rotation) {
        if (!url.endsWith('&music=1')) errors.push('Viewer lost the music lease');
        return route.fulfill({ json: rotation.sample(start) });
      }
      if (tour && process.env.SILENT) return route.fulfill({ json: [Date.now(), 0, 0, 0, 0, 0, 0] });
      const { bass, mid, high, beat: hit, level, edge } = beat((Date.now() - start) / 1000);
      return route.fulfill({ json: [Date.now(), bass, mid, high, hit, level, edge] });
    }
    // The player announces a large moment every nine seconds.
    if (url.startsWith(path + 'ahead.json?')) {
      const now = Date.now(),
        k = Math.floor((now - start) / 9000) + 1;
      const moments = [k, k + 1].map((n) => [start + 9000 * n, 80, 1, n % 3, Math.floor(n / 3)]);
      return route.fulfill({ json: process.env.SILENT ? [now, 1] : [now, 1, ...moments] });
    }
    errors.push('Unexpected request ' + url);
    return route.abort();
  });
  if ((tour || rotation) && process.env.SEED) {
    // Keep order repeatable across two release builds. Override only the
    // seed requested once by the child viewer in this isolated browser.
    await page.addInitScript(
      ({ seed, origin }) => {
        if (location.origin !== origin) return;
        const random = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (view) => {
          if (!(view instanceof Uint32Array) || view.length !== 1) return random(view);
          crypto.getRandomValues = random;
          view[0] = seed;
          return view;
        };
      },
      { seed: Number(process.env.SEED), origin: child }
    );
  }
  page.setDefaultTimeout(22000);
  await page.goto(parent);
  const host = page.locator('.midwinter-player');
  await host.locator('h2').waitFor();
  assert.ok(await page.evaluate(() => window.readyType));
  const gpu = await page.frames()[1].evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) || 'Canvas';
  });
  console.log('Display', width, height, gpu);
  assert.equal(gpu === 'Canvas', fallback);
  if (rotation) await rotation.observe(page, host, fallback);
  else await manual(page, host);
  if (!fallback) await titled(page);
  const observed = await page.evaluate(() => ({
    frames: window.meter.frames,
    memory: window.meter.memory,
    readings: window.meter.readings,
    different: window.meter.peaks.size,
    contact: window.meter.wakes,
    movement: window.meter.bends,
    packets: window.meter.packets,
    changed: window.meter.changed,
    plates: [...window.meter.plates],
    takes: [...window.meter.takes],
    live: [...window.meter.live],
  }));
  console.log('Picture and music readings', observed);
  assert.equal(observed.frames, observed.memory);
  if (tour && process.env.SILENT) assert.equal(observed.packets, 0);
  else if (!process.env.VIEWER) {
    assert.ok(observed.changed && observed.packets > 1, 'No change in the nine pickups');
  }
  // The title is drawn into the scene. Without WebGL the older pen writes it over
  // the picture, and pushes on the picture where its line touches.
  if (fallback) assert.ok(observed.movement > 0, 'No response from the moving ink');
  else {
    assert.ok(observed.plates.length > 0, 'No title was handed to a scene');
    assert.ok(observed.takes.length > 0, 'No title was performed');
    assert.ok(observed.takes.some((name) => observed.live.includes(name)), 'No scene showed the title it got');
  }
  assert.ok(observed.different >= 2 && observed.readings < observed.frames * 0.5);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

// A new song starts. Its title has to come up inside a scene, by that scene's own word.
// Some scenes have no place for it, so a few are tried.
async function titled(page) {
  for (let i = 0; i < 6; i++) {
    if (i) await page.keyboard.press('y');
    await page.evaluate((i) => Object.assign(window.track, { id: 'song' + i, title: 'Night Drive ' + (i + 1) }), i);
    const shown = () => [...window.meter.takes].some((name) => window.meter.live.has(name));
    if (await page.waitForFunction(shown, null, { timeout: 14000 }).catch(() => null)) return;
  }
}

async function manual(page, host) {
  const heart = host.locator('button.favorite');
  await page.keyboard.press('ArrowRight');
  await heart.evaluate((el) =>
    Promise.all(
      el
        .closest('.deck')
        .getAnimations()
        .map((a) => a.finished)
    )
  );
  const rect = await heart.boundingBox();
  await heart.evaluate((el) => (window.target = el));
  await page.waitForFunction(() => window.events.length >= 5);
  const order = [],
    intervals = [],
    latencies = [];
  for (let i = 0; i < (tour ? gallery.length - 1 : 2); i++) {
    const [first, start] = await page.evaluate(() => [window.events.length, performance.now()]);
    await page.keyboard.press('y');
    await page.waitForFunction(
      (k) => window.events.slice(k).some((e) => e.from !== e.to && e.phase > 0.12),
      first
    );
    if (i === 0) {
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      await page.keyboard.press('Space');
    } else if (i === 1) {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Escape');
      await page.keyboard.press('ArrowLeft');
    }
    await page.waitForFunction(
      (k) =>
        window.events.slice(k).some((e) => e.from !== e.to) &&
        window.events.at(-1).from === window.events.at(-1).to,
      first
    );
    const crossing = await page.evaluate(
      (k) => window.events.slice(k).filter((row) => row.from !== row.to),
      first
    );
    if (!i) order.push(crossing[0].from);
    assert.equal(crossing[0].from, order.at(-1));
    order.push(crossing[0].to);
    assert.ok(
      crossing.every(
        (e, j) =>
          e.to === order.at(-1) &&
          e.from === order.at(-2) &&
          e.phase >= (crossing[j - 1]?.phase ?? 0) &&
          e.phase <= 1
      ),
      'A skip jumped backward or changed destinations'
    );
    const latency = Math.round(crossing[0].now - start);
    latencies.push(latency);
    const delays = crossing
      .slice(1)
      .map((x) => x.delay)
      .sort((a, b) => a - b);
    intervals.push(...delays);
    console.log(
      crossing[0].from,
      'to',
      crossing[0].to,
      latency,
      'ms until first cue,',
      crossing.length,
      'samples in',
      Math.round(crossing.at(-1).now - crossing[0].now),
      'ms. Median, p95, max',
      ...[0.5, 0.95, 1].map((q) => Math.round(delays[Math.ceil(delays.length * q) - 1]))
    );
    assert.ok(crossing.every((e) => e.length === 128 && e.veil === 640 && e.active));
    assert.ok(crossing.length > 8);
    assert.ok(await heart.evaluate((el) => el === window.target && el.matches(':focus')));
    assert.deepEqual(await heart.boundingBox(), rect);
    assert.equal(await heart.getAttribute('aria-pressed'), 'true');
    assert.equal(await host.locator('.number,.time,.artist,.source').count(), 0);
    assert.equal(await host.locator('h2').textContent(), 'Electric Reef');
    assert.deepEqual(await page.evaluate(() => window.actions), ['heart', 'pause', 'play']);
  }
  if (tour) {
    // The sea comes half as often, so one pass need not hold every scene.
    assert.ok(order.every((name) => gallery.includes(name)) && new Set(order).size > 0.8 * gallery.length);
    const stats = (numbers) => {
      const ranked = numbers.toSorted((a, b) => a - b);
      return [0.5, 0.95, 0.99, 1].map((q) => Math.round(ranked[Math.ceil(q * ranked.length) - 1]));
    };
    console.log('Median, p95, p99, max in ms');
    console.log(order.length, 'scenes. Input to first cue', stats(latencies));
    console.log(intervals.length, 'intervals between cues', stats(intervals));
  }
  console.log(order.length - 1, 'transitions finished, focus and action targets stayed in place.');
}
