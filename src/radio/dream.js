import { horizon, resting } from './foresight.js';
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp } from '../random.js';

// Put whole point generators on the GPU. A table of finished points can only
// show one arrangement of a figure. With the network itself in the vertex
// shader a particle can travel through the latent space and slide along the
// figure, any number of particles can fill it, and two figures can be blended
// by blending their generators, which passes through shapes neither one drew.
//
//   figures(w, ['carp', 'dragon']);
//   scatter(w, 6000, `
//     vec2 q = dreamWalk(0, 1, id, clock, omen.x);     // carp -> dragon
//     p = vec3(q * 3., 0.) + ...;
//   `, { code: dreamGLSL });
const blocks = [2 * 2048, 64, 32, 1024, 32, 64, 2];
const wide = 512;
// Visit the learned rows along a Hilbert curve through the latent space, so
// the next row is always a neighbour and its point is next along the figure.
function tour(prior) {
  const rows = [];
  for (let i = 0; i < 2048; i++) {
    let x = Math.round(clamp(0.5 + prior[2 * i] / 7) * 1023),
      y = Math.round(clamp(0.5 + prior[2 * i + 1] / 7) * 1023),
      d = 0;
    for (let s = 512; s; s >>= 1) {
      const rx = +!!(x & s),
        ry = +!!(y & s);
      d += s * s * ((3 * rx) ^ ry);
      if (!ry) {
        if (rx) {
          x = (s - 1 - x) & (2 * s - 1);
          y = (s - 1 - y) & (2 * s - 1);
        }
        [x, y] = [y, x];
      }
    }
    rows.push([d, i]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  return Float32Array.from({ length: 4096 }, (_, k) => prior[2 * rows[k >> 1][1] + (k & 1)]);
}

export function figures(w, names) {
  const size = blocks.reduce((sum, n) => sum + Math.ceil(n / 4), 0);
  const rows = Math.ceil(size / wide);
  const data = new Float32Array(wide * rows * names.length * 4);
  names.forEach((name, i) => {
    const net = w.models.nets[name];
    if (!net || net.latent !== 2 || net.width !== 32) throw Error('Not a figure: ' + name);
    let from = 0,
      to = i * wide * rows * 4;
    for (const n of blocks) {
      data.set(from ? net.weights.subarray(from, from + n) : tour(net.prior), to);
      from += n;
      to += 4 * Math.ceil(n / 4);
    }
  });
  const texture = new T.DataTexture(data, wide, rows * names.length, T.RGBAFormat, T.FloatType);
  texture.needsUpdate = true;
  w.uniforms.dreams = uniform(texture);
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
  return names;
}

export const dreamGLSL = /* glsl */ `
uniform highp sampler2D dreams;
uniform vec4 omen;
vec4 dreamCell(int net,int i){i+=net*${wide * Math.ceil(blocks.reduce((s, n) => s + Math.ceil(n / 4), 0) / wide)};return texelFetch(dreams,ivec2(i%${wide},i/${wide}),0);}
// Learned latent row i of a figure.
vec2 dreamRow(int net,int i){i=i&2047;vec4 v=dreamCell(net,i>>1);return (i&1)==0?v.xy:v.zw;}
// A particle travels from one learned row to the next, so it slides along the
// figure without leaving it. t counts rows: .5 a second is a slow crawl, 8 a
// current of light through the body. Any number of ids share the 2048 rows.
vec2 latent(int net,float id,float t){
  float s=id+floor(id/2048.)*.381966+t;
  float n=floor(s);
  return mix(dreamRow(net,int(n)),dreamRow(net,int(n)+1),s-n);
}
void dreamHidden(int net,vec2 z,out vec4 b[8]){
  vec4 a[8];
  for(int i=0;i<8;i++){
    vec4 k=dreamCell(net,1024+2*i),l=dreamCell(net,1025+2*i);
    vec4 y=vec4(dot(k.xy,z),dot(k.zw,z),dot(l.xy,z),dot(l.zw,z))+dreamCell(net,1040+i);
    a[i]=max(y,.2*y);
  }
  for(int i=0;i<8;i++){
    vec4 y=dreamCell(net,1304+i);
    for(int j=0;j<8;j++){
      int k=1048+32*i+j;
      y+=vec4(dot(dreamCell(net,k),a[j]),dot(dreamCell(net,k+8),a[j]),dot(dreamCell(net,k+16),a[j]),dot(dreamCell(net,k+24),a[j]));
    }
    b[i]=max(y,.2*y);
  }
}
// Run the generator: latent in, a point of the figure out (about -1..1).
vec2 dream(int net,vec2 z){
  vec4 b[8];
  dreamHidden(net,z,b);
  vec2 p=dreamCell(net,1328).xy;
  for(int j=0;j<8;j++)p+=vec2(dot(dreamCell(net,1312+j),b[j]),dot(dreamCell(net,1320+j),b[j]));
  return p;
}
// Between two figures. q=0 is the first, q=1 the second. The particles do
// not fly in straight lines: they follow the latent space of both networks.
vec2 dreamMix(int from,int to,vec2 z,float q){
  if(q<=0.)return dream(from,z);
  if(q>=1.)return dream(to,z);
  return mix(dream(from,z),dream(to,z),q);
}
// The usual way to use it: particle id, a slow clock t that keeps it moving
// along the figure, and q from one figure to the next.
vec2 dreamWalk(int from,int to,float id,float t,float q){
  return dreamMix(from,to,mix(latent(from,id,t),latent(to,id,t),q),q);
}
`;

// Something rare. It waits for a peak in the music, plays once, then stays
// away for a while. omen = (presence 0..1, seconds since it began, how many
// so far, strength of the hit that called it).
export function omens(w, { rest = 26, first = 9, rise = 1.6, hold = 6.5, fall = 2.4, ready = () => true } = {}) {
  const omen = (w.uniforms.omen = uniform(new T.Vector4(0, -1, 0, 0)));
  let quiet = rest - first,
    age = -1,
    bed = 0,
    count = 0,
    force = 0,
    waited = 0;
  const forced =
    typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA ? globalThis.midwinterOmen : undefined;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    if (age < 0) {
      quiet += dt;
      // The longer the wait, the smaller the peak it takes.
      const gate = 0.34 * clamp(1.6 - (quiet - rest) / 14);
      if (forced === false || !ready()) return;
      // Known in time: begin so that it is complete as the moment comes.
      const { until, force: size, grand, grandUntil, times } = w.foresight ?? resting,
        seen = !forced && until < horizon && size > 0.7;
      // A set piece is rare: keep it for a grand moment that is coming, if that
      // makes it wait no more than 20 seconds beyond its time.
      if (!forced && !(seen && grand) && grandUntil < 30 && grandUntil - rise < 20 - waited + Math.max(0, rest - quiet)) {
        if (quiet > rest) waited += dt;
        return;
      }
      if (seen && until > rise) return;
      // What is grand or has been heard before may call it a little sooner.
      const early = grand || times ? 10 : 6;
      if ((seen && quiet > rest - early) || (forced ? quiet > 0 : quiet > rest && hit - bed > gate)) {
        age = 0;
        waited = 0;
        count++;
        force = clamp(0.4 + hit);
      }
    } else {
      age += dt;
      if (age > rise + hold + fall) {
        age = -1;
        quiet = 0;
      }
    }
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
    omen.value.set(age < 0 ? 0 : ease(age / rise) * ease((rise + hold + fall - age) / fall), age, count, force);
  });
  return omen;
}
