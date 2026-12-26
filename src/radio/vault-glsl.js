import { stageGLSL } from './stage.js';
export const florets = 560,
  bracts = 30,
  seeds = 250,
  hairs = 22,
  herd = 60,
  rough = 120;
export const ground = -6;
// Light of the evening: a low sun behind the flowers, so that all thin things glow, and a
// broad soft sky from the front left.
export const lightGLSL = /* glsl */ `
${stageGLSL}
uniform vec3 airs[4];  // horizon, height, sunlight, shade
uniform vec4 sunAt;    // where the sun stands, and how large it is
uniform float wither;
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

// One gust travels across the whole meadow.
const herdGLSL = /* glsl */ `
uniform float wave;
vec4 standing(){return stand;}
float gustAtStem(){float t=wave-.055*length(stand.xz);return smoothstep(0.,.35,t)*(1.-smoothstep(2.3,3.1,t));}
float openOf(){return .75+.25*fract(7.*habit.w);}
float faceTo(){return habit.x+.05*sin(1.3*wake.w+20.*habit.w);}
`;
export const rayVertex = /* glsl */ `
${lightGLSL}
#ifdef HERD
attribute vec4 stand,habit;
uniform vec4 wake;
flat varying float tone_;
${herdGLSL}
#else
uniform mat4 bed;
uniform vec4 life;     // open, reserved, petals, stir
#endif
varying vec3 at,vN;
varying vec2 leaf;
varying vec4 tint;
void main(){
#ifdef HERD
  int per=${rough};
  int i=gl_InstanceID%per;
  float n=float(per),there=1.-habit.z,open=openOf(),stir=gustAtStem();
  bool green=false;
#else
  int i=gl_InstanceID;
  float n=${florets}.,there=life.z,open=life.x,stir=life.w;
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
  float wide=mix(.044,.075,k);
#ifdef HERD
  wide=i<8?.42:.085+.03*k;
#endif
  tint=vec4(k,h,0.,0.);
#ifdef HERD
  tone_=fract(habit.w*4.13);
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
  float ta=faceTo(),tb=habit.y-.3*stir;
  p.yz=turn(tb)*p.yz;N.yz=turn(tb)*N.yz;p.xz=turn(ta)*p.xz;N.xz=turn(ta)*N.xz;
  p=p*place.w+place.xyz;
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
  float flower=smoothstep(0.,.75,life.z);
  vec3 q=position*mix(vec3(.19),vec3(.93,.93,.47),flower);
  vec4 p=bed*vec4(q,1.);
  at=p.xyz;vN=mat3(bed)*normal;leaf=vec2(.2,.16);
  tint=vec4(.5,.5,0.,1.-flower);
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
#ifndef HERD
  base=mix(base,mix(vec3(.4,.24,.1),vec3(.75,.62,.42),u),wither);
#endif
  if(tint.w>.5)base=mix(vec3(.05,.13,.03),vec3(.2,.32,.08),u);
  base*=1.+.13*rib;
#ifdef HERD
  // Yellow, copper, dark red, cream.
  base*=tone_<.35?vec3(1.,.62,.34):tone_<.6?vec3(.72,.3,.2):tone_<.72?vec3(1.1,1.25,2.6):vec3(1.);
#endif
  float deep=mix(.3,1.,smoothstep(.0,.6,u))*mix(.72,1.,tint.x);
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
uniform vec4 clock_;   // spread, there, seconds since the gust, height of the picture
varying vec2 leaf;
varying vec3 at;
varying vec4 tint;
void main(){
  int i=gl_InstanceID;
  float id=float(i),h=fract(id*.754877+.31),g=fract(id*.569840+.17),e=fract(id*.381966+.05);
  // A full Fibonacci sphere. Seeds grow from a shared receptacle.
  float z=mix(1.,-1.,(id+.5)/${seeds}.),a=id*2.399963;
  vec3 d=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);
  float spread=smoothstep(0.,1.,clock_.x*1.4-.4*h);
  float theta=acos(z)*mix(.12,1.,spread);
  d=vec3(sin(theta)*vec2(cos(a),sin(a)),cos(theta));
  vec3 root=d*.18;
  float tall=mix(.72,1.42+.22*g,spread)*smoothstep(0.,.8,clock_.x+.12);
  tall*=1.+.12*chordAt(.4,a/tau).x;
  vec3 wd=normalize(mat3(bed)*d);
  vec3 p0=(bed*vec4(root,1.)).xyz;
  float t=max(0.,clock_.z-.12-2.65*h-1.26*sat(.5+.5*d.x));
  float go=t*t/(t+.9);
  p0+=wd*.44*(1.-exp(-2.*t));
  // A brief updraft and then settling at terminal speed.
  p0+=vec3(.64+.87*g,.42+.95*e,.74*(fract(h*7.3)-.45))*go;
  p0.y-=(.98+.32*h)*max(0.,t-2.4+2.4*exp(-t/2.4));
  p0+=.44*vec3(sin(1.3*t+6.*h),sin(1.7*t+9.*g),cos(1.1*t+7.*e))*sat(t);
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
  tint=vec4(kind,min(1.,.32+.68*real/wide),h,clock_.y*(1.-smoothstep(8.,11.,t)));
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
  else {
    c+=mix(vec3(.06,.44,.85),vec3(.67,.12,.49),tint.z)*(.35+leaf.y);
    a*=mix(1.,.79,leaf.y);
  }
  gl_FragColor=vec4(c,a);
}
`;
// Parasols far away: small pictures of the same thing.
export const puffBody = /* glsl */ `
  float k=fract(id*.61803),h=fract(id*.754877),g=fract(id*.569840);
  if(idx<${herd * 64}){
    int f=idx%${herd};
    vec4 st_=herds[2*f],hb=herds[2*f+1];

    float z=mix(.95,-1.,floor(id/${herd}.)/64.),a=floor(id/${herd}.)*2.399963;
    vec3 d=vec3(sqrt(max(0.,1.-z*z))*vec2(cos(a),sin(a)),z);
    d.xz=turn(hb.x)*d.xz;
    p=st_.xyz+d*1.75*st_.w;
    float t=max(0.,wake.y-.055*length(st_.xz)-.7*k),go=t*t/(t+1.);
    p+=d*1.2*(1.-exp(-2.*t))+vec3(.6+1.2*g,.75+.9*h,.5*(k-.3))*go+.4*vec3(sin(t+6.*h),sin(1.4*t+6.*g),0.)*sat(t);
    size=.46*st_.w*(1.+.35*min(1.,t))*step(.5,hb.z)*min(1.,again);
    angle=atan(d.x,d.y)*-1.+t*.3*(k-.5);
    alpha=smoothstep(13.,8.,t);
    if(wake.y>13.)alpha=0.;
  }else{
    // Some are always in the air.
    float t=fract(wake.w*(.012+.014*g)+h);
    p=vec3(mix(-26.,26.,t)+3.*sin(id),mix(-4.,13.,g)+1.2*sin(tau*t*2.+id)+t*4.,-3.-22.*k*k);
    size=.24;
    angle=.5*sin(wake.w*.7+id);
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
uniform float wave;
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
  float gust=sin(.5*x-.35*z-1.7*wake.w)*.5+.5*sin(1.1*x+.6*z-2.6*wake.w);
  float bend=.35+.3*sin(a*3.)+.22*gust+.3*mass.x*sin(a*7.);
  vec3 d=vec3(cos(a),0.,sin(a)),b=vec3(-sin(a),0.,cos(a));
  vec3 p=vec3(x,landAt(q),z);
  p+=vec3(0.,1.,0.)*tall*u*(1.-.22*bend*bend*u)+(d*bend+vec3(.25*gust,0.,0.))*tall*u*u*.7;
  // The same wave passing through the flowers reaches the grass.
  float blast=bell(.8*(wave-.055*length(q)-1.));
  p+=vec3(.42,-.16,.1)*blast*tall*u*u;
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
