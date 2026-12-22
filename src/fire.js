import { strikesGLSL } from './radio/conduction.js';
import { lightingGLSL } from './lighting.js';
import * as T from 'three';
import { uniform, shader, billboards, additive, noCull } from './world.js';
import { fieldsGLSL } from './neural.js';
import { random, clamp } from './random.js';

// Many tongues of flame, with hot cores, drifting pockets and a luminous
// lower bank. The rear flame can be seen between the split logs and the
// shallower front flame. Independent embers rise out of the gaps.
const fireVertex = /* glsl */ `
varying vec2 v;
void main(){
  v=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
const fireFragment = /* glsl */ `
${strikesGLSL}
${fieldsGLSL}
uniform int flameRow;
varying vec2 v;
uniform float clock,layer,heat,blaze;
uniform vec4 sound;
uniform float windShift;
void main(){
  float t=clock*.91+layer*31.;
  vec2 p=vec2(v.x*2.-1.,v.y);
  float base=1.-smoothstep(.66,1.,abs(p.x));
  vec4 bed=fieldAt(neuralA,flameRow,16,vec2(p.x*2.6+t*.17,1.37*t));
  float height=(.67+.28*heat+.009*sound.x+.017*sound.w+.038+.116*bed.y)*(1.-.33*abs(p.x));
  height*=min(1.12,.3+.7*blaze);
  float y=p.y/max(.36*min(1.,.3+.7*blaze),height);
  // A puff splits the flame at the log, then folds the two tongues
  // towards one another. The treble catches sparks above the fire.
  vec3 draught=chordAt(p.y,p.x*.42+.21*layer);
  float x=p.x+(.228*bed.z+.13*windShift)*y*y;
  x+=y*(.093*draught.y*sin(p.x*6.+bed.w)+.061*draught.x*bed.x);
  y+=.043*draught.x*y*cos(9.*p.x)+.061*draught.z*bed.z*y;
  // The first network outputs set column width, lift and lean. Its
  // second head curls and breaks up the leading edge as it rises.
  vec2 feed=vec2(x*3.16,y*2.52-t*1.48);
  vec4 updraft=fieldAt(neuralA,flameRow,16,feed);
  vec4 twist=fieldAt(neuralB,flameRow,16,feed+vec2(.33*updraft.z,.17*bed.y));
  x+=(updraft.z*.267+.21*twist.x)*(.13+y);
  vec2 flow=vec2(x*(6.-1.06*updraft.w),y*2.98-t*2.89);
  vec4 tip=fieldAt(neuralA,flameRow,16,flow);
  vec4 fringe=fieldAt(neuralB,flameRow,16,flow*2.43+21.+.26*tip.zw);
  vec4 core=fieldAt(neuralA,flameRow,16,flow*vec2(4.3,4.79)+fringe.zy*.25-.65*t);
  float flame=.48+.217*tip.x+.128*fringe.w+.096*twist.y+.062*fringe.z+.082*core.x;
  float fuel=.625+.119*bed.x+.16*base-.16*cos(x*12.+.83*bed.z)
    -.15*cos(x*23.-.61*twist.x)-.091*layer;
  float field=fuel+flame*1.141+.157*updraft.y+.084*twist.w-y*1.431-.522;
  float fade=smoothstep(0.,.052,p.y)*(1.-smoothstep(.78,.99,p.y))*base*min(blaze,1.3);
  float wisps=smoothstep(-.19,.013,field);
  float red=smoothstep(-.018,.036,field);
  float yellow=smoothstep(.127,.252,field);
  float white=smoothstep(.364,.497,field);
  vec3 fire=vec3(.69,.059,.004)*wisps+vec3(1.396,.311,.004)*red+
    vec3(1.11,.663,.031)*yellow+vec3(1.48,1.17,.501)*white;
  fire+=vec3(.46,.115,.011)*exp(-y*2.88)*smoothstep(-.66,.21,field);
  gl_FragColor=vec4(fire*fade*(.82-.31*layer),1.);
}
`;

const emberVertex = /* glsl */ `
${strikesGLSL}
${lightingGLSL}
${fieldsGLSL}
uniform int kindleRow;
attribute vec4 motion,temper;
uniform float clock,windShift,heat,blaze;
uniform vec4 strike;
uniform vec4 sound;
varying vec2 p;
varying vec3 light;
void main(){
  ivec2 cell=fieldCell(kindleRow,gl_InstanceID);
  vec4 spark=texelFetch(neuralA,cell,0);
  vec4 thermal=texelFetch(neuralB,cell,0);
  float age=fract(clock*temper.y+temper.x);
  float release=floor(clock*temper.y+temper.x);
  float seed=motion.x*23.+release*7.72;
  float phase=motion.w*7.65;
  float q=age*(1.91-.91*age);
  vec3 pt=vec3(motion.x*(.944-.42*q),q*motion.y, motion.z);
  pt.x+=q*(.158*sin(4.48*age+seed)+.18*windShift+.075*sin(15.*age+phase));
  pt.z+=.135*sin(1.47*phase+age*5.14);
  pt.y+=q*(.22*strike.x+.42*partAt(2.,q,motion.w));
  pt+=q*vec3(.381*spark.x,.251*spark.y+.253*thermal.x,.239*spark.z);
  float strength=smoothstep(0.,.076,age)*(1.-smoothstep(.449,.999,age));
  float swarm=.5+.5*sin(seed+phase+clock*.76);
  float v=smoothstep(.616-.27*heat-.17*sound.z,.96,swarm);
  light=blaze*mix(vec3(4.1,.45,.016),vec3(6.,2.49,.381),temper.w)*v*strength*(.72+.317*thermal.y)*shimmer(.56*sound.z+.81*strike.y);
  vec4 eye=modelViewMatrix*vec4(pt,1.);
  p=position.xy;
  eye.xy+=p*temper.z*vec2(1.,1.72)*(1.-age*.49+.24*spark.w);
  gl_Position=projectionMatrix*eye;
}
`;
const emberFragment = /* glsl */ `
varying vec2 p;
varying vec3 light;
void main(){
  float d=dot(p,p);
  float v=.95*exp(-d*25.)+.19*exp(-d*4.);
  gl_FragColor=vec4(light*v,1.);
}
`;
export function fire(w, x, y, z) {
  const heat = uniform(0.41),
    blaze = uniform(1);
  const flames = { blaze, level: 4 };
  for (const [i, dx, dy, dz, width, h] of [
    [0, 0, 0, -0.521, 2.291, 1.939],
    [0.678, -0.048, 0.09, -0.169, 2.08, 1.58],
    [1, 0.023, -0.024, 0.127, 1.92, 0.975],
  ]) {
    const mat = shader({ ...w.uniforms, layer: uniform(i), heat, blaze }, fireVertex, fireFragment, additive);
    const mesh = new T.Mesh(new T.PlaneGeometry(width, h), mat);
    mesh.position.set(x + dx, y + dy + h * 0.5, z + dz);
    mesh.renderOrder = 2;
    w.scene.add(mesh);
  }
  const rng = random(w.seed ^ 113),
    n = 331;
  const v = new Float32Array(8),
    q = new Float32Array(2),
    motion = [],
    temper = [];
  for (let k = 0; k < n; k++) {
    w.models.nets.kindle.sample(rng, 0.36, v);
    w.models.nets.sparks.sample(rng, 0.31, q);
    motion.push(v[0] * 0.93 + q[0] * 0.21, 1.378 + 0.516 * v[4] + q[1] * 0.232, v[2] * 0.531, v[1]);
    temper.push(rng(), 0.692 - 0.198 * v[5], 0.019 + 0.022 * rng(), rng());
  }
  const g = billboards(n, { motion: [motion, 4], temper: [temper, 4] });
  const m = shader({ ...w.uniforms, heat, blaze }, emberVertex, emberFragment, additive);
  const ash = noCull(g, m, 6);
  ash.position.set(x, y + 0.131, z + 0.035);
  w.scene.add(ash);
  let warmth = 0,
    intensity = 0.48,
    goal = 0.48,
    wait = 0;
  const tint = w.uniforms.localTint.value[0];
  w.simulations.push((dt, air, t) => {
    wait -= dt;
    if (wait <= 0) {
      w.models.nets.flame.sample(rng, 0.27, v);
      goal = clamp(0.444 + 0.402 * v[1], 0.098, 0.851);
      wait = 0.581 + 0.342 * v[5];
    }
    intensity += (goal - intensity) * (1 - Math.exp(-dt * 4.41));
    // The room follows the coals. Let the fast attacks travel through
    // the individual flame tongues and drifting sparks instead.
    const fuel = 0.16 * air.spectrum.bass + 0.23 * air.accent.body;
    warmth += (fuel - warmth) * (1 - Math.exp(-dt * 0.86));
    heat.value = intensity + warmth;
    const l = 2.817 + heat.value * 2.225 + 0.301 * Math.sin(t * 7.73);
    flames.level = l;
    tint.set(l, l * 0.227, l * 0.041, 1.47);
  });
  return flames;
}
