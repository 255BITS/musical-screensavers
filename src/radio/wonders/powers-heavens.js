// The large end of the endless zoom, and the atom that contains it.

export const galaxy = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  vec2 d=turn(-plan.x)*p;
  d.y/=.66;
  float r=length(d),th=atan(d.y,d.x);
  d=turn(plan.y)*d;
  // In this frame the arms are straight, so the noise is drawn out along them.
  float a=max(smoothstep(1.2,.5,r),1.-smoothstep(.1,.3,length(v)));
  vec3 stars=falling(v,s,.35+.65*exp(-2.*r)),c=stars*.12;
  float disc=exp(-2.7*r)*smoothstep(1.25,.55,r);
  if(disc<.004)return vec4(c*smoothstep(1.35,.7,r)+vec3(.0025,.004,.012)*a,a);
  float lead=plan.z*2.9*log(r+.05);
  vec2 q=turn(lead)*d;
  vec4 gas=fieldAt(neuralA,field3,8,q*4.+salt);
  float n=.5*fbm(q*4.7+salt+.12*gas.xy)+.5*fbm(d*6.+salt),m=.45*fbm(q*9.+7.+.5*n)+.55*fbm(d*17.+2.*n);
  float fine=endless(v,s);
  float ph=plan.w*(atan(q.y,q.x))+2.6*(n-.5)+.35*gas.z;
  float arm=pow(.5+.5*cos(ph),2.2),lane=pow(.5+.5*cos(ph+1.05),5.);
  float spur=pow(.5+.5*cos(3.*ph+5.*m),3.);
  float core=exp(-46.*r*r),bulge=exp(-8.5*r);
  float gate=smoothstep(.05,.3,r);
  float dust=gate*sat(1.6*lane*(m+.35)+1.5*smoothstep(.5,.72,m+.6*fine)*(.4+.6*arm));
  vec3 young=mix(vec3(.2,.42,1.),dye[0],.35),old=vec3(1.,.66,.36);
  c+=old*(1.6*core+.62*bulge)*(.75+.5*m);
  c+=disc*(.2+arm*(1.5+1.6*fine)+.35*spur*arm)*mix(old,young*1.5,smoothstep(.08,.42,r))*(.45+1.2*m)*(1.15+.5*note.x);
  c*=1.-.86*dust*(1.-.75*core);
  c+=vec3(.42,.13,.05)*dust*disc*.7;
  // Nurseries of stars, strung along the arms like beads.
  vec4 knot=cells(d*15.+1.8*vec2(n,m)+.6*gas.xy);
  float lump=hash21(knot.zw),bead=exp(-knot.x*knot.x*(20.+130.*fract(lump*7.)))*smoothstep(.55,.8,lump)*arm*gate*(1.+2.*fine)*(.3+1.4*m);
  c+=mix(vec3(1.,.2,.36),dye[1],.3)*bead*disc*(2.4+4.*note.y+3.*glintHit.y);
  c+=vec3(.5,.7,1.)*disc*arm*1.6*max(0.,fine)*gate;
  // Single stars. Far out they are grain, further in they part.
  c+=stars*2.4*disc*(.3+arm)*(1.-.6*dust);
  c+=disc*grains(v,s)*(.25+arm)*mix(old,young,arm)*(1.-.7*dust)*1.5;
  // The eye gets used to the light of the star, and the rest grows dim.
  c*=mix(.1,1.,smoothstep(.04,.6,s));
  // The star we fall into gives itself away early.
  float b=length(p-child.xy)/child.z;
  float near=sat(.09/s);
  c+=vec3(1.,.7,.38)*(.5*exp(-2.4*max(0.,b-1.))+.1/(1.+.35*b*b)*(1.+1.4*punch.x));
  vec2 ray=abs(turn(.35)*(p-child.xy))/s;
  c+=vec3(1.,.8,.55)*(exp(-ray.x*420.-ray.y*16.)+exp(-ray.y*420.-ray.x*16.))*.7*(1.-near*.8);
  c=c*smoothstep(1.35,.7,r)+vec3(.0025,.004,.012)*a;
  return vec4(c,a);
}
`;

export const star = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p),th=atan(p.y,p.x);
  vec2 dir=p/max(r,1e-4);
  vec3 hot=mix(vec3(1.,.27,.035),dye[1],.1),white=vec3(1.,.8,.46);
  if(r>1.){
    // Corona: streamers that lean with the wind, and arches at the limb.
    float h=r-1.;
    float n=fbm(dir*3.1+vec2(0.,.05*swift)+salt),m=noise(dir*21.+vec2(h*2.-.25*swift,0.));
    float reach=.13+.5*n*n+.1*note.x+.09*punch.x;
    float c=.6*exp(-h/reach*2.2)*(.35+.9*m)+.5*exp(-15.*h);
    float arch=0.;
    for(int i=0;i<4;i++){
      float a=2.4*float(i)+plan.x+.6*sin(float(i)+salt),w=.1+.05*float(i&1);
      vec2 e=turn(-a)*p-vec2(1.,0.);
      float l=length(e*vec2(.8,1.)+vec2(.02,0.));
      float strand=noise(vec2(l*90.,3.*atan(e.y,e.x)+.7*swift+float(i)*9.));
      arch+=bell((l-w-.025*sin(.4*swift+float(i)))*42./(1.+.5*float(i&1)))*(.35+1.3*strand);
    }
    vec3 col=mix(hot,white,.55*exp(-9.*h))*c*1.5+vec3(1.,.27,.09)*arch*(1.7+2.*punch.y)*step(h,.45);
    float fade=smoothstep(2.5,1.3,r);
    return vec4(col*fade,sat(.75*c*fade));
  }
  float mu=sqrt(1.-r*r+1e-5);
  vec2 q=p*(1.+.22*(1.-mu));
  vec4 field=fieldAt(neuralB,field2,8,q*5.+.05*swift);
  vec2 warp=.05*field.xy+.045*vec2(noise(q*9.+.12*swift),noise(q*9.+40.-.1*swift));
  float big=fbm(q*3.4+warp*4.+salt);
  // Granules at three sizes, so there is always one that fills the eye.
  float grain=0.,seam=0.;
  float k=log2(s),n=floor(k);
  for(int j=0;j<2;j++){
    float a=float(j)-(k-n);
    vec4 g=cells((q+warp*.5)*exp2(3.6-n-float(j))+5.*(n+float(j))+vec2(.05*swift,0.));
    float w=j==0?1.-(k-n):k-n;
    grain+=w*(1.-g.x);
    seam+=w*smoothstep(.0,.34,g.y-g.x);
  }
  float fire=1.-abs(2.*fbm(q*7.+warp*9.+vec2(.07*swift,-.05*swift))-1.);
  fire=pow(fire,5.);
  float lit=.12+.62*seam*grain+.42*big+.72*fire+.5*endless(v,s);
  // Spots with a feathered rim, and dark threads between them.
  float spot=1.;
  for(int i=0;i<3;i++){
    float a=plan.y+2.1*float(i);
    vec2 e=q-child.xy-vec2(cos(a),sin(a))*(.27+.13*float(i));
    float l=length(e*vec2(1.,1.4))*(1.+.35*(noise(e*30.)-.5))/(.045+.017*float(i));
    float pen=.5+.4*sin(26.*atan(e.y,e.x)+9.*noise(e*50.));
    spot*=mix(1.,.07+.45*pen*smoothstep(.5,.95,l)+.5*smoothstep(1.2,1.65,l),1.-smoothstep(1.35,1.8,l));
  }
  float thread=smoothstep(.055,.0,abs(fbm(q*2.3+warp*3.+31.)-.5))*smoothstep(.4,.62,big+.1);
  lit*=spot*(1.-.55*thread);
  float edge=mu*.68+.32;
  vec3 c=mix(vec3(.62,.045,.004),hot,sat(1.3*lit));
  c=mix(c,white,sat(1.2*lit-.86));
  c*=edge*(.12+(.8+.5*smoothstep(.6,3.,s))*lit*lit)*(1.+.5*note.x+.35*note.z);
  c+=vec3(1.,.4,.1)*.55*pow(1.-mu,3.);
  // Air of the planet, lit from behind.
  float b=length(p-child.xy)/child.z-1.;
  c*=1.-.3*exp(-9.*max(0.,b));
  float a=inside(r-1.,f);
  return vec4(c*a,a);
}
`;

// One coastline for the planet and for the city on it.
export const coastGLSL = /* glsl */ `
uniform vec4 bay;
float shore(vec2 q){
  vec2 e=turn(-bay.x)*q;
  float n=noise(e*1.3+bay.z)+.5*noise(e*2.9+3.)-.75;
  float river=abs(e.y-.42+.17*sin(4.3*e.x+bay.z)+.07*sin(9.*e.x))-.028-.045*smoothstep(-.1,.5,e.x);
  return min(.46-e.x+.42*n+.055*(noise(e*9.)-.5)+.02*(noise(e*31.)-.5),river);
}
`;

export const planet =
  coastGLSL +
  /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p);
  vec2 dir=p/max(r,1e-4);
  // The star is behind it, a little to one side.
  float side=dot(dir,vec2(cos(plan.x),sin(plan.x)));
  float dawn=pow(.5+.5*side,5.);
  vec3 blue=vec3(.09,.36,1.),fireRim=vec3(1.,.36,.08);
  if(r>1.){
    float h=(r-1.)/.052;
    vec3 c=mix(fireRim,blue*1.4,sat(h*.9))*exp(-1.9*h)*(.3+4.5*dawn);
    c+=vec3(1.,.86,.65)*exp(-7.*h)*(.25+3.8*dawn*dawn);
    float a=sat(1.-.5*h);
    return vec4(c*smoothstep(1.24,1.12,r),.85*a*a);
  }
  float up=sqrt(max(1e-4,1.-r*r));
  vec2 q=p*(1.+.17*r*r*r*r),e=p-child.xy;
  float close=1.-smoothstep(.09,.3,length(e));
  float ground=1.05*fbm(q*2.6+plan.y)+.42*noise(q*9.+3.)*.6-.62;
  ground+=.05*(noise(q*34.)-.5);
  float land=mix(ground,shore(e/child.z)*child.z*2.2,close);
  float dry=smoothstep(-.6*f-.002,.6*f+.002,land);
  float shelf=exp(-26.*max(0.,-land));
  vec2 cloudAt=at.xy+(p-at.xy)*(1.-.028/(s+.028));
  vec4 wind=fieldAt(neuralA,field1,16,p*3.+.02*swift);
  vec2 w=cloudAt*2.7+.33*wind.xy+vec2(.012*swift,0.);
  float cloud=smoothstep(.45,.75,fbm(w+1.3*fbm(w*1.4+plan.y))+.4*endless(v,s)*smoothstep(.02,.4,s));
  cloud*=1.-.85*close*smoothstep(.5,.1,s);
  float moon=.3+.7*pow(sat(dot(normalize(vec3(p,up)),normalize(vec3(-.35,.5,.8)))),2.);
  vec3 c=mix(vec3(.003,.017,.05)+vec3(.0,.055,.075)*shelf,vec3(.013,.021,.025)*(1.+1.5*noise(q*40.)),dry)*moon*.95;
  // Glitter of the moon on the water.
  c+=vec3(.12,.2,.34)*(1.-dry)*pow(moon,7.)*(.35+.9*mix(.5,noise(q*160.),shown(.0063,f)));
  // Cities at the knots of a net of roads.
  float people=smoothstep(.36,.62,fbm(q*4.+20.)+.35*exp(-9.*abs(land)));
  float lights=0.,roads=0.;
  for(int j=0;j<3;j++){
    float g=exp2(3.9+1.35*float(j));
    vec4 town=cells(q*g+4.*float(j));
    float big=hash21(town.zw+2.);
    float pop=step(.35+.1*float(j),big)*people;
    lights+=pop*exp(-town.x*town.x*(26.+60.*big))*(j==0?1.3*smoothstep(.12,.5,s):.8*smoothstep(.02,.2,s));
    roads+=people*cover((town.y-town.x)/g,min(.0011,.0032*s),f)*(.5-.13*float(j));
  }
  float sparkle=.3+1.1*mix(.3,pow(noise(q*190.),2.),shown(.0053,f))+.5*noise(q*70.);
  float lamps=grains(v,s)*(.5+lights)+dot(falling(v,s,.8),vec3(.5));
  vec3 amber=mix(vec3(1.,.5,.13),vec3(1.,.8,.5),sat(lights));
  float glow=dry*(lights*sparkle*1.3+.3*roads+1.7*people*lamps);
  // The city we are falling to.
  float b=length(e)/child.z;
  glow+=dry*exp(-1.3*b)*(.3*sparkle+2.2*lamps)*(1.+2.*smoothstep(.3,1.,s));
  c+=amber*glow*(1.-.72*cloud)*(1.+.8*note.x+.35*note.y)*(.35+.65*up);
  c=mix(c,vec3(.05,.08,.14)*moon*2.1,.72*cloud);
  c+=vec3(1.,.55,.2)*.05*cloud*people*dry;
  // Lightning inside the clouds, one cell at a time on a beat.
  vec2 cell=floor(p*7.);
  float storm=step(.86,hash21(cell+floor(.8*swift)));
  c+=vec3(.5,.62,1.)*storm*cloud*cloud*bell(5.2*length(fract(p*7.)-.5))*(.1+2.6*punch.x*punch.x);
  // A crown of aurora about the pole.
  vec2 pole=turn(-plan.x-1.1)*p-vec2(.74,0.);
  pole*=vec2(1.9,1.);
  float o=length(pole),oa=atan(pole.y,pole.x);
  float ray=noise(vec2(oa*14.+wind.x,.4*swift))*(.4+noise(vec2(oa*47.,.9*swift)));
  float curtain=smoothstep(.0,.03,o-.31-.05*sin(3.*oa+.3*swift)-.03*wind.y)*exp(-15.*max(0.,o-.31-.05*sin(3.*oa+.3*swift)));
  c+=mix(vec3(.05,1.,.42),mix(dye[1],vec3(.7,.2,1.),.5),sat(6.*(o-.36)))*curtain*ray*(.6+1.1*note.y+.5*lightLevel.y);
  // The thin bright line of the air.
  float rimLight=1.-up;
  c+=blue*(.06+.5*dawn)*pow(rimLight,3.)*1.4+mix(blue,fireRim,sat(6.*(r-.93)*dawn))*pow(rimLight,9.)*(.4+4.*dawn);
  float a=inside(r-1.,f);
  return vec4(c*a,a);
}
`;

export const atom = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p),th=atan(p.y,p.x);
  vec3 n=globe(p,1.);
  // From afar it is a bead like the others. Close by it turns out to be empty.
  float solid=smoothstep(1.7,4.4,s);
  // A dark drop with a light shut up in it.
  float murk=fbm(p*3.4+n.z*1.7+plan.y+.05*swift);
  vec3 bead=mix(vec3(.004,.006,.02),dye[0]*.16,murk*murk*1.5)*(.5+.9*sat(dot(n,normalize(sun))));
  bead+=mix(vec3(1.,.72,.42),dye[2],.2)*(.5*exp(-9.*r*r)+.13*exp(-2.2*r))*(.55+.9*murk)*(1.+1.1*punch.x);
  bead+=dye[0]*.5*pow(sat((1.-n.z)*1.1),3.)*(.35+.65*sat(.4+n.y));
  bead+=vec3(.9,.95,1.)*.8*pow(sat(dot(n,normalize(sun+vec3(0.,0.,.9)))),110.);
  vec3 c=mix(vec3(.002,.004,.016),dye[0]*.022,sat(1.-r));
  c+=falling(v,s,.55)*.55;
  // Nested orbitals. The sign of the wave is its hue, and each next shell
  // inward has the same shape at a third of the size.
  float grain=max(.1,.55+1.3*endless(v,s)),dust=grains(v,s);
  float open_=mix(.24,1.,smoothstep(.04,.5,s));
  for(int j=0;j<4;j++){
    float g=.66*exp2(-1.55*float(j)),x=r/g;
    float lobes=float(2+(j+int(plan.x))%3);
    float phase=lobes*(th+(j%2==0?1.:-1.)*(.16*swift+.4*float(j)))+1.3*sin(2.*x+.5*swift);
    float wave=cos(phase);
    float shell=sq(sq(x)*exp(2.*(1.-x)))*bell(.9*(x-1.));
    float dens=shell*wave*wave*(.28+.45*beat(3*j+1)+.6*note.y);
    vec3 hue=wave>0.?dye[0]:mix(dye[1],dye[2],.22*float(j));
    hue=mix(hue*hue*1.2,hue,.35);
    c+=hue*dens*(grain*(.2+.1*float(j))+6.*dust)*open_;
  }
  // Electrons on their ellipses, each with the light it leaves behind.
  for(int j=0;j<6;j++){
    float g=.86*exp2(-.72*float(j)),a=1.13*float(j)+plan.y+.05*swift;
    vec2 e=turn(-a)*p;
    e.y/=.33+.12*sin(float(j)*2.+.2*swift);
    float l=length(e),u=atan(e.y,e.x)/tau;
    float dir=(j&1)==0?1.:-1.;
    float t=fract(dir*u-(.42+.05*float(j))*swift*.7);
    // Close by, an electron crosses the picture in a wink. There it is not a lamp that
    // jumps from frame to frame but a faint long streak on a steady thread.
    float near_=smoothstep(.6,3.,g/s);
    float trail=mix(exp(-5.5*(1.-t)),.18,.85*near_);
    float d=abs(l-g)*(.55+.45*abs(cos(tau*u)));
    float w=.002*g+.3*f;
    c+=mix(vec3(.7,.86,1.),dye[1],.4)*(cover(d,w,f)*(.07+1.7*trail)*mix(.2,1.,open_)+.28*open_*trail*exp(-d/(g*.03)));
    float big=.014*g+.002*s,head=length(vec2(min(t,1.-t)*tau*g/(1.+22.*near_),d))/big;
    c+=vec3(1.,.96,.9)*(2.6*exp(-head*head)+.22/(1.+head*head))*(1.+punch.z)*mix(1.,.05,near_);
  }
  // The nucleus: at first only a light.
  float b=length(p-child.xy)/child.z;
  c+=mix(vec3(1.,.72,.42),dye[2],.2)*(.55*exp(-.9*b)+.05/(1.+.2*b*b))*(1.+1.1*punch.x)*smoothstep(.06,.4,s);
  c=mix(c,bead,solid);
  c+=(1.-solid)*mix(dye[0],dye[1],.5+.5*n.y)*(.5*pow(1.-n.z,5.)+.12*cover(r-.985,.006,f));
  float a=inside(r-1.,f);
  return vec4(c*a,a);
}
`;
