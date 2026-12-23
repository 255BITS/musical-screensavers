import { stageGLSL } from './stage.js';

const common = /* glsl */ `
${stageGLSL}
uniform int kind;
uniform mat4 place;
uniform vec4 port,eye,gust;
uniform float layer,dim,slit,fire,close;
uniform vec3 irisInk[3],sea[3],skin[2];
varying vec3 at,vN,local;
varying vec2 glass;
vec3 hue(vec3 c,float a){
  const vec3 k=vec3(.57735);
  return max(c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a)),0.);
}
// The new color of the chameleon spreads from its eye.
vec3 change(vec3 c,float reach){return hue(c,mix(gust.y,gust.z,smoothstep(.5,-.5,reach-3.6*gust.x)));}
float hole(){return length((glass-port.xy)/port.zw);}
const vec3 key=normalize(vec3(-.55,.62,.62));
vec3 lit(vec3 n,vec3 v,vec3 base,float gloss,float open){
  float kd=dot(n,key);
  vec3 c=base*(vec3(1.36,1.22,1.04)*1.5*sat(kd*.9+.1)+mix(sea[0]+.05,mix(sea[1],vec3(.5),.4),.5+.5*n.y)*.62)*mix(.2,1.,open);
  float edge=pow(1.-sat(dot(n,v)),3.);
  c+=mix(base,sea[2],.6)*edge*(.12+1.1*sat(dot(n,normalize(vec3(.85,.2,-.3)))))*open;
  vec3 h=normalize(key+v);
  float nh=sat(dot(n,h));
  c+=gloss*(vec3(1.,.96,.88)*(.5*pow(nh,70.)+.1*pow(nh,12.))+sea[2]*.06*edge)*open;
  return c;
}
`;
// Around this point an owl turns its head.
export const neck = [1.6, 0.05];
const project = /* glsl */ `
${common}
uniform float roll;
vec3 nod(vec3 p,float y,vec2 o){
  p.xy=turn(-roll*smoothstep(-2.7,-2.2,y))*(p.xy-o)+o;
  return p;
}
const vec2 neck=vec2(${neck});
// The animal in the pupil lies in front of the one that has the pupil.
vec4 project(vec3 p){
  vec4 q=projectionMatrix*viewMatrix*vec4(p,1.);
  glass=q.xy/q.w*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.);
  q.z=q.z*.5+(.5+2.*layer)*q.w;
  return q;
}
`;
export const pieceVertex = /* glsl */ `
${project}
attribute vec4 foot,way,face,form,coat;
varying vec2 leaf;
varying vec4 tint;
varying vec3 kindOf;
void main(){
  float s=position.x,k=position.y,tall=foot.w;
  vec3 d=normalize(way.xyz),n=normalize(face.xyz-d*dot(face.xyz,d)),b=cross(n,d);
  // A strong note runs through the coat like wind.
  float reach=length(foot.xy);
  vec4 A1=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
  float lifted=(kind==1?.55:.2)*bell((reach-7.5*gust.w)*.9)*exp(-.9*gust.w)+.035*A1.x*(1.+2.*lightLevel.x);
  if(coat.w>1.5)lifted=0.;
  // Seen close, a ruffled coat would make the whole picture seethe.
  lifted*=1.-.8*close;
  vec3 e=d;d=e*cos(lifted)+n*sin(lifted);n=n*cos(lifted)-e*sin(lifted);
  float a=form.x*k;
  vec2 arc=abs(form.x)<.01?vec2(k,0.):vec2(sin(a),1.-cos(a))/form.x;
  vec3 up=n*cos(a)-d*sin(a);
  float f=.5,g=mix(.42,1.,form.z),top=f/(f+g);
  float wide=pow(max(k,1e-4),f)*pow(max(1.-k,0.),g)/(pow(top,f)*pow(1.-top,g));
  if(coat.w>1.5)wide=pow(1.-k,.8)*sqrt(smoothstep(0.,.12,k));
  wide=max(wide,.01)*way.w;
  vec3 p=foot.xyz+tall*(d*arc.x+n*arc.y)+b*(s*wide+form.y*k*k)+up*face.w*s*s*wide;
  vec3 N=normalize(up-b*2.*face.w*s);
  local=foot.xyz;
  p=nod(p,foot.y,neck);
  N=nod(N,foot.y,vec2(0.));
  p=(place*vec4(p,1.)).xyz;
  vN=normalize(mat3(place)*N);
  at=p;
  leaf=vec2(s,k);
  tint=coat;
  kindOf=vec3(form.w,fract(float(gl_InstanceID)*.61803),reach);
  gl_Position=project(p);
}
`;
export const pieceFragment = /* glsl */ `
${common}
varying vec2 leaf;
varying vec4 tint;
varying vec3 kindOf;
void main(){
  if(hole()>1.)discard;
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float s=leaf.x,k=leaf.y,mark=tint.w;
  vec3 base=tint.rgb;
  vec4 mottle=fieldAt(neuralB,field2,8,vec2(2.*s+37.*kindOf.y,3.*k));
  float open=smoothstep(-.1,.55,k);
  if(kind==0&&mark<.1){
    base=change(base,kindOf.z);
    base*=1.+.9*bell((kindOf.z-3.6*gust.x)*1.3)*exp(-.4*gust.x);
  }
  if(mark<1.5){
    // Feathers have a shaft, barbs and bars; scales have a keel.
    float barbs=.5+.5*cos(70.*(k-.35*abs(s)));
    float seen=sat(1.3-fwidth(70.*k)*.5);
    float bars=smoothstep(-.2,.5,cos(17.*k+2.*s*s+6.*kindOf.y));
    base*=mix(1.,mix(.34,1.12,bars),sat(mark)*.8*smoothstep(.95,.7,k));
    base*=1.-.18*barbs*seen*sat(mark*3.);
    base=mix(base,base*.45,bell(s*13.)*sat(mark*1.5)*.7);
    base=mix(base,base*1.35+.02,smoothstep(.72,1.,k)*.5);
  }else{
    float rings=sin(46.*k+1.2*s*s+mottle.x);
    base*=(.72+.28*smoothstep(-.6,.5,rings))*mix(.4,1.15,smoothstep(0.,.8,k));
    open=1.;
  }
  base*=1.+.13*mottle.x;
  vec3 c=lit(n,v,base,kindOf.x,open);
  float seat=atan(local.y,local.x)/tau;
  vec3 note=max(chordAt(min(1.,.13*kindOf.z),seat),0.);
  c+=base*sat(dot(note,vec3(.5)))*.9*open;
  if(kind==2&&mark<1.5){
    // Fire climbs the throat and shines out between the scales.
    float run=fract(.11*local.x-.55*fire+.03*local.y);
    float hot=pow(run,5.)*smoothstep(.4,-3.2,local.y+.25*min(0.,local.x))+.25*lightLevel.x*smoothstep(2.4,1.2,kindOf.z);
    c+=vec3(2.4,.62,.09)*hot*(smoothstep(.62,.05,k)+.16);
  }
  c*=smoothstep(1.35,.55,1.3*length(at.xy)/7.);
  if(layer<-.1)c*=smoothstep(1.,.72,hole());
  gl_FragColor=vec4(max(c*dim,vec3(0.)),1.);
}
`;
export const sheetVertex = (many, still) => /* glsl */ `
${project}
${many ? 'attribute vec3 foot;varying float beside;' : ''}
void main(){
  local=position;
  ${many ? 'beside=step(1.,foot.x);' : ''}
  vec3 p=position${many ? '+foot' : ''};
  ${still ? '' : 'p=nod(p,position.y,neck);'}
  p=(place*vec4(p,1.)).xyz;
  vN=normalize(mat3(place)*${many ? 'vec3(position.xy/1.5,sqrt(max(.01,1.-dot(position.xy,position.xy)/2.25)))' : 'normal'});
  at=p;
  gl_Position=project(p);
}
`;
export const sheetFragment = /* glsl */ `
${common}
void main(){
  if(local.z<-.06||hole()>1.||length(local.xy)<1.02)discard;
  if(kind==1&&length(local.xy-vec2(3.2,0.))<1.02)discard;
  vec3 base=skin[1];
  if(kind==0&&local.y>-7.4)base=change(base,length(local.xy));
  vec3 c=lit(normalize(vN),normalize(cameraPosition-at),base*.55,0.,.55);
  if(layer<-.1)c*=smoothstep(1.,.72,hole());
  gl_FragColor=vec4(c*dim,1.);
}
`;
export const eyeFragment = /* glsl */ `
${common}
uniform vec3 flare;
varying float beside;
void main(){
  if(hole()>1.)discard;
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  vec2 p=local.xy-eye.xy;
  // Only one eye of a pair opens all the way, so the other has its own width.
  float r=length(p),a=atan(p.y,p.x),P=beside>.5?flare.z:eye.z;
  // The pupil: round, or the slit of a dragon that can open round.
  vec2 half_=vec2(P*mix(.4,1.,slit),P*mix(1.6,1.,slit));
  float d=length(p/half_),rim=(d-1.)*mix(half_.x,P,.6);
  float x=sat((r-min(r,P*r/max(length(p/half_*P),1e-3)))/max(.12,.98-P));
  vec4 w1=fieldAt(neuralB,field2,8,2.2*p/max(r,.01)+.7*r+.05*swift);
  vec4 w2=fieldAt(neuralA,field1,16,1.6*p+.04*swift);
  // Two layers of fibres that wind a little as the pupil works.
  float bend=a+.05*w1.x+.12*(P-.4)*sin(5.*r)+.03*sin(9.*r+3.*w2.y);
  float f1=.5+.5*cos(bend*58.+2.6*w1.y+3.*sin(7.*x+w2.x));
  float f2=.5+.5*cos(bend*97.-2.*w1.z+4.*x);
  float thick=pow(f1,1.6)*.7+pow(f2,2.5)*.45;
  float folds=.5+.5*cos(bend*19.+2.*w1.w);
  float collar=.3+.07*folds;
  vec3 c=mix(irisInk[0],irisInk[1],smoothstep(.12,.72,x+.16*w2.z));
  c=mix(c,irisInk[2],smoothstep(.55,1.05,x+.12*(1.-f1)));
  c*=.3+1.05*thick;
  c+=irisInk[0]*.5*bell((x-collar)*11.)*(.4+.6*f1);
  c*=1.-.6*smoothstep(.55,.95,folds*f2)*smoothstep(collar,collar+.12,x)*smoothstep(.95,.6,x);
  // Every note is a ring of light that leaves the pupil.
  vec3 note=max(chordAt(x,a/tau),0.);
  c+=c*dot(note,vec3(1.1));
  c+=irisInk[0]*(.35*lightLevel.x)*bell(rim*13.);
  // A ring of its own color runs through the iris on the stroke.
  if(flare.y>0.)c+=mix(irisInk[1],irisInk[2],.5)*flare.y*(1.6*bell((x-flare.x)*5.)+.3)*(.4+thick)*step(0.,rim);
  c*=smoothstep(1.09,.9,r);
  c*=.45+.8*sat(dot(normalize(vec3(-p*.8,1.)),key)*.8+.2);
  c*=mix(.35,1.,smoothstep(1.05,.45,local.y));
  c=mix(vec3(.004,.003,.005),c,smoothstep(0.,.035,rim));
  // The wet surface.
  vec3 h=reflect(-v,n);
  vec2 g=mat2(.94,.34,-.34,.94)*(local.xy-vec2(-.5,.52));
  float pane=smoothstep(.03,0.,max(abs(g.x)-.15,abs(g.y)-.19))*smoothstep(.006,.02,min(abs(g.x),abs(g.y+.03)));
  c+=vec3(1.,.98,.94)*1.7*pane;
  c+=sea[2]*.32*smoothstep(.13,.0,length((local.xy-vec2(.45,-.6))*vec2(.8,1.6))-.1);
  c+=mix(sea[1],sea[2],.4)*.22*smoothstep(.75,1.15,r)*sat(.4+n.y);
  // The lid: a ring that closes, a lid from above, or a sheet from the side.
  float shut=eye.w,edge;
  if(kind==0)edge=length(local.xy)-mix(1.3,.1,shut);
  else if(kind==1)edge=local.y-mix(1.22,-1.1,shut)+.22*local.x*local.x*(1.-2.*shut);
  else edge=local.x-mix(1.4,-1.2,shut)+.3*local.y*local.y;
  vec3 cover=mix(skin[0],skin[1],.3+.25*sin(edge*(kind==0?42.:30.)))*(kind==2?.8:1.);
  c=mix(c*mix(1.,.3,smoothstep(-.25,0.,edge)*step(.02,shut)),lit(n,v,cover,.35,sat(.4+1.4*edge)),smoothstep(-.008,.008,edge));
  if(layer<-.1)c*=smoothstep(1.,.72,hole());
  gl_FragColor=vec4(max(c*dim,vec3(0.)),1.);
}
`;
// Where each animal lives, out of focus, and the room of the viewers.
export const worldFragment = /* glsl */ `
${common}
uniform float cheer;
uniform vec3 glow;
float disc(vec2 q,float r,float soft){return smoothstep(r+soft,r-soft,length(q));}
float box(vec2 q,vec2 b,float r){q=abs(q)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float on(float d){return smoothstep(.05,-.05,d);}
vec3 jungle(vec2 q,vec4 slow){
  vec3 c=mix(sea[0]*.5,sea[1],smoothstep(-7.,7.,q.y-.35*q.x+slow.x));
  c+=sea[2]*.55*bell(length(q-vec2(-7.,6.))*.17);
  for(int i=0;i<9;i++){
    float k=float(i),t=k*2.4+.05*sin(.3*swift+k);
    vec2 o=vec2(10.*sin(k*2.17),6.*cos(k*1.31)-.5);
    vec2 e=turn(t)*(q-o);
    float l=smoothstep(.5,-.5,abs(e.y)-1.5*sqrt(max(0.,1.-sq(e.x/5.)))+.2);
    vec3 leaf=mix(sea[0],mix(sea[1],sea[2],.25+.2*sin(k*5.)),.35+.35*sin(k*3.1)+.12*e.y);
    c=mix(c,leaf*(1.-.35*bell(e.y*4.)),l*.8);
  }
  for(int i=0;i<12;i++){
    float k=float(i);
    vec2 o=vec2(11.*sin(k*4.3+.02*swift),6.5*sin(k*2.9+1.)+1.);
    c+=sea[2]*.13*disc(q-o,.35+.35*fract(k*.618),.1)*(.4+1.4*lightBand(i));
  }
  return c;
}
vec3 night(vec2 q,vec4 slow){
  vec3 c=mix(sea[1]*1.25,sea[0],smoothstep(-6.,6.5,q.y+.6*slow.x));
  vec2 m=q-vec2(7.,2.6);
  c+=sea[2]*(.85*disc(m,1.55,.12)*(.86+.14*fieldAt(neuralB,field2,8,m).x)+.16*bell(length(m)*.26));
  for(int i=0;i<16;i++){
    float k=float(i);
    vec2 o=vec2(11.*sin(k*7.7+.3),1.+4.6*sin(k*3.7));
    c+=mix(sea[2],vec3(.6,.75,1.),fract(k*.37))*.35*disc(q-o,.07+.09*fract(k*.618),.05)*(.3+1.8*lightBand(i));
  }
  for(int i=0;i<9;i++){
    float k=float(i),x=q.x-(-11.+2.75*k+sin(k*3.)),h=-.2+2.*sin(k*2.3);
    float tree=abs(x)-max(0.,(h-q.y)*(.2+.05*sin(4.*q.y+k)));
    c=mix(c,mix(sea[0]*.55,sea[1]*.5,fract(k*.618)*.6),smoothstep(.14,-.14,tree)*step(q.y,h+.1));
  }
  return c;
}
vec3 embers(vec2 q,vec4 slow){
  vec3 c=mix(sea[1]*1.5,sea[0],smoothstep(-3.,6.5,q.y+1.3*slow.x));
  c+=sea[2]*.4*bell((q.y+2.8)*.42)*(.75+.5*lightLevel.x);
  for(int i=0;i<3;i++){
    float k=float(i),h=2.2-2.1*k+1.4*abs(fract(.13*q.x+.37*k)-.5)*4.-1.2+.35*sin(2.3*q.x+k*2.);
    c=mix(c,mix(sea[0]*1.2,sea[1]*.8,.5-.2*k)+sea[2]*.05*bell((q.y-h)*1.5),smoothstep(.16,-.16,q.y-h));
  }
  for(int i=0;i<18;i++){
    float k=float(i),t=fract(.031*swift*(1.+fract(k*.7))+k*.618);
    vec2 o=vec2(11.*sin(k*5.1)+.6*sin(4.*t+k),-6.+13.*t);
    c+=vec3(1.8,.55,.1)*disc(q-o,.05+.08*fract(k*.37),.05)*sin(pi*t)*(.35+1.6*lightBand(i));
  }
  return c;
}
vec3 parlour(vec2 q){
  q*=1.+.012*dot(q,q);
  float beam=.72+.6*lightLevel.x;
  vec3 c=mix(vec3(.05,.022,.03),vec3(.15,.065,.05),bell(length(q-vec2(-4.4,1.8))*.3));
  // A window with snow, a lamp and a tree.
  float win=box(q-vec2(.1,2.9),vec2(1.25,1.15),.05);
  vec3 pane=vec3(.05,.09,.2);
  for(int i=0;i<10;i++){float k=float(i);pane+=.6*disc(q-vec2(-1.05+2.3*fract(k*.618),4.-2.3*fract(.05*swift+k*.37)),.035,.03);}
  c=mix(c,vec3(.3,.17,.1),on(win-.14));
  c=mix(c,pane,on(win)*step(.05,abs(q.x-.1))*step(.05,abs(q.y-2.9)));
  float shade=abs(q.x+4.3)-(.62-.32*(q.y-1.6));
  c+=vec3(1.,.55,.2)*.35*bell(length(q-vec2(-4.3,1.7))*.55);
  c=mix(c,vec3(1.5,.85,.36),on(max(shade,abs(q.y-1.75)-.55)));
  c=mix(c,vec3(.08,.04,.03),on(box(q-vec2(-4.3,-.6),vec2(.06,1.8),.02)));
  float y=q.y+1.,tier=fract(y*.8),tree=abs(q.x-4.2)-max(0.,.16*(4.2-y)+.28*(1.-tier)-.1);
  float fir=on(max(tree,max(y-4.2,-y-1.)));
  c=mix(c,vec3(.02,.12,.06)*(.6+tier),fir);
  for(int i=0;i<16;i++){
    float k=float(i),h=fract(k*.618)*3.9-.7;
    vec2 o=vec2(4.2+(.16*(4.2-h)+.05)*sin(k*2.6),h-1.);
    c+=mix(vec3(1.6,.5,.12),mix(vec3(1.4,.1,.1),vec3(.2,.7,1.6),fract(k*.37)),fract(k*.71))*disc(q-o,.075,.05)*(.45+2.*lightBand(i));
  }
  c+=vec3(1.8,1.3,.4)*disc(q-vec2(4.2,3.3),.17,.07);
  // The sofa, and those who sit on it.
  vec3 light=mix(vec3(1.),glow,.45)*beam;
  float back=box(q-vec2(0.,-1.35),vec2(3.5,1.35),.5);
  c=mix(c,vec3(.36,.07,.07)*light*(.45+.25*smoothstep(-2.6,0.,q.y)),on(back));
  vec2 cat=q-vec2(2.6,.55+.03*sin(swift));
  float fur=min(length(cat*vec2(1.,1.15))-.42,min(length(cat-vec2(0.,.5))-.27,max(abs(abs(cat.x)-.16)+.55*(cat.y-.9),.6-cat.y)));
  fur=min(fur,abs(length(cat-vec2(.55,-.5))-.3-.03*sin(swift*2.))-.06+step(cat.y,-.55));
  c=mix(c,vec3(.13,.09,.1)*light,on(fur));
  c+=glow*2.*disc(vec2(abs(cat.x)-.1,cat.y-.53),.045,.02);
  for(int i=0;i<3;i++){
    float k=float(i),small=i==1?.74:1.,hop=cheer*(.16+.1*sin(k*2.+9.*swift));
    vec2 b=(q-vec2(-2.05+1.95*k,-.38-(i==1?.35:0.)+hop))/small;
    vec3 wool=i==0?vec3(.1,.34,.5):i==1?vec3(.85,.5,.1):vec3(.2,.42,.2);
    vec3 face=i==2?vec3(.5,.27,.16):vec3(.85,.52,.36),hair=i==0?vec3(.28,.1,.04):i==1?vec3(.5,.24,.07):vec3(.05,.03,.03);
    // Arms fly up when they cheer.
    vec2 arm=vec2(abs(b.x)-.62,b.y+1.05);
    vec2 to=mix(vec2(-.1,-.75),vec2(.36,1.5),cheer);
    float u1=sat(dot(arm,to)/dot(to,to)),limb=length(arm-to*u1)-.17;
    c=mix(c,wool*light*.62,on(limb));
    c=mix(c,face*light*.85,on(length(arm-to)-.17));
    float locks=i==0?min(length(b-vec2(0.,.12))-.66,box(b-vec2(0.,-.32),vec2(.6,.55),.25)):length(b-vec2(0.,.14))-.6;
    c=mix(c,hair*light,on(locks));
    c=mix(c,wool*light*(.75+.2*b.y),on(box(b-vec2(0.,-1.75),vec2(.72,1.),.42)));
    float head=length((b-vec2(0.,-.03))*vec2(1.08,1.))-.5;
    c=mix(c,face*light*(.8+.35*sat(-b.y+.4)),on(max(head,b.y-.32-.12*sin(6.*b.x+k))));
    vec2 e=vec2(abs(b.x)-.19,b.y-.02);
    c=mix(c,vec3(1.)*light,on(length(e)-.115));
    c=mix(c,vec3(.02),on(length(e)-.07));
    c+=glow*1.6*disc(e-vec2(-.02,.03),.028,.015);
    c=mix(c,vec3(.12,.01,.02),on(length((b-vec2(0.,-.27))*vec2(1.,1./(.45+cheer)))-.1));
  }
  // Popcorn for the smallest.
  vec2 bowl=q-vec2(-.1,-1.95);
  for(int i=0;i<9;i++){float k=float(i);c=mix(c,vec3(1.,.9,.6)*light,disc(bowl-vec2(-.4+.1*k,.3+.1*sin(k*4.)+cheer*(.3+.7*fract(k*.618))),.11,.03));}
  c=mix(c,(sin(bowl.x*14.)>0.?vec3(.9,.12,.1):vec3(.95))*light,on(max(abs(bowl.x)-.5-.2*bowl.y,abs(bowl.y)-.28)));
  c=mix(c,vec3(.24,.045,.05)*light,on(box(q-vec2(0.,-3.55),vec2(3.3,.85),.3)));
  c=mix(c,vec3(.3,.055,.06)*light,on(min(box(q-vec2(-3.6,-2.6),vec2(.55,1.4),.45),box(q-vec2(3.6,-2.6),vec2(.55,1.4),.45))));
  return c;
}
void main(){
  float far=hole();
  if(far>1.)discard;
  vec2 q=local.xy;
  vec4 slow=fieldAt(neuralA,field3,8,.09*q+.02*swift);
  vec3 c=kind==0?jungle(q,slow):kind==1?night(q,slow):kind==2?embers(q,slow):parlour(q);
  if(kind<3)c*=.85*smoothstep(15.,4.,length(q));
  if(layer<-.1)c*=smoothstep(1.,.72,far);
  gl_FragColor=vec4(max(c*dim,vec3(0.)),1.);
}
`;
