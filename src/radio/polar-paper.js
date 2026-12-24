// The fox that paints the sky, on paper: the same tale, the same two foxes,
// cut from flat color.
import { clamp, mix, random, smooth } from '../random.js';
import { watch } from './encounters.js';
import { chains, links } from './polar-fox.js';
import { strokes } from './polar-light.js';
import { FoxFires } from './polar-tale.js';

const { sin, cos, max, exp } = Math;
const nights = [
  ['#4fffc8', '#3fa9ff', '#c86aff'],
  ['#4dffe0', '#4a7dff', '#ff66b4'],
  ['#5dffa0', '#2fd0c0', '#6c92ff'],
  ['#4be6ff', '#6a66ff', '#ff58d8'],
];
const row = 2 * chains * links * 4;

function start(s) {
  const rng = random(Math.floor(1e6 * Math.abs(s.design[3] + 2 * s.design[9])));
  const cells = new Float32Array(strokes * 8);
  for (let i = 0; i < strokes; i++) cells[4 * i + 3] = -999;
  return {
    light: nights[Math.floor(4 * rng())],
    tale: new FoxFires(rng, cells, false),
    skin: new Float32Array(2 * row),
    clock: null,
    low: 0,
  };
}

export function polar(s) {
  const { c, w, h, t, m, v, a, b, clock, gradient, rect, spot, oval, line, lightBands } = s;
  const show = (s.cache.polar ??= start(s)),
    { tale, skin, light } = show,
    sky = watch(s.design);
  show.clock ??= clock;
  for (let n = 0; clock - show.clock > 1 / 30 && n < 6; n++) {
    const beat = m[0] - show.low > 0.1;
    show.low = mix(show.low, m[0], 0.2);
    tale.step(1 / 30, { beat, hit: 0.5 * s.punch[0], low: m[0] }, false);
    show.clock += 1 / 30;
  }
  if (clock - show.clock > 0.3) show.clock = clock;
  const p = tale.read(1),
    horizon = 109 + 21 * v[5],
    f = 2.4 * h;
  const lean = (p.tx - p.ex) / p.ez;
  const at = (x, y, z) => {
    const d = max(0.5, p.ez - z);
    return [f * ((x - p.ex) / d - lean), horizon - (f * (y - p.ey)) / d, f / d];
  };
  spot(0, horizon, 1.5 * w, '#33468a66');
  // What it has painted so far, a ribbon that turns into a curtain.
  const { cells } = tale;
  const curtain = (near) => {
    c.save();
    c.globalCompositeOperation = 'lighter';
    let last = null;
    for (let k = 0; k < tale.held * 30 && k < strokes; k += 3) {
      const age = tale.time - cells[4 * k + 3];
      const go = smooth(0.2, 5.2, age),
        open = smooth(0.1, 4.6, age),
        fold = 3.4 * cells[4 * k + 3];
      let x = cells[4 * k],
        y = cells[4 * k + 1],
        z = cells[4 * k + 2];
      x = mix(x, tale.small.x + (x - tale.small.x) * 0.6 + 13, go) + go * 1.15 * sin(0.83 * fold + 0.27 * t);
      y += go * (2.5 + 1.6 * sky.altitude + 0.5 * sin(0.62 * fold + 0.31 * t) + 0.5 * a[k % 256][0]);
      z -= go * (13 + 1.5 * sin(0.9 * fold + 0.2 * t));
      const [px, py, unit] = at(x, y, z);
      const tall =
        unit * mix(0.06, 4.6 * (0.7 + 0.4 * b[k % 256][1] + 0.4 * lightBands[k % 12]), open * open);
      const fade = smooth(19, 13, age) * p.left * (1 - p.weave) * smooth(0, 9, tale.held * 30 - k);
      const next = [px, py, tall];
      if (last && fade > 0.01 && near === go < 0.4 && Math.abs(last[0] - px) < 160) {
        c.fillStyle = gradient(
          0,
          py,
          0,
          py - tall,
          light[0] + 'ee',
          light[0] + '99',
          light[1] + '55',
          light[2] + '00',
        );
        c.globalAlpha = (near ? 1 : 0.72) * fade;
        c.beginPath();
        c.moveTo(last[0], last[1]);
        c.lineTo(px, py);
        c.lineTo(px, py - tall);
        c.lineTo(last[0], last[1] - last[2]);
        c.fill();
        if (near) line(last[0], last[1], px, py, light[0], 0.05 * unit);
      }
      last = next;
    }
    c.restore();
  };
  curtain(false);
  // Mountains, wood, water, snow.
  const pan = 9 * p.ex;
  const range = (n, base, high, color, seed) => {
    c.beginPath();
    c.moveTo(-1.3 * w, horizon + 2);
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * 2.6 * w,
        q = (x + pan) * 0.011 + seed;
      const peak = Math.abs(sin(q) + 0.5 * sin(2.3 * q + 1) + 0.24 * sin(5.7 * q) + 0.1 * sin(13 * q));
      c.lineTo(x, horizon - base - high * peak);
    }
    c.lineTo(1.3 * w, horizon + 2);
    c.fillStyle = color;
    c.fill();
  };
  range(360, 12, 52, '#39539a', sky.x);
  range(360, 6, 30, '#1c2d63', 3 + sky.x);
  rect(-1.3 * w, horizon - 7, 2.6 * w, 9, '#060b1c');
  rect(
    -1.3 * w,
    horizon,
    2.6 * w,
    1.2 * h - horizon + 2,
    gradient(0, horizon, 0, 1.2 * h, '#101d4a', '#0a1233'),
  );
  for (let i = 0; i < 26; i++) {
    const y = horizon + 5 + i * i * 0.35,
      x = 1.3 * w * sin(i * 7.3 + 0.13 * t);
    c.globalAlpha = 0.22 * p.sheen + 0.08;
    rect(x - 60 - 3 * i, y, 120 + 6 * i, 1.6, light[i % 3]);
  }
  c.globalAlpha = 1;
  const bank = at(0, 0, -2.4)[1],
    snow = at(0, 0, 0)[1];
  c.beginPath();
  c.moveTo(-1.3 * w, 1.2 * h + 2);
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60 - 0.5) * 2.6 * w;
    c.lineTo(x, bank + 5 * sin(0.006 * (x + 20 * pan)));
  }
  c.lineTo(1.3 * w, 1.2 * h + 2);
  c.fillStyle = gradient(0, bank, 0, 1.2 * h, '#8fa6da', '#3c4f93');
  c.fill();

  curtain(true);

  const outline = (from, chain, color, lo = 0, hi = 1, low = -1, high = 1) => {
    const o = from + 2 * chain * links * 4;
    const way = (k, side) => {
      const i = o + 4 * k,
        n = i + 4 * links,
        r = side * skin[i + 3] * (chain === 1 ? 1.6 : 1);
      return at(skin[i] + skin[n] * r, skin[i + 1] + skin[n + 1] * r, skin[i + 2]);
    };
    const first = Math.floor(lo * (links - 1)),
      end = Math.ceil(hi * (links - 1));
    c.beginPath();
    for (let k = first; k <= end; k++) c.lineTo(...way(k, high).slice(0, 2));
    for (let k = end; k >= first; k--) c.lineTo(...way(k, low).slice(0, 2));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  const fox = (from, big) => {
    const coat = big ? light[0] : '#1b1c26',
      far = big ? light[1] : '#101119',
      pale = big ? '#eafff6' : '#3a3c49',
      sock = big ? light[1] : '#20141a';
    for (const leg of [2, 4, 3, 5]) {
      outline(from, leg, leg % 2 ? coat : far);
      outline(from, leg, sock, 0.5, 1);
    }
    outline(from, 1, big ? light[2] : coat);
    outline(from, 1, pale, 0.72, 1);
    outline(from, 0, coat);
    outline(from, 0, pale, 0.3, 0.97, -1, -0.45);
    // Ears, eye and nose sit on the line of the head.
    const o = from,
      spotAt = (u, up, along = 0) => {
        const i = o + 4 * Math.round(u * (links - 1)),
          n = i + 4 * links,
          g = i + 4;
        const l = 1 / Math.hypot(skin[g] - skin[i], skin[g + 1] - skin[i + 1], 1e-5);
        return at(
          skin[i] + skin[n] * up + (skin[g] - skin[i]) * l * along,
          skin[i + 1] + skin[n + 1] * up + (skin[g + 1] - skin[i + 1]) * l * along,
          skin[i + 2],
        );
      };
    const size = big ? tale.big.size : 1;
    for (const [shift, color] of [
      [0.03, far],
      [0, coat],
    ]) {
      c.beginPath();
      c.lineTo(...spotAt(0.7, 0.05 * size, (shift - 0.05) * size).slice(0, 2));
      c.lineTo(...spotAt(0.7, 0.22 * size, (shift - 0.05) * size).slice(0, 2));
      c.lineTo(...spotAt(0.7, 0.05 * size, (shift + 0.045) * size).slice(0, 2));
      c.fillStyle = color;
      c.fill();
    }
    const [ex, ey, unit] = spotAt(0.8, 0.022 * size),
      r = unit * size;
    const shut = big ? p.shut > 0.5 : p.lids < 0.5;
    oval(ex, ey, 0.016 * r, (shut ? 0.003 : 0.014) * r, big ? '#160c12' : '#ff8a1e');
    const [nx, ny] = spotAt(0.975, 0);
    oval(nx, ny, 0.015 * r, 0.013 * r, '#160c12');
  };
  if (p.there > 0.01) {
    tale.big.write(skin.subarray(row), 0);
    c.globalAlpha = clamp(p.there * p.left);
    fox(row, true);
    c.globalAlpha = 1;
  }
  tale.small.write(skin, 0);
  const [sx] = at(tale.small.x, 0, 0);
  oval(sx, snow + 3, (0.42 * f) / p.ez, (0.045 * f) / p.ez, '#22306a66');
  fox(0, false);
  const tip = 4 * (3 * links - 1),
    [bx, by, unit] = at(skin[tip], skin[tip + 1], skin[tip + 2]);
  spot(bx, by, 0.5 * unit * (0.3 + p.wet), light[0] + '88');
  if (p.touch > 0.02) {
    const n = 4 * (links - 1),
      [x, y, k] = at(skin[n], skin[n + 1], skin[n + 2]);
    spot(x, y, k * (0.3 + 0.5 * p.touch), '#ffffffaa');
    for (let i = 0; i < 14; i++) {
      const q = 2.4 * i,
        r = k * (0.2 + 0.9 * (i / 14)) * (1 - exp(-3 * (1 - p.touch)));
      oval(x + r * cos(q), y + r * sin(q), 3, 3, light[i % 3]);
    }
  }
}
