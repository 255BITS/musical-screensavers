import { strikesGLSL } from './radio/conduction.js';
import { fieldsGLSL } from './neural.js';
import { random } from './random.js';

import { shader, uniform, color, noCull, billboards } from './world.js';
import { noiseGLSL } from './shaders.js';

const vertex = /* glsl */ `
${strikesGLSL}
${fieldsGLSL}
uniform int draftRow,expressRow;
attribute vec4 particle;
uniform float clock, scale, period, wind, heat;
uniform vec4 sound;
uniform float windShift;
varying vec3 p;
varying float density;
void main(){
  vec4 eddy=texelFetch(neuralA,fieldCell(draftRow,gl_InstanceID%512),0);
  float seed=particle.z;
  // Only the engine has a hot stack. Its pressure and timing use a
  // second live field independent of the surrounding wind.
  vec4 exhaust=heat>0.?texelFetch(neuralA,fieldCell(expressRow,gl_InstanceID%256),0):vec4(0.);
  float life=fract(clock/period+particle.w);
  // Model output describes billows and their relative height. Release in
  // clumps from the stack, advect by wind plus the engine's own motion.
  float t=clock/period;
  float release=t-life;
  float phase=6.283185*(6.*release+seed*.08)+.73*sin(18.091*release+wind*.14)+.44*sin(45.*release)+.56*exhaust.w;
  float size=(.146+.489*life+.22*seed*life+.11*life*eddy.y)*scale*(1.+.14*sin(phase));
  vec3 q=vec3(-wind*life*life*.38-wind*life*.62,2.91*life-.96*life*life,0.);
  q.xy+=vec2(particle.x*.77+.11*sin(phase),particle.y*.41+.16*cos(phase))*(.08+life);
  q.y+=.16*life*sin(t*9.1-life*7.9)+.19*life*sin(11.*release)+.05*sound.x*life;
  q.x+=.41*windShift*life*life+.152*sin(t*14.+seed*6.)*life;
  q.y+=.11*life*cos(phase*.511+seed*14.);
  vec3 puff=chordAt(life,.23*release+.27*seed);
  q.y+=smoothstep(0.,.19,life)*(.28*puff.x+.18*puff.z*eddy.y);
  q.x+=.23*puff.y*sin(9.*life+eddy.w);
  q.xy+=life*vec2(-.38*exhaust.y,.42*exhaust.z);
  q+=life*vec3(.41*eddy.z,.33*eddy.w,.37*sin(seed*73.1)+.4*eddy.x);
  vec4 eye=modelViewMatrix*vec4(q*scale,1.);
  eye.xy+=position.xy*size;
  gl_Position=projectionMatrix*eye;
  float alpha=smoothstep(0.,.07,life)*(1.-smoothstep(.28,1.,life));
  density=alpha*(.132+.102*sin(phase))*(.84+.31*seed)*(1.+.27*sound.y+.18*exhaust.x);
  p=vec3(position.xy,life);
}
`;
const fragment = /* glsl */ `
${noiseGLSL}
uniform vec3 plumeTint;
uniform float heat;
varying vec3 p;
varying float density;
void main(){
  float f=max(0.,1.-dot(p.xy,p.xy));
  if(f<=0.)discard;
  f*=.48+.92*noise(p.xy*2.+vec2(12.,5.)*p.z);
  vec3 c=plumeTint*(.85+.35*p.y)+vec3(1.15,.39,.048)*heat*exp(-p.z*8.);
  gl_FragColor=vec4(c,density*f*f);
}
`;
export function plume(
  w,
  parent,
  x,
  y,
  z,
  { size = 1, wind = 3.7, count = 190, period = 3.1, heat = 0.34, tint = 0xc2cbea, seed = w.seed ^ 530 } = {}
) {
  const rand = random(seed);
  const particles = [],
    sample = new Float32Array(2);
  for (let i = 0; i < count; i++) {
    w.models.nets.plume.sample(rand, 0.22, sample);
    particles.push(sample[0], sample[1], rand(), i / count);
  }
  const g = billboards(count, { particle: [particles, 4] });
  const mat = shader(
    {
      ...w.uniforms,
      wind: uniform(wind),
      period: uniform(period),
      scale: uniform(size),
      heat: uniform(heat),
      plumeTint: uniform(color(tint)),
    },
    vertex,
    fragment,
    { transparent: true, depthWrite: false }
  );
  const cloud = noCull(g, mat, 2);
  cloud.position.set(x, y, z);
  parent.add(cloud);
  return cloud;
}
