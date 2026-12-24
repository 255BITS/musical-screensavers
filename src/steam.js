import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { noiseGLSL } from './shaders.js';
import { shader, uniform } from './world.js';
import { mix, random, smooth } from './random.js';

const { max } = Math;
import { herd, limbs } from './steam-bones.js';
import { strides } from './steam-stride.js';

const vertex = /* glsl */ `
uniform vec4 place; // where it is, and its size
uniform vec4 frame; // the part of its plane that is drawn: middle and half size
uniform vec4 stream;
uniform float way,chimney; // chimney: how far it is from the camera
varying vec2 q;
void main(){
  q=frame.xy+position.xy*frame.zw;
  vec4 eye=viewMatrix*vec4(place.xyz,1.);
  eye.xy+=vec2(q.x*way,q.y)*place.w;
  gl_Position=projectionMatrix*eye;
  // The foot of the smoke stands at its chimney, before the houses behind it.
  float up=clamp((q.y-stream.y)/max(.2,stream.w-stream.y),0.,1.);
  vec4 near=projectionMatrix*vec4(eye.xy,mix(-chimney+.3,eye.z,smoothstep(.82,1.,up)),1.);
  gl_Position.z=near.z/near.w*gl_Position.w;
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
uniform vec4 stream; // the chimney, and where the steam from it enters the animal
uniform vec2 breath; // how strongly the chimney smokes, and how wide it is
uniform vec3 warm;
varying vec2 q;
void main(){
  // The steam rolls. Its edge is a heap of little clouds.
  vec4 swell=fieldAt(neuralA,swellRow,16,q*2.3+vec2(.35*clock,20.));
  vec2 drift=vec2(.55*clock,-.12*clock);
  float n0=noise(q*5.2+drift+.5*swell.xy);
  // Drawn out along the way it runs: vapor, not wool.
  vec2 grain=vec2(5.5,11.);
  float n1=noise(q*grain+1.7*drift+3.);
  float n2=noise(q*24.+2.6*drift+7.);
  float loose=mix(1.,.16,form);
  vec2 p=q+(.16*loose+.012)*vec2(n0-.5+.3*swell.x,noise(q*4.6-drift+11.)-.5+.3*swell.y)*2.;
  float d=9.,back=0.,wild=0.,front=9.;
  vec2 g=vec2(0.,1.),fold=g;
  for(int i=0;i<${limbs};i++){
    vec2 a=line[i].xy,b=line[i].zw-a,e=p-a;
    float h=clamp(dot(e,b)/max(1e-5,dot(b,b)),0.,1.);
    vec2 r=e-b*h;
    float l=length(r);
    vec4 w=girth[i];
    float far=l-mix(w.x,w.y,h);
    if(w.z<-.5){
      float u=clamp(.5+.5*(front-far)/.1,0.,1.);
      front=mix(front,far,u)-.1*u*(1.-u);
      fold=mix(fold,r/max(l,1e-4),u);
    }
    // Nearer limbs keep an outline of their own over the farther ones.
    float k=.022+.11*min(w.x,.3);
    float t=clamp(.5+.5*(d-far)/k,0.,1.);
    d=mix(d,far,t)-k*t*(1.-t);
    g=mix(g,r/max(l,1e-4),t);
    back=mix(back,w.z,t);
    wild=mix(wild,w.w,t);
  }
  // The steam of the chimney: it goes up in chuffs, bends and becomes the animal.
  float fume=0.,trail=0.;
  {
    vec2 span=stream.zw-stream.xy;
    float u=(q.y-stream.y)/max(.2,span.y),v=clamp(u,0.,1.);
    float bend=v*v*(3.-2.*v),slope=6.*v*(1.-v)*span.x/max(.2,span.y);
    float wide=mix(breath.y,.18,pow(v,.8))*(1.+.2*sin(14.*v-7.*clock));
    float rolls=noise(vec2(q.x*7.+3.,q.y*5.-2.6*clock));
    float x=q.x-mix(stream.x,stream.z,bend)+.16*v*(1.-v)*(noise(vec2(4.,q.y*2.-1.3*clock))-.5)*4.;
    float side=x/sqrt(1.+slope*slope),far=abs(side)-wide*(.75+.5*rolls);
    far=max(far,max(-u,u-1.)*max(.2,span.y));
    fume=smoothstep(.05,-.10,far)*smoothstep(-.02,.03,u)*breath.x;
    // It ends inside the body, or, if there is none, it thins away.
    fume*=mix(1.-smoothstep(.35,.95,u),1.,shown);
    // It passes behind the legs, and melts only into the body.
    float k=mix(.16,mix(.03,.16,smoothstep(.72,1.,v)),form);
    float t=clamp(.5+.5*(d-far)/k,0.,1.);
    d=mix(d,far,t)-k*t*(1.-t);
    g=mix(g,vec2(sign(side)*min(1.,abs(side)/max(.02,wide)),.15),t);
    back=mix(back,.25,t);
    wild=mix(wild,.9,t);
    fume*=t;
    trail=t*form*v*(1.-smoothstep(.82,1.,v));
  }
  float curdle=(.45*n0+.35*n1+.2*n2-.5);
  float rough=.022+.09*wild+.16*loose;
  float depth=-d+rough*curdle*2.;
  float soft=.014+.05*wild+.10*loose;
  float body=smoothstep(-soft,soft*1.3,depth);
  // A thin breath hangs around it.
  float haze=.20*exp(-7.*max(0.,d))*smoothstep(0.,.3,n0)*shown;
  if(body+haze<.012)discard;
  float high=clamp(depth/.25,0.,1.);
  front+=.05*(n1-.5)+.03*(n2-.5);
  float over=smoothstep(.022,-.022,front)*form;
  high=mix(high,clamp(.12-front/.2,0.,1.),over);
  g=mix(g,fold,over);
  float up=sqrt(1.-sq(1.-high));
  vec2 lump=vec2(noise((q+vec2(.02,0.))*grain+1.7*drift+3.)-n1,noise((q+vec2(0.,.02))*grain+1.7*drift+3.)-n1)*1.5
    +vec2(noise((q+vec2(.01,0.))*24.+2.6*drift+7.)-n2,noise((q+vec2(0.,.01))*24.+2.6*drift+7.)-n2)*.45;
  vec3 n=normalize(vec3(g*(1.-up)*1.5-.55*lump,.2+up));
  n.x*=way;
  float moon=max(0.,dot(n,normalize(vec3(-.35,.8,.42))));
  float fire=max(0.,dot(n,normalize(vec3(.25,-.85,.35))));
  vec3 c=vec3(.10,.095,.225)+vec3(.52,.57,.84)*moon;
  c+=warm*fire*(.55+.45*smoothstep(.6,-1.,q.y));
  // Fire lights it from below where it leaves the chimney.
  c+=warm*.9*exp(-2.6*max(0.,q.y-stream.y))*fume;
  // The edge lets the light of the sky through.
  c+=vec3(.42,.46,.66)*sq(1.-high)*(.35+.65*smoothstep(-.6,.8,q.y))*(1.-.6*back);
  c*=1.-.40*max(0.,back)-.25*trail;
  // The shadow of what lies over it.
  c*=1.-.42*form*exp(-14.*max(0.,front))*(1.-over);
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
  float a=body*max(mix(.66,.97,form)*(1.-.14*wild)*shown,.82*fume)*(1.-.5*trail)+haze*(1.-body)*shown;
  c=mix(vec3(.30,.30,.52),c,body);
  gl_FragColor=vec4(c,a);
}
`;

// `stack` is the chimney in the world, `course` where the animal runs.
export function steamAnimals(w) {
  const animal = herd(random(w.seed ^ 0x571e4), strides({ stride: (gait) => w.gaits.stride(gait) }));
  // How far the animal has gone, in units of its drawing.
  let ground = 0,
    size_ = 1;
  const line = Array.from({ length: limbs }, () => new T.Vector4()),
    girth = Array.from({ length: limbs }, () => new T.Vector4());
  const controls = {
    ...w.uniforms,
    line: uniform(line),
    girth: uniform(girth),
    eye: uniform(new T.Vector3()),
    mouth: uniform(new T.Vector4()),
    place: uniform(new T.Vector4()),
    frame: uniform(new T.Vector4(0, 0, 2.35, 1.75)),
    stream: uniform(new T.Vector4(0, -2, 0, 0)),
    breath: uniform(new T.Vector2()),
    chimney: uniform(1),
    warm: uniform(new T.Color(0.95, 0.42, 0.16)),
    way: uniform(1),
    form: uniform(0),
    shown: uniform(0),
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2, 1, 24),
    shader(controls, vertex, fragment, { transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  mesh.name = 'Steam animal';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  w.scene.add(mesh);
  w.simulations.push((dt, air, t) => animal.step(t, air.accent.fresh && air.accent.strength > 0.55));
  const from = new T.Vector3(),
    at = new T.Vector3();
  return {
    begin: animal.begin,
    leave: animal.leave,
    hold: animal.hold,
    over: animal.over,
    strike: animal.strike,
    // `flow` is how much the chimney smokes, `mouth` the width of it in the world,
    // `gone` the ground gone by since the last picture: the engine's, which the
    // animals keep up with.
    pose(t, stack, course, size, way, flow, mouth, gone = 0) {
      ground += max(0, gone) / size_;
      const s = animal.pose(t, ground);
      mesh.visible = s.fade > 0 || flow > 0;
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
      // It leaves the chimney small and grows on the way up.
      const rise = smooth(0, 2.3, s.age);
      const big = size * s.scale * mix(0.14, 1, rise);
      // Full grown, for the next step: a small one would whirl its legs.
      size_ = size * s.scale;
      controls.place.value.set(
        mix(stack.x, course.x, rise),
        mix(stack.y + 0.3, course.y, rise),
        mix(stack.z, course.z, rise),
        big,
      );
      // The chimney as it lies in the plane of the animal, seen from the camera.
      const { camera } = w;
      camera.updateMatrixWorld();
      at.set(...controls.place.value.toArray()).applyMatrix4(camera.matrixWorldInverse);
      from.copy(stack).applyMatrix4(camera.matrixWorldInverse);
      controls.chimney.value = -from.z;
      const near = at.z / from.z;
      const x = ((from.x * near - at.x) * way) / big,
        y = (from.y * near - at.y) / big;
      const [rx, ry] = s.root;
      controls.stream.value.set(x, Math.min(y, ry - 0.7), rx, ry);
      controls.breath.value.set(flow, (mouth * near) / big);
      const low = [Math.min(-2.35, x - 0.6), Math.min(-1.75, y - 0.2)],
        high = [Math.max(2.35, x + 0.6), 1.75];
      controls.frame.value.set(
        (low[0] + high[0]) / 2,
        (low[1] + high[1]) / 2,
        (high[0] - low[0]) / 2,
        (high[1] - low[1]) / 2,
      );
    },
  };
}
