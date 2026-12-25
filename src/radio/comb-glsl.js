import { sheet } from './stage.js';
import { asideGLSL } from './comb-words.js';

export const shared = /* glsl */ `
uniform highp sampler2D roll;
uniform float rollAt,lee;
uniform vec4 heroAt,ray,fan,surf;
// Before a great moment: how far everything has drawn in, the colors let go on
// it (strength, how far out they are), and in how many arms and rings.
uniform vec4 wind,boom;
// The rings round it while it is quiet: how strong, and how far they were blown out.
uniform vec2 halo;
uniform mat3 heroFrame;
uniform vec3 dusk[3];
uniform int style;
uniform float littles;
// Band k, that many seconds ago.
float heard(int k,float ago){
  float x=rollAt-clamp(ago,0.,4.1)*30.;
  int n=int(floor(x));
  float a=texelFetch(roll,ivec2(k,n&127),0).r,b=texelFetch(roll,ivec2(k,(n+1)&127),0).r;
  return mix(a,b,x-float(n));
}
// The rainbow, from red at 0 to violet at 1.
vec3 spectral(float x){
  x=sat(x);
  return vec3(1.,.06,.05)*bell((x-.04)*5.2)+vec3(1.,.45,.02)*bell((x-.24)*6.6)+vec3(.62,.8,.03)*bell((x-.4)*7.4)
    +vec3(.04,1.,.3)*bell((x-.54)*7.)+vec3(.02,.5,1.)*bell((x-.71)*6.6)+vec3(.42,.1,1.)*bell((x-.91)*5.6);
}
// The same as it leaves the animal: deep, as light through old glass is, with
// little yellow and no part as pale as another.
vec3 jewel(float x){
  x=sat(x);
  return vec3(1.,.015,.05)*bell((x-.05)*5.4)+vec3(.8,.25,.01)*bell((x-.23)*8.5)+vec3(.03,.55,.16)*bell((x-.43)*7.)
    +vec3(.0,.3,.6)*bell((x-.62)*7.6)+vec3(.03,.12,1.)*bell((x-.78)*6.4)+vec3(.42,.02,.9)*bell((x-.96)*6.);
}
// How far a single thread of the light strays from its color. Many plates
// split it, each at its own angle, so that the colors are woven and not laid
// side by side.
float stray=0.;
// Where the water stands on the glass of the camera.
float lineAt(float x){
  return surf.x+.016*sin(3.1*x+1.6*swift)+.008*sin(8.3*x-2.3*swift)+.014*mass.x*sin(5.2*x+3.*swift);
}
float day(){return surf.w;}
// The light that leaves the animal towards d. x: which color it is.
vec3 splitAt(vec2 d,out float x){
  x=0.;
  if(fan.z<=0.||ray.z<.3)return vec3(0.);
  float r=length(d),a=atan(d.y,d.x)-fan.x;
  a=mod(a+pi,tau)-pi;
  x=.5-lee*a/fan.y;
  float edge=smoothstep(-.02,.05,x)*smoothstep(1.02,.95,x);
  if(edge<=0.)return vec3(0.);
  float lane=sat(x)*7.,f=fract(lane),hue=sat(x);
  // Each color has a voice of its own; between two of them it is a bit of both.
  float at_=clamp(lane-.5,0.,6.);
  int k=int(floor(at_)),l=min(k+1,6);
  float ago=max(0.,r/fan.w-.05),level=0.;
  for(int i=0;i<3;i++){
    float when=ago+.09*float(i);
    level+=.333*mix(heard(k*17/10,when),heard(l*17/10,when),smoothstep(.1,.9,at_-float(k)));
  }
  float note=smoothstep(.14,.8,level);
  vec3 c=mix(vec3(.9,.88,.82),1.25*jewel(hue*.94+.03+stray),smoothstep(.12,.4,fan.y));
  float front=smoothstep(0.,1.6,(ray.z-.3)*11.-r);
  return c*edge*front*fan.z*(.42+.88*note*note)*(.88+.12*bell((f-.5)*3.));
}
`;

// What every drawn thing passes on: its place on the glass and the color that falls on it.
export const seen = /* glsl */ `
${shared}
varying vec3 scr,caught;
varying vec2 kind;
float wet(){return smoothstep(.002,-.002,scr.y-lineAt(scr.x));}
`;

// Air and sea and the surface between them.
export const air = /* glsl */ `
// Above the sea there is no evening and no air to speak of: a black sky, a last
// glow along the water, and what stands drowned far out.
float drowned(float x){
  float hill=.012+.03*fbm(vec2(x*2.3+salt,1.));
  for(int k=0;k<2;k++){
    float g=x*(7.+6.*float(k))+salt*3.1+17.*float(k),n=floor(g),r=hash21(vec2(n,3.+float(k)));
    float s=abs(fract(g)-.5-.5*(r-.5)),tall=step(.45,r)*(.05+.13*fract(r*37.))/(1.+.7*float(k));
    // A tower, and its spire.
    hill=max(hill,tall*.55*smoothstep(.075,.06,s));
    hill=max(hill,tall*(1.-s/.055));
  }
  return hill;
}
vec3 evening(vec2 p){
  float h=max(0.,p.y-surf.y);
  vec3 c=mix(dusk[2]*.42,dusk[1],smoothstep(0.,.17,h));
  c=mix(c,dusk[0],smoothstep(.12,.95,h));
  // Bars of cloud, lit from below.
  vec4 own=fieldAt(neuralB,field1,16,vec2(p.x*.5+.004*clock,h*1.4)+salt);
  float bank=fbm(vec2(p.x*1.1+.012*clock+salt,h*7.+.3*own.x)),low=fbm(vec2(p.x*1.1+.012*clock+salt,(h+.05)*7.+.3*own.x));
  float thick=smoothstep(.4,.7,bank)*smoothstep(1.1,.15,h);
  c=mix(c,dusk[0]*.6+dusk[2]*.22*smoothstep(0.,.25,bank-low)*exp(-5.*h),.85*thick);
  vec2 cell=p*30.;
  float k=hash21(floor(cell)+3.),star=length(fract(cell)-.5+.6*(vec2(fract(k*57.),fract(k*91.))-.5));
  c+=mix(vec3(.55,.7,1.),vec3(1.,.8,.6),fract(k*313.))*step(.8,k)*(.12+1.5*pow(fract(k*71.),9.))*bell((17.-8.*pow(fract(k*71.),9.))*star)
    *smoothstep(.12,.6,h)*(1.-.9*thick)*(.75+.25*sin(1.3*clock+k*90.));
  float hill=drowned(p.x);
  c=mix(c,dusk[0]*.5+dusk[2]*.035,smoothstep(.003,-.003,h-hill));
  return c;
}
vec3 deep(vec2 p){
  float high=sat(.5+.5*p.y);
  vec4 own=fieldAt(neuralA,field3,8,p*.8+.02*clock+salt);
  vec3 c=mix(vec3(.0015,.003,.014),mix(vec3(.004,.022,.06),dye[0]*.07,.4),high*high);
  c+=mix(dye[2],dye[0],.5)*.012*bell((p.y+1.)*1.6)*bell(p.x+.6*lee);
  vec2 d=p-vec2(1.5*lee,1.7);
  float a=atan(d.x,-d.y)+.02*own.x;
  float shaft=noise(vec2(a*8.,.13*swift))*noise(vec2(a*21.+4.,-.1*swift));
  c+=mix(dye[0],vec3(.08,.5,.65),.6)*shaft*exp(-1.05*length(d))*(.5+1.7*surf.w)*(1.+.3*own.z);
  // Just under the surface it is bright.
  float under=max(0.,surf.x-p.y);
  vec2 q=vec2(p.x/(.25+under),1./(.25+under));
  float net=pow(1.-abs(2.*fbm(q*vec2(2.2,2.6)+vec2(.2*swift,.35*swift))-1.),5.);
  c+=vec3(.012,.17,.23)*(exp(-2.1*under)*.75+.9*net*exp(-3.4*under))*smoothstep(1.5,.9,surf.x);
  return c;
}
vec3 mirror(vec2 p){
  float far=surf.y-p.y,z=1./(far+.03);
  vec2 q=vec2(p.x*z,z)*vec2(1.6,2.2);
  float rip=noise(q+vec2(0.,1.1*swift))+.5*noise(q*2.3-vec2(.7*swift,0.))-.75;
  vec3 c=evening(vec2(p.x+.05*rip,surf.y+far*(1.1+.9*rip)+.02))*(.8-.35*far);
  // What stands lit above it runs down the swell in broken streaks.
  vec2 h=heroAt.xy/3.24;
  float streak=smoothstep(-.1,.6,rip),x=(p.x-h.x+.16*rip)*3.1;
  c+=mix(vec3(.16,.2,.5),spectral(.5-.34*lee*x),.75)*(.05+.2*streak)*bell(x)*surf.z*smoothstep(0.,.08,far)*exp(-1.2*far);
  return c;
}
vec3 sky(vec3 dir,vec2 xy){
  float l=lineAt(xy.x);
  if(xy.y<l)return deep(xy);
  return xy.y>surf.y?evening(xy):mirror(xy);
}
`;

// One body with two shapes. v runs from the crown to the mouth.
export const animal = /* glsl */ `
${shared}
varying vec3 scr,caught;
varying vec2 kind;
vec3 origin;
float size,drift,dim,kin;
bool hero;
mat2 tilt,rolls;
void see(vec3 p){
  vec4 c=projectionMatrix*viewMatrix*vec4(p,1.);
  scr=vec3(c.xy/c.w*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.),c.w);
}
${asideGLSL}
uniform vec4 tieAt;
// How bright one burns: its own voice, over the last half second, so that a
// stroke swells in it and does not flash.
float flare(float n){
  int k=int(mod(n*5.,12.));
  float sum=0.;
  for(int i=0;i<6;i++)sum+=heard(k,.03+.09*float(i));
  return smoothstep(.1,.8,sum/6.);
}
// What falls on a little one, taken over its whole width: a thread of light
// narrower than it lights only so much of it, and comes on as it crosses.
vec3 caughtBy(vec2 d,float wide){
  float r=max(length(d),1e-3),a=mod(atan(d.y,d.x)-fan.x+pi,tau)-pi;
  float half_=.5*abs(fan.y),own=wide/r,x;
  float to=fan.x+clamp(a,-.9*half_,.9*half_);
  float share=smoothstep(half_+own,max(0.,half_-own),abs(a))*min(1.,.25+half_/max(own,1e-3));
  vec3 c=splitAt(r*vec2(cos(to),sin(to)),x)*share;
  // The thread is white and follows every note: a little one takes only a
  // gleam of it, or it would flash.
  float most=mix(.14,.8,smoothstep(.08,.5,abs(fan.y)));
  return c*min(1.,most/max(max(c.r,c.g),max(c.b,1e-3)));
}
// The middle of one long line of the great animal, as strand() has it.
vec3 lash(float side,float s,float t){
  s*=1.-.62*wind.x+.16*foretold.y;
  vec3 q=heroAt.xyz+heroFrame*vec3(side*1.22,.12,0.)*heroAt.w;
  q+=normalize(vec3(lee*.62+side*.16,-1.,-.1))*s*3.4*heroAt.w;
  float loose=s*heroAt.w;
  q.x+=loose*(.5*sin(5.2*s-1.3*t+side)+.18*sin(11.*s-2.1*t+2.*side));
  q.y+=loose*.2*sin(6.3*s-1.1*t+2.*side);
  q.z+=loose*.6*cos(4.1*s-t+side*1.7);
  return q;
}
// The little ones keep clear of those lines and their fringes, each on its own
// side of them. Measured as we see it.
vec3 clearOf(vec3 o,float side,float body){
  float t=1.1*(swift*.53+2.*texelFetch(neuralA,fieldCell(field1,89),0).x);
  float f=8.45/(8.45-o.z),over=0.;
  vec2 j=o.xy*f;
  for(int l=0;l<2;l++){
    float which=float(l)*2.-1.;
    vec3 a=lash(which,.1,t);
    a.xy*=8.45/(8.45-a.z);
    float top=smoothstep(a.y+1.5,a.y-.1,j.y),x=a.x;
    for(int k=1;k<7;k++){
      vec3 b=lash(which,.1+.15*float(k),t);
      b.xy*=8.45/(8.45-b.z);
      x=mix(x,b.x,sat((a.y-j.y)/max(.05,a.y-b.y)));
      a=b;
    }
    float d=.78*heroAt.w+body*f-(j.x-x)*side;
    over=max(over,.5*(d+sqrt(d*d+.12))*top);
  }
  o.x+=side*over/f*(1.-surf.z);
  return o;
}
// Where they stand in the air: odd ones across from the great one, even ones on
// its side. In units of half the height of the picture.
const vec2 berth[12]=vec2[12](vec2(1.17,.35),vec2(-1.39,-.2),vec2(.55,-.06),vec2(-.92,-.12),vec2(1.6,-.2),vec2(-1.16,.55),
  vec2(1.32,-.43),vec2(-1.64,.42),vec2(.93,-.47),vec2(-1.71,-.48),vec2(1.7,-.5),vec2(-1.13,-.52));
void creature(int n){
  hero=n==0;
  readFields(n*95+89);
  float i=float(n);
  kin=i;
  drift=swift*.53+2.*A.x+i*2.4;
  dim=1.;
  caught=vec3(0.);
  kind=vec2(i,0.);
  bool drawn=wind.x>0.||foretold.y>0.;
  if(hero){origin=heroAt.xyz;size=heroAt.w;if(drawn)size*=1.-.17*wind.x+.09*foretold.y;return;}
  // Each rises from under the picture and leaves over the top of it, the far
  // ones by a longer way, for more of them is in view.
  float far=-1.9-.55*i,half_=(8.45-far)*.39,low=-half_-1.,high=half_+2.6;
  float age=fract(.147*i+.21+.108*littles/(high-low));
  tilt=turn((.4*sin(drift*.44)+.35*E.x)*(1.-surf.z)*smoothstep(0.,.8,abs(surf.x)));
  rolls=turn(.121*drift+.56*C.y);
  size=.3+.32*fract(i*.616)+.07*F.y;
  float side=n%2==0?-1.:1.;
  origin=vec3(side*(2.9+5.6*fract(i*.353)+.31*C.x),low+(high-low)*age,far+.7*E.y);
  if(n!=1)origin=aside(origin,1.5*size);
  origin.x+=.7*sin(.61*drift+.82*age);
  // In the air they stand far out over the water, a fleet of them.
  // Each has a place where it covers no other, on the side it comes from. They
  // go back into the distance first and grow there, or two would pass through
  // one another on the way.
  float e=side==lee?2.*floor((i+1.)*.5):2.*floor((i+1.)*.5)-1.;
  float out_=4.5+.62*e*e,deep_=8.45+out_;
  vec2 on=berth[int(clamp(e,1.,12.))-1]*vec2(-lee,1.);
  vec3 up=vec3(on*deep_*.384+.3*vec2(sin(.2*drift),sin(.31*drift)),-out_);
  float back=1.-surf.z;
  origin=mix(origin,up,vec3(vec2(1.-back*back),1.-back*back*back));
  size=mix(size,1.+.5*fract(e*.616),surf.z*surf.z);
  // One of them swims to the end of a written row and takes it into its crown.
  float tied=n==1?smoothstep(0.,.55,wordsTake.x)*(1.-smoothstep(.35,1.,wordsTake.y))*step(.001,wordsTake.z):0.;
  origin=mix(origin,tieAt.xyz+vec3(.03*sin(.7*drift),.04*sin(.9*drift),0.),tied);
  size=mix(size,tieAt.w,tied);
  // The little ones lean in with it and are blown back.
  if(drawn)origin.xy+=(heroAt.xy-origin.xy)*(.24*wind.x-.1*foretold.y);
  origin=mix(clearOf(origin,side,size),origin,tied);
  float lane;
  vec2 seen=origin.xy*8.45/(8.45-origin.z)-heroAt.xy;
  caught=caughtBy(seen,.9*size*8.45/(8.45-origin.z))*smoothstep(1.5,3.,length(seen));
}
vec3 turned(vec3 p){
  if(hero)return heroFrame*p;
  p.xz=rolls*p.xz;
  p.xy=tilt*p.xy;
  return p;
}
vec3 carry(vec3 p){return origin+turned(p*size);}
vec3 jelly(float a,float v){
  float u=min(v/.84,1.),q=sat((v-.84)/.16);
  float f=u*2.45,r=pow(max(sin(f),0.),.8),y=cos(f);
  // Two lobes hang down to the left and right of the mouth. They open and close.
  float lobe=sq(cos(a)),low=smoothstep(.25,1.,u);
  float swim=sin(1.7*drift-1.5*u);
  float hang=1.42+.07*swim;
  if(wind.x>0.||foretold.y>0.)hang*=1.-.34*wind.x+.12*foretold.y;
  y*=y<0.?mix(.55,hang,lobe):1.;
  r*=1.+low*(.2*lobe+.1*swim*lobe-.14*(1.-lobe));
  r*=1.-.04*cos(8.*a)*smoothstep(0.,.25,u)*(1.-low);
  r*=1.+.03*sin(1.3*drift-4.*u)+.035*punch.x*sin(pi*u);
  y+=low*(.035*sin(7.*a+1.9*drift)+.025*sin(12.*a-2.3*drift));
  r=mix(r,.16,q*q*(3.-2.*q));
  y+=.5*q;
  return vec3(r*cos(a)*.98,1.08*y+.06,.76*r*sin(a));
}
// In the air: a spire, a tall dome, a gallery, walls and a hem of long points
// hanging down. Its eight ribs stand where the combs were.
vec3 vault(float a,float v){
  float r,y,hem=0.;
  if(v<.2){float t=v/.2;r=.006+.115*t*t;y=2.75-1.2*t;}
  else if(v<.56){float t=(v-.2)/.36;r=.121+.8*(1.-pow(1.-t,1.85));y=1.55-1.45*t;}
  else if(v<.62){float t=(v-.56)/.06;r=.921+.07*sin(pi*t);y=.1-.08*t;}
  else if(v<.88){float t=(v-.62)/.26;r=.921+.05*t*t;y=.02-.95*t;}
  else{float t=(v-.88)/.12;hem=t;r=.971-.1*t*t;y=-.93-.02*t;}
  float at_=abs(cos(4.*a));
  // Between the ribs the glass still swells a little, as a bell does.
  r*=.96+.045*sqrt(1.-at_*at_)+.05*pow(at_,12.)+.012*sin(1.3*drift-3.*v);
  y-=.95*hem*pow(at_,3.);
  return vec3(r*cos(a),y,r*sin(a));
}
vec3 flesh(float a,float v,float k){
  if(k<=0.)return jelly(a,v);
  if(k>=1.)return vault(a,v);
  return mix(jelly(a,v),vault(a,v),k);
}
// What is built onto the vault.
vec3 hang(vec3 q){
  if(!hero)q.xz=rolls*q.xz;else q=heroFrame*q;
  return origin+q*size;
}
`;

export const fleet = /* glsl */ `
    creature(12-idx);
    kind.y=flare(kin);
    float a=st.x*tau,v=1.-st.y;
    // Above the water it has the other shape.
    see(carry(vec3(0.,1.15-2.3*v,0.)));
    float k=smoothstep(-.14,.14,scr.y-surf.x);
    vec3 q=flesh(a,v,k),qa=flesh(a+.03,v,k)-q,qv=flesh(a,v+.015,k)-q;
    if(v>.98)qv=q-flesh(a,v-.015,k);
    vec3 nn=cross(qa,qv);
    // The crown is a point.
    normal_=turned(v<.01?vec3(0.,1.,0.):normalize(nn));
    p=carry(q);
    paint=mix(dye[0],dye[1],sat(.75-v*.7+.23*A.y+.19*E.w));
    alpha=(hero?1.:.8)*dim;
    see(p);
`;

export const masonry = /* glsl */ `
varying vec3 normal_;
// A pointed light in a wall: s across it, t from its foot to its point.
float lancet(float s,float t,float half_,float px,float py){
  float w=half_*(1.-pow(sat((t-.55)/.45),1.7));
  return smoothstep(px,-px,abs(s)-w)*smoothstep(-py,py,t)*smoothstep(1.+py,1.-py,t);
}
// What the light becomes in there: pale where it goes in, and where it leaves
// every window has the color that leaves on that side.
vec3 stained(vec3 n){
  if(kind.x>.5){
    // The far ones burn low, all with the fire that lies along the water.
    return (dusk[2]*1.1+vec3(.05,.035,.02))*(.45+.6*fract(kind.x*.618));
  }
  float a=mod(atan(n.y-.15,n.x)-fan.x+pi,tau)-pi;
  float x=.5-lee*a/2.6,out_=smoothstep(-.6,.75,dot(normalize(n.xy+1e-4),vec2(cos(fan.x),sin(fan.x))));
  return mix(vec3(.1,.15,.8),spectral(x)*1.15,out_);
}
vec3 built(){
  vec3 v=normalize(cameraPosition-at),n=normalize(normal_);
  if(dot(n,v)<0.)n=-n;
  float g=st.x*8.,bay=floor(g),s=fract(g)-.5,y=1.-st.y;
  float px=max(1e-4,fwidth(g)),py=max(1e-4,fwidth(y)),nv=sat(dot(n,v));
  // Windows in tiers, small and many: in the spire a slit to a side, down the
  // dome one, two, three and four, an arcade in the gallery, tall lights in the
  // walls and a row of little ones under them.
  vec3 tier=y<.2?vec3(.07,.175,1.):y<.305?vec3(.225,.3,1.):y<.39?vec3(.31,.385,2.):y<.48?vec3(.395,.475,3.)
    :y<.56?vec3(.485,.553,4.):y<.62?vec3(.572,.612,8.):y<.835?vec3(.64,.83,3.):y<.88?vec3(.843,.874,6.):vec3(.885,.99,1.);
  float high=tier.y-tier.x,column=s*tier.z+.5*mod(tier.z+1.,2.),wn=floor(column+.5),ws=column-wn;
  float t=(tier.y-y)/high,wpx=px*tier.z,wpy=py/high;
  float pane=lancet(ws,t,.36,wpx,wpy);
  // The tall ones have a mullion, and a small round light in their points.
  float tall=step(.15,high);
  pane*=1.-tall*bell(ws/(.018+.7*wpx))*step(t,.66)*.9;
  if(y>.88)pane=lancet(abs(s)-.5,(1.-y)/.1,-.06+.17*sat((1.-y)/.1),px,py*10.)*.8;
  // Lead between the panes; too fine to see, it only darkens them.
  vec2 q=vec2(ws*3.+t*high*50.,ws*3.-t*high*50.),w=fwidth(vec2(g*tier.z*3.+y*50.,g*tier.z*3.-y*50.)),f=abs(fract(q)-.5);
  float fine=smoothstep(.6,.2,max(w.x,w.y));
  float lead=mix(.8,smoothstep(.0,.06+.5*max(w.x,w.y),min(.5-f.x,.5-f.y)),fine);
  float own=hash21(vec2(wn+bay*17.+kind.x*5.,floor(tier.x*200.)));
  float cell=hash21(floor(q)+own*91.);
  float glassy=mix(.68,.35+.75*cell*step(.08,cell),fine)*(.3+.95*own);
  // Light runs down through it as it ran down the combs.
  int voice=int(mod(bay*1.5+kind.x,12.));
  float pulse=.5*(heard(voice,.05+1.2*y)+heard(voice,.2+1.2*y));
  float grime=fbm(vec2(st.x*46.,y*13.)+kind.x*5.);
  vec3 tone_=stained(n);
  float burn=(.34+.5*pulse*pulse+.3*kind.y)*(.45+.75*nv)*(.55+.8*smoothstep(.2,.7,grime));
  // Brightest low in the dome, over the lamp.
  burn*=.55+.75*bell((y-.62)*2.6);
  vec3 c=mix(tone_,tone_*tone_*1.3,1.-glassy)*pane*lead*glassy*burn*(kind.x<.5?1.75:1.6);
  // A hot heart low in every window.
  c+=mix(tone_,vec3(1.,.8,.55),.35)*pane*lead*burn*own*own*.8*bell(ws*4.)*bell((t-.3)*3.);
  // Black stone and iron. The one beam lights the side it comes from.
  vec3 to=normalize(vec3(-cos(ray.x),-sin(ray.x),.35));
  float ridge=smoothstep(.1,.02,abs(abs(s)-.5)),edge=1.-nv;
  vec3 bump=normalize(n+.5*(grime-.5)*v);
  float day_=pow(sat(dot(bump,to)),1.5)*(kind.x<.5?ray.y:.25);
  float course=smoothstep(.0,.12+2.*py*60.,abs(fract(y*60.)-.5))*smoothstep(1.,.3,py*60.)+smoothstep(.3,1.,py*60.)*.8;
  vec3 stone=mix(vec3(.006,.0065,.01),vec3(.03,.028,.031),grime*(.5+.5*course));
  vec3 wall=stone*(.35+7.*day_)*(1.+.9*ridge)+vec3(.6,.68,.85)*.07*day_*pow(edge,3.);
  wall+=dusk[2]*(.05+.13*pow(edge,3.))*smoothstep(.2,-.7,n.y)*(.4+grime);
  wall+=tone_*.02*burn;
  // The plates of the combs still beat along the ribs, as small lights.
  float row=y*46.,far=fwidth(row);
  float bead=mix(bell((fract(row)-.5)*4.5),.4,smoothstep(.4,1.2,far))*bell((abs(s)-.5)*26./(1.+14.*px));
  float wave=pow(.5+.5*sin(tau*(y*4.5-.35*swift)+bay*.5),4.);
  c=mix(wall,c,pane);
  c+=spectral(fract(1.1*y-.12*swift+.06*bay))*bead*wave*(.3+.5*pulse)*smoothstep(.03,.12,y)*smoothstep(.98,.9,y)*(kind.x<.5?1.:.4);
  // It comes out of the sea dripping.
  float wet_=exp(-9.*max(0.,scr.y-lineAt(scr.x)))*smoothstep(1.5,.9,abs(surf.x));
  c+=vec3(.01,.05,.07)*wet_*(.3+edge);
  return mix(c,dusk[1]*.5+dusk[2]*.06,.86*smoothstep(12.,52.,scr.z));
}
`;

// Two long lines hang from the body, with a fringe of fine ones. In the air they
// trail down to the water, with small lamps at the ends of the fringe.
export function strands(w, others, glass) {
  const twigs = 68;
  const line = /* glsl */ `
  vec3 strand(float side,float s){
    float t=1.1*drift;
    vec3 from=carry(vec3(side*.5,.02,0.));
    vec3 p=from+turned(vec3(side*.72*smoothstep(0.,.16,s),.1*smoothstep(0.,.1,s),0.))*size;
    float lead=hero?1.:.0;
    vec3 way=normalize(vec3(lee*mix(.0,.62,lead)+side*.16,-1.,-.1));
    if(wind.x>0.||foretold.y>0.)s*=1.-.62*wind.x+.16*foretold.y;
    p+=way*s*(hero?3.4:2.7)*size;
    float loose=s*size;
    p.x+=loose*(.5*sin(5.2*s-1.3*t+side)+.18*sin(11.*s-2.1*t+2.*side));
    p.y+=loose*.2*sin(6.3*s-1.1*t+2.*side);
    p.z+=loose*.6*cos(4.1*s-t+side*1.7);
    if(surf.z>0.){
      vec3 q=origin+vec3(side*.4,-1.05,.1)*size;
      q+=vec3(lee*1.5*s*s+side*.3*s+.12*s*sin(3.*s-.5*swift+side),-1.25*s+.1*s*sin(4.*s-.7*swift),.2*side*s)*size;
      p=mix(p,q,surf.z);
    }
    return p;
  }
  void ribbon(inout vec3 p,vec3 along,float x,float wide){
    vec3 v=normalize(cameraPosition-p);
    p+=normalize(cross(along,v)+1e-5)*x*wide;
  }
`;
  const code = `${animal}${line}`;
  sheet(
    w,
    2 * (others + 1),
    2,
    64,
    /* glsl */ `
    float side=idx%2==0?-1.:1.,s=1.-st.y,x=st.x*2.-1.;
    creature(idx/2);
    p=strand(side,s);
    vec3 on=strand(side,s+.01)-p;
    float far=distance(p,cameraPosition);
    ribbon(p,on,x,max(.0011*far,(hero?mix(.017*(.3+.7*smoothstep(0.,.12,s)),.007,surf.z):.012)*(1.-.6*s)*size));
    float pulse=heard(hero?int(4.+side):int(mod(kin,12.)),1.6*s);
    paint=mix(mix(dye[1],dye[2],.5),vec3(1.),.35)*(.3+.35*day()+.9*pulse*pulse);
    paint+=2.*caught;
    paint=mix(paint,vec3(.1,.13,.2)*(.5+pulse),surf.z);
    alpha=(hero?.9:.5)*dim*(1.-.5*s)*mix(smoothstep(0.,.05,s),1.,surf.z)*(hero?1.:1.-surf.z);
    see(p);
  `,
    {
      order: 4,
      code,
      material: glass,
      fragmentCode: seen,
      fragment: /* glsl */ `
      float in_=alpha*bell((st.x-.5)*2.6)*mix(1.-wet(),wet(),1.-surf.z);
      gl_FragColor=vec4(paint*in_,in_*mix(.3,1.,surf.z));
    `,
    },
  );
  sheet(
    w,
    2 * twigs,
    1,
    18,
    /* glsl */ `
    float side=idx%2==0?-1.:1.,j=float(idx/2),q=1.-st.y,x=st.x*2.-1.;
    vec4 own=A;
    creature(0);
    float s=.08+.9*(j+.5)/${twigs}.;
    vec3 from=strand(side,s),on=normalize(strand(side,s+.012)-from);
    float flip=idx/2%2==0?-1.:1.;
    vec3 out_=normalize(cross(on,vec3(.2*own.x,.15*own.y,1.)))*flip;
    // Each hangs behind, and curls when the wave comes by.
    float long_=(.75+.28*own.z)*pow(sin(pi*min(1.,.12+.86*s)),.7)*size;
    if(wind.x>0.||foretold.y>0.)long_*=1.-.7*wind.x+.3*foretold.y;
    float wave=3.*q-5.*s-1.7*swift+own.w;
    vec3 way=normalize(out_*(.8-.35*q)+on*.42+vec3(0.,-.42*q,0.)+.22*vec3(sin(wave),0.,cos(wave)));
    p=from+way*long_*q+out_*.12*sin(2.2*wave)*q*q*size;
    float far=distance(p,cameraPosition);
    float wide=max(.0007*far,.0085*(1.-.7*q)*size);
    vec3 along=way;
    float hue=fract(s*1.6-.12*swift+.1*own.x);
    float bead=pow(.5+.5*cos(tau*(q*5.-.7*swift+s*3.)),6.);
    float pulse=heard(int(s*11.),1.2*s+.4*q);
    paint=mix(vec3(.7,.85,1.),spectral(hue),.55)*(.13+.2*day()+(.35+.9*pulse*pulse)*bead);
    if(surf.z>0.){
      // A thread straight down, dark but for the lamp at its end.
      vec3 r=from-vec3(0.,(.1+.3*fract(j*.618))*size*q,0.)+vec3(.02*sin(.9*swift+j)*q,0.,0.);
      p=mix(p,r,surf.z);
      along=mix(along,vec3(0.,-1.,0.),surf.z);
      wide=mix(wide,max(.0008*far,.0035*size)*(1.+1.6*smoothstep(.86,.95,q)),surf.z);
      paint=mix(paint,vec3(.03,.04,.07)+spectral(hue)*smoothstep(.84,.94,q)*(.5+.8*pulse),surf.z);
    }
    ribbon(p,along,x,wide);
    alpha=.9*(1.-.55*q);
    alpha=mix(alpha,1.,surf.z);
    see(p);
  `,
    {
      order: 4,
      code,
      material: glass,
      fragmentCode: seen,
      fragment: /* glsl */ `
      float in_=alpha*mix(bell((st.x-.5)*2.6)*wet(),1.-wet(),surf.z);
      gl_FragColor=vec4(paint*in_,in_*mix(.25,1.,surf.z));
    `,
    },
  );
}
