// The song title as veins of the marbling. The pen's line (a hand which a
// ParticleGAN learned, transport/cast/hand.js) only says where the stylus goes.
// What the ink does along that line is drawn by a second ParticleGAN from veins
// traced in real marbled papers (training/growth/agate_veins.py): how they
// stray, swell and thin. Nothing here makes a colour: it lays down one thin vein
// and the drag of the stylus for the bath's own shader.
const F = 9,
  PAST = 4,
  NEXT = 8;
const { min, max, exp, hypot, atan2, floor, ceil, round, sqrt, PI } = Math;
const clamp = (v, low, high) => max(low, min(high, v));

function half(u) {
  const e = (u >> 10) & 31,
    m = u & 1023,
    s = u & 32768 ? -1 : 1;
  return s * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24);
}

export function unpackVeins(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 16 || view.getUint32(0) !== 0x5047564e) throw Error('Invalid PGVN veins');
  const [count, wide, z, noise, rows] = [4, 6, 8, 10, 12].map((i) => view.getUint16(i, true));
  let at = 16;
  const read = (n) => {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++, at += 2) a[i] = half(view.getUint16(at, true));
    return a;
  };
  const given = z + noise + PAST * F + NEXT + 3;
  const layers = Array.from({ length: count }, (_, i) => {
    const from = i ? wide : given,
      to = i === count - 1 ? NEXT * F : wide;
    return { from, to, w: read(from * to), b: read(to) };
  });
  const mean = read(F),
    scale = read(F),
    particles = read(rows * z);
  if (bytes.byteLength - at > 3 || at > bytes.byteLength) throw Error('Invalid PGVN veins');
  return { layers, mean, scale, particles, rows, z, noise };
}

function run(net, x) {
  for (const [n, { from, to, w, b }] of net.layers.entries()) {
    const out = new Float32Array(to);
    for (let i = 0, k = 0; i < to; i++) {
      let sum = b[i];
      for (let j = 0; j < from; j++) sum += w[k++] * x[j];
      out[i] = n < net.layers.length - 1 && sum < 0 ? 0.2 * sum : sum;
    }
    x = out;
  }
  return x;
}

// One vein along a course: for every point of it, the nine numbers of the data.
export function grow(net, course, particle, chance) {
  const n = course.length,
    turns = course.map((p, i) => {
      if (!i || i > n - 2) return 0;
      const q = course[i - 1],
        r = course[i + 1];
      let a = atan2(r[1] - p[1], r[0] - p[0]) - atan2(p[1] - q[1], p[0] - q[0]);
      while (a > PI) a -= 2 * PI;
      while (a < -PI) a += 2 * PI;
      return clamp(a, -1.2, 1.2);
    });
  const out = [],
    past = new Float32Array(PAST * F);
  const z = net.particles.subarray(particle * net.z, (particle + 1) * net.z);
  for (let at = 0; at < n; at += NEXT) {
    for (let k = 0; k < PAST; k++) {
      const v = out[at - PAST + k];
      for (let j = 0; j < F; j++) past[k * F + j] = v ? (v[j] - net.mean[j]) / net.scale[j] : 0;
    }
    const given = [
      ...z,
      ...Array.from({ length: net.noise }, chance),
      ...past,
      ...Array.from({ length: NEXT }, (_, k) => 3 * (turns[at + k] ?? 0)),
      at >= PAST ? 1 : 0,
      min(1, at / 12),
      min(1, (n - at) / 16),
    ];
    const y = run(net, given);
    for (let k = 0; k < NEXT && at + k < n; k++)
      out.push(Array.from({ length: F }, (_, j) => y[k * F + j] * net.scale[j] + net.mean[j]));
  }
  return out;
}

// Points every `step` along a line of [x, y, time].
function resample(line, step) {
  const out = [line[0]];
  let need = step;
  for (let i = 1; i < line.length; i++) {
    let [x, y, t] = line[i - 1];
    const [u, v, s] = line[i];
    let far = hypot(u - x, v - y);
    while (far >= need) {
      const k = need / far;
      x += (u - x) * k;
      y += (v - y) * k;
      t += (s - t) * k;
      out.push([x, y, t]);
      far -= need;
      need = step;
    }
    need -= far;
  }
  const last = line.at(-1),
    end = out.at(-1);
  if (hypot(last[0] - end[0], last[1] - end[1]) > 0.3 * step || out.length < 2) out.push(last);
  return out;
}


// From one row of writing to the next, in x heights. The hand leaves four.
const LINE = 2.25;
// The water is seen aslant and looks shorter than it is wide: a little narrower.
const NARROW = 0.9;

// The pen's strokes in units of the tray, the writing centred on `at`.
export function courses(pen, high, at) {
  const d = pen.data,
    strokes = [];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] || !strokes.length) strokes.push([]);
    strokes.at(-1).push([d[i] / 256, d[i + 1] / 256, d[i + 2]]);
  }
  const all = d[d.length - 2] || 1;
  return strokes.map((s) => {
    const row = pen.rows > 1 && s.reduce((a, p) => a + p[1], 0) / s.length < -1.8 ? 1 : 0;
    const up = pen.rows > 1 ? row * (4 - LINE) + LINE / 2 - 0.5 : -0.5;
    const line = s.map(([x, y, t]) => {
      // Two rows have little room between them: shorter tails and tall strokes.
      const own = y + row * 4;
      const short = pen.rows < 2 ? own : own > 1 ? 1 + 0.7 * (own - 1) : own < 0 ? 0.65 * own : own;
      return [at[0] + (x - pen.width / 2) * high * NARROW, at[1] + (short - row * 4 + up) * high, t / all];
    });
    return { line, row };
  });
}

// How far the writing reaches above and below its middle, and to either side,
// in x heights.
export function extent(pen) {
  let wide = 0,
    low = 0,
    high = 0;
  for (const { line } of courses(pen, 1, [0, 0]))
    for (const [x, y] of line) {
      wide = max(wide, x, -x);
      low = min(low, y);
      high = max(high, y);
    }
  return { wide, low: low - 0.1, high: high + 0.1 };
}

// The stylus comes in from the pattern and runs out into it again, without
// lifting: a slack S from well outside the first letter and past the last.
function lead(from, towards, high, long, rise) {
  const way = Math.sign(towards);
  return Array.from({ length: 33 }, (_, i) => {
    const k = i / 32;
    return [from[0] + way * long * high * k, from[1] + rise * high * k * k * (3 - 2 * k), 0];
  });
}

function seeded(seed) {
  let state = seed || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  return {
    random,
    normal: () => sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * PI * random()),
  };
}

export const TEXEL = 0.0028;

// A running mean over 2r+1 texels, along one axis and then the other.
function blur(a, w, h, r) {
  const tmp = new Float32Array(a.length),
    k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += a[y * w + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum * k;
      sum += a[y * w + min(w - 1, x + r + 1)] - a[y * w + max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      a[y * w + x] = sum * k;
      sum += tmp[min(h - 1, y + r + 1) * w + x] - tmp[max(0, y - r) * w + x];
    }
  }
}

// What the shader reads, made a little at a time: yields between strokes.
// bands: per texel [to the edge of the vein, its half width, pen time, nothing].
// flow: [where this place's ink was before the stylus came: x, y, 0, 0].
export function* veins(net, pen, { high, at, seed }) {
  const { random, normal } = seeded(seed);
  const wide = 0.09 * high,
    step = 1.6 * 0.105 * high;
  const strokes = courses(pen, high, at);
  // The lead-in leaves the line under the first letter, the lead-out runs on
  // from the end of the last.
  // Not from a dot or a crossbar, which are written last: from the end which
  // stands farthest out on the lower row.
  const row = strokes.at(-1).row;
  const ends = strokes.filter((s) => s.row === row).map((s) => s.line.at(-1));
  // It enters the first letter from below, as a joined hand does.
  const first = strokes[0].line.reduce((a, b) => (b[0] + b[1] < a[0] + a[1] ? b : a)),
    last = ends.reduce((a, b) => (b[0] > a[0] ? b : a));
  const all = [
    { line: lead(first, -1, high, 2.6, -1.1).reverse(), from: 0, to: 0.07, thin: (k) => k },
    ...strokes.map((s) => ({ line: s.line.map(([x, y, t]) => [x, y, 0.07 + 0.86 * t]) })),
    { line: lead(last, 1, high, 2.4, -0.6), from: 0.93, to: 1, thin: (k) => 1 - k },
  ];
  for (const s of all)
    if (s.thin) s.line = s.line.map(([x, y], i) => [x, y, s.from + ((s.to - s.from) * i) / 32]);
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const { line } of all)
    for (const [x, y] of line) {
      x0 = min(x0, x);
      x1 = max(x1, x);
      y0 = min(y0, y);
      y1 = max(y1, y);
    }
  const room = 1.4 * high;
  const box = [x0 - room, y0 - room, x1 - x0 + 2 * room, y1 - y0 + 2 * room];
  const w = ceil(box[2] / TEXEL),
    h = ceil(box[3] / TEXEL);
  const bands = new Float32Array(4 * w * h),
    flow = new Float32Array(4 * w * h);
  for (let i = 0; i < w * h; i++) bands[4 * i] = 1;
  const hand = floor(random() * net.rows);
  const tips = [];
  for (let k = 0; k < all.length; k++) {
    const { thin } = all[k];
    const course = resample(all[k].line, step);
    for (const p of course) tips.push(p);
    // A little smoothing along the vein: a real one does not change its mind at
    // every step, and at the size of a letter that would break it into beads.
    const drawn = grow(net, course, (hand + (k >> 3)) % net.rows, () => 0.6 * normal());
    const made = drawn.map((v, i) =>
      v.map((x, j) => 0.25 * (drawn[i - 1] ?? v)[j] + 0.5 * x + 0.25 * (drawn[i + 1] ?? v)[j]),
    );
    const points = course.map(([x, y, t], i) => {
      const a = course[max(0, i - 1)],
        b = course[min(course.length - 1, i + 1)],
        far = hypot(b[0] - a[0], b[1] - a[1]) || 1,
        v = made[i],
        along = i / max(1, course.length - 1),
        thinned = thin ? 0.25 + 0.75 * thin(along) : 1;
      // A lead strays freely; in a letter the vein keeps to the hand.
      const off = clamp(v[0], -1.2, 1.2) * wide * (thin ? 2.2 * (1 - thin(along)) : 0.4);
      const own = (j) => wide * thinned * clamp(exp(0.6 * v[j]), 0.78, 1.3);
      return {
        x: x - ((b[1] - a[1]) / far) * off,
        y: y + ((b[0] - a[0]) / far) * off,
        t,
        side: [own(1), own(5)],
      };
    });
    if (points.length === 1) points.push(points[0]);
    for (let i = 1; i < points.length; i++) lay(points[i - 1], points[i]);
    yield null;
  }
  function lay(a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      long = dx * dx + dy * dy || 1e-9;
    const reach = 10 * wide;
    const i0 = max(0, floor((min(a.x, b.x) - reach - box[0]) / TEXEL)),
      i1 = min(w - 1, ceil((max(a.x, b.x) + reach - box[0]) / TEXEL)),
      j0 = max(0, floor((min(a.y, b.y) - reach - box[1]) / TEXEL)),
      j1 = min(h - 1, ceil((max(a.y, b.y) + reach - box[1]) / TEXEL));
    for (let j = j0; j <= j1; j++) {
      const py = box[1] + (j + 0.5) * TEXEL - a.y;
      for (let i = i0; i <= i1; i++) {
        const px = box[0] + (i + 0.5) * TEXEL - a.x;
        const s = clamp((px * dx + py * dy) / long, 0, 1);
        const rho = hypot(px - s * dx, py - s * dy);
        const side = dx * py - dy * px > 0 ? 0 : 1;
        const half = a.side[side] + s * (b.side[side] - a.side[side]);
        const at = 4 * (j * w + i);
        if (rho - half >= bands[at]) continue;
        bands[at] = rho - half;
        bands[at + 1] = half;
        bands[at + 2] = a.t + s * (b.t - a.t);
      }
    }
  }
  // The stylus drags the bath with it, and its vein pushes the bands aside: they
  // bend after it and crowd along both its sides. The drag is gathered from all of
  // the line near a place, so that it never tears where two strokes meet.
  const drag = new Float32Array(2 * w * h),
    weight = new Float32Array(w * h);
  const near = 4 * wide,
    reach = ceil((2 * near) / TEXEL);
  for (let n = 1; n < tips.length; n++) {
    const [x, y] = tips[n],
      dx = x - tips[n - 1][0],
      dy = y - tips[n - 1][1],
      far = hypot(dx, dy);
    if (!far || far > 2 * step) continue;
    const ci = floor((x - box[0]) / TEXEL),
      cj = floor((y - box[1]) / TEXEL);
    for (let j = max(0, cj - reach); j <= min(h - 1, cj + reach); j++)
      for (let i = max(0, ci - reach); i <= min(w - 1, ci + reach); i++) {
        const d = ((i - ci) ** 2 + (j - cj) ** 2) * (TEXEL / near) ** 2;
        if (d > 4) continue;
        const k = exp(-d),
          p = j * w + i;
        drag[2 * p] += (dx / far) * k;
        drag[2 * p + 1] += (dy / far) * k;
        weight[p] += k;
      }
    if (n % 40 === 0) yield null;
  }
  // How far each place is from the vein, rounded off so that no band is torn
  // where it is as near to one stroke as to another.
  const apart = Float32Array.from(weight, (_, p) => min(bands[4 * p], 10 * wide));
  const r = round((1.2 * wide) / TEXEL);
  blur(apart, w, h, r);
  yield null;
  blur(apart, w, h, r);
  yield null;
  const push = 7 * wide;
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const p = j * w + i;
      const d = max(0, apart[p]),
        gx = apart[p + 1] - apart[p - 1],
        gy = apart[p + w] - apart[p - w],
        g = max(hypot(gx, gy), TEXEL);
      const out = push * exp(-((d / (4.5 * wide)) ** 2)) * min(1, d / wide),
        along = (12 * wide) / max(2.5, weight[p]);
      const edge = min(1, min(i, w - 1 - i, j, h - 1 - j) / 16);
      flow[4 * p] = -((gx / g) * out + drag[2 * p] * along) * edge + 0;
      flow[4 * p + 1] = -((gy / g) * out + drag[2 * p + 1] * along) * edge + 0;
    }
    if (j % 32 === 31) yield null;
  }
  // Where the stylus is at any moment.
  tips.sort((a, b) => a[2] - b[2]);
  return { bands, flow, box, w, h, tips };
}
