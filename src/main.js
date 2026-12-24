import { refraction } from './refraction.js';
import { acceptWords } from './radio/words.js';
import { sceneCues, localSpectrum } from './transport/cue.js';
import { mountPlayer, warmPlayer } from './transport/controls.js';
import { installAlphabet } from './transport/press.js';
import { installFaces, installGrafts } from './transport/cast/archive.js';
import { animationClock, frameQueue } from './clock.js';
import { graphics } from './recovery.js';
import { watchSize } from './viewport.js';
import { infer } from './particle.js';
import { calendarCanvas } from './holidays/canvas.js';
import { theater } from './theater.js';

import { seedForRun } from './random.js';
import { homeFrame, monitor, playing, steamViewer } from './audio.js';
import { calendar } from './holidays/calendar.js';
const paired = homeFrame(location, window.parent !== window);
const homeOrigin = 'http://127.0.0.1:18757';
let notifyHome = paired;
// An optional self-hosted copy is tied to exactly one origin by the
// player kit. The installed file has no such attribute or network adapter.
const host = document.currentScript?.dataset.playerOrigin;
const canConnect = host
  ? location.origin === host && window.top === window && !steamViewer(location)
  : location.protocol === 'file:';
const mode = { lens: refraction(), musicOnly: (paired || canConnect) && location.hash === '#music' };
if (steamViewer(location) && calendar().name !== 'music') {
  playing().then((active) => {
    mode.musicOnly = active;
    startViewer();
  });
} else startViewer();

function startViewer() {
  const listen = monitor(mode);
  const seed = MIDWINTER_QA ? (window.testSeed ?? 713) : seedForRun();
  const models = infer(MIDWINTER_WEIGHTS, MIDWINTER_SKINS, MIDWINTER_GAIT);
  if (paired) mode.cue = sceneCues((cue) => window.parent.postMessage(cue, homeOrigin), models.nets, seed);
  const canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl ? 'WebGL2' : 'Canvas';
  const accelerated =
    gl && gl.getExtension('EXT_color_buffer_float') && !/SwiftShader|llvmpipe|softpipe/i.test(gpu);
  const view = graphics({
    canvas,
    gl,
    accelerated,
    theater: (surface, hooks) => theater(surface, gl, models, seed, mode, hooks),
    paper: (sheet) => calendarCanvas(sheet, models, seed, mode),
    frameQueue,
    // QA keeps every broken scene loud instead of skipping it.
    isolate: !MIDWINTER_QA,
  });
  if (paired)
    addEventListener('message', (event) => {
      if (event.source !== window.parent || event.origin !== homeOrigin) return;
      if (event.data === 'midwinter-music') view.music();
      else if (event.data?.type === 'midwinter-wake') mode.lens.accept(event.data.lens);
      else if (event.data?.type === 'midwinter-words') acceptWords(event.data);
    });
  if (canConnect) attachPlayer();
  function attachPlayer() {
    let controls;
    // The trusted host supplies the optional alphabet. A plain Steam copy
    // includes its brush and buttons and stays within the 8 MiB allowance.
    const letters = MIDWINTER_QA ? MIDWINTER_ALPHABET : window.midwinterAlphabet;
    if (typeof letters === 'string' && letters) {
      installAlphabet(letters);
      warmPlayer();
    }
    // Typefaces and scene materials for the title casts, from the same host.
    const faces = MIDWINTER_QA ? MIDWINTER_FACES : window.midwinterFaces;
    if (typeof faces === 'string' && faces) installFaces(faces);
    const grafts = MIDWINTER_QA ? MIDWINTER_GRAFTS : window.midwinterGrafts;
    if (typeof grafts === 'string' && grafts) installGrafts(grafts);
    // A local embedder can supply its own player. The paired TV owns its
    // controller in its trusted parent instead. Steam keeps its idle policy.
    window.Midwinter = {
      connect(provider) {
        const meter = provider?.spectrum?.bind(provider);
        const current = mountPlayer(document.body, provider, (m) =>
          m.type === 'midwinter-words' ? acceptWords(m) : mode.lens.accept(m)
        );
        controls?.destroy();
        controls = current;
        mode.cue = sceneCues(current.scene, models.nets, seed);
        mode.spectrum = meter;
        return () => {
          if (current !== controls) return;
          controls.destroy();
          mode.cue = mode.spectrum = controls = null;
        };
      },
      next: () => view.music(),
    };
    addEventListener('keydown', (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
      if (!e.repeat && e.key?.toLowerCase() === 'y') {
        controls?.wake();
        view.music();
      } else if (controls?.key(e.key === 'Tab' && e.shiftKey ? 'Shift+Tab' : e.key, e.repeat))
        e.preventDefault();
    });
  }
  const check = watchSize(() => view.resize());
  const time = animationClock();
  const start = performance.now();
  let next = start,
    frames = 0,
    last = start,
    prev = start,
    worst = 0;
  const intervals = MIDWINTER_METER ? [] : null;
  function frame(now) {
    // Ask first. No failure below may freeze the picture.
    requestAnimationFrame(frame);
    listen.prefetch(now, next - now);
    if (now >= next - 0.65 && !document.hidden && view.ready()) {
      check();
      let music = listen(now);
      if (mode.spectrum) {
        try {
          music = localSpectrum(mode.spectrum, music);
        } catch {
          mode.spectrum = null;
          console.warn('Local music meter unavailable');
        }
      }
      const elapsed = time(now);
      if (view.draw(elapsed, music, now / 1000)) {
        view.submitted();
        if (notifyHome) {
          notifyHome = false;
          window.parent.postMessage('midwinter-ready', homeOrigin);
        }
      }
      if (MIDWINTER_METER && now - start < 192000) {
        frames++;
        intervals.push(now - prev);
        worst = Math.max(now - prev, worst);
        prev = now;
        if (now - last > 5000) {
          console.info(
            'Midwinter performance',
            document.querySelector('canvas').width,
            document.querySelector('canvas').height,
            ((frames * 1000) / (now - last)).toFixed(2),
            'fps',
            'max interval',
            Math.round(worst),
            'ms',
            music.level > 0.018 ? 'playing' : 'quiet',
            'bands',
            music.detail?.length ?? 3,
            'p95',
            intervals.sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)].toFixed(1),
            'slow',
            intervals.filter((v) => v > 1300 / view.frameRate).length
          );
          intervals.length = 0;
          frames = 0;
          last = now;
          worst = 0;
        }
      }
      const step = 1000 / view.frameRate;
      next = next + step < now - 2 ? now + step : next + step;
    }
  }
  if (MIDWINTER_QA) window.preview = { ...view.renderer, gpu, listen };
  else {
    if (MIDWINTER_METER)
      console.info('Midwinter Express', gpu, 'started at', innerWidth, innerHeight, devicePixelRatio);
    requestAnimationFrame(frame);
  }
}
