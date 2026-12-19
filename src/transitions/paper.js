import { clamp, mix, smooth, TAU, wrap } from '../random.js';
import { flight } from './relay.js';
import { grain as noiseAt, mist } from './texture.js';
import { Crossings, lanes } from './direction.js';

const { abs, sin, cos, min, max, hypot, atan2, floor } = Math;
// An integer grid within float32's exact range, shared by WebGL,
// the Canvas fallback and the two narrow player scan lines.
function dropHash(x, y, salt, key) {
  const value = wrap(37 * x + 113 * y + 17 * x * y + 101 * key + floor(salt), 251);
  return wrap(value * (value + 53 + key) + 19 * x + 23 * y, 251) / 251;
}
const surface = () => document.createElement('canvas');

// Canvas uses the same trained clock, route and stream samples. Draw the
// moving edge at a smaller resolution than the two full-resolution views.
// Precompute the fixed part of each field once per crossing or resize.
export function grid(pass, w, h, ratio = w / h) {
  const data = new Float32Array(w * h * 5);
  const { choice: s, hand, turn, salt, motif } = pass;
  const a =
    (s === 10 ? 0.64 : 0) + turn * [0.324, 0, 0.15, 0.19, 0, 0.24, 0.42, 0.21, 0, 0.225, 0.174, 0.147][s];
  const c = cos(a),
    l = sin(a),
    inv = 1 / (abs(c) + abs(l));
  const ax = max(1, ratio),
    ay = max(1, 1 / ratio);
  const scale = 5.74 - 0.89 * sin(salt);
  const weave = 3.63 + 0.46 * sin(salt) + 0.73 * motif[1];
  const drops = new Map();
  const density = 1.53 + 0.22 * sin(salt) + 0.44 * motif[2];
  const origin = (x, y) => {
    const key = x * 65536 + y;
    if (!drops.has(key)) {
      const u = x + 0.15 + 0.7 * dropHash(x, y, salt, 1) + 0.14 * motif[0] * sin(y + salt);
      const v = y + 0.15 + 0.7 * dropHash(y, x, salt, 2) + 0.14 * motif[1] * cos(x - salt);
      const seed = dropHash(x, y, salt, 3);
      drops.set(key, [
        u,
        v,
        0.115 + ((0.181 + 0.082 * motif[3]) * u) / (density * hypot(ax, ay)) + 0.251 * seed,
        seed,
      ]);
    }
    return drops.get(key);
  };
  let i = 0;
  for (let y = 0; y < h; y++) {
    const v = 1 - ((y + 0.5) * 2) / h;
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) * 2) / w - 1;
      const dx = (s === 0 || s === 7 || s >= 9 ? hand : 1) * u * ax,
        dy = v * ay;
      const q = c * dx - l * dy,
        r = l * dx + c * dy;
      // The wave, honeycomb and flocks turn during the crossing.
      data[i++] = s === 0 || s === 2 || s === 3 ? hand * u : (c * hand * u - l * v) * inv;
      let a0 = q,
        b0 = r,
        k = 0;
      let d = v;
      if (s === 0) {
        a0 = dx;
        b0 = dy;
      } else if (s === 1 || s === 4 || s === 6 || s === 8) {
        a0 = u;
        b0 = v;
      } else if (s === 2) {
        const qx = q * scale,
          qy = r * scale;
        const ix = Math.round(qx / 1.7320508) * 1.7320508,
          iy = Math.round(qy);
        const jx = floor(qx / 1.7320508) * 1.7320508 + 0.8660254,
          jy = floor(qy) + 0.5;
        const near = (ix - qx) ** 2 + (iy - qy) ** 2 < (jx - qx) ** 2 + (jy - qy) ** 2;
        const x0 = near ? ix : jx,
          y0 = near ? iy : jy;
        const offset = floor(17 * salt);
        const flick = noiseAt(Math.round(x0 * 1.15470054) + offset, Math.round(2 * y0) + offset);
        const hinge = 0.55 * sin(12 * flick + turn);
        k = cos(hinge) * (qx - x0) - sin(hinge) * (qy - y0);
        a0 = 0.13 * (flick - 0.5) + 0.054 * sin(0.69 * y0 + turn + 0.39 * x0);
        b0 = max(abs(qy - y0), 0.8660254 * abs(qx - x0) + 0.5 * abs(qy - y0));
      } else if (s === 3) {
        k = noiseAt(floor(87 * dx + 0.009), floor(87 * dy + 0.009));
      } else if (s === 7) {
        const sheet = floor(q * 3.16);
        const local = q * 3.16 - sheet;
        const fold = 0.5 * (1 - smooth(0, 0.006, min(local, 1 - local)));
        const other = sheet + (local < 0.5 ? -1 : 1);
        const offset = mix(sin(sheet * 1.76 + turn), sin(other * 1.76 + turn), fold);
        b0 = (local - 0.5) * (wrap(sheet, 2) * 2 - 1);
        a0 = 0.105 * offset + 0.057 * b0;
      } else if (s === 9) {
        const px = q * density,
          py = r * density;
        a0 = 9;
        for (let iy = -1; iy <= 1; iy++)
          for (let ix = -1; ix <= 1; ix++) {
            const [ex, ey, on, seed] = origin(floor(px) + ix, floor(py) + iy);
            const radius = hypot(px - ex, py - ey);
            const t = on + 0.489 * radius;
            const blend = clamp(0.5 + (0.5 * (a0 - t)) / 0.063);
            a0 = mix(a0, t, blend) - 0.063 * blend * (1 - blend);
            b0 = mix(b0, seed, blend);
            k = mix(k, radius, blend);
          }
      } else if (s === 10) {
        const xTile = floor(q * weave),
          yTile = floor(r * weave);
        const over = wrap(xTile + yTile, 2);
        d = over;
        const axis = over ? (-l * hand * u - c * v) * inv : (c * hand * u - l * v) * inv;
        b0 = over ? xTile : yTile;
        a0 = 0.5 + 0.302 * (1 - 2 * wrap(b0, 2)) * axis + 0.051 * over - 0.026;
        k = wrap((over ? q : r) * weave, 1);
      } else if (s === 11) {
        a0 = (-l * hand * u - c * v) * inv;
      }
      data[i++] = a0;
      data[i++] = b0;
      data[i++] = k;
      data[i++] = d;
    }
  }
  return data;
}

function petal(facing) {
  return 0.79 - 0.48 * Math.sqrt(0.509 - 0.5 * facing) - 1.34 * (1 - Math.sqrt(0.506 + 0.5 * facing));
}

// The mask stores a one-byte angle. Sample the learned motion once per
// direction, shared by matching pieces of the rim and by both sides of
// a wrap. Bass pulls a glint outwards, the middle voice tucks it under
// the lip and treble splits it into a pair with the same total weight.
export function bevel(controls, stroke, profile = new Float32Array(256 * 3)) {
  const phase = 1.7 * controls[7] - 0.9 * controls[6] - 6.2 * controls[0];
  for (let i = 0; i < 256; i++) {
    const seat = i / 255;
    const d = 0.5 - 0.5 * cos(TAU * seat);
    profile[3 * i] = 1 + 0.43 * cos(2 * TAU * seat + phase);
    profile[3 * i + 1] = stroke ? 0.065 * stroke.part(0, d, seat) - 0.058 * stroke.part(1, 1 - d, seat) : 0;
    profile[3 * i + 2] = stroke ? 0.07 * stroke.part(2, d, seat) : 0;
  }
  return profile;
}

function ridge(x) {
  return 1 - smooth(0, 0.022, abs(x));
}

export function trace(
  pass,
  data,
  mask,
  rim,
  ratio = mask.width / mask.height,
  profile = rim && bevel(pass.controls)
) {
  const { choice: s, hand, turn, salt, motif, controls: v } = pass;
  const p = v[0],
    k = v[5],
    cx = 0.27 * v[1],
    cy = 0.32 * v[2];
  const ax = max(1, ratio),
    ay = max(1, 1 / ratio);
  const far = hypot((1 + abs(cx)) * ax, (1 + abs(cy)) * ay);
  const span = s === 3 ? 0.224 : s === 2 ? 0.144 : s === 7 ? 0.162 : 0.094;
  const width = [0, 0, 0, 0.18, 0.055, 0, 0.037, 0, 0.041, 0.047, 0.056, 0.058][s] || 0.077 + 0.018 * v[4];
  const angle = s === 6 ? 0.42 * turn : 0.324 * turn + 0.17 * v[3] + (s === 3 ? 0.54 : 0);
  const ca = cos(angle),
    sa = sin(angle);
  const inverse = 1 / (abs(ca) + abs(sa));
  const drive = sin(p * Math.PI) * (0.48 + 0.11 * v[6]);
  const warmth = 0.5 + 0.5 * v[7];
  let i = 0;
  for (let j = 3; j < mask.data.length; j += 4) {
    const u = data[i++],
      x = data[i++],
      y = data[i++],
      grain = data[i++],
      d = data[i++];
    let seat,
      gate,
      edge = 1,
      innerRim = 0,
      red = 122 + 127 * warmth,
      green = 232 - 54 * warmth,
      blue = 251 - 96 * warmth;
    if (s === 0) {
      const q = ca * x - sa * y;
      const r = sa * x + ca * y;
      const ridge = sin(3.8 * r + turn - 3.1 * p + 0.61 * k);
      seat = 0.64 * r + 0.09 * ridge;
      const spume = mist(4.25 * q + salt - 2.4 * p, 7 * r + salt + 1.7 * p);
      gate =
        0.5 +
        0.342 * (ca * u - sa * d) * inverse +
        0.074 * ridge +
        0.028 * sin(8.41 * r + 1.7 * k + 7 * p) +
        0.081 * (spume - 0.5);
    } else if (s === 1 || s === 4 || s === 6 || s === 8) {
      const xx = (x - cx) * ax,
        yy = (y - cy) * ay;
      const r = hypot(xx, yy),
        z = r / far;
      if (s === 1) {
        const a = atan2(yy, xx) + hand * (0.89 * r - 1.19 * p + 0.26 * v[3]);
        seat = a / (2 * Math.PI);
        gate =
          0.042 +
          0.85 * z ** 1.29 +
          (0.067 + 0.031 * k) * sin(7 * a + turn) * smooth(0, 0.32, z) +
          0.023 * cos(14 * a + turn * 2);
      } else if (s === 4) {
        seat = 0.76 * r;
        const theta = atan2(yy, xx);
        const sweep = 0.5 + 0.5 * sin(theta + turn + hand * (0.91 * p - 0.74 * z));
        const outer =
          0.033 +
          0.918 * z ** 1.1 -
          0.079 * sweep * Math.exp(-1.7 * z) +
          0.017 * sin(3 * theta + turn + 3.1 * p) * k;
        const core = 0.708 - 2.12 * z - 0.542 * sweep ** 4 * smooth(0, 0.108, z);
        gate = max(outer, core);
      } else if (s === 8) {
        const petals = 5 + floor(3.5 + 2.4 * motif[0] + 1.1 * sin(salt));
        const theta = atan2(yy, xx) + turn * 0.17 + hand * (0.27 * v[3] + 0.31 * p - 0.39 * z);
        const cycle = petals * theta;
        seat = cycle / (2 * Math.PI);
        const leaf = cos(cycle);
        const growth = smooth(0, 0.32, z);
        const walk = 0.097 + 0.848 * z ** 1.056;
        const tip = petal(leaf);
        gate =
          walk -
          growth * ((0.123 + 0.023 * motif[2]) * tip + 0.036 * motif[3] * sin(3 * theta) - 0.021 * k * leaf);
        const cup = cos(cycle + Math.PI + hand * (0.64 * p + 0.28 * k - 0.35));
        const nextTip = petal(cup);
        const front = 1.188 * p - 0.094;
        const second = front - walk - 0.164 + growth * (0.109 + 0.021 * motif[1]) * nextTip;
        innerRim =
          smooth(0.008, 0.09, front - gate) *
          smooth(0.03, 0.22, z) *
          (0.31 * (1 - smooth(0, 0.139, abs(second))) + 0.55 * (1 - smooth(0, 0.039, abs(second))));
        edge = 0.84 + 0.36 * leaf ** 2;
        red = 245;
        green = 129 + 76 * innerRim;
        blue = 178 - 32 * v[7];
      } else {
        const q = 1.92 * (ca * xx - sa * yy) + salt;
        const r = 1.92 * (sa * xx + ca * yy) + salt;
        const vx = mist(q + 0.37 * p, r + 0.37 * p) - 0.5;
        const vy = mist(r - 0.33 * p, q + 17) - 0.5;
        const a = q + (1.54 + 0.35 * k) * vx;
        const b = r + (1.54 + 0.35 * k) * vy;
        const ink = mist(a + 0.25 * sin(2 * b + p), b + 0.25 * sin(2 * a + p));
        seat = 1.86 * ink + 0.49 * (vx + 0.5);
        gate = 0.187 + 0.54 * z + 0.49 * (ink - 0.5) + 0.138 * vx;
      }
    } else if (s === 2) {
      seat = 2.51 * y;
      gate = 0.5 + 0.281 * (ca * u - sa * d) * inverse - 0.089 * d + x;
      edge = 0.28 + 0.59 * smooth(0.35, 0.49, y);
    } else if (s === 3) {
      const q = x + 0.15 * sin(y * 4 + salt + p);
      const r = y + 0.15 * cos(x * 3 - turn - 2.1 * p);
      const haze = mist(q * 2.21 + salt, r * 2.21 + salt);
      seat = 1.82 * haze + 0.34 * grain;
      gate = 0.5 + 0.29 * (ca * u - sa * d) * inverse + 0.287 * (haze - 0.5) + 0.14 * (grain - 0.5);
      edge = 0.35 + 0.59 * grain;
    } else if (s === 5) {
      const row = (y + 0.114 * sin(2.6 * x + turn + 1.32 * p) + 0.056 * sin(4.3 * x + y * 3 + k)) * 4.7;
      seat = 0.5 * row;
      gate =
        0.5 -
        0.269 * clamp(sin(Math.PI * row) * 8, -1, 1) * u +
        0.119 * sin(1.97 * row + turn + 0.28 * k) +
        0.034 * sin(Math.PI * 2 * row);
    } else if (s === 7) {
      seat = 0.89 * y;
      gate = 0.5 + 0.266 * u + 0.058 * d + x;
    } else if (s === 9) {
      seat = 1.15 * grain + 0.61 * y;
      gate = x + 0.047 * k + 0.029 * v[1] + 0.017 * v[3] * sin(6 * y);
      edge = 0.75 + 0.25 * sin(13 * grain);
      const depth = p * 1.188 - 0.094 - gate;
      innerRim = 0.46 * (1 - smooth(0, 0.034, abs(depth - 0.067)));
      red = 101 + y * 94;
      green = 203 + 49 * sin(6 * y + depth * 41);
      blue = 255;
    } else if (s === 10) {
      seat = 0.5 * d + 0.19 * y + 0.14 * grain;
      gate = x + (0.086 + 0.039 * motif[0]) * sin(y * 1.782 + turn + 0.27 * v[3]) + 0.047 * k;
      edge = 0.47 + 0.51 * abs(cos(Math.PI * grain));
    } else {
      const offset =
        x -
        ((0.33 + 0.171 * motif[0]) * sin((2.76 + 0.69 * motif[3]) * u + turn + 0.29 * k) +
          0.16 * v[2] +
          0.069 * v[3] * cos(5.47 * u));
      seat = 0.61 * u + 1.38 * abs(offset);
      const tail = sin(57 * offset + 4.83 * u + 3.1 * k + 0.31 * sin(17 * u));
      gate =
        0.338 +
        0.296 * u +
        (0.327 + 0.036 * motif[2]) * abs(offset) +
        0.032 * tail * smooth(0.04, 0.29, abs(offset));
      edge = 0.62 + 0.22 * tail + 0.64 * (1 - smooth(0, 0.27, abs(offset)));
    }
    const f = p * (1 + 2 * span) - span - clamp(gate, 0.018, 0.982);
    const exposed =
      s === 2
        ? smooth(0.26, 0.74, smooth(-0.141, 0.141, f) + 0.18 * grain)
        : s === 7
          ? smooth(0.29, 0.71, smooth(-0.16, 0.16, f) - 0.32 * y)
          : smooth(-width, width, f);
    // destination-in reads just alpha. The red byte can carry the
    // local angle from sectionAt for both flights and nearby motes.
    mask.data[j - 3] = 255 * (seat - floor(seat));
    mask.data[j] = 255 * (1 - exposed);
    // The controls only need the reveal. Painting the bevel cannot
    // change which side of the moving edge owns this point.
    if (!rim) continue;
    const rgba = rim.data;
    rgba[j] = 0;
    if (abs(f) > 0.18 && !innerRim) continue;
    const index = 3 * mask.data[j - 3];
    const at = f - 0.006;
    const offset = at - profile[index + 1];
    const split = profile[index + 2];
    // Keep the main line on the crease. Lend a fraction to the
    // moving pair. Both return to that line between notes.
    const glint = 0.7 * ridge(at) + 0.15 * (ridge(offset + split) + ridge(offset - split));
    const shine = 0.83 * (profile[index] * edge * glint + 0.62 * innerRim);
    const shade = 0.76 * (0.82 + 0.18 * edge) * (1 - smooth(0, 0.109, abs(f - 0.024))) + 0.33 * innerRim;
    const opacity = shine + shade;
    if (opacity <= 0) continue;
    // The highlight casts a soft shadow into the arriving scene. Mix
    // both into one translucent stroke to preserve the colour beneath.
    const lit = shine / opacity;
    rgba[j - 3] = mix(5, red, lit);
    rgba[j - 2] = mix(6, green, lit);
    rgba[j - 1] = mix(18, blue, lit);
    rgba[j] = 255 * drive * opacity;
  }
}

export class Paper {
  constructor(canvas, nets, seed, beforeBegin) {
    this.beforeBegin = beforeBegin;
    this.ray = {};
    this.profile = new Float32Array(256 * 3);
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
    this.beforeBegin?.();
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
    const scale = min(1, 168 / max(w, h));
    const x = max(1, Math.round(w * scale)),
      y = max(1, Math.round(h * scale));
    this.grid = grid(pass, x, y);
    for (const ctx of [this.mask, this.edge]) {
      ctx.canvas.width = x;
      ctx.canvas.height = y;
    }
    this.stencil = this.mask.createImageData(x, y);
    this.rim = this.edge.createImageData(x, y);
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
    const pressure = MIDWINTER_QA && window.testMute?.includes?.('rim') ? null : this.stroke;
    bevel(pass.controls, pressure, this.profile);
    trace(pass, this.grid, stencil, rim, stencil.width / stencil.height, this.profile);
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
    c.drawImage(this.edge.canvas, 0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    const { strands: v, controls, sound, choice } = pass;
    const stroke = MIDWINTER_QA && window.testMute?.includes?.('flight') ? null : this.stroke;
    c.fillStyle = 'hsl(' + (196 + 72 * controls[7]) + ' 92% 84%)';
    const p = controls[0];
    const size = min(w, h) / 680;
    const reach = choice === 3 ? 1.89 : choice === 11 ? 1.41 : 1;
    if (choice === 11) {
      // Invert the signed projection used by the mask to find the head.
      const q = 0.147 * pass.turn,
        co = cos(q),
        si = sin(q);
      const { motif } = pass;
      const u = (1.188 * p - 0.094 - 0.338) / 0.296;
      const v =
        (0.33 + 0.171 * motif[0]) * sin((2.76 + 0.69 * motif[3]) * u + pass.turn + 0.29 * controls[5]) +
        0.16 * controls[2] +
        0.069 * controls[3] * cos(5.47 * u);
      const k = abs(co) + abs(si);
      const x = 0.5 * w * (1 + pass.hand * (u * co - v * si) * k);
      const y = 0.5 * h * (1 + (u * si + v * co) * k);
      const r = size * (76 + 6 * sound[3]);
      const flare = c.createRadialGradient(x, y, 0, x, y, r);
      flare.addColorStop(0, '#fffbc4');
      flare.addColorStop(0.26, '#ffad5281');
      flare.addColorStop(1, '#ff6c1800');
      const dust = c.fillStyle;
      c.fillStyle = flare;
      c.globalAlpha = sin(Math.PI * p);
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
      c.fillRect(x - r, y - size, 2 * r, size * 2);
      c.fillRect(x - size, y - r, size * 2, 2 * r);
      c.fillStyle = dust;
    }
    // Trace the same relay over the Canvas shots. Use the learned
    // warmth and the local reveal mask. Never read either frame back.
    const ink = c.fillStyle;
    if (!MIDWINTER_QA || !window.testNoRelay)
      for (let i = 0; i < lanes; i++) {
        const k = i * 8,
          line = pass.trails;
        const { x0, y0, x1, y1, nx, ny, px, py, head, warm } = flight(pass, i, w, h, this.ray);
        const a = ((x0 + x1) * 0.5) / w,
          b = ((y0 + y1) * 0.5) / h;
        const gate = (floor(b * stencil.height) * stencil.width + floor(a * stencil.width)) * 4 + 3;
        const seat = stencil.data[gate - 3] / 255;
        const seen = 1 - abs(stencil.data[gate] / 127.5 - 1);
        c.fillStyle = warm ? '#ffca82' : '#76ddff';
        for (let j = 0; j < 12; j++) {
          const tip = j / 11;
          const t = clamp(head - 0.237 * tip);
          const u = t * t * (3 - 2 * t);
          const curve = 4 * u * (1 - u);
          if (!curve) continue;
          // Keep both ends of the ribbon pinned as in the instanced pass.
          const d = 0.15 * (1 - line[k + 1]) + 0.8 * tip;
          const bow = stroke
            ? min(w, h) *
              (0.096 * pass.hand * stroke.part(0, d, seat) +
                0.076 * sin(6.7 * tip + 3.1 * line[k + 7]) * stroke.part(1, d, seat) +
                0.079 * (j % 2 ? -1 : 1) * tip * stroke.part(2, d, seat))
            : 0;
          const x = mix(x0, x1, u) + (nx + px * bow) * curve;
          const y = mix(y0, y1, u) + (ny + py * bow) * curve;
          const r = size * (1.47 + 0.44 * line[k + 6] + 0.23 * sound[2]) * (1 - 0.68 * tip);
          c.globalAlpha = curve * (0.21 + 0.51 * seen) * (0.79 + 0.073 * sound[3] + 0.29 * line[k + 6]);
          c.fillRect(x - r * 0.5, y - r * 0.5, r, r);
        }
      }
    c.fillStyle = ink;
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
      const seat = stencil.data[4 * index] / 255,
        d = abs(age) * 0.91;
      const advance = stroke ? 22 * pass.hand * stroke.part(0, d, seat) : 0;
      const cross = stroke
        ? 24 * stroke.part(1, d, seat) + 21 * (i % 2 ? -1 : 1) * stroke.part(2, d, seat)
        : 0;
      const r = size * (1.6 + 0.64 * v[k + 6] + 0.21 * sound[2]) * reach;
      c.globalAlpha = clamp((1 - age * age) * (0.59 + 0.058 * sound[3]) * (0.76 + 0.22 * dy));
      c.fillRect(
        x * w + size * (dx * (age * 48 * reach + advance) - dy * cross),
        y * h + size * (dy * (age * 37 * reach + advance) + dx * cross),
        r,
        r
      );
    }
    c.restore();
    return pass;
  }
}
