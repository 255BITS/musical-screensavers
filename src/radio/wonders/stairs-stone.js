import { stuff } from './stairs-mason.js';

// Light and surfaces for the impossible buildings (stairs.js). Everything is
// in world units under a parallel projection, so the view is one direction.
export const airGLSL = /* glsl */ `
uniform vec3 sunDir,sunColor,skyTop,skyLow,skyDim,seaDeep,seaPale,stoneA,stoneB,tileA,tileB,lampColor;
uniform vec4 disc;
uniform vec3 gaze;
uniform vec4 frame;
uniform float level,starry;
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
  vec3 body=mix(sunColor*1.25,skyLow*1.35,smoothstep(.5,-1.,d.y/disc.z));
  c+=sunColor*(.2*exp(-2.4*max(0.,r-disc.z))+.05*lightLevel.x);
  c=mix(c,body,face*(1.-.72*bars)*disc.w);
  // Long thin clouds.
  float band=fbm(vec2(xy.x*.9+.35*q.y+.013*swift,xy.y*6.5+.3*q.z)+salt);
  float cloud=smoothstep(.5,.78,band)*smoothstep(-.25,.35,xy.y);
  c=mix(c,mix(skyLow*1.25,sunColor,.35+.2*q.w),cloud*.42);
  if(starry>0.){
    vec2 g=xy*26.;
    vec2 k=floor(g);
    float s=hash21(k+7.);
    vec2 o=fract(g)-.5-.6*(vec2(hash21(k+3.),hash21(k+11.))-.5);
    c+=starry*step(.8,s)*exp(-dot(o,o)*(420.-260.*s))*(.5+.5*sin(clock*(1.+2.*s)+s*70.))*smoothstep(.1,.7,xy.y)*(1.-face)*1.6;
  }
  return c;
}
`;

export const wallVertex = (crowd) => /* glsl */ `
attribute vec4 span,kind;
uniform mat3 tilt;
uniform vec3 pivot;
uniform float built,hover,clock,plunge;
uniform vec4 wheel;
varying vec3 spot,site,face,facing;
varying vec4 plate;
flat varying vec4 sort;
varying float fresh;
${crowd ? 'uniform vec4 who[6],ahead[6];uniform vec3 above[6];varying float person;' : ''}
void main(){
  vec3 p=position,n=normal;
  sort=kind;plate=span;
  float still=step(2.,kind.w),cue=kind.w-2.*still;
  ${
    crowd
      ? `
    int i=gl_InstanceID;
    person=float(i);
    vec3 y=normalize(above[i]),z=normalize(ahead[i].xyz-dot(ahead[i].xyz,y)*y),x=cross(y,z);
    if(kind.x==${stuff.glass}.){
      // A ball rolls about its own middle.
      float a=ahead[i].w,c=cos(a),s=sin(a);
      vec3 o=position;
      plate=vec4(o,1.);
      p.yz=mat2(c,s,-s,c)*p.yz;
      n.yz=mat2(c,s,-s,c)*n.yz;
    }
    mat3 body=mat3(x,y,z);
    p=who[i].xyz+body*(p*who[i].w);
    n=body*n;
    still=0.;cue=.9;
  `
      : `
    if(kind.x==${stuff.leaf}.)p+=.022*sin(vec3(1.7,1.3,1.9)*clock+p.zxy*5.+kind.z*9.)*plate.x;
    if(kind.z<0.){
      float c=cos(wheel.z),s=sin(wheel.z);
      mat2 spin=mat2(c,s,-s,c);
      if(wheel.w>0.){p.zy=spin*(p.zy-wheel.xy)+wheel.xy;n.zy=spin*n.zy;}
      else{p.xy=spin*(p.xy-wheel.xy)+wheel.xy;n.xy=spin*n.xy;}
    }
  `
  }
  spot=p;face=n;
  vec3 turned=tilt*(p-pivot)+pivot+vec3(0.,hover,0.);
  site=mix(turned,p,still);
  facing=normalize(mix(tilt*n,n,still));
  // Stones come up out of the sea one after another.
  float t=clamp(built*1.75-cue*.75,0.,1.);
  fresh=t;
  float e=1.-t;
  site.y-=plunge*e*e*e;
  gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
}
`;

export const shadowFragment = 'void main(){gl_FragColor=vec4(1.);}';

export const wallFragment = (crowd) => /* glsl */ `
${airGLSL}
varying vec3 spot,site,face,facing;
varying vec4 plate;
flat varying vec4 sort;
varying float fresh;
${crowd ? 'varying float person;' : ''}
uniform highp sampler2DShadow shade;
uniform highp sampler3D grid;
uniform mat4 toShade;
uniform vec3 gridMin,gridSize;
uniform mat3 tilt;
uniform vec4 lantern[6];
uniform vec3 lanternTint;
uniform float glow[20];
uniform float mirrored,flash,lampPower,remote,bared;
uniform vec3 aim;
uniform vec3 robes[6];
float sunAt(vec3 p,vec3 n){
  vec3 q=(toShade*vec4(p+n*.035+sunDir*.02,1.)).xyz;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  float s=0.;
  const float e=.85/1536.;
  // Every reading is already the mean of four.
  for(int i=0;i<4;i++){
    vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.);
    s+=texture(shade,vec3(q.xy+o*e,q.z-.0006));
  }
  return .25*s;
}
vec4 gridAt(vec3 p){return texture(grid,(p-gridMin)/gridSize);}
void main(){
  if(mirrored>.5&&site.y<level-.01)discard;
  int stuffIs=int(sort.x+.5);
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
  if(stuffIs==${stuff.stone}){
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
    float wet=smoothstep(.75,.0,site.y-level-.16*stain.w);
    base*=mix(vec3(1.),vec3(.42,.5,.47),wet);
    gloss=.25*wet;
  }else if(stuffIs==${stuff.marble}){
    vec4 q=fieldAt(neuralB,field2,8,uv*1.25+1.7*sort.z*9.+salt);
    float vein=bell(7.*(noise(uv*3.1+1.6*q.xy+sort.z*31.)-.5));
    base=mix(vec3(dot(stoneA,vec3(.33))),stoneA,.5)*.86+.03;
    base=mix(base,base*vec3(.72,.76,.86),.42*vein*sat(.5+q.z));
    base*=.95+.1*q.w;
    gloss=.32;
    if(sort.y<-2.5){base=vec3(.95,.9,.8);emit+=mix(lampColor,vec3(1.,.85,.6),.5)*.42;}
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
      float star=abs(r-(.155+.045*cos(8.*a)));
      line=max(line,1.-smoothstep(w1,w1+pixel,star));
      line=max(line,1.-smoothstep(w1,w1+pixel,abs(r-.055)));
      float ring=glow[key];
      base=mix(base,vec3(.86,.53,.2),.8*line);
      mirror=.35*line;
      vec3 hue=mix(lampColor,ramp(fract(float(key)*.219+.06*swift)),.45);
      emit+=hue*ring*(2.4*line+.95*exp(-3.*r)+.26);
    }else if(top&&rim<.5&&min(plate.z,plate.w)>.9){
      // Paving.
      vec2 c=abs(fract(uv/.52)-.5)*.52;
      float gap=.26-max(c.x,c.y);
      float ink=(1.-smoothstep(.006,.006+1.2*pixel,gap))*(1.-smoothstep(.02,.06,pixel));
      vec2 k=floor(uv/.52);
      base*=(1.-.35*ink)*(.88+.2*hash21(k+3.));
      base=mix(base,tileB*.8+.1,.5*step(.5,mod(k.x+k.y,2.))*(1.-ink));
    }else if(top&&min(plate.z,plate.w)>.9){
      vec2 k=floor(uv/.52);
      vec2 c=abs(fract(uv/.52)-.5)*.52;
      float ink=(1.-smoothstep(.006,.006+1.2*pixel,.26-max(c.x,c.y)))*(1.-smoothstep(.02,.06,pixel));
      base*=(1.-.35*ink)*(.86+.22*hash21(k+3.));
    }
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
    emit+=c*tint*(1.-.84*lead)*on*lampPower;
    base=vec3(.05);gloss=.6;
  }else if(stuffIs==${stuff.leaf}){
    float own=sort.z;
    base=mix(vec3(.05,.13,.07),vec3(.2,.33,.1),own*plate.x);
    base=mix(base,tileA*.5,.25);
    base*=.45+.7*plate.x*plate.x;
    soft=.55;
  }else if(stuffIs==${stuff.water}){
    float s=plate.x;
    bool run=sort.y>.5;
    float white=step(1.5,sort.y);
    vec2 q=run?vec2(s*2.2-1.9*swift,(spot.x+spot.z)*3.7):spot.xz*3.;
    float a=noise(q*vec2(1.,2.1)),b=noise(q*vec2(2.7,4.3)+3.1);
    float streak=smoothstep(.55,.82,.6*a+.5*b);
    vec3 clear_=mix(seaPale,vec3(.08,.5,.66),.78);
    base=mix(mix(mix(seaDeep,clear_,.4),clear_,.35+.6*a),vec3(.8,.9,.95),.5*white*a);
    emit+=mix(skyLow,vec3(.75,.95,1.),.88)*(run?.34+.5*white:.08)*streak*(.8+.6*tone.z);
    bump=vec3(a-.5,0.,b-.5)*.8;
    gloss=1.4;mirror=.4;
  }else if(stuffIs==${stuff.dark}){
    base=vec3(.035,.03,.04);
    float c=noise(spot.xz*3.+spot.y*2.+.5*swift)*noise(spot.zx*4.-.4*swift);
    emit+=seaPale*.22*sq(c)*smoothstep(1.2,.1,site.y-level);
  }else if(stuffIs==${stuff.cloth}){
    ${crowd ? 'base=robes[int(person+.5)];' : 'base=tileB;'}
    float fold=.5+.5*sin(plate.x*tau*7.);
    base*=.72+.4*fold;
    base=mix(base,vec3(1.,.72,.34),.8*bell(30.*(plate.y-.07))+.6*bell(40.*(plate.y-.12)));
    soft=.25;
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
    // A glass marble with a flame of color wound up in it.
    vec3 o=normalize(plate.xyz);
    float back=sat(dot(n,v));
    vec3 tint=robes[int(person+.5)];
    float a=atan(o.y,o.x)+2.9*o.z;
    float ribbon=smoothstep(.35,.95,sin(2.*a)),thread=smoothstep(.86,.98,sin(6.*a+1.));
    base=tint*.12;
    emit+=tint*ribbon*(.35+1.1*back*back)*(.8+.6*tone.x);
    emit+=vec3(1.,.94,.82)*thread*back*.9;
    emit+=mix(tint,lampColor,.5)*(.16+1.5*pow(back,7.))*(.7+.5*tone.x);
    gloss=2.6;mirror=.12+.75*pow(1.-back,2.6);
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
  light+=mix(mix(seaPale,skyLow,.35)*.3,mix(skyDim,skyTop,.45)*.95+.05*skyLow,up)*open*(.92+.25*lightLevel.x);
  // Sunlight comes back from the stone around.
  light+=sunColor*stoneA*.1*open*(1.-up*.5);
  light+=lampColor*lampLight*lampPower*(.75+.34*lightLevel.y);
  vec3 carried=vec3(0.);
  float foot=0.;
  for(int i=0;i<6;i++){
    vec4 l=lantern[i];
    if(l.w<=0.)continue;
    vec3 d=l.xyz-site;
    float r2=dot(d,d);
    carried+=l.w*lanternTint*sat(.25+dot(d,n)/sqrt(r2+.001))*sq(sat(1.-r2/4.4))/(.09+r2);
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
  float low=exp(-1.15*max(0.,site.y-level));
  float drift_=.55+.6*noise(site.xz*.6+.11*swift);
  c=mix(c,mix(skyLow,seaPale,.35)*.85,.2*low*drift_);
  c+=lampColor*(1.-fresh)*fresh*1.1;
  if(remote>0.){
    float far=dot(aim-site,normalize(vec3(gaze.x,0.,gaze.z)));
    c=mix(c,skyAt(screenAt()),remote*smoothstep(2.,24.,far));
  }
  // High things fade in the reflection.
  float kept=mirrored>.5?exp(-.12*max(0.,site.y)):1.;
  gl_FragColor=vec4(c*kept,kept);
}
`;

export const seaFragment = /* glsl */ `
${airGLSL}
varying vec3 site;
uniform sampler2D mirrorImage;
uniform vec4 quay;
uniform vec3 aim;
uniform float splash,risen;
float edgeOf(vec2 p){
  vec2 c=.5*(quay.xy+quay.zw),h=.5*(quay.zw-quay.xy);
  vec2 d=abs(p-c)-h;
  return length(max(d,0.))+min(max(d.x,d.y),0.);
}
void main(){
  vec2 p=site.xz;
  vec2 xy=screenAt();
  float far=dot(aim-site,normalize(vec3(gaze.x,0.,gaze.z)));
  if(far>12.){
    gl_FragColor=vec4(skyAt(xy),1.);
    return;
  }
  // Ripples lie across the view.
  vec2 way=normalize(gaze.xz);
  vec2 g=vec2(dot(p,vec2(way.y,-way.x)),dot(p,way));
  vec4 q=fieldAt(neuralA,field3,8,p*.31+vec2(.05,-.03)*swift);
  float a=noise(g*vec2(.9,2.6)+vec2(.2,.34)*swift+.7*q.xy),b=noise(g*vec2(1.9,5.4)+vec2(-.31,.27)*swift+.4*q.zw);
  float c1=noise(g*vec2(4.2,13.)+vec2(.5,-.9)*swift);
  vec2 slope=vec2(a-.5,b-.5)*.8+(c1-.5)*.35;
  float d=edgeOf(p);
  // The beat runs out from the walls in rings.
  float ring=sin(7.5*d-3.4*swift)*exp(-.55*max(d,0.))*(.16+.75*mass.x+1.6*splash);
  slope+=ring*.55*normalize(p-.5*(quay.xy+quay.zw)+.001);
  vec2 uv=gl_FragCoord.xy*frame.xy*.5;
  vec4 image=texture2D(mirrorImage,uv+slope*vec2(.0052/frame.z,.0125));
  vec3 sky=mix(skyDim,skyLow,.3+.5*(a-.5))*.6;
  vec3 deep=mix(seaDeep,seaPale,sat(.14+.3*b*a+.4*exp(-1.1*max(d,0.))+.1*q.x));
  vec3 c=mix(deep,sky,.3+.3*slope.x);
  c=mix(c,image.rgb/max(image.a,.001)*vec3(.62,.74,.82)+deep*.12,.8*image.a);
  // Foam where it laps the stone, and a net of light over the shallows.
  float lap=bell(16.*(d-.05-.045*sin(5.*a+1.3*swift)));
  c+=mix(skyLow,vec3(1.),.5)*.38*lap*(.5+.9*c1)*risen;
  float net=bell(13.*(a-.5+.4*(b-.5)))*exp(-.8*max(d,0.));
  c+=seaPale*.4*net;
  // The glitter below the sun.
  float path=bell(1.25*(xy.x-disc.x)/disc.z)*smoothstep(-1.1,.3,xy.y);
  float spark=smoothstep(.6,.76,.55*c1+.45*noise(g*vec2(3.1,17.)-1.1*swift));
  c+=sunColor*spark*(.05+1.35*path)*(.75+.6*lightLevel.z)*(1.-.8*image.a);
  float mist=smoothstep(-1.,9.5,far+1.6*(q.y+a-.5));
  gl_FragColor=vec4(mist>0.?mix(c,skyAt(xy),mist):c,1.);
}
`;
