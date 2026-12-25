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
  // The water, with every lamp of the shore drawn out in it. None of it shows on dry land.
  vec3 c=vec3(0.);
  if(dry<1.){
    float swell=noise(p*vec2(90.,34.)+.5*swift);
    c=vec3(.004,.015,.034)*(.8+.6*noise(p*6.));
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
  }
  if(dry>0.){
    float street=b.z;
    bool avenue=abs(fract(a*12.+.5)-.5)*tau*r/12.<.016;
    float road=1.-smoothstep(.0052,.0052+f+.0006,street);
    float core=downtown_(p);
    vec3 land=vec3(.006,.01,.018)+amber*.035*exp(-90.*max(0.,street-.004));
    vec3 lamp=mix(amber,mix(cool,dye[0],.4),smoothstep(.55,.75,noise(p*5.+plan.y)));
    float detail=eased(.0136,drag),lots=smoothstep(0.,1.,.55*log2(max(.0165/max(f,.95*sweep),1.)/2.4)),blocks=shown(.068,drag);
    road=mix(.17,road,blocks);
    // Lamps, lanes and cars belong either to the streets that run out from the
    // park or to the rings.
    vec2 gapTo=vec2(.5*tau*r/ways-abs(b.x),.034-abs(b.y)),posts=(fract(b.yx/.0136)-.5)*.0136;
    // They pass by as streaks, longer the faster we fall.
    float glow_=.0008+.4*f,long_=glow_+.7*sweep,dim_=min(1.,sq(.0017/glow_))*glow_/long_,wide_=1.+230.*sweep;
    vec2 one=vec2(gapTo.x-.0062,posts.x),two=vec2(posts.y,gapTo.y-.0062);
    float dots=3.*dim_*(exp(-sq(one.x/glow_)-sq(one.y/long_))+exp(-sq(two.x/glow_)-sq(two.y/long_)));
    dots+=.55/wide_*(exp(-330.*length(one/vec2(1.,wide_)))+exp(-330.*length(two/vec2(1.,wide_))));
    land=mix(land,vec3(.012,.014,.02)*(.8+.5*mix(.5,noise(p*900.),shown(.0011,drag))),road);
    land+=lamp*(mix(.3,mix(.12,0.,shown(.003,drag)),detail)*road+.12*mix(.2,exp(-120.*street),blocks)*(1.-detail)+.85*dots*detail)*(1.+.9*note.x)*(avenue?1.15:.4)*(.6+.9*core);
    float ringAt=(floor((r-child.z*1.12)/.068)+.5)*.068+child.z*1.12;
    vec2 along=vec2(r,a*tau*ringAt);
    for(int j=0;j<2;j++){
      float lane=gapTo[j],other=gapTo[1-j],way=b[j]<0.?1.:-1.;
      land+=vec3(.3,.3,.28)*sq(detail)*cover(lane,.0003,f)*mix(.5,smoothstep(-.08,.08,abs(fract(along[j]/.0045)-.5)-.25),eased(.0045,drag))*step(.006,other);
      float t=along[j]*26.+way*1.3*swift;
      float street_=j==0?floor(a*ways+.5):floor(ringAt*99.)+.5*way;
      // From high up the traffic is one dim stream.
      float car=mix(.09,smoothstep(.2,.04,abs(fract(t)-.5))*step(.4,hash21(vec2(floor(t),street_))),eased(.0135,drag));
      land+=(way>0.?vec3(1.,.9,.74):vec3(1.,.07,.03))*car*min(1.,.0019/(.0007+.4*f))*exp(-sq(lane-.0024)/sq(.0007+.4*f))*(j==0&&avenue?3.:.9)*step(.004,other);
    }
    // Down through the floors of the houses, each step one storey.
    float hit=0.,h=tall,over=tall;
    vec4 q=vec4(0.);
    float tower=0.;
    // No house near here is higher than this, so the steps can be finer.
    tall=.075*min(1.,.36+1.25*core);h=over=tall;
    if(lots>0.)for(int i=0;i<16;i++){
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
      high=min(high*.075/tall,tall*.999);
      vec2 rim_=abs(fract(e.xy/.0165)-.5);
      bool solid=at_<=high&&e.z>.0085&&max(rim_.x,rim_.y)<.45&&name>.1&&shore(w+mid)>.012;
      if(solid){hit=1.;h=at_;q=vec4(e.xy,name,high-at_);tower=high/.075;}
      else over=at_;
    }
    vec3 ground=land,face;
    if(hit>.5){
      vec2 lot=fract(q.xy/.0165)-.5;
      vec3 roof=vec3(.016,.024,.042)*(1.+.8*q.z)+amber*.018;
      roof+=vec3(.08,.12,.2)*cover(max(abs(lot.x),abs(lot.y))-.41,.02,f/.0165)/(1.+300.*sweep);
      // Tanks, ducts and grime.
      roof*=.5+mix(.5,noise(q.xy*1400.+31.*q.z),shown(.0009,drag));
      if(q.z>.86)roof+=mix(dye[1],dye[2],step(.93,q.z))*(.35+1.8*beat(int(q.z*300.)))*bell(4.6*length(lot))*eased(.0165,drag)/(1.+200.*sweep);
      if(tower>.62)roof+=vec3(1.,.06,.03)*bell(13.*length(lot))*(1.6+.9*sin(1.3*clock+40.*q.z))*eased(.0165,drag)/(1.+500.*sweep);
      // Lit windows on the walls. Where they are too small to tell apart, or too fast,
      // whole groups of them are drawn as one, each time a little nearer to the average.
      // A wall that the eye looks along is thin on the screen, and its storeys with it.
      float rr,ww,up_=h+.0015;
      // Just before the wall: past which edge was the eye, that of the lot or the street's?
      vec2 e=block(v*(1.-up_/(eye+up_))+at.xy-mid+warp,rr,ww).xy,way_=abs(e-q.xy)/.0015,edge_=.45-abs(fract(e/.0165)-.5);
      if(min(edge_.x,edge_.y)>0.)edge_=vec2(.5*tau*rr/ww-abs(e.x),.034-abs(e.y));
      float wall=q.x+q.y,lit_=0.,tall_=.0052*(edge_.x<edge_.y?way_.x:way_.y);
      vec2 octave=max(vec2(0.),log2(7.*drag/max(vec2(.0021,tall_),1e-6)));
      float k=max(octave.x,octave.y),n=floor(k);
      for(int j=0;j<2;j++){
        float group=exp2(n+float(j)),far_=pow(.64,n+float(j));
        vec2 w=vec2(wall/.0021,h/.0052)/group,i=floor(w);
        w=abs(w-i-.5);
        float on=step(.5,hash21(vec2(i.x+17.*group,i.y+50.*q.z)))*smoothstep(.45,.3,w.y)*smoothstep(.5,.3,w.x)*(.5+hash21(i+9.*q.z));
        lit_+=mix(.2,on,far_)*(j==0?1.-(k-n):k-n);
      }
      face=mix(vec3(1.,.55,.18),mix(cool,dye[0],.5)*.7,step(.8,fract(q.z*7.)));
      vec3 side=vec3(.006,.009,.018)+face*(.2+1.1*fract(q.z*31.))*lit_*(.55+.5*trade.x);
      float top=smoothstep(.0022,.0012,q.w);
      land=mix(side,roof,top);
      land*=.45+.75*sat(.4+h/.075*2.)+.4*note.y;
    }
    // Houses too small to draw are the light of their block.
    if(lots<1.){
      face=mix(vec3(1.,.55,.18),mix(cool,dye[0],.5)*.7,.2+.5*step(.75,b.w));
      vec3 roofs=vec3(.018,.026,.046)+face*(.035+.15*core)*(.35+1.3*mix(.5,b.w,blocks));
      roofs=mix(ground,roofs,.62*mix(.8,smoothstep(.006,.012,b.z),blocks));
      land=hit>.5?mix(roofs,land,lots):roofs;
    }
    if(hit<.5){
      // Little squares of trees where no house stands.
      float tree=mix(.3,smoothstep(.55,.75,noise(b.xy*230.+40.*b.w)),shown(.0045,drag))*smoothstep(.009,.013,b.z);
      land+=vec3(.01,.035,.018)*tree;
    }
    c=mix(c,land,dry);
  }
  // Bridges carry some of the avenues over the water.
  float br=abs(fract(a*12.+.5)-.5)*tau*r/12.;
  float span=step(.5,hash21(vec2(mod(floor(a*12.+.5),12.),plan.y)))*step(r,1.15)*(1.-dry);
  c=mix(c,vec3(.02,.02,.03),span*inside(br-.006,f));
  c+=amber*span*bell((br-.005)/(.0016+f))*(.4+1.5*mix(.31,pow(.5+.5*cos(tau*r/.014),3.),shown(.014,drag)))*1.2;
  float haze=exp(-3.*length(g0));
  c+=amber*.03*haze*dry;
  c*=1.1+.25*lightLevel.x;
  float alpha=1.-smoothstep(.74,1.24,length(p));
  return vec4(c*alpha,alpha);
}
`.replace(
    'vec4 level',
    'float downtown_(vec2 p){vec2 e=turn(-bay.x)*p-vec2(.02,-.3);return exp(-7.*dot(e,e))+.35*exp(-9.*dot(p-child.xy,p-child.xy));}\nvec4 level',
  );

export const garden = /* glsl */ `
// Canes that climb over each other, hooked with thorns, over wet black earth.
vec3 thicket(vec2 p,float f,float warm){
  float fine_=shown(.011,f),patch_=noise(p*8.+plan.y);
  vec3 c=vec3(.006,.008,.007)*(.5+mix(.5,noise(p*300.),shown(.0033,f)));
  // Leaves in the depth, each with its rib.
  vec4 leaf=cells(p*52.);
  float side=hash21(leaf.zw)*tau,part=dot(p*52.-leaf.zw-.5,vec2(cos(side),sin(side)));
  vec3 green=mix(vec3(.012,.05,.022),mix(vec3(.09,.012,.03),dye[2]*.09,.3),smoothstep(.35,.7,patch_));
  c+=green*mix(.55,smoothstep(.62,.2,leaf.x)*(.45+.9*step(0.,part))*(.5+hash21(leaf.zw+3.)),fine_);
  for(int j=0;j<3;j++){
    float k=float(j),scale=19.+5.*k;
    vec2 q=turn(1.15*k+.4+plan.y)*p*scale;
    q.y+=1.5*(noise(q*.33+7.*k)-.5)+.5*(noise(q*1.1+3.*k)-.5);
    float lane=floor(q.y),y=q.y-lane-.5,name=hash21(vec2(lane,k+plan.y));
    y+=.5*(name-.5);
    // A thorn every so often, on one side or the other, bent the way the cane grows.
    float at_=q.x*1.7+9.*name,hook=fract(at_),up=step(.5,hash21(vec2(floor(at_),lane)))*2.-1.;
    float thick=.085+.05*name,tooth=.26*pow(1.-hook,3.)*step(0.,y*up);
    float d=abs(y)-thick-tooth*fine_,on=inside(d,f*scale)*step(.25,name);
    c*=1.-.65*(1.-on)*exp(-6.*max(0.,d))*fine_*step(.25,name);
    if(on<=0.)continue;
    float round_=sat(1.-sq(y/max(thick,.01))),lit=.25+.75*sat(.5-.5*y/thick);
    vec3 bark=mix(vec3(.05,.035,.022),vec3(.16,.035,.03),name)*(.35+1.1*lit*sqrt(round_)+.8*step(thick,abs(y)))*(.6+.8*noise(q*vec2(3.,14.)));
    c=mix(c,bark*(.45+.35*k),on*mix(.45,1.,fine_));
  }
  return c;
}
// Seen from straight above. o: from the middle, in its own size. e: width of a pixel there.
// A trap of two fleshy lobes: it gapes, breathes, and something glows in its throat.
vec4 trap(vec2 o,float name,float e,vec3 ink,float hot){
  float near=shown(.09,e);
  o.y+=.3*(name-.5)*(o.x*o.x-.3);
  float x=o.x/.96,span=sqrt(sat(1.-x*x)),up=o.y>0.?1.:-1.;
  float half_=.66*pow(span,.8)*(1.+.07*sin(11.*o.x+up*2.+9.*name)+.1*(noise(vec2(o.x*5.,up+9.*name))-.5));
  float slit=(.13+.05*sin(clock*(.5+.4*name)+40.*name)+.14*hot)*pow(span,1.4);
  float d=abs(o.y)-half_,in_=inside(d,e);
  if(in_<=0.)return vec4(0.);
  float u=sat((abs(o.y)-slit)/max(half_-slit,.02));
  // The lobes swell towards the lips. Veins run out from the hinge.
  float vein=.5+.5*cos(o.x*34.+3.*u*o.x+5.*noise(o*4.+9.*name)),skin_=noise(o*23.+30.*name),pore=noise(o*60.+7.*name);
  vec3 n=normalize(vec3(o.x*.8+.35*near*(skin_-.5),up*(1.9*u-.75)+.35*near*(pore-.5),.75));
  vec3 lamp=normalize(sun);
  float lit=sat(dot(n,lamp)),wet=pow(sat(dot(n,normalize(lamp+vec3(0.,0.,1.)))),36.);
  vec3 col=mix(ink*1.15,mix(vec3(.02,.05,.022),ink*.14,.35),smoothstep(.12,.8,u+.35*(skin_-.5)));
  col*=(.12+1.25*lit*lit)*(.55+.9*mix(.5,skin_*.6+pore*.4,near))*(1.-.45*near*sq(vein)*smoothstep(1.,.3,u));
  col+=vec3(1.,.86,.8)*wet*.3*(.4+pore)+ink*.6*hot*smoothstep(.5,0.,u);
  col+=mix(ink,vec3(.9,.7,.55),.4)*.3*smoothstep(.09,.0,u)*(.4+lit);
  // The throat, and teeth that close over it from both sides.
  float deep=sat(1.-abs(o.y)/max(slit,.004));
  vec3 maw=mix(vec3(.05,.002,.006),ink*ink*.6+vec3(.5,.09,.01),deep*deep*(.18+.9*hot)*span);
  float open=inside(abs(o.y)-slit,e);
  col=mix(col,maw,open);
  float teeth=0.;
  for(int j=0;j<2;j++){
    float way=j==0?1.:-1.,k=abs(fract(o.x*8.5+.5*float(j)+.12*sin(o.x*19.))-.5)*2.;
    float from_=slit+.07-way*o.y,long_=(slit*1.5+.1)*(1.-k*1.25);
    teeth=max(teeth,inside(from_-long_,e*2.)*step(0.,from_)*step(k,.8));
  }
  col=mix(col,vec3(.62,.5,.36)*(.25+.9*lit+.3*deep),teeth*near*smoothstep(.25,.5,span));
  col*=.35+.65*smoothstep(0.,.12,-d);
  return vec4(col,in_);
}
// A crown of bent hairs, each with a bead of glue at its end, about a wet black mouth.
vec4 snare(vec2 o,float name,float e,vec3 ink,float hot){
  float l=length(o),near=shown(.16,e);
  if(l>1.12)return vec4(0.);
  float n=13.+floor(9.*name),curl=(name-.5)*2.6+.16*sin(.6*clock+20.*name);
  float u=atan(o.y,o.x)/tau*n+curl*l*l*n/tau+9.*name,i=mod(floor(u),n),w=(fract(u)-.5)*tau*l/n;
  float mine=hash21(vec2(i,90.*name)),reach=.58+.4*mine+.05*hot,lit=.55+.45*dot(o/max(l,.01),normalize(sun.xy));
  float hair=inside(abs(w)-.05*(1.25-l),e)*step(l,reach);
  vec3 stalk=mix(vec3(.05,.07,.02),ink*.75,smoothstep(.25,.8,l))*(.3+.9*lit)*(.5+.5*sat(1.-abs(w)*16.));
  // The heart: a dished cushion of short glands.
  float disc=inside(l-.34-.04*noise(o*9.+name),e),gland=mix(.5,noise(o*34.+40.*name),near);
  vec3 heart=mix(ink*.12,ink*.7+vec3(.1,.03,0.),smoothstep(.06,.34,l))*(.25+1.3*gland*gland)*(.35+.8*lit);
  heart=mix(heart,vec3(1.,.4,.08)*(.12+1.1*hot),.7*bell(l*11.));
  vec4 c=vec4(mix(stalk*hair,heart,disc),max(hair,disc));
  // The bead, clear, with the lamp on one side of it.
  vec2 b=vec2(w,l-reach)/.085;
  float q=length(b),bead=inside(q-1.,e/.085);
  vec3 glue=mix(ink,vec3(1.,.3,.12),.3)*(.18+.75*sq(q)+.9*hot)+vec3(1.,.9,.8)*.9*exp(-9.*dot(b-vec2(-.3,.35),b-vec2(-.3,.35)));
  c=mix(c,vec4(glue,1.),bead*mix(.7,1.,near));
  return c;
}
// One storey of them, h above the ground: they pass the eye a little sooner than the earth.
vec3 feeders(vec2 p,vec2 v,float f,float s,float h,float many,vec3 c){
  vec2 q=v*(1.-h/(2.1*s+h))+at.xy;
  float far=length(q);
  if(far<.375||far>.775)return c;
  vec3 seed=seedAt(q,many);
  float gap=1.8/sqrt(many),name=hash21(vec2(seed.z,many)),other=hash21(vec2(seed.z,many+5.));
  float where=sqrt((seed.z+.5)/many),here=noise((q-seed.xy)*5.+many);
  // They keep to themselves: crowded in some places, none in others.
  vec2 root=q-seed.xy;
  if(abs(fract(atan(root.y,root.x)/tau*12.+.5)-.5)*tau*where/12.<.024||abs(where-.55)<.026)return c;
  if(where<.42||where>.735||other>(many<400.?.72:.25+.75*here))return c;
  float size=gap*(.33+.24*name),e=f/size;
  vec2 o=turn(tau*other*7.)*(seed.xy-(vec2(name,fract(name*13.))-.5)*gap*.22)/size;
  float arm=mod(seed.z,13.),hot=.12+.75*pow(.5+.5*cos(tau*(arm/13.-.1*swift)),8.)+.9*punch.y*fract(name*5.);
  float kind=noise((q-seed.xy)*3.1+plan.y+20.);
  vec3 ink=mix(dye[int(mod(floor(kind*9.)+plan.x,3.))],vec3(.7,.015,.05),.42);
  ink=mix(ink,vec3(dot(ink,vec3(.3,.5,.2))),.12)*(.6+.5*fract(name*9.));
  vec4 one=fract(name*31.)<(many<400.?.68:.3)?trap(o,name,e,ink,hot):snare(o,name,e,ink,hot);
  // The shadow on what grows below.
  c*=1.-.7*exp(-5.*max(0.,length(o)-.8))*(1.-one.a);
  return mix(c,one.rgb*1.5,one.a);
}
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p),a=atan(p.y,p.x)/tau;
  // Morning comes while we fall.
  float dawn=smoothstep(.9,.16,s);
  vec3 key=mix(vec3(.1,.16,.34),vec3(.6,.44,.36),dawn),amber=vec3(1.,.55,.18);
  vec4 grow=fieldAt(neuralA,field2,8,p*6.+salt);
  float path=abs(fract(a*12.+.5)-.5)*tau*r/12.-.016;
  float ringPath=min(abs(r-.79)-.018,abs(r-.55)-.018);
  float way=min(max(path,.36-r),ringPath);
  vec3 c;
  // Beds: a thicket of thorn, and in it what feeds on whoever comes near.
  float bed=step(.385,r)*step(r,.76);
  if(bed>.5){
    c=thicket(p,f,grow.x)*(.5+.5*smoothstep(0.,.02,min(r-.385,.76-r)));
  }else{
    float n=fbm(p*9.),blade=.5*noise(turn(.7)*p*vec2(260.,120.))+.5*noise(turn(-.5)*p*vec2(410.,170.));
    c=mix(vec3(.006,.026,.014),vec3(.028,.07,.02),n)*(.7+.6*blade)*(1.+1.3*endless(v,s));
  }
  // The round water, with the sky in it.
  float pool=inside(abs(r-.31)-.052,f);
  if(pool>0.){
    float rip=noise(p*46.+.6*swift)+.5*sin(120.*r-3.*swift)*note.x;
    vec3 water=mix(vec3(.004,.022,.05),vec3(.2,.36,.5),dawn*(.35+.35*rip))+amber*.35*pow(noise(vec2(a*130.,r*24.-.2*swift)),4.)*(1.-.6*dawn);
    vec3 lily=seedAt(p*1.7+.37,240.);
    float pad=length(lily.xy)-.024-.013*hash21(lily.zz);
    float cut=smoothstep(.0,.2,abs(atan(lily.y,lily.x)+.4));
    float lie=inside(pad,f)*step(.5,hash21(lily.zz+4.))*cut;
    water=mix(water,vec3(.02,.1,.035)*(.75+.35*noise(lily.xy*300.)+.5*pow(abs(cos(4.5*atan(lily.y,lily.x))),12.)+18.*length(lily.xy)),lie);
    c=mix(c,water,pool);
  }
  c+=vec3(.5,.5,.46)*(.05+.25*dawn)*(cover(r-.363,.004,f)+cover(r-.258,.004,f));
  // Gravel, and its edge of stone.
  float walk=inside(way,f)*(1.-pool);
  if(walk>0.){
    float grit=.6+.5*noise(p*420.)+.3*noise(p*90.);
    vec4 slab_=cells(p*64.);
    float joint=mix(.75,smoothstep(.02,.16,slab_.y-slab_.x),shown(.0156,f));
    c=mix(c,mix(vec3(.055,.05,.055),vec3(.13,.1,.085),hash21(slab_.zw))*grit*joint*1.3,walk);
  }
  c+=vec3(.2,.18,.15)*cover(way,.0025,f)*(1.-pool);
  // They hang out over the walks.
  c=feeders(p,v,f,s,.022,620.,c);
  c=feeders(p,v,f,s,.05,215.,c);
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
    float x=length(e)/(child.z*(j==0?2.15:1.75));
    if(x>1.3)continue;
    float y=(u-i-.5)*2.+.12*sin(7.*x+i);
    float width=sqrt(sat(x*2.))*sqrt(sat(1.02-x))*.92*(1.+.05*sin(38.*x));
    float d=(abs(y)-width)*x*child.z*.9;
    // Ribs that thin out and curl to the rim, and a cracked net of fine veins.
    float wander=.35*(noise(e/child.z*7.+i)-.5),ribs=8.*x-1.5*abs(y)+.55*y*y+wander;
    float vein=cover(y,.028*(1.1-x),f/child.z*2.)+.7*cover(fract(ribs)-.5,.05*(1.05-abs(y)),f/child.z*9.);
    vec4 net=cells(e/child.z*15.+3.*float(j)+1.4*wander);
    float mesh=smoothstep(.13,.0,net.y-net.x)*shown(child.z*.06,f);
    float plump=mix(.6,smoothstep(.0,.5,net.y-net.x),shown(child.z*.06,f))+.5*abs(fract(ribs)-.5);
    vec3 g=mix(vec3(.008,.045,.026),vec3(.035,.115,.032),sat(.5+y*.6+.3*grow.x))*(.35+.85*plump)*(.75+.4*noise(e*300.));
    g=mix(g,vec3(.1,.012,.03)*(.6+.6*plump),smoothstep(.72,1.02,x+.22*abs(y)+wander*.4)*.75);
    g=g*(1.-.35*x)+vec3(.03,.052,.022)*vein+vec3(.012,.03,.012)*mesh;
    g+=vec3(.16,.2,.22)*.35*pow(sat(1.-abs(y+.38+.5*wander)*3.),3.)*plump*(1.-x);
    float in_=inside(d,f)*step(x,1.02);
    c*=1.-.5*exp(-max(0.,d)*90.)*(1.-in_)*step(x,1.3);
    c=mix(c,g*key*2.3,in_);
  }
  // Crowns of the trees stand high and pass by the eye.
  for(int j=0;j<4;j++){
    float h=.05+.035*float(j);
    vec2 q=v*(1.-h/(2.1*s+h))+at.xy;
    float rr=length(q);
    // No crown of the ring reaches further than this.
    if(rr<.65||rr>1.2)continue;
    vec4 tree=cells(q*11.5+plan.y);
    vec2 o=(tree.zw+.5)/11.5-plan.y/11.5;
    float where=smoothstep(.84,.87,length(o))*step(length(o),1.);
    if(where>.5){
      float width=.45-.095*float(j)+.2*(noise(q*60.+float(j)*7.)-.5)+.12*(noise(q*170.)-.5);
      float in_=inside(max(tree.x-width,.02+tree.x-tree.y+.1*(noise(q*90.)-.5))/11.5,f);
      vec3 g=mix(vec3(.012,.05,.028),mix(vec3(.05,.15,.035),dye[2]*.2,step(.8,hash21(tree.zw))),float(j)/3.)*(.3+1.3*sq(noise(q*120.))+.5*noise(q*310.));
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
// The outline of one petal: x along it, t across it, its half width, how much of it is here.
// w is its own chance number. Nothing is here when the last is below zero.
vec4 petal(float k,float side,float r,float a,float f,out float w,out float d){
  float count=plan.x,len=(1.-.145*k)*(1.+.018*sin(clock*.7+k)+.03*note.y),base=.2;
  float u=a*count+.5*k+.13*k*k,i=floor(u);
  // The even petals lie under the odd ones.
  i=mod(i,2.)==side?i:(u-i<.5?i-1.:i+1.);
  float name=mod(i,count)+37.*k;
  w=hash21(vec2(name,plan.y));d=1.;
  float mine=len*(.93+.09*w),x=(r-base)/(mine-base);
  if(x<0.||x>1.03)return vec4(-1.);
  float y=(u-i-.5+.16*(w-.5)+.1*sin(2.6*x+6.*w+clock*.4)*x)*tau*r/count;
  float width=tau*mine/count*.62*pow(sat(x*1.15+.12),.6)*pow(sat(1.-pow(x,3.4)),.55);
  // A torn, uneven rim.
  width*=1.+.035*sin(23.*x+9.*w)+.07*(noise(vec2(x*17.,sign(y)*3.+name))-.5);
  d=abs(y)-width;
  return vec4(x,y/max(width,.001),width,inside(d,f)*step(x,1.));
}
vec4 level(vec2 p,vec2 v,float f,float s){
  float r=length(p),a=atan(p.y,p.x)/tau;
  vec3 c=vec3(0.);
  float alpha=.62*exp(-6.*max(0.,length(p-vec2(.05,-.07))-.78))*smoothstep(1.24,1.,r);
  float swing=.012*sin(.8*clock)+.01*punch.x;
  vec4 skin=fieldAt(neuralA,field1,16,p*7.+salt);
  // Four whorls from the back to the front, two petals of each can meet here.
  // Whatever lies under a whole petal is never seen: start at the last that covers all.
  int top=0;
  for(int j=7;j>0;j--){
    float w,d;
    if(petal(float(j/2),float(j%2),r,a,f,w,d).w>=1.){top=j;break;}
  }
  for(int j=0;j<4;j++){
    float k=float(j);
    for(int side=0;side<2;side++){
      if(2*j+side<top)continue;
      float w,d;
      vec4 it=petal(k,float(side),r,a,f,w,d);
      if(it.w<0.)continue;
      float x=it.x,t=it.y,width=it.z,in_=it.w;
      // What lies below gets its shadow.
      c*=1.-.7*exp(-max(0.,d)*30.)*(1.-in_)*smoothstep(1.03,.9,x);
      if(in_<=0.)continue;
      float cup=t*t,ridge=pow(abs(cos(pi*t*3.5)),6.);
      // Veins fork on their way out: each set starts between the lines of the one before.
      float vein=0.,wander=.55*(noise(vec2(t*2.5,x*4.5)+31.*w)-.5)+.16*(noise(vec2(t*9.,x*15.)+7.*w)-.5);
      for(int m=0;m<3;m++){
        float ways=3.*exp2(float(m)),u_=t*ways+wander*ways*.45+.5*float(min(m,1));
        vein+=cover(fract(u_)-.5,.036*(1.25-x)*(1.-.15*float(m)),f*ways/max(width,.01))*smoothstep(.22*float(m),.22*float(m)+.16,x)*(1.-.22*float(m));
      }
      vein*=1.-.6*smoothstep(.75,1.,x);
      float n=noise(vec2(t*13.,x*5.)+17.*w)+.5*noise(vec2(t*46.,x*9.)+5.*w);
      vec3 root=mix(dye[2],vec3(1.,.3,.02),.4),tip=mix(dye[(1+int(plan.w))%3],vec3(1.,.72,.5),.02+.04*k);
      vec3 col=mix(root,tip,smoothstep(.05,.7,x+.12*(n-.7)));
      col=mix(col,dye[0],.55*smoothstep(.72,1.05,x+.06*skin.x)*sat(plan.z));
      // Light from the upper left goes over the ridge and shines through the rim.
      float slope=.55*t+.3*(w-.5)+.2*sin(pi*3.5*t)*.4;
      vec2 across=vec2(-sin(a*tau),cos(a*tau));
      float lit=.62-.5*slope*dot(across,normalize(sun.xy))*1.5+.22*x+.12*dot(p/max(r,.01),normalize(sun.xy));
      lit*=.72+.32*n;
      col=mix(col*col,col,.2);
      // Velvet: the cells of the skin stand up and catch the light sideways.
      float fine_=shown(width/48.,f),skin_=fine_>0.?mix(.5,noise(vec2(t*95.,x*70.)+9.*w),fine_):.5;
      vec3 q=col*(.07+.3*col+.95*sq(sat(lit)))*(.6+.8*skin_)*(.7+.6*mix(.5,noise(vec2(t*31.,x*15.)+3.*w),shown(width/16.,f)));
      // The rim rolls over: a thin lit edge with its own shadow inside it.
      float lip=max(abs(t),smoothstep(.55,1.,x)*x);
      q*=1.-.3*bell((lip-.88)*15.);
      q+=(col*.5+.06)*vec3(1.,.78,.6)*smoothstep(.9,1.,lip)*(.35+.65*lit);
      q=mix(q,q*col*.7,sat(.62*vein));
      q+=col*.1*exp(-3.*abs(t))*x;
      q+=vec3(1.,.9,.8)*.035*ridge*lit;
      q*=mix(.12,1.,smoothstep(0.,.5,x))*(.33+.16*k);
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
// The heart of the flower is a cone of stiff spines on the sunflower lattice, seen
// from the point: upright in the middle, and further out each leans over the next.
// off: from the axis of a spine across it, 1 at its skin. h: how far up it.
vec3 spine(vec2 off,vec2 lean_,float broad,float h,float i,float f,float s,vec2 v,vec4 light){
  float name=hash21(vec2(i,3.)),old=smoothstep(60.,330.,i+70.*(name-.5)),l=length(off);
  vec3 lamp=normalize(sun),gold=mix(vec3(1.,.42,.04),dye[2],.3),ember=mix(vec3(1.,.12,.03),dye[1],.4);
  // Ribs run from the foot to the point. Between them the skin is granular and wet.
  float about=atan(off.y,off.x)+tau*name,wide_=broad*(1.-h);
  float ribs=shown(wide_*.75,f),fine_=shown(wide_*.17,f),dust=shown(wide_*.045,f);
  float rib=cos(7.*about),g=noise(vec2(about*5.,h*17.)+9.*name),k=fine_>0.?noise(vec2(about*17.,h*70.)+5.*name):.5;
  float pearl=dust>0.?noise(vec2(about*61.,h*260.)+3.*name):.5;
  vec2 side=vec2(-off.y,off.x)/max(l,1e-4);
  vec3 n=vec3(off,broad*18.-dot(lean_,off));
  n.xy+=side*(.4*ribs*sin(7.*about)*(1.-.5*h)+.55*(g-.5)*fine_)+off*(k-.5)*.45*fine_;
  n=normalize(n);
  float lit=sat(.08+.94*dot(n,lamp)),edge_=pow(1.-sat(n.z),2.);
  vec3 foot=mix(vec3(.022,.034,.014),vec3(.05,.008,.014),old),mid=mix(vec3(.13,.15,.03),mix(vec3(.3,.035,.03),dye[1]*.22,.35),old);
  vec3 col=mix(foot,mid,smoothstep(.02,.5,h));
  col=mix(col,mix(gold*.5,ember*.55,.25+.4*name),smoothstep(.42,.86,h+.12*(g-.5))*mix(.45,1.,old));
  col*=(.55+.9*mix(.5,k,fine_))*(.6+.8*mix(.5,pearl,dust))*(1.-.3*ribs*(.5+.5*rib))*(1.+.9*endless(v,s));
  vec3 q=col*(.08+1.85*lit*lit)*mix(.16,1.,smoothstep(0.,.45,h));
  // Pale at the edges, as under electrons, and clear like resin at the point.
  q+=mix(gold,vec3(.92,.84,.74),.5)*edge_*(.03+.3*lit)*smoothstep(.05,.5,h);
  q+=mix(gold,vec3(1.,.8,.5),.5)*smoothstep(.72,1.,h)*mix(.2,.55,old)*(.35+.65*sat(1.2-lit));
  q+=vec3(1.,.94,.84)*(.17*pow(sat(dot(n,normalize(lamp+vec3(0.,0.,1.)))),44.)*mix(1.,.3+1.1*k,fine_));
  // The light that goes round climbs the spines from the pit to the point.
  q+=ember*(light.x*bell((h-.3-.5*light.z)*3.)*.34*(.3+edge_+.6*mix(.5,k,fine_))+light.y*smoothstep(.6,1.,h)*.4);
  return q*1.45;
}
vec4 level(vec2 p,vec2 v,float f,float s){
  const float N=377.;
  float r=length(p),gap=1.77/sqrt(N),e_=f/gap;
  float high=sqrt(max(0.,1.-.8*r*r));
  vec3 gold=mix(vec3(1.,.46,.05),dye[2],.3),ember=mix(vec3(1.,.12,.03),dye[1],.4);
  // The spines whose foot or point may reach this pixel.
  vec2 way=p/max(r,1e-3),at_=p-way*min(r,gap*(.12+.62*r));
  float u=max(dot(at_,at_),1e-6)*N,fk=pow(PHI,max(1.,floor(log(28.1*max(u,.3))/(2.*log(PHI)))))/sqrt(5.);
  vec2 F=vec2(floor(fk+.5),floor(fk*PHI+.5)),D=F*PHI-floor(F*PHI+.5),g=vec2(u-.5,atan(at_.y,at_.x)/tau);
  float det=F.x*D.y-F.y*D.x;
  vec2 q0=floor(vec2(g.x*D.y-F.y*g.y,F.x*g.y-D.x*g.x)/det);
  vec4 one=vec4(0.),two=vec4(0.);
  vec3 oneIs=vec3(-9.,0.,-1.),twoIs=vec3(-9.,0.,-1.);
  vec2 clean=vec2(0.);
  for(int j=0;j<20;j++){
    float i=dot(F,q0+vec2(j%5,j/5)-vec2(2.,1.));
    if(i<0.||i>N)continue;
    float a=tau*fract(i*PHI),far=sqrt((i+.5)/N),name=hash21(vec2(i,3.)),turn_=.5*(fract(name*7.)-.5);
    vec2 foot=vec2(cos(a),sin(a)),w=(p-far*foot)/gap;
    vec2 L=vec2(foot.x-foot.y*turn_,foot.y+foot.x*turn_)*(.18+1.2*far+.3*(name-.5));
    const float B=.5;
    // Circles that shrink to the point: the last of them that holds this pixel.
    float A=dot(L,L)-B*B,b=B*B-dot(w,L),C=dot(w,w)-B*B,D2=b*b-A*C;
    if(D2<=0.)continue;
    float root=b+sqrt(D2);
    if(abs(root)<1e-6)continue;
    float h=-C/root;
    if(h<0.||h>=1.)continue;
    float z=h*(.75+.5*name)+.12*far;
    // Pixels to the outline and to the foot. The point is finer than a pixel before it ends.
    float cov=sat(D2/max(2.*length(b*L+A*w)*e_,1e-9))*sat(h*B/e_)*sat((1.-h)*B*2.5/e_);
    vec4 here=vec4((w-h*L)/((1.-h)*B),L);
    if(z>oneIs.x){two=one;twoIs=oneIs;clean=vec2(cov,clean.x);one=here;oneIs=vec3(z,h,i);}
    else if(z>twoIs.x){two=here;clean.y=cov;twoIs=vec3(z,h,i);}
  }
  // The pit between them: dark, torn, and lit from far below.
  vec3 c=vec3(0.);
  if(max(clean.x,clean.y)<1.){
    vec4 rag=cells(p*58.);
    c=mix(vec3(.012,.004,.006),dye[1]*.02,.4)*(.3+1.4*mix(.4,rag.x,shown(.017,f)));
    c+=ember*.035*smoothstep(.12,.0,rag.y-rag.x)*shown(.017,f)*(.6+punch.x);
  }
  float in_=0.;
  for(int j=0;j<2;j++){
    vec4 it=j==0?two:one;
    vec3 is=j==0?twoIs:oneIs;
    if(is.z<0.)continue;
    float cov=j==0?clean.y:clean.x;
    if(j==0&&clean.x>=1.)continue;
    float run=pow(.5+.5*cos(tau*(is.z/13.-.13*swift)),10.)*(.35+1.3*punch.x),back_=pow(.5+.5*cos(tau*(is.z/21.+.1*swift)),10.)*(.25+1.3*punch.y);
    // Each stands in the shadow of the ones that lean over it.
    vec3 q=spine(it.xy,it.zw,.055,is.y,is.z,f,s,v,vec4(run,back_,fract(is.z/13.),0.));
    if(j==0&&oneIs.z>=0.)q*=.55;
    c=mix(c,q,cov);
    in_=max(in_,cov);
  }
  // Loose pollen, the same grains as the one we are falling to.
  vec4 z=cells(p*15.+3.);
  float far=length((z.zw+.5-3.)/15.-child.xy);
  if(hash21(z.zw)>.72&&far>.11){
    vec2 o=p*15.+3.-z.zw-(hash22(z.zw)*.8+.1);
    float R=.12+.07*hash21(z.zw+3.),l_=length(o),t=atan(o.y,o.x)+9.*hash21(z.zw+5.);
    c*=1.-.75*exp(-9.*max(0.,length(o+vec2(-.05,.07))-R));
    float thorn=abs(fract(t*13./tau)-.5)*2.;
    float w=inside((l_-R*(1.+.42*sq(thorn)*mix(.5,1.,shown(.02,f))))/15.,f);
    vec3 n=globe(o*min(1.,R*.98/max(l_,.001)),R);
    // Thorns on the near side: bright points, each with a dark foot.
    vec4 foot=cells(n.xy*3.6/(.6+.4*n.z)+z.zw);
    float sharp=shown(.012,f),lit=sat(dot(n,normalize(sun)));
    vec3 q=mix(vec3(.3,.05,.05),gold*.4,.3)*(.06+1.2*sq(lit));
    q*=mix(1.,.3+1.9*smoothstep(.42,.05,foot.x),sharp);
    q+=mix(gold,vec3(1.,.85,.7),.4)*.5*smoothstep(.16,.02,foot.x)*sharp*(lit+.2);
    c=mix(c,q+.3*pow(1.-n.z,2.)*mix(gold,vec3(1.,.8,.7),.6)*smoothstep(1.4,1.,l_/R),w);
  }
  c*=.55+.6*high+.3*dot(p,sun.xy);
  c*=.86+.6*note.x;
  float b=length(p-child.xy-vec2(.012,-.016))/child.z;
  c*=1.-.7*exp(-2.6*max(0.,b-.95));
  // The outermost points hang over the petals.
  float a=max(inside(r-.965,f),in_);
  return vec4(c*a,a);
}
`;
