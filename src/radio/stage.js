import * as T from 'three';
import { world, uniform, color, shader, billboards, additive, noCull } from '../world.js';
import { random, clamp, mix, TAU } from '../random.js';
import { Movement } from '../holidays/direction.js';
import { noiseGLSL, accents } from '../shaders.js';
import { fieldsGLSL } from '../neural.js';
import { strikesGLSL } from './conduction.js';
import { pieces } from './catalog.js';
import { controls } from './response.js';
import { Motion } from './motion.js';
import { Spectrum } from './meter.js';

export function studio(models, seed, name, options = {}) {
  const [, a, b, c] = pieces[name];
  const w = world(models, {
    sky: 0xacc6fe,
    fill: 0x442461,
    light: 0xffdaa5,
    dir: [-0.43, 0.85, 0.38],
    fog: 0x0c1229,
    fade: [18, 45],
    ...options,
    fields: { [a]: 16, [b]: 8, [c]: 8 },
    seed,
  });
  const rng = (w.rng = random(seed ^ 0x6b1c21));
  const meter = (w.meter = new Spectrum(models.nets, seed));
  w.musicActivity = 0;
  const action = new Movement(models.nets[name], seed, models.arrival);
  const motion = (w.movement = new Motion(name, action, meter));
  const u = w.uniforms;
  // Each studio samples its own trained arrangement for geometry, colors
  // and the initial lens. Use later phrases to perform within that layout.
  w.design = action.pose.slice();
  w.sample = (i, blend = 0.19) => models.nets[[a, b, c][i]].sample(rng, blend);
  w.time = 0;
  w.bloom = options.bloom ?? 0.117;
  w.exposure = options.exposure ?? 0.97;
  for (const key of controls) u[key] = uniform(motion.response[key]);
  u.glintHit = uniform(new T.Vector4());
  u.foretold = uniform(new T.Vector4());
  u.manner = uniform(new T.Vector4());
  u.pause = uniform(new T.Vector4());
  let warp = 0,
    warped = 0;
  Object.assign(u, {
    field1: u[a + 'Row'],
    field2: u[b + 'Row'],
    field3: u[c + 'Row'],
    villageRow: u[a + 'Row'],
    tone: uniform(new T.Vector4()),
    movement: uniform(new T.Vector4()),
    lens: uniform(new T.Vector4()),
    spectrum: uniform(motion.resonance),
    lightLevel: uniform(meter.lightLevel),
    lightBands: uniform(meter.lightBands),
    pluck: uniform(meter.plucks.values),
    swift: uniform(0),
    travel: uniform(0),
    lift: uniform(0),
    pitch: uniform(0.5),
    salt: uniform(rng() * 193.31),
    dye: uniform([color(0x69e9fa), color(0xed5d78), color(0xffcb63)]),
  });
  let pigment;
  w.palette = (...sets) => {
    const v = w.design;
    const chosen =
      sets[
        Math.floor(sets.length * clamp(0.5 + 0.324 * v[10] + 0.257 * v[5] + 0.287 * (rng() - 0.5), 0, 0.9999))
      ];
    pigment = chosen.map((c) => color(c));
    u.dye.value = pigment.map((c) => c.clone());
    return chosen;
  };
  w.simulations.push((dt, air) => {
    motion.capture();
    meter.step(dt, air);
    w.musicActivity = meter.activity;
    action.step(dt, air);
    // Held breath: the whole set slows down, and catches up on the stroke.
    // A silence slows it to a quarter, and never further.
    const [gather, release] = w.foresight.signal,
      [, still, wake] = w.foresight.pause;
    warped = warp;
    const slow = Math.max(0.6 * Math.min(1, gather), 0.75 * still);
    if (!w.foresight.calm) warp += motion.rate * dt * (0.75 * Math.min(1.5, release + wake) - slow);
  });
  w.updates.push((_, fraction) => {
    motion.read(fraction);
    u.glintHit.value.fromArray(meter.glints.values).multiplyScalar(0.058 + 0.21 * w.stroke.spark);
    const v = motion.pose;
    const { tideIn, tideOut } = motion.response;
    // A phrase advances through the material. Work from the original
    // palette each time, so a sustained chord cannot accumulate exposure.
    if (pigment)
      for (let i = 0; i < 3; i++) {
        const wash = 0.092 * tideIn[i] + 0.117 * tideOut[(i + 1) % 3] + w.foresight.manner[3];
        const neighbor = (i + (wash > 0 ? 1 : 2)) % 3;
        u.dye.value[i].copy(pigment[i]).lerp(pigment[neighbor], Math.abs(wash));
      }
    u.movement.value.fromArray(v, 8);
    u.movement.value.x += 0.12 * tideIn[0] - 0.07 * tideOut[2];
    u.movement.value.y += 0.13 * tideIn[2] + 0.084 * tideOut[0];
    u.movement.value.z += 0.09 * tideOut[1];
    u.movement.value.w += 0.14 * tideOut[3];
    u.lens.value.fromArray(v, 4);
    u.tone.value.set(motion.low, motion.mid, motion.high, motion.drive);
    u.lift.value = motion.lift;
    // Reduced motion keeps the timing and a third of the size.
    const { signal, manner, pause, calm } = w.foresight;
    u.pause.value.fromArray(pause).multiplyScalar(calm ? 0.3 : 1);
    u.foretold.value.fromArray(signal).multiplyScalar(calm ? 0.3 : 1);
    u.manner.value.fromArray(manner).multiplyScalar(calm ? 0.3 : 1);
    u.swift.value = w.time = motion.time + mix(warped, warp, fraction);
    u.travel.value = motion.travel;
    u.pitch.value = motion.centroid;
  });
  w.view = (eye, at, fov = 41, fit = 1.27) => {
    const expand = Math.max(1, fit / w.camera.aspect);
    const angle = (720 / TAU) * Math.atan(expand * Math.tan((fov * TAU) / 720));
    const { x: gather, w: glow } = u.foretold.value;
    // Closer while it waits or listens, wider after a grand moment.
    const open = (w.foresight.landedGrand ? 0.08 : 0.05) * glow - 0.055 * gather - 0.035 * u.pause.value.y;
    w.look(eye, at, clamp(angle * (1 + open), 16, 97));
    w.focus = w.camera.position.distanceTo(new T.Vector3(...at));
    w.aperture = 0;
  };
  return w;
}

// Places in the set where a song title can sit (transport/cue.js, perch).
// Each returns a function of k = 0..1, left to right on the screen, giving
// the foot and the head of a letter in world space.
export function linePerch(from, to, up) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to),
    rise = new T.Vector3(...up);
  const foot = new T.Vector3(),
    head = new T.Vector3();
  return (k) => [foot.lerpVectors(a, b, k), head.copy(foot).add(rise)];
}
// Flat on a horizontal disc: feet on one radius, heads on a smaller one.
// The arc always faces the camera, so the words never read upside down.
export function arcPerch(w, [x, y, z], feet, heads, span = 2.4) {
  const foot = new T.Vector3(),
    head = new T.Vector3();
  return (k) => {
    const { position } = w.camera;
    const a = Math.atan2(position.z - z, position.x - x) + span * (0.5 - k);
    foot.set(x + feet * Math.cos(a), y, z + feet * Math.sin(a));
    head.set(x + heads * Math.cos(a), y, z + heads * Math.sin(a));
    return [foot, head];
  };
}

export const stageGLSL = /* glsl */ `
${noiseGLSL}
${fieldsGLSL}
${strikesGLSL}
${accents}
uniform int field1,field2,field3;
uniform float clock,swift,lift,travel,salt,pitch;
uniform float spectrum[12],pluck[12];
uniform vec4 tone,lens,movement,sound;
// Downbeat: bass, body, detail, attack / direction, shear, split, rebound.
// Afterglow: temperature, twist, focus, stretch / tilt, color, depth, trail.
uniform vec4 punch,inflect,wash,reverb,lightLevel;
uniform float lightBands[12];
// Legato follows the moving weight of a phrase. Spark keeps the initial
// attack for small highlights even as a larger surface catches up.
uniform vec4 mass,lean,glintHit,tideIn,tideOut;
// See foresight.js. gather, release, familiar, afterglow / coil, hush, reach, tinge
uniform vec4 foretold,manner;
// The silences: ebb, still, wake, nod
uniform vec4 pause;
uniform vec3 dye[3];
const float pi=3.14159265359,tau=6.28318530718;
mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
// Tension in a resonating body. The strongest voice drives its own
// axis and puts a smaller load on the others, even between strokes.
// Motion has already blended the short attack with the slower mass.
vec3 strain(){return .44*punch.xyz+.18*(punch.yzx+punch.zxy)+.2*punch.www+vec3(.3*foretold.y-.12*foretold.x);}
float beat(int n){return spectrum[n%12];}
float lightBand(int n){return lightBands[n%12];}
vec3 ramp(float x,float weight){
  x+=weight*(.086*wash.x+.044*reverb.y+.046*tideIn.w-.031*tideOut.y);
  return mix(mix(dye[0],dye[1],smoothstep(.0,.55,x)),dye[2],smoothstep(.47,1.,x));
}
vec3 ramp(float x){return ramp(x,1.);}
float bell(float x){return exp(-x*x);}
float falloff(float t){return smoothstep(0.,.11,t)*(1.-smoothstep(.86,1.,t));}
`;

// Sample three different neural fields in one vertex. Endpoints renew in
// staggered groups. The stable index also provides a fixed particle ID.
const attributes = /* glsl */ `
${stageGLSL}
vec4 A,B,C,D,E,F;
float id;
int idx;
// A school, a wing or a bell needs a common frame. Looking up that
// frame must leave the individual strand's ID and its musical lane intact.
void readFields(int i){
  ivec2 a=fieldCell(field1,i&2047);
  ivec2 b=fieldCell(field2,(i*137)&1023);
  ivec2 c=fieldCell(field3,(i*43)&1023);
  A=texelFetch(neuralA,a,0); B=texelFetch(neuralB,a,0);
  C=texelFetch(neuralA,b,0); D=texelFetch(neuralB,b,0);
  E=texelFetch(neuralA,c,0); F=texelFetch(neuralB,c,0);
}
void decode(int i){
  idx=i; id=float(i);
  readFields(i);
}
`;

export function backdrop(w, fragment) {
  // Unproject rays for a camera that can actually move through the set.
  const vert = /* glsl */ `
    varying vec3 direction;
    varying vec2 xy;
    void main(){
      xy=position.xy*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.);
      vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
      direction=transpose(mat3(viewMatrix))*v.xyz;
      gl_Position=vec4(position.xy,1.,1.);
    }
  `;
  const frag = /* glsl */ `
    ${stageGLSL}
    varying vec2 xy;
    varying vec3 direction;
    ${fragment}
    void main(){
      gl_FragColor=vec4(max(sky(normalize(direction),xy),vec3(0.)),1.);
    }
  `;
  const m = shader(w.uniforms, vert, frag, { depthWrite: false });
  const o = noCull(new T.PlaneGeometry(2, 2), m, -100);
  w.scene.add(o);
  return o;
}

// World-space particles with shaped, antialiased kernels. The vertex body
// supplies a center, radius, aspect and color in linear light.
export function scatter(w, n, body, options = {}) {
  const {
    glow = true,
    points = false,
    code = '',
    order = 5,
    fragment = `
    float r2=dot(st,st);
    float intensity=exp(-r2*8.3)+.099*exp(-r2*2.6);
    gl_FragColor=vec4(paint,intensity*alpha);
  `,
  } = options;
  const vert = /* glsl */ `
    ${attributes}
    ${points ? 'uniform float targetHeight;' : 'varying vec2 st;'}
    varying vec3 paint;
    varying float alpha;
    ${code}
    void main(){
      decode(${points ? 'gl_VertexID' : 'gl_InstanceID'});
      float u=(id+.5)/${n}.;
      vec3 p=vec3(0.);
      vec2 shape=vec2(1.);
      float size=.035, angle=0.;
      paint=vec3(1.);
      alpha=1.;
      ${body}
      vec4 eye=modelViewMatrix*vec4(p,1.);
      ${
        points
          ? `
        gl_PointSize=max(1.,size*projectionMatrix[1][1]*targetHeight/max(.01,-eye.z));
      `
          : `
        st=position.xy;
        eye.xy+=turn(angle)*(st*shape)*size;
      `
      }
      gl_Position=projectionMatrix*eye;
    }
  `;
  const frag = /* glsl */ `
    ${points ? '' : 'varying vec2 st;'}
    varying vec3 paint;
    varying float alpha;
    void main(){
      ${points ? 'vec2 st=gl_PointCoord*2.-1.;' : ''}
      ${fragment}
    }
  `;
  const uniforms = points ? { ...w.uniforms, targetHeight: uniform(0) } : w.uniforms;
  const m = shader(uniforms, vert, frag, glow ? additive : { transparent: true, depthWrite: false });
  if (points) {
    // Small round stars need just one vertex evaluation per star. Only
    // gl_VertexID is read, so a draw range replaces the position buffer.
    const g = new T.BufferGeometry();
    g.setDrawRange(0, n);
    const cloud = new T.Points(g, m);
    cloud.frustumCulled = false;
    cloud.renderOrder = order;
    cloud.onBeforeRender = (renderer) => {
      uniforms.targetHeight.value = (renderer.getRenderTarget() || renderer.domElement).height;
    };
    w.scene.add(cloud);
    return cloud;
  }
  const mesh = noCull(billboards(n, {}), m, order);
  w.scene.add(mesh);
  return mesh;
}

export function batch(w, base, n, body, options = {}) {
  const {
    order = 0,
    code = '',
    fragment = 'gl_FragColor=vec4(paint,alpha);',
    material = {},
    parent = w.scene,
    after = '', // runs once gl_Position is set
  } = options;
  const geometry = new T.InstancedBufferGeometry();
  geometry.index = base.index;
  for (const [key, value] of Object.entries(base.attributes)) geometry.setAttribute(key, value);
  geometry.instanceCount = n;
  const vert = /* glsl */ `
    ${attributes}
    varying vec2 st;
    varying vec3 paint;
    varying vec3 at;
    varying float alpha;
    ${code}
    void main(){
      decode(gl_InstanceID);
      st=uv;
      float u=(id+.5)/${n}.;
      vec3 p=position;
      paint=vec3(1.);
      alpha=1.;
      ${body}
      at=${parent === w.scene ? 'p' : '(modelMatrix * vec4(p,1.)).xyz'};
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      ${after}
    }
  `;
  const frag = /* glsl */ `
    ${stageGLSL}
    varying vec2 st;
    varying vec3 paint;
    varying vec3 at;
    varying float alpha;
    ${options.fragmentCode ?? ''}
    void main(){${fragment}
      ${options.finish ?? ''}
    }
  `;
  const mesh = noCull(
    geometry,
    shader(w.uniforms, vert, frag, { side: T.DoubleSide, forceSinglePass: true, ...material }),
    order
  );
  parent.add(mesh);
  return mesh;
}
export function sheet(w, n, x, y, body, options) {
  return batch(w, new T.PlaneGeometry(1, 1, x, y), n, body, options);
}
export { additive };
// Broad luminous kernels need far fewer samples than sharp foreground
// detail. Draw each scale in linear light using the same camera, geometry
// and live field atlas. All objects still belong to the main scene.
export function lightLayers(w, layers) {
  const black = new T.Color(0);
  const texel = new T.Vector2();
  w.uniforms.pixelStep = uniform(texel);
  const buffers = layers.map(([name, scale, ...objects], index) => {
    const buffer = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    objects.forEach((mesh) => mesh.layers.set(1 + index));
    w.uniforms[name] = uniform(buffer.texture);
    return { buffer, scale };
  });
  w.prepass = (renderer, width, height) => {
    texel.set(1 / width, 1 / height);
    const { scene, camera } = w;
    const mask = camera.layers.mask,
      background = scene.background;
    scene.background = black;
    try {
      buffers.forEach(({ buffer, scale }, i) => {
        camera.layers.set(i + 1);
        buffer.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
        renderer.setRenderTarget(buffer);
        renderer.render(scene, camera);
      });
    } finally {
      camera.layers.mask = mask;
      scene.background = background;
    }
  };
  w.dispose = () => buffers.forEach(({ buffer }) => buffer.dispose());
}
