/* global TITLE_BOOK */
import { weightStudy } from './weight.js';
import { Response } from '../../src/radio/response.js';
import { readScene } from '../../src/transport/art.js';
import { counterpoint } from '../../src/transport/counterpoint.js';
import { scanLines, shore } from '../../src/transport/cue.js';
import { Exposure } from '../../src/transport/exposure.js';
import { meter, exposureAt } from '../../src/transport/light.js';
import { drawLine } from '../../src/transport/lightwriting.js';
import { phrasing } from '../../src/transport/nibs.js';
import { performanceForTitle } from '../../src/transport/phrase.js';
import { installAlphabet, letter, prepareType } from '../../src/transport/press.js';
import { grains } from '../../src/transport/pressure.js';
import { followSource, mix, stageSize } from '../../src/transport/setting.js';

const id = (key) => document.getElementById(key);
const dt = 1 / 30;
export const stage = { ...stageSize(1280, 720, false), density: 0.75 };
const count = new Intl.NumberFormat('en-US');

// Meter each photograph once. Measure the moving edge at the centre
// of each light cell to avoid a GPU readback every time the user seeks.
function measure(picture) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 72;
  const c = canvas.getContext('2d');
  c.drawImage(picture, 0, 0, 128, 72);
  return meter(c.getImageData(0, 0, 128, 72).data);
}

function exposure(a, b, veil) {
  const rgb = new Uint8Array(a.length);
  for (let k = 0; k < rgb.length; k += 3) {
    const i = k / 3;
    const t = exposureAt(veil, ((i % 32) + 0.5) / 32, (Math.floor(i / 32) + 0.5) / 18);
    for (let j = k; j < k + 3; j++) rgb[j] = Math.round(mix(a[j], b[j], t));
  }
  return rgb;
}

// Run the four seconds before the excerpt through the same musical
// memory as the viewer. Store the small inputs, never a filmstrip.
export function cues(nets, seed, clip, path, before, after) {
  const response = new Response(nets, seed ^ 0x95e22a41);
  const perform = counterpoint(nets.counterpoint, seed);
  const write = counterpoint(nets.calligraphy, seed ^ 0x76b4535e);
  const read = phrasing();
  const scan = scanLines();
  const a = measure(before),
    b = measure(after);
  const { source: from, destination: to } = path[0];
  const h1 = shore(from),
    h2 = shore(to);
  return clip.levels.map(([bass, mid, high, beat, level, edge, ...detail], i) => {
    response.step(dt, { bass, mid, high, beat, level, edge, detail });
    const pass = path[i - 120];
    const phase = pass?.controls[0] ?? 0;
    const veil = pass ? scan(pass, 16 / 9) : null;
    const memory = response.memory.data;
    const script = write(1, pass ? to : from, pass, memory);
    const frame = readScene({
      type: 'midwinter-scene',
      from,
      to: pass ? to : from,
      phase,
      veil,
      reveal: veil?.subarray(-128),
      notes: perform(1, pass ? to : from, pass, memory),
      shore: h1 == null || h2 == null ? (h1 ?? h2) : mix(h1, h2, phase),
      light: veil ? exposure(a, b, veil) : a,
      script,
      memory: Int8Array.from(memory, (v) => Math.round(127 * Math.min(1, Math.max(-1, v)))),
      bass: 0.59 * response.mass[0] + 0.41 * response.punch[0],
      level: 0.3 * level + 0.46 * response.mass[3] + 0.24 * response.punch[3],
      strike: response.punch[3],
      sparkle: response.punch[2],
      high: 0.35 * response.punch[2] + 0.38 * response.mass[2] + 0.27 * high,
    });
    const voice = read(frame, dt, false);
    const sound = {
      clock: i * dt,
      dt,
      flash: frame.strike,
      air: frame.sparkle,
      bass: frame.bass,
      level: frame.level,
      script: Float32Array.from(script, (v) => v / 127),
      memory: voice.memory.slice(),
      voice: voice.voice.slice(),
      crossing: () => phase,
    };
    return { frame, sound };
  });
}

// Precompute the landing and its slow change of exposure in time order.
// A drag back to frame 25 then gets the same hand, prior and source light
// as normal playback. Each still evaluates its own local strokes and water.
export function sequence(ctx, title, recording) {
  const singer = performanceForTitle();
  const player = { title, serial: 1, recall: 0, playing: false };
  prepareType(title, true, Infinity);
  const out = [];
  const lead = 56;
  let spot;
  for (let i = lead; i < recording.length; i++) {
    const { frame, sound } = recording[i];
    const step = (t) => singer.step(t, player, sound.script, sound, stage.length, false, false);
    let take = step(dt);
    if (i === lead) {
      // Finish time-sliced preparation before advancing the score.
      take = step(0.14);
      for (let j = 0; !take && j < 64; j++) take = step(0);
      if (!take) throw Error('Unable to set the line');
      if (!take.line.dots.length || !take.line.width) return null;
      spot = drawLine(ctx, take, stage, frame, sound);
      take.release = Infinity;
      player.playing = true;
    }
    if (i >= 120) out.push({ ...take, enter: 1, amount: 1, spot: { ...spot, source: { ...spot.source } } });
    followSource(spot, frame, dt);
  }
  return out;
}

function bounds(mark) {
  const {
    xy,
    dims: [, x, y, w, h],
  } = mark;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    const u = x + w * xy[i],
      v = y + h * xy[i + 1];
    x0 = Math.min(x0, u);
    y0 = Math.min(y0, v);
    x1 = Math.max(x1, u);
    y1 = Math.max(y1, v);
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, extent: Math.max(0.04, x1 - x0, y1 - y0) };
}

// Direct marks consume a prefix of the 1,301-stride permutation. A brush
// uses all its spans at a lower density. Highlight exactly the rows used
// in the player, retaining even isolated points in the background layer.
function dots(c, mark, n, box) {
  const {
    xy,
    dims: [, x, y, w, h],
  } = mark;
  const scale = 342 / box.extent;
  const rows = xy.length >> 1;
  c.fillStyle = '#11131e';
  c.fillRect(0, 0, 480, 540);
  c.fillStyle = '#2a2d40';
  for (let i = 0; i < 8; i++) {
    c.fillRect(44 + 56 * i, 40, 1, 392);
    c.fillRect(44, 40 + 56 * i, 392, 1);
  }
  let dx = 0,
    dy = 0;
  for (let layer = 0; layer < 2; layer++) {
    const size = layer ? 4 : 2.6;
    c.fillStyle = layer ? '#a5f3df' : '#646883';
    for (let j = 0; j < (layer ? n : rows); j++) {
      const k = layer && mark.shaped ? Math.floor((j * rows) / n) : j;
      const px = 240 + scale * (x + w * xy[k * 2] - box.cx);
      const py = 236 + scale * (y + h * xy[k * 2 + 1] - box.cy);
      c.fillRect(px - size / 2, py - size / 2, size, size);
      if (layer) {
        dx += px - 240;
        dy += py - 236;
      }
    }
  }
  return { dx: dx / (scale * n), dy: dy / (scale * n) };
}

// The lab holds the readable phrase for the whole crossing. All grains
// then reach the plate in line order. Tap the real deposits, including
// the pressure and tint of each point, without reading back a scene pixel.
class Magnifier extends Exposure {
  constructor() {
    super(document.createElement('canvas'));
    this.sample = new Float32Array(2048 * 7);
  }
  focus(selection) {
    const required = selection.n * 7;
    if (this.sample.length < required) this.sample = new Float32Array(required);
    this.first = selection.first;
    this.last = this.first + selection.n;
    this.index = 0;
    this.used = 0;
  }
  grain(x, y, r, pressure, tx, ty, red, green, blue) {
    super.grain(x, y, r, pressure, tx, ty, red, green, blue);
    const i = this.index++;
    if (i < this.first || i >= this.last) return;
    const k = this.used;
    this.sample[k] = x;
    this.sample[k + 1] = y;
    this.sample[k + 2] = r;
    this.sample[k + 3] = pressure;
    this.sample[k + 4] = red;
    this.sample[k + 5] = green;
    this.sample[k + 6] = blue;
    this.used += 7;
  }
  show(c, selection, em) {
    if (this.used !== selection.n * 7) throw Error('The selected stroke did not reach the lens');
    const rows = this.sample;
    // Match the centre of mass of the printed subset to its origins.
    // A single spark at the edge must not throw the lens off the letter.
    let xSum = 0,
      ySum = 0;
    for (let k = 0; k < this.used; k += 7) {
      xSum += rows[k];
      ySum += rows[k + 1];
    }
    const q = 342 / (em * Math.max(0.4, selection.box.extent));
    const cx = xSum / selection.n - selection.dx * em,
      cy = ySum / selection.n - selection.dy * em;
    c.save();
    c.beginPath();
    c.rect(480, 0, 480, 540);
    c.clip();
    c.fillStyle = '#0c0d1a';
    c.fillRect(480, 0, 480, 540);
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < this.used; k += 7) {
      const x = 720 + q * (rows[k] - cx),
        y = 236 + q * (rows[k + 1] - cy);
      const r = Math.min(4.2, Math.max(1.4, 1.63 * rows[k + 2]));
      c.fillStyle =
        'rgb(' +
        Math.round(rows[k + 4]) +
        ',' +
        Math.round(rows[k + 5]) +
        ',' +
        Math.round(rows[k + 6]) +
        ')';
      c.globalAlpha = 0.034 * rows[k + 3];
      c.fillRect(x - 2 * r, y - 2 * r, 4 * r, 4 * r);
      c.globalAlpha = Math.min(0.88, 0.55 * rows[k + 3]);
      c.fillRect(x - 0.67 * r, y - 0.67 * r, 1.34 * r, 1.34 * r);
    }
    c.restore();
  }
}

export function studyType(nets, rescore) {
  const entry = id('line'),
    menu = id('mark');
  const ink = id('writing');
  const c = ink.getContext('2d');
  c.scale(stage.density, stage.density);
  const plate = new Magnifier();
  const proof = id('proof').getContext('2d');
  const solo = id('solo').getContext('2d');
  solo.scale(stage.density, stage.density);
  const gesture = id('gesture');
  const strings = ['wireA', 'wireB'].map((key) => id(key).getContext('2d'));
  let motion,
    weighted = false;
  let data,
    frames,
    selection,
    current = 0,
    prepared = false,
    delay;
  function draw(index) {
    current = index;
    if (weighted) {
      motion.draw(index, c, strings[0], false);
      motion.draw(index, solo, strings[1], true);
      return;
    }
    const frozen = frames[index];
    const { frame, sound } = data[index + 120];
    const spot = { ...frozen.spot, source: { ...frozen.spot.source } };
    c.clearRect(0, 0, stage.width, stage.height);
    plate.focus(selection);
    drawLine(c, { ...frozen, spot }, stage, frame, sound, plate);
    plate.show(proof, selection, spot.height);
  }
  function inspect() {
    const { line } = frames[0];
    const { mark } = line.spans[Number(menu.value)];
    const n = grains(line.em, mark);
    const box = bounds(mark);
    let first = 0;
    for (let j = 0; j < Number(menu.value); j++) first += grains(line.em, line.spans[j].mark);
    selection = { first, n, box, ...dots(proof, mark, n, box) };
    id('raw').textContent =
      count.format(mark.xy.length / 2) + (mark.shaped ? ' brush points' : ' learned points');
    id('printed').textContent = count.format(n) + ' live grains';
    draw(current);
  }
  function set() {
    clearTimeout(delay);
    if (!data || id('typesetter').hidden) return;
    const title = entry.value.normalize().trim() || entry.defaultValue;
    frames = sequence(c, title, data);
    const sample = !frames || !entry.value.trim();
    if (!frames) frames = sequence(c, entry.defaultValue, data);
    const previous = menu.value || (title === entry.defaultValue ? '1' : '0');
    const { line } = frames[0];
    if (weighted) {
      motion = weightStudy(stage, frames, data, gesture.value);
      id('recipe').textContent =
        (sample ? 'Sample · ' : '') +
        motion.label +
        ' · ' +
        count.format(line.dots.length / 4) +
        ' particles';
      draw(current);
      return;
    }
    const letters = new Map();
    for (const key of sample ? entry.defaultValue : title) {
      const glyph = letter(key, true);
      if (glyph) letters.set(glyph, key);
    }
    menu.replaceChildren(
      ...line.spans.flatMap(({ mark }, i) =>
        mark.xy.length ? [new Option(i + 1 + ' · ' + (letters.get(mark) ?? 'Brush'), String(i))] : []
      )
    );
    menu.value = previous;
    if (menu.selectedIndex < 0) menu.selectedIndex = 0;
    const marks = new Set(line.spans.map((s) => s.mark).filter((m) => !m.shaped));
    const fallback = line.spans.some((s) => s.mark.shaped);
    const parts = [];
    if (marks.size) parts.push(marks.size + ' character ' + (marks.size === 1 ? 'GAN' : 'GANs'));
    if (fallback) parts.push('trained brush');
    id('recipe').textContent =
      (sample ? 'Sample · ' : '') +
      count.format(line.dots.length / 4) +
      ' particles in the first phrase · ' +
      parts.join(' + ');
    inspect();
  }
  menu.onchange = inspect;
  gesture.onchange = set;
  function edit() {
    clearTimeout(delay);
    if (!rescore()) set();
  }
  entry.addEventListener('input', () => {
    clearTimeout(delay);
    delay = setTimeout(edit, 220);
  });
  entry.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) edit();
  });
  return {
    draw,
    show(active, weight, musical) {
      clearTimeout(delay);
      weighted = weight;
      motion = null;
      ink.hidden = !active && !weighted;
      id('typesetter').hidden = ink.hidden && !musical;
      id('typesetter').classList.toggle('music-only', ink.hidden && musical);
      id('microscope').hidden = menu.parentElement.hidden = !active;
      id('solo').hidden = gesture.parentElement.hidden = !weighted;
      for (const pen of strings) pen.canvas.hidden = !weighted;
      if (!active && !weighted) {
        data = frames = null;
        if (!musical) return;
      }
      if (!prepared) {
        installAlphabet(TITLE_BOOK);
        prepared = true;
      }
    },
    prepare(seed, clip, path, first, second) {
      data = cues(nets, seed, clip, path, first, second);
      set();
    },
  };
}
