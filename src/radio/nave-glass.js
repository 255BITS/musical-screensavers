import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { TILES } from './nave-glsl.js';

// A ParticleGAN that learned from photographs of medieval windows paints the
// glass, here on the graphics card. Each particle is half a cell of a window,
// 64 x 128 texels: the light of the glass and the distance to the lead. Every
// pane keeps traveling from one particle to a relative of it, so the window is
// never the same and never finished.
const wide = 64,
  high = 128,
  outputs = 4;
const slope = (x) => (x < 0 ? 0.2 * x : x);

export function unpackGlass(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x50474e47) throw Error('Invalid PGNG glass');
  const [count, z, style, seed, kins, depth] = [4, 6, 8, 10, 12, 14].map((at) => view.getUint16(at, true));
  const list = (from) => Array.from({ length: depth }, (_, i) => view.getUint16(16 + 2 * (from + i), true));
  const widths = list(0),
    twice = list(depth);
  const shapes = [
    [style, z],
    [style, style],
    [seed * 32, style],
    ...widths.map((w) => [2 * w, style]),
    ...widths.map((w, i) => [w, 9 * (i ? widths[i - 1] : seed)]),
    [outputs, 9 * widths[depth - 1]],
  ];
  const head = 16 + 4 * depth,
    floats = count * z + shapes.reduce((sum, [rows]) => sum + 2 * rows, 0);
  const lights = head + 4 * floats,
    family = lights + Math.ceil((3 * count) / 4) * 4,
    tiles = family + 2 * count * kins;
  if (bytes.length !== tiles + shapes.reduce((sum, [a, b]) => sum + a * b, 0))
    throw Error('Invalid PGNG length');
  const v = new Float32Array(bytes.slice(head, lights).buffer);
  const raw = new Int8Array(bytes.buffer, bytes.byteOffset + tiles);
  let at = count * z,
    from = 0;
  const layers = shapes.map(([rows, cols]) => {
    const w = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) w[r * cols + k] = raw[from++] * v[at + r];
    const bias = v.slice(at + rows, at + 2 * rows);
    at += 2 * rows;
    return { rows, cols, w, bias };
  });
  return {
    count,
    z,
    kins,
    widths: [seed, ...widths, outputs],
    twice: [...twice, 0],
    prior: v.subarray(0, count * z),
    light: Float32Array.from(bytes.subarray(lights, lights + 3 * count), (x) => (x / 255) ** 2),
    kin: new Uint16Array(bytes.slice(family, tiles).buffer),
    dense: layers.slice(0, 3 + depth),
    convs: layers.slice(3 + depth),
  };
}
function dense({ rows, cols, w, bias }, x, bend) {
  const out = new Float32Array(rows);
  for (let r = 0, p = 0; r < rows; r++) {
    let y = bias[r];
    for (let k = 0; k < cols; k++) y += w[p++] * x[k];
    out[r] = bend ? slope(y) : y;
  }
  return out;
}

const screen = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';
// Four planes to a texel, side by side. A kernel is a row of 4 x 4 blocks.
const convolution = /* glsl */ `
uniform highp sampler2D src,kernel;
uniform int groups,row;
uniform ivec2 size;      // of the planes that are read
uniform bool twice,last;
uniform vec2 corner;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy-corner),out_=twice?size*2:size;
  int g=px.x/out_.x;
  ivec2 at=ivec2(px.x-g*out_.x,px.y);
  vec4 y=texelFetch(kernel,ivec2(0,row+g),0);
  for(int i=0;i<groups;i++){
    for(int k=0;k<9;k++){
      ivec2 q=at+ivec2(k%3-1,k/3-1);
      if(q.x<0||q.y<0||q.x>=out_.x||q.y>=out_.y)continue;
      if(twice)q=q>>1;
      vec4 x=texelFetch(src,ivec2(i*size.x+q.x,q.y),0);
      int c=1+(i*9+k)*4;
      y+=vec4(dot(texelFetch(kernel,ivec2(c,row+g),0),x),dot(texelFetch(kernel,ivec2(c+1,row+g),0),x),
        dot(texelFetch(kernel,ivec2(c+2,row+g),0),x),dot(texelFetch(kernel,ivec2(c+3,row+g),0),x));
    }
  }
  gl_FragColor=last?1./(1.+exp(-y)):y;
}`;
const activation = /* glsl */ `
uniform highp sampler2D src;
uniform int groups;
uniform ivec2 size;
uniform vec4 shift[44],scale[44];
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  int g=px.x/size.x;
  ivec2 at=ivec2(px.x-g*size.x,px.y);
  float sum=0.;
  for(int i=0;i<groups;i++){vec4 v=texelFetch(src,ivec2(at.x+i*size.x,at.y),0);sum+=dot(v,v);}
  vec4 y=texelFetch(src,px,0)/sqrt(sum/float(4*groups)+1e-4);
  y=y*(1.+scale[g])+shift[g];
  gl_FragColor=max(y,.2*y);
}`;
const settle = /* glsl */ `
uniform sampler2D src;
void main(){gl_FragColor=texelFetch(src,ivec2(gl_FragCoord.xy),0);}`;

export class Glass {
  constructor(net, rng, taste) {
    Object.assign(this, { net, rng, taste });
    const { widths, convs } = net;
    const rows = convs.reduce((sum, c) => sum + c.rows / 4, 0),
      across = 1 + (36 * Math.max(...widths.slice(0, -1))) / 4;
    const kernels = new Float32Array(across * rows * 4);
    let row = 0;
    this.layers = convs.map(({ rows: o, w, bias }, n) => {
      const inputs = widths[n],
        first = row;
      for (let g = 0; g < o / 4; g++, row++) {
        const line = row * across * 4;
        for (let r = 0; r < 4; r++) {
          kernels[line + r] = bias[4 * g + r];
          for (let c = 0; c < inputs; c++)
            for (let k = 0; k < 9; k++)
              kernels[line + 4 * (1 + ((c >> 2) * 9 + k) * 4 + r) + (c & 3)] =
                w[(4 * g + r) * 9 * inputs + 9 * c + k];
        }
      }
      return { first, inputs, outputs: o };
    });
    const texture = (data, w, h) => {
      const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
      t.needsUpdate = true;
      return t;
    };
    this.kernel = texture(kernels, across, rows);
    this.seedData = new Float32Array((widths[0] / 4) * 4 * 8 * 4);
    this.seed = texture(this.seedData, widths[0], 8);
    const target = (w, h, more) =>
      new T.WebGLRenderTarget(w, h, {
        type: T.HalfFloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
        ...more,
      });
    // Room for the widest layer, its planes side by side.
    let side = 4;
    const room = Math.max(...net.twice.slice(0, -1).map((t, i) => ((side *= t ? 2 : 1) * widths[i + 1]) / 4));
    this.planes = [target(room, high), target(room, high)];
    this.fresh = target(TILES * wide, high);
    this.atlas = target(TILES * wide, high, {
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: true,
    });
    const plain = (fragmentShader, uniforms, more) =>
      new T.ShaderMaterial({
        vertexShader: screen,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        ...more,
      });
    const vectors = () => uniform(Array.from({ length: 44 }, () => new T.Vector4()));
    this.conv = plain(convolution, {
      src: uniform(this.seed),
      kernel: uniform(this.kernel),
      groups: uniform(1),
      row: uniform(0),
      size: uniform(new T.Vector2()),
      twice: uniform(false),
      last: uniform(false),
      corner: uniform(new T.Vector2()),
    });
    this.act = plain(activation, {
      src: uniform(null),
      groups: uniform(1),
      size: uniform(new T.Vector2()),
      shift: vectors(),
      scale: vectors(),
    });
    this.blend = plain(
      settle,
      { src: uniform(this.fresh.texture) },
      {
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.ConstantAlphaFactor,
        blendDst: T.OneMinusConstantAlphaFactor,
        blendSrcAlpha: T.ConstantAlphaFactor,
        blendDstAlpha: T.OneMinusConstantAlphaFactor,
        blendAlpha: 1,
      },
    );
    this.act.uniforms.src.value = this.planes[0].texture;
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.conv);
    this.mesh.frustumCulled = false;
    this.camera = new T.Camera();
    this.tiles = Array.from({ length: TILES }, (_, i) => {
      const from = this.choose(i);
      return { from, to: this.relative(from, i), k: rng(), light: new Float32Array(3) };
    });
    this.turn = 0;
    this.work = null;
    this.filled = false;
    this.step(0);
  }
  // The best of a few for the palette of this visit.
  choose(tile) {
    const { net, rng } = this;
    let best = 0,
      score = -Infinity;
    for (let i = 0; i < 40; i++) {
      const p = Math.floor(rng() * net.count),
        s = this.taste(net.light.subarray(3 * p, 3 * p + 3), tile);
      if (s > score) [best, score] = [p, s];
    }
    return best;
  }
  relative(p, tile) {
    const { net, rng } = this;
    let best = p,
      score = -Infinity;
    for (let i = 0; i < 4; i++) {
      const q = net.kin[p * net.kins + Math.floor(rng() * net.kins)],
        s = this.taste(net.light.subarray(3 * q, 3 * q + 3), tile) + 0.25 * rng();
      if (s > score) [best, score] = [q, s];
    }
    return best;
  }
  step(dt, pace = 1) {
    const { light } = this.net;
    this.tiles.forEach((t, i) => {
      t.k += dt * 0.19 * pace;
      if (t.k >= 1) {
        t.k -= 1;
        t.from = t.to;
        // Now and then into quite another window.
        t.to = this.rng() < 0.2 ? this.choose(i) : this.relative(t.from, i);
      }
      const e = smooth(0, 1, t.k);
      for (let c = 0; c < 3; c++) t.light[c] = mix(light[3 * t.from + c], light[3 * t.to + c], e);
    });
  }
  *paint(index, draw) {
    const { net, conv, act, planes } = this,
      { z, prior, widths, twice } = net,
      tile = this.tiles[index],
      e = smooth(0, 1, tile.k);
    const code = Float32Array.from({ length: z }, (_, k) =>
      mix(prior[tile.from * z + k], prior[tile.to * z + k], e),
    );
    const style = dense(net.dense[1], dense(net.dense[0], code, true), true);
    const start = dense(net.dense[2], style);
    for (let c = 0; c < widths[0]; c++)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 4; x++)
          this.seedData[4 * (y * widths[0] + (c >> 2) * 4 + x) + (c & 3)] = start[(c * 8 + y) * 4 + x];
    this.seed.needsUpdate = true;
    let w = 4,
      h = 8,
      from = this.seed;
    for (let n = 0; n < this.layers.length; n++) {
      const { first, inputs, outputs: o } = this.layers[n],
        last = n === this.layers.length - 1,
        c = conv.uniforms;
      c.src.value = from;
      c.groups.value = inputs / 4;
      c.row.value = first;
      c.size.value.set(w, h);
      c.twice.value = !!twice[n];
      c.last.value = last;
      c.corner.value.set(last ? index * wide : 0, 0);
      if (twice[n]) {
        w *= 2;
        h *= 2;
      }
      draw(conv, last ? this.fresh : planes[0], last ? index * wide : 0, last ? wide : (w * o) / 4, h);
      if (last) break;
      const gain = dense(net.dense[3 + n], style),
        a = act.uniforms;
      a.groups.value = o / 4;
      a.size.value.set(w, h);
      for (let g = 0; g < o / 4; g++) {
        a.shift.value[g].fromArray(gain, 4 * g);
        a.scale.value[g].fromArray(gain, o + 4 * g);
      }
      draw(act, planes[1], 0, (w * o) / 4, h);
      from = planes[1].texture;
      if (n > 1) yield;
    }
  }
  render(renderer, dt) {
    const saved = renderer.getRenderTarget(),
      { autoClear } = renderer;
    renderer.autoClear = false;
    const draw = (material, target, x, w, h) => {
      this.mesh.material = material;
      target.viewport.set(x, 0, w, h);
      target.scissor.set(x, 0, w, h);
      renderer.setRenderTarget(target);
      renderer.render(this.mesh, this.camera);
    };
    if (!this.filled) for (let i = 0; i < TILES; i++) for (const _ of this.paint(i, draw));
    else {
      this.work ??= this.paint(this.turn, draw);
      if (this.work.next().done) {
        this.work = null;
        this.turn = (this.turn + 1) % TILES;
      }
    }
    // A pane takes a moment to follow what is painted, so it flows.
    this.blend.blendAlpha = this.filled ? clamp(1 - Math.exp(-2.5 * dt), 0, 1) : 1;
    draw(this.blend, this.atlas, 0, TILES * wide, high);
    this.filled = true;
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(saved);
  }
  dispose() {
    for (const x of [
      this.kernel,
      this.seed,
      ...this.planes,
      this.fresh,
      this.atlas,
      this.conv,
      this.act,
      this.blend,
      this.mesh.geometry,
    ])
      x.dispose();
  }
}
