import { paintGLSL, plate } from '../freighter-words.js';
import { lamps, stuff } from './freighter-hull.js';
import { volumeGLSL } from './freighter-nebula.js';

const v3 = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(',')})`;

// What all parts of the picture agree on: where the light comes from and how much.
export const lightGLSL = /* glsl */ `
uniform vec3 sun,sunLight,giantWay,giantLight,floorLight;
uniform vec4 burn;             // thrust, glow, what the gas shows, seconds
uniform vec3 fire;
uniform mat4 ship;             // turns the ship; it never leaves the origin
uniform vec4 course;           // gas, stones, ground below, height above the ring
uniform vec4 trip;             // way in the gas (tiles), among stones, over ground, ghost
`;

// The sky: a giant with rings against the sun, stars, and what the nebula lets through.
// The march starts a ninth of a step later at each of nine neighbours. The mean of any three
// by three of them has no grain left, and four looks between the pixels are enough for it.
export const calmGLSL = /* glsl */ `
vec4 calm(sampler2D from){
  vec2 size=vec2(textureSize(from,0)),p=gl_FragCoord.xy/frame*size-.5,i=floor(p),f=p-i;
  vec2 a=(i-.5+1./(2.-f))/size,b=(i+1.5+f/(1.+f))/size,u=(2.-f)/3.,v=(1.+f)/3.;
  return u.x*u.y*texture2D(from,a)+v.x*u.y*texture2D(from,vec2(b.x,a.y))+u.x*v.y*texture2D(from,vec2(a.x,b.y))+v.x*v.y*texture2D(from,b);
}
`;

export const heaven = /* glsl */ `
${lightGLSL}
${volumeGLSL}
uniform vec4 globe;
uniform vec3 axis;
uniform sampler2D behind,yonder;
uniform vec2 frame;            // size of the picture
${calmGLSL}
float pixel;
float grit(vec2 p,float chance,float px){
  vec2 id=floor(p),q=fract(p)-.5;
  float k=hash21(id+salt);
  q-=.6*(vec2(fract(k*71.3),fract(k*331.7))-.5);
  float bright=pow(fract(k*917.),9.);
  float r=.009+.018*bright+.5*px;
  return step(1.-chance,k)*exp(-dot(q,q)/(r*r))*(.12+4.*bright)*min(1.,.0008/(r*r)+.05);
}
vec3 stars(vec3 d){
  // Six faces of a cube, so that there is no pole in the picture.
  vec3 a=abs(d);
  vec2 q=a.x>a.y&&a.x>a.z?d.yz/d.x:a.y>a.z?d.zx/d.y:d.xy/d.z;
  float side=a.x>a.y&&a.x>a.z?sign(d.x):a.y>a.z?2.+sign(d.y):5.+sign(d.z);
  q=q*21.+side*31.;
  float s=grit(q*1.4,.16,pixel*36.)*1.9+grit(q*4.3+7.,.12,pixel*110.);
  return s*mix(vec3(1.,.8,.62),vec3(.62,.78,1.),fract(dot(floor(q*1.4),vec2(.37,.71))));
}
float dark(vec3 at){
  // The shadow of the giant falls a long way.
  vec3 q=at-globe.xyz;
  float b=dot(q,sun);
  return b>0.?1.:smoothstep(globe.w*.96,globe.w*1.02,length(q-b*sun));
}
float lane(float r,float px){
  // Rings: broad bands, gaps, and grooves as fine as the lens can tell apart.
  float soft=1.-smoothstep(.002,.012,px),mid=1.-smoothstep(.008,.05,px);
  float v=.5+.95*(noise(vec2(r*11.,1.7+salt))-.45)+.34*(noise(vec2(r*43.,5.))-.5)*mid;
  v+=.3*(noise(vec2(r*190.,3.))-.5)*soft+.2*(noise(vec2(r*610.,9.))-.5)*(1.-smoothstep(.0006,.004,px));
  v*=1.-.94*bell((r-1.93)*34.);
  v*=1.-.7*bell((r-2.31)*90.);
  return sat(v)*smoothstep(1.28,1.42,r)*(1.-smoothstep(2.52,2.56,r))*mix(.35,1.,smoothstep(1.45,1.62,r));
}
float rimOf(vec3 n,vec3 d){return 1.-sat(-dot(n,d));}
vec3 giant(vec3 n,vec3 d){
  vec3 east=normalize(cross(axis,vec3(.2,.1,1.))),north=axis;
  vec3 k=vec3(dot(n,east),dot(n,north),dot(n,cross(east,north)));
  float lat=k.y,lon=atan(k.x,k.z);
  // Belts that shear past each other and curl at the seams.
  float jet=sin(lat*23.+salt)+.6*sin(lat*41.+2.*salt);
  vec2 q=vec2(lon*5.+.35*jet+.004*clock*(1.+jet),lat*19.);
  vec2 eye=vec2(lon-globeStorm.x,lat-globeStorm.y)*vec2(1.,2.3);
  float storm=length(eye);
  q+=turn(5.*exp(-storm*storm*60.))*(eye*30.)-eye*30.;
  float amp=.95,curl=0.;
  for(int i=0;i<5;i++){
    float k=float(i);
    vec2 push_=vec2(noise(q*vec2(.55,.9)+7.*k+salt),noise(q*vec2(.7,.5)-11.*k+salt))-.5;
    curl+=push_.y*amp;
    q=(q+amp*vec2(2.6,1.5)*push_)*1.5;
    amp*=.93;
  }
  float fine=noise(q*vec2(.16,.3))*.6+noise(q*vec2(.35,.9)+3.)*.4;
  float silk=noise(q*vec2(.22,1.9)+9.)*.6+noise(q*vec2(.5,4.1))*.4;
  float belt=.5+.5*sin(lat*21.+1.6*curl+salt);
  vec3 c=mix(dye[1]*.5+vec3(.012,.01,.014),mix(dye[0],vec3(1.,.82,.62),.4)*.62,smoothstep(.2,.95,.62*belt+.7*(silk-.1)*fine+.12));
  c=mix(c,mix(dye[2],dye[0],.5)*.5,.5*smoothstep(.5,.95,fine));
  c=mix(c,mix(dye[2],vec3(1.,.8,.6),.25)*(.12+.75*fine*silk+.25*silk),.85*smoothstep(.2,.1,storm+.05*(fine-.5)));
  float light=dot(n,sun);
  // Dusk is red and wide on a world with so much air.
  float day=smoothstep(-.06,.42,light);
  vec3 lit=c*day*mix(vec3(1.4,.5,.22),vec3(1.),smoothstep(-.02,.4,light))*3.7*sunLight;
  float s=-dot(n,axis)/dot(sun,axis);
  if(s>0.)lit*=1.-.8*lane(length(n+s*sun),.004);
  // The night side is not quite black: it glows from within, and storms light it up.
  float bank=smoothstep(.45,.85,fine);
  lit+=mix(dye[2],dye[1],.5)*.02*(.3+bank)*(1.-day);
  // The ring lights the night from the side on which it catches the sun.
  float under_=sat(.55-1.1*lat*sign(sun.y+.0001));
  lit+=c*(1.-day)*mix(dye[0],vec3(1.,.85,.7),.4)*sunLight*(.05+.16*under_*under_)*smoothstep(1.,.1,rimOf(n,d));
  lit+=mix(dye[0],vec3(1.),.3)*(1.-day)*bank*bank*lightBand(int(6.+3.*lat+3.*k.x))*.05;
  float rim=1.-sat(-dot(n,d));
  float dusk=smoothstep(-.42,.25,light);
  lit+=mix(dye[0],dye[1],smoothstep(.7,.98,rim))*(pow(rim,7.)*2.4+pow(rim,2.5)*.16)*dusk*dusk*sunLight;
  return lit;
}
vec3 sky(vec3 ray,vec2 xy){
  pixel=length(fwidth(ray))*.7;
  vec3 o=cameraPosition+vec3(0.,course.w,0.);
  vec3 c=stars(ray)*.8+vec3(.0008,.001,.0022);
  // The nebula it is bound for stands behind everything else.
  vec4 yond=calm(yonder);
  c=c*yond.a+yond.rgb;
  vec3 q=o-globe.xyz;
  float b=dot(q,ray),near=sqrt(max(0.,dot(q,q)-b*b))/globe.w;
  // The sun, close to the limb.
  float toSun=dot(ray,sun);
  float off=1.-toSun;
  float disc=smoothstep(.000022,.000012,off),halo=.00009/(off+.00006)+.0009/(off+.004)*.2+.008*pow(max(0.,toSun),24.);
  // The lens: a thin cross, and a streak along the horizon of the picture.
  vec3 across=normalize(cross(sun,vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])));
  vec2 flare=vec2(dot(ray,across),dot(ray,cross(across,sun)));
  halo+=step(0.,toSun)*(.35*exp(-abs(flare.y)*900.-abs(flare.x)*7.)+.5*exp(-abs(flare.x)*1300.-abs(flare.y)*22.)+.4*exp(-abs(flare.y+flare.x*.6)*1300.-abs(flare.x)*30.)+.4*exp(-abs(flare.y-flare.x*.6)*1300.-abs(flare.x)*30.));
  float hid=b<0.?smoothstep(.985,1.02,near):1.;
  vec3 star=mix(vec3(1.,.86,.66),dye[2],.12);
  c+=star*disc*30.*hid*sunLight;
  // A breath of air round the limb.
  if(b<0.){
    float air=max(0.,near-1.);
    vec3 limb=normalize(q-b*ray);
    c+=mix(dye[1],dye[0],.4)*(1.5*exp(-air*150.)+.3*exp(-air*34.)+.05*exp(-air*7.))*pow(smoothstep(-.5,.75,dot(limb,sun)),2.)*sunLight;
  }
  float h=globe.w*globe.w-(dot(q,q)-b*b),t=1e6;
  if(h>0.&&b<0.){
    float edge=smoothstep(0.,pixel*3.*length(q)/globe.w,1.-near);
    t=-b-sqrt(h);
    c=mix(c,giant((q+t*ray)/globe.w,ray),edge);
  }
  float a=-dot(q,axis)/dot(ray,axis);
  if(a>0.&&a<t){
    vec3 p=q+a*ray;
    float r=length(p)/globe.w;
    if(r>1.25&&r<2.6){
      float px=a*pixel/(globe.w*max(.02,abs(dot(ray,axis))));
      float v=lane(r,px);
      // Seen against the light the thin parts shine and the thick ones are dark.
      float against=step(0.,-dot(sun,axis)*dot(ray,-axis));
      float through=v*exp(-2.6*v)*2.1,back=v;
      float ahead=pow(sat(toSun),6.);
      vec3 ice=mix(mix(dye[0],vec3(1.,.8,.6),.3),mix(dye[1],vec3(.8,.84,.9),.35),smoothstep(.3,.8,noise(vec2(r*17.,4.))));
      float shade=mix(.012,1.,dark(o+a*ray));
      vec3 glow=ice*mix(back*.4,through*(.16+1.05*ahead),against)*shade*sunLight;
      // The belts of the giant light the ring a little where the sun does not.
      glow+=ice*v*giantLight*.05;
      float close=1.-smoothstep(20.,330.,a);
      float cover=sat(v*1.5+.12*smoothstep(1.3,1.6,r)*smoothstep(2.56,2.5,r))*(1.-.8*close);
      c=c*(1.-cover)+glow*(1.-.94*close);
      hid*=1.-.8*cover;
    }
  }
  c+=star*halo*hid*sunLight*(.75+.5*mass.w);
  vec4 gas=calm(behind);
  return c*gas.a+gas.rgb;
}
`;

// Ground of the dust moon. Lengths are those of the ship: its containers are one long.
export const landGLSL = /* glsl */ `
const float ROUND=620.;
float crater(vec2 p,float size,float chance){
  p=p/size+.07*vec2(noise(p*2.7/size),noise(p*2.7/size+31.))+.025*vec2(noise(p*9./size),noise(p*9./size+31.));
  vec2 id=floor(p);
  float h=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 c=id+vec2(i,j);
    float k=hash21(c+3.7);
    if(k>chance)continue;
    vec2 at=c+.5+.6*(vec2(fract(k*91.7),fract(k*433.1))-.5);
    // Few are large. Old ones are worn down.
    float r=.07+.36*sq(sq(fract(k*57.3))),d=length(p-at)/r,old=.35+.65*fract(k*213.);
    if(d<2.4){
      float in_=-.34+.46*min(d*d*d,1.2)+.05*exp(-d*d*30.),out_=.12*exp(-4.5*max(0.,d-1.));
      h+=old*r*mix(in_,out_,smoothstep(.9,1.12,d));
    }
  }
  return h*size;
}
float land(vec2 p,float fine){
  float h=7.*(noise(p*.017+3.)-.5)+3.*(noise(p*.049)-.5)+1.1*(noise(p*.15)-.5)+.34*(noise(p*.47)-.5);
  // Wind that is long gone has combed the dust.
  vec2 w=vec2(.93*p.x+.37*p.y,.93*p.y-.37*p.x);
  float comb=noise(vec2(w.x*.05+.9*noise(p*.04),w.y*.62+1.6*noise(p*.09)));
  h+=.5*comb*comb;
  h+=crater(p,64.,.75)+crater(p+17.,21.,.5);
  if(fine>0.)h+=fine*(.1*(noise(p*1.3)-.5)+.035*(noise(p*4.1)-.5)+crater(p+5.,5.3,.3));
  return h;
}
`;

const ghostGLSL = /* glsl */ `
uniform sampler2D ghost;
// How much of the ship is at this place, and how light falls on it, out of focus by some halvings.
vec3 likeness(vec2 p,float blur){
  // What lies aft of the engines is drawn out into rags.
  p.x=p.x<-4.6?-4.6+.42*(p.x+4.6):p.x;
  return textureLod(ghost,(p-vec2(-8.5,-3.8))/vec2(16.,8.),blur).rgb;
}
`;

// Gas and dust, marched at less than half the size of the picture. What lies before the
// ship and what lies behind it are kept apart, so that the hull has a sharp edge in both.
export const marchVertex = /* glsl */ `
varying vec3 direction;
void main(){
  vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
  direction=transpose(mat3(viewMatrix))*v.xyz;
  gl_Position=vec4(position.xy,0.,1.);
}
`;
// The mean of three by three. What is left of the grain after this is taken by calm().
export const settle = /* glsl */ `
precision highp float;
uniform sampler2D before,behind,yonder;
layout(location=0) out highp vec4 front;
layout(location=1) out highp vec4 back;
layout(location=2) out highp vec4 far;
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy),end=textureSize(before,0)-1;
  front=back=far=vec4(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    ivec2 q=clamp(at+ivec2(i,j),ivec2(0),end);
    front+=texelFetch(before,q,0)/9.;
    back+=texelFetch(behind,q,0)/9.;
    far+=texelFetch(yonder,q,0)/9.;
  }
}
`;
const yonder = 12; // steps through the far nebula
export const march = (stageGLSL, steps) => /* glsl */ `
${stageGLSL}
${lightGLSL}
${volumeGLSL}
${ghostGLSL}
uniform vec4 thought;          // where a wave of light began, how far it has come
uniform vec4 thoughtLook;      // how bright, how wide, size of the ghost, how far it is off
uniform mat4 ghostHome;
uniform float unravel;         // to 1 the ghost comes apart from the stern, to 2 what is left drifts off
uniform float early;           // the voyage begins, or nears its end
uniform float whirl;           // now and then all of it turns round the ship,
uniform float fleet;           // and the ghost does not come alone
varying vec3 direction;
layout(location=0) out highp vec4 front;
layout(location=1) out highp vec4 back;
layout(location=2) out highp vec4 far_;
const float TILE=38.;
// Askew, so that nothing in it lies along the ship.
const mat3 ASKEW=mat3(.7071,.5,.5,-.5,.8536,-.1464,-.5,-.1464,.8536);
// One place in the gas: how thick it is, how bright a front; its color, and the light.
float puff(vec3 place,float near,float open,out vec3 hue,out float thread,out vec4 h,out vec4 f){
  // The dream is stirred by itself, and once more, much smaller, gives it threads.
  h=gasAt(place.zxy*.9+.31+.11*swift*vec3(.02,.03,0.));
  place+=.16*(h.rgb-.5)*(.4+h.a/(3.+h.a));
  vec4 g=gasAt(place);
  f=gasAt(place.yzx*3.3+.8*(h.rgb-.5));
  thread=mix(.4,rich(f.a),near);
  // Only the thick of it is there at all: the rest is black, and one sees in between.
  float mass_=rich(g.a)+.75*(thread-.5);
  // Fronts: thin sheets where the gas begins, with a haze behind them.
  float sheet=bell((mass_-.62)*5.5),haze=sq(sat((mass_-.62)*1.5));
  // Light falls into it from one side, so that it has a form: edges burn, bodies are dark.
  float ahead=gasAt(place+ASKEW*vec3(.35,.8,-.48)*.055).a;
  float lit=sat(.42+1.1*(rich(g.a)-rich(ahead))+.7*(thread-.5));
  vec3 c=mix(g.rgb,f.rgb,.3);
  float grey=dot(c,vec3(.3,.5,.2));
  // A bright dream is no brighter here than a dark one, but keeps its colors.
  c=max(vec3(0.),mix(vec3(grey),c,1.2))/(dream.z+.25);
  c=parted(c,rich(gasAt(place.yzx*.45+.6).a));
  hue=c*c*(.004+.4*lit*lit*lit+.42*sheet*lit*lit);
  return (2.8*sheet+.5*haze)*smoothstep(.52,.9,rich(h.a)+open);
}
// One pure color would burn out flat: the brightest spill into the others.
vec3 mild(vec3 hue){
  return 1.3*hue/(1.+1.7*max(hue.r,max(hue.g,hue.b)))+.02*dot(hue,vec3(1.));
}
void main(){
  front=back=far_=vec4(0.,0.,0.,1.);
  vec3 d=normalize(direction),o=cameraPosition;
  vec2 cell=mod(floor(gl_FragCoord.xy),3.);
  float grain=(3.*mod(cell.x+cell.y,3.)+mod(cell.x+2.*cell.y,3.)+.5)/9.;
  vec3 hue;
  float thread;
  vec4 h,f;
  // Far off, behind the giant: a shell of the same gas that no flight brings nearer.
  float yond=1.-smoothstep(.5,.9,course.x);
  if(yond>0.){
    // It is thickest round the sun, so that there is some where the voyage begins.
    float open=.1+(.06+.4*early)*smoothstep(.6,1.,dot(d,sun));
    vec3 sum=vec3(0.);
    float through=1.;
    for(int i=0;i<${yonder};i++){
      float t=(float(i)+grain)/${yonder}.;
      float dense=puff(d*(.62+.5*t)+vec3(.37+.05*trip.x,.21*salt,.6),.8,open,hue,thread,h,f);
      float a=1.-exp(-dense*(.5+2.4*thread)*yond/${yonder}.);
      sum+=through*a*mild(hue*(.5+1.4*thread))*(1.4-.6*t);
      through*=1.-a;
    }
    far_=vec4(sum,through);
  }
  float dust=course.z<60.?1.:0.;
  if(course.x<.004&&dust<.5)return;
  // Where the ray comes closest to the ship, which lies along x.
  float dx=dot(d,ship[0].xyz),ox=dot(o,ship[0].xyz);
  float level=max(.02,1.-dx*dx),split=clamp((ox*dx-dot(o,d))/level,.5,200.);
  float body=clamp(ox+split*dx,-6.,5.);
  split=max(.5,dot(ship[0].xyz*body-o,d));
  float end=104.+50.*fleet;
  if(dust>.5&&d.y<0.)end=min(end,(o.y+course.z+.5)/-d.y);
  vec3 sum=vec3(0.);
  float through=1.,last=.3;
  bool before=true;
  float facing=pow(sat(dot(d,sun)),5.);
  for(int i=0;i<${steps};i++){
    float t=.3+(end-.3)*pow((float(i)+grain)/${steps}.,1.55);
    float gap=t-last;
    last=t;
    if(before&&t>split){front=vec4(sum,through);sum=vec3(0.);through=1.;before=false;}
    vec3 p=o+t*d;
    // The gas parts at the bow, slides along the hull and closes behind it in a curl.
    vec3 q=transpose(mat3(ship))*p;
    float r=length(q.yz),long_=clamp(q.x,-6.,5.2);
    float girth=2.1*smoothstep(7.5,2.,q.x)*smoothstep(-34.,-5.,q.x);
    float inner=sqrt(max(0.,r*r-girth*girth))/max(r,.01);
    float wake=smoothstep(3.,-9.,q.x)*exp(-r*.2);
    vec3 s=q;
    s.yz=turn(wake*(1.6+.5*sin(.23*q.x+.4*swift))+whirl*exp(-r*.045))*(q.yz*inner);
    vec3 place=ASKEW*s/TILE+ASKEW[0]*trip.x+vec3(0.,.13*salt,.29*salt);
    float dense=0.;
    vec3 light=vec3(0.);
    if(course.x>.004){
      // Far away its threads are finer than the march can see.
      dense=puff(place,exp(-t*t*.0006),0.,hue,thread,h,f)*smoothstep(1.,12.,t)*course.x*smoothstep(0.,.35,inner);
      // It leaves room round the ship, and a clearing through which we see it.
      dense*=mix(.05,1.,smoothstep(2.4,11.,r+max(0.,abs(q.x)-6.)));
      if(before)dense*=.6*mix(.04,1.,smoothstep(.7,2.1,length(cross(d,normalize(o)))*length(o)/6.));
      // It is awake round the ship. Far from it the gas is only a dark shape.
      hue=mild(hue*(.1+1.55*exp(-length(q)*.032)));
      light=hue*(1.75+.9*mass.y+.9*burn.z);
      // A thought runs through it.
      float far=length(p-thought.xyz),wave=bell((far-thought.w)/thoughtLook.y);
      light*=1.+thoughtLook.x*wave;
      light+=hue*fire*burn.y*6./(1.+.12*dot(q+vec3(7.,0.,0.),q+vec3(7.,0.,0.)));
      if(trip.w>.003){
        // It has looked at the ship for long enough, and shows it to itself: larger than
        // life, pale, with lights behind its windows, worn through where the gas is thin.
        vec3 e=(ghostHome*vec4(p,1.)).xyz;
        // The others go with it farther off, one ahead and one behind.
        float place_=fleet>0.?clamp(floor(.5-e.z/5.),0.,2.):0.;
        e+=place_>1.5?vec3(13.,-6.,10.):place_*vec3(-10.5,-3.8,5.);
        float here_=trip.w*(place_>.5?fleet:1.);
        float astern=smoothstep(1.,-8.,e.x);
        // What the front has passed is drawn out aft into filaments, and is gas again.
        float edge_=mix(-17.,13.,min(unravel,1.)),past=edge_-e.x,drift=max(0.,unravel-1.);
        float loose=sat(past/2.);
        vec2 was=e.xy;
        e.xy+=(h.rg-.5)*(.34+1.5*astern)+(f.rg-.5)*(.1+.6*astern);
        vec3 fine=likeness(e.xy,.6);
        float soft=likeness(e.xy,4.2).r;
        // Every edge trails smoke, aft and upward.
        float smoke=likeness(e.xy+vec2(2.2,-.7)*thread,3.4).r*(1.-fine.r);
        float form=smoothstep(.15,.7,fine.r+(.5+.9*astern)*(thread-.6)+.55*smoke*thread)*exp(-sq(e.z/.6))*here_*(1.-loose);
        // The freed matter streams aft in long strands, each drawn out of what the front
        // is passing now, and then thins into the gas.
        float strand=0.;
        if(loose>0.){
          float away=past+14.*drift,y=was.y+(h.g-.5)*(.2+.11*away)+(f.r-.5)*.35;
          // They curl as they trail, each its own way, and break at different places.
          float bend=min(1.,.22*away),lane=floor(y*1.7);
          y+=bend*(.6*sin(was.x*(.9+.5*sin(lane*2.3))+lane*4.1+.35*away+2.5*h.b)
            +.28*sin(was.x*2.6+was.y*2.2+3.*f.b-.6*away));
          float thin=pow(.5+.5*sin(y*9.+9.*h.r+1.7*sin(y*3.1+.4*away)+2.*e.z),4.);
          thin*=mix(1.,smoothstep(-.55,.25,sin(was.x*(1.7+sin(lane*5.1))+lane*7.3+.55*away+3.*f.g)),bend);
          strand=1.3*likeness(vec2(edge_-.2*past+(f.g-.5),was.y+.4*(y-was.y)),.8).r*thin*exp(-.085*away)*(1.-drift)*loose;
          form=max(form,sat(1.6*strand)*exp(-sq(e.z/.8))*here_);
        }
        float rim=fine.r*sat(1.25-soft);
        // The gas it is made of is missing around it.
        vec3 room=(e-vec3(-1.,0.,0.))/vec3(10.,4.6,5.);
        dense*=1.-.96*here_*(1.-loose)*smoothstep(1.3,.5,length(room));
        dense=mix(dense,.5+1.1*thread+5.*rim+1.6*fine.g,form);
        vec3 pale=mix(vec3(.42,.8,1.),dye[1],.25),ember=mix(dye[2],vec3(1.,.5,.2),.4);
        vec3 shine=pale*(.01+.45*fine.g*fine.g*fine.g+2.1*rim*rim+.14*smoke)*(.1+1.5*thread);
        shine=mix(shine,ember*(.05+1.8*rim+.3*fine.g)*(.3+thread),smoothstep(-3.6,-6.5,e.x));
        shine+=vec3(1.,.8,.5)*likeness(e.xy,0.).b*2.4*(1.-loose);
        shine+=pale*strand*1.5;
        light=mix(light,(hue+shine)*(.8+.5*mass.x),form);
      }
    }
    if(dust>.5){
      float high=p.y+course.z;
      // Dust hangs low, and stands up in a wall behind the engines.
      vec4 g=gasAt(vec3(p.x+trip.z,high*1.6,p.z)/27.+.17);
      float body_=rich(g.a);
      float astern=max(0.,-p.x-4.5),wide=2.2+.42*astern;
      float wall=smoothstep(0.,5.,astern)*exp(-sq(p.z/wide))*exp(-max(0.,high)/(.7+.19*astern))*exp(-astern*.02);
      float haze=.012*exp(-max(0.,high)*.42);
      float k=(haze+wall*burn.y*(.5+5.*body_*body_))*smoothstep(-.6,.3,high);
      vec3 tone=mix(dye[0],vec3(.8,.6,.45),.55);
      vec3 shine=tone*(sunLight*(.16+2.1*facing)+giantLight*.12);
      shine+=tone*fire*burn.y*9./(1.+.1*dot(p-vec3(-7.5,0.,0.),p-vec3(-7.5,0.,0.)));
      light=(light*dense+shine*k)/max(1e-4,dense+k);
      dense+=k;
    }
    float a=1.-exp(-dense*gap*.062);
    sum+=through*a*light;
    through*=1.-a;
    if(through<.015&&!before)break;
  }
  if(before)front=vec4(sum,through);
  else back=vec4(sum,through);
}
`;

// The hull. Everything on it has been painted, scraped, patched and painted again.
export const hullVertex = /* glsl */ `
vec3 q=position;
kind=trait.x;seed_=trait.y;worn=trait.z;
if(abs(kind-${stuff.rig}.)<.5||abs(kind-${stuff.glow}.)<.5)q.x+=rig;
home=q;
p=(ship*vec4(q,1.)).xyz;
nn=mat3(ship)*normal;
nl=normal;
`;
export const hullCode = /* glsl */ `
attribute vec3 trait;
uniform mat4 ship;
uniform float rig;
varying vec3 nn,nl,home;
varying float kind,seed_,worn;
`;
export const hullGLSL = /* glsl */ `
${lightGLSL}
${volumeGLSL}
uniform sampler2D shades;
uniform mat4 shadeHome;
uniform float lampOn[${lamps.length}];
varying vec3 nn,nl,home;
varying float kind,seed_,worn;
${paintGLSL}
float sunlit(vec3 at,vec3 n){
  vec3 q=(shadeHome*vec4(at+n*.035,1.)).xyz*.5+.5;
  float sum=0.;
  for(int i=0;i<5;i++){
    vec2 o=i==0?vec2(0.):vec2(i<3?float(2*i-3):0.,i>2?float(2*i-7):0.);
    sum+=step(q.z-.0022,texture2D(shades,q.xy+o*.0011).r);
  }
  return sum*.2;
}
vec3 lampPlace(int i){
  ${lamps.map(([at], i) => `if(i==${i})return ${v3(at)};`).join('')}
  return vec3(0.);
}
vec3 lampTint(int i){
  ${lamps.map(([, tint], i) => `if(i==${i})return ${v3(tint)};`).join('')}
  return vec3(1.);
}
// Panels: a wall is cut into plates, some of those again. Returns a number for each and
// how near the next seam is, in lengths of the ship.
vec2 plates(vec2 p,float high){
  float row=floor(p.y/high),k=hash21(vec2(row,floor(seed_*911.)));
  float wide=high*(1.1+2.4*k);
  float x=p.x/wide+7.*k,col=floor(x);
  vec2 q=vec2(fract(x)*wide,fract(p.y/high)*high),size=vec2(wide,high);
  float id=hash21(vec2(col+31.*row,seed_*577.));
  if(id<.42){
    size.x*=.5;id=fract(id*17.+step(size.x,q.x)*.37);q.x=mod(q.x,size.x);
    if(id<.4){size.y*=.5;id=fract(id*13.+step(size.y,q.y)*.61);q.y=mod(q.y,size.y);}
  }
  vec2 e=min(q,size-q);
  return vec2(id,min(e.x,e.y));
}
vec3 hullAt(){
  vec3 n=normalize(nn),v=normalize(cameraPosition-at),l=normalize(nl);
  int k=int(kind+.5);
  float px=length(fwidth(home))*.7;
  vec2 broad=plates(st,.31),plate=plates(st+3.,.105);
  float seam=max(.8*(1.-smoothstep(.003,.0045+px,broad.y))*min(1.,.006/px),.55*(1.-smoothstep(.0015,.003+px,plate.y))*min(1.,.003/px));
  plate.x=mix(broad.x,plate.x,.55);
  // Wear, seen at three sizes on whichever plane the wall lies in.
  vec2 w=abs(l.y)>.7?home.xz:abs(l.x)>.7?home.zy:home.xy;
  float blot=fbm(w*2.3+seed_*37.),grain=noise(w*23.)*.6+noise(w*71.)*.4;
  // Rain has never fallen on it, but coolant has: streaks run aft.
  float streak=noise(vec2(home.x*1.1+seed_*9.,(abs(l.y)>.7?home.z:home.y)*26.))*noise(vec2(home.x*.6,(home.y+home.z)*7.));
  vec3 bone=mix(vec3(.4,.37,.33),dye[1],.06),red=vec3(.3,.085,.04),iron=vec3(.085,.08,.082);
  vec3 c=bone;
  float rough=.62,metal=0.,bare=worn;
  vec3 shine=vec3(0.);
  if(k==${stuff.paint}){
    c=bone*(.6+.5*plate.x);
    c=mix(c,mix(red,vec3(.34,.2,.07),step(.5,fract(plate.x*7.))),step(.86,fract(plate.x*3.7)));
    // A broad stripe, once the colors of somebody's line.
    c=mix(c,mix(dye[0],red,.55)*.42,step(abs(home.y-.42),.09)*step(2.9,home.x)*.9);
  }else if(k==${stuff.rust}){
    c=mix(red,vec3(.42,.19,.07),blot)*(.55+.7*plate.x);rough=.8;
  }else if(k==${stuff.works}){
    c=iron*(.6+.9*plate.x);rough=.5;metal=.5;
  }else if(k==${stuff.crate}){
    float j=floor(seed_*6.);
    vec3 coat=j<1.?vec3(.32,.1,.045):j<2.?vec3(.09,.17,.2):j<3.?vec3(.3,.235,.1):j<4.?vec3(.12,.15,.09):j<5.?vec3(.38,.36,.32):vec3(.2,.055,.05);
    float rib=.5+.5*sin(st.x*62.);
    float flat_=1.-smoothstep(.01,.06,px);
    c=mix(coat,vec3(dot(coat,vec3(.33))),.3)*(.6+.5*mix(.5,rib,flat_))*(.55+.6*blot);
    // A number, half gone.
    vec2 z=(st-vec2(.2,.36))*vec2(9.,9.);
    float mark=step(.45,hash21(floor(z*vec2(2.,3.))+seed_*91.))*step(0.,z.x)*step(z.x,3.6)*step(0.,z.y)*step(z.y,1.);
    c=mix(c,bone*1.2,.6*mark*step(.35,grain));
    seam=0.;
  }else if(k==${stuff.fin}){
    float line=abs(fract(st.y*11.)-.5);
    c=vec3(.12,.115,.12)*(.7+.5*step(.12,line));rough=.35;metal=.6;
    // They get rid of the heat of the engines.
    float hot=burn.y*smoothstep(1.7,0.,st.y);
    shine+=vec3(1.,.13,.02)*hot*hot*(.35+.65*step(.12,line))*1.1;
  }else if(k==${stuff.bare}){
    c=vec3(.36,.34,.32)*(.6+.5*blot);rough=.33;metal=.85;
  }else if(k==${stuff.throat}){
    float deep=1.-worn;
    // White at the bottom, soot and ember towards the lip.
    float bottom=step(.95,abs(nl.x)),soot=.4+1.1*noise(vec2(st.y*9.,st.x*2.));
    vec3 ember=vec3(1.,.3,.08)*burn.y*(.03+.3*deep*deep)+fire*burn.x*.35*deep*deep;
    return vec3(.004)+mix(ember*soot,(fire+.35)*(.12+4.*burn.x),bottom);
  }else if(k==${stuff.window}){
    float line_=home.x>3.?st.x*21.:st.y*17.;
    float pane=abs(fract(line_)-.5);
    float id=floor(line_);
    float lit=step(.38,hash21(vec2(id,floor(seed_*97.))));
    shine=mix(vec3(1.,.62,.27),vec3(.75,.9,1.),step(.82,hash21(vec2(id,3.))))*lit*(1.-smoothstep(.36,.42,pane))*(.9+.5*mass.z);
    c=vec3(.02,.025,.03);rough=.1;seam=0.;
  }else if(k==${stuff.board}){
    c=bone*.16;seam=0.;rough=.75;
    if(abs(l.z)>.9)c=boardPaint(home.xy,blot,grain);
  }else if(k==${stuff.rig}){
    c=vec3(.42,.2,.04)*(.6+.6*blot);rough=.45;metal=.3;
  }else if(k==${stuff.glow}){
    return vec3(1.,.72,.4)*(.3+2.2*wordsTake.z);
  }else if(k==${stuff.lamp}){
    int i=int(seed_*${lamps.length}.);
    return lampTint(i)*(.25+5.*lampOn[i]);
  }
  if(k<4||k==${stuff.fin}||k==${stuff.bare}){
    // Bare edges, soot by the engines, oil in the seams.
    bare=max(bare*smoothstep(.3,.62,grain+.35*blot),smoothstep(.74,.8,blot*.7+grain*.42));
    c=mix(c,vec3(.33,.3,.27),.55*bare*(1.-metal));
    c*=1.-.62*smoothstep(.2,.5,streak)*(1.-metal*.5);
    c*=mix(1.,.16,smoothstep(-2.9,-5.6,home.x+.9*blot-.4)*.85);
    c*=.74+.5*grain;
    c*=1.-.7*seam;
    rough+=.22*(blot-.4);
  }
  float flood=0.;
  if(k==${stuff.board}){
    float wet;
    c=shipName(c,home,l,px,blot,grain,seam,flood,wet);
    rough=mix(rough,.25,wet);
  }
  // Light: the sun with hard shadows, the giant, the gas around, lamps, and the fire.
  float nv=sat(dot(n,v)),front=dot(n,sun);
  float day=front>0.?sunlit(at,n):0.;
  vec3 half_=normalize(sun+v);
  float gloss=exp2(9.-8.*sat(rough)),spec=pow(sat(dot(n,half_)),gloss)*(gloss+8.)/25.;
  float edge=pow(1.-nv,5.);
  vec3 f0=mix(vec3(.04),c*1.6+.1,metal);
  vec3 key=sunLight*2.9*day*sat(front);
  vec3 sum=c*key*(1.-.6*metal)+key*spec*(f0+edge*.6);
  vec3 fill=giantLight*(.5+.5*dot(n,giantWay))+floorLight*sq(.5-.5*n.y);
  // The gas is a lamp on every side. Look a few steps out into it.
  vec3 glow=vec3(0.);
  if(course.x>.01){
    vec3 base=home/38.+vec3(trip.x,.13*salt,.29*salt);
    for(int i=1;i<4;i++){
      vec4 g=gasAt(base+l*(.05+.075*float(i*i)*.5)+vec3(0.,.02,0.));
      glow+=g.rgb*g.rgb*rich(g.a)*.55;
    }
    glow*=course.x*(.62+.5*mass.y)*(1.+thoughtLit);
  }
  fill+=glow;
  float hollow=.55+.45*smoothstep(-.6,.7,dot(l,normalize(vec3(0.,home.y,home.z)+.001)));
  sum+=c*fill*hollow+f0*(fill*.6+glow*.9)*(.2+2.2*edge)*hollow;
  for(int i=0;i<${lamps.length};i++){
    vec3 way=lampPlace(i)-home;
    float r2=dot(way,way);
    if(r2>6.)continue;
    sum+=c*lampTint(i)*lampOn[i]*sat(dot(l,way/sqrt(r2))*.8+.2)*.075/(.02+r2*(1.+r2));
  }
  // Work lights: they stand on the hull and rake along it.
  vec3 rake=vec3(.66,.58,.46)*1.1;
  vec3 a1=home-vec3(3.2,1.25,-.1),a2=home-vec3(-2.8,1.35,.9);
  sum+=c*rake*(sat(dot(l,-normalize(a1))*.9+.1)*smoothstep(.4,.95,dot(normalize(a1),normalize(vec3(-1.,-.42,.1))))/(.3+.42*dot(a1,a1))
    +sat(dot(l,-normalize(a2))*.9+.1)*smoothstep(.4,.95,dot(normalize(a2),normalize(vec3(-.75,-.75,-.3))))/(.3+.42*dot(a2,a2)))*3.;
  vec3 aft=vec3(-6.4,.05,.12)-home;
  sum+=c*fire*burn.y*sat(dot(l,normalize(aft))*.7+.3)*5./(1.+.55*dot(aft,aft));
  // Work lamps on the name while it is there, and the rig's own over its spray.
  sum+=c*vec3(1.,.78,.52)*flood*.85;
  if(wordsTake.z>0.&&nameSide>0.&&(k==${stuff.board}||k==${stuff.rig})){
    vec2 d=home.xy-vec2(boardAt.w,${(plate.y + 0.1).toFixed(2)});
    sum+=c*vec3(1.,.76,.5)*wordsTake.z*1.3*exp(-3.*d.x*d.x-7.*d.y*d.y)*sat(l.z);
  }
  return sum+shine;
}
`;
