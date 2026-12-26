import { mix, random, shuffled, smooth, TAU } from '../../../random.js';
import { Cartoon, COLS, EDGE, ROWS, WOVEN } from '../loom-cartoon.js';
import { Troupe } from '../loom-troupe.js';

const { abs, floor, max, min, round, sin } = Math;
const sets = [
  {
    silks: [
      '#f4e6cb',
      '#9fa5c6',
      '#efc096',
      '#eeb03a',
      '#0d0a2c',
      '#d9452e',
      '#15907f',
      '#182a74',
      '#1b7146',
      '#86a53e',
    ],
    ground: ['#11163f', '#1b2768', '#284391', '#3f6fb0'],
  },
  {
    silks: [
      '#f4e6cb',
      '#bfa4aa',
      '#efc394',
      '#eeb142',
      '#230611',
      '#1f78a5',
      '#d9793a',
      '#1d2b5e',
      '#2c6a4e',
      '#969e40',
    ],
    ground: ['#4c0a1c', '#6d1022', '#8f1f2a', '#b8433a'],
  },
];
const names = ['silk', 'shade', 'pale', 'gold', 'line', 'a', 'b', 'deep', 'leaf', 'lime'];
const canvasOf = (width, height) => {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  return [canvas, canvas.getContext('2d')];
};

// The loom without its depths: a cloth that grows downwards from the comb, a
// row to each pick, striped with the music of that moment; the creatures woven
// into it; and above it the warp, which sounds where they jump into it.
function setUp({ a, b, d, design }) {
  const rng = random(floor(1e6 * abs(design[0] + 2 * design[7])) + 5);
  const set = sets[design[3] > 0 ? 1 : 0];
  const inks = Object.fromEntries(names.map((name, i) => [name, set.silks[i]]));
  const order = shuffled(['meadow', 'sea', 'night'], rng);
  const rows = [a, b, d];
  const w = {
    seed: floor(1e6 * rng()),
    sample: (i) => rows[i % 3][floor(rng() * rows[i % 3].length)],
  };
  const [ground, g] = canvasOf(COLS, WOVEN);
  const loom = {
    set,
    inks,
    ground,
    g,
    cartoon: new Cartoon(w, inks, order, []),
    troupe: new Troupe(order, design, rng),
    laid: 318,
    flash: 0,
    way: 1,
    age: 9,
    since: 0,
    armed: true,
  };
  for (let r = 0; r < WOVEN; r++) {
    const old = Array.from(
      { length: 12 },
      (_, i) => 0.42 + 0.4 * sin(0.11 * r * (1 + 0.09 * i) + 3 * a[i][0]),
    );
    lay(loom, old, r % 16 === 0);
  }
  return loom;
}

function lay({ g, ground, set, inks }, levels, beat) {
  g.globalCompositeOperation = 'copy';
  g.drawImage(ground, 0, 1);
  g.globalCompositeOperation = 'source-over';
  const half = COLS / 2,
    strip = [set.ground[0], set.ground[2], inks.b, inks.a, inks.gold, inks.silk];
  for (let i = 0; i < half; i += 4) {
    const border = half - i <= EDGE;
    const q = border ? (half - i) / EDGE : i / (half - EDGE);
    const at = min(10.99, 11 * q),
      j = floor(at);
    const v = mix(levels[j], levels[j + 1], smooth(0, 1, at - j));
    g.fillStyle = border
      ? beat
        ? inks.gold
        : strip[min(5, floor(6 * v))]
      : set.ground[v > 0.76 ? 3 : v > 0.52 ? 2 : v > 0.27 ? 1 : 0];
    g.fillRect(half + i, 0, 4, 1);
    g.fillRect(half - i - 4, 0, 4, 1);
  }
}

export function loom(pad) {
  const { c, w, h, musicalTime: t, m, cache, clock, punch, lightBands, meter } = pad;
  const it = (cache.loom ??= setUp(pad));
  const dt = min(0.1, max(0, t - (it.clock ?? t)));
  it.clock = t;
  it.age += dt;
  it.since += dt;
  // The comb strikes on the beat.
  if (punch[0] < 0.35) it.armed = true;
  if ((it.armed && punch[0] > 0.5 && it.age > 0.42) || it.age > 1) {
    it.armed = false;
    it.age = 0;
    it.way *= -1;
    it.beats = (it.beats ?? 0) + 1;
    it.laid += 2;
    lay(it, m, it.beats % 4 === 0);
    lay(it, m, false);
  }
  const lead = it.troupe.step(dt, it.laid, min(1, punch[0] + m[5]));
  if (it.since > 12 && meter.activity > 0.5) {
    it.troupe.ask();
    it.since = 0;
  }
  it.cartoon.prepare();
  if (!(clock - it.drawn < 0.07)) {
    it.drawn = clock;
    it.cartoon.draw(
      it.laid,
      t,
      0.9 * t,
      [...it.troupe.beasts.values()].filter((o) => o.kind !== 'sea' || o.spine),
    );
  }
  // Fit the width; above the fell there is room for a leap.
  const s = min((1.78 * w) / COLS, (1.38 * h) / WOVEN),
    fell = min(-0.1 * h, 190 * s - h),
    left = (-COLS / 2) * s,
    bare = ROWS - WOVEN;
  const glow = c.createRadialGradient(0.2 * w, -0.9 * h, 10, 0.2 * w, -0.9 * h, 1.1 * w);
  glow.addColorStop(0, `rgba(255,190,110,${0.75 + 0.2 * m[1]})`);
  glow.addColorStop(0.4, 'rgba(150,70,40,.35)');
  glow.addColorStop(1, 'rgba(20,8,20,0)');
  c.fillStyle = glow;
  c.fillRect(-1.3 * w, -1.3 * h, 2.6 * w, 2.6 * h);
  c.save();
  c.imageSmoothingEnabled = s < 1.5;
  // The bare warp, and whoever is in it.
  c.lineWidth = 0.42 * s * 2;
  for (let i = 1; i < COLS; i += 4) {
    const x = left + i * s,
      band = min(11, floor((abs(i - COLS / 2) / COLS) * 24));
    let swing = 5 * max(0, lightBands[band] - 0.2);
    for (const [tx, age, strength] of it.troupe.touches)
      swing += 16 * strength * Math.exp(-2.2 * age - ((i - tx) / 12) ** 2);
    const a = swing * s * sin(31 * t + i);
    c.strokeStyle = i % 8 < 4 ? 'rgba(255,214,150,.55)' : 'rgba(196,134,72,.5)';
    c.beginPath();
    c.moveTo(x, fell);
    c.quadraticCurveTo(x + a, fell - (bare * s) / 2, x, fell - 1.3 * bare * s);
    c.stroke();
  }
  c.globalAlpha = 0.86;
  c.drawImage(it.cartoon.canvas, 0, 0, COLS, bare, left, fell - bare * s, COLS * s, bare * s);
  c.globalAlpha = 1;
  // The cloth.
  c.drawImage(it.ground, left, fell, COLS * s, WOVEN * s);
  c.drawImage(it.cartoon.canvas, 0, bare, COLS, WOVEN, left, fell, COLS * s, WOVEN * s);
  // Threads: a fine grid, over and under.
  const grain = (it.grain ??= weave(c));
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = grain;
  c.translate(left, fell);
  c.scale(s / 2, s / 2);
  c.fillRect(0, 0, 2 * COLS, 2 * WOVEN);
  c.restore();
  const shade = c.createLinearGradient(0, fell, 0, fell + WOVEN * s);
  shade.addColorStop(0, 'rgba(255,214,150,.22)');
  shade.addColorStop(0.16, 'rgba(0,0,0,0)');
  shade.addColorStop(0.75, 'rgba(4,2,16,.05)');
  shade.addColorStop(1, 'rgba(4,2,16,.72)');
  c.fillStyle = shade;
  c.fillRect(left, fell, COLS * s, WOVEN * s);
  // Comb and shuttle.
  const strike = max(0, 1 - it.age / 0.28);
  const y = fell - mix(120, 6, strike * strike) * s;
  c.fillStyle = '#c98b3c';
  c.fillRect(left - 14, y - 4, COLS * s + 28, 7);
  c.fillStyle = '#ffdf9c';
  c.fillRect(left - 14, y - 4, COLS * s + 28, 1.6);
  const run = min(1, max(0, (it.age - 0.14) / 0.32)),
    x = it.way * mix(-1, 1, run) * (COLS / 2 + 30) * s,
    top = fell - 20 * s;
  c.strokeStyle = it.inks.a;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-it.way * (COLS / 2) * s, fell);
  c.quadraticCurveTo((x - it.way * (COLS / 2) * s) / 2, fell - 2, x, top);
  c.stroke();
  c.fillStyle = '#6e3a1e';
  c.beginPath();
  c.ellipse(x, top, 26 * s, 6 * s, 0, 0, TAU);
  c.fill();
  c.fillStyle = it.inks.a;
  c.fillRect(x - 9 * s, top - 3 * s, 18 * s, 5 * s);
  if (lead.act === 'strings')
    for (const [tx, age, strength, ty] of it.troupe.touches) {
      c.fillStyle = `rgba(255,232,170,${0.9 * strength * Math.exp(-4 * age)})`;
      c.beginPath();
      c.arc(left + tx * s, fell - (ty - round(it.laid)) * s, 3 + 9 * age, 0, TAU);
      c.fill();
    }
}

// Four by four threads of twill in gray, for multiplying.
function weave(c) {
  const [tile, g] = canvasOf(8, 8);
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 0, 8, 8);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const over = (x + y) % 4 === 0;
      g.fillStyle = over ? '#fff' : '#ececec';
      g.fillRect(2 * x, 2 * y, over ? 1 : 2, over ? 2 : 1);
    }
  return c.createPattern(tile, 'repeat');
}
