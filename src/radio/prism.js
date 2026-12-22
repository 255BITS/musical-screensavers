import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { studio, backdrop } from './stage.js';
import { omens } from './dream.js';
import { onGlass } from './subject.js';
import { Cartoons, across } from './cartoons.js';

const roseGLSL = /* glsl */ `
uniform float passage,spread_,open_,kickTurn;
uniform vec4 omen,bird,flock;
uniform sampler2D cartoons;
const int waves_=14;
vec3 wave(float x){
  // Red to violet; all of them together are white.
  vec3 c=vec3(bell((x-.12)*3.4)+.34*bell((x-1.)*6.),bell((x-.45)*3.9),bell((x-.82)*3.7));
  return c;
}
vec2 center(){return vec2(.3*lens.x+.12*sin(.24*swift),.1*lens.y);}
// 1 inside a swallow at the origin which flies up.
float swallow(vec2 q,float phase,float soft){
  float flap=sin(phase);
  q.y+=.2*(flap-.25)*q.x*q.x;
  q.x*=1.12+.2*flap;
  vec2 uv=vec2(q.x/1.3,q.y)*.5+.5;
  if(min(uv.x,uv.y)<.01||max(uv.x,uv.y)>.99)return 0.;
  float d=(texture2D(cartoons,uv/${across}.).r-.502)*.44;
  // Quills fan out from the shoulders, bright along each rib.
  float quill=.5+.5*cos(26.*atan(q.x,q.y+.75));
  float body=bell(7.*q.x)*smoothstep(.7,.2,abs(q.y));
  return smoothstep(-soft,soft,d)*(.2+.5*quill*quill*smoothstep(.0,.07,d)+.55*body+.5*bell(34.*d));
}
// Everything behind the glass is white. x: which color of the light looks at it.
// near: the same place for things close to the glass. soft: how far the next color lies.
float source(vec2 q,vec2 near,float x,float soft){
  float r=length(q),a=atan(q.y,q.x);
  // Lace of light: circles that run outward, and a star of rays.
  float run=fract(3.1*log(r+.05)-.22*swift)-.5;
  float s=.85*bell(run/(.066+1.6*soft/(r+.05)))*(.45+.55*cos(petals*a+.6*swift));
  float ray=abs(sin(.5*petals*(a-.05*swift)))*r;
  s+=.8*bell(ray/(.03+.45*petals*soft))*smoothstep(.05,.3,r)*(.35+.9*lightBand(int(11.9*fract(.7*r))));
  s*=1.-.93*omen.x;
  s+=.55*bell(5.2*r)*(1.-.8*omen.x);
  // The bird. When the music calls it is seven birds in one place.
  float k=min(6.,floor(x*7.)),b=bird.z;
  vec2 at=bird.xy;
  float size=bird.w;
  if(omen.x>0.){
    float turned=flock.x*(k-3.)/7.*tau+flock.w;
    at=mix(at,vec2(1.28*sin(turned),.8*cos(turned))*.74,flock.y);
    b=mix(b,-turned-.5*pi*flock.z,flock.y);
    size=mix(size,.25,flock.y);
  }
  vec2 e=turn(-b)*(near-at)/size;
  // The lace pales behind it.
  s*=1.-.8*bell(1.1*length(e))*(1.-flock.y);
  if(dot(e,e)<3.)s+=mix(1.25,2.7,flock.y)*swallow(e,6.3*swift+1.3*k*flock.y,.012+soft/size);
  // Its light lies on the glass around it, and in a wake behind.
  s+=(.03+.1*omen.x+.1*flock.y)*bell(length(e)*mix(.9,.62,flock.y));
  if(flock.y>0.){
    float behind=mod(atan(q.x/1.28,q.y/.8)-(flock.x*(k-3.)/7.*tau+flock.w),tau);
    behind=flock.w>=0.?tau-behind:behind;
    s+=.9*flock.y*bell((length(q/vec2(1.28,.8))-.74)*13.)*exp(-1.9*behind);
  }
  return max(s,0.);
}
vec3 sky(vec3 ray,vec2 xy){
  vec2 p=xy-center();
  float r=max(length(p),1e-4),px=max(fwidth(p.x),fwidth(p.y));
  // The cut of the glass: wheel within wheel, each grows into the next.
  float depth=1.75*log(r)-2.*passage+.12*lens.z,i=floor(depth),v=depth-i;
  float odd=mod(i,2.);
  float wheel=(odd<.5?1.:-1.)*(.07*swift+.12*lens.w+.05*kickTurn);
  float a=atan(p.y,p.x)+wheel;
  float step_=tau/petals,m=(floor(a/step_)+.5)*step_;
  float u=2.*(a-m)/step_,s=sign(u);
  u=abs(u);
  bool kite=u<v;
  // Each face leans its own way, and bends what lies behind it by that much.
  float here=m-wheel;
  vec2 out_=vec2(cos(here),sin(here)),side=vec2(-out_.y,out_.x)*s;
  vec2 lean=kite?out_*(odd<.5?.9:-.55)+side*.22*smoothstep(0.,.05,u):-out_*.35+side*.95;
  float bow=kite?(v-.5):(u-.5);
  vec2 bend=(.05+.85*r)*lean*(.2+.1*bow);
  bend*=.12+.88*open_;
  float thick=min(kite?(v-u)*.7:(u-v)*.7,min(v,1.-v))*r*.55;
  float ridge=min(thick,kite?u*r*step_*.5:9.);
  vec4 color=fieldAt(neuralA,field1,16,p*1.3+.05*swift);
  vec4 cloud=fieldAt(neuralB,field2,8,p*2.6-.07*swift);
  // Every color is bent a little more than the one before it.
  vec3 light=vec3(0.),sum=vec3(0.);
  float fan=spread_*(1.+.5*color.x);
  float smear=length(bend)*fan/float(waves_);
  for(int k=0;k<waves_;k++){
    float x=(float(k)+.5)/float(waves_);
    vec3 c=wave(x);
    vec2 q=p-bend*(1.+fan*(x-.5));
    light+=c*source(q,p-bend*(.1+.75*fan*(x-.5)),x,px+smear);
    sum+=c;
  }
  light*=3./(sum.x+sum.y+sum.z)*vec3(sum.y/sum.x,1.,sum.y/sum.z)*1.;
  // The glass itself is dark, and faintly the color of its mood.
  float tilt=dot(lean,normalize(vec2(sin(.3*swift),cos(.23*swift))));
  vec3 body=mix(mix(dye[0],dye[1],sat(.5+.7*lean.x*lean.y+.4*cloud.x)),dye[2],.4*sat(tilt));
  float depth_=kite?v:1.-u*.7;
  vec3 col=body*(.035+.34*sat(.3+tilt)*depth_*depth_+.05*cloud.y)*(1.-.5*omen.x);
  col+=light*(.62+.3*sat(tilt));
  // A face that looks to the lamp shines for a moment.
  float shine=pow(sat(tilt*.5+.52+.05*cloud.z),26.)*pow(sat(1.-depth_+.15),2.);
  col+=mix(vec3(1.),dye[2],.4)*shine*(.3+.9*glintHit.z)*open_;
  float line=bell(ridge/(.0022+1.1*px))*open_;
  float seam=fract(3.*atan(p.y,p.x)/tau+.5*depth+.05*swift);
  vec3 fire=clamp(abs(fract(seam+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);
  col=mix(col,(.2+.8*fire)*(.16+.5*lightLevel.y),.75*line);
  // The heart.
  col+=vec3(1.,.97,.92)*bell(16.*r)*(.5+.6*mass.x)*open_;
  // The beam that brings the white light in from the left.
  float beam=omen.x*smoothstep(0.,1.,omen.y+.6*p.x)*(1.-smoothstep(2.6,3.6,omen.y))*(1.-smoothstep(-.05,.02,p.x));
  col+=vec3(1.,.98,.94)*beam*(.9*bell(190.*p.y)+.14*bell(20.*p.y));
  col*=1.-.3*smoothstep(.9,2.2,r);
  return col*1.25;
}
`;

// A rose cut in glass, wheel within wheel, with nothing but white light behind it.
// All color is the glass: it bends red a little less than blue. A white swallow
// flies behind it, a different one in every face. When the music calls the glass
// goes still and clear, and the bird falls apart into the seven it was made of.
export function prism(models, seed) {
  const w = studio(models, seed, 'prism', { bloom: 0.14, exposure: 0.9 });
  w.palette([0x0b3bd6, 0x5a1fd0, 0x18b7e8], [0x1a2ae0, 0xc01f8a, 0x2f8cff], [0x0a6fd0, 0x7a1fd8, 0xff5a6a]);
  const order = [6, 8, 9, 10, 12][Math.min(4, Math.floor((w.design[9] + 1) * 2.4999))];
  const u = w.uniforms;
  u.passage = uniform(0);
  u.spread_ = uniform(0.3);
  u.open_ = uniform(1);
  u.kickTurn = uniform(0);
  u.bird = uniform(new T.Vector4());
  u.flock = uniform(new T.Vector4());
  const cartoons = new Cartoons(models, ['swallow']);
  u.cartoons = uniform(cartoons.texture);
  w.dispose = () => cartoons.texture.dispose();
  const omen = omens(w, { rest: 34, first: 18, rise: 1.4, hold: 10.6, fall: 2 });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  backdrop(w, `const float petals=${order}.;` + roseGLSL);

  let bed = 0,
    kick = 0;
  w.simulations.push((dt) => {
    cartoons.step();
    const { punch } = w.meter.response,
      hit = Math.max(0, punch[0] - bed);
    bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
    kick += (hit - kick) * -Math.expm1(-dt * (hit > kick ? 22 : 3));
    u.kickTurn.value += dt * (still.matches ? 0.1 : 1.2) * kick;
  });
  w.updates.push(() => {
    const t = w.time,
      calm = still.matches,
      rare = omen.value.y,
      asleep = 1 - omen.value.x;
    const path = (calm ? 0.012 : 0.03) * t + 0.006 * w.movement.travel + u.salt.value;
    u.passage.value =
      MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : path - Math.floor(path);
    u.spread_.value = 0.62 + 0.24 * Math.sin(0.37 * t) + (calm ? 0.2 : 1) * kick;
    u.open_.value = asleep;
    // A slow figure of eight, always toward where it is going.
    const s = (calm ? 0.2 : 0.42) * t + 9 * u.salt.value,
      x = 0.78 * Math.sin(s),
      y = 0.36 * Math.sin(2 * s),
      heading = Math.atan2(-0.78 * Math.cos(s), 0.72 * Math.cos(2 * s));
    const hold = omen.value.x;
    u.bird.value.set(x * (1 - hold), y * (1 - hold), heading * (1 - hold), mix(0.5, 0.6, hold));
    const age = Math.max(0, rare),
      part = smooth(3.4, 5.6, age),
      join = smooth(9.6, 11.6, age);
    u.flock.value.set(
      part * (1 - join),
      part * (1 - join),
      part * (1 - join),
      0.34 * Math.max(0, age - 4.2) * (1 - join),
    );
    w.view([0, 0, 10], [0, 0, 0], 39.8, 1);
  });
  w.hero = () => {
    const { x, y } = u.lens.value;
    return onGlass(w, 0.3 * x + 0.12 * Math.sin(0.24 * w.time), 0.1 * y, 0.6, -0.07 * w.time);
  };
  return w;
}
