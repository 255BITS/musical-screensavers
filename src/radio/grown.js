// Lines that something real would draw. A small ParticleGAN learned what a cut
// (nave) or a scar (manta) does in the next few steps round its own smoothed
// course (training/growth). The course here is the middle of the title's
// letters (nave) or a pen's strokes (manta); the network gives how the line
// wanders off it and how far it reaches to each side, and the scene draws that
// in its own way, lit by its own light. Nothing of it is a colour. One title is
// one particle: one hand.
import * as T from 'three';
import { uniform } from '../world.js';
import { mix, random } from '../random.js';

export const PER_EM = 80; // texels of the plate of lines in one em
export const SIDE = 1.5,
  HIGH = 0.4; // ems of margin round the words plate
const PLATE_EM = 56; // of the words plate, see transport/cast/plate.js
const CAP = 0.7; // ems in a capital
const STEP = 0.04; // capitals between two points of a line, as in training

export function unpackGrowth(bytes) {
  const data = bytes.slice().buffer,
    length = new DataView(data).getUint32(0, true),
    info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))),
    all = new Float32Array(data, 4 + length);
  const { z, eps, particles, hidden, cond, out } = info;
  let at = 0;
  const take = (n) => all.subarray(at, (at += n));
  const prior = take(particles * z);
  const layers = [
    [z + eps + cond, hidden],
    [hidden, hidden],
    [hidden, hidden],
    [hidden, out],
  ].map(([from, to]) => ({ from, to, w: take(from * to), bias: take(to) }));
  if (at !== all.length || !all.every(Number.isFinite)) throw Error('Invalid growth network');
  return { ...info, prior, layers };
}

function layer({ from, to, w, bias }, x, y, bend) {
  for (let r = 0, p = 0; r < to; r++) {
    let v = bias[r];
    for (let k = 0; k < from; k++) v += w[p++] * x[k];
    y[r] = bend && v < 0 ? 0.2 * v : v;
  }
  return y;
}
export function forward(net, z, e, c) {
  const x = new Float32Array(net.z + net.eps + net.cond);
  x.set(z);
  x.set(e, net.z);
  x.set(c, net.z + net.eps);
  let h = x;
  net.layers.forEach((l, i) => (h = layer(l, h, new Float32Array(l.to), i < 3)));
  return h;
}

// ---- The course: the middle of the letters ----

// The shape of the title from the red channel of its words plate, at its size.
export function plateMask({ data, w, h }) {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = data[4 * i] > 127 ? 1 : 0;
  return mask;
}

const AROUND = [
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
];

// Zhang and Suen's thinning, on a mask with an empty border.
export function* thin(mask, w, h) {
  const m = mask.slice();
  for (let x = 0; x < w; x++) m[x] = m[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) m[y * w] = m[y * w + w - 1] = 0;
  let live = [];
  for (let i = 0; i < m.length; i++) if (m[i]) live.push(i);
  const offs = AROUND.map(([y, x]) => y * w + x),
    p = new Uint8Array(8);
  for (let changed = true; changed; ) {
    changed = false;
    for (const turn of [0, 1]) {
      const off = [];
      for (const i of live) {
        let many = 0,
          turns = 0;
        for (let k = 0; k < 8; k++) many += p[k] = m[i + offs[k]];
        if (many < 2 || many > 6) continue;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) & 7]) turns++;
        if (turns !== 1) continue;
        if (turn === 0 ? p[0] & p[2] & p[4] || p[2] & p[4] & p[6] : p[0] & p[2] & p[6] || p[0] & p[4] & p[6]) continue;
        off.push(i);
      }
      for (const i of off) m[i] = 0;
      if (off.length) changed = true;
    }
    live = live.filter((i) => m[i]);
    yield;
  }
  return m;
}

// Chains of the skeleton that go straight on through junctions, as [x, y] lists.
export function strokes(line, w, spur) {
  const near = (i) => AROUND.map(([y, x]) => i + y * w + x).filter((j) => line[j]);
  const pts = [];
  for (let i = 0; i < line.length; i++) if (line[i]) pts.push({ i, n: near(i).length });
  pts.sort((a, b) => (a.n === 1 ? 0 : 1) - (b.n === 1 ? 0 : 1) || a.i - b.i);
  const used = new Uint8Array(line.length),
    out = [];
  const where = (i) => [i % w, (i / w) | 0];
  const walk = (path) => {
    for (;;) {
      const i = path[path.length - 1];
      const free = near(i).filter((j) => !used[j]);
      if (!free.length) return path;
      let best = free[0];
      if (path.length > 1) {
        const [x, y] = where(i),
          [bx, by] = where(path[Math.max(0, path.length - 7)]),
          dx = x - bx,
          dy = y - by;
        const ahead = (j) => {
          const [u, v] = where(j);
          return (dx * (u - x) + dy * (v - y)) / Math.hypot(u - x, v - y);
        };
        best = free.reduce((a, b) => (ahead(b) > ahead(a) ? b : a));
      }
      path.push(best);
      used[best] = 1;
    }
  };
  for (const { i, n } of pts) {
    if (used[i]) continue;
    used[i] = 1;
    let path = walk([i]);
    if (n !== 1) {
      const next = near(i).find((j) => !used[j]);
      if (next !== undefined) {
        used[next] = 1;
        path = [...walk([next]).reverse(), ...path];
      }
    }
    const a = path[0],
      b = path[path.length - 1];
    const free = [near(a).length <= 1, near(b).length <= 1];
    if (path.length >= (free[0] && free[1] ? spur / 2 : spur)) out.push({ path: path.map(where), free });
  }
  return out;
}

// Points evenly along a chain, smoothed as the traced ones were.
export function resample(path, step, smooth) {
  const n = path.length,
    r = Math.ceil(2.5 * smooth),
    soft = path.map((_, i) => {
      // Near an end the window narrows, or the ends would draw back.
      const half = Math.min(r, i, n - 1 - i);
      let x = 0,
        y = 0,
        sum = 0;
      for (let k = -half; k <= half; k++) {
        const g = Math.exp((-0.5 * k * k) / (smooth * smooth));
        x += g * path[i + k][0];
        y += g * path[i + k][1];
        sum += g;
      }
      return [x / sum, y / sum];
    });
  const out = [soft[0]];
  let past = 0;
  for (let i = 1; i < n; i++) {
    const [ax, ay] = soft[i - 1],
      [bx, by] = soft[i],
      d = Math.hypot(bx - ax, by - ay);
    while (past + d >= step * out.length) {
      const f = (step * out.length - past) / d;
      out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
    }
    past += d;
  }
  return out;
}

// ---- What the network does along it: as pairs.py ----

function course(p, i, n, free) {
  const at = (k) => p[Math.max(0, Math.min(n - 1, k))],
    W = 6;
  let [tx, ty] = [at(i + W)[0] - at(i - 1)[0], at(i + W)[1] - at(i - 1)[1]];
  const long = Math.hypot(tx, ty) + 1e-9;
  tx /= long;
  ty /= long;
  const ax = at(i)[0] - at(i - W)[0],
    ay = at(i)[1] - at(i - W)[1],
    bx = at(i + 2 * W - 1)[0] - at(i + W - 1)[0],
    by = at(i + 2 * W - 1)[1] - at(i + W - 1)[1];
  let turn = 0;
  if (Math.hypot(ax, ay) > 1e-6 && Math.hypot(bx, by) > 1e-6) turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
  return [
    2 * tx * ty,
    tx * tx - ty * ty,
    Math.max(-1.6, Math.min(1.6, turn)),
    Math.min(1, (i * STEP) / 0.4),
    Math.min(1, (Math.max(0, n - i - W) * STEP) / 0.4),
    +free[0],
    +free[1],
    Math.min(1, (n * STEP) / 1.5),
  ];
}

// p: the course in pixels, y downward; walked downward or to the right. Returns
// for each point [offset to the left of travel, half width], in capitals.
export function walkLine(net, p, free, z, next, spread = 0.8) {
  const n = p.length,
    W = net.window,
    V = net.out / W,
    out = new Float32Array(n * V),
    c = new Float32Array(net.cond),
    e = new Float32Array(net.eps),
    before = new Float32Array(net.out);
  let has = 0;
  for (let i = 0; i < n; i += W) {
    c.set(course(p, i, n, free));
    for (let k = 0; k < net.out; k++) c[8 + k] = has ? before[k] : 0;
    c[8 + net.out] = has;
    for (let k = 0; k < net.eps; k++) e[k] = spread * Math.max(-2, Math.min(2, normal(next)));
    const y = forward(net, z, e, c);
    before.set(y);
    has = 1;
    for (let k = 0; k < W && i + k < n; k++)
      for (let v = 0; v < V; v++) out[(i + k) * V + v] = y[k * V + v] * net.std[v] + net.mean[v];
  }
  return out;
}
const normal = (next) => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());

// ---- The plate the scene reads ----

// Red: how deep inside the line, (reach - distance) over 2 BAND ems, .5 at its
// edge. Green, blue: the way from its middle outward, x right and y up, as
// deep as the reach there. Alpha: how far along the whole title.
export const BAND = 0.12;
// deep: how long the way out is written, for cuts which are not all as deep.
export function stamp(data, W, H, ax, ay, ar, bx, by, br, order, deep_ = 1) {
  const band = BAND * PER_EM,
    reach = Math.max(ar, br) + band;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach)),
    x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + reach)),
    y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach)),
    y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + reach));
  const dx = bx - ax,
    dy = by - ay,
    long = dx * dx + dy * dy || 1;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const t = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / long)),
        ex = x + 0.5 - ax - t * dx,
        ey = y + 0.5 - ay - t * dy,
        d = Math.sqrt(ex * ex + ey * ey),
        deep = ar + (br - ar) * t - d;
      const v = Math.round(127.5 + (127.5 * deep) / band);
      const at = 4 * (y * W + x);
      if (v <= data[at]) continue;
      data[at] = v;
      const k = d > 1e-3 ? (127 * deep_) / d : 0;
      data[at + 1] = 128 + Math.round(ex * k);
      data[at + 2] = 128 - Math.round(ey * k);
      data[at + 3] = order;
    }
}

// page: the words plate. look: { widen, wander, extend(line, next) }.
// Yields often; returns { data, w, h, wide, high } with wide, high in ems.
export function* grow(net, page, seed, look = {}) {
  const { wander = 1, least = 0, spread = 0.8 } = look;
  const widen = typeof look.widen === 'function' ? look.widen(page) : (look.widen ?? 1);
  const { w, h } = page,
    skeleton = yield* thin(plateMask(page), w, h),
    cap = CAP * PLATE_EM;
  const lines = strokes(skeleton, w, Math.round(0.08 * cap));
  const W = Math.ceil((page.width + 2 * SIDE) * PER_EM),
    H = Math.ceil((page.high + 2 * HIGH) * PER_EM),
    data = new Uint8Array(4 * W * H),
    next = random(seed >>> 0),
    row = Math.floor(next() * net.particles),
    z = net.prior.subarray(row * net.z, (row + 1) * net.z);
  // Plate pixels to texels of ours; the middle of one is the middle of the other.
  const scale = PER_EM / PLATE_EM,
    ox = (SIDE - 0.35) * PER_EM,
    oy = HIGH * PER_EM;
  // A scene may run its own lines into the title and out of it.
  if (look.extra) lines.push(...look.extra(page, next, PLATE_EM));
  lines.sort((a, b) => a.path[0][0] - b.path[0][0]);
  let done = 0;
  for (const line of lines) {
    let { path, free } = line;
    const [a, b] = [path[0], path[path.length - 1]];
    if (b[1] - a[1] + 0.5 * (b[0] - a[0]) < 0) {
      path = path.slice().reverse();
      free = [free[1], free[0]];
    }
    const p = resample(path, STEP * cap, 0.06 * cap);
    if (p.length < 3) continue;
    const v = walkLine(net, p, free, z, next, spread);
    const pts = p.map(([x, y], i) => {
      const [u0, v0] = p[Math.max(0, i - 1)],
        [u1, v1] = p[Math.min(p.length - 1, i + 1)],
        long = Math.hypot(u1 - u0, v1 - v0) || 1,
        // To the left of travel, as stone_trace.py has it: (y, x) normal (tx, -ty).
        ny = (u1 - u0) / long,
        nx = -(v1 - v0) / long;
      const mid = v[2 * i] * wander,
        half = Math.max(0.006, v[2 * i + 1]);
      return [
        (x + 0.5 + nx * mid * cap) * scale + ox,
        (y + 0.5 + ny * mid * cap) * scale + oy,
        Math.max(least, half * widen * (line.wide ?? 1)) * CAP * PER_EM,
      ];
    });
    const order = Math.max(0, Math.min(255, Math.round((255 * (p[0][0] + p[p.length - 1][0])) / (2 * w))));
    for (let i = 1; i < pts.length; i++) stamp(data, W, H, ...pts[i - 1], ...pts[i], order);
    if (++done % 3 === 0) yield;
  }
  return { data, w: W, h: H, wide: W / PER_EM, high: H / PER_EM, lines: lines.length };
}

// The same from a pen's strokes (transport/cast/hand.js): one scratch to each
// stroke, the network's wander and swelling along it, tapered at both ends,
// some deeper than others. Units are x heights; the middle of the writing is at
// p.y = .32, as grownGLSL has it, and p.x runs from 0 to pen.width.
export function* growPen(net, pen, seed) {
  const { data, width, rows } = pen,
    next = random(seed >>> 0),
    row = Math.floor(next() * net.particles),
    z = net.prior.subarray(row * net.z, (row + 1) * net.z);
  const wide = width + 2 * SIDE,
    high = 4 * (rows - 1) + 3.6 + 2 * HIGH,
    W = Math.ceil(wide * PER_EM),
    H = Math.ceil(high * PER_EM),
    out = new Uint8Array(4 * W * H),
    mid = 0.5 - 2 * (rows - 1),
    total = Math.max(1, data[data.length - 2]),
    cap = 1.5 * PER_EM;
  const lines = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] || !lines.length) lines.push([]);
    const x = (data[i] / 256 + SIDE) * PER_EM,
      y = (high / 2 - (data[i + 1] / 256 - mid)) * PER_EM;
    lines.at(-1).push([x, y, data[i + 2] / total]);
  }
  let done = 0;
  for (const line of lines) {
    // A point to each texel or two, so that smoothing means the same everywhere.
    const path = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1],
        [bx, by] = line[i],
        many = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5) || 1;
      for (let k = 1; k <= many; k++) path.push([ax + ((bx - ax) * k) / many, ay + ((by - ay) * k) / many]);
    }
    const dot = path.length < 8;
    const p = dot ? path.map(([x, y]) => [x, y]) : resample(path, STEP * cap, 0.03 * cap);
    if (p.length < 2) p.push([p[0][0] + 0.08 * PER_EM, p[0][1] + 0.05 * PER_EM]);
    // The claw runs on a little past where it meant to stop.
    if (p.length > 6) {
      const [ax, ay] = p.at(-4),
        [bx, by] = p.at(-1),
        d = Math.hypot(bx - ax, by - ay) || 1,
        more = Math.floor(1 + 2 * next() ** 2);
      for (let k = 1; k <= more; k++)
        p.push([bx + ((bx - ax) / d) * k * STEP * cap, by + ((by - ay) / d) * k * STEP * cap]);
    }
    const v = walkLine(net, p, [true, true], z, next, 0.8),
      n = p.length,
      deep = 0.45 + 0.55 * next(),
      heavy = 0.85 + 0.3 * next();
    const pts = p.map(([x, y], i) => {
      const [u0, v0] = p[Math.max(0, i - 1)],
        [u1, v1] = p[Math.min(n - 1, i + 1)],
        long = Math.hypot(u1 - u0, v1 - v0) || 1;
      const off = v[2 * i] * 1.1 * cap,
        swell = Math.max(0.65, Math.min(1.5, v[2 * i + 1] / net.mean[1])),
        t = i / (n - 1),
        taper = dot ? 1 : 0.12 + 0.88 * Math.min(1, t / 0.2, (1 - t) / 0.4) ** 0.7;
      return [
        x - ((v1 - v0) / long) * off,
        y + ((u1 - u0) / long) * off,
        0.11 * swell * taper * heavy * PER_EM,
      ];
    });
    const last = line.at(-1)[2],
      first = line[0][2];
    for (let i = 1; i < n; i++)
      stamp(out, W, H, ...pts[i - 1], ...pts[i], Math.round(255 * mix(first, last, i / (n - 1))), deep);
    if (++done % 3 === 0) yield;
  }
  return { data: out, w: W, h: H, wide: W / PER_EM, high: H / PER_EM, lines: lines.length };
}

// The plate of the current title, grown when it comes and freed after it. A
// scene reads it with grownGLSL.
export function grower(w, bytes, look = {}) {
  const net = unpackGrowth(bytes);
  const blank = new T.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  const u = w.uniforms;
  u.grownMap = uniform(blank);
  u.grownBox = uniform(new T.Vector4(1, 1, 0, 0)); // wide, high in ems; there
  let serial = -1,
    work = null,
    made = null,
    idle = 0;
  const free = () => {
    made?.dispose();
    made = work = null;
    serial = -1;
    u.grownMap.value = blank;
    u.grownBox.value.set(1, 1, 0, 0);
  };
  w.updates.push(() => {
    const words = w.inscription;
    if (u.wordsTake.value.z > 0 || words.due) {
      idle = 0;
      if (serial !== words.serial) {
        free();
        serial = words.serial;
        const { image } = u.wordsMap.value,
          box = u.wordsBox.value,
          seed = (Math.floor((w.design[0] + 2) * 1e8) + 997 * serial) >>> 0;
        // A scene which asked for the hand's strokes has those, or nothing.
        if (words.strokes) work = words.pen ? growPen(net, words.pen, seed) : null;
        else
          work = grow(net, { data: image.data, w: image.width, h: image.height, width: box.x, high: box.y }, seed, look);
      }
      // A few thousandths of a second in a frame; all of it at once if the words are already up.
      const until = performance.now() + (u.wordsTake.value.z > 0.3 || MIDWINTER_QA ? 1e9 : 4);
      while (work && performance.now() < until) {
        const { done, value } = work.next();
        if (!done) continue;
        work = null;
        made = new T.DataTexture(value.data, value.w, value.h, T.RGBAFormat);
        made.minFilter = made.magFilter = T.LinearFilter;
        made.needsUpdate = true;
        u.grownMap.value = made;
        u.grownBox.value.set(value.wide, value.high, 1, 0);
      }
    } else if (serial >= 0 && ++idle > 240) free();
  });
  const { dispose } = w;
  w.dispose = function () {
    dispose?.call(this);
    free();
    blank.dispose();
  };
}

// p in ems as words(p) takes them. deep: ems inside the line's edge (- outside);
// out: the way from its middle; order: how far along the title.
export const grownGLSL = /* glsl */ `
uniform sampler2D grownMap;
uniform vec4 grownBox;
struct Grown{float deep;vec2 out_;float order;};
Grown grown(vec2 p){
  vec2 uv=vec2((p.x+${SIDE.toFixed(2)})/grownBox.x,.5-(p.y-.32)/grownBox.y);
  if(grownBox.z<.5||uv.x<=0.||uv.x>=1.||uv.y<=0.||uv.y>=1.)return Grown(-${BAND},vec2(0.),0.);
  vec4 t=texture2D(grownMap,uv);
  return Grown((t.r*2.-1.)*${BAND},t.gb*2.-1.004,t.a);
}
`;
