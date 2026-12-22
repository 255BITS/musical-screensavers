import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { noiseGLSL } from './shaders.js';
import { shader, uniform } from './world.js';
import { mix, random, smooth } from './random.js';
import { herd, limbs } from './steam-bones.js';

const vertex = /* glsl */ `
uniform vec4 place; // where it is, and its size
uniform float way;
varying vec2 q;
void main(){
  q=position.xy*vec2(2.35,1.75);
  vec4 eye=viewMatrix*vec4(place.xyz,1.);
  eye.xy+=vec2(q.x*way,q.y)*place.w;
  gl_Position=projectionMatrix*eye;
}
`;
const fragment = /* glsl */ `
${fieldsGLSL}
${noiseGLSL}
uniform int swellRow;
uniform float clock,form,shown,way;
uniform vec4 line[${limbs}],girth[${limbs}];
uniform vec3 eye;
uniform vec4 mouth,strike;
uniform vec3 warm;
varying vec2 q;
void main(){
  // The steam rolls. Its edge is a heap of little clouds.
  vec4 swell=fieldAt(neuralA,swellRow,16,q*2.3+vec2(.35*clock,20.));
  vec2 drift=vec2(.55*clock,-.12*clock);
  float n0=noise(q*5.2+drift+.5*swell.xy);
  float n1=noise(q*11.+1.7*drift+3.);
  float n2=noise(q*24.+2.6*drift+7.);
  float loose=mix(1.,.16,form);
  vec2 p=q+(.16*loose+.012)*vec2(n0-.5+.3*swell.x,noise(q*4.6-drift+11.)-.5+.3*swell.y)*2.;
  float d=9.,back=0.,wild=0.;
  vec2 g=vec2(0.,1.);
  for(int i=0;i<${limbs};i++){
    vec2 a=line[i].xy,b=line[i].zw-a,e=p-a;
    float h=clamp(dot(e,b)/max(1e-5,dot(b,b)),0.,1.);
    vec2 r=e-b*h;
    float l=length(r);
    vec4 w=girth[i];
    float far=l-mix(w.x,w.y,h);
    // Nearer limbs keep an outline of their own over the farther ones.
    float k=.022+.11*min(w.x,.3);
    float t=clamp(.5+.5*(d-far)/k,0.,1.);
    d=mix(d,far,t)-k*t*(1.-t);
    g=mix(g,r/max(l,1e-4),t);
    back=mix(back,w.z,t);
    wild=mix(wild,w.w,t);
  }
  float curdle=(.45*n0+.35*n1+.2*n2-.5);
  float rough=.035+.10*wild+.16*loose;
  float depth=-d+rough*curdle*2.;
  float soft=.018+.05*wild+.10*loose;
  float body=smoothstep(-soft,soft*1.3,depth);
  // A thin breath hangs around it.
  float haze=.20*exp(-7.*max(0.,d))*smoothstep(0.,.3,n0)*shown;
  if(body+haze<.012)discard;
  float high=clamp(depth/.25,0.,1.);
  float up=sqrt(1.-sq(1.-high));
  vec2 lump=vec2(noise((q+vec2(.02,0.))*11.+1.7*drift+3.)-n1,noise((q+vec2(0.,.02))*11.+1.7*drift+3.)-n1)*2.2
    +vec2(noise((q+vec2(.01,0.))*24.+2.6*drift+7.)-n2,noise((q+vec2(0.,.01))*24.+2.6*drift+7.)-n2)*.9;
  vec3 n=normalize(vec3(g*(1.-up)*1.5-.55*lump,.2+up));
  n.x*=way;
  float moon=max(0.,dot(n,normalize(vec3(-.35,.8,.42))));
  float fire=max(0.,dot(n,normalize(vec3(.25,-.85,.35))));
  vec3 c=vec3(.10,.095,.225)+vec3(.52,.57,.84)*moon;
  c+=warm*fire*(.55+.45*smoothstep(.6,-1.,q.y));
  // The edge lets the light of the sky through.
  c+=vec3(.42,.46,.66)*sq(1.-high)*(.35+.65*smoothstep(-.6,.8,q.y))*(1.-.6*back);
  c*=1.-.40*max(0.,back)-.20*max(0.,-back);
  c*=.88+.24*n1;
  // A hollow for the eye, with a star in it, and the line of the mouth.
  float look=length(q-eye.xy);
  float sees=smoothstep(.55,.95,form);
  c=mix(c,vec3(.035,.025,.085),sees*smoothstep(eye.z*1.25,eye.z*.85,look));
  c+=vec3(1.6,1.25,.75)*sees*smoothstep(eye.z*.45,eye.z*.18,length(q-eye.xy-vec2(.22,.32)*eye.z));
  vec2 m=mouth.zw-mouth.xy,e=q-mouth.xy;
  float lip=length(e-m*clamp(dot(e,m)/max(1e-5,dot(m,m)),0.,1.)-vec2(0.,-.02)*sin(3.*clamp(dot(e,m)/max(1e-5,dot(m,m)),0.,1.)));
  c*=1.-.62*sees*smoothstep(.017,.006,lip);
  // A beat runs through it as light.
  c*=1.+.22*strike.w*exp(-9.*sq(q.x+1.2-2.4*fract(.9*clock)));
  float a=(body*mix(.62,.95,form)*(1.-.22*wild)+haze*(1.-body))*shown;
  c=mix(vec3(.30,.30,.52),c,body);
  gl_FragColor=vec4(c,a);
}
`;

// `stack` is the chimney in the world, `course` where the animal runs.
export function steamAnimals(w) {
  const animal = herd(random(w.seed ^ 0x571e4));
  const line = Array.from({ length: limbs }, () => new T.Vector4()),
    girth = Array.from({ length: limbs }, () => new T.Vector4());
  const controls = {
    ...w.uniforms,
    line: uniform(line),
    girth: uniform(girth),
    eye: uniform(new T.Vector3()),
    mouth: uniform(new T.Vector4()),
    place: uniform(new T.Vector4()),
    warm: uniform(new T.Color(0.95, 0.42, 0.16)),
    way: uniform(1),
    form: uniform(0),
    shown: uniform(0),
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    shader(controls, vertex, fragment, { transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  mesh.name = 'Steam animal';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  w.scene.add(mesh);
  w.simulations.push((dt, air, t) => animal.step(t, air.accent.fresh && air.accent.strength > 0.55));
  return {
    begin: animal.begin,
    leave: animal.leave,
    pose(t, stack, course, size, way) {
      const s = animal.pose(t);
      mesh.visible = s.fade > 0;
      if (!mesh.visible) return;
      for (let i = 0; i < limbs; i++) {
        line[i].fromArray(s.line, 4 * i);
        girth[i].fromArray(s.girth, 4 * i);
      }
      controls.eye.value.fromArray(s.eye);
      controls.mouth.value.fromArray(s.mouth);
      controls.form.value = s.form;
      controls.shown.value = s.fade;
      controls.way.value = way;
      const rise = smooth(0.2, 3, s.age);
      controls.place.value.set(
        mix(stack.x - way * 0.8, course.x, rise),
        mix(stack.y + 0.4, course.y, rise) + 0.4 * Math.sin(Math.PI * rise),
        mix(stack.z - 0.3, course.z, rise),
        size * s.scale * mix(0.3, 1, rise),
      );
    },
  };
}
