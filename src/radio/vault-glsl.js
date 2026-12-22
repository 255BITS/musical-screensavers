import { stageGLSL } from './stage.js';
import { pieceGLSL } from './hide.js';
import { eyeAt, eyeSize } from './vault-lion.js';

export const florets = 560,
  bracts = 30,
  seeds = 250,
  hairs = 22,
  herd = 60,
  rough = 120;
export const ground = -6;
const vec = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(',')})`;

// Light of the evening: a low sun behind the flowers, so that all thin things glow, and a
// broad soft sky from the front left.
export const lightGLSL = /* glsl */ `
${stageGLSL}
uniform vec3 airs[4];  // horizon, height, sunlight, shade
uniform vec4 sunAt;    // where the sun stands, and how large it is
uniform vec4 kindly;   // tiger, white coat, wither, size of the wind
const vec3 key=normalize(vec3(-.5,.62,.72));
vec3 lit(vec3 n,vec3 v,vec3 base,float thin,float open){
  vec3 s=normalize(sunAt.xyz);
  float kd=sat(dot(n,key)*.72+.28),nv=sat(dot(n,v));
  vec3 warm=mix(airs[2],vec3(1.,.95,.88),.42);
  vec3 c=base*(warm*1.5*kd*kd+mix(airs[3],airs[0],.5+.5*n.y)*.62)*open;
  // Light that comes through from behind.
  c+=sqrt(base+.002)*base*airs[2]*thin*(.5+2.2*sat(-dot(n,s)*.7+.5)*sat(.55-.5*dot(v,s)))*open;
  float edge=pow(1.-nv,3.);
  c+=mix(base,airs[2],.6)*edge*(.14+2.1*sat(dot(n,s)+.35))*open;
  return c;
}
vec3 haze(vec3 c,vec3 p){
  float far=1.-exp(-.0095*max(0.,4.-p.z)-.0002*sq(max(0.,-p.z)));
  return mix(c,mix(airs[0],airs[1],.16)*.42,far*.7);
}
float landAt(vec2 p){
  return ${ground.toFixed(1)}+.55*sin(p.x*.11+1.)*sin(p.y*.09)+.13*max(0.,-p.y-8.);
}
`;

// How one of the crowd stands. The young ones come up out of the grass.
const herdGLSL = /* glsl */ `
uniform float wave;    // seconds since the call went out
#ifdef CUB
uniform float sprout;  // seconds since the seeds came down
float grownUp(){float t=max(0.,sprout-2.6*habit.w);return 1.-exp(-3.4*t)*cos(5.2*t);}
vec4 standing(){float g=grownUp();return vec4(stand.x,mix(landAt(stand.xz)-.4,stand.y,g),stand.z,stand.w*mix(.35,1.,g));}
float roarOf(){return wake.z*step(.35,fract(habit.w*5.3+floor(wake.y)*.37));}
float openOf(){return smoothstep(.7,1.9,sprout-2.6*habit.w);}
// First to the old one, then to us.
float faceTo(float o){return atan(stand.x,mix(2.,17.,smoothstep(4.,6.,sprout-2.6*habit.w)))+.25*habit.x+.07*sin(1.9*wake.w+20.*habit.w);}
#else
// The nearest bow down to make room for the young.
uniform float room;
vec4 standing(){return stand-vec4(0.,5.*room*smoothstep(-5.,-4.,stand.z),0.,0.);}
// The roar runs up the hill, from one to the next.
float roarOf(){float t=wave-.055*length(stand.xz);return smoothstep(0.,.35,t)*(1.-smoothstep(2.3,3.1,t));}
float openOf(){return .75+.25*fract(7.*habit.w);}
float faceTo(float o){return mix(habit.x,atan(stand.x,15.5-stand.z)+.25*habit.x,o)+.05*sin(1.3*wake.w+20.*habit.w);}
#endif
`;
const headGLSL = /* glsl */ `
uniform vec4 mien;   // jaw, scrunch, ears, whiskers
uniform vec3 look;
uniform vec4 lids;   // left, right, smile, pupil
varying vec3 at,vN,inner;
varying vec4 tint,spot;
varying float beast,lamp;
`;
const posed = /* glsl */ `
${lightGLSL}
${headGLSL}
uniform mat4 head;
#ifdef HERD
#ifdef ONE
uniform vec4 stand,habit;
#else
attribute vec4 stand;  // where, and how large
attribute vec4 habit;  // turn, tilt, silver, its own number
#endif
uniform vec4 wake;     // heads out, blow, roar, clock
float outOf(){return smoothstep(0.,1.,wake.x*1.9-.9*habit.w)*(1.-habit.z);}
${herdGLSL}
flat varying vec4 mood;  // lids of both eyes, the tone of its coat, how it smiles
#endif
void swing(inout vec3 p,inout vec3 n,vec3 root,vec3 axis,float a){
  float c=cos(a),s=sin(a);
  p-=root;
  p=p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c)+root;
  n=n*c+cross(axis,n)*s+axis*dot(axis,n)*(1.-c);
}
void pose(vec4 joint,inout vec3 p,inout vec3 n){
  float jaw_=mien.x,crumple=mien.y;
#ifdef HERD
  // Some sing out, some hum, a few yawn.
  float who=fract(habit.w*7.31);
  jaw_=max(roarOf()*mix(.45,1.,fract(habit.w*3.7)),who>.8?.3+.3*sin(.9*wake.w+20.*habit.w):0.);crumple=0.;
#endif
  int part=int(joint.x+.5);
  if(part==1)swing(p,n,vec3(0.,-.34,.05),vec3(1.,0.,0.),.62*jaw_);
  else if(part>=2){
    float s=joint.x>2.5||joint.w<-.5&&joint.x<2.5?-1.:1.;
    s=p.x<0.?-1.:1.;
    swing(p,n,vec3(.5*s,.55,0.),normalize(vec3(.3,0.,1.)),s*(-.55*mien.z));
  }else{
    // The lip and the nose go up before a sneeze, and a little in a smile.
    float lip=smoothstep(.45,.75,p.z)*smoothstep(.16,-.1,p.y);
    p.y+=lip*(.075*crumple+.035*jaw_+.025*lids.z*smoothstep(.1,.35,abs(p.x)));
    p.z+=lip*(-.04*crumple);
    float brow=smoothstep(.18,.34,p.y)*smoothstep(.2,.5,p.z)*smoothstep(.75,.5,p.y);
    p.y+=brow*(-.07*crumple+.05*smoothstep(1.,1.2,lids.x));
    p.z+=brow*.05*crumple;
  }
}
void stay(vec3 p,vec3 n){
#ifdef CUB
  // Large eyes and ears, a short nose.
  float part_=floor(tint.w+.5);
  if(part_==3.){vec3 eye=${vec(eyeAt)};eye.x*=sign(spot.w);p=eye+(p-eye)*1.42;}
  else if(spot.x>1.5){vec3 root=vec3(.56*sign(p.x),.52,.06);p=root+(p-root)*1.4;}
  else{p.z-=.55*max(0.,p.z-.62);p.y+=.12*smoothstep(-.1,-.6,p.y);}
#endif
#ifdef HERD
  vec4 place=standing();
  float s=1.2*place.w*outOf()*(1.+.35*outOf());
  float who=fract(habit.w*7.31),winks=step(.5,sin(.8*wake.w+40.*habit.w));
  // Wide awake, yawning with both eyes shut, or with one.
  float lid=who>.8?.0:1.;
  lid=mix(lid,.45,roarOf());
  mood=vec4(lid,who<.18?winks*lid:lid,fract(habit.w*4.13),who);
#ifdef CUB
  // The lids part when the flower has opened.
  lid=smoothstep(2.1,3.,sprout-2.6*habit.w)*(1.-smoothstep(.93,.99,sin(1.7*wake.w+30.*habit.w)));
  mood=vec4(lid,lid,.9,who);
#endif
  p*=vec3(1.+.16*sin(31.*habit.w),1.+.1*sin(17.*habit.w),1.);
  // They turn to us, and shake with their song.
  float a=faceTo(outOf()),b=habit.y-.3*roarOf();
  float c_=.34*sin(53.*habit.w)*outOf();
  p.xy=turn(c_)*p.xy;n.xy=turn(c_)*n.xy;
  p.yz=turn(b)*p.yz;n.yz=turn(b)*n.yz;
  p.xz=turn(a)*p.xz;n.xz=turn(a)*n.xz;
  p=p*s+place.xyz+vec3(0.,0.,.05*s);
  lamp=1.;beast=0.;
  at=p;vN=normalize(n);
#else
  at=(head*vec4(p,1.)).xyz;vN=normalize(mat3(head)*n);
  lamp=1.;beast=kindly.x;
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
const furGLSL = /* glsl */ `
uniform vec3 furs[6];  // lion, its dark, tiger, its bars, pale, eye
uniform vec3 rays[3];
// Fine hair that runs out from the nose.
float hairAt(vec3 p){
  vec2 q=vec2(p.x,p.y+.1);
  float a=atan(q.y,q.x),l=length(p-vec3(0.,-.1,.9));
  return .55*noise(vec2(a*38.,l*7.))+.45*noise(vec2(a*77.+9.,l*13.));
}
vec3 coatOf(vec3 q){
  // Toward the rim the fur takes the color of the petals that grow from it.
  vec3 lion=mix(mix(furs[0],mix(rays[0],rays[1],.55),smoothstep(.42,.95,length(vec2(inner.x,inner.y-.12)))*smoothstep(.62,.2,inner.z)),furs[1],q.y);
#ifdef HERD
  // Tawny, chestnut, cream and sandy.
  vec3 other=mood.z<.35?furs[0]*vec3(.92,.66,.5):mood.z<.6?furs[0]*vec3(.55,.36,.27):mood.z<.72?mix(furs[4],furs[0],.45):furs[0]*1.12;
  lion=mix(other,furs[1]*.7,q.y);
#endif
  vec3 tiger=furs[2];
  vec3 c=mix(lion,tiger,beast);
  c=mix(c,furs[4],mix(.85*q.x,max(q.x,-q.z),beast));
  c=mix(c,furs[1]*.35,smoothstep(.55,.95,q.y)*.8);
  return mix(c,furs[3],max(0.,q.z)*beast);
}
`;
export const skinVertex = /* glsl */ `
${posed}
attribute vec4 joint,paint;
void main(){
  vec3 p=position,n=normal;
  float m=floor(paint.w+.5);
  if(m>3.5&&m<4.5){
    // A whisker, or the thread of a lily with its anther.
    float u=paint.x,b=kindly.x;
    p+=n*(-.0065*u+b*(.004+.034*smoothstep(.86,.91,u)*smoothstep(1.,.965,u)));
    vec3 root=vec3(.3*sign(p.x),-.38,.94);
    p=mix(root,p,mien.w);
    p.y+=u*u*(.05*sin(2.3*swift+1.7*joint.w)+.12*mien.y-.1*mien.x);
    p.z+=.3*u*mien.x*.4;
  }
  if(m>5.5&&m<6.5){p.z+=.17*paint.x*smoothstep(.3,1.,mien.x);p.y-=.05*paint.x*paint.x*mien.x;}
  if(m>6.5)p=mix(vec3(position.x,joint.x<.5?-.48:-.53,.8),p,smoothstep(.1,.35,mien.x));
  pose(joint,p,n);
  tint=paint;spot=joint;inner=position;
  stay(p,n);
}
`;
export const skinFragment = /* glsl */ `
${lightGLSL}
${headGLSL}
#ifdef HERD
flat varying vec4 mood;
#endif
${furGLSL}
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float m=floor(tint.w+.5),seam=0.;
  // Where fur meets the inside of the mouth the number runs through all the others.
  if(abs(tint.w-m)>.01||m==5.){seam=smoothstep(1.5,3.5,tint.w);m=seam<1.?0.:5.;}
  vec3 c;
  if(m<.5){
#ifdef HERD
    c=lit(n,v,coatOf(tint.xyz)*(.72+.5*hairAt(inner))*mix(1.,.62,smoothstep(.4,.0,inner.z)),.25,1.);
#else
    c=lit(n,v,coatOf(tint.xyz)*.62,0.,.8);
#endif
    c=mix(c,vec3(.05,.008,.008),seam);
  }
  else if(m<1.5)c=lit(n,v,mix(vec3(.34,.13,.08),furs[0],.3),.6,mix(.35,.9,smoothstep(.1,.8,tint.x)));
  else if(m<2.5){
    vec3 b=mix(vec3(.17,.055,.05),vec3(.72,.22,.2),beast*.8);
    float hole=smoothstep(.034,.018,length((vec2(abs(tint.x),tint.y)-vec2(.125,-.14))*vec2(.75,1.15)));
    b*=1.-.9*hole;
    b*=1.-.45*smoothstep(.007,.0,abs(tint.x))*smoothstep(-.12,-.17,tint.y);
    b*=.9+.2*noise(tint.xy*170.);
    c=lit(n,v,b,.25,1.);
    vec3 h=normalize(v+key);
    c+=vec3(1.,.95,.9)*(.55*pow(sat(dot(n,h)),42.)+.1*pow(sat(dot(n,h)),7.))*(1.-hole);
  }else if(m<3.5){
    vec3 e=normalize(tint.xyz);
    float s=sign(spot.w),open=spot.w>0.?lids.y:lids.x;
    vec3 eye=${vec(eyeAt)};eye.x*=s;
#ifdef HERD
    open=spot.w>0.?mood.y:mood.x;
#endif
    vec3 g=look-eye;
    g=normalize(vec3(clamp(g.xy/max(g.z,.05),vec2(-.34,-.34),vec2(.34,.42)),1.));
    vec3 a=normalize(cross(vec3(0.,1.,0.),g)),b=cross(g,a);
    vec2 q=vec2(dot(e,a),dot(e,b));
    float r=dot(e,g)>0.?length(q):1.;
    float t=atan(q.y,q.x);
    float ray=.5+.5*sin(41.*t+3.*sin(7.*t))*sin(17.*t+5.*r);
    vec3 iris=mix(furs[5]*1.25,furs[5]*vec3(.55,.3,.16),smoothstep(.36,.76,r))*(.7+.5*ray);
    iris+=furs[5]*vec3(.9,.8,.4)*.7*bell((r-.42)*9.);
    // Lit from below, like a glass of tea.
    iris*=.62+.75*smoothstep(.35,-.6,q.y);
    float px=fwidth(r);
    float pupil=lids.w;
    c=mix(vec3(.006,.004,.006),iris,smoothstep(pupil-px,pupil+.05+px,r));
    c=mix(c,vec3(.03,.012,.006),smoothstep(.68,.76,r));
    c=mix(c,vec3(.42,.3,.2),smoothstep(.84,.92,r)*.7);
    // Lids, drawn on the ball, so that they always fit.
    vec2 w=vec2(e.x*s,e.y);
    w.y-=.26*w.x;
    float top=mix(-.34,.56,open)-.5*sq(w.x-.05),low=mix(-.37,-.72,min(open,1.))+.38*sq(w.x)+.2*lids.z*(1.-.4*w.x);
    float gap=min(top-w.y,w.y-low);
    c*=.35+.65*smoothstep(0.,.3,top-w.y);
    vec3 h=normalize(v+normalize(vec3(-.42,.62,.75)));
    vec3 l=normalize(vec3(-.3,.42,.85));
    c+=vec3(1.5,1.45,1.4)*smoothstep(.115,.085,length(e.xy-l.xy-.18*g.xy));
    c+=airs[0]*.5*smoothstep(.2,.02,length((e.xy-vec2(.26,-.3)-.18*g.xy)*vec2(1.,1.5)));
    vec3 skin_=lit(n,v,mix(coatOf(vec3(.12,.12,-.4)),furs[4],smoothstep(.0,-.5,w.y)*.3),0.,.8);
    float crease=smoothstep(.0,.1,-gap);
    skin_*=.85+.4*crease;
    vec3 rim=vec3(.018,.009,.008);
    float d=fwidth(gap)+.004;
    c=mix(rim,c,smoothstep(.0,d+.02,gap));
    c=mix(c,skin_,smoothstep(.085,.085+.05,-gap));
  }else if(m<4.5){
    float an=smoothstep(.86,.89,tint.x)*beast;
    vec3 b=mix(mix(vec3(.9,.86,.8),vec3(.95,.5,.16),beast),vec3(.3,.07,.02),an);
    c=lit(n,v,b,.8,1.);
  }else if(m<5.5)c=lit(n,v,vec3(.24,.03,.035),.1,.22+.25*smoothstep(.45,.75,inner.z));
  else if(m<6.5){
    c=lit(n,v,vec3(.75,.2,.19),.3,mix(.35,1.,tint.x)*(1.-.35*bell(tint.y*7.)));
    c+=.25*pow(sat(dot(n,normalize(v+key))),24.);
  }else c=lit(n,v,vec3(.9,.86,.74),.2,mix(.5,1.,tint.x));
#ifdef HERD
  c=haze(c,at);
#endif
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
export const coatVertex = /* glsl */ `
${posed}
${pieceGLSL}
varying float leaf;
void main(){
  vec3 d=way.xyz,n=normalize(face.xyz-d*dot(face.xyz,d));
  vec4 A=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
  float lift=.09*A.x+hinge.z*sin(1.4*swift+9.*hinge.y)+.25*mien.y*smoothstep(.2,.7,foot.y);
  vec3 e=d;d=e*cos(lift)+n*sin(lift);n=n*cos(lift)-e*sin(lift);
  vec3 p,N;
  piece(d,n,p,N);
#ifdef HERD
  // Fewer hairs than the first one has, and broader.
  p+=cross(n,d)*position.x*way.w*1.1*sin(pi*position.y);
#endif
  vec4 joint=vec4(hinge.x,0.,0.,foot.x);
  pose(joint,p,N);
  tint=vec4(coat.y,hinge.w,coat.z,coat.x);spot=joint;inner=p;
  leaf=position.y;
  stay(p,N);
}
`;
export const coatFragment = /* glsl */ `
${lightGLSL}
${headGLSL}
#ifdef HERD
flat varying vec4 mood;
#endif
${furGLSL}
varying float leaf;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  vec3 base=coatOf(tint.xyz)*(.78+.4*tint.w)*mix(.62,1.18,leaf);
  vec3 c=lit(n,v,base,.3*leaf,mix(.72,1.,leaf));
#ifdef HERD
  c=haze(c,at);
#endif
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;

// The flower: rays that stand on its disc, and move to the rim when the head comes out.
// The last few are the green leaves behind.
export const rayVertex = /* glsl */ `
${lightGLSL}
#ifdef HERD
attribute vec4 stand,habit;
uniform vec4 wake;
flat varying float tone_;
${herdGLSL}
#else
uniform mat4 bed;
uniform vec4 life;     // open, head out, rays there, stir
#endif
varying vec3 at,vN;
varying vec2 leaf;
varying vec4 tint;
void main(){
#ifdef HERD
  int per=${rough};
  int i=gl_InstanceID%per;
  float n=float(per),out_=smoothstep(0.,1.,wake.x*1.9-.9*habit.w)*(1.-habit.z),there=1.-habit.z,open=openOf(),stir=roarOf();
  bool green=false;
#else
  int i=gl_InstanceID;
  float n=${florets}.,out_=life.y,there=life.z,open=life.x,stir=life.w;
  bool green=i>=${florets};
  if(green){i-=${florets};n=${bracts}.;}
#endif
  float k=(float(i)+.5)/n,a=float(i)*2.399963;
  vec4 A=texelFetch(neuralA,fieldCell(field1,(gl_InstanceID*7)&2047),0),B=texelFetch(neuralB,fieldCell(field2,gl_InstanceID&1023),0);
  float h=fract(float(i)*.754877),g=fract(float(i)*.569840);
  a+=.09*A.x;
  vec2 way=vec2(cos(a),sin(a));
  float s=position.x,u=position.y;
  // On the disc.
  #ifdef HERD
  float r=.8*sqrt(k);
#else
  float r=.92*sqrt(k);
#endif
  vec3 foot=vec3(way*r,.42-.5*r*r);
  float rise=mix(1.42,.02,pow(k,.75))+.16*(h-.5),curl=mix(.7,-.45,smoothstep(.1,.7,k)),tall=mix(.34,1.28,pow(k,.62));
  // Round the head. The inner ones go first.
  float q=smoothstep(0.,1.,out_*1.7-.7*k);
  float low=.5-.5*way.y;
  // The rays part at the ears and close up under the chin.
  float gap=q*bell((abs(way.x)-.6)*4.5)*step(0.,way.y);
  // The first of them are rooted on the cheeks and the brow, all the way round to the back.
  float on=mix(mix(.98,1.34,sq(low)),2.1,pow(k,.8));
  vec3 rim=vec3(way*sin(min(on,1.5708))*vec2(.8,.86-.04*low),.74*cos(on)-.1-.35*gap*(1.-k))*mix(.8,1.2,out_)+vec3(0.,0.,mix(-1.25,0.,out_));
  foot=mix(foot,rim,q);
  rise=mix(rise,mix(-.18,-.36,k)-.5*gap*(1.-k)+.22*(h-.5),q);
  curl=mix(curl,mix(.1,-.2,k)+.6*(g-.5),q);
  tall=mix(tall,mix(.42,1.5,pow(k,.62))*(.82+.36*g)*(1.+.26*low),q);
  // Shut: a bud, all upright, the tips together.
  float shut=1.-smoothstep(0.,1.,open*1.5-.5*(1.-k));
  foot.xy*=1.-.45*shut;
  rise=mix(rise,mix(1.5,1.3,k),shut);
  curl=mix(curl,.52,shut);
  tall=mix(tall,mix(.7,1.75,k),shut);
  // The chords run outward through it.
  float seat=a/tau;
  vec3 note=chordAt(.15+.8*k,seat);
  rise+=(.2*A.y*.35+.3*note.x+.24*stir*sin(2.*a+17.*k)+.05*sin(1.7*swift+7.*h))*(1.-shut);
  float side=.12*A.z+.07*sin(1.3*swift+3.*a)+.18*stir*sin(31.*h);
  float wide=mix(.044,.075,k)*mix(1.,1.2,q);
#ifdef HERD
  wide=.085+.03*k;
  if(i<8){wide=.42;tall=mix(tall,.95,q);rim=vec3(way*.12,-.12);foot=mix(foot,rim,q);rise=mix(rise,-.1,q);curl=mix(curl,-.3,q);}
#endif
  tint=vec4(k,h,q,0.);
#ifdef HERD
  tone_=fract(habit.w*4.13);
#ifdef CUB
  tone_=.9;
#endif
#endif
  if(green){
    foot=vec3(way*.42,-.72+.1*h);
    rise=mix(.75,-.9,open)+.25*(h-.5);curl=-.6;tall=.62+.3*g;wide=.085;there=1.;
    tint.w=1.;
  }
  tall*=there;wide*=min(1.,there*2.);
  vec3 e=vec3(way,0.),z=vec3(0.,0.,1.),d=e*cos(rise)+z*sin(rise),m=z*cos(rise)-e*sin(rise),b=cross(m,d);
  float w=curl*u;
  vec2 arc=abs(curl)<.02?vec2(u,0.):vec2(sin(w),1.-cos(w))/curl;
  vec3 up=m*cos(w)-d*sin(w);
  float shape=green?pow(1.-u,.7)*smoothstep(-.4,.4,u):smoothstep(-.3,.45,u)*mix(1.,.2,pow(u,2.6));
  vec3 p=foot+tall*(d*arc.x+m*arc.y+b*side*u*u)+b*s*wide*shape+up*.35*wide*s*s;
  vec3 N=normalize(up-b*.75*s);
#ifdef HERD
  vec4 place=standing();
  float ta=faceTo(out_),tb=habit.y-.3*roarOf();
  p.yz=turn(tb)*p.yz;N.yz=turn(tb)*N.yz;p.xz=turn(ta)*p.xz;N.xz=turn(ta)*N.xz;
  p=p*place.w*(1.+.35*out_)+place.xyz;
#else
  p=(bed*vec4(p,1.)).xyz;N=normalize(mat3(bed)*N);
#endif
  at=p;vN=N;leaf=vec2(s,u);
  if(tall<.004)p=vec3(0.,0.,1e4);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
// What the rays grow on. Without it one could look through the flower while they part.
export const bedVertex = /* glsl */ `
uniform mat4 bed;
uniform vec4 life;
varying vec3 at,vN;
varying vec2 leaf;
varying vec4 tint;
void main(){
  vec2 q=position.xy*.94*mix(.5,1.,life.x)*smoothstep(0.,.3,life.z);
  vec4 p=bed*vec4(q,mix(.36,-.34,life.y)-.5*dot(q,q),1.);
  at=p.xyz;vN=mat3(bed)*vec3(q,1.);leaf=vec2(.2,.16);tint=vec4(.5,.5,0.,0.);
  gl_Position=projectionMatrix*viewMatrix*p;
}
`;
export const rayFragment = /* glsl */ `
${lightGLSL}
uniform vec3 rays[3];
#ifdef HERD
flat varying float tone_;
#endif
varying vec3 at,vN;
varying vec2 leaf;
varying vec4 tint;
void main(){
  float s=leaf.x,u=leaf.y;
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float aa=sat(1.3-3.*fwidth(s));
  float rib=cos(s*15.7)*aa;
  vec3 base=mix(rays[0],rays[1],smoothstep(.0,.55,u+.25*(tint.y-.5)));
  base=mix(base,rays[2],smoothstep(.55,1.,u)*.75);
  base*=(.58+.34*tint.y)*(tint.w>.5?1.4:1.);
  // It begins as fur, and between the petals the mane is deep.
  base=mix(base,mix(rays[0],rays[1],.5)*.8,tint.z*(tint.w>.5?0.:1.)*smoothstep(.3,.02,tint.x)*(1.-u));
  base*=1.-.45*tint.z*(tint.w>.5?0.:1.)*smoothstep(.1,.4,tint.x)*smoothstep(.55,.0,u);
  
#ifndef HERD
  base=mix(base,mix(vec3(.4,.24,.1),vec3(.75,.62,.42),u),kindly.z);
#endif
  if(tint.w>.5)base=mix(vec3(.05,.13,.03),vec3(.2,.32,.08),u);
  base*=1.+.13*rib;
#ifdef HERD
  // Yellow, copper, dark red, cream.
  base*=tone_<.35?vec3(1.,.62,.34):tone_<.6?vec3(.72,.3,.2):tone_<.72?vec3(1.1,1.25,2.6):vec3(1.);
#endif
  float deep=mix(.3,1.,smoothstep(.0,mix(.6,.75,tint.z),u))*mix(.72,1.,tint.x);
  vec3 c=lit(n,v,base,1.1,deep);
  c+=base*rays[2]*.35*dot(max(chordAt(.15+.8*tint.x,atan(at.y,at.x)/tau),0.),vec3(.5))*u;
#ifdef HERD
  c=haze(c,at);
#endif
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;

// The clock: seeds on stalks, each with its parasol, that the wind takes one by one.
export const seedVertex = /* glsl */ `
${lightGLSL}
uniform mat4 bed;
uniform vec4 clock_;   // spread, there, seconds since the sneeze, height of the picture
varying vec2 leaf;
varying vec3 at;
varying vec4 tint;
void main(){
  int i=gl_InstanceID;
  float id=float(i),h=fract(id*.754877+.31),g=fract(id*.569840+.17),e=fract(id*.381966+.05);
  // Everywhere but in front, where the face is. One stands on the crown.
  float z=mix(.42,-1.,(id+.5)/${seeds}.),a=id*2.399963;
  vec3 d=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);
  if(i==0)d=normalize(vec3(.12,1.,.16));
  float spread=smoothstep(0.,1.,clock_.x*1.4-.4*h);
  vec3 bud=normalize(vec3(d.xy*.12,1.));
  d=normalize(mix(bud,d,spread));
  vec3 root=mix(vec3(d.xy*.3,.2),d*vec3(.74,.78,.66),spread);
  if(i==0)root=vec3(.02,.86,-.02);
  float tall=mix(.8,(i==0?.5:.98+.24*g),spread)*clock_.y;
  tall*=1.+.12*chordAt(.4,a/tau).x;
  vec3 wd=normalize(mat3(bed)*d);
  vec3 p0=(bed*vec4(root,1.)).xyz;
  float t=max(0.,clock_.z-.12-.55*h*(i==0?90.:1.)-.5*sat(.5-.5*d.x));
  float go=t*t/(t+.9);
  p0+=wd*1.1*(1.-exp(-3.*t));
  p0+=vec3(.75+1.15*g,.42+.62*e,.15+1.15*(fract(h*7.3)-.25))*go*kindly.w;
  p0+=.3*vec3(sin(1.3*t+6.*h),sin(1.7*t+9.*g),cos(1.1*t+7.*e))*sat(t);
  vec3 fly=normalize(vec3(.35+.4*sin(1.1*t+6.*g),1.,.3*sin(.9*t+5.*h)));
  wd=normalize(mix(wd,fly,smoothstep(.1,1.4,t)));
  float swayed=.06*sin(1.9*swift+6.*h);
  vec3 x=normalize(cross(wd,vec3(.13,.21,.97))),y=cross(wd,x);
  wd=normalize(wd+x*swayed);
  float kind=position.z,s=position.x,u=position.y;
  vec3 tip=p0+wd*tall,p,q;
  float wide=.007;
  if(kind<-.5){p=mix(p0-wd*.13,p0+wd*.02,u);q=wd;wide=.021*sqrt(max(0.,sin(3.0*u+.1)));}
  else if(kind<.5){p=mix(p0,tip,u);q=wd;}
  else{
    float b=tau*(kind-1.+.5*h)/${hairs}.+.2*sin(kind*5.);
    vec3 o=x*cos(b)+y*sin(b);
    float len=(.3+.05*sin(kind*9.+id))*smoothstep(.0,.7,spread);
    float lift=mix(1.2,.42,spread)+.25*sin(kind*7.);
    p=tip+len*(o*u*cos(lift*(1.-.35*u))+wd*u*sin(lift*(1.-.35*u)));
    q=normalize(o*cos(lift)+wd*sin(lift));
    wide=.0048*(1.-.5*u);
  }
  float px=2.*length(cameraPosition-p)/(projectionMatrix[1][1]*clock_.w);
  float real=wide;
  wide=max(wide,.62*px);
  vec3 across=normalize(cross(q,cameraPosition-p));
  p+=across*s*wide;
  leaf=vec2(s,u);at=p;
  tint=vec4(kind,min(1.,.32+.68*real/wide),h,smoothstep(17.,12.,t));
  if(clock_.y<.01||tint.w<=0.)p=vec3(0.,0.,1e4);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const seedFragment = /* glsl */ `
${lightGLSL}
varying vec2 leaf;
varying vec3 at;
varying vec4 tint;
void main(){
  vec3 v=normalize(cameraPosition-at),s=normalize(sunAt.xyz);
  float through=.5+.9*pow(sat(-dot(v,s)),3.);
  vec3 c=mix(vec3(.86,.88,.93)*(.55+.35*airs[1]/max(.2,max(airs[1].r,max(airs[1].g,airs[1].b)))),airs[2]*1.25,.42)*through*1.15;
  float a=tint.y*tint.w;
  if(tint.x<-.5){c=vec3(.2,.11,.05)*(.7+.6*leaf.y);a=tint.w;}
  else if(tint.x<.5)c*=.62;
  else a*=mix(1.,.55,leaf.y);
  gl_FragColor=vec4(c,a);
}
`;
// Parasols far away: small pictures of the same thing.
export const puffBody = /* glsl */ `
  float k=fract(id*.61803),h=fract(id*.754877),g=fract(id*.569840);
  if(idx<${herd * 64}){
    int f=idx%${herd};
    vec4 st_=herds[2*f],hb=herds[2*f+1];
    st_.y-=5.*room*smoothstep(-5.,-4.,st_.z);
    float z=mix(.95,-1.,floor(id/${herd}.)/64.),a=floor(id/${herd}.)*2.399963;
    float ahead=0.;
    z=mix(z,z*.72-.28,ahead);
    vec3 d=vec3(sqrt(max(0.,1.-z*z))*vec2(cos(a),sin(a)),z);
    d.xz=turn(mix(hb.x,atan(st_.x,15.5-st_.z)+.25*hb.x,ahead))*d.xz;
    p=st_.xyz+d*1.75*st_.w*(1.+.35*ahead);
    float t=max(0.,wake.y-.055*length(st_.xz)-.7*k),go=t*t/(t+1.);
    p+=d*1.2*(1.-exp(-2.*t))+vec3(.6+1.2*g,.75+.9*h,.5*(k-.3))*go+.4*vec3(sin(t+6.*h),sin(1.4*t+6.*g),0.)*sat(t);
    size=.46*st_.w*(1.+.35*min(1.,t))*step(.5,hb.z)*min(1.,again);
    angle=atan(d.x,d.y)*-1.+t*.3*(k-.5);
    alpha=smoothstep(13.,8.,t);
    if(wake.y>.01&&wake.y>13.)alpha=0.;
  }else{
    // Some are always in the air.
    float t=fract(swift*(.012+.014*g)+h);
    p=vec3(mix(-26.,26.,t)+3.*sin(id),mix(-4.,13.,g)+1.2*sin(tau*t*2.+id)+t*4.,-3.-22.*k*k);
    size=.24;
    angle=.5*sin(swift*.7+id);
    alpha=.8*sin(pi*t);
  }
`;
export const puffFragment = /* glsl */ `
  float r=length(st),a=atan(st.x,st.y);
  // A tuft of hairs seen a little from below, and its stalk.
  vec2 q=st-vec2(0.,-.1);
  float l=length(q),b=atan(q.x,q.y),fan=abs(fract(b*3.5014+.5)-.5)*2.;
  float hair=smoothstep(.55,.0,fan)*smoothstep(.95,.35,l)*smoothstep(2.1,1.5,abs(b));
  float stalk=smoothstep(.05,.0,abs(st.x))*step(st.y,-.1)*smoothstep(-1.,-.8,st.y)*.8;
  float m=max(max(hair*.75,.5*exp(-9.*l*l)),stalk);
  if(m<.01)discard;
  gl_FragColor=vec4(paint,m*alpha);
`;

export const stemVertex = /* glsl */ `
${lightGLSL}
uniform vec4 stems[4]; // foot, knee, neck, top
varying vec3 at,vN;
varying vec2 leaf;
void main(){
  float u=uv.y,a=uv.x*tau,g=1.-u;
  vec3 A=stems[0].xyz,B=stems[1].xyz,C=stems[2].xyz,D=stems[3].xyz;
  vec3 p=A*g*g*g+3.*B*u*g*g+3.*C*u*u*g+D*u*u*u;
  vec3 d=normalize((B-A)*g*g+2.*(C-B)*u*g+(D-C)*u*u);
  vec3 x=normalize(cross(d,vec3(0.,0.,1.))),y=cross(d,x);
  vec3 n=x*cos(a)+y*sin(a);
  float r=mix(.2,.15,u)*(1.+.9*smoothstep(.95,1.,u))*stems[3].w;
  p+=n*r;at=p;vN=n;leaf=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const stemFragment = /* glsl */ `
${lightGLSL}
varying vec3 at,vN;
varying vec2 leaf;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  vec3 base=mix(vec3(.3,.13,.07),vec3(.2,.32,.07),smoothstep(.1,.8,leaf.y+.1*noise(at.xy*vec2(9.,2.))));
  base*=.88+.2*cos(leaf.x*tau*9.);
  vec3 c=lit(n,v,base,.8,smoothstep(-.1,.35,leaf.y)*mix(1.,.5,smoothstep(.93,1.,leaf.y)));
  gl_FragColor=vec4(c,1.);
}
`;

// A tiger lily: six petals that roll back, with ruffled rims and dark freckles.
export const lilyVertex = /* glsl */ `
${lightGLSL}
uniform mat4 bed;
uniform vec4 life;
uniform float lily;    // how much of it is there
varying vec3 at,vN;
varying vec2 leaf;
varying vec4 tint;
void main(){
  float i=float(gl_InstanceID),outer=floor(i/3.+.01),a=tau*((i-3.*outer)/3.+outer/6.+.25);
  float s=position.x,u=position.y;
  vec4 A=texelFetch(neuralA,fieldCell(field1,int(i)*31+5),0);
  vec2 way=vec2(cos(a),sin(a));
  float open=smoothstep(0.,1.,life.x*1.25-.25*(1.-outer)),out_=life.y;
  float bristle=chordAt(.5,a/tau).x;
  float rise=mix(1.25,mix(.62,.4,out_),open)+.05*sin(1.1*swift+2.*i)+.16*bristle-.18*life.w;
  float curl=mix(1.05,-2.05-.35*A.y,open);
  float tall=mix(2.9,2.95,open),wide=mix(.5,mix(.98,.8,outer),open);
  vec3 e=vec3(way,0.),z=vec3(0.,0.,1.);
  vec3 foot=e*mix(.22,mix(.03,.4,out_),open)-z*(.75+.04*outer);
  vec3 d=e*cos(rise)+z*sin(rise),m=z*cos(rise)-e*sin(rise),b=cross(m,d);
  float w=curl*u*u*.5+curl*.35*u;
  // Follow the bend in short steps, since it tightens toward the tip.
  vec2 arc=vec2(0.);
  for(int k=0;k<10;k++){float x=(float(k)+.5)/10.*u;float y=curl*(x*x*.62+.38*x);arc+=vec2(cos(y),sin(y))*u/10.;}
  w=curl*(u*u*.62+.38*u);
  vec3 on=d*cos(w)+m*sin(w),up=m*cos(w)-d*sin(w);
  float shape=pow(sin(pi*pow(u,.72)),.75)*mix(1.,.9,u);
  shape=max(shape,.24*(1.-u));
  float ruffle=.11*sin(15.*u+3.*A.x+s*1.5+.8*swift*.6)*abs(s)*s*s*smoothstep(.1,.4,u)*open;
  float cup=mix(1.15,.34,open);
  vec3 p=foot+tall*(d*arc.x+m*arc.y)+b*s*wide*shape*mix(1.,cos(cup*s*.6),.8)+up*(cup*.5*wide*shape*s*s+ruffle);
  vec3 N=normalize(up-b*cup*1.1*s-on*ruffle*2.);
  p*=lily;
  p=(bed*vec4(p,1.)).xyz;
  at=p;vN=normalize(mat3(bed)*N);leaf=vec2(s,u);tint=vec4(i,outer,A.xy);
  if(lily<.01)p=vec3(0.,0.,1e4);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const lilyFragment = /* glsl */ `
${lightGLSL}
uniform vec3 tepals[3];
uniform float throat;
varying vec3 at,vN;
varying vec2 leaf;
varying vec4 tint;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  bool back=dot(n,v)<0.;
  if(back)n=-n;
  float s=leaf.x,u=leaf.y;
  vec3 base=mix(tepals[0],tepals[1],smoothstep(.05,.75,u+.2*abs(s)));
  base=mix(base,tepals[2],.55*smoothstep(.12,.0,abs(s))*smoothstep(1.,.3,u));
  // A dark throat, so that the face before it stands out.
  base=mix(base,vec3(.16,.012,.03),throat*smoothstep(.56,.3,u+.1*abs(s)));
  float fan=s*(9.+3.*u),aa=sat(1.2-1.5*fwidth(fan));
  base*=1.-.12*aa*pow(abs(cos(pi*fan)),6.);
  // Freckles, raised, each with a small shadow; none at the rim or the tip.
  vec2 q=vec2(s*3.4,u*12.);
  vec2 cell=floor(q);
  float dot_=0.;
  for(int j=0;j<2;j++){
    vec2 o=cell+vec2(0.,float(j)*sign(fract(q.y)-.5)),w=o+.5+.34*vec2(sin(17.*o.x+9.*o.y+tint.x),cos(13.*o.x+23.*o.y+tint.x*3.));
    float size=.27*(.6+.7*hash21(o+tint.x));
    dot_=max(dot_,smoothstep(size,size-.12,length((q-w)*vec2(1.,.8))));
  }
  dot_*=smoothstep(.86,.62,abs(s))*smoothstep(.72,.5,u)*smoothstep(.02,.12,u);
  base=mix(base,vec3(.11,.018,.02),.9*dot_*(back?.25:1.));
  if(back)base=mix(base,tepals[2],.3);
  float deep=mix(.35,1.,smoothstep(.0,.42,u));
  vec3 c=lit(n,v,base*.8,.8,deep);
  vec3 h=normalize(v+key);
  c+=vec3(.9,.85,.8)*.16*pow(sat(dot(n,h)),18.)*deep;
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;

// The meadow.
export const landVertex = /* glsl */ `
${lightGLSL}
varying vec3 at;
void main(){
  vec3 p=vec3(uv.x-.5,0.,0.);
  float far=pow(uv.y,2.2);
  p.z=mix(15.,-75.,far);
  p.x*=mix(40.,190.,far);
  p.y=landAt(p.xz);
  at=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const landFragment = /* glsl */ `
${lightGLSL}
varying vec3 at;
void main(){
  float n=noise(at.xz*vec2(.5,.35))*.6+.4*noise(at.xz*vec2(2.3,1.1));
  vec3 c=mix(vec3(.012,.035,.012),vec3(.09,.15,.03),n*smoothstep(0.,-30.,at.z)+.1);
  c+=airs[2]*.05*n;
  // Far off, whole fields of them.
  float bloom_=smoothstep(.72,.9,noise(at.xz*vec2(1.9,.9)+7.))*smoothstep(-22.,-34.,at.z);
  c=mix(c,vec3(.9,.5,.04),.5*bloom_);
  gl_FragColor=vec4(haze(c,at),1.);
}
`;
export const grassVertex = /* glsl */ `
${lightGLSL}
uniform vec4 wake;
uniform float howl;
varying vec3 at,vN;
varying vec2 leaf;
varying float own;
void main(){
  float id=float(gl_InstanceID),h=fract(id*.754877),g=fract(id*.569840),e=fract(id*.61803);
  float far=pow(h,1.7);
  // An upright screen looks down to the ground nearer to us.
  float upright=smoothstep(1.,.6,projectionMatrix[1][1]/projectionMatrix[0][0]);
  float z=mix(mix(7.5,12.,upright),-38.,far);
  float x=(g-.5)*mix(20.,92.,far);
  vec2 q=vec2(x,z);
  float tall=mix(2.1,3.4,e*e)*mix(1.,1.15,far)*(.75+.5*noise(q*.4));
  // Leave the view of the flower free.
  tall*=mix(1.,.62,smoothstep(4.6,1.5,abs(x))*smoothstep(-2.,1.,z));
  float u=position.y,s=position.x,a=6.3*fract(id*.381966);
  float gust=sin(.5*x-.35*z-1.7*swift)*.5+.5*sin(1.1*x+.6*z-2.6*swift);
  float bend=.35+.3*sin(a*3.)+.22*gust+.3*mass.x*sin(a*7.);
  vec3 d=vec3(cos(a),0.,sin(a)),b=vec3(-sin(a),0.,cos(a));
  vec3 p=vec3(x,landAt(q),z);
  p+=vec3(0.,1.,0.)*tall*u*(1.-.22*bend*bend*u)+(d*bend+vec3(.25*gust,0.,0.))*tall*u*u*.7;
  // A roar goes over it.
  float blast=max(wake.z,howl)*(.62+.38*sin(1.1*z+.3*x-11.*swift));
  p+=vec3(.12*sign(x),-.3,.8)*blast*tall*u*u;
  float wide=mix(.05,.085,e)*mix(1.,2.1,far);
  p+=b*s*wide*(1.-u*u);
  at=p;vN=normalize(vec3(d.x*-.5+b.x*.5*s,.5,abs(d.z)+.2));leaf=vec2(s,u);own=e;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const grassFragment = /* glsl */ `
${lightGLSL}
varying vec3 at,vN;
varying vec2 leaf;
varying float own;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  float u=leaf.y;
  vec3 base=mix(vec3(.045,.12,.03),vec3(.2,.34,.06),u*(.5+.7*own))*(1.-.2*smoothstep(.2,.0,abs(leaf.x)));
  base=mix(base,dot(base,vec3(.3,.55,.15))*vec3(1.25,1.,.42),.42);
  vec3 c=lit(n,v,base*.8,1.7*u,smoothstep(-.05,.95,u));
  // The low sun catches the tips.
  c+=airs[2]*airs[2]*vec3(.5,.42,.2)*pow(u,5.)*(.3+own)*sat(.4-dot(v,normalize(sunAt.xyz))*.8);
  gl_FragColor=vec4(haze(c,at),1.);
}
`;

export const skyGLSL = /* glsl */ `
${lightGLSL.replace(stageGLSL, '')}
vec3 sky(vec3 ray,vec2 xy){
  vec3 s=normalize(sunAt.xyz);
  float up=max(0.,ray.y),t=1.-exp(-4.6*up);
  vec3 c=mix(airs[0]*.52,airs[1]*.6,t);
  float d=dot(ray,s),ang=acos(clamp(d,-1.,1.));
  c+=airs[2]*(.62*exp(-2.9*ang)+.7*exp(-10.*ang));
  c+=airs[2]*vec3(4.5,5.,6.)*smoothstep(sunAt.w*1.08,sunAt.w*.8,ang);
  // Long soft clouds in the light.
  vec2 q=vec2(ray.x/(up+.22),1./(up+.16));
  vec4 slow=fieldAt(neuralA,field3,8,q*vec2(.55,.35)+vec2(.012*swift,0.));
  float cloud=fbm(q*vec2(1.1,1.5)+.35*slow.xy+vec2(.012*swift,3.));
  cloud=smoothstep(.47,.8,cloud+.06*slow.z)*smoothstep(.0,.16,up);
  c=mix(c,mix(airs[2]*.95,airs[3]*.75+airs[2]*.12,.2+.6*sat(ang*.9)),cloud*.62);
  // Stars, where the sky is dark.
  float dark=smoothstep(.12,.03,dot(airs[1],vec3(.3,.5,.2)));
  if(dark>0.){
    vec2 g=vec2(atan(ray.x,-ray.z),ray.y)*46.,o=floor(g);
    float h=hash21(o);
    vec2 w=fract(g)-.5-.3*vec2(sin(h*40.),cos(h*71.));
    c+=vec3(.8,.87,1.)*dark*step(.8,h)*exp(-dot(w,w)*(90.+240.*fract(h*9.)))*(1.-cloud)*(.5+fract(h*31.))*smoothstep(0.,.3,up);
  }
  // Two ranges of hills in the haze.
  float x=atan(ray.x,-ray.z);
  float h1=.062+.03*sin(3.1*x+1.)+.014*sin(8.*x)+.003*noise(vec2(x*160.,1.)),h2=.028+.02*sin(4.3*x+3.)+.012*sin(11.*x+1.)+.004*noise(vec2(x*230.,4.));
  float px=fwidth(ray.y)+.0015;
  // Woods and fields on them, and mist at their feet.
  float wood=noise(vec2(x*38.,ray.y*210.))*.6+.4*noise(vec2(x*90.,ray.y*420.));
  vec3 mist=mix(airs[0],airs[1],.12)*.55;
  c=mix(c,mix(mix(airs[0],airs[1],.45)*.36,mist,.55*smoothstep(h1,.02,ray.y))*(.9+.2*wood),smoothstep(px,-px,ray.y-h1));
  c=mix(c,mix(mix(airs[3],mix(airs[0],airs[1],.5),.4)*.34,mist*.85,.75*smoothstep(h2,-.02,ray.y))*(.78+.4*wood),smoothstep(px,-px,ray.y-h2));
  return c;
}
`;

export const herdStemVertex = /* glsl */ `
${lightGLSL}
attribute vec4 stand,habit;
uniform vec4 wake;
varying vec3 at;
${herdGLSL}
void main(){
  float u=position.y;
  vec4 place=standing();
  vec3 top=place.xyz-vec3(0.,.1,.5)*place.w,foot=vec3(stand.x+1.2*(habit.w-.5),landAt(stand.xz),stand.z-.6);
  vec3 p=mix(foot,top,u);
  p.x+=.5*(habit.w-.5)*sin(pi*u);
  p.x+=position.x*mix(.13,.05,u)*place.w;
  at=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const herdStemFragment = /* glsl */ `
${lightGLSL}
varying vec3 at;
void main(){gl_FragColor=vec4(haze(vec3(.11,.17,.05)*(.4+airs[2]*.6),at),1.);}
`;
// A bee, large enough to be a person.
export const beeVertex = /* glsl */ `
${lightGLSL}
uniform mat4 bee;
uniform float hum;
attribute vec4 joint;
varying vec3 at,vN,inner;
varying float part;
void main(){
  vec3 p=position,n=normal;
  if(joint.x>.5){
    // Wings beat too fast to see, so they are drawn as the fan they sweep.
    float a=joint.y*(.35+.55*sin(hum*47.+joint.z));
    p.xy-=vec2(.05*joint.y,.12);p.xy=turn(a)*p.xy;p.xy+=vec2(.05*joint.y,.12);
  }
  inner=position;part=joint.w;
  at=(bee*vec4(p,1.)).xyz;vN=normalize(mat3(bee)*n);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const beeFragment = /* glsl */ `
${lightGLSL}
varying vec3 at,vN,inner;
varying float part;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float m=floor(part+.5);
  if(m>2.5){
    float vein=smoothstep(.75,1.,abs(sin(inner.x*30.+8.*inner.z)));
    vec3 c=mix(vec3(.8,.88,.95),airs[2],.4)*(.7+1.3*pow(1.-abs(dot(n,v)),2.));
    gl_FragColor=vec4(c,.3+.25*vein);return;
  }
  float band=smoothstep(-.25,.25,sin(inner.z*24.+.6));
  vec3 black=vec3(.02,.012,.01),gold=vec3(.95,.48,.03);
  vec3 b=m<.5?mix(black,gold,band):m<1.5?gold*.9:black;
  float fuzz=m<1.5?.75+.5*noise(inner.xy*60.+inner.z*40.):1.;
  vec3 c=lit(n,v,b*fuzz,m<1.5?.5:.1,1.);
  if(m>1.5)c+=1.2*pow(sat(dot(n,normalize(v+key))),40.);
  gl_FragColor=vec4(c,1.);
}
`;
