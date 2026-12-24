import * as T from 'three';
import { scatter, sheet, additive } from './stage.js';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { omens } from './dream.js';
import { horizon } from './foresight.js';
import { large } from './medusa-bigs.js';
import { dragon, headSeats, kindledGLSL, out, wyrm, wyrmGLSL } from './medusa-dragon.js';

// Hundreds of small jellies drift with the large ones. They gather into one
// great jellyfish made of jellyfish; from below its bell is a rose window. Then
// they hang themselves up as a chandelier. A rare peak brings the lantern dragon.
const count = 640;
const DRIFT = 0,
  GREAT = 1,
  LAMPS = 2,
  DRAGON = 3;

const placesGLSL = /* glsl */ `
uniform vec4 act; // from, to, how far, seconds since the last beat
${kindledGLSL}
uniform vec4 bigs[${large}]; // the large bells: middle and size
// Small ones are carried round a large bell and the arms under it, never through.
vec3 rounded(vec3 at){
  for(int i=0;i<${large};i++){
    vec4 b=bigs[i];
    if(b.w<=.01)continue;
    float below=clamp(at.y-b.y,-1.9*b.w,.25*b.w);
    vec3 d=at-b.xyz-vec3(0.,below,0.);
    float room=(1.2*b.w+.25)*(1.+.3*min(0.,below/b.w+.2)),far=length(d);
    if(far<2.*room){
      vec3 way=normalize(d+vec3(0.,0.,.12*room));
      at+=way*(room+far*far/(4.*room)-far);
    }
  }
  return at;
}
uniform vec4 beast; // drawn in, the pulse of the great bell, turn, growth
${wyrmGLSL}
// flow: where its tentacles are carried. shade: less on the far side.
struct Seat{vec3 at;vec3 up;float size;float glow;vec3 tint;vec3 flow;float shade;};
const float golden=2.39996323;
vec3 drifting(float n,vec4 a,vec4 b){
  float k=fract(n*.61803+.0085*swift);
  float r=3.2+9.*sqrt(fract(n*.75488));
  float t=n*golden+.05*swift+.5*sin(.11*swift+n);
  // A loose, slow whirl, so that everybody is already on the way somewhere.
  float z=-5.5+r*.62*sin(t)+.8*a.z;
  // The whirl is taller the further off it is, so that none turns up or goes
  // within the picture.
  vec3 home=vec3(r*cos(t)+.9*a.x,(2.*k-1.)*((9.4-z)*.375+1.3)+.5*b.y,z);
  return home;
}
// How fast drifting() carries it, for it to point its bell that way.
vec3 bound(float n){
  float r=3.2+9.*sqrt(fract(n*.75488));
  float t=n*golden+.05*swift+.5*sin(.11*swift+n);
  return vec3(-r*sin(t),0.,.62*r*cos(t))*(.05+.055*cos(.11*swift+n))+vec3(0.,.119,0.);
}
// Before a moment they all swim into one great flower behind the large one,
// every jelly a seed of it, and wind it tighter. The bell of the great jelly
// has the same spiral, so on the stroke the flower can close into it.
const vec3 heart=vec3(0.,.55,-3.6);
Seat flower(float n,Seat s){
  float u=(n+.5)/${count}.,luck=fract(n*.8191725);
  float near=smoothstep(0.,1.,sat(3.*beast.x-.86*fract(n*.5698)));
  if(near<=0.)return s;
  float wound=sat(2.*beast.x-1.),burst=foretold.y;
  float ph=golden*n+beast.z+1.1*wound*(1.-u);
  float r=(1.05+4.35*sqrt(u))*(1.08-.2*wound*wound)*(1.+.62*burst*(.35+u));
  vec3 ahead=normalize(cameraPosition-heart),side=normalize(cross(vec3(0.,1.,0.),ahead)),top=cross(ahead,side);
  vec3 out_=side*cos(ph)+top*sin(ph);
  // A shallow bowl that opens towards us.
  vec3 at_=heart+out_*r+ahead*(.075*r*r*(1.-.5*wound)+1.7*burst*u);
  // Rings of light run inwards, faster and faster.
  float beatIn=fract(3.*wound*wound),ring=bell(6.5*(sqrt(u)-1.+beatIn))*smoothstep(0.,.2,beatIn)*falloff(beatIn)*(1.-step(1.,wound))*(1.-burst);
  float petal=mod(n,13.)/13.;
  Seat f;
  f.at=at_;
  f.up=normalize(ahead+.55*out_*(1.-wound)+.25*out_);
  f.size=mix(.1,.185,sqrt(u))*(1.+.16*ring);
  f.glow=(.34+.3*lightBand(int(n)))*(1.-.45*manner.y)+.6*ring+.3*burst;
  f.tint=mix(mix(dye[1],dye[0]+.05,smoothstep(.1,.8,u)),dye[2]*1.2,sat(.85*step(petal,.2)+.35*ring));
  f.flow=out_*(.3+.8*wound);
  f.shade=1.;
  s.at=mix(s.at,f.at,near);
  // They swim in on a curve and turn to face us only when they are there.
  s.at.xy+=.9*sin(pi*near)*(luck-.5)*vec2(-out_.y,out_.x);
  s.up=normalize(mix(s.up,f.up,near));
  s.size=mix(s.size,f.size,near);
  s.glow=mix(s.glow,f.glow,near);
  s.tint=mix(s.tint,f.tint,near);
  s.flow=f.flow*near;
  return s;
}
// One sees through the near ones to those behind, which are dim.
float farSide(vec3 at_,vec3 out_){return mix(.2,1.,smoothstep(-.45,.3,dot(out_,normalize(cameraPosition-at_))));}
// The great bell: a crown of rings like the seeds of a sunflower.
Seat great(float n){
  Seat s;
  s.flow=vec3(0.);
  float beat0=beast.y;
  float squeeze=.5+.5*sin(beat0);
  if(n<330.){
    float u=(n+.5)/330.;
    float th=acos(1.-1.13*u),ph=golden*n+beast.z;
    float open=1.-.2*squeeze*u*u-.02*punch.x;
    float R=3.25;
    s.at=vec3(R*sin(th)*open*cos(ph),R*.84*cos(th)+.55+.25*squeeze*u,R*sin(th)*open*sin(ph));
    vec3 out_=vec3(sin(th)*cos(ph),cos(th),sin(th)*sin(ph));
    s.up=normalize(out_+vec3(0.,.45,0.));
    s.size=mix(.22,.29,u);
    s.shade=farSide(s.at,out_)*(.45+.75*sq(sat(.5+.5*dot(out_,normalize(vec3(-.42,.82,.4))))));
    s.glow=.55+1.5*bell(5.*(u-1.25*fract(act.w*.9)))*kindled(-1.1)+.9*lightBand(int(u*12.))*u;
    s.tint=mix(dye[0]+.05,dye[1],smoothstep(.0,.75,u));
    s.tint=mix(s.tint,dye[2]*1.3,smoothstep(.86,1.,u));
    return s;
  }
  float m=n-330.;
  if(m<220.){
    // Twenty tentacles, each a string of eleven.
    float strand=mod(m,20.),k=(floor(m/20.)+.5)/11.;
    float ph=tau*strand/20.+beast.z,lag=beat0-1.1-4.2*k;
    float r=3.02*(1.-.2*squeeze)*(1.-.42*k*k)+.34*k*sin(lag)+.25*k*sin(.31*swift+strand);
    s.at=vec3(r*cos(ph+.35*k*sin(.4*swift)),.12-4.5*k-.25*sin(lag)*k,r*sin(ph+.35*k*sin(.4*swift)));
    s.up=normalize(vec3(.4*sin(lag)*cos(ph),1.,.4*sin(lag)*sin(ph)));
    s.size=mix(.24,.11,k);
    s.shade=farSide(s.at,vec3(cos(ph),0.,sin(ph)));
    s.glow=.45+1.6*kindled(-.5)*bell(5.*(k-1.3*act.w+.25))+.4*lightBand(int(strand));
    s.tint=mix(dye[2]*1.25,dye[1],k);
    return s;
  }
  m-=220.;
  float arm=mod(m,5.),k=(floor(m/5.)+.5)/18.;
  float ph=tau*arm/5.-1.4*k+beast.z,r=.55+.35*k*sin(3.*k-beat0);
  s.at=vec3(r*cos(ph),.9-4.2*k,r*sin(ph));
  s.up=normalize(vec3(cos(ph),2.,sin(ph)));
  s.size=.26*(1.-.45*k);
  s.shade=.55;
  s.glow=.5+.8*lightBand(int(arm)+4);
  s.tint=mix(dye[1],dye[2],.5+.5*sin(6.*k));
  return s;
}
// A chandelier: twelve lamps on long arms, six above them, chains of crystal
// from lamp to lamp, and a basket of light below.
const vec3 gold=vec3(1.,.56,.16),flame=vec3(1.,.8,.46),crystal=vec3(.72,.92,1.);
float hangs(){return .5*beast.z+.12*sin(.4*swift);}
// It swings a little from the place where it is hung.
vec3 swung(vec3 p){
  p.y-=9.;
  p.xy=turn(.022*sin(.9*swift))*p.xy;
  p.yz=turn(.018*sin(.7*swift+1.))*p.yz;
  p.y+=9.;
  return p;
}
const vec4 tiers=vec4(3.75,-1.05,2.15,1.15); // radius and height of either
Seat lamps(float n){
  Seat s;
  float spin=hangs();
  s.up=vec3(0.,1.,0.);
  s.glow=.8;
  s.tint=crystal;
  s.flow=vec3(0.);
  if(n<18.){
    float hoop=step(11.5,n),many=mix(12.,6.,hoop),i=n-12.*hoop,ph=tau*(i+.5*hoop)/many+spin;
    vec2 t=mix(tiers.xy,tiers.zw,hoop);
    s.at=vec3(t.x*cos(ph),t.y+.3,t.x*sin(ph));
    s.size=mix(.52,.42,hoop);
    s.glow=.85+.7*lightBands[int(mod(i+4.*hoop,12.))]+.4*kindled(-3.);
    s.tint=flame;
  }else if(n<174.){
    float m=n-18.,hoop=step(107.5,m);
    m-=108.*hoop;
    float many=mix(12.,6.,hoop),each=mix(9.,8.,hoop),part=(m+.5)/each;
    vec2 t=mix(tiers.xy,tiers.zw,hoop);
    float ph=tau*(part+.5*hoop)/many+spin,sag=1.-sq(2.*fract(part)-1.);
    float r=t.x*cos(pi/many)/cos(pi/many*(2.*fract(part)-1.));
    s.at=vec3(r*cos(ph),t.y-.05-.66*sag,r*sin(ph));
    s.size=.085+.05*sag;
    s.glow=.7+1.5*pow(.5+.5*sin(2.3*swift+n*2.1),8.);
  }else if(n<330.){
    // From the crown down to every lamp.
    float m=n-174.,strand=floor(m/13.),k=(mod(m,13.)+.5)/13.;
    float ph=tau*(strand+.0)/12.+spin,r=mix(.3,tiers.x-.1,pow(k,1.5));
    s.at=vec3(r*cos(ph),mix(3.75,tiers.y+.1,1.-pow(1.-k,1.75)),r*sin(ph));
    s.size=.075+.035*k;
    s.glow=.6+1.4*kindled(-.5)*bell(5.*(k-1.4*act.w))+.8*pow(.5+.5*sin(2.*swift+n*1.7),8.);
  }else if(n<384.){
    // A pendant below each lamp.
    float m=n-330.,lamp=floor(m/3.),j=mod(m,3.),hoop=step(11.5,lamp);
    float many=mix(12.,6.,hoop),ph=tau*(lamp-12.*hoop+.5*hoop)/many+spin;
    vec2 t=mix(tiers.xy,tiers.zw,hoop);
    s.at=vec3(t.x*cos(ph),t.y-.32-.24*j,t.x*sin(ph));
    s.size=.08+.045*j;
    s.glow=.9+1.2*lightBand(int(lamp));
  }else if(n<504.){
    // The stem turns like a barley twist, up to where it hangs from.
    float k=(n-384.)/120.,y=-1.6+9.4*k,ph=2.39996*n+spin;
    float body=.13+.42*bell((y+.35)*1.7)+.26*bell((y-1.7)*2.)+.24*bell((y-3.7)*2.6);
    s.at=vec3(body*cos(ph),y,body*sin(ph));
    s.up=normalize(vec3(cos(ph),.9,sin(ph)));
    s.size=.15;
    s.tint=gold;
    s.glow=.8+.9*kindled(-.5)*bell(1.4*(y+2.-7.*act.w));
  }else{
    // The basket: ring below ring, down to the last drop.
    float k=(n-503.5)/76.,ph=2.39996*n-spin;
    float r=1.55*sqrt(max(0.,1.-k*k));
    s.at=vec3(r*cos(ph),-1.75-1.25*k,r*sin(ph));
    s.up=normalize(vec3(.6*cos(ph),1.,.6*sin(ph)));
    s.size=.15;
    s.glow=.9+1.3*lightBand(int(k*12.));
    s.tint=mix(flame,crystal,k);
  }
  s.at=swung(s.at*(1.+beast.w));
  s.size*=1.+beast.w;
  // The far side hangs deeper in the water.
  float deep=dot(s.at-vec3(0.,.3,0.),normalize(vec3(-cameraPosition.x,0.,-cameraPosition.z)));
  s.shade=mix(1.,.3,smoothstep(-2.2,3.6,deep));
  s.tint=mix(s.tint,s.tint*vec3(.35,.7,1.),smoothstep(-1.,3.6,deep));
  return s;
}
Seat dragon(float n){
  Seat s;
  s.shade=1.;
  s.glow=.75;
  s.tint=vec3(1.,.13,.045);
  if(n<${headSeats}.){
    vec4 a=texelFetch(wyrm,ivec2(int(n),2),0),b=texelFetch(wyrm,ivec2(int(n),3),0);
    Bone h=skullBone();
    s.at=fromBone(h,a.xyz);
    s.up=normalize(h.ahead*b.x+h.top*b.y+h.across*b.z);
    s.size=a.w;
    s.flow=-h.ahead*mix(.8,1.8,b.w);
    s.tint=mix(vec3(1.,.2,.06),gold*1.1,b.w);
    s.glow=.6+.7*lightBand(int(n));
  }else if(n<500.){
    float m=n-${headSeats}.,ring=floor(m/8.),lane=mod(m,8.),k=(ring+.5)/49.5;
    float back=.6+k*(bodyLong-.75),g=girthAt(back);
    float ph=tau*(lane+.5*mod(ring,2.))/8.+.196;
    Bone b=boneAt(back);
    vec3 out_=b.top*sin(ph)+b.across*cos(ph);
    s.at=b.at+out_*g*.98;
    // They swim forward and lie over one another like tiles.
    s.up=normalize(out_+.85*b.ahead);
    s.size=.27*pow(1.-k,.62)+.035;
    s.flow=-b.ahead*1.5+.25*out_;
    float belly=smoothstep(-.35,-.8,sin(ph)),spine_=smoothstep(.75,.95,sin(ph));
    s.tint=mix(vec3(1.,.14,.05),gold,belly);
    s.tint=mix(s.tint,vec3(1.,.34,.1),.7*spine_);
    float d=back+hunt.z;
    s.glow=.55+1.1*bell(1.7*(back-9.*act.w))*kindled(-1.4)+.4*lightBand(int(ring))+1.8*hunter.y*exp(-1.6*d*d);
  }else{
    // The rest follow in its wake.
    float i=n-500.,luck=fract(i*.7548),back=1.5+(bodyLong+3.)*fract(i*.56984);
    Bone b=boneAt(min(back,bodyLong));
    float ph=tau*fract(i*.8191)+.3*swift,r=1.+1.9*luck*luck;
    s.at=b.at+(b.top*sin(ph)+b.across*cos(ph))*r-b.ahead*max(0.,back-bodyLong);
    s.up=normalize(b.ahead+.4*sin(ph)*b.top);
    s.size=.1+.12*luck;
    s.flow=-b.ahead;
    s.tint=mix(dye[1],gold,.5);
    s.glow=.5+.8*lightBand(int(i));
  }
  return s;
}
Seat seatOf(int which,float n,Seat home){
  if(which==${GREAT}){
    Seat s=great(n);
    s.at*=1.+beast.w;
    s.size*=1.+beast.w;
    return s;
  }
  if(which==${LAMPS}&&n<580.)return lamps(n);
  if(which==${DRAGON})return dragon(n);
  return home;
}
// The place of one small jelly now, on its way between two pictures.
Seat seated(int i){
  readFields(i*3+5);
  float n=float(i),luck=fract(n*.8191725);
  Seat home;
  home.at=drifting(n,A,B);
  // Bell first the way it is going, a push with each stroke and a glide after.
  vec3 going=bound(n);
  home.up=normalize(going+vec3(.12*sin(.4*swift+n)+.08*C.x,.3,.1*cos(.33*swift+2.*n)));
  home.at+=home.up*.11*sin(3.1*swift+n*2.4-.45);
  home.size=mix(.11,.3,luck*luck);
  home.glow=.35+.75*lightBand(i);
  home.tint=mix(mix(dye[0]*1.2+.08,dye[1],luck),dye[2],step(.82,fract(n*.37)));
  // What it trails hangs back.
  home.flow=-.7*vec3(going.x,0.,going.z);
  home.shade=1.;
  if(beast.x>0.)home=flower(n,home);
  int from=int(act.x),to=int(act.y);
  if(act.z<=0.&&from==0)return home;
  Seat a=seatOf(from,n,home);
  if(act.z<=0.)return a;
  Seat b=seatOf(to,n,home);
  // Out of the flower they fill the next picture seed by seed, from the crown.
  float seeds=to==0?0.:step(.5,beast.x),order=mix(fract(n*.5698+.1*B.x),n/${count}.,seeds);
  float k=smoothstep(0.,1.,sat(act.z*1.7-.7*order));
  Seat s;
  s.at=mix(a.at,b.at,k);
  // They come in on a curve, as swimmers do.
  s.at.xz=turn(mix(1.3*(1.-.5*luck),.55,seeds)*sin(pi*k))*s.at.xz;
  s.at.y+=.6*sin(pi*k)*(luck-.5);
  s.up=normalize(mix(mix(a.up,b.up,k),normalize(b.at-a.at+.001),.75*sin(pi*k)));
  s.size=mix(a.size,b.size,k);
  s.glow=mix(a.glow,b.glow,k)+.1*sin(pi*k);
  s.glow*=1.-.62*seeds*(1.-smoothstep(.75,1.,act.z))*smoothstep(0.,.3,k);
  s.tint=mix(a.tint,b.tint,k);
  s.flow=mix(a.flow,b.flow,k);
  s.shade=mix(a.shade,b.shade,k);
  return s;
}
Seat small(int i){
  Seat s=seated(i);
  s.at=rounded(s.at);
  return s;
}
mat3 around(vec3 up){
  vec3 side=normalize(cross(up,abs(up.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.)));
  return mat3(side,up,cross(side,up));
}
`;

export function* swarm(w) {
  const u = w.uniforms;
  Object.assign(u, {
    act: uniform(new T.Vector4(DRIFT, DRIFT, 0, 9)),
    beast: uniform(new T.Vector4()),
    // The large ones: in the middle of the great bell or not, height, size, gone.
    core: uniform(new T.Vector4(0, 1.1, 1.05, 0)),
    bigs: uniform(Array.from({ length: large }, () => new T.Vector4(0, -99, 0, 0))),
    // How much there is of each picture.
    shown_: uniform(new T.Vector4()),
  });
  omens(w, { rest: 48, first: 20, rise: 4, hold: 18, fall: 4 });
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const lampsFirst = w.design[9] > 0.35;
  const beastly = dragon(w, yield* wyrm(w.design[6] < 0 ? -1 : 1));
  yield;
  // What they do next, and for how many seconds at least.
  const plan = lampsFirst
    ? [DRIFT, LAMPS, GREAT, DRIFT, GREAT, LAMPS]
    : [DRIFT, GREAT, LAMPS, DRIFT, GREAT, LAMPS];
  const stay = { [DRIFT]: 4, [GREAT]: 15, [LAMPS]: 13 };
  const play = {
    from: DRIFT,
    to: DRIFT,
    k: 0,
    span: 4.6,
    left: 18,
    last: 0,
    age: 0,
    turn: 0,
    beat: 9,
    prior: 9,
    hunt: 0,
    called: 0,
    struck: w.foresight.struck,
    near: 0,
    prior_: 0,
    grown: 0,
    growth: 0,
    spin: 0,
    spun: 0,
    whirl: 0,
  };
  // left: how old the last picture was. Cut short, the camera leaves from there.
  const go = (to, span = 4.6, left = 18) => Object.assign(play, { to, span, left, k: 0.0001, last: 0, age: 0 });
  // Which picture came out of which moment, so that it can come back.
  const drawn = new Map();
  w.simulations.push((dt, air) => {
    play.last = play.k;
    play.prior = play.beat;
    play.beat = air.justBeat && play.beat > 1.7 ? 0 : play.beat + dt;
    if (!play.beat) play.prior = 0;
    // While a title hangs beside it a picture and the camera stay as they are.
    if (!w.inscription?.live) play.age += dt;
    play.hunt += dt;
    const f = w.foresight;
    // The player knows the music half a minute ahead. Leave the last picture
    // in time, and begin no new one that could not stand for a while.
    const soon = !still && f.until < horizon + 2.4,
      busy = !still && f.until < horizon + 8;
    play.prior_ = play.near;
    // They are all in their places two seconds before the moment. After it
    // the flower keeps its shape for an instant while it flies apart.
    const wait = clamp(1 - f.until / 6.2),
      pull = soon ? 0.6 * smooth(0, 0.5, wait) + 0.4 * smooth(0.45, 1, wait) : 0;
    // While they swim from it into a picture it stays where it was.
    if (soon || !(play.k > 0 && play.to !== DRIFT))
      play.near = mix(play.near, pull, -Math.expm1(-dt * (pull > play.near ? 12 : 1.7)));
    // It turns ever faster, and what it becomes still has that swing.
    play.spun = play.spin;
    play.whirl = mix(play.whirl, soon ? 2.1 * play.near ** 3 : 0, -Math.expm1(-dt * (soon ? 6 : 0.9)));
    play.spin += play.whirl * dt;
    play.growth = mix(play.growth, play.grown, -Math.expm1(-dt * 1.4));
    // All of them burst out of the flower and into a picture. A passage that
    // comes back brings its own picture back, a size larger.
    if (f.struck !== play.struck) {
      play.struck = f.struck;
      if (!still && play.from === DRIFT && !play.k) {
        let next = f.theme && drawn.get(f.theme);
        if (next) next.times++;
        else {
          while (plan[++play.turn % plan.length] === DRIFT);
          next = { to: plan[play.turn % plan.length], times: 0 };
          if (drawn.size > 200) drawn.clear();
          if (f.theme) drawn.set(f.theme, next);
        }
        play.grown = Math.min(0.26, 0.13 * next.times);
        go(next.to, 1.9 / clamp(f.force, 0.8, 1.2));
        return;
      }
    }
    if (play.k > 0) {
      play.k += dt / (still ? 7 : play.span);
      if (play.k >= 1) Object.assign(play, { from: play.to, k: 0, last: 0, age: 0 });
      return;
    }
    const { y: omen, z: number } = u.omen.value;
    if (omen >= 0 && number !== play.called && !w.inscription?.live) {
      play.called = number;
      play.hunt = 0;
      go(DRAGON);
    } else if (play.from === DRAGON) {
      if (play.hunt > out + 1.4) go(DRIFT);
    } else if (soon) {
      // They let go of the last picture in time to gather for the next.
      if (play.from !== DRIFT) go(DRIFT, clamp(f.until - 2.4, 1.3, 3), play.age);
    } else if (busy) {
      // Wait for it.
    } else if (play.age > stay[play.from] + 3 || (play.age > stay[play.from] && air.justBeat)) {
      go(plan[++play.turn % plan.length]);
    }
  });
  arms(w);
  yield;
  bodies(w);

  const seen = { eye: new T.Vector3(), at: new T.Vector3() };
  const eye = new T.Vector3(),
    at = new T.Vector3(),
    next = new T.Vector3(),
    aim = new T.Vector3();
  const hero = { at: [0, 0.6, 0], radius: 3, turn: 0 };
  let head = [0, 0, 0],
    formed = 0;
  // Where to stand for each picture.
  const stand = (which, age, drift, e, a) => {
    const t = w.time,
      v = w.movement.pose;
    if (which === DRIFT) {
      e.set(...drift.eye);
      a.set(...drift.at);
    } else if (which === GREAT) {
      // From the side first, then from below into the bell.
      const under = still ? 0 : smooth(5, 9, age) * (1 - smooth(14.5, 17.5, age));
      const az = 0.5 * Math.sin(0.13 * t) + 0.3 * v[4];
      const r = mix(12.7, 6.2, under),
        y = mix(-0.6 + 0.6 * v[5], -4.3, under);
      e.set(r * Math.sin(az), y, r * Math.cos(az));
      a.set(0, mix(-0.55, 0.1, under), 0);
    } else if (which === LAMPS) {
      // From below, where the arms open like a flower, up to the lamps.
      const el = still ? -0.22 : mix(-0.5, 0.14, smooth(1, 15, age)) + 0.05 * v[5],
        az = 0.3 * Math.sin(0.17 * t) + (still ? 0 : 0.035 * age),
        far = 11.6;
      e.set(far * Math.cos(el) * Math.sin(az), 0.3 + far * Math.sin(el), far * Math.cos(el) * Math.cos(az));
      a.set(0, 0.5, 0);
    } else {
      e.set(0.12 * head[0] + 0.7 * Math.sin(0.2 * t), 0.3 + 0.12 * head[1], 11.6);
      a.set(0.24 * head[0], 0.1 + 0.2 * head[1], 0.2 * head[2]);
    }
  };
  w.updates.push((time, fraction) => {
    const k = mix(play.last, play.k, fraction),
      beat = play.prior > play.beat ? play.beat : mix(play.prior, play.beat, fraction);
    u.act.value.set(play.from, play.to, k, beat);
    u.beast.value.set(mix(play.prior_, play.near, fraction), 1.9 * w.time, 0.06 * w.time + mix(play.spun, play.spin, fraction), play.growth);
    const part = (which) =>
      k > 0 ? mix(+(play.from === which), +(play.to === which), smooth(0, 1, k)) : +(play.from === which);
    const great = part(GREAT),
      lit = part(LAMPS),
      hunted = part(DRAGON);
    formed = 1 - part(DRIFT);
    u.shown_.value.set(Math.max(formed, smooth(0.1, 0.7, u.beast.value.x)), great, lit, hunted);
    u.core.value.set(great, 1.1, 1.05 * (1 + play.growth), Math.max(lit, hunted));
    // When they part, what they held on to is gone at once.
    const there = play.from === DRAGON && k > 0 ? Math.max(0, 3.2 * hunted - 2.2) : hunted;
    const now = beastly.pose(play.hunt + fraction / 30, there, still);
    head = now.middle;
  });
  return {
    hero,
    // Which pictures stand or are forming.
    get pictures() {
      const now = [play.from, ...(play.k > 0 ? [play.to] : [])];
      return { great: now.includes(GREAT), lamps: now.includes(LAMPS) };
    },
    // How much of the scene is a picture made of small ones.
    get formed() {
      return formed;
    },
    // Nothing is a round subject while a dragon swims.
    get round() {
      return play.from !== DRAGON && play.to !== DRAGON;
    },
    view(drift) {
      const k = play.k;
      stand(play.from, play.age + (k > 0 ? play.left : 0), drift, seen.eye, seen.at);
      eye.copy(seen.eye);
      at.copy(seen.at);
      if (k > 0) {
        stand(play.to, 0, drift, next, aim);
        const s = smooth(0, 1, k);
        eye.lerp(next, s);
        at.lerp(aim, s);
      }
      w.view(eye.toArray(), at.toArray(), 41.3, 1.09);
    },
  };
}
const over = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
};

// The arms and the stem of the chandelier, blown of amber glass.
function arms(w) {
  sheet(
    w,
    19,
    8,
    44,
    /* glsl */ `
    float hoop=step(11.5,id),many=mix(12.,6.,hoop),i=id-12.*hoop;
    float k=st.y,a=tau*st.x,ph=tau*(i+.5*hoop)/many+hangs();
    vec2 t=mix(tiers.xy,tiers.zw,hoop);
    vec3 out_=vec3(cos(ph),0.,sin(ph)),q;
    float r=.05*(1.+.35*cos(a*3.));
    if(id>17.5){
      float y=mix(-2.2,9.4,k);
      r=.05;
      q=vec3(r*cos(a),y,r*sin(a));
      nrm=vec3(cos(a),0.,sin(a));
    }else{
      // An S that starts at the stem, dips, and ends in a cup under its lamp.
      float grown=smoothstep(.35,.95,shown_.z)*k;
      float along=grown*t.x,y=mix(-.35,.0,k)+t.y-.12-.95*sin(pi*pow(grown,.8))*(1.-.45*hoop)+.42*sin(tau*grown)*(1.-.4*hoop);
      r+=.05*bell((k-.02)*9.)+.2*smoothstep(.93,1.,k)*sqrt(max(0.,1.-sq((k-.965)/.036)));
      r*=.6+.4*k;
      vec3 up=vec3(0.,1.,0.),across=cross(out_,up);
      nrm=across*cos(a)+normalize(up+out_*.3)*sin(a);
      q=out_*(along+.12)+up*y+nrm*r;
    }
    p=swung(q*(1.+beast.w));
    // Let down on its chain from above the picture, and hauled up again.
    p.y+=13.*sq(1.-smoothstep(0.,.75,shown_.z));
    if(shown_.z<=0.)p=vec3(0.,0.,1e5);
    paint=gold;
    float deep=dot(p,normalize(vec3(-cameraPosition.x,0.,-cameraPosition.z)));
    alpha=mix(1.,.3,smoothstep(-2.2,3.6,deep));
  `,
    {
      code: placesGLSL + 'varying vec3 nrm;uniform vec4 shown_;',
      fragmentCode: `uniform vec4 act,shown_;varying vec3 nrm;${kindledGLSL}`,
      order: 0,
      fragment: /* glsl */ `
      vec3 v=normalize(cameraPosition-at),n=normalize(nrm);
      if(dot(n,v)<0.)n=-n;
      float f=1.-dot(n,v);
      float run=bell(2.2*(length(at.xz)-7.*act.w))*kindled(-1.2);
      vec3 c=paint*(.16+.5*sq(1.-f)+.3*sat(n.y)+.9*run)+vec3(1.,.85,.6)*(.5*pow(f,3.)+.7*pow(sat(dot(n,normalize(v+vec3(-.4,1.,.4)))),40.));
      gl_FragColor=vec4(c*alpha,1.);
    `,
    },
  );
}

function bodies(w) {
  sheet(
    w,
    count,
    28,
    10,
    /* glsl */ `
    Seat s=small(idx);
    float n=float(idx),luck=fract(n*.5698);
    // Each beats in its own time, and quicker when the music is loud.
    float flex=.5+.5*sin(3.1*swift+n*2.4+.4*punch.x);
    float a=tau*st.x,v=st.y*1.75;
    float lobes=5.+floor(4.*luck);
    float r=sin(v)*(1.-.3*flex*st.y)*(1.+.05*cos(lobes*a)*st.y);
    float tall=mix(.66,1.,luck);
    vec3 q=vec3(r*cos(a),(cos(v)+.1)*tall*(1.+.24*flex)+.07*sin(lobes*a+n)*pow(st.y,5.),r*sin(a));
    p=s.at+around(s.up)*q*s.size;
    paint=s.tint;
    alpha=s.glow;
    float d=distance(p,cameraPosition);
    shown=smoothstep(.6,2.2,d)*mix(mix(.3,1.,exp(-sq(d/21.))),s.shade,shown_.x);
  `,
    {
      code: placesGLSL + 'varying float shown;uniform vec4 shown_;',
      fragmentCode: 'uniform vec4 shown_;varying float shown;',
      material: over,
      order: 1,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      float edge=sq(1.-sat(abs(dot(normalize(cameraPosition-at),n))));
      float ribs=pow(.5+.5*cos(8.*tau*st.x),9.)*st.y;
      float rim=bell(15.*(st.y-.95));
      // The four rings that every moon jelly wears.
      float clover=bell(13.*(st.y-.36-.13*cos(4.*tau*st.x)));
      float lamp=bell(2.6*st.y);
      float glow=alpha;
      vec3 c=paint*(.1+.7*edge+.3*ribs+.95*rim+.5*clover+(.1+.42*glow)*lamp)*(.5+.5*glow);
      c+=mix(paint,vec3(1.),.55)*(.4*rim+.3*edge*edge+.16*clover+.12*lamp*glow*glow);
      float cover=mix(.12+.3*edge+.4*rim,.2+.34*edge+.34*rim+.12*clover,shown_.x);
      gl_FragColor=vec4(c*mix(.62,.72-.27*shown_.w-.12*shown_.z-.2*shown_.y,shown_.x)*shown,sat(cover)*shown);
    `,
    },
  );
  sheet(
    w,
    count * 9,
    1,
    11,
    /* glsl */ `
    int body=idx/9;
    float j=float(idx%9);
    Seat s=small(body);
    float n=float(body),k=st.y,a=tau*j/9.;
    float flex=3.1*swift+n*2.4;
    float lag=flex-3.6*k;
    float r=.8*(1.-.16*(1.+sin(flex)))*(1.-.45*k)+.16*k*sin(lag);
    float fine=.04*(1.-.6*k)*(2.*st.x-1.);
    float reach=mix(1.7,3.2,fract(n*.77));
    vec3 q=vec3(r*cos(a)+fine,-.02-reach*k,r*sin(a));
    q.xz+=k*.34*vec2(sin(lag+n),cos(lag*.8+j));
    p=s.at+around(s.up)*q*s.size+s.flow*k*k*reach*s.size;
    paint=mix(s.tint,vec3(1.),.18);
    float d=distance(p,cameraPosition);
    alpha=s.glow*mix(.24,.34-.1*shown_.w,shown_.x)*s.shade*(1.-k)*(1.-k*.4);
    alpha*=(1.-smoothstep(9.,24.,d)*.72*(1.-shown_.x))*smoothstep(.6,2.2,d);
  `,
    {
      code: placesGLSL + 'uniform vec4 shown_;',
      material: additive,
      order: 1,
      fragment: 'gl_FragColor=vec4(paint,alpha);',
    },
  );
  // Warm light around the lamps.
  scatter(
    w,
    580,
    /* glsl */ `
    Seat s=small(idx);
    float lamp=step(id,17.5)*shown_.z;
    p=s.at-vec3(0.,.12*lamp,0.);
    size=s.size*mix(4.6,3.8,lamp);
    paint=s.tint;
    alpha=(.011+.02*lamp)*s.glow*s.shade*(1.+step(1.5,s.glow));
  `,
    {
      code: placesGLSL + 'uniform vec4 shown_;',
      fragment: 'gl_FragColor=vec4(paint,alpha*pow(max(0.,1.-dot(st,st)),2.));',
    },
  );
}
