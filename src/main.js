import { animationClock, frameQueue } from './clock.js';
import { watchSize } from './viewport.js';
import { infer } from './particle.js';
import { calendarCanvas } from './holidays/canvas.js';
import { theater } from './theater.js';

import { seedForRun } from './random.js';
import { homeFrame, monitor, playing, steamViewer } from './audio.js';
import { calendar } from './holidays/calendar.js';
const paired = homeFrame(location, window.parent !== window);
let notifyHome = paired;
// Only the paired TV parent can issue a live cue. A fragment also lets an
// offline preview start directly in the collection. Never store a preference.
const mode = { musicOnly: (paired || location.protocol === 'file:') && location.hash === '#music' };
if (steamViewer(location) && calendar().name !== 'music') {
  playing().then((active) => {
    mode.musicOnly = active;
    startViewer();
  });
} else startViewer();

function startViewer() {
  const listen = monitor(mode);
  const seed = MIDWINTER_QA ? (window.testSeed ?? 713) : seedForRun();
  const models = infer(MIDWINTER_WEIGHTS);
  let canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl ? 'WebGL2' : 'Canvas';
  const accelerated =
    gl && gl.getExtension('EXT_color_buffer_float') && !/SwiftShader|llvmpipe|softpipe/i.test(gpu);
  let renderer, queue;
  function fallback() {
    queue = undefined;
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    renderer = calendarCanvas(canvas, models, seed, mode);
  }
  if (accelerated) {
    try {
      canvas.addEventListener('webglcontextlost', fallback, { once: true });
      renderer = theater(canvas, gl, models, seed, mode);
      queue = frameQueue(gl);
    } catch (error) {
      console.error(error);
      fallback();
    }
  } else fallback();
  if (paired)
    addEventListener('message', (event) => {
      if (
        event.source === window.parent &&
        event.origin === 'http://127.0.0.1:18757' &&
        event.data === 'midwinter-music'
      )
        renderer.music();
    });
  if (location.protocol === 'file:')
    addEventListener('keydown', (e) => {
      if (!e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey && e.key?.toLowerCase() === 'y')
        renderer.music();
    });
  const check = watchSize(() => renderer.resize());
  const time = animationClock();
  const start = performance.now();
  let next = start,
    frames = 0,
    last = start,
    prev = start,
    worst = 0;
  const intervals = MIDWINTER_METER ? [] : null;
  function frame(now) {
    if (now >= next - 0.65 && !document.hidden && (!queue || queue.ready())) {
      check();
      const music = listen(now);
      const elapsed = time(now);
      try {
        renderer.draw(elapsed, music, now / 1000);
      } catch (error) {
        console.error(error);
        fallback();
        renderer.draw(elapsed, music, now / 1000);
      }
      queue?.submitted();
      if (notifyHome) {
        notifyHome = false;
        window.parent.postMessage('midwinter-ready', 'http://127.0.0.1:18757');
      }
      if (MIDWINTER_METER && now - start < 192000) {
        frames++;
        intervals.push(now - prev);
        worst = Math.max(now - prev, worst);
        prev = now;
        if (now - last > 5000) {
          console.info(
            'Midwinter performance',
            canvas.width,
            canvas.height,
            ((frames * 1000) / (now - last)).toFixed(2),
            'fps',
            'max interval',
            Math.round(worst),
            'ms',
            music.level > 0.018 ? 'playing' : 'quiet',
            'bands',
            music.detail.length,
            'p95',
            intervals.sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)].toFixed(1),
            'slow',
            intervals.filter((v) => v > 1300 / (renderer.frameRate || 30)).length
          );
          intervals.length = 0;
          frames = 0;
          last = now;
          worst = 0;
        }
      }
      const step = 1000 / (renderer.frameRate || 30);
      next = next + step < now - 2 ? now + step : next + step;
    }
    requestAnimationFrame(frame);
  }
  if (MIDWINTER_QA) window.preview = { ...renderer, gpu, listen };
  else {
    if (MIDWINTER_METER)
      console.info('Midwinter Express', gpu, 'started at', innerWidth, innerHeight, devicePixelRatio);
    requestAnimationFrame(frame);
  }
}
