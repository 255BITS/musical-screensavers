// Linear HDR composition. Five progressively wider glow bands preserve
// tiny bulbs at television distance. One final pass handles tone, contact
// shading and focus before the two pictures enter the transition shader.
import * as T from 'three';
import { conductionGLSL } from './radio/conduction.js';
import { noiseGLSL, screenVertex } from './shaders.js';
import { Projection } from './transitions/gl.js';
import { Tricks } from './transitions/tricks/engine.js';
import { uniform, shader, noCull } from './world.js';
import { meter } from './transport/light.js';
import { Melts, meltGLSL, meltTime, progress } from './melt.js';
// A glow band is positive radiance. Round once before storing in the
// 11/11/10-bit buffers. Some drivers truncate on every write, losing
// brightness (especially blue) over the fifteen downsample and blur passes.
// Keep the six red and green mantissa bits and five blue bits. Bias
// half-way values toward the even neighbor to avoid accumulating error.
const storeRadiance = /* glsl */ `
vec4 storeRadiance(vec3 rgb){
  uvec3 n=floatBitsToUint(max(vec3(0.),rgb));
  const uvec3 drop=uvec3(17u,17u,18u);
  const uvec3 mask=(uvec3(1u)<<drop)-1u;
  n+=(mask>>1u)+((n>>drop)&1u);
  return vec4(uintBitsToFloat(n&~mask),1.);
}
`;
const extract = /* glsl */ `
${storeRadiance}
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
  gl_FragColor=storeRadiance(c);
}
`;
const blur = /* glsl */ `
${storeRadiance}
varying vec2 st;
uniform vec2 dir;
uniform sampler2D src;
void main(){
  vec3 c=texture2D(src,st).rgb*.227027;
  c+=.3162162*(texture2D(src,st+dir*1.384615).rgb+texture2D(src,st-dir*1.384615).rgb);
  c+=.0702703*(texture2D(src,st+dir*3.230769).rgb+texture2D(src,st-dir*3.230769).rgb);
  gl_FragColor=storeRadiance(c);
}
`;
const composite = /* glsl */ `
varying vec2 st;
uniform sampler2D src, depth, b0,b1,b2,b3,b4;
uniform float exposure, glow, focus, aperture;
uniform vec2 texel, clip;
uniform vec4 inscription, lens, response, bodyLens, drag;
vec2 sceneUV;
${conductionGLSL}
${meltGLSL}
// Refract the entire local light field, including bloom and depth. The
// offscreen exposure meter bypasses this, avoiding a feedback loop.
vec2 refractAt(vec2 uv,vec4 lens,vec4 response){
  if(lens.w<=0.)return uv;
  vec2 aspect=vec2(texel.y/texel.x,1.);
  vec2 d=(uv-lens.xy)*aspect;
  if(dot(d,d)>lens.z*lens.z*2.1)return uv;
  float c=cos(response.y),s=sin(response.y);
  mat2 axes=mat2(c,s,-s,c);
  vec2 p=(d*axes)/vec2(1.,response.x);
  float r=length(p);
  float edge=(r/lens.z-1.)/response.w;
  float power=1.-smoothstep(0.,1.,abs(edge));
  vec2 dir=p/max(0.001,r);
  vec2 normal=normalize(vec2(dir.x,dir.y/response.x)+vec2(0.0001));
  vec2 turn=vec2(-normal.y,normal.x);
  vec2 offset=(normal*(1.-.69*abs(response.z))+turn*response.z)*power;
  if(inscription.z>0.){
    vec2 gap=abs(uv-inscription.xy)/inscription.zw;
    offset*=smoothstep(.51,.91,max(gap.x,gap.y));
  }
  return uv+axes*offset*min(lens.w,.28*lens.z*response.w*response.x)/aspect;
}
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
  float h=(z-linearZ(sceneUV+dir))/z;
  return smoothstep(.002,.021,h)*(1.-smoothstep(.03,.19,h));
}
void main(){
  vec2 center=st-.5;
  sceneUV=refractAt(refractAt(st,lens,response),bodyLens,drag);
  sceneUV=meltInto(sceneUV);
  float z=linearZ(sceneUV);
  vec3 c=texture2D(src,sceneUV).rgb;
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
      vec2 p=sceneUV+texel*v*coc*sqrt(float(i)*.083333);
      vec3 sampleColor=texture2D(src,p).rgb;
      float weight=1.+min(1.5,dot(sampleColor,vec3(.31)));
      total+=sampleColor*weight;
      weights+=weight;
    }
    c=mix(c,total/weights,smoothstep(.62,1.54,coc));
  }
  vec3 bloom=texture2D(b0,sceneUV).rgb*.36+texture2D(b1,sceneUV).rgb*.41+
    texture2D(b2,sceneUV).rgb*.53+texture2D(b3,sceneUV).rgb*.65+texture2D(b4,sceneUV).rgb*.8;
  c+=bloom*glow;
  c*=exposure*(1.-.54*dot(center,center));
  c=film(c);
  c=mix(vec3(dot(c,vec3(.23,.67,.10))),c,1.095);
  if(sounding>0.)c=conduct(c,bloom);
  c+=vec3(.004,.009,.024)*(1.-min(c.r,1.));
  c=meltFrom(c,st);
  c+=(hash21(gl_FragCoord.xy)-.5)*.0045;
  gl_FragColor=vec4(c,1.);
}
`;
export function buffer(w, h, hdr = true, hasDepth = false) {
  // Only bloom uses packed RGB. Keep the scene and its reflection
  // in RGBA16F for blending, negative values and fine color gradients.
  const packed = hdr && !hasDepth;
  const rt = new T.WebGLRenderTarget(w, h, {
    type: packed ? T.UnsignedInt101111Type : hdr ? T.HalfFloatType : T.UnsignedByteType,
    format: packed ? T.RGBFormat : T.RGBAFormat,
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
// The scene, and those that a world only draws into pictures of its own.
export const stages = (world) => [world.scene, ...(world.offstage ?? [])];
export class Pipeline {
  constructor(renderer, lens) {
    this.lens = lens;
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
      voices: uniform(null),
      soundboard: uniform(null),
      sounding: uniform(0),
      src: uniform(this.source.texture),
      depth: uniform(this.source.depthTexture),
      exposure: uniform(1),
      glow: uniform(0.4),
      focus: uniform(10),
      aperture: uniform(0),
      lens: uniform(new T.Vector4(0, 0, 0, 0)),
      response: uniform(new T.Vector4(1, 0, 0, 1)),
      bodyLens: uniform(new T.Vector4(0, 0, 0, 0)),
      drag: uniform(new T.Vector4(1, 0, 0, 1)),
      inscription: uniform(new T.Vector4(0, 0, 0, 0)),
      held: uniform(null),
      melt: uniform(new T.Vector4(0, 0, 0, 1)),
      ...Object.fromEntries(this.mips.map(([a], i) => ['b' + i, uniform(a.texture)])),
    });
    this.melts = new Melts();
    // One texel, for as long as nothing melts.
    this.none = buffer(1, 1, false);
    this.end.uniforms.held.value = this.none.texture;
    this.last = buffer(1, 1, false);
    this.front = buffer(1, 1, false);
    this.crossing = new Projection();
    this.tricks = new Tricks(renderer, this.camera);
  }
  resize(w, h) {
    this.shown = null;
    this.source.setSize(w, h);
    // The old picture can be a frozen calendar frame. Keep it alive across
    // a resize and change its dimensions only before writing it again.
    this.front.setSize(w, h);
    this.end.uniforms.texel.value.set(1 / w, 1 / h);
    for (const [a, b] of this.mips) {
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
      a.setSize(w, h);
      b.setSize(w, h);
    }
  }
  // Allocate both images before the first crossing. Three also needs the
  // offscreen variant of the final tone-map program for these targets.
  prime() {
    const { renderer, camera, front, last, crossing } = this;
    const saved = renderer.getRenderTarget();
    try {
      if (last.width === 1) last.setSize(front.width, front.height);
      renderer.initRenderTarget(last);
      renderer.initTexture(crossing.map);
      renderer.setRenderTarget(front);
      this.pass.material = this.end;
      renderer.compile(this.pass, camera);
      renderer.setRenderTarget(null);
      renderer.compile(crossing.scene, camera);
      this.warming = true;
    } finally {
      renderer.setRenderTarget(saved);
    }
  }
  // Upload at the opening pose or the first invisible frame. Limit
  // fragment work to a tiny viewport. The following draw repaints the
  // shared HDR target at its full size before anything reaches the TV.
  upload(world, time = 0) {
    const { renderer, source } = this;
    const { width, height } = source;
    const saved = renderer.getRenderTarget();
    try {
      world.animate(time, width / height);
      world.generate?.(renderer);
      world.prepass?.(renderer, width, height);
      source.viewport.set(0, 0, 8, 8);
      source.scissor.set(0, 0, 8, 8);
      source.scissorTest = true;
      renderer.setRenderTarget(source);
      renderer.render(world.scene, world.camera);
    } finally {
      source.viewport.set(0, 0, width, height);
      source.scissor.set(0, 0, width, height);
      source.scissorTest = false;
      renderer.setRenderTarget(saved);
    }
  }
  // The same, but one thing in the scene at a time, with a pause after each.
  // Whatever is hidden now is included, so that it can appear without a halt.
  // A scene that picks its words on the first frame has to be left `untouched`.
  *uploads(world, untouched = false) {
    const { renderer, source } = this;
    const things = [];
    if (!untouched) world.animate(0, source.width / source.height);
    yield;
    world.generate?.(renderer);
    yield;
    for (const scene of stages(world))
      scene.traverse((o) => {
        if (o.material && o.geometry) things.push(o);
      });
    const { camera } = world;
    for (const thing of things) {
      const { width, height } = source;
      const saved = renderer.getRenderTarget(),
        { visible, frustumCulled } = thing,
        { mask } = camera.layers;
      try {
        thing.visible = true;
        thing.frustumCulled = false;
        camera.layers.enableAll();
        source.viewport.set(0, 0, 8, 8);
        source.scissor.set(0, 0, 8, 8);
        source.scissorTest = true;
        renderer.setRenderTarget(source);
        renderer.render(thing, camera);
      } finally {
        Object.assign(thing, { visible, frustumCulled });
        camera.layers.mask = mask;
        source.viewport.set(0, 0, width, height);
        source.scissor.set(0, 0, width, height);
        source.scissorTest = false;
        renderer.setRenderTarget(saved);
      }
      yield;
    }
    if (untouched) return;
    this.upload(world);
  }
  // Every pass of a trick once, in a corner that the next picture covers.
  *rehearse(name) {
    const { renderer, camera } = this;
    for (const scene of this.tricks.build(name).kit.scenes) {
      const saved = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(null);
        renderer.setScissor(0, 0, 8, 8);
        renderer.setScissorTest(true);
        renderer.render(scene, camera);
      } finally {
        renderer.setScissorTest(false);
        renderer.setScissor(0, 0, this.front.width, this.front.height);
        renderer.setRenderTarget(saved);
      }
      yield;
    }
    this.tricks.reserve(name, this.front);
  }
  // Compilation alone leaves vertex uploads, the offscreen tone-map
  // variant and some driver work until the first draw. Exercise them in
  // a small area immediately before the current view repaints the screen.
  primeDraw() {
    const { renderer, front, last, camera, crossing } = this;
    this.warming = false;
    front.viewport.set(0, 0, 8, 8);
    try {
      this.renderPass(this.end, front);
      renderer.setRenderTarget(null);
      renderer.setScissor(0, 0, 8, 8);
      renderer.setScissorTest(true);
      crossing.paint(
        renderer,
        camera,
        last,
        front,
        {
          // Reuse the resident particle lanes during the warm-up draw.
          controls: [0.5, 0, 0, 0, 0, 0, 0, 0],
          sound: [0, 0, 0, 0],
          motif: [0, 0, 0, 0],
          turn: 0,
          hand: 1,
          salt: 0,
          choice: 0,
        },
        null
      );
    } finally {
      renderer.setScissorTest(false);
      renderer.setScissor(0, 0, front.width, front.height);
      front.viewport.set(0, 0, front.width, front.height);
    }
  }
  renderPass(material, target) {
    this.pass.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.pass, this.camera);
  }
  // A paired player samples the current exposure at low resolution.
  // Reuse the tone map, including bloom and focus. A single outstanding
  // pixel buffer keeps the GPU queue moving during a long draw.
  light() {
    const { renderer } = this;
    const field = (this.field ??= buffer(128, 72, false));
    const rgba = (this.lightPixels ??= new Uint8Array(128 * 72 * 4));
    const saved = renderer.getRenderTarget();
    try {
      this.renderPass(this.end, field);
      // Offline QA can step a whole movie in one task, without giving
      // fences or timers a turn. Use the same pixels for a seek.
      if (MIDWINTER_QA) {
        renderer.readRenderTargetPixels(field, 0, 0, 128, 72, rgba);
        return meter(rgba, true);
      }
      const done = renderer.readRenderTargetPixelsAsync(field, 0, 0, 128, 72, rgba);
      const gl = renderer.getContext();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      return done.then((pixels) => meter(pixels, true));
    } finally {
      renderer.setRenderTarget(saved);
    }
  }
  // Midnight can arrive in the middle of a Christmas transition.
  // Keep that composition intact while removing the outgoing date.
  hold(world, time, crossing) {
    world.ending = true;
    if (!crossing) {
      this.draw(world, time, null, this.last);
      return;
    }
    const frame = buffer(this.source.width, this.source.height, false);
    this.draw(world, time, crossing, frame);
    this.last.dispose();
    this.last = frame;
    this.shown = null;
  }
  // Begin or continue the melt between two shots of this world. The last
  // picture is still there: in the target it was painted to, or, if that was
  // the screen, in the linear light that it was made from.
  melting(world, time) {
    const { melts, source, end } = this,
      state = melts.of(world),
      u = end.uniforms;
    const dt = Math.max(0, time - (state.time ?? time));
    state.time = time;
    state.age += dt;
    const leapt = state.leap.see(world.camera, world.focus, dt);
    const asked = world.melting ?? (leapt ? meltTime : 0);
    world.melting = null;
    if (asked) {
      if (MIDWINTER_QA) (window.melts ??= []).push(time.toFixed(2) + (leapt ? '*' : ''));
      const { shown } = this;
      const make = () => buffer(1, 1, false);
      let from = null;
      if (shown?.last === world) {
        from = this.last;
        this.last = melts.take(source.width, source.height, make);
        melts.live.delete(this.last);
        melts.live.add(from);
      } else if (shown?.front === world) {
        from = this.front;
        this.front = melts.take(source.width, source.height, make);
        melts.live.delete(this.front);
        melts.live.add(from);
      } else if (shown?.source === world) {
        from = melts.take(source.width, source.height, make);
        u.melt.value.copy(shown.melt);
        u.held.value = (shown.melt.x ? state.from : this.none).texture;
        [u.sounding.value, u.lens.value.w, u.bodyLens.value.w] = shown.extra;
        this.renderPass(end, from);
        u.sounding.value = u.lens.value.w = u.bodyLens.value.w = 0;
      }
      if (from) {
        melts.give(state.from);
        Object.assign(state, { from, age: 0, length: asked, salt: (++state.count * 2.4) % 6.28 });
      }
    }
    state.now = state.from ? progress(state.age, state.length) : 0;
    if (state.from && state.age >= state.length) {
      melts.give(state.from);
      state.from = null;
      state.now = 0;
    } else if (state.from) state.now = Math.max(1e-4, state.now);
    return state;
  }
  forget(world) {
    this.melts.forget(world);
    const { shown } = this;
    for (const key of ['source', 'last', 'front']) if (shown?.[key] === world) shown[key] = null;
  }
  remember(world, target) {
    const shown = (this.shown ??= { melt: new T.Vector4() });
    shown.source = world;
    const { melt, sounding, lens, bodyLens } = this.end.uniforms;
    shown.melt.copy(melt.value);
    shown.extra = [sounding.value, lens.value.w, bodyLens.value.w];
    for (const key of ['last', 'front']) {
      if (target === this[key]) shown[key] = world;
      else if (shown[key] === world) shown[key] = null;
    }
  }
  draw(world, time, crossing = null, target = null) {
    const { renderer, source, end, cut, filter } = this;
    const u = end.uniforms;
    world.animate(time, source.width / source.height);
    const toLast = target && target === this.last;
    const melt = this.melting(world, time);
    // The old one may have been put aside.
    if (toLast) target = this.last;
    if (target === this.last) this.last.setSize(source.width, source.height);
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
    u.glow.value = world.bloom;
    u.exposure.value = world.exposure;
    u.clip.value.set(world.camera.near, world.camera.far);
    u.focus.value = world.focus;
    u.aperture.value = world.aperture;
    if (world.letterBox) u.inscription.value.copy(world.letterBox);
    else u.inscription.value.set(0, 0, 0, 0);
    if (this.warming && !target && !crossing) this.primeDraw();
    this.lens?.read(u.lens.value, u.response.value, u.bodyLens.value, u.drag.value);
    this.music?.bind(world, u);
    u.melt.value.set(melt.now, melt.salt ?? 0, world.foresight?.calm ? 1 : 0, source.width / source.height);
    u.held.value = (melt.now ? melt.from : this.none).texture;
    this.renderPass(end, crossing ? this.front : target);
    u.held.value = this.none.texture;
    this.remember(world, crossing ? this.front : target);
    u.sounding.value = 0;
    u.lens.value.w = u.bodyLens.value.w = 0;
    if (crossing?.trick) this.tricks.paint(this.last, this.front, crossing, target);
    else if (crossing)
      this.crossing.paint(renderer, this.camera, this.last, this.front, crossing, target, this.music?.strip);
  }
}
