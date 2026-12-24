import { scarGLSL } from './pelagic-words.js';
// Water, light and hides for the animals in pelagic-bodies.js.
export const seaGLSL = /* glsl */ `
uniform vec3 sunDir;
uniform vec4 swell; // zoom, night, tower, seconds since the last beat
uniform float reachOfView;
vec3 sea(vec3 ray){
  float u=ray.y;
  // Blue deepens fast below the horizon; the sun is a pool of light above.
  vec3 c=mix(dye[1]*.3,dye[0]*.03,smoothstep(.16,-.6,u));
  c+=mix(dye[1],mix(dye[2],vec3(.7,.95,1.),.5),.7)*.62*sq(smoothstep(-.12,.8,u));
  c+=dye[2]*.34*pow(sat(dot(ray,sunDir)*.5+.5),6.);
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
// Night before a great moment, and the light that then runs out from under the
// swimmer. lit_: how far, strength, the second wave, the night's share of swell.y.
uniform vec4 lit_;
uniform vec3 lamp_;
uniform int leaper;
// What glows of itself in the night of the tower stays dark before a great
// moment, so that the stroke is what shows it. The swimmer keeps its glow.
float ownNight(){return slot==leaper?swell.y:max(0.,swell.y-lit_.w);}
float kindled(){
  if(lit_.y<=0.)return 0.;
  float r=distance(at.xz,swimmer.xz);
  return lit_.y*(.55*smoothstep(lit_.x,lit_.x-4.,r)+bell((r-lit_.x)*.4)+.8*bell((r-lit_.z)*.4));
}
${scarGLSL}
vec3 inWater(vec3 skin,vec3 n,float wetness,vec3 own){
  vec3 v=cameraPosition-at;
  float d=length(v);
  v/=d;
  float up=.5+.5*n.y;
  float day=sat(dot(n,sunDir)*.94+.06);
  vec2 q=at.xz*1.15+at.y*vec2(.41,.63);
  float net=caustic(mod(q,tau)-250.,1.3*clock+2.*tideOut.x);
  net=mix(.32,net,smoothstep(60.,18.,d))*smoothstep(.05,.7,n.y);
  vec3 sun=mix(dye[2],vec3(1.,.86,.62),.6)*(2.35+.6*mass.x);
  vec3 sky=mix(dye[0]*.17+dye[1]*.02,dye[1]*.4+dye[2]*.06,up*up);
  // The swimmer keeps its light.
  float nightfall=1.-.86*swell.y*(slot==leaper?.4:1.);
  vec3 c=skin*(sky+sun*day*(.5+1.45*net))*nightfall;
  float rim=pow(1.-sat(dot(n,v)),3.6);
  vec3 h=normalize(v+sunDir);
  c+=wetness*(pow(sat(dot(n,h)),46.)*.5*sun*(.5+net)+rim*sea(reflect(-v,n))*.8)*nightfall;
  c+=rim*dye[1]*.3*swell.y+own;
  if(slot==leaper)c+=rim*lamp_*swell.y*1.2;
  return mix(sea(-v),c,exp(-pow(d/reachOfView,1.7)));
}
// The fine creases of a hide, for a view from very near.
float creases(vec2 p,float px){
  float f=31.,sum=0.,weight=.5;
  p+=.02*vec2(noise(p*23.),noise(p*23.+5.));
  for(int i=0;i<4;i++){
    float seen=1.-smoothstep(.12,.35,px*f);
    if(seen<=0.)break;
    sum+=weight*seen*(1.-smoothstep(0.,.13,abs(noise(p*f+float(i)*3.1)-.5)));
    f*=2.6;weight*=.6;
  }
  return sum;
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
// lid: folds of skin around it.
vec4 eyeIn(vec2 e,float open,vec3 iris,out float lid){
  float r=length(e*vec2(.86,1.));
  lid=0.;
  if(r>3.2)return vec4(0.);
  // An almond, drawn out toward the back.
  float arch=max(0.,1.-e.x*e.x*(e.x<0.?.86:1.12));
  float upper=.66*open*pow(arch,.62)-.05,lower=-.44*open*pow(arch,.8)-.05;
  float gap=min(upper-e.y,e.y-lower);
  float thin=fwidth(e.y)+.004;
  float in_=smoothstep(-thin,thin,gap)*step(.02,open)*step(.001,arch);
  // Wrinkles run along the lids and out at the corners, and die away.
  float along=e.y>-.05?e.y-upper:lower-e.y;
  float wave=along*8.+4.2*noise(vec2(e.x*1.6,e.y*1.6)+4.)-1.3*abs(e.x);
  float fine=1.-smoothstep(.15,.5,fwidth(wave));
  float fold=pow(.5+.5*cos(wave*2.4),2.)*fine;
  lid=smoothstep(2.3,.8,r)*(.2+.6*fold*(.3+noise(e*2.7+9.)))*step(gap,.0)+.9*bell(max(0.,along-.05)*7.)*step(gap,.02)*smoothstep(1.35,.8,abs(e.x));
  // It looks at whoever swims past.
  vec2 look=e-vec2(.1*sin(.37*clock+1.)+.04,.1+.05*sin(.51*clock));
  float d=length(look),t=atan(look.y,look.x);
  float fiber=noise(vec2(t*15.,d*4.))*.65+noise(vec2(t*37.,d*7.+3.))*.5;
  vec3 c=mix(iris*.12,iris*(.35+1.5*fiber*fiber),smoothstep(.6,.3,d));
  c=mix(c,iris*vec3(1.9,1.5,1.),.5*bell((d-.27)*13.)*fiber);
  c=mix(c,vec3(.03,.035,.04)+iris*.1,smoothstep(.56,.66,d));
  float wide=1.+.22*punch.x;
  float pupil=length(look/vec2(.27,.17)/wide);
  c=mix(vec3(.001,.002,.004),c,smoothstep(.9,1.1,pupil));
  // The lid throws a shadow on the ball, and a wet line runs along its edge.
  c*=.12+.88*smoothstep(0.,.34,upper-e.y);
  c+=dye[2]*.22*bell((e.y-lower-.035)*34.)*fiber;
  vec2 w=(look-vec2(-.13,.17))*vec2(1.,1.25);
  c+=vec3(1.,.97,.9)*1.5*smoothstep(.1,.065,length(w));
  c+=dye[1]*.3*smoothstep(.09,.0,length(look-vec2(.17,-.15)))*(1.-.4*fiber);
  return vec4(c,in_);
}
// A ring of light runs from the swimmer over the ground on every beat.
float ringOfBeat(vec3 p){
  float r=length(p.xz-swimmer.xz);
  float t=swell.w;
  return (bell(3.6*(r-1.5-8.5*t))+.5*bell(3.6*(r-.7-8.5*t)))*exp(-1.6*t)*smoothstep(0.,.25,t);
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
  if(who==0){
    float o=min(u.x/1.32,1.);
    near=smoothstep(-.09,.12,.55-.8*o*o-p.y)*smoothstep(-.09,.12,p.y+.27+.47*pow(1.-o,2.3))*smoothstep(1.02,.94,u.x/1.32);
  }
  else if(who==1)near=max(smoothstep(1.15,.75,length(p/vec2(.24,1.))),
    smoothstep(.14,-.04,abs(p.y-.3+.55*(u.x-.15))*step(u.x,.7)+.4*step(.7,u.x)));
  else near=max(smoothstep(1.2,.8,length(p/vec2(.62,.74))),
    smoothstep(.16,.0,abs(p.y-.42+.62*(u.x-.35))+.4*step(1.15,u.x)));
  return 1.-.62*near;
}
`;

// What lies on the animal before it moves: sand in ripples. A wave throws it
// off, that starts at the eye. how.x: how far the wave has come. Returns the
// cover and adds its relief to h.
const groundGLSL = /* glsl */ `
uniform float eyeSide;
// Folds of soft hide.
float soft(vec2 p){return big*(mix(.0014,.004,smoothstep(8.,40.,big))*(noise(p*46.)-.5)+.0008*(noise(p*170.)-.5)*smoothstep(8.,30.,big));}
// Where the sand lies as if the hide were rolled out flat: a point far down a
// flank is far out, or everything there would be drawn long.
vec2 laid(vec3 q,float top_){return q.xz+vec2(q.x/sqrt(q.x*q.x+.012)*1.15*max(0.,top_-q.y),0.);}
float trough,silt;
float duneOn(vec2 p,float px,float k,vec3 n0,float bare,inout float h){
  trough=silt=0.;
  if(how.x>4.)return 0.;
  float cover=1.,bank=0.;
  if(how.x>0.){
    vec2 heart=species==0?vec2(.225,.43):species==1?vec2(.18,.585):vec2(.115,.957);
    vec2 from=hide.xz-heart*vec2(eyeSide,1.);
    float wide=.012+.09*min(how.x,1.2);
    vec2 spoke=normalize(from+1e-5)*7.;
    // Tongues of sand run back behind the crest.
    float tongue=noise(spoke*2.3+3.)*.6+noise(spoke*7.+how.x*3.)*.3+noise(p*160.)*.1;
    float off=length(from)-how.x+wide*(tongue-.45);
    cover=smoothstep(-1.2*px,1.2*px,off);
    bank=max(0.,off)/wide;
    bank=bank*exp(1.-bank*2.2)*1.9;
    h+=big*.012*wide*cover;
    silt=cover*exp(-max(0.,off)/wide*2.)*(.6+.8*noise(p*220.));
  }
  float lies=smoothstep(.1,.34,n0.y+.16*(noise(p*11.)-.5))*(1.-smoothstep(.35,.6,bare+.35*(noise(p*60.)-.5)));
  cover*=lies;silt*=lies;
  if(cover<=0.)return 0.;
  // Ripples wander, fork and die out, each with a sharp crest.
  float wander=5.5*noise(p*7.)+4.*noise(p*.045*k)+1.5*noise(p*.12*k);
  float w0=(p.y+.14*p.x)*k+wander,w1=(p.y-.1*p.x)*k*.94+wander;
  float seen=1.-smoothstep(.12,.4,max(fwidth(w0),px*k*.4)/tau);
  float fork=smoothstep(.35,.65,noise(p*14.+5.));
  float t0=fract(w0/tau),t1=fract(w1/tau);
  t0=t0<.68?smoothstep(0.,.68,t0):1.-smoothstep(.68,1.,t0);
  t1=t1<.68?smoothstep(0.,.68,t1):1.-smoothstep(.68,1.,t1);
  float crest=mix(t0,t1,fork);
  crest=mix(crest,crest*crest,.4);
  float strong=smoothstep(.12,.62,noise(p*9.+11.));
  float broad=noise(p*8.)*.011+noise(p*21.+3.)*.0045;
  float dune=big*broad+big/k*seen*(.95+1.15*strong)*crest+big*.0035*(cover-1.)+big*.013*bank*(.35+how.x);
  trough=seen*(1.-crest)*(.35+.65*strong);
  h=mix(h,dune+.0035*big,cover);
  return cover;
}
vec3 silted(vec3 c){return mix(c,c*1.7+vec3(.1,.075,.04),.7*sat(silt));}
vec3 sandColor(vec2 p,float px,vec3 tint){
  float g=grain(p*3.1+9.,px*3.1);
  float fine=grain(p*37.,px*37.);
  // Dark grains and broken shell collect in the troughs.
  vec3 c=tint*(1.1-.38*trough+.34*g+.5*fine)*(.86+.3*noise(p*5.));
  vec2 s=p*150.,o=floor(s);
  float bit=step(.965,hash21(o))*(1.-smoothstep(.06,.14,length(fract(s)-.5)))*(1.-smoothstep(.05,.25,px*150.));
  return mix(c,vec3(.8,.76,.68),.7*bit);
}
`;

export const rayHide = /* glsl */ `
  // Skin which overhangs takes no writing: the scars are cut off there.
  if(scarProbe>.5){gl_FragColor=vec4(hide,-1000.-float(slot*8+limb+2)-(facingUs(nrm).y<-.1?256.:0.));return;}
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
  float fine=creases(q.xz,px);
  h-=.001*big*fine;
  vec3 skin=mix(belly,back,top)*(1.-.4*fine);
  if(limb>=0)skin=mix(vec3(.27,.31,.32),vec3(.02,.03,.045)*(1.+g),top);
  // The mouth is a wide slot in front.
  float mouth=step(float(limb),-.5)*smoothstep(.155,.13,u)*smoothstep(.036,.02,abs(q.y-.012))*smoothstep(.035,.012,in_);
  skin=mix(skin,vec3(.004,.006,.01),mouth);
  vec4 eye=eyeIn(vec2(q.z-.43,q.y-.045)/.034*vec2(1.,1.25),how.y*step(.17,abs(q.x)),vec3(.34,.36,.16),lid);
  lid*=step(.17,abs(q.x))*smoothstep(.3,.24,abs(q.x));
  eye.a*=step(.17,abs(q.x))*step(abs(q.x),.27);
  bare=2.*how.y*smoothstep(3.4,1.4,length(vec2(q.z-.43,(abs(q.x)-.22))/.034));
  vec2 bed=laid(q,.1);
  float dune=limb<0?duneOn(bed,px,820.,n0,bare,h):0.;
  h+=.006*big*lid*(1.-dune);
  vec3 n=bump(n0,h);
  skin=mix(skin*(1.-.35*lid),sandColor(bed,px,vec3(.56,.42,.265)),dune);
  float glow=ringOfBeat(at)*step(8.,big);
  vec3 own=dye[2]*star*smoothstep(1.,.3,u)*top*(.05+.5*lightBand(int(lucky*97.))+2.4*ownNight())*(.3+.7*ownNight()+glow*2.);
  own+=mix(dye[1],vec3(.6,.95,1.),.5)*glow*.06*top+ownNight()*dye[1]*(shoulder+hook)*.5*top;
  float fire=kindled();
  if(fire>0.&&slot!=leaper)own+=fire*lamp_*(2.2*star+1.1*sat(shoulder+hook)*top+.9*bell((in_-.03)*40.)+.7*bell((u-.14)*30.)*top+.06);
  scarred(q,vec3(.46,.55,.57),n0,skin,n);
  vec3 c=inWater(skin*shadeOf(q,slot),n,.6*(1.-.8*dune)*(1.-mouth),own*(1.-mouth));
  c=mix(c,eye.rgb*(1.-.5*swell.y+1.5*lit_.y),eye.a);
  gl_FragColor=vec4(silted(c),1.);
`;

export const whaleHide = /* glsl */ `
  // Skin which overhangs takes no writing: the scars are cut off there.
  if(scarProbe>.5){gl_FragColor=vec4(hide,-1000.-float(slot*8+limb+2)-(facingUs(nrm).y<-.1?256.:0.));return;}
  vec3 q=hide,n0=facingUs(nrm);
  float ax=abs(q.x);
  float px=fwidth(q.z)+max(fwidth(q.y),fwidth(q.x));
  float around=limb>=0?q.x*2.:atan(q.x,q.y+.03)*.2;
  vec2 p=vec2(around,q.z);
  float g=grain(p*1.6+5.,px*1.6);
  float h=soft(p),lid=0.,bare=0.,pale;
  float fine=creases(p,px);
  h-=.0011*big*fine;
  vec3 dark=mix(vec3(.016,.03,.05),vec3(.085,.125,.155),sat(.42+1.5*g))*(1.-.45*fine);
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
    vec2 k=vec2(q.z*30.,(q.y+.35*ax)*30.);
    k.x+=.5*mod(floor(k.y),2.);
    float knob=smoothstep(.3,.06,length(fract(k)-.5))*smoothstep(.66,.72,q.z)*step(jaw+.012,q.y)*step(.45,hash21(floor(k)));
    h+=.0035*big*knob;
    vec2 e=vec2(q.z-.585,(q.y-.052)*1.12)/.036;
    eye=eyeIn(e,how.y,vec3(.34,.17,.06),lid);
    bare=1.6*how.y*smoothstep(4.2,1.3,length(e));
    dark*=1.+1.1*knob;
  }else{
    float under=smoothstep(.0,-.004,q.y+.0);
    pale=limb<2?sat(.25+.75*smoothstep(-.15,.2,g+.25*(ax-.35))):limb==2?.75*step(q.y,-.03*sq(q.x/.4))*smoothstep(-.1,.15,g+.08):0.;
  }
  // White rings where barnacles sat.
  vec2 cell=p*44.;
  vec2 b=fract(cell)-.5;
  float ringed=bell(22.*(length(b)-.2-.12*hash21(floor(cell)+2.)))*step(.72,hash21(floor(cell)))*smoothstep(.55,.75,noise(p*9.+4.));
  vec3 skin=mix(dark,light,sat(pale));
  skin=mix(skin,vec3(.5,.56,.57),.3*ringed*(1.-pale));
  skin*=1.-.6*pleat-.75*mouth;
  vec2 bed=laid(q,.17);
  float dune=limb<0?duneOn(bed,px,1400.,n0,bare,h):0.;
  h+=.0062*big*lid*(1.-dune);
  vec3 n=bump(n0,h);
  skin=mix(skin*(1.-.3*lid),sandColor(bed,px,vec3(.6,.45,.29)),dune);
  float glow=ringOfBeat(at)*step(12.,big);
  vec2 lamp=turn(.6)*p*23.;
  vec2 site=floor(lamp);
  float lucky=hash21(site+4.);
  float spark=bell((9.+16.*hash21(site+8.))*length(fract(lamp)-.5-.6*(vec2(lucky,hash21(site+9.))-.5)))*step(.35,lucky);
  float run=bell(3.*(fract(.5*q.z+.14*swift)-.5));
  vec3 own=mix(dye[1],vec3(.6,.95,1.),.5)*glow*.045;
  own+=mix(dye[1],dye[2],lucky)*spark*(ownNight()*(1.2+2.6*run)+.4*glow*(1.-dune));
  own+=ownNight()*dye[1]*pleat*.35;
  float fire=kindled();
  // Its grooves, its flippers' edges and the long lines of its flank.
  if(fire>0.&&slot!=leaper)own+=fire*lamp_*(1.3*pleat+2.*spark+.9*ringed+.8*bell(26.*(fract(around*4.+.6*noise(p*7.))-.5))+.06);
  scarred(q,vec3(.5,.57,.58),n0,skin,n);
  vec3 c=inWater(skin*shadeOf(q,slot),n,.5*(1.-.85*dune),own);
  c=mix(c,eye.rgb*(1.-.4*swell.y+1.5*lit_.y),eye.a);
  gl_FragColor=vec4(silted(c),1.);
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
    seam=smoothstep(.0008,.0045,dist);
    lucky=hash21(plate+vec2(3.,q.x>0.?1.:2.));
    float ang=atan(heart.y,heart.x+.0001),out_=length(heart);
    // Amber rays from the oldest corner of every plate, over rings of growth.
    float rays=noise(vec2(ang*6.+9.*lucky,out_*7.))*.7+noise(vec2(ang*17.+3.*lucky,out_*16.))*.45;
    rays=mix(.35,rays,smoothstep(.0,.05,out_));
    float ring=1.-smoothstep(.12,.4,px*150./tau);
    float growth=.5+.5*sin(dist*150.+3.*g)*ring;
    skin=mix(vec3(.045,.02,.01),vec3(.5,.235,.05),smoothstep(.38,.8,rays+.5*g));
    skin=mix(skin,vec3(.75,.5,.16),.55*smoothstep(.72,1.05,rays+.4*g));
    skin=mix(skin,vec3(.07,.1,.045),.3*lucky);
    skin*=.86+.2*growth+.5*grain(q.xz*23.,px*23.);
    skin=mix(vec3(.16,.1,.045),skin,seam);
    skin=mix(skin,vec3(.55,.42,.2),.32*seam*smoothstep(.016,.004,dist));
    h+=big*(.012*seam*smoothstep(0.,.05,dist)+.0014*growth*seam);
    skin=mix(vec3(.72,.62,.38)*(.9+g),skin,smoothstep(-.03,-.005,q.y));
  }else{
    // Dark scales with a pale edge: large ones on the crown and along the front
    // of a wing, small ones elsewhere, and soft folded skin on the neck.
    vec2 s;
    float bare_=0.,under=smoothstep(.02,-.05,q.y);
    if(limb==0){
      float neck=smoothstep(.84,.74,q.z);
      s=vec2(atan(q.x,q.y+.02+.03*neck)*3.1,(q.z-.79)*mix(21.,32.,neck))*vec2(1.+.5*neck,1.);
      bare_=max(.75*neck,.7*smoothstep(-.01,-.07,q.y));
    }else if(limb<3){
      vec2 a=vec2(ax,q.z);
      float front=.52-.95*pow(max(0.,ax-.5),1.6)-q.z;
      s=vec2(ax*15.-.3*q.z,front*mix(15.,34.,smoothstep(.03,.1,front)));
      s.x*=mix(1.,1.7,smoothstep(.05,.09,front));
      under=smoothstep(-.02,-.03,q.y);
      bare_=.5*smoothstep(.1,.22,front)+.6*under;
    }else{s=q.xz*28.;bare_=.45;}
    vec2 c=floor(s),f=fract(s);
    float a=9.,b=9.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 o=vec2(float(x),float(y));
      vec2 r=o-f+.5+.36*(vec2(hash21(c+o),hash21(c+o+31.))-.5)*2.;
      float d=dot(r,r);
      if(d<a){b=a;a=d;lucky=hash21(c+o+7.);}else b=min(b,d);
    }
    float gap=sqrt(b)-sqrt(a),soft_=fwidth(gap);
    seam=smoothstep(.015,.075+soft_+.05*smoothstep(20.,4.,big),gap+.05*grain(q.xz*31.,px*31.));
    vec2 tight=fwidth(s);
    seam=mix(seam,.7,smoothstep(.3,.75,max(tight.x,tight.y)));
    vec3 pale=mix(vec3(.42,.36,.2),vec3(.6,.54,.36),under)*(1.+.8*g);
    vec3 plate=mix(vec3(.05,.035,.018),vec3(.19,.115,.045),lucky)*(1.+1.3*g);
    plate=mix(plate,vec3(.36,.2,.06),.6*smoothstep(.25,.0,sqrt(a)));
    plate*=1.+1.1*grain(q.xz*27.,px*27.);
    pale*=1.+.9*grain(q.zx*44.,px*44.);
    skin=mix(pale,plate,seam*(1.-bare_));
    float folds=.5+.5*sin(q.z*190.+5.*sin(9.*ax+q.y*14.)+7.*noise(q.xy*13.));
    if(limb==0){
      float neck=smoothstep(.86,.76,q.z);
      skin*=1.-.3*neck*folds;
      h-=.004*big*neck*folds;
    }
    h+=.0045*big*seam*(1.-.6*bare_);
    if(limb==0){
      vec2 e=vec2(q.z-.957,q.y-.062)/.036;
      eye=eyeIn(e*vec2(1.,1.1),how.y*step(.06,ax),vec3(.3,.17,.05),lid);
      bare=1.7*how.y*smoothstep(4.,1.2,length(vec3(e,(ax-.115)/.05)));
      skin*=1.-.5*smoothstep(1.9,1.1,length(e))*step(.06,ax);
      // The beak is horn.
      float horn=smoothstep(1.035,1.075,q.z)*smoothstep(-.09,-.05,q.y);
      skin=mix(skin,vec3(.42,.34,.17)*(.8+.4*noise(vec2(q.x*160.,q.y*18.))),horn);
      float line=-.034-.02*max(0.,1.-sq((q.z-.99)/.09))+.12*max(0.,.94-q.z);
      skin*=1.-.85*bell((q.y-line)*170.)*smoothstep(.89,.92,q.z);
    }
  }
  vec2 bed_=laid(q,.25);
  float dune=duneOn(bed_,px,1000.,n0,bare,h);
  h+=.0032*big*lid*(1.-dune);
  vec3 n=bump(n0,h);
  float fine=creases(q.xz+q.y*vec2(.3,.7),px);
  h-=.0011*big*fine*(1.-dune);
  skin*=1.-.45*fine;
  // Weed grows on whoever lies still for long enough.
  float weed=smoothstep(.1,.26,grain(bed_*2.3+20.,px*2.3))*(1.-trough);
  vec3 bed=sandColor(bed_,px,mix(vec3(.58,.43,.27),vec3(.13,.17,.06),.5*weed));
  skin=mix(skin*(1.-.35*lid),bed,dune);
  float glow=ringOfBeat(at)*step(8.,big);
  vec3 own=mix(dye[1],vec3(.6,.95,1.),.5)*glow*.045;
  own+=mix(dye[1],dye[2],lucky)*(1.-seam)*(ownNight()*(.55+1.3*lightBand(int(lucky*50.)))+.25*glow);
  float fire=kindled();
  // The plates are drawn in light.
  if(fire>0.&&slot!=leaper)own+=fire*lamp_*(2.*(1.-seam)+.05);
  // Where the writing may go we also tell where the seams run.
  if(scarProbe>.5){gl_FragColor=vec4(hide,-1000.-float(slot*8+limb+2)-(seam<.75||n.y<-.1?256.:0.));return;}
  scarred(q,vec3(.6,.45,.22),n0,skin,n);
  vec3 c=inWater(skin*shadeOf(q,slot),n,.45*(1.-.8*dune),own);
  c=mix(c,eye.rgb*(1.-.4*swell.y+1.5*lit_.y),eye.a);
  gl_FragColor=vec4(silted(c),1.);
`;

export const hideCode = /* glsl */ `
uniform vec4 swimmer,tone4;
flat varying int slot;
flat varying int limb;
${seaGLSL}
${litGLSL}
${groundGLSL}
`;
