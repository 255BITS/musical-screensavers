import { clamp, mix, smooth } from '../../random.js';
import { billboards, noCull, shader, uniform } from '../../world.js';
import * as T from 'three';
import { scatter, stageGLSL } from '../stage.js';
import { BeatShape, wingbeats } from '../fliers.js';

// Before a great moment of the song the fireflies leave the meadow and settle
// over the pond on something that was sitting there in the dark: an owl as tall
// as the oak. Its feathers are black, and every barb carries a row of small
// lights. It draws itself in, tilts its head, and on the moment it raises its
// wings over the valley and looks at you. Then it goes, and they all fly home.
//
// Feathers from the back to the front, as they cover each other. Those that come
// in pairs lie right, left, right, left.
const groups = {
  tail: 10,
  flight: 40,
  great: 36,
  middle: 32,
  small: 28,
  breast: 143,
  crown: 40,
  ruff: 52,
  horn: 10,
  disc: 72,
  brow: 14,
};
const at = {};
let count = 0;
for (const [name, n] of Object.entries(groups)) {
  at[name] = count;
  count += n;
}
export const settled = 5440; // of the fireflies; the rest stay in the meadow
const woken = 6500; // that slept in the grass until now, and come too

export const owlGLSL = /* glsl */ `
uniform vec4 owl; // how many are there, wings, crouch, eyes
uniform vec4 roost; // x, y, z, size
uniform vec4 stir; // ring over the meadow: radius, strength; wing beat, hush
uniform vec4 poise; // tilt of the head, hand drawn in on the upstroke, eyelids, turn
vec2 ray(float a){return vec2(cos(a),sin(a));}
struct Quill{
  vec3 root,way,face;
  float len,wide,bare,run; // bare: from where on it is not covered. run: 0 at the heart, 1 at the tips
  int kind;
};
// Shoulder, elbow, wrist and hand, folded and raised.
// At rest it mantles: the wings hang open like a cloak, one farther than the other.
float spread(float side){return mix((side*roost.x<0.?.19:.03)+.025*sin(.7*clock+side),1.,owl.y);}
void arm(float side,out vec2 a,out vec2 b,out vec2 c,out vec2 d){
  float o=spread(side)*(1.-poise.y),s=stir.z;
  a=vec2(.78,2.95+.22*(1.-owl.y));
  b=a+mix(.55,1.5,o)*ray(mix(-.62,.92,o)+s);
  c=b+mix(.38,1.75,o)*ray(mix(-1.5,.46,o)+1.2*s);
  d=c+mix(.3,1.,o)*ray(mix(-1.62,.02,o)+1.5*s-.5*poise.y);
}
// f runs from the hand to the shoulder.
void pinion(float f,float side,out vec2 root,out float way,out float len){
  vec2 a,b,c,d;
  arm(side,a,b,c,d);
  float o=spread(side),lag=sat(o*1.25-.25*(1.-f));
  float open_=f<.5?mix(.42,-1.12,pow(2.*f,.8)):mix(-1.12,-1.62,2.*f-1.);
  way=mix(-1.86+.12*f,open_+.7*stir.z,lag);
  len=mix(mix(2.75,1.5,f),f<.5?mix(2.35,2.3,2.*f):mix(2.3,1.45,2.*f-1.),lag);
  root=f<.42?mix(d,c,f/.42):f<.78?mix(c,b,(f-.42)/.36):mix(b,a,(f-.78)/.22);
}
float dome(vec2 v){return sqrt(max(.04,1.-dot(v,v)));}
// Feather i of the owl, seen from the front, about five high.
Quill quill(int i){
  Quill q;
  float h=hash21(vec2(float(i),6.1)),side=i%2==0?1.:-1.,o=spread(side);
  q.face=vec3(0.,.1,1.);
  q.bare=.0;
  if(i<${at.flight}){
    // The tail hangs in rags over the water.
    float f=float(i/2)/4.;
    q.kind=0;
    q.root=vec3(.08+.13*f,.75,-.1);
    q.way=vec3(ray(-1.5+mix(.05,.55,o)*f+.06*(h-.5)),0.);
    q.len=1.45-.3*f+.3*h;q.wide=.17;q.bare=.35;q.run=.35;
  }else if(i<${at.breast}){
    int j=i-${at.flight};
    float f,way,len;
    vec2 root;
    q.kind=1;
    if(j<40){f=float(j/2)/19.;q.wide=.235;q.bare=.5;}
    else if(j<76){f=(float((j-40)/2)+.5)/18.;q.kind=2;q.wide=.2;q.bare=.4;}
    else if(j<108){f=(float((j-76)/2)+.5)/16.;q.kind=2;q.wide=.17;q.bare=.3;}
    else{f=(float((j-108)/2)+.5)/14.;q.kind=2;q.wide=.15;}
    pinion(f,side,root,way,len);
    if(j>=40){
      len*=j<76?.55:j<108?.33:.2;
      way+=.12*(h-.5)+(j<76?0.:j<108?.12:.3)*o;
      if(j>=108)root-=.06*ray(way);
      // Folded they lie on the flank and reach down to the tail.
    }
    len*=.94+.12*h;
    q.len=len;
    float x=root.x-.7;
    // Raised, they come forward over the water on both sides.
    q.root=vec3(root,-.12+(j<40?0.:j<76?.05:j<108?.1:.15)+.085*x*x*o);
    q.way=normalize(vec3(ray(way),.16*o));
    q.face=normalize(vec3(-.28*o+.55*(1.-o),.22,1.));
    q.run=.35+.65*(1.-f);
  }else if(i<${at.crown}){
    int j=i-${at.breast},row=j/13;
    float y=.42+.292*(float(row)+.55*(h-.5)),c=(float(j%13)-6.+(row%2==0?.0:.5)+.3*(fract(h*7.7)-.5))/6.3;
    // Broad at the shoulders, narrow at the foot.
    float half_=mix(.52,1.08,smoothstep(.1,2.3,y))*sqrt(1.-.55*sq(max(0.,y-2.2)));
    float x=half_*c;
    q.kind=3;
    q.root=vec3(x,y,.72*dome(vec2(x/1.14,(y-1.85)/1.9)));
    q.way=normalize(vec3(ray(-1.5708+.3*c+.3*(h-.5)),.1));
    q.face=normalize(vec3(1.25*x,.45*(y-1.6),.8));
    q.len=(row<4?1.-.09*float(row):.62)*(.9+.3*h);
    q.wide=.145+.05*fract(h*3.3);q.bare=.3;
    q.run=.12+.22*(1.-float(row)/10.);
    side=1.;
  }else if(i<${at.ruff}){
    // The skull, from the nape down over the forehead.
    int j=i-${at.crown},row=j/8;
    float y=4.42-.17*float(row),c=(float(j%8)-3.5+(row%2==0?.0:.4))/4.;
    q.kind=4;
    q.root=vec3(c*mix(.62,.9,float(row)/4.),y-.1*c*c,.2+.1*float(row));
    q.way=normalize(vec3(ray(-1.5708+.5*c+.3*(h-.5)),.2));
    q.len=.46+.1*h;q.wide=.15;
    q.face=normalize(vec3(.8*c,.5,.8));
    q.run=.1;
    side=1.;
  }else if(i<${at.horn}){
    // Two rings of loose feathers around the head.
    int j=i-${at.ruff};
    float in_=j<26?0.:1.,a=tau*(float(j%26)+.5*in_+.4*h)/26.;
    vec2 r=ray(a);
    q.kind=4;
    q.root=vec3(r*vec2(.94,.72)*(1.-.17*in_)+vec2(0.,3.72),.22+.18*in_);
    q.way=normalize(vec3(r+vec2(0.,-.42),.12));
    q.len=mix(.62,.2,smoothstep(-.5,.7,r.y))*(.8+.4*h);
    q.wide=.13;q.bare=.15;
    q.face=normalize(vec3(r*.9,.7));
    q.run=.1;
    side=1.;
  }else if(i<${at.disc}){
    float f=float((i-${at.horn})/2)/4.;
    q.kind=5;
    q.root=vec3(.5+.24*f,4.2-.05*f,.3);
    q.way=vec3(ray(1.32-.62*f+.1*(h-.5)),0.);
    q.len=mix(1.02,.55,f)*(.9+.2*h);q.wide=.12;
    q.run=.2;
  }else if(i<${at.brow}){
    // The dishes of the face: stiff hairs that point away from the eye.
    int j=(i-${at.disc})/2;
    float a=tau*(float(j)+.3*h)/36.;
    vec2 r=ray(a);
    q.kind=6;
    q.root=vec3(vec2(.46,3.72)+.26*r,.5);
    q.way=normalize(vec3(r+vec2(0.,-.1),.12));
    q.len=mix(.5,.2,smoothstep(-.2,-.95,r.x))*mix(1.,.62,smoothstep(.1,.9,r.y))*(.85+.3*h);
    q.wide=.052;
    q.face=normalize(vec3(-r*.6,.8));
    q.run=.03;
  }else{
    // The brow: from the beak up into the horns.
    float f=float((i-${at.brow})/2)/6.;
    q.kind=7;
    q.root=vec3(mix(vec2(.05,3.8),vec2(.76,4.1),f),.8);
    q.way=normalize(vec3(ray(.62+.1*f+.2*(h-.5)),-.1));
    q.len=mix(.42,.62,f);q.wide=.105;
    q.face=normalize(vec3(.1,.7,.7));
    q.run=.08;
  }
  q.root.x*=side;q.way.x*=side;q.face.x*=side;
  return q;
}
// From the owl's own frame to the valley. head: 1 for what turns with the head.
vec3 seated(vec3 q,float head){
  // It crouches: low, broad, the head between the shoulders.
  vec2 r=turn(poise.x*head)*(q.xy-vec2(0.,3.45));
  q.xy=mix(q.xy,r+vec2(0.,3.45),head);
  q.xy*=vec2(1.+.07*owl.z,1.-.08*owl.z);
  // The head sinks between the shoulders, and the whole of it leans to where it listens.
  q.y-=(.1+.26*owl.z+.2*(1.-owl.y))*head;
  q.x-=(.42*poise.x-.13*sign(roost.x)*(1.-owl.y))*sq(q.y*.29);
  q.z+=head*.16*owl.z;
  float a=poise.w*(1.+.8*head);
  return roost.xyz+roost.w*vec3(q.x*cos(a)+q.z*sin(a),q.y,q.z*cos(a)-q.x*sin(a));
}
// Its eyes are open: it goes. Then all of it goes at once, the tail and the head
// no later than the breast, while the lights still hold its shape.
// The dishes of the face close the holes until the rest is gone.
float homing(float r,int kind){return mix(r,max(r,(kind>5?.46:.5)+.2*r),owl.w);}
float headed(int kind){return kind>3?1.:0.;}
// How wide a feather is along its length.
float blade(float u,int kind){
  return kind==6||kind==5?pow(1.-u,.7)*smoothstep(-.05,.2,u):pow(sin(3.1416*pow(sat(u*.95+.03),.72)),.55);
}
// Light runs in to the heart, faster and faster; on the moment out again.
float pulse(float run){
  float c=owl.z*owl.z*1.15;
  return .42*bell(2.6*(run-1.4+1.8*fract(c)))*smoothstep(.0,.15,owl.z)*smoothstep(1.,.93,owl.z)+bell(3.*(run-.16*stir.x))*stir.y;
}
// Neighbours in the meadow spread over the whole bird.
int seatOf(int n){return (n*5021)%6144;}
// Moves a lantern to seat n. b: how bright it is there, near: how far it came.
void perch(int n,inout vec3 p,inout float b,out float near_,out float run){
  float luck=fract(float(n)*.754877),k=fract(float(n)*.618034);
  int j=n%20,m=n/20,i;
  if(j<8)i=${at.flight}+(m*8+j)%40;
  else if(j<13)i=${at.great}+(m*5+j-8)%96;
  else if(j<17)i=${at.breast}+(m*4+j-13)%143;
  else if(j<18)i=${at.ruff}+m%52;
  else if(j<19)i=${at.horn}+m%10;
  else i=m%2==0?${at.brow}+(m/2)%14:(m/2)%10;
  Quill q=quill(i);
  run=q.run;
  k=mix(q.bare,.97,k);
  float s=(luck<.5?1.:-1.)*blade(k,q.kind)*(luck<.12?.0:.93);
  vec3 across_=normalize(cross(q.face,q.way));
  vec3 seat=q.root+q.way*q.len*k+across_*s*q.wide+q.face*(.1*q.len*k*k+.03);
  seat=seated(seat,headed(q.kind));
  near_=smoothstep(0.,1.,sat(2.1*owl.x-.1-.95*mix(luck,run,.45)));
  seat+=.012*sin(vec3(1.7,2.1,1.3)*clock+float(n));
  p=mix(p,seat,near_);
  // They come in on an arc.
  float off=sin(pi*near_),round_=5.*near_+tau*fract(luck*13.7);
  p+=off*vec3(1.5*cos(round_),.4+1.3*luck,1.1*sin(round_));
  float still_=(q.kind==1?mix(.06,.12,owl.y)*(.5+.7*k):q.kind==3?.11:.1)*(.5+4.*sq(sq(luck)));
  still_*=.7+.3*sin(1.3*clock+40.*luck);
  b=mix(b,2.*still_+.3*pulse(run),near_)+.05*off;
}
// The meadow holds its breath, and the stroke rolls out through it.
float hushed(float b,vec3 p){
  return b*(1.-.8*stir.w)+.6*bell((distance(p.xz,roost.xz)-stir.x)*.3)*stir.y;
}
`;

// One feather on its own.
const plumeVertex = /* glsl */ `
${stageGLSL}
${owlGLSL}
attribute float own;
varying vec2 st;
varying vec3 facing;
varying vec4 trait; // length, width, run, how much of it is there
flat varying int kind;
flat varying float luck;
void main(){
  int i=int(own+.5);
  Quill q=quill(i);
  float u=position.y,h=hash21(vec2(own,2.3));
  // It grows from its root when the lights are there, and shrinks when they go.
  float here=smoothstep(0.,1.,sat(3.7*owl.x-1.95-.65*homing(q.kind==3?.25+.35*h:mix(h,q.run,.6),q.kind)));
  float L=q.len;
  q.len*=here;q.wide*=min(1.,1.6*here);
  vec3 across_=normalize(cross(q.face,q.way));
  float bend=.1+.05*sin(.8*clock+7.*h);
  vec3 p=q.root+q.way*q.len*u+across_*position.x*q.wide+q.face*(bend*q.len*u*u-.03*position.x*position.x);
  // On the wind that its own wings make, the tips tremble.
  p+=q.face*.05*u*u*q.len*sin(9.*clock+5.*own)*abs(stir.z);
  p=seated(p,headed(q.kind));
  st=vec2(position.x,u);
  facing=q.face;
  trait=vec4(L,q.wide,q.run,here);
  kind=q.kind;luck=h;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const plumeFragment = /* glsl */ `
${stageGLSL}
${owlGLSL}
varying vec2 st;
varying vec3 facing;
varying vec4 trait;
flat varying int kind;
flat varying float luck;
void main(){
  float u=st.y,s=abs(st.x),L=trait.x,W=trait.y;
  // The vane is split here and there, and worn at the tip.
  float slant=u*L-s*W*(kind==3?.8:1.15),split=noise(vec2(slant*9.+luck*50.,luck*31.));
  float w=blade(u,kind)*(1.-(kind==1?.2:.24)*smoothstep(.74,.82,split)*smoothstep(.15,.7,u));
  w*=1.-.22*noise(vec2(slant*60.,luck*9.+step(0.,st.x)*5.))*smoothstep(.4,1.,u);
  float px=fwidth(st.x)+1e-4;
  float a=smoothstep(px,-px,s-w)*smoothstep(.3,.5,trait.w);
  // The rags of the tail end in nothing.
  if(kind==0)a*=smoothstep(1.,.45,u);
  if(a<.004)discard;
  // Rows of lights along the barbs.
  vec2 g=vec2(slant/.056,s*W/.047),dg=fwidth(g);
  vec2 c=floor(g),o=g-c-.5;
  float r=hash21(c+luck*91.+step(0.,st.x)*37.);
  o+=.35*(vec2(r,fract(r*17.3))-.5);
  float fine=smoothstep(.75,.3,max(dg.x,dg.y));
  float bead=mix(.2,exp(-dot(o,o)*13.),fine)*(.2+4.2*sq(sq(r)))*(.7+.3*sin(clock*(.6+1.3*r)+40.*r));
  // Barred like bark.
  float bars=smoothstep(-.35,.45,sin((u*L+s*s*W*.5)*(kind==1?13.:kind==2?17.:22.)+4.*luck+1.6*noise(vec2(slant*7.,luck*20.))));
  float quill_=bell(s*W/.011)*smoothstep(1.,.5,u);
  float rim=smoothstep(.34,.0,(w-s)*W/.06);
  // It lies under the one above, and round the body the light falls off.
  float deep=smoothstep(.0,.62,u);
  vec3 n=normalize(facing);
  float shape=.2+.95*sat(dot(n,normalize(vec3(.42,.1,.8))));
  shape*=shape;
  // Pale down the middle of the breast, like bark in moonlight; the foot is lost in the dark.
  if(kind==3)shape*=(.35+1.1*smoothstep(.75,.0,abs(n.x)))*smoothstep(-.75,.55,n.y+.2*(luck-.5));
  float run=pulse(trait.z+.12*u);
  float lit=kind==1?mix(.5,.62,owl.y)*(.6+.5*u):kind==6?.75:kind==5?.75:kind==7?1.15:1.15;
  vec3 ink=mix(dye[0]*vec3(.52,.52,.62),dye[1]*vec3(.95,.72,.45),kind==1?.35+.6*u:kind==2?.5:kind==3?.25+.35*u:.55);
  vec3 col=mix(vec3(.0035,.007,.008),vec3(.011,.018,.014),bars*deep);
  float glow=bead*(.14+.86*bars)*1.05+quill_*.16+rim*.05;
  col+=ink*glow*deep*shape*lit*(2.4+4.*run);
  col+=ink*.03*bars*deep*shape;
  // The coals of the eyes shine on what is around them.
  if(kind==6)col+=vec3(1.,.3,.05)*poise.z*(.1+.9*bead)*.22*smoothstep(.9,.0,u);
  if(kind==7)col+=vec3(1.,.32,.06)*poise.z*.07*rim;
  gl_FragColor=vec4(col*a,a);
}
`;
// Eyes and beak, in one plane in front of the face.
const faceVertex = /* glsl */ `
${stageGLSL}
${owlGLSL}
varying vec2 st;
varying float here;
void main(){
  st=vec2(position.x*1.1,3.66+position.y*.72);
  here=smoothstep(mix(.56,.72,owl.w),mix(.76,.82,owl.w),owl.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(seated(vec3(st,.62),1.),1.);
}
`;
const faceFragment = /* glsl */ `
${stageGLSL}
${owlGLSL}
uniform vec3 airs[5];
varying vec2 st;
varying float here;
void main(){
  vec3 airs_=airs[2];
  vec2 e=vec2(abs(st.x)-.46,st.y-3.72);
  float r=length(e),a=atan(e.y,e.x),side=step(0.,st.x),R=.262,px=fwidth(st.y);
  float ball=smoothstep(R+px,R-px,r+R*1.1*(1.-here));
  // The lids come down from outside to the beak. Never quite shut.
  float over=mix(-.09,.165,poise.z)+.3*e.x-.5*e.x*e.x,under=mix(-.1,-.4,poise.z)+.2*(1.-poise.z)*e.x+.5*e.x*e.x;
  float gap=smoothstep(-px,px,over-e.y)*smoothstep(-px,px,e.y-under);
  // A ring of embers with cracks in it, and a hole.
  float fibre=noise(vec2(a*11.+side*9.,r*7.))*.6+.4*noise(vec2(a*31.,r*19.+side*3.));
  float wide=mix(.07,.165,smoothstep(.1,1.,owl.w))+.008*sin(.9*clock);
  float iris=smoothstep(wide-.006,wide+.03,r+.02*(fibre-.5));
  vec3 burn=mix(vec3(1.25,.72,.17),vec3(.5,.1,.01),smoothstep(wide,R*.96,r+.09*(fibre-.5)));
  burn*=(.25+1.2*fibre*fibre*1.5)*smoothstep(R,R*.8,r);
  // The brow hangs over it: the top lies in shadow, the bottom burns.
  burn*=.16+1.05*smoothstep(.17,-.2,e.y-.05*sin(a*7.));
  vec3 col=vec3(.002)+burn*iris*(.22+.68*owl.w)*(1.+.35*punch.x);
  // The valley, very small, in the dark of it.
  col+=airs_*.22*smoothstep(.13,.0,abs(r-.13))*smoothstep(-.02,.1,e.y)*(.4+.6*fibre)*owl.w;
  // The lids are feathered too, and a few lights sit on them.
  vec2 g=vec2(a*13.+floor(r/.03)*.37,r/.03),o=fract(g)-.5;
  float lone=hash21(floor(g)+side*17.);
  vec3 lid=dye[0]*exp(-dot(o,o)*14.)*(.05+1.1*sq(sq(lone)))*(.7+.3*sin(2.*clock+40.*lone))*smoothstep(.03,.1,abs(over-e.y));
  col=mix(vec3(.004,.006,.006)+lid+vec3(.03,.012,.004)*poise.z*smoothstep(.1,.0,abs(over-e.y)),col,gap);
  float alpha=ball;
  // The hook of the beak.
  float down=(3.64-st.y)/.62,hook=.125*pow(sat(1.-down),.55)*smoothstep(-.06,.08,down);
  float beak=smoothstep(px,-px,abs(st.x)-hook*here);
  float ridge=exp(-abs(st.x)*38.),edge=smoothstep(.035,.0,hook-abs(st.x));
  vec3 horn=vec3(.012,.013,.012)+dye[1]*vec3(.8,.55,.3)*(.22*ridge*smoothstep(1.,.2,down)+.10*edge*down);
  horn+=vec3(.5,.13,.02)*.10*poise.z*edge*(1.-down);
  col=mix(col,horn,beak);
  alpha=max(alpha,beak);
  vec3 halo=vec3(1.,.28,.04)*(.02*exp(-9.*max(0.,r-R)))*poise.z*(1.-alpha)*(1.-smoothstep(.45,.7,r));
  gl_FragColor=vec4(col*alpha+halo*here,alpha);
}
`;

export class Owl {
  constructor(w, hand, still, seed = 0) {
    Object.assign(this, { w, still, x: -1.9 * hand, z: -13.5, struck: w.foresight.struck, since: 9 });
    // there, wings, crouch, eyes, lift, size, ring, its strength, wing beat, hush,
    // tilt of the head, hand drawn in, lids
    this.now = new Float32Array(13);
    this.now[5] = 1;
    this.last = this.now.slice();
    this.hand = hand;
    // Its wings go the way of a recorded bird's, painted by the wing network.
    this.beat = new BeatShape(wingbeats(w), 'dove', seed);
    for (const key of ['owl', 'roost', 'stir', 'poise']) w.uniforms[key] = uniform([0, 0, 0, 0]);
  }
  // Its feathers: a mesh of their own, there only while the owl is.
  build() {
    const { w } = this;
    const blend = {
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    };
    const plume = shader(w.uniforms, plumeVertex, plumeFragment, blend),
      strip = [],
      index = [],
      steps = 7;
    for (let k = 0; k <= steps; k++) for (const s of [-1, 0, 1]) strip.push(s, k / steps, 0);
    for (let k = 0; k < steps; k++)
      for (const s of [0, 1]) {
        const v = 3 * k + s;
        index.push(v, v + 1, v + 3, v + 1, v + 4, v + 3);
      }
    const feathers = (from, to) => {
      const g = billboards(to - from, { own: [Array.from({ length: to - from }, (_, i) => from + i), 1] });
      g.setAttribute('position', new T.Float32BufferAttribute(strip, 3));
      g.setIndex(index);
      return g;
    };
    this.parts = [
      noCull(feathers(0, at.brow), plume, 11.2),
      noCull(new T.PlaneGeometry(2, 2), shader(w.uniforms, faceVertex, faceFragment, blend), 11.4),
      noCull(feathers(at.brow, count), plume, 11.6),
    ];
    // And lights that nobody had seen before: they rise out of the grass around
    // the pond, circle in, and each finds a barb of its own.
    this.sparks = scatter(
      w,
      woken,
      /* glsl */ `
      float r=hash21(vec2(id,5.7)),s=hash21(vec2(id,2.9)),b=0.,there,run;
      p=vec3(roost.x+(r-.5)*17.,.3+.8*s*s,roost.z+(fract(s*7.3)-.4)*9.);
      perch(idx+${settled},p,b,there,run);
      paint=mix(dye[0],dye[1],sat(.15+.7*run+.5*(s-.5)))*(.3+5.*b);
      size=(.075+.06*sq(sq(s)))*(.6+.5*min(b,1.5));
      alpha=smoothstep(0.,.12,there)*(.1+b);
    `,
      {
        order: 12,
        code: owlGLSL,
        fragment: /* glsl */ `
        float r2=dot(st,st);
        gl_FragColor=vec4(paint*(exp(-r2*40.)*1.6+.14*exp(-r2*6.))*alpha*smoothstep(1.,.7,r2),1.);
      `,
      },
    );
    this.parts.push(this.sparks);
    for (const m of this.parts) {
      m.layers.enable(1);
      m.visible = false;
      if (m !== this.sparks) w.scene.add(m);
    }
  }
  get here() {
    return this.now[0];
  }
  // What it gives to the bank, the pond and whoever stands there.
  get lamp() {
    const [here, wings, , , , , , ring] = this.now;
    return here * (1.3 + 0.5 * wings + 0.8 * ring);
  }
  // The camera comes a little earlier than the owl.
  get near() {
    return this.since < 3.7 || (this.free && this.w.foresight.until < 7.5);
  }
  // free: nobody else is on the stage. True on the stroke.
  step(dt, free) {
    const { now, still } = this,
      f = this.w.foresight;
    this.last.set(now);
    this.since += dt;
    this.free = free;
    let hit = false;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (now[0] > 0.5) {
        this.since = 0;
        hit = !still;
      }
    }
    const { since } = this,
      wait = free && since > 3.6 ? clamp(1 - f.until / 6) : 0,
      awake = since < 3.6;
    // Known before: the same owl, and it has grown.
    if (now[0] < 0.02 && wait) now[5] = 1 + 0.05 * Math.min(3, f.times);
    const to = (i, goal, rate) => (now[i] = mix(now[i], goal, -Math.expm1(-dt * rate)));
    const slow = still ? 0.25 : 1;
    to(0, since < 2.5 ? 1 : smooth(0, 0.68, wait), since < 2.5 ? 9 : wait ? 2.6 : 0.42 + 1.3 * (1 - now[0]) ** 2);
    // The last of them are home.
    if (now[0] < (wait || since < 2.5 ? 0.001 : 0.045)) now[0] = 0;
    to(1, awake ? (still ? 0.6 : 1) : 0, awake ? 4 * slow * smooth(-0.1, 0.4, since) : 2.5);
    to(2, still ? 0 : smooth(0.6, 1, wait), since < 1 ? 5 : 9);
    to(3, +awake, awake ? 7 * slow : 3);
    to(4, awake && !still ? 1.3 * smooth(1.6, 3.4, since) : 0, 4);
    now[6] = Math.min(60, 14 * since);
    now[7] = still ? 0 : Math.exp(-1.1 * since) * smooth(0, 0.55, since) * now[0];
    // One deep beat of the wings carries it up.
    const phase = still ? 0 : clamp((since - 1.45) / 1.9);
    now[8] = since < 3.6 ? 0.42 * (this.beat.stroke(phase) - this.beat.stroke(0)) : 0;
    const drawn = (p) => this.beat.beat.read(p)[6];
    now[11] = since < 3.6 ? 0.5 * clamp(drawn(0) - drawn(phase)) : 0;
    // The meadow never blinks at full strength around the owl.
    to(9, this.near ? 0.3 + 0.7 * smooth(0.25, 0.85, wait) : 0, wait ? 6 : 1.4);
    if (now[9] < 0.001) now[9] = 0;
    // It hears something: slowly the head goes over to one side.
    to(10, still || awake ? 0 : -0.42 * this.hand * smooth(0.55, 0.95, wait), awake ? 6 : 3);
    to(12, awake ? 1 : 0.3 * smooth(0.45, 0.75, wait), awake ? 9 * slow : 4);
    return hit;
  }
  draw(fraction) {
    const v = this.now.map((x, i) => mix(this.last[i], x, fraction)),
      u = this.w.uniforms;
    if (this.now[6] < this.last[6]) v[6] = this.now[6];
    u.owl.value = [v[0], v[1], v[2], v[3]];
    u.roost.value = [this.x, 1.05 + v[4], this.z, 1.22 * v[5]];
    u.stir.value = [v[6], v[7], v[8], v[9]];
    // Towards the one who looks at it.
    u.poise.value = [v[10], v[11], v[12], this.hand * (0.05 - 0.17 * (1 - v[1])) + 0.08 * Math.sin(0.5 * this.w.time)];
    for (const m of this.parts ?? []) m.visible = v[0] > (m === this.sparks ? 0.045 : 0.5);
    return v[9];
  }
}
