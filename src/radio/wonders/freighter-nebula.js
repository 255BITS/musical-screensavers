import * as T from 'three';
import { darkBody } from '../../dark.js';
import { features, Nebula, side } from '../../nebula.js';
import { noCull, uniform } from '../../world.js';
import { screenVertex } from '../../shaders.js';
import { smooth } from '../../random.js';

// The nebula of the freighter: a network paints planes, this file bakes two neighbouring
// dreams into one volume, a few slices in every frame, and so walks from dream to dream.
const slices = 96,
  across = 12,
  down = slices / across,
  cell = side - 32 + 2; // 96 and a border that repeats the other side
const wide = across * cell,
  tall = down * cell;
const bands = 4; // the volume is renewed in as many frames

export const volumeGLSL = /* glsl */ `
uniform sampler2D volume;
uniform vec4 dream;            // what is usual in this dream: thickness, how much it varies, light
vec4 slice_(vec2 p,float k){
  vec2 home=vec2(mod(k,${across}.),floor(k/${across}.+.001));
  return texture2D(volume,(home*${cell}.+1.+p*${slices}.)/vec2(${wide}.,${tall}.));
}
// Color, and how thick the gas is. The volume repeats with a period of 1.
vec4 gasAt(vec3 p){
  p=fract(p);
  float z=p.z*${slices}.-.5,k=floor(z);
  vec4 g=mix(slice_(p.xy,mod(k,${slices}.)),slice_(p.xy,mod(k+1.,${slices}.)),z-k);
  g.a=g.a*g.a*16.;
  return g;
}
// How much there is, compared with the rest of the dream: half of it is above .5.
float rich(float a){
  return sat(.5+.36*(a/(3.+a)-dream.x)/dream.y);
}
// A dream in one color would be a fog. Where the gas is thin at large, it shines cold
// instead of warm, or warm instead of cold.
uniform float plain;           // 1: this dream has one color only
vec3 parted(vec3 c,float large){
  return mix(c,c.bgr*vec3(1.,.9,1.),(.25+.65*plain)*smoothstep(.62,.38,large));
}
`;

const bake = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray from,to;
uniform float q;
uniform mat4 near[36],far[6];
uniform vec4 nearBias[6];
uniform vec4 farBias;
out vec4 result;
vec4 read(vec2 uv,float layer){
  return mix(texture(from,vec3(uv,layer)),texture(to,vec3(uv,layer)),q)*2.-1.;
}
void main(){
  vec2 at=floor(gl_FragCoord.xy),home=floor(at/${cell}.);
  vec2 xy=(at-home*${cell}.-1.+.5)/${slices}.;
  float z=(home.x+home.y*${across}.+.5)/${slices}.;
  vec3 p=vec3(xy,z),a=6.2831853*p;
  // The planes are bent, as they were in training.
  p+=.085*sin(a.zxy+vec3(1.,2.6,4.1))+.04*sin(2.*a.yzx-a.zxy+vec3(2.,.4,5.))+.02*sin(3.*a.zxy+a);
  vec4 f[6];
  f[0]=read(p.xy,0.);f[1]=read(p.xy,1.);
  f[2]=read(p.xz,2.);f[3]=read(p.xz,3.);
  f[4]=read(p.zy,4.);f[5]=read(p.zy,5.);
  vec4 y=farBias;
  for(int i=0;i<6;i++){
    vec4 h=nearBias[i];
    for(int j=0;j<6;j++)h+=near[6*i+j]*f[j];
    y+=far[i]*max(h,.2*h);
  }
  result=1./(1.+exp(-y.yzwx+vec4(0.,0.,0.,2.)));
  result.a=sqrt(result.a);
}
`;

// Every plane of dream k is painted a little at a time, whatever the scene shows, so that
// a stock is ready when the ship arrives. Nobody ever waits for one.
const share = 2.2, // milliseconds a frame
  hurry = 6; // until there is a first one to show
const stock = 9;
// The particles it visits, the most colorful first: those with several colors, and without
// the fine weave that the others show in thin veils.
const good = [
  12, 81, 8, 48, 7, 60, 18, 94, 17, 10, 44, 45, 43, 64, 106, 20, 0, 88, 69, 65, 37, 78, 28, 101, 47, 79, 108,
  54, 55, 52, 67, 57, 21, 75, 2, 51, 83, 11, 16, 40, 3, 93, 68, 41, 30, 110, 91, 70, 56, 39, 32, 61, 95, 25,
  107, 1, 92, 82, 6, 27, 33, 77, 102, 4, 100, 111, 80, 85, 29, 89, 59, 86, 5, 104,
];
let net;

export function dreams(w) {
  const { rng } = w;
  if (!net) {
    const body = darkBody('nebula');
    if (body) net = new Nebula(body);
  }
  const size = side * side * features;
  const slot = () => {
    const t = new T.DataArrayTexture(new Uint8Array(size).fill(110), side, side, features / 4);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const ends = [slot(), slot()];
  const target = new T.WebGLRenderTarget(wide, tall, { depthBuffer: false, stencilBuffer: false });
  w.uniforms.volume = uniform(target.texture);
  const usual = [new T.Vector4(), new T.Vector4()],
    dream = new T.Vector4(0.5, 0.2, 0.3, 0);
  w.uniforms.dream = uniform(dream);
  const plain = (w.uniforms.plain = uniform(0));
  const matrix = (layer, row, col) => {
    const m = new T.Matrix4();
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        m.elements[4 * c + r] = layer ? layer.w[(4 * row + r) * layer.cols + 4 * col + c] : 0;
    return m;
  };
  const near = net?.layers.near,
    far = net?.layers.far;
  const bias = (layer, row) =>
    new T.Vector4(...(layer ? layer.bias.subarray(4 * row, 4 * row + 4) : [-9, 0, 0, 0]));
  const u = {
    from: uniform(ends[0]),
    to: uniform(ends[1]),
    q: uniform(0),
    near: uniform(Array.from({ length: 36 }, (_, k) => matrix(near, Math.floor(k / 6), k % 6))),
    nearBias: uniform(Array.from({ length: 6 }, (_, k) => bias(near, k))),
    far: uniform(Array.from({ length: 6 }, (_, k) => matrix(far, 0, k))),
    farBias: uniform(bias(far, 0)),
  };
  const scene = new T.Scene(),
    camera = new T.Camera();
  scene.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: u,
        vertexShader: screenVertex,
        fragmentShader: bake,
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
      }),
    ),
  );

  // The walk visits one particle after another. Half way between two lies a nebula that no
  // telescope has seen.
  const painted = [];
  let home = good[Math.floor(rng() * 24)],
    half = false,
    work = null;
  const next = () => {
    const other = good[Math.floor(rng() * good.length)];
    const latent = half ? net.between(home, other, 0.5) : net.between(home, home, 0);
    if (half) home = other;
    half = !half;
    return net.paint(latent);
  };
  const paint = (limit) => {
    if (!net) return;
    const until = performance.now() + limit;
    while (painted.length < stock) {
      work ??= next();
      const { done, value } = work.next();
      if (done) {
        painted.push([value, net.usual(value)]);
        work = null;
      }
      if (performance.now() > until) return;
    }
  };
  const hang = (k, [bytes, measured]) => {
    ends[k].image.data = bytes;
    ends[k].needsUpdate = true;
    usual[k].fromArray(measured);
    known = 1;
  };
  // Half way between two dreams the gas is often much thinner than half way between
  // what is usual in each, and the whole cloud would go black and come back. So the
  // blends in between are measured too, one in a frame.
  const knots = [0, 1, 2, 3, 4].map(() => new T.Vector4()),
    blend = new Uint8Array(size),
    there = new T.Vector4();
  let known = 1;
  const measure = () => {
    if (known > 3) return;
    const from = ends[0].image.data,
      to = ends[1].image.data,
      a = known / 4;
    for (let i = 0; i < size; i++) blend[i] = from[i] + (to[i] - from[i]) * a + 0.5;
    knots[known++].fromArray(net.usual(blend));
  };
  // What is usual at this place of the walk, from the places measured so far.
  const read = (q) => {
    knots[0].copy(usual[0]);
    knots[4].copy(usual[1]);
    let low = Math.min(3, Math.floor(q * 4)),
      high = low + 1;
    while (low >= known) low--;
    if (high >= known) high = 4;
    return there.lerpVectors(knots[low], knots[high], (q * 4 - low) / (high - low));
  };
  let began = false,
    lone = true,
    band = 0,
    whole = true,
    walk = 0;
  const calm = typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA;
  return {
    scene,
    // The first cloud is painted before the scene is shown, so that it is there from
    // the first picture on.
    *ready() {
      while (net && !painted.length) {
        paint(hurry);
        yield;
      }
      // Twice: to hang it up, and to take its measure.
      this.step(0, 0);
      this.step(0, 0);
    },
    // How far from one dream to the next; `pace` in dreams a second.
    step(dt, pace) {
      // A film has no time to wait for: it paints what it needs.
      if (calm) while (net && painted.length < 2) paint(1e9);
      else paint(began ? share : hurry);
      if (!began) {
        if (!painted.length) return;
        const [first] = painted;
        hang(0, first);
        hang(1, first);
        began = whole = true;
        return;
      }
      // The first dream stands still until there is a second one to go to.
      if (lone) {
        if (painted.length < 2) pace = 0;
        else {
          painted.shift();
          hang(1, painted.shift());
          lone = false;
        }
      }
      walk = Math.min(1, walk + pace * dt);
      if (walk >= 1 && painted.length) {
        ends.reverse();
        usual.reverse();
        hang(1, painted.shift());
        u.from.value = ends[0];
        u.to.value = ends[1];
        walk = 0;
      }
      // It never stands still at a dream and never starts with a jerk.
      u.q.value = walk;
      if (!lone) measure();
      const now = read(walk);
      dream.x = now.x;
      dream.y = now.y;
      dream.z = now.z;
      plain.value = smooth(0.24, 0.11, now.w);
    },
    bake(renderer) {
      const saved = renderer.getRenderTarget();
      if (whole) target.scissorTest = false;
      else {
        target.scissor.set(0, (band * tall) / bands, wide, tall / bands);
        target.scissorTest = true;
        band = (band + 1) % bands;
      }
      whole = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      target.scissorTest = false;
      renderer.setRenderTarget(saved);
    },
    dispose() {
      target.dispose();
      ends.forEach((t) => t.dispose());
      scene.children[0].geometry.dispose();
      scene.children[0].material.dispose();
    },
  };
}
