import * as T from 'three';
import { uniform, noCull } from '../../world.js';
import { Carver, sphere, inputs, SIDE, FINE, LOW, COARSE, OWN, WIDE } from './reliquary-net.js';

// The generator on the graphics card. It tells 262,144 grains of dust where
// they belong on a figure. A figure takes it half a second, a few rows of
// grains in every picture, so the next one is asked for well before its time.
export const [wide, tall] = [512, 512];
const batch = 4096,
  strips = (wide * tall) / batch,
  across = WIDE / 4;

const flat = /* glsl */ `void main(){gl_Position=vec4(position.xy,0.,1.);}`;
const head = /* glsl */ `
precision highp float;
precision highp sampler2D;
vec4 leak(vec4 x){return max(x,.2*x);}
`;
// What a grain hears from the four nearest particles of the prior, in two grains of detail.
const read = /* glsl */ `${head}
uniform sampler2D ball,fine,low;
uniform int first,figure;
uniform vec4 fineAt[${FINE / 2 + 1}],lowAt[${COARSE / 4}],own[2];
layout(location=0) out vec4 o;
vec2 unfold(vec3 x){
  vec2 a=abs(x.xz);
  float r=sqrt(max(0.,1.-abs(x.y))),v=r*atan(min(a.x,a.y),max(max(a.x,a.y),1e-9))*${(2 / Math.PI).toFixed(8)};
  vec2 q=vec2(r-v,v);
  if(a.x<a.y)q=q.yx;
  if(x.y<0.)q=1.-q.yx;
  return q*vec2(x.x<0.?-1.:1.,x.z<0.?-1.:1.)*.5+.5;
}
vec4 at(sampler2D s,int side,int half_,vec2 q){
  q=clamp(q*float(side)-.5,0.,float(side)-1.001);
  ivec2 i=ivec2(q),c=i+ivec2(half_*side,figure*side);
  vec2 f=q-vec2(i);
  return (mix(mix(texelFetch(s,c,0),texelFetch(s,c+ivec2(1,0),0),f.x),
    mix(texelFetch(s,c+ivec2(0,1),0),texelFetch(s,c+ivec2(1,1),0),f.x),f.y)*255.-128.);
}
void main(){
  int id=first+int(gl_FragCoord.y);
  vec3 x=texelFetch(ball,ivec2(id%${wide},id/${wide}),0).xyz;
  vec2 q=unfold(x);
  int k=int(gl_FragCoord.x);
  if(k==0)o=at(fine,${SIDE},0,q)*fineAt[0];
  else if(k==1)o=vec4((at(fine,${SIDE},1,q)*fineAt[1]).xy,(at(low,${LOW},0,q)*lowAt[0]).xy);
  else if(k==2)o=vec4((at(low,${LOW},0,q)*lowAt[0]).zw,(at(low,${LOW},1,q)*lowAt[1]).xy);
  else if(k==3)o=vec4((at(low,${LOW},1,q)*lowAt[1]).zw,x.xy);
  else if(k==4)o=vec4(x.z,own[0].xyz);
  else o=vec4(own[0].w,own[1].xyz);
}`;
// One layer. A row is a grain, a column four of its neurons.
const layer = (i, keep) => /* glsl */ `${head}
uniform sampler2D src,w;
layout(location=0) out vec4 o;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  o=texelFetch(w,ivec2(${i},p.x),0);
  for(int k=0;k<${i / 4};k++){
    vec4 v=texelFetch(src,ivec2(k,p.y),0);
    o+=mat4(texelFetch(w,ivec2(4*k,p.x),0),texelFetch(w,ivec2(4*k+1,p.x),0),texelFetch(w,ivec2(4*k+2,p.x),0),texelFetch(w,ivec2(4*k+3,p.x),0))*v;
  }
  o=leak(o)${keep ? '+texelFetch(src,p,0)' : ''};
}`;
const last = /* glsl */ `${head}
uniform sampler2D src,w;
layout(location=0) out vec4 place; // and how far it is to be trusted
layout(location=1) out vec4 facing;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int id=(p.y*${wide}+p.x)%${batch};
  vec4 a=texelFetch(w,ivec2(${WIDE},0),0),b=texelFetch(w,ivec2(${WIDE},1),0);
  for(int k=0;k<${across};k++){
    vec4 v=texelFetch(src,ivec2(k,id),0);
    for(int c=0;c<4;c++){a+=texelFetch(w,ivec2(4*k+c,0),0)*v[c];b+=texelFetch(w,ivec2(4*k+c,1),0)*v[c];}
  }
  place=vec4(a.xyz,b.z);
  facing=vec4(normalize(vec3(a.w,b.xy)+1e-5),1.);
}`;

export function target(w, h, options = {}) {
  return new T.WebGLRenderTarget(w, h, {
    type: T.FloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
    ...options,
  });
}
function picture(data, w, h, type = T.FloatType) {
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, type);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
}
// A full-screen step in GLSL ES 3.00.
export class Pass {
  constructor(fragment, uniforms, extra = {}) {
    this.camera = new T.Camera();
    this.mesh = noCull(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: flat,
        fragmentShader: fragment,
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
        ...extra,
      }),
    );
    this.scene = new T.Scene();
    this.scene.add(this.mesh);
    this.u = uniforms;
  }
  draw(renderer, to) {
    renderer.setRenderTarget(to);
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export class Cloud {
  constructor(bytes) {
    const net = (this.net = new Carver(bytes));
    this.ball = picture(sphere(wide * tall), wide, tall);
    // Four channels to a texel, the figures one below the other, the rest of the channels to the right.
    const sheet = ({ side, c, data }) => {
      const parts = Math.ceil(c / 4),
        out = new Uint8Array(4 * parts * side * side * net.count).fill(128);
      for (let i = 0, n = net.count * side * side; i < n; i++) {
        const row = Math.floor(i / side) * parts * side + (i % side);
        for (let m = 0; m < c; m++) out[4 * (row + (m >> 2) * side) + (m & 3)] = data[i * c + m] + 128;
      }
      return picture(out, parts * side, side * net.count, T.UnsignedByteType);
    };
    this.sheets = [sheet(net.fine), sheet(net.low)];
    this.weights = net.layers.map(({ i, o, w, bias }) => {
      const rows = Math.ceil(o / 4),
        data = new Float32Array(4 * (i + 1) * rows);
      for (let r = 0; r < o; r++)
        for (let c = 0; c <= i; c++)
          data[4 * ((r >> 2) * (i + 1) + c) + (r & 3)] = c < i ? w[r * i + c] : bias[r];
      return picture(data, i + 1, rows);
    });
    this.lanes = [
      target(inputs / 4, batch),
      target(across, batch),
      target(across, batch),
      target(across, batch),
    ];
    const fours = (n) => uniform(Array.from({ length: n }, () => new T.Vector4()));
    this.read = new Pass(read, {
      ball: uniform(this.ball),
      fine: uniform(this.sheets[0]),
      low: uniform(this.sheets[1]),
      first: uniform(0),
      figure: uniform(0),
      fineAt: fours(FINE / 2 + 1),
      lowAt: fours(COARSE / 4),
      own: fours(2),
    });
    const steps = [layer(inputs, false), layer(WIDE, true), layer(WIDE, true), last];
    this.layers = steps.map(
      (step, i) => new Pass(step, { src: uniform(this.lanes[i].texture), w: uniform(this.weights[i]) }),
    );
    // The figure that stands, the one that comes next, and one that is kept.
    this.slots = [0, 1, 2].map(() => ({
      figure: -1,
      done: 0,
      rt: target(wide, tall, { count: 2 }),
    }));
  }
  want(slot, figure) {
    const s = this.slots[slot];
    if (s.figure !== figure) Object.assign(s, { figure, done: 0 });
  }
  strip(renderer, slot) {
    const { figure, rt, done } = slot,
      { net } = this,
      u = this.read.u;
    u.first.value = done * batch;
    u.figure.value = figure;
    const fill = (vectors, from, n) => {
      for (let i = 0; i < n; i++) vectors[i >> 2].setComponent(i & 3, from[figure * n + i]);
    };
    fill(u.fineAt.value, net.fine.scale, FINE);
    fill(u.lowAt.value, net.low.scale, COARSE);
    fill(u.own.value, net.own, OWN);
    this.read.draw(renderer, this.lanes[0]);
    for (let i = 0; i < 3; i++) this.layers[i].draw(renderer, this.lanes[i + 1]);
    const h = batch / wide;
    rt.viewport.set(0, done * h, wide, h);
    rt.scissor.set(0, done * h, wide, h);
    rt.scissorTest = true;
    this.layers[3].draw(renderer, rt);
    slot.done++;
  }
  // Some strips of what is still missing; all of it for a slot that is on the screen.
  step(renderer, shown) {
    const from = renderer.getRenderTarget();
    for (const i of shown) while (this.slots[i].done < strips) this.strip(renderer, this.slots[i]);
    const open = this.slots.find((s) => s.figure >= 0 && s.done < strips);
    for (let i = 0; i < 3 && open && open.done < strips; i++) this.strip(renderer, open);
    renderer.setRenderTarget(from);
  }
  dispose() {
    for (const t of [this.ball, ...this.sheets, ...this.weights, ...this.lanes]) t.dispose();
    for (const { rt } of this.slots) rt.dispose();
    for (const p of [this.read, ...this.layers]) p.dispose();
  }
}
