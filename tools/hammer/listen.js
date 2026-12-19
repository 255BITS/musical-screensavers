/* global LISTENERS */
import { phrase } from '../../training/ear-training.mjs';
import { studyBank } from './performance.js';
import { rate, length, listen, playRows, soundtrack, clicks, fromFile, disagreements } from './music.js';
import { waveform, marks, checkpoints } from './paint.js';

const $ = (id) => document.getElementById(id);
const clock = $('clock'),
  take = $('take'),
  seed = $('seed'),
  seek = $('seek'),
  play = $('play');
const status = $('status'),
  next = $('next'),
  dry = $('dry'),
  start = $('start');
const names = ['Player', '0.18.1', '0.19.0', '0.19.0 long'];
const fits = LISTENERS;
const felt = listen(fits.felt);
const rule = $('rules').textContent;
const format = (n) => n.toLocaleString('en-US');
const parts = ['bass', 'midrange', 'treble'];
const digits = (n) => String(n).padStart(2, '0');
const make = (tag, parent, text, style) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (style) el.className = style;
  parent.append(el);
  return el;
};
for (let i = 0; i < 64; i++) {
  const name = ['Bass', 'Mallet', 'Brush', 'Trio', 'Trio'][i % 5];
  take.add(new Option(digits(i + 1) + ' · ' + name, String(i)));
}
take.value = '3';
for (let i = 1; i <= 8; i++) seed.add(new Option(digits(i), String(i)));

let clip,
  duration,
  rows,
  highlights = [],
  selection = null,
  audition = -1,
  cursor = 0;
let context,
  voice,
  audioBuffer,
  tick,
  origin = 0,
  raf,
  playing = false,
  buffer,
  fileVersion = 0;
const tracks = names.map((name, i) => {
  const row = make('div', $('tracks'), null, 'track');
  const button = make('button', row, null, 'choose');
  make('b', button, name);
  make('span', button, i === 0 ? 'Joint input' : i === 3 ? '19,600 steps' : '4,900 steps');
  button.setAttribute('aria-label', 'Hear clicks for ' + name);
  const paper = make('div', row, null, 'paper');
  const canvas = make('canvas', paper);
  const counts = make('div', row, null, 'counts');
  button.addEventListener('click', () => choose(audition === i ? -1 : i));
  paper.addEventListener('pointerdown', (e) => {
    const box = canvas.getBoundingClientRect();
    const pos = (e.clientX - box.left) / box.width;
    jump(pos * duration);
  });
  return { button, canvas, counts };
});
function draw() {
  waveform($('wave'), clip, duration);
  tracks.forEach(({ canvas }, i) => marks(canvas, rows[i], duration, selection));
}
function describe() {
  tracks.forEach(({ button }, i) => button.setAttribute('aria-pressed', i === audition));
  dry.setAttribute('aria-pressed', audition < 0);
}
const review = $('review'),
  pass = $('pass'),
  historyPlot = $('trace');
for (const opt of seed.options) review.add(new Option(opt.label, opt.value));
const validation = fits.long.flatMap((fit) => fit.curve);
const topError = Math.ceil(Math.max(...validation) * 40) / 40;
const bottomError = Math.max(0, Math.floor((Math.min(...validation) - 0.002) * 40) / 40);
function inspect() {
  const step = +pass.value;
  const i = +seed.value - 1;
  const short = fits.v21[i],
    long = fits.long[i];
  const value = long.curve[step / 100 - 1];
  const lowest = Math.min(...long.curve.slice(0, step / 100));
  const selected = (long.curve.indexOf(lowest) + 1) * 100;
  const summary =
    'Step ' +
    format(step) +
    ' · ' +
    value.toFixed(5) +
    ' · Best ' +
    lowest.toFixed(5) +
    ' at ' +
    format(selected);
  $('best').textContent = summary;
  pass.setAttribute('aria-valuetext', summary);
  $('picks').textContent =
    'By step 4,900 (gold), the best score was ' +
    short.validation.toFixed(5) +
    ' at step ' +
    format(short.selected) +
    '. ' +
    (short.selected === long.selected
      ? 'It held the lead to the end.'
      : 'The long run reached ' + long.validation.toFixed(5) + ' at step ' + format(long.selected) + '.');
  checkpoints(historyPlot, long, step, topError, bottomError);
}
pass.addEventListener('input', inspect);
review.addEventListener('change', () => {
  seed.value = review.value;
  compare();
});
historyPlot.addEventListener('pointerdown', (e) => {
  const bounds = historyPlot.getBoundingClientRect();
  const t = (e.clientX - bounds.left - 40) / (bounds.width - 64);
  pass.value = String(100 + 100 * Math.round(195 * t));
  inspect();
});
new ResizeObserver(inspect).observe(historyPlot);
function study() {
  const table = $('results');
  const option = +seed.value - 1;
  const all = $('average').checked;
  const { scores } = fits;
  const metrics = scores[clock.value];
  $('condition').textContent = clock.selectedOptions[0].textContent;
  $('total').textContent = ' · ' + format(scores.notes) + ' notes';
  const groups = [metrics.player, metrics.v20, metrics.v21, metrics.long];
  table.replaceChildren();
  const numbers = groups.map((items, i) => {
    const group = all || i === 0 ? items : [items[option]];
    const mean = (key) => group.reduce((sum, row) => sum + row[key], 0) / group.length;
    const row = make('tr', table);
    make('th', row, names[i]).scope = 'row';
    const fixed = group.length > 1 ? 1 : 0;
    make('td', row, mean('hit').toFixed(fixed));
    make('td', row, mean('extra').toFixed(fixed));
    make('td', row, mean('f1').toFixed(5));
    return mean('f1');
  });
  const signed = (n) => (Math.abs(n) < 0.000005 ? '0.00000' : (n > 0 ? '+' : '−') + Math.abs(n).toFixed(5));
  const interval = metrics.budget;
  const suffix = all
    ? ' The paired 95% interval runs from ' + signed(interval.low) + ' to ' + signed(interval.high) + '.'
    : ' This comparison uses seed ' + digits(option + 1) + '.';
  const delta = numbers[3] - numbers[2];
  const change = delta === 0 ? 'unchanged' : Math.abs(delta) < 0.00001 ? 'less than 0.00001' : signed(delta);
  $('difference').textContent =
    (delta === 0 ? 'F1 stayed ' + change : 'F1 changed by ' + change) +
    ' with four times as many steps on 0.19.0.' +
    suffix;
}
$('average').addEventListener('change', study);
function summary(voices) {
  const extended = voices[3];
  review.value = seed.value;
  inspect();
  $('selected').textContent =
    extended.sha256 === voices[2].sha256
      ? 'The long run kept step ' + format(extended.selected) + '. The two 0.19.0 rows use identical weights.'
      : 'More training moved the 0.19.0 checkpoint from step ' +
        format(voices[2].selected) +
        ' to ' +
        format(extended.selected) +
        '.';
  study();
  $('bars').replaceChildren();
  const range = Math.max(0.03, ...voices.map((v) => v.w1));
  for (const [i, v] of voices.entries()) {
    const el = make('div', $('bars'), null, 'metric');
    make('span', el, names[i]);
    make('i', make('div', el)).style.width = (100 * v.w1) / range + '%';
    make('span', el, v.w1.toFixed(5));
    el.title = names[i] + ' · checkpoint ' + format(v.selected) + ' of ' + format(v.steps);
  }
}
function labelPosition() {
  document.documentElement.style.setProperty('--pos', (cursor * 100) / duration + '%');
  $('stamp').textContent = cursor.toFixed(2) + ' / ' + duration.toFixed(2) + ' s';
  seek.value = cursor;
}
// Play taps on their own bus. Changing detector, seed or clock leaves
// the music source running on the same audio clock without a gap.
function cueClicks() {
  if (tick) {
    const { source, gain } = tick;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.003);
    source.stop(now + 0.015);
    tick = null;
  }
  if (!playing || audition < 0) return;
  const row = rows[audition];
  if (!row.taps) {
    row.taps = context.createBuffer(1, clip.x.length, rate);
    row.taps.copyToChannel(clicks(clip.x.length, row.strikes), 0);
  }
  const time = context.currentTime + 0.003;
  if (time - origin >= duration) return;
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = row.taps;
  source.connect(gain).connect(context.destination);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(1, time + 0.005);
  source.start(time, time - origin);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
    if (tick?.source === source) tick = null;
  };
  tick = { source, gain };
}
function stop() {
  if (playing && context) cursor = Math.min(duration, Math.max(0, context.currentTime - origin));
  playing = false;
  cueClicks();
  cancelAnimationFrame(raf);
  if (voice) {
    voice.onended = null;
    voice.stop();
    voice.disconnect();
    voice = null;
  }
  play.classList.remove('playing');
  play.textContent = cursor >= duration ? 'Replay' : 'Play';
}
function startPlaying() {
  if (cursor >= duration) cursor = 0;
  if (!audioBuffer) {
    const audio = soundtrack(clip);
    audioBuffer = context.createBuffer(audio.length, audio[0].length, rate);
    audio.forEach((a, i) => audioBuffer.copyToChannel(a, i));
  }
  voice = context.createBufferSource();
  voice.buffer = audioBuffer;
  voice.connect(context.destination);
  voice.onended = () => {
    stop();
    cursor = duration;
    play.textContent = 'Replay';
    labelPosition();
  };
  origin = context.currentTime - cursor;
  voice.start(0, cursor);
  playing = true;
  cueClicks();
  play.classList.add('playing');
  play.textContent = 'Pause';
  const frame = () => {
    cursor = Math.max(0, Math.min(duration, context.currentTime - origin));
    labelPosition();
    raf = requestAnimationFrame(frame);
  };
  frame();
}
async function toggle() {
  if (playing) {
    stop();
    labelPosition();
    return;
  }
  try {
    context ??= new AudioContext();
    if (play.disabled) return;
    play.disabled = true;
    await context.resume();
    startPlaying();
  } catch {
    stop();
    status.textContent = 'Could not start the audio device. You can still scrub through the strikes.';
  } finally {
    play.disabled = false;
  }
}
function jump(t) {
  const resume = playing;
  stop();
  cursor = Math.max(0, Math.min(duration, t));
  labelPosition();
  if (resume && cursor < duration) startPlaying();
  else play.textContent = cursor >= duration ? 'Replay' : 'Play';
}
function choose(i) {
  audition = i;
  describe();
  cueClicks();
}
function compare(reload = false) {
  const resume = playing && reload;
  if (reload) stop();
  const local = take.value === 'file';
  const index = local ? 0 : +take.value;
  const option = +seed.value - 1;
  if (reload || !clip) {
    clip = local ? fromFile(buffer, +start.value) : phrase(studyBank + index);
    audioBuffer = null;
    duration = clip.x.length / rate;
    cursor = 0;
    seek.max = duration;
  }
  $('loaded').hidden = !local;
  $('key').hidden = local;
  $('offset').textContent = (+start.value).toFixed(1) + ' s';
  $('rules').textContent = local
    ? 'Your file has no annotated score. Every dot is a strike. The numbers count strikes in this excerpt, with no claim that they are right or wrong.'
    : rule;
  const voices = [fits.player, fits.v20[option], fits.v21[option], fits.long[option]];
  rows = playRows(clip, index, clock.value, voices, felt);
  highlights = disagreements(clip, rows);
  selection = null;
  next.disabled = !highlights.length;
  play.disabled = false;
  status.textContent = highlights.length
    ? 'Next difference cues the music just before a strike where the four rows disagree.'
    : 'All four rows agree on these strikes. Try another recording or change the meter.';
  $('counts').replaceChildren();
  $('counts').classList.toggle('single', local);
  const keys = local ? ['Strikes'] : ['Heard', 'Miss', 'Extra'];
  keys.forEach((k) => make('b', $('counts'), k));
  tracks.forEach(({ canvas, counts }, i) => {
    counts.replaceChildren();
    counts.classList.toggle('single', local);
    const r = rows[i];
    const values = local ? [r.strikes.length] : [r.hit, r.miss, r.extra];
    values.forEach((v, n) => {
      const el = make('span', counts, String(v), 'number');
      el.dataset.name = keys[n];
      el.setAttribute('aria-label', keys[n] + ' ' + v);
    });
    canvas.setAttribute(
      'aria-label',
      names[i] + '. ' + keys.map((k, n) => values[n] + ' ' + k.toLowerCase()).join(', ')
    );
  });
  describe();
  summary(voices);
  draw();
  labelPosition();
  if (resume) startPlaying();
  else cueClicks();
}
next.addEventListener('click', () => {
  const current = highlights.indexOf(selection);
  selection =
    current >= 0
      ? highlights[(current + 1) % highlights.length]
      : (highlights.find((t) => t.t >= cursor) ?? highlights[0]);
  const { t, lane, count, matched } = selection;
  draw();
  jump(t - 0.48);
  const detail = matched ? 'heard the note' : clip.ticks ? 'made an extra strike' : 'reported a strike';
  status.textContent =
    t.toFixed(2) +
    ' s · ' +
    parts[lane] +
    ' · ' +
    count +
    ' of 4 ' +
    detail +
    '. Playback is cued just before it.';
});
dry.addEventListener('click', () => choose(-1));
play.addEventListener('click', toggle);
document.addEventListener('keydown', (e) => {
  if (
    e.code !== 'Space' ||
    e.repeat ||
    e.metaKey ||
    e.altKey ||
    e.ctrlKey ||
    e.target.closest('button,select,input,summary')
  )
    return;
  e.preventDefault();
  toggle();
});
seek.addEventListener('input', () => {
  selection = null;
  jump(+seek.value);
  draw();
});
take.addEventListener('change', () => {
  fileVersion++;
  compare(true);
});
seed.addEventListener('change', () => compare());
clock.addEventListener('change', () => compare());
start.addEventListener('input', () => {
  $('offset').textContent = (+start.value).toFixed(1) + ' s';
});
start.addEventListener('change', () => compare(true));
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  const request = ++fileVersion;
  stop();
  status.textContent = 'Decoding on this device…';
  try {
    const decoded = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await file.arrayBuffer());
    if (request !== fileVersion) return;
    if (decoded.length < rate / 2) throw Error('Too short');
    buffer = decoded;
    if (!take.querySelector('[value="file"]')) take.add(new Option('Your file', 'file'));
    $('filename').textContent = file.name;
    take.value = 'file';
    start.value = 0;
    start.max = Math.max(0, buffer.length / rate - length);
    start.disabled = +start.max === 0;
    compare(true);
  } catch {
    if (request === fileVersion)
      status.textContent = 'Choose a playable audio file at least half a second long.';
  }
});
compare(true);
new ResizeObserver(draw).observe($('wave'));
