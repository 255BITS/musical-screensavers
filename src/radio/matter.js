// Titles painted by matter. A conditional ParticleGAN learned from photographs
// what some stuff looks like where a line runs through it (training/matter).
// Here it paints the plate of the current title into a texture, one layer in a
// frame, when the title comes and then a few times a second while a field of
// noise drifts under it. It costs nothing while there is no title.
import * as T from 'three';
import { uniform } from '../world.js';
import { random } from '../random.js';

export const EM = 48; // pixels of the matter plate for one em
const CELL = 16; // pixels for one cell of the noise field
export const SIDE = 0.75,
  ABOVE = 0.4; // ems of margin beyond the words plate
const PLATE_EM = 56; // of the words plate, see transport/cast/plate.js
const WIDEST = 1536;
const COLS = 2; // planes of four channels, side by side in a texture

const slope = (x) => (x < 0 ? 0.2 * x : x);

export function unpackMatter(bytes) {
  const data = bytes.slice().buffer,
    view = new DataView(data);
  if (bytes.length < 20 || view.getUint32(0) !== 0x50474d54) throw Error('Invalid PGMT matter');
  const [count, z, style, noise, out, cond, depth, cell] = Array.from({ length: 8 }, (_, i) =>
    view.getUint16(4 + 2 * i, true),
  );
  if (noise !== 4 || out !== 5 || cond !== 2 || cell !== CELL || depth < 2 || depth > 16)
    throw Error('Unknown PGMT layout');
  const list = (from) => Array.from({ length: depth }, (_, i) => view.getUint16(20 + 2 * (from + i), true));
  const widths = list(0),
    strides = list(depth);
  // Planes that each layer reads: what came before, then condition and noise
  // where the scale changes.
  const reads = widths.map((_, i) => {
    const before = i ? widths[i - 1] : 0;
    if (i && strides[i] === strides[i - 1]) return [before, 0];
    return [before, cond + (strides[i] >= 4 ? noise : 1)];
  });
  const shapes = [
    [style, z],
    [style, style],
    ...widths.map((w) => [2 * w, style]),
    ...widths.map((w, i) => [w, 9 * (reads[i][0] + reads[i][1])]),
    [out, 9 * widths[depth - 1]],
  ];
  const head = Math.ceil((20 + 4 * depth) / 4) * 4,
    floats = z + shapes.reduce((sum, [rows]) => sum + 2 * rows, 0),
    priors = head + 4 * floats,
    looks = priors + count * z,
    tiles = looks + 6 * count;
  if (bytes.length !== tiles + shapes.reduce((sum, [a, b]) => sum + a * b, 0))
    throw Error('Invalid PGMT length');
  const v = new Float32Array(data.slice(head, priors));
  if (!v.every(Number.isFinite)) throw Error('Invalid PGMT numbers');
  const whole = new Int8Array(data, priors, count * z);
  const prior = new Float32Array(count * z);
  for (let i = 0; i < prior.length; i++) prior[i] = whole[i] * v[i % z];
  const weights = new Int8Array(data, tiles);
  let at = z,
    from = 0;
  const layers = shapes.map(([rows, cols]) => {
    const w = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) w[r * cols + k] = weights[from++] * v[at + r];
    const bias = v.slice(at + rows, at + 2 * rows);
    at += 2 * rows;
    return { rows, cols, w, bias };
  });
  return {
    count,
    z,
    noise,
    out,
    cond,
    widths,
    strides,
    reads,
    prior,
    // For each particle, on a small test shape: the color of the line, then
    // the color round it. Particles whose line stands out most come first.
    looks: Float32Array.from(new Uint8Array(data, looks, 6 * count), (x) => x / 255),
    dense: layers.slice(0, 2),
    gains: layers.slice(2, 2 + depth),
    convs: layers.slice(2 + depth),
  };
}

// ---- The condition: the same numbers as condition() in matter.py ----

// Squared distance along a line to the nearest zero of f (Felzenszwalb).
function envelope(f, n, out, hull, edge) {
  let k = -1;
  for (let q = 0; q < n; q++) {
    if (f[q] >= 1e12) continue;
    let s = -Infinity;
    while (k >= 0) {
      const p = hull[k];
      s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p));
      if (s > edge[k]) break;
      k--;
    }
    hull[++k] = q;
    edge[k] = k ? s : -Infinity;
  }
  for (let q = 0, i = 0; q < n; q++) {
    if (k < 0) {
      out[q] = 1e12;
      continue;
    }
    while (i < k && edge[i + 1] < q) i++;
    out[q] = (q - hull[i]) ** 2 + f[hull[i]];
  }
}

function squared(mask, w, h, seed) {
  const d = new Float64Array(w * h),
    n = Math.max(w, h),
    f = new Float64Array(n),
    out = new Float64Array(n),
    hull = new Int32Array(n),
    edge = new Float64Array(n);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = !!mask[y * w + x] === seed ? 0 : 1e12;
    envelope(f, h, out, hull, edge);
    for (let y = 0; y < h; y++) d[y * w + x] = out[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = d[y * w + x];
    envelope(f, w, out, hull, edge);
    for (let x = 0; x < w; x++) d[y * w + x] = out[x];
  }
  return d;
}

// Two planes: signed distance to the edge of the shape, clipped at .5 em and at
// 4 pixels.
export function condition(mask, w, h) {
  const out = new Float32Array(2 * w * h);
  const toOutside = squared(mask, w, h, false),
    toInside = squared(mask, w, h, true);
  for (let i = 0; i < w * h; i++) {
    let d = mask[i] ? Math.sqrt(toOutside[i]) - 0.5 : 0.5 - Math.sqrt(toInside[i]);
    if (toOutside[i] >= 1e12) d = EM;
    if (toInside[i] >= 1e12) d = -EM;
    out[i] = Math.max(-1, Math.min(1, d / (EM / 2)));
    out[w * h + i] = Math.max(-1, Math.min(1, d / 4));
  }
  return out;
}

// The shape of a title at our scale, from the red channel of its words plate.
export function titleMask({ data, w: W, h: H, width, high }) {
  const w = CELL * Math.ceil(((width + 2 * SIDE) * EM) / CELL),
    h = CELL * Math.ceil(((high + 2 * ABOVE) * EM) / CELL);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const up = 0.32 + (h / 2 - y - 0.5) / EM;
    let v = (high / 2 + 0.32 - up) * PLATE_EM - 0.5;
    if (v < 0 || v > H - 1) continue;
    const v0 = Math.min(Math.floor(v), H - 2);
    v -= v0;
    for (let x = 0; x < w; x++) {
      let u = ((x + 0.5) / EM - SIDE + 0.35) * PLATE_EM - 0.5;
      if (u < 0 || u > W - 1) continue;
      const u0 = Math.min(Math.floor(u), W - 2);
      u -= u0;
      const a = 4 * (v0 * W + u0),
        b = a + 4 * W;
      const red = (data[a] * (1 - u) + data[a + 4] * u) * (1 - v) + (data[b] * (1 - u) + data[b + 4] * u) * v;
      mask[y * w + x] = red > 127.5 ? 1 : 0;
    }
  }
  return { mask, w, h };
}

// ---- The noise field ----

// Two still fields of normal numbers at the corners of the cells. Turning from
// one to the other keeps every number normal, so the stuff drifts and never fades.
export function normals(next, n) {
  return Float32Array.from(
    { length: n },
    () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  );
}
export function fields(seed, w, h) {
  const gw = w / CELL + 1,
    gh = h / CELL + 1,
    next = random(seed);
  return { gw, gh, a: normals(next, 4 * gw * gh), b: normals(next, 4 * gw * gh) };
}
export function drifted({ a, b }, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return a.map((v, i) => c * v + s * b[i]);
}

// The planes a layer reads besides the layer before: condition averaged down to
// its stride, then the noise field at its texels or, at the fine scales, the
// grain, kept as strong as it is at full size.
function extra(cond, field, grain, w, h, stride) {
  const lw = w / stride,
    lh = h / stride,
    planes = [];
  for (let c = 0; c < 2; c++) {
    const plane = new Float32Array(lw * lh);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        plane[((y / stride) | 0) * lw + ((x / stride) | 0)] += cond[c * w * h + y * w + x] / stride ** 2;
    planes.push(plane);
  }
  if (stride >= 4) {
    const gw = w / CELL + 1,
      gh = h / CELL + 1;
    for (let c = 0; c < 4; c++) {
      const plane = new Float32Array(lw * lh),
        from = c * gw * gh;
      for (let y = 0; y < lh; y++) {
        const v = ((y + 0.5) * stride) / CELL,
          j = Math.min(Math.floor(v), gh - 2),
          t = v - j;
        for (let x = 0; x < lw; x++) {
          const u = ((x + 0.5) * stride) / CELL,
            i = Math.min(Math.floor(u), gw - 2),
            s = u - i,
            k = from + j * gw + i;
          const mixed =
            (field[k] * (1 - s) + field[k + 1] * s) * (1 - t) +
            (field[k + gw] * (1 - s) + field[k + gw + 1] * s) * t;
          // As strong between the corners as at them, or the cells show.
          plane[y * lw + x] = mixed / Math.sqrt((s * s + (1 - s) ** 2) * (t * t + (1 - t) ** 2));
        }
      }
      planes.push(plane);
    }
  } else {
    const plane = new Float32Array(lw * lh);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        plane[((y / stride) | 0) * lw + ((x / stride) | 0)] += grain[y * w + x] / stride;
    planes.push(plane);
  }
  return planes;
}

// ---- The network, here to hold the card to the Python numbers in tests ----

function dense({ rows, cols, w, bias }, x, bend) {
  const out = new Float32Array(rows);
  for (let r = 0, p = 0; r < rows; r++) {
    let y = bias[r];
    for (let k = 0; k < cols; k++) y += w[p++] * x[k];
    out[r] = bend ? slope(y) : y;
  }
  return out;
}
function styled(net, z) {
  const style = dense(net.dense[1], dense(net.dense[0], z, true), true);
  return net.gains.map((g) => dense(g, style));
}
function convolve({ rows, w, bias }, planes, lw, lh) {
  return Array.from({ length: rows }, (_, o) => {
    const out = new Float32Array(lw * lh).fill(bias[o]);
    planes.forEach((plane, c) => {
      for (let k = 0; k < 9; k++) {
        const weight = w[(o * planes.length + c) * 9 + k],
          dx = (k % 3) - 1,
          dy = ((k / 3) | 0) - 1;
        for (let y = 0; y < lh; y++) {
          const from = Math.max(0, Math.min(lh - 1, y + dy)) * lw;
          for (let x = 0; x < lw; x++)
            out[y * lw + x] += weight * plane[from + Math.max(0, Math.min(lw - 1, x + dx))];
        }
      }
    });
    return out;
  });
}
// Twice the size, as torch's bilinear without aligned corners.
function twice(p, w, h) {
  const out = new Float32Array(4 * w * h);
  const at = (i, n) => {
    const v = Math.max(0, i / 2 - 0.25),
      low = Math.min(n - 1, Math.floor(v));
    return [low, Math.min(n - 1, low + 1), v - low];
  };
  for (let y = 0; y < 2 * h; y++) {
    const [y0, y1, t] = at(y, h);
    for (let x = 0; x < 2 * w; x++) {
      const [x0, x1, s] = at(x, w);
      out[y * 2 * w + x] =
        (p[y0 * w + x0] * (1 - s) + p[y0 * w + x1] * s) * (1 - t) +
        (p[y1 * w + x0] * (1 - s) + p[y1 * w + x1] * s) * t;
    }
  }
  return out;
}
export function forward(net, z, cond, field, grain, w, h) {
  const gains = styled(net, z);
  let planes = [],
    lw = 0,
    lh = 0;
  net.convs.forEach((conv, i) => {
    const stride = net.strides[i] ?? 1;
    if (i < net.widths.length && net.reads[i][1]) {
      planes = planes.map((p) => twice(p, lw, lh));
      lw = w / stride;
      lh = h / stride;
      planes = [...planes, ...extra(cond, field, grain, w, h, stride)];
    }
    planes = convolve(conv, planes, lw, lh);
    if (i === net.widths.length) {
      planes = planes.map((p) => p.map((y) => 1 / (1 + Math.exp(-y))));
      return;
    }
    const n = planes.length,
      gain = gains[i];
    const size = Float32Array.from({ length: lw * lh }, (_, at) =>
      Math.sqrt(planes.reduce((sum, p) => sum + p[at] ** 2, 0) / n + 1e-4),
    );
    planes = planes.map((p, c) => p.map((v, at) => slope((v / size[at]) * (1 + gain[n + c]) + gain[c])));
  });
  return planes;
}

// ---- On the card ----

const screen = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';
const planeGLSL = /* glsl */ `
ivec2 corner(int g,ivec2 size){return ivec2(g%${COLS},g/${COLS})*size;}`;
// A kernel is a row for every four outputs: their bias, then 4 x 4 blocks.
const convolution = /* glsl */ `
uniform highp sampler2D src,more,kernel;
uniform int before,besides,row;   // groups of the layer before and of the extra planes
uniform ivec2 size;               // of the planes that are written
uniform bool last;
${planeGLSL}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy),cell=px/size,at=px-cell*size;
  int g=cell.y*${COLS}+cell.x;
  vec4 y=texelFetch(kernel,ivec2(0,row+g),0);
  for(int i=0;i<20;i++){
    if(i>=before+besides)break;
    for(int k=0;k<9;k++){
      ivec2 q=clamp(at+ivec2(k%3-1,k/3-1),ivec2(0),size-1);
      vec4 x=i<before?texelFetch(src,corner(i,size)+q,0):texelFetch(more,corner(i-before,size)+q,0);
      int c=1+(i*9+k)*4;
      y+=vec4(dot(texelFetch(kernel,ivec2(c,row+g),0),x),dot(texelFetch(kernel,ivec2(c+1,row+g),0),x),
        dot(texelFetch(kernel,ivec2(c+2,row+g),0),x),dot(texelFetch(kernel,ivec2(c+3,row+g),0),x));
    }
  }
  gl_FragColor=last?1./(1.+exp(-y)):y;
}`;
// The planes of a layer at twice the size, for the next scale.
const enlarging = /* glsl */ `
uniform highp sampler2D src;
uniform ivec2 size;               // of the planes that are written
${planeGLSL}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy),cell=px/size,at=px-cell*size,half_=size/2;
  vec2 v=max(vec2(0.),vec2(at)*.5-.25),t=fract(v);
  ivec2 a=min(half_-1,ivec2(v)),b=min(half_-1,a+1);
  ivec2 o=cell*half_;
  gl_FragColor=mix(mix(texelFetch(src,o+a,0),texelFetch(src,o+ivec2(b.x,a.y),0),t.x),
    mix(texelFetch(src,o+ivec2(a.x,b.y),0),texelFetch(src,o+b,0),t.x),t.y);
}`;
const activation = /* glsl */ `
uniform highp sampler2D src;
uniform int groups;
uniform ivec2 size;
uniform vec4 shift[16],scale[16];
${planeGLSL}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy),cell=px/size,at=px-cell*size;
  int g=cell.y*${COLS}+cell.x;
  float sum=0.;
  for(int i=0;i<16;i++){
    if(i>=groups)break;
    vec4 v=texelFetch(src,corner(i,size)+at,0);sum+=dot(v,v);
  }
  vec4 y=texelFetch(src,px,0)/sqrt(sum/float(4*groups)+1e-4);
  y=y*(1.+scale[g])+shift[g];
  gl_FragColor=max(y,.2*y);
}`;
// Left half: color and how much of the line's pigment. Right half: relief and
// the distance to the edge of the line, which the condition already holds.
const publishing = /* glsl */ `
uniform highp sampler2D src,cond;
uniform ivec2 size;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy),at=ivec2(px.x%size.x,px.y);
  vec4 a=texelFetch(src,at,0),b=texelFetch(src,at+ivec2(size.x,0),0);
  gl_FragColor=px.x<size.x?vec4(a.rgb,b.r):vec4(a.a,texelFetch(cond,at,0).r*.5+.5,0.,1.);
}`;

const target = (w, h, type) =>
  new T.WebGLRenderTarget(w, h, {
    type,
    minFilter: type === T.UnsignedByteType ? T.LinearFilter : T.NearestFilter,
    magFilter: type === T.UnsignedByteType ? T.LinearFilter : T.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
const floats = (data, w, h) => {
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
  t.needsUpdate = true;
  return t;
};

// Every output of a layer four to a row, side by side with the others.
function packKernels(net) {
  const rows = net.convs.reduce((sum, c) => sum + Math.ceil(c.rows / 4), 0),
    reads = net.convs.map((c) => {
      const n = c.cols / 9;
      return Math.ceil(n / 4) + 1;
    }),
    across = 1 + 36 * Math.max(...reads);
  const data = new Float32Array(across * rows * 4);
  let row = 0;
  const layers = net.convs.map(({ rows: outputs, w, bias }, i) => {
    const [before, more] = i < net.widths.length ? net.reads[i] : [net.widths[i - 1], 0];
    const channels = before + more,
      first = row;
    // Channel c of the network sits in group at[c], lane lane[c].
    const where = (c) => (c < before ? c : 4 * Math.ceil(before / 4) + c - before);
    for (let g = 0; g < Math.ceil(outputs / 4); g++, row++)
      for (let r = 0; r < 4 && 4 * g + r < outputs; r++) {
        const line = row * across * 4;
        data[line + r] = bias[4 * g + r];
        for (let c = 0; c < channels; c++) {
          const slot = where(c);
          for (let k = 0; k < 9; k++)
            data[line + 4 * (1 + ((slot >> 2) * 9 + k) * 4 + r) + (slot & 3)] =
              w[((4 * g + r) * channels + c) * 9 + k];
        }
      }
    return { first, outputs, before: Math.ceil(before / 4), besides: Math.ceil(more / 4) };
  });
  return { texture: floats(data, across, rows), layers };
}

export class Matter {
  // taste(line, round): how well a particle's colors suit the scene.
  constructor(net, seed, taste) {
    this.net = net;
    this.taste = taste;
    this.seed = seed >>> 0;
    const { texture, layers } = packKernels(net);
    this.kernel = texture;
    this.layers = layers;
    const plain = (fragmentShader, uniforms) =>
      new T.ShaderMaterial({
        vertexShader: screen,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: T.NoBlending,
      });
    this.conv = plain(convolution, {
      src: uniform(null),
      more: uniform(null),
      kernel: uniform(this.kernel),
      before: uniform(0),
      besides: uniform(0),
      row: uniform(0),
      size: uniform(new T.Vector2()),
      last: uniform(false),
    });
    const vectors = () => uniform(Array.from({ length: 16 }, () => new T.Vector4()));
    this.act = plain(activation, {
      src: uniform(null),
      groups: uniform(1),
      size: uniform(new T.Vector2()),
      shift: vectors(),
      scale: vectors(),
    });
    this.up = plain(enlarging, { src: uniform(null), size: uniform(new T.Vector2()) });
    this.put = plain(publishing, {
      src: uniform(null),
      cond: uniform(null),
      size: uniform(new T.Vector2()),
    });
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.conv);
    this.mesh.frustumCulled = false;
    this.camera = new T.Camera();
    this.blank = new T.DataTexture(new Uint8Array(4), 1, 1);
    this.blank.needsUpdate = true;
    // What a surface shader reads, see matterGLSL.
    this.uniforms = {
      matterNew: uniform(this.blank),
      matterOld: uniform(this.blank),
      matterBox: uniform(new T.Vector4(1, 1, 0, 0)), // width, height in ems; blend; painted
    };
    this.plate = null;
    this.work = null;
    this.made = [];
    this.planes = [];
    this.extras = [];
    this.wait = 0;
  }
  // One of the particles whose line stands out: any of the few best liked of a
  // handful, so that no two titles need look alike.
  choose(next) {
    const { count, looks } = this.net;
    const liked = Array.from({ length: 32 }, () => {
      const row = Math.floor(next() * (count >> 2));
      const s = this.taste?.(looks.subarray(6 * row, 6 * row + 3), looks.subarray(6 * row + 3, 6 * row + 6));
      return { row, s: s ?? 0 };
    }).sort((a, b) => b.s - a.s);
    return liked[Math.floor(next() * 6)].row;
  }
  // A new title: page is the words plate as acceptWords gets it.
  title(page, key = 0) {
    this.clear();
    const full = titleMask(page),
      { h } = full,
      w = Math.min(full.w, WIDEST),
      mask = w < full.w ? crop(full.mask, full.w, w, h) : full.mask;
    const next = random((this.seed + 997 * key) >>> 0),
      { z, prior, noise } = this.net;
    const row = this.choose(next);
    this.plate = {
      w,
      h,
      cond: condition(mask, w, h),
      grain: normals(next, w * h),
      field: fields((this.seed ^ (key * 7919)) >>> 0, w, h),
      z: prior.slice(row * z, row * z + z),
      noise,
      angle: 0,
    };
    this.gains = styled(this.net, this.plate.z);
    this.uniforms.matterBox.value.set(w / EM, h / EM, 0, 0);
    // Room for the widest layer of each scale.
    const { widths, strides } = this.net;
    let wide = 1,
      high = 1;
    widths.forEach((n, i) => {
      // A layer is also held enlarged, at the scale of the one after it.
      const rows = Math.ceil(Math.ceil(n / 4) / COLS),
        stride = Math.min(strides[i], strides[i + 1] ?? 1);
      wide = Math.max(wide, (COLS * w) / stride);
      high = Math.max(high, (rows * h) / stride);
    });
    this.planes = Array.from({ length: 3 }, () => target(wide, high, T.HalfFloatType));
    this.made = [target(2 * w, h, T.UnsignedByteType), target(2 * w, h, T.UnsignedByteType)];
    this.shown = 0;
  }
  clear() {
    for (const t of [...this.planes, ...this.made, ...this.extras]) t?.dispose();
    this.planes = [];
    this.made = [];
    this.extras = [];
    this.work = null;
    this.plate = null;
    this.uniforms.matterNew.value = this.uniforms.matterOld.value = this.blank;
    this.uniforms.matterBox.value.z = this.uniforms.matterBox.value.w = 0;
  }
  *paint(draw) {
    const { net, conv, act, put, plate, planes, gains } = this,
      { w, h } = plate,
      field = drifted(plate.field, plate.angle);
    let from = null,
      lw = 0,
      lh = 0;
    for (let n = 0; n < this.layers.length; n++) {
      const { first, outputs, before, besides } = this.layers[n],
        last = n === net.widths.length,
        stride = last ? 1 : net.strides[n],
        c = conv.uniforms;
      const grow = before > 0 && lw !== w / stride;
      lw = w / stride;
      lh = h / stride;
      if (besides) {
        const list = extra(plate.cond, field, plate.grain, w, h, stride),
          rows = Math.ceil(besides / COLS);
        const data = new Float32Array(4 * COLS * lw * rows * lh);
        list.forEach((plane, k) => {
          const g = k >> 2,
            x0 = (g % COLS) * lw,
            y0 = Math.floor(g / COLS) * lh;
          for (let y = 0; y < lh; y++)
            for (let x = 0; x < lw; x++)
              data[4 * ((y0 + y) * COLS * lw + x0 + x) + (k & 3)] = plane[y * lw + x];
        });
        this.extras[n]?.dispose();
        this.extras[n] = floats(data, COLS * lw, rows * lh);
        c.more.value = this.extras[n];
      }
      const groups = Math.ceil(outputs / 4),
        wide = Math.min(groups, COLS) * lw,
        high = Math.ceil(groups / COLS) * lh;
      if (grow) {
        const groups = before;
        this.up.uniforms.src.value = from;
        this.up.uniforms.size.value.set(lw, lh);
        draw(this.up, planes[2], Math.min(groups, COLS) * lw, Math.ceil(groups / COLS) * lh);
        from = planes[2].texture;
      }
      c.src.value = from;
      c.before.value = before;
      c.besides.value = besides;
      c.row.value = first;
      c.size.value.set(lw, lh);
      c.last.value = last;
      draw(conv, planes[0], wide, high);
      if (last) break;
      const a = act.uniforms;
      a.src.value = planes[0].texture;
      a.groups.value = groups;
      a.size.value.set(lw, lh);
      for (let g = 0; g < groups; g++) {
        a.shift.value[g].fromArray(gains[n], 4 * g);
        a.scale.value[g].fromArray(gains[n], outputs + 4 * g);
      }
      draw(act, planes[1], wide, high);
      from = planes[1].texture;
      yield;
    }
    put.uniforms.src.value = planes[0].texture;
    // The planes read first at full size hold the condition.
    put.uniforms.cond.value = this.extras[net.strides.indexOf(1)];
    put.uniforms.size.value.set(w, h);
    draw(put, this.made[1 - this.shown], 2 * w, h);
  }
  // One layer of work, at most. Call before the picture is drawn.
  render(renderer, dt, drift = 1) {
    const box = this.uniforms.matterBox.value;
    if (!this.plate) return;
    this.plate.angle += 0.22 * dt * drift;
    this.wait -= dt;
    if (box.z < 1 && box.w) box.z = Math.min(1, box.z + dt / 0.45);
    // A new painting starts when the last one has faded in, at most three a second.
    if (!this.work && (!box.w || (this.wait <= 0 && box.z >= 1 && drift > 0))) {
      this.work = this.paint((material, to, wide, high) => {
        this.mesh.material = material;
        to.viewport.set(0, 0, wide, high);
        to.scissor.set(0, 0, wide, high);
        renderer.setRenderTarget(to);
        renderer.render(this.mesh, this.camera);
      });
      this.wait = 0.34;
    }
    if (!this.work) return;
    const saved = renderer.getRenderTarget(),
      { autoClear } = renderer;
    renderer.autoClear = false;
    const { done } = this.work.next();
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(saved);
    if (!done) return;
    this.work = null;
    this.shown = 1 - this.shown;
    this.uniforms.matterNew.value = this.made[this.shown].texture;
    this.uniforms.matterOld.value = this.made[box.w ? 1 - this.shown : this.shown].texture;
    box.z = box.w ? 0 : 1;
    box.w = 1;
  }
  dispose() {
    this.clear();
    for (const x of [this.kernel, this.blank, this.conv, this.act, this.up, this.put, this.mesh.geometry])
      x.dispose();
  }
}
const crop = (mask, from, to, h) => {
  const out = new Uint8Array(to * h);
  for (let y = 0; y < h; y++) out.set(mask.subarray(y * from, y * from + to), y * to);
  return out;
};

// p in ems as words(p) takes them. cover: how much of the line's pigment is
// there, which reaches beyond the letters. d: to the edge of the line, + inside,
// out to half an em (words(p).d stops at a quarter). Nothing until a painting
// is there.
export const matterGLSL = /* glsl */ `
uniform sampler2D matterNew,matterOld;
uniform vec4 matterBox;
struct Matter{vec3 tone;float height,cover,d;};
Matter matter(vec2 p){
  vec2 uv=vec2((p.x+${SIDE.toFixed(2)})/matterBox.x,.5-(p.y-.32)/matterBox.y);
  if(matterBox.w<.5||uv.x<=0.||uv.x>=1.||uv.y<=0.||uv.y>=1.)return Matter(vec3(0.),.5,0.,-.5);
  uv.x=min(uv.x*.5,.4995);
  vec4 a=mix(texture2D(matterOld,uv),texture2D(matterNew,uv),matterBox.z);
  vec4 b=mix(texture2D(matterOld,uv+vec2(.5,0.)),texture2D(matterNew,uv+vec2(.5,0.)),matterBox.z);
  return Matter(a.rgb,b.r,a.a,b.g-.5);
}
`;

// The painter of a scene that has called inscribe(). It paints when the player
// performs a title here, keeps painting while it stays, and frees it afterwards.
// Call it after the scene has set its own prepass and dispose.
// drift: how fast the stuff stirs while it is held; 0 for stone.
export function painter(w, bytes, taste, drift = 1) {
  const matter = new Matter(unpackMatter(bytes), Math.floor((w.design[0] + 2) * 1e8), taste);
  const u = w.uniforms;
  Object.assign(u, matter.uniforms);
  let serial = -1,
    idle = 0,
    last = 0;
  const { dispose, prepass } = w;
  w.dispose = function () {
    dispose?.call(this);
    matter.dispose();
  };
  w.prepass = (renderer, ...size) => {
    prepass?.(renderer, ...size);
    const dt = Math.max(0, Math.min(0.1, w.time - last));
    last = w.time;
    const words = w.inscription;
    if (u.wordsTake.value.z > 0 || words.due) {
      if (serial !== words.serial) {
        serial = words.serial;
        const { image } = u.wordsMap.value,
          box = u.wordsBox.value;
        matter.title(
          { data: image.data, w: image.width, h: image.height, width: box.x, high: box.y },
          serial,
        );
      }
      idle = 0;
      matter.render(renderer, dt, w.foresight?.calm ? 0 : drift);
    } else if (matter.plate && (idle += dt) > 4) {
      matter.clear();
      serial = -1;
    }
  };
  return matter;
}
