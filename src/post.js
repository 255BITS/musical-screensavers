// Linear HDR composition. Five progressively wider glow bands preserve
// tiny bulbs at television distance. One final pass handles tone, contact
// shading and the change of focus between scenes.
import * as T from 'three';
import { noiseGLSL, screenVertex } from './shaders.js';
import { uniform, shader, noCull } from './world.js';
const extract = /* glsl */ `
varying vec2 st;
uniform vec2 texel;
uniform sampler2D src;
uniform float first;
void main(){
  vec2 o=texel*.66;
  vec3 c=texture2D(src,st+o).rgb+texture2D(src,st-o).rgb
    +texture2D(src,st+vec2(o.x,-o.y)).rgb+texture2D(src,st+vec2(-o.x,o.y)).rgb;
  c*=.25;
  if(first>0.){
    float m=max(max(c.r,c.g),c.b);
    c*=smoothstep(.32,1.37,m);
    c*=min(1.,6./(m+.001));
  }
  gl_FragColor=vec4(c,1.);
}
`;
const blur = /* glsl */ `
varying vec2 st;
uniform vec2 dir;
uniform sampler2D src;
void main(){
  vec3 c=texture2D(src,st).rgb*.227027;
  c+=.3162162*(texture2D(src,st+dir*1.384615).rgb+texture2D(src,st-dir*1.384615).rgb);
  c+=.0702703*(texture2D(src,st+dir*3.230769).rgb+texture2D(src,st-dir*3.230769).rgb);
  gl_FragColor=vec4(c,1.);
}
`;
const composite = /* glsl */ `
varying vec2 st;
uniform sampler2D src, depth, b0,b1,b2,b3,b4;
uniform float exposure, glow, focus, aperture, previousMix, time;
uniform vec2 texel, clip;
uniform sampler2D outgoing;
uniform vec4 inscription;
${noiseGLSL}
float linearZ(vec2 p){
  float z=texture2D(depth,p).x;
  return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
}
vec3 film(vec3 x){
  vec3 v=x*.81;
  vec3 tone=(v*(2.51*v+.033))/(v*(2.43*v+.59)+.145);
  return pow(max(tone,vec3(0.)),vec3(.46));
}
float occlusion(vec2 dir,float z){
  float h=(z-linearZ(st+dir))/z;
  return smoothstep(.002,.021,h)*(1.-smoothstep(.03,.19,h));
}
void main(){
  if(previousMix>=1.){
    gl_FragColor=texture2D(outgoing,st);
    return;
  }
  vec2 center=st-.5;
  float z=linearZ(st);
  vec3 c=texture2D(src,st).rgb;
  vec2 px=texel*clamp(36./z,2.,7.);
  float ao=0.;
  if(z<62.){
    ao=occlusion(vec2(px.x,0.),z)+occlusion(vec2(-px.x,0.),z)+
       occlusion(vec2(0.,px.y),z)+occlusion(vec2(0.,-px.y),z);
    ao+=.64*(occlusion(px*1.42,z)+occlusion(-px*1.42,z)+
       occlusion(vec2(px.x,-px.y)*1.42,z)+occlusion(vec2(-px.x,px.y)*1.42,z));
  }
  c*=1.-.093*ao;
  float coc=clamp(abs(focus-z)/z*aperture,0.,9.);
  // A screen-space title is already on the focal plane. Do not use
  // the depth of water or grass behind it to blur its fine strokes.
  if(inscription.z>0.) {
    vec2 d=abs(st-inscription.xy)/inscription.zw;
    coc*=smoothstep(.478,.628,max(d.x,d.y));
  }
  if(coc>.62) {
    vec3 total=c;
    float weights=1.;
    vec2 v=vec2(1.,0.);
    for(int i=1;i<13;i++){
      v=mat2(-.73737,.67549,-.67549,-.73737)*v;
      vec2 p=st+texel*v*coc*sqrt(float(i)*.083333);
      vec3 sampleColor=texture2D(src,p).rgb;
      float weight=1.+min(1.5,dot(sampleColor,vec3(.31)));
      total+=sampleColor*weight;
      weights+=weight;
    }
    c=mix(c,total/weights,smoothstep(.62,1.54,coc));
  }
  vec3 bloom=texture2D(b0,st).rgb*.36+texture2D(b1,st).rgb*.41+
    texture2D(b2,st).rgb*.53+texture2D(b3,st).rgb*.65+texture2D(b4,st).rgb*.8;
  c+=bloom*glow;
  c*=exposure*(1.-.54*dot(center,center));
  c=film(c);
  c=mix(vec3(dot(c,vec3(.23,.67,.10))),c,1.095);
  c+=vec3(.004,.009,.024)*(1.-min(c.r,1.));
  if(previousMix>0.){
    vec3 last=texture2D(outgoing,st).rgb;
    float frost=fbm(vec2(st.x*4.51+time*.058,st.y*2.74));
    float band=clamp((frost-.45)*.68+(st.x-.5)*.36,-.4,.4);
    float alpha=smoothstep(0.,1.,previousMix+band*4.*previousMix*(1.-previousMix));
    c=mix(c,last,alpha)+vec3(.009,.019,.029)*4.*alpha*(1.-alpha);
  }
  c+=(hash21(gl_FragCoord.xy)-.5)*.0045;
  gl_FragColor=vec4(c,1.);
}
`;
export function buffer(w, h, hdr = true, hasDepth = false) {
  const rt = new T.WebGLRenderTarget(w, h, {
    type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    format: T.RGBAFormat,
    depthBuffer: hasDepth,
    stencilBuffer: false,
    magFilter: T.LinearFilter,
    minFilter: T.LinearFilter,
  });
  if (hasDepth) rt.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
  return rt;
}
function step(code, uniforms) {
  return shader(uniforms, screenVertex, code, { depthTest: false, depthWrite: false });
}
export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new T.Camera();
    this.pass = noCull(new T.PlaneGeometry(2, 2), null);
    this.source = buffer(1, 1, true, true);
    this.mips = Array.from({ length: 5 }, () => [buffer(1, 1), buffer(1, 1)]);
    this.cut = step(extract, { texel: uniform(new T.Vector2()), src: uniform(null), first: uniform(1) });
    this.filter = step(blur, { dir: uniform(new T.Vector2()), src: uniform(null) });
    this.end = step(composite, {
      texel: uniform(new T.Vector2()),
      clip: uniform(new T.Vector2()),
      src: uniform(this.source.texture),
      depth: uniform(this.source.depthTexture),
      exposure: uniform(1),
      glow: uniform(0.4),
      focus: uniform(10),
      aperture: uniform(0),
      inscription: uniform(new T.Vector4(0, 0, 0, 0)),
      previousMix: uniform(0),
      outgoing: uniform(null),
      time: uniform(0),
      ...Object.fromEntries(this.mips.map(([a], i) => ['b' + i, uniform(a.texture)])),
    });
    this.last = buffer(1, 1, false);
  }
  resize(w, h) {
    this.source.setSize(w, h);
    this.last.setSize(w, h);
    this.end.uniforms.texel.value.set(1 / w, 1 / h);
    for (const [a, b] of this.mips) {
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
      a.setSize(w, h);
      b.setSize(w, h);
    }
  }
  renderPass(material, target) {
    this.pass.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.pass, this.camera);
  }
  draw(world, time, previousMix = 0, target = null) {
    const { renderer, source, end, cut, filter } = this;
    const u = end.uniforms;
    world.animate(time, source.width / source.height);
    // The very first frame of a dissolve still shows only the old
    // picture. Advance the incoming simulation but skip its hidden draw.
    if (previousMix === 1) {
      u.previousMix.value = 1;
      u.outgoing.value = this.last.texture;
      this.renderPass(end, target);
      return;
    }
    if (world.generate) world.generate(renderer);
    if (world.prepass) world.prepass(renderer, source.width, source.height);
    if (world.reflect) world.reflect(renderer, source.width, source.height);
    renderer.setRenderTarget(source);
    renderer.render(world.scene, world.camera);
    let input = source;
    for (const [a, b] of this.mips) {
      cut.uniforms.texel.value.set(1 / input.width, 1 / input.height);
      cut.uniforms.src.value = input.texture;
      cut.uniforms.first.value = Number(input === source);
      this.renderPass(cut, a);
      filter.uniforms.src.value = a.texture;
      filter.uniforms.dir.value.set(1 / a.width, 0);
      this.renderPass(filter, b);
      filter.uniforms.src.value = b.texture;
      filter.uniforms.dir.value.set(0, 1 / a.height);
      this.renderPass(filter, a);
      input = a;
    }
    u.time.value = time;
    u.glow.value = world.bloom;
    u.exposure.value = world.exposure;
    u.clip.value.set(world.camera.near, world.camera.far);
    u.focus.value = world.focus;
    u.aperture.value = world.aperture;
    if (world.letterBox) u.inscription.value.copy(world.letterBox);
    else u.inscription.value.set(0, 0, 0, 0);
    u.previousMix.value = previousMix;
    u.outgoing.value = previousMix > 0 ? this.last.texture : null;
    this.renderPass(end, target);
  }
}
