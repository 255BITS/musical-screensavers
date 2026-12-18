import { additive, billboards, noCull, shader, uniform } from './world.js';
import { fieldsGLSL } from './neural.js';

import { visitorFields } from './tabby.js';

export function outlines(nets) {
  const count = 512;
  return billboards(count, visitorFields(nets, count));
}

const vertex = /* glsl */ `
  ${fieldsGLSL}
  attribute vec2 crystal,star,butterfly;
  uniform float clock,appear,flap,bands[12];
  uniform int visitor,frostRow,flameRow;
  uniform vec4 strike,snowWind;
  varying vec3 tint;
  varying float strength;
  varying vec2 uvPoint;
  void main(){
    int i=gl_InstanceID;
    vec4 frost=texelFetch(neuralA,fieldCell(frostRow,i),0);
    vec4 spark=texelFetch(neuralB,fieldCell(flameRow,i),0);
    float t=float(i)*.715;
    float note=bands[i%12];
    float gather=smoothstep(.04+.27*fract(t),.87,appear);
    vec2 drawing=visitor==0?crystal:visitor==1?star:butterfly;
    vec3 p=vec3(drawing,0.);
    float scale=visitor==0?.062:visitor==1?.092:.123;
    if(visitor==2){
      // Fold about the body like a hinge. Both forewings come toward
      // the camera together. Their trailing edges follow a little later.
      float angle=.538+.529*sin(flap+.46*p.y+.14*abs(p.x)+.38*snowWind.z);
      p.z=abs(p.x)*sin(angle);
      p.x*=cos(angle);
    }
    p*=scale;
    p+=vec3(frost.xy,spark.w)*(.0024+.0029*note);
    p+=(1.-gather)*(.136*spark.xzy+.102*frost.xyz+vec3(.05*sin(t),.056,.057*cos(t)));
    vec4 at=modelViewMatrix*vec4(p,1.);
    at.xy+=position.xy*(.0081+.0011*sin(t)+.0012*strike.y);
    gl_Position=projectionMatrix*at;
    uvPoint=position.xy;
    vec3 cool=mix(vec3(1.,.154,.031),vec3(.047,.691,1.),smoothstep(-.51,.47,drawing.y));
    tint=visitor==2?cool:visitor==1?vec3(1.,.418,.061):vec3(.341,.72,1.);
    strength=appear*(.116+.201*gather+.096*strike.y+.068*note)
        *(.821+.18*sin(2.19*clock+t)+.231*spark.y);
  }`;
const fragment = /* glsl */ `
  varying vec3 tint;
  varying float strength;
  varying vec2 uvPoint;
  void main(){
    float d=dot(uvPoint,uvPoint);
    gl_FragColor=vec4(tint,strength*(exp(-6.21*d)+.27*exp(-2.61*d)));
  }`;

export function lightVisitor(w, parent) {
  const controls = { ...w.uniforms, visitor: uniform(0), appear: uniform(0), flap: uniform(0) };
  const points = noCull(outlines(w.models.nets), shader(controls, vertex, fragment, additive), 3);
  parent.add(points);
  return (p, t) => {
    points.visible = p.mote > 0.001;
    if (!points.visible) return;
    controls.appear.value = p.mote;
    controls.visitor.value = p.toy;
    controls.flap.value = p.flap;
    points.position.set(p.moteX, p.moteY, p.moteZ);
    const spin = p.toy === 0 ? t * 1.76 : p.toy === 1 ? t * 0.807 : 0.27 * Math.sin(0.32 * p.flap);
    points.rotation.set(0.077 * Math.sin(0.6 * p.flap), 0.13 * p.follow, spin + p.reach * 0.34);
  };
}
