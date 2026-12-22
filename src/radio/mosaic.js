import * as T from 'three';
import { uniform, color } from '../world.js';
import { mix, smooth, clamp } from '../random.js';
import { studio, backdrop } from './stage.js';
import { omens } from './dream.js';
import { onGlass } from './subject.js';
import { Cartoons, across } from './cartoons.js';

// Six gems for the faces of the stones, two for the backs that make a figure, and the
// metal between them.
const caskets = [
  {
    dye: [0x1f8f96, 0x1b2f7d, 0xe8b04a],
    gems: [0x0d2a7a, 0x0f6f78, 0x123f9c, 0x0a4a55, 0x2a1c6a, 0x1a86a0],
    figure: [0xffd9a0, 0xe8552f],
    metal: 0xe9b35c,
  },
  {
    dye: [0xb0243c, 0x4a1450, 0xf0c070],
    gems: [0x6a0f26, 0x8f1d2f, 0x3d0f45, 0x701a4a, 0x4a0a18, 0xa03a2c],
    figure: [0xf4ecd4, 0x2fb5a8],
    metal: 0xe6b468,
  },
  {
    dye: [0x1f8a5a, 0x0d3d4a, 0xf0c86a],
    gems: [0x0a4a34, 0x10694a, 0x0a3346, 0x2a7a3c, 0x063027, 0x1c7f74],
    figure: [0xfff0d0, 0xe0503c],
    metal: 0xe2b04e,
  },
  {
    dye: [0x6a46b8, 0x1d2f7a, 0xf2b7a0],
    gems: [0x2c1a6e, 0x4a2a8c, 0x182a72, 0x6a2f86, 0x1b1748, 0x2f57a8],
    figure: [0xffe0c4, 0x35c0b0],
    metal: 0xdcae7e,
  },
];

const cast = ['swana', 'tuskc', 'moth', 'catb', 'greatfish', 'dolphin', 'songbird'];

const patternGLSL = /* glsl */ `
const float gold_=1.61803398875;
uniform float passage,opening;
uniform vec4 omen,actor,growth,lean_;
uniform vec4 waves[4];
uniform vec3 gems[6],backs[2],metal;
uniform sampler2D cartoons;
float side(vec2 p,vec2 a,vec2 b){vec2 u=b-a,v=p-a;return u.x*v.y-u.y*v.x;}
// Half a Penrose rhomb with its apex at A. One step cuts it into smaller halves,
// so every stone holds the whole pattern again.
struct Half{vec2 A,B,C;bool wide;};
Half cut(Half t,vec2 p){
  if(!t.wide){
    vec2 P=t.A+(t.B-t.A)/gold_;
    if(side(p,t.C,P)*side(t.B,t.C,P)>0.)return Half(t.C,P,t.B,false);
    return Half(P,t.C,t.A,true);
  }
  vec2 Q=t.B+(t.A-t.B)/gold_,R=t.B+(t.C-t.B)/gold_;
  if(side(p,R,t.A)*side(t.C,R,t.A)>0.)return Half(R,t.C,t.A,true);
  if(side(p,Q,R)*side(t.B,Q,R)>0.)return Half(Q,R,t.B,true);
  return Half(R,Q,t.A,false);
}
struct Stone{
  vec2 mid;   // its middle, in the folded pattern
  float edge; // distance to the middle of the nearest strap
  float kind; // 0 round a corner, 1 in the middle of a rhomb
  float over; // 1 where the strap lies on top
  float knot; // distance along the strap to where two of them cross
};
// Straps start in the middle of every side of a rhomb and lean by the same angle,
// which is the old recipe for stars of five and ten points.
Stone stone(Half t,vec2 p,float size,float mirror){
  vec2 V=dot(p-t.B,p-t.B)<dot(p-t.C,p-t.C)?t.B:t.C;
  vec2 M=.5*(t.A+V),O=.5*(t.B+t.C),u=normalize(V-t.A),n=vec2(-u.y,u.x);
  float turned=1.;
  if(dot(n,O-M)<0.){n=-n;turned=-1.;}
  vec2 q=vec2(dot(p-M,u),dot(p-M,n))/size;
  float c=cos(opening),s=sin(opening);
  float a=q.x*s+q.y*c,b=-q.x*s+q.y*c;
  float ra=-q.x*c+q.y*s,rb=q.x*c+q.y*s;
  float da=ra>0.?abs(a):length(q),db=rb>0.?abs(b):length(q);
  Stone r;
  r.edge=min(da,db);
  r.kind=a<0.||b<0.?0.:1.;
  r.mid=a<0.?t.A:b<0.?V:O;
  bool first=da<db;
  r.over=(first==(turned*mirror>0.))?1.:0.;
  r.knot=first?ra:rb;
  return r;
}
float figure(vec2 c){
  if(actor.w<=0.)return -1.;
  vec2 q=c-lean_.xy;
  // It flies, swims or breathes, whatever it is.
  float beat_=lean_.z;
  q.y-=beat_*.14*abs(q.x)*abs(q.x);
  q.x*=1.+.1*beat_;
  q=turn(lean_.w)*q;
  vec2 uv=vec2(q.x*actor.z/1.3,q.y)/.86*.5+.5;
  if(min(uv.x,uv.y)<.01||max(uv.x,uv.y)>.99)return -1.;
  vec2 at=(vec2(mod(actor.x,${across}.),floor(actor.x/${across}.))+uv)/${across}.;
  float d=(texture2D(cartoons,at).r-.502)*.2;
  return min(d,actor.y-length(c-lean_.xy)*.8);
}
// How far a stone has turned over, in half turns, and what it shows.
vec2 turning(vec2 c,float h){
  float face=smoothstep(-.012,.012,figure(c));
  float spin=0.;
  for(int i=0;i<4;i++){
    float x=waves[i].z-length(c-waves[i].xy)-.12*h;
    spin+=step(1.-waves[i].w,fract(h*7.31+float(i)*.37))*smoothstep(0.,.42,x)*step(x,.42);
  }
  return vec2(face+2.*spin,face);
}
`;

const jewelGLSL = /* glsl */ `
vec3 sun(){return normalize(vec3(.75*sin(.31*swift+.8),.55*cos(.23*swift),.62));}
// Two cuts turn the pattern by a tenth. Undo that, and a stone has the same name
// before and after the floor has grown by one step.
vec2 name_(vec2 mid,float level){
  return level<.5?mid:vec2(dot(mid,vec2(.80901699,.58778525)),dot(mid,vec2(.58778525,-.80901699)));
}
float dice(Stone s,float size,float level){return fract(dot(name_(s.mid,level)/size,vec2(.37,.61))+.31*s.kind+.0173);}
// size: one side of a rhomb. level: odd where the pattern is turned.
vec3 jewel(vec2 p,vec2 world,mat2 out_,Half t,Half above,float size,float mirror,float level,float px,float lamp){
  Stone s=stone(t,p,size,mirror);
  // The colour comes from the same pattern four sizes up, drawn with these stones.
  Stone up=stone(above,s.mid,size*6.854101966,mirror);
  vec2 c=out_*s.mid;
  float h=dice(s,size,level);
  vec2 turned=turning(c,h);
  float angle=turned.x*pi,flat_=cos(angle);
  float edge=s.edge;
  bool gap=false;
  vec2 axis=vec2(cos(h*tau),sin(h*tau));
  float lit=1.;
  if(abs(flat_)<.995){
    // Look for the same stone where this point was before it turned.
    vec2 d=world-c,across=vec2(-axis.y,axis.x);
    float stretch=1./max(.08,abs(flat_));
    vec2 q=c+axis*dot(d,axis)+across*dot(d,across)*stretch;
    vec2 folded=s.mid+transpose(out_)*(q-c);
    Stone r=stone(t,folded,size,mirror);
    float away=length(q-c)/size;
    edge=min(s.edge,s.edge-(stretch-1.)*abs(dot(d,across))/size*.55);
    gap=edge<.05;
    lit=.35+.65*abs(flat_)+.5*sin(angle)*dot(axis,vec2(.6,.8));
  }
  float back=fract(turned.x*.5+.25)>.5?1.:0.;
  float strap=.062,soft=px/size;
  // Light on the stone: a dome, a bevel by the strap, and its own small tilt.
  vec3 l=sun();
  vec2 from=(world-c)/size;
  vec2 tilt=.34*vec2(sin(h*91.),cos(h*57.));
  float bevel=smoothstep(.2,.07,edge);
  vec2 way=normalize(from+1e-4);
  vec3 n=normalize(vec3(.55*from+tilt+way*.75*bevel,1.));
  float g=fract(dot(name_(up.mid,level)/size,vec2(.0637,.0929))+.21*up.kind+.0173);
  int pick=int(floor(g*2.99)+3.*up.kind);
  vec3 own=gems[pick]*mix(.75,1.25,h);
  own=mix(own,gems[int(mod(float(pick)+1.+floor(h*2.),6.))],.55*step(.8,fract(h*5.7)));
  // Stones on a strap of the larger pattern are pale, and draw it.
  float drawn=smoothstep(.052,.04,up.edge);
  own=mix(own,metal*metal*(.45+.4*h),drawn);
  float inside=figure(c);
  vec3 body=mix(backs[0]*(.36+.3*h),mix(metal*metal,backs[1],.35)*(.6+.3*h),drawn);
  body=mix(body,backs[1]*.3,smoothstep(.046,.04,inside)*step(inside,.09));
  vec3 other=turned.y>.5?mix(backs[1]*.75,body,smoothstep(.012,.024,inside)):own*2.+metal*.12;
  vec3 hue=mix(own,other,back);
  float sheen=pow(sat(dot(n,normalize(l+vec3(0.,0.,1.)))),70.);
  float deep=.2+.95*sat(dot(n,l));
  // Rays inside the glass, one for each point of the star.
  float rays=.5+.5*cos(10.*atan(from.y,from.x)+h*4.);
  vec3 col=hue*(deep*(.75+.5*rays*smoothstep(.0,.35,length(from)))+.45*exp(-7.*dot(from,from)));
  col+=hue*hue*lamp*1.6+sheen*mix(vec3(1.,.93,.8),hue,.5)*(.4+1.2*glintHit.z+1.1*drawn*(1.-back));
  col*=lit*mix(1.-.5*actor.w*smoothstep(0.,1.,actor.y),1.15,turned.y);
  if(gap)col=vec3(.004,.003,.006);
  col*=smoothstep(strap,strap+.05,s.edge)*.7+.3;
  // Straps: round wire that goes over and under.
  float x=s.edge/strap;
  float wire=smoothstep(strap+soft,strap-soft,s.edge);
  float round_=sqrt(max(0.,1.-x*x));
  float under=(1.-s.over)*smoothstep(.2,.07,s.knot);
  vec3 gilt=metal*(.16+.62*round_*round_+.5*pow(round_,8.)*sat(.5+.9*dot(normalize(world+.3*l.xy),l.xy)));
  gilt*=1.-.72*under;
  gilt*=.8+.35*lamp;
  // When the floor is laid anew, every stone drops into its place.
  float born=sat((growth.x-length(c)-.1*h)*9.);
  col=mix(col,gilt,wire)+metal*2.2*growth.y*born*(1.-born);
  return mix(vec3(.005,.004,.009),col,smoothstep(.0,.6,born)*smoothstep(1.-born-.02,1.-born+.05,s.edge*3.+step(.999,born)));
}
vec3 sky(vec3 ray,vec2 xy){
  // The floor leans a little, so that the light runs over it.
  vec2 p=xy*(1.06)/(1.+dot(xy,lens.xy*vec2(.05,.07)+.05*vec2(sin(.17*swift),cos(.13*swift))));
  float r=length(p);
  float spin=-.62831853*passage;
  mat2 whirl=turn(spin);
  vec2 q=whirl*p;
  // One wedge of ten.
  float a=atan(q.y,q.x)+pi,wedge=.62831853;
  float k=floor(a/wedge),b=a-k*wedge;
  float mirror=mod(k,2.)<.5?1.:-1.;
  if(mirror<0.)b=wedge-b;
  float base=(k+(mirror<0.?1.:0.))*wedge-pi;
  vec2 f=r*vec2(cos(b),sin(b));
  // Folded to unfolded, and out of the whirl.
  mat2 back=mat2(cos(base),sin(base),-sin(base)*mirror,cos(base)*mirror);
  mat2 out_=transpose(whirl)*back;
  float zoom=pow(gold_,2.*passage),size=.128*zoom;
  float big=size*46.9787137637;
  Half t=Half(vec2(big,0.),big*gold_*vec2(.80901699,.58778525),vec2(0.),true);
  Half above=t;
  for(int i=0;i<8;i++){if(i==4)above=t;t=cut(t,f);}
  float px=1.5*length(vec2(length(dFdx(p)),length(dFdy(p))));
  vec4 slow=fieldAt(neuralA,field1,16,p*.9+salt+.06*swift);
  vec4 fine=fieldAt(neuralB,field2,8,p*1.7-.08*swift);
  float lamp=.18+.2*slow.x+.35*lightBand(int(6.+5.9*sin(2.1*r-.4*swift+fine.x)))*bell(1.2*r)+.25*lightLevel.x*bell(1.6*r);
  lamp=max(0.,lamp);
  // Every stone falls into a small copy of the floor, each in its own time. Along
  // the outline of a figure they are always one size smaller.
  vec3 c=vec3(0.);
  float left=1.;
  for(int i=0;i<3;i++){
    float level=float(i);
    Stone s=stone(t,f,size,mirror);
    float ripe=smoothstep(0.,.03,passage-.2-.7*dice(s,size,mod(level,2.)));
    float near=smoothstep(.075,.05,abs(figure(out_*s.mid)))*step(.5,actor.w);
    float split=i==0?max(ripe,near):i==1?ripe*near:0.;
    if(split<.999)c+=left*(1.-split)*jewel(f,p,out_,t,above,size,mirror,mod(level,2.),px,lamp);
    left*=split;
    if(left<.001)break;
    t=cut(cut(t,f),f);
    above=cut(cut(above,f),f);
    size/=gold_*gold_;
  }
  c*=1.-.38*smoothstep(.7,2.1,r);
  c*=.94+.16*movement.x;
  return c*1.5;
}
`;

// A floor of cut stones between gold straps, laid by the rule of five. It has no
// repeat, yet every stone is the same floor again. When the music calls, stones turn
// over, and for a while they are somebody.
export function mosaic(models, seed) {
  const w = studio(models, seed, 'mosaic', { bloom: 0.12, exposure: 0.95 });
  const casket = caskets[Math.floor(w.rng() * caskets.length)];
  w.palette(casket.dye);
  const u = w.uniforms;
  u.gems = uniform(casket.gems.map((c) => color(c)));
  u.backs = uniform(casket.figure.map((c) => color(c)));
  u.metal = uniform(color(casket.metal));
  u.passage = uniform(0);
  u.opening = uniform(1);
  u.actor = uniform(new T.Vector4(0, 0, 1, 0));
  u.lean_ = uniform(new T.Vector4());
  u.growth = uniform(new T.Vector4(9, 0, 0, 0));
  u.waves = uniform(Array.from({ length: 4 }, () => new T.Vector4(0, 0, 9, 0)));
  const from = (seed >>> 2) % cast.length;
  const cartoons = new Cartoons(models, [...cast.slice(from), ...cast.slice(0, from)]);
  u.cartoons = uniform(cartoons.texture);
  w.dispose = () => cartoons.texture.dispose();
  const omen = omens(w, { rest: 38, first: 26, rise: 1, hold: 9, fall: 2 });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  backdrop(w, patternGLSL + jewelGLSL);

  const waves = u.waves.value;
  let bed = 0,
    kick = 0,
    waited = 9,
    age = -2.5,
    turn = 0,
    ring = 9,
    want = 9,
    flash = 0;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response,
      calm = still.matches;
    if (cartoons.wanted.length) cartoons.step();
    const hit = Math.max(0, punch[0] - bed);
    bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
    kick += (hit - kick) * -Math.expm1(-dt * (hit > kick ? 30 : 5));
    waited += dt;
    const beat = hit > 0.12 && waited > (calm ? 1.6 : 0.36);
    for (const v of waves) v.z += dt * (calm ? 0.9 : 1.7);
    const rare = omen.value.y;
    if (beat || waited > (rare >= 0 ? 0.7 : 2.4)) {
      waited = 0;
      const last = waves.pop();
      const s = w.sample(turn++ % 3);
      last.set(
        1.1 * clamp(s[0], -1.2, 1.2),
        0.6 * clamp(s[1], -1.2, 1.2),
        0,
        calm ? 0.12 : 0.2 + 0.4 * clamp(hit * 2),
      );
      waves.unshift(last);
      if (rare >= 0 && want < 2.4) {
        want += 0.24;
        flash = 1;
      }
    }
    if (rare >= 0 && rare < dt * 1.5) {
      want = 0.2;
      ring = Math.min(ring, 2.4);
    }
    if (rare > 8.5 || rare < 0) want = 9;
    ring += (want - ring) * -Math.expm1(-dt * (want > 3 ? 1.6 : want > 0.2 ? 7 : 3));
    flash *= Math.exp(-dt * 3);
    // Somebody looks out of the floor for some seconds, then it is a floor again.
    age += dt * (calm ? 0.8 : 1);
    if (age > 15.5) {
      age = 0;
      u.actor.value.x = (u.actor.value.x + 1) % Math.max(1, cartoons.ready.length);
      u.actor.value.z = w.rng() < 0.5 ? -1 : 1;
    }
    if (!cartoons.ready.length) age = Math.min(age, 0);
  });
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      sway = still.matches ? 0.35 : 1;
    const path = (still.matches ? 0.02 : 0.05) * t + 0.008 * w.movement.travel + u.salt.value;
    u.passage.value =
      MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : path - Math.floor(path);
    u.opening.value = 1.08 + 0.12 * sway * Math.sin(0.21 * t + v[4]) + 0.05 * v[7] + 0.06 * sway * kick;
    const come = smooth(0, 1.6, age),
      go = smooth(9.5, 11, age);
    u.actor.value.y = mix(-0.2, 1.7, come);
    u.actor.value.w = go < 1 && age > 0 ? 1 : 0;
    if (go > 0) u.actor.value.y = mix(1.7, -0.2, go);
    u.lean_.value.set(
      0.16 * Math.sin(0.31 * t),
      0.05 * Math.cos(0.37 * t),
      sway * (Math.sin(2.6 * t) + 1.5 * kick),
      0.08 * sway * Math.sin(0.43 * t),
    );
    u.growth.value.set(ring, flash, 0, 0);
    w.view([0, 0, 4], [0, 0, 0], 42, 1.22);
  });
  w.hero = () => onGlass(w, 0, 0, 0.3, -0.628 * u.passage.value);
  return w;
}
