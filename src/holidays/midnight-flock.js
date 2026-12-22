import * as T from 'three';
import { scatter } from '../radio/stage.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { flameGLSL } from './midnight-tower.js';

// Now and then the town follows its clock: seven slim towers stand in the
// second row, and one after the other they go up as well.
export const flock = [
  [6.1, 9.6, 2.35, 12.6],
  [-13.2, 7.6, 2.8, 11.2],
  [11.6, 7.2, 3.3, 13.6],
  [-8.9, 10.8, 3.75, 14.4],
  [17.4, 6.6, 4.2, 10.8],
  [-18.6, 7, 4.65, 12.8],
  [1.9, 12.2, 5.15, 15.4],
];
export const row = -14.93;
export const climbs = 2.5;

// x, height, seconds after midnight, and where it breaks.
export const flockGLSL = /* glsl */ `
uniform vec4 flock[${flock.length}];
uniform vec2 muster;
uniform float since;
// How far tower k has risen: feet above the ground, and 1 while it flies.
vec2 rise(int k,float z){
  float s=clamp((z-flock[k].z)/${climbs.toFixed(2)},0.,1.);
  return vec2(pow(s,2.2)*(flock[k].w-.5*flock[k].y),step(.0001,s)*step(s,.9999))*muster.x;
}
`;

export function follow(w) {
  const muster = (w.uniforms.muster = uniform(new T.Vector2(0, 1)));
  w.uniforms.flock = uniform(flock.map((v) => new T.Vector4(...v)));
  const jets = noCull(
    billboards(flock.length, {}),
    shader(
      w.uniforms,
      /* glsl */ `
      ${flockGLSL}
      varying vec2 at;
      varying float power;
      void main(){
        int k=gl_InstanceID;
        vec2 up=rise(k,since);
        power=up.y;
        if(up.y<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
        at=vec2(position.x*1.5,(1.-position.y)*3.6);
        vec4 eye=viewMatrix*vec4(flock[k].x,up.x,${row.toFixed(2)},1.);
        eye.xy+=vec2(position.x*1.5,-3.5+position.y*3.6);
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${flameGLSL}
      varying vec2 at;
      varying float power;
      void main(){gl_FragColor=vec4(flame(at*vec2(1.5,1.),7.2,power),1.);}`,
      additive,
    ),
    18,
  );
  w.scene.add(jets);
  const trail = scatter(
    w,
    2800,
    /* glsl */ `
    int k=int(id)%${flock.length};
    float a=fract(id*.61803),b=fract(id*.75488),c=fract(id*.56984);
    float born=flock[k].z+${climbs.toFixed(2)}*u,age=since-born,life=1.+2.*c;
    if(age<0.||age>life||muster.x<.5){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      float e=1.-exp(-2.2*age);
      p=vec3(flock[k].x+(a-.5)*.9,rise(k,born).x+.1,${row.toFixed(2)}+.4);
      p+=vec3(cos(tau*a)*(.3+b),-1.8-1.5*c,sin(tau*a)*.5)*e/2.2-vec3(0.,.4*age*age,0.);
      float q=age/life;
      paint=mix(vec3(1.,.84,.5),vec3(1.,.3,.05),sqrt(q))*(1.1+1.3*step(.5,fract(b*9.+clock*7.*a)));
      size=.055*(1.-.5*q);
      alpha=1.-q*q;
    }`,
    { points: true, order: 19, code: flockGLSL },
  );
  w.updates.push(() => (jets.visible = trail.visible = muster.value.x > 0 && w.uniforms.since.value > 0));
  return muster.value;
}
