import { paperClock } from '../clock.js';
import { random, clamp, mix } from '../random.js';
import { Currents } from '../weather-code.js';
import { Movement } from '../holidays/direction.js';
import { Playlist } from './playlist.js';
import { pieces } from './catalog.js';
import { Spectrum } from './meter.js';
import { Motion } from './motion.js';
import { sketches } from './sketches.js';

import { paper } from '../pad.js';

// Flat illustrations for browsers without accelerated WebGL. All scenes
// use the same music interpretation, director and three learned fields
// as their 3D counterparts. Reuse one layer to draw the departing view.
function sheet(models, row, stroke) {
  const { name, seed } = row;
  const rng = random(seed);
  const air = new Currents(models, random(seed ^ 2145));
  const driver = new Movement(models.nets[name], seed, row.arrival);
  const meter = new Spectrum(models.nets, seed);
  const motion = new Motion(name, driver, meter);
  row.pose = motion.pose;
  if (MIDWINTER_QA) row.meter = meter;
  const nets = pieces[name].slice(1).map((n) => models.nets[n]);
  const sample = (i) => nets[i].sample(rng, 0.183);
  const fields = nets.map((_, i) => Array.from({ length: 512 }, () => sample(i)));
  const hues = [
    ['#55d8fa', '#7376ff', '#ff6b4d'],
    ['#4bffcc', '#567aff', '#f8ba53'],
    ['#ffc044', '#ff3e76', '#7ab9ff'],
    ['#47d1ff', '#bd54f7', '#ffca66'],
  ];
  const colors = hues[Math.floor(clamp(0.5 + 0.37 * driver.pose[9] + 0.21 * driver.pose[6], 0, 0.9999) * 4)];
  const data = {
    cache: {},
    nets: models.nets,
    gaits: models.gaits,
    stroke,
    design: driver.pose.slice(),
    a: fields[0],
    b: fields[1],
    d: fields[2],
    colors,
    meter,
    ...motion.response,
    m: motion.resonance,
    lightLevel: meter.lightLevel,
    lightBands: meter.lightBands,
    v: motion.pose,
  };
  // Advance time-sensitive sketches on the same 30 Hz clock as the sound.
  const simulate = sketches[name].prepare?.(data);
  // Some sketches stage a continuous action. Integrate their tempo here
  // so a pause in the music can never jump them to a different pose.
  let musicalTime = 0,
    previousTime = 0;
  const advance = paperClock((dt, music) => {
    motion.capture();
    air.advance(dt, music);
    meter.step(dt, air);
    simulate?.(dt);
    previousTime = musicalTime;
    musicalTime += dt * (0.16 + 0.84 * meter.activity);
    driver.step(dt, air);
  });
  return (pad, music, now) => {
    const { c, rect, gradient } = pad;
    data.historyBlend = advance(row.elapsed, music, now);
    motion.read(data.historyBlend);
    data.musicalTime = mix(previousTime, musicalTime, data.historyBlend);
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
    const { tideIn, tideOut } = data;
    for (let i = 0; i < 512; i++) {
      const x =
        w * (fields[0][i][0] + 0.51 * fields[1][i][3]) +
        0.036 * w * Math.cos(t + i + 0.93 * tideIn[0]) +
        0.029 * w * tideOut[1];
      const y =
        h * (fields[2][i][2] + 0.61 * fields[1][i][2]) +
        0.047 * h * Math.sin(t * 0.56 + i + 0.71 * tideOut[2]) +
        0.034 * h * tideIn[3];
      const size = 1.6 + 0.68 * fields[2][i][0] + meter.lightBands[i % 12] * 1.29;
      rect(x, y, size, size, '#bedff246');
    }
    c.translate(49 * v[4] + 11 * tideOut[0], 28 * v[5] + 8 * tideOut[3]);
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
  const prepare = (row) => (row.sketch ??= sheet(models, row, crossing.stroke));
  return {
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
      const level = prepare(current)(pad, music, crossing.motion.now);
      if (outgoing) prepare(outgoing)(overlay, music, crossing.motion.now);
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
