import { batch, sheet, scatter } from './stage.js';
import { history } from './history.js';
import { block } from './kin.js';

// A piano keyboard wound into a double helix. Two keyboards face each other,
// hinged at the rails, and their fingertips meet along the axis. A key is bent
// with the ribbon it belongs to, so the row stays closed however it turns.
export const white = 0.3,
  octave = 7 * white,
  octaves = 20,
  behind = 14.7,
  table = 384;
export const long = octaves * octave;

export const strandGLSL = /* glsl */ `
  uniform highp sampler2D axisMap;
  // course: along within an octave, turn, whole octaves so far.
  // fork: from where it is open, how far the second has gone, how many there
  // are, and how far the middle is laid out flat for somebody to play on.
  uniform vec4 course,fork;
  uniform vec2 melody; // leading note position along the axis and its accent
  // How tightly it is wound, the extra turn for each unit of length, and the
  // age and strength of the light that runs out when it springs open.
  uniform vec4 twine;
  uniform float hand,drawn; // drawn: how far the strand has become a sign

  const float WHITE=${white},OCT=${octave.toFixed(3)},LONG=${long.toFixed(3)},BEHIND=${behind.toFixed(2)},RAIL=1.92;
  void axis(float s,out vec3 c,out vec3 n,out vec3 b){
    float k=clamp((s+BEHIND)/LONG,0.,1.)*${table - 1}.;
    int i=int(min(k,${table - 2}.));
    float f=k-float(i);
    ivec2 a=ivec2(i,0),q=ivec2(i+1,0);
    c=mix(texelFetch(axisMap,a,0).xyz,texelFetch(axisMap,q,0).xyz,f);
    n=normalize(mix(texelFetch(axisMap,a+ivec2(0,1),0).xyz,texelFetch(axisMap,q+ivec2(0,1),0).xyz,f));
    b=normalize(mix(texelFetch(axisMap,a+ivec2(0,2),0).xyz,texelFetch(axisMap,q+ivec2(0,2),0).xyz,f));
  }
  // Strands 0 and 1 are the old ones. 2 takes the place of 0 beside 1, and 3
  // the place of 1 beside 0.
  bool low(float k){return k<.5||(k>1.5&&k<2.5);}
  float seat(float k){return k<.5||k>2.5?-1.:1.;}
  bool fresh(float k){return k>1.5;}
  float parted(float s){return smoothstep(0.,7.,s-fork.x);}
  // A new key is home once this is 1. They come one after the other.
  float gathered(float s){return smoothstep(0.,4.5,s-fork.x-5.5);}
  // Middle of the helix that strand k belongs to, and the way out to its rail.
  float place(float s,float k,out vec3 c,out vec3 n,out vec3 b){
    axis(s,c,n,b);
    float side=seat(k),open=parted(s);
    c+=n*side*2.5*open*(1.-clamp(twine.x,0.,1.))*(side<0.?1.-fork.y:1.+4.*fork.y*fork.y);
    if(side>0.)c-=b*side*9.*fork.y*fork.y;
    float flat_=s-fork.w*3.6*tanh(s/3.6);
    float a=hand*((flat_+course.x)*tau/(4.*OCT)+course.y)+.1*fork.w*bell(s/5.)+.35*open*side*(1.-fork.y);
    a+=hand*s*twine.y*(1.-fork.w)+.1*inflect.y*sin(.4*s-swift);
    // Turned to lie flat in the picture.
    if(drawn>0.)a-=(mod(a+pi,tau)-pi)*drawn;
    return a+(low(k)?0.:pi);
  }
  // The point r from the axis and h above the ribbon.
  vec3 onRibbon(float s,float k,float r,float h){
    vec3 c,n,b;
    float a=place(s,k,c,n,b);
    vec3 out_=cos(a)*n+sin(a)*b,lid=cos(a)*b-sin(a)*n;
    return c+out_*r*(1.-.87*twine.x)+lid*h*(1.-.7*max(0.,twine.x));
  }
  // What sounds now lights the keys in the middle of the picture, and runs
  // from there along the strand both ways.
  float heard(int note,float s){
    float age=min(126.,abs(s)*4.6+1.-historyBlend);
    int i=int(age);
    return mix(ago(note,i),ago(note,i+1),fract(age));
  }
  bool ebony(int n){return n==1||n==3||n==6||n==8||n==10;}
  float seatOf(int n){return n==0?.5:n==1?.94:n==2?1.5:n==3?2.06:n==4?2.5:n==5?3.5:n==6?3.92:n==7?4.5:n==8?5.:n==9?5.5:n==10?6.08:6.5;}
`;

const lit = /* glsl */ `
  // A dark concert hall with two long lamps, for the polish.
  vec3 gloss(vec3 d){
    vec3 c=air(d,.3)*1.1;
    float lamp=smoothstep(.16,.05,abs(d.y-.55-.25*d.x))*smoothstep(-.5,.1,d.z);
    float strip=smoothstep(.1,.02,abs(d.x+.62+.2*d.y))*smoothstep(-.6,.2,d.z);
    return c+vec3(1.,.95,.86)*(1.5*lamp+.7*strip);
  }
`;

export function keyboard(w, airGLSL) {
  const shared = history + strandGLSL + airGLSL;
  const vary = 'varying vec3 face;varying vec4 lie;varying vec4 hue;';
  batch(
    w,
    block(),
    octaves * 12 * 4,
    /* glsl */ `
    float k=mod(id,4.),i=floor(id*.25);
    int note=int(mod(i,12.));
    bool dark=ebony(note);
    float turnOf=floor(i/12.);
    float s=turnOf*OCT+seatOf(note)*WHITE-course.x-BEHIND;
    float level=heard(note,s);
    float grown=fresh(k)?gathered(s-1.5*fract((i+12.*course.z)*.618)):1.;
    vec3 size=dark?vec3(.52,.125,.086):vec3(.86,.06,.1425);
    float mid=dark?1.3:.97,r=dark?.028:.022;
    vec3 q=position*(size-r)+normal*r;
    // The front edges of the ebony slope.
    if(dark&&position.x<0.)q.x+=.09*abs(position.y)*step(0.,abs(normal.y)+.5)*step(.5,abs(position.y));
    float far=mid+q.x*(1.-.5*(1.-grown));
    // Pressed, it turns about its hinge.
    float touch=bell((s-melody.x)*5.);
    float dip=-(.3*sq(level)+.06*pluck[note]+.11*touch*melody.y)*(RAIL-far)/RAIL;
    float loose=1.-grown,when=s+q.z*(1.-.6*loose);
    float away=loose*loose*(2.2+2.*fract((i+12.*course.z)*.37));
    p=onRibbon(when,k,far,q.y+dip);
    vec3 px=onRibbon(when,k,far+.02,q.y+dip)-p,pz=onRibbon(when+.02,k,far,q.y+dip)-p;
    vec3 way=normalize(px),onward=normalize(pz-way*dot(pz,way)),lid=normalize(cross(onward,way));
    face=normalize(way*normal.x+lid*normal.y+onward*normal.z);
    if(dot(lid,onRibbon(when,k,far,q.y+.02)-onRibbon(when,k,far,q.y))<0.)face=normalize(way*normal.x-lid*normal.y+onward*normal.z);
    p+=way*away;
    lie=vec4(far/RAIL,q.z/size.z,s,level);
    hue=vec4(low(k)?dye[0]:dye[2],dark?1.:0.);
    alpha=loose;
    paint=vec3(abs(normal.y),pluck[note]*bell(.16*s),float(note));
    float ends=smoothstep(0.,1.2,s+BEHIND)*smoothstep(0.,2.,LONG-BEHIND-s);
    if(grown<=.02||ends<=0.||(k>.5&&k<2.5&&fork.y>=1.))p=vec3(0.,-999.,0.);
  `,
    {
      code: shared + vary,
      fragmentCode: shared + lit + vary,
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at),n=normalize(face);
    if(dot(n,v)<0.)n=-n;
    float dark=hue.w,nv=sat(dot(n,v));
    vec4 grain=fieldAt(neuralB,field2,8,vec2(lie.x*2.,lie.z*3.));
    float fibre=noise(vec2(lie.y*7.+grain.x+paint.z*3.,lie.x*2.5));
    vec3 base=mix(vec3(.93,.87,.76)*(.93+.09*fibre),vec3(.012,.011,.016),dark);
    vec3 l1=normalize(vec3(-.45,.72,.53));
    vec3 soft=air(n,.6);
    vec3 light=mix(soft,vec3(dot(soft,vec3(.3,.5,.2))),.4)*1.6+vec3(1.,.95,.87)*.95*sat(dot(n,l1))+vec3(.05,.05,.075);
    light+=mix(dye[2],vec3(1.),.3)*.32*sat(dot(n,normalize(vec3(.8,-.1,-.4))));
    light+=mix(dye[0],vec3(1.),.2)*.22*sat(dot(n,normalize(vec3(-.5,-.8,.1))));
    // Shade in the slits, and at the foot of the ebony.
    float slit=smoothstep(1.,.86,abs(lie.y));
    vec3 c=base*light*mix(mix(.3,1.,slit),1.,dark)*(.35+.65*smoothstep(.1,.5,paint.x+smoothstep(.2,.05,lie.x)));
    c+=gloss(reflect(-v,n))*(.035+.6*pow(1.-nv,5.))*mix(.8,1.8,dark);
    c+=pow(sat(dot(n,normalize(v+l1))),90.)*mix(.25,.7,dark);
    // A sounding key is lit from its rail to its tip.
    float loud=smoothstep(.4,1.,lie.w);
    vec3 glow=mix(hue.rgb,vec3(1.,.95,.85),.15);
    c=mix(c,c*.5+glow*(.55+.35*nv),loud*(1.-.65*dark));
    c+=glow*(loud*1.1+.6*paint.y)*mix(exp(-3.*abs(lie.x-.95)),1.,.25)*mix(1.,.5,dark);
    c+=glow*.12*exp(-14.*abs(lie.x-1.));
    // The note washes over a few adjacent keys, with one bright centre.
    float head=lie.z-melody.x;
    vec3 rose=mix(vec3(1.,.055,.4),vec3(1.,.66,.9),bell(head*6.));
    c+=rose*(.38*bell(head*1.8)+1.65*bell(head*4.))*(.74+.6*melody.y)*(1.-drawn);
    c+=mix(glow,vec3(1.),.3)*alpha*.4;
    gl_FragColor=vec4(fogged(c,at),1.);
  `,
    },
  );
  // The rails: glass, with a current inside.
  sheet(
    w,
    4,
    700,
    14,
    /* glsl */ `
    float s=st.x*(LONG-.2)-BEHIND,k=id;
    vec3 c,n,b;
    p=onRibbon(s,k,RAIL,0.);
    vec3 t=normalize(onRibbon(s+.03,k,RAIL,0.)-p),out_=normalize(onRibbon(s,k,RAIL+.1,0.)-p);
    vec3 x=normalize(out_-t*dot(out_,t)),y=cross(t,x);
    float grown=fresh(k)?gathered(s+1.):1.;
    float r=(.105+.02*punch.x*bell(.3*(abs(s)-8.*fract(clock))))*smoothstep(0.,.4,grown);
    float g=st.y*tau;
    face=cos(g)*x+sin(g)*y;
    p+=face*r;
    // How loud it is here, whichever voice it is.
    float level=0.;
    for(int j=0;j<12;j++)level=max(level,heard(j,s));
    lie=vec4((s+course.x)/OCT,0.,s,level);
    hue=vec4(low(k)?dye[0]:dye[2],grown);
    if(grown<=0.||(k>.5&&k<2.5&&fork.y>=1.))p=vec3(0.,-999.,0.);
  `,
    {
      code: shared + vary,
      fragmentCode: shared + lit + vary,
      fragment: /* glsl */ `
    if(hue.w<=0.)discard;
    vec3 v=normalize(cameraPosition-at),n=normalize(face);
    float nv=sat(dot(n,v));
    vec4 swirl=fieldAt(neuralA,field3,8,vec2(lie.x*2.-.4*swift,3.));
    float run=sq(lie.w);
    vec3 c=hue.rgb*(.22+.1*swirl.x+.5*pow(nv,2.)*(.35+2.2*run));
    c+=mix(hue.rgb,vec3(1.),.5)*pow(nv,6.)*(.1+1.3*run);
    c+=gloss(reflect(-v,n))*(.1+.8*pow(1.-nv,3.));
    // The tighter it is wound, the more the wire glows.
    if(twine.x>0.)c+=mix(hue.rgb,vec3(1.,.95,.85),.4)*.55*twine.x*twine.x;
    if(twine.w>0.)c+=mix(hue.rgb,vec3(1.),.55)*twine.w*bell((abs(lie.z)-20.*twine.z)/1.3)*exp(-1.6*twine.z);
    c+=mix(hue.rgb,vec3(1.),.6)*1.6*(1.-hue.w);
    gl_FragColor=vec4(fogged(c,at),1.);
  `,
    },
  );
  // Where the two keyboards meet, sparks: the bonds between them. They fly
  // up where the strand is being opened.
  scatter(
    w,
    900,
    /* glsl */ `
    float s=fract(id*.61803)*LONG-BEHIND,gap=parted(s);
    vec3 c,n,b;
    axis(s,c,n,b);
    float front=bell(.5*(s-fork.x-1.5)),t=fract(id*.37+clock*(.5+.4*fract(id*.7)));
    p=c+(n*A.x+b*A.y)*(.1+1.9*t)*front+b*.2*A.z*front;
    size=.02+.035*front*(1.-t);
    paint=mix(dye[0],dye[2],fract(id*.17));
    paint=mix(paint,vec3(1.,.95,.85),.55)*1.5;
    alpha=front*(1.-t)*(1.-fork.y);
  `,
    { order: 6, code: shared },
  );
}
