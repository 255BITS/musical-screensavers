import * as T from 'three';
import { uniform } from '../world.js';
import { studio, backdrop, scatter, sheet } from './stage.js';
import { mix } from '../random.js';
import { omens } from './dream.js';
import { shoaling } from './encounters.js';
import { bodiesGLSL as whaleGLSL } from './pelagic-bodies.js';
import { bodies, bodiesGLSL, crowd } from './shoal-bodies.js';
import { Tale, eyeOf, slots, GIANT, SHARK, BLUE, ORANGE, WHALE } from './shoal-tale.js';

const [golden, silver] = crowd;
const total = golden.all + silver.all;

const lightGLSL = /* glsl */ `
uniform float stream;
const vec3 sun=vec3(-.36,.83,.42);
vec3 deep(vec3 ray){
  float u=ray.y;
  vec3 c=mix(vec3(.006,.1,.2),vec3(.002,.012,.05),smoothstep(.12,-.5,u));
  c+=vec3(.02,.3,.42)*sq(smoothstep(-.2,.75,u));
  c+=vec3(.5,.62,.5)*.5*pow(sat(dot(normalize(ray),normalize(vec3(-.16,.62,-.76)))),11.);
  return c;
}
float ripples(vec3 p){
  vec2 q=p.xz*1.1+p.y*vec2(.5,.7)+vec2(.3*stream,0.);
  q+=.5*sin(q.yx*1.7+.8*clock)+.3*sin(q.yx*3.1-1.1*clock);
  return pow(1.-abs(sin(q.x*1.3+sin(q.y*1.1+.6*clock))),5.);
}
vec3 lit(vec3 skin,vec3 n,vec3 p,float gloss){
  vec3 v=normalize(cameraPosition-p);
  float day=sat(dot(n,sun)*.8+.2),net=ripples(p)*smoothstep(-.1,.7,n.y);
  vec3 c=skin*(vec3(.09,.17,.25)*(.75+.5*n.y)+vec3(1.35,1.22,.98)*day*(.72+.95*net));
  float rim=pow(1.-sat(dot(n,v)),3.);
  c+=vec3(.1,.45,.6)*rim*(.3+.4*sat(n.y+.4));
  c+=gloss*vec3(1.,.95,.8)*pow(sat(dot(n,normalize(v+sun))),36.);
  return mix(deep(-v),c,exp(-pow(distance(cameraPosition,p)/30.,2.2)));
}
`;

export function shoal(models, seed) {
  const w = studio(models, seed, 'shoal', { bloom: 0.085, exposure: 1.02 });
  // The dark and the light of the golden ones, and the silver.
  w.palette([0xe2321a, 0xffab26, 0x9fd4ff], [0xd2244e, 0xff9548, 0x9df0ee], [0xec4a12, 0xffcb45, 0xb4c2ff]);
  const { course, hand, tilt, space, below } = shoaling(w.design);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const u = w.uniforms;
  const vectors = (n) => Array.from({ length: n }, () => new T.Vector4());
  bodies(u);
  Object.assign(u, {
    currentPlan: uniform(new T.Vector4(course, hand, tilt, space)),
    seat: uniform(vectors(slots)),
    way: uniform(vectors(slots)),
    how: uniform(vectors(slots)),
    acts: uniform(new T.Vector4()),
    turnOf: uniform(new T.Vector4()),
    stream: uniform(0),
    place: uniform(vectors(6)),
    state: uniform(vectors(6)),
  });
  const tale = new Tale(w.rng, still);
  omens(w, { rest: 44, first: 20, rise: 3, hold: 11, fall: 3.4, ready: () => tale.idle });
  w.simulations.push((dt, air) => {
    const { x, y } = u.omen.value;
    tale.step(dt, air, x, y);
  });
  water(w);
  school(w);
  beasts(w);

  const eye = new T.Vector3(),
    free = new T.Vector3(),
    spot = new T.Vector3();
  const seats = u.seat.value,
    ways = u.way.value,
    hows = u.how.value;
  const put = (slot, a, strong) => {
    seats[slot].set(hand * a.x, a.y, a.z, 0);
    ways[slot].set(hand > 0 ? a.yaw : Math.PI - a.yaw, a.pitch, a.roll, a.gape);
    hows[slot].set(a.size, a.stroke, strong, a.bend);
  };
  w.updates.push((_, fraction) => {
    const { giant, shark, whale, state: s } = tale.show(fraction),
      t = w.time,
      pose = w.movement.pose;
    put(GIANT, giant, 0.075 + 0.05 * s.rush);
    put(SHARK, shark, 0.06 + 0.05 * s.rush);
    put(WHALE, whale, 1);
    u.acts.value.set(s.gold, s.apart, s.wheel, s.whale);
    u.turnOf.value.set(hand * s.spin, s.meet, s.beat, s.rush);
    u.stream.value = hand * s.drift;
    // The two odd ones: free, as an eye, face to face, in the wheel, in the whale.
    const wheel = Math.min(1, s.wheel);
    for (const [slot, side] of [
      [BLUE, 1],
      [ORANGE, -1],
    ]) {
      const p = 0.43 * t + side * 1.3 + tale.phase[0];
      free.set(3.1 * Math.cos(p) * side, 0.9 * Math.sin(1.3 * p) + 0.3, 1.9 + 0.7 * Math.sin(p));
      let yaw = Math.sin(p) * side > 0 ? Math.PI : 0,
        size = 0.42,
        pitch = 0.25 * Math.cos(1.3 * p),
        gape = 0;
      const beast = side > 0 ? giant : shark;
      const held = side > 0 ? ease(s.gold) : 1 - ease(s.apart * 0.8 - 0.35);
      eyeOf(side > 0 ? 0 : 1, beast, eye);
      eye.x *= hand;
      free.lerp(eye, held);
      const facing = hand > 0 ? beast.yaw : Math.PI - beast.yaw;
      yaw = mix(yaw, facing, held);
      pitch *= 1 - held;
      size = mix(size, side > 0 ? 0.082 * giant.size : 0.001, held);
      // Nose to nose, and round each other.
      const met = ease(s.meet);
      if (met > 0) {
        const swing = 0.5 * Math.sin(0.8 * t);
        spot.set(
          side * -1.02 * Math.cos(swing),
          side * -0.3 * Math.sin(swing) + 0.05 * Math.sin(2 * t + side),
          1.7 + 0.5 * side * Math.sin(swing),
        );
        free.lerp(spot, met);
        yaw = mix(yaw, side > 0 ? 0 : Math.PI, met);
        pitch = mix(pitch, side * 0.12 * Math.sin(2.3 * t), met);
        gape = met * Math.max(0, Math.sin(5 * t + 2 * side)) * 0.5;
        size = mix(size, 0.72, met);
      }
      const inWheel = ease(wheel);
      if (inWheel > 0) {
        const a = u.turnOf.value.x + (side > 0 ? 0.5 : -0.5) * Math.PI;
        spot.set(1.72 * Math.cos(a), 1.72 * Math.sin(a), 0.55);
        free.lerp(spot, inWheel * (1 - met));
        const round = a + (hand * Math.PI) / 2;
        yaw = mix(yaw, 0, inWheel * (1 - met));
        pitch = mix(pitch, round, inWheel * (1 - met));
        size = mix(size, 0.4, inWheel * (1 - met));
      }
      if (s.whale > 0) {
        const at = ease(s.whale);
        // One is its eye, the other swims ahead.
        const { x: whither, y: rise } = ways[WHALE];
        if (side > 0)
          partOf(
            spot,
            seats[WHALE],
            ways[WHALE],
            whale.size,
            0.585,
            0.055,
            Math.cos(whither) >= 0 ? 0.215 : -0.215,
          );
        else partOf(spot, seats[WHALE], ways[WHALE], whale.size, 1.28, 0.1 + 0.05 * Math.sin(1.7 * t), 0);
        free.lerp(spot, at);
        yaw = mix(yaw, whither, at);
        pitch = mix(pitch, rise, at);
        size = mix(size, side > 0 ? 0.24 : 0.4, at);
      }
      seats[slot].set(free.x, free.y, free.z, 0);
      ways[slot].set(yaw, pitch, 0, gape);
      hows[slot].set(size, 7 * t + side, 0.12, 0);
    }
    const swing = still ? 0.3 : 1;
    const az = swing * (0.09 * Math.sin(0.21 * t) + 0.06 * pose[4]) * (1 - 0.6 * wheel),
      el = swing * (0.05 * Math.sin(0.17 * t) + 0.03 * pose[5]) + (below ? -0.07 : 0.05) * (1 - wheel);
    w.view(
      [hand * s.cx + s.far * Math.sin(az), s.cy + s.far * Math.sin(el), s.far * Math.cos(az)],
      [hand * s.cx, s.cy, 0],
      41,
      1.7,
    );
  });
  w.hero = () => {
    const s = tale.out.state;
    if (s.wheel > 0.8) return { at: [0, 0, 0], radius: 3.5, turn: u.turnOf.value.x };
    const { x, y, z } = seats[GIANT];
    return s.gold > 1 ? { at: [x, y, z], radius: 2.2, turn: 0 } : { at: [0, 0, 0], radius: 2.6, turn: 0 };
  };
  return w;
}
const ease = (x) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
// A point of an animal in the world: ahead, up and to its side.
function partOf(out, seat, way, size, f, up, side) {
  const cy = Math.cos(way.x),
    sy = Math.sin(way.x),
    cp = Math.cos(way.y),
    sp = Math.sin(way.y);
  out.set(
    seat.x + size * (cy * (cp * f - sp * up) - sy * side),
    seat.y + size * (sp * f + cp * up),
    seat.z + size * (sy * (cp * f - sp * up) + cy * side),
  );
}

// Every small fish, wherever it is.
const schoolGLSL = /* glsl */ `
${whaleGLSL}
${bodiesGLSL}
uniform vec4 currentPlan,turnOf; // turn of the wheel, meeting, beat, rush
varying vec3 big;
varying float held;
varying float kindOf;

vec3 trackFish(float a,float layer,float shell){
  float ring=3.45+1.4*C.y+.57*B.x+.69*shell+.42*movement.y+.33*wash.z+(.147*mass.x+.029*tideIn.x)*layer;
  vec3 q;
  if(currentPlan.x<.5){
    q=vec3(ring*cos(a),0.,ring*sin(a));
    q.y=(.97+.71*movement.x)*sin(2.*a+swift*.36)+.51*sin(3.*a+.52*swift)+1.36*layer;
    q.x+=1.33*sin(swift*.28+layer*.34);
  }else if(currentPlan.x<1.5){
    float y=2.24*layer+.66*sin(2.*a+1.87*layer-.43*swift);
    float radius=max(.8,1.37+.34*ring+.58*y+.19*y*y+currentPlan.w);
    q=vec3(radius*cos(a),y,radius*sin(a));
    q.x+=.39*sin(y+.33*swift);
  }else{
    float halfSide=mod(id,2.)*2.-1.;
    float radius=max(.46,1.94+.50*(ring-3.45));
    float y=1.14*layer+.82*sin(2.*a+.24*swift)+.48*movement.x;
    q=vec3(halfSide*(2.07+currentPlan.w+radius*cos(a)),y,1.39*radius*sin(a)+halfSide*(.76+.51*sin(.38*swift)));
    q.y+=.71*halfSide*sin(.31*swift+1.12);
  }
  q.x*=currentPlan.y;
  q.yz=turn(.24*movement.y+.14*layer)*q.yz;
  // The silver ones cross the way of the golden ones.
  if(idx>=${golden.all}){q.xy=turn(.95)*q.xy;q.x=-q.x;q*=.94;}
  q.xy=turn(.19+currentPlan.z+.22*movement.z+.12*reverb.x)*q.xy;
  q*=1.+.25*turnOf.y;
  q.z-=3.4*turnOf.y;
  return q;
}
// Its seat in the great fish or the shark: place, way it looks, outward.
void seatOf(int kind,int j,int skin,out vec3 p,out vec3 f,out vec3 n,out float len,out vec3 at0){
  float gape=way[kind].w;
  if(j<skin){
    float k=(float(j)+.5)/float(skin),a=tau*fract(float(j)*.6180340);
    float t=lengthwise(kind,k);
    vec3 q=bodyAt(kind,a,t);
    vec3 df=bodyAt(kind,a,max(0.,t-.015))-bodyAt(kind,a,t+.015),da=bodyAt(kind,a+.05,t)-bodyAt(kind,a-.05,t);
    n=normalize(cross(df,da)+vec3(1e-6,0.,0.));
    // Room for the eye.
    float near=0.;
    if(kind==0){
      vec2 e=q.xy-vec2(.7,.105);
      float r=length(e);
      q.xy+=e*(sqrt(r*r+.021)/max(r,.002)-1.)*step(.05,abs(q.z));
      near=smoothstep(.32,.16,length(q.xy-vec2(.7,.105)));
    }
    float upper=step(lipAt(kind,q.x),q.y);
    q.y+=(upper*2.-1.)*.012*smoothstep(0.,.1,q.x-hinge(kind).x);
    at0=q;
    vec3 mouth=gapeAt(kind,q,gape,upper);
    f=df;
    if(q.x>hinge(kind).x)f=gapeAt(kind,q+.05*normalize(df),gape,upper)-mouth;
    vec4 r=hullAt(kind,t);
    len=mix(.6,1.,smoothstep(.05,.35,r.w+.5*(r.y-r.z)))*(kind==0?.128:.142)*(1.-.4*near);
    p=mouth+n*.018*fract(float(j)*.7548);
  }else{
    int m=j-skin,id0=8*kind;
    for(int i=8*kind;i<8*kind+8;i++)if(float(m)>=finPlan[i].x&&finPlan[i].z>0.)id0=i;
    vec4 plan=finPlan[id0];
    float k=float(m)-plan.x,row=floor(k/plan.y),ray=k-row*plan.y;
    float c=(ray+.5+.24*(mod(row,2.)*2.-1.))/plan.y,s=.06+.92*(row+.5)/plan.z;
    vec3 q=finAt(id0,c,s,how[kind].y);
    f=finAt(id0,c,max(0.,s-.06),how[kind].y)-finAt(id0,c,s+.06,how[kind].y);
    vec3 dc=finAt(id0,min(1.,c+.05),s,how[kind].y)-finAt(id0,max(0.,c-.05),s,how[kind].y);
    n=normalize(cross(f,dc)+vec3(0.,0.,1e-6));
    at0=vec3(q.x,s+2.,q.z);
    p=q;
    len=(kind==0?.15:.13)*(1.-.35*s);
  }
  vec3 ahead=swimming(kind,p+.04*normalize(f));
  p=swimming(kind,p);
  f=turned(kind,normalize(ahead-p));
  n=turned(kind,n);
  // Light comes through a fin.
  if(j>=skin&&n.z<0.)n=-n;
  len*=how[kind].x;
  p=toWorld(kind,p);
}
void whaleSeat(int kind,int j,int skin,out vec3 p,out vec3 f,out vec3 n){
  vec3 q,other;
  vec4 h=vec4(0.,0.,how[4].y,1.);
  if(j<skin){
    // Gold on the back, silver below.
    float t=lengthwise(2,(float(j)+.5)/float(skin)),a=.5*fract(float(j)*.618034)+.5*float(kind);
    p=whaleBody(vec2(a,t),h,q);
    n=normalize(vec3(p.x,p.y,0.)+1e-5);
    vec2 e=q.zy-vec2(.585,.055);
    float r=length(e);
    if(abs(q.x)>.05)p.zy+=e*(sqrt(r*r+.0036)/max(r,.002)-1.);
    f=vec3(0.,0.,1.);
  }else{
    float m=float(j-skin),k=fract(m*.7548),a=fract(m*.5698);
    int n0=kind==0?2:int(mod(m,2.));
    p=whaleLimb(n0,vec2(a,k),h,q);
    n=vec3(0.,1.,0.);
    f=n0==2?vec3(-.5*sign(q.x),0.,1.):vec3(-sign(q.x)*.8,.4,.5);
  }
  p=toWorld(4,p.zyx);
  f=turned(4,normalize(f.zyx));
  n=turned(4,n.zyx);
}
// The wheel: two fish that hold each other, drawn by two shoals.
void wheelSeat(int kind,int j,int all,out vec3 p,out vec3 f,out vec3 n){
  float k=(float(j)+.5)/float(all),a=float(j)*2.3999632;
  float r=sqrt(k);
  vec2 q=r*vec2(cos(a),sin(a));
  bool dotFish=j%${Math.floor(golden.all / 100)}==1;
  if(dotFish){
    // A few live in the heart of the other shoal, around the odd one there.
    float ring=.16*sqrt(hash21(vec2(float(j),7.)));
    q=vec2(0.,-.5)+ring*vec2(cos(a+1.1*swift),sin(a+1.1*swift));
  }else{
    bool yang=(q.x>0.&&length(q+vec2(0.,.5))>.5)||length(q-vec2(0.,.5))<.5;
    if(!yang)q=-q;
    vec2 e=q-vec2(0.,.5);
    float d=length(e);
    if(d<.3)q+=e*(sqrt(d*d+.036)/max(d,.002)-1.)*(1.-smoothstep(.2,.3,d));
    q*=.985+.02*sin(3.*a+swift);
  }
  vec2 g=vec2(-q.y,q.x);
  // In the head they turn round the eye.
  vec2 e=q-vec2(0.,dotFish?-.5:.5);
  g=mix(g,vec2(-e.y,e.x)*1.6,smoothstep(.5,.2,length(e)));
  if(kind==1){q=-q;g=-g;}
  q.x*=currentPlan.y;g.x*=currentPlan.y;
  mat2 spin=turn(turnOf.x);
  q=spin*q;g=spin*g;
  float swell=1.+.035*exp(-4.*turnOf.z);
  p=vec3(3.45*swell*q,.55*(1.-dot(q,q))+.2*(fract(float(j)*.7548)-.5));
  f=vec3(normalize(g+1e-5),0.);
  n=normalize(vec3(.75*q,1.));
}
vec3 swim(vec3 local){
  int kind=idx<${golden.all}?0:1,j=kind==0?idx:idx-${golden.all};
  int skin=kind==0?${golden.skin}:${silver.skin},all=kind==0?${golden.all}:${silver.all};
  float lot=fract(id*.7548);
  float t=fract(id*.618034)*tau+swift*(currentPlan.x<.5?.347:.382)+.37*A.z+.21*E.w;
  float layer=.53*D.x+.41*B.w+.46*A.x,shell=sin(lens.w+2.47*layer)+.67*E.z;
  vec3 dart=chordAt(.48+.34*sin(t)+.12*layer,t/tau);
  layer+=.18*dart.x*sin(2.*t+2.*layer);
  t+=.041*dart.y;
  vec3 path=trackFish(t,layer,shell);
  vec3 dir=normalize(trackFish(t+.015,layer,shell)-path);
  path+=(.24+.093*beat(idx)+.078*mass.y)*E.xyz;
  // They give the shark room.
  vec3 off=path-(seat[1].xyz+vec3(0.,0.,.4));
  float fear=kind==0?1.-smoothstep(.2,1.4,acts.y):0.;
  path+=normalize(off*vec3(.5,1.,1.)+.001)*2.6*exp(-.13*dot(off,off))*fear;
  vec3 outward=normalize(cross(dir,vec3(0.,1.,0.)));
  float len=(.262+.07*A.x+.05*D.w+.05*F.x)*1.15;
  held=0.;
  float seen=1.;
  vec3 at0=vec3(0.);
  float inBody=kind==0?smoothstep(.55*lot,.55*lot+.75,acts.x):1.;
  vec3 sp,sf,sn;float sl;
  if(kind==1||inBody>0.){
    seatOf(kind,j,skin,sp,sf,sn,sl,at0);
    if(kind==1){
      float late=acts.y-along(at0.x);
      inBody=1.-smoothstep(.04,.75+.3*lot,late);
      seen=smoothstep(-.02,.03,late);
    }
    vec3 swirl=cross(vec3(0.,0.,1.),sp-path);
    vec3 fly=normalize(sp-path+.6*swirl+.001);
    float mid=sin(pi*inBody);
    path=mix(path,sp,inBody)+swirl*.4*inBody*(1.-inBody);
    dir=normalize(mix(mix(dir,fly*(kind==1?-1.:1.),.7*mid),sf,inBody*inBody));
    outward=mix(outward,sn,inBody);
    len=mix(len,sl,inBody);
    held=inBody;
  }
  float inWheel=smoothstep(.4*lot,.4*lot+.9,acts.z);
  if(inWheel>0.){
    wheelSeat(kind,j,all,sp,sf,sn);
    path=mix(path,sp,inWheel)+cross(vec3(0.,0.,1.),sp-path)*.35*inWheel*(1.-inWheel);
    dir=normalize(mix(dir,sf,inWheel));
    outward=mix(outward,sn,inWheel);
    len=mix(len,kind==0?.31:.34,inWheel);
    held=max(held,.8*inWheel);
  }
  float inWhale=smoothstep(.4*lot,.4*lot+.9,acts.w);
  if(inWhale>0.){
    whaleSeat(kind,j,skin,sp,sf,sn);
    path=mix(path,sp,inWhale)+cross(vec3(0.,0.,1.),sp-path)*.35*inWhale*(1.-inWhale);
    dir=normalize(mix(dir,sf,inWhale));
    outward=mix(outward,sn,inWhale);
    len=mix(len,.45,inWhale);
    held=max(held,inWhale);
  }
  big=normalize(outward);
  vec3 up=normalize(cross(big,dir)),side=cross(dir,up);
  if(up.y<0.&&held<.5){up=-up;side=-side;}
  float phase=swift*(9.+6.*turnOf.w)+id*.7+1.3*C.x;
  float flap=sin(phase+local.x*5.+1.67*dart.z);
  local.z+=flap*(.133+.08*beat(idx)+.05*punch.y)*(1.-.45*held)*(.047+sq(local.x+.16));
  float roll=(.57*dart.z*cos(t)+.13*sin(phase*.32)+.078*inflect.x)*(1.-held);
  local.yz=turn(roll)*local.yz;
  // Its color goes with its place, as on a real fish.
  float luck=hash21(vec2(id,62.6)),high=held>.5?big.y:.3;
  vec3 coat;
  if(kind==0){
    coat=mix(dye[1],dye[0],sat(.15+.62*step(.6,luck)+.25*(luck-.5)));
    vec3 there=at0.y>1.?mix(dye[0],dye[1],smoothstep(2.25,2.95,at0.y))
      :mix(mix(vec3(1.,.86,.62),dye[1],smoothstep(-.85,-.15,at0.y*2.4)),dye[0],smoothstep(.15,.8,at0.y*2.3+.16*sin(9.*at0.x+2.*luck)));
    coat=mix(coat,there*(.8+.4*luck),smoothstep(.3,.9,inBody));
    coat=mix(coat,mix(dye[1],dye[0],.75*step(.62,luck))*(.8+.4*luck),inWheel);
  }else{
    coat=mix(dye[2],vec3(.2,.36,.6),.75*luck);
    vec3 there=mix(vec3(.72,.8,.84),vec3(.13,.2,.29),smoothstep(-.09,-.01,at0.y));
    coat=mix(coat,there*(.85+.3*luck),inBody);
    coat=mix(coat,mix(dye[2],vec3(.16,.3,.56),.8*step(.55,luck)),inWheel);
  }
  coat=mix(coat,kind==0?mix(dye[1],dye[0],luck):mix(vec3(.8,.93,1.),dye[2],luck),inWhale);
  paint=coat;
  kindOf=float(kind);
  alpha=mix(smoothstep(-9.,2.5,path.z),1.,held);
  if(seen<=0.)return vec3(0.,0.,1e5);
  return path+len*seen*(dir*local.x+up*local.y+side*local.z);
}
`;

function school(w) {
  sheet(
    w,
    total,
    9,
    8,
    /* glsl */ `
    // One closed skin: the body, and from .8 on the fan of the tail.
    float k=st.x,a=st.y*tau,s=sin(a),c=cos(a);
    float body=.028+.2*pow(sin(pi*pow(min(k/.86,1.),.72)),.85);
    float fan=smoothstep(.8,1.,k);
    float high=mix(k<.8?body:.05,.235,fan),thin=mix(.5,.04,smoothstep(.55,.85,k));
    vec3 local=vec3(.5-1.06*k-.14*fan*abs(s),high*s,high*thin*c);
    p=swim(local);
  `,
    {
      code: schoolGLSL,
      fragmentCode: `varying vec3 big;varying float held;varying float kindOf;${lightGLSL}`,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(dot(n,cameraPosition-at)<0.)n=-n;
      // The light falls on the shape they make together.
      n=normalize(mix(n,.55*n+.8*normalize(big),held));
      float s=sin(st.y*tau),k=st.x;
      float tail=smoothstep(.76,.84,k);
      vec3 skin=paint*(.86+.3*s*(1.-held));
      skin=mix(skin,mix(vec3(1.),paint,.55),.5*smoothstep(-.2,-.8,s)*(1.-tail)*(1.-.6*held));
      float scales=.5+.5*sin(70.*k)*sin(9.*st.y*tau);
      skin*=.86+.24*scales*(1.-tail);
      skin*=1.-.45*tail*(.5+.5*sin(60.*st.y));
      // A dark gill and an eye with a pale ring.
      float side=abs(abs(st.y-.5)-.25);
      skin*=1.-.35*bell((k-.27-.04*s*s)*50.)*(1.-smoothstep(.12,.2,side));
      float e=length(vec2((k-.13)*1.25,(.25-abs(st.y-.5)-.03)*.62));
      skin=mix(skin,vec3(.95,.9,.75),1.-smoothstep(.042,.05,e));
      skin=mix(skin,vec3(.004),1.-smoothstep(.026,.034,e));
      vec3 c=lit(skin,n,at,.3);
      float ray=bell(2.4*sin(.62*at.x+.88*at.y+.71*at.z-.76*swift));
      c+=paint*ray*(.05+.3*lightLevel.z)*(1.-tail);
      gl_FragColor=vec4(mix(deep(normalize(at-cameraPosition)),c,.12+.88*alpha),1.);
    `,
    },
  );
}

// The bodies themselves: the shark, the hull the great fish is laid on, and the
// two odd ones, who are the great fish in small.
function beasts(w) {
  const code = `
    ${bodiesGLSL}
    varying vec3 nrm,hide;
    varying float lipped;
    flat varying int who;
  `;
  const skinned = (slot, kind) => `
    who=${slot};
    int kind=${kind};
    float a=tau*st.x,t=clamp(st.y,.002,.998);
    vec3 parts[3];
    for(int i=0;i<3;i++){
      vec3 q=bodyAt(kind,a+(i==1?.03:0.),t+(i==2?(t>.98?-.006:.006):0.));
      float d=q.y-lipAt(kind,q.x),wide=kind==0?.018:.012;
      float upper=smoothstep(-wide,wide,d);
      if(i==0){hide=q;lipped=4.*upper*(1.-upper)*smoothstep(.03,.12,q.x-hinge(kind).x)*smoothstep(0.,.12,way[who].w);}
      q=gapeAt(kind,q,way[who].w,upper);
      q.z*=1.-.75*4.*upper*(1.-upper)*smoothstep(.03,.12,q.x-hinge(kind).x)*sat(3.*way[who].w);
      parts[i]=swimming(who,q);
    }
    nrm=turned(who,cross(parts[1]-parts[0],parts[2]-parts[0])*(t>.98?-1.:1.)*1e4);
    if(who==0){
      // The ball of the eye stands out of the hull.
      parts[0]*=vec3(.975,.94,.94);
      parts[0].z+=sign(hide.z)*step(.05,abs(hide.z))*.045*sqrt(max(0.,1.-dot(hide.xy-vec2(.7,.105),hide.xy-vec2(.7,.105))/.0144));
    }
    p=toWorld(who,parts[0]);
  `;
  const varying = `varying vec3 nrm,hide;varying float lipped;flat varying int who;uniform vec4 acts,way[5];${lightGLSL}`;
  // Scales that lie over each other like tiles.
  const scales = `
    vec3 scaleOf(vec2 p){
      float best=0.,far=1.;vec2 id_=vec2(0.);
      p.y*=1.15;
      for(int j=1;j>=-1;j--){
        float row=floor(p.x)+float(j);
        vec2 c=vec2(row,floor(p.y+.5*mod(row,2.))-.5*mod(row,2.)+.5);
        vec2 d=(p-c-vec2(.1,0.))*vec2(.72,1.);
        float r=length(d)*1.25;
        if(r<1.){far=r;id_=c;}
      }
      return vec3(far,id_);
    }
  `;
  sheet(w, 3, 72, 48, skinned('idx==0?0:idx+1', '0'), {
    code,
    fragmentCode: varying + scales,
    fragment: /* glsl */ `
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      vec2 e=(hide.xy-vec2(.7,.105))/(who==0?.118:.098);
      float r=length(e)*step(.03,abs(hide.z));
      if(abs(hide.z)<=.03)r=9.;
      vec3 skin;
      if(who==0){
        // It is there once the small ones have closed up.
        if(noise(hide.xy*23.)>smoothstep(.95,1.4,acts.x))discard;
        skin=mix(dye[0]*.34,vec3(.5,.24,.08),smoothstep(.2,-.3,hide.y));
      }else{
        vec3 dark=who==2?vec3(.02,.1,.62):vec3(.86,.12,.01),light=who==2?vec3(.12,.62,1.):vec3(1.,.5,.06);
        vec3 s=scaleOf(vec2(-hide.x*15.,atan(hide.z,hide.y)*4.6));
        skin=mix(light,dark,smoothstep(-.12,.22,hide.y));
        skin=mix(skin,vec3(.95,.93,.82),.8*smoothstep(-.12,-.36,hide.y));
        float body=smoothstep(.62,.5,hide.x);
        skin*=mix(1.,.55+.6*s.x*s.x+.25*hash21(s.yz),body);
        skin*=1.-.5*bell((hide.x-.52-.5*sq(hide.y))*42.);
        float bands=smoothstep(.5,.75,sin(11.*hide.x+.6));
        skin=mix(skin,vec3(.97,.95,.9),.75*bands*smoothstep(.55,.4,hide.x)*smoothstep(-.7,-.5,hide.x));
      }
      vec3 c=lit(skin,n,at,who==0?.05:.35);
      // The mouth inside.
      c=mix(c,vec3(.16,.012,.012)*(.4+.6*smoothstep(1.,.7,hide.x)),lipped);
      // An eye: a pale ball in a dark ring. In the great one the blue fish is the pupil.
      float inEye=1.-smoothstep(.93,1.,r);
      vec3 ball=mix(vec3(1.,.95,.8),mix(dye[1],vec3(1.),.25),smoothstep(.62,.7,r));
      ball=mix(ball,vec3(.03,.015,.01),smoothstep(.86,.93,r));
      if(who!=0)ball=mix(vec3(.004),ball,smoothstep(.52,.58,r));
      ball*=.55+.6*sat(dot(n,sun)+.3);
      if(who!=0)ball+=smoothstep(.17,.1,length(e-vec2(-.18,.22)));
      c=mix(c,ball,inEye);
      gl_FragColor=vec4(c,1.);
    `,
  });
  sheet(w, 1, 120, 72, skinned('1', '1'), {
    code,
    fragmentCode: varying + scales,
    fragment: /* glsl */ `
      float ahead=along_(hide.x)+.035*(noise(hide.xy*31.)-.5)-acts.y;
      if(ahead<0.)discard;
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      float x=hide.x,y=hide.y;
      float rough=fbm(vec2(x*5.,y*9.+2.*hide.z))-.5,fine=noise(vec2(x*90.,y*150.))-.5;
      float line=-.055+.05*sin(5.*x+.6)+.09*rough-.05*smoothstep(.7,1.,x);
      vec3 back=mix(vec3(.018,.035,.055),vec3(.09,.14,.18),sat(.45+1.1*rough-1.2*y));
      vec3 skin=mix(back,vec3(.72,.76,.74)*(1.+.3*rough),smoothstep(.022,-.03,y-line));
      skin*=1.+.35*fine;
      // Five gills, old scars, pores on the snout.
      float gill=0.;
      for(int i=0;i<5;i++){
        float g=x-(.6-.055*float(i))-.18*y-.6*y*y;
        gill+=smoothstep(.011,.002,abs(g))*smoothstep(.15,.11,abs(y+.015));
        skin+=.05*smoothstep(.02,.008,abs(g+.014))*smoothstep(.15,.11,abs(y+.015));
      }
      skin*=1.-.94*sat(gill);
      for(int i=0;i<4;i++){
        float o=float(i)*.028;
        skin=mix(skin,vec3(.34,.4,.42),.8*smoothstep(.005,.001,abs(y-.1-o-.5*(x-.12-o)))*smoothstep(.12,.05,abs(x-.12-o)));
      }
      vec2 pore=fract(vec2(x*46.,y*46.))-.5;
      skin*=1.-.5*smoothstep(.2,.1,length(pore))*smoothstep(.88,1.02,x)*step(.45,hash21(floor(vec2(x*46.,y*46.))));
      skin*=1.-.9*smoothstep(.02,.012,length((hide.xy-vec2(1.12,.005))*vec2(.8,1.4)));
      // Ahead of the break the hide is already scales.
      vec3 s=scaleOf(vec2(-x*17.,atan(hide.z,y)*5.));
      float cracked=smoothstep(.34,.05,ahead)*step(.001,acts.y);
      skin=mix(skin,mix(vec3(.75,.84,.9),vec3(.2,.3,.42),smoothstep(-.09,.05,y))*(.3+.9*s.x*s.x),cracked);
      vec3 c=lit(skin,n,at,.22+.3*cracked);
      c+=vec3(.5,.8,1.)*smoothstep(.03,0.,ahead)*step(.001,acts.y)*.6;
      // Gums, and the dark behind them.
      c=mix(c,mix(vec3(.02,.003,.004),vec3(.42,.06,.06),smoothstep(.45,.1,lipped)),smoothstep(0.,.12,lipped));
      // The eye is black, under a heavy brow.
      vec2 e=(hide.xy-vec2(.95,.055))/.034;
      float r=length(e)*(abs(hide.z)>.03?1.:9.);
      c*=1.-.6*smoothstep(1.7,1.,r)*step(-.2,e.y);
      c=mix(c,vec3(.003,.004,.006),1.-smoothstep(.9,1.02,r));
      c+=vec3(.75,.9,1.)*smoothstep(.3,.16,length(e-vec2(-.25,.36)))*step(r,8.);
      c+=vec3(.05,.12,.16)*smoothstep(.12,0.,abs(r-.82));
      gl_FragColor=vec4(c,1.);
    `.replace('along_(hide.x)', '(hide.x+1.7)/2.95'),
  });
  // Teeth in the shark.
  sheet(
    w,
    60,
    2,
    3,
    /* glsl */ `
    who=1;lipped=0.;
    float upper=float(idx/30),k=(float(idx%30)+.5)/15.-1.,back=st.x;
    float turn_=1.32*k+.045*(2.*st.x-1.)*(1.-st.y);
    float x=.74+.325*cos(turn_),z=.158*sin(turn_)*1.02;
    float tall=.062*(1.-.45*abs(k))*(.8+.4*hash21(vec2(float(idx),3.)))*(1.+.15*upper);
    vec3 q=vec3(x-.012*st.y,lipAt(1,x)+(upper*2.-1.)*(.008-tall*st.y),z*(1.-.08*st.y));
    q=gapeAt(1,q,way[1].w,upper);
    hide=vec3(x,st.y,0.);
    p=toWorld(1,swimming(1,q));
    nrm=turned(1,vec3(.3,.2,sign(z)));
    if(way[1].w<.06||acts.y>along(x))p=vec3(0.,0.,1e5);
  `,
    {
      code,
      fragmentCode: varying,
      fragment: `gl_FragColor=vec4(lit(vec3(.95,.93,.84)*(.6+.4*hide.y),normalize(nrm),at,.4),1.);`,
    },
  );
  // Fins. idx: seven of the great fish, of the two odd ones, and eight of the shark.
  const finShape = (slot, fin) => `
    who=${slot};
    int f=${fin};
    float c=abs(2.*st.x-1.),s=st.y,over=st.x<.5?-1.:1.;
    vec3 q=finAt(f,c,s,how[who].y);
    vec3 dc=finAt(f,min(1.,c+.03),s,how[who].y)-finAt(f,max(0.,c-.03),s,how[who].y),ds=finAt(f,c,min(1.,s+.03),how[who].y)-finAt(f,c,max(0.,s-.03),how[who].y);
    vec3 n=normalize(cross(dc,ds)+vec3(0.,0.,1e-7));
    hide=vec3(q.x,c,s);
    float thick=(who==1?.055:.006)*sqrt(max(0.,c*(1.-c)))*(1.-.8*s);
    q+=over*n*thick;
    nrm=turned(who,n*over+(who==1?.8*(c-.35)*normalize(dc+1e-6):vec3(0.)));
    p=toWorld(who,swimming(who,q));
    lipped=float(f);
  `;
  sheet(w, 8, 24, 14, finShape('1', '8+idx'), {
    code,
    fragmentCode: varying,
    fragment: /* glsl */ `
      float ahead=(hide.x+1.7)/2.95+.035*(noise(hide.xz*31.)-.5)-acts.y;
      if(ahead<0.)discard;
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      vec3 skin=mix(vec3(.03,.055,.08),vec3(.1,.15,.19),fbm(hide.yz*vec2(7.,5.)));
      skin*=.8+.5*smoothstep(.1,.0,hide.y);
      if(lipped>10.5&&lipped<12.5||lipped>13.5)skin=mix(skin,vec3(.6,.64,.62),smoothstep(.1,-.2,n.y));
      gl_FragColor=vec4(lit(skin,n,at,.15),1.);
    `,
  });
  sheet(w, 21, 24, 12, finShape('idx<7?0:idx/7+1', 'idx%7'), {
    code,
    fragmentCode: varying,
    order: 3,
    material: { transparent: true, depthWrite: false },
    fragment: /* glsl */ `
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      float rays=pow(.5+.5*cos(hide.y*(lipped<.5?80.:52.)),3.),edge=smoothstep(.7,1.,hide.z);
      vec3 skin=who==0?mix(dye[0],dye[1],.25+.7*hide.z):who==2?mix(vec3(.03,.2,.9),vec3(.5,.85,1.),hide.z):mix(vec3(.95,.2,.02),vec3(1.,.75,.3),hide.z);
      float solid=who==0?.62*smoothstep(1.,1.5,acts.x):.92;
      vec3 c=lit(skin*(.65+.6*rays),n,at,.1)+skin*.22*pow(sat(dot(normalize(at-cameraPosition),sun)*.5+.6),2.);
      float torn=1.-smoothstep(.93,1.,hide.z+.05*sin(hide.y*(lipped<.5?80.:52.)));
      gl_FragColor=vec4(c,solid*torn*(1.-.35*edge));
    `,
  });
}

function water(w) {
  backdrop(
    w,
    /* glsl */ `
    ${lightGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=deep(ray);
      // Shafts from where the sun stands over the water.
      vec2 from=ray.xy/max(.2,-ray.z)-vec2(-.2,.92);
      float a=atan(from.x,-from.y),r=length(from);
      float s=noise(vec2(a*7.+.05*clock,.21*clock))*noise(vec2(a*19.+4.,.37*clock+9.));
      c+=vec3(.42,.72,.66)*s*exp(-1.1*r)*(1.5+.8*mass.x);
      // Reefs in the distance. In a chase they fly past.
      vec2 p=ray.xy/max(.2,-ray.z);
      for(int i=0;i<3;i++){
        float k=float(i),x=p.x*(1.6+.8*k)+stream*(.035+.045*k)+7.*k+salt;
        float top=-.62+.05*k+.34*(noise(vec2(x*1.1,k))-.5)+.12*(noise(vec2(x*3.7,k+4.))-.3)+.05*noise(vec2(x*13.,k));
        float ground=smoothstep(.02,-.02,p.y-top);
        vec3 rock=mix(deep(ray)*.8,vec3(.003,.022,.05),.22+.24*k);
        rock*=1.+.5*smoothstep(-.3,0.,p.y-top);
        c=mix(c,rock,ground);
      }
      return c;
    }`,
  );
  // Sea grass bends in the same current. In a chase it streams past.
  sheet(
    w,
    758,
    3,
    18,
    /* glsl */ `
    float y=st.y;
    float width=(.076+.054*B.z)*(.12+.86*sin(pi*pow(y,.71)));
    float x=30.*(fract(id*.3471+.02*E.x-stream*.05)-.5);
    float z=-13.+15.*fract(id*.18931);
    float h=(.7+.5*smoothstep(2.4,6.4,abs(x)))*(1.5+.8*C.x+.6*F.y+.4*A.z);
    p=vec3(x,-(9.6-z)*.41-1.1+y*h,z);
    p.y-=24.*pow(max(0.,1.-y),8.);
    p.x+=y*(.33*sin(y*4.6+swift*.74+z)+.31*C.y)-y*y*1.3*turnOf.w*currentPlan.y;
    p.xz+=turn(y*3.+B.w)*vec2(width*(2.*st.x-1.),0.);
    vec3 col=hash21(vec2(id,salt))>.86?vec3(.9,.3,.16):vec3(.1,.5,.34);
    paint=col*(.01+.2*y*y)*(.66+.57*D.z)*(.7+.6*st.x);
    paint=mix(deep(normalize(p-cameraPosition)),paint,smoothstep(-15.,-2.,z));
  `,
    { code: `uniform vec4 currentPlan,turnOf;${lightGLSL}` },
  );
  scatter(
    w,
    2600,
    /* glsl */ `
    float k=fract(id*.0742+swift*.011+.05*C.y);
    p=vec3(24.*(fract(id*.85192-stream*.06)-.5),k*13.-6.5,-15.+20.*fract(id*.17361));
    p+=.6*A.xyz+.46*D.xyz;
    size=.012+.03*pow(fract(id*.734),6.);
    shape=vec2(1.+5.*turnOf.w,1.);
    paint=vec3(.55,.85,.95);
    alpha=falloff(k)*(.2+.35*lightBand(idx))*smoothstep(-16.,0.,p.z)*smoothstep(1.5,4.,distance(p,cameraPosition));
  `,
    { code: 'uniform vec4 turnOf;uniform float stream;' },
  );
}
