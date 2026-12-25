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
// The slope of a sharp relief on the screen, from its own formula. Differences
// between neighbors come in blocks of two by two and drew stairs along an edge.
vec2 slope_=vec2(0.);
vec3 bump(vec3 n,float h){
  vec3 dx=dFdx(at),dy=dFdy(at);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  // Where two patterns meet the height may jump. Do not light that as a cliff.
  float steep=.9*max(length(dx),length(dy));
  vec3 g=sign(det)*(clamp(dFdx(h)+slope_.x,-steep,steep)*a+clamp(dFdy(h)+slope_.y,-steep,steep)*b);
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
// The ground's own way under the light, so that the net stays on it; how fast
// the view draws back; and how far the net melts into its mean meanwhile.
uniform vec4 lull_;
// How far this point runs in the picture from one frame to the next, in units
// of its animal: finer detail would jump from line to line.
float ran(){return length(at)*lull_.z/30./big;}
// What glows of itself in the night of the tower stays dark before a great
// moment, so that the stroke is what shows it. The swimmer keeps its glow.
float ownNight(){return slot==leaper?swell.y:max(0.,swell.y-lit_.w);}
float kindled(){
  if(lit_.y<=0.)return 0.;
  float r=distance(at.xz,swimmer.xz);
  return lit_.y*(.55*smoothstep(lit_.x,lit_.x-4.,r)+bell((r-lit_.x)*.4)+.8*bell((r-lit_.z)*.4));
}
${scarGLSL}
// The writing leaves out what overhangs. A fold in a wall that stands is no
// overhang: its underside may not lean further than the writing accepts.
vec3 folded(vec3 n0,vec3 n){
  float least=mix(-.17,-1.,smoothstep(-.1,-.5,n0.y));
  if(n.y>=least)return n;
  return vec3(n.xz*sqrt((1.-least*least)/max(dot(n.xz,n.xz),1e-4)),least).xzy;
}
vec3 inWater(vec3 skin,vec3 n,float wetness,vec3 own){
  vec3 v=cameraPosition-at;
  float d=length(v);
  v/=d;
  float up=.5+.5*n.y;
  float day=sat(dot(n,sunDir)*.94+.06);
  vec2 q=at.xz*1.15+at.y*vec2(.41,.63)-lull_.xy;
  float net=caustic(mod(q,tau)-250.,clock+2.*tideOut.x);
  // Lines of light finer than the picture can hold would crawl over it.
  vec2 wide_=fwidth(q);
  net=mix(.32,net,smoothstep(60.,18.,d)*smoothstep(.13,.035,max(wide_.x,wide_.y))*(1.-lull_.w))*smoothstep(.05,.7,n.y);
  vec3 sun=mix(dye[2],vec3(1.,.86,.62),.6)*(2.35+.6*mass.x);
  vec3 sky=mix(dye[0]*.17+dye[1]*.02,dye[1]*.4+dye[2]*.06,up*up);
  // The swimmer keeps its light.
  float nightfall=1.-.8*swell.y*(slot==leaper?.4:1.);
  vec3 c=skin*(sky+sun*day*(.5+1.45*net))*nightfall;
  float rim=pow(1.-sat(dot(n,v)),3.6);
  vec3 h=normalize(v+sunDir);
  // A gleam on relief as fine as the picture's own points would glitter.
  vec3 uneven_=fwidth(n);
  float rough_=uneven_.x+uneven_.y+uneven_.z;
  c+=wetness*(pow(sat(dot(n,h)),46./(1.+9.*rough_))*.5/(1.+3.*rough_)*sun*(.5+net)+rim*sea(reflect(-v,n))*.8)*nightfall;
  c+=rim*dye[1]*.3*swell.y+own;
  if(slot==leaper)c+=rim*lamp_*swell.y*1.2;
  else if(lit_.w>0.){
    // The ring of lamps lights the hide it hangs over.
    vec3 to=swimmer.xyz-at;
    float off=length(to);
    float pale_=dot(skin,vec3(.3,.6,.1));
    c+=mix(skin,vec3(pale_),.55)/(1.+2.*pale_)*lamp_*lit_.w*(.25+.75*sat(dot(n,to/off)))*5.4/(1.+sq(off/6.5));
    c+=wetness*lamp_*lit_.w*pow(sat(dot(n,normalize(v+to/off))),24.)*.8/(1.+sq(off/6.));
  }
  return mix(sea(-v),c,exp(-pow(d/reachOfView,1.7)));
}
// The fine creases of a hide, for a view from very near.
float creases(vec2 p,float px){
  float f=31.,sum=0.,weight=.5;
  p+=.02*vec2(noise(p*23.),noise(p*23.+5.));
  for(int i=0;i<4;i++){
    float seen=1.-smoothstep(.06,.2,px*f);
    if(seen<=0.)break;
    // Long folds that cross: level lines of an even noise would close into rings.
    // They wander, and run shallow for most of their way.
    vec2 q=turn(.5+1.25*float(i))*p*vec2(1.,.45);
    q+=.35/f*vec2(noise(p*f*.9+3.),noise(p*f*.9+17.));
    float line_=.13+1.4*px*f;
    sum+=weight*seen*(1.-smoothstep(0.,line_,abs(noise(q*f+float(i)*3.1)-.5)))*.13/line_*smoothstep(.2,.62,noise(p*f*.31+float(i)*5.));
    f*=2.6;weight*=.6;
  }
  return sum;
}
// Noise in space: no slope draws it long.
float solid(vec3 p){float z=floor(p.z),f=p.z-z;return mix(noise(p.xy+z*vec2(37.1,17.3)),noise(p.xy+(z+1.)*vec2(37.1,17.3)),f*f*(3.-2.*f));}
// The grain of old hide: small uneven beads of horn with furrows between, found
// in space itself, so that no slope or overhang can draw them long.
// Returns how deep in a furrow, and adds the slope to slope_.
float beads(vec3 q,float f,float px,float deep){
  float seen=1.-smoothstep(.08,.24,px*f);
  if(seen<=0.)return .25;
  vec3 p=q*f+.6*vec3(noise(q.xz*f*.35),noise(q.zy*f*.35+4.),noise(q.xy*f*.35+8.)),base=floor(p-.5);
  float a=9.,b=9.;
  vec3 ra=vec3(1.),rb=vec3(1.);
  for(int i=0;i<8;i++){
    vec3 c=base+vec3(i&1,(i>>1)&1,i>>2);
    vec3 j=fract(sin(vec3(dot(c,vec3(12.7,31.1,7.4)),dot(c,vec3(26.9,18.3,24.6)),dot(c,vec3(11.3,27.1,12.4))))*437.5);
    vec3 r=c+.24+.52*j-p;
    float d=dot(r,r);
    if(d<a){b=a;rb=ra;a=d;ra=r;}else if(d<b){b=d;rb=r;}
  }
  float gap=sqrt(b)-sqrt(a);
  vec3 away=(ra/max(sqrt(a),1e-3)-rb/max(sqrt(b),1e-3))*f;
  vec2 run=vec2(dot(away,dFdx(q)),dot(away,dFdy(q)));
  float edge=.22+abs(run.x)+abs(run.y),t=sat(gap/edge);
  slope_+=run*6.*t*(1.-t)/edge*deep*seen;
  float low=1.-t*t*(3.-2.*t);
  return mix(.25,low,seen);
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
// Those folds alone, and their slope on the screen.
float lidFold_=0.;
vec2 lidRise_=vec2(0.);
vec4 eyeIn(vec2 e,float open,vec3 iris,out float lid){
  float r=length(e*vec2(.86,1.));
  lid=lidFold_=0.;lidRise_=vec2(0.);
  if(r>3.2)return vec4(0.);
  // An almond, drawn out toward the back.
  float arch=max(0.,1.-e.x*e.x*(e.x<0.?.86:1.12));
  float upper=.66*open*pow(arch,.62)-.05,lower=-.44*open*pow(arch,.8)-.05;
  float gap=min(upper-e.y,e.y-lower);
  // How fast the gap closes across one point of the picture, from the curve's
  // own slope: differences between neighbours drew stairs along the lids.
  float lean_=e.x*(e.x<0.?1.72:2.24)*step(.001,arch);
  vec2 off_=upper-e.y<e.y-lower?vec2(-.41*open*lean_*pow(max(arch,.03),-.38),-1.):vec2(-.35*open*lean_*pow(max(arch,.03),-.2),1.);
  float thin=.75*length(vec2(dot(off_,dFdx(e)),dot(off_,dFdy(e))))+.003;
  float in_=smoothstep(-thin,thin,gap)*step(.02,open)*smoothstep(0.,.03,arch),outer_=1.-smoothstep(-thin,thin,gap)*smoothstep(0.,.03,arch);
  // Wrinkles run along the lids and out at the corners, and die away.
  // They follow a softer almond, which has no corner: the true one ends in a
  // cusp, and drew a cut through every fold above and below it.
  float round_=1.-e.x*e.x*mix(1.12,.86,smoothstep(.6,-.6,e.x));
  round_=.5*(round_+sqrt(round_*round_+.09));
  float over_=e.y-.66*open*pow(round_,.62),below_=-.44*open*pow(round_,.8)-e.y;
  float along=.5*(over_+below_+sqrt(sq(over_-below_)+.05))+.05;
  float wave=along*8.+4.2*noise(vec2(e.x*1.6,e.y*1.6)+4.)-1.3*sqrt(e.x*e.x+.04);
  float fine=1.-smoothstep(.15,.5,fwidth(wave));
  // Old skin: full rolls with a narrow crease between each two.
  float s_=sin(wave*1.2),roll_=sqrt(s_*s_+.012);
  float deep_=smoothstep(2.3,.8,r)*.75*(.12+smoothstep(.2,.8,noise(e*2.7+9.)))*outer_;
  lidRise_=1.5*s_*cos(wave*1.2)/roll_*fine*deep_*vec2(dFdx(wave),dFdy(wave));
  float cut_=1.-min(roll_,1.);
  lid=smoothstep(2.3,.8,r)*.2*outer_+(lidFold_=1.7*deep_*cut_*cut_*fine)+.9*bell(max(0.,along-.05)*7.)*outer_*smoothstep(1.35,.8,abs(e.x));
  // Only the even swell of the lids is raised by differences; what ends at the
  // eye would be lit there in dots.
  lidFold_=lid-smoothstep(2.3,.8,r)*.2;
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
  if(q.y>s.y)return 1.;
  // Straight away from the sun, however steep the hide it falls on.
  vec2 p=(q.xz-s.xz+sunDir.xz/sunDir.y*(s.y-q.y))/s.w;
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
float soft(vec2 p){return big*(mix(.0014,.004,smoothstep(8.,40.,big))*(.6*noise(turn(.6)*p*46.)+.4*noise(turn(2.2)*p*67.)-.5)+.0008*(noise(p*170.)-.5)*smoothstep(8.,30.,big));}
// Where the sand lies as if the hide were rolled out flat: a point far down a
// flank is far out, or everything there would be drawn long.
vec2 laid(vec3 q,float top_){return q.xz+vec2(q.x/sqrt(q.x*q.x+.012)*1.15*max(0.,top_-q.y),0.);}
float trough,silt;
// Where a wing has just swept low over the sand: x, z, age, strength.
uniform vec4 stir_[8];
uniform vec2 stirred_; // whose sand, and the swimmer's size on it
float cloud_=0.,billow_=0.,dusty_=0.;
float stirring(vec2 g){
  float sum=billow_=0.;
  for(int i=0;i<8;i++){
    vec4 s=stir_[i];
    if(s.w<=0.)continue;
    float r=stirred_.y*(.16+.42*sqrt(s.z));
    vec2 o=(g-s.xy)/r;
    float far=dot(o,o);
    if(far>4.)continue;
    // It rolls outward in billows and thins.
    float lump=noise(g/stirred_.y*7.+float(i)*3.7-o*s.z*1.3)*.65+noise(g/stirred_.y*19.-o*s.z*2.4)*.35;
    float w=s.w*smoothstep(0.,.25,s.z)*smoothstep(2.4,.3,s.z)*smoothstep(.12,.75,exp(-1.4*far)*(.35+1.3*lump));
    // The sun finds the near side of each billow, the far one lies in its shade.
    billow_+=w*(1.5*(lump-.5)+.55*dot(o,normalize(sunDir.xz)));
    sum+=w;
  }
  billow_/=max(sum,1e-3);
  return 1.-exp(-1.5*sum);
}
// How steep the two sides of a ripple are.
float rampOf(float t){float x=t<.62?t/.62:(t-.62)/.38;return 6.*x*(1.-x)*(t<.62?1./.62:-1./.38);}
float duneOn(vec2 p,float px,float k,vec3 n0,float bare,inout float h){
  trough=silt=cloud_=dusty_=0.;
  if(how.x>4.)return 0.;
  float cover=1.,bank=0.,lain=1.,rough_edge=0.;
  // Thrown up by the great moment it settles again, thin at first and in
  // drifts: how.x runs from -1, bare, to 0.
  if(how.x<0.){
    float lay=noise(p*7.+2.)*.5+noise(p*19.+5.)*.3+noise(p*61.)*.2;
    float bed=(1.+how.x)*1.5-lay*.9-.12;
    cover=smoothstep(0.,.42,bed);
    cover*=mix(.55+.45*noise(p*170.),1.,smoothstep(.2,.5,bed));
    if(cover<=0.)return 0.;
  }
  if(how.x>0.){
    vec2 heart=species==0?vec2(.225,.43):species==1?vec2(.18,.585):vec2(.115,.957);
    vec2 from=hide.xz-heart*vec2(eyeSide,1.);
    float wide=.012+.09*min(how.x,1.2);
    // It slides off in slumps and tongues, and thins out to single grains.
    float px3=max(length(dFdx(hide)),length(dFdy(hide)));
    vec3 lean=vec3(.8*hide.x+.6*hide.z,hide.y+.2*hide.x,.8*hide.z-.6*hide.x);
    float grit=mix(.5,solid(lean*240.),1.-smoothstep(.2,.6,px3*240.))*.55+mix(.5,solid(lean*590.+7.),1.-smoothstep(.2,.6,px3*590.))*.45;
    rough_edge=grit-.5;
    float ragged=1.5*(noise(p*8.+vec2(0.,how.x*2.))-.5)+.7*(noise(p*21.)-.5)+.16*(noise(p*57.)-.5);
    float off=length(from)-how.x+wide*ragged;
    float film=off/(.75*wide);
    lain=smoothstep(-.5,1.3,film);
    cover=smoothstep(-.5,.5,film-1.6*grit+.3);
    // What it leaves behind lies on the hide for a while.
    dusty_=sq(smoothstep(-3.6,.4,film))*(.35+.9*grit)*(1.-cover);
    bank=max(0.,off)/wide;
    bank=bank*exp(1.-bank*2.2)*1.9;
    h+=big*.006*wide*lain;
    silt=cover*exp(-max(0.,off)/wide*2.)*(.6+.8*noise(p*220.));
  }
  float lies=smoothstep(.1,.34,n0.y+.16*(noise(p*11.)-.5)+.12*(noise(p*46.)-.5)+.16*rough_edge)*(1.-smoothstep(.35,.6,bare+.35*(noise(p*60.)-.5)));
  cover*=lies;silt*=lies;dusty_*=lies;lain*=lies;
  if(cover<=0.)return 0.;
  // Ripples wander, fork and die out, each with a sharp crest.
  float wander=5.5*noise(p*7.)+4.*noise(p*.045*k)+1.5*noise(p*.12*k);
  float w0=(p.y+.14*p.x)*k+wander,w1=(p.y-.1*p.x)*k*.94+wander;
  float seen=(1.-smoothstep(.03,.088,max(max(fwidth(w0),px*k*.4),.4*ran()*k)/tau))*(1.-.25*lull_.w);
  float fork=smoothstep(.35,.65,noise(p*14.+5.));
  float t0=fract(w0/tau),t1=fract(w1/tau);
  vec2 fall_=vec2(rampOf(t0),rampOf(t1))/tau;
  t0=t0<.62?smoothstep(0.,.62,t0):1.-smoothstep(.62,1.,t0);
  t1=t1<.62?smoothstep(0.,.62,t1):1.-smoothstep(.62,1.,t1);
  float crest=mix(t0,t1,fork);
  vec2 rise_=((1.-fork)*fall_.x*vec2(dFdx(w0),dFdy(w0))+fork*fall_.y*vec2(dFdx(w1),dFdy(w1)))*(.6+.8*crest);
  crest=mix(crest,crest*crest,.4);
  if(slot==int(stirred_.x+.5)){
    // A wing's wash wears the ripples down under the cloud it lifts.
    cloud_=stirring(hide.xz)*cover;
    seen*=1.-.7*cloud_;
  }
  float strong=smoothstep(.12,.62,noise(p*9.+11.));
  float broad=noise(p*8.)*.011+noise(p*21.+3.)*.0045;
  slope_=mix(slope_,rise_*big/k*seen*(.8+.95*strong),cover);
  float dune=big*broad+big*.0035*(cover-1.)+big*.013*bank*(.35+how.x);
  trough=seen*(1.-crest)*(.35+.65*strong);
  // Its height falls away evenly: single grains are not lit as a cliff.
  h=mix(h,dune+.0035*big,how.x>0.?lain:cover);
  return cover;
}
// Dust in the furrows, and on the horn between them a breath of it.
vec3 dusted(vec3 c,vec3 tint){return mix(c,tint*.62,sat(.75*dusty_));}
vec3 silted(vec3 c){return mix(c,c*1.7+vec3(.1,.075,.04),.7*sat(silt));}
vec3 sandColor(vec2 p,float px,vec3 tint){
  px=max(px,.3*ran());
  float g=grain(p*3.1+9.,px*3.1);
  float fine=grain(p*37.,px*37.);
  // Dark grains and broken shell collect in the troughs.
  vec3 c=tint*(1.1-.38*trough+.34*g+.5*fine)*(.86+.3*noise(p*5.));
  vec2 s=p*150.,o=floor(s);
  float bit=step(.965,hash21(o))*(1.-smoothstep(.06,.14,length(fract(s)-.5)))*(1.-smoothstep(.05,.25,px*150.));
  c=mix(c,vec3(.8,.76,.68),.7*bit);
  return mix(c,(tint*.8+vec3(.03))*(1.+.35*g)*max(.35,1.+1.5*billow_),.85*cloud_);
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
  h+=.006*big*(lid-lidFold_)*(1.-dune);
  slope_+=.006*big*lidRise_*(1.-dune);
  vec3 n=folded(n0,bump(n0,h));
  skin=mix(dusted(skin*(1.-.35*lid),vec3(.56,.42,.265)),sandColor(bed,px,vec3(.56,.42,.265)),dune);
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
  h+=.0062*big*(lid-lidFold_)*(1.-dune);
  slope_+=.0062*big*lidRise_*(1.-dune);
  vec3 n=folded(n0,bump(n0,h));
  skin=mix(dusted(skin*(1.-.3*lid),vec3(.6,.45,.29)),sandColor(bed,px,vec3(.6,.45,.29)),dune);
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
  c=mix(c,eye.rgb*(1.-.3*swell.y+1.5*lit_.y)+eye.rgb*lamp_*lit_.w*.8,eye.a);
  gl_FragColor=vec4(silted(c),1.);
`;

export const turtleHide = /* glsl */ `
  vec3 q=hide,n0=facingUs(nrm);
  float ax=abs(q.x);
  // Its hide rolled out flat. Seen from above only, a flank would be drawn in
  // long streaks.
  vec2 flat_=limb==0?vec2(atan(q.x,q.y+.02)*.125,q.z-.9*q.y*smoothstep(.99,1.09,q.z)):q.xz;
  float px=max(fwidth(flat_.y)+min(fwidth(flat_.x),.05),.35*ran());
  float g=grain(flat_*1.7+8.,px*1.7);
  float h=soft(flat_),lid=0.,bare=0.;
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
    vec2 ra=vec2(1.),rb=vec2(1.);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 o=vec2(float(x),float(y));
      vec2 r=o-f+.5+.36*(vec2(hash21(c+o),hash21(c+o+31.))-.5)*2.;
      float d=dot(r,r);
      if(d<a){b=a;rb=ra;a=d;ra=r;lucky=hash21(c+o+7.);}else if(d<b){b=d;rb=r;}
    }
    float gap=sqrt(b)-sqrt(a);
    vec2 across_=normalize(ra+1e-6)-normalize(rb+1e-6);
    vec2 run_=vec2(dot(across_,dFdx(s)),dot(across_,dFdy(s)));
    float soft_=abs(run_.x)+abs(run_.y);
    float edge_=.06+soft_+.05*smoothstep(20.,4.,big),t_=sat((gap+.05*grain(flat_*31.,px*31.)-.015)/edge_);
    seam=t_*t_*(3.-2.*t_);
    vec2 tight=fwidth(s);
    float blur_=smoothstep(.3,.75,max(tight.x,tight.y));
    seam=mix(seam,.7,blur_);
    slope_=run_*6.*t_*(1.-t_)/edge_*(1.-blur_)*.0045*big*(1.-.6*bare_);
    vec3 pale=mix(vec3(.42,.36,.2),vec3(.6,.54,.36),under)*(1.+.8*g);
    vec3 plate=mix(vec3(.05,.035,.018),vec3(.19,.115,.045),lucky)*(1.+1.3*g);
    plate=mix(plate,vec3(.36,.2,.06),.6*smoothstep(.25,.0,sqrt(a)));
    plate*=1.+1.1*grain(flat_*27.,px*27.);
    pale*=1.+.9*grain(flat_.yx*44.,px*44.);
    skin=mix(pale,plate,seam*(1.-bare_));
    if(limb==0){
      // The neck creases across, sharp and uneven, where it bends.
      float neck=smoothstep(.86,.76,q.z);
      float way_=q.z*88.+2.4*sin(9.*ax+q.y*14.)+3.4*noise(q.xy*13.)+1.7*noise(q.zy*31.),s_=sin(way_);
      float roll_=sqrt(s_*s_+.02),worn_=neck*smoothstep(.15,.7,noise(vec2(q.z*17.,q.y*11.)+3.))*(1.-smoothstep(.1,.45,fwidth(way_)));
      slope_+=s_*cos(way_)/roll_*vec2(dFdx(way_),dFdy(way_))*.0028*big*worn_;
      skin*=1.-.62*worn_*sq(1.-min(roll_,1.));
      float px3=max(max(length(dFdx(q)),length(dFdy(q))),.1*ran());
      float loose=max(neck,smoothstep(.115,.05,length(vec2(q.z-.957,(q.y-.062)*1.15))));
      float bead=beads(q,94.,px3,.0011*big*(.45+.55*loose));
      skin*=1.-(.3+.3*loose)*(bead-.25);
      vec2 e=vec2(q.z-.957,q.y-.062)/.036;
      eye=eyeIn(e*vec2(1.,1.1),how.y*step(.06,ax),vec3(.3,.17,.05),lid);
      bare=1.7*how.y*smoothstep(4.,1.2,length(vec3(e,(ax-.115)/.05)));
      skin*=1.-.5*smoothstep(1.9,1.1,length(e))*step(.06,ax);
      // The beak is horn.
      float horn=smoothstep(1.035,1.075,q.z)*smoothstep(-.09,-.05,q.y);
      skin=mix(skin,vec3(.42,.34,.17)*(.8+.4*noise(vec2(q.x*160.,q.y*18.))),horn);
      // A shut beak: hooked in front, and grim at the corner.
      float line=-.032-.42*sq(q.z-1.02)-.018*smoothstep(1.075,1.11,q.z);
      float slit=smoothstep(.885,.915,q.z);
      skin*=1.-.92*bell((q.y-line)*230.)*slit;
      skin*=1.-.4*bell((q.y-line+.004)*70.)*slit;
      h+=.006*big*slit*smoothstep(-.012,.012,q.y-line);
    }
  }
  vec2 bed_=laid(q,.25);
  float dune=duneOn(bed_,px,1000.,n0,bare,h);
  h+=.0032*big*(lid-lidFold_)*(1.-dune);
  slope_+=.0032*big*lidRise_*(1.-dune);
  float fine=creases(limb==0?flat_:q.xz+q.y*vec2(.3,.7),px);
  h-=.0011*big*fine*(1.-dune);
  vec3 n=folded(n0,bump(n0,h));
  skin*=1.-.45*fine;
  // Weed grows on whoever lies still for long enough.
  float weed=smoothstep(.1,.26,grain(bed_*2.3+20.,px*2.3))*(1.-trough);
  vec3 bed=sandColor(bed_,px,mix(vec3(.58,.43,.27),vec3(.13,.17,.06),.5*weed));
  skin=mix(dusted(skin*(1.-.35*lid),vec3(.58,.43,.27)),bed,dune);
  float glow=ringOfBeat(at)*step(8.,big);
  vec3 own=mix(dye[1],vec3(.6,.95,1.),.5)*glow*.045;
  own+=mix(dye[1],dye[2],lucky)*(1.-seam)*(ownNight()*(.55+1.3*lightBand(int(lucky*50.)))+.25*glow);
  float fire=kindled();
  // The plates are drawn in light.
  if(fire>0.&&slot!=leaper)own+=fire*lamp_*(2.*(1.-seam)+.05);
  // Where the writing may go we also tell where the seams run.
  if(scarProbe>.5){gl_FragColor=vec4(hide,-1000.-float(slot*8+limb+2)-(seam<.75||n0.y<-.1?256.:0.));return;}
  scarred(q,vec3(.6,.45,.22),n0,skin,n);
  vec3 c=inWater(skin*shadeOf(q,slot),n,.45*(1.-.8*dune),own);
  c=mix(c,eye.rgb*(1.-.3*swell.y+1.5*lit_.y)+eye.rgb*lamp_*lit_.w*.8,eye.a);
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
