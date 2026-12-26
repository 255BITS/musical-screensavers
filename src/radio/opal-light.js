// The light of the three worlds: what stands in them is drawn with corners,
// the sky, the sea and the clouds are worked out for each ray. The last part
// is the soap film, and the cut it makes through a world.
import { stageGLSL } from './stage.js';

// World coordinates of the sun or the moon, and of the ship on her swell.
const swell = /* glsl */ `
float swell(vec2 p){
  return .07*sin(.9*p.x+1.1*clock)+.05*sin(.7*p.x+1.3*p.y-.9*clock)+.03*sin(2.1*p.y-1.7*p.x+1.6*clock);
}
float lie(vec2 p){return .3*sin(.42*p.x+1.1)*cos(.5*p.y+.4)+.14*sin(.95*p.x-.8*p.y)-.1;}
`;

const move = /* glsl */ `
uniform vec4 leap;
vec3 moved(vec3 p,vec3 kind){
  int part=int(kind.y+.5);
  float k=kind.z;
  if(part==1)p.x+=k*(.05*sin(1.6*clock+1.3*p.y)+.13*mass.x+.05*punch.x);
  else if(part==2){
    p.z+=.16*k*sin(6.*k-5.*clock+p.x);
    p.y+=.05*k*sin(5.*k-4.*clock);
  }else if(part==3)p+=.028*k*vec3(sin(1.4*clock+1.7*p.x+p.y),.5*sin(2.*clock+3.*p.x),cos(1.2*clock+2.*p.z));
  else if(part==4){
    // Out of the water and in again, nose first.
    float a=pi*leap.x,b=a+.9*p.x;
    p=vec3(leap.y,0.,leap.z)+vec3(-1.5*cos(b),-.75+1.75*sin(b),p.z)+p.y*vec3(-cos(b),sin(b),0.);
  }
  return p;
}
`;
export const thingVertex = /* glsl */ `
${stageGLSL}
${move}
attribute vec3 tint,kind;
uniform mat4 shadowAt;
varying vec3 at,normal_,tint_,inShade;
varying vec3 kind_;
void main(){
  vec3 p=moved(position,kind);
  vec4 world=modelMatrix*vec4(p,1.);
  at=world.xyz;
  normal_=mat3(modelMatrix)*normal;
  tint_=tint;
  kind_=kind;
  inShade=(shadowAt*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
  if(kind.y>3.5&&leap.x<=0.)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const shadeVertex = /* glsl */ `
attribute vec3 kind;
void main(){
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  if(kind.y>3.5)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const shadeFragment = 'void main(){gl_FragColor=vec4(1.);}';

export const thingFragment = /* glsl */ `
${stageGLSL}
${swell}
varying vec3 at,normal_,tint_,inShade;
varying vec3 kind_;
uniform sampler2D shade;
uniform vec4 portal,lamps[4],wet;
uniform vec3 keyTo,keyInk,skyInk,groundInk,hazeInk,lampInk;
uniform float lit[14],haze;
float sunAt(float facing){
  vec3 s=inShade;
  if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.))))return 1.;
  float open=0.,bias=.0012+.0022*(1.-facing);
  for(int i=0;i<9;i++){
    vec2 o=vec2(float(i%3)-1.,float(i/3)-1.);
    open+=step(s.z-bias,texture2D(shade,s.xy+o*.00075).r);
  }
  return open/9.;
}
void main(){
  vec3 ray=at-cameraPosition;
  float far=length(ray);
  ray/=far;
  // Nothing stands in front of the film.
  vec3 o=cameraPosition-portal.xyz;
  float b=dot(o,ray),q=dot(o,o)-portal.w*portal.w;
  if(portal.w>0.&&q>0.){
    float h=b*b-q;
    if(h<0.||far<-b-sqrt(h))discard;
  }
  if(wet.x>.5&&at.y<swell(at.xz)-.02)discard;
  vec3 n=normalize(normal_);
  if(dot(n,ray)>0.)n=-n;
  float key=dot(n,keyTo),open=sunAt(sat(key));
  int part=int(kind_.y+.5);
  vec3 light=keyInk*sat(key)*open+mix(groundInk,skyInk,.5+.5*n.y);
  // Cloth and petals let some of the light through.
  if(part==1||part==3)light+=keyInk*(.42*sat(-key)+.12)*mix(.5,1.,open);
  for(int i=0;i<4;i++){
    vec3 d=lamps[i].xyz-at;
    float r=dot(d,d);
    light+=lampInk*lamps[i].w*(.35+.65*sat(dot(n,d*inversesqrt(r+.001))))/(.25+r)*(.75+.5*lightLevel[i]);
  }
  vec3 c=tint_*light;
  c+=skyInk*.45*pow(1.-sat(-dot(n,ray)),3.5)*(.3+tint_);
  c=mix(c,hazeInk,1.-exp(-far*haze));
  int voice=int(kind_.x+.5);
  if(voice>0){
    float on=lit[voice];
    c=mix(c*.6+vec3(.03,.03,.06),lampInk*tint_*1.75,on);
  }
  c=max(c,vec3(0.));
  gl_FragColor=vec4(sqrt(c/(1.+c)),1.);
}
`;

// What is seen past everything that stands there. `calm` leaves out the fine
// points, for a reflection.
const skies = /* glsl */ `
uniform vec4 seats[3];
uniform vec3 moonFace;
float starsAt(vec3 d){
  vec3 p=d*70.,i=floor(p);
  float h=hash21(i.xy+31.7*i.z);
  vec3 c=i+.5+.3*(vec3(fract(h*17.),fract(h*71.),fract(h*133.))-.5);
  return step(.93,h)*smoothstep(.16,.0,length(p-c))*(.5+.5*sin(40.*h+1.7*clock))*(.4+1.6*fract(h*311.));
}
vec3 nightSky(vec3 ro,vec3 d,bool calm){
  vec3 to=seats[0].xyz-ro;
  float away=length(to),y=max(d.y,0.),m=max(0.,dot(d,to/away));
  vec3 c=mix(vec3(.045,.17,.23),vec3(.006,.017,.062),pow(y,.42));
  c+=vec3(.55,.2,.075)*exp(-y*13.)*bell(1.3*(d.x+.55));
  c+=vec3(.42,.5,.58)*(.42*pow(m,90.)+.13*pow(m,9.));
  if(!calm){
    vec2 p=d.xz/(y+.13);
    float f=fbm(p*vec2(.75,1.3)+vec2(.02*swift,0.)+salt),g=fbm(p*vec2(.75,1.3)+vec2(.02*swift+.12,.16)+salt);
    float cloud=smoothstep(.46,.8,f)*smoothstep(0.,.1,y);
    c+=starsAt(d)*vec3(.8,.9,1.)*(1.-cloud)*smoothstep(.02,.25,y);
    c=mix(c,vec3(.02,.05,.09)+vec3(.5,.62,.7)*(.06+1.1*sat(f-g))*(.18+1.4*pow(m,7.)),.8*cloud);
    // The moon, until one can look into it.
    float edge=seats[0].w/away,r=acos(min(1.,m))/edge;
    c=mix(c,moonFace*(1.05-.35*r*r),smoothstep(1.,.97,r));
  }
  return c;
}
vec3 duskSky(vec3 d,bool calm){
  float y=max(d.y,0.);
  vec3 c=mix(vec3(1.1,.4,.2),vec3(.42,.16,.36),smoothstep(0.,.17,y));
  c=mix(c,vec3(.03,.045,.19),smoothstep(.08,.5,y));
  if(calm)return c;
  c+=starsAt(d)*smoothstep(.2,.45,y);
  float a=atan(d.x,-d.z);
  float f=fbm(vec2(a*2.6,y*13.)+vec2(.012*swift,0.)+salt);
  c+=vec3(.5,.14,.13)*smoothstep(.45,.75,f)*bell(6.*(y-.23))*.8;
  // Two ranges, the farther one still in the sun, and a wood before them.
  for(int i=0;i<2;i++){
    float k=float(i),s=a*(5.+3.*k)+7.*k;
    float top=(.15-.07*k)*(.55+.62*noise(vec2(s,2.))+.26*noise(vec2(3.*s,5.))+.1*noise(vec2(9.*s,8.)));
    float face=noise(vec2(3.*s+30.*d.y,36.*d.y)),lift_=smoothstep(.35,.6,face);
    vec3 rock=mix(mix(vec3(.15,.12,.34),vec3(.85,.33,.3),lift_),mix(vec3(.05,.075,.25),vec3(.2,.2,.46),lift_),k);
    rock=mix(rock,vec3(.34,.2,.38),.5*exp(-18.*max(0.,d.y)));
    c=mix(c,rock,smoothstep(.002,-.002,d.y-top));
  }
  float t=abs(fract(a*46.)-.5)*2.,tall=hash21(vec2(floor(a*46.),3.));
  float wood=-.012+.016*noise(vec2(9.*a,1.))+(.012+.024*tall)*(1.-t);
  vec3 trees=mix(vec3(.02,.05,.13),vec3(.2,.15,.33),smoothstep(-.02,-.14,d.y));
  return mix(c,trees,smoothstep(.0015,-.0015,d.y-wood));
}
// Heaps of round tops, for clouds in the sun.
float heaps(vec2 p){
  float f=0.,k=.5;
  for(int i=0;i<4;i++){
    float n=abs(2.*noise(p)-1.);
    f+=k*(1.-n*n);
    p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;
    k*=.5;
  }
  return f;
}
vec3 dawnSky(vec3 ro,vec3 d,bool calm){
  float y=max(d.y,0.);
  vec3 sun=normalize(vec3(-.62,.13,-.75));
  float m=max(0.,dot(d,sun));
  vec3 c=mix(vec3(.68,.36,.23),vec3(.25,.29,.48),smoothstep(0.,.2,y));
  c=mix(c,vec3(.03,.13,.42),smoothstep(.06,.48,y));
  c+=vec3(1.,.5,.2)*(.32*pow(m,30.)+.12*pow(m,5.));
  if(calm)return mix(c,vec3(.3,.22,.45),smoothstep(0.,-.3,d.y));
  float a=atan(d.x,-d.z);
  // Wisps, towers on the horizon, and a floor of cloud far below.
  float wisp=fbm(vec2(3.*a+.6*y,21.*y)+vec2(.02*swift,0.)+salt);
  c+=vec3(.34,.2,.2)*smoothstep(.5,.95,wisp)*smoothstep(.12,.3,y);
  for(int i=0;i<2;i++){
    float k=float(i),s=a*(1.+.5*k)+.004*(1.+k)*swift+5.*k+salt;
    vec2 q=vec2(5.*s,(7.+3.*k)*d.y);
    float puff=heaps(q),side=heaps(q+vec2(-.09,.13));
    float top=(.25-.13*k)*noise(vec2(3.4*s,1.))+.1*puff-.075+.02*k;
    vec3 tower=mix(mix(vec3(.2,.17,.4),vec3(.34,.22,.44),k),vec3(1.05,.62,.4),sat(.3+2.4*(puff-side)+3.*(d.y-top)+1.2*(top-.02)));
    tower=mix(tower,vec3(.59,.33,.3),.95*exp(-20.*y));
    c=mix(c,tower,.94*smoothstep(.007,-.007,d.y-top));
  }
  if(d.y<.0){
    float t=(ro.y+7.)/max(.02,-d.y);
    vec2 p=(ro+d*t).xz*vec2(.11,.15)+vec2(.035*swift,0.);
    float f=heaps(p),g=heaps(p+vec2(.1,.13));
    vec3 floor_=mix(vec3(.1,.11,.34),vec3(.68,.42,.39),sat(.25+2.1*(f-g)+1.1*(f-.62)));
    floor_=mix(vec3(.59,.33,.3),floor_,1.-exp(d.y*13.));
    c=mix(c,floor_,smoothstep(.0,-.004,d.y));
  }
  return c;
}
`;

export const opalGLSL = /* glsl */ `
${swell}
${skies}
uniform sampler2D outerView,innerView;
uniform mat4 viewProj;
uniform vec2 pixelStep;
// The bubble, the scale of what is in it, and the middle of that.
uniform vec4 bubble,inside,hole,phase_;
uniform ivec2 which;
uniform float lit[14];

vec4 things(sampler2D view,vec2 uv){
  vec4 c=texture2D(view,uv);
  vec3 e=min(c.rgb/max(c.a,.001),vec3(.985));
  return vec4(e*e/(1.-e*e),c.a);
}
vec2 screenOf(vec3 p){
  vec4 q=viewProj*vec4(p,1.);
  return .5+.5*q.xy/max(.001,q.w);
}
vec3 water(vec3 ro,vec3 d,bool inner){
  float t=ro.y/max(.0005,-d.y);
  vec3 p=ro+d*t;
  float fine=exp(-.045*t);
  // Two trains of waves and the shiver on them.
  vec2 g=.09*cos(.9*p.x+1.1*clock)*vec2(.7,0.)+.05*cos(.7*p.x+1.3*p.z-.9*clock)*vec2(.7,1.3)
    +.05*cos(2.1*p.z-1.7*p.x+1.6*clock)*vec2(-1.7,2.1);
  vec2 s=p.xz*vec2(1.6,2.6)+vec2(.35,.2)*clock;
  float a=noise(s),b=noise(s*2.3+4.);
  g+=fine*(vec2(noise(s+vec2(.2,0.))-a,noise(s+vec2(0.,.2))-a)*.9+vec2(noise(s*2.3+vec2(4.3,4.))-b,noise(s*2.3+vec2(4.,4.3))-b)*.5);
  g*=(1.+.5*mass.x)*mix(.35,1.,fine);
  vec3 n=normalize(vec3(-g.x,1.,-g.y)),r=reflect(d,n);
  r.y=abs(r.y)+.01;
  vec3 m=normalize(seats[0].xyz-p);
  float fresnel=.04+.96*pow(1.-sat(-dot(n,d)),5.);
  vec3 c=vec3(.004,.045,.062)+vec3(.0,.05,.055)*sat(6.*(a-.4))*fine;
  c+=nightSky(ro,r,true)*fresnel*1.1;
  float shine=max(0.,dot(r,m));
  c+=moonFace*(1.5*pow(shine,700.)+.24*pow(shine,46.))*(.8+.6*mass.y);
  // The ship stands on her head in it.
  vec3 toward=normalize(vec3(ro.x,0.,ro.z));
  float k=-dot(p,toward)/min(-.02,dot(r,toward));
  vec3 q=p+r*k;
  if(phase_.y<.5&&k>0.&&abs(q.x)<6.&&q.y<7.){
    vec2 uv=screenOf(inner?bubble.xyz+inside.w*(q-inside.xyz):q);
    vec4 ship=inner?things(innerView,uv):things(outerView,uv);
    c=mix(c,ship.rgb*vec3(.55,.7,.75),ship.a*(.3+.5*fresnel));
  }
  // Foam at her side and in her wake.
  if(phase_.y<.5){
    float e=length(p.xz/vec2(3.25,1.02)),f=noise(p.xz*vec2(5.,8.)+vec2(2.4*clock,0.));
    float foam=exp(-7.*abs(e-1.))*smoothstep(.3,.75,f);
    float back=-p.x-2.7,w=.62+.22*back;
    foam+=step(0.,back)*exp(-.32*back)*smoothstep(.45,.8,f)*(exp(-7.*abs(abs(p.z)-w))+.55*step(abs(p.z),w));
    c+=vec3(.55,.75,.8)*foam*(.45+.5*mass.x);
  }
  return mix(c,vec3(.045,.17,.23)*.9+vec3(.4,.15,.06)*bell(1.3*(d.x+.55)),1.-exp(-.022*t));
}
vec3 around(int k,vec3 ro,vec3 d,bool inner){
  if(k==0)return d.y<-.0005?water(ro,d,inner):nightSky(ro,d,false);
  if(k==1)return duskSky(d,false);
  return dawnSky(ro,d,false);
}
vec3 glimpse(int k,vec3 ro,vec3 d){
  if(k==0)return nightSky(ro,vec3(d.x,abs(d.y),d.z),true)*(d.y<0.?.5:1.);
  if(k==1)return d.y<0.?vec3(.13,.14,.33):duskSky(d,true);
  return dawnSky(ro,d,true);
}
// Where the film slices sea or ground: alpha says how far under it we are.
vec4 slice(int k,vec3 p,vec3 d,float pix){
  if(k==0){
    float under=swell(p.xz)-p.y;
    float ray_=fbm(vec2(1.2*p.x+.5*p.y+.1*clock,.22*p.y));
    vec3 c=mix(vec3(.03,.36,.4),vec3(.004,.035,.09),smoothstep(0.,3.6,under));
    c+=vec3(.05,.3,.3)*smoothstep(.45,.8,ray_)*exp(-.6*under);
    c+=vec3(.6,.95,.95)*exp(-15.*max(0.,under));
    // A shoal that turns with the music.
    vec2 q=vec2(p.x+.45*clock*(1.+.2*sin(p.x)),p.y+.16*sin(1.4*p.x+clock))*vec2(1.7,3.4);
    vec2 cell=floor(q),f=fract(q)-.5;
    float h=hash21(cell);
    f-=.25*vec2(h-.5,fract(h*7.)-.5);
    float fish=smoothstep(.02,-.02,length(f*vec2(1.,2.6))-.19)+smoothstep(.02,-.02,abs(f.y)*1.6-.35*(f.x-.12))*step(.12,f.x)*step(f.x,.3);
    c+=vec3(.5,.9,.85)*min(1.,fish)*step(.72,h)*bell(1.1*(under-1.7))*(.25+.7*lightBand(int(h*97.)));
    return vec4(c,smoothstep(-pix,pix,under));
  }
  if(k==1){
    float under=lie(p.xz)-p.y;
    float warp=.25*noise(p.xz*1.7)+.12*noise(p.xy*4.);
    vec3 c=mix(vec3(.6,.62,.95),vec3(.2,.26,.62),smoothstep(0.,.5,under));
    float u=under+warp;
    c=mix(c,vec3(.23,.13,.13),smoothstep(.62,.66,u));
    c=mix(c,vec3(.34,.19,.16),smoothstep(1.35,1.39,u));
    c=mix(c,vec3(.17,.12,.2),smoothstep(2.2,2.24,u));
    vec2 q=p.xy*vec2(1.5,2.1),cell=floor(q),f=fract(q)-.5;
    float h=hash21(cell+9.);
    float stone=length((f-.3*vec2(h-.5,fract(9.*h)-.5))*vec2(1.,1.4))-.1-.2*fract(23.*h);
    c=mix(c,vec3(.5,.42,.5)*(1.+f.y),step(.55,h)*smoothstep(.02,-.02,stone)*step(.75,u));
    c*=.65+.35*sat(1.+.25*p.x-.1*under);
    return vec4(c,smoothstep(-pix,pix,under));
  }
  return vec4(0.);
}
float glassPane(vec3 h,vec3 c,vec2 size){
  float t=dot(h,c);
  if(t<.05)return 0.;
  vec3 a=normalize(cross(c,vec3(0.,1.,0.))),b=cross(a,c);
  vec2 q=abs(vec2(dot(h,a),dot(h,b))/t);
  vec2 e=smoothstep(size+.03,size-.03,q);
  return e.x*e.y*(1.-.75*bell(28.*q.x))*(1.-.75*bell(28.*q.y));
}
// The colors of a soap film: light from its two faces, half a wave apart.
vec3 film(vec3 n,vec3 d,vec3 ro,out float veil){
  float inc=sat(abs(dot(n,d)));
  vec2 q=turn(.07*swift+.3*movement.y)*(n.xy+.3*n.z*n.yx);
  vec4 a=fieldAt(neuralA,field1,16,1.15*q+.05*swift+salt),b=fieldAt(neuralB,field2,8,1.7*q+.35*a.xy-.04*swift);
  vec4 e=fieldAt(neuralB,field3,8,2.6*q+.3*b.zw+salt);
  float thick=mix(560.,150.,.5+.5*n.y)+80.*(a.z+.6*b.x)+34.*e.y+46.*mass.x*sin(9.*n.y-3.*clock);
  float path=2.66*max(60.,thick)*sqrt(1.-.565*(1.-inc*inc));
  vec3 hue=.5-.5*cos(tau*path/vec3(645.,540.,452.));
  hue=mix(hue,hue*(.45+1.1*ramp(.5+.5*e.x)),.45);
  float edge=pow(1.-inc,2.3);
  veil=.07+.93*edge;
  vec3 h=reflect(d,n);
  vec3 c=hue*veil*(1.1*glimpse(which.x,ro,h)+.26+.16*lightLevel.y);
  c+=vec3(.8,.9,1.)*bell(9.*(1.-inc-.965))*.3;
  // The window we all know from soap bubbles, and its picture upside down.
  c+=(vec3(.6)+.5*hue)*(.62*glassPane(h,normalize(vec3(-.74,.62,.05)),vec2(.27,.33))+.22*glassPane(h,normalize(vec3(.66,-.7,.1)),vec2(.2,.25)));
  c+=vec3(1.,.9,.75)*pow(max(0.,dot(h,normalize(vec3(.75,.42,.5)))),260.)*(.7+2.*glintHit.z);
  return c;
}
vec3 sky(vec3 ray,vec2 xy){
  vec2 uv=gl_FragCoord.xy*pixelStep;
  vec3 ro=cameraPosition,o=ro-bubble.xyz;
  float b=dot(o,ray),pix=2.*pixelStep.y*.37;
  vec3 miss=o-b*ray;
  float h=length(miss),R=bubble.w;
  bool within=dot(o,o)<R*R;
  float shape=R;
  if(!within&&R>0.){
    // It wobbles, the more the heavier the beat.
    vec3 m=miss/max(h,.0001);
    float a=atan(m.y,m.x+m.z);
    shape*=1.+phase_.z*(.016*cos(2.*a+1.9*clock)+.011*cos(3.*a-2.6*clock))+.01*punch.x*cos(4.*a);
  }
  float soft=max(.0004,pix*abs(b));
  float cover=R<=0.?0.:within?1.:b>0.?0.:smoothstep(shape+soft,shape-soft,h);
  vec3 c=vec3(0.);
  if(cover<1.||hole.w>0.){
    c=around(which.x,ro,ray,false);
    vec4 near=things(outerView,uv);
    c=mix(c,near.rgb,near.a);
  }
  if(cover>0.){
    float k=sqrt(max(0.,shape*shape-h*h));
    vec3 hit=ro+ray*(within?-b+k:-b-k),n=(hit-bubble.xyz)/shape;
    vec3 eye=(ro-bubble.xyz)/inside.w+inside.xyz;
    float gone=0.,lip=0.;
    if(hole.w>0.){
      float a=acos(clamp(dot(n,hole.xyz),-1.,1.))+.03*sin(13.*atan(n.y,n.x));
      gone=smoothstep(-.012,.012,hole.w-a);
      lip=bell(13.*(a-hole.w));
    }
    float veil;
    vec3 skin=film(n,ray,ro,veil);
    vec4 near=things(innerView,uv);
    vec3 world_=c;
    if(gone<1.){
      world_=around(which.y,eye,ray,true);
      world_=mix(world_,near.rgb,near.a);
      if(!within){
        vec3 p=(hit-bubble.xyz)/inside.w+inside.xyz;
        vec4 cut=slice(which.y,p,ray,max(.02,1.5*soft/inside.w));
        world_=mix(world_,cut.rgb,cut.a);
      }
      // A new bubble is empty at first, or still the plain moon.
      world_=mix(which.x==0?c:mix(c,world_,.25),world_,phase_.x);
    }
    float skinny=phase_.w*(1.-gone);
    vec3 full=world_*(1.-.45*veil*skinny)+skin*skinny+lip*vec3(.7,.75,.8);
    vec3 freed=mix(c,near.rgb,near.a);
    c=mix(c,mix(full,freed+lip*vec3(.7,.75,.8),gone),cover);
  }else if(hole.w>0.){
    vec4 near=things(innerView,uv);
    c=mix(c,near.rgb,near.a);
  }
  return c;
}
`;

// Small bubbles with nothing in them yet.
export const puffGLSL = /* glsl */ `
  float r=length(st),z=sqrt(max(0.,1.-r*r));
  vec3 n=vec3(st,z);
  float path=2.66*mix(500.,160.,.5+.5*n.y)*sqrt(1.-.565*r*r);
  vec3 hue=.5-.5*cos(tau*path/vec3(645.,540.,452.));
  float body=smoothstep(1.,.94,r);
  float shine=smoothstep(.2,.13,length((n.xy-vec2(-.42,.46))*vec2(1.,.8)))+.5*smoothstep(.13,.07,length(n.xy-vec2(.45,-.5)));
  gl_FragColor=vec4(paint*hue*(.06+.95*pow(r,5.))+vec3(.75)*shine,body*alpha);
`;
