/* global LAB_MODELS, STILLS, EXCERPTS */
import { soundingPlates, soundingTextures } from './strings.js';
import { armScore, closeup } from './antiphon.js';
import { duet } from './instrument.js';
import { studyType } from './lettering.js';
import { localMusic } from './local.js';
import * as T from 'three';
import { infer } from '../../src/particle.js';
import { Crossings, instruments, ease, mapClock } from '../../src/transitions/direction.js';
import { flight } from '../../src/transitions/relay.js';
import { smooth, mix } from '../../src/random.js';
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
  mycelium: 'Mycelium',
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
  nave: 'Night Mass',
  agate: 'Marbling',
  iris: 'Iris',
  mosaic: 'Mosaic',
  julia: 'Julia fractal',
  polar: 'Polar lights',
  magnetar: 'Magnetar',
  koi: 'Koi pond',
  nautilus: 'Nautilus',
  tesla: 'Tesla coils',
  cymatics: 'Cymatics',
  opal: 'Soap films',
  vault: 'Infinite vault',
  wishes: 'Winter lake',
  railway: 'Midwinter Express',
  hearth: 'Hearth',
  illumination: 'Christmas tree',
  musicbox: 'Christmas Day',
  midnight: 'New Year',
  woodchuck: 'Groundhog Day',
  courtship: 'Valentine’s Day',
  equinox: 'Spring equinox',
  powers: 'Powers of ten',
  freighter: 'Freighter',
  fractal: 'Nave of wings',
  solstice: 'Two seasons',
  tessera: 'Metamorphosis',
  lampyris: 'Fireflies',
  epicycle: 'Drawing machine',
  zoetrope: 'Zoetrope',
  domino: 'Dominoes',
  umbra: 'Shadow sculpture',
  reliquary: 'Reliquary',
  loom: 'The loom',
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
const studies = {
  timing: [
    'Path alone',
    'The second view takes the same path with simple easing. Watch where the Pace network slows down or catches up.',
  ],
  musicInput: [
    'Silent input',
    'The second view feeds silence to the same networks. Both use the same scene pair, transition style and random seed.',
  ],
  overtone: [
    'Sustained motion',
    'Toggle bass, mids or treble to isolate their effect on the picture. The left view carries each new strike across both scenes. Both views keep the same music, timing and path.',
  ],
  antiphon: [
    'Timing inputs at rest',
    'On the right, Antiphon hears each gap as a long rest. Use the coloured buttons to isolate bass, mids or treble. The audio stays the same.',
  ],
  weight: [
    'Independent letters',
    'Ligature links neighbours and Binding moves the word together. Both strings remember the four seconds before this clip. Watch them ring as the letters move.',
  ],
  lettering: [
    'Under the lens',
    'The mint points form the selected letter. Follow those same points on the right as the music and light change. Their size is reduced to separate the grains.',
  ],
  flights: [
    'Flight paths',
    'Relay selects two flights per patch. Follow the dots to their landing rings. The diagram shows all 80 paths, including faint ones.',
  ],
};
const slot = String(excerpts.length);
excerpts.push({ name: 'Title music', sound: '' });
const lettering = studyType(nets, () => {
  if (music.value !== slot) return false;
  refresh();
  return true;
});

let lastScore;
function playTitle() {
  const entry = byId('line');
  const args = [entry.value.normalize().trim(), entry.defaultValue, from.value, to.value, seed];
  const key = JSON.stringify(args);
  if (key !== lastScore) {
    excerpts[slot] = duet(...args);
    lastScore = key;
  }
  const { voices, sample } = excerpts[slot];
  byId('recipe').textContent =
    (sample ? 'Sample · ' : '') +
    voices +
    (voices === 1 ? ' voice' : ' voices') +
    ' · Choose Weight to see the letters move.';
}
let study = 'timing';
const diagram = byId('paths'),
  pen = diagram.getContext('2d'),
  ray = {};
function drawPaths(pass) {
  const { width: w, height: h } = diagram;
  pen.clearRect(0, 0, w, h);
  pen.fillStyle = 'rgba(4,7,19,.63)';
  pen.fillRect(0, 0, w, h);
  for (let i = 0; i < pass.trails.length / 8; i++) {
    const { x0, y0, x1, y1, nx, ny, head, warm } = flight(pass, i, w, h, ray);
    const u = smooth(0, 1, head);
    const bend = 4 * u * (1 - u);
    const x = mix(x0, x1, u) + bend * nx,
      y = mix(y0, y1, u) + bend * ny;
    const color = warm ? '#ffca82' : '#76ddff';
    pen.strokeStyle = color;
    pen.globalAlpha = 0.64;
    pen.lineWidth = 1.2;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.quadraticCurveTo(0.5 * (x0 + x1) + 2 * nx, 0.5 * (y0 + y1) + 2 * ny, x1, y1);
    pen.stroke();
    pen.globalAlpha = 0.96;
    pen.beginPath();
    pen.arc(x1, y1, 4.7, 0, 2 * Math.PI);
    pen.stroke();
    pen.beginPath();
    pen.arc(x, y, 2.3 + bend * 1.7, 0, 2 * Math.PI);
    pen.fillStyle = color;
    pen.fill();
    pen.globalAlpha = 1;
  }
}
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

// Hold the choice and latent draws fixed while isolating clock or audio.
// Every frame includes its own controls so scrubbing is deterministic.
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
    let image, song;
    return {
      set(a, b, pass, clip, control) {
        song = clip
          ? soundingPlates(nets, seed, clip, [pass.source, pass.destination], [a, b], rate, 120, control)
          : null;
        sheet.stroke = song?.stroke;
        sheet.fixed = a;
        image = b;
        sheet.motion.active = pass;
        sheet.resize();
        return song?.frames;
      },
      draw(pass, i) {
        if (song) [sheet.fixed, image] = song(i);
        sheet.c.drawImage(image, 0, 0);
        // Reuse a previously evaluated frame when seeking backwards.
        sheet.motion.active = pass;
        sheet.motion.now = pass.stamp;
        sheet.paint();
        return song?.stroke;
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
  let song;
  return {
    set(a, b, pass, clip, control) {
      song?.dispose();
      song = clip
        ? soundingTextures(nets, seed, clip, [pass.source, pass.destination], slots, rate, 120, control)
        : null;
      [a, b].forEach((image, i) => {
        const t = slots[i].texture;
        if (t.image !== image) {
          t.image = image;
          t.needsUpdate = true;
        }
      });
      return song?.frames;
    },
    draw(pass, i) {
      const plates = song ? song.draw(i, r, camera) : slots;
      lens.paint(r, camera, plates[0], plates[1], pass, null, song?.strip);
      return song?.stroke;
    },
  };
}

function stage(id, label, ruler, color, compare) {
  const canvas = byId(id);
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  const viewer = projection(canvas, gl);
  const ctx = byId(ruler).getContext('2d');
  const dial = byId(compare ? 'earB' : 'earA');
  const legend = ctx.canvas.getAttribute('aria-label');
  let path, strip;
  function seek(e) {
    if (!strip || slider.disabled) return;
    const box = ctx.canvas.getBoundingClientRect();
    const col = Math.floor(((ticks + 1) * (e.clientX - box.left)) / box.width);
    slider.value = String(Math.max(0, Math.min(ticks, col)));
    slider.dispatchEvent(new Event('input'));
  }
  ctx.canvas.onpointerdown = (e) => {
    if (!strip || slider.disabled || e.button !== 0 || !e.isPrimary) return;
    ctx.canvas.setPointerCapture(e.pointerId);
    seek(e);
  };
  ctx.canvas.onpointermove = (e) => {
    if (ctx.canvas.hasPointerCapture(e.pointerId)) seek(e);
  };
  return {
    set(a, b, kind, clip) {
      const quiet = compare && study === 'musicInput';
      const input = quiet ? excerpts.find((item) => !item.sound) : clip;
      path = frames(from.value, to.value, kind, input, compare && study === 'timing', !gl);
      const pair = study === 'antiphon';
      dial.hidden = !pair;
      const sequence = viewer.set(
        a,
        b,
        path[0],
        pair || (!compare && study === 'overtone') ? clip : null,
        pair && compare
      );
      strip = pair ? armScore(sequence) : null;
      ctx.canvas.classList.toggle('arm-score', pair);
      ctx.canvas.height = pair ? 128 : 10;
      ctx.canvas.setAttribute(
        'aria-label',
        pair ? 'Movement of all eight arms over time. Use the position slider to inspect each beat.' : legend
      );
      if (!compare && (study === 'lettering' || study === 'weight'))
        lettering.prepare(seed, clip, path, a, b);
      return path[0].kind;
    },
    draw(at) {
      const p = path[at];
      if (!compare || study !== 'lettering') {
        const stroke = viewer.draw(p, at);
        if (study === 'antiphon') closeup(dial, stroke);
      }
      if (compare && study === 'flights') drawPaths(p);
      byId(label).textContent = Math.round(100 * p.phase) + '%';
      if (strip) return strip(ctx, at);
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
  if (study === 'lettering' || study === 'weight') lettering.draw(i);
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
  const pictures = await Promise.all([plate(from.value), plate(to.value)]);
  if (token !== ticket) return;
  const musical = music.value === slot;
  lettering.show(study === 'lettering', study === 'weight', musical);
  if (musical) playTitle();
  const clip = excerpts[music.value];
  if (clip !== previous) {
    if (clip.sound) audio.src = clip.sound;
    else {
      audio.removeAttribute('src');
      audio.load();
    }
    previous = clip;
  }
  byId('frets').hidden = study !== 'overtone' && study !== 'antiphon';
  byId('lead').textContent =
    study === 'antiphon'
      ? 'With rhythm history'
      : study === 'overtone'
        ? 'Travelling notes'
        : study === 'weight'
          ? 'Linked letters'
          : study === 'lettering'
            ? 'Lightwriting'
            : 'Full transition';
  const kind = a.set(...pictures, style.value || undefined, clip);
  const same = b.set(...pictures, kind, clip);
  const [title, note] = studies[study];
  byId('comparison').textContent = title;
  byId('note').textContent =
    (study === 'musicInput' || study === 'overtone' || study === 'antiphon') && !clip.sound
      ? 'The two views match in silence. Pick another music excerpt to hear the difference.'
      : note;
  byId('listening').textContent = musical
    ? 'Turn on sound to hear your title. The first scene plays the notes. The second answers in reverse.'
    : study === 'antiphon'
      ? 'Drag along either score. Each row follows one arm, clockwise from the white dot. Both dials use the octopus’s movement data.'
      : 'Each strip divides the transition into eight stages. Longer segments get more time.';
  diagram.hidden = study !== 'flights';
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
  for (const seasonal of [false, true]) {
    const group = document.createElement('optgroup');
    group.label = seasonal ? 'Seasonal previews' : 'Music visuals';
    const list = Object.keys(pictures).filter((name) => names.includes(name) !== seasonal);
    for (const name of list.toSorted((a, b) => namesOnScreen[a].localeCompare(namesOnScreen[b])))
      group.append(new Option(namesOnScreen[name], name));
    menu.append(group);
  }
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
for (const button of byId('frets').querySelectorAll('button')) {
  button.onclick = () => {
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    if (!play.disabled) draw(frame);
  };
}
for (const id of Object.keys(studies)) {
  byId(id).onclick = () => {
    if (study === id) return;
    byId(study).setAttribute('aria-pressed', 'false');
    study = id;
    byId(id).setAttribute('aria-pressed', 'true');
    refresh();
  };
}
from.value = 'polar';
to.value = 'nautilus';
style.add(new Option('Automatic', ''));
for (const kind of instruments) style.add(new Option(cap(kind), kind));
style.value = 'lotus';
excerpts.forEach(({ name }, i) => music.add(new Option(name, String(i))));
style.onchange = refresh;
localMusic(music, excerpts, refresh, pause);
if (location.hash === '#antiphon') {
  study = 'antiphon';
  frame = 63;
  byId('timing').setAttribute('aria-pressed', 'false');
  byId(study).setAttribute('aria-pressed', 'true');
  from.value = 'medusa';
  to.value = 'octopus';
  style.value = 'fireflies';
  music.value = String(excerpts.findIndex((x) => x.name === 'Overtones'));
}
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
