/* global RUNS, PHRASES */
import { Features } from '../../src/radio/features.js';
import { ParticleGAN } from '../../src/transport/network.js';
import { excerpt, survey, unpack } from '../lab/excerpt.js';

const byId = (id) => document.getElementById(id);
const axes = [
  ['Temperature', 'Winding', 'Focus', 'Stretch', 'Tilt', 'Separation', 'Shadow', 'Wake'],
  ['Bass front', 'Pluck', 'Glints', 'Snap', 'Direction', 'Shear', 'Split', 'Rebound'],
];
const voices = RUNS,
  phrases = PHRASES;
const active = [
  { name: 'Afterglow', variant: 2, x: 3, y: 7, action: 'colour' },
  { name: 'Downbeat', variant: 4, x: 5, y: 4, action: 'move' },
];
let voice = 0,
  runs = voices[0],
  inputs = axes[0];
const song = new Audio();
const timeline = byId('tick'),
  play = byId('play'),
  choice = byId('clip'),
  panels = byId('panels');
const x = byId('x'),
  y = byId('y'),
  center = byId('center'),
  follow = byId('follow');
const count = (value) => value.toLocaleString('en-US');
const ratio = (value) => value.toFixed(3) + '×';
function setVoice() {
  runs = voices[voice];
  inputs = axes[voice];
  const current = active[voice];
  document.querySelector('h1').textContent = current.name;
  byId('description').textContent = 'One beat, 1,536 ways to ' + current.action + ' it.';
  byId('swap').firstChild.nodeValue = 'Try ' + active[1 - voice].name + ' ';
  for (const axis of [x, y]) {
    axis.replaceChildren();
    inputs.forEach((label, i) => axis.add(new Option(label, i)));
    axis.value = String(current[axis.id]);
  }
  document.querySelector('tbody').replaceChildren();
  for (const r of runs) summarize(r);
}
setVoice();
phrases.forEach(({ name }, i) => choice.add(new Option(name, i)));

function summarize(r) {
  r.net ??= new ParticleGAN(Uint8Array.from(atob(r.bytes), (c) => c.charCodeAt(0)));
  const row = document.querySelector('tbody').insertRow();
  const m = r.check;
  for (const value of [
    r.title,
    r.version,
    count(r.steps),
    count(r.selected),
    count(m.unique),
    ratio(m.spacing),
    ratio(m.gap),
    r.error.toFixed(5),
  ])
    row.insertCell().textContent = value;
}

const graphs = runs.slice(0, 3).map((run, i) => {
  const item = document.createElement('article');
  item.innerHTML =
    '<h2><small></small></h2><canvas width="800" height="590"></canvas>' +
    '<dl><div><dt>Spacing</dt><dd></dd></div><div><dt>Gap</dt><dd></dd></div><div><dt>Error</dt><dd></dd></div></dl>';
  panels.append(item);
  const canvas = item.querySelector('canvas'),
    c = canvas.getContext('2d');
  const tint = getComputedStyle(item).getPropertyValue('--accent').trim();
  const g = {
    item,
    c,
    tint,
    data: null,
    tick: -1,
    px: new Float32Array(1536),
    py: new Float32Array(1536),
    selected: 0,
  };
  const title = item.querySelector('h2');
  const label = document.createElement(i === 2 ? 'select' : 'span');
  title.prepend(label);
  function choose(index) {
    const r = runs[index];
    g.run = r;
    g.tick = -1;
    if (i < 2) label.textContent = r.title;
    title.querySelector('small').textContent = r.version;
    canvas.setAttribute('aria-label', r.title + ' · 1,536 responses');
    canvas.tabIndex = -1;
    const out = item.querySelectorAll('dd');
    out[0].textContent = ratio(r.check.spacing);
    out[1].textContent = ratio(r.check.gap);
    out[2].textContent = r.error.toFixed(5);
  }
  if (i === 2) {
    label.id = 'variant';
    label.setAttribute('aria-label', 'Experimental critic');
    runs.slice(2).forEach((row, k) => label.add(new Option(row.title, k + 2)));
    label.onchange = () => {
      choose(+label.value);
      draw();
    };
  }
  g.choose = choose;
  choose(i);
  canvas.onpointerdown = (e) => {
    if (!follow.checked) return;
    const rect = canvas.getBoundingClientRect();
    const u = ((e.clientX - rect.left) * canvas.width) / rect.width,
      v = ((e.clientY - rect.top) * canvas.height) / rect.height;
    let best = Infinity;
    for (let j = 0; j < 1536; j++) {
      const d = (g.px[j] - u) ** 2 + (g.py[j] - v) ** 2;
      if (d < best) {
        best = d;
        g.selected = j;
      }
    }
    draw();
  };
  canvas.onkeydown = (e) => {
    if (!follow.checked || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    g.selected = (g.selected + (e.key === 'ArrowLeft' ? 1535 : 1)) % 1536;
    draw();
  };
  return g;
});

byId('swap').onclick = () => {
  const select = byId('variant');
  Object.assign(active[voice], { x: +x.value, y: +y.value, variant: +select.value });
  voice = 1 - voice;
  setVoice();
  select.value = String(active[voice].variant);
  graphs.forEach((graph, i) => graph.choose(i === 2 ? +select.value : i));
  draw();
};

// Find neighbours using all eight outputs. The projection can make two
// very different styles look identical, or even reverse the ordering.
function trace(g) {
  const { c, px, py, data, selected } = g;
  const distance = [Infinity, Infinity, Infinity, Infinity],
    nearest = [0, 0, 0, 0];
  for (let i = 0; i < 1536; i++) {
    if (i === selected) continue;
    let d = 0;
    for (let k = 0; k < 8; k++) d += (data[8 * i + k] - data[8 * selected + k]) ** 2;
    if (d >= distance[3]) continue;
    let j = 3;
    while (j && d < distance[j - 1]) {
      distance[j] = distance[j - 1];
      nearest[j] = nearest[j - 1];
      j--;
    }
    distance[j] = d;
    nearest[j] = i;
  }
  c.strokeStyle = '#f4f3e8';
  c.fillStyle = '#f4f3e8';
  c.lineWidth = 2.4;
  for (const j of nearest) {
    c.beginPath();
    c.moveTo(px[selected], py[selected]);
    c.lineTo(px[j], py[j]);
    c.stroke();
    c.beginPath();
    c.arc(px[j], py[j], 9, 0, 2 * Math.PI);
    c.stroke();
  }
  c.beginPath();
  c.arc(px[selected], py[selected], 7, 0, 2 * Math.PI);
  c.fill();
  c.font = '500 21px system-ui';
  c.fillText(
    'Row ' + count(selected + 1) + '    /    Fourth neighbour ' + Math.sqrt(distance[3]).toFixed(3),
    23,
    39
  );
}

let readings;
function draw() {
  const tick = +timeline.value,
    a = +x.value,
    b = +y.value;
  const cue = readings[tick];
  byId('time').value = (tick / 30).toFixed(2) + ' s';
  timeline.setAttribute('aria-valuetext', byId('time').value);
  // A common isotropic scale preserves both distances and relative sizes.
  let scale = center.checked ? 296 : 227;
  for (const g of graphs) {
    if (g.tick !== tick) {
      g.data = g.run.net.table(cue);
      g.tick = tick;
    }
    let sx = 0,
      sy = 0;
    if (center.checked) {
      for (let k = 0; k < g.data.length; k += 8) {
        sx += g.data[k + a];
        sy += g.data[k + b];
      }
      sx /= 1536;
      sy /= 1536;
    }
    for (let i = 0; i < 1536; i++) {
      const u = (g.px[i] = g.data[8 * i + a] - sx);
      const v = (g.py[i] = g.data[8 * i + b] - sy);
      scale = Math.min(scale, 378 / Math.abs(u), 271 / Math.abs(v));
    }
  }
  for (const g of graphs) {
    const { c, tint, px, py } = g;
    c.clearRect(0, 0, 800, 590);
    c.lineWidth = 1.5;
    for (let i = -3; i <= 3; i++) {
      c.strokeStyle = i ? '#202631' : '#373f50';
      const d = i * 0.5 * scale;
      c.beginPath();
      c.moveTo(400 + d, 0);
      c.lineTo(400 + d, 590);
      c.moveTo(0, 295 + d);
      c.lineTo(800, 295 + d);
      c.stroke();
    }
    c.fillStyle = tint;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.073;
    for (let i = 0; i < 1536; i++) {
      px[i] = 400 + px[i] * scale;
      py[i] = 295 - py[i] * scale;
      c.fillRect(px[i] - 4, py[i] - 4, 8, 8);
    }
    c.globalAlpha = 0.69;
    for (let i = 0; i < 1536; i++) c.fillRect(px[i] - 1.85, py[i] - 1.85, 3.7, 3.7);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = '#a3a9b7';
    c.font = '500 20px system-ui';
    c.fillText('↑ ' + inputs[b], 22, 562);
    c.textAlign = 'right';
    c.fillText(inputs[a] + ' →', 778, 562);
    c.textAlign = 'left';
    if (follow.checked) trace(g);
  }
  const c = byId('wave').getContext('2d');
  c.clearRect(0, 0, 1440, 96);
  const peaks = phrases[+choice.value].peaks;
  for (let i = 0; i < 91; i++) {
    const h = 4 + 38 * Math.sqrt(peaks[i]);
    c.fillStyle = i <= tick ? '#8bead2' : '#515868';
    c.fillRect(i * 15.8, 48 - h, 10, 2 * h);
  }
  c.fillStyle = '#fff';
  c.fillRect(tick * 15.8, 0, 10, 96);
}

let frame;
function sync() {
  cancelAnimationFrame(frame);
  const tick = Math.min(90, Math.round(song.currentTime * 30));
  if (tick !== +timeline.value) {
    timeline.value = tick;
    draw();
  }
  if (!song.paused) frame = requestAnimationFrame(sync);
}
function load(index) {
  cancelAnimationFrame(frame);
  song.pause();
  choice.value = index;
  const clip = phrases[index];
  song.src = clip.sound;
  song.load();
  const read = new Features();
  readings = clip.levels
    .map(([bass, mid, high, beat, level, edge, ...detail]) =>
      read.read(1 / 30, { bass, mid, high, beat, level, edge, detail }).slice()
    )
    .slice(120);
  graphs.forEach((g) => (g.tick = -1));
  song.currentTime = +timeline.value / 30;
  draw();
}
function status(text) {
  byId('message').textContent = text;
}
play.onclick = async () => {
  if (!song.paused) {
    song.pause();
    return;
  }
  status('');
  if (+timeline.value === 90) song.currentTime = 0;
  try {
    await song.play();
  } catch (error) {
    if (error.name === 'AbortError') return;
    status('Playback stopped. Choose another phrase or try Play again.');
  }
};
song.onplaying = () => {
  play.innerHTML = '<span aria-hidden="true">Ⅱ</span> Pause';
  sync();
};
song.onpause = () => {
  cancelAnimationFrame(frame);
  play.innerHTML = '<span aria-hidden="true">▶</span> Play';
};
song.onended = sync;
timeline.oninput = () => {
  song.currentTime = +timeline.value / 30;
  draw();
};
choice.onchange = () => {
  status('');
  load(+choice.value);
};
for (const axis of [x, y])
  axis.onchange = () => {
    const other = axis === x ? y : x;
    if (other.value === axis.value) other.value = (+axis.value + 1) % 8;
    draw();
  };
center.onchange = draw;
follow.onchange = () => {
  panels.classList.toggle('tracing', follow.checked);
  graphs.forEach((g) => (g.c.canvas.tabIndex = follow.checked ? 0 : -1));
  byId('hint').textContent = follow.checked
    ? 'Pick a dot or focus a plot and use the arrow keys. The row stays fixed as the music plays. The four nearest neighbours can change.'
    : 'The plots show two of eight controls. Turn on tracing and pick a dot to follow the four styles closest to it in all eight.';
  draw();
};
const file = byId('file'),
  open = byId('choose');
open.onclick = () => file.click();
const custom = phrases.length;
file.onchange = async () => {
  const f = file.files[0];
  if (!f) return;
  open.disabled = true;
  status('Reading the audio on this device…');
  try {
    const local = await unpack(f);
    const { cue } = survey(local);
    if (!local.left.length) throw new Error('Empty audio');
    phrases[custom] = excerpt(local, cue);
    if (choice.options.length > custom) choice.remove(custom);
    choice.add(new Option(local.name, custom));
    load(custom);
    status('');
  } catch {
    status('This audio could not be decoded. Try a local WAV or MP3 file.');
  } finally {
    file.value = '';
    open.disabled = false;
  }
};
load(0);
