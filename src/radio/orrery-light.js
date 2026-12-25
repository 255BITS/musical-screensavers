import { heavens } from './sky.js';
import { folds } from './orrery-works.js';
import { squeezeGLSL } from './orrery-glass.js';

// The light of the orrery. The same machine is drawn at several sizes, each one
// standing on a planet of the next larger. Everything is lit where it stands:
// by the lamp in the middle of its own machine, and by the sun of the larger one.
export const lightGLSL = /* glsl */ `
uniform vec4 levels[4],globes[9],dawn,scope;   // scope: size of the view, stars, how deep a pulse of light has come, 0
uniform float arms[9];
uniform float tall; // The picture, in pixels
// The light along the line of planets: how far out, how bright, its bearing and
// how many spokes; and whether a second front follows.
uniform vec4 cue;
uniform float again;
// How far the arms stand up before a moment, and how dark it is round them.
uniform float raise,dusk;
// The great machine that ours stands on keeps its own pose. We fall away inside it, so it
// opens out sooner than ours and sinks past the edges of the picture: by how much, and the
// height on the screen that it all moves away from.
uniform float armsFar[9],raiseFar;
uniform vec2 flung;
vec4 past(vec4 clip,bool great){
  if(great)clip.xy=vec2(clip.x*flung.x,mix(flung.y*clip.w,clip.y,flung.x));
  return clip;
}
// Before a moment the arms stand up in a fan, each at its own slope.
const float FAN[8]=float[8](${folds.map((x) => x.toFixed(3))});
uniform vec4 globesFar[9];
uniform float posts[8],postsFar[8],reach[8],reachFar[8];
float front(float r){float a=r-cue.x,b=a+2.6;return .8*(exp(-.6*a*a)+again*exp(-.9*b*b));}
const float HIGH=2.1;
float hash31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise3(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),mix(hash31(i+vec3(0,1,1)),hash31(i+1.),f.x),f.y),f.z);
}
float fbm3(vec3 p){
  float s=.52*noise3(p);
  p=p.yzx*2.03+.7;s+=.26*noise3(p);
  p=p.zxy*2.01+1.3;s+=.14*noise3(p);
  p=p.yzx*2.05+2.1;return s+.08*noise3(p);
}
vec3 spun(vec3 p,float a){float s=sin(a),c=cos(a);return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);}
// Both suns, at a place of one machine: direction and strength.
vec3 lampAt(vec3 p,out float power){
  vec3 d=vec3(0.,HIGH,0.)-p;
  float r2=dot(d,d);
  power=1.9/(.55+.36*r2);
  return d*inversesqrt(r2);
}
// How much of a small round lamp the planets leave. skip is the planet itself.
float shadowed(vec3 p,vec3 l,float far,int skip){
  float open=1.;
  for(int i=0;i<8;i++){
    if(i==skip)continue;
    vec3 d=globes[i].xyz-p;
    float along=dot(d,l);
    if(along<.02||along>far)continue;
    float gap=sqrt(max(0.,dot(d,d)-along*along)),soft=.02+.09*along;
    open*=smoothstep(globes[i].w-soft*.5,globes[i].w+soft*.5,gap);
  }
  return open;
}
// The world itself hides the larger sun from what is low on it.
float dawnAt(vec3 p,vec3 l){
  vec3 d=vec3(0.,-4.6,0.)-p;
  float along=dot(d,l);
  if(along<0.)return 1.;
  return smoothstep(4.35,4.75,sqrt(max(0.,dot(d,d)-along*along)));
}
const vec3 lampTint=vec3(1.,.67,.33),dawnTint=vec3(1.,.72,.45);
// What polished metal sees.
vec3 around(vec3 r,vec3 toDawn){
  vec3 c=mix(vec3(.02,.03,.06),vec3(.05,.09,.2),smoothstep(-.4,.9,r.y));
  c+=vec3(.2,.2,.23)*bell(3.4*(r.y-.55))*(.6+.4*sin(3.*r.x+1.));
  c+=vec3(.26,.24,.24)*smoothstep(.8,.96,r.y);
  c+=vec3(.34,.2,.1)*bell(9.*(r.y+.04));
  c+=dawnTint*(.5*pow(sat(dot(r,toDawn)),6.)+2.6*pow(sat(dot(r,toDawn)),90.));
  return c;
}
// keep: the great machine is a solid thing as well, and holds its light until it is gone.
vec3 haze(vec3 c,vec3 at,float keep){
  vec3 d=at-cameraPosition;
  float far=length(d)/scope.x;
  float thick=1.-exp(-pow(far/52.,1.9));
  // What is far and high loses its light, not its substance: a dark shape with a gleam.
  c=c*mix(1.,mix(.13,.62,keep),thick)+vec3(.0035,.004,.009)*thick;
  // Night falls on all but the ring, the sun and the planets over it.
  if(dusk>0.)c*=1.-(.6-.4*keep)*dusk*max(smoothstep(6.6,10.,length(at-vec3(0.,3.,0.))),.75*smoothstep(1.,-.6,at.y));
  return c;
}
vec3 haze(vec3 c,vec3 at){return haze(c,at,0.);}
`;

export const heavensGLSL = /* glsl */ `
${squeezeGLSL}
// Three octaves of noise, and the slope of each. An octave smaller than the pixel px
// fades into its average.
vec4 rugged(vec3 p,float px){
  vec4 sum=vec4(0.);
  float a=.54,s=1.;
  for(int k=0;k<3;k++){
    float keep=1.-smoothstep(.22,.6,px*s);
    if(keep<.01){sum.x+=.5*a;a*=.5;s*=2.13;continue;}
    vec3 x=p*s+float(k)*vec3(3.1,7.7,1.3),i=floor(x),f=fract(x),u=f*f*(3.-2.*f),du=6.*f*(1.-f);
    float A=hash31(i),B=hash31(i+vec3(1,0,0)),C=hash31(i+vec3(0,1,0)),D=hash31(i+vec3(1,1,0));
    float E=hash31(i+vec3(0,0,1)),F=hash31(i+vec3(1,0,1)),G=hash31(i+vec3(0,1,1)),H=hash31(i+1.);
    float k1=B-A,k2=C-A,k3=E-A,k4=A-B-C+D,k5=A-C-E+G,k6=A-B-E+F,k7=-A+B+C-D+E-F-G+H;
    float v=A+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z;
    vec3 g=du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y);
    sum+=a*vec4(mix(.5,v,keep),g*keep);
    a*=.5;s*=2.13;
  }
  return sum;
}
`;

// The sky of the orrery.
export const nightGLSL = /* glsl */ `
${heavens}
// fbm3 without its smallest octave, which is lost in clouds this large.
float far3(vec3 p){
  float s=.52*noise3(p);
  p=p.yzx*2.03+.7;s+=.26*noise3(p);
  p=p.zxy*2.01+1.3;return s+.14*noise3(p)+.04;
}
vec3 night(vec3 ray){
  vec4 veil=fieldAt(neuralA,field1,16,ray.xz*2.6/(1.2+abs(ray.y))+salt);
  // Stars, and a long bright cloud behind them. It is made in space, not on a map,
  // so it has no seam.
  vec2 uv=vec2(atan(ray.x,-ray.z),asin(ray.y));
  float stars=pinpoints(uv*64.,.12)+pinpoints(uv*137.,.094)*.61;
  float across=dot(ray,normalize(vec3(.42,.8,-.43)))-.24;
  float cloud=far3(ray*2.7+salt),knot=far3(ray*vec3(6.,8.,6.)-salt+cloud*3.);
  float band=bell(across*2.6)*smoothstep(.3,.62,cloud);
  vec3 c=mix(vec3(.5,.74,1.),vec3(1.,.79,.51),knot)*stars*(1.15+.4*scope.y);
  vec3 glow=mix(mix(vec3(.05,.1,.3),dye[0]*.35,.4),mix(dye[1],vec3(1.,.5,.62),.5)*.42,smoothstep(.38,.62,knot));
  c+=glow*(band*(.08+.72*knot*knot)+.13*cloud*cloud);
  c+=mix(vec3(.002,.007,.024),vec3(.011,.007,.026),.5+.3*veil.x)*(.5+.8*bell(1.6*ray.y));
  // The light of the larger sun in the dust between the worlds.
  vec3 to=normalize(levels[0].xyz+vec3(0.,HIGH,0.)*levels[0].w-cameraPosition);
  float near=sat(.5+.5*dot(ray,to));
  c+=vec3(1.,.5,.2)*.05*pow(near,26.)+dye[1]*.014*pow(near,5.);
  if(dusk>0.)c*=1.-.25*dusk;
  return c;
}
`;

// The planets: 0 Mercury to 7 Neptune, 8 the moon. The third one is a world with
// a machine of its own and is drawn elsewhere.
export const planetGLSL = /* glsl */ `
float craters(vec3 q,float size,out float rimLight){
  vec3 i=floor(q*size),f=fract(q*size);
  float deep=0.;rimLight=0.;
  for(int k=0;k<8;k++){
    vec3 g=vec3(k&1,(k>>1)&1,(k>>2)&1);
    vec3 c=i+g+step(.5,f)-1.;
    float h=hash31(c);
    vec3 at=vec3(h,fract(h*57.3),fract(h*131.7))*.6+.2;
    float r=.14+.3*fract(h*17.1),d=length(q*size-c-at)/r;
    if(h<.35)continue;
    deep+=smoothstep(1.,.55,d);
    rimLight+=bell((d-1.)*5.);
  }
  return deep;
}
vec3 skin(int kind,vec3 q,out float gloss){
  gloss=.12;
  vec3 warp=vec3(fbm3(q*2.4+salt),fbm3(q*2.4+salt+7.),fbm3(q*2.4+salt+13.))-.5;
  if(kind==0||kind==8){
    float r1,r2,a=craters(q+.03*warp,3.1,r1),b=craters(q,7.3,r2);
    float sea=smoothstep(.46,.6,fbm3(q*1.7+3.+salt));
    vec3 c=mix(vec3(.4,.37,.35),vec3(.13,.125,.14),sea);
    if(kind==0)c=mix(vec3(.42,.3,.2),vec3(.16,.1,.08),sea);
    return c*(1.-.36*min(a,1.)-.2*min(b,1.)+.4*r1+.22*r2)*(.8+.4*fbm3(q*19.));
  }
  if(kind==1){
    float s=fbm3(q*vec3(1.6,5.,1.6)+2.6*warp);
    return mix(vec3(.24,.1,.03),vec3(.74,.54,.28),smoothstep(.22,.7,s+.1*sin(9.*q.y+5.*warp.x)));
  }
  if(kind==3){
    float land=fbm3(q*2.3+1.4*warp+salt),cap=smoothstep(.82,.88,abs(q.y)+.12*warp.y);
    vec3 c=mix(vec3(.78,.27,.09),vec3(.27,.085,.05),smoothstep(.45,.62,land));
    c=mix(c,vec3(.95,.52,.24),.6*smoothstep(.42,.3,land));
    float cut=bell((q.y+.12+.09*sin(4.*q.x)+.25*warp.z)*26.)*smoothstep(-.2,.3,q.x);
    c*=1.-.62*cut;
    return mix(c*(.75+.5*fbm3(q*17.)),vec3(.95,.93,.92),cap);
  }
  if(kind==4){
    // Belts of rust and soot, torn where they rub, and the old storm.
    vec3 e=q;
    vec2 eye=vec2(atan(q.x,q.z)-.5,(q.y+.32)*2.1);
    float storm=length(eye),stir=fbm3(q*vec3(6.,17.,6.)+4.*warp);
    e.y+=.11*(warp.y+.9*(stir-.45))+.12*exp(-5.*storm*storm)*sin(eye.x*5.);
    float s=.5+.22*sin(e.y*13.+.9)+.17*sin(e.y*23.+2.)+.11*sin(e.y*41.);
    float fine=fbm3(vec3(e.x*7.,e.y*40.,e.z*7.)+3.*warp);
    s+=.75*(fine-.45);
    vec3 c=mix(vec3(.085,.035,.022),vec3(.34,.15,.07),smoothstep(.12,.45,s));
    c=mix(c,vec3(.66,.47,.3),smoothstep(.45,.95,s));
    c=mix(c,vec3(.1,.085,.09),smoothstep(.55,.95,abs(q.y)+.2*warp.x));
    float curl=.5+.5*sin(26.*storm-3.*atan(eye.y,eye.x)-.6*swift);
    c=mix(c,mix(vec3(.3,.03,.012),vec3(.68,.2,.08),curl),smoothstep(.34,.24,storm));
    return mix(c,vec3(.5,.36,.25),.5*bell((storm-.37)*16.));
  }
  if(kind==5){
    float stir=fbm3(q*vec3(3.,19.,3.)+2.*warp);
    float s=.5+.3*sin(q.y*19.+.9*sin(q.y*7.)+1.6*warp.y)+.6*(stir-.45);
    vec3 c=mix(vec3(.24,.14,.06),vec3(.68,.5,.3),s);
    return mix(c,vec3(.1,.1,.1),smoothstep(.62,.95,abs(q.y)));
  }
  gloss=.3;
  if(kind==6){
    // Tipped over on its side: a bright pole, and veils drawn across the dark.
    float stir=fbm3(q*vec3(15.,3.,3.)+3.*warp);
    vec3 c=mix(vec3(.02,.09,.1),vec3(.12,.36,.35),smoothstep(.25,.7,stir+.12*sin(q.x*15.)));
    return mix(c,vec3(.42,.6,.55),.8*smoothstep(.5,1.,q.x+.3*(stir-.45)));
  }
  float s=fbm3(vec3(q.x*2.,q.y*11.,q.z*2.)+2.*warp);
  vec3 c=mix(vec3(.008,.025,.13),vec3(.05,.16,.46),smoothstep(.2,.7,s));
  c=mix(c,vec3(.5,.6,.75),.7*smoothstep(.63,.72,fbm3(vec3(q.x*3.,q.y*21.,q.z*3.)+salt)));
  return mix(c,vec3(.02,.05,.25),.75*smoothstep(.3,.18,length(vec2(atan(q.x,q.z)+.4,q.y*1.9+.45))));
}
`;
