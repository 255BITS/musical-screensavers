import * as T from 'three';
import { vec } from './craft.js';
import { random, clamp } from './random.js';
import { Swarm } from './swarm.js';
import { shader, uniform, noCull, additive, billboards, color } from './world.js';

const vertex = /* glsl */ `
uniform float clock;
uniform vec3 tintA,tintB;
uniform vec4 sound;
uniform float bands[12];
uniform vec3 base;
uniform float loose;
uniform float tailEnergy;
uniform float hue;
attribute vec4 id;
attribute vec4 pointLife;
varying vec2 p;
varying vec4 tint;
void main(){
  float t=clock;
  vec3 pt=pointLife.xyz;
  float tail=id.w;
  float head=1.-step(.001,tail);
  vec4 eye=viewMatrix*vec4(pt+base,1.);
  float energy=.71+.28*sin(t*(1.51+id.y)+91.*id.x)+.19*sin(t*3.+id.z*314.);
  float size=(.076+.104*id.z*id.z)*(.84+.31*energy);
  float glitter=pow(max(0.,sin(id.y*71.+t*1.65)),19.)*head;
  p=position.xy;
  eye.xy+=p*size*(.69+.31*head+.48*glitter+.24*sound.z);
  vec3 col=mix(tintA,tintB,pointLife.w);
  float wisp=.5+.5*sin(id.x*27.8+t*.84+pt.y*.34);
  vec3 second=mix(vec3(.046,.58,1.),vec3(1.,.064,.196),.5+.41*sin(hue+id.x*7.));
  col=mix(col,second,loose*wisp*.64);
  col=mix(col,vec3(1.,.87,.63),smoothstep(.51,1.,id.y)*.64);
  col=mix(col,vec3(1.,.37,.07),tail*.49);
  float amount=head+(1.-head)*(.047+.74*tailEnergy)*exp(-tail*2.9);
  float tone=bands[int(clamp(6.+pt.y*1.82,0.,11.))];
  float react=1.+sound.y*.136+sound.z*id.y*.51+sound.w*.413+tone*.547;
  tint=vec4(col*energy*amount*react,glitter);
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
  gl_FragColor=vec4(tint.rgb*(inner*3.9+corona+rays*2.35)*(1.-d*d),1.);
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
      loose: uniform(0),
      tailEnergy: uniform(0),
      hue: uniform(0),
    },
    vertex,
    fragment,
    additive
  );
  w.scene.add(noCull(g, mat, 4));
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

const emberVertex = /* glsl */ `
uniform float clock,windShift;
uniform vec4 sound;
attribute vec4 startAt,throwing;
attribute vec4 birthColor;
varying vec2 p;
varying vec4 tint;
void main(){
  float t=clock-startAt.w;
  float life=t/throwing.w;
  if(life<0.||life>1.){
    gl_Position=vec4(2.,2.,2.,1.);p=vec2(0.);tint=vec4(0.);
    return;
  }
  float travel=1.-exp(-t*1.31);
  vec3 pt=startAt.xyz+throwing.xyz*travel;
  pt.y-=1.13*t*t;
  pt.x+=.29*t*windShift;
  vec4 eye=modelViewMatrix*vec4(pt,1.);
  float fade=(1.-smoothstep(.29,1.,life))*smoothstep(0.,.1,pt.y);
  p=position.xy;
  eye.xy+=p*birthColor.a*(1.-.45*life);
  gl_Position=projectionMatrix*eye;
  tint=vec4(birthColor.rgb*fade*(.85+sound.z*.33)*(.92+.34*cos(38.*life+throwing.y*7.)),0.);
}
`;
// Time-stamped emissions are allocated from a bounded ring. Spent sparks
// are reused, so a long listening session doesn't grow the scene graph.
export function sparks(w, { max = 2048, parent = w.scene, seed = 881 } = {}) {
  const rng = random(seed);
  const g = billboards(max, {
    startAt: [new Float32Array(max * 4).fill(5000), 4],
    throwing: [new Float32Array(max * 4).fill(1), 4],
    birthColor: [new Float32Array(max * 4), 4],
  });
  const { startAt, throwing, birthColor } = g.attributes;
  for (const a of [startAt, throwing, birthColor]) a.setUsage(T.DynamicDrawUsage);
  const mat = shader(w.uniforms, emberVertex, fragment, additive);
  parent.add(noCull(g, mat, 6));
  let cursor = 0;
  const sample = new Float32Array(8);
  const grains = new Float32Array(2);
  const jitter = random(seed ^ 0x5f18);
  return (t, n, origin, tint, radius = 1, speed = [0, 0, 0], spread = 1) => {
    const c = color(tint, 1.4);
    for (let i = 0; i < n; i++) {
      w.models.nets.kindle.sample(rng, 0.28, sample);
      // A second model splits a jet into small rising forks. Treble
      // separates the forks without changing the heavy grains' momentum.
      w.models.nets.sparks.sample(jitter, 0.19, grains);
      const s = (0.93 + sample[4] * 0.64) * radius;
      const separation = (0.138 + 0.384 * w.air.sparkle) * radius;
      const time = clamp((1.145 + 0.64 * sample[5]) * spread, 0.29, 2.92);
      const b = 0.48 + rng() * 0.72;
      startAt.setXYZW(cursor, ...origin, t + rng() * 0.094);
      throwing.setXYZW(
        cursor,
        speed[0] + sample[0] * s + grains[0] * separation,
        speed[1] + sample[1] * s + 0.49 + grains[1] * separation,
        speed[2] + sample[2] * s,
        time
      );
      birthColor.setXYZW(cursor, c.r * b, c.g * b, c.b * b, (0.057 + rng() * 0.083) * (0.58 + 0.19 * radius));
      cursor = (cursor + 1) % max;
    }
    startAt.needsUpdate = throwing.needsUpdate = birthColor.needsUpdate = true;
  };
}
