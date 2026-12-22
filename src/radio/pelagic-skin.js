// Water, light and hides for the animals in pelagic-bodies.js.
export const seaGLSL = /* glsl */ `
uniform vec3 sunDir;
uniform vec4 swell; // zoom, night, tower, seconds since the last beat
uniform float reachOfView;
vec3 sea(vec3 ray){
  float u=ray.y;
  vec3 c=mix(dye[1]*.42,dye[0]*.09,smoothstep(.12,-.75,u));
  c+=dye[2]*.62*sq(smoothstep(-.12,.8,u));
  c+=dye[2]*.16*pow(sat(dot(ray,sunDir)*.5+.5),6.);
  return c*(1.-.8*swell.y);
}
float caustic(vec2 p,float t){
  vec2 i=p;
  float c=1.;
  for(int n=0;n<4;n++){
    float s=t*(1.-.7/float(n+1));
    i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x));
    c+=1./length(vec2(p.x/(sin(i.x+s)*200.),p.y/(cos(i.y+s)*200.)));
  }
  c=1.17-pow(abs(c*.25),1.4);
  return pow(abs(c),8.);
}
`;

const litGLSL = /* glsl */ `
varying vec3 nrm;
varying vec3 hide;
varying vec4 how;
varying float big;
flat varying int species;
vec3 bump(vec3 n,float h){
  vec3 dx=dFdx(at),dy=dFdy(at);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  // Where two patterns meet the height may jump. Do not light that as a cliff.
  float steep=.9*max(length(dx),length(dy));
  vec3 g=sign(det)*(clamp(dFdx(h),-steep,steep)*a+clamp(dFdy(h),-steep,steep)*b);
  return normalize(abs(det)*n-g+n*1e-9);
}
vec3 facingUs(vec3 n){
  n=normalize(n);
  return dot(n,cameraPosition-at)<0.?-n:n;
}
vec3 inWater(vec3 skin,vec3 n,float wetness,vec3 own){
  vec3 v=cameraPosition-at;
  float d=length(v);
  v/=d;
  float up=.5+.5*n.y;
  float day=sat(dot(n,sunDir)*.88+.12);
  vec2 q=at.xz*1.15+at.y*vec2(.41,.63);
  float net=caustic(mod(q,tau)-250.,1.3*clock+2.*tideOut.x);
  net=mix(.32,net,smoothstep(60.,18.,d))*smoothstep(.05,.7,n.y);
  vec3 sun=mix(dye[2],vec3(1.,.93,.78),.62)*(1.75+.5*mass.x);
  vec3 sky=mix(dye[0]*.42+dye[1]*.05,dye[1]*.75+dye[2]*.22,up*up);
  float nightfall=1.-.86*swell.y;
  vec3 c=skin*(sky+sun*day*(.5+1.45*net))*nightfall;
  float rim=pow(1.-sat(dot(n,v)),3.6);
  vec3 h=normalize(v+sunDir);
  c+=wetness*(pow(sat(dot(n,h)),46.)*.5*sun*(.5+net)+rim*sea(reflect(-v,n))*.8)*nightfall;
  c+=rim*dye[1]*.3*swell.y+own;
  return mix(sea(-v),c,exp(-pow(d/reachOfView,1.7)));
}
// Detail for any distance: octaves come in as the camera gets close enough to
// see them, down to the grains of sand.
float grain(vec2 p,float px){
  float f=5.,sum=0.,weight=.5;
  for(int i=0;i<7;i++){
    float seen=1.-smoothstep(.22,.6,px*f);
    if(seen<=0.)break;
    sum+=weight*seen*(noise(p*f+float(i)*7.3)-.5);
    f*=2.7;
    weight*=.62;
  }
  return sum;
}
// e: place on the lid, 1 at its edge. a: strength, rgb: what the eye shows.
vec4 eyeIn(vec2 e,float open,vec3 iris,out float lid){
  float r=length(e);
  lid=0.;
  if(r>2.2)return vec4(0.);
  float arch=max(0.,1.-e.x*e.x*1.06);
  float upper=.74*open*sqrt(arch)-.04,lower=-.56*open*sqrt(arch)-.04;
  float gap=min(upper-e.y,e.y-lower);
  float in_=smoothstep(-.01,.05,gap)*step(.02,open)*step(abs(e.x),.97);
  // Folds that follow the opening.
  float fold=r-.12*open;
  lid=smoothstep(2.1,1.1,r)*(.5+.3*(1.-smoothstep(.1,.5,fwidth(r)*5.))*.6*cos(12.*fold+1.1*sin(2.*atan(e.y,e.x)+.6)))+.8*bell(9.*gap)*step(gap,.02)*smoothstep(1.25,.9,abs(e.x));
  vec2 look=e-vec2(.12*sin(.37*clock+1.)+.05,.1+.06*sin(.51*clock));
  float d=length(look),t=atan(look.y,look.x);
  float fiber=.5+.5*sin(46.*t+3.*sin(9.*t)+7.*d);
  float fine=.5+.5*sin(131.*t+5.*sin(7.*t));
  vec3 c=mix(iris*.22,iris*(1.1+.7*fiber*fine),smoothstep(.62,.27,d));
  c=mix(c,iris.bgr*.5+.1,.35*smoothstep(.42,.6,d));
  c*=.35+.65*smoothstep(.75,.55,d);
  float wide=1.+.22*punch.x;
  float pupil=length(look/vec2(.34,.2)/wide);
  c=mix(vec3(.001,.003,.006),c,smoothstep(.88,1.12,pupil));
  c*=smoothstep(-.02,.24,upper-e.y)*.85+.15;
  // The sky in it, with whoever swims in front of it.
  vec2 w=(e-vec2(-.2,.27))/vec2(.29,.17);
  float guest=smoothstep(.05,-.03,abs(w.y+.05+.5*sq(w.x))-.3*max(0.,.72-abs(w.x)));
  c+=dye[2]*1.6*smoothstep(1.,.75,length(w))*(1.-.85*guest);
  c+=.12*dye[1]*smoothstep(.95,.3,r);
  c+=dye[2]*.5*bell(8.*length(e-vec2(.28,-.2)));
  return vec4(c,in_);
}
// A ring of light runs from the swimmer over the ground on every beat.
float ringOfBeat(vec3 p){
  float r=length(p.xz-swimmer.xz);
  float t=swell.w;
  return (bell(3.6*(r-1.5-8.5*t))+.5*bell(3.6*(r-.7-8.5*t)))*exp(-1.6*t);
}
// The shadow of the animal above, in units of this one.
uniform vec4 cast_[6];
float shadeOf(vec3 q,int slot){
  vec4 s=cast_[slot];
  if(s.w<=0.)return 1.;
  vec2 p=(q.xz-s.xz)/s.w;
  float near=0.;
  int who=(species+2)%3;
  vec2 u=abs(p);
  if(who==0)near=smoothstep(.17,-.17,u.x/1.25*.62+abs(p.y-.1+.28*u.x)-.42);
  else if(who==1)near=max(smoothstep(1.15,.75,length(p/vec2(.24,1.))),
    smoothstep(.14,-.04,abs(p.y-.3+.55*(u.x-.15))*step(u.x,.7)+.4*step(.7,u.x)));
  else near=max(smoothstep(1.2,.8,length(p/vec2(.62,.74))),
    smoothstep(.16,.0,abs(p.y-.42+.62*(u.x-.35))+.4*step(1.15,u.x)));
  return 1.-.62*near;
}
`;

// What lies on the animal before it moves: sand in ripples, that slides off
// in patches. Returns its cover and adds its relief to h.
const groundGLSL = /* glsl */ `
// Folds of soft hide.
float soft(vec2 p){return big*(.004*(noise(p*46.)-.5)+.0008*(noise(p*170.)-.5)*smoothstep(8.,30.,big));}
float trough;
float duneOn(vec2 p,float px,float k,vec3 n0,float bare,inout float h){
  float patchy=.5+1.1*grain(p*1.3+3.,px*1.3);
  trough=0.;
  float cover=smoothstep(patchy-.07,patchy+.05,how.x*1.75-.3-bare)*smoothstep(.0,.42,n0.y)*step(.002,how.x);
  if(cover<=0.)return 0.;
  float wind=noise(p*9.)*5.+noise(p*31.)*1.6;
  float seen=1.-smoothstep(.12,.45,px*k/tau);
  float ripple=sin(p.y*k+.32*p.x*k+wind*2.2);
  ripple=.5+.5*ripple;
  ripple=ripple*ripple*(1.4-.4*ripple);
  float body=big*(.012*noise(p*8.)+.005*noise(p*19.+3.));
  // Broad waves of sand, with fine ones across their backs.
  float wide=.5+.5*sin(p.y*k*.31+wind*1.3-.2*p.x*k);
  float fine=1.-smoothstep(.12,.45,px*k*2.7/tau);
  float dune=body+big/k*(seen*(.75+.7*wide)*ripple+1.8*wide*wide+fine*.07*sin(p.y*k*2.7+.8*p.x*k+wind*5.));
  trough=seen*(1.-ripple)*(.5+.5*wide);
  h=mix(h,dune+.0035*big,cover);
  return cover;
}
vec3 sandColor(vec2 p,float px,vec3 tint){
  float g=grain(p*3.1+9.,px*3.1);
  return tint*(1.12-.42*trough+.3*g)*(1.+.12*noise(p*13.));
}
`;

export const rayHide = /* glsl */ `
  vec3 q=hide,n0=facingUs(nrm);
  float u=abs(q.x)/1.32;
  float px=fwidth(q.x)+fwidth(q.z);
  float g=grain(q.xz*1.4+2.,px*1.4);
  float lead=.55-.8*pow(u,2.05)-.05*smoothstep(.15,.21,u);
  float in_=lead-q.z;
  float edge=.05*g;
  float top=smoothstep(-.004,.006,q.y);
  if(limb>=0)top=limb<2?smoothstep(-.35,.1,n0.x*sign(q.x)):1.;
  float bare=0.,lid=0.,h=soft(q.xz);
  // The shoulder patches, whose edges are different on every animal.
  float shoulder=smoothstep(.075,.12,in_+edge)*smoothstep(.31,.2,in_-.12*u+edge+.03*tone4.x)*smoothstep(.13,.2,u+edge)*smoothstep(.62,.36,u-edge);
  float hook=smoothstep(.05,.02,abs(in_-.33+.25*(u-.3))+edge)*smoothstep(.1,.2,u)*smoothstep(.45,.3,u);
  vec3 back=mix(vec3(.012,.02,.034),vec3(.05,.075,.095),sat(.35+1.6*g));
  back=mix(back,vec3(.6,.66,.66)*(1.+g),sat(shoulder+.6*hook)*.92);
  back=mix(back,vec3(.22,.28,.3),.5*smoothstep(.06,.0,q.z-(-.27-.47*pow(1.-u,2.3))));
  vec2 cell=q.xz*vec2(15.,15.);
  vec2 id_=floor(cell);
  float lucky=hash21(id_+3.);
  vec2 off=fract(cell)-.5-.5*(vec2(hash21(id_+11.),hash21(id_+17.))-.5);
  float dotR=length(off);
  float star=smoothstep(.13,.05,dotR)*step(.55,lucky);
  back=mix(back,vec3(.4,.5,.52),.5*star*smoothstep(.95,.5,u));
  float crease=q.z-.1-.25*q.x*q.x;
  float gills=0.;
  for(int i=0;i<5;i++)gills+=bell(110.*(crease-.19+.062*float(i)+.03*u))*smoothstep(.05,.075,u)*smoothstep(.17,.15,u);
  vec3 belly=vec3(.72,.76,.74)*(1.+.7*g);
  belly=mix(belly,vec3(.05,.07,.09),.85*smoothstep(.05,-.02,q.z-(-.25-.47*pow(1.-u,2.3)))*smoothstep(.2,.5,u));
  belly=mix(belly,vec3(.05,.06,.08),.8*smoothstep(.16,.07,dotR)*step(.86,lucky));
  belly*=1.-.85*sat(gills);
  h-=.012*big*sat(gills)*(1.-top);
  vec3 skin=mix(belly,back,top);
  if(limb>=0)skin=mix(vec3(.27,.31,.32),vec3(.02,.03,.045)*(1.+g),top);
  // The mouth is a wide slot in front.
  float mouth=step(float(limb),-.5)*smoothstep(.155,.13,u)*smoothstep(.036,.02,abs(q.y-.012))*smoothstep(.035,.012,in_);
  skin=mix(skin,vec3(.004,.006,.01),mouth);
  vec4 eye=eyeIn(vec2(q.z-.43,q.y-.045)/.034*vec2(1.,1.25),how.y*step(.17,abs(q.x)),vec3(.36,.55,.42),lid);
  lid*=step(.17,abs(q.x))*smoothstep(.3,.24,abs(q.x));
  eye.a*=step(.17,abs(q.x))*step(abs(q.x),.27);
  bare=2.*how.y*smoothstep(3.4,1.4,length(vec2(q.z-.43,(abs(q.x)-.22))/.034));
  float dune=limb<0?duneOn(q.xz,px,820.,n0,bare,h):0.;
  h+=.006*big*lid*(1.-dune);
  vec3 n=bump(n0,h);
  skin=mix(skin*(1.-.35*lid),sandColor(q.xz,px,vec3(.42,.34,.25)),dune);
  float glow=ringOfBeat(at)*step(8.,big);
  vec3 own=dye[2]*star*smoothstep(1.,.3,u)*top*(.05+.5*lightBand(int(lucky*97.))+2.4*swell.y)*(.3+.7*swell.y+glow*2.);
  own+=dye[2]*glow*.24*top+swell.y*dye[1]*(shoulder+hook)*.5*top;
  vec3 c=inWater(skin*shadeOf(q,slot),n,.6*(1.-.8*dune)*(1.-mouth),own*(1.-mouth));
  c=mix(c,eye.rgb*(1.-.5*swell.y),eye.a);
  gl_FragColor=vec4(c,1.);
`;

export const whaleHide = /* glsl */ `
  vec3 q=hide,n0=facingUs(nrm);
  float ax=abs(q.x);
  float px=fwidth(q.z)+max(fwidth(q.y),fwidth(q.x));
  float around=limb>=0?q.x*2.:atan(q.x,q.y+.03)*.2;
  vec2 p=vec2(around,q.z);
  float g=grain(p*1.6+5.,px*1.6);
  float h=soft(p),lid=0.,bare=0.,pale;
  vec3 dark=mix(vec3(.018,.034,.052),vec3(.075,.115,.145),sat(.42+1.5*g));
  vec3 light=vec3(.58,.63,.62)*(1.+.8*g);
  vec4 eye=vec4(0.);
  float mouth=0.,pleat=0.;
  if(limb<0){
    float jaw=-.02-.075*smoothstep(.95,.55,q.z)-.05*smoothstep(.62,.5,q.z);
    pale=smoothstep(-.02,-.11,q.y-jaw+.12*g+.05*smoothstep(.2,-.5,q.z));
    pale*=smoothstep(-.75,-.3,q.z+.5*g);
    // Grooves from the chin to the navel.
    float grooves=smoothstep(jaw+.0,jaw-.03,q.y)*smoothstep(-.12,.02,q.z)*smoothstep(.985,.9,q.z);
    float way=atan(q.y+.02,ax)*13.5;
    pleat=grooves*pow(.5+.5*cos(way*tau*.55),5.)*(1.-smoothstep(.1,.5,fwidth(way)));
    h-=.011*big*pleat;
    mouth=bell((q.y-jaw)*150.)*smoothstep(.5,.55,q.z);
    h-=.01*big*mouth;
    // Knobs on the head, each with a hair.
    vec2 k=vec2(q.z*17.,(q.y+.35*ax)*17.);
    k.x+=.5*mod(floor(k.y),2.);
    float knob=smoothstep(.36,.0,length(fract(k)-.5))*smoothstep(.62,.7,q.z)*step(jaw+.01,q.y)*step(.35,hash21(floor(k)));
    h+=.008*big*knob;
    vec2 e=vec2(q.z-.585,(q.y-.052)*1.12)/.036;
    eye=eyeIn(e,how.y,vec3(.62,.3,.1),lid);
    bare=1.6*how.y*smoothstep(4.2,1.3,length(e));
    dark*=1.+.3*knob;
  }else{
    float under=smoothstep(.0,-.004,q.y+.0);
    pale=limb<2?sat(.25+.75*smoothstep(-.15,.2,g+.25*(ax-.35))):limb==2?.75*step(q.y,-.03*sq(q.x/.4))*smoothstep(-.1,.15,g+.08):0.;
  }
  // Old scratches, and white rings where barnacles sat.
  float scar=0.;
  for(int i=0;i<3;i++){
    vec2 s=turn(1.1*float(i)+.4)*p*vec2(2.1,2.1)+float(i)*3.7;
    vec2 c=floor(s);
    vec2 f=fract(s)-.5;
    float a=6.*hash21(c);
    f=turn(a)*f;
    scar+=smoothstep(.0035,.0005,abs(f.y+.3*f.x*f.x))*smoothstep(.34,.1,abs(f.x))*step(.45,hash21(c+5.));
  }
  vec2 cell=p*44.;
  vec2 b=fract(cell)-.5;
  float ringed=bell(22.*(length(b)-.2-.12*hash21(floor(cell)+2.)))*step(.72,hash21(floor(cell)))*smoothstep(.55,.75,noise(p*9.+4.));
  vec3 skin=mix(dark,light,sat(pale));
  skin=mix(skin,vec3(.5,.56,.57),.3*sat(scar)+.3*ringed*(1.-pale));
  skin*=1.-.6*pleat-.75*mouth;
  float dune=limb<0?duneOn(vec2(q.x*1.,q.z),px,1400.,n0,bare,h):0.;
  h+=.0062*big*lid*(1.-dune);
  vec3 n=bump(n0,h);
  skin=mix(skin*(1.-.3*lid),sandColor(p,px,vec3(.58,.43,.25)),dune);
  float glow=ringOfBeat(at)*step(12.,big);
  vec2 lamp=turn(.6)*p*23.;
  vec2 site=floor(lamp);
  float lucky=hash21(site+4.);
  float spark=bell((9.+16.*hash21(site+8.))*length(fract(lamp)-.5-.6*(vec2(lucky,hash21(site+9.))-.5)))*step(.35,lucky);
  float run=bell(3.*(fract(.5*q.z+.14*swift)-.5));
  vec3 own=dye[2]*glow*.2;
  own+=mix(dye[1],dye[2],lucky)*spark*(swell.y*(1.2+2.6*run)+.4*glow*(1.-dune));
  own+=swell.y*dye[1]*pleat*.35;
  vec3 c=inWater(skin*shadeOf(q,slot),n,.5*(1.-.85*dune),own);
  c=mix(c,eye.rgb*(1.-.4*swell.y),eye.a);
  gl_FragColor=vec4(c,1.);
`;

export const turtleHide = /* glsl */ `
  vec3 q=hide,n0=facingUs(nrm);
  float ax=abs(q.x);
  float px=fwidth(q.z)+fwidth(q.x);
  float g=grain(q.xz*1.7+8.,px*1.7);
  float h=soft(q.xz),lid=0.,bare=0.;
  vec4 eye=vec4(0.);
  vec3 skin;
  float seam=1.,shell=0.,lucky=.5;
  if(limb<0){
    shell=1.;
    float w=.62*(1.-.2*sq(sat(-q.z/.76)));
    float rr=length(vec2(q.x/w,q.z/(q.z>0.?.68:.76)));
    // Five plates down the middle, four at each side, a hem around them.
    float row=(q.z+.62)/.245;
    float zig=abs(fract(row)-.5);
    float mid=.135+.055*(zig*2.);
    float inMid=step(ax,mid);
    float across=inMid>.5?row:(q.z*(1.-.16*ax)+.5-.1*ax)/.27;
    float along=min(fract(across),1.-fract(across))*(inMid>.5?.245:.27);
    float hem=.81;
    float dist=min(abs(ax-mid)*.93,along);
    vec2 plate=vec2(floor(across),inMid);
    vec2 heart=vec2(ax-(inMid>.5?0.:.38),(fract(across)-.5)*.26);
    if(rr>hem){
      float t=atan(q.z/.72,q.x/w)/tau*24.;
      dist=min((rr-hem)*.6,min(fract(t),1.-fract(t))*.15);
      plate=vec2(floor(t),7.);
      heart=vec2((rr-.9)*.6,(fract(t)-.5)*.15);
    }else dist=min(dist,(hem-rr)*.6);
    seam=smoothstep(.0015,.008,dist);
    lucky=hash21(plate+vec2(3.,q.x>0.?1.:2.));
    float ang=atan(heart.y,heart.x+.0001);
    float rays=noise(vec2(ang*7.+9.*lucky,length(heart)*14.))*smoothstep(.0,.07,length(heart));
    float growth=.5+.5*sin(dist*150.+3.*g);
    skin=mix(vec3(.1,.04,.014),vec3(.56,.3,.085),smoothstep(.2,.75,rays+.7*g));
    skin=mix(skin,vec3(.09,.12,.05),.35*lucky);
    skin*=.84+.2*growth;
    skin=mix(vec3(.5,.43,.22),skin,seam);
    h+=big*(.012*seam*smoothstep(0.,.05,dist)+.0016*growth*seam);
    skin=mix(vec3(.72,.62,.36)*(.9+g),skin,smoothstep(-.03,-.005,q.y));
  }else{
    // Dark tiles in pale mortar.
    vec2 s=limb==0?vec2(atan(q.y-.03,ax)*2.6,q.z*19.):vec2(q.x*15.,q.z*19.);
    vec2 c=floor(s),f=fract(s);
    float a=9.,b=9.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 o=vec2(float(x),float(y));
      vec2 r=o-f+.5+.42*(vec2(hash21(c+o),hash21(c+o+31.))-.5)*2.;
      float d=dot(r,r);
      if(d<a){b=a;a=d;lucky=hash21(c+o+7.);}else b=min(b,d);
    }
    seam=smoothstep(.04,.2,sqrt(b)-sqrt(a));
    skin=mix(vec3(.66,.6,.36),mix(vec3(.1,.07,.03),vec3(.3,.19,.07),lucky)*(1.+1.4*g),seam);
    h+=.006*big*seam;
    if(limb==0){
      vec2 e=vec2(q.z-.945,q.y-.058)/.042;
      eye=eyeIn(e*vec2(1.,1.1),how.y,vec3(.75,.5,.12),lid);
      bare=1.7*how.y*smoothstep(4.,1.2,length(e));
      float beak=bell((q.y-.0+.35*(q.z-1.02))*110.)*smoothstep(.98,1.02,q.z);
      skin=mix(skin,vec3(.5,.42,.22),smoothstep(1.04,1.1,q.z));
      skin*=1.-.8*beak;
    }
  }
  float dune=duneOn(q.xz,px,1000.,n0,bare+.35*(1.-seam),h);
  h+=.007*big*lid*(1.-dune);
  vec3 n=bump(n0,h);
  // Weed grows on whoever lies still for long enough.
  float weed=smoothstep(.02,.2,grain(q.xz*2.3+20.,px*2.3));
  vec3 bed=sandColor(q.xz,px,mix(vec3(.56,.41,.23),vec3(.11,.2,.07),.8*weed));
  skin=mix(skin*(1.-.35*lid),bed,dune);
  float glow=ringOfBeat(at)*step(8.,big);
  vec3 own=dye[2]*glow*.2;
  own+=mix(dye[1],dye[2],lucky)*(1.-seam)*(swell.y*(.55+1.3*lightBand(int(lucky*50.)))+.25*glow);
  vec3 c=inWater(skin*shadeOf(q,slot),n,.45*(1.-.8*dune),own);
  c=mix(c,eye.rgb*(1.-.4*swell.y),eye.a);
  gl_FragColor=vec4(c,1.);
`;

export const hideCode = /* glsl */ `
uniform vec4 swimmer,tone4;
flat varying int slot;
flat varying int limb;
${seaGLSL}
${litGLSL}
${groundGLSL}
`;
