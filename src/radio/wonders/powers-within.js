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
  float hit=0.,cone=0.,clear_=0.,ridge=0.;
  float front=-9.;
  vec4 last=vec4(9.),own=vec4(0.),skin_=vec4(0.);
  for(int i=0;i<6;i++){
    if(r>=1.)break;
    // Even steps in depth: at the edge of the ball a shell is crossed at a slant.
    vec3 d=vec3(p,mix(sqrt(1.-r*r),sqrt(max(0.,body*body-r*r)),float(i)/5.));
    d=normalize(d);
    vec4 near=spineAt(tip(d),190.);
    if(near.w==last.w)continue;
    last=near;
    vec3 o=untip(near.xyz);
    if(length(o.xy*body-child.xy)<child.z*1.62&&o.z>0.)continue;
    // Straight down onto the cone: a quadratic in the depth.
    // No two thorns are equally long. Broad at the foot, a needle at the end.
    const float slope=.2,k=1.+slope*slope;
    float long_=.87+.13*hash21(vec2(near.w,3.));
    vec2 a=o.xy*long_-p;
    float m=dot(a,o.xy),qa=1.-k*o.z*o.z,qb=-k*m*o.z,qc=dot(a,a)-k*m*m,det=qb*qb-qa*qc;
    if(det<0.)continue;
    // Pixels to the outline, for a clean edge.
    vec2 lean_=2.*qb*k*o.z*o.xy-qa*(2.*k*m*o.xy-2.*a);
    float soft=sat(det/max(length(lean_)*f,1e-9));
    for(int side=0;side<2;side++){
      float z=(-qb+(side==0?1.:-1.)*sqrt(det))/qa,u=m+z*o.z;
      z=o.z*long_-z;
      if(u<0.||u>long_+.02-body||z<front)continue;
      vec3 x=vec3(p,z),off=x-o*(long_-u);
      front=z;hit=1.;cone=1.-u/(long_-body);clear_=soft;
      own=vec4(o,near.w);skin_=vec4(off,u);
    }
  }
  vec3 eye=vec3(0.,0.,1.),lamp=normalize(sun);
  float thorn=hit;
  if(thorn>.5){
    const float slope=.2;
    vec3 o=own.xyz,off=skin_.xyz;
    float u=skin_.w;
    // Ridges run up the horn, with rings of growth across them.
    vec3 w1=normalize(cross(o,vec3(.31,.73,.61))),w2=cross(o,w1);
    float about=atan(dot(off,w2),dot(off,w1))+own.w,rib=sin(8.*about+.5*sin(7.*cone));
    float seen_=shown(u*slope*.7,f),rings=noise(vec2(cone*30.+.8*rib,own.w)),fibre=noise(vec2(about*14.,cone*9.+own.w));
    ridge=mix(.5,sat(.5+.16*rib+.3*(rings-.5)+.6*(fibre-.5)),seen_);
    n=normalize(off/max(u*slope,1e-4)+o*slope*(1.5-1.6*cone)+seen_*(.2*cos(8.*about)+.5*(fibre-.5))*cross(o,off/max(u*slope,1e-4))+o*.35*seen_*(rings-.5));
  }
  vec3 horn=vec3(0.),hornN=n;
  if(thorn>.5){
    // Horn: dried blood at the foot, clear amber towards the point.
    horn=mix(rose*vec3(.13,.07,.1),mix(gold,rose,.35)*.3,smoothstep(.05,.6,cone));
    horn=mix(horn,vec3(.95,.7,.42)*.8,smoothstep(.5,1.,cone))*(.3+1.1*ridge)*(.25+.75*smoothstep(0.,.35,cone));
  }
  if((thorn<.5||clear_<1.)&&r<body){
    vec3 d=vec3(p,sqrt(body*body-r*r))/body;
    // Between the spines the wall is a fine net with pits.
    vec4 near=spineAt(tip(d),190.);
    near.xyz=untip(near.xyz);
    float off=length(d-near.xyz);
    vec4 pit=cells(d.xy*19.+3.);
    float net=smoothstep(.04,.27,pit.y-pit.x+.1*(noise(d.xy*95.)-.5)*shown(.01,f));
    vec2 bump=hash22(pit.zw)-.5;
    n=normalize(d+.24*vec3(bump,0.)*net+.45*(d-near.xyz)/max(off,.01)*exp(-24.*off)*-1.);
    float deep=mix(1.,.38,net)*(.35+.65*smoothstep(.05,.17,off));
    float pores=shown(.012,f),dust=shown(.0048,f),pore=pores>0.?cells(d.xy*83.+9.).x:1.;
    c=mix(rose*vec3(.26,.2,.22),mix(gold,vec3(.8,.62,.5),.5)*.5,.08+.8*(1.-net))*deep*(1.-.6*net*smoothstep(.4,.1,pore)*pores);
    c*=.65+.7*(dust>0.?mix(.5,noise(d.xy*210.+7.),dust):.5);
    hit=2.;
  }
  // Behind the edge of a thorn that stands out against the dark there is nothing.
  float alpha=1.;
  if(thorn>.5){
    if(hit<1.5){c=horn;n=hornN;alpha=clear_;}
    else{c=mix(c*.4,horn,clear_);n=normalize(mix(n,hornN,clear_));}
  }
  if(hit>.5){
    float l=dot(n,lamp),rimLight=pow(1.-sat(n.z),2.5);
    float back_=sat(dot(n,normalize(vec3(.75,-.55,.1))));
    vec3 q=c*(.05+1.15*sq(sat(.2+.8*l)));
    q+=(rose*(.2*sq(back_)+.16*rimLight)*(1.+note.y)+mix(gold,vec3(.9,.8,.75),.6)*.2*rimLight*(.25+l*.5+.5*back_))*(.4+dot(c,vec3(1.6)));
    float wet=pow(sat(dot(n,normalize(lamp+eye))),42.);
    q+=vec3(1.,.9,.75)*wet*(thorn>.5?.24:.07);
    // Light gathers in the clear ends, and the edges are pale as under electrons.
    if(thorn>.5)q+=(gold*.5+rose*.2)*smoothstep(.45,1.,cone)*(.1+.35*sat(1.-n.z))+mix(gold,vec3(1.,.86,.74),.6)*.34*pow(1.-sat(n.z),3.)*(.3+sat(l+.4));
    // Light of the living inside comes through the wall near the pore.
    float b=length(p-child.xy)/child.z;
    q+=mix(dye[0],vec3(.1,.9,.8),.4)*c*3.*exp(-1.7*max(0.,b-1.))*(.6+.9*punch.x);
    q*=.72+.4*sqrt(max(0.,1.-r*r))+.7*note.x;
    q*=.86+.28*mix(.5,noise(p*170.),shown(.006,f))+.45*endless(v,s);
    // The pore: a raised ring about the opening.
    float x=b-1.13;
    if(abs(x)<.16){
      vec2 o=normalize(p-child.xy);
      vec3 m=normalize(vec3(o*x/.16,.75));
      float w=inside((abs(x)-.13)*child.z,f);
      float notch=.72+.28*sin(64.*atan(o.y,o.x));
      vec3 lip=mix(gold,vec3(1.,.86,.66),.35)*(.12+1.2*sat(dot(m,lamp)))*notch*(.6+.6*noise(p*90.))*.6+.22*pow(sat(dot(m,normalize(lamp+eye))),24.);
      // Drawn out wide it is still a crust, dark in its pits.
      float crust=smoothstep(.27,.66,.3*noise(p*70.)+.35*mix(.5,noise(p*190.+5.),shown(.0053,f))+.35*mix(.5,noise(p*560.),shown(.0018,f)));
      lip=mix(lip*vec3(.3,.1,.09),lip*vec3(1.,.93,.8),crust);
      lip+=mix(dye[0],vec3(.1,.9,.8),.4)*.4*(.35+.65*crust)*smoothstep(-.02,-.13,x);
      q=mix(q,lip,w);
    }
    q=max(q,vec3(0.))*1.2;
    return vec4(q*alpha,mix(shade,1.,alpha));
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
  vec3 cyan=mix(vec3(.02,.6,.62),dye[0],.4),hot=mix(vec3(.62,.1,.08),dye[1]*.6,.35),lime=mix(vec3(.45,1.,.3),dye[2],.45);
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
    // The folds inside wander, fork and end blind.
    float knead=noise(o*vec2(13.,20.)+h*90.),fold=smoothstep(.3,.75,.5+.5*sin(o.x*92.+9.*knead+4.*sin(o.y*25.+h*40.)));
    fold=mix(.5,.3+.7*fold*smoothstep(.12,.4,noise(o*vec2(9.,31.)+h*50.)+.15),shown(.065,f*g));
    float speck=mix(.5,noise(o*95.+h*70.),shown(.011,f*g));
    float round_=sqrt(sat(-d/.115));
    vec3 m=hot*vec3(.8,.5,.55)*(.05+.7*fold*round_*(.35+1.2*speck)+.34*bell((d+.011)*95.)+.2*bell((d+.03)*110.))+vec3(1.,.72,.5)*.2*fold*round_*speck*speck;
    m+=vec3(.9,.8,.85)*.22*pow(sat(1.-length(vec2(max(0.,abs(o.x)-half_),o.y+.045))*24.),2.)*(.4+speck);
    m*=(j==0?.42:1.15)*(1.+1.3*beat(int(h*97.)));
    c=mix(c,m,in_*(j==0?.55:.92));
    c+=hot*.05*exp(-max(0.,d)*11.)*(j==0?.3:.8);
  }
  // Droplets with a bright rim.
  vec4 z=cells(w*14.+20.);
  float h=hash21(z.zw),R=.05+.2*sq(fract(h*23.))+.05*h;
  if(h>.62){
    vec2 o=w*14.+20.-z.zw-(hash22(z.zw)*.8+.1);
    float d=z.x-R;
    float gate=smoothstep(1.1,1.35,q/child.z)*smoothstep(.98,.9,r);
    // Sacs with a double skin and dark grains inside.
    float sand=mix(.5,noise(o*42.+9.*h),shown(.0017,f)),skin_=z.x/R;
    vec3 sac=mix(lime*vec3(.5,.45,.5),hot,step(.85,h))*(.05+.5*pow(skin_,6.)+.35*sand*sand);
    c=mix(c,sac+vec3(.8,.9,1.)*.4*bell((o.x+.35*R)*70.*.4/R*.3)*bell((length(o)-.72*R)*60.)*step(0.,o.y),.8*inside(d/14.,f)*gate);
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
// The thread of life as it might look if one could stand in front of it: two
// sinews wound about an axis with a slow bend, and between them ribs of wet
// tissue. The atom we fall into sits in the first sinew, right in front.
const float step_=.0265,wide_=.15,rise_=11.6,bead_=.0205;
float axisAt(float x){return .2*sin(1.9*x)*x;}
float strandAt(float x,float a){return axisAt(x)+wide_*sin(rise_*x+a);}
float strandWay(float x,float a){return .2*sin(1.9*x)+.38*cos(1.9*x)*x+wide_*rise_*cos(rise_*x+a);}
// Wet, half clear flesh. ink: its own colour, n: normal, far: depth in the coil.
vec3 flesh(vec3 ink,vec3 n,float grain,float z,vec3 air){
  vec3 lamp=normalize(sun);
  float deep=smoothstep(-.19,.15,z),lit=sat(.06+.94*dot(n,lamp)),edge_=pow(1.-sat(n.z),2.);
  vec3 c=ink*(.07+1.15*lit*lit)*(.45+1.1*grain);
  // Light that went in on the far side comes out at the edge.
  c+=ink*ink*1.1*edge_*sat(.35-dot(n,lamp))+mix(ink,vec3(.8,.84,.95),.55)*edge_*(.1+.42*lit);
  c+=vec3(.92,.95,1.)*(.95*pow(sat(dot(n,normalize(lamp+vec3(0.,0.,1.)))),70.)+.12*pow(sat(dot(n,normalize(lamp+vec3(0.,0.,1.)))),9.));
  return mix(air,c,mix(.2,1.,deep));
}
// The hide of a sinew from close by: torn sheets over dark meat, with as much to see
// at every height. x: how much of it is sheet, y: the cracks, z: grain.
vec3 hide(vec2 w,float s){
  float k=log2(s),n=floor(k);
  vec3 sum=vec3(0.);
  float all_=0.;
  for(int j=0;j<4;j++){
    float a=float(j)-(k-n),e=n+float(j),g=exp2(3.6-e),on=sat(a+1.)*sat(3.-a)*exp2(.45*a-1.35);
    vec2 q=w*vec2(.55,1.)*g+23.7*e;
    q+=.8*vec2(noise(q*.7+3.),noise(q*.7+11.));
    float one=noise(q),two=noise(q*2.3+5.);
    sum+=on*vec3(smoothstep(.38,.6,one),pow(1.-abs(2.*one-1.),6.),two);all_+=on;
  }
  sum/=all_;
  // Averages of many steps lie close together: draw them apart again.
  return vec3(smoothstep(.3,.75,sum.x),smoothstep(.12,.5,sum.y),smoothstep(.25,.75,sum.z));
}
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p);
  vec4 flow=fieldAt(neuralA,field2,8,p*3.+salt+.02*swift);
  vec3 blue=mix(vec3(.08,.11,.85),dye[0],.35),violet=mix(vec3(.5,.08,.95),dye[1],.3);
  vec2 w=p+.06*flow.xy;
  float fog=fbm(w*3.+.04*swift);
  vec3 c=mix(vec3(.004,.004,.026),blue*.13,sat(fog*fog*1.6+.8*endless(v,s)))+violet*.02*bell(1.6*r);
  // Coils of the same thread, far behind and out of focus.
  for(int j=0;j<3;j++){
    float k=float(j);
    vec2 q=turn(1.1*k+.7+plan.x)*(p+.13*vec2(sin(2.1*p.y+k),cos(2.4*p.x-k)))+vec2(0.,.34*(k-1.));
    float x=q.x*(17.-2.5*k)+.12*swift*(k-1.),y=q.y/(.05+.012*k);
    float blur=.42-.09*k;
    float one=bell((y-sin(x))/blur)*(.65+.35*cos(x)),two=bell((y+sin(x+.6))/blur)*(.65-.35*cos(x+.6));
    float rung=pow(.5+.5*cos(5.*x),4.)*smoothstep(.25,0.,abs(y)-abs(sin(x+.3)));
    c+=mix(blue,violet,.5*k)*(one+two+.45*rung)*(.1+.04*k)*(1.+.8*beat(4*j+2));
  }
  // A net of loose thread, and grains caught in it.
  float ridge=1.-abs(2.*fbm(w*6.+2.*fog+plan.y)-1.);
  c+=blue*pow(ridge,14.)*.3;
  c*=.6+.8*mix(.5,noise(w*120.),shown(.0083,f));
  vec4 clot=cells(w*31.+4.);
  c+=mix(blue,violet,hash21(clot.zw))*.24*smoothstep(.26,.06,clot.x)*step(.62,hash21(clot.zw+3.))*smoothstep(.45,.85,ridge+.1);
  vec2 e=turn(-plan.z)*(p-child.xy);
  float ax=axisAt(e.x);
  // The light of the letters falls on the haze round them.
  float near=bell((e.y-ax)*6.);
  c*=1.-.45*bell((e.y-ax)*7.);
  c+=(blue+violet)*.07*near*(.35+.9*note.y);
  float top=-9.;
  vec3 air=mix(vec3(.01,.01,.05),blue*.13,.6),got=vec3(0.);
  float full=0.;
  if(abs(e.y-ax)<wide_+.05){
    vec3 bone=mix(vec3(.46,.29,.22),dye[2],.12),other=mix(vec3(.26,.24,.36),dye[0],.16);
    // A rib: a pair of letters that hold each other in the middle by a few threads.
    float i=floor(e.x/(2.*step_)+.5),xr=i*2.*step_,ya=strandAt(xr,0.),yb=strandAt(xr,2.35),t=(e.y-ya)/(abs(yb-ya)<.004?.004:yb-ya);
    float za=wide_*cos(rise_*xr),zb=wide_*cos(rise_*xr+2.35);
    float letter=hash21(vec2(i,7.)),lean_=sin(3.*t+6.*letter);
    if(t>0.&&t<1.){
      float half_=abs(t-.5+.06*(letter-.5))*2.;
      float broad=.0052+.0045*pow(half_,6.)+.0062*bell((half_-.44)*3.6)-.003*smoothstep(.16,.0,half_);
      broad*=.86+.4*noise(vec2(t*9.,i*3.+5.));
      float x=(e.x-xr-.0035*lean_)/broad;
      float g=noise(vec2(t*31.,x*3.+i*7.)),fine_=noise(vec2(t*120.,x*11.+i*7.)),seen_=shown(.0035,f);
      float in_=inside((abs(x)-1.-.25*(g-.5))*broad,f);
      // Bound in the middle by threads only.
      float gap=smoothstep(.13,.05,half_);
      in_*=1.-gap*smoothstep(.25,.5,abs(fract(x*1.6)-.5)*2.);
      if(in_>0.){
        x=clamp(x,-1.,1.);
        vec3 n=normalize(vec3(x*.95+.5*(fine_-.5)*seen_,.45*(g-.5)*(yb>ya?1.:-1.),sqrt(max(.03,1.-x*x))));
        vec3 one=letter<.5?vec3(.27,.014,.03):vec3(.045,.085,.11),two=letter<.5?vec3(.2,.075,.035):vec3(.12,.055,.13);
        vec3 ink=mix(t<.5?one:two,bone*.8,smoothstep(.7,1.,half_));
        float z=mix(za,zb,t);
        got=flesh(ink,n,mix(.5,.5*(g+fine_),seen_),z,air);
        // Each letter answers its own voice, from inside.
        got+=ink*(1.5*sq(beat(int(mod(i+60.,12.))))+.9*note.x)*bell((half_-.42)*3.4)*(.3+.7*sqrt(1.-x*x))*smoothstep(-.19,.15,z);
        full=in_;top=z;
      }
    }
    for(int k=0;k<2;k++){
      float a=k==0?0.:2.35,x=e.x;
      // The nearest point of the sinew.
      for(int m=0;m<3;m++){
        float way=strandWay(x,a);
        x+=clamp((e.x-x+(e.y-strandAt(x,a))*way)/(1.+way*way),-.02,.02);
      }
      float way=strandWay(x,a);
      vec2 to=normalize(vec2(-way,1.));
      float off=dot(e-vec2(x,strandAt(x,a)),to),stretch=length(e-vec2(x,strandAt(x,a)));
      if(stretch>.045)continue;
      float knot=.5+.5*cos(tau*x/(2.*step_)),z=wide_*cos(rise_*x+a);
      float R=.0118+.0052*knot+.003*(noise(vec2(x*46.,3.+a))-.5);
      // The socket of our atom.
      if(k==0)R+=.0125*bell(x/.0195);
      float u=off/R;
      if(abs(u)>1.25)continue;
      // Twisted fibres, with granules stuck to them.
      float round_=asin(clamp(u,-1.,1.)),seen_=shown(.004,f);
      float twine=round_*2.2+x*(k==0?150.:-150.),fibre=.5+.5*sin(3.*twine+2.*noise(vec2(x*60.,round_*2.)));
      float g=noise(vec2(x*230.,round_*5.+a)),wart=noise(vec2(x*520.,round_*11.+a));
      float in_=inside((abs(u)-1.-.16*(g-.5)-.1*(wart-.5)*seen_)*R,f);
      if(in_<=0.)continue;
      z+=R*sqrt(max(0.,1.-u*u));
      if(z<top&&full>.5)continue;
      u=clamp(u+.3*(g-.5)+.36*(wart-.5)*seen_,-1.,1.);
      vec3 n=normalize(vec3(to*u+vec2(to.y,-to.x)*(.2*(fibre-.5)*shown(.009,f)+.5*sin(tau*x/(2.*step_))*.5),sqrt(max(.02,1.-u*u))));
      vec3 ink=mix(k==0?bone:other,vec3(.3,.02,.035),.85*smoothstep(.35,.75,noise(vec2(x*52.+3.*a,round_*1.3+x*9.)))*(.45+.55*(1.-knot)));
      ink*=1.+.7*note.x;
      float close_=smoothstep(.38,.09,s),grain_=.12*fibre+.38*g+.5*wart;
      if(close_>0.){
        vec3 raw=hide(vec2(x,.0135*round_),s);
        n=normalize(n+close_*vec3(to*(raw.x-.5)*.9+vec2(to.y,-to.x)*(raw.z-.5)*1.1,0.));
        vec3 meat=mix(vec3(.03,.002,.008),vec3(.3,.02,.022),raw.z),sheet=mix(vec3(.13,.05,.045),vec3(.5,.33,.2),raw.z)*(.5+ink);
        ink=mix(ink,mix(meat,sheet,raw.x)*(1.-.8*raw.y),close_);
        grain_=mix(grain_,.15+.6*raw.z,close_);
      }
      // Dark where the ribs grow in and where the other sinew passes in front.
      vec3 q=flesh(ink,n,grain_,z,air);
      if(close_>0.){
        // So near, the pale skin of the coil is gone: raw surface, lit from one side.
        vec3 lamp=normalize(sun);
        float lit=sat(dot(n,lamp));
        q=mix(q,ink*(.12+1.5*lit*lit)*(.5+.9*grain_)+vec3(.8,.72,.66)*.22*pow(sat(dot(n,normalize(lamp+vec3(0.,0.,1.)))),30.)*grain_,close_);
      }
      if(k==0)q+=mix(dye[0],vec3(.5,.9,1.),.4)*.16*bell((stretch-.021)*150.)*bell(x/.03);
      got=mix(got,q,full>.5||in_>full?in_:0.);
      full=max(full,in_);top=z;
    }
  }
  c=mix(c,got*1.25,full);
  c+=mix(blue,vec3(1.),.5)*falling(v,s,.22)*.4;
  // The envelope and its pores.
  float a=atan(p.y,p.x),pore=mix(.31,pow(.5+.5*cos(56.*a),3.),shown(.11,f));
  c+=mix(blue,vec3(.6,.7,1.),.4)*(cover(r-.985,.006,f)*(1.-.8*pore)+.5*exp(-34.*abs(r-.985)))*(1.+note.z);
  c+=dye[2]*pore*bell((r-.985)*75.)*.9;
  c*=mix(1.,.55,smoothstep(.55,1.,r)*step(r,.96));
  c*=1.1+.35*lightLevel.y;
  float o=inside(r-1.,f);
  return vec4(c*o,o);
}
`;
