import * as T from 'three';
import { TAU, clamp, mix, random } from '../../random.js';
import { needle, unicorn, dragon, phoenix } from './loom-beasts.js';
import { drawSilhouette } from './silhouette.js';

// The cartoon is what the weaver follows: one pixel is one crossing of a warp
// and a weft. Bare pixels are left to the ground, whose wefts are the music.
export const COLS = 640,
  ROWS = 548,
  BARE = 208, // rows above the last pick, where creatures only tint the warp
  WOVEN = ROWS - BARE,
  EDGE = 58,
  PANEL = 344;
const BAND = 30;
const { sin, cos, PI, floor, max, min, abs } = Math;

const canvasOf = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.lineJoin = c.lineCap = 'round';
  return [canvas, c];
};

function flower(p, x, y, size, trait, i) {
  const { k } = p;
  const petals = 5 + (abs(floor(3 * trait[0] + i)) % 4),
    lean = 0.35 * trait[1];
  p.at(x, y, lean, size, () => {
    p.thread(
      [
        [0, -1.5],
        [0.1, -0.8],
        [0, 0],
      ],
      k.leaf,
      1.7,
    );
    for (const s of [1, -1])
      p.limb(
        [
          [0.05, -1.15 + 0.2 * s],
          [0.34 * s, -0.95 + 0.2 * s],
          [0.62 * s, -0.62 + 0.2 * s],
        ],
        [0.03, 0.14, 0.01],
        k.leaf,
        null,
      );
    const [out, heart] = [
      [k.silk, k.gold],
      [k.a, k.gold],
      [k.gold, k.a],
      [k.pale, k.a],
    ][i % 4];
    for (let j = 0; j < petals; j++) {
      const a = (TAU * j) / petals + trait[2];
      p.dot(0.32 * cos(a), 0.32 * sin(a), 0.24 - 0.012 * petals, out, k.line, 1);
    }
    p.dot(0, 0, 0.19, heart, k.line, 1);
  });
}

function tree(p, x, y, size, trait, rng) {
  const { k } = p;
  p.at(x, y, 0, size, () => {
    const bend = 0.12 * trait[0];
    const crowns = [
      [bend, 1.5, 0.52],
      [-0.52, 1.12, 0.36],
      [0.56, 1.18, 0.38],
      [-0.25, 1.92, 0.33],
      [0.36, 1.84, 0.32],
    ];
    for (const [cx, cy] of crowns.slice(0, 3))
      p.limb(
        [
          [0, 0.35],
          [cx * 0.4, 0.75],
          [cx, cy],
        ],
        [0.07, 0.05, 0.03],
        k.gold,
      );
    p.limb(
      [
        [0, -0.12],
        [0.03, 0.3],
        [bend * 0.5, 0.8],
      ],
      [0.13, 0.075, 0.06],
      k.gold,
    );
    for (const [cx, cy, r] of crowns) {
      const lobes = [];
      for (let j = 0; j < 18; j++) {
        const a = (TAU * j) / 18,
          q = r * (j % 2 ? 1.08 : 0.9);
        lobes.push([cx + q * cos(a), cy + q * sin(a)]);
      }
      p.shape(lobes, k.leaf);
    }
    for (const [cx, cy, r] of crowns)
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4,
          q = r * Math.sqrt((j + 0.5) / 16);
        const x = cx + q * cos(a),
          y = cy + q * sin(a),
          b = a + 0.6 * rng();
        if (j % 5 === 2) p.dot(x, y, 0.062, j % 2 ? k.a : k.gold, k.line, 1);
        else
          p.limb(
            [
              [x - 0.07 * cos(b), y - 0.07 * sin(b)],
              [x, y],
              [x + 0.08 * cos(b), y + 0.08 * sin(b)],
            ],
            [0.004, 0.034, 0.004],
            j % 2 ? k.b : k.lime,
            null,
          );
      }
  });
}

// Hills in overlapping scales, the oldest way to weave a landscape.
function hill(p, [from, to], height, lift, colors, trait) {
  const { c, k } = p;
  const top = (x) => {
    const q = (x - from) / (to - from);
    return (
      lift + height * sin(PI * clamp(q)) ** (0.8 + 0.25 * trait[3]) * (1 + 0.1 * sin(9 * q + 4 * trait[4]))
    );
  };
  const line = [[from, -40]];
  for (let j = 0; j <= 24; j++) {
    const x = mix(from, to, j / 24);
    line.push([x, top(x)]);
  }
  line.push([to, -40]);
  p.shape(line, colors[0]);
  p.within(line, () => {
    const step = 34;
    for (let row = 0; row < 8; row++) {
      const drop = 16 * row;
      for (let x = from - step + (row % 2) * step * 0.5; x < to + step; x += step) {
        const y = top(clamp(x, from, to)) - 9 - drop;
        for (let ring = 0; ring < 3; ring++) {
          c.beginPath();
          c.arc(x, y - 13, 20 - 5.5 * ring, 0, PI);
          c.closePath();
          c.fillStyle = colors[(ring + row) % colors.length];
          c.fill();
          c.strokeStyle = ring ? k.gold : k.line;
          c.lineWidth = ring ? 1 : 1.8;
          c.stroke();
        }
      }
    }
  });
}

function cloud(p, x, y, size, trait, tone = 0) {
  const { k, c } = p;
  p.at(x, y, 0, size, () => {
    const puffs = [
      [-0.85, 0, 0.3],
      [-0.4, 0.22, 0.4],
      [0.12, 0.36 + 0.08 * trait[5], 0.46],
      [0.62, 0.14, 0.36],
      [1.0, -0.04, 0.24],
    ];
    const tail = [
      [-1.0, -0.16],
      [-1.5, -0.24],
      [-2.0, -0.16],
      [-2.5, -0.26],
    ];
    p.limb(tail, [0.13, 0.09, 0.06, 0.005], k.silk);
    const all = (fill, grow) => {
      c.beginPath();
      for (const [a, b, r] of puffs) {
        c.moveTo(a + r + grow, b);
        c.arc(a, b, r + grow, 0, TAU);
      }
      c.rect(-0.95, -0.28 - grow, 1.95, 0.4);
      c.fillStyle = fill;
      c.fill();
    };
    all(k.line, 1.5 * p.fine);
    all(k.silk, 0);
    for (const [a, b, r] of puffs) {
      const curl = [];
      for (let j = 0; j <= 14; j++) {
        const q = j / 14,
          t = 4.4 - 7.4 * q;
        curl.push([a + r * (0.86 - 0.72 * q) * cos(t), b + r * (0.86 - 0.72 * q) * sin(t)]);
      }
      p.thread(curl, tone ? k.b : k.a, 1.7);
    }
    p.thread(
      [
        [-1.0, -0.2],
        [0, -0.2],
        [0.95, -0.17],
      ],
      k.gold,
      1.4,
    );
  });
}

// Three peaks out of a sea of straight waves, as on the hem of a robe of state.
function peaks(p, x, y, size, trait) {
  const { k } = p;
  const mountain = (cx, height, half, fill) => {
    for (let ring = 0; ring < 6; ring++) {
      const q = 1 - ring * 0.17,
        w = half * q,
        h = height * q;
      const jag = 0.09 * half;
      p.shape(
        [
          [cx - w, -0.3],
          [cx - w * 0.86, h * 0.36],
          [cx - w * 0.46, h * 0.62],
          [cx - w * 0.36 + jag, h * 0.9],
          [cx, h * (1.06 + 0.05 * trait[1])],
          [cx + w * 0.36, h * 0.88],
          [cx + w * 0.5, h * 0.58],
          [cx + w * 0.86, h * 0.34],
          [cx + w, -0.3],
        ],
        fill[ring % fill.length],
        ring ? k.gold : k.line,
        ring ? 0.6 : 1.6,
      );
    }
  };
  p.at(x, y, 0, size, () => {
    mountain(-0.62, 0.72, 0.42, [k.b, k.deep, k.b, k.pale]);
    mountain(0.66, 0.8, 0.44, [k.a, k.deep, k.a, k.pale]);
    mountain(0, 1.25, 0.52, [k.deep, k.b, k.silk, k.b]);
  });
}

function surf(p, base, t, tall) {
  const { k, c } = p;
  // Diagonal stripes of standing water below, scales of waves on top.
  const hues = [k.b, k.pale, k.deep, k.gold, k.a, k.silk, k.deep];
  for (let row = 3; row >= 0; row--) {
    const y = base + tall * (0.42 + 0.16 * row) + 2.5 * sin(t * 1.4 + row);
    const step = 62;
    const drift = (row % 2 ? 1 : -1) * 9 * t + 31 * (row % 2);
    const from = EDGE - step + (((drift % step) + step) % step);
    for (let x = from - step; x < COLS - EDGE + step; x += step)
      for (let ring = 0; ring < 5; ring++) {
        c.beginPath();
        c.arc(x, y - 22, 34 - 6.6 * ring, 0, TAU);
        c.fillStyle = [k.deep, k.b, k.silk, k.b, k.deep][ring];
        c.fill();
        c.strokeStyle = ring ? k.b : k.line;
        c.lineWidth = ring ? 1 : 2.4;
        c.stroke();
      }
    if (row === 3)
      for (let x = from - step / 2; x < COLS - EDGE + step; x += step * 2) {
        // Foam with claws.
        const curl = [];
        for (let j = 0; j <= 12; j++) {
          const q = j / 12,
            a = -0.6 + 5 * q;
          curl.push([
            x + 21 * (1 - 0.7 * q) * cos(a),
            y + 15 + 21 * (1 - 0.7 * q) * sin(a) + 3 * sin(t * 2 + x),
          ]);
        }
        p.limb(curl, (q) => 5.5 * sin(PI * clamp(0.15 + 0.85 * (1 - q))) + 1, k.silk);
        for (const d of [-9, 2, 13]) p.dot(x + d, y + 44 + 5 * sin(t * 2.4 + d + x), 3.2, k.silk, k.line, 1);
      }
  }
  c.save();
  c.beginPath();
  c.rect(EDGE, base - 6, COLS, tall * 0.36);
  c.clip();
  for (let i = -12; i < 60; i++) {
    c.beginPath();
    const x = EDGE + i * 13;
    for (let j = 0; j <= 6; j++)
      c.lineTo(x + j * 11, base - 8 + j * tall * 0.07 + 3 * sin(j * 1.1 + t + 0.35 * i));
    c.strokeStyle = hues[((i % 7) + 7) % 7];
    c.lineWidth = 9.4;
    c.stroke();
  }
  c.restore();
}

function orb(p, x, y, r, t, face) {
  const { k } = p;
  for (let j = 0; j < 16; j++) {
    const a = (TAU * j) / 16 + 0.12 * t,
      long = j % 2 ? 1.62 : 1.95;
    p.limb(
      [
        [x + 0.9 * r * cos(a), y + 0.9 * r * sin(a)],
        [x + 1.3 * r * cos(a + 0.09), y + 1.3 * r * sin(a + 0.09)],
        [x + long * r * cos(a), y + long * r * sin(a)],
      ],
      [r * 0.17, r * 0.11, 0.3],
      j % 2 ? k.a : k.gold,
      k.line,
      1,
    );
  }
  p.dot(x, y, r, k.gold);
  p.dot(x, y, r * 0.82, k.pale, k.a, 0.8);
  if (!face) return;
  for (const s of [1, -1]) {
    p.limb(
      [
        [x + s * 0.16 * r, y + 0.2 * r],
        [x + s * 0.34 * r, y + 0.28 * r],
        [x + s * 0.52 * r, y + 0.16 * r],
      ],
      [0.4, r * 0.07, 0.4],
      k.line,
      null,
    );
    p.dot(x + s * 0.44 * r, y - 0.16 * r, r * 0.13, k.a, null);
  }
  p.thread(
    [
      [x, y + 0.12 * r],
      [x + 0.09 * r, y - 0.16 * r],
      [x - 0.02 * r, y - 0.18 * r],
    ],
    k.line,
    1.3,
  );
  p.thread(
    [
      [x - 0.22 * r, y - 0.36 * r],
      [x, y - 0.47 * r],
      [x + 0.22 * r, y - 0.36 * r],
    ],
    k.line,
    1.6,
  );
}

function star(p, x, y, r, t) {
  const points = [];
  for (let j = 0; j < 16; j++) {
    const a = (TAU * j) / 16,
      q = j % 4 === 0 ? r : j % 2 === 0 ? 0.5 * r : 0.27 * r;
    points.push([x + q * cos(a + 0.2 * sin(t)), y + q * sin(a + 0.2 * sin(t))]);
  }
  p.c.beginPath();
  for (const [a, b] of points) p.c.lineTo(a, b);
  p.c.closePath();
  p.c.fillStyle = p.k.gold;
  p.c.fill();
}

function branch(p, side, y, size, trait) {
  const { k } = p,
    x = side > 0 ? EDGE - 6 : COLS - EDGE + 6;
  p.c.save();
  p.c.translate(x, y);
  p.c.scale(side, 1);
  p.at(0, 0, 0, size, () => {
    const arms = [
      [
        [0, 0],
        [0.7, 0.14],
        [1.3, 0.42],
        [2.0, 0.48],
      ],
      [
        [0.6, 0.12],
        [1.0, -0.12],
        [1.55, -0.18],
      ],
      [
        [1.05, 0.3],
        [1.25, 0.75],
        [1.65, 0.98],
      ],
      [
        [0.3, 0.05],
        [0.42, 0.5],
        [0.75, 0.82],
      ],
    ];
    arms.forEach((arm, i) => p.limb(arm, (q) => (i ? 0.045 : 0.085) * (1 - 0.8 * q), k.gold));
    let i = 0;
    for (const arm of arms)
      for (let j = 1; j < arm.length; j++)
        for (const s of [0, 0.5]) {
          const a = arm[j - 1],
            b = arm[j],
            fx = mix(b[0], a[0], s),
            fy = mix(b[1], a[1], s) + (i % 2 ? 0.13 : -0.13);
          i++;
          for (let h = 0; h < 5; h++) {
            const t = (TAU * h) / 5 + i + trait[2];
            p.dot(fx + 0.09 * cos(t), fy + 0.09 * sin(t), 0.075, i % 3 ? k.pale : k.a, k.line, 0.9);
          }
          p.dot(fx, fy, 0.045, k.gold, null);
        }
  });
  p.c.restore();
}

export class Cartoon {
  constructor(w, colors, order, guests = ['hare', 'staga', 'songbird', 'courser', 'dolphin', 'firebird']) {
    Object.assign(this, { w, k: colors, order });
    [this.canvas, this.c] = canvasOf(COLS, ROWS);
    this.panels = new Map();
    // The dream figures run along the bands between the pictures.
    this.guests = guests;
    this.sprites = [];
    this.base = 0;
    // The one great picture of a great moment, from row `bottom` to row `cut`.
    this.feast = null;
  }
  // One step of the slow work, called on every tick: small figures first, then
  // the picture that comes next.
  prepare() {
    if (this.sprites.length < this.guests.length) {
      this.pen ??= drawSilhouette(this.w.models.nets[this.guests[this.sprites.length]]);
      const { done, value } = this.pen.next();
      if (!done) return;
      this.pen = null;
      this.sprites.push(value);
    } else this.start(floor((this.base + ROWS) / PANEL) + 1).work.next();
  }
  start(n) {
    if (this.panels.has(n)) return this.panels.get(n);
    for (const key of this.panels.keys()) if (key < n - 3) this.panels.delete(key);
    const [canvas, c] = canvasOf(COLS, PANEL + 120);
    c.setTransform(1, 0, 0, -1, 0, canvas.height);
    c.beginPath();
    c.rect(EDGE, BAND, COLS - 2 * EDGE, canvas.height);
    c.clip();
    const p = needle(c, this.k, 1),
      rng = random((this.w.seed ^ 0x51f7) + 977 * n);
    const work = this[this.order[n % this.order.length]](p, rng, this.w.sample(n % 3, 0.25));
    const panel = { canvas, work };
    this.panels.set(n, panel);
    return panel;
  }
  static_(n) {
    const { canvas, work } = this.start(n);
    while (!work.next().done);
    return canvas;
  }
  // Pictures that stand still.
  *meadow(p, rng, trait) {
    const { k } = p;
    orb(p, 480, 268, 25, 0, true);
    cloud(p, 200, 268, 26, trait);
    yield;
    hill(p, [EDGE - 60, 330], 74, 44, [k.deep, k.leaf, k.b], trait);
    hill(p, [300, 700], 96, 40, [k.leaf, k.deep, k.lime], this.w.sample(1, 0.2));
    yield;
    tree(p, 122, 104, 64, trait, rng);
    tree(p, 532, 128, 56, this.w.sample(0, 0.2), rng);
    yield;
    hill(p, [EDGE - 80, 420], 38, 34, [k.b, k.deep, k.leaf], trait);
    hill(p, [250, 740], 34, 32, [k.deep, k.leaf, k.b], trait);
    yield;
    for (let i = 0; i < 24; i++) {
      const x = EDGE + 18 + ((i * 61.8 + 30 * rng()) % (COLS - 2 * EDGE - 34));
      flower(p, x, 54 + 34 * rng() + 12 * sin(x * 0.012), 11 + 5 * rng(), this.w.sample(i % 3, 0.3), i);
    }
    yield;
    // A sky strewn with flowers.
    for (let i = 0; i < 27; i++) {
      const x = EDGE + 36 + 56 * (i % 9) + 22 * rng() + 26 * (floor(i / 9) % 2),
        y = 196 + 46 * floor(i / 9) + 18 * rng();
      if (Math.hypot(x - 480, y - 268) < 56 || Math.hypot(x - 195, y - 272) < 62) continue;
      flower(p, x, y, 8 + 3 * rng(), this.w.sample(i % 3, 0.3), i + 1);
    }
  }
  *sea(p, rng, trait) {
    peaks(p, COLS / 2 - 30 + 60 * (trait[0] > 0), 74, 118, trait);
    yield;
    for (const [x, y, s] of [
      [150, 178, 30],
      [512, 150, 26],
      [470, 268, 33],
      [190, 292, 24],
    ])
      cloud(p, x + 14 * rng(), y + 12 * rng(), s, this.w.sample(1, 0.3), 1);
  }
  *night(p, rng, trait) {
    const { k } = p;
    p.dot(172, 262, 36, k.gold);
    p.dot(172, 262, 31, k.silk, k.a, 0.8);
    const rim = Array.from({ length: 24 }, (_, i) => [
      172 + 32 * cos((TAU * i) / 24),
      262 + 32 * sin((TAU * i) / 24),
    ]);
    p.within(rim, () => p.dot(187, 270, 26, k.deep, k.gold, 1.2));
    branch(p, 1, 128, 92, trait);
    branch(p, -1, 196, 76, trait);
    yield;
    hill(p, [EDGE - 80, 380], 42, 34, [k.deep, k.b, k.leaf], trait);
    hill(p, [260, 720], 56, 32, [k.b, k.deep, k.lime], trait);
    yield;
    for (let i = 0; i < 18; i++) star(p, EDGE + 24 + ((i * 173) % 480), 150 + 180 * rng(), 5 + 6 * rng(), i);
    for (let i = 0; i < 14; i++)
      flower(p, EDGE + 20 + ((i * 89) % 490), 52 + 26 * rng(), 11 + 4 * rng(), this.w.sample(i % 3, 0.3), i);
    cloud(p, 430, 290, 25, trait, 1);
  }
  // Selvedge, gold guards, and between them a strip kept free for the music.
  frame(p, n, t) {
    const { c, k } = p;
    const y = n * PANEL;
    c.fillStyle = k.deep;
    c.fillRect(EDGE, y, COLS - 2 * EDGE, BAND);
    c.fillStyle = k.gold;
    for (const h of [2, BAND - 4]) c.fillRect(EDGE, y + h, COLS - 2 * EDGE, 2);
    if (!this.sprites.length) {
      // Without them, lozenges.
      for (let i = 0; i < 17; i++) {
        const x = EDGE + 22 + 30 * i,
          m = y + BAND / 2,
          r = i % 2 ? 4 : 8;
        const corners = [
          [x - r, m],
          [x, m + r],
          [x + r, m],
          [x, m - r],
        ];
        c.beginPath();
        for (const corner of corners) c.lineTo(...corner);
        c.fillStyle = i % 2 ? k.a : k.gold;
        c.fill();
      }
      return;
    }
    const step = 74,
      drift = (n % 2 ? -1 : 1) * 11 * t,
      way = n % 2 ? -1 : 1;
    c.save();
    c.beginPath();
    c.rect(EDGE, y, COLS - 2 * EDGE, BAND);
    c.clip();
    for (let i = -1; i < 8; i++) {
      const x = EDGE + i * step + (((drift % step) + step) % step);
      const which = i - floor(drift / step),
        count = this.sprites.length;
      const rows = this.sprites[((which % count) + count) % count];
      const hop = 1.4 * abs(sin(3 * t + which));
      c.fillStyle = which % 2 ? k.silk : k.gold;
      for (let r = 0; r < rows.length; r += 4) {
        const row = rows[r];
        for (let j = 0; j + 1 < row.length; j += 2) {
          const [a, b] = way > 0 ? [row[j], row[j + 1]] : [-row[j + 1], -row[j]];
          c.fillRect(x + 11 * a, y + 5 + hop + (r * 20) / rows.length, 11 * (b - a), 0.6);
        }
      }
      p.dot(x + step / 2, y + BAND / 2, 3, k.a, null);
    }
    c.restore();
  }
  // head: the last row on the loom. live: what each creature is doing.
  draw(head, t, wind, live) {
    const { c, k } = this;
    const base = (this.base = floor(head) - WOVEN);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, COLS, ROWS);
    const view = () => c.setTransform(1, 0, 0, -1, 0, ROWS + base);
    const p = needle(c, k, 1);
    const first = floor(base / PANEL),
      last = floor((base + ROWS) / PANEL);
    for (let n = first; n <= last; n++) {
      const kind = this.order[((n % 3) + 3) % 3];
      const still = this.static_(max(0, n));
      c.setTransform(1, 0, 0, 1, 0, 0);
      // The cartoon of the next picture must not hang in the bare warp.
      const top = ROWS - (n * PANEL - base) - still.height;
      c.save();
      c.beginPath();
      c.rect(0, BARE - 3, COLS, ROWS);
      c.clip();
      c.drawImage(still, 0, top);
      c.restore();
      view();
      if (n * PANEL < head + 60) {
        c.save();
        c.translate(0, n * PANEL);
        c.beginPath();
        c.rect(EDGE, BAND - 2, COLS - 2 * EDGE, min(PANEL, head + 2 - n * PANEL) - BAND + 2);
        c.clip();
        if (kind === 'sea' && n * PANEL < head) surf(p, BAND, t, 62);
        c.restore();
      }
    }
    view();
    for (const beast of live) {
      // Only one that has jumped goes past the edge of the cloth.
      c.save();
      c.beginPath();
      c.rect(EDGE, base, COLS - 2 * EDGE, beast.act === 'home' ? floor(head) + 2 - base : ROWS);
      c.clip();
      this.beast(p, beast, t, wind);
      c.restore();
    }
    for (let n = first; n <= last; n++) if (n * PANEL < head) this.frame(p, n, t);
    if (this.feast) this.portrait(p, this.feast, t, wind);
    c.fillStyle = k.gold;
    for (const x of [6, EDGE - 5]) {
      c.fillRect(x, base, 2, ROWS);
      c.fillRect(COLS - x - 2, base, 2, ROWS);
    }
    c.fillStyle = k.deep;
    for (const x of [8, EDGE - 9]) {
      c.fillRect(x, base, 4, ROWS);
      c.fillRect(COLS - x - 4, base, 4, ROWS);
    }
    c.fillStyle = k.silk;
    c.fillRect(0, base, 6, ROWS);
    c.fillRect(COLS - 6, base, 6, ROWS);
  }
  // One creature so large that only its face fits on the cloth.
  portrait(p, { kind, grand, more, bottom, cut }, t, wind) {
    const { c, k } = p;
    const x = COLS / 2,
      y = bottom + 172,
      wide = COLS - 2 * EDGE;
    c.save();
    c.beginPath();
    c.rect(EDGE, bottom, wide, cut - bottom);
    c.clip();
    c.fillStyle = k.deep;
    c.fillRect(EDGE, bottom, wide, cut - bottom);
    if (grand)
      // The greatest moment fills the whole sky with sun.
      for (let i = 0; i < 24; i += 2) {
        c.beginPath();
        c.moveTo(x, y);
        for (const j of [i, i + 1]) c.lineTo(x + 600 * cos((TAU * j) / 24), y + 600 * sin((TAU * j) / 24));
        c.fillStyle = i % 4 ? k.a : k.gold;
        c.fill();
      }
    orb(p, x, y, grand ? 108 : 86, t, false);
    // A returning passage is strewn with more stars.
    for (let i = 0; i < 10 + 8 * more; i++) {
      const sx = i % 2 ? EDGE + 14 + ((i * 47) % 110) : COLS - EDGE - 14 - ((i * 47) % 110);
      star(p, sx, bottom + 30 + ((i * 89) % 250), 7 + (i % 3) * 4, i);
    }
    if (kind === 'meadow') p.at(x - 165, y - 228, 0, 235, () => unicorn(p, 0.1, wind));
    else if (kind === 'night') p.at(x - 120, y - 80, 0, 235, () => phoenix(p, 0.3, wind));
    else {
      const spine = [];
      for (let i = 0; i < 44; i++) {
        const q = i / 43;
        spine.push([0.15 - 1.9 * q + 0.1 * sin(9 * q), 0.55 * sin(5.5 * q)]);
      }
      p.at(x + 20, y, 0, 215, () => dragon(p, spine, wind, 1.5));
    }
    c.fillStyle = k.gold;
    for (const h of [bottom + 4, bottom + 14, cut - 6]) c.fillRect(EDGE, h, wide, 4);
    c.restore();
  }
  // Browsers put painting off until somebody looks.
  settle() {
    this.c.getImageData(0, 0, 1, 1);
  }
  beast(p, o, t, wind) {
    if (o.kind === 'meadow')
      p.at(o.x, o.y, o.angle, o.size, () => {
        p.c.scale(o.way, 1);
        unicorn(p, o.phase, wind, o.leap);
      });
    else if (o.kind === 'night')
      p.at(o.x, o.y, o.angle, o.size, () => {
        p.c.scale(o.way, 1);
        phoenix(p, o.phase, wind);
      });
    else
      p.at(0, 0, 0, o.size, () => {
        if (o.pearl) {
          const [x, y] = o.pearl;
          for (let j = 0; j < 5; j++) {
            const a = 2 + 0.55 * j + 0.2 * sin(3 * wind + j);
            p.limb(
              [
                [x, y],
                [x + 0.2 * cos(a), y + 0.2 * sin(a)],
                [x + 0.36 * cos(a + 0.4), y + 0.36 * sin(a + 0.4)],
              ],
              [0.06, 0.045, 0.003],
              j % 2 ? p.k.a : p.k.gold,
              p.k.line,
              1,
            );
          }
          p.dot(x, y, 0.12, p.k.silk);
          p.dot(x, y, 0.07, p.k.gold, null);
        }
        dragon(p, o.spine, wind, 1.1);
      });
  }
}

export function cartoonMap(canvas) {
  const map = new T.CanvasTexture(canvas);
  Object.assign(map, {
    colorSpace: T.NoColorSpace,
    premultiplyAlpha: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: true,
    wrapS: T.ClampToEdgeWrapping,
    wrapT: T.ClampToEdgeWrapping,
  });
  return map;
}
