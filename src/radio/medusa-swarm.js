import * as T from 'three';
import { scatter, sheet, additive } from './stage.js';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { omens } from './dream.js';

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
uniform vec4 beast; // how far the dragon is, the pulse of the great bell, turn
struct Seat{vec3 at;vec3 up;float size;float glow;vec3 tint;};
const float golden=2.39996323;
vec3 drifting(float n,vec4 a,vec4 b){
  float k=fract(n*.61803+.0085*swift);
  float r=3.2+9.*sqrt(fract(n*.75488));
  float t=n*golden+.05*swift+.5*sin(.11*swift+n);
  // A loose, slow whirl, so that everybody is already on the way somewhere.
  return vec3(r*cos(t)+.9*a.x,14.*k-7.+.5*b.y,-5.5+r*.62*sin(t)+.8*a.z);
}
// The great bell: a crown of rings like the seeds of a sunflower.
Seat great(float n){
  Seat s;
  float beat0=beast.y;
  float squeeze=.5+.5*sin(beat0);
  if(n<330.){
    float u=(n+.5)/330.;
    float th=acos(1.-1.13*u),ph=golden*n+beast.z;
    float open=1.-.2*squeeze*u*u-.02*punch.x;
    float R=3.25;
    s.at=vec3(R*sin(th)*open*cos(ph),R*.84*cos(th)+.55+.25*squeeze*u,R*sin(th)*open*sin(ph));
    s.up=normalize(vec3(sin(th)*cos(ph),cos(th)+.12,sin(th)*sin(ph)));
    s.size=mix(.2,.3,u);
    s.glow=.55+1.5*bell(5.*(u-1.25*fract(act.w*.9)))*exp(-1.1*act.w)+.9*lightBand(int(u*12.))*u;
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
    s.size=mix(.23,.1,k);
    s.glow=.45+1.6*bell(7.*(k-1.3*act.w+.25))+.4*lightBand(int(strand));
    s.tint=mix(dye[2]*1.25,dye[1],k);
    return s;
  }
  m-=220.;
  float arm=mod(m,5.),k=(floor(m/5.)+.5)/18.;
  float ph=tau*arm/5.-1.4*k+beast.z,r=.55+.35*k*sin(3.*k-beat0);
  s.at=vec3(r*cos(ph),.9-4.2*k,r*sin(ph));
  s.up=normalize(vec3(cos(ph),2.,sin(ph)));
  s.size=.26*(1.-.45*k);
  s.glow=.5+.8*lightBand(int(arm)+4);
  s.tint=mix(dye[1],dye[2],.5+.5*sin(6.*k));
  return s;
}
// A chandelier: lamps on three hoops, swags of crystal between them, a stem.
const vec3 gold=vec3(1.,.56,.16),flame=vec3(1.,.83,.5);
Seat lamps(float n){
  Seat s;
  float spin=.55*beast.z+.1*sin(.4*swift);
  s.up=vec3(0.,1.,0.);
  s.glow=.7;
  s.tint=gold;
  if(n<60.){
    float hoop=n<28.?0.:n<48.?1.:2.;
    float many=hoop==0.?28.:hoop==1.?20.:12.,i=n-(hoop==0.?0.:hoop==1.?28.:48.);
    float ph=tau*i/many+spin;
    float r=hoop==0.?3.7:hoop==1.?2.55:1.4;
    s.at=vec3(r*cos(ph),-1.25+1.45*hoop+.32,r*sin(ph));
    s.size=hoop==0.?.3:hoop==1.?.27:.23;
    float called=lightBands[int(mod(i+4.*hoop,12.))];
    s.glow=.75+1.3*called+.4*exp(-3.*act.w);
    s.tint=mix(flame,dye[2],.12);
    return s;
  }
  float m=n-60.;
  if(m<240.){
    float ph,r,sag,y;
    if(m<132.){
      // Swags of crystal from lamp to lamp, over every second one.
      float hoop=m<66.?0.:m<108.?1.:2.,i=m-(hoop==0.?0.:hoop==1.?66.:108.);
      float many=hoop==0.?11.:hoop==1.?7.:4.,part=(i+.5)/6.;
      ph=tau*part/many+spin;r=hoop==0.?3.7:hoop==1.?2.55:1.4;
      sag=1.-sq(2.*fract(part)-1.);
      y=-1.15+1.45*hoop-.72*sag;
    }else{
      // Long strands from the crown down to the widest hoop.
      float i=m-132.,strand=floor(i/9.),k=(mod(i,9.)+.5)/9.;
      ph=tau*(strand+.5)/12.+spin;
      r=mix(.35,3.7,pow(k,1.25));y=mix(3.3,-.95,pow(k,.62));
      sag=1.-k;
    }
    s.at=vec3(r*cos(ph),y+.03*sin(3.*swift+n),r*sin(ph));
    s.size=.12+.05*sag;
    s.glow=1.1+1.6*pow(.5+.5*sin(2.3*swift+n*2.1),6.);
    s.tint=mix(vec3(.75,.93,1.),flame,.3);
    return s;
  }
  m-=240.;
  if(m<120.){
    // Curved arms from the stem to the hoops.
    float hoop=m<56.?0.:m<96.?1.:2.;
    float i=m-(hoop==0.?0.:hoop==1.?56.:96.),many=hoop==2.?6.:hoop==1.?8.:14.,each=hoop==0.?4.:hoop==1.?5.:4.;
    float ph=tau*(floor(i/each)+.0)/many+spin,k=(mod(i,each)+.6)/each;
    float r=(hoop==0.?3.7:hoop==1.?2.55:1.4)*k;
    s.at=vec3(r*cos(ph),-1.25+1.45*hoop-.85*sin(pi*k)*(1.-.35*hoop)+.3*(1.-k),r*sin(ph));
    s.size=.13;
    s.glow=.75;
    return s;
  }
  m-=120.;
  if(m<130.){
    // The stem turns like a barley twist, up to where it hangs from.
    float k=m/130.,y=-2.1+9.*k;
    float body=.12+.4*bell((y+1.1)*1.7)+.28*bell((y-.7)*2.)+.2*bell((y-2.3)*2.2);
    float ph=golden*m+spin;
    s.at=vec3(body*cos(ph),y,body*sin(ph));
    s.up=normalize(vec3(cos(ph),.8,sin(ph)));
    s.size=.15;
    s.glow=.7+.8*bell(1.4*(y+2.-7.*act.w));
    return s;
  }
  // A great drop below.
  m-=130.;
  float k=(m+.5)/90.,ph=golden*m-spin;
  float r=.62*sin(pi*pow(k,.62))*(1.-.25*k);
  s.at=vec3(r*cos(ph),-2.15-1.5*k,r*sin(ph));
  s.up=normalize(vec3(cos(ph),.3,sin(ph)));
  s.size=.14;
  s.glow=1.+1.3*lightBand(int(k*12.));
  s.tint=mix(flame,vec3(.75,.93,1.),k);
  return s;
}
vec3 trail(float t){
  return vec3(5.1*sin(t),1.25*sin(2.*t+.5)+.62*sin(5.*t),2.6*cos(t)-.4);
}
Seat dragon(float n){
  Seat s;
  float go=.46*beast.x;
  s.tint=vec3(1.,.13,.045);
  s.glow=.8;
  float back=0.,side=0.,high=0.,fore=0.;
  s.size=.24;
  vec3 lean=vec3(0.,1.,0.);
  if(n<170.){
    // The head, piece by piece, each as (ahead, high, aside).
    float m=n;
    if(m<44.){ // the skull
      float u=(m+.5)/44.,ph=golden*m,z=1.-2.*u,r=sqrt(1.-z*z);
      fore=.12+.55*z;high=.26+.38*r*sin(ph);side=.45*r*cos(ph);
      lean=vec3(z,r*sin(ph)+.3,r*cos(ph));s.size=.23;
    }else if(m<84.){ // the muzzle, an arch over the mouth with a broad nose
      float i=m-44.,k=floor(i/5.)/7.,f=mod(i,5.)/4.*2.-1.;
      float wide=.34-.1*k+.13*bell((k-.95)*4.);
      fore=.6+.8*k;side=wide*f;
      high=.12+.3*(1.-.55*k)*sqrt(max(0.,1.-.8*f*f))+.12*bell((k-.95)*5.);
      s.size=.17;s.tint=mix(s.tint,gold,.25+.35*abs(f));lean=vec3(.2,1.,f*1.4);
    }else if(m<108.){ // the jaw opens on the beat
      float i=m-84.,k=floor(i/3.)/7.,f=mod(i,3.)-1.;
      float gape=.22+.34*exp(-2.*act.w);
      fore=.35+.92*k;high=-.12-gape*(.25+k)-.05*(1.-f*f);side=f*(.3-.13*k);s.size=.16;
      s.tint=gold;lean=vec3(0.,-1.,.6*f);
    }else if(m<110.){ // eyes
      fore=.62;high=.56;side=(m-108.5)*.62;s.size=.23;s.tint=vec3(.8,1.,.75);s.glow=2.;
      lean=vec3(.5,.5,side*3.);
    }else if(m<128.){ // horns
      float i=m-110.,k=floor(i/2.)/8.,h=mod(i,2.)*2.-1.;
      fore=.05-1.15*k;high=.6+.85*k-.3*k*k;side=h*(.22+.36*k);s.size=.17*(1.-.55*k);s.tint=gold*1.2;s.glow=1.2;
      lean=vec3(-.7,1.,0.);
    }else if(m<148.){ // whiskers
      float i=m-128.,k=floor(i/2.)/9.,h=mod(i,2.)*2.-1.;
      fore=1.4-1.1*k*k;high=.16+.4*sin(2.4*k)+.22*k*sin(3.*clock-4.*k);side=h*(.3+1.2*k);
      s.size=.1;s.tint=gold;s.glow=1.3;
    }else if(m<150.){ // pupils
      float h=(m-148.5)*2.;
      fore=.75;high=.62;side=h*.42;s.size=.13;s.tint=vec3(0.);s.glow=0.;lean=vec3(.6,.5,h*1.5);
    }else if(m<160.){ // the mane
      float i=m-150.,ph=pi*(i+.5)/10.;
      fore=-.5-.12*sin(4.*clock+i);high=.3+.62*sin(ph);side=.66*cos(ph);
      s.size=.23;s.tint=gold*1.1;s.glow=1.;lean=vec3(-1.5,sin(ph),cos(ph));
    }else{ // a pearl before its mouth
      float u=(m-159.5)/10.,ph=golden*m+2.*clock;
      float z=1.-2.*u,r=sqrt(max(0.,1.-z*z));
      fore=2.35+.18*z;high=.05+.18*r*sin(ph)+.18*sin(1.3*clock);side=.18*r*cos(ph);
      s.size=.18;s.tint=vec3(1.,.95,.8);s.glow=1.6;lean=vec3(z,r*sin(ph),r*cos(ph));
    }
    fore*=1.2;high*=1.2;side*=1.2;s.size*=1.1;
  }else if(n<562.){
    float m=n-170.,ring=floor(m/8.),lane=mod(m,8.),k=ring/49.;
    back=.3+k*5.4;
    float girth=.43*(1.-.86*pow(k,1.7))*(1.+.12*sin(4.*k));
    float ph=tau*(lane+.5*mod(ring,2.))/8.;
    high=girth*sin(ph);side=girth*cos(ph);
    lean=vec3(-.35,sin(ph),cos(ph));
    s.size=.26*(1.-.38*k);
    float belly=smoothstep(-.2,-.8,sin(ph));
    s.tint=mix(vec3(1.,.1,.04),gold,belly);
    s.glow=.6+.9*bell(5.*(k-1.15*act.w))+.4*lightBand(int(ring));
  }else if(n<604.){ // the crest
    float k=(n-562.)/42.;
    back=.1+k*5.3;high=.5*(1.-.8*pow(k,1.7))+.2*(1.-.5*k);s.size=.22*(1.-.4*k);s.tint=gold*1.1;s.glow=1.1;
    lean=vec3(-.8,1.,0.);
  }else{ // four legs
    float m=n-604.,leg=floor(m/9.),k=mod(m,9.)/8.;
    float h=mod(leg,2.)*2.-1.;
    back=leg<2.?1.15:3.1;
    fore=.3*sin(2.6*clock+leg*1.7)*k+.25*k;high=-.3-.75*k;side=h*(.35+.35*sin(2.2*k));
    s.size=.17*(1.-.35*k);s.tint=gold;
  }
  // Follow the way that the head has gone. The body is about 13 long.
  float t=go-back*.44;
  vec3 c=trail(t),ahead=normalize(trail(t+.02)-c);
  vec3 across=normalize(cross(ahead,vec3(0.,1.,0.))),top=cross(across,ahead);
  s.at=c+ahead*fore+top*high+across*side;
  s.up=normalize(ahead*lean.x+top*lean.y+across*lean.z);
  return s;
}
Seat seatOf(int which,float n,Seat home){
  if(which==${GREAT})return great(n);
  if(which==${LAMPS})return lamps(n);
  if(which==${DRAGON})return dragon(n);
  return home;
}
// The place of one small jelly now, on its way between two pictures.
Seat small(int i){
  readFields(i*3+5);
  float n=float(i),luck=fract(n*.8191725);
  Seat home;
  home.at=drifting(n,A,B);
  home.up=normalize(vec3(.45*sin(.4*swift+n)+.3*C.x,1.,.35*cos(.33*swift+2.*n)));
  home.size=mix(.11,.3,luck*luck);
  home.glow=.35+.75*lightBand(i);
  home.tint=mix(mix(dye[0]*1.2+.08,dye[1],luck),dye[2],step(.82,fract(n*.37)));
  home.size*=smoothstep(7.,5.6,abs(home.at.y));
  int from=int(act.x),to=int(act.y);
  if(act.z<=0.&&from==0)return home;
  Seat a=seatOf(from,n,home);
  if(act.z<=0.)return a;
  Seat b=seatOf(to,n,home);
  float k=smoothstep(0.,1.,sat(act.z*1.7-.7*fract(n*.5698+.1*B.x)));
  Seat s;
  s.at=mix(a.at,b.at,k);
  // They come in on a curve, as swimmers do.
  s.at.xz=turn(1.3*sin(pi*k)*(1.-.5*luck))*s.at.xz;
  s.at.y+=.6*sin(pi*k)*(luck-.5);
  s.up=normalize(mix(mix(a.up,b.up,k),normalize(b.at-a.at+.001),.75*sin(pi*k)));
  s.size=mix(a.size,b.size,k);
  s.glow=mix(a.glow,b.glow,k)+.4*sin(pi*k);
  s.tint=mix(a.tint,b.tint,k);
  return s;
}
mat3 around(vec3 up){
  vec3 side=normalize(cross(up,abs(up.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.)));
  return mat3(side,up,cross(side,up));
}
`;

export function swarm(w) {
  const u = w.uniforms;
  Object.assign(u, {
    act: uniform(new T.Vector4(DRIFT, DRIFT, 0, 9)),
    beast: uniform(new T.Vector4()),
    core: uniform(new T.Vector4(0, 0.6, 0.6, 1)),
  });
  omens(w, { rest: 48, first: 20, rise: 4, hold: 15, fall: 4 });
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const lampsFirst = w.design[9] > 0.35;
  // What they do next, and for how many seconds at least.
  const plan = lampsFirst
    ? [DRIFT, LAMPS, GREAT, DRIFT, GREAT, LAMPS]
    : [DRIFT, GREAT, LAMPS, DRIFT, GREAT, LAMPS];
  const stay = { [DRIFT]: 5, [GREAT]: 17, [LAMPS]: 11 };
  const play = {
    from: DRIFT,
    to: DRIFT,
    k: 0,
    last: 0,
    age: 0,
    turn: 0,
    beat: 9,
    prior: 9,
    hunt: 0,
    called: 0,
    pulse: 0,
  };
  const go = (to) => Object.assign(play, { to, k: 0.0001, last: 0, age: 0 });
  w.simulations.push((dt, air) => {
    play.last = play.k;
    play.prior = play.beat;
    play.beat = air.justBeat && play.beat > 0.5 ? 0 : play.beat + dt;
    if (!play.beat) play.prior = 0;
    play.age += dt;
    play.hunt += dt;
    if (play.k > 0) {
      play.k += dt / (still ? 7 : 4.6);
      if (play.k >= 1) Object.assign(play, { from: play.to, k: 0, last: 0, age: 0 });
      return;
    }
    const { y: omen, z: number } = u.omen.value;
    if (omen >= 0 && number !== play.called) {
      play.called = number;
      play.hunt = 0;
      go(DRAGON);
    } else if (play.from === DRAGON) {
      if (play.age > 13) go(DRIFT);
    } else if (play.age > stay[play.from] + 3 || (play.age > stay[play.from] && air.justBeat)) {
      go(plan[++play.turn % plan.length]);
    }
  });
  bodies(w);

  const seen = { eye: new T.Vector3(), at: new T.Vector3() };
  const eye = new T.Vector3(),
    at = new T.Vector3(),
    next = new T.Vector3(),
    aim = new T.Vector3();
  const hero = { at: [0, 0.6, 0], radius: 3, turn: 0 };
  // Where to stand for each picture.
  const stand = (which, age, drift, e, a) => {
    const t = w.time,
      v = w.movement.pose;
    if (which === DRIFT) {
      e.set(...drift.eye);
      a.set(...drift.at);
    } else if (which === GREAT) {
      // From the side first, then from below into the bell.
      const under = still ? 0 : smooth(6.2, 10, age) * (1 - smooth(15.5, 18.5, age));
      const az = 0.5 * Math.sin(0.13 * t) + 0.3 * v[4];
      const r = mix(12.7, 4.4, under),
        y = mix(-0.6 + 0.6 * v[5], -5.9, under);
      e.set(r * Math.sin(az), y, r * Math.cos(az));
      a.set(0, mix(-0.55, 0.75, under), 0);
    } else if (which === LAMPS) {
      const az = 0.2 * Math.sin(0.17 * t);
      e.set(11.4 * Math.sin(az), -2.1 + 0.7 * Math.sin(0.21 * t) + 0.5 * v[5], 11.4 * Math.cos(az));
      a.set(0, 0.15, 0);
    } else {
      e.set(1.4 * Math.sin(0.2 * t), -0.5, 11.8);
      a.set(0, 0.1, 0);
    }
  };
  w.updates.push((time, fraction) => {
    const k = mix(play.last, play.k, fraction),
      beat = play.prior > play.beat ? play.beat : mix(play.prior, play.beat, fraction);
    u.act.value.set(play.from, play.to, k, beat);
    u.beast.value.set(play.hunt + fraction / 30, 1.9 * w.time, 0.06 * w.time, 0);
    // The large ones take part in the two hanging pictures.
    const heart = (which) => (which === DRIFT ? 0 : 1);
    const inside = k > 0 ? mix(heart(play.from), heart(play.to), k) : heart(play.from);
    const lit = (which) => (which === LAMPS ? 1 : 0);
    const warm = k > 0 ? mix(lit(play.from), lit(play.to), smooth(0, 1, k)) : lit(play.from);
    const hunted =
      k > 0 ? mix(+(play.from === DRAGON), +(play.to === DRAGON), smooth(0, 1, k)) : +(play.from === DRAGON);
    u.core.value.set(inside, mix(1.1, -0.2, warm) - 9 * hunted, mix(1.05, 0.35, warm), mix(1.6, 1.2, warm));
  });
  return {
    hero,
    view(drift) {
      const k = play.k;
      stand(play.from, k > 0 ? 99 : play.age, drift, seen.eye, seen.at);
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

function bodies(w) {
  const lit = /* glsl */ `
    float dim=1.-smoothstep(9.,24.,distance(p,cameraPosition))*.72;
    alpha*=dim*smoothstep(.6,2.2,distance(p,cameraPosition));
  `;
  sheet(
    w,
    count,
    28,
    9,
    /* glsl */ `
    Seat s=small(idx);
    float n=float(idx),luck=fract(n*.5698);
    float flex=.5+.5*sin(3.1*swift+n*2.4+.4*punch.x);
    float a=tau*st.x,v=st.y*1.7;
    float lobes=5.+floor(4.*luck);
    float r=sin(v)*(1.-.24*flex*st.y)*(1.+.05*cos(lobes*a)*st.y);
    float tall=mix(.62,1.,luck);
    vec3 q=vec3(r*cos(a),(cos(v)+.1)*tall*(1.+.16*flex)+.07*sin(lobes*a+n)*pow(st.y,5.),r*sin(a));
    p=s.at+around(s.up)*q*s.size;
    paint=s.tint;
    alpha=s.glow;
    shown=smoothstep(.6,2.2,distance(p,cameraPosition));
    alpha*=mix(.3,1.,exp(-sq(distance(p,cameraPosition)/21.)));
  `,
    {
      code: placesGLSL + 'varying float shown;',
      fragmentCode: 'uniform vec4 core;varying float shown;',
      // Solid enough to hide one another, or a crowd of lights is only a glare.
      material: { transparent: true },
      order: 1,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      float edge=sq(1.-sat(abs(dot(normalize(cameraPosition-at),n))));
      float ribs=pow(.5+.5*cos(8.*tau*st.x),9.)*st.y;
      float rim=bell(15.*(st.y-.95));
      float lamp=bell(2.6*st.y);
      float glow=alpha;
      vec3 c=paint*(.13+.75*edge+.3*ribs+.9*rim+(.12+.4*glow)*lamp)*(.5+.5*glow);
      c+=mix(paint,vec3(1.),.5)*(.4*rim+.3*edge*edge+.1*lamp*glow*glow);
      float body=mix(.2+.6*edge+.5*rim+.3*ribs+.3*lamp,.93,core.x);
      gl_FragColor=vec4(c,min(1.,body)*shown);
    `,
    },
  );
  sheet(
    w,
    count * 9,
    1,
    9,
    /* glsl */ `
    int body=idx/9;
    float j=float(idx%9);
    Seat s=small(body);
    float n=float(body),k=st.y,a=tau*j/9.;
    float flex=3.1*swift+n*2.4;
    float lag=flex-3.6*k;
    float r=.82*(1.-.14*(1.+sin(flex)))*(1.-.45*k)+.13*k*sin(lag);
    float fine=.035*(1.-.6*k)*(2.*st.x-1.);
    float reach=mix(1.5,3.,fract(n*.77))*(int(act.y)==${LAMPS}?.55:1.);
    vec3 q=vec3(r*cos(a)+fine-.0,-.02-reach*k,r*sin(a));
    q.xz+=k*.32*vec2(sin(lag+n),cos(lag*.8+j));
    p=s.at+around(s.up)*q*s.size;
    paint=mix(s.tint,vec3(1.),.18);
    alpha=s.glow*.24*(1.-k)*(1.-k*.5);
    ${lit}
  `,
    { code: placesGLSL, material: additive, order: 1, fragment: 'gl_FragColor=vec4(paint,alpha);' },
  );
  // Gold dust and warm light around the lamps.
  scatter(
    w,
    420,
    /* glsl */ `
    Seat s=small(idx);
    p=s.at;
    size=s.size*4.6;
    paint=s.tint;
    alpha=.011*s.glow*(1.+step(1.5,s.glow));
  `,
    { code: placesGLSL, fragment: 'gl_FragColor=vec4(paint,alpha*pow(max(0.,1.-dot(st,st)),2.));' },
  );
}
