// All the glass and the church around it, in one picture. xy is the screen,
// p the space of the creature, whose feathers are rings that shrink for ever
// toward 0, 0. That is why flying into them looks like a tunnel.
import { catGLSL } from './vitrail-cat.js';
import { scrollGLSL } from './vitrail-words.js';
import { eye } from './vitrail-lion.js';

export const glassGLSL = /* glsl */ `
uniform sampler2D cartoon;
uniform float haste;
uniform vec4 sheet_,gaze,beast,after,door,born,window_,flight,nod;
uniform vec2 bend_,pulse[4];
// what the creatures look at, how much of them does, and how wide
uniform vec4 prey;
// where the sun stands behind the window, how steeply it falls
uniform vec3 sunIn;
const vec3 leadInk=vec3(.012,.011,.016);

${catGLSL}
// Blown glass: seeds of air, and streaks where the melt was drawn out.
float seeds(vec2 q,float foot){
  vec2 o=floor(q),f=fract(q)-.5;
  float h=hash21(o+3.7);
  if(h<.66)return 0.;
  vec2 d=f-.28*vec2(sin(h*91.),cos(h*57.));
  float r=.07+.17*fract(h*13.);
  float l=length(d*vec2(1.,.78));
  float ring=smoothstep(r,r-.05-foot,l)*smoothstep(r*.45,r*.95,l);
  float spark=smoothstep(r*.4,.0,length(d-vec2(-.3,.35)*r));
  return (spark*1.3-ring*.55+.3*smoothstep(r,r*.2,l))*sat(1.5-foot*5.);
}
vec3 jewel(vec3 a){return a*a*(.4+.6*a);}
vec3 dyeing(float kind,float n){
  // A little of the palette of this visit in every wheel.
  return mix(vec3(1.),.35+1.1*dye[int(mod(n,3.))],kind<.5?.14:.24);
}
// A pointed oval, the mandorla of old windows: 0 on its axis, 1 on its edge.
float almond(vec2 e,vec2 half_){
  float a=abs(e.x)/half_.x,b=e.y/half_.y;
  return .5*(a+sqrt(a*a+4.*b*b));
}
// One pane of feather, flame or plume. x runs across it from -.5 to .5, y from
// its root at 0 to its tip at 1. q is the same place in even units.
vec2 eyeAt_;
vec3 plume(float kind,float n,float cell,vec2 q,float turn_,out float lead_,float soft_){
  lead_=9.;
  vec3 c;
  if(kind<.5){
    // The eye of a peacock's feather, cut like a mandorla: tarnished gold, bottle
    // green and cobalt round a black flame, with the barbs painted over all of it.
    vec2 e=q-vec2(0.,.56);
    float h=fract(cell*.618+n*.37);
    vec2 lens_=vec2(.225-.06*fract(h*5.3),.43-.07*fract(h*3.7));
    float o=almond(e,lens_),wide_=.8*lens_.x*(1.+.7*sat(abs(e.y)/lens_.y));
    float soft=soft_/wide_;
    float along=(q.y-1.5*abs(q.x))*62.+1.6*sin(q.y*5.+q.x*9.+h*50.);
    float barb=mix(.5,.5+.5*sin(along),sat(1.5-soft_*40.));
    vec3 green=mix(vec3(.0,.16,.115),vec3(.015,.42,.25),barb*.5+.35*q.y);
    c=mix(green,vec3(.0,.24,.42)*(.65+.6*barb),smoothstep(.45,.75,h));
    c=mix(c,vec3(.19,.03,.36)*(.65+.6*barb),step(.84,h));
    // Silver stain: it bleeds, and no two firings gave the same gold.
    vec3 gold=mix(vec3(.62,.25,.02),vec3(.8,.5,.12),(.5+.5*sin(e.y*11.+e.x*17.+h*40.)));
    c=mix(c,gold*(.8+.3*barb),smoothstep(1.+soft,1.-soft,o));
    c=mix(c,vec3(.01,.34,.2)*(.75+.45*barb),smoothstep(.8+soft+.03,.8-soft-.03,o));
    vec3 blue=mix(vec3(.0,.06,.42),vec3(.01,.27,.55),smoothstep(.1,.62,o)*.7+.3*barb);
    c=mix(c,blue,smoothstep(.64+soft,.64-soft,o));
    // The heart: a flame of black glass with an ember at its root.
    vec2 b=e-vec2(.018*sin(9.*e.y+h*6.),-.03);
    float heart=almond(b,vec2(.085*(1.-1.6*b.y),.2));
    vec3 deep=mix(vec3(.012,.004,.045),mix(vec3(.05,.01,.16),vec3(.4,.02,.04),smoothstep(.5,.8,fract(h*7.1))),bell((heart-.75)*4.)*smoothstep(.12,-.16,b.y));
    c=mix(c,deep,smoothstep(1.+2.*soft,1.-2.*soft,heart));
    lead_=min(abs(o-1.),abs(o-.64)*1.25+.008)*wide_;
    if(o>1.)lead_=min(lead_,max(abs(q.x)*1.4+.004,q.y-.2));
    // Some were broken in eight hundred years and mended with a strap of lead.
    float mend=hash21(vec2(cell,n)+5.1);
    if(mend>.74){
      float tilt=(mend-.87)*7.;
      lead_=min(lead_,abs(q.y-.42-mend*.3+tilt*q.x+.02*sin(q.x*14.))/sqrt(1.+tilt*tilt)+.01);
    }
    if(born.w>0.&&o<1.){
      // Argus: every one of them can look. The lids meet along the feather and part sideways.
      float late=sat(born.w*1.9-.9*fract(cell*.618+n*.31));
      float shut=bell((fract(.21*clock+.37*cell+.11*n)-.5)*34.);
      float gape=smoothstep(.45,1.,late)*(1.-shut)*(1.-.75*born.z)*.86;
      float b_=e.y/lens_.y,reach=abs(e.x)/(lens_.x*max(.02,1.-b_*b_));
      vec2 to=prey.xy-eyeAt_;
      vec2 aim=vec2(-to.x*cos(turn_)-to.y*sin(turn_),to.y*cos(turn_)-to.x*sin(turn_))/(length(to)+.12);
      vec2 at_=e/lens_.x-mix(vec2(.1*sin(.4*clock+cell),.3*sin(.9*floor(clock*.8))),aim*vec2(.3,.75),prey.z);
      float i=length(at_*vec2(1.,.8));
      float ray=.5+.5*sin(atan(at_.y,at_.x)*23.+2.*n);
      vec3 ball=mix(vec3(1.5,.62,.05),vec3(.5,.03,.01),smoothstep(.2,.72,i))*(.55+.6*ray);
      ball=mix(ball,vec3(.05,.012,.02),smoothstep(.7,.85,i));
      ball=mix(ball,vec3(.002),smoothstep(1.15,.85,almond(at_,vec2(.13,.5))));
      ball+=vec3(.9,.8,.6)*smoothstep(.1,.03,length(at_-vec2(-.16,.24)));
      ball*=.35+.65*smoothstep(1.,.55,reach/max(gape,.02));
      vec3 skin=vec3(.012,.05,.075)*(.5+barb)*(.6+.8*smoothstep(1.,.3,reach));
      float bare=smoothstep(gape+.06,gape-.06,reach);
      float take_=smoothstep(0.,.45,late);
      c=mix(c,mix(skin,ball,bare*step(.02,gape)),take_);
      lead_=mix(lead_,min(abs(o-1.)*wide_,(abs(reach-gape)+.06)*.16),take_);
    }
  }else if(kind<1.5){
    // A lock of the mane: a flame with a hot spine that ends in a point like the rest.
    float hot=sat(1.1-q.y+.25*sin(cell*1.9+n));
    float x=q.x-.05*sin(6.*q.y),up=1.-q.y/1.12;
    float w=.165*pow(max(up,0.),.72);
    float spine=up>0.?(abs(x)-w)/sqrt(1.+sq(min(3.,.106*pow(max(up,.004),-.28)))):length(vec2(x,q.y-1.12));
    c=mix(vec3(.26,.006,.02),vec3(.72,.075,.008),sat(q.y*1.2-.1+.3*sin(cell*2.4+n)));
    if(mod(cell+n,3.)<1.)c=mix(c,vec3(.14,.004,.045),.75);
    float grey=noise(vec2(x*26.,q.y*3.)+cell*3.7);
    c=mix(c,mix(vec3(.75,.16,.01),vec3(1.,.42,.03),grey)*(.5+.5*hot),smoothstep(soft_,-soft_,spine));
    lead_=abs(spine);
  }else{
    // A plume of the owl, barred like bark.
    float bar=sin((q.y+.9*q.x*q.x)*21.+1.5);
    bar=smoothstep(-soft_*14.,soft_*14.,bar);
    float shade=.5+.5*sin(n*2.1+.6*sin(cell*2.4));
    vec3 a=mix(vec3(.16,.01,.05),vec3(.4,.02,.07),shade),b=mix(vec3(.6,.45,.3),vec3(.5,.42,.38),shade);
    c=mix(a,b,bar*.72);
    lead_=max(abs(q.x)*1.2,q.y-.72);
  }
  return c;
}
// The rings of one creature. Returns light in rgb and the lead in a.
vec4 wheel(vec2 p,float pix,vec4 kind,float shut,float far){
  float r=max(length(p),1.e-9),a=atan(p.y,p.x);
  float v=log(r)/kind.z;
  float swirl=kind.w*(1.-far)*.16;
  float around=kind.y;
  // Hammered by hand: no lead is of one width for long.
  float uneven=1.+.2*sin(7.*a+2.*sin(tau*v/3.))+.17*sin(17.*a-tau*v*1.5)+.12*sin(39.*a+tau*v*2.);
  // Feathers shiver when they are shown.
  a+=.012*far*(1.-shut)*step(flight.y,0.)*sin(41.*r-19.*clock)*lightLevel.y;
  float u_=a*around/tau+swirl*v;
  float unit=tau/(around*kind.z);
  float foot=pix/(r*kind.z);
  float base=floor(v);
  vec3 c=vec3(0.);
  float edge=9.;
  for(int j=-2;j<3;j++){
    float n=base+float(j),y=v-n;
    // Integer shift of the swirl, so that every ring is staggered alike.
    // The plumes of the owl turn against each other like the leaves of a shutter.
    float x=u_+.5*mod(n,2.)+(kind.x>1.5?(1.-far)*.8*sin(.55*clock+.5*n)*(mod(n,2.)*2.-1.):0.);
    // A flame leans with its whole ring, so that its neighbor makes room for it.
    float lean=0.;
    if(kind.x>.5&&kind.x<1.5){
      float turn_=2.6*y-(1.-far)*(1.3*clock+n)+1.7*n,much=.17+.06*(1.-far),k=tau*3./around;
      float x0=x;
      x+=much*sin(turn_)+.085*sin(k*x0+1.3*n+2.2*y);
      lean=much*2.6*cos(turn_)+.187*cos(k*x0+1.3*n+2.2*y);
    }
    float cell=floor(x+.5),f=x-cell,af=abs(f);
    float tip,steep;
    float ring=mod(n,6.),spoke=mod(cell,around);
    if(kind.x<.5){tip=n+1.2-.85*af-2.3*f*f;steep=.85+4.6*af;}
    else if(kind.x<1.5){
      // All of them start from one line, so none is cut off where two meet.
      float tall=1.42+.24*sin(spoke*2.4+ring);
      float s=max(2.*af,.002);
      tip=n+.05+tall*(1.-pow(s,.84));steep=tall*1.68*pow(max(s,.05),-.16);
    }
    else{tip=n+1.-2.6*f*f-3.*f*f*f*f;steep=5.2*af+12.*af*af*af;}
    float slope=length(vec2(steep/unit,1.+steep*sign(f)*lean));
    float d=(tip-v)/slope;
    if(d<0.){edge=min(edge,-d);continue;}
    float seam=9.;
    eyeAt_=p;
    vec2 melt=vec2(f*unit,y);
    c=plume(kind.x,ring,spoke,melt,a-1.5708,seam,max(foot,.004));
    c=c*dyeing(kind.x,spoke+ring);
    vec4 grain=fieldAt(neuralA,field1,16,vec2(spoke*.7+f,ring+.6*y)+salt);
    // No two panes were melted in the same pot, and none is quite even.
    c*=.78+.3*grain.x+.16*sin(17.*f+9.*y+5.*grain.y);
    c*=.7+1.1*lightBand(int(spoke));
    c*=.8+.4*noise(turn(.5+spoke)*melt*vec2(5.,17.)+spoke*7.);
    if(foot<.027)c*=1.+.75*seeds(melt*11.+spoke*3.,foot*11.);
    // Matt paint, laid on thick along the lead and brushed out toward the light.
    float brush=noise(vec2(melt.x*31.,melt.y*4.)+spoke*5.),lay=min(min(d,seam),(.5-af)*unit);
    float matt=smoothstep(-.015,kind.x<.5?.12:.1,lay+.045*(brush-.5));
    c*=mix(kind.x<.5?.16:.34,1.,matt);
    // Weather has eaten small pits into the oldest of it.
    if(foot<.058){
      float pit=smoothstep(.66,.9,noise(melt*23.+spoke*11.)*.72+.28*brush);
      c*=1.-(kind.x<.5?.45:.38)*pit*(1.4-foot*24.);
    }
    if(kind.x<.5)c*=(.95+1.25*hash21(vec2(spoke,ring)+2.3))*mix(1.,1.35,far);
    // Dark where the feather before it lies over.
    c*=mix(kind.x<.5?.26:.42,1.,smoothstep(0.,.36,edge));
    // Where two of one ring touch, under the notch between their tips, lead runs too.
    float joint=(.5-af)/length(vec2(1./unit,lean));
    edge=min(edge,min(min(d,joint+.006),seam+.014));
    break;
  }
  float thick=mix(.03,kind.x<.5?.027:.022,far)*uneven;
  float lead_=smoothstep(thick+foot*.9,thick-foot*.9,edge);
  float bevel=bell((edge-thick*.35)/(.3*thick+foot));
  // Rings too fine to see run together into one glow.
  float fine=smoothstep(.08,.34,foot);
  // So do rings that go by too fast, or they would flicker.
  fine=max(fine,.7*smoothstep(1.7,3.,haste/kind.z));
  vec3 mean_=kind.x<.5?vec3(.05,.2,.2):kind.x<1.5?vec3(.7,.24,.04):vec3(.5,.28,.6);
  c=mix(c,mean_*.55,fine);
  lead_*=1.-fine;
  // A beat is a ring of light that runs out along the feathers.
  float wash_=0.,sheen=0.;
  for(int i=0;i<4;i++){
    float at_=mix(-4.6+4.4*pulse[i].x,-1.7+2.6*pulse[i].x,far);
    float from_=log(r)-log(gaze.z)*(1.-far)*step(.5,1.-shut)-at_,fade_=pulse[i].y*exp(-.7*pulse[i].x);
    wash_+=fade_*bell(from_*1.7)*smoothstep(0.,.45,pulse[i].x);
    // In a tunnel it runs too fast for the thin leads, which would flash: they swell and fade slowly.
    sheen+=fade_*mix(.4*bell(from_*.6)*smoothstep(0.,.9,pulse[i].x),bell(from_*1.7)*smoothstep(0.,.45,pulse[i].x),far);
  }
  c*=1.+.5*wash_;
  c=mix(c,leadInk+vec3(.12,.12,.15)*bevel*(.35+sheen),lead_);
  return vec4(c,lead_);
}
// Down in a tunnel the light comes from its far end.
vec3 far_end(float r){
  vec3 sun=mix(vec3(1.,.82,.5),dye[2],.25);
  return sun*(1.5*exp(-r*17.)+.32*exp(-r*5.))*(.85+.3*lightLevel.x+.15*punch.x);
}
vec3 depth_(vec3 c,float r){
  return c*(.16+1.15*smoothstep(.03,.75,r))+far_end(r);
}
// The same over glass whose tones are already set, so that nothing jumps as we turn back.
vec3 deeper(vec3 c,float r,float lit){
  vec3 sun=far_end(r);
  return c*pow(.16+1.15*smoothstep(.03,.75,r),1.5)+lit*.9*sun*sun/(.35+sun);
}
// Geometric glass: lancets, borders and the ground behind the figure.
vec3 quarry(vec2 p,float size,float pix,vec3 a,vec3 b){
  vec2 q=turn(.7854)*p/size;
  vec2 id_=floor(q),f=abs(fract(q)-.5);
  float edge=.5-max(f.x,f.y),foot=pix/size;
  float h=hash21(id_+17.);
  vec3 c=mix(a,b,h*h)*(.7+.6*h);
  c*=.8+.4*noise(q*3.+h*9.);
  return mix(c,leadInk,smoothstep(.05+foot,.05-foot,edge));
}
// The drawing and, for the owl, its live eyes.
vec4 creature(vec2 p,float pix){
  float grown=max(born.x,1.e-3);
  vec2 q=p;
  bool owl_=beast.x>1.5;
  if(!owl_)q/=grown*sheet_.w;
  // The head turns on its neck, the rest stands still.
  float up=smoothstep(beast.x<.5?.1:-.6,beast.x<.5?.4:.4,q.y);
  if(nod.y>.5){vec2 o=vec2(0.,beast.x<.5?.12:-.3);q=o+turn(nod.x*up)*(q-o);}
  vec2 st=(q-sheet_.xy)*sheet_.z+.5;
  vec4 t=vec4(0.);
  if(all(greaterThan(st,vec2(0.)))&&all(lessThan(st,vec2(1.)))){
    float level=log2(max(1.,pix*sheet_.z*1536./(owl_?1.:grown*sheet_.w)));
    t=textureLod(cartoon,st,max(0.,level-.4));
    // Lead stands out from the glass and catches the light on one side.
    float e=max(.0011,pix*sheet_.z);
    float dark=dot(textureLod(cartoon,st+vec2(-e,e),level).rgb,vec3(.33))-dot(textureLod(cartoon,st+vec2(e,-e),level).rgb,vec3(.33));
    float black=smoothstep(.16,.02,max(t.r,max(t.g,t.b)));
    vec3 glass=t.rgb/max(t.a,.01);
    vec3 own=jewel(glass);
    vec4 grain=fieldAt(neuralA,field1,16,q*2.1+salt);
    own*=1.15+.35*grain.x+.18*sin(29.*q.x+13.*q.y+4.*grain.z);
    own*=.8+.5*lightLevel.y+.6*punch.y*bell(q.y*2.-1.);
    if(beast.x>.5&&beast.x<1.5){
      // The lion is lit from behind by a fire: pale glass has gone the color of old
      // bone, and the face sinks into the dark toward the jaws.
      float bone=smoothstep(.25,.7,glass.b);
      own=mix(own*vec3(.8,.42,.3),own*vec3(.55,.42,.3),bone);
      own*=mix(1.,.3,smoothstep(.02,-.3,q.y)*smoothstep(.45,.2,length(q)));
    }
    if(beast.x<.5){
      // The bird is painted glass: washes of brown enamel round its body, scratched back to the light.
      float turn_=abs(q.x-.012*sin(q.y*9.))/mix(.05,.16,smoothstep(.3,-.02,q.y));
      float wash_=noise(q*vec2(60.,22.))*.6+noise(q*vec2(17.,40.)+4.)*.4;
      own*=mix(2.1,.95,smoothstep(.25,1.05,turn_+.4*(wash_-.5)))*(.6+.75*wash_);
    }
    if(beast.x<.5)own*=vec3(1.,.95,.72);
    own=mix(own,leadInk+vec3(.2,.2,.24)*sat(dark*1.4),black);
    t.rgb=own;
    if(beast.x>.5&&beast.x<1.5){
      // The slit is in the drawing; what looks out of it lives here.
      float side=sign(q.x);
      vec2 e2=turn(${(-eye.slant).toFixed(3)})*(vec2(abs(q.x),q.y)-vec2(${eye.at.map((x) => x.toFixed(4)).join(',')}));
      float along=e2.x/${eye.long.toFixed(3)},arc_=1.-along*along;
      float inside=min(${eye.up.toFixed(3)}*arc_-e2.y,e2.y+${eye.down.toFixed(3)}*arc_)-.011;
      float f=pix/max(grown*sheet_.w,.01);
      if(inside>-f&&arc_>0.){
        vec2 to=prey.xy/sheet_.w-vec2(side*${eye.at[0].toFixed(4)},${eye.at[1].toFixed(4)});
        vec2 w=vec2(q.x-side*${eye.at[0].toFixed(4)},q.y-${eye.at[1].toFixed(4)})-to/(length(to)+.2)*vec2(.036,.012)*prey.z;
        float r=length(w);
        float ray=.5+.5*sin(atan(w.y,w.x)*31.+3.*sin(r*190.));
        vec3 iris=mix(vec3(2.6,1.2,.15),vec3(1.4,.12,.01),smoothstep(.006,.034,r))*(.7+.6*ray);
        vec3 ball=mix(vec3(.1,.02,.01),iris,smoothstep(.037+f,.036-f,r));
        ball=mix(ball,leadInk,.85*bell((r-.037)*420.));
        ball=mix(ball,vec3(.004),smoothstep(.009+f,.009-f,r));
        ball*=smoothstep(0.,.02,${eye.up.toFixed(3)}*arc_-.011-e2.y)*.75+.3;
        float lid=mix(${(eye.up + 0.004).toFixed(3)},-${(eye.down + 0.004).toFixed(3)},sat(born.z*1.2))*arc_;
        ball=mix(ball,mix(vec3(.62,.2,.02),leadInk,bell((e2.y-lid)*160.)),smoothstep(-f-.001,f,e2.y-lid));
        t.rgb=mix(t.rgb,ball,smoothstep(-f,f,inside));
      }
    }
  }
  if(owl_){
    vec2 e=p.x>.6?vec2(1.2-p.x,p.y):p;
    float side=p.x>.6?-1.:1.;
    float r=length(e);
    if(r<.33){
      float size=.29*grown,foot=pix;
      vec2 to=prey.xy-vec2(p.x>.6?1.2:0.,0.);to=to/(length(to)+.4)*.115*prey.z;
      vec2 look_=vec2(side*.018*sin(.7*swift),.012*cos(.5*swift))*(1.-prey.z)+vec2(side*to.x,to.y);
      float thread=.5+.5*sin(atan(e.y,e.x)*24.+3.*sin(r*30.));
      vec3 amber=mix(vec3(1.,.28,.01),vec3(1.,.75,.12),smoothstep(.1,.3,r/grown)*.7+.3*thread);
      amber*=1.1+.7*punch.x;
      float pupil=size*(.5+.14*lightLevel.x-.12*punch.x);
      vec3 ball=mix(amber,vec3(.008,.004,.02),smoothstep(foot,-foot,length(e-look_)-pupil));
      ball+=2.6*smoothstep(.034*grown,.024*grown,length(p-vec2(p.x>.6?1.2:0.,0.)-vec2(-.07,.085)*grown-.6*vec2(to.x,to.y)));
      // The lid comes down like a shutter, plume upon plume.
      float shut=mix(size*1.1,-size*1.1,sat(born.z*1.15));
      vec3 lid=mix(vec3(.36,.12,.72),vec3(.75,.4,.9),.5+.5*sin(e.y*70.));
      ball=mix(ball,lid,smoothstep(-foot,foot,e.y-shut+.35*size*(e.x*e.x)/(size*size)));
      ball=mix(ball,leadInk,smoothstep(.012+foot,.012-foot,abs(r-size)));
      float in_=smoothstep(size+.012+foot,size+.012-foot,r);
      t=mix(t,vec4(ball,1.),in_*(1.-t.a));
    }
  }
  t.a*=smoothstep(0.,.12,born.x);
  return t;
}
${scrollGLSL}
vec3 stained(vec2 c,vec2 p,float pix){
  if(nod.y<.5){
    // The owl lays its head to one side, ring, eyes and all.
    vec2 o=vec2(.6,-.45);
    p=mix(p,o+turn(nod.x)*(p-o),smoothstep(-1.05,-.45,p.y));
  }
  // Inside the stone ring.
  float r=length(c),w2=window_.z;
  float px=pix/w2;
  vec3 col;
  vec3 blue=mix(vec3(.01,.04,.3),dye[1]*.2,.35),pale=mix(vec3(.03,.16,.45),dye[0]*.25,.3);
  if(beast.x>1.5)col=quarry(c,.15,px,vec3(.02,.03,.2),vec3(.06,.12,.5));
  else col=quarry(c,.09,px,blue,pale);
  if(beast.x>1.5){
    // Behind the owl it is night, with a moon.
    float moon=length(c-vec2(-.5,.62));
    col=mix(col,vec3(1.,.86,.5)*(.9+.3*noise(c*14.)),smoothstep(.2+px,.2-px,moon));
    col=mix(col,leadInk,smoothstep(.012+px,.012-px,abs(moon-.2)));
  }
  float a=atan(c.y,c.x);
  // A border of small squares.
  float band=smoothstep(.9-px,.9+px,r);
  float cells=a*36./tau,cell=floor(cells),old=hash21(vec2(cell,8.));
  // Ruby and smoked gold by turns, each with a lozenge scratched out of black paint.
  vec2 t=vec2(fract(cells)-.5+.05*sin(cell*3.),(r-.95)*10.);
  vec3 trim=mod(cell,2.)<1.?mix(vec3(.5,.008,.03),dye[2]*.4,.2):mix(vec3(.62,.3,.035),dye[0]*.4,.12);
  float e=min(.5-abs(fract(cells)-.5),min((r-.9)*6.,(1.-r)*6.));
  float gem=abs(t.x)*2.4+abs(t.y)*1.9;
  trim*=mix(.32,1.15,smoothstep(.62,.5,gem)+.55*smoothstep(.72,.8,gem)*smoothstep(1.35,.8,gem));
  trim*=(.45+.9*old)*(.6+.7*noise(c*vec2(31.,37.)));
  trim=mix(trim*(.7+.8*lightBand(int(mod(cell,12.)))),leadInk,smoothstep(.07+px*6.,.07-px*6.,e+.025*(noise(c*23.)-.5)));
  col=mix(col,trim,band);
  // The feathers.
  vec2 q=p;
  float inside=beast.x>1.5?.575:1.;
  if(beast.x>1.5&&p.x>.6)q.x=1.2-p.x;
  float out_=length(q);
  float hem=beast.x<.5?1.+.03*cos(atan(q.y,q.x)*beast.y):beast.x<1.5?1.:inside;
  if(out_<hem+.02){
    vec4 f=wheel(q,pix,beast,0.,flight.x);
    col=mix(col,f.rgb,smoothstep(hem+pix,hem-pix,out_));
    col=mix(col,leadInk,smoothstep(.012+pix,.012-pix,abs(out_-hem)));
  }
  // The figure stands a little in front of its feathers.
  if(beast.x<1.5){
    vec2 e=(p-vec2(0.,beast.x<.5?.0:.02))/(born.x*sheet_.w);
    col*=mix(1.,smoothstep(-.02,.2,length(e*vec2(beast.x<.5?1.8:1.1,.9))-.36),.6*born.x);
  }
  vec4 figure=creature(p,pix);
  col=mix(col,figure.rgb,figure.a);
  col=inscribed(col,c,px);
  if(px>.02)return col;
  float lit=smoothstep(.03,.09,max(col.r,max(col.g,col.b)))*smoothstep(0.,.7,flight.x);
  // Uneven, seeded, and brightest where the sun stands behind it.
  float drawn=noise(turn(.6)*c*vec2(4.,30.)+4.)*.6+noise(turn(-.35)*c*vec2(9.,58.))*.4;
  col*=mix(1.,.72+.56*drawn,lit);
  col*=1.+lit*(.8*seeds(c*17.,px*17.)+.45*seeds(c*41.+9.,px*41.));
  float sun=exp(-1.7*dot(c-sunIn.xy,c-sunIn.xy));
  col*=mix(1.,.55+1.15*sun,lit);
  return col+lit*col*col*.55*sun*sun;
}
// One of the two tall lights, l from its middle.
vec3 lancet(vec2 l,float side,float arch,float px){
  vec2 q=vec2(l.x,l.y+.86);
  float id_=floor(q.y/.42),which=mod(id_+step(0.,side),3.);
  vec2 g=vec2(q.x,mod(q.y,.42)-.21);
  vec3 col=quarry(l,.07,px,mix(vec3(.01,.035,.27),dye[1]*.22,.35),mix(vec3(.02,.2,.42),dye[0]*.3,.35));
  float k=length(g);
  if(k<.2){
    // A feather, a flame or a plume in each of its rounds: one of the three is always near.
    vec3 field=mix(vec3(.3,.01,.05),dye[int(mod(which+1.,3.))]*.35,.45);
    float seam=9.,soft=max(px/.3,.012);
    vec2 w=vec2(g.x,g.y+.15)/.3;
    float shape=-1.;
    vec3 leaf_;
    if(which>.5&&which<1.5){
      float bent=w.x-.06*sin(5.5*w.y+.8*sin(swift+id_)),flare=sat(1.-w.y);
      shape=abs(bent)-.36*pow(flare,.75)*smoothstep(-.03,.3,w.y);
      float heart=abs(bent)-.2*pow(sat(.72-w.y),.75)*smoothstep(.02,.3,w.y);
      leaf_=mix(mix(vec3(.75,.16,.01),vec3(.55,.02,.015),w.y),mix(vec3(.95,.6,.16),vec3(.85,.3,.03),w.y*1.3),smoothstep(soft,-soft,heart));
      seam=abs(heart)+step(.72,w.y);
    }else if(which<.5)leaf_=plume(0.,2.,id_,vec2(g.x*2.1,g.y*2.75+.56),0.,seam,soft);
    else{
      // A black sun with its corona cut into tongues.
      float turn_=atan(g.y,g.x)+2.2*sin(k*34.)*k,tongue=abs(fract(turn_*15./tau+.12*sin(turn_*4.))-.5);
      float flame=.142+.02*sin(turn_*5.+1.)-.085*pow(tongue*2.,.6)-k;
      leaf_=mix(vec3(.85,.42,.09),vec3(.5,.03,.015),smoothstep(.07,.125,k))*(.6+.5*noise(g*60.));
      leaf_=mix(field*.5,leaf_,smoothstep(-px,px,flame));
      leaf_=mix(leaf_,vec3(.004,.003,.008),smoothstep(.074+px,.074-px,k));
      seam=min(abs(k-.074),abs(flame)*.8)/.3;
    }
    leaf_*=(.75+1.2*lightBand(int(mod(id_*3.+step(0.,side)*2.,12.))))*(.7+.5*noise(l*vec2(50.,33.)));
    leaf_*=mix(.34,1.,smoothstep(.02,.15,min(seam,abs(shape))+.05*(noise(g*vec2(130.,40.))-.5)));
    leaf_=mix(leaf_,leadInk,smoothstep(.03+soft,.03-soft,seam));
    col=mix(field,leaf_,smoothstep(soft,-soft,shape));
    if(which>.5&&which<1.5)col=mix(col,leadInk,smoothstep(.03+soft,.03-soft,abs(shape)));
    col=mix(col,vec3(.4,.2,.035)*(.3+noise(l*40.)),smoothstep(.166-px,.166+px,k));
    col=mix(col,leadInk,smoothstep(.006+px,.006-px,abs(k-.166)));
  }
  float e=min(abs(k-.2),-arch);
  col=mix(col,leadInk,smoothstep(.009+px,.009-px,e));
  if(px<.02)col*=(.75+.5*noise(l*vec2(9.,40.)))*(1.+.7*seeds(l*22.,px*22.));
  return col;
}
float archAt(vec2 l){
  float d=l.y>.25?length(vec2(abs(l.x)+.28,l.y-.25))-.62:abs(l.x)-.34;
  return max(d,-l.y-.86);
}
vec3 castOf(){return beast.x<.5?mix(vec3(.05,.55,.5),dye[0],.35):beast.x<1.5?mix(vec3(.85,.16,.02),dye[2],.12):mix(vec3(.45,.2,.85),dye[1],.25);}
// The nave: the wall with the window, a floor and two side walls. We stand in it, and the sun
// comes in through the glass and falls on whatever it meets.
vec3 church(vec2 p,float pix){
  vec2 c=(p-window_.xy)/window_.z;
  float px=pix/window_.z;
  const float ground=-1.17,eyes=-.12,broad=2.42,deep=5.2;
  float down=c.y<ground?(eyes-ground)/(eyes-c.y):1.,out_=abs(c.x)>broad?broad/abs(c.x):1.;
  float s=min(down,out_);
  vec3 at=vec3(c.x*s,eyes+(c.y-eyes)*s,(1.-s)*deep);
  // How fine the slabs and the stones are here, each by its own plane: where two planes meet, fwidth would jump.
  vec2 fineF=fwidth(vec2(c.x*down*2.2,(1.-down)*deep*2.4)),fineW=fwidth(vec2((1.-out_)*deep*2.1,(eyes+(c.y-eyes)*out_)*5.));
  vec3 spill=castOf(),col;
  float pulse_=.8+.3*lightLevel.x+.25*punch.x;
  // The cat stands before all of it: what it hides need not be painted.
  vec4 beast_=pussy(c,px,spill*1.5);
  if(beast_.a>.997)return beast_.rgb;
  if(s>=1.){
    float r=length(c);
    vec2 l=vec2(abs(c.x)-1.72,c.y);
    float arch=archAt(l);
    if(r<1.||arch<0.){
      col=r<1.?stained(c,p,pix):lancet(l,c.x,arch,px);
      col=col*col/(.35+col)*(r<1.?mix(.9,1.02,flight.x):.8);
    }else{
      // Stone, lit by what falls through the windows.
      vec2 b=vec2(c.x*2.1+.5*mod(floor(c.y*5.),2.),c.y*5.);
      float joint=min(.5-abs(fract(b.x)-.5),(.5-abs(fract(b.y)-.5))*.5);
      float rough=noise(c*21.)*.5+noise(c*57.)*.3+.4*hash21(floor(b)+3.);
      vec3 stone=mix(vec3(.05,.04,.055),dye[1]*.05,.25)*(.32+.55*rough)*mix(.45,1.,smoothstep(0.,.05,joint));
      float roll_=min(abs(r-1.09)/.07,abs(abs(arch-.045))/.04);
      float bead=sqrt(max(0.,1.-roll_*roll_));
      float facing=r-1.<arch?c.y/r:sat(l.y);
      stone=mix(stone,vec3(.13,.11,.13)*(.35+.65*sat(facing))*(.8+.4*rough),smoothstep(1.,.85,roll_)*bead);
      stone+=spill*.12*pulse_*exp(-4.6*max(0.,r-1.))*(.4+.8*rough);
      stone+=mix(dye[0],dye[1],.5)*.07*exp(-9.*max(0.,arch))*(.4+.8*rough);
      col=stone*mix(1.15,.45,smoothstep(.9,2.4,r))*mix(.55,1.,smoothstep(ground,ground+.3,c.y));
    }
  }else{
    // Where the ray that lands here came through the glass.
    vec2 h=vec2(at.x+at.z*sunIn.x*.62,at.y+at.z*sunIn.z);
    vec2 b=down<out_?vec2(at.x*2.2,at.z*2.4):vec2(at.z*2.1+.5*mod(floor(at.y*5.),2.),at.y*5.);
    vec2 far_=down<out_?fineF:fineW;
    vec2 g=.5-abs(fract(b)-.5);
    float joint=min(g.x/(1.+far_.x*30.),g.y/(1.+far_.y*30.));
    float rough=.55*noise(b*7.)+.3*noise(b*23.)+.35*hash21(floor(b)+9.);
    float slab=(.55+.7*rough)*mix(.4,1.,smoothstep(.0,.035,joint));
    col=mix(vec3(.02,.017,.03),dye[1]*.035,.3)*slab;
    float r=length(h),blur=px/s*3.+.012+.02*at.z;
    vec3 light=vec3(0.);
    if(r<1.05){
      light=stained(h,h*window_.z+window_.xy,blur*window_.z);
      light*=smoothstep(1.03,.97,r);
    }else{
      vec2 l=vec2(abs(h.x)-1.72,h.y);
      float arch=archAt(l);
      if(arch<.03)light=lancet(l,h.x,arch,blur)*.8*smoothstep(.03,-.02,arch);
    }
    float shade_=1.;
    if(down<out_&&stand_.w>0.){
      // The shadow of the cat: from every pixel of the floor back along the light to the
      // place where the cat stands, and there through its own outline, paws first.
      float s0=(eyes-ground)/(eyes-stand_.y),dz=at.z-(1.-s0)*deep;
      vec2 w=vec2((at.x+dz*sunIn.x*.62)/s0-stand_.x,dz*.44/s0)/stand_.z;
      if(w.y>-.04&&w.y<room_.z&&w.x>room_.x&&w.x<room_.y){
        float soft=px/s*2./stand_.z+.006+.03*max(0.,w.y);
        shade_=1.-stand_.w*(1.-.18*sat(w.y))*smoothstep(soft,-soft,catAt(w)-.004)*smoothstep(-.035,.0,w.y);
      }
    }
    light*=shade_;col*=mix(.1,1.,shade_);
    // Light that came once from the wall fills it a little, but the glass had stained it brighter.
    float under=mix(.22,1.,shade_);
    // The sun is far stronger than the room, so its colors stay clear on the stone.
    col+=light*light/(.09+light)*slab*1.5*pulse_*(down<out_?1.:.7)*exp(-.16*at.z);
    col+=under*spill*slab*(.035+.05*exp(-1.3*max(0.,r-1.)));
    if(down<out_){
      // Worn smooth: the window stands in it as a long pale streak.
      col+=spill*.075*pulse_*exp(-1.6*at.x*at.x)*exp(-.7*at.z)*(.5+rough)*mix(.25,1.,shade_);
      col*=mix(.4,1.,smoothstep(0.,.12,at.z));
    }else col*=mix(.6,1.,smoothstep(0.,.25,at.z));
  }
  // Dust in the light, all the way from the glass to the floor.
  float haze_=0.;
  for(int i=0;i<5;i++){
    float k=1.-(float(i)+.5)*.085;
    if(k<s)break;
    float z=(1.-k)*deep;
    vec2 h=vec2(c.x*k+z*sunIn.x*.62,eyes+(c.y-eyes)*k+z*sunIn.z);
    float q=length(h);
    // The rays part from each other away from the middle; there they would meet in a star.
    haze_+=smoothstep(1.,.8,q)*(.55+.45*smoothstep(.12,.6,q)*sin(atan(h.y,h.x)*17.+3.*sin(q*7.+float(i))));
  }
  float over=c.y<1.4?1.:0.;
  col+=spill*.12*haze_*pulse_*over*smoothstep(-2.2,-.6,c.y)*(s>=1.&&length(c)<1.?.35:1.);
  return col*(1.-beast_.a)+beast_.rgb;
}
vec3 sky(vec3 ray,vec2 xy){
  float foot=fwidth(xy.y);
  // In flight the far end of the tunnel wanders.
  float r0=length(xy);
  vec2 s=xy-bend_*exp(-1.25*r0);
  vec2 p=turn(gaze.w)*s*gaze.z+gaze.xy;
  float pix=foot*gaze.z;
  vec3 col;
  if(flight.x<=0.&&flight.y<0.){
    col=depth_(wheel(p,pix,beast,0.,0.).rgb,length(s));
    col=col*col/(.35+col)*.9;
  }else{
    float far=length(p)/gaze.z;
    col=church(p,pix);
    col=mix(deeper(col,far,sq(1.-smoothstep(0.,.35,born.x))),col,smoothstep(0.,.55,flight.x));
    // While we draw back the light at the end becomes the creature.
    col+=vec3(1.,.84,.55)*sq(sq(1.-born.x))*(1.1*exp(-far*17.)+.25*exp(-far*5.))*smoothstep(0.,.55,flight.x);
  }
  if(door.z>0.){
    // The next tunnel is already in the eye we fly to.
    // The pupil widens from a slit to the round of the eye, in a rim of lead.
    vec2 d=p-door.xy;
    float wide_=smoothstep(.2,4.,flight.y),a=max(wide_,.001);
    float k=length(d)/door.z,edge=pix/door.z;
    // Narrow, it is short too, and it is not there until it is wider than a pixel:
    // a soft edge divided by the width ran out above and below the eye.
    float slit=length(vec2(d.x/a,d.y/mix(.55,1.,wide_)))/door.z,soft=edge;
    float shown=smoothstep(edge,3.*edge,a);
    if(shown>0.&&k<1.02&&slit<1.+soft){
      vec2 q=d*door.w;
      vec3 in_=depth_(wheel(q,pix*door.w,after,1.,0.).rgb,k*2.3);
      in_=in_*in_/(.35+in_)*.9;
      float rim=1.-.08*sat(wide_*4.);
      in_=mix(in_,leadInk,smoothstep(rim-soft,rim+soft,slit));
      col=mix(col,in_,shown*smoothstep(1.+soft,1.-soft,slit)*smoothstep(1.,1.-edge-.02,k));
    }
  }
  return col;
}
`;
