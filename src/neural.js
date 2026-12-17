import * as T from 'three';
import { random, smooth } from './random.js';
import { screenVertex } from './shaders.js';
const uniform = (value) => ({ value });

// Evaluate a batch of PGN2 generators in WebGL2. A row stores four
// neurons. Columns 0..47 are input weights and column 48 is their bias.
// One fragment computes a full sample. The two attachments hold its
// eight outputs for every draw using that sample, including reflections.
const network = /* glsl */ `
uniform highp sampler2D params,inputs;
uniform float clock;
uniform vec4 chord;
${typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA ? 'uniform int omitBlock;' : ''}
layout(location=0) out highp vec4 leftOut;
layout(location=1) out highp vec4 rightOut;
vec4 activate(vec4 x){return max(x,.2*x);}
int base;
vec4 w(int col,int row){return texelFetch(params,ivec2(col,base+row),0);}
vec4 madd(vec4 a,int k,int r){
  return w(k,r)*a.x+w(k+1,r)*a.y+w(k+2,r)*a.z+w(k+3,r)*a.w;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*ivec2(4,1);
  vec4 a=texelFetch(inputs,p,0);
  vec4 b=texelFetch(inputs,p+ivec2(1,0),0);
  vec4 c=texelFetch(inputs,p+ivec2(2,0),0);
  vec4 d=texelFetch(inputs,p+ivec2(3,0),0);
  base=int(d.w);
  ${typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA ? 'if(base==omitBlock){leftOut=vec4(0.);rightOut=vec4(0.);return;}' : ''}
  float u=smoothstep(b.z,b.z+b.w,clock);
  a=mix(a,c,u)+chord;
  b.xy=mix(b.xy,d.xy,u)+chord.zw*.76;
  vec4 layer[12];
  for(int m=0;m<12;++m){
    layer[m]=activate(w(48,m)+madd(a,0,m)+w(4,m)*b.x+w(5,m)*b.y);
  }
  vec4 lhs=w(48,24),rhs=w(48,25);
  for(int m=0;m<12;++m){
    vec4 h=w(48,12+m);
    for(int i=0;i<12;++i)h+=madd(layer[i],4*i,12+m);
    h=activate(h);
    lhs+=madd(h,m*4,24);
    rhs+=madd(h,m*4,25);
  }
  leftOut=lhs;
  rightOut=rhs;
}
`;
function texture(data, width, height) {
  const tex = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
  tex.minFilter = tex.magFilter = T.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
export function pack(net) {
  if (net.width !== 48 || net.outputs !== 8 || net.latent !== 6)
    throw Error('Expected a PGN2 generator with eight outputs');
  const params = new Float32Array(49 * 26 * 4);
  let pointer = net.prior.length,
    row = 0;
  for (const [n, m] of [
    [6, 48],
    [48, 48],
    [48, 8],
  ]) {
    for (let i = 0; i < m; i++) {
      const offset = (row + Math.floor(i / 4)) * 49 * 4 + (i % 4);
      for (let j = 0; j < n; j++) params[offset + j * 4] = net.weights[pointer + i * n + j];
      params[offset + 48 * 4] = net.weights[pointer + n * m + i];
    }
    pointer += (n + 1) * m;
    row += m / 4;
  }
  return params;
}

export class Latents {
  constructor(net, count, seed, data = new Float32Array(count * 16)) {
    this.count = count;
    this.net = net;
    this.rng = random(seed);
    this.data = data;
    this.anchors = new Uint16Array(count);
    this.ends = new Float64Array(12);
    for (let i = 0; i < count; i++) {
      const home = (this.anchors[i] = Math.floor(this.rng() * net.count));
      this.data.set(net.prior.subarray(home * 6, home * 6 + 6), i * 16 + 8);
    }
    for (let j = 0; j < this.ends.length; j++) this.renew(j, -j * 0.314, 0);
  }
  renew(group, t, level) {
    const { rng, net, anchors, data } = this;
    const length = 4.9 + rng() * 2.71 - 1.3 * level;
    this.ends[group] = t + length;
    for (let i = group; i < this.count; i += this.ends.length) {
      const at = i * 16;
      const j = anchors[i],
        k = Math.floor(rng() * net.count);
      const portion = 0.082 + rng() * (0.302 + 0.169 * level);
      data.copyWithin(at, at + 8, at + 14);
      for (let d = 0; d < 6; d++) {
        data[at + 8 + d] = (1 - portion) * net.prior[j * 6 + d] + portion * net.prior[k * 6 + d];
      }
      data[at + 6] = t;
      data[at + 7] = length;
    }
  }
  step(t, level) {
    let changed = false;
    for (let i = 0; i < this.ends.length; i++) {
      if (t < this.ends[i]) continue;
      this.renew(i, t, level);
      changed = true;
    }
    return changed;
  }
  reference(index, time, chord) {
    const d = this.data,
      i = index * 16;
    const u = smooth(d[i + 6], d[i + 6] + d[i + 7], time);
    const z = new Float32Array(6);
    for (let k = 0; k < 6; k++) {
      const delta = k < 4 ? chord[k] : chord[k - 2] * 0.76;
      z[k] = (1 - u) * d[i + k] + u * d[i + 8 + k] + delta;
    }
    return this.net.run(z, 0, new Float32Array(8), 0);
  }
}
// Rows of one fullscreen pass run independent generators in parallel.
// A batch owns its input rows and reads its own weight block. Reflections,
// lighting, snow and surface shaders all sample the resulting attachments.
export class NeuralAtlas {
  constructor(nets, rows, seed) {
    const width = 128;
    const height = Object.values(rows).reduce((a, b) => a + b, 0);
    const input = new Float32Array(width * height * 16);
    const packed = new Float32Array(Object.keys(rows).length * 49 * 26 * 4);
    this.blocks = [];
    this.uniforms = {};
    let offset = 0;
    for (const [name, size] of Object.entries(rows)) {
      const net = nets[name];
      if (!Number.isInteger(size) || size < 1 || !net)
        throw Error('Missing generator or invalid height for ' + name);
      const block = this.blocks.length,
        count = size * width;
      packed.set(pack(net), block * 49 * 26 * 4);
      const latents = new Latents(
        net,
        count,
        seed ^ Math.imul(block + 1, 0x61c88647),
        input.subarray(offset * width * 16, (offset + size) * width * 16)
      );
      // The final input channel is unused by the six-dimensional prior.
      for (let i = 0; i < count; i++) latents.data[i * 16 + 15] = block * 26;
      this.blocks.push({ name, latents, offset });
      this.uniforms[name + 'Row'] = uniform(offset);
      offset += size;
    }
    this.inputs = texture(input, width * 4, height);
    this.params = texture(packed, 49, 26 * this.blocks.length);
    this.output = new T.WebGLRenderTarget(width, height, {
      count: 2,
      type: T.FloatType,
      format: T.RGBAFormat,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    this.uniforms.neuralA = uniform(this.output.textures[0]);
    this.uniforms.neuralB = uniform(this.output.textures[1]);
    this.camera = new T.Camera();
    this.chord = new T.Vector4();
    const uniforms = (this.u = {
      params: uniform(this.params),
      inputs: uniform(this.inputs),
      clock: uniform(0),
      chord: uniform(this.chord),
    });
    if (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA) uniforms.omitBlock = uniform(-1);
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: screenVertex,
        fragmentShader: network,
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.mesh.frustumCulled = false;
  }
  compute(renderer, w) {
    const t = w.uniforms.clock.value,
      air = w.air;
    this.u.clock.value = t;
    const p = air.response;
    this.chord.set(
      0.043 * air.wind + 0.067 * p[8],
      0.056 * p[5],
      0.081 * p[6] + 0.061 * air.sparkle,
      0.077 * p[7] + 0.041 * air.pulse
    );
    let changed = false;
    for (const block of this.blocks) if (block.latents.step(t, air.level)) changed = true;
    if (changed) this.inputs.needsUpdate = true;
    renderer.setRenderTarget(this.output);
    renderer.render(this.mesh, this.camera);
  }
  // Only QA reads samples back from the GPU. Check the first and last
  // rows of every network so a weight/row alias can't slip past this test.
  check(renderer) {
    const { width } = this.output;
    const ref = new Float32Array(8);
    return this.blocks.map(({ name, latents, offset }) => {
      let delta = 0;
      for (const i of [0, 53, Math.floor(latents.count * 0.67), latents.count - 1]) {
        for (let j = 0; j < 2; j++)
          renderer.readRenderTargetPixels(
            this.output,
            i % width,
            offset + Math.floor(i / width),
            1,
            1,
            ref.subarray(j * 4, j * 4 + 4),
            0,
            j
          );
        const cpu = latents.reference(i, this.u.clock.value, this.chord.toArray());
        for (let j = 0; j < 8; j++) delta = Math.max(delta, Math.abs(ref[j] - cpu[j]));
      }
      return { name, delta };
    });
  }
  dispose() {
    this.output.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.params.dispose();
    this.inputs.dispose();
  }
}

// Bilinear reconstruction within an individual generator's rows.
// Offsets wrap inside the block even at the seams of the moving fields.
export const fieldsGLSL = /* glsl */ `
uniform highp sampler2D neuralA, neuralB;
ivec2 fieldCell(int row, int i){return ivec2(i & 127,row+(i>>7));}
vec4 fieldAt(highp sampler2D atlas,int row,int rows,vec2 p){
  ivec2 a=ivec2(floor(p));
  vec2 t=fract(p);
  t=t*t*(3.-2.*t);
  ivec2 mask=ivec2(127,rows-1);
  ivec2 origin=ivec2(0,row);
  vec4 nw=texelFetch(atlas,origin+(a & mask),0);
  vec4 ne=texelFetch(atlas,origin+((a+ivec2(1,0)) & mask),0);
  vec4 sw=texelFetch(atlas,origin+((a+ivec2(0,1)) & mask),0);
  vec4 se=texelFetch(atlas,origin+((a+ivec2(1,1)) & mask),0);
  return mix(mix(nw,ne,t.x),mix(sw,se,t.x),t.y);
}
`;
