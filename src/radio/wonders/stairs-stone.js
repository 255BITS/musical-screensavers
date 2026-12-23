import { paints, realms, stuff } from './stairs-mason.js';

// Light and surfaces for the impossible stairs (stairs.js), under a parallel
// projection, so the view is one direction. Everything is lit in the
// coordinates of its own size: the little block on the stair and the great one
// around it are the same block, drawn again through a matrix.
export const sizes = 5;
export const persons = 25;
export const airGLSL = /* glsl */ `
uniform vec3 sunDir,sunColor,skyTop,skyLow,skyDim,seaDeep,seaPale,lampColor;
uniform float earth;
uniform vec4 disc;
uniform vec3 gaze;
uniform vec4 frame;
uniform float starry;
// xy: -1..1 up, wider across. The sky is painted on the screen.
vec2 screenAt(){return (gl_FragCoord.xy*frame.xy-1.)*vec2(frame.z,1.);}
vec3 skyAt(vec2 xy){
  float h=sat(.5+.5*xy.y);
  vec3 c=mix(skyLow,skyDim,smoothstep(.42,.78,h));
  c=mix(c,skyTop,smoothstep(.66,1.05,h));
  vec2 d=xy-disc.xy;
  float r=length(d);
  // A great low sun or moon, dissolving into the haze at its foot.
  float face=1.-smoothstep(disc.z-.006,disc.z+.006,r);
  vec4 q=fieldAt(neuralA,field3,8,vec2(xy.x*1.7-.02*swift,xy.y*7.)+salt);
  float bars=smoothstep(.1,.9,.5+.5*sin(xy.y*46.+2.*q.x+.1*swift))*smoothstep(.1,-.8,d.y/disc.z);
  // Or the earth, seen from the moon.
  if(earth>0.&&face>0.){
    vec2 e=d/disc.z;
    vec3 o=vec3(e,sqrt(max(0.,1.-dot(e,e))));
    vec2 m=vec2(atan(o.x,o.z)*1.3+.02*swift,o.y*1.5+.3*o.x);
    float coast=smoothstep(.5,.56,fbm(m*2.3+salt));
    vec3 land_=mix(vec3(.12,.3,.08),vec3(.55,.42,.2),smoothstep(.3,.7,noise(m*4.+3.)));
    vec3 globe=mix(vec3(.015,.09,.34),land_,coast);
    globe=mix(globe,vec3(.95),smoothstep(.72,.9,abs(o.y)+.1*coast));
    globe=mix(globe,vec3(1.),.85*smoothstep(.5,.75,fbm(m*vec2(2.2,4.6)+vec2(.03*swift,7.))));
    float day=smoothstep(-.12,.5,dot(o,normalize(vec3(disc.x>0.?-.7:.7,.35,.5))));
    globe=globe*(.03+1.25*day)+vec3(.15,.4,1.)*pow(1.-o.z,2.6)*(.1+day);
    c=mix(c,globe,face*earth);
    face*=1.-earth;
  }
  if(earth>0.)c+=vec3(.1,.3,.8)*.32*earth*exp(-9.*max(0.,r-disc.z))*(1.-smoothstep(-.02,0.,disc.z-r));
  vec3 body=mix(sunColor*1.25,skyLow*1.35,smoothstep(.5,-1.,d.y/disc.z));
  c+=(1.-earth)*sunColor*(.2*exp(-2.4*max(0.,r-disc.z))+.05*lightLevel.x);
  c=mix(c,body,face*(1.-.72*bars)*disc.w);
  // Long thin clouds.
  float band=fbm(vec2(xy.x*.9+.35*q.y+.013*swift,xy.y*6.5+.3*q.z)+salt);
  float cloud=smoothstep(.5,.78,band)*smoothstep(-.25,.35,xy.y)*(1.-earth);
  c=mix(c,mix(skyLow*1.25,sunColor,.35+.2*q.w),cloud*.42);
  if(starry>0.){
    vec2 g=xy*26.;
    vec2 k=floor(g);
    float s=hash21(k+7.);
    vec2 o=fract(g)-.5-.6*(vec2(hash21(k+3.),hash21(k+11.))-.5);
    c+=starry*step(.8,s)*exp(-dot(o,o)*(420.-260.*s))*(.5+.5*sin(clock*(1.+2.*s)+s*70.))*smoothstep(.1-.5*earth,.7-.6*earth,xy.y)*smoothstep(disc.z-.02,disc.z+.02,r)*1.6;
  }
  return c;
}
// Craters. One in every cell, never across its border: the slope and a shade.
vec3 pits(vec2 p){
  vec2 k=floor(p);
  float a=hash21(k+salt),b=hash21(k+7.3),z=.12+.2*b*b;
  vec2 o=fract(p)-.5-(.5-1.35*z)*2.*(vec2(a,hash21(k+3.7))-.5);
  float r=length(o),t=r/z;
  float s=t<1.?-t*t:1.1*exp(-6.*(t-1.));
  return vec3(o/max(r,1e-4)*s*step(.25,a),(t<1.?-.22*(1.-t*t):.2*exp(-7.*(t-1.)))*step(.25,a));
}
`;
// Where something of another size meets the picture. Before our own sea has
// shrunk to its tray, nothing of the great world may show inside of it.
export const windowGLSL = /* glsl */ `
uniform float pane;
uniform vec3 sight;
bool inPane(vec3 p){
  vec2 q=p.xz-sight.xz*(p.y/sight.y);
  return max(abs(q.x),abs(q.y))<pane;
}
`;

// place carries a thing to its size, rank says what it takes part in: shadows,
// reflections, and whether it is the great block (1) or our own (0).
const placed = (casting) => /* glsl */ `
  ${casting ? 'if(rank[at].x<.5)' : 'if(mirrored>.5&&rank[at].y<.5)'}{gl_Position=vec4(0.,0.,-9.,1.);return;}
  vec3 q=site;
  if(mirrored>.5)q.y=-q.y;
  outer=(place[at]*vec4(q,1.)).xyz;
  size=rank[at];
  gl_Position=projectionMatrix*viewMatrix*vec4(outer,1.);`;

export const wallVertex = (crowd, casting) => /* glsl */ `
attribute vec4 span,kind;
uniform mat3 tilt;
uniform vec3 pivot;
uniform float hover,clock,plunge,mirrored;
uniform mat4 place[${sizes}];
uniform vec4 rank[${sizes}];
varying vec3 outer;
flat varying vec4 size;
varying vec3 spot,site,face,facing;
varying vec4 plate;
flat varying vec4 sort;
varying float fresh;
${crowd ? `uniform vec4 who[${persons}],ahead[${persons}],mood[${persons}];uniform vec3 above[${persons}],wing;uniform vec2 joint;uniform int first,each;flat varying int person;` : ''}
void main(){
  vec3 p=position,n=normal;
  sort=kind;plate=span;
  float still=step(2.,kind.w),cue=kind.w-2.*still;
  ${
    crowd
      ? `
    int at=gl_InstanceID/each,i=first+gl_InstanceID%each;
    person=i;
    if(who[i].w<=0.){gl_Position=vec4(0.,0.,-9.,1.);return;}
    vec4 m=mood[i];
    vec3 y=normalize(above[i]),z=normalize(ahead[i].xyz-dot(ahead[i].xyz,y)*y),x=cross(y,z);
    float a=ahead[i].w;
    if(kind.x==${stuff.coat}.){
      int limb=int(kind.w+.5);
      if(limb==1||limb==2){
        // The wings turn at the shoulder.
        float e=limb==1?1.:-1.;
        vec3 o=vec3(e*wing.x,wing.yz);
        mat2 r=mat2(cos(m.x),e*sin(m.x),-e*sin(m.x),cos(m.x));
        p.xy=r*(p.xy-o.xy)+o.xy;n.xy=r*n.xy;
      }
      if(limb==3)p.y+=.05*max(0.,sin(m.w*40.)*sign(p.x))*step(.001,abs(m.w));
      // The head looks up and down, then to a side.
      float w=span.w,c=cos(m.y*w),s=sin(m.y*w);
      vec2 o=joint;
      mat2 nod=mat2(c,s,-s,c);
      p.yz=nod*(p.yz-o)+o;n.yz=nod*n.yz;
      c=cos(m.z*w);s=sin(m.z*w);
      mat2 turn_=mat2(c,s,-s,c);
      p.xz=turn_*(p.xz-vec2(0.,o.y*.6))+vec2(0.,o.y*.6);n.xz=turn_*n.xz;
      // Squashed when it lands and stretched in the air.
      p*=vec3(1.-.5*a,1.+a,1.-.5*a);
      // It waddles.
      c=cos(m.w);s=sin(m.w);
      p.xy=mat2(c,s,-s,c)*p.xy;n.xy=mat2(c,s,-s,c)*n.xy;
    }else{
      // A ball rolls about its own middle.
      float c=cos(a),s=sin(a);
      plate=vec4(p,1.);
      p.yz=mat2(c,s,-s,c)*p.yz;
      n.yz=mat2(c,s,-s,c)*n.yz;
    }
    mat3 body=mat3(x,y,z);
    p=who[i].xyz+body*(p*who[i].w);
    n=body*n;
    still=0.;cue=.9;
  `
      : `
    int at=gl_InstanceID;
    float what=mod(kind.x,${realms}.);
    if(what==${stuff.leaf}.&&kind.y<.5)p+=.022*sin(vec3(1.7,1.3,1.9)*clock+p.zxy*5.+kind.z*9.)*plate.x;
    if(what==${stuff.flag}.)p+=n*.11*span.x*sin(7.*span.x-6.*clock);
  `
  }
  spot=p;face=n;
  vec3 turned=tilt*(p-pivot)+pivot+vec3(0.,hover,0.);
  site=mix(turned,p,still);
  facing=normalize(mix(tilt*n,n,still));
  // Stones come up out of the sea one after another.
  float t=clamp(rank[at].w*1.75-cue*.75,0.,1.);
  fresh=t;
  float e=1.-t;
  site.y-=plunge*e*e*e;
  ${placed(casting)}
}
`;

export const shadowFragment = 'void main(){gl_FragColor=vec4(1.);}';

export const wallFragment = (crowd) => /* glsl */ `
${airGLSL}${windowGLSL}
varying vec3 outer;
flat varying vec4 size;
varying vec3 spot,site,face,facing;
varying vec4 plate;
flat varying vec4 sort;
varying float fresh;
${crowd ? 'flat varying int person;' : ''}
uniform vec3 stonesA[3],stonesB[3],tilesA[3],tilesB[3],paths[3],fillLight;
uniform highp sampler2DShadow shade;
uniform highp sampler3D grid;
uniform mat4 toShade;
uniform vec3 gridMin,gridSize;
uniform mat3 tilt;
uniform vec4 lantern[3];
uniform float glow[37];
uniform float ballRealm,mirrored,flash,lampPower,remote,bared,run;
uniform vec3 robes[3];
float sunAt(vec3 p,vec3 n){
  vec3 q=(toShade*vec4(p+n*.035+sunDir*.02,1.)).xyz;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  float s=0.;
  const float e=.85/2048.;
  // Every reading is already the mean of four.
  for(int i=0;i<4;i++){
    vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.);
    s+=texture(shade,vec3(q.xy+o*e,q.z-.0006));
  }
  return .25*s;
}
vec4 gridAt(vec3 p){return texture(grid,(p-gridMin)/gridSize);}
void main(){
  if(mirrored>.5&&site.y<-.01)discard;
  ${crowd ? '' : 'if(size.z>.5&&inPane(outer))discard;if(remote>.5&&size.z<.5&&!inPane(outer))discard;'}
  int realm=int(sort.x+.5)/${realms},stuffIs=int(sort.x+.5)-${realms}*realm;
  vec3 stoneA=stonesA[realm],stoneB=stonesB[realm],tileA=tilesA[realm],tileB=tilesB[realm],lampHere=paths[realm];
  vec3 n0=normalize(face),n=normalize(facing);
  vec3 v=gaze;
  // Coordinates that lie in the surface, with courses level in the wall.
  bool flat_=abs(n0.y)>.7;
  vec3 T=flat_?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),n0));
  vec3 B=cross(n0,T);
  vec2 uv=vec2(dot(spot,T),dot(spot,B));
  float pixel=max(length(dFdx(spot)),length(dFdy(spot)))+1e-5;
  vec3 base=stoneA,emit=vec3(0.),bump=vec3(0.);
  float gloss=0.,mirror=0.,soft=0.;
  vec4 stain=fieldAt(neuralA,field1,16,uv*.55+salt);
  if(stuffIs==${stuff.stone}&&realm==1){
    // Blocks of ice, with the light of the rooms behind them.
    if(sort.y>.5)uv=plate.xy*vec2(5.4,1.05);
    float row=floor(uv.y/.36);
    vec2 cell=vec2(floor(uv.x/.7+.5*mod(row,2.)+.2*hash21(vec2(row,5.))),row);
    vec2 f=vec2(fract(uv.x/.7+.5*mod(row,2.)+.2*hash21(vec2(row,5.)))*.7,fract(uv.y/.36)*.36);
    vec2 g=min(f,vec2(.7,.36)-f);
    float own=hash21(cell+3.),fine=1.-smoothstep(.02,.09,pixel);
    float groove=(1.-smoothstep(.01,.01+max(.02,1.2*pixel),min(g.x,g.y)))*fine;
    float crack=bell(26.*(noise(uv*2.3+own*9.)-.5))*fine;
    base=mix(stoneB,stoneA,sat(.25+.5*own+.4*stain.x));
    base=mix(base,vec3(.93,.97,1.),.55*groove+.4*crack);
    base=mix(base,vec3(.78,.86,.97),smoothstep(.35,.75,n0.y+.35*(noise(uv*5.)-.5)));
    emit+=stoneB*vec3(.35,.6,1.)*(.07+.1*own)*(1.-groove);
    vec2 lip=vec2(f.x<.35?-1.:1.,f.y<.18?-1.:1.)*(1.-smoothstep(.01,.05,g))*fine;
    bump=.25*(T*lip.x+B*lip.y);
    gloss=.9;mirror=.1;
  }else if(stuffIs==${stuff.stone}&&realm==2){
    // Panels, screwed together.
    vec2 q=uv/vec2(.92,.56);
    vec2 cell=floor(q),f=(q-cell)*vec2(.92,.56);
    vec2 g=min(f,vec2(.92,.56)-f);
    float own=hash21(cell+11.),fine=1.-smoothstep(.02,.09,pixel);
    float joint=(1.-smoothstep(.008,.008+max(.012,1.2*pixel),min(g.x,g.y)))*fine;
    float screw=(1.-smoothstep(.013,.013+1.3*pixel,length(g-.06)))*fine;
    base=mix(stoneA,stoneB,.55*own+.2*stain.x);
    base*=1.-.6*joint-.45*screw;
    base=mix(base,tileA,step(.9,own)*.8*(1.-joint));
    base=mix(base,tileB,step(.78,own)*step(own,.84)*.75*(1.-joint));
    base*=.9+.16*noise(uv*vec2(3.,14.));
    gloss=.5;mirror=.08;
  }else if(stuffIs==${stuff.stone}){
    // Dressed blocks, each a little different, in courses that vary.
    float row=floor(uv.y/.27);
    float x=uv.x/.58+.5*mod(row,2.)+.24*hash21(vec2(row,3.));
    vec2 cell=vec2(floor(x),row);
    float own=hash21(cell+floor(sort.z*17.));
    vec2 f=vec2(fract(x)*.58,fract(uv.y/.27)*.27);
    vec2 g=min(f,vec2(.58,.27)-f);
    float joint=min(g.x,g.y);
    float fine=1.-smoothstep(.012,.05,pixel);
    float groove=(1.-smoothstep(.006,.006+max(.007,1.2*pixel),joint))*fine;
    vec2 lip=vec2(f.x<.29?-1.:1.,f.y<.135?-1.:1.)*(1.-smoothstep(.004,.026,g))*fine;
    bump=.34*(T*lip.x+B*lip.y);
    float grain=noise(uv*31.+own*20.);
    base=mix(stoneA,stoneB,sat(.42+.36*stain.x+.5*(own-.5)));
    base*=.86+.2*own+.14*(grain-.5)*fine+.1*stain.y;
    // Some blocks are glazed: the network lays out the frieze.
    float frieze=smoothstep(.62,.7,own+.22*stain.z)*step(.5,hash21(vec2(row*3.1,1.)));
    base=mix(base,mix(tileA,stoneA,.45),.38*frieze);
    base*=1.-.42*groove;
    float wet=smoothstep(.75,.0,site.y-.16*stain.w)*step(2.,sort.w);
    base*=mix(vec3(1.),vec3(.42,.5,.47),wet);
    gloss=.25*wet;
  }else if(stuffIs==${stuff.marble}){
    vec4 q=fieldAt(neuralB,field2,8,uv*1.25+1.7*sort.z*9.+salt);
    float vein=bell(7.*(noise(uv*3.1+1.6*q.xy+sort.z*31.)-.5));
    base=mix(vec3(dot(stoneA,vec3(.33))),stoneA,.5)*.86+.03;
    base=mix(base,base*vec3(.72,.76,.86),.42*vein*sat(.5+q.z));
    base*=.95+.1*q.w;
    gloss=.32;
    if(realm==1){
      base=mix(stoneB*.8,stoneA,.35+.3*vein);
      if(sort.y<.5)base=mix(base,vec3(.8,.87,.97),.7);
      emit+=stoneB*vec3(.2,.45,.9)*.09;
      gloss=.8;mirror=.08;
    }
    if(realm==2){base=mix(stoneA,vec3(.8),.5)*(.85+.1*vein);gloss=.6;mirror=.1;}
    int key=int(sort.y+.5);
    vec2 edge=plate.zw-abs(plate.xy);
    float rim=min(edge.x,edge.y);
    bool top=max(abs(n0.x),max(abs(n0.y),abs(n0.z)))>.95;
    if(sort.y>.5&&top&&min(plate.z,plate.w)>.2){
      // Every step is a key: a brass line around it and a star in it.
      float w1=max(.011,.75*pixel);
      float line=1.-smoothstep(w1,w1+pixel,abs(rim-.085));
      vec2 s=plate.xy;
      float r=length(s),a=atan(s.y,s.x);
      // Each world has its own sign: a rosette, a flake of snow, a crater.
      float star=abs(r-(.2+.055*cos(8.*a)));
      if(realm==1){
        float t=abs(mod(a+pi/6.,pi/3.)-pi/6.);
        vec2 e=r*vec2(cos(t),sin(t));
        star=min(max(e.y,e.x-.27),max(abs(e.y-.75*(e.x-.13)),max(e.x-.21,.13-e.x)));
      }
      if(realm==2)star=min(abs(r-.23),abs(r-.15));
      line=max(line,1.-smoothstep(w1,w1+pixel,star));
      if(realm!=1)line=max(line,1.-smoothstep(w1,w1+pixel,abs(r-.07)));
      // Light runs up the stair and is never done.
      float order_=float(key-1)/6.;
      float wave_=pow(.5+.5*cos(tau*(order_-run)),5.);
      float ring=glow[key]+.7*wave_;
      base=mix(base,mix(vec3(.86,.53,.2),lampHere*.6,realm==2?1.:0.),.8*line);
      mirror=.35*line;
      emit+=lampHere*(.25*line+ring*(2.6*line+.7*exp(-2.6*r)+.42));
    }else if(sort.y>.5&&abs(n0.y)<.3){
      // The front of a step glows, so that every rise is seen.
      float wave_=pow(.5+.5*cos(tau*(float(key-1)/6.-run)),5.);
      emit+=lampHere*(.2+1.5*wave_+1.2*glow[key]);
    }else if(top&&rim<.5&&min(plate.z,plate.w)>.9){
      // Paving.
      vec2 c=abs(fract(uv/.52)-.5)*.52;
      float gap=.26-max(c.x,c.y);
      float ink=(1.-smoothstep(.006,.006+1.2*pixel,gap))*(1.-smoothstep(.02,.06,pixel));
      vec2 k=floor(uv/.52);
      base*=(1.-.35*ink)*(.88+.2*hash21(k+3.));
      base=mix(base,tileB*.8+.1,.4*step(.5,mod(k.x+k.y,2.))*(1.-ink));
    }else if(top&&min(plate.z,plate.w)>.9){
      vec2 k=floor(uv/.52);
      vec2 c=abs(fract(uv/.52)-.5)*.52;
      float ink=(1.-smoothstep(.006,.006+1.2*pixel,.26-max(c.x,c.y)))*(1.-smoothstep(.02,.06,pixel));
      base*=(1.-.35*ink)*(.86+.22*hash21(k+3.));
    }
  }else if(stuffIs==${stuff.ground}&&realm==1){
    // Snow, blown into ripples.
    float a=noise(uv*1.3+salt),b=noise(uv*vec2(5.,9.)+2.*a);
    base=mix(vec3(.5,.62,.84),vec3(.78,.85,.96),sat(.2+.5*a+.4*b));
    bump=(T*(a-.5)+B*(b-.5))*.5;
    emit+=vec3(.9,.95,1.)*step(.985,hash21(floor(uv*42.)))*(.4+.8*tone.z)*(1.-smoothstep(.012,.03,pixel))*.5;
    gloss=.2;
  }else if(stuffIs==${stuff.ground}&&realm==2){
    vec3 a=pits(uv*.62),b=pits(uv*1.7+5.),c=pits(uv*4.3+2.);
    vec2 s=a.xy+.7*b.xy+.4*c.xy*(1.-smoothstep(.02,.06,pixel));
    bump=(T*s.x+B*s.y)*.75;
    base=mix(stoneB,stoneA,.45+.4*stain.x)*(.68+a.z+.7*b.z+.12*noise(uv*17.));
  }else if(stuffIs==${stuff.ground}){
    // Paving.
    vec2 k=floor(uv/.52),c=abs(fract(uv/.52)-.5)*.52;
    float ink=(1.-smoothstep(.006,.006+1.2*pixel,.26-max(c.x,c.y)))*(1.-smoothstep(.02,.06,pixel));
    base=mix(vec3(dot(stoneA,vec3(.33))),stoneA,.6)*(.8+.2*hash21(k+3.));
    base=mix(base,tileA*.7+.08,.45*step(.5,mod(k.x+k.y,2.)));
    base*=1.-.35*ink;
    gloss=.3;
  }else if(stuffIs==${stuff.paint}||stuffIs==${stuff.flag}){
    int k=int(sort.y+.5);
    base=k==${paints.white}?vec3(.9,.92,.96):k==${paints.black}?vec3(.02,.02,.03):k==${paints.orange}?vec3(1.,.32,.03):k==${paints.window}?vec3(.05,.1,.16):vec3(.86,.07,.05);
    if(k==${paints.window})emit+=lampColor*(1.1+.8*tone.y);
    gloss=k==${paints.black}?.3:.7;
    if(stuffIs==${stuff.flag}){base=robes[realm==1?1:realm==2?0:1];emit+=base*.3;gloss=.1;soft=.5;}
  }else if(stuffIs==${stuff.brass}){
    float worn=noise(uv*23.)+.5*stain.x;
    base=mix(vec3(.95,.6,.24),vec3(.62,.36,.13),.35*worn);
    gloss=1.;mirror=.62;
    emit+=vec3(1.,.66,.3)*flash*.7;
  }else if(stuffIs==${stuff.tile}){
    // Scales of glaze around a dome.
    vec2 s=vec2(plate.x*22.,plate.y*9.);
    s.x+=.5*mod(floor(s.y),2.);
    vec2 c=vec2(fract(s.x)-.5,fract(s.y));
    float arc=length(vec2(c.x,c.y*.8-.05));
    float lip=bell(11.*(arc-.52));
    float own=hash21(floor(s)+sort.z*9.);
    base=mix(tileA,tileB,smoothstep(.45,.8,own+.3*stain.x));
    base*=.72+.5*own;
    base=mix(base,vec3(.95,.66,.3),.45*lip);
    gloss=1.1;mirror=.16;
  }else if(stuffIs==${stuff.pane}){
    // A lit room behind leaded glass.
    vec2 q=plate.xy/plate.z;
    float tall=plate.w/plate.z;
    int band=int(mod(sort.y+3.,12.));
    float on=.5+.75*lightBand(band)+.55*beat(band);
    float lampIn=exp(-1.3*length(vec2(q.x,(q.y-.5*tall)*.8)));
    vec3 c=mix(lampColor*vec3(.8,.42,.2),lampColor*1.35,lampIn)*(.34+1.25*lampIn);
    vec2 d=vec2(q.x+q.y,q.x-q.y)*2.2;
    vec2 e=abs(fract(d)-.5);
    float w1=max(.05,1.6*pixel/plate.z);
    float lead=smoothstep(.5-w1-.05,.5-w1,max(e.x,e.y))*(1.-smoothstep(.08,.2,pixel/plate.z));
    lead=max(lead,1.-smoothstep(w1*.6,w1*.6+.04,abs(q.x)));
    vec3 tint=mix(vec3(1.),ramp(hash21(floor(d+.5)+sort.y)),.34*step(.7,hash21(floor(d+.5)*1.7+sort.y)));
    if(realm==2)c=c.gbr*vec3(.7,1.,1.1);
    emit+=c*tint*(1.-.84*lead)*on*lampPower;
    base=vec3(.05);gloss=.6;
  }else if(stuffIs==${stuff.leaf}){
    float own=sort.z;
    base=mix(vec3(.05,.13,.07),vec3(.2,.33,.1),own*plate.x);
    base=mix(base,tileA*.5,.25);
    base*=.45+.7*plate.x*plate.x;
    soft=.55;
    if(sort.y>.5){
      // A fir, with snow on every bough.
      base=vec3(.035,.13,.1)*(.7+.6*noise(vec2(plate.x*40.,plate.y*9.)));
      float cover=smoothstep(.0,.55,n0.y+.5*(noise(vec2(plate.x*26.,plate.y*15.+sort.z*9.))-.5));
      base=mix(base,vec3(.88,.94,1.),cover);
      soft=.2;
    }
  }else if(stuffIs==${stuff.water}){
    vec2 q=uv*3.+vec2(.3,.2)*(realm==1?0.:swift);
    q=turn(.6)*q;
    float a=fbm(q*.8),b=fbm(turn(1.1)*q*1.9+3.1);
    float streak=bell(11.*(a-.5+.35*(b-.5)));
    vec3 clear_=mix(seaPale,vec3(.08,.5,.66),.78);
    base=mix(mix(mix(seaDeep,clear_,.4),clear_,.35+.6*a),vec3(.86,.94,1.),realm==1?.55+.3*streak:0.);
    emit+=mix(skyLow,vec3(.75,.95,1.),.88)*.1*streak*(.8+.6*tone.z);
    bump=(T*(a-.5)+B*(b-.5))*(realm==1?.12:.8);
    gloss=1.4;mirror=.4;
  }else if(stuffIs==${stuff.dark}){
    base=vec3(.035,.03,.04);
    float c=noise(spot.xz*3.+spot.y*2.+.5*swift)*noise(spot.zx*4.-.4*swift);
    emit+=seaPale*.22*sq(c)*smoothstep(1.2,.1,site.y);
  }else if(stuffIs==${stuff.coat}){
    // Down, or what is worn over it.
    int k=int(sort.y+.5);
    base=plate.rgb*(k==0?.93+.12*noise(spot.xz*24.+spot.y*31.):1.);
    ${crowd ? 'if(k==1)base=robes[(person%8)%3]*(.75+.5*step(.5,fract(7.*(plate.w+site.y))));' : ''}
    soft=k==0||k==1?.3:0.;gloss=k==2?2.5:k==0?.12:.05;
    if(k==3)emit+=base*.3;
    if(k==4)emit+=lampColor*(2.2+1.4*tone.y);
  }else if(stuffIs==${stuff.lamp}){
    base=vec3(.2);
    emit+=lampColor*(2.5+1.6*tone.y)*lampPower;
  }else if(stuffIs==${stuff.cut}){
    // Where the trick was sawn the stone is gold inside.
    vec2 q=vec2(spot.x-spot.z,spot.y)*3.;
    float seam=bell(9.*(fbm(q*1.3+stain.xy)-.44));
    base=vec3(.9,.55,.2);
    emit+=lampColor*bared*(.16+1.1*seam);
    gloss=.8;mirror=.3;
  }else if(stuffIs==${stuff.rock}){
    base=stoneB*(.34+.3*noise(uv*7.))*vec3(.8,.86,.9);
    gloss=.4;
  }
  ${
    crowd
      ? `if(stuffIs==${stuff.glass}){
    // A ball of the world it has come to.
    vec3 o=normalize(plate.xyz);
    float a=atan(o.y,o.z);
    if(ballRealm<.5){
      float k=floor(a/tau*6.+3.);
      base=mod(k,2.)<.5?vec3(.95,.92,.86):robes[int(mod(floor(k*.5),3.))];
      base=mix(vec3(.95,.92,.86),base,smoothstep(.93,.91,abs(o.x)));
      gloss=1.6;
    }else if(ballRealm<1.5){
      base=mix(vec3(.74,.85,.98),vec3(1.),noise(o.xy*7.+o.z*5.));
      bump=(vec3(noise(o.xy*11.),noise(o.yz*11.),noise(o.zx*11.))-.5)*.9;
      gloss=.15;soft=.25;
    }else{
      vec3 c=pits(vec2(a*1.1,o.x*2.6)*1.5);
      base=vec3(.98,.78,.36)*(.85+1.2*c.z);
      emit+=base*.55;
      bump=vec3(c.xy,0.)*.4;
    }
  }`
      : ''
  }
  n=normalize(n+tilt*bump);
  float facingSun=max(0.,dot(n,sunDir));
  float sun=facingSun>0.||soft>0.?sunAt(site,normalize(facing)):0.;
  // The grid gives the lamps in the arcades and how open the place is.
  float lampLight=sq(gridAt(spot+n0*.16).r)*6.;
  float open=1.-.62*sat(1.5*gridAt(spot+n0*.24).g)-.34*gridAt(spot+n0*.55+vec3(0.,.12,0.)).g-.26*gridAt(spot+n0*1.05+vec3(0.,.3,0.)).g;
  open=max(open,.12);
  if(stuffIs==${stuff.leaf})open=mix(open,1.,.6);
  float up=n.y*.5+.5;
  vec3 light=sunColor*(facingSun*(1.-soft)+soft*(.35+.4*up))*sun*2.1;
  light+=fillLight*open*(.55+.45*up);
  light+=mix(mix(seaPale,skyLow,.35)*.3,mix(skyDim,skyTop,.45)*.95+.05*skyLow,up)*open*(.92+.25*lightLevel.x);
  // Sunlight comes back from the stone around.
  light+=sunColor*stoneA*.1*open*(1.-up*.5);
  light+=lampColor*lampLight*lampPower*(.75+.34*lightLevel.y);
  vec3 carried=vec3(0.);
  float foot=0.;
  for(int i=0;i<3;i++){
    vec4 l=lantern[i];
    if(l.w<=0.)continue;
    vec3 d=l.xyz-site;
    float r2=dot(d,d);
    carried+=l.w*paths[i]*sat(.25+dot(d,n)/sqrt(r2+.001))*sq(sat(1.-r2/4.4))/(.09+r2);
  }
  light+=carried*(.4+.3*tone.y);
  vec3 h=normalize(v+sunDir);
  float shine=pow(sat(dot(n,h)),mix(24.,90.,sat(gloss)));
  vec3 ray=reflect(-v,n);
  vec3 env=mix(skyLow,skyTop,sat(ray.y))*1.1+sunColor*.7*pow(sat(dot(ray,sunDir)),6.)+lampColor*.25*lampLight;
  vec3 c=base*light*(1.-.6*mirror)+emit;
  c+=mix(vec3(1.),base,sat(mirror*1.4))*env*mirror*open;
  c+=sunColor*shine*gloss*sun*.8;
  // Light from the lanterns glides over polished steps too.
  c+=carried*gloss*.05;
  // Mist lies on the water.
  float low=exp(-1.15*max(0.,site.y));
  float drift_=.55+.6*noise(site.xz*.6+.11*swift);
  c=mix(c,mix(skyLow,seaPale,.35)*.85,.2*low*drift_);
  c+=lampColor*(1.-fresh)*fresh*1.1;
  if(remote>0.){
    float far=-dot(site.xz,normalize(sight.xz));
    c=mix(c,skyAt(screenAt()),remote*smoothstep(2.,24.,far)*(1.-.75*earth));
  }
  // High things fade in the reflection.
  float kept=mirrored>.5?exp(-.12*max(0.,site.y)):1.;
  gl_FragColor=vec4(c*kept,kept);
}
`;

export const seaVertex = /* glsl */ `
uniform mat4 place[${sizes}];
uniform vec4 rank[${sizes}],basin[${sizes}];
varying vec3 site,outer;
flat varying vec4 size,rim;
void main(){
  int at=gl_InstanceID;
  size=rank[at];rim=basin[at];
  site=vec3(clamp(position.x,-rim.x,rim.x),0.,clamp(position.z,-rim.x,rim.x));
  outer=(place[at]*vec4(site,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(outer,1.);
}
`;

// basin: half the width of the sea, how much haze and reflection it has.
// realmOld and realmNew: how much it is water, ice and dust. A new world
// spreads over the sea from the place where the block came down.
export const seaFragment = /* glsl */ `
${airGLSL}${windowGLSL}
varying vec3 site,outer;
flat varying vec4 size,rim;
uniform sampler2D mirrorImage;
uniform vec3 realmOld,realmNew,depths[3],shoals[3],stonesA[3],stonesB[3];
uniform float splash,risen,spread;
uniform highp sampler2DShadow shade;
uniform mat4 toShade;
void main(){
  if(size.z>.5&&inPane(outer))discard;
  vec2 p=site.xz;
  vec2 xy=screenAt();
  float far=-dot(p,normalize(sight.xz));
  if(rim.y>.5&&far>12.){
    gl_FragColor=vec4(skyAt(xy),1.);
    return;
  }
  // Ripples lie across the view.
  vec2 way=normalize(sight.xz);
  vec2 g=vec2(dot(p,vec2(way.y,-way.x)),dot(p,way));
  float r=length(p);
  float a=noise(g*vec2(.9,2.6)+vec2(.2,.34)*swift+.35*salt),b=noise(g*vec2(1.9,5.4)+vec2(-.31,.27)*swift);
  float front=spread-r+1.3*(noise(p*.45+salt)-.5);
  float new_=smoothstep(0.,.5,front);
  vec3 realm=mix(realmOld,realmNew,new_);
  if(rim.w>-.5)realm=vec3(rim.w<.5,rim.w>.5&&rim.w<1.5,rim.w>1.5);
  vec3 deepest=realm.x*depths[0]+realm.y*depths[1]+realm.z*depths[2];
  vec3 palest=realm.x*shoals[0]+realm.y*shoals[1]+realm.z*shoals[2];
  vec4 q=fieldAt(neuralA,field3,8,p*.31+vec2(.05,-.03)*swift*realm.x);
  float c1=noise(g*vec2(4.2,13.)+vec2(.5,-.9)*swift);
  vec2 slope=vec2(a-.5,b-.5)*.8+(c1-.5)*.35;
  float d=max(r-6.2,0.);
  // The beat runs out from the land in rings.
  float ring=sin(7.5*r-3.4*swift)*exp(-.55*d)*(.16+.75*mass.x+1.6*splash);
  slope+=ring*.55*p/max(r,.001);
  vec2 uv=gl_FragCoord.xy*frame.xy*.5;
  vec4 image=texture2D(mirrorImage,uv+slope*vec2(.0052/frame.z,.0125))*rim.z*(1.-realm.z);
  vec3 sky=mix(skyDim,skyLow,.3+.5*(a-.5))*.6;
  vec3 deep=mix(deepest,palest,sat(.14+.3*b*a+.4*exp(-1.1*d)+.1*q.x));
  vec3 c=mix(deep,sky,.3+.3*slope.x);
  if(realm.y>.01){
    // Floes. One in each cell, with a blue rim under water.
    vec2 e=p*.36+.02*vec2(sin(.3*swift),cos(.23*swift));
    vec2 k=floor(e);
    float own=hash21(k+2.),t=own*tau;
    float z_=hash21(k+5.);
    vec2 o=fract(e)-.5-.45*(1.-z_)*(vec2(own,hash21(k+9.))-.5)-.015*vec2(sin(swift*.7+t),cos(swift*.6+t));
    float w=atan(o.y,o.x)+t;
    // A polygon with its corners broken off.
    float n_=5.+floor(3.*own),v=tau/n_;
    float edge_=length(o)*cos(mod(w,v)-.5*v)+.03*(noise(p*2.2)-.5);
    float width_=(.07+.3*z_*z_)*step(.25,own);
    float under=smoothstep(.05,-.02,edge_-width_),ice=smoothstep(.006,-.006,edge_-width_)*realm.y;
    c=mix(c,mix(c,vec3(.12,.62,.78),.5),under*realm.y);
    vec3 snow=mix(vec3(.6,.74,.92),vec3(.9),noise(p*3.))*(sunColor*.55+skyDim*.5+.03);
    c=mix(c,snow,ice);
    image*=1.-.92*ice;
  }
  c=mix(c,image.rgb/max(image.a,.001)*vec3(.62,.74,.82)+deep*.12,.8*image.a);
  // Foam where it laps the land, and a net of light over the shallows.
  float lap=bell(9.*(r-6.45-.09*sin(5.*a+1.3*swift)))*(1.-realm.x)+realm.x*bell(8.*(max(abs(p.x-.47),abs(p.y-.47))-4.86-.05*sin(5.*a+1.3*swift)));
  c+=mix(skyLow,vec3(1.),.5)*.38*lap*(.5+.9*c1)*risen;
  c+=palest*.4*bell(13.*(a-.5+.4*(b-.5)))*exp(-.8*d);
  // The glitter below the sun.
  float path=bell(1.25*(xy.x-disc.x)/disc.z)*smoothstep(-1.1,.3,xy.y);
  float spark=smoothstep(.6,.76,.55*c1+.45*noise(g*vec2(3.1,17.)-1.1*swift));
  c+=sunColor*spark*(.05+1.35*path)*(.75+.6*lightLevel.z)*(1.-.8*image.a);
  if(realm.z>.01){
    // A sea of dust, with craters down to the size of a cup.
    vec3 s=pits(p*.21+3.)+vec3(.7,.7,.8)*pits(p*.55)+vec3(.5,.5,.6)*pits(p*1.5+7.);
    vec3 n=normalize(vec3(s.x*.8,1.,s.y*.8));
    vec3 t=(toShade*vec4(site,1.)).xyz;
    float lit=any(lessThan(t,vec3(0.)))||any(greaterThan(t,vec3(1.)))?1.:texture(shade,t-vec3(0.,0.,.0008));
    float light=max(0.,dot(n,sunDir))*lit;
    vec3 dust=mix(stonesB[2],stonesA[2],.4+.5*q.y)*(.55+.5*s.z+.16*noise(p*5.))*(sunColor*1.1*light+vec3(.05,.08,.16));
    dust*=1.-.55*exp(-1.4*max(0.,r-6.2))*smoothstep(8.,5.,r);
    // The beat lifts it.
    dust+=vec3(.35,.6,1.)*.12*max(0.,ring);
    c=mix(c,dust,realm.z);
  }
  // The edge of what is still coming.
  c+=mix(skyLow,vec3(.8,.95,1.),.6)*(.35+.5*a)*bell(1.5*(front-.3))*step(.01,spread)*step(spread,39.)*step(rim.w,-.5);
  float mist=smoothstep(mix(-1.,9.,earth),mix(9.5,11.9,earth),far+1.6*(q.y+a-.5)*(1.-earth))*rim.y;
  gl_FragColor=vec4(mist>0.?mix(c,skyAt(xy),mist):c,1.);
}
`;
