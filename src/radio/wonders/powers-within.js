// The small end of the endless zoom: a grain of pollen, a cell, its library.

export const pollen = /* glsl */ `
// The nearest spine of a ball with n of them, on the sphere.
vec4 spineAt(vec3 d,float n){
  float st2=max(1.-d.z*d.z,.02);
  float k=max(1.,floor(log(n*pi*sqrt(5.)*st2)/(2.*log(PHI))));
  float fk=pow(PHI,k)/sqrt(5.);
  vec2 F=vec2(floor(fk+.5),floor(fk*PHI+.5)),D=F*PHI-floor(F*PHI+.5);
  vec2 q=vec2((1.-d.z)*n*.5-.5,atan(d.y,d.x)/tau);
  float det=F.x*D.y-F.y*D.x;
  q=floor(vec2(q.x*D.y-F.y*q.y,F.x*q.y-D.x*q.x)/det);
  vec4 best=vec4(0.,0.,1.,0.);
  float near=-2.;
  for(int j=0;j<4;j++){
    float i=clamp(dot(F,q+vec2(j&1,j>>1)),0.,n-1.);
    float z=1.-(2.*i+1.)/n,a=tau*fract(i*PHI),x=sqrt(1.-z*z);
    vec3 s=vec3(cos(a)*x,sin(a)*x,z);
    float l=dot(s,d);
    if(l>near){near=l;best=vec4(s,i);}
  }
  return best;
}
const float body=.8;
vec3 tip(vec3 n){n.yz=turn(plan.x)*n.yz;n.xz=turn(plan.y)*n.xz;return n;}
vec3 untip(vec3 n){n.xz=turn(-plan.y)*n.xz;n.yz=turn(-plan.x)*n.yz;return n;}
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p);
  vec3 gold=mix(vec3(1.,.44,.06),dye[2],.42),rose=mix(vec3(.75,.05,.2),dye[1],.5);
  float shade=.7*exp(-5.*max(0.,length(p-vec2(.09,-.12))-.86))*smoothstep(1.38,1.05,r);
  // Shells of the ball name the spines that can be in front of this pixel.
  vec3 n=vec3(0.),c=vec3(0.);
  float hit=0.,R=1.,cone=0.;
  float front=-9.;
  vec4 last=vec4(9.);
  for(int i=0;i<6;i++){
    R=mix(1.,max(body,r),float(i)/5.);
    if(r>=1.)break;
    vec3 d=vec3(p,sqrt(max(0.,R*R-r*r)))/R;
    vec4 near=spineAt(tip(d),190.);
    if(near.w==last.w)continue;
    last=near;
    vec3 o=untip(near.xyz);
    if(length(o.xy*body-child.xy)<child.z*1.62&&o.z>0.)continue;
    // Straight down onto the cone: a quadratic in the depth.
    const float slope=.36,k=1.+slope*slope;
    vec2 a=o.xy-p;
    float m=dot(a,o.xy),qa=1.-k*o.z*o.z,qb=-k*m*o.z,qc=dot(a,a)-k*m*m,det=qb*qb-qa*qc;
    if(det<0.)continue;
    for(int side=0;side<2;side++){
      float z=(-qb+(side==0?1.:-1.)*sqrt(det))/qa,u=m+z*o.z;
      z=o.z-z;
      if(u<0.||u>1.02-body||z<front)continue;
      vec3 x=vec3(p,z),off=x-o+o*u;
      front=z;hit=1.;cone=1.-u/(1.-body);
      n=normalize(off/max(u*slope,1e-4)+o*slope);
    }
  }
  vec3 eye=vec3(0.,0.,1.),lamp=normalize(sun);
  if(hit<.5&&r<body){
    vec3 d=vec3(p,sqrt(body*body-r*r))/body;
    // Between the spines the wall is a fine net with pits.
    vec4 near=spineAt(tip(d),190.);
    near.xyz=untip(near.xyz);
    float off=length(d-near.xyz);
    vec4 pit=cells(d.xy*19.+3.);
    float net=smoothstep(.02,.2,pit.y-pit.x);
    vec2 bump=hash22(pit.zw)-.5;
    n=normalize(d+.24*vec3(bump,0.)*net+.45*(d-near.xyz)/max(off,.01)*exp(-24.*off)*-1.);
    float deep=mix(1.,.38,net)*(.35+.65*smoothstep(.05,.17,off));
    vec4 pore=cells(d.xy*83.+9.);
    c=mix(rose*.5,gold*.75,.25+.6*(1.-net))*deep*(1.-.45*net*smoothstep(.4,.1,pore.x));
    hit=2.;
  }else if(hit>.5){
    c=mix(gold*.8,mix(gold,vec3(1.,.93,.76),.75),cone)*(.5+.5*smoothstep(0.,.45,cone));
  }
  if(hit>.5){
    float l=dot(n,lamp),rimLight=pow(1.-sat(n.z),2.5);
    float back_=sat(dot(n,normalize(vec3(.75,-.55,.1))));
    vec3 q=c*(.05+1.15*sq(sat(.2+.8*l)));
    q+=rose*(.55*sq(back_)+.35*rimLight)*(1.+note.y);
    q+=vec3(1.,.9,.7)*.25*pow(sat(dot(n,normalize(lamp+eye))),30.);
    // Light of the living inside comes through the wall near the pore.
    float b=length(p-child.xy)/child.z;
    q+=mix(dye[0],vec3(.1,.9,.8),.4)*c*3.*exp(-1.7*max(0.,b-1.))*(.6+.9*punch.x);
    q*=.72+.4*sqrt(max(0.,1.-r*r))+.7*note.x;
    q*=.86+.28*noise(p*170.)+.45*endless(v,s);
    // The pore: a raised ring about the opening.
    float x=b-1.13;
    if(abs(x)<.16){
      vec2 o=normalize(p-child.xy);
      vec3 m=normalize(vec3(o*x/.16,.75));
      float w=inside((abs(x)-.13)*child.z,f);
      float notch=.72+.28*sin(64.*atan(o.y,o.x));
      vec3 lip=mix(gold,vec3(1.,.86,.66),.35)*(.12+1.2*sat(dot(m,lamp)))*notch*(.6+.6*noise(p*90.))*.6+.22*pow(sat(dot(m,normalize(lamp+eye))),24.);
      lip+=mix(dye[0],vec3(.1,.9,.8),.4)*.55*smoothstep(-.02,-.13,x);
      q=mix(q,lip,w);
    }
    return vec4(q*1.25,1.);
  }
  return vec4(0.,0.,0.,shade);
}
`;

export const cell = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  vec2 e=p-child.xy;
  float r=length(p),q=length(e),a=atan(e.y,e.x);
  vec4 flow=fieldAt(neuralA,field1,16,p*3.+salt+.03*swift),soft=fieldAt(neuralB,field2,8,p*6.);
  vec2 w=p+.035*flow.xy+.02*vec2(sin(3.*p.y+.4*swift),cos(3.*p.x-.33*swift));
  vec3 cyan=mix(vec3(.02,.6,.62),dye[0],.4),hot=mix(vec3(1.,.16,.34),dye[1],.45),lime=mix(vec3(.45,1.,.3),dye[2],.45);
  float fog=fbm(w*4.+.05*swift);
  vec3 c=cyan*(.018+.1*fog*fog)+vec3(.0,.012,.03);
  // Threads run out from the nucleus to the wall, like the avenues did.
  float strands=0.;
  for(int j=0;j<3;j++){
    float k=float(j),ways=12.*exp2(k);
    vec2 bend=turn(.5*(noise(w*2.4+9.*k)-.5)*q*3.)*e;
    float b=atan(bend.y,bend.x)/tau*ways+.8*noise(vec2(q*4.,k*7.)),i=floor(b);
    float d=(b-i-.5+.36*(hash21(vec2(mod(i,ways),k))-.5))*tau*q/ways;
    float thin=.0022-.0004*k;
    float line=cover(d,thin,f)+.16*exp(-abs(d)*170.);
    float walk=pow(.5+.5*cos(tau*(q*7.-.9*swift*(hash21(vec2(mod(i,ways),5.))>.4?1.:-1.)+hash21(vec2(mod(i,ways),k+9.)))),30.);
    c+=mix(cyan,lime,.25*k)*line*(.34+.3*note.z)*smoothstep(.0,.2,q);
    c+=mix(lime,vec3(1.),.4)*walk*exp(-sq(d/(.006+f)))*(1.2+2.5*beat(int(mod(i,12.))))*step(.45,hash21(vec2(mod(i,ways),k+2.)));
    strands+=line;
  }
  // The folded net about the nucleus.
  vec4 er=cells(w*17.+1.2*soft.xy);
  float near=exp(-3.2*max(0.,q/child.z-1.));
  float sheet_=bell((er.y-er.x)*9.);
  c+=mix(vec3(.12,.25,1.),dye[0],.4)*near*(.1+.75*sheet_)*(1.+.9*note.x);
  vec4 mesh=cells(w*7.5+3.);
  c+=cyan*.13*bell((mesh.y-mesh.x)*17.);
  // Mitochondria: two layers, the lower one out of focus.
  for(int j=0;j<2;j++){
    float g=j==0?6.2:4.7,soften=j==0?.09:.012;
    vec2 u=w*g+5.*float(j)+vec2(.03*swift,.0)+.18*vec2(noise(w*8.),noise(w*8.+5.)),i=floor(u);
    float h=hash21(i+4.*float(j));
    if(h<.45)continue;
    vec2 o=turn(tau*h*7.+.2*sin(.3*swift+20.*h))*(u-i-.5);
    o.y+=.07*sin(6.*o.x+30.*h+.6*swift);
    float half_=.2+.09*sin(50.*h),d=length(vec2(max(0.,abs(o.x)-half_),o.y))-.115;
    float in_=1.-smoothstep(-soften,soften,d-f*g*.5);
    in_*=smoothstep(1.15,1.4,length((i+.5-5.*float(j))/g-child.xy)/child.z)*smoothstep(1.,.88,r);
    float fold=smoothstep(.35,.8,.5+.5*sin(o.x*62.+3.5*sin(o.y*24.+h*40.)));
    float round_=sqrt(sat(-d/.115));
    vec3 m=hot*(.16+.55*fold*round_+.75*bell((d+.013)*70.))+vec3(1.,.7,.4)*.2*fold*round_;
    m*=(j==0?.42:1.15)*(1.+1.3*beat(int(h*97.)));
    c=mix(c,m,in_*(j==0?.55:.92));
    c+=hot*.09*exp(-max(0.,d)*11.)*(j==0?.3:.8);
  }
  // Droplets with a bright rim.
  vec4 z=cells(w*14.+20.);
  float h=hash21(z.zw),R=.12+.13*h;
  if(h>.62){
    vec2 o=w*14.+20.-z.zw-(hash22(z.zw)*.8+.1);
    float d=z.x-R;
    float gate=smoothstep(1.1,1.35,q/child.z)*smoothstep(.98,.9,r);
    c=mix(c,mix(lime,hot,step(.85,h))*(.1+.9*pow(z.x/R,4.))+.9*bell(length(o-R*vec2(-.35,.4))*24.),.75*inside(d/14.,f)*gate);
  }
  c+=lime*falling(v,s,.2)*.35;
  // The wall: two leaves, studded.
  float wall=abs(r-.965);
  float stud=pow(.5+.5*cos(150.*atan(p.y,p.x)),2.);
  c+=mix(cyan,vec3(.6,1.,.95),.4)*(cover(r-.951,.0035,f)+cover(r-.979,.0035,f)*(.5+stud)+.35*exp(-46.*wall))*(1.+note.y);
  c+=lime*bell((r-.993)*120.)*stud*.8;
  c*=1.1+.5*note.x+.25*lightLevel.y;
  c+=mix(vec3(.2,.3,1.),dye[0],.4)*.4*exp(-9.*max(0.,q/child.z-1.));
  float o=inside(r-1.,f);
  return vec4(c*o,o);
}
`;

export const nucleus = /* glsl */ `
// Two strands about an axis with a slow bend. The atom we fall into is a bead
// of the first, right in front.
const float step_=.0265,wide_=.15,rise_=11.6,bead_=.0205;
vec2 axisAt(float x){return vec2(x,.2*sin(1.9*x)*x);}
vec3 strand_(float i,float k){
  float x=i*step_,a=rise_*x+k*2.35;
  return vec3(axisAt(x)+vec2(0.,wide_*sin(a)),wide_*cos(a));
}
void ball(vec2 e,vec3 at_,float R,vec3 ink,inout float top,inout vec3 c,inout float hit){
  vec2 d=e-at_.xy;
  float l=dot(d,d);
  if(l>=R*R)return;
  float z=at_.z+sqrt(R*R-l);
  if(z<=top)return;
  top=z;hit=1.;
  vec3 n=vec3(d,z-at_.z)/R,lamp=normalize(sun);
  float deep=smoothstep(-.2,.16,z);
  float lit=.05+.85*sat(.08+.92*dot(n,lamp));
  c=ink*ink*lit*mix(.2,1.,deep)*1.05+.6*deep*pow(sat(dot(n,normalize(lamp+vec3(0.,0.,1.)))),70.);
  c+=mix(ink,vec3(.3,.45,1.),.6)*.5*pow(1.-n.z,3.)*(.3+.7*deep);
  c*=.45+.55*smoothstep(0.,.5,n.z);
}
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p);
  vec4 flow=fieldAt(neuralA,field2,8,p*3.+salt+.02*swift);
  vec3 blue=mix(vec3(.08,.11,.85),dye[0],.35),violet=mix(vec3(.5,.08,.95),dye[1],.3);
  vec2 w=p+.06*flow.xy;
  float fog=fbm(w*3.+.04*swift);
  vec3 c=mix(vec3(.006,.006,.04),blue*.16,sat(fog*fog*1.6+.8*endless(v,s)))+violet*.025*bell(1.6*r);
  // Coils of the same thread, far behind and out of focus.
  for(int j=0;j<3;j++){
    float k=float(j);
    vec2 q=turn(1.1*k+.7+plan.x)*(p+.13*vec2(sin(2.1*p.y+k),cos(2.4*p.x-k)))+vec2(0.,.34*(k-1.));
    float x=q.x*(17.-2.5*k)+.12*swift*(k-1.),y=q.y/(.05+.012*k);
    float blur=.42-.09*k;
    float one=bell((y-sin(x))/blur)*(.65+.35*cos(x)),two=bell((y+sin(x+.6))/blur)*(.65-.35*cos(x+.6));
    float rung=pow(.5+.5*cos(5.*x),4.)*smoothstep(.25,0.,abs(y)-abs(sin(x+.3)));
    c+=mix(blue,violet,.5*k)*(one+two+.45*rung)*(.13+.05*k)*(1.+.8*beat(4*j+2));
  }
  // A net of loose thread.
  float ridge=1.-abs(2.*fbm(w*6.+2.*fog+plan.y)-1.);
  c+=blue*pow(ridge,14.)*.32;
  // The helix, bead by bead.
  vec2 e=p-child.xy;
  e=turn(-plan.z)*e;
  float top=-9.,hit=0.;
  vec3 b=vec3(0.),bone=mix(dye[0],vec3(.75,.85,1.),.25),other=mix(dye[1],vec3(1.,.8,.75),.2);
  vec2 ax=axisAt(e.x);
  if(abs(e.y-ax.y)<wide_+.05){
    float i0=floor(e.x/step_+.5);
    for(int j=-1;j<2;j++){
      float i=i0+float(j);
      for(int k=0;k<2;k++){
        vec3 at_=strand_(i,float(k));
        // Our own atom is drawn by the next world.
        if(k==0&&i==0.)continue;
        float R=mod(i,2.)==0.?bead_:bead_*.82;
        vec3 ink=mod(i,2.)==0.?(k==0?bone:other):vec3(.95,.5,.16);
        ink*=1.+1.2*note.x;
        ball(e,at_,R,ink,top,b,hit);
      }
      // Rungs: a pair in two inks, which name the letter.
      if(mod(i,2.)!=0.)continue;
      vec3 a=strand_(i,0.),z=strand_(i,1.);
      vec3 along=z-a;
      float len=length(along);
      float t=clamp((e.y-a.y)/(abs(along.y)<.01?.01*sign(along.y+1e-5):along.y),0.,1.);
      float count=max(2.,floor(len/.031));
      for(int m=0;m<2;m++){
        float u=(floor(t*count)+(m==0?.5:(fract(t*count)>.5?1.5:-.5)))/count;
        if(u<.06||u>.94)continue;
        float letter=hash21(vec2(i,7.));
        vec3 ink=u<.5?(letter<.5?mix(dye[2],vec3(1.,.75,.2),.3):vec3(.2,.95,.62)):(letter<.5?vec3(1.,.22,.4):vec3(.3,.6,1.));
        ink*=1.+2.4*sq(beat(int(mod(i*.5,12.))));
        ball(e,a+along*u,bead_*.8,ink,top,b,hit);
      }
    }
    // Shadow of the front strands on what is behind.
    c*=1.-.35*bell((e.y-ax.y)*7.);
  }
  c+=(blue+violet)*.1*bell((e.y-ax.y)*6.)*(.35+.9*note.y);
  if(hit>.5)c=b*1.2;
  c+=mix(blue,vec3(1.),.5)*falling(v,s,.22)*.4;
  // The envelope and its pores.
  float a=atan(p.y,p.x),pore=pow(.5+.5*cos(56.*a),3.);
  c+=mix(blue,vec3(.6,.7,1.),.4)*(cover(r-.985,.006,f)*(1.-.8*pore)+.5*exp(-34.*abs(r-.985)))*(1.+note.z);
  c+=dye[2]*pore*bell((r-.985)*75.)*.9;
  c*=mix(1.,.55,smoothstep(.55,1.,r)*step(r,.96));
  c*=1.1+.35*lightLevel.y;
  float o=inside(r-1.,f);
  return vec4(c*o,o);
}
`;
