import { clamp, mix } from '../../random.js';

// Carving for the pictures on the dominoes. A picture is a shallow relief: a
// height and a color for every fine point. Shapes are pressed into it and melt
// into each other, then one lamp lights it all, so that a skull has a brow with
// a shadow under it and not an outline. Units are dominoes, like the paintings.
const { sqrt, abs, min, max, floor, ceil, cos, sin, hypot, exp } = Math;
export const bare = -40;
// No skin stands out further than this; what lies deeper stays hidden.
const thick = 2.4;

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) {
  const i = floor(x),
    j = floor(y);
  let u = x - i,
    v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
// The same noise for whole rows of points, `pace` apart: f(y) gives a row.
export function rows(n, pace) {
  const out = new Float64Array(n),
    cell = new Int32Array(n),
    part = new Float64Array(n),
    wide = floor((n - 1) * pace) + 2;
  for (let x = 0; x < n; x++) {
    const u = x * pace - (cell[x] = floor(x * pace));
    part[x] = u * u * (3 - 2 * u);
  }
  let row = NaN,
    top = new Float64Array(wide),
    low = new Float64Array(wide);
  return (y) => {
    const j = floor(y * pace);
    let v = y * pace - j;
    v *= v * (3 - 2 * v);
    if (j !== row) {
      [top, low] = [low, top];
      if (j !== row + 1) for (let i = 0; i < wide; i++) top[i] = hash(i, j);
      for (let i = 0; i < wide; i++) low[i] = hash(i, j + 1);
      row = j;
    }
    for (let x = 0; x < n; x++) {
      const i = cell[x],
        u = part[x];
      out[x] = mix(mix(top[i], top[i + 1], u), mix(low[i], low[i + 1], u), v);
    }
    return out;
  };
}
export const cloud = (x, y) =>
  0.5 * noise(x, y) + 0.3 * noise(2.1 * x + 7, 2.1 * y + 3) + 0.2 * noise(4.3 * x, 4.3 * y + 11);

export class Relief {
  constructor(cols, rows, fine) {
    this.fine = fine;
    this.wide = cols * fine;
    this.high = rows * fine;
    const n = this.wide * this.high;
    this.z = new Float32Array(n).fill(bare);
    this.rgb = new Float32Array(3 * n);
    this.shine = new Float32Array(n);
    this.work = 0;
    this.jobs = [];
  }
  // The shapes are pressed in one after another, a few rows at every call: a
  // large one takes longer than a frame may.
  *press() {
    for (const job of this.jobs.splice(0)) yield* job();
  }
  // Every fine point of a box: f(index, x, y). cost: how slow f is.
  *over(x0, y0, x1, y1, f, cost = 1) {
    const { fine, wide, high } = this;
    const a = max(0, floor(x0 * fine)),
      b = min(wide, ceil(x1 * fine)),
      c = max(0, floor(y0 * fine)),
      d = min(high, ceil(y1 * fine));
    for (let j = c; j < d; j++) {
      for (let i = a; i < b; i++) f(j * wide + i, (i + 0.5) / fine, (j + 0.5) / fine);
      this.work += max(0, b - a) * cost;
      if (this.work < 22000) continue;
      this.work = 0;
      yield;
    }
  }
  // Lay a surface on what is there. k: how softly the two melt together.
  lay(i, top, color, k, shine) {
    const { z, rgb } = this,
      old = z[i];
    if (top <= old - k) return;
    const t = old === bare ? 1 : k > 0 ? clamp(0.5 + (0.5 * (top - old)) / k) : 1;
    z[i] = t === 1 ? top : mix(old, top, t) + k * t * (1 - t);
    for (let j = 0; j < 3; j++) rgb[3 * i + j] = mix(rgb[3 * i + j], color[j], t);
    this.shine[i] = mix(this.shine[i], shine, t);
  }
  dome(x, y, rx, ry, color, { turn = 0, z = 0, h = min(rx, ry), k = 1.5, p = 0.5, shine = 0.3, skin } = {}) {
    const c = cos(turn),
      s = sin(turn),
      r = max(rx, ry);
    const own = [0, 0, 0];
    this.jobs.push(() => this.over(x - r, y - r, x + r, y + r, (i, px, py) => {
      const u = ((px - x) * c + (py - y) * s) / rx,
        v = ((py - y) * c - (px - x) * s) / ry;
      const d = u * u + v * v;
      if (d >= 1) return;
      let top = z + h * (p === 0.5 ? sqrt(1 - d) : (1 - d) ** p),
        tone = 1;
      if (top + thick <= this.z[i] - k) return;
      if (skin) {
        const q = skin(u, v);
        top += q[0];
        tone = q[1];
      }
      for (let j = 0; j < 3; j++) own[j] = color[j] * tone;
      this.lay(i, top, own, k, shine);
    }));
  }
  // Take something out.
  pit(x, y, rx, ry, depth, { turn = 0, color = [0.02, 0.01, 0.015], p = 0.6, stain = 1 } = {}) {
    const c = cos(turn),
      s = sin(turn),
      r = max(rx, ry),
      { z, rgb } = this;
    this.jobs.push(() => this.over(x - r, y - r, x + r, y + r, (i, px, py) => {
      if (z[i] === bare) return;
      const u = ((px - x) * c + (py - y) * s) / rx,
        v = ((py - y) * c - (px - x) * s) / ry;
      const d = u * u + v * v;
      if (d >= 1) return;
      const w = (1 - d) ** p;
      z[i] -= depth * w;
      const t = stain * min(1, 1.6 * w);
      for (let j = 0; j < 3; j++) rgb[3 * i + j] = mix(rgb[3 * i + j], color[j], t);
      this.shine[i] *= 1 - t;
    }));
  }
  // A limb, a horn, a coil: round, along a smooth curve. wide, z and color may
  // depend on the way along it (0..1); skin(way in dominoes, across -1..1).
  tube(points, wide, color, { z = 0, k = 0.8, round = 1, shine = 0.3, skin, step } = {}) {
    const w = typeof wide === 'function' ? wide : () => wide;
    // A thick limb needs fewer pieces than a thin one to look round.
    const line = smoothly(points, step ?? clamp(0.4 * min(w(0.25), w(0.5), w(0.75)), 1, 2.2));
    const lift = typeof z === 'function' ? z : () => z,
      paint = typeof color === 'function' ? color : () => color;
    let long = 0;
    const way = line.map((p, i) => (long += i ? hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
    const own = [0, 0, 0];
    for (let n = 1; n < line.length; n++) {
      const [ax, ay] = line[n - 1],
        [bx, by] = line[n];
      const dx = bx - ax,
        dy = by - ay,
        l2 = dx * dx + dy * dy || 1e-6,
        l = sqrt(l2);
      const u0 = way[n - 1] / long,
        u1 = way[n] / long,
        r = max(w(u0), w(u1)),
        far = 1.3 * r * r;
      const z0 = lift(u0),
        z1 = lift(u1);
      this.jobs.push(() => this.over(min(ax, bx) - r, min(ay, by) - r, max(ax, bx) + r, max(ay, by) + r, (i, x, y) => {
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2);
        const ex = x - ax - t * dx,
          ey = y - ay - t * dy,
          e = ex * ex + ey * ey;
        // Most of the box is beside the limb: that is settled first.
        if (e >= far) return;
        const u = mix(u0, u1, t),
          half = w(u);
        const d = sqrt(e) / half;
        if (d >= 1) return;
        const v = ((ey * dx - ex * dy) / l / half) * 1;
        let top = mix(z0, z1, t) + half * round * sqrt(1 - d * d),
          tone = 1;
        if (top + thick <= this.z[i] - k) return;
        if (skin) {
          const q = skin(u * long, v, half);
          top += q[0];
          tone = q[1];
        }
        const c = paint(u, v);
        for (let j = 0; j < 3; j++) own[j] = c[j] * tone;
        this.lay(i, top, own, k, shine);
      }));
    }
  }
  // A thin sheet with a rounded rim: a wing, a crown, a leaf.
  plate(points, color, { z = 0, h = 0.6, rim = 0.8, k = 0, shine = 0.3, skin, soft = true } = {}) {
    const p = soft ? smoothly([...points, points[0]], 1.2) : [...points, points[0]];
    const xs = p.map((q) => q[0]),
      ys = p.map((q) => q[1]),
      n = p.length;
    const own = [0, 0, 0];
    // What a whole row has in common is worked out once: where it crosses the
    // edge, and which pieces of the edge can be nearer than the rim is wide.
    const every = !!skin && skin.length > 2,
      cuts = [],
      edges = [];
    let row = NaN;
    const begin = (y) => {
      row = y;
      cuts.length = edges.length = 0;
      for (let a = 0; a + 1 < n; a++) {
        const [ax, ay] = p[a],
          [bx, by] = p[a + 1];
        if (ay > y !== by > y) cuts.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
        if (every || (min(ay, by) - y < rim && y - max(ay, by) < rim)) {
          const dx = bx - ax,
            dy = by - ay;
          edges.push(ax, ay, dx, dy, dx * dx + dy * dy || 1e-6);
        }
      }
    };
    this.jobs.push(() => this.over(min(...xs), min(...ys), max(...xs), max(...ys), (i, x, y) => {
      if (y !== row) begin(y);
      let inside = false,
        near = 1e9;
      for (let a = 0; a < cuts.length; a++) if (x < cuts[a]) inside = !inside;
      if (!inside) return;
      for (let a = 0; a < edges.length; a += 5) {
        const ex = x - edges[a],
          ey = y - edges[a + 1],
          dx = edges[a + 2],
          dy = edges[a + 3];
        const t = clamp((ex * dx + ey * dy) / edges[a + 4]);
        const d = (ex - t * dx) ** 2 + (ey - t * dy) ** 2;
        if (d < near) near = d;
      }
      near = sqrt(near);
      const e = clamp(near / rim);
      let top = z + h * sqrt(e * (2 - e)),
        tone = 1;
      if (skin) {
        const q = skin(x, y, near);
        top += q[0];
        tone = q[1];
      }
      for (let j = 0; j < 3; j++) own[j] = color[j] * tone;
      this.lay(i, top, own, k, shine);
    }, 1 + n / 24));
  }
  // The lamp from the upper left, a cold edge from the right, dark in the hollows.
  *light(image, { key = [1.25, 1.0, 0.72], rim = [0.25, 0.42, 0.7], ambient = [0.2, 0.15, 0.2], deep = 1 } = {}) {
    yield* this.press();
    const { z, rgb, shine, wide, high, fine } = this,
      out = image.data;
    const near = yield* soften(z, wide, high, floor(0.55 * fine)),
      far = yield* soften(z, wide, high, floor(2.4 * fine));
    const [lx, ly, lz] = [-0.52, -0.58, 0.63],
      [hx, hy, hz] = [-0.29, -0.32, 0.9];
    // Where the points lie that may shade another: six steps towards the lamp.
    const aside = Array.from({ length: 7 }, (_, s) => floor(lx * s * fine * 0.75)),
      above = Array.from({ length: 7 }, (_, s) => floor(ly * s * fine * 0.75));
    for (let y = 0; y < high; y++) {
      if (y % 12 === 0) yield;
      for (let x = 0; x < wide; x++) {
        const i = y * wide + x,
          h = z[i];
        if (h <= bare + 1) continue;
        const l = x ? i - 1 : i,
          r = x < wide - 1 ? i + 1 : i,
          a = y ? i - wide : i,
          b = y < high - 1 ? i + wide : i;
        // Beyond the edge of a figure the surface simply goes down steeply.
        const least = h - 0.35;
        const gx = ((max(z[l], least) - max(z[r], least)) * fine) / 2,
          gy = ((max(z[a], least) - max(z[b], least)) * fine) / 2,
          g = 1 / sqrt(gx * gx + gy * gy + 1);
        const nx = gx * g,
          ny = gy * g;
        const facing = nx * lx + ny * ly + g * lz;
        // Something higher towards the lamp throws a shadow.
        let shade = 1;
        for (let s = 1; s <= 6; s++) {
          const u = x + aside[s],
            v = y + above[s];
          if (u < 0 || v < 0 || u >= wide || v >= high) break;
          const over = z[v * wide + u] - h - s * 0.82;
          if (over > 0) shade = min(shade, 1 - min(1, over * 0.9));
        }
        const hollow = exp(-deep * (0.55 * max(0, near[i] - h) + 0.16 * max(0, far[i] - h)));
        const lit = max(0, facing) * (0.25 + 0.75 * shade),
          back = max(0, nx * 0.8 + ny * 0.35 + g * 0.05) ** 2;
        const bright = nx * hx + ny * hy + g * hz;
        // Below a half nothing of it is left.
        const gleam = bright > 0.5 ? shine[i] * bright ** 26 * shade * hollow : 0;
        const o = 4 * i;
        for (let j = 0; j < 3; j++)
          out[o + j] = 255 * (rgb[3 * i + j] * (ambient[j] + key[j] * lit + rim[j] * 1.5 * back) * hollow + gleam * key[j] * 0.8);
        out[o + 3] = 255;
      }
    }
  }
}

// A box blur in two passes; where nothing was carved it keeps to its own height.
function* soften(z, wide, high, r) {
  const mid = new Float32Array(z.length),
    out = new Float32Array(z.length);
  for (const [from, to, n, m, step, jump] of [
    [z, mid, high, wide, 1, wide],
    [mid, out, wide, high, wide, 1],
  ]) {
    for (let j = 0; j < n; j++) {
      if (j % 90 === 0) yield;
      const first = j * jump,
        last = first + (m - 1) * step,
        span = r * step;
      let sum = (r + 1) * from[first];
      for (let i = 1; i <= r; i++) sum += from[min(last, first + i * step)];
      for (let o = first; o <= last; o += step) {
        to[o] = sum / (2 * r + 1);
        const next = o + span + step,
          gone = o - span;
        sum += from[next > last ? last : next] - from[gone < first ? first : gone];
      }
    }
  }
  return out;
}

export function smoothly(p, step = 0.6) {
  const out = [p[0]];
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, d] = [p[max(0, i - 1)], p[i], p[i + 1], p[min(p.length - 1, i + 2)]];
    const n = max(1, ceil(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      out.push(
        [0, 1].map(
          (q) =>
            0.5 *
            (2 * b[q] +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
              (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3),
        ),
      );
    }
  }
  return out;
}
export const pulse = (x, w) => exp(-((x / w) ** 2));
export { abs };
