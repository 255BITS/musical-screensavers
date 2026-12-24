import { sheet } from './stage.js';
import { asideGLSL } from './comb-words.js';

export const shared = /* glsl */ `
uniform highp sampler2D roll;
uniform float rollAt,lee;
uniform vec4 heroAt,ray,fan,surf;
// Before a great moment: how far everything has drawn in, the colors let go on
// it (strength, how far out they are), and in how many arms and rings.
uniform vec4 wind,boom;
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
  // Seven colors, as everybody knows.
  float lane=sat(x)*7.,f=fract(lane);
  float hue=(floor(lane)+smoothstep(.15,.85,f))/7.;
  // Each color has a voice of its own; between two of them it is a bit of both.
  float at_=clamp(lane-.5,0.,6.);
  int k=int(floor(at_)),l=min(k+1,6);
  float ago=max(0.,r/fan.w-.05),level=0.;
  for(int i=0;i<3;i++){
    float when=ago+.09*float(i);
    level+=.333*mix(heard(k*17/10,when),heard(l*17/10,when),smoothstep(.1,.9,at_-float(k)));
  }
  float note=smoothstep(.14,.8,level);
  vec3 c=mix(vec3(.9,.88,.82),spectral(hue*.94+.03),smoothstep(.12,.4,fan.y));
  float front=smoothstep(0.,1.6,(ray.z-.3)*11.-r);
  return c*edge*front*fan.z*(.3+1.1*note*note)*(.8+.2*bell((f-.5)*3.));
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
vec3 evening(vec2 p){
  float h=max(0.,p.y-surf.y);
  vec3 c=mix(dusk[2]*.85,dusk[1],smoothstep(0.,.5,h));
  c=mix(c,dusk[0],smoothstep(.25,1.25,h));
  // Bars of cloud, lit from below.
  vec4 own=fieldAt(neuralB,field1,16,vec2(p.x*.5+.004*clock,h*1.4)+salt);
  float bank=fbm(vec2(p.x*1.1+.012*clock+salt,h*6.+.3*own.x)),low=fbm(vec2(p.x*1.1+.012*clock+salt,(h+.05)*6.+.3*own.x));
  float thick=smoothstep(.42,.72,bank)*smoothstep(1.3,.3,h);
  c=mix(c,mix(dusk[1]*.55,dusk[2]*1.1,sat(.35+4.*(bank-low))),.62*thick);
  // What the rainbow in the sea was.
  vec2 o=p-vec2(.18*lee,surf.y-.35);
  float x=(length(o)-1.24)/.2;
  if(x>-.1&&x<1.1){
    float lane=sat(1.-x)*7.;
    float level=heard(int(min(floor(lane),6.)*1.7),.4*abs(o.x));
    c+=spectral(1.-x)*smoothstep(-.02,.1,x)*smoothstep(1.02,.9,x)*(.13+.3*level*level)*surf.z*smoothstep(0.,.3,h);
  }
  vec2 cell=p*26.;
  float k=hash21(floor(cell)+3.);
  c+=vec3(.8,.85,1.)*step(.93,k)*bell(9.*length(fract(cell)-.5+.6*(vec2(fract(k*57.),fract(k*91.))-.5)))
    *smoothstep(.55,1.2,h)*(.5+.5*sin(2.*clock+k*90.));
  // Far hills.
  float hill=.022+.05*fbm(vec2(p.x*2.3+salt,1.))+.018*noise(vec2(p.x*9.,salt));
  c=mix(c,mix(dusk[1]*.42,dusk[2]*.4,.35),smoothstep(.003,-.003,h-hill));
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
  c+=vec3(.012,.17,.23)*(exp(-2.1*under)*.75+.9*net*exp(-3.4*under))*step(surf.x,1.3);
  return c;
}
vec3 mirror(vec2 p){
  float far=surf.y-p.y,z=1./(far+.03);
  vec2 q=vec2(p.x*z,z)*vec2(1.6,2.2);
  float rip=noise(q+vec2(0.,1.1*swift))+.5*noise(q*2.3-vec2(.7*swift,0.))-.75;
  vec3 c=evening(vec2(p.x+.05*rip,surf.y+far*(1.1+.9*rip)+.02))*(.62-.35*far);
  // The fire of the balloons on the water.
  vec2 h=heroAt.xy/3.24;
  float glow=.3+1.6*sq(heard(0,.03));
  c+=vec3(1.,.5,.2)*glow*.35*bell((p.x-h.x+.12*rip)*5.)*(.4+smoothstep(.0,.5,rip))*smoothstep(0.,.1,far);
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
float flare(float n){return smoothstep(.25,.85,heard(int(mod(n*5.,12.)),.03+.05*mod(n,4.)));}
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
void creature(int n){
  hero=n==0;
  readFields(n*95+89);
  float i=float(n);
  kin=i;
  drift=swift*.53+2.*A.x+i*2.4;
  dim=1.;
  caught=vec3(0.);
  kind=vec2(i,flare(i));
  bool drawn=wind.x>0.||foretold.y>0.;
  if(drawn)kind.y=kind.y*(1.-.8*wind.x)+foretold.y;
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
  // In the air they hang where there is room.
  vec3 up=vec3(side*(3.+5.4*fract(i*.353+.2))+.4*sin(.2*drift),-1.2+7.*fract(i*.618+.1)+.25*sin(.5*drift),-2.-.75*i);
  origin=mix(origin,up,surf.z);
  size=mix(size,.62+.2*fract(i*.616),surf.z);
  // One of them swims to the end of a written row and takes it into its crown.
  float tied=n==1?smoothstep(0.,.55,wordsTake.x)*(1.-smoothstep(.35,1.,wordsTake.y))*step(.001,wordsTake.z):0.;
  origin=mix(origin,tieAt.xyz+vec3(.03*sin(.7*drift),.04*sin(.9*drift),0.),tied);
  size=mix(size,tieAt.w,tied);
  // The little ones lean in with it and are blown back.
  if(drawn)origin.xy+=(heroAt.xy-origin.xy)*(.24*wind.x-.1*foretold.y);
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
vec3 envelope(float a,float v){
  float r,y;
  if(v<.6){float f=v/.6*1.98;r=sin(f);y=cos(f);}
  else{float t=(v-.6)/.4;r=mix(.917,.17,t)+.07*sin(pi*t);y=-.398-1.02*t;}
  r*=.95+.05*sqrt(abs(sin(8.*a)));
  return vec3(r*cos(a),y,r*sin(a))*1.12+vec3(0.,.2,0.);
}
vec3 flesh(float a,float v,float k){
  if(k<=0.)return jelly(a,v);
  if(k>=1.)return envelope(a,v);
  return mix(jelly(a,v),envelope(a,v),k);
}
// What hangs under the balloon.
vec3 hang(vec3 q){
  if(!hero)q.xz=rolls*q.xz;else q=heroFrame*q;
  return origin+q*size;
}
`;

export const fleet = /* glsl */ `
    creature(12-idx);
    float a=st.x*tau,v=1.-st.y;
    // Above the water it has the other shape.
    see(carry(vec3(0.,1.-2.2*v,0.)));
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

export const cloth = /* glsl */ `
varying vec3 normal_;
vec3 dyed(float h){
  vec3 c=spectral(h);
  return mix(c/max(max(c.r,c.g),c.b),vec3(1.,.9,.75),.08)*.86;
}
vec3 silk(){
  if(scr.y<lineAt(scr.x))discard;
  vec3 v=normalize(cameraPosition-at),n=normalize(normal_);
  if(dot(n,v)<0.)n=-n;
  float g=st.x*8.,k=floor(g),s=fract(g)-.5,y=1.-st.y;
  vec3 cream=vec3(.95,.84,.66);
  float px=1.2*fwidth(g);
  vec3 base;
  int sort=kind.x<.5?0:(style+int(kind.x+.5))%3;
  float shift=.21*kind.x;
  if(sort==0){
    // The plates of the combs, grown until they nearly touch.
    float rung=y*15.,part=floor(rung);
    float in_=smoothstep(.31+px,.31-px,abs(s));
    base=mix(cream,dyed(fract((part+.5)/15.*.92+shift)),in_);
  }else if(sort==1){
    float half_=floor(st.x*16.);
    base=mod(half_,2.)<.5?cream:dyed(fract((floor(half_*.5)+.5)/8.+shift));
  }else{
    float z=y*8.+1.6*abs(s),part=floor(z);
    base=mod(part,2.)<.5?dyed(fract(part/9.+shift)):cream;
  }
  base=mix(base,dyed(fract(.02+shift)),smoothstep(.055,.05,y));
  base=mix(base,vec3(.13,.05,.05),smoothstep(.955,.965,y));
  // Tapes over the seams, and the panels between.
  float tape=min(abs(abs(s)-.5),abs(s));
  base*=1.-.45*bell(tape/(.012+px*.6));
  float panel=fract(y*15.);
  base*=1.-.12*bell(min(panel,1.-panel)*22.);
  vec3 sun=normalize(vec3(-.55*lee,.25,.8));
  float day_=sat(dot(n,sun)*.75+.25),edge=1.-sat(dot(n,v));
  vec3 c=base*(dusk[0]*.6+dusk[1]*(.35+.3*n.y)+mix(dusk[2],vec3(1.),.25)*.62*day_);
  // The burner lights it from inside, on its own note.
  float fire=.22+1.25*kind.y;
  c+=base*base*vec3(1.35,.85,.45)*fire*(.25+1.1*bell((y-.8)*1.9))*(1.-.45*edge);
  c+=dusk[2]*.18*edge*edge*edge;
  // It comes out of the sea dripping.
  float wet_=exp(-9.*(scr.y-lineAt(scr.x)))*step(surf.x,1.3)*step(-1.2,surf.x);
  c=mix(c,c*.5+vec3(.05,.12,.16),.7*wet_);
  float away=smoothstep(9.,22.,scr.z);
  return mix(c,mix(dusk[1],dusk[2],.4)*.8,.45*away);
}
`;

// Two long lines hang from the body, with a fringe of fine ones. In the air they
// are strings of flags.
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
      vec3 q=origin+vec3(side*.17,-1.9,.05)*size;
      q+=vec3(lee*(1.5*s)+side*.2*s,-.95*sin(1.5*s)+.06*sin(9.*s-3.*swift+side)*s,.2*side*s)*size*1.2;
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
    paint=mix(paint,vec3(.2,.11,.07),surf.z);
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
      // A flag, broad at the string.
      vec3 r=from-vec3(0.,.17*size*q,0.)+vec3(.03*sin(4.*swift+j)*q,0.,0.);
      p=mix(p,r,surf.z);
      along=mix(along,vec3(0.,-1.,0.),surf.z);
      wide=mix(wide,.045*size*(1.-q)*step(.5,mod(j,2.)),surf.z);
      paint=mix(paint,(spectral(fract(j*.5/7.))*.9+.08)*(dusk[2]*.8+.25),surf.z);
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
