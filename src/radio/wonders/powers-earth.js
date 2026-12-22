import { coastGLSL } from './powers-heavens.js';

// The middle of the endless zoom: a town, its park, one flower, its seeds.
// Twelve avenues become twelve paths, and the beds, the petals and the seeds
// all stand on the same sunflower lattice.

export const city =
  coastGLSL +
  /* glsl */ `
// Polar blocks about the park. xy: place in the block, z: distance to the
// nearest street, w: its name.
vec4 block(vec2 g,out float r,out float ways){
  r=length(g);
  float a=atan(g.y,g.x)/tau;
  float ring=(r-child.z*1.12)/.068,i=floor(ring);
  ways=12.*exp2(clamp(floor(log2(max(i,0.)*.068+child.z*1.2)-log2(child.z*1.2)+.6),0.,4.));
  float u=a*ways,j=floor(u);
  vec2 q=vec2((u-j-.5)*tau*r/ways,(ring-i-.5)*.068);
  float d=min(.5*tau*r/ways-abs(q.x),.034-abs(q.y));
  return vec4(q,d,hash21(vec2(i,mod(j,ways))+plan.y));
}
vec4 level(vec2 p,vec2 v,float f,float s){
  float eye=2.1*s,tall=.075;
  vec2 bend=vec2(noise(p*3.+plan.x),noise(p*3.+9.+plan.x))-.5;
  vec2 mid=child.xy;
  vec2 g0=p-mid;
  float calm=smoothstep(.12,.7,length(g0));
  vec2 warp=.16*bend*calm;
  float r,ways,sea=shore(p);
  vec4 b=block(g0+warp,r,ways);
  float dry=smoothstep(-.6*f,.6*f,sea);
  vec4 trade=fieldAt(neuralB,field2,8,p*5.+salt);
  vec3 amber=vec3(1.,.47,.1),cool=vec3(.62,.8,1.);
  float a=atan(g0.y+warp.y,g0.x+warp.x)/tau;
  // The water, with every lamp of the shore drawn out in it.
  float swell=noise(p*vec2(90.,34.)+.5*swift);
  vec3 c=vec3(.004,.015,.034)*(.8+.6*noise(p*6.));
  float lap=exp(-9.*max(0.,-sea));
  float streak=pow(noise(vec2(a*220.,r*9.+.15*swift)),3.)*smoothstep(.0,-.05,sea);
  c+=mix(amber,mix(cool,dye[1],.6),noise(vec2(a*60.,3.)))*lap*streak*(.3+swell)*.24;
  c+=vec3(.16,.3,.5)*.16*pow(swell,5.);
  // Boats, each with its wake.
  for(int i=0;i<3;i++){
    float k=float(i),t=fract(.017*swift*(1.+.3*k)+.37*k);
    vec2 e=turn(-bay.x)*p-vec2(.74+.2*k+.05*sin(5.*t),mix(-1.2,1.2,t));
    float w=exp(-14.*max(0.,-e.y))*step(e.y,0.)*bell((abs(e.x)+.17*e.y)*110.);
    c+=vec3(.2,.4,.6)*w*.5*(1.-dry)+vec3(1.,.9,.7)*bell(length(e)/(.004+f))*2.*(1.-dry);
  }
  if(dry>0.){
    float street=b.z;
    bool avenue=abs(fract(a*12.+.5)-.5)*tau*r/12.<.016;
    float road=1.-smoothstep(.0052,.0052+f+.0006,street);
    float core=downtown_(p);
    vec3 land=vec3(.006,.01,.018)+amber*.035*exp(-90.*max(0.,street-.004));
    vec3 lamp=mix(amber,mix(cool,dye[0],.4),smoothstep(.55,.75,noise(p*5.+plan.y)));
    float detail=sat(1.2-160.*f);
    // Lamps, lanes and cars belong either to the streets that run out from the
    // park or to the rings.
    vec2 gapTo=vec2(.5*tau*r/ways-abs(b.x),.034-abs(b.y)),posts=(fract(b.yx/.0136)-.5)*.0136;
    float post=min(length(vec2(posts.x,gapTo.x-.0062)),length(vec2(posts.y,gapTo.y-.0062)));
    float dots=3.*exp(-sq(post/(.0008+.5*f)))+.55*exp(-post*330.);
    land=mix(land,vec3(.012,.014,.02)*(.8+.5*noise(p*900.)),road);
    land+=lamp*mix(.3*road+.12*exp(-120.*street),dots,detail)*(1.+.9*note.x)*(avenue?1.15:.4)*(.6+.9*core);
    float ringAt=(floor((r-child.z*1.12)/.068)+.5)*.068+child.z*1.12;
    vec2 along=vec2(r,a*tau*ringAt);
    for(int j=0;j<2;j++){
      float lane=gapTo[j],other=gapTo[1-j],way=b[j]<0.?1.:-1.;
      land+=vec3(.3,.3,.28)*detail*cover(lane,.0003,f)*step(.5,fract(along[j]/.0045))*step(.006,other);
      float t=along[j]*26.+way*1.3*swift;
      float street_=j==0?floor(a*ways+.5):floor(ringAt*99.)+.5*way;
      float car=smoothstep(.2,.04,abs(fract(t)-.5))*step(.4,hash21(vec2(floor(t),street_)));
      land+=(way>0.?vec3(1.,.9,.74):vec3(1.,.07,.03))*car*exp(-sq(lane-.0024)/sq(.0007+.4*f))*(j==0&&avenue?3.:1.3)*step(.004,other);
    }
    // Down through the floors of the houses, each step one storey.
    float hit=0.,h=tall,over=tall;
    vec4 q=vec4(0.);
    float tower=0.;
    for(int i=0;i<16;i++){
      // Coarse steps down to the first house, then halve to its very wall.
      if(hit<.5)h=tall*(1.-float(i)/10.);
      else if(over-h<.0012)break;
      float at_=hit<.5?h:.5*(h+over);
      if(at_<.0001)break;
      vec2 w=v*(1.-at_/(eye+at_))+at.xy-mid;
      float rr,ww;
      vec4 e=block(w+warp,rr,ww);
      float name=hash21(floor(e.xy/.0165)+91.*e.w);
      float high=tall*sat(.13+.2*name+(.25+.75*name)*name*core*1.25)*step(child.z*1.1,rr);
      vec2 rim_=abs(fract(e.xy/.0165)-.5);
      bool solid=at_<=high&&e.z>.0085&&max(rim_.x,rim_.y)<.45&&name>.1&&shore(w+mid)>.012;
      if(solid){hit=1.;h=at_;q=vec4(e.xy,name,high-at_);tower=high/tall;}
      else over=at_;
    }
    if(hit>.5){
      vec2 lot=fract(q.xy/.0165)-.5;
      vec3 roof=vec3(.016,.024,.042)*(1.+.8*q.z)+amber*.018;
      roof+=vec3(.08,.12,.2)*cover(max(abs(lot.x),abs(lot.y))-.41,.02,f/.0165);
      if(q.z>.86)roof+=mix(dye[1],dye[2],step(.93,q.z))*(.35+1.8*beat(int(q.z*300.)))*bell(4.6*length(lot));
      if(tower>.62)roof+=vec3(1.,.06,.03)*bell(13.*length(lot))*(1.5+1.5*sin(2.2*clock+40.*q.z));
      // Lit windows on the walls.
      float wall=q.x+q.y;
      float pane=floor(wall/.0021);
      float storey=h/.0052,on=step(.48,hash21(vec2(pane,floor(storey)+50.*q.z)))*smoothstep(.42,.3,abs(fract(storey)-.5));
      vec3 face=mix(vec3(1.,.62,.24),mix(cool,dye[0],.5),step(.8,fract(q.z*7.)));
      vec3 side=vec3(.008,.012,.024)+face*(.25+1.1*fract(q.z*31.))*(on*smoothstep(.5,.25,abs(fract(wall/.0021)-.5))*(.55+.5*trade.x)+.1)*mix(.55,1.,sat(1.4-400.*f));
      float top=smoothstep(.0022,.0012,q.w);
      land=mix(side,roof,top);
      land*=.45+.75*sat(.4+h/tall*2.)+.4*note.y;
    }else{
      // Little squares of trees where no house stands.
      float tree=smoothstep(.55,.75,noise(b.xy*230.+40.*b.w))*smoothstep(.009,.013,b.z);
      land+=vec3(.01,.035,.018)*tree;
    }
    c=mix(c,land,dry);
  }
  // Bridges carry some of the avenues over the water.
  float br=abs(fract(a*12.+.5)-.5)*tau*r/12.;
  float span=step(.5,hash21(vec2(mod(floor(a*12.+.5),12.),plan.y)))*step(r,1.15)*(1.-dry);
  c=mix(c,vec3(.02,.02,.03),span*inside(br-.006,f));
  c+=amber*span*bell((br-.005)/(.0016+f))*(.4+1.5*pow(.5+.5*cos(tau*r/.014),3.))*1.2;
  float haze=exp(-3.*length(g0));
  c+=amber*.03*haze*dry;
  c*=1.1+.4*lightLevel.x;
  float alpha=1.-smoothstep(.74,1.24,length(p));
  return vec4(c*alpha,alpha);
}
`.replace(
    'vec4 level',
    'float downtown_(vec2 p){vec2 e=turn(-bay.x)*p-vec2(.02,-.3);return exp(-7.*dot(e,e))+.35*exp(-9.*dot(p-child.xy,p-child.xy));}\nvec4 level',
  );

export const garden = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p),a=atan(p.y,p.x)/tau;
  // Morning comes while we fall.
  float dawn=smoothstep(.9,.16,s);
  vec3 key=mix(vec3(.1,.16,.34),vec3(1.05,.82,.6),dawn),amber=vec3(1.,.55,.18);
  vec4 grow=fieldAt(neuralA,field2,8,p*6.+salt);
  float n=fbm(p*9.),blade=.5*noise(turn(.7)*p*vec2(260.,120.))+.5*noise(turn(-.5)*p*vec2(410.,170.));
  float path=abs(fract(a*12.+.5)-.5)*tau*r/12.-.016;
  float ringPath=min(abs(r-.79)-.018,abs(r-.55)-.018);
  float way=min(max(path,.36-r),ringPath);
  vec3 lawn=mix(vec3(.012,.05,.018),vec3(.05,.13,.028),n)*(.7+.6*blade)*(1.+1.3*endless(v,s));
  vec3 c=lawn;
  // Beds: low hedges on both families of spirals, a flower in each field.
  float bed=step(.385,r)*step(r,.76);
  if(bed>.5){
    const float N=1150.;
    vec3 seed=seedAt(p,N);
    float gap=1.8/sqrt(N),l=length(seed.xy)/gap;
    float arm=mod(seed.z,21.),kind=mod(seed.z,plan.x);
    vec3 hue=mix(dye[int(mod(kind,3.))],vec3(1.,.93,.86),kind>2.5?.75:.06);
    float t=atan(seed.y,seed.x),sway=.05*sin(1.4*clock+seed.z);
    float size=(.4+.07*sin(5.*t+seed.z)+sway)*(1.+.25*note.y);
    vec3 dome=vec3(seed.xy/gap,.5);
    float lit=.5+.75*sat(dot(normalize(dome),normalize(sun)));
    float leaf=.5+.5*sin(11.*t+seed.z*3.);
    vec3 green=mix(vec3(.01,.06,.025),vec3(.05,.17,.045),leaf*sat(1.4-l))*(.5+.8*blade);
    c=green*(1.-.6*smoothstep(.45,.62,l));
    c=mix(c,vec3(.0,.012,.01),bell((l-size-.04)*9.)*.8);
    c=mix(c,hue*lit*(.55+.6*smoothstep(0.,size,l))+vec3(1.,.8,.2)*.7*inside(l-.09,f/gap),inside(l-size,f/gap));
    // A run of light goes out along the arms.
    c+=hue*.5*inside(l-size,f/gap)*pow(.5+.5*cos(tau*(arm/21.-.1*swift)),14.)*(.4+punch.y);
  }
  // The round water, with the sky in it.
  float pool=inside(abs(r-.31)-.052,f);
  float rip=noise(p*46.+.6*swift)+.5*sin(120.*r-3.*swift)*note.x;
  vec3 water=mix(vec3(.004,.022,.05),vec3(.2,.36,.5),dawn*(.35+.35*rip))+amber*.35*pow(noise(vec2(a*130.,r*24.-.2*swift)),4.)*(1.-.6*dawn);
  vec3 lily=seedAt(p*1.7+.37,240.);
  float pad=length(lily.xy)-.024-.013*hash21(lily.zz);
  float cut=smoothstep(.0,.2,abs(atan(lily.y,lily.x)+.4));
  float lie=inside(pad,f)*step(.5,hash21(lily.zz+4.))*cut;
  water=mix(water,vec3(.02,.1,.035)*(.75+.35*noise(lily.xy*300.)+.5*pow(abs(cos(4.5*atan(lily.y,lily.x))),12.)+18.*length(lily.xy)),lie);
  c=mix(c,water,pool);
  c+=vec3(.5,.5,.46)*(.05+.25*dawn)*(cover(r-.363,.004,f)+cover(r-.258,.004,f));
  // Gravel, and its edge of stone.
  float grit=.6+.5*noise(p*420.)+.3*noise(p*90.);
  float walk=inside(way,f)*(1.-pool);
  c=mix(c,mix(vec3(.12,.1,.09),vec3(.34,.27,.21),.4)*grit,walk);
  c+=vec3(.2,.18,.15)*cover(way,.0025,f)*(1.-pool);
  c*=key*2.1+.05;
  // Lamps along the paths.
  float sector=(floor(a*12.+.5))/12.*tau;
  for(int j=0;j<3;j++){
    float at_=j==0?.42:j==1?.67:.88;
    vec2 e=turn(-sector)*p-vec2(at_,0.);
    e.y=abs(e.y)-.027;
    float l=length(e);
    c+=amber*(1.1*exp(-l*34.)*(.5+c*3.)+2.6*exp(-l*l/(.00001+f*f)))*(1.-.8*dawn)*(1.+.7*beat(j*4)+note.x);
  }
  // Broad leaves under the flower, its own.
  float under=length(p-child.xy)/child.z;
  for(int j=0;j<2;j++){
    float k=j==0?7.:5.,o=float(j)*.45;
    vec2 e=p-child.xy;
    float u=atan(e.y,e.x)/tau*k+o,i=floor(u);
    float x=length(e)/(child.z*(j==0?2.15:1.75)),y=(u-i-.5)*2.+.12*sin(7.*x+i);
    float width=sqrt(sat(x*2.))*sqrt(sat(1.02-x))*.92*(1.+.05*sin(38.*x));
    float d=(abs(y)-width)*x*child.z*.9;
    float vein=cover(y,.02,f/child.z*2.)+.6*cover(fract(9.*x-2.2*abs(y))-.5,.05,f/child.z*9.);
    vec3 g=mix(vec3(.02,.1,.035),vec3(.09,.25,.05),sat(.5+y*.6+.3*grow.x))*(.75+.4*noise(e*300.));
    g=g*(1.-.45*x)+vec3(.09,.16,.05)*vein;
    float in_=inside(d,f)*step(x,1.02);
    c*=1.-.5*exp(-max(0.,d)*90.)*(1.-in_)*step(x,1.3);
    c=mix(c,g*key*2.3,in_);
  }
  // Crowns of the trees stand high and pass by the eye.
  for(int j=0;j<4;j++){
    float h=.05+.035*float(j);
    vec2 q=v*(1.-h/(2.1*s+h))+at.xy;
    float rr=length(q);
    vec4 tree=cells(q*11.5+plan.y);
    float width=.52-.115*float(j)+.13*(noise(q*85.+float(j)*7.)-.5);
    vec2 o=(tree.zw+.5)/11.5-plan.y/11.5;
    float where=smoothstep(.84,.87,length(o))*step(length(o),1.);
    if(where>.5){
      float in_=inside((tree.x-width)/11.5,f);
      vec3 g=mix(vec3(.012,.05,.028),mix(vec3(.05,.15,.035),dye[2]*.2,step(.8,hash21(tree.zw))),float(j)/3.)*(.45+1.1*noise(q*150.));
      c=mix(c,g*(key*(1.+.45*float(j))+amber*.25*(1.-dawn)),in_);
    }
  }
  // Fireflies until the sun is up.
  vec2 z=p*17.+vec2(sin(.3*clock+p.y*9.),cos(.23*clock+p.x*7.))*.5,i=floor(z);
  vec2 e=z-i-.5-.3*vec2(sin(clock*.7+hash21(i)*40.),cos(clock*.5+hash21(i+3.)*40.));
  c+=vec3(.75,1.,.3)*exp(-dot(e,e)*140.)*step(.6,hash21(i+8.))*(1.-dawn)*(.3+2.4*lightBand(int(hash21(i+5.)*12.)));
  c*=1.+.3*note.z;
  float edge_=inside(r-1.,f);
  c=mix(c,amber*(.5+.4*sin(300.*a)),cover(r-.985,.006,f)*.7);
  return vec4(c*edge_,edge_);
}
`;

export const flower = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p),a=atan(p.y,p.x)/tau;
  vec3 c=vec3(0.);
  float alpha=.62*exp(-6.*max(0.,length(p-vec2(.05,-.07))-.78))*smoothstep(1.24,1.,r);
  float swing=.012*sin(.8*clock)+.01*punch.x;
  vec4 skin=fieldAt(neuralA,field1,16,p*7.+salt);
  // Four whorls from the back to the front, two petals of each can meet here.
  for(int j=0;j<4;j++){
    float k=float(j),count=plan.x,len=(1.-.145*k)*(1.+.018*sin(clock*.7+k)+.03*note.y);
    float base=.2;
    for(int side=0;side<2;side++){
      float u=a*count+.5*k+.13*k*k,i=floor(u);
      // The even petals lie under the odd ones.
      i=mod(i,2.)==float(side)?i:(u-i<.5?i-1.:i+1.);
      float name=mod(i,count)+37.*k,w=hash21(vec2(name,plan.y));
      float mine=len*(.93+.09*w);
      float x=(r-base)/(mine-base);
      if(x<0.||x>1.03)continue;
      float y=(u-i-.5+.16*(w-.5)+.1*sin(2.6*x+6.*w+clock*.4)*x)*tau*r/count;
      float width=tau*mine/count*.62*pow(sat(x*1.15+.12),.6)*pow(sat(1.-pow(x,3.4)),.55);
      width*=1.+.03*sin(37.*x+9.*w);
      float d=abs(y)-width,t=y/max(width,.001);
      float in_=inside(d,f)*step(x,1.);
      // What lies below gets its shadow.
      c*=1.-.62*exp(-max(0.,d)*34.)*(1.-in_)*smoothstep(1.03,.9,x);
      if(in_<=0.)continue;
      float cup=t*t,ridge=pow(abs(cos(pi*t*3.5)),6.);
      float vein=cover(fract(t*5.5+.35*sin(5.*x))-.5,.045,f*5.5/max(width,.01))*(1.-.7*x);
      float twig=cover(fract(13.*x-1.7*abs(t))-.5,.03,f*15.)*(1.-.5*cup);
      float n=noise(vec2(t*13.,x*5.)+17.*w)+.5*noise(vec2(t*46.,x*9.)+5.*w);
      vec3 root=mix(dye[2],vec3(1.,.3,.02),.4),tip=mix(dye[(1+int(plan.w))%3],vec3(1.,.72,.5),.04+.09*k);
      vec3 col=mix(root,tip,smoothstep(.05,.7,x+.12*(n-.7)));
      col=mix(col,dye[0],.55*smoothstep(.72,1.05,x+.06*skin.x)*sat(plan.z));
      // Light from the upper left goes over the ridge and shines through the rim.
      float slope=.55*t+.3*(w-.5)+.2*sin(pi*3.5*t)*.4;
      vec2 across=vec2(-sin(a*tau),cos(a*tau));
      float lit=.62-.5*slope*dot(across,normalize(sun.xy))*1.5+.22*x+.12*dot(p/max(r,.01),normalize(sun.xy));
      lit*=.72+.32*n;
      vec3 q=col*(.12+.3*col+.85*sq(sat(lit)));
      q+=col*vec3(1.,.75,.5)*.35*smoothstep(.55,1.,abs(t))*(.4+.6*x);
      q=mix(q,q*q*.9,.55*vein+.28*twig);
      q+=vec3(1.,.9,.8)*.06*ridge*lit;
      q*=mix(.3,1.,smoothstep(0.,.42,x))*(.62+.14*k);
      q*=1.+.7*note.x*bell(3.*(x-.6))+.4*note.z;
      c=mix(c,q,in_);
      alpha=mix(alpha,1.,in_);
    }
  }
  // Dew, a lens with the light on the far side.
  vec4 drop=cells(p*9.+plan.y);
  float size=.09+.13*hash21(drop.zw),b=drop.x/size;
  if(b<1.&&hash21(drop.zw+7.)>.6&&alpha>.95){
    vec2 e=p*9.+plan.y-drop.zw-(hash22(drop.zw)*.8+.1);
    vec3 n=globe(e,size);
    float w=inside(drop.x/9.-size/9.,f);
    vec3 q=c*(.65+.9*sat(-dot(n.xy,sun.xy)*1.5+.2))+vec3(1.)*2.2*pow(sat(dot(n,normalize(sun+vec3(0.,0.,.5)))),90.);
    q*=1.-.35*pow(b,8.);
    c=mix(c,q,w);
  }
  c*=1.2;
  return vec4(c*alpha,alpha);
}
`;

export const seeds = /* glsl */ `
vec4 level(vec2 p,vec2 v,float f,float s){
  const float N=377.;
  float r=length(p),gap=1.77/sqrt(N);
  float high=sqrt(max(0.,1.-.8*r*r));
  vec3 e=seedAt(p,N);
  float l=length(e.xy)/gap,t=atan(e.y,e.x),name=hash21(vec2(e.z,3.));
  float young=1.-smoothstep(120.,250.,e.z+30.*name);
  vec4 pulp=fieldAt(neuralB,field3,8,vec2(e.z*.37,e.z*.11));
  vec3 gold=mix(vec3(1.,.55,.06),dye[2],.3),dark=mix(vec3(.09,.022,.012),dye[1]*.12,.4);
  // Light runs along the two families of spirals, 13 one way and 21 the other.
  float run=pow(.5+.5*cos(tau*(e.z/13.-.13*swift)),10.),back_=pow(.5+.5*cos(tau*(e.z/21.+.1*swift)),10.);
  vec3 c=dark*(.3+.7*noise(p*70.));
  c*=.25+.75*smoothstep(.62,.4,l);
  vec2 out_=p/max(r,.001);
  float in_;
  if(e.z<175.+40.*name){
    // Closed buds: domes with five folds.
    float R=.47;
    vec3 n=globe(e.xy/gap,R);
    float fold=pow(abs(sin(2.5*(t+e.z))),.5);
    float lit=.16+.95*sat(dot(normalize(n+vec3(out_*.5*r,0.)),normalize(sun)));
    vec3 col=mix(mix(vec3(.24,.42,.05),vec3(.6,.66,.12),name),gold,sat(1.-young+.35*r+.25*pulp.x));
    col*=lit*(.5+.5*fold*smoothstep(0.,.25,l)+.4*bell(l*8.));
    // Each bud is wound from the same spirals once more.
    if(f<.006){
      float fineSeed=length(seedAt(turn(e.z)*e.xy/(gap*R),89.).xy)*9.43;
      col*=mix(1.,.5+.75*smoothstep(1.05,.3,fineSeed)+.6*endless(v,s),sat(1.5-300.*f)*(1.-.6*l/R));
    }
    col+=vec3(1.,.95,.75)*.55*pow(sat(dot(n,normalize(sun+vec3(0.,0.,.8)))),34.);
    col*=.8+.35*noise(e.xy/gap*26.+e.z);
    in_=inside(l-R,f/gap);
    c=mix(c,col,in_);
  }else{
    // Open florets: a small star of five petals round a tube and its two horns.
    float a=5.*(t-e.z*2.4),star=.5+.5*cos(a);
    float R=.33+.24*star;
    float crease=pow(star,24.);
    float lit=.45+.6*sat(.5+.9*dot(e.xy/gap,sun.xy));
    vec3 col=mix(gold*.55,gold*1.15+.05,smoothstep(.1,.5,l))*lit;
    col*=1.-.45*crease*smoothstep(.5,.15,l);
    col*=.8+.4*noise(vec2(a*1.5,l*14.)+e.z);
    in_=inside(l-R,f/gap);
    c=mix(c,col,in_);
    float tube=l-.17;
    c=mix(c,dark*1.7+gold*.22*sat(.4+3.*dot(e.xy/gap,sun.xy)),inside(tube,f/gap));
    c+=gold*.8*cover(tube,.018,f/gap);
    vec2 q=turn(-e.z*2.4)*e.xy/gap;
    q.x=abs(q.x)-.1*sat(1.-9.*abs(q.y));
    float horn=length(vec2(q.x-.055,q.y))-.05;
    c=mix(c,mix(dye[1],vec3(1.,.75,.3),.5)*(.7+.5*sat(-8.*q.x)),inside(horn,f/gap));
  }
  c+=in_*gold*(run*(.35+1.1*punch.x)+back_*mix(dye[1],gold,.4)*(.25+1.1*punch.y))*.9;
  // Loose pollen, the same grains as the one we are falling to.
  vec4 g=cells(p*15.+3.);
  float far=length((g.zw+.5-3.)/15.-child.xy);
  if(hash21(g.zw)>.55&&far>.11){
    vec2 o=p*15.+3.-g.zw-(hash22(g.zw)*.8+.1);
    float R=.17+.09*hash21(g.zw+3.);
    c*=1.-.6*exp(-9.*max(0.,length(o+vec2(-.05,.07))-R));
    vec3 n=globe(o,R);
    float spike=R*(1.+.13*cos(15.*atan(o.y,o.x)));
    float w=inside((length(o)-spike)/15.,f);
    vec3 q=mix(vec3(1.,.5,.05),dye[2],.25)*(.13+1.1*sat(dot(n,normalize(sun))));
    q*=.7+.6*pow(.5+.5*cos(34.*n.x)*cos(34.*n.y),2.);
    c=mix(c,q+.3*pow(1.-n.z,3.)*gold,w);
  }
  // Fine hairs of light between them.
  c*=.8+.6*noise(p*330.)*sat(1.5-300.*f)+.2;
  c*=.5+.62*high+.5*dot(p,sun.xy)*.5;
  c*=.86+.6*note.x;
  float b=length(p-child.xy-vec2(.012,-.016))/child.z;
  c*=1.-.7*exp(-2.6*max(0.,b-.95));
  float rough=1.+.035*sin(55.*atan(p.y,p.x))+.02*sin(34.*atan(p.y,p.x)+2.);
  float a=inside(r-rough,f);
  return vec4(c*a,a);
}
`;
