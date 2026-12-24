import * as T from 'three';
import { batch, additive } from './stage.js';
import { normals } from './ocean.js';
import { great, guests, high, lamp, moon, veil } from './moonbell-cast.js';

// One moon jelly makes a gown, a smaller one the hat above it. There is nobody
// in between. Each part is a bell that has been drawn into another shape.
const body = 0,
  hat = 1,
  sleeve = 2,
  leg = 4;

export const shapeGLSL = /* glsl */ `
uniform highp sampler2D ball;
uniform vec4 hall[2],acts,glow; // center, size / pitch, roll, spin, sweep
uniform float struck,laid,drop;
// The room is there as far as the light has run over its floor.
float within(vec2 q){return 1.-smoothstep(laid-.12,laid,length(q-hall[0].xz)/(10.1*hall[0].w));}
int who;
vec4 seat_,tilt_,mood,hatAt,hatTilt,rightHand,leftHand,sway,soles;
mat3 stand,cap,room_;
float gown,flex,breath,share,kind;
vec4 fact(int n,int k){return texelFetch(ball,ivec2(n,k),0);}
vec3 turned(vec3 p,vec3 t){
  p.xz=turn(-t.z)*p.xz;
  p.yz=turn(t.x)*p.yz;
  p.xy=turn(t.y)*p.xy;
  return p;
}
mat3 pose3(vec3 t){return mat3(turned(vec3(1,0,0),t),turned(vec3(0,1,0),t),turned(vec3(0,0,1),t));}
void guest(int n){
  who=n;
  readFields(24+(n==${great}?0:n)*61);
  seat_=fact(n,0);     // where, size
  tilt_=fact(n,1);     // pitch, roll, spin, gown
  mood=fact(n,2);      // flare, twist, breath, shown
  hatAt=fact(n,3);     // where, size
  hatTilt=fact(n,4);   // pitch, roll, spin, tint
  rightHand=fact(n,5); // where, bow
  leftHand=fact(n,6);  // where, curtsy
  sway=fact(n,7);      // of the hem, the lifted foot, in the hall
  soles=fact(n,8);     // where his two feet are: x and z of each
  gown=tilt_.w;
  kind=n<${guests}?float(n&1):0.;
  share=.381*float(n);
  breath=mood.z;
  flex=.5+.5*cos(breath+.34*sin(breath));
  stand=pose3(tilt_.xyz);
  cap=pose3(hatTilt.xyz);
  room_=pose3(hall[1].xyz);
}
float breadth(){return mix(1.,hall[0].w,sway.w);}
// From the hall to the sea around it.
// Only the great bell itself is let down from above, not those under it.
vec3 abroad(vec3 p){
  vec3 q=hall[0].xyz+hall[0].w*(room_*(p-vec3(0.,${high.toFixed(1)},0.)));
  if(who!=${great}) q.y-=drop;
  return mix(p,q,sway.w);
}
vec3 abroadTurn(vec3 n){return normalize(mix(n,room_*n,sway.w)+1e-6);}
const vec3 heart=vec3(0.,.8,0.);
vec3 place(vec3 p){return seat_.xyz+seat_.w*(stand*(p-heart)+heart);}

// The rim rolls up on one side of a scallop and down on the other.
float foldPhase(float a){return 8.*a+.48*breath+.83*strain().z;}
vec3 bellShape(float a,float u){
  float edge=1.+.031*sin(foldPhase(a))+.014*cos(16.*a+breath)+.009*sin(37.*a-.87*swift);
  float r=sin(u*1.68)*(1.-u*u*(.131*flex+.062*punch.x))*mix(1.,edge,u*u);
  // Dish in from crown to scalloped rim, by the note that reaches it.
  vec4 squeeze=excitationAt(0.,u*.59);
  float drawIn=.124*shareOf(squeeze,share)+.054*squeeze.r;
  r*=1.-drawIn*u;
  float h=(.48+.164*flex+.08*punch.x+drawIn)*cos(1.68*u);
  h+=.046*u*u*sin(foldPhase(a)-.05*breath)+.021*sin(5.*a+swift)*u;
  return vec3(r*cos(a),h,r*sin(a));
}
// A smooth line through a list of height, half width and half depth.
vec3 line4(vec3 a,vec3 b,vec3 c,vec3 d,float f){
  return .5*(2.*b+f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a))));
}
const vec3 bust[6]=vec3[6](vec3(1.455,.16,.098),vec3(1.40,.167,.122),vec3(1.31,.158,.132),vec3(1.21,.122,.1),vec3(1.12,.099,.08),vec3(1.06,.104,.088));
const vec3 coat_[8]=vec3[8](vec3(1.575,.06,.062),vec3(1.545,.085,.074),vec3(1.495,.178,.098),vec3(1.42,.205,.118),vec3(1.28,.178,.128),vec3(1.1,.137,.108),vec3(.96,.155,.125),vec3(.86,.17,.14));
// Whoever bows or leans does it from the waist.
vec3 bent(vec3 p){
  float y=1.-.36*leftHand.w,k=rightHand.w*smoothstep(-.08,.26,p.y-y);
  p.y-=y;
  p.yz=turn(k)*p.yz;
  p.y+=y;
  return p;
}
const float waist=.3;
vec3 lady(float a,float u){
  float f=mood.x,low=.36*leftHand.w;
  if(u<waist){
    float s=u/waist*5.;
    int i=min(int(s),4);
    vec3 q=line4(bust[max(i-1,0)],bust[i],bust[i+1],bust[min(i+2,5)],s-float(i));
    float z=sin(a),top=1.-smoothstep(0.,.3,u/waist);
    // The neckline is a heart in front and low behind.
    q.x+=top*(.034*pow(abs(cos(a)),.7)*step(0.,z)-.05*max(0.,-z)+.02*bell(4.*(abs(cos(a))-.45))*step(0.,z));
    q.z*=mix(.86,1.1,.5+.5*z);
    return bent(vec3(q.y*cos(a),q.x-low,q.z*z));
  }
  float t=(u-waist)/(1.-waist),b=a+mood.y*t*t;
  float pleat=sin(9.*b+1.3*sin(3.*b+.6*swift))+.45*sin(17.*b-swift);
  float full=mix(.58,1.02,f)+.3*leftHand.w+.03*(1.-flex);
  float g=.1+(full-.1)*mix(.3*smoothstep(0.,.22,t)+.7*pow(t,1.3),sin(1.5*t),.6);
  g*=1.+(.09-.035*f)*pleat*smoothstep(.04,.8,t);
  float tall=1.06-low;
  float fall=mix(tall-.02,.52*tall,f)*mix(.12*t+.88*pow(t,mix(1.05,1.6,f)),(1.-cos(1.45*t))/.88,.6);
  fall+=f*.05*sin(4.*b-2.2*swift)*t*t-.022*f*pleat*t*t;
  vec3 p=vec3(g*cos(b),tall-fall,g*sin(b)*mix(.85,1.,smoothstep(0.,.3,t)));
  p.xz+=sway.xy*t*t;
  return p;
}
vec3 gentleman(float a,float u){
  float s=min(u/.62,1.)*7.,z=sin(a);
  int i=min(int(s),6);
  vec3 q=line4(coat_[max(i-1,0)],coat_[i],coat_[i+1],coat_[min(i+2,7)],s-float(i));
  // Cut away in front, two tails behind.
  float k=smoothstep(.62,1.,u)*.6+.4*max(0.,(u-.62)/.38);
  float hem=mix(.36,.9,smoothstep(-.35,.75,z))+.24*bell(5.*cos(a))*step(z,0.);
  q.x=mix(q.x,hem,k);
  q.yz*=1.+k*(.16+.5*mood.x)*mix(1.15,.55,.5+.5*z);
  vec3 p=vec3(q.y*cos(a),q.x-.3*leftHand.w,q.z*z);
  p.xz+=.7*sway.xy*k;
  return bent(p);
}
vec3 dressed(float a,float u){return kind>.5?gentleman(a,u):lady(a,u);}
// The crown opens last.
float clad(float u){return smoothstep(0.,1.,clamp(1.25*gown-.25*(1.-u),0.,1.));}
vec3 robe(float a,float u){
  vec3 b=bellShape(a,u)*.8+heart;
  if(gown<=0.)return b;
  float k=clad(u);
  vec3 p=mix(b,dressed(a,u),k);
  // The glass closes like a tulip on its way to being a coat.
  p.xz*=1.-.5*kind*sin(pi*k);
  return p;
}
// A sleeve runs from the shoulder over the elbow to the hand, and is a long
// thin bell as well.
void arm(float side,float k,out vec3 p,out vec3 along){
  vec3 from=bent(kind>.5?vec3(side*.155,1.46-.3*leftHand.w,0.):vec3(side*.14,1.4-.36*leftHand.w,0.));
  vec3 to=side<0.?rightHand.xyz:leftHand.xyz,d=to-from;
  float far=length(d),longest=kind>.5?.66:.6;
  to=from+d*min(1.,longest/max(far,.01));
  d=to-from;
  float slack=sqrt(max(0.,longest*longest-dot(d,d)));
  vec3 mid=.5*(from+to)+slack*normalize(vec3(side*.75,-.8,-.35));
  p=mix(mix(from,mid,k),mix(mid,to,k),k);
  along=normalize(mix(mid-from,to-mid,k)+vec3(0.,-1e-4,0.));
}
void around(vec3 along,out vec3 n,out vec3 b){
  n=normalize(cross(along,vec3(.13,.21,.97)));
  b=cross(along,n);
}
float grown(){return smoothstep(.6,1.,gown);}
vec3 sleeved(float side,float a,float u){
  float k=grown();
  vec3 p,t,n,b;
  arm(side,u*k,p,t);
  around(t,n,b);
  float r=kind>.5
    ?mix(.064,.038,smoothstep(0.,.75,u))+.01*smoothstep(.78,.81,u)
    :.027+.055*bell(5.5*(u-.13))*(1.+.13*sin(9.*a))+.026*smoothstep(.68,.8,u)*(1.+.16*sin(7.*a+2.*swift));
  r*=smoothstep(-.02,.06,u);
  // The rest is a white glove.
  float palm=(u-.915)/.085;
  r=mix(r,.034*sqrt(max(0.,1.-palm*palm)),smoothstep(.835,.85,u))*k;
  return p+r*(n*cos(a)+b*sin(a));
}
vec3 trouser(float side,float a,float u){
  float k=grown(),lift=max(0.,side<0.?sway.z:-sway.z);
  vec2 foot=side<0.?soles.xy:soles.zw;
  float r=.078-.026*smoothstep(0.,.7,u)+.02*smoothstep(.85,1.,u);
  vec3 p=vec3(mix(side*.062,foot.x,u),mix(1.,.03+lift*u*u,u*k)-.3*leftHand.w*(1.-u),foot.y*u);
  p.z+=bell(3.*(u-.5))*(.9*lift+.1*leftHand.w);
  return p+r*k*vec3(cos(a),0.,sin(a));
}
const vec2 topper[8]=vec2[8](vec2(0.,1.2),vec2(.57,1.22),vec2(.62,1.17),vec2(.54,.62),vec2(.55,.12),vec2(.62,.02),vec2(.9,.0),vec2(1.0,.09));
vec3 capped(float a,float u){
  vec3 b=bellShape(a,u);
  if(kind<.5)return b;
  float s=u*7.;
  int i=min(int(s),6);
  vec2 q=mix(topper[i],topper[i+1],s-float(i));
  return mix(b,vec3(q.x*cos(a),q.y-.1*q.x*q.x*cos(2.*a),q.x*sin(a)*1.08),smoothstep(.2,1.,gown));
}
vec3 spot(int part,float a,float u){
  if(part==${hat})return hatAt.xyz+hatAt.w*(cap*capped(a,u));
  vec3 p;
  if(part==${body})p=robe(a,u);
  else if(part<${leg})p=sleeved(part==${sleeve}?-1.:1.,a,u);
  else p=trouser(part==${leg}?-1.:1.,a,u);
  return place(p);
}
// A ring of light runs from the crown to the hem on every beat.
float stroke(float u){return bell(6.*(u-1.1*struck))*exp(-1.3*struck);}
vec3 tint(float k){
  if(who==${lamp}||who==${moon})return mix(vec3(1.,.4,.1),vec3(1.,.78,.36),k);
  if(who==0||who==${great})return mix(dye[0],dye[1],k);
  float t=hatTilt.w;
  vec3 one=mix(mix(dye[0],dye[1],.12),mix(dye[1],dye[0],.12),sat(2.*t)),two=mix(dye[1],mix(dye[2],dye[0],.5),step(.75,t));
  one=mix(one,dye[2],smoothstep(.5,1.,t));
  two=mix(two,mix(dye[2],vec3(1.,.8,.7),.4),smoothstep(.5,1.,t));
  return mix(one,two,.45*k);
}
`;

// Four rings under the glass, by which everybody knows a moon jelly.
export const ringsGLSL = /* glsl */ `
float loops(float a,float h){
  vec2 q=h*vec2(cos(a),sin(a));
  q=turn(.785)*q;
  vec2 e=abs(q)-.262,o=normalize(vec2(1.));
  float open=smoothstep(-.93,-.6,dot(normalize(e+1e-5),-o));
  float t=atan(e.y,e.x);
  float d=abs(length(e)-.155-.012*cos(16.*t));
  return smoothstep(.05,.02,d)*(.45+.55*pow(.5+.5*cos(44.*t),3.))*open;
}
`;

// Every part of a guest in one mesh: x of the position says whether it is the
// reflection in the floor, y which part, z which guest is the first.
function wardrobe(parts, first, mirror = 0) {
  const position = [],
    uv = [],
    index = [];
  for (const [part, x, y] of parts) {
    const from = uv.length / 2;
    for (let j = 0; j <= y; j++)
      for (let i = 0; i <= x; i++) {
        position.push(mirror, part, first);
        uv.push(i / x, j / y);
        if (i < x && j < y) {
          const a = from + j * (x + 1) + i;
          index.push(a, a + x + 1, a + 1, a + 1, a + x + 1, a + x + 2);
        }
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const outfit = (a, b, c, d, e, f) => [
  [body, a, b],
  [hat, c, d],
  ...[sleeve, sleeve + 1, leg, leg + 1].map((part) => [part, e, f]),
];

const passed = 'varying vec3 silk,nn;flat varying int who_,part_;';
const shape = /* glsl */ `
  int part=int(position.y+.5);
  bool mirrored=position.x>.5;
  guest(int(position.z+.5)+idx);
  float a=tau*st.x;
  vec3 o=spot(part,a,st.y);
  float e=.008,v=min(st.y,1.-e);
  vec3 o1=st.y>v?spot(part,a,v):o;
  nn=normalize(cross(spot(part,a+e,v)-o1,spot(part,a,v+e)-o1)+1e-12);
  if(st.y<.004&&part<2&&(part==${hat}||gown<.5))nn=(part==${hat}?cap:stand)*vec3(0.,1.,0.);
  if(mirrored){o.y=-o.y;nn.y=-nn.y;}
  nn=abroadTurn(nn);
  p=abroad(o);
  // Whoever is not there, or has no legs to show, takes no place.
  if(mood.w<=0.||(part>=${sleeve}&&gown<.5)||(part>=${leg}&&kind<.5))p=vec3(0.,-999.,0.);
  paint=tint(sat(.5+.2*C.x+.43*st.y+.2*wash.x));
  alpha=mood.w*(who>1&&who<${guests}?smoothstep(2.4,5.4,length(cameraPosition-p)):1.)*(mirrored?.42*smoothstep(1.6,0.,o.y+1.6)*within(p.xz):1.);
  silk=vec3(part==${body}?clad(st.y):smoothstep(.55,.95,gown),kind,mood.x);
  who_=who;part_=part;
`;

const cloth = /* glsl */ `
  vec3 v=normalize(cameraPosition-at),n=normalize(nn);
  bool inner=dot(n,v)<0.;
  if(inner)n=-n;
  bool gold=who_==${lamp},gent=silk.y>.5,vast=who_==${great};
  float a=tau*st.x,h=st.y;
  float rim=pow(1.-sat(dot(n,v)),2.9);

  // The jelly: ribs, canals and a beaded rim in glass.
  float band=bell(53.*(h-.962))+.37*bell(74.*(h-.926));
  float pulse=sin(11.7*h-2.24*swift+inflect.z+.41*cos(8.*a));
  float radial=h*23.+.63*sin(8.*a)+.28*sin(swift*1.74+a*5.)+.174*inflect.y*pulse;
  float groove=pow(.5+.5*cos(radial*tau),5.);
  float canal=8.*a+.37*sin(19.*h+2.*sin(a*8.)+.37*swift+.69*inflect.y);
  float spokes=pow(.5+.5*cos(canal),23.);
  float branches=pow(.5+.5*cos(4.*canal+.57*sin(37.*h+canal)),14.);
  float veins=(.48*spokes+.28*branches)*smoothstep(.22,.63,h);
  float pearls=pow(.5+.5*sin(112.*a),6.);
  float crest=bell(14.*(h-fract(.42*swift+.03*tideIn.x)))*(.33+.93*lightLevel.w);
  crest*=smoothstep(0.,.13,h)*(1.-smoothstep(.88,1.,h));
  vec3 cool=gold?vec3(1.,.8,.42):mix(paint,dye[1],.5),hot=gold?vec3(1.,.45,.2):dye[2];
  vec3 glass=paint*(.056+.67*rim+veins*(.73+.83*crest)+band*(.93+pearls*.54)+bell((h-.82)*33.)*pearls*.56+groove*.05);
  glass+=cool*bell(9.*(h-.9))*(.16+.12*groove+.18*lightLevel.z);
  glass+=hot*(.31*spokes+.17*branches)*crest+.16*rim;
  glass+=cool*band*pearls*.8*glintHit.z;
  float beat_=bell(6.*(h-1.1*struck))*exp(-1.3*struck);
  float shown=.5+.5*beat_;
  if(gold)shown+=.35;
  // The dancers are the rings of the great one.
  glass+=mix(hot,vec3(1.,.85,.75),.25)*loops(a,h)*(part_==${hat}?.6:1.1)*(vast?acts.w:1.);
  vec3 to=(glow.xyz-at)/max(hall[0].w,.01);
  float near=1./(1.+.055*dot(to,to)),lamp_=dot(n,normalize(to));
  if(!gold)glass+=vec3(1.,.42,.12)*glow.w*near*(.05+.3*veins+.3*rim+.4*band);
  if(vast){
    // From within, thin panes between ribs. The rim lights up from one side to the other.
    float far=length(cameraPosition-at)/max(hall[0].w,.01);
    float lit=smoothstep(0.,.12,hall[1].w*1.12-abs(fract(st.x-.25)-.5)*2.);
    shown*=smoothstep(.8,4.,far)*mix(.3,1.,lit);
    glass*=1.+1.1*lit*band;
  }

  // The silk. Seen from outside it shines, and inside it there is nobody.
  float lace=0.,hem=0.;
  vec3 dye_=paint;
  float key=sat(.2+.8*dot(n,normalize(.6*v+vec3(-.6,.7,.1))));
  float shine=pow(sat(dot(n,normalize(1.7*v+vec3(-.5,.8,.1)))),26.);
  float fresnel=pow(1.-sat(dot(n,v)),2.2);
  vec3 satin;
  if(gent){
    // A tailcoat the color of deep water, with light along every edge.
    vec3 night=mix(vec3(.012,.018,.07),paint*.1,.4);
    satin=night*(.5+1.4*key)+mix(paint,vec3(.6,.8,1.),.5)*(.42*shine+.62*fresnel);
    float edge=bell(60.*(h-.985));
    if(part_==${body}){
      float side=abs(a-.5*pi),v_=.5*(1.-smoothstep(.02,.56,h))+.05;
      float open=smoothstep(.02,-.02,side-v_)*step(.012,h)*smoothstep(.6,.56,h);
      float lapel=smoothstep(.03,0.,abs(side-v_-.05))*smoothstep(.6,.5,h)*step(.05,h);
      vec3 shirt=vec3(.86,.93,1.)*(.16+.7*key)+vec3(1.,.8,.55)*.5*near*glow.w;
      shirt*=1.-.25*smoothstep(.02,0.,side);
      satin=mix(satin,shirt,open);
      satin+=paint*.75*lapel;
      vec2 b=vec2((a-.5*pi)*.16,(h-.055)*.6);
      float bow=smoothstep(.006,0.,abs(b.y)-.008-.28*abs(b.x))*smoothstep(.085,.075,abs(b.x));
      satin=mix(satin,dye[2]*(.35+.9*key),bow);
      satin+=vec3(1.,.8,.5)*smoothstep(.012,.004,length(vec2(side*.16,(fract(h*13.)-.5)*.05)))*open*step(.12,h);
    }
    if(part_==${hat})satin=mix(satin,dye[2]*(.25+.7*key),smoothstep(.02,.0,abs(h-.6)-.06));
    satin+=mix(paint,vec3(.8,.95,1.),.5)*edge*.9;
    if(part_==${sleeve}||part_==${sleeve + 1})satin=mix(satin,vec3(.85,.93,1.)*(.3+.6*key),smoothstep(.77,.79,h));
  }else{
    float t=part_==${body}?h:0.;
    float t2=sat((h-.3)/.7);
    lace=part_==${body}?(.55*spokes+.35*branches)*smoothstep(.1,.6,t2):0.;
    hem=part_==${body}
      ?bell(26.*(h-.9))*pow(.5+.5*cos(72.*a+3.*sin(60.*h)),2.)+bell(60.*(h-.978))+.8*bell(150.*(h-.012))
      :bell(26.*(h-.93))*(.6+.4*cos(24.*a));
    satin=dye_*(.07+.62*key*key)*mix(.72,1.12,t2)+mix(cool,vec3(1.),.55)*.55*shine;
    satin+=mix(cool,vec3(1.),.35)*.5*fresnel;
    satin+=cool*lace*.42+hot*.5*hem+mix(hot,vec3(1.),.4)*.35*loops(a,h)*step(.3,h);
    // Boning in the bodice and a sash.
    if(part_==${body}){
      satin+=cool*.22*pow(.5+.5*cos(14.*a),18.)*step(h,.29);
      satin=mix(satin,hot*(.18+.75*key)+.4*shine,bell(34.*(h-.292)));
    }
    if(part_==${hat})satin=mix(satin,hot*(.3+.8*key)+.4*shine,.85*bell(12.*(h-.72)));
    if(part_==${sleeve}||part_==${sleeve + 1})satin=mix(satin,vec3(.9,.95,1.)*(.3+.6*key),smoothstep(.835,.85,h));
  }
  satin+=vec3(1.,.5,.18)*near*glow.w*(gent?.16:.42)*sat(.25+.75*lamp_)*(.4+paint);
  satin+=cool*.22*beat_*(gent?.3:1.);
  // The lining, warm and dim, as proof.
  if(inner)satin=(gent?paint*.05+vec3(.02,.03,.08):mix(paint,hot,.35)*(.09+.16*h))+cool*.3*hem;
  float dense=gent?.96:mix(.94,.82,h);
  vec3 light=mix(glass*shown,satin,silk.x);
  float solid=mix(gold?.12:.04+.16*rim,dense,silk.x);
  // A line of light where the glass turns to silk.
  light+=mix(cool,vec3(1.),.4)*silk.x*(1.-silk.x)*(.25+1.1*rim+.8*veins);
  gl_FragColor=vec4(light,solid)*alpha;
`;

const seas = /* glsl */ `
// The moon by its four seas, which are the four rings of the jelly.
vec3 moonlight(vec2 p){
  float wash_=fbm(p*2.3+3.1);
  vec2 q=abs(turn(.42)*p)-.31;
  float rough=fbm(p*7.)-.5;
  float rings=smoothstep(.15,.03,abs(length(q)-.17-.3*(wash_-.5))+.22*rough);
  float sea=max(rings*(.55+.6*wash_),smoothstep(.55,.68,wash_)*.6);
  float light=1.1-.52*sea+.34*(fbm(p*13.)-.5);
  for(int i=0;i<12;i++){
    float k=float(i),s=sqrt((k+.4)/12.)*.93,t=2.39996*k+1.3;
    vec2 e=p-s*vec2(cos(t),sin(t));
    float size=.03+.075*pow(fract(k*.618),3.),d=length(e)/size;
    if(d<6.){
      light+=.3*bell(3.*(d-1.))*(.6+.6*e.y/max(size*d,.001))-.13*smoothstep(1.,.6,d);
      light+=.2*step(.06,size)*smoothstep(6.,1.,d)*smoothstep(.9,1.6,d)*pow(.5+.5*sin(9.*atan(e.x,e.y)+k),4.);
    }
  }
  return mix(vec3(1.,.8,.52),vec3(1.,.62,.4),.7*sea)*light;
}
`;

const code = shapeGLSL + passed;
const fragmentCode = normals + ringsGLSL + 'uniform vec4 hall[2],acts,glow;uniform float struck;' + passed;

export function wear(w) {
  // Silk hides its own far folds, so its depth is drawn first. Glass does not.
  const solid = {
    fragment: 'if(silk.x<.55||alpha<.6)discard;gl_FragColor=vec4(0.);',
    material: { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 },
  };
  const near = wardrobe(outfit(160, 90, 48, 28, 18, 22), 0),
    far = wardrobe(outfit(44, 30, 16, 14, 7, 9), 2),
    below = wardrobe(outfit(40, 26, 14, 14, 6, 8), 0, 1);
  const add = (g, n, order, how) =>
    batch(w, g, n, shape, { code, fragmentCode, fragment: cloth, order, material: veil, ...how });
  const mirror = add(below, guests, -9);
  add(near, 2, -1, solid);
  add(far, guests - 2, -1, solid);
  add(near, 2, 0);
  add(far, guests - 2, 0);
  add(wardrobe([[body, 192, 56]], great), 2, 3);
  // The moon is a bell too, blown up until it is round.
  add(wardrobe([[body, 96, 48]], moon), 1, -50, {
    material: { ...veil, depthWrite: true },
    fragmentCode: normals + seas + 'uniform vec4 hall[2],acts,glow;' + passed,
    code: code
      .replace(
        'if(gown<=0.)return b;',
        `if(who==${moon}){
        float c=1.62*u;
        vec3 m=vec3(sin(c)*cos(a),cos(c),sin(c)*sin(a));
        return heart+mix(m,vec3(.95,.9,.95)*b_(a,u),gown);
      }
      if(gown<=0.)return b;`,
      )
      .replace('vec3 robe(', 'vec3 b_(float a,float u){return vec3(1.,1.6,1.)*bellShape(a,u);}\nvec3 robe('),
    fragment: /* glsl */ `
      vec3 v=normalize(cameraPosition-at);
      float a=tau*st.x,h=st.y,edge=pow(1.-abs(dot(normalize(nn),v)),2.);
      vec3 c=moonlight(sin(1.62*h)*vec2(cos(a),sin(a)))*.8;
      float rib=pow(.5+.5*cos(16.*a),20.)*smoothstep(.3,.9,h);
      if(dot(nn,v)<0.)c*=1.-.6*silk.x;
      c=mix(c,c*.8+vec3(1.,.8,.5)*(.5*rib+.8*edge+bell(40.*(h-.96))),sat(2.5*silk.x));
      // It melts from the rim inwards, so that no faint disc is left in the water.
      float there=alpha*mix(smoothstep(.1,1.,abs(dot(normalize(nn),v))),1.,smoothstep(.2,.9,alpha));
      if(there<.01)discard;
      gl_FragColor=vec4(c,1.)*there;
    `,
  });
  return mirror;
}

// Tentacles: a curtain round the hall, the fringe of a gown, hair without a
// head and fingers without a hand.
const near = [80, 170, 10],
  far = [12, 30];
export function threads(w) {
  const ribbon = (segments, group) => {
    const g = new T.PlaneGeometry(1, 1, 1, segments);
    const { position } = g.attributes;
    for (let i = 0; i < position.count; i++) position.setZ(i, group);
    return g;
  };
  const count = near.reduce((a, b) => a + b),
    small = far[0] + far[1];
  const code = shapeGLSL + 'varying float thick;float lotOf(int n){return fract(float(n)*.309);}';
  const shape = /* glsl */ `
    int group=int(position.z+.5),n=0,i=idx,role=0,of=1;
    if(group==0){
      n=idx/${count};i=idx%${count};of=${near[0]};
      if(i>=${near[0]}){i-=${near[0]};role=1;of=${near[1]};}
      if(role==1&&i>=${near[1]}){i-=${near[1]};role=2;of=5;}
    }else if(group==1){
      n=2+idx/${small};i=idx%${small};of=${far[0]};
      if(i>=${far[0]}){i-=${far[0]};role=1;of=${far[1]};}
    }else if(group==2){n=${great};of=190;}
    else if(group==3){n=${lamp};of=64;}
    else{n=${moon};of=72;}
    guest(n);
    vec4 curl=A,drift=D;
    readFields(i*17+n);
    float k=st.y,side=2.*st.x-1.,lot=fract(float(i)*.618),lag=breath-k*(5.7+drift.y);
    float a=tau*(float(i)+.5)/float(of);
    float fat=.0055,shown=mood.w;
    thick=0.;
    float silk_=n==${moon}?0.:clad(1.);
    vec3 q;
    if(role==0){
      vec3 base=robe(a,.988);
      if(n==${moon})base=heart+(bellShape(a,.988)*vec3(.95,1.44,.95));
      vec3 line=base;
      vec4 front=excitationAt(2.,.13+.87*k);
      float flare=shareOf(front,a/tau),l=.8*(.54+.59*lot+.21*F.x);
      float phase=a+k*(.95+.6*curl.y+.39*strain().y)+.18*k*sin(lag)+(.47*front.g+.93*flare)*smoothstep(0.,.42,k);
      line.xz+=turn(phase)*vec2(.11*flare,.061*front.g)*smoothstep(0.,.42,k);
      line.xz+=vec2(cos(phase),sin(phase))*k*(.11+.08*sin(5.*a));
      // After the rim contracts the expelled water draws the threads together.
      float jet=partAt(0.,.59+.41*k,share);
      line.xz-=vec2(cos(a),sin(a))*jet*smoothstep(0.,.39,k)*.15*cos(3.7*k-.81);
      line.y-=k*(l+.12*jet);
      if(n!=${great})line.x+=k*(.3*curl.z+.2*sin(4.*k+.83*lag)+.2*wash.w-.1);
      // On a gown a short fringe that flies after the hem.
      vec3 out_=normalize(vec3(base.x+1e-5,0.,base.z));
      vec3 fly=base+out_*k*(.02+.3*mood.x)-vec3(0.,k*(.05+.09*lot)*(1.-.4*mood.x),0.)+vec3(-out_.z,0.,out_.x)*k*(.2*mood.y+.03*sin(5.*k-lag));
      line=mix(line,fly,silk_);
      q=place(line);
      shown*=n==${great}?1.:mix(.8,kind>.5?0.:.75,silk_);
      if(n==${moon})shown*=smoothstep(.02,.3,gown);
      fat*=seat_.w*(n==${great}?.32:n>=${guests}?.75:1.);
    }else if(role==1){
      // Curls hang from the hat on both sides. Between them is only the sea.
      float worn=smoothstep(.5,1.,gown),turn_=(float(i)+.5)/float(of)*2.-1.;
      float b=mix(a,1.5*pi+sign(turn_)*(.95+1.05*abs(turn_)),worn),back=1.-turn_*turn_;
      vec3 base=bellShape(b,.97);
      float l=mix(1.1+.8*lot,(2.7+1.3*back)*(.85+.25*lot),worn);
      vec3 line=base*mix(1.,.8+.12*lot,worn);
      line.y-=l*k;
      // Over the shoulders and in at the tips, in long waves.
      float wave=sin(6.*k-1.3*swift+2.*turn_)*.08*k;
      line.xz+=worn*vec2(cos(b),sin(b))*(.8*k*(1.-.55*k)+wave)+.1*(1.-worn)*sin(5.*k-lag+a)*k;
      float lock_=floor(abs(turn_)*4.)+4.*step(0.,turn_),wind=21.*k+2.1*lock_+1.6*(fract(abs(turn_)*4.)-.5);
      line.xz+=worn*.13*smoothstep(.05,.4,k)*(1.-.4*k)*vec2(cos(wind),sin(wind));
      q=hatAt.xyz+hatAt.w*(cap*line);
      // The water takes the tips.
      vec3 trail=stand*vec3(sway.x,0.,sway.y);
      q+=worn*k*k*(1.5*trail+vec3(.05*sin(1.3*swift+2.*k),.25*mood.x*back,.04*cos(1.1*swift+3.*k)));
      shown*=kind>.5?.25*(1.-worn):mix(group==0?.12:.25,1.,worn);
      fat=mix(.004,group==0?.0062:.017,worn)*(1.-.4*k);
      thick=worn;
    }else{
      vec3 e,t,c,d;
      thick=1.;
      float s=i<5?-1.:1.,j=float(i<5?i:i-5)-2.;
      arm(s,1.,e,t);
      around(t,c,d);
      q=place(e+t*(k*(.085-.007*j*j)-.022)+c*(.0105*j+.006*j*k)+d*(.004-.03*k*k*(.6+.4*sin(1.7*swift+j))));
      shown*=smoothstep(.85,1.,gown);
      fat=.0078*sqrt(1.-.8*k*k*k);
    }
    p=abroad(q);
    if(shown<=.001)p=vec3(0.,-999.,0.);
    vec3 across=normalize(cross(cameraPosition-p,vec3(.2*sin(6.*k+a),-1.,.1)));
    p+=across*side*fat*breadth();
    float fire=bell(11.*(k-fract(swift*.43+lot)))*falloff(k);
    paint=mix(dye[1],dye[2],sat(.24+.67*fire+.084*A.a));
    if(role==1){
      // Each lock has its own shade, and a band of light lies across them all.
      vec3 dark=n==0||lotOf(n)<.4?vec3(.62,.2,.08):lotOf(n)<.7?vec3(.2,.06,.1):vec3(.75,.42,.16);
      vec3 hair=dark*(.35+.75*lot)+vec3(1.,.68,.42)*(.4*bell(7.*(k-.12-.05*lot))+.4*pow(.5+.5*sin(21.*k+2.1*(floor(abs(2.*a/tau-1.)*4.)+4.*step(.5,a/tau))+1.),5.)*smoothstep(.1,.3,k));
      paint=mix(paint,hair,thick);
    }
    if(role==2)paint=mix(vec3(.85,.95,1.),dye[1],.3);
    if(n==${lamp}||n==${moon})paint=mix(vec3(1.,.5,.16),vec3(1.,.8,.45),fire);
    float tip=role==2?1.-smoothstep(.7,1.,k):1.-smoothstep(.49,1.,k);
    alpha=.42*(.77+.29*F.z+.52*lightBand(idx)+.66*fire+.5*stroke(1.+k))*tip*shown;
    if(n==${great}){
      float lit=smoothstep(0.,.12,hall[1].w*1.12-abs(fract(a/tau-.25)-.5)*2.);
      alpha*=mix(.35,1.,lit)*smoothstep(1.5,7.,length(cameraPosition-p)/hall[0].w);
    }
    if(n==${great})alpha*=mix(smoothstep(-.4,.2,q.y),1.,acts.x);
    if(n>1&&n<${guests})alpha*=smoothstep(2.4,5.4,length(cameraPosition-p));
    alpha=mix(alpha,shown*(role==1?.93*(1.-smoothstep(.8,1.,k)):1.),thick);
  `;
  for (const [segments, group, n] of [
    [44, 0, 2 * count],
    [18, 1, small * (guests - 2)],
    [44, 2, 190],
    [30, 3, 64],
    [30, 4, 72],
  ])
    batch(w, ribbon(segments, group), n, shape, {
      code,
      order: 4,
      material: veil,
      fragmentCode: 'varying float thick;',
      fragment: `
        float s=2.*st.x-1.;
        gl_FragColor=vec4(paint*mix(1.,1.-.45*s*s,thick),thick)*alpha;`,
    });
}

// Rippled arms under the glass. A gown has no use for them.
export function frills(w) {
  const g = new T.PlaneGeometry(1, 1, 12, 90);
  batch(
    w,
    g,
    15,
    /* glsl */ `
    int n=idx/5;
    guest(n==0?0:n==1?${great}:${lamp});
    float k=st.y,side=2.*st.x-1.,lag=breath-k*(5.7+D.y);
    float a=tau*float(idx%5)/5.+.4,phase=a+k*(.8+.5*sin(a*3.))+.18*k*sin(lag);
    float fold=sin(24.*k+3.43*a-lag);
    float r=.13+k*.16,width=.085*(1.-.55*k)*smoothstep(-.05,.1,k);
    vec3 line=vec3(r*cos(phase),.22-k*(1.05+.2*sin(a*5.)),r*sin(phase));
    vec3 across=vec3(-sin(phase),.35*fold,cos(phase));
    line+=across*side*width+vec3(cos(phase),0.,sin(phase))*fold*side*side*width*.55;
    p=abroad(place(line*.8+heart));
    if(mood.w<=0.)p=vec3(0.,-999.,0.);
    float fire=bell(11.*(k-fract(swift*.43+.31*a)))*falloff(k);
    paint=mix(dye[2],dye[1],.35+.4*fire);
    if(who==${lamp})paint=mix(vec3(1.,.5,.16),vec3(1.,.8,.45),fire);
    alpha=.3*(.7+.5*lightBand(idx)+.8*fire)*(1.-smoothstep(.45,1.,k))*(1.-smoothstep(0.,.4,gown))*mood.w;
    if(who==${great})alpha*=acts.w;
  `,
    {
      code: shapeGLSL,
      material: additive,
      order: 2,
      fragment: `
      float s=abs(2.*st.x-1.);
      gl_FragColor=vec4(paint,alpha*(.35+.9*pow(s,4.))*smoothstep(1.,.93,s));`,
    },
  );
}
