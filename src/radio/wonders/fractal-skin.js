import * as T from 'three';
import { gradual } from '../../gradual.js';
import { noCull, shader, uniform } from '../../world.js';
import { mix, random, smooth } from '../../random.js';
import { screenVertex } from '../../shaders.js';

// A convolutional ParticleGAN that learned from photographs of beetles, wasps, moths and
// shells (training/dark/skin.py) paints here on the graphics card. Every particle remembers
// one of those skins; on the way from one to the next lie skins that no animal has.
// A few layers run in each frame, so a new picture is ready twice a second, and the scene
// sees one melt into the next.
const wide = 1024,
  size = 256;

class Painter {
  *read(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      short = (at) => view.getUint16(at, true);
    const [n, z, style, count, seed, laid] = [4, 6, 8, 10, 12, 14].map(short);
    if (view.getUint32(0) !== 0x534b4e32 || !count || count > 32 || laid % 4)
      throw Error('Invalid SKN2 painter');
    let at = 16;
    this.layers = Array.from({ length: count }, (_, i) => {
      const [a, b, up] = [0, 2, 4].map((k) => short(at + 6 * i + k));
      return { a, b, up };
    });
    at += 6 * count;
    at += (4 - (at % 4)) % 4;
    const dense = [
      ['a', style, z],
      ['b', style, style],
      ...this.layers.map(({ a }, i) => ['s' + i, a, style]),
      ['lay', 64 * laid, style],
      ['out', 3, this.layers.at(-1).b],
    ];
    const floats =
      n * (z + 3) +
      64 * seed +
      this.layers.reduce((sum, l) => sum + l.b, 0) +
      dense.reduce((sum, [, r]) => sum + 2 * r, 0) +
      this.layers.reduce((s, l) => s + 2 * l.b, 0);
    const whole =
      size * size +
      dense.reduce((sum, [, r, c]) => sum + r * c, 0) +
      this.layers.reduce((s, l) => s + 9 * l.a * l.b, 0);
    if (bytes.length !== at + 4 * floats + whole) throw Error('Invalid SKN2 length');
    const v = new Float32Array(bytes.slice(at, at + 4 * floats).buffer);
    if (!v.every(Number.isFinite)) throw Error('Invalid SKN2 weights');
    const raw = new Int8Array(bytes.buffer, bytes.byteOffset + at + 4 * floats, whole);
    let p = n * (z + 3) + 64 * seed,
      q = size * size;
    // One fixed picture of noise, and how much of it each channel takes.
    this.grain = Float32Array.from(raw.subarray(0, q), (x) => x / 40);
    for (const l of this.layers) {
      l.grit = v.subarray(p, p + l.b);
      p += l.b;
    }
    const table = (rows, cols) => {
      const w = new Float32Array(rows * cols);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) w[r * cols + c] = raw[q++] * v[p + r];
      const bias = v.subarray(p + rows, p + 2 * rows);
      p += 2 * rows;
      return { rows, cols, w, bias };
    };
    Object.assign(this, { count: n, latent: z, seeds: seed, laid, prior: v.subarray(0, n * z) });
    // Which hue each particle has, as shares of red, green and blue.
    this.hues = Array.from({ length: n }, (_, i) => {
      const c = v.subarray(n * z + 3 * i, n * z + 3 * i + 3),
        low = 0.8 * Math.min(...c),
        sum = c[0] + c[1] + c[2] - 3 * low + 1e-6;
      return Array.from(c, (x) => (x - low) / sum);
    });
    this.seed = v.subarray(n * (z + 3), n * (z + 3) + 64 * seed);
    this.dense = Object.fromEntries(dense.map(([name, r, c]) => [name, table(r, c)]));
    let base = 0,
      res = 8;
    const cells = this.layers.reduce((s, l) => s + (9 * l.a * l.b) / 4, 0);
    this.weights = new Float32Array(4 * wide * Math.ceil(cells / wide));
    for (const l of this.layers) {
      yield;
      const { w, bias } = table(l.b, 9 * l.a);
      if (l.up) res *= 2;
      Object.assign(l, { bias, base, res });
      // The power that each input brings to each output.
      l.power = new Float32Array(l.a * l.b);
      for (let o = 0; o < l.b; o++)
        for (let i = 0; i < l.a; i++) {
          let sum = 0;
          for (let t = 0; t < 9; t++) {
            const x = w[(o * l.a + i) * 9 + t];
            sum += x * x;
            const cell = base + (((o >> 2) * (l.a >> 2) + (i >> 2)) * 9 + t) * 4 + (i & 3);
            this.weights[4 * cell + (o & 3)] = x;
          }
          l.power[o * l.a + i] = sum;
        }
      base += (9 * l.a * l.b) / 4;
    }
  }
  // For one place in the latent space: how the first picture is laid out, and the scales of
  // the inputs and outputs of every layer.
  style(z) {
    const { dense } = this;
    const s = bent(times(dense.b, bent(times(dense.a, z))));
    const plan = this.seed.slice();
    times(dense.lay, s).forEach((v, i) => (plan[i] += v));
    const scales = this.layers.map((l, k) => {
      const scale = times(dense['s' + k], s),
        gain = new Float32Array(l.b);
      for (let o = 0; o < l.b; o++) {
        let sum = 1e-6;
        for (let i = 0; i < l.a; i++) sum += l.power[o * l.a + i] * scale[i] * scale[i];
        gain[o] = 1 / Math.sqrt(sum);
      }
      return { scale, gain };
    });
    return { plan, scales };
  }
}
export const readPainter = gradual(function* (bytes) {
  const painter = new Painter();
  yield* painter.read(bytes);
  return painter;
});
function times({ rows, cols, w, bias }, x) {
  const out = new Float32Array(rows);
  for (let r = 0, k = 0; r < rows; r++) {
    let y = bias[r];
    for (let c = 0; c < cols; c++) y += w[k++] * x[c];
    out[r] = y;
  }
  return out;
}
const bent = (v) => v.map((x) => (x < 0 ? 0.2 * x : x));

const grid = (channels) => {
  const n = channels / 4,
    x = Math.ceil(Math.sqrt(n));
  return [x, Math.ceil(n / x)];
};
const four = (n) => Array.from({ length: n / 4 }, () => new T.Vector4());
const fill = (list, values) => list.forEach((v, i) => v.fromArray(values, 4 * i));

// One layer. Four channels share a pixel, and the groups of four lie side by side.
function pass(l, before, weights, grain) {
  const [px] = before,
    [gx] = grid(l.b),
    from = l.up ? l.res / 2 : l.res;
  return shader(
    {
      weights,
      layer: uniform(null),
      scale: uniform(four(l.a)),
      gain: uniform(four(l.b)),
      bias: uniform(four(l.b)),
      grit: uniform(four(l.b)),
      grain,
    },
    screenVertex,
    /* glsl */ `
    precision highp float;
    precision highp int;
    uniform highp sampler2D weights,layer,grain;
    uniform vec4 scale[${l.a / 4}],gain[${l.b / 4}],bias[${l.b / 4}],grit[${l.b / 4}];
    vec4 w(int i){return texelFetch(weights,ivec2(i&${wide - 1},i>>10),0);}
    void main(){
      ivec2 at=ivec2(gl_FragCoord.xy),cell=at/${l.res},p=at-cell*${l.res};
      int g=min(cell.x+cell.y*${gx},${l.b / 4 - 1});
      int n=${l.base}+g*${9 * l.a};
      vec4 y=vec4(0.);
      for(int i=0;i<${l.a / 4};i++){
        ivec2 origin=ivec2(i%${px},i/${px})*${from};
        vec4 k=scale[i];
        for(int t=0;t<9;t++){
          ivec2 q=clamp(p+ivec2(t%3-1,t/3-1),0,${l.res - 1})${l.up ? '>>1' : ''};
          vec4 x=texelFetch(layer,origin+q,0)*k;
          y+=w(n)*x.x+w(n+1)*x.y+w(n+2)*x.z+w(n+3)*x.w;
          n+=4;
        }
      }
      y=y*gain[g]+bias[g]+grit[g]*texelFetch(grain,p,0).r;
      gl_FragColor=1.4*max(y,.2*y);
    }`,
    { depthTest: false, depthWrite: false },
  );
}

export class Skins {
  // `count` skins at once. Each wanders on its own, `every` seconds from picture to picture.
  constructor(painter, seed, count = 2, every = 0.5) {
    Object.assign(this, { painter, count, every });
    const { layers } = painter;
    const weights = new T.DataTexture(
      painter.weights,
      wide,
      painter.weights.length / 4 / wide,
      T.RGBAFormat,
      T.FloatType,
    );
    weights.needsUpdate = true;
    // The first layer reads a small picture, laid out anew for each skin.
    const [sx, sy] = grid(painter.seeds);
    const start = (this.start = new T.DataTexture(
      new Float32Array(4 * 64 * sx * sy),
      8 * sx,
      8 * sy,
      T.RGBAFormat,
      T.FloatType,
    ));
    this.lay(painter.seed);
    const grain = new T.DataTexture(painter.grain, size, size, T.RedFormat, T.FloatType);
    grain.needsUpdate = true;
    this.kept = [weights, start, grain];
    const shared = uniform(weights),
      grit = uniform(grain);
    let before = [sx, sy];
    this.passes = layers.map((l) => {
      const material = pass(l, before, shared, grit);
      before = grid(l.b);
      const target = new T.WebGLRenderTarget(before[0] * l.res, before[1] * l.res, {
        type: T.HalfFloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
      });
      fill(material.uniforms.bias.value, l.bias);
      fill(material.uniforms.grit.value, l.grit);
      return { material, target };
    });
    this.passes.forEach(({ material }, i) => {
      material.uniforms.layer.value = i ? this.passes[i - 1].target.texture : start;
    });
    const { w, bias, cols } = painter.dense.out;
    const [ox] = grid(cols);
    this.last = shader(
      {
        layer: uniform(this.passes.at(-1).target.texture),
        dyes: uniform(
          Array.from({ length: cols / 4 }, (_, g) =>
            new T.Matrix4().set(
              ...[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => w[r * cols + 4 * g + c])),
              0,
              0,
              0,
              0,
            ),
          ),
        ),
        base: uniform(new T.Vector4(...bias, 0)),
      },
      screenVertex,
      /* glsl */ `
      precision highp float;
      uniform highp sampler2D layer;
      uniform mat4 dyes[${cols / 4}];
      uniform vec4 base;
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        vec4 y=base;
        for(int i=0;i<${cols / 4};i++)y+=dyes[i]*texelFetch(layer,p+ivec2(i%${ox},i/${ox})*${size},0);
        // Square roots of light, as in training: they spend the eight bits on the darks.
        vec3 c=clamp(.5+.5*y.xyz,0.,1.);
        gl_FragColor=vec4(c,dot(c,vec3(.3,.55,.15)));
      }`,
      { depthTest: false, depthWrite: false },
    );
    const canvas = () =>
      new T.WebGLRenderTarget(size, size, {
        type: T.UnsignedByteType,
        wrapS: T.MirroredRepeatWrapping,
        wrapT: T.MirroredRepeatWrapping,
        minFilter: T.LinearMipmapLinearFilter,
        magFilter: T.LinearFilter,
        generateMipmaps: true,
        anisotropy: 8,
        depthBuffer: false,
      });
    this.walks = [];
    for (let i = 0; i < count; i++)
      this.walks.push(new Walk(painter, random(seed ^ (0x5bd1 * (i + 1))), this.walks));
    this.pictures = this.walks.map(() => [canvas(), canvas(), canvas()]);
    this.uniforms = {
      skins: uniform(this.pictures.flatMap(([a, b]) => [a.texture, b.texture])),
      melt: uniform(new Float32Array(count)),
    };
    // Both pictures of a skin, already melted into each other: the walls then need one look
    // where they would need two, for every scale, side and skin.
    this.mixed = this.walks.map(canvas);
    this.uniforms.coats = uniform(this.mixed.map((m) => m.texture));
    this.blend = shader(
      { from_: uniform(null), to_: uniform(null), much: uniform(0) },
      screenVertex,
      /* glsl */ `
      precision highp float;
      uniform sampler2D from_,to_;
      uniform float much;
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        gl_FragColor=mix(texelFetch(from_,p,0),texelFetch(to_,p,0),much);
      }`,
      { depthTest: false, depthWrite: false },
    );
    this.camera = new T.Camera();
    this.quad = noCull(new T.PlaneGeometry(2, 2), this.last);
    // Every brush once, for the shaders to be ready before the first picture.
    this.stage = new T.Scene();
    for (const m of [...this.passes.map((p) => p.material), this.last, this.blend])
      this.stage.add(noCull(this.quad.geometry, m));
    // What is being painted: how many pictures have been finished, and the next layer.
    this.done = this.mixing = 0;
    this.step = 0;
    this.time = 0;
  }
  run(renderer, material, target) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.quad, this.camera);
  }
  lay(plan) {
    const { data, width } = this.start.image;
    for (let i = 0; i < plan.length; i++) {
      const c = i >> 6,
        x = 8 * ((c >> 2) % (width / 8)) + (i & 7),
        y = 8 * Math.floor((c >> 2) / (width / 8)) + ((i >> 3) & 7);
      data[4 * (y * width + x) + (c & 3)] = plan[i];
    }
    this.start.needsUpdate = true;
  }
  // One layer of the picture that is on the easel.
  stroke(renderer) {
    const who = this.done % this.count;
    if (!this.step) {
      const { plan, scales } = this.painter.style(this.walks[who].next(this.every * this.count));
      this.styles = scales;
      this.lay(plan);
    }
    if (this.step < this.passes.length) {
      const { material, target } = this.passes[this.step],
        { scale, gain } = this.styles[this.step];
      fill(material.uniforms.scale.value, scale);
      fill(material.uniforms.gain.value, gain);
      this.run(renderer, material, target);
      this.step++;
      return;
    }
    const set = this.pictures[who];
    this.run(renderer, this.last, set[2]);
    this.step = 0;
    this.done++;
  }
  // Finish the picture on the easel and hang it: the scene now melts into it, and the
  // oldest one is painted over next.
  turn(renderer) {
    if (!this.ready)
      do this.stroke(renderer);
      while (this.step);
    this.ready = false;
    const set = this.pictures[(this.done - 1) % this.count];
    set.push(set.shift());
  }
  // `time` seconds of wandering. Paints what is due, a layer or two at a time.
  paint(renderer, time) {
    const { count, every, passes, uniforms } = this,
      work = passes.length + 1,
      place = time / every;
    const saved = renderer.getRenderTarget();
    if (!this.done) for (let i = 0; i < 2 * count; i++) this.turn(renderer);
    // After a long gap there is no point in painting what nobody saw.
    const missed = Math.floor((place - this.time) / count) - 2;
    if (missed > 0) this.time += missed * count;
    for (; this.time + 1 <= place; this.time++) this.turn(renderer);
    const due = Math.min(work, Math.floor((place - this.time) * work * 1.2));
    while (this.step < due && !this.ready) {
      this.stroke(renderer);
      this.ready = !this.step;
    }
    this.pictures.forEach(([a, b], i) => {
      uniforms.skins.value[2 * i] = a.texture;
      uniforms.skins.value[2 * i + 1] = b.texture;
      // How long ago it was this one's turn.
      const since = (((this.time - 1 - i) % count) + count) % count;
      const much = (uniforms.melt.value[i] = Math.min(1, (since + place - this.time) / count)),
        { from_, to_, much: share } = this.blend.uniforms;
      // One of them in each frame: in that time they change by less than eye can see.
      if (this.mixing >= count && this.mixing % count !== i) return;
      from_.value = a.texture;
      to_.value = b.texture;
      share.value = much;
      this.run(renderer, this.blend, this.mixed[i]);
    });
    this.mixing++;
    renderer.setRenderTarget(saved);
  }
  dispose() {
    for (const { material, target } of this.passes) {
      material.dispose();
      target.dispose();
    }
    for (const set of this.pictures) for (const t of set) t.dispose();
    for (const t of this.kept) t.dispose();
    for (const t of this.mixed) t.dispose();
    this.last.dispose();
    this.blend.dispose();
    this.quad.geometry.dispose();
  }
}

// From particle to particle.
class Walk {
  constructor({ prior, latent, count, hues }, rng, all) {
    Object.assign(this, { prior, latent, count, hues, rng, all, stops: [] });
    while (this.stops.length < 2) this.stops.push(this.choose());
    this.at = all.length / 2;
  }
  // Of a few particles, the one whose hue is furthest from where the other skins are
  // going and from where this one has been. Yellow has to wait: there is much of it.
  choose() {
    const { hues, rng, all, stops } = this;
    const apart = (a, b) => Math.hypot(...hues[a].map((v, i) => v - hues[b][i]));
    let best = 0,
      most = -9;
    for (let k = 0; k < 7; k++) {
      const i = Math.floor(rng() * this.count),
        [r, g, b] = hues[i];
      let score = -1.8 * Math.max(0, Math.min(r, g) - b);
      if (stops.length) score += 0.5 * apart(i, stops.at(-1));
      for (const other of all) if (other !== this) score += apart(i, other.stops.at(-1));
      if (score > most) [best, most] = [i, score];
    }
    return best;
  }
  next(dt) {
    const { prior, latent, stops } = this;
    this.at += dt / 9;
    while (this.at >= 1) {
      this.at--;
      stops.shift();
      stops.push(this.choose());
    }
    // It rests where the network remembers a skin, and the way to the next is short.
    const k = smooth(0.3, 1, this.at),
      [a, b] = stops;
    return Float32Array.from({ length: latent }, (_, d) =>
      mix(prior[a * latent + d], prior[b * latent + d], k),
    );
  }
}
