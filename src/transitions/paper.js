import { clamp, mix, smooth, wrap } from '../random.js';
import { Crossings, lanes } from './direction.js';

const { abs, sin, cos, min, max, hypot, atan2, floor } = Math;
const hash = (x, y) => wrap(sin(x * 23.357 + y * 77.717) * 43576.14, 1);
const surface = () => document.createElement('canvas');

// Canvas uses the same trained clock, route and stream samples. Draw the
// moving edge at a smaller resolution than the two full-resolution views.
// Precompute the fixed part of each field once per crossing or resize.
export function grid(pass, w, h, ratio = w / h) {
  const data = new Float32Array(w * h * 5);
  const { choice: s, hand, turn, salt } = pass;
  const a = turn * [0.324, 0, 0.15, 0.19, 0, 0.24, 0.42, 0.21][s];
  const c = cos(a),
    l = sin(a),
    inv = 1 / (abs(c) + abs(l));
  const ax = max(1, ratio),
    ay = max(1, 1 / ratio);
  const scale = 5.74 - 0.89 * sin(salt);
  let i = 0;
  for (let y = 0; y < h; y++) {
    const v = 1 - ((y + 0.5) * 2) / h;
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) * 2) / w - 1;
      const dx = (s === 0 || s === 7 ? hand : 1) * u * ax,
        dy = v * ay;
      const q = c * dx - l * dy,
        r = l * dx + c * dy;
      data[i++] = (c * hand * u - l * v) * inv;
      let a0 = q,
        b0 = r,
        k = hash(x + salt, y),
        d = v;
      if (s === 1 || s === 4 || s === 6) {
        a0 = u;
        b0 = v;
      } else if (s === 2) {
        const qx = q * scale,
          qy = r * scale;
        const ix = Math.round(qx / 1.732) * 1.732,
          iy = Math.round(qy);
        const jx = floor(qx / 1.732) * 1.732 + 0.866,
          jy = floor(qy) + 0.5;
        const near = (ix - qx) ** 2 + (iy - qy) ** 2 < (jx - qx) ** 2 + (jy - qy) ** 2;
        const x0 = near ? ix : jx,
          y0 = near ? iy : jy;
        a0 = 0.133 * (hash(x0 + salt, y0) - 0.5) + 0.052 * sin(0.69 * y0 + turn + 0.39 * x0);
        b0 = max(abs(qy - y0), 0.866 * abs(qx - x0) + 0.5 * abs(qy - y0));
      } else if (s === 3) {
        d = (cos(a + 0.54) * hand * u - sin(a + 0.54) * v) / (abs(cos(a + 0.54)) + abs(sin(a + 0.54)));
      } else if (s === 7) {
        const sheet = floor(q * 3.16);
        a0 = 0.105 * sin(sheet * 1.76 + turn) + 0.057 * (q * 3.16 - sheet - 0.5) * (wrap(sheet, 2) * 2 - 1);
      }
      data[i++] = a0;
      data[i++] = b0;
      data[i++] = k;
      data[i++] = d;
    }
  }
  return data;
}

export function trace(pass, data, mask, rim, ratio = mask.width / mask.height) {
  const { choice: s, hand, turn, salt, controls: v, sound } = pass;
  const p = v[0],
    k = v[5],
    cx = 0.27 * v[1],
    cy = 0.32 * v[2];
  const ax = max(1, ratio),
    ay = max(1, 1 / ratio);
  const far = hypot((1 + abs(cx)) * ax, (1 + abs(cy)) * ay);
  const span = s === 3 ? 0.224 : s === 2 ? 0.144 : s === 7 ? 0.162 : 0.094;
  const width = s === 3 ? 0.163 : s === 2 ? 0.037 : s === 6 ? 0.035 : 0.068 + 0.018 * v[4];
  const drive = sin(p * Math.PI) * (0.36 + 0.11 * v[6] + 0.13 * sound[2] + 0.16 * sound[3]);
  let i = 0;
  for (let j = 3; j < mask.data.length; j += 4) {
    const u = data[i++],
      x = data[i++],
      y = data[i++],
      grain = data[i++],
      d = data[i++];
    let gate,
      edge = 1;
    if (s === 0) {
      gate =
        0.5 +
        0.342 * u +
        0.074 * sin(3.8 * y + turn - 3.1 * p + 0.61 * k) +
        0.028 * sin(8.41 * y + 1.7 * k + 7 * p) +
        0.023 * sin(13 * x + 19 * y + p);
    } else if (s === 1 || s === 4 || s === 6) {
      const xx = (x - cx) * ax,
        yy = (y - cy) * ay;
      const r = hypot(xx, yy),
        z = r / far;
      if (s === 1) {
        const a = atan2(yy, xx) + hand * (0.89 * r - 1.19 * p + 0.26 * v[3]);
        gate =
          0.042 +
          0.85 * z ** 1.29 +
          (0.067 + 0.031 * k) * sin(7 * a + turn) * smooth(0, 0.32, z) +
          0.023 * cos(14 * a + turn * 2);
      } else if (s === 4) {
        gate = 0.046 + 0.902 * z ** 1.35 + 0.017 * sin(3 * atan2(yy, xx) + turn + 3.1 * p) * k;
      } else {
        const vein = sin(8 * xx + 2 * sin(6 * yy + p) + salt) + sin(11 * yy + 2 * sin(7 * xx + turn - p));
        gate = 0.187 + 0.54 * z + 0.061 * vein + 0.021 * sin(35 * xx + 6 * vein + 12 * yy);
      }
    } else if (s === 2) {
      gate = 0.5 + 0.281 * u - 0.089 * d + x;
      edge = 0.28 + 0.59 * smooth(0.35, 0.49, y);
    } else if (s === 3) {
      gate = 0.5 + 0.29 * d + 0.058 * sin(6 * x + turn + p + 3 * sin(5 * y + salt)) + 0.155 * (grain - 0.5);
      edge = 0.35 + 0.59 * grain;
    } else if (s === 5) {
      const row = (y + 0.114 * sin(2.6 * x + turn + 1.32 * p) + 0.056 * sin(4.3 * x + y * 3 + k)) * 4.7;
      gate =
        0.5 -
        0.269 * clamp(sin(Math.PI * row) * 8, -1, 1) * u +
        0.119 * sin(1.97 * row + turn + 0.28 * k) +
        0.034 * sin(Math.PI * 2 * row);
    } else {
      gate = 0.5 + 0.266 * u + 0.058 * d + x;
    }
    const f = p * (1 + 2 * span) - span - clamp(gate, 0.018, 0.982);
    mask.data[j] = 255 * (1 - smooth(-width, width, f));
    rim.data[j] = 255 * drive * edge * (1 - smooth(0, 0.041, abs(f)));
  }
}

export class Paper {
  constructor(canvas, nets, seed) {
    this.c = canvas.getContext('2d', { alpha: false });
    this.layer = surface().getContext('2d');
    this.mask = surface().getContext('2d');
    this.edge = surface().getContext('2d');
    this.motion = new Crossings(nets, seed);
  }
  freeze() {
    const frame = surface();
    frame.width = this.c.canvas.width;
    frame.height = this.c.canvas.height;
    frame.getContext('2d').drawImage(this.c.canvas, 0, 0);
    this.fixed = frame;
  }
  begin(from, to, duration) {
    const { width: w, height: h } = this.c.canvas;
    const kind = MIDWINTER_QA ? window.testTransition : undefined;
    this.motion.begin(from, to, duration, { kind, aspect: w / h, paper: true });
    this.resize();
  }
  resize() {
    const { width: w, height: h } = this.c.canvas;
    const pass = this.motion.active;
    if (!pass) return;
    this.layer.canvas.width = w;
    this.layer.canvas.height = h;
    const scale = min(1, 234 / max(w, h));
    const x = max(1, Math.round(w * scale)),
      y = max(1, Math.round(h * scale));
    this.grid = grid(pass, x, y);
    for (const ctx of [this.mask, this.edge]) {
      ctx.canvas.width = x;
      ctx.canvas.height = y;
    }
    this.stencil = this.mask.createImageData(x, y);
    this.rim = this.edge.createImageData(x, y);
    const t = 0.5 + 0.5 * pass.points[pass.points.length / 2 + 3];
    for (let i = 0; i < x * y * 4; i += 4) {
      this.rim.data[i] = 122 + 127 * t;
      this.rim.data[i + 1] = 232 - 54 * t;
      this.rim.data[i + 2] = 251 - 96 * t;
    }
  }
  paint() {
    const pass = this.motion.sample();
    if (!pass) {
      this.fixed = null;
      return null;
    }
    const { c, layer, stencil, rim } = this;
    const { width: w, height: h } = c.canvas;
    if (this.fixed) layer.drawImage(this.fixed, 0, 0, w, h);
    if (MIDWINTER_QA && window.testPlates)
      this.plates = [layer, c].map((ctx) => ctx.getImageData(0, 0, w, h).data);
    trace(pass, this.grid, stencil, rim);
    this.mask.putImageData(stencil, 0, 0);
    this.edge.putImageData(rim, 0, 0);
    layer.globalCompositeOperation = 'destination-in';
    layer.drawImage(this.mask.canvas, 0, 0, w, h);
    layer.globalCompositeOperation = 'source-over';
    c.save();
    c.resetTransform();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.drawImage(layer.canvas, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.drawImage(this.edge.canvas, 0, 0, w, h);
    const { strands: v, controls, sound, choice } = pass;
    c.fillStyle = 'hsl(' + (196 + 72 * controls[7]) + ' 92% 84%)';
    const p = controls[0];
    const size = min(w, h) / 680;
    const reach = choice === 3 ? 1.89 : 1;
    // Tie the motes to the opacity of their local edge.
    for (let i = 0; i < lanes * 27; i++) {
      const k = (i % lanes) * 16;
      const x = wrap(i * 0.7548777 + v[k + 1], 1),
        y = wrap(i * 0.5698403 + v[k + 2], 1);
      const index = floor(y * stencil.height) * stencil.width + floor(x * stencil.width);
      const age = stencil.data[4 * index + 3] / 127.5 - 1;
      if (abs(age) > 0.98) continue;
      const dx = mix(v[k + 1], v[k + 9], p),
        dy = mix(v[k + 2], v[k + 10], p);
      const r = size * (1.6 + 0.64 * v[k + 6] + 0.59 * sound[2]) * reach;
      c.globalAlpha = clamp((1 - age * age) * (0.54 + 0.26 * sound[3]) * (0.76 + 0.22 * dy));
      c.fillRect(x * w + size * dx * age * 48 * reach, y * h + size * dy * age * 37 * reach, r, r);
    }
    c.restore();
    return pass;
  }
}
