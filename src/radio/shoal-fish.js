import { sheet } from './stage.js';
import { bodiesGLSL as whaleGLSL } from './pelagic-bodies.js';
import { bodiesGLSL, crowd } from './shoal-bodies.js';
import { leapGLSL } from './shoal-leap.js';
import { SEA, litGLSL, seaGLSL } from './shoal-water.js';

const [golden, silver] = crowd;
const total = golden.all + silver.all;

// How much of their full color the burst brings out, for as long as it lasts.
const vividGLSL = 'float vivid(){return smoothstep(0.,.08,ball.w)*(1.-smoothstep(1.1,1.6,ball.w));}';

// Every small fish, wherever it is.
const schoolGLSL = /* glsl */ `
${whaleGLSL}
${bodiesGLSL}
${leapGLSL}
uniform vec4 currentPlan;
uniform vec4 turnOf; // seconds of rain, meeting, beat, rush
uniform vec4 ball; // how many are in it, how tight, turn, seconds since it burst
${vividGLSL}
uniform vec4 spout_,fall_; // where the whale blows; which way it flew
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
  // Lower than the keel, and back from two who meet.
  q=vec3(1.2,.72,1.)*q*(1.+.25*turnOf.y)-vec3(0.,.55,3.4*turnOf.y);
  return q;
}
// Its seat in the shark that its shoal makes: place, way it looks, outward.
void seatOf(int slot,int j,int skin,out vec3 p,out vec3 f,out vec3 n,out float len,out vec3 at0){
  float gape=way[slot].w;
  if(j<skin){
    float k=(float(j)+.5)/float(skin),a=tau*fract(float(j)*.6180340);
    float t=lengthwise(1,k);
    vec3 q=bodyAt(1,a,t);
    vec3 df=bodyAt(1,a,max(0.,t-.015))-bodyAt(1,a,t+.015),da=bodyAt(1,a+.05,t)-bodyAt(1,a-.05,t);
    n=normalize(cross(df,da)+vec3(1e-6,0.,0.));
    // Room for the eye of the golden one.
    float near=0.;
    if(slot==0){
      vec2 e=q.xy-vec2(.93,.05);
      float r=length(e);
      q.xy+=e*(sqrt(r*r+.0062)/max(r,.002)-1.)*step(.05,abs(q.z));
      near=smoothstep(.2,.09,length(q.xy-vec2(.93,.05)));
    }
    float upper=step(lipAt(1,q.x),q.y);
    q.y+=(upper*2.-1.)*.012*smoothstep(0.,.1,q.x-hinge(1).x);
    at0=q;
    vec3 mouth=gapeAt(1,q,gape,upper);
    f=df;
    if(q.x>hinge(1).x)f=gapeAt(1,q+.05*normalize(df),gape,upper)-mouth;
    vec4 r=hullAt(1,t);
    len=mix(.6,1.,smoothstep(.05,.35,r.w+.5*(r.y-r.z)))*.142*(1.-.45*near);
    // The outermost never quite hold still.
    float loose=step(.86,fract(float(j)*.4391));
    p=mouth+n*(.018*fract(float(j)*.7548)+loose*(.03+.02*sin(3.*swift+id)));
    f+=loose*.012*vec3(0.,sin(4.*swift+id),cos(3.1*swift+id));
  }else{
    int m=j-skin,id0=8;
    for(int i=8;i<16;i++)if(float(m)>=finPlan[i].x&&finPlan[i].z>0.)id0=i;
    vec4 plan=finPlan[id0];
    float k=float(m)-plan.x,row=floor(k/plan.y),ray=k-row*plan.y;
    float c=(ray+.5+.24*(mod(row,2.)*2.-1.))/plan.y,s=.06+.92*(row+.5)/plan.z;
    vec3 q=finAt(id0,c,s,how[slot].y);
    f=finAt(id0,c,max(0.,s-.06),how[slot].y)-finAt(id0,c,s+.06,how[slot].y);
    vec3 dc=finAt(id0,min(1.,c+.05),s,how[slot].y)-finAt(id0,max(0.,c-.05),s,how[slot].y);
    n=normalize(cross(f,dc)+vec3(0.,0.,1e-6));
    at0=vec3(q.x,s+2.,q.z);
    p=q;
    len=.13*(1.-.35*s);
  }
  vec3 ahead=swimming(slot,p+.04*normalize(f));
  p=swimming(slot,p);
  f=turned(slot,normalize(ahead-p));
  n=turned(slot,n);
  // Light comes through a fin.
  if(j>=skin&&n.z<0.)n=-n;
  len*=how[slot].x;
  p=toWorld(slot,p);
}
// The sea monster: gold on its back, silver below, with a crest and two paddles.
void wormSeat(int kind,int j,int skin,out vec3 p,out vec3 f,out vec3 n,out float len){
  vec3 g,o;
  if(j<skin){
    float t=lengthwise(3,(float(j)+.5)/float(skin)),a=pi*fract(float(j)*.618034)+(kind==0?-.35:pi-.35)+(kind==0?.7:-.0)*(fract(float(j)*.618034));
    p=wormAt(a,t,g,o);
    len=.36*mix(.5,1.,smoothstep(.08,.3,t))*mix(1.,.55,smoothstep(.8,1.,t));
    f=-g;n=o;
  }else{
    float m=float(j-skin),k=fract(m*.7548),b=fract(m*.5698);
    if(kind==0){
      float t=.09+.76*b;
      p=wormAt(.5*pi,t,g,o);
      p+=(o-.5*-g)*.42*k*smoothstep(.07,.2,t)*(.7+.3*sin(40.*t));
      f=normalize(-g-.7*o);n=vec3(0.,0.,1.);len=.27;
    }else{
      float side=mod(m,2.)*2.-1.;
      p=wormAt(side>0.?-.15:pi+.15,.585,g,o);
      vec3 dir=normalize(vec3(currentSide*.55,-.75-.35*sin(1.3*clock+side),.55*side));
      p+=dir*1.7*k+g*(b-.5)*.75*sqrt(max(0.,1.-k*k));
      f=normalize(-dir-.3*g);n=normalize(cross(dir,g)+vec3(0.,0.,1e-4));len=.3;
      if(n.z<0.)n=-n;
    }
  }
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
  p=toWorld(4,arched(p).zyx);
  f=archedWay(q.z,f);n=archedWay(q.z,n);
  f=turned(4,normalize(f.zyx));
  n=turned(4,n.zyx);
}
// Before a moment every fish joins one great ball under the keel: three golden
// arms and three silver ones, wound round it from pole to pole.
const vec3 heart=vec3(0.,-.4,-1.1);
void ballSeat(int kind,int j,int all,float lot,out vec3 p,out vec3 f,out vec3 n,out float lit_){
  float inner=step(.8,lot),z=1.-2.*(float(j)+.5)/float(all),wide=kind==0?.56:.44;
  float way_=currentSide,arm=float(j%3)+(kind==0?0.:.56)+wide*fract(float(j)*.618034);
  float a=arm*tau/3.+way_*(1.2+2.6*ball.y)*z+ball.z*(1.+.35*inner);
  float r=sqrt(max(0.,1.-z*z));
  n=vec3(r*cos(a),r*sin(a),z);
  f=normalize(vec3(-sin(a),cos(a),0.)*way_+.001);
  // Its pole leans towards us, so that one looks into the whirl.
  n.yz=turn(-.5)*n.yz;f.yz=turn(-.5)*f.yz;
  float size=mix(2.25,1.4,ball.y)*(1.+.05*beat(0))*(1.-.35*inner);
  // The silver arms lie deeper, and a few cannot keep up.
  size*=kind==0?1.03:.93;
  size+=(.25+.5*fract(lot*91.7))*step(.955,fract(lot*37.3));
  // The burst throws them out, wide and high, and the water stops them.
  float t=ball.w,far=1.-exp(-6.*t);
  p=heart+n*size+far*n*vec3(4.6,3.7,1.6)*(.45+.75*fract(lot*7.31))-vec3(0.,1.7*t*t,0.);
  f=normalize(mix(f,n,smoothstep(0.,.08,t)));
  // Rings of light run in to the pole, faster and faster.
  float ring=bell(5.*(z+1.-2.*fract(3.*ball.y*ball.y)))*step(t,0.);
  lit_=(1.-.6*inner)*(1.+.7*ring*ball.y+.25*exp(-3.*t)*step(.001,t));
}
float luckOf(float k){return hash21(vec2(id,k*31.7));}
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
  // Nobody leaves the water by accident.
  float roof=${(SEA - 0.5).toFixed(1)}-path.y;
  path.y=${(SEA - 0.5).toFixed(1)}-.5*(roof+sqrt(roof*roof+.35));
  vec3 outward=normalize(cross(dir,vec3(0.,1.,0.)));
  float len=(.262+.07*A.x+.05*D.w+.05*F.x)*1.15;
  held=0.;
  vec3 way0=path,dir0=dir;
  float len0=len;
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
  float inWorm=smoothstep(.45*lot,.45*lot+.9,acts.z);
  if(inWorm>0.){
    wormSeat(kind,j,skin,sp,sf,sn,sl);
    path=mix(path,sp,inWorm)+cross(vec3(0.,0.,1.),sp-path)*.35*inWorm*(1.-inWorm);
    dir=normalize(mix(dir,sf,inWorm)+1e-4);
    outward=mix(outward,sn,inWorm);
    len=mix(len,sl,inWorm);
    held=max(held,inWorm);
  }
  float inWhale=smoothstep(.4*lot,.4*lot+.9,acts.w);
  if(inWhale>0.){
    whaleSeat(kind,j,skin,sp,sf,sn);
    path=mix(path,sp,inWhale)+cross(vec3(0.,0.,1.),sp-path)*.35*inWhale*(1.-inWhale);
    dir=normalize(mix(dir,sf,inWhale));
    outward=mix(outward,sn,inWhale);
    len=mix(len,.102*how[4].x,inWhale);
    held=max(held,inWhale);
    // Out of the blowhole goes a fountain of them.
    float blow=spout_.w*step(kind==0?.93:.9,fract(id*.4391));
    if(blow>0.){
      float s=fract(.42*swift+lot),turn_=id*2.4,out_=.5+.9*fract(id*.7331);
      vec3 v=out_*vec3(1.25*cos(turn_),0.,.7*sin(turn_));
      vec3 jet=spout_.xyz+v*s*1.35+vec3(0.,11.*s*(1.-s)*(.7+.35*fract(id*.27)),0.);
      path=mix(path,jet,blow);
      dir=normalize(v*1.35+vec3(0.,11.*(1.-2.*s),0.));
      outward=vec3(0.,0.,1.);
      len=.3*smoothstep(0.,.1,s)*smoothstep(1.,.9,s);
    }
    // After the leap they drop one by one, and are home once they are wet.
    if(turnOf.x>=0.){
      // The tail goes first, the head holds longest.
      float t=max(0.,turnOf.x-.35*lot-1.5*smoothstep(-1.15,1.05,dot(sp-seat[4].xyz,wayOf(4))/how[4].x));
      vec3 apart=sp-seat[4].xyz;
      vec3 fall=sp+t*(fall_.xyz+apart*vec3(.42,.5,.5)+.8*(vec3(luckOf(1.),luckOf(2.),luckOf(3.))-.5))-vec3(0.,1.5*t*t,0.);
      vec3 v=fall_.xyz+apart*.45-vec3(0.,3.*t,0.);
      float home=smoothstep(${(SEA - 0.1).toFixed(1)},${(SEA - 2.2).toFixed(1)},fall.y);
      fall.y=max(fall.y,-3.4);
      path=mix(fall,way0,home);
      dir=normalize(mix(mix(sf,v,smoothstep(0.,.5,t)),dir0,home));
      outward=mix(mix(sn,vec3(0.,0.,1.),smoothstep(0.,.5,t)),vec3(0.,.3,1.),home);
      len=mix(.102*how[4].x,len0,smoothstep(0.,1.2,t));
      held=1.-smoothstep(0.,.35,t);
    }
  }
  float inBall=0.,glint=1.;
  if(ball.x>0.){
    ballSeat(kind,j,all,lot,sp,sf,sn,sl);
    // After the burst the farthest turn back first, so that the new shape
    // closes on all sides at once.
    float order=mix(lot,sat(.12*lot+.2*distance(sp,path)),smoothstep(0.,.2,ball.w));
    inBall=smoothstep(0.,1.,sat(1.7*ball.x-.7*order));
    path=mix(path,sp,inBall)+cross(vec3(0.,0.,1.),sp-path)*.45*inBall*(1.-inBall);
    dir=normalize(mix(dir,sf,inBall)+1e-4);
    outward=mix(outward,sn,inBall);
    len=mix(len,.3,inBall);
    held=mix(held,1.-.6*smoothstep(0.,.2,ball.w),inBall);
    glint=mix(1.,sl,inBall);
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
    vec3 there=at0.y>1.?mix(dye[0],dye[1],smoothstep(2.1,2.9,at0.y))
      :mix(mix(vec3(1.,.86,.62),dye[1],smoothstep(-.13,-.03,at0.y)),dye[0],smoothstep(.0,.13,at0.y+.05*sin(17.*at0.x)));
    coat=mix(coat,there*(.9+.2*luck),smoothstep(.3,.9,inBody));
  }else{
    coat=mix(dye[2],vec3(.2,.36,.6),.75*luck);
    vec3 there=mix(vec3(.72,.8,.84),vec3(.13,.2,.29),smoothstep(-.09,-.01,at0.y));
    coat=mix(coat,there*(.85+.3*luck),inBody);
  }
  coat=mix(coat,kind==0?mix(dye[1],dye[0],luck):mix(vec3(.8,.93,1.),dye[2],luck),max(inBall,max(inWhale,inWorm)));
  if(ball.w>0.){
    // Thrown out they show their full colors.
    vec3 full=kind==0?mix(dye[1],dye[0],luck):mix(dye[2],vec3(.13,.5,1.),.7)*(.7+.4*luck);
    full=max(vec3(0.),mix(vec3(dot(full,vec3(.3333))),full,kind==0?1.65:1.3));
    coat=mix(coat,full,vivid());
  }
  paint=coat*glint;
  kindOf=float(kind);
  alpha=mix(smoothstep(-10.,1.5,path.z),1.,held);
  if(seen<=0.)return vec3(0.,0.,1e5);
  return path+len*seen*(dir*local.x+up*local.y+side*local.z);
}
`;

export function school(w) {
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
      fragmentCode: `varying vec3 big;varying float held;varying float kindOf;uniform vec4 leap_,ball;${vividGLSL}${seaGLSL}${litGLSL}`,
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
      // By night each of them glows a little.
      c+=night*wet(at-cameraPosition)*paint*(.16+.5*lightBand(int(kindOf+.5)*5))*(.4+.6*s*s);
      float ray=bell(2.4*sin(.62*at.x+.88*at.y+.71*at.z-.76*swift));
      c+=paint*ray*(.05+.3*lightLevel.z)*(1.-tail);
      // In the air the moon draws round the edge of them all.
      float edge=1.-abs(dot(normalize(big),normalize(cameraPosition-at)));
      c+=held*leap_.w*(paint*.22+vec3(.5,.72,1.)*(.12+paint)*pow(edge,2.5)*1.5);
      if(ball.w>0.)c=max(vec3(0.),mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.+.25*vivid()));
      gl_FragColor=vec4(mix(deep(at-cameraPosition),c,.2+.8*alpha),1.);
    `,
    },
  );
}

// The bodies themselves: the gray shark, the hulls that the golden one and the
// sea monster are laid on, and the two odd ones.
export function beasts(w) {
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
      vec2 e=(hide.xy-vec2(.93,.05))/.085;
      parts[0]*=vec3(.985,.93,.93);
      parts[0].z+=sign(hide.z)*step(.05,abs(hide.z))*.055*sqrt(max(0.,1.-dot(e,e)));
    }
    p=toWorld(who,parts[0]);
  `;
  const varying = `varying vec3 nrm,hide;varying float lipped;flat varying int who;uniform vec4 acts,way[5];${seaGLSL}${litGLSL}`;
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
  // Two eyed ones in small.
  sheet(w, 2, 72, 48, skinned('idx+2', '0'), {
    code,
    fragmentCode: varying + scales,
    fragment: /* glsl */ `
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      vec2 e=(hide.xy-vec2(.7,.105))/.098;
      float r=abs(hide.z)<=.03?9.:length(e);
      vec3 dark=who==2?vec3(.02,.1,.62):vec3(.86,.12,.01),light=who==2?vec3(.12,.62,1.):vec3(1.,.5,.06);
      vec3 s=scaleOf(vec2(-hide.x*15.,atan(hide.z,hide.y)*4.6));
      vec3 skin=mix(light,dark,smoothstep(-.12,.22,hide.y));
      skin=mix(skin,vec3(.95,.93,.82),.8*smoothstep(-.12,-.36,hide.y));
      float body=smoothstep(.62,.5,hide.x);
      skin*=mix(1.,.55+.6*s.x*s.x+.25*hash21(s.yz),body);
      skin*=1.-.5*bell((hide.x-.52-.5*sq(hide.y))*42.);
      float bands=smoothstep(.5,.75,sin(11.*hide.x+.6));
      skin=mix(skin,vec3(.97,.95,.9),.75*bands*smoothstep(.55,.4,hide.x)*smoothstep(-.7,-.5,hide.x));
      vec3 c=lit(skin,n,at,.35)+night*.12*skin;
      // The mouth inside.
      c=mix(c,vec3(.16,.012,.012)*(.4+.6*smoothstep(1.,.7,hide.x)),lipped);
      vec3 ball=mix(vec3(1.,.95,.8),vec3(.03,.015,.01),smoothstep(.86,.93,r));
      ball=mix(vec3(.004),ball,smoothstep(.52,.58,r));
      ball*=.55+.6*sat(dot(n,sun)+.3);
      ball+=smoothstep(.17,.1,length(e-vec2(-.18,.22)));
      c=mix(c,ball,1.-smoothstep(.93,1.,r));
      gl_FragColor=vec4(c,1.);
    `,
  });
  // What the golden shark is laid on. The blue fish is the pupil of its eye.
  sheet(w, 1, 90, 60, skinned('0', '1'), {
    code,
    fragmentCode: varying,
    fragment: /* glsl */ `
      if(noise(hide.xy*23.)>smoothstep(.95,1.4,acts.x))discard;
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      float r=abs(hide.z)<=.03?9.:length(hide.xy-vec2(.93,.05))/.085;
      vec3 c=lit(mix(dye[0]*.34,vec3(.5,.24,.08),smoothstep(.1,-.15,hide.y)),n,at,.05);
      c=mix(c,vec3(.2,.012,.012)*(.4+.6*smoothstep(1.,.7,hide.x)),smoothstep(.0,.3,lipped));
      vec3 ball=mix(vec3(1.,.95,.8),mix(dye[1],vec3(1.),.25),smoothstep(.7,.8,r));
      ball=mix(ball,vec3(.05,.02,.01),smoothstep(.86,.93,r))*(.55+.6*sat(dot(n,sun)+.3));
      gl_FragColor=vec4(mix(c,ball,1.-smoothstep(.95,1.02,r)),1.);
    `,
  });
  // And the sea monster.
  sheet(
    w,
    1,
    18,
    130,
    /* glsl */ `
    vec3 g,o;
    p=wormAt(tau*st.x,.004+.992*st.y,g,o)-.07*o*smoothstep(0.,.1,st.y);
    nrm=o;hide=vec3(st.x,st.y,0.);lipped=0.;who=0;
  `,
    {
      code,
      fragmentCode: varying,
      fragment: /* glsl */ `
      if(noise(hide.xy*vec2(14.,60.))>smoothstep(1.,1.45,acts.z))discard;
      float back=sin(tau*hide.x);
      vec3 c=lit(mix(vec3(.2,.27,.34),dye[0]*.4,smoothstep(-.3,.1,back)),normalize(nrm),at,.05);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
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
      c=mix(c,mix(vec3(.02,.003,.004),vec3(.3,.07,.07),smoothstep(.22,.05,lipped)),smoothstep(0.,.08,lipped));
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
  // Teeth in both sharks.
  sheet(
    w,
    120,
    2,
    3,
    /* glsl */ `
    who=idx/60;lipped=0.;
    float upper=float((idx/30)%2),k=(float(idx%30)+.5)/15.-1.,back=st.x;
    float turn_=1.32*k+.045*(2.*st.x-1.)*(1.-st.y);
    float x=.74+.325*cos(turn_),z=.158*sin(turn_)*1.02;
    float tall=.062*(1.-.45*abs(k))*(.8+.4*hash21(vec2(float(idx),3.)))*(1.+.15*upper);
    vec3 q=vec3(x-.012*st.y,lipAt(1,x)+(upper*2.-1.)*(.008-tall*st.y),z*(1.-.08*st.y));
    q=gapeAt(1,q,way[who].w,upper);
    hide=vec3(x,st.y,0.);
    p=toWorld(who,swimming(who,q));
    nrm=turned(who,vec3(.3,.2,sign(z)));
    if(way[who].w<.06||(who==1?acts.y>along(.74+.325*cos(1.32*k)):acts.x<1.5))p=vec3(0.,0.,1e5);
  `,
    {
      code,
      fragmentCode: varying,
      fragment: `gl_FragColor=vec4(lit(vec3(.95,.93,.84)*(.6+.4*hide.y),normalize(nrm),at,.4),1.);`,
    },
  );
  // Fins: eight of the gray shark, seven of each odd one.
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
  sheet(w, 14, 24, 12, finShape('idx/7+2', 'idx%7'), {
    code,
    fragmentCode: varying,
    order: 3,
    material: { transparent: true, depthWrite: false },
    fragment: /* glsl */ `
      vec3 n=normalize(nrm);
      if(dot(n,cameraPosition-at)<0.)n=-n;
      float rays=pow(.5+.5*cos(hide.y*52.),3.),edge=smoothstep(.7,1.,hide.z);
      vec3 skin=who==2?mix(vec3(.03,.2,.9),vec3(.5,.85,1.),hide.z):mix(vec3(.95,.2,.02),vec3(1.,.75,.3),hide.z);
      vec3 c=lit(skin*(.65+.6*rays),n,at,.1)+skin*.22*pow(sat(dot(normalize(at-cameraPosition),sun)*.5+.6),2.);
      float torn=1.-smoothstep(.93,1.,hide.z+.05*sin(hide.y*52.));
      gl_FragColor=vec4(c,torn*.92*(1.-.35*edge));
    `,
  });
}
