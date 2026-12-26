import * as T from 'three';
import { uniform } from '../world.js';
import { batch, additive } from './stage.js';
import { normals } from './ocean.js';
import { great, guests, high, lamp, moon, veil } from './moonbell-cast.js';

// A drowned ball. One moon jelly makes a gown, a smaller one the cap above it,
// whose skin and threads fall as a veil. There is nobody in between. Each part
// is a bell that has been drawn into another shape.
const body = 0,
  hat = 1,
  sleeve = 2,
  leg = 4;

// The share of her hat that is its cap. The rest is the veil.
const brim = 0.45;
// Where the cloth is worn away at the hem, as a share of the whole length.
const raggedGLSL = /* glsl */ `
// The guests, who are seen from afar and from above, keep more of the bell.
float ragged(float a,float n){
  float deep=n<2.?.8:.3;
  return .04+.1*deep*pow(.5+.5*sin(2.*a+1.7*n),2.)+deep*(.3*pow(.5+.5*sin(5.*a+n+1.1*sin(3.*a+n)),12.)+.2*pow(.5+.5*sin(8.*a+2.7*n+1.4*sin(2.*a)),14.))+.11*sqrt(deep)*deep*1.4*pow(.5+.5*sin(19.*a+.9*n),5.)+.025*deep*sin(31.*a+3.*n);
}
// So does her sleeve end, in points, and the coat of whoever drowned in it.
float frayed(float a,float n){return .03+.34*pow(.5+.5*sin(3.*a+n),3.)+.16*pow(.5+.5*sin(7.*a+2.*n),4.)+.04*sin(17.*a);}
float rent(float a,float n){return .015+.17*pow(.5+.5*sin(4.*a+2.3*n+.9*sin(3.*a+n)),6.)+.09*pow(.5+.5*sin(9.*a+n),5.)+.018*sin(23.*a+n);}
`;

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
float tall_; // no two pairs are of one height, and none is as short as a doll
int style; // what he wears on his head, and how she is cut
vec4 him,boots; // her partner in her own frame: where, on the floor, how far off, and is he there; his two feet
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
  him=vec4(0.,9.,0.,0.);boots=vec4(9.);
  tall_=1.;style=0;
  if(n<${guests}){
    int pair=n/2;
    style=pair%3;
    tall_=1.+gown*(pair==0?.07:.08+.1*fract(float(pair)*.618));
    if((n&1)==0){
      vec4 his=fact(n+1,0),turned_=fact(n+1,1);
      vec3 to=(his.xyz-seat_.xyz)*stand/max(seat_.w,.01);
      him=vec4(to.xz,0.,smoothstep(.45,.8,turned_.w)*smoothstep(1.2,.3,abs(to.y)));
      if(n==0){
        vec4 feet=fact(1,8);
        mat2 his_=turn(-turned_.z);
        vec2 l=his_*feet.xy,r=his_*feet.zw;
        float k=his.w/max(seat_.w,.01);
        boots=vec4(to.xz+k*(vec3(l.x,0.,l.y)*stand).xz,to.xz+k*(vec3(r.x,0.,r.y)*stand).xz);
      }
    }
  }
  room_=pose3(hall[1].xyz);
}
float breadth(){return mix(1.,hall[0].w,sway.w);}
// Cloth goes round whoever stands in it, and closes again beside him.
vec2 past(vec2 p,vec2 c,float round_,float there){
  float d=max(length(c),1e-3),r=max(length(p),1e-4);
  round_=min(round_,d*.8);
  float along=dot(p,c)/(r*d),side=sqrt(max(0.,1.-along*along))*d/round_;
  // To the near side of him, and from the tangent on ever further out.
  float free=along<=0.?9.:side<1.?d*along-round_*sqrt(1.-side*side):sqrt(d*d-round_*round_)+1.2*(side-1.);
  free+=9.*(1.-there);
  float k=max(.09-abs(r-free),0.)/.09;
  return p*(min(r,free)-.0225*k*k)/r;
}
vec2 yielding(vec2 p,float low){
  if(him.w<=0.)return p;
  p=past(p,him.xy,mix(.21,.35,low),him.w);
  // Only of the pair seen near can one see where the feet are.
  if(low>.35&&who==0){
    float there=him.w*smoothstep(.35,.8,low);
    p=past(p,boots.xy,.19,there);
    p=past(p,boots.zw,.19,there);
  }
  return p;
}
// From the hall to the sea around it.
// Only the great bell itself is let down from above, not those under it.
vec3 abroad(vec3 p){
  p.y*=tall_;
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
  float calm=who==${great}?.3:1.;
  float edge=1.+.031*sin(foldPhase(a))+.014*cos(16.*a+breath)+.009*sin(37.*a-.87*swift);
  float r=sin(u*1.68)*(1.-u*u*(.131*flex+.062*calm*punch.x))*mix(1.,edge,u*u);
  // Dish in from crown to scalloped rim, by the note that reaches it.
  vec4 squeeze=excitationAt(0.,u*.59);
  float drawIn=calm*(.124*shareOf(squeeze,share)+.054*squeeze.r);
  r*=1.-drawIn*u;
  float h=(.48+.164*flex+.08*calm*punch.x+drawIn)*cos(1.68*u);
  h+=.046*u*u*sin(foldPhase(a)-.05*breath)+.021*sin(5.*a+swift)*u;
  return vec3(r*cos(a),h,r*sin(a));
}
// A smooth line through a list of height, half width and half depth.
vec3 line4(vec3 a,vec3 b,vec3 c,vec3 d,float f){
  return .5*(2.*b+f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a))));
}
const vec3 bust[8]=vec3[8](vec3(1.6,.088,.09),vec3(1.535,.06,.062),vec3(1.47,.084,.074),vec3(1.405,.152,.1),vec3(1.31,.155,.13),vec3(1.2,.118,.1),vec3(1.12,.09,.076),vec3(1.06,.1,.086));
const vec3 coat_[8]=vec3[8](vec3(1.665,.092,.096),vec3(1.585,.073,.08),vec3(1.515,.1,.085),vec3(1.462,.205,.112),vec3(1.31,.19,.137),vec3(1.1,.127,.108),vec3(.97,.156,.13),vec3(.86,.178,.145));
${raggedGLSL}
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
    float s=u/waist*7.;
    int i=min(int(s),6);
    vec3 q=line4(bust[max(i-1,0)],bust[i],bust[i+1],bust[min(i+2,7)],s-float(i));
    float z=sin(a),top=1.-smoothstep(0.,1.2,s);
    // The collar stands up behind like the rim of a bell.
    q.x+=top*(.1*smoothstep(.5,-.8,z)+.012*sin(18.*a));
    q.yz*=1.+top*(.75*smoothstep(.6,-.7,z)+.05*sin(18.*a));
    q.z*=mix(.86,1.1,.5+.5*z);
    return bent(vec3(q.y*cos(a),q.x-low,q.z*z));
  }
  float t=(u-waist)/(1.-waist),b=a+mood.y*t*t;
  float pleat=sin(9.*b+1.3*sin(3.*b+.6*swift))+.3*sin(17.*b-swift);
  float full=mix(.56,.88,f)+.24*leftHand.w+.03*(1.-flex);
  float g=.1+(full-.1)*mix(.3*smoothstep(0.,.3,t)+.7*pow(t,1.55),sin(1.5*t),.18+.42*f);
  g*=1.+(.105-.04*f)*(who<2?1.:.6)*pleat*smoothstep(.02,.8,t);
  // A train, on the side away from him.
  g*=1.+.24*(1.-f)*max(0.,-sin(a))*t*t;
  float tall=1.06-low;
  float fall=mix(tall-.015,.74*tall,f)*mix(.12*t+.88*pow(t,mix(1.05,1.4,f)),(1.-cos(1.45*t))/.88,.5);
  fall+=f*.05*sin(4.*b-2.2*swift)*t*t-.022*f*pleat*t*t;
  vec3 p=vec3(g*cos(b),max(.01,tall-fall),g*sin(b)*mix(.85,1.,smoothstep(0.,.3,t)));
  p.xz+=sway.xy*t*t;
  p.xz=yielding(p.xz,t);
  return p;
}
vec3 gentleman(float a,float u){
  float s=min(u/.62,1.)*7.,z=sin(a);
  int i=min(int(s),6);
  vec3 q=line4(coat_[max(i-1,0)],coat_[i],coat_[i+1],coat_[min(i+2,7)],s-float(i));
  // The long coat of a drowned officer: open in front, torn in two behind.
  float k=smoothstep(.62,1.,u)*.6+.4*max(0.,(u-.62)/.38);
  float long_=style==0?0.:.26;
  float hem=mix(.3-.7*long_,.5-long_,smoothstep(-.3,.9,z))+(.2-.6*long_)*bell(6.*cos(a))+.018*sin(11.*a+share)+.016*sin(27.*a+3.*share);
  q.x=mix(q.x,hem,k);
  q.yz*=1.+k*(.22+.55*mood.x)*mix(1.2,.45,.5+.5*z)*(1.+.22*sin(7.*a+share));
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
  // The shoulder follows the raised wrist up and forward before the
  // elbow straightens. The wrist stays on its partner's hand.
  if(kind>.5){
    float lift=smoothstep(-.25,.34,d.y);
    from+=vec3(side*.008,.025,.043)*lift*smoothstep(.18,.51,length(d));
    d=to-from;
  }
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
  arm(side,.97*u*k,p,t);
  around(t,n,b);
  // His end in a turned cuff and a glove that is closed on nothing, hers in a small bell.
  float wide_=smoothstep(.6,1.,u);
  float r=kind>.5
    ?mix(.07,.043,smoothstep(0.,.75,u))+.03*bell(11.*(u-.07))+.026*smoothstep(.755,.78,u)*smoothstep(.9,.87,u)+.006*sin(3.*a+40.*u)*(1.-u)
    :.029+.034*bell(6.*(u-.13))*(1.+.16*sin(9.*a))+.016*wide_;
  if(kind>.5)r=mix(r,.034*sqrt(max(0.,1.-pow(sat((u-.88)/.12),2.5))),smoothstep(.87,.9,u));
  r*=smoothstep(-.02,.06,u)*k;
  vec3 out_=n*cos(a)+b*sin(a);
  p+=r*out_;
  if(kind<.5){
    // They hang open, and torn.
    // What is under the wrist falls in one long point, soft, and swings with her.
    float hang=smoothstep(.22,1.,u),under=pow(.5-.5*out_.y,3.);
    p.y-=k*hang*hang*(under*(.34+.035*sin(9.*a+share))+.03*(1.-under));
    p-=t*k*hang*under*(.13+.05*sin(5.*a+share));
    p.xz+=k*hang*hang*under*.5*sway.xy;
    p+=out_*.012*sin(14.*u+3.*a-breath)*hang;
  }
  return p;
}
vec3 trouser(float side,float a,float u){
  float k=smoothstep(.5,.72,gown),lift=max(0.,side<0.?sway.z:-sway.z);
  vec2 foot=side<0.?soles.xy:soles.zw;
  // Boots to above the knee.
  float r=.076-.03*smoothstep(0.,.8,u)+.014*smoothstep(.4,.42,u)*smoothstep(.62,.45,u)+.018*smoothstep(.86,1.,u);
  vec3 p=vec3(mix(side*.062,foot.x,u),mix(1.,.03+lift*u*u,u*k)-.3*leftHand.w*(1.-u),foot.y*u);
  p.z+=bell(3.*(u-.5))*(.9*lift+.1*leftHand.w);
  // It ends in a shoe, which points where he does.
  float shoe=smoothstep(.9,1.,u);
  p.y-=.012*shoe*k;
  return p+r*k*vec3(cos(a),0.,sin(a)*(1.+.7*shoe)+shoe*.9);
}
// Half of the skin is the cap. The other half falls from its rim as a veil.
const float brim=${brim};
vec3 veiled(float a,float u){
  if(u<brim){vec3 c=bellShape(a,u/brim);c.y*=1.75;return c;}
  float v=(u-brim)/(1.-brim),back=smoothstep(.45,-.75,sin(a));
  vec3 e=bellShape(a,1.);
  e.y*=1.75;
  float long_=mix(3.1,5.8,back),fold=sin(9.*a+.8*sin(2.*a+.5*swift))+.4*sin(21.*a-swift);
  float r=length(e.xz)+.5*smoothstep(0.,.8,v*long_/2.5)+.1*v*back+.055*fold*smoothstep(0.,.5,v);
  vec3 q=vec3(r*cos(a),e.y-long_*v,r*sin(a)*mix(1.,.86,back));
  q.y+=.12*sin(6.*a+share)*v;
  vec3 trail=vec3(sway.x,0.,sway.y);
  return q+v*v*back*(vec3(0.,1.6,-1.8)*mood.x+4.*trail);
}
// His head is no head either. Some keep an officer's hat, worn across; some
// went down in a hood, which hangs over the shoulders and has nothing in it;
// and on some a crown of coral has grown.
vec3 capped(float a,float u){
  vec3 b=bellShape(a,u);
  float k=smoothstep(.2,1.,gown);
  if(k<=0.)return b;
  if(kind<.5){
    vec3 c=veiled(a,u);
    // The one's bell is flat and wide, the other's high.
    if(style==1)c=vec3(1.22*c.x,u<brim?.66*c.y:c.y-.34*b.y,1.22*c.z);
    if(style==2&&u<brim)c.y+=.5*pow(max(0.,1.-2.2*u/brim),1.5);
    return mix(b,c,k);
  }
  vec3 q;
  float z=sin(a),x=cos(a);
  if(style==0){
    float w=sin(.5*pi*u),high_=sqrt(max(0.,1.-u*u*u));
    x*=w;
    float ridge=.2+.92*pow(.5+.5*cos(pi*x),.8);
    q=vec3(1.4*x*(1.-.1*high_),ridge*pow(high_,.75)-.4*x*x+.03*sin(23.*a+share)*u,(.8-.5*x*x)*z*w*(1.+.16*u*u));
  }else if(style==1){
    float r=.84*pow(sin(min(u*2.5,1.57)),1.25)-.12*bell(6.*(u-.62))+.5*smoothstep(.62,1.,u);
    float face=smoothstep(.35,.85,z)*smoothstep(.14,.24,u)*smoothstep(.68,.55,u);
    float y=1.2-.75*u-2.1*u*u-.75*u*smoothstep(.55,1.,u)*(.7+.9*smoothstep(.2,-.9,z))+.05*sin(7.*a+share)*u*u;
    // Its peak leans forward over the hollow.
    q=vec3(r*x*(1.+.04*sin(9.*a)*u),y,r*z*mix(.98,.8,smoothstep(.66,1.,u))+.16*smoothstep(.4,.9,z)*bell(6.*(u-.2)));
    q.z-=1.15*face*r;
  }else{
    float v=min(1.,u/.5),spike=max(0.,u-.5)/.5;
    float point=pow(.5+.5*cos(9.*a+share),2.)*(.65+.35*sin(4.*a+2.*share));
    q=vec3(.8*sin(1.57*v)*x,.62*cos(1.57*v)-.1,.88*sin(1.57*v)*z);
    q*=1.+.3*spike*vec3(1.,0.,1.);
    q.y+=spike*(-.12+1.5*point)+.05*sin(31.*a)*spike;
  }
  return mix(b,q,k);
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
  two=mix(two,mix(dye[2],vec3(1.,.7,.6),.12),smoothstep(.5,1.,t));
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
  ...[sleeve, sleeve + 1, leg, leg + 1].map((part) => [part, e, f]),
  [hat, c, d], // last, for one can see through the veil
];

const passed = 'varying vec3 silk,nn;flat varying int who_,part_;';
// What is left of the cloth of a gown: torn at the hem, and lace above it.
// Lace too fine for the picture becomes its own average.
const wornGLSL = /* glsl */ `
${raggedGLSL}
// x: the thread of the lace, y: how much of the cloth is there
vec2 lacework(float a,float h,float n){
  vec2 q=vec2(a*36./tau,h*34.),w=fwidth(q);
  float seen=smoothstep(.4,.14,max(w.x,w.y));
  q.x+=.5*mod(floor(q.y),2.);
  vec2 f=fract(q)-.5;
  float d=length(f),s=1.2*max(w.x,w.y)+.03;
  float ring=smoothstep(.07+s,.04,abs(d-.35))+smoothstep(.1+s,.04,d);
  float bar=smoothstep(.05+s,.02,min(abs(f.x),abs(f.y)))*step(.35,d);
  float thread=sat(ring+bar);
  float edge_=1.-ragged(a,n)-h,band=smoothstep(.13,.07,edge_)*smoothstep(.45,.62,h);
  float hole=(1.-thread)*band;
  return vec2(mix(.5,thread,seen)*band,1.-.72*mix(.5*band,hole,seen));
}
float whole(float a,float h,float n){
  float e=1.-ragged(a,n);
  return smoothstep(0.,max(.012,1.5*fwidth(e-h)),e-h);
}
`;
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
  paint=tint(sat(.5+(who==${great}?.05:.2)*C.x+.43*st.y+.2*wash.x));
  alpha=mood.w*(who>1&&who<${guests}?smoothstep(3.2,6.2,length(cameraPosition-p)):1.)*(mirrored?.42*smoothstep(1.6,0.,o.y+1.6)*within(p.xz):1.);
  silk=vec3(part==${body}?clad(st.y):smoothstep(.55,.95,gown),kind,mood.x);
  who_=who;part_=part;
`;

const cloth = /* glsl */ `
  // Where cloth folds over itself its normal has no length, and nothing may be divided by that.
  vec3 paint_=paint,v=normalize(cameraPosition-at),n=nn/max(length(nn),1e-4);
  bool inner=dot(n,v)<0.;
  if(inner)n=-n;
  bool gold=who_==${lamp},gent=silk.y>.5,vast=who_==${great};
  float a=tau*st.x,h=st.y;
  float rim=pow(1.-sat(dot(n,v)),2.9);

  // The jelly: ribs, canals and a beaded rim in glass.
  float canal=8.*a+.37*sin(19.*h+2.*sin(a*8.)+.37*swift+.69*inflect.y);
  float spokes=pow(.5+.5*cos(canal),23.);
  float branches=pow(.5+.5*cos(4.*canal+.57*sin(37.*h+canal)),14.);
  float veins=(.48*spokes+.28*branches)*smoothstep(.22,.63,h);
  float crest=bell(14.*(h-fract(.42*swift+.03*tideIn.x)))*(.33+.93*lightLevel.w);
  crest*=smoothstep(0.,.13,h)*(1.-smoothstep(.88,1.,h));
  if(who_>1&&who_<${guests})paint_=mix(paint,paint*paint*1.1,.85)*.85;
  vec3 cool=gold?vec3(1.,.8,.42):mix(paint,dye[1],.5),hot=gold?vec3(1.,.45,.2):dye[2];
  float beat_=bell(6.*(h-1.1*struck))*exp(-1.3*struck);
  float shown=(gold?.85:.5)+.5*beat_;
  vec3 to=(glow.xyz-at)/max(hall[0].w,.01);
  float near=1./(1.+.055*dot(to,to)),lamp_=dot(n,normalize(to));
  vec3 glass=vec3(0.);
  float pane=1.;
  float over=smoothstep(.4,.92,v.y); // looked down upon
  // What has turned to cloth altogether has no glass to work out, and the other way round.
  if(silk.x<.999){
    float band=bell(53.*(h-.962))+.37*bell(74.*(h-.926));
    float pulse=sin(11.7*h-2.24*swift+inflect.z+.41*cos(8.*a));
    float radial=h*23.+.63*sin(8.*a)+.28*sin(swift*1.74+a*5.)+.174*inflect.y*pulse;
    float groove=pow(.5+.5*cos(radial*tau),5.);
    float pearls=pow(.5+.5*sin(112.*a),6.);
    glass=paint_*(.056+.67*rim+veins*(.73+.83*crest)+band*(.93+pearls*.54)+bell((h-.82)*33.)*pearls*.56+groove*.05);
    glass+=cool*bell(9.*(h-.9))*(.16+.12*groove+.18*lightLevel.z);
    glass+=hot*(.31*spokes+.17*branches)*crest+.16*rim;
    glass+=cool*band*pearls*.8*glintHit.z;
    // The dancers are the rings of the great one.
    glass+=mix(hot,vec3(1.,.85,.75),.25)*loops(a,h)*(part_==${hat}?.6:1.1)*(vast?acts.w:1.);
    if(!gold)glass+=vec3(1.,.42,.12)*glow.w*near*(.05+.3*veins+.3*rim+.4*band);
    if(vast){
      // From within, thin panes between ribs. The rim lights up from one side to the other.
      float far=length(cameraPosition-at)/max(hall[0].w,.01);
      float lit=smoothstep(0.,.12,hall[1].w*1.12-abs(fract(st.x-.25)-.5)*2.);
      shown*=smoothstep(.8,4.,far)*mix(.3,1.,lit);
      // Looked into from above its panes would hide the ball: the rim is enough.
      pane=mix(1.,.07+.93*sat(band+.35*bell(9.*(h-.9))),acts.z);
      glass*=(1.+1.1*lit*band)*pane;
    }
  }

  // The tissue. It is lit from within and along every edge, and there is nobody in it.
  float lace=0.,hem=0.;
  float id_=float(who_),lead=who_<2?1.:0.;
  vec3 deep=paint*paint*mix(.7,1.,lead),pale=mix(vec3(.78,.88,.84),paint,.22);
  float key=sat(.12+.88*dot(n,normalize(.45*v+vec3(-.6,.8,.1))));
  float shine=pow(sat(dot(n,normalize(1.3*v+vec3(-.5,.9,.1)))),38.);
  float fresnel=pow(1.-sat(dot(n,v)),2.6);
  float dense=.95,there=1.;
  vec3 satin=vec3(0.);
  if(silk.x<.001){
  }else if(gent){
    // A uniform the color of deep water, crusted by it.
    vec2 fold=vec2(a*3.,h*(part_==${body}?9.:5.));
    float crease=noise(fold+vec2(2.*noise(fold*.7+id_),0.));
    key=sat(key*(.45+1.1*crease));
    vec3 night=mix(vec3(.007,.01,.018),deep*.022,.6);
    satin=night*(.4+3.4*key*key)+mix(deep,vec3(.3,.5,.58),.55)*(.16*shine+.62*fresnel*(.4+crease));
    vec2 q=part_==${body}?vec2(a*32./tau,h*36.):part_==${hat}?vec2(a*24./tau,h*11.):vec2(a*8./tau,h*20.);
    vec2 w=fwidth(q);
    float seen=smoothstep(.5,.15,max(w.x,w.y));
    if(part_==${body}){
      float side=a-.5*pi,front=smoothstep(.95,.8,abs(side));
      // Its braid is a cage of ribs, held by pearls.
      float y=h*30.-1.7*abs(side)*(1.+.5*abs(side)),wy=fwidth(y);
      float rib=smoothstep(.11+wy,.05,abs(fract(y)-.5))*smoothstep(.2,.45,noise(vec2(a*6.,h*40.)+id_))*smoothstep(.13,.16,h)*smoothstep(.5,.46,h)*front*smoothstep(.05,.09,abs(side));
      rib=mix(rib,.16*front*smoothstep(.13,.16,h)*smoothstep(.5,.46,h),smoothstep(.3,.8,wy));
      satin+=pale*rib*(.02+.27*key);
      vec2 b=vec2((abs(side)-.085)*.15,(fract(h*30.)-.5)*.034);
      float pearl=smoothstep(.0095,.005,length(b))*smoothstep(.13,.16,h)*smoothstep(.5,.46,h)*seen;
      satin=mix(satin,vec3(.8,.95,1.)*(.2+.7*key)+.5*shine,pearl);
      // Behind, a seam and a half belt.
      float back_=abs(a-1.5*pi);
      satin*=1.-.7*smoothstep(.035,.0,back_)*smoothstep(.12,.2,h);
      satin+=pale*(.02+.2*key)*bell(150.*(abs(h-.43)-.014))*smoothstep(.62,.55,back_);
      satin*=1.-.8*smoothstep(.03,.0,abs(side))*smoothstep(.6,.64,h);
      satin+=pale*.32*(bell(110.*(h-.012))+bell(90.*(h-.098)))*(.3+key);
    }
    if(part_==${hat})satin+=pale*(.26*bell(230.*(h-.995))+.1*bell(8.*(cos(a)*h))*bell(9.*(h-.72)))*(.3+key);
    if(part_==${sleeve}||part_==${sleeve + 1})satin+=pale*(.05+.45*key)*(.6*bell(80.*(h-.785))+.35*bell(80.*(h-.865))+.8*bell(30.*(h-.12))*(.5+.5*cos(20.*a)));
    if(part_>=${leg})satin=mix(satin,vec3(.004,.006,.012)+vec3(.3,.45,.55)*(.35*shine+.25*fresnel),smoothstep(.39,.41,h));
    if(part_==${hat}&&who_%6==3){
      // Nothing is in the hood but the dark, and its edge is wet.
      float z=sin(a),hollow=smoothstep(.5,.75,z)*smoothstep(.17,.25,h)*smoothstep(.65,.56,h);
      float mouth=smoothstep(.3,.5,z)*smoothstep(.12,.18,h)*smoothstep(.7,.62,h);
      satin=mix(satin+pale*.1*mouth*(1.-hollow)*(.25+key),vec3(.001,.002,.005),hollow);
    }
    if(part_==${hat}&&who_%6==5)satin+=pale*smoothstep(.45,.75,h)*(.04+.28*key+.15*fresnel);
    // Barnacles where he has been lying longest.
    vec2 cell=floor(q),f=fract(q)-.5;
    float lot=noise(cell*7.31+id_*3.1),grew=part_==${body}?max(smoothstep(.7,1.,h),.9*bell(16.*(h-.2))):part_==${hat}?0.:part_>=${leg}?0.:bell(7.*(h-.05));
    f+=.22*(vec2(lot,noise(cell*5.7+9.))-.5);
    float d=length(f)/(.2+.28*lot),is=step(1.-.75*grew,noise(cell*3.93+id_))*seen;
    satin=mix(satin,pale*(.1+.55*key)*(.55+.45*sin(9.*atan(f.y,f.x)))*smoothstep(.2,.42,d),is*smoothstep(1.,.8,d)*(part_>=${leg}?0.:1.));
    // Cold light on whatever is turned to the lamp or the moon parts him from the dark.
    satin+=mix(deep,vec3(.34,.5,.56),.5)*(1.-.75*lead)*(.05+.22*over)*pow(sat(.5+.5*n.y),2.)*(.4+crease);
    if(part_==${body}){
      float e=1.-rent(a,id_)-h;
      there=smoothstep(0.,max(.012,1.5*fwidth(e)),e);
      satin+=pale*.14*smoothstep(.03+1.5*fwidth(e),0.,e);
      satin*=there;dense*=there;
    }
  }else{
    float t2=sat((h-.3)/.7);
    // Fine threads in the tissue, wet and uneven.
    float grain=noise(vec2(a*34.+id_,h*9.)),wg=fwidth(a)*34.;
    grain=mix(grain,.5,smoothstep(.3,.8,wg));
    key*=.55+.9*grain;fresnel*=.6+.8*grain;
    lace=part_==${body}?(.5*spokes+.4*branches)*smoothstep(.02,.5,t2):0.;
    satin=deep*(.015+.13*key*key+.035*lead*key)*mix(.7,1.2,t2);
    satin+=mix(mix(deep,paint,.45),pale,.1+.45*lead)*(.6*fresnel+.26*shine);
    satin+=mix(cool,pale,.35)*lace*(.2+.35*beat_+.28*lead+.4*crest);
    dense=mix(.96,.72,t2)-.1*lace;
    if(part_==${body}){
      vec2 net=lacework(a,h,id_);
      there=whole(a,h,id_);
      satin+=mix(paint,pale,.45)*net.x*(.04+.2*key+.16*fresnel);
      float e=1.-ragged(a,id_)-h;
      float thin_=max(.018,2.*fwidth(e));
      hem=smoothstep(thin_,0.,e)*.018/thin_;
      satin+=mix(cool,pale,.4)*hem*.36;
      // Four rings, as on every moon jelly.
      satin+=mix(paint,hot*hot,.3)*(.2+.25*sat(v.y*2.-1.))*loops(a,t2*.8+.05)*step(.02,t2);
      // The bodice is a cage of ribs, with a breastbone and a spine.
      float s=h/.3*7.,ax=abs(cos(a)),wy;
      float y=s*2.1+1.5*(1.-ax)*sin(a);
      wy=fwidth(y);
      float cage=smoothstep(2.6,3.,s)*smoothstep(6.7,6.3,s);
      float rib=mix(smoothstep(.2+wy,.1,abs(fract(y)-.5)),.3,smoothstep(.35,.9,wy));
      float bone=max(rib*smoothstep(.06,.16,ax),smoothstep(.1,.05,ax*(1.+.5*sin(tau*s*2.1)))*.9);
      satin=mix(satin,satin*.4,cage);
      satin+=pale*cage*bone*(.05+.5*key+.3*fresnel);
      // The collar: fans of bone in glass.
      float fan=smoothstep(2.2,1.6,s);
      satin+=pale*fan*(.05+.3*pow(.5+.5*cos(18.*a),6.)*(.3+key)+.5*bell(3.2*s-.35));
      satin+=pale*.5*bell(60.*(h-.297))*(.2+key);
      // From above she is a jelly again: a pale bell with a beaded rim.
      float pearled=.6+.4*pow(.5+.5*sin(40.*a),4.);
      satin*=1.-.55*over;
      satin+=over*(1.+.8*lead)*(mix(deep,paint,.35+.3*lead)*(.05+.16*t2*t2)*(.8+.4*key)+mix(paint,pale,.3+.3*lead)*(.42*bell(16.*(e-.035))*pearled*step(.02,t2)+.22*lace)+hot*hot*.35*loops(a,t2*.8+.05)*step(.02,t2));
      dense=mix(dense,.9,over);
      satin*=there;
      dense*=net.y*there;
    }else if(part_==${hat}){
      // The cap is still a jelly. The veil under it hides that there is no face.
      if(h<${brim}){
        float c_=h/${brim};
        float rib=pow(.5+.5*cos(16.*a),8.)*smoothstep(.15,.6,c_);
        satin=deep*(.012+.05*key)+mix(mix(deep,paint,.3),pale,.25+.25*lead)*(.5*fresnel+.2*shine+.1*rib*(.3+key)+.34*bell(22.*(c_-.96)))+hot*hot*.2*loops(a,c_);
        dense=.8;
      }else{
        float c_=(h-${brim})/${(1 - brim).toFixed(2)};
        float thin=pow(1.-sat(dot(n,v)),1.6);
        vec2 q=vec2(a*40./tau,c_*22.),w=fwidth(q);
        float seen=smoothstep(.5,.2,max(w.x,w.y));
        float net=mix(.25,smoothstep(.14,.04,min(abs(fract(q.x+q.y)-.5),abs(fract(q.x-q.y)-.5))),seen);
        float end_=smoothstep(1.,.93,c_+.05*sin(13.*a+id_)*c_);
        satin=mix(paint,pale,.5)*(.035+.3*thin+.11*net+.2*bell(18.*(c_-.92)))*end_;
        dense=(.2+.42*thin+.12*net)*end_;
      }
    }else{
      satin+=mix(cool,pale,.5)*.2*bell(20.*(h-.27));
      satin+=pale*.12*pow(.5+.5*cos(8.*a),10.)*smoothstep(.55,.9,h);
      float e=1.-frayed(a,id_)-h,thin_=max(.02,1.5*fwidth(e));
      there=smoothstep(0.,thin_,e);
      satin+=mix(cool,pale,.5)*.22*smoothstep(3.*thin_,0.,e);
      satin*=there;
      dense=mix(.95,.6,smoothstep(.5,.9,h))*there;
    }
  }
  // The further back, the more water: rows of dark coats part from each other.
  if(who_>1&&who_<${guests})satin+=mix(vec3(.022,.026,.066),paint*.05,.35)*dense*smoothstep(6.,17.,length(cameraPosition-at))*(1.-acts.z)*(1.-acts.x);
  // Seen from far outside, the dancers are only lights in the glass.
  satin+=mix(paint,deep,.75)*acts.x*(gent?.1:.6)*(.5+.5*key)*(part_==${body}?1.:.5);
  satin+=vec3(1.,.42,.13)*near*glow.w*(gent?.1:.2)*sat(.1+.9*lamp_)*(.15+deep)*dense;
  // The lining, faint, as proof.
  bool open_=part_!=${hat}||h<${brim}||gent;
  if(inner&&open_)satin=min(1.,there)*(gent?deep*.02+vec3(.004,.007,.016):deep*(.015+.06*h)+mix(cool,pale,.5)*.1*lace+mix(cool,pale,.5)*.16*hem)+(part_==${sleeve}||part_==${sleeve + 1}?(gent?.03:.05)*smoothstep(.55,1.,h)*mix(paint,cool,.5)*pow(.5+.5*cos(8.*a),4.):vec3(0.));
  vec3 light=mix(glass*shown,satin,silk.x);
  float solid=mix(gold?.12:(.04+.16*rim)*pane,dense,silk.x);
  // A line of light where the glass turns to silk.
  light+=mix(cool,vec3(1.),.4)*silk.x*(1.-silk.x)*(.25+1.1*rim+.8*veins);
  gl_FragColor=vec4(clamp(light,0.,3.),sat(solid))*alpha;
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
const fragmentCode = normals + ringsGLSL + wornGLSL + 'uniform vec4 hall[2],acts,glow;uniform float struck;' + passed;

export function wear(w) {
  // Silk hides its own far folds, so its depth is drawn first. Glass does not.
  const solid = {
    fragment: `if(silk.x<.55||alpha<.4)discard;
      if(silk.y<.5&&part_==${hat}&&st.y>${brim})discard;
      if(silk.y>.5&&part_==${body}&&silk.x>.9&&rent(tau*st.x,float(who_))+st.y>.99)discard;
      if(silk.y<.5&&(part_==${sleeve}||part_==${sleeve + 1})&&frayed(tau*st.x,float(who_))+st.y>.99)discard;
      if(silk.y<.5&&part_==${body}&&silk.x>.9&&whole(tau*st.x,st.y,float(who_))*lacework(tau*st.x,st.y,float(who_)).y<.5)discard;
      gl_FragColor=vec4(0.);`,
    material: { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 },
  };
  const near = wardrobe(outfit(144, 72, 54, 30, 18, 22), 0),
    far = wardrobe(outfit(40, 26, 18, 13, 6, 9), 2),
    below = wardrobe(outfit(28, 18, 12, 12, 6, 7), 0, 1);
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

// Tentacles: a curtain round the hall, the train of a gown, a veil before no
// face and wisps out of empty cuffs.
const near = [96, 90, 10],
  far = [20, 18];
export function threads(w) {
  w.uniforms.tall = uniform(1080);
  const ribbon = (segments, group) => {
    const g = new T.PlaneGeometry(1, 1, 1, segments);
    const { position } = g.attributes;
    for (let i = 0; i < position.count; i++) position.setZ(i, group);
    return g;
  };
  const count = near.reduce((a, b) => a + b),
    small = far[0] + far[1];
  const code = shapeGLSL + 'varying float thick;uniform float tall;';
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
    float fat=.0055,shown=mood.w,worn_=smoothstep(.5,1.,gown);
    thick=0.;
    float silk_=n==${moon}?0.:clad(1.);
    vec3 q;
    if(role==0){
      vec3 base=robe(a,silk_>0.?1.-ragged(a,float(n))*silk_-.01:.988);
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
      // Under a gown they are long and trail over the floor.
      vec3 out_=normalize(vec3(base.x+1e-5,0.,base.z));
      float down=k*(.12+.34*lot),room_y=max(0.,base.y-.012);
      vec3 fly=base+out_*(k*(.03+.16*mood.x)+.7*max(0.,down-room_y))-vec3(0.,min(down,room_y),0.);
      fly+=vec3(-out_.z,0.,out_.x)*k*(.2*mood.y+.045*sin(6.*k-lag))+k*k*1.1*vec3(sway.x,0.,sway.y);
      if(kind<.5&&n<${guests}&&silk_>0.)fly.xz=yielding(fly.xz,1.);
      line=mix(line,fly,silk_);
      q=place(line);
      shown*=n==${great}?1.:mix(.8,kind>.5?0.:.75,silk_);
      if(n==${moon})shown*=smoothstep(.02,.3,gown);
      fat*=seat_.w*(n==${great}?.32:n>=${guests}?.75:1.);
    }else if(role==1){
      // They fall from the cap all round, longer behind, over the veil.
      float worn=smoothstep(.5,1.,gown),back=smoothstep(.5,-.7,sin(a));
      vec3 base=capped(a,kind>.5?.97:mix(.97,brim,worn));
      if(kind>.5)base.xz*=mix(vec2(1.),vec2(.6,.95),worn);
      float l=mix(1.1+.8*lot,kind>.5?.75+.45*lot:mix(2.2,6.2,back)*(.75+.4*lot),worn);
      vec3 line=base;
      line.y-=l*k;
      float wide_=kind>.5?-.35*k:.6*smoothstep(0.,.8,k*l/2.5);
      line.xz+=worn*vec2(cos(a),sin(a))*(wide_+.07*k*sin(7.*k-lag+3.*a))+.1*(1.-worn)*sin(5.*k-lag+a)*k;
      line.x+=worn*.1*k*sin(9.*k-1.2*swift+5.*lot);
      q=hatAt.xyz+hatAt.w*(cap*line);
      vec3 trail=stand*vec3(sway.x,0.,sway.y);
      if(kind<.5)q+=worn*k*k*back*(.7*trail+stand*vec3(0.,.28,-.3)*mood.x);
      shown*=mix(kind>.5?.25:group==0?.12:.25,kind>.5?.6:.9,worn);
      fat=mix(.004,group==0?.0032:.006,worn)*(1.-.4*k);
      thick=.55*worn;
    }else{
      vec3 e,t,c,d;
      float s=i<5?-1.:1.,j=float(i<5?i:i-5)*1.256;
      // His hang from the cuff, hers from the points of her sleeve.
      arm(s,.83,e,t);
      around(t,c,d);
      vec3 rim_=c*cos(j)+d*sin(j);
      e=kind>.5?e+.055*rim_:sleeved(s,j,.985-frayed(j,float(n)));
      float down=k*(.1+.1*lot);
      q=place(e-vec3(0.,down,0.)+.3*down*rim_*sin(5.*k-lag)+k*k*.6*vec3(sway.x,0.,sway.y));
      shown*=.8*smoothstep(.85,1.,gown);
      fat=.0032*sqrt(1.-.8*k*k*k);
    }
    p=abroad(q);
    if(shown<=.001)p=vec3(0.,-999.,0.);
    vec3 across=normalize(cross(cameraPosition-p,vec3(.2*sin(6.*k+a),-1.,.1)));
    // A thread thinner than the picture can show is drawn as wide as a dot, and as faint as it is thin.
    float half_=fat*breadth(),dot_=1.5*2.*length(cameraPosition-p)/max(1.,projectionMatrix[1][1]*tall);
    shown*=min(1.,half_/dot_);
    p+=across*side*max(half_,dot_);
    float fire=bell(11.*(k-fract(swift*.43+lot)))*falloff(k);
    paint=mix(dye[1],dye[2],sat(.24+.67*fire+.084*A.a));
    if(role==1){
      // Pale threads, with light that runs down them.
      vec3 ice=mix(vec3(.6,.75,.72),tint(.5),kind>.5?.7:.35);
      paint=mix(paint,ice*(.1+.3*lot+.9*fire+.3*bell(5.*(k-.06))),worn_);
    }
    if(role==2)paint=mix(vec3(.7,.85,.85),dye[1],.4);
    if(n==${lamp}||n==${moon})paint=mix(vec3(1.,.5,.16),vec3(1.,.8,.45),fire);
    // A band of the music in a thread as thin as a dot is only a twinkle.
    float still_=smoothstep(.35,1.6,half_/dot_)*(n==${great}?.35:1.);
    float tip=role==2?1.-smoothstep(.7,1.,k):1.-smoothstep(.49,1.,k);
    alpha=.42*(.77+.29*F.z*still_+.52*still_*lightBand(idx)+.66*still_*fire+.25*(1.-still_)+.5*stroke(1.+k))*tip*shown;
    if(n==${great}){
      float lit=smoothstep(0.,.12,hall[1].w*1.12-abs(fract(a/tau-.25)-.5)*2.);
      alpha*=mix(.35,1.,lit)*smoothstep(1.5,7.,length(cameraPosition-p)/hall[0].w);
    }
    if(n==${great})alpha*=mix(smoothstep(-.4,.2,q.y),1.,acts.x)*(1.-.55*acts.z);
    if(n>1&&n<${guests})alpha*=smoothstep(3.2,6.2,length(cameraPosition-p));
    if(role==1)alpha=mix(alpha,shown*(1.-smoothstep(.55,1.,k)),worn_);
  `;
  for (const [segments, group, n] of [
    [44, 0, 2 * count],
    [18, 1, small * (guests - 2)],
    [44, 2, 190],
    [30, 3, 64],
    [30, 4, 72],
  ]) {
    const mesh = batch(w, ribbon(segments, group), n, shape, {
      code,
      order: 4,
      material: veil,
      fragmentCode: 'varying float thick;',
      fragment: `
        float s=2.*st.x-1.;
        gl_FragColor=vec4(paint,thick)*alpha*(1.-.8*s*s);`,
    });
    mesh.onBeforeRender = (renderer) => {
      w.uniforms.tall.value = (renderer.getRenderTarget() || renderer.domElement).height;
    };
  }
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
