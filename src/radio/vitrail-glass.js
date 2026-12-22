// All the glass and the church around it, in one picture. xy is the screen,
// p the space of the creature, whose feathers are rings that shrink for ever
// toward 0, 0. That is why flying into them looks like a tunnel.
export const glassGLSL = /* glsl */ `
uniform sampler2D cartoon;
uniform vec4 sheet_,gaze,beast,after,door,born,window_,flight,nod,omen;
uniform vec2 bend_,pulse[4];
uniform float roundels;
const vec3 leadInk=vec3(.012,.011,.016);

vec3 jewel(vec3 a){return a*a*(.4+.6*a);}
vec3 dyeing(float kind,float n){
  // A little of the palette of this visit in every wheel.
  return mix(vec3(1.),.35+1.1*dye[int(mod(n,3.))],kind<.5?.22:.3);
}
// One pane of feather, flame or plume. x runs across it from -.5 to .5, y from
// its root at 0 to its tip at 1. q is the same place in even units.
vec3 plume(float kind,float n,float cell,vec2 q,float turn_,out float lead_,float soft_){
  float r=length(q-vec2(0.,.42));
  lead_=9.;
  vec3 c;
  if(kind<.5){
    // An eye of the peacock: gold, bronze, turquoise and a dark heart.
    vec2 e=(q-vec2(0.,.46))*vec2(1.,.82);
    float o=length(e);
    float barb=.5+.5*sin((q.y-1.7*abs(q.x))*46.);
    barb=mix(.5,barb,sat(1.4-soft_*30.));
    vec3 green=mix(vec3(.0,.42,.2),vec3(.42,.85,.12),barb*.55+.3*q.y);
    c=mix(green,vec3(0.,.5,.52),.5+.5*sin(cell*2.4));
    c=mix(c,vec3(1.,.55,.08),smoothstep(.36+soft_,.36-soft_,o));
    c=mix(c,vec3(.1,.85,.32),smoothstep(.29+soft_,.29-soft_,o));
    c=mix(c,vec3(0.,.72,.95),smoothstep(.235+soft_,.235-soft_,o));
    vec2 h=e-vec2(0.,-.03);
    float heart=length(h*vec2(1.,.95))-.135+.05*bell(h.x*16.)*step(0.,h.y);
    vec3 deep=mix(vec3(.04,.03,.55),vec3(.16,.02,.42),sat(h.y*6.+.5));
    c=mix(c,deep,smoothstep(soft_,-soft_,heart));
    lead_=min(abs(o-.36),abs(o-.235)*1.3);
    if(o>.36)lead_=min(lead_,max(abs(q.x)*1.5,q.y-.12));
    if(born.w>0.&&o<.36){
      // Argus: every one of them can look.
      float late=sat(born.w*1.9-.9*fract(cell*.618+n*.31));
      vec2 u=mat2(cos(turn_),-sin(turn_),sin(turn_),cos(turn_))*e/.345;
      float shut=bell((fract(.21*clock+.37*cell+.11*n)-.5)*34.);
      float gape=late*(1.-shut)*(1.-.75*born.z);
      float lid=.68*(1.-u.x*u.x)*gape;
      float ball=smoothstep(soft_*4.,-soft_*4.,abs(u.y)-lid);
      vec2 at_=u-vec2(.3*sin(.9*floor(clock*.8)+.4*sin(clock)),.1*cos(1.7*floor(clock*.8)));
      float i=length(at_);
      vec3 eye=mix(vec3(1.,.97,.88),mix(vec3(0.,.75,.95),vec3(.1,.95,.5),i*2.),smoothstep(.46,.43,i));
      eye=mix(eye,vec3(.01),smoothstep(.22,.19,i)+.8*bell((i-.45)*24.));
      eye+=3.*smoothstep(.09,.05,length(at_-vec2(-.13,.15)));
      vec3 skin=mix(vec3(.02,.05,.42),vec3(0.,.36,.62),sat(.5+u.y));
      c=mix(c,mix(skin,eye,ball),late);
      lead_=mix(lead_,min(abs(abs(u.y)-lid)*.24+9.*step(1.,abs(u.x)),abs(o-.36)),late);
    }
  }else if(kind<1.5){
    // A lock of the mane: a flame with a hot spine.
    float hot=sat(1.1-q.y+.25*sin(cell*1.9+n));
    float side=smoothstep(soft_,-soft_,abs(q.x-.05*sin(6.*q.y))-.13*(1.1-q.y));
    c=mix(vec3(.8,.06,.02),vec3(1.,.34,.02),sat(q.y*1.2-.1+.3*sin(cell*2.4+n)));
    if(mod(cell+n,3.)<1.)c=mix(c,vec3(.72,.02,.08),.75);
    c=mix(c,vec3(1.,.62,.08)*(.7+.4*hot),side);
    lead_=abs(abs(q.x-.05*sin(6.*q.y))-.13*(1.1-q.y))+.6*step(1.02,q.y);
  }else{
    // A plume of the owl, barred like bark.
    float bar=sin((q.y+.9*q.x*q.x)*21.+1.5);
    bar=smoothstep(-soft_*14.,soft_*14.,bar);
    float shade=.5+.5*sin(n*2.1+.6*sin(cell*2.4));
    vec3 a=mix(vec3(.3,.08,.75),vec3(.75,.32,.95),shade),b=mix(vec3(1.,.72,.62),vec3(.9,.8,1.),shade);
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
  // Feathers shiver when they are shown.
  a+=.012*far*(1.-shut)*step(flight.y,0.)*sin(41.*r-19.*clock)*lightLevel.y;
  float u_=a*around/tau+swirl*v;
  float unit=tau/(around*kind.z);
  float foot=pix/(r*kind.z);
  float base=floor(v);
  vec3 c=vec3(0.);
  float edge=9.;
  for(int j=-2;j<3;j++){
    float n=base+float(j);
    // Integer shift of the swirl, so that every ring is staggered alike.
    float x=u_+.5*mod(n,2.);
    float cell=floor(x+.5),f=x-cell;
    float tip;
    if(kind.x<.5)tip=n+1.02-3.1*f*f-1.6*f*f*f*f;
    else if(kind.x<1.5){f+=.16*sin(2.6*(v-n))*(.4+.6*sin(cell*2.4+n)); tip=n+1.55-2.7*pow(abs(f),.86);}
    else tip=n+1.-2.6*f*f-3.*f*f*f*f;
    float slope=sqrt(1.+sq((kind.x<.5?6.2:kind.x<1.5?2.5:5.4)*f/unit));
    float d=(tip-v)/slope;
    if(d<0.){edge=min(edge,-d);continue;}
    float seam=9.;
    float ring=mod(n,6.),spoke=mod(cell,around);
    c=plume(kind.x,ring,spoke,vec2(f*unit,v-n),a-1.5708,seam,max(foot,.004));
    c=c*dyeing(kind.x,spoke+ring);
    vec4 grain=fieldAt(neuralA,field1,16,vec2(spoke*.7+f,ring+.6*(v-n))+salt);
    // No two panes were melted in the same pot, and none is quite even.
    c*=.78+.3*grain.x+.16*sin(17.*f+9.*(v-n)+5.*grain.y);
    c*=.7+1.1*lightBand(int(spoke));
    // Dark where the feather before it lies over.
    c*=mix(.42,1.,smoothstep(0.,.36,edge));
    edge=min(edge,min(d,seam+.018));
    break;
  }
  float thick=mix(.03,.022,far);
  float lead_=smoothstep(thick+foot*.9,thick-foot*.9,edge);
  float bevel=bell((edge-thick*.35)/(.3*thick+foot));
  // Rings too fine to see run together into one glow.
  float fine=smoothstep(.12,.45,foot);
  vec3 mean_=kind.x<.5?vec3(.18,.5,.36):kind.x<1.5?vec3(.85,.32,.05):vec3(.5,.28,.6);
  c=mix(c,mean_*.55,fine);
  lead_*=1.-fine;
  // A beat is a ring of light that runs out along the feathers.
  float wash_=0.;
  for(int i=0;i<4;i++){
    float at_=mix(-4.6+4.4*pulse[i].x,-1.7+2.6*pulse[i].x,far);
    wash_+=pulse[i].y*bell((log(r)-log(gaze.z)*(1.-far)*step(.5,1.-shut)-at_)*1.7)*exp(-.7*pulse[i].x);
  }
  c*=1.+.5*wash_;
  c=mix(c,leadInk+vec3(.12,.12,.15)*bevel*(.35+wash_),lead_);
  return vec4(c,lead_);
}
// Down in a tunnel the light comes from its far end.
vec3 depth_(vec3 c,float r){
  c*=.16+1.15*smoothstep(.03,.75,r);
  vec3 sun=mix(vec3(1.,.82,.5),dye[2],.25);
  return c+sun*(1.5*exp(-r*17.)+.32*exp(-r*5.))*(.85+.3*lightLevel.x+.15*punch.x);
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
    own=mix(own,leadInk+vec3(.2,.2,.24)*sat(dark*1.4),black);
    t.rgb=own;
    if(beast.x>.5&&beast.x<1.5){
      // Its lids.
      vec2 e2=vec2(abs(q.x)-.163,q.y-.104);
      float lid=mix(.2,-.03,sat(born.z*1.2));
      float eye=smoothstep(.004,-.004,length(e2*vec2(.62,1.4))-.052);
      float down=smoothstep(-.004,.004,e2.y-lid);
      t.rgb=mix(t.rgb,mix(vec3(.75,.3,.02),leadInk,bell((e2.y-lid)*140.)),eye*down);
    }
  }
  if(owl_){
    vec2 e=p.x>.6?vec2(1.2-p.x,p.y):p;
    float side=p.x>.6?-1.:1.;
    float r=length(e);
    if(r<.33){
      float size=.29*grown,foot=pix;
      vec2 look_=vec2(side*.018*sin(.7*swift),.012*cos(.5*swift));
      float thread=.5+.5*sin(atan(e.y,e.x)*24.+3.*sin(r*30.));
      vec3 amber=mix(vec3(1.,.28,.01),vec3(1.,.75,.12),smoothstep(.1,.3,r/grown)*.7+.3*thread);
      amber*=1.1+.7*punch.x;
      float pupil=size*(.5+.14*lightLevel.x-.12*punch.x);
      vec3 ball=mix(amber,vec3(.008,.004,.02),smoothstep(foot,-foot,length(e-look_)-pupil));
      ball+=2.6*smoothstep(.034*grown,.024*grown,length(p-vec2(p.x>.6?1.2:0.,0.)-vec2(-.07,.085)*grown));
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
  vec3 blue=mix(vec3(.02,.07,.42),dye[1]*.35,.4),pale=mix(vec3(.05,.3,.7),dye[0]*.6,.4);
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
  float cells=a*36./tau,cell=floor(cells);
  vec3 trim=mod(cell,2.)<1.?mix(vec3(.85,.03,.07),dye[2]*.7,.3):mix(vec3(1.,.62,.1),dye[0],.15);
  float e=min(.5-abs(fract(cells)-.5),min((r-.9)*6.,(1.-r)*6.));
  trim=mix(trim*(.7+.8*lightBand(int(mod(cell,12.)))),leadInk,smoothstep(.07+px*6.,.07-px*6.,e));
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
  return mix(col,figure.rgb,figure.a);
}
vec3 church(vec2 xy,vec2 p,float pix){
  vec2 c=(p-window_.xy)/window_.z;
  float px=pix/window_.z;
  const float ground=-1.17;
  // The polished floor holds it all once more, broken by its joints.
  bool below=c.y<ground;
  float deep=ground-c.y;
  if(below){
    vec2 tile=vec2(c.x/(1.+2.2*deep),1./(deep+.16));
    vec2 id_=floor(tile*vec2(3.2,.9));
    c.y=ground+deep*(1.55+.9*deep);
    c.x/=1.+.35*deep;
    c+=.012*(vec2(hash21(id_),hash21(id_+9.))-.5)+.006*sin(vec2(37.,51.)*c.y+swift);
    p=c*window_.z+window_.xy;
    px*=3.;pix*=3.;
  }
  float r=length(c);
  vec3 col;
  float stone_=0.;
  // Two tall lights stand beside it.
  vec2 l=vec2(abs(c.x)-1.72,c.y);
  float arch=l.y>.25?length(vec2(abs(l.x)+.28,l.y-.25))-.62:abs(l.x)-.34;
  arch=max(arch,-l.y-.86);
  if(r<1.){col=stained(c,p,pix);}
  else if(arch<0.){
    vec2 q=vec2(l.x,l.y+.86);
    float id_=floor(q.y/.42);
    vec2 g=vec2(q.x,mod(q.y,.42)-.21);
    vec3 warm=mix(vec3(.8,.05,.1),dye[int(mod(id_+step(0.,c.x),3.))],.6);
    col=quarry(l,.07,px,mix(vec3(.02,.06,.36),dye[1]*.4,.4),mix(vec3(.03,.32,.5),dye[0]*.5,.4));
    float k=length(g*vec2(1.,.9)),star=.13+.025*cos(roundels*atan(g.y,g.x)+swift*.2);
    col=mix(col,vec3(1.,.66,.16),smoothstep(.19+px,.19-px,k));
    col=mix(col,warm,smoothstep(.17+px,.17-px,k));
    col=mix(col,mix(vec3(.02,.35,.9),dye[int(mod(id_+1.+step(0.,c.x),3.))],.75)*(.35+1.3*lightBand(int(mod(id_*3.+step(0.,c.x)*2.,12.)))),smoothstep(star+px,star-px,k));
    float e=min(min(abs(k-.19),abs(k-.17)),min(abs(k-star),-arch));
    col=mix(col,leadInk,smoothstep(.008+px,.008-px,e));
  }else{
    // Stone, lit by what falls through the windows.
    float d=min(r-1.,arch);
    vec2 b=vec2(c.x*2.1+.5*mod(floor(c.y*5.),2.),c.y*5.);
    float joint=min(.5-abs(fract(b.x)-.5),(.5-abs(fract(b.y)-.5))*.5);
    float rough=noise(c*21.)*.5+noise(c*57.)*.3+.4*hash21(floor(b)+3.);
    vec3 stone=mix(vec3(.028,.024,.04),dye[1]*.05,.35)*(.55+.8*rough)*mix(.45,1.,smoothstep(0.,.05,joint));
    float roll_=min(abs(r-1.09)/.07,abs(abs(arch-.045))/.04);
    float bead=sqrt(max(0.,1.-roll_*roll_));
    float facing=r-1.<arch?c.y/r:sat(l.y);
    stone=mix(stone,vec3(.13,.11,.13)*(.35+.65*sat(facing))*(.8+.4*rough),smoothstep(1.,.85,roll_)*bead);
    vec3 spill=beast.x<.5?mix(vec3(.05,.5,.55),dye[0],.4):beast.x<1.5?mix(vec3(1.,.4,.06),dye[2],.25):mix(vec3(.45,.2,.8),dye[1],.3);
    stone+=spill*(.13+.1*lightLevel.x+.06*punch.x)*exp(-4.6*max(0.,r-1.))*(.4+.8*rough);
    stone+=mix(dye[0],dye[1],.5)*.07*exp(-9.*max(0.,arch))*(.4+.8*rough);
    col=stone*mix(1.15,.45,smoothstep(.9,2.4,r));
    stone_=1.;
  }
  if(stone_<.5)col=col*col/(.35+col)*.9;
  if(below){
    col=col*(.5*exp(-1.1*deep))*vec3(.9,.92,1.05)+vec3(.006,.006,.012);
    col*=mix(.55,1.,smoothstep(0.,.02,deep));
  }
  // Rays that hang in the air under the window.
  float ang=atan(c.x,1.6-c.y);
  float beam=.5+.5*sin(ang*23.+1.5*sin(ang*9.+.2*swift));
  vec3 air=beast.x<.5?vec3(.1,.55,.6):beast.x<1.5?vec3(1.,.5,.12):vec3(.5,.32,.9);
  if(!below)col+=air*.075*beam*exp(-.8*abs(c.x))*smoothstep(1.2,-1.,c.y)*(.7+.6*lightLevel.x);
  return col;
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
    col=church(xy,p,pix);
    col=mix(depth_(col,far),col,smoothstep(0.,.55,flight.x));
    // While we draw back the light at the end becomes the creature.
    col+=vec3(1.,.84,.55)*sq(1.-born.x)*(1.1*exp(-far*17.)+.25*exp(-far*5.))*smoothstep(0.,.55,flight.x);
  }
  if(door.z>0.){
    // The next tunnel is already in the eye we fly to.
    vec2 d=p-door.xy;
    float k=length(d)/door.z,edge=pix/door.z;
    if(k<1.02){
      vec2 q=d*door.w;
      vec3 in_=depth_(wheel(q,pix*door.w,after,1.,0.).rgb,k*2.3);
      in_=in_*in_/(.35+in_)*.9;
      col=mix(col,in_,smoothstep(1.,1.-edge-.02,k)*smoothstep(.2,1.6,flight.y));
    }
  }
  return col;
}
`;
