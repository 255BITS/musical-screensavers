/* global LAB_MODELS, STILLS, EXCERPTS */
import * as T from 'three';
import { infer } from '../../src/particle.js';
import { Crossings, instruments, ease, mapClock } from '../../src/transitions/direction.js';
import { Projection } from '../../src/transitions/gl.js';
import { Paper } from '../../src/transitions/paper.js';
import { names } from '../../src/radio/catalog.js';

const byId = (id) => document.getElementById(id);
const { nets } = infer(LAB_MODELS);
const pictures = STILLS,
  excerpts = EXCERPTS;
const namesOnScreen = {
  orrery: 'Orrery',
  pulsar: 'Black hole',
  rings: 'Ringed planet',
  stardust: 'Galaxy',
  redshift: 'Light tunnel',
  eclipse: 'Eclipse',
  vitrail: 'Stained glass',
  comb: 'Comb jellies',
  mirage: 'Moon lake',
  medusa: 'Jellyfish',
  shoal: 'Shoal',
  garden: 'Lotus',
  murmuration: 'Flock',
  dunes: 'Balloons',
  octopus: 'Octopus',
  moonbell: 'Moon jelly',
  manta: 'Manta ray',
  cuttle: 'Cuttlefish',
  keys: 'Piano',
  pendulum: 'Pendulums',
  turntable: 'Turntable',
  metropolis: 'Highway',
  marbles: 'Musical marbles',
  trefoil: 'Trefoil',
  harmonograph: 'Harmonograph',
  bloom: 'Dahlia',
  lava: 'Lava lamp',
  silks: 'Silk',
  prism: 'Rose window',
  ferro: 'Liquid metal',
  helix: 'Double helix',
  terrain: 'Landscape',
  agate: 'Marbling',
  iris: 'Iris',
  mosaic: 'Mosaic',
  julia: 'Julia fractal',
};
const from = byId('from'),
  to = byId('to'),
  style = byId('style'),
  music = byId('music');
const slider = byId('position'),
  play = byId('play'),
  volume = byId('sound'),
  status = byId('status');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const length = 3,
  rate = 30,
  ticks = length * rate;
const preview = +slider.defaultValue;
let seed = 13122,
  take = 1,
  ticket = 0,
  frame = +slider.value,
  sound = false,
  playing = false,
  start = 0,
  clock;
const audio = new Audio();
audio.volume = 0.65;
const images = new Map();
function plate(name) {
  if (!images.has(name)) {
    const image = new Image();
    image.src = pictures[name];
    images.set(
      name,
      image.decode().then(() => image)
    );
  }
  return images.get(name);
}

// Use the same generator, spatial field, endpoint easing and live music in
// both panes. B removes only the learned clock. Scrubbing is deterministic.
function frames(a, b, kind, clip, raw, paper) {
  const show = new Crossings(nets, seed);
  const listen = (i) => {
    const [bass, mid, high, beat, level, edge] = clip.levels[i];
    show.listen(Math.min((i + 1) / rate, (121 + ticks) / rate - 1e-6), {
      bass,
      mid,
      high,
      beat,
      level,
      edge,
    });
  };
  for (let i = 0; i <= 120; i++) listen(i);
  show.begin(a, b, length, { kind, raw, paper });
  return Array.from({ length: ticks + 1 }, (_, i) => {
    if (i) listen(120 + i);
    const p = show.sample();
    return {
      ...p,
      sound: p.sound.slice(),
      controls: p.controls.slice(),
      phase: mapClock(p.knots, ease(i / ticks)),
    };
  });
}

function projection(canvas, gl) {
  if (!gl) {
    const sheet = new Paper(canvas, nets, 0);
    let image;
    return {
      set(a, b, pass) {
        sheet.fixed = a;
        image = b;
        sheet.motion.active = pass;
        sheet.resize();
      },
      draw(pass) {
        sheet.c.drawImage(image, 0, 0);
        // Reuse a previously evaluated frame when seeking backwards.
        sheet.motion.active = pass;
        sheet.motion.now = pass.stamp;
        sheet.paint();
      },
    };
  }
  const r = new T.WebGLRenderer({ canvas, context: gl, antialias: false });
  const lens = new Projection(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const slot = () => {
    const texture = new T.Texture();
    texture.minFilter = T.LinearFilter;
    texture.generateMipmaps = false;
    return { texture, width: canvas.width, height: canvas.height };
  };
  const slots = [slot(), slot()];
  return {
    set(a, b) {
      [a, b].forEach((image, i) => {
        const t = slots[i].texture;
        if (t.image !== image) {
          t.image = image;
          t.needsUpdate = true;
        }
      });
    },
    draw(pass) {
      lens.paint(r, camera, slots[0], slots[1], pass, null);
    },
  };
}

function stage(id, label, ruler, color, raw) {
  const canvas = byId(id);
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  const viewer = projection(canvas, gl);
  const ctx = byId(ruler).getContext('2d');
  let path;
  return {
    set(a, b, kind, clip) {
      path = frames(from.value, to.value, kind, clip, raw, !gl);
      viewer.set(a, b, path[0]);
      return path[0].kind;
    },
    draw(at) {
      const p = path[at];
      viewer.draw(p);
      byId(label).textContent = Math.round(100 * p.phase) + '%';
      const { width, height } = ctx.canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = color;
      let left = 0;
      for (let j = 1; j <= 8; j++) {
        const right = (path.findIndex((v) => v.phase >= j / 8) * width) / ticks;
        ctx.globalAlpha = p.phase >= (j - 1) / 8 && (p.phase < j / 8 || j === 8) ? 1 : 0.32;
        ctx.fillRect(left, 0, right - left - 4, height);
        left = right;
      }
    },
  };
}
const a = stage('left', 'phaseA', 'durationA', '#87ead1', false);
const b = stage('right', 'phaseB', 'durationB', '#d4b2fc', true);
function draw(i) {
  frame = i;
  slider.value = String(i);
  a.draw(i);
  b.draw(i);
  byId('elapsed').textContent = (i / rate).toFixed(2) + ' / 3s';
  const c = byId('wave').getContext('2d');
  c.clearRect(0, 0, 1200, 66);
  const peaks = excerpts[music.value].peaks;
  for (let j = 0; j <= ticks; j++) {
    const h = 4 + 59 * peaks[j];
    c.fillStyle = j <= i ? '#87ead1' : '#666577';
    c.fillRect((1200 * j) / (ticks + 1), 33 - h / 2, 8, h);
  }
}
function controls() {
  play.querySelector('span').textContent = playing ? 'Pause' : frame === ticks ? 'Replay' : 'Play';
  byId('glyph').setAttribute('d', playing ? 'M4 2h4v16H4zM12 2h4v16h-4z' : 'M4 2L18 10L4 18Z');
  volume.disabled = !excerpts[music.value].sound;
  const on = sound && !volume.disabled;
  volume.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
  volume.setAttribute('aria-pressed', String(on));
  byId('speaker').setAttribute('d', on ? 'M16 8q4 4 0 8M19 5q7 7 0 14' : 'M17 9l5 6m0-6l-5 6');
  audio.muted = !on;
}
function pause() {
  playing = false;
  audio.pause();
  cancelAnimationFrame(clock);
  controls();
}
function step() {
  if (!playing) return;
  const seconds =
    audio.ended && audio.getAttribute('src')
      ? length
      : audio.getAttribute('src') && !audio.paused
        ? audio.currentTime
        : (performance.now() - start) / 1000;
  const index = Math.max(0, Math.min(ticks, Math.floor(seconds * rate)));
  if (index !== frame) draw(index);
  if (index === ticks) pause();
  else clock = requestAnimationFrame(step);
}
let resume = false;
function toggle() {
  if (playing) {
    resume = true;
    pause();
    return;
  }
  if (play.disabled) return;
  if (!resume || frame === ticks) draw(0);
  resume = false;
  playing = true;
  controls();
  start = performance.now() - (frame * 1000) / rate;
  if (audio.getAttribute('src')) {
    audio.currentTime = frame / rate;
    audio.play().catch((e) => {
      if (e.name !== 'AbortError' && playing) {
        audio.removeAttribute('src');
        status.textContent = 'Audio unavailable. Playing the motion only.';
      }
    });
  }
  step();
}
let previous;
async function update() {
  pause();
  resume = false;
  const token = ++ticket;
  play.disabled = slider.disabled = true;
  status.textContent = 'Preparing the views…';
  const clip = excerpts[music.value];
  if (clip !== previous) {
    if (clip.sound) audio.src = clip.sound;
    else {
      audio.removeAttribute('src');
      audio.load();
    }
    previous = clip;
  }
  const pictures = await Promise.all([plate(from.value), plate(to.value)]);
  if (token !== ticket) return;
  const kind = a.set(...pictures, style.value || undefined, clip);
  const same = b.set(...pictures, style.value || undefined, clip);
  if (same !== kind) throw Error('Mismatched transition');
  style.options[0].textContent = style.value ? 'Automatic' : 'Auto · ' + cap(kind);
  draw(frame === ticks ? preview : frame);
  controls();
  status.textContent = cap(kind) + ' · Variation ' + take;
  play.disabled = slider.disabled = false;
}
function refresh() {
  update().catch((e) => {
    console.error(e);
    status.textContent = 'Could not draw this pair. Reload to retry.';
  });
}
for (const menu of [from, to]) {
  for (const name of names.toSorted((a, b) => namesOnScreen[a].localeCompare(namesOnScreen[b])))
    menu.add(new Option(namesOnScreen[name], name));
  menu.onchange = () => {
    if (from.value === to.value) {
      const other = menu === from ? to : from;
      other.value = menu.dataset.last;
    }
    sync();
  };
}
function sync() {
  from.dataset.last = from.value;
  to.dataset.last = to.value;
  refresh();
}
from.value = 'medusa';
to.value = 'octopus';
style.add(new Option('Automatic', ''));
for (const kind of instruments) style.add(new Option(cap(kind), kind));
style.value = 'spiral';
excerpts.forEach(({ name }, i) => music.add(new Option(name, String(i))));
music.onchange = style.onchange = refresh;
byId('swap').onclick = () => {
  [from.value, to.value] = [to.value, from.value];
  sync();
};
byId('take').onclick = () => {
  take++;
  seed = (seed + 12413) >>> 0;
  refresh();
};
play.onclick = toggle;
volume.onclick = () => {
  sound = !sound;
  controls();
};
slider.oninput = () => {
  draw(+slider.value);
  resume = true;
  pause();
};
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) {
    resume = true;
    pause();
  }
});
sync();
