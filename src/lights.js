import { strikesGLSL } from './radio/conduction.js';
import * as T from 'three';
import { vec } from './craft.js';
import { random, clamp } from './random.js';
import { accents } from './shaders.js';
import { fieldsGLSL } from './neural.js';
import { Swarm } from './swarm.js';
import { shader, uniform, noCull, additive, billboards } from './world.js';

const vertex = /* glsl */ `
${strikesGLSL}
${fieldsGLSL}
uniform int kindleRow;
uniform float clock;
uniform vec3 tintA,tintB;
uniform vec4 sound;
uniform float bands[12];
uniform vec3 base;
${accents}
uniform float loose,visibility;
uniform float tailEnergy;
uniform float hue,span;
attribute vec4 id;
attribute vec4 pointLife;
varying vec2 p;
varying vec4 tint;
void main(){
  float t=clock;
  vec3 pt=pointLife.xyz*span;
  vec4 mote=texelFetch(neuralA,fieldCell(kindleRow,gl_InstanceID%2048),0);
  pt+=mote.xyz*(.019+.038*loose+.012*sound.z);
  float tail=id.w;
  float head=1.-step(.001,tail);
  // A ripple moves through the actual silhouette and reaches each
  // point's trail later. Keep the centre legible and the edges loose.
  float sector=atan(pt.y,pt.x);
  vec3 bend=chordAt(.17*length(pt)+.27*tail,sector/6.283185);
  pt.xy+=vec2(-pt.y,pt.x)*(.074*bend.y+.05*bend.z*mote.z);
  pt.y+=.23*bend.x*sin(2.*sector)*smoothstep(.1,1.,length(pt));
  vec4 eye=viewMatrix*vec4(pt+base,1.);
  float energy=.71+.28*sin(t*(1.51+id.y)+91.*id.x)+.19*sin(t*3.+id.z*314.);
  float sweep=crest(.5+pt.x*.101+pt.y*.053);
  float size=(.074+.097*id.z*id.z)*(.84+.31*energy+.18*mote.w);
  size*=shimmerSize(.39*strike.x+.84*sweep+.21*sound.z);
  float glitter=pow(max(0.,sin(id.y*71.+t*1.65)),19.)*head;
  p=position.xy;
  eye.xy+=p*size*(.69+.31*head+.37*glitter);
  vec3 col=mix(tintA,tintB,pointLife.w);
  float wisp=.5+.5*sin(id.x*27.8+t*.84+pt.y*.34);
  vec3 second=mix(vec3(.046,.58,1.),vec3(1.,.064,.196),.5+.41*sin(hue+id.x*7.));
  col=mix(col,second,loose*wisp*.64);
  col=mix(col,vec3(1.,.87,.63),smoothstep(.51,1.,id.y)*.64);
  col=mix(col,vec3(1.,.37,.07),tail*.49);
  float amount=head+(1.-head)*(.047+.74*tailEnergy)*exp(-tail*2.9);
  float tone=bands[int(clamp(6.+pt.y*1.82,0.,11.))];
  float cue=.36*tone+.17*sound.z*id.y+.24*sound.w+.76*sweep+.28*strike.y*smoothstep(.32,.86,id.x);
  col=mix(col,glintColor(),.27*sweep);
  tint=vec4(col*energy*amount*shimmer(cue)*visibility,glitter+.13*sweep);
  gl_Position=projectionMatrix*eye;
}
`;
const fragment = /* glsl */ `
varying vec2 p;
varying vec4 tint;
void main(){
  float d=length(p);
  if(d>1.)discard;
  float inner=exp(-d*d*72.);
  float corona=.36*exp(-d*5.4);
  float rays=exp(-min(abs(p.x),abs(p.y))*52.-d*3.)*tint.a;
  gl_FragColor=vec4(tint.rgb*(inner*4.3+corona+rays*2.35)*(1.-d*d),1.);
}
`;

// Six recent states ride behind each light. Keep full spatial histories
// so reflections and both eyes of a camera move see the same trails.
export function lightShow(w, base, seed) {
  const swarm = new Swarm(w.models, seed);
  const n = swarm.n,
    taps = 7,
    rng = random(seed ^ 812);
  const stride = n * 4;
  const history = new Float32Array((taps + 1) * stride);
  const id = new Float32Array(taps * stride);
  for (let i = 0; i < n; i++) {
    const phase = [rng(), rng(), rng()];
    for (let j = 0; j < taps; j++) id.set([...phase, j / (taps - 1)], (j * n + i) * 4);
  }
  const g = billboards(n * taps, { id: [id, 4], pointLife: [history.subarray(0, id.length), 4] });
  const attr = g.attributes.pointLife;
  attr.setUsage(T.DynamicDrawUsage);
  const mat = shader(
    {
      ...w.uniforms,
      base: uniform(vec(...base)),
      tintA: uniform(new T.Color()),
      tintB: uniform(new T.Color()),
      visibility: uniform(1),
      loose: uniform(0),
      tailEnergy: uniform(0),
      hue: uniform(0),
      span: uniform(1),
    },
    vertex,
    fragment,
    additive
  );
  const flock = noCull(g, mat, 4);
  w.scene.add(flock);
  w.showFlock = (opacity, height, scale) => {
    mat.uniforms.visibility.value = opacity;
    mat.uniforms.base.value.y = height;
    flock.visible = opacity > 0.001;
    mat.uniforms.span.value = scale;
  };
  function remember() {
    const data = history;
    data.copyWithin(stride, 0, data.length - stride);
    for (let i = 0; i < n; i++) {
      data[i * 4] = swarm.pos[i * 3];
      data[i * 4 + 1] = swarm.pos[i * 3 + 1];
      data[i * 4 + 2] = swarm.pos[i * 3 + 2];
      data[i * 4 + 3] = swarm.color[i];
    }
  }
  for (let k = 0; k <= taps; k++) remember();
  w.simulations.push((dt, air) => {
    swarm.step(dt, air);
    remember();
  });
  w.updates.push((_time, fraction) => {
    // One extra sample keeps every trail tap continuous across a tick.
    const positions = attr.array;
    for (let i = 0; i < positions.length; i++) {
      const previous = history[i + stride];
      positions[i] = previous + fraction * (history[i] - previous);
    }
    const air = w.air;
    const u = mat.uniforms;
    u.tintA.value.set(swarm.previous);
    u.tintB.value.set(swarm.target.tint);
    u.loose.value = swarm.loose;
    u.tailEnergy.value = clamp(0.12 * swarm.speed + 0.26 * air.level * (0.8 + air.response[9]));
    u.hue.value = air.phase + 0.48 * air.response[11];
    attr.needsUpdate = true;
  });
  w.swarm = swarm;
  return swarm;
}
