import * as T from 'three';
import { screenVertex, noiseGLSL } from '../../shaders.js';
import { noCull, shader, uniform } from '../../world.js';
import { tricks, trickNames } from './index.js';
import { Landing } from './landing.js';
import { reserve } from './studio.js';

// Everything a trick can count on. Both pictures are finished, tone mapped
// images of worlds that keep moving. Coordinates: uv is 0..1 over the frame,
// plane(uv) is centred with the short side from -1 to 1, y up.
export const trickGLSL = /* glsl */ `
${noiseGLSL}
uniform sampler2D oldImage,newImage;
uniform vec2 aspect;          // half extents of the frame in plane units
uniform float height;         // pixels on the short side
uniform float q;              // 0..1 through the trick. Exactly the old picture at 0, the new at 1
uniform float age,span;       // seconds since it began, seconds in all
uniform vec4 heroA,heroB;     // x, y, radius, turn of the subjects, in plane units. radius 0 = none
uniform vec3 shapeA,shapeB;    // xx, yy, xy of the matrix that squashes that circle into its true ellipse
uniform vec4 pathA,pathB,pulse,motif;   // the learned path. pulse = bass, mid, treble, hit
uniform float turn,hand,salt;
uniform float calm;             // 1 for people who asked for less motion
uniform vec4 chime;             // where the landing is felt, seconds since, strength
const float pi=3.14159265359,tau=6.28318530718;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float gauss(float v){return exp(-v*v);}
float ramp(float a,float b,float x){return smoothstep(a,b,x);}
vec2 plane(vec2 uv){return (uv*2.-1.)*aspect;}
vec2 frame(vec2 p){return .5+.5*p/aspect;}
bool within(vec2 uv){return uv.x>=0.&&uv.y>=0.&&uv.x<=1.&&uv.y<=1.;}
vec3 was(vec2 uv){return textureLod(oldImage,clamp(uv,0.,1.),0.).rgb;}
vec3 will(vec2 uv){return textureLod(newImage,clamp(uv,0.,1.),0.).rgb;}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`;
const landGLSL = /* glsl */ `
// The landing. Once the new picture is whole, a beat runs outward through it
// and its own lights answer. Any final fragment shader may pass its color
// through here. It does nothing at other times.
vec3 land(vec3 c){
  if(chime.w<=0.)return c;
  vec2 p=plane(gl_FragCoord.xy/(height*aspect));
  float r=length(p-chime.xy)-3.1*chime.z;
  float ring=gauss(r*7.)+.35*exp(-max(-r,0.)*2.4)*step(r,0.);
  c+=(1.-c)*c*ring*chime.w*.62;
  return c+(1.-c)*gauss(r*26.)*chime.w*.07*(.4+c);
}
`;

// People who ask for less motion get only the tricks marked `calm`, and those
// then move less (pass.calm).
const less = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const flat = { depthTest: false, depthWrite: false };

export class Tricks {
  constructor(renderer, camera) {
    this.renderer = renderer;
    this.camera = camera;
    this.built = new Map();
    this.u = {
      oldImage: uniform(null),
      newImage: uniform(null),
      aspect: uniform(new T.Vector2()),
      height: uniform(1),
      q: uniform(0),
      age: uniform(0),
      span: uniform(1),
      heroA: uniform(new T.Vector4()),
      heroB: uniform(new T.Vector4()),
      shapeA: uniform(new T.Vector3(1, 1, 0)),
      shapeB: uniform(new T.Vector3(1, 1, 0)),
      pathA: uniform(new T.Vector4()),
      pathB: uniform(new T.Vector4()),
      pulse: uniform(new T.Vector4()),
      motif: uniform(new T.Vector4()),
      turn: uniform(0),
      hand: uniform(1),
      salt: uniform(0),
      chime: uniform(new T.Vector4()),
      calm: uniform(0),
    };
    this.landing = new Landing();
  }
  // What a trick builds with. Anything made here is compiled ahead of time
  // and released with the renderer.
  kit() {
    const { renderer, camera, u } = this;
    const owned = [],
      scenes = [];
    const kit = {
      T,
      renderer,
      camera,
      u,
      owned,
      scenes,
      // A target of its own. Options go to three's WebGLRenderTarget.
      buffer(w, h, options = {}) {
        const target = new T.WebGLRenderTarget(w, h, {
          depthBuffer: false,
          stencilBuffer: false,
          generateMipmaps: false,
          ...options,
        });
        owned.push(target);
        return target;
      },
      // One pass over the whole frame. `fragment` defines void main() and
      // reads `varying vec2 st`. Returns draw(target), null for the screen.
      pass(fragment, uniforms = {}, options = {}) {
        const all = { ...u, ...uniforms };
        const material = shader(all, screenVertex, trickGLSL + landGLSL + 'varying vec2 st;\n' + fragment, {
          ...flat,
          ...options,
        });
        const scene = new T.Scene();
        scene.add(noCull(new T.PlaneGeometry(2, 2), material));
        scenes.push(scene);
        const draw = (target = null) => {
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
        };
        draw.uniforms = all;
        return draw;
      },
      // Your own geometry with your own shaders. The vertex shader writes
      // gl_Position itself. Pass { depth: true } to sort by depth.
      mesh(geometry, vertex, fragment, uniforms = {}, { depth = false, ...options } = {}) {
        const all = { ...u, ...uniforms };
        const material = shader(all, trickGLSL + vertex, trickGLSL + landGLSL + fragment, {
          ...(depth ? {} : flat),
          side: T.DoubleSide,
          ...options,
        });
        const scene = new T.Scene();
        scene.add(noCull(geometry, material));
        scenes.push(scene);
        const draw = (target = null) => {
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
        };
        draw.uniforms = all;
        return draw;
      },
    };
    return kit;
  }
  build(name) {
    if (!this.built.has(name)) {
      const kit = this.kit();
      const entry = { kit, ready: false, paint: tricks[name].make(kit) };
      this.built.set(name, entry);
    }
    return this.built.get(name);
  }
  // Make the first use of a trick as light as the second. Link its programs
  // while nothing is waiting for them, once for the screen and once for its own
  // buffers, which have another color space and so are other programs to three.
  // Then play one tiny frame of it out of sight: that uploads its geometry, and
  // the driver finishes what it has put off until the first draw.
  async prime(name) {
    if (this.built.get(name)?.ready) return;
    const { renderer, camera } = this;
    const entry = this.build(name);
    this.dummy ??= [0, 1, 2].map(() => new T.WebGLRenderTarget(16, 9, { depthBuffer: false }));
    // One program at a time, so that no single moment is long.
    for (const target of [this.dummy[2], null])
      for (const scene of entry.kit.scenes) {
        if (this.closed) return;
        const saved = renderer.getRenderTarget();
        let link;
        try {
          renderer.setRenderTarget(target);
          link = renderer.compileAsync(scene, camera);
        } finally {
          renderer.setRenderTarget(saved);
        }
        await link;
      }
    if (this.closed) return;
    this.rehearse(name);
    entry.ready = true;
  }
  rehearse(name) {
    const { renderer } = this;
    const saved = renderer.getRenderTarget();
    const [prev, next, target] = this.dummy;
    const hero = [0, 0, 0.5, 0, 1, 1, 0];
    const pass = {
      trick: name,
      q: 0.5,
      age: 2,
      duration: 4,
      heroes: [hero, hero],
      controls: new Float32Array(8),
      motif: new Float32Array(4),
      sound: new Float32Array(4),
      turn: 0,
      hand: 1,
      salt: 1,
      serial: -1,
    };
    try {
      this.paint(prev, next, pass, target);
    } finally {
      renderer.setRenderTarget(saved);
    }
  }
  // The large picture that the solid tricks share, at the size of the show.
  reserve(name, { width, height }) {
    reserve(this.build(name).kit, width, height);
  }
  ready(name) {
    if (less?.matches && !tricks[name].calm) return false;
    return MIDWINTER_QA || Boolean(this.built.get(name)?.ready);
  }
  paint(prev, next, pass, target) {
    const { u, renderer } = this;
    const entry = this.build(pass.trick),
      { pace } = tricks[pass.trick];
    if (pace) pass = { ...pass, q: pace(pass.q) };
    const short = Math.min(next.width, next.height);
    u.oldImage.value = prev.texture;
    u.newImage.value = next.texture;
    u.aspect.value.set(next.width / short, next.height / short);
    u.height.value = short;
    u.q.value = pass.q;
    u.age.value = pass.age;
    u.span.value = pass.duration;
    for (const [i, key] of ['heroA', 'heroB'].entries())
      if (pass.heroes?.[i]) {
        u[key].value.fromArray(pass.heroes[i]);
        u[i ? 'shapeB' : 'shapeA'].value.fromArray(pass.heroes[i], 4);
      } else u[key].value.set(0, 0, 0, 0);
    u.pathA.value.fromArray(pass.controls);
    u.pathB.value.fromArray(pass.controls, 4);
    u.motif.value.fromArray(pass.motif);
    u.pulse.value.fromArray(pass.sound);
    u.turn.value = pass.turn;
    u.hand.value = pass.hand;
    u.salt.value = pass.salt;
    const first = entry.serial !== pass.serial;
    entry.serial = pass.serial;
    pass.calm = Boolean(less?.matches);
    u.calm.value = Number(pass.calm);
    this.landing.listen(pass, first, u.chime.value);
    const auto = renderer.autoClear;
    try {
      entry.paint({ prev, next, pass, target, first });
    } finally {
      renderer.autoClear = auto;
    }
  }
  dispose() {
    for (const { kit } of this.built.values()) {
      for (const thing of kit.owned) thing.dispose();
      for (const scene of kit.scenes)
        scene.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
    }
    this.dummy?.forEach((target) => target.dispose());
    this.built.clear();
    this.closed = true;
  }
}
export { trickNames };
