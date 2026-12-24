// Glints along the pen's line of a title. A ParticleGAN learned from photographs
// of glitter on water how real glints lie along a line in any direction
// (training/growth/glitter.py): how far apart, how far aside, how long, how high,
// how bright, and which other glint lies beside. Here the line is the middle of
// each stroke of the title, and what is grown is laid into a small map which the
// water of the scene reads: it decides where the sun or moon is caught, nothing
// about how that looks.
import { random } from '../random.js';

export const EM = 56; // texels of the map for two x heights
const UNIT = 0.064; // the spacing of real glints in ems of the title

const half = (h) => {
  const e = (h >> 10) & 31,
    m = h & 1023,
    v = e ? (e === 31 ? Infinity : 2 ** (e - 15) * (1 + m / 1024)) : 2 ** -14 * (m / 1024);
  return h & 0x8000 ? -v : v;
};

export function unpackGlints(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x5047474c) throw Error('Invalid PGGL glints');
  const [count, z, hidden, k, f, back] = Array.from({ length: 6 }, (_, i) => view.getUint16(4 + 2 * i, true));
  let at = 16;
  const take = (n) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++, at += 2) out[i] = half(view.getUint16(at, true));
    return out;
  };
  const mean = take(f),
    std = take(f),
    prior = take(count * z);
  const widths = [z + 1 + back * f, hidden, hidden, hidden, k * f];
  const layers = widths
    .slice(1)
    .map((rows, i) => ({ rows, cols: widths[i], w: take(rows * widths[i]), bias: take(rows) }));
  if (at !== bytes.length) throw Error('Invalid PGGL length');
  return { count, z, k, f, back, mean, std, prior, layers };
}

export function forward(net, x) {
  net.layers.forEach(({ rows, cols, w, bias }, n) => {
    const out = new Float32Array(rows);
    for (let r = 0, p = 0; r < rows; r++) {
      let y = bias[r];
      for (let c = 0; c < cols; c++) y += w[p++] * x[c];
      out[r] = n < net.layers.length - 1 && y < 0 ? 0.2 * y : y;
    }
    x = out;
  });
  return x;
}

// The glints of one run: x, y in texels, half length, half height, light.
export function grow(net, run, next, out, dim = 1) {
  const { k, f, back, mean, std, prior, z, count } = net;
  const long = [0];
  for (let i = 1; i < run.length; i++)
    long.push(long[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
  const total = long.at(-1),
    unit = UNIT * EM;
  const at = (s) => {
    let i = 1;
    while (i < run.length - 1 && long[i] < s) i++;
    const a = run[Math.max(0, i - 3)],
      b = run[Math.min(run.length - 1, i + 2)],
      t = Math.max(0, Math.min(1, (s - long[i - 1]) / (long[i] - long[i - 1] || 1))),
      d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return {
      x: run[i - 1][0] + t * (run[i][0] - run[i - 1][0]),
      y: run[i - 1][1] + t * (run[i][1] - run[i - 1][1]),
      dx: (b[0] - a[0]) / d,
      dy: (b[1] - a[1]) / d,
    };
  };
  // A dot or a crumb of a stroke holds one glint.
  if (run.dot || total < 3 * unit) {
    // Such as the dot of an i: one broad glint, or it is lost.
    const x_ = run.reduce((a, p) => a + p[0], 0) / run.length,
      y_ = run.reduce((a, p) => a + p[1], 0) / run.length;
    out.push([x_, y_, 1.5 * unit, 1.3 * unit, dim, run.dot]);
    return;
  }
  const x = new Float32Array(z + 1 + back * f);
  let s = -0.4 * unit,
    last = new Float32Array(back * f);
  while (s <= total) {
    const p = at(Math.max(0, s));
    const row = Math.floor(next() * count);
    x.set(prior.subarray(row * z, (row + 1) * z));
    x[z] = 2 * Math.abs(p.dy) - 1;
    x.set(last, z + 1);
    const made = forward(net, x);
    last = made.slice((k - back) * f);
    for (let n = 0; n < k && s <= total; n++) {
      const g = Array.from({ length: f }, (_, i) => made[n * f + i] * std[i] + mean[i]);
      s += Math.max(0.55, Math.min(1.45, g[0])) * unit;
      if (s > total + 0.5 * unit) break;
      const q = at(Math.max(0, Math.min(total, s)));
      const put = (on, aside, len, high, light) =>
        out.push([
          q.x + unit * (on * q.dx - aside * q.dy),
          q.y + unit * (on * q.dy + aside * q.dx),
          (unit * Math.max(0.35, Math.min(2.4, Math.exp(len)))) / 2,
          (unit * Math.max(0.25, Math.min(1, Math.exp(high)))) / 2,
          Math.max(0.3, Math.min(1, 1 - 2.2 * (1 - light))) * dim,
        ]);
      put(0, 0.2 * Math.max(-1.2, Math.min(1.2, g[1])), g[2], g[3], g[4]);
      // Its neighbour is kept close, or the letters lose their edges.
      if (g[8] > 0 && next() < 0.45)
        put(g[5], 0.26 * Math.max(-2.2, Math.min(2.2, g[6])), g[7] - 0.2, g[3] - 0.3, 0.75 * g[4]);
    }
  }
}

// The pen's strokes as runs of points one step apart, in a block of rows of its
// own: x from the left, y down, in the same units as scale (one x height).
// tails: how much of what hangs under the line is kept.
export function penRuns(pen, scale, left, top, apart = 3.2, tails = 1) {
  const d = pen.data,
    strokes = [];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] || !strokes.length) strokes.push([]);
    strokes.at(-1).push([d[i] / 256, d[i + 1] / 256]);
  }
  return strokes.map((stroke) => {
    // The second row is brought up closer under the first.
    const row = stroke.reduce((a, p) => a + p[1], 0) / stroke.length < -2 ? 1 : 0;
    // A dot the pen set far above its letter comes down to it, or it is taken
    // for one more glint on the water.
    const xs = stroke.map((p) => p[0]),
      low = Math.min(...stroke.map((p) => p[1])) + row * 4,
      fall = Math.max(...xs) - Math.min(...xs) < 0.6 && low > 1.6 ? low - 1.4 : 0;
    const points = stroke.map(([x, y]) => {
      let up = y - fall + row * 4;
      if (up < 0) up *= tails;
      // A tall letter of the lower row does not reach into the upper one.
      else if (row && apart < 3 && up > 1.2) up = 1.2 + 0.4 * (up - 1.2);
      return [(x + left) * scale, (top - (up - row * apart)) * scale];
    });
    const out = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1],
        [bx, by] = points[i],
        n = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
    if (fall) out.dot = true;
    return out;
  });
}

// The map of one title: the pen's lines, wide and high texels of writing with a
// margin of glints of its own all round. R and A hold two growths, which the
// water shows by turns; G a number of its own for each glint; B where glints are
// near.
// A little at a time: it yields between strokes, and returns the map.
export function* glintMap(net, lines, w, h, margin, seed) {
  const data = new Uint8Array(4 * w * h),
    next = random(seed >>> 0);
  let count = 0;
  for (const channel of [0, 3]) {
    const list = [];
    // Two growths along each line, so that no stroke of a letter breaks off.
    for (const run of lines) {
      for (let again = 0; again < 2; again++) grow(net, run, next, list, again ? 0.85 : 1);
      yield;
    }
    // The road goes on through and past the writing: stray glints and short
    // broken trails, fainter the farther out, and faint ones between the letters.
    for (let n = 0; n < 110; n++) {
      const x = next() * w,
        y = h * (0.02 + 0.96 * next()),
        out_ = Math.max(Math.abs(x - w / 2) - (w / 2 - margin[0]), Math.abs(y - h / 2) - (h / 2 - margin[1]));
      const far = Math.max(0, Math.min(1, out_ / margin[0])),
        len = (0.1 + 0.6 * next() * (1 - far)) * EM,
        run = Array.from({ length: 12 }, (_, i) => [x + len * (i / 11 - 0.5), y + (next() - 0.5) * 2]),
        more = [];
      // Few between the letters, and faint.
      if (out_ < 0 && n % 4) continue;
      // They thin out to a ragged oval, with no corner or edge.
      const rim = Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) + 0.3 * next() - 0.15;
      if (rim > 1) continue;
      grow(net, run, next, more, (out_ < 0 ? 0.16 : 0.42 - 0.25 * far) * Math.min(1, 2.5 * (1 - rim)));
      for (const g of more) if (next() < 0.6 && g[0] > 2 && g[0] < w - 3) list.push(g);
    }
    count += list.length;
    yield;
    let stamped = 0;
    for (const [gx, gy, a, b, light, dot] of list) {
      if (++stamped % 200 === 0) yield;
      // Level dashes, as glints on water are whichever way the line runs.
      // Small enough that the eye of an e stays open.
      const rx = dot ? 5 : Math.min(2.9, 0.8 * a + 0.6),
        ry = dot ? 4 : Math.max(1.35, Math.min(1.75, b)),
        phase = 1 + Math.floor(254 * next());
      for (let y = Math.floor(gy - ry - 1); y <= gy + ry + 1; y++)
        for (let x = Math.floor(gx - rx - 1); x <= gx + rx + 1; x++) {
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const d = Math.hypot((x - gx) / rx, (y - gy) / ry),
            v = Math.round(255 * light * Math.max(0, Math.min(1, (1.3 - d) * 1.8))),
            i = 4 * (y * w + x);
          if (v > data[i + channel]) {
            data[i + channel] = v;
            if (v > 60) data[i + 1] = phase;
          }
        }
    }
  }
  // Round each line the other water is held off.
  const reach = Math.round(0.3 * EM);
  for (const run of lines) {
    yield;
    for (let n = 0; n < run.length; n += 3) {
      const cx = Math.round(run[n][0]),
        cy = Math.round(run[n][1]);
      for (let y = Math.max(0, cy - reach); y <= Math.min(h - 1, cy + reach); y++)
        for (let x = Math.max(0, cx - reach); x <= Math.min(w - 1, cx + reach); x++) {
          const v = Math.round(255 * Math.min(1, 1.7 * (1 - Math.hypot(x - cx, y - cy) / reach))),
            i = 4 * (y * w + x) + 2;
          if (v > data[i]) data[i] = v;
        }
    }
  }
  return { data, w, h, lines: lines.length, count };
}
