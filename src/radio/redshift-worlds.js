// The six films, and which picture shows which of them. q: place in the picture (up to
// 3.1, 2.1, and 4.7 wide on the screen of the house).
import { ground, pitch } from './redshift-plan.js';

export const worldGLSL = /* glsl */ `
uniform vec4 reel;    // picture with the first film, first that he has been through, run, lamp
uniform vec4 anchor;  // where the camera is, how high the road, the curtain, light on the road
uniform vec4 loot;    // how far he has robbed them, whether the moon is gone, its glasses
uniform vec3 runner;  // the hare that got out
uniform float order[6];
uniform vec2 shade;
uniform vec2 scope;   // the picture that is on the screen, and how far it has widened
const float apart=${pitch.toFixed(1)};
const float low=${ground.toFixed(2)};
int filmAt(float i){return int(order[int(mod(i-reel.x+.5,6.))]+.5);}
// In the house one picture grows as wide as the screen.
float wide(float i){return i==scope.x?mix(2.86,4.7,scope.y):2.86;}
float windowAt(float x){return abs(x-scope.x*apart)<wide(scope.x)+.5?scope.x:floor(x/apart+.5);}
// What he took from picture i at x is no longer there.
bool robbed(float i,float x){return i>=reel.y&&loot.x>i*apart+x;}
float ridge(float x,float seed){return noise(vec2(x,seed))*.65+.25*noise(vec2(x*2.7,seed+4.))+.1*noise(vec2(x*7.1,seed+9.));}
float disc(vec2 q,float r,float e){return smoothstep(e,-e,length(q)-r);}
float dash(vec2 q,vec2 a,vec2 b,float r,float e){
  vec2 d=b-a;
  return smoothstep(e,-e,length(q-a-d*sat(dot(q-a,d)/dot(d,d)))-r);
}
// A moon of plaster that is not pleased with all this running; specs: its paper glasses.
vec3 plasterMoon(vec2 q,float specs,float e){
  float r=length(q);
  vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));
  float crater=noise(q*3.7+4.)*.6+.4*noise(q*9.+1.);
  float lit=.5+.62*sat(dot(n,normalize(vec3(-.55,.5,.7))))-.2*smoothstep(.55,.75,crater);
  for(int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    vec2 p=q-vec2(.34*s,.2);
    lit-=.32*exp(-9.*dot(p*vec2(1.,1.4),p*vec2(1.,1.4)));
    lit+=.55*disc(p*vec2(1.,1.5),.15,e*2.);
    vec2 g=vec2(-.05,-.03);
    lit-=.95*disc(p-g,.075,e*2.);
    lit-=.55*dash(p,vec2(-.2,.19-.05*s),vec2(.2,.19+.05*s),.035,e*2.);
    // Cheeks.
    vec2 c=q-vec2(.48*s,-.24);
    lit+=.2*exp(-11.*dot(c,c));
  }
  lit+=.32*exp(-60.*pow(abs(q.x+.03),2.))*smoothstep(-.28,-.1,q.y)*smoothstep(.28,.1,q.y);
  lit-=.35*exp(-90.*dot(q-vec2(.02,-.24),q-vec2(.02,-.24)));
  float smile=abs(length((q-vec2(0.,-.1))*vec2(.8,1.))-.4);
  lit-=.7*smoothstep(.045,.015,smile)*smoothstep(-.3,-.38,q.y);
  vec3 c=vec3(lit);
  if(specs>0.){
    vec2 p=vec2(q.x,q.y-.17-1.5*(1.-specs)),o=vec2(abs(p.x)-.4,p.y+.05*p.x*p.x);
    vec2 b=abs(o)-vec2(.4,.27);
    float card=length(max(b,0.))+min(max(b.x,b.y),0.)-.05;
    b=abs(o)-vec2(.25,.15);
    float lens=length(max(b,0.))+min(max(b.x,b.y),0.)-.05;
    if(p.y<-.12&&abs(p.x)<.13)card=1.;
    c=mix(c*(1.-.35*smoothstep(.12,.0,card)),vec3(1.05,1.,.9),smoothstep(e,-e,card));
    vec3 pane=(p.x<0.?vec3(1.5,.09,.07):vec3(.04,.62,1.35))*(.55+.5*smoothstep(-.2,.2,o.y));
    pane+=.45*smoothstep(.05,.0,abs(o.x+.5*o.y+.1));
    c=mix(c,pane,smoothstep(e,-e,lens));
  }
  return c;
}
vec2 par;     // how the eye slides over things that are further back
float which;  // the number of the picture
vec2 back(vec2 q,float deep){return q+par*deep;}
vec3 silent(vec2 q,float s,float f,float e){
  // Cut out of cardboard, stars on threads, no color.
  bool gone=loot.y>.5&&which>=reel.y;
  vec2 far=back(q,2.);
  vec3 c=vec3(.045+.13*smoothstep(-1.5,2.2,q.y))*(gone?.8:1.);
  // The rays of a painted sky.
  float ray=atan(far.y-.72,far.x-1.35);
  c*=.86+.28*smoothstep(-.1,.1,sin(ray*22.+.15*clock));
  for(int i=0;i<6;i++){
    float t=float(i);
    vec2 p0=back(q,.3+.25*t);
    float x=mod(t*1.37-.05*s+3.4,7.)-3.5,y=1.55-.75*hash21(vec2(t,3.))+.05*sin(clock*1.3+t);
    c+=.16*step(y,p0.y)*smoothstep(e+.006,.0,abs(p0.x-x));
    vec2 p=turn(.25*sin(clock+t))*(p0-vec2(x,y));
    float a=atan(p.y,p.x),r=length(p);
    c=mix(c,vec3(.7+.6*beat(i)+.25*step(0.,sin(a*5.+pi*.5))),smoothstep(e,-e,r-.13*(.68+.4*cos(5.*a))));
  }
  vec2 m=(q-vec2(1.35,.72))/.98;
  float r=length(m);
  if(gone){
    // A pale patch where it used to hang, and its hook.
    float a=atan(m.y,m.x);
    c+=.05*smoothstep(e,-e,r-1.)+.22*smoothstep(.03,.012,abs(r-1.))*step(.45,fract(a*3.82+.1*clock));
    vec2 p=turn(.12*sin(1.9*clock))*(q-vec2(1.35,2.3));
    c+=.5*smoothstep(e+.012,0.,abs(p.x))*step(-.9,p.y);
    c+=.6*smoothstep(e+.02,0.,abs(length(p+vec2(.0,1.02))-.12))*step(-p.x*.8,p.y+1.08);
  }else{
    c+=.3*exp(-2.6*max(0.,r-1.));
    c+=.5*smoothstep(e+.006,0.,abs(q.x-1.35))*step(1.,m.y);
    c=mix(c,plasterMoon(m,0.,e),smoothstep(e,-e,r-1.));
  }
  for(int i=0;i<4;i++){
    float t=float(i);
    vec2 p=back(q,1.7-.5*t);
    float x=p.x+s*(.1+.12*t),h=-.42-.4*t+.85*(ridge(x*(.7+.2*t),t*5.)-.5);
    float on=smoothstep(e,-e,p.y-h);
    c*=1.-.35*(1.-on)*exp(-9.*max(0.,p.y-h));
    c=mix(c,vec3(.4-.1*t)*(.4+.75*smoothstep(-.7,.05,p.y-h)),on);
    c+=.32*on*smoothstep(.045,.0,h-p.y);
  }
  vec2 g=vec2(q.x+f,q.y);
  vec3 boards=vec3(.27+.2*ridge(g.x*1.9,2.))*(.82+.18*smoothstep(.0,.05,abs(fract((q.y-low)*7.)-.5)));
  return mix(c,boards,smoothstep(e,-e,q.y-low-.22));
}
vec3 cowboyHat(vec2 p,vec3 c,float e){
  float brim=length(vec2(p.x,(p.y-.22*p.x*p.x-.02)*5.))-.62;
  float crown=max(abs(p.x)-.34+.1*p.y,abs(p.y-.24)-.24+.05*cos(p.x*9.));
  c=mix(c,vec3(1.02,.84,.54)*(.55+.55*sat(.6-p.x)),smoothstep(e,-e,crown));
  c=mix(c,vec3(.45,.05,.03),smoothstep(e,-e,max(crown,abs(p.y-.1)-.045)));
  return mix(c,vec3(1.1,.9,.6)*(.62+.4*sat(.6-p.x)),smoothstep(e*4.,-e*4.,brim));
}
vec3 west(vec2 q,float s,float f,float e){
  // In too much color.
  vec2 far=back(q,3.);
  vec3 c=mix(vec3(1.5,.5,.12),vec3(.5,.075,.2),smoothstep(-.7,1.,q.y));
  c=mix(c,vec3(.1,.05,.24),smoothstep(.7,2.3,q.y));
  vec2 m=back(q,1.2)-vec2(-1.15,.12);
  float r=length(m);
  c+=vec3(1.2,.5,.12)*.6*exp(-1.4*max(0.,r-1.1));
  c=mix(c,mix(vec3(2.4,.75,.16),vec3(2.4,1.6,.55),smoothstep(-1.,.9,m.y)),smoothstep(e,-e,r-1.1));
  // Long clouds, lit from below.
  float cloud=smoothstep(.5,.72,noise(vec2(far.x*.7+.06*s,far.y*5.))*.7+.3*noise(vec2(far.x*2.3,far.y*11.)));
  c=mix(c,mix(vec3(1.7,.55,.2),vec3(.5,.12,.25),smoothstep(-.2,1.6,q.y)),cloud*.6*smoothstep(-.6,.2,q.y));
  for(int i=0;i<3;i++){
    float t=float(i);
    vec2 p=back(q,2.2-.7*t);
    float x=p.x+s*(.05+.09*t)+t*2.;
    float cell=floor(x*.42),v=fract(x*.42)-.5;
    float tall=.45+.85*hash21(vec2(cell,t));
    float shape=smoothstep(.36,.2+.08*noise(vec2(p.y*5.,cell)),abs(v))*tall*(.9+.14*noise(vec2(x*3.,t)));
    float y=p.y+1.05+.2*t,on=smoothstep(e,-e,y-shape);
    float lit=sat(.55-2.2*v+.5*(noise(vec2(x*7.,p.y*1.5))-.5));
    vec3 rock=mix(vec3(.85,.24,.15),vec3(.3,.05,.075),t*.5)*(.45+.75*lit)*(.8+.3*step(.5,fract(p.y*4.6+.4*noise(vec2(x*2.,1.)))));
    // Dust lies between them.
    c=mix(c,mix(rock,vec3(1.1,.34,.13),(.5-.2*t)*smoothstep(.6,0.,y)),on);
  }
  // A train far off, which puffs on the beat.
  vec2 p=back(q,.6)+vec2(-3.4+mod(.5*clock+which*3.,11.)-2.,1.28);
  p.x=-p.x;
  float car=max(abs(p.y-.06)-.07,abs(fract(p.x*2.6)-.5)-.42);
  float train=smoothstep(e,-e,max(car,abs(p.x+.9)-.92));
  train=max(train,smoothstep(e,-e,max(abs(p.x-.16)-.17,abs(p.y-.05)-.06)));
  train=max(train,smoothstep(e,-e,max(abs(p.x-.26)-.025,abs(p.y-.15)-.07)));
  c=mix(c,vec3(.11,.03,.05),train);
  for(int i=0;i<4;i++){
    float t=float(i)+fract(clock*1.6);
    c=mix(c,vec3(1.,.72,.55),.5*smoothstep(4.5,1.,t)*disc(p-vec2(.26-.27*t,.25+.1*t),.045+.035*t,.04));
  }
  vec3 sand=mix(vec3(.95,.32,.1),vec3(.42,.1,.07),noise(vec2((q.x+f)*1.6,q.y*11.)));
  sand*=.75+.7*smoothstep(low-.4,low+.2,q.y);
  c=mix(c,sand,smoothstep(e,-e,q.y-low-.2));
  // One cactus wears a hat, until he has been there.
  float x=mod(q.x+f+5.5,14.)-7.;
  p=vec2(x,q.y-low-.12);
  float cactus=max(dash(p,vec2(0.),vec2(0.,1.45),.14,e),max(dash(p,vec2(.44,.62),vec2(.44,1.1),.09,e),dash(p,vec2(0.,.6),vec2(.44,.62),.08,e)));
  cactus=max(cactus,max(dash(p,vec2(-.4,.85),vec2(-.4,1.25),.085,e),dash(p,vec2(0.,.83),vec2(-.4,.85),.075,e)));
  float rib=.5+.5*sin(p.x*70.);
  c=mix(c,vec3(.04,.12,.07)*(.7+.5*rib)+vec3(.85,.3,.05)*smoothstep(-.02,-.13,p.x)*.6,cactus);
  c=mix(c,vec3(.02),(disc(p-vec2(-.06,1.3),.022,e)+disc(p-vec2(.06,1.3),.022,e))*.9);
  if(!robbed(which,1.5))c=cowboyHat(turn(.09+.08*sin(2.*clock))*(p-vec2(0.,1.5)),c,e);
  return c;
}
vec3 deep(vec2 q,float s,float f,float e){
  // Under the sea; nobody told him that hares cannot.
  vec2 far=back(q,2.5);
  vec3 c=mix(vec3(.004,.05,.14),vec3(.03,.46,.62),smoothstep(-1.9,2.3,q.y));
  float ray=noise(vec2((far.x+.55*q.y)*1.9+.2*clock,.3*clock))*noise(vec2((far.x+.5*q.y)*4.3-.13*clock,7.));
  c+=vec3(.25,.75,.8)*1.7*ray*smoothstep(-1.8,2.,q.y);
  // A whale, a long way off.
  vec2 w=back(q,2.)-vec2(3.2-mod(.22*clock+which*2.7,9.)+1.3,.95+.08*sin(.5*clock));
  w.y+=.09*sin(w.x*1.3-1.2*clock)*smoothstep(.2,1.8,w.x);
  float body=length(vec2(w.x*.55,w.y*(1.25+.7*smoothstep(0.,1.4,w.x))))-.55*smoothstep(1.75,.2,w.x+.3);
  float stock=sat((w.x-.3)/1.3);
  body=min(body,length(w-vec2(.3+1.3*stock,.0))-mix(.3,.06,sqrt(stock)));
  body=min(body,max(abs(w.y)-.75*(w.x-1.4),w.x-1.85+.55*abs(w.y)));
  body=min(body,length((turn(.7)*(w-vec2(-.2,-.42)))*vec2(1.,2.8))-.3);
  c=mix(c,mix(vec3(.015,.13,.24),vec3(.12,.42,.55),smoothstep(-.3,.5,w.y)),.85*smoothstep(e*2.,-e*2.,body));
  // A school of fish that turns together.
  for(int i=0;i<12;i++){
    float t=float(i);
    vec2 z=back(q,.3+.12*t);
    vec2 o=vec2(mod(hash21(vec2(t,1.))*8.-.35*s*.4-.4*clock,8.)-4.,.5+.75*sin(t*2.4)*.8+.14*sin(clock+t));
    vec2 p=(z-o)*vec2(-1.,1.);
    p.y+=.03*sin(7.*clock+t+p.x*9.);
    float fish=length(p*vec2(1.,2.3))-.17;
    fish=min(fish,max(abs(p.y)-.6*(-.1-p.x),-.31-p.x));
    vec3 hue=i%3==0?vec3(1.5,.62,.1):vec3(1.25,.9,.25);
    c=mix(c,hue*(.55+1.6*sat(p.y+.1))*(1.-.8*disc(p-vec2(.1,.02),.018,e)),smoothstep(e,-e,fish)*.95);
  }
  for(int i=0;i<3;i++){
    float t=float(i);
    vec2 z=back(q,1.2-.5*t);
    float x=z.x+f*(.4+.2*t),cell=floor(x*1.5),v=(fract(x*1.5)-.5)/1.5;
    float tall=.7+1.5*hash21(vec2(cell,t+3.));
    v+=.1*sin(z.y*3.2+1.4*clock+cell)*smoothstep(-1.7,0.,z.y);
    float leaf=smoothstep(e,-e,abs(v)-.05*(1.+.7*sin(z.y*17.+cell))*smoothstep(tall,tall-.7,z.y+1.7))*step(z.y,tall-1.7);
    c=mix(c,mix(vec3(.01,.2,.2),vec3(.04,.4,.13),t*.5)*(.75+.35*z.y+.5),leaf);
  }
  float x=q.x+f*.9,cell=floor(x/1.9);
  vec2 p=vec2((fract(x/1.9)-.5)*1.9,q.y+1.6);
  float a=atan(p.x,p.y),r=length(p);
  float edge=.62*(.55+.45*pow(abs(cos(a*4.5)),.6))*(.6+.6*hash21(vec2(cell,8.)));
  float coral=smoothstep(e,-e,r-edge)*step(0.,p.y);
  c=mix(c,mix(vec3(1.25,.2,.32),vec3(1.05,.5,.12),step(.5,hash21(vec2(cell,5.))))*(.25+1.1*r+.35*step(.5,fract(r*12.))),coral);
  float net=1.-abs(2.*noise(vec2((q.x+f)*2.4+.3*clock,q.y*13.-.2*clock))-1.);
  c=mix(c,vec3(.66,.66,.44)*(.5+.45*noise(vec2((q.x+f)*2.,q.y*14.)))+vec3(.2,.6,.5)*pow(net,5.),smoothstep(e,-e,q.y-low-.2));
  vec2 b=vec2(fract(q.x*1.1)-.5,fract(q.y*.55-.35*clock+hash21(vec2(floor(q.x*1.1),2.)))-.5)/vec2(1.1,.55);
  b.x+=.08*sin(q.y*6.);
  return c+vec3(.5,.9,.9)*smoothstep(e+.012,0.,abs(length(b)-.07));
}
vec3 snowball(vec2 p,float r){
  vec3 n=vec3(p,sqrt(max(0.,r*r-dot(p,p))))/r;
  return mix(vec3(.17,.28,.58),vec3(.95,1.02,1.1),sat(dot(n,normalize(vec3(-.5,.65,.55)))*.8+.2))+vec3(.0,.22,.13)*sat(n.y);
}
vec3 north(vec2 q,float s,float f,float e){
  // A winter night in the north.
  vec2 far=back(q,3.);
  vec3 c=mix(vec3(.07,.16,.4),vec3(.006,.012,.07),smoothstep(-1.,2.,q.y));
  float v=far.y-.45-.4*noise(vec2(far.x*.55+.1*clock,2.))-.2*sin(far.x*.9+.3*clock);
  float curtain=exp(-2.1*max(v,0.))*smoothstep(-.12,.05,v)*(.5+.6*noise(vec2(far.x*7.+2.*v,clock*.4)));
  c+=mix(vec3(.1,1.1,.55),vec3(.65,.18,1.),sat(v*.9))*curtain*(.75+.5*(beat(9)+.35*mass.x));
  vec2 cell=floor(far*8.);
  c+=vec3(.8,.9,1.1)*disc(fract(far*8.)-.5,.06+.05*hash21(cell+9.),.05)*step(.86,hash21(cell))*smoothstep(-.4,.6,q.y);
  // Mountains catch some of it.
  vec2 z=back(q,2.4);
  float top=-.55+1.1*(ridge(z.x*.6+.03*s,3.)-.4),on=smoothstep(e,-e,z.y-top);
  c=mix(c,mix(vec3(.12,.24,.46),vec3(.3,.62,.74),smoothstep(-.35,.02,z.y-top+.22*(ridge(z.x*3.,6.)-.5))),on);
  for(int i=0;i<3;i++){
    float t=float(i),wide_=1.25-.12*t;
    vec2 p=back(q,1.8-.6*t);
    float x=p.x+s*(.08+.1*t)+3.*t,n=floor(x/wide_),u=(fract(x/wide_)-.5)*wide_+.3*(hash21(vec2(n,t))-.5);
    float tall=1.15+.75*hash21(vec2(n,t+4.)),y=p.y+1.6-.14*(2.-t);
    float k=fract(y*3.6/tall),half_=.42*(1.-y/tall)*(.62+.5*(1.-k));
    float in_=smoothstep(e,-e,abs(u)-half_)*step(y,tall);
    vec3 tree=mix(vec3(.06,.15,.28),vec3(.012,.045,.09),t*.5)*(1.1-.8*u);
    tree=mix(tree,vec3(.45,.62,.95)*(.42+.3*t),smoothstep(.35,.1,k-.5*abs(u))*.85);
    c=mix(c,tree,in_);
  }
  // A house with a light on.
  float x=mod(back(q,.5).x+s*.3+5.,13.)-6.5;
  vec2 p=vec2(x,q.y+1.5);
  c=mix(c,vec3(.13,.045,.03)*(.8+.4*step(.5,fract(p.y*9.))),smoothstep(e,-e,max(abs(p.x)-.62,abs(p.y-.3)-.42)));
  c=mix(c,vec3(2.4,1.25,.35),smoothstep(e,-e,max(abs(abs(p.x)-.29)-.13,abs(p.y-.36)-.16)));
  c=mix(c,vec3(.6,.75,1.1),smoothstep(e,-e,max(abs(p.x)*.72+p.y-1.3,.62-p.y)));
  c+=vec3(1.,.5,.15)*.35*exp(-3.*length(p-vec2(0.,.3)));
  float snow=low+.2+.1*sin((q.x+f)*1.1);
  c=mix(c,mix(vec3(.27,.4,.72),vec3(.66,.84,1.1),smoothstep(-.5,.0,q.y-snow))*(.8+.25*noise(vec2((q.x+f)*2.,q.y*9.))),smoothstep(e,-e,q.y-snow));
  // Somebody made of snow, in a scarf, until he has been there.
  p=vec2(mod(q.x+f+5.5,14.)-7.,q.y-low-.1);
  vec2 o=p-vec2(0.,.34);
  if(length(o)<.46+e)c=mix(c,snowball(o,.46),smoothstep(e,-e,length(o)-.46));
  o=p-vec2(0.,.98);
  if(length(o)<.33+e)c=mix(c,snowball(o,.33),smoothstep(e,-e,length(o)-.33));
  o=p-vec2(-.03,1.48);
  if(length(o)<.26+e)c=mix(c,snowball(o,.26),smoothstep(e,-e,length(o)-.26));
  float cold=robbed(which,1.5)?1.:0.,shiver=cold*.014*sin(31.*clock);
  o.x+=shiver;
  c=mix(c,vec3(.03),disc(o-vec2(-.11,.06),.032,e)+disc(o-vec2(.07,.06),.032,e));
  c=mix(c,vec3(1.5,.46,.06),smoothstep(e,-e,max(abs(o.y+.02)-.05*(1.+(o.x+.03)*3.2),max(-.33-o.x,o.x+.01))));
  c=mix(c,vec3(.04),smoothstep(.02,.008,abs(length(o-vec2(-.02,mix(.02,-.26,cold)))-.13))*mix(step(o.y,-.06),step(-.2,o.y),cold));
  c=mix(c,vec3(.05,.03,.03),max(dash(p,vec2(.3,1.05),vec2(.72,1.36),.02,e),dash(p,vec2(-.3,1.05),vec2(-.7,.86),.02,e)));
  if(cold<.5){
    float band=max(abs(p.y-1.24+.12*p.x*p.x)-.075,abs(p.x)-.29);
    vec2 t=p-vec2(.17,1.2);
    t.x-=.04*sin(3.*clock-5.*t.y);
    float tail=max(abs(t.x)-.085,abs(t.y+.27)-.27);
    vec3 wool=mix(vec3(1.05,.06,.05),vec3(1.05,1.,.92),step(.5,fract(p.x*4.5)));
    c=mix(c,mix(vec3(1.05,.06,.05),vec3(1.05,1.,.92),step(.5,fract(t.y*5.)))*.92,smoothstep(e,-e,tail));
    c=mix(c,wool,smoothstep(e,-e,band));
  }
  for(int i=0;i<3;i++){
    float z_=1.6+float(i)*1.5;
    vec2 g=q*z_+vec2(s*.5+.3*sin(clock+float(i)),clock*1.3);
    vec2 h=fract(g)-.5,r=vec2(hash21(floor(g)),hash21(floor(g)+7.))-.5;
    c+=vec3(.75,.85,1.)*disc(h-.6*r,.06,.04)*step(.35,hash21(floor(g)+3.));
  }
  return c;
}
vec3 storm(vec2 q,float s,float f,float e){
  // A storm as they made it on the stage: rows of painted waves on cranks.
  vec2 far=back(q,3.);
  vec3 c=mix(vec3(.95,.62,.3),vec3(.06,.12,.2),smoothstep(-.75,.9,q.y));
  float cloud=fbm(far*vec2(.55,1.2)+vec2(.07*clock,2.));
  c=mix(c,mix(vec3(.05,.1,.16),vec3(.5,.42,.36),smoothstep(.42,.72,cloud)),smoothstep(-.4,.7,q.y)*.85);
  // The lighthouse, and its light going around.
  vec2 p=back(q,1.7)-vec2(-1.55,-1.1);
  float a=.9*clock,look=cos(a);
  vec2 l=p-vec2(0.,1.78);
  float beam=abs(l.y-.12*l.x*sign(look))-.04-.17*abs(l.x);
  c+=vec3(1.,.8,.42)*.75*abs(look)*smoothstep(.12,-.12,beam)*step(0.,l.x*look)*exp(-.28*abs(l.x));
  float tower=max(abs(p.x)-.25+.07*p.y,abs(p.y-.8)-.8);
  c=mix(c,mix(vec3(.75,.12,.07),vec3(.95,.88,.72),step(.5,fract(p.y*1.45+.1)))*(.45+.65*sat(.6-p.x*2.)),smoothstep(e,-e,tower));
  c=mix(c,vec3(.05,.06,.09),smoothstep(e,-e,max(abs(p.x)-.24,abs(p.y-1.62)-.03)));
  c=mix(c,vec3(2.4,1.7,.7)*(.7+.5*abs(look)),smoothstep(e,-e,max(abs(l.x)-.12,abs(l.y)-.13)));
  c=mix(c,vec3(.6,.09,.06),smoothstep(e,-e,max(abs(l.x)*1.3+l.y-.4,.13-l.y)));
  c+=vec3(1.,.7,.3)*.5*exp(-6.*length(l));
  for(int i=0;i<5;i++){
    float t=float(i);
    vec2 z=back(q,1.5-.3*t);
    float sway=.22*sin(1.1*clock+t*2.1),x=z.x+sway+s*(.05+.05*t)+t*.7,each=1.25+.1*t;
    float u=fract(x/each),crest=.36*pow(1.-abs(2.*pow(u,.72)-1.),.8);
    float h=-.72-.21*t+crest+.09*sin(1.3*clock+t*1.7)+.1*beat(i*2);
    // A boat rides on the third of them.
    if(i==3){
      vec2 b=turn(.16*sin(1.3*clock+1.))*(z-vec2(1.25+.15*sin(.4*clock),-.72+.12*sin(1.3*clock+5.)));
      float hull=max(max(abs(b.x)-.55-.35*b.y,b.y-.14),-.2-b.y);
      float sail=max(max(b.x-.03,-b.x*1.25+b.y-1.05),.22-b.y),jib=max(max(.08-b.x,b.x*1.7+b.y-.95),.22-b.y);
      c=mix(c,vec3(.95,.86,.7)*(.7+.4*step(.5,fract(b.y*5.))),smoothstep(e,-e,min(sail,jib)));
      c=mix(c,mix(vec3(.55,.1,.06),vec3(.9,.8,.62),step(.05,b.y)),smoothstep(e,-e,hull));
    }
    float on=smoothstep(e,-e,z.y-h);
    vec3 water=mix(vec3(.12,.4,.45),vec3(.02,.11,.17),t*.24);
    float curl=fract((h-z.y)*4.6);
    water*=.72+.4*smoothstep(.4,.5,curl)*smoothstep(1.,.9,curl);
    water=mix(water,vec3(.95,.95,.86),smoothstep(.075,.055,h-z.y));
    c*=1.-.3*(1.-on)*exp(-8.*max(0.,z.y-h));
    c=mix(c,water,on);
  }
  // A pier for him to run on.
  float x=q.x+f,plank=abs(fract(x*2.1)-.5);
  vec3 wood=vec3(.42,.24,.13)*(.6+.55*noise(vec2(x*1.3,floor(q.y*9.))))*(.6+.4*smoothstep(.49,.44,plank));
  c=mix(c,wood*(.7+.5*smoothstep(low-.3,low+.18,q.y)),smoothstep(e,-e,q.y-low-.18));
  float rope=q.y-low-.62+.2*pow(abs(fract(x*.4)*2.-1.),2.)*-1.+.16;
  c=mix(c,vec3(.8,.62,.4),smoothstep(e+.016,e,abs(rope))*.9);
  float post=max(abs(fract(x*.4)-.5)/.4-.07,abs(q.y-low-.3)-.42);
  return mix(c,vec3(.34,.19,.1)*(1.+1.4*step(.33,q.y-low-.3)),smoothstep(e,-e,post));
}
vec3 town(vec2 q,float s,float f,float e){
  // A big city that dances: the windows are the voices of the music.
  vec2 far=back(q,3.);
  vec3 c=mix(vec3(.95,.2,.42),vec3(.05,.03,.2),smoothstep(-1.1,1.3,q.y));
  vec2 cell=floor(far*7.);
  c+=vec3(1.,.85,1.)*disc(fract(far*7.)-.5,.07,.05)*step(.9,hash21(cell))*smoothstep(.2,1.,q.y);
  // Search lights.
  for(int i=0;i<2;i++){
    float t=float(i);
    vec2 p=turn(.5*sin(.5*clock+2.6*t))*(back(q,2.2)-vec2(-1.7+3.6*t,-1.3));
    c+=vec3(.55,.5,.8)*.32*smoothstep(.16*p.y+.05,.0,abs(p.x))*step(0.,p.y)*exp(-.25*p.y);
  }
  for(int i=0;i<3;i++){
    float t=float(i),each=.95+.22*t;
    vec2 p=back(q,2.2-.8*t);
    float x=p.x+s*(.04+.07*t)+t*3.7,n=floor(x/each),u=fract(x/each)-.5;
    float tall=.5+1.5*hash21(vec2(n,t+2.))-.35*t,half_=.36+.12*hash21(vec2(n,t+6.));
    float y=p.y+1.45;
    // Some of them step back towards the top, some end in a needle.
    half_-=.1*step(tall*.72,y)+.09*step(tall*.88,y);
    float on=smoothstep(e/each,-e/each,abs(u)-half_)*step(y,tall);
    on=max(on,smoothstep(e,-e,abs(u*each)-.012)*step(y,tall+.35)*step(.5,hash21(vec2(n,9.))));
    vec3 stone=mix(vec3(.4,.12,.36),vec3(.05,.025,.11),t*.5)*(.75-.7*u);
    vec2 w=vec2(u*each*8.,y*7.),g=abs(fract(w)-.5);
    float voice=beat(int(mod(n+12.,12.))),lit=step(hash21(floor(w)+n*7.+t),.28+.6*step(floor(w.y)/7./tall,.12+voice));
    float pane=smoothstep(.34,.26,g.x)*smoothstep(.38,.3,g.y)*step(abs(u),half_-.05)*step(.12,y)*step(y,tall-.08);
    vec3 hue=hash21(floor(w)+3.)<.7?vec3(1.9,1.15,.42):vec3(.5,1.2,1.7);
    c=mix(c,stone+hue*pane*lit*(.45+.28*t),on);
  }
  // Wet asphalt, a line of lamps, and all of it upside down.
  float x=q.x+f,y=q.y-low-.2;
  vec3 wet=vec3(.05,.03,.09)+vec3(.9,.25,.5)*.35*pow(noise(vec2(q.x*5.+s*.3,1.)),2.)*(.6+.4*noise(vec2(x*1.4,q.y*30.)));
  c=mix(c,wet,smoothstep(e,-e,y));
  float u=(fract(x/3.5+.1)-.5)*3.5;
  vec2 p=vec2(u,y);
  c=mix(c,vec3(.02,.015,.03),max(dash(p,vec2(0.),vec2(0.,1.6),.03,e),dash(p,vec2(0.,1.6),vec2(.3,1.7),.025,e)));
  c+=vec3(1.9,1.2,.5)*(disc(p-vec2(.34,1.62),.075,e)+.4*exp(-3.5*length(p-vec2(.34,1.6))));
  c+=vec3(1.,.6,.25)*.5*exp(-22.*sq(u-.34))*smoothstep(0.,-.1,y)*(.5+.5*noise(vec2(x*2.,q.y*40.)));
  return c;
}
vec3 filmWorld(int k,vec2 q,float i,vec2 slide,float e){
  which=i;par=slide;
  // Far things have a place of their own in every picture; what is near goes with the run.
  float s=reel.z+i*3.1,f=.9*reel.z;
  if(k==0)return silent(q,s,f,e);
  if(k==1)return west(q,s,f,e);
  if(k==2)return deep(q,s,f,e);
  if(k==3)return north(q,s,f,e);
  if(k==4)return storm(q,s,f,e);
  return town(q,s,f,e);
}
// What the stock of each film does to color.
vec3 develop(vec3 c,int k){
  float l=dot(c,vec3(.3,.59,.11));
  if(k==0)return vec3(1.02,.98,.9)*smoothstep(-.02,1.15,l*1.25)*1.05;
  if(k==1)return mix(vec3(l)*vec3(1.35,.82,.45),c*vec3(1.25,.92,.7),.62);
  if(k==2)return mix(vec3(l)*vec3(.14,.8,1.15),c*vec3(.7,1.,1.),.55);
  if(k==4)return mix(vec3(l)*vec3(1.05,.95,.72),c*vec3(1.05,1.,.92),.68);
  if(k==5)return mix(vec3(l)*vec3(1.2,.75,1.15),c*vec3(1.1,.95,1.1),.7);
  return c*vec3(.82,.95,1.2);
}
// Lamps go out far away from us.
float lampAt(float x){return smoothstep(27.,14.,abs(x-anchor.x));}
`;
// The light of each film, as it falls on others.
export const lights = [
  [0.95, 0.93, 0.88],
  [1.35, 0.62, 0.28],
  [0.28, 0.9, 1.05],
  [0.5, 0.8, 1.2],
  [0.95, 0.85, 0.62],
  [1.2, 0.5, 0.85],
];
