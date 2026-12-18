import { random, clamp, TAU } from '../random.js';
import { viewport } from '../viewport.js';
import { Currents } from '../weather-code.js';
import { Movement } from '../holidays/direction.js';
import { Playlist } from './playlist.js';
import { pieces } from './catalog.js';
import { Spectrum } from './meter.js';
import { Motion } from './motion.js';
import { Table } from './table.js';
import { sketches } from './sketches.js';

// Flat illustrations for browsers without accelerated WebGL. All scenes
// use the same music interpretation, director and three learned fields
// as their 3D counterparts. Reuse one layer to draw the departing view.
function paper(c) {
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function oval(x, y, w, h, color, width = 0, from = 0, to = TAU) {
    if (w <= 0 || h <= 0) return;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, from, to);
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function line(x, y, a, b, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  function spot(x, y, r, color) {
    if (r <= 0) return;
    const aura = c.createRadialGradient(x, y, 0, x, y, r);
    aura.addColorStop(0, color);
    aura.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - r, y - r, 2 * r, 2 * r, aura);
  }
  function bead(x, y, r, color) {
    if (r <= 0) return;
    const g = c.createRadialGradient(x - r * 0.32, y - r * 0.39, 0, x, y, r * 1.08);
    g.addColorStop(0, '#ffffec');
    g.addColorStop(0.27, color);
    g.addColorStop(0.81, '#10162a');
    g.addColorStop(1, color);
    oval(x, y, r, r, g);
  }
  function gradient(x, y, xx, yy, ...colors) {
    const g = c.createLinearGradient(x, y, xx, yy);
    colors.forEach((t, i) => g.addColorStop(i / (colors.length - 1), t));
    return g;
  }
  return { c, rect, line, oval, spot, bead, gradient };
}

function sheet(models, row) {
  const { name, seed } = row;
  const rng = random(seed);
  const air = new Currents(models, random(seed ^ 2145));
  const driver = new Movement(models.nets[name], seed);
  const meter = new Spectrum(models.nets, seed);
  const motion = new Motion(name, driver, meter);
  row.pose = motion.pose;
  if (MIDWINTER_QA) row.meter = meter;
  const nets = pieces[name].slice(1).map((n) => models.nets[n]);
  const sample = (i) => nets[i].sample(rng, 0.183);
  const fields = nets.map((_, i) => Array.from({ length: 512 }, () => sample(i)));
  const table = name === 'marbles' ? new Table(sample) : null;
  const hues = [
    ['#55d8fa', '#7376ff', '#ff6b4d'],
    ['#4bffcc', '#567aff', '#f8ba53'],
    ['#ffc044', '#ff3e76', '#7ab9ff'],
    ['#47d1ff', '#bd54f7', '#ffca66'],
  ];
  const colors = hues[Math.floor(clamp(0.5 + 0.37 * driver.pose[9] + 0.21 * driver.pose[6], 0, 0.9999) * 4)];
  const data = {
    a: fields[0],
    b: fields[1],
    d: fields[2],
    colors,
    table,
    meter,
    ...motion.response,
    m: motion.resonance,
    v: motion.pose,
  };
  let step = 0;
  return (pad, music) => {
    const { c, rect, gradient } = pad;
    const end = Math.floor(row.elapsed * 30 + 0.0001);
    if (!MIDWINTER_QA && end > step + 5) step = end - 5;
    for (; step < end; step++) {
      motion.capture();
      air.advance(1 / 30, music);
      meter.step(1 / 30, air);
      driver.step(1 / 30, air);
      table?.advance(1 / 30, driver.tempo, meter, driver.pose);
    }
    motion.read(row.elapsed * 30 - step);
    const { width, height } = c.canvas;
    const s = Math.min(height / 900, width / 1090);
    c.save();
    c.translate(width / 2, height / 2);
    c.scale(s, s);
    const w = width / (2 * s),
      h = height / (2 * s);
    rect(-w, -h, 2 * w, 2 * h, gradient(0, -h, 0, h, '#030714', '#141733', '#080315'));
    const t = motion.time;
    const v = data.v;
    for (let i = 0; i < 512; i++) {
      const x = w * (fields[0][i][0] + 0.51 * fields[1][i][3]) + 0.036 * w * Math.cos(t + i);
      const y = h * (fields[2][i][2] + 0.61 * fields[1][i][2]) + 0.047 * h * Math.sin(t * 0.56 + i);
      const size = 1.6 + 0.68 * fields[2][i][0] + meter.values[i % 12] * 1.29;
      rect(x, y, size, size, '#bedff246');
    }
    c.translate(49 * v[4], 28 * v[5]);
    const zoom = 0.967 + 0.076 * v[6];
    c.scale(zoom, zoom);
    c.lineJoin = c.lineCap = 'round';
    sketches[name]({ ...pad, ...data, w, h, t, clock: row.elapsed });
    c.restore();
    return air.level;
  };
}
export function visualCanvas(canvas, models, seed, crossing) {
  const only = MIDWINTER_QA ? window.testScene : null;
  const program = new Playlist(seed, only, models.nets.setlist);
  const pad = paper(canvas.getContext('2d', { alpha: false }));
  const overlay = paper(crossing.layer);
  function resize() {
    const [x, y] = viewport(1600);
    if (canvas.width !== x) canvas.width = x;
    if (canvas.height !== y) canvas.height = y;
    pad.c.resetTransform();
  }
  resize();
  const prepare = (row) => (row.sketch ??= sheet(models, row));
  return {
    resize,
    get pose() {
      return program.current.pose;
    },
    get name() {
      return program.current.name;
    },
    skip: () => program.skip(),
    draw(t, music) {
      const changed = program.advance(t, music);
      const { current, upcoming, outgoing, blend } = program;
      if (changed) {
        crossing.fixed = null;
        crossing.begin(outgoing.name, current.name, current.fade);
      }
      if (upcoming) prepare(upcoming);
      const level = prepare(current)(pad, music);
      if (outgoing) prepare(outgoing)(overlay, music);
      if (MIDWINTER_QA)
        return {
          scene: current.name,
          edition: 'music',
          days: null,
          title: null,
          level,
          spectrum: Array.from(current.meter.values),
          blend,
          layers: program.entries.length,
          upcoming: program.upcoming?.name,
          remaining: program.current.length - program.current.elapsed,
        };
    },
  };
}
