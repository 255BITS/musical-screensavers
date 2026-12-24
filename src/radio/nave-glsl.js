import { ARMS, AXIS, BAY, CROWN, HALF, HOOP, kinds, RING, RISE, SPRING, STAND } from './nave-stone.js';
import { floorGLSL, splashGLSL } from './nave-contact.js';
import { stageGLSL } from './stage.js';
import { castGLSL } from './nave-words.js';

const f = (x) => x.toFixed(3);
export const TILES = 6,
  COLUMNS = 18,
  HEAP = 14,
  // Candles in a bay: a chandelier, two heaps on the floor, two candelabra.
  CANDLES = RING + CROWN + 2 * HEAP + 2 * (ARMS + 1),
  SHEETS = 8;

// The space of the church. A place is given as in the plain nave: x across, y up,
// z toward us. bend() folds it into one petal of a wheel of naves. That is a picture of
// its own: it is never half bent, but spreads over the plain one from the great window.
// Light is worked out in the plain nave, so each petal is lit by its own candles.
export const spaceGLSL = /* glsl */ `
const float BAY=${f(BAY)},HALF=${f(HALF)},AXIS=${f(AXIS)},SPRING=${f(SPRING)},RISE=${f(RISE)};
const float DEEP=-8.5;  // the fire below
float hash1(float n){return fract(sin(n*12.9898+4.137)*43758.5453);}
uniform vec4 fold;      // 1 in the folded picture, petals, squeeze, twist per meter
uniform vec3 way;       // place within a bay, number of the first bay, distance to the wall
uniform vec4 bow;       // sag of the way ahead in x and y, open floor, heat below
uniform vec3 gap;       // where vault and walls have come down: middle ahead of us, half its length, how far
float broken(float z){return smoothstep(0.,5.,gap.y-abs(z+gap.x))*gap.z;}
// How far the floor has given way. The middle goes first.
float gives(float x,float key){return max(sat(bow.z*2.1-x*.12-.5*key),fold.x*1.2);}
// The first is the nave itself, the others open to both sides of it.
float petalOf(int i){float k=float(i);return k>fold.y*.5?k-fold.y:k;}
vec3 bend(vec3 p,float k,inout vec3 n,out vec3 eye){
  float d=max(-p.z,0.);
  vec2 q=vec2(p.x,p.y-AXIS);
  float r=max(length(q),1e-4),a=atan(q.x,q.y),s=mix(1.,fold.z,fold.x);
  float b=a*s+(k*tau/fold.y+fold.w*min(d,way.z))*fold.x;
  vec2 e=vec2(sin(b),cos(b)),e0=q/r;
  vec3 at=vec3(e*r+vec2(0.,AXIS)+bow.xy*d*d,p.z);
  // The eye as this stone sees it, turned back into the plain nave.
  vec3 v=cameraPosition-at;
  float vr=dot(v.xy,e),vt=dot(v.xy,vec2(e.y,-e.x));
  eye=vec3(e0*vr+vec2(e0.y,-e0.x)*vt,v.z);
  return at;
}
uniform float hoist;     // how high the chandeliers still hang
float hoopZ(float bay){return way.x-(bay-way.y+.5)*BAY;}
float hoopOn(float bay){return step(.3,hash1(bay*3.1+9.))*step(broken(hoopZ(bay)),.02);}
float hoopBig(float bay){return mix(1.05,1.75,step(.45,hash1(bay*7.7+1.)));}
float hoopLow(float bay){return mix(6.9+1.5*hash1(bay*5.3+2.),13.,max(hoist,fold.x));}
float standOn(float bay,float s){return step(.42,hash1(bay*2.9+s*13.3));}
const vec2 STAND=vec2(2.95,2.75);
`;

// The painted glass. Each tile is half a cell; the other half is its mirror image.
export const glassGLSL = /* glsl */ `
uniform sampler2D grit,glass;
vec4 pane(float tile,vec2 c,float lod){
  vec2 uv=vec2(clamp(abs(c.x),0.,1.)*62.+1.,clamp(c.y,0.,1.)*126.+1.);
  return textureLod(glass,vec2((uv.x+64.*tile)/${f(64 * TILES)},uv.y/128.),clamp(lod,0.,3.));
}
// Light through it: the colour of the glass, cut by crisp lead.
uniform vec3 tone_;    // of the light behind the glass
vec3 through(vec4 g,float soft){
  float w=clamp(soft,.012,.4);
  // Old pot metal glass is deeper than a photograph on white paper.
  vec3 c=pow(g.rgb,vec3(2.3));
  float low=min(c.r,min(c.g,c.b));
  c=max(c-.72*low,0.)*1.4;
  return c*tone_*smoothstep(.5-w*.5,.5+w,g.a);
}
// A window of two lights and a wheel, before panes of the network. q runs from the
// middle of the sill. The high ones are as they are, the ones in the aisles larger.
vec3 window(vec2 q,float spring,float tile,float soft,float lod,out float hole){
  float s=q.x<0.?0.:1.,one=abs(q.x)-.9,top=q.y-spring;
  float lights=max(max(abs(one)-.72,.3-q.y),length(vec2(abs(one)+.8,max(top,0.)))-1.52);
  vec2 o=q-vec2(0.,spring+1.45);
  float wheel=length(o)-.72;
  hole=min(lights,wheel);
  vec4 a=wheel<lights?pane(mod(tile+3.,${f(TILES)}),vec2(fract(atan(o.x,o.y)/tau*6.)*2.-1.,length(o)/.75),lod)
    :pane(mod(tile+s,${f(TILES)}),vec2(one/.75,fract(q.y/3.2)),lod);
  return through(a,max(fwidth(a.a)*1.4,soft))*smoothstep(soft,-soft,hole);
}
vec3 highWindow(vec2 at,float bay,float wing,float soft,float lod,out float hole){
  return window(vec2(at.x,at.y-10.),2.5,mod(bay*2.+(wing>0.?3.:0.),${f(TILES)}),soft,lod,hole);
}
vec3 lowWindow(vec2 at,float bay,float wing,float soft,float lod,out float hole){
  vec3 c=window(vec2(at.x,at.y-1.)/1.15,4.1,mod(bay*2.+(wing>0.?1.:4.),${f(TILES)}),soft,lod,hole);
  hole*=1.15;
  return c;
}
`;

// Light and air.
export const lightGLSL = /* glsl */ `
${floorGLSL}
uniform vec3 airs[4];   // haze, moon, flame, fire below
uniform vec3 roseTint;
uniform vec4 beat_;     // slow swells of bass, body, detail, all
uniform vec2 slant;     // the moonlight falls and drifts back this much for each meter across
uniform vec3 ray_;      // its colour
// Haze takes over with distance; the red lies on the floor, the window glows through it.
vec3 haze(vec3 c,float far,float y){
  float t=1.-exp(-far*.021-far*far*.00016);
  vec3 h=airs[0]*(.55+.45*smoothstep(-2.,16.,y))+airs[3]*bow.w*.085*exp(-max(y,0.)*.42);
  h+=roseTint*.075*smoothstep(8.,60.,far);
  c=mix(c,h,t);
  // Below the floor everything drowns in the light of the fire.
  float deep=1.-exp(min(0.,y+.3)*.9);
  // Smoke stands there: near stones are black before it, far ones are lost in it.
  vec3 smoke=airs[3]*vec3(.2,.13,.1)*bow.w*(.7+.6*beat_.x)*mix(1.1,.22,smoothstep(DEEP,0.,y));
  return mix(c*(1.-.5*deep),smoke,deep*(1.-exp(-far*.03)));
}
float candleOn(float bay,float s){return step(.16,hash1(bay*1.7+s*31.7));}
// The light of candles, fire and the great window on a stone in the plain nave.
vec3 lit(vec3 p,vec3 n,vec3 v,vec3 base,float gloss,float ao){
  float d=-p.z,u=(way.x-p.z)/BAY,bay=floor(u);
  vec3 flame=airs[2],sum=(airs[0]*(.5+.3*n.y)+airs[1]*(.05+.3*broken(p.z))*sat(.4+n.y-.4*n.x))*ao;
  float shine=0.;
  // The chandeliers.
  for(int i=0;i<2;i++){
    float b=bay+(i==0?0.:(fract(u)<.5?-1.:1.))+way.y;
    float on=hoopOn(b)*hoopBig(b);
    vec3 l=vec3(0.,hoopLow(b),hoopZ(b))-p;
    float r2=dot(l,l),w=dot(l/sqrt(r2),n);
    // A ring of lights is a soft one.
    sum+=flame*on*(6.4/(2.+r2*(1.+.03*r2)))*sat(.1+.9*w)*ao;
    shine+=on*pow(sat(dot(normalize(l/sqrt(r2)+v),n)),gloss)*18./(3.+r2);
  }
  // The heaps of candles at the foot of the nearest pier.
  float b=floor(u+.5),side=p.x<0.?-1.:1.,on=candleOn(b+way.y,side);
  vec3 heap=vec3(side*3.95,.75,way.x-b*BAY+.2);
  float home=heap.z;
  heap=ride(slab(slabOf(heap.xz)),heap);
  // Gone under with its slab, the fire it fell into lights the foot of the pier from where it stood.
  float lost=1.-smoothstep(DEEP+.8,DEEP+4.,heap.y);
  vec3 warm=mix(flame,mix(flame,airs[3]*1.6,.25),lost);
  vec3 l=mix(heap,vec3(side*3.95,.3,home),lost)-p;
  float r2=dot(l,l);
  float flick=.88+.12*sin(clock*2.3+b*5.+side)*sin(clock*1.7+b*2.);
  sum+=warm*on*flick*(3.6/(.35+r2*(1.+.05*r2)))*sat(.3+.7*dot(l/sqrt(r2),n))*mix(ao,1.,.3);
  shine+=on*pow(sat(dot(normalize(l/sqrt(r2)+v),n)),gloss)*3./(.5+r2);
  // The candelabrum between the piers.
  vec3 stand=vec3(side*STAND.x,STAND.y,way.x-(bay+.5)*BAY);
  home=stand.z;
  stand=ride(slab(slabOf(stand.xz)),stand);
  lost=1.-smoothstep(DEEP+.8,DEEP+4.,stand.y);
  warm=mix(flame,mix(flame,airs[3]*1.6,.25),lost);
  on=standOn(bay+way.y,side);
  l=mix(stand,vec3(side*STAND.x,1.2,home),lost)-p;
  r2=dot(l,l);
  sum+=warm*on*(1.75-flick)*(5./(.6+r2*(1.+.05*r2)))*sat(.25+.75*dot(l/sqrt(r2),n))*mix(ao,1.,.3);
  shine+=on*pow(sat(dot(normalize(l/sqrt(r2)+v),n)),gloss)*5./(.8+r2);
  // What burns below the floor.
  sum+=airs[3]*bow.w*(.12+sat(.45-.55*n.y))*(exp(-max(p.y,0.)*.42)*.75+2.4*exp(-max(p.y-DEEP,0.)*.5))*mix(1.,ao,.6);
  // The great window ahead.
  vec3 rose=normalize(vec3(-p.x*.6,9.-p.y,-24.));
  sum+=roseTint*(.16+2.6*exp(-(way.z-d)*.045))*sat(dot(n,rose)+.12)*ao;
  return base*sum+flame*shine*.05*ao;
}
// Whether a line of light gets through the arches between nave and aisle.
float archway(vec2 zy){
  float x=abs(3.-6.*fract((way.x-zy.x)/BAY));
  float d=zy.y>5.4?length(vec2(x+1.48,zy.y-5.4))-3.7:x-2.22;
  return smoothstep(.14,-.14,d);
}
// Moonlight through the windows on the left: it carries the picture of the glass
// across the nave and lays it on whatever stands there.
vec3 beams(vec3 p,vec3 n,float ao){
  float facing=sat(1.25*dot(n,normalize(vec3(-1.,slant))));
  vec3 sum=vec3(0.);
  if(facing<=0.||fold.x>.5)return sum;
  float hole;
  float near=log2(length(fwidth(p))*60.+.001);
  float k=p.x+HALF+.6;
  if(k>.35){
    vec2 h=p.zy+k*slant.yx;
    float u=(way.x-h.x)/BAY,b=broken(h.x);
    vec3 c=highWindow(vec2(3.-6.*fract(u),h.y),floor(u)+way.y,-1.,.04+.011*k,max(near,.09*k),hole);
    // Where the wall is gone the moon comes in as it is.
    sum+=mix(c,vec3(.2,.24,.32)*smoothstep(10.,12.,h.y),b)*smoothstep(.35,.6,k);
  }
  k=p.x+10.4;
  vec2 h=p.zy+k*slant.yx;
  if(k>.2&&h.y>.5&&h.y<9.){
    float u=(way.x-h.x)/BAY;
    vec3 c=lowWindow(vec2(3.-6.*fract(u),h.y),floor(u)+way.y,-1.,.04+.011*k,max(near,.09*k),hole);
    if(p.x>-5.2)c*=archway(p.zy+(p.x+5.3)*slant.yx);
    if(p.x>5.4)c*=archway(p.zy+(p.x-5.3)*slant.yx);
    sum+=c;
  }
  return sum*ray_*facing*mix(ao,1.,.3);
}
// Bumps without a tangent: the light moves as the height does.
vec3 rough(vec3 n,vec3 p,float h,float k){
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 r1=cross(dy,n),r2=cross(n,dx);
  float det=dot(dx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
  return normalize(abs(det)*n-k*g+1e-9*n);
}
`;

const varyings = /* glsl */ `
varying vec3 own,face,eyeward,stone;
varying float far,tall;
flat varying float kind,bay,wing,twin;  // twin: a copy of the nave, there only in the fold
`;

// Stone, from this copy of the nave on.
export const bayVertex = (first) => /* glsl */ `
${stageGLSL}
${spaceGLSL}
attribute vec4 mark;
uniform float bays;
${varyings}
void main(){
  int m=int(bays),i=gl_InstanceID+2*m*${first};
  float n=float((i/2)%m),s=(i&1)==0?1.:-1.,k=petalOf(i/(2*m));
  vec3 p=position;
  if(mark.w>4.5&&mark.w<5.5)p.x=min(p.x,mix(10.4,6.1,fold.x));
  if(p.y<0.)p.y*=1.-fold.x;
  p.x*=s;face=normal;face.x*=s;
  p.z+=way.x-n*BAY;
  own=p;kind=floor(mark.w+.5);bay=n+floor(way.y+.5);wing=s;
  stone=mark.xyz;twin=abs(k)>.5?1.:0.;
  vec3 q=bend(p,k,face,eyeward);
  far=length(q-cameraPosition);tall=p.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
`;

export const bayFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
${varyings}
uniform vec2 bloomed;  // how far the glass has grown over the vault, swell
void main(){
  float d=-own.z,petal=fold.x;
  if(d>way.z+.2)discard;
  int k=int(kind+.5);
  vec3 n=normalize(face),v=normalize(eyeward);
  vec2 at=stone.xy;
  float ao=stone.z,wear=hash1(bay*2.3+wing*.7),detail=1.-smoothstep(14.,46.,far);
  vec4 g=texture2D(grit,at*.13+wear),g2=texture2D(grit,at*.53+.37);
  if(petal>.5&&at.y<-.62)discard;
  // The ruin: the vault is down but for the arches across, and the left wall with it.
  float gone=broken(own.z),torn=0.;
  if(gone>0.&&own.y>9.8){
    float bite=texture2D(grit,vec2(own.z-way.x-way.y*BAY,own.y+.8*own.x)*.057).r*.8+.2*g2.r;
    float across=abs(fract((own.z-way.x)/BAY+.5)-.5)*BAY;
    float edge=k==${kinds.web}?1.-1.9*gone+.85*bite:k==${kinds.rib}&&own.y>11.2&&across>.5?1.25-1.9*gone+.5*bite
      :k==${kinds.pier}||k==${kinds.rib}&&across<=.5?1.:(mix(19.,(wing<0.?9.6:15.2)+3.2*bite,gone)-own.y)*.4;
    if(edge<0.)discard;
    torn=gone*smoothstep(.22,0.,edge);
  }
  float h=.6*g.r+.4*g2.r*detail;
  // Grey stone, black with soot in its hollows and high up, pale where it is worn.
  vec3 base=mix(vec3(.12,.118,.125),vec3(.31,.285,.255),smoothstep(.25,.8,g.b))*(.3+1.1*h);
  base*=mix(1.,.42,smoothstep(.42,.75,g.g)*smoothstep(1.,.3,ao+.2*g.r));
  if(k==${kinds.glass}){
    float hole;
    vec3 c=highWindow(at,bay,wing,fwidth(at.y)+.01,log2(length(fwidth(at))*56.),hole);
    float lum=wing<0.?1.25:.6;
    vec3 rim=base*airs[0]*1.2+ray_*.03*smoothstep(.12,0.,hole)*lum;
    vec3 col=mix(rim,c*(ray_*.4+.25)*lum,smoothstep(.0,-.02,hole));
    gl_FragColor=vec4(haze(col,far,tall),1.);
    return;
  }
  if(k==${kinds.wall}||k==${kinds.aisle}){
    // Courses of cut stone.
    vec2 q=at/vec2(1.05,.52);
    float row=floor(q.y);
    q.x+=.5*mod(row,2.)+.23*hash1(row+bay);
    vec2 e=abs(fract(q)-.5);
    float joint=min((.5-e.x)*1.05,(.5-e.y)*.52),one=hash21(floor(q)+bay);
    float line=smoothstep(.0,.035,joint+.012*(g2.r-.5));
    base*=mix(.35,1.,line)*(.72+.5*one);
    h+=.22*line+.2*one;
  }
  float bloom=0.;
  vec3 glow=vec3(0.);
  if(k==${kinds.aisle}&&petal<.5&&at.y>.8&&at.y<8.7){
    // The great windows of the aisles.
    float hole;
    vec3 c=lowWindow(at,bay,wing,fwidth(at.y)+.01,log2(length(fwidth(at))*48.),hole);
    bloom=smoothstep(.0,-.03,hole);
    float lum=wing<0.?1.5:.75;
    glow=c*(ray_*.4+.25)*lum+ray_*.05*smoothstep(.2,0.,hole)*lum*(1.-bloom);
    base*=mix(1.,.5,smoothstep(.3,.1,hole));
    bloom=max(bloom,.6*smoothstep(.12,.0,hole));
  }
  if((k==${kinds.wall}||k==${kinds.aisle})&&petal>.5){
    // In the fold the walls are windows too.
    bloom=1.;
    vec2 q=vec2(abs(fract(at.x/3.)*2.-1.),at.y*.34);
    vec4 a=pane(mod(bay+(wing>0.?1.:4.),${f(TILES)}),vec2(q.x,abs(fract(q.y*.5)*2.-1.)),log2(length(fwidth(at))*40.));
    glow=through(a,fwidth(a.a)*1.4)*(1.1+.9*bloomed.y)*bloom;
  }
  if(k==${kinds.web}){
    float line=smoothstep(0.,.05,abs(fract(at.y*1.6)-.5));
    // Some of the shells have a hole. The edge follows the grit.
    float ruin=hash1(bay*4.1+wing*2.7);
    float hole=smoothstep(.62,.9,ruin)*(1.-bloomed.x);
    float bite=texture2D(grit,own.xz*.045+vec2(0.,(bay*BAY+way.x)*.045)).r*.75+.25*g2.r;
    if(bite<hole*.72)discard;
    base*=mix(.7,1.,line);h+=.3*line;
    base*=smoothstep(hole*.72,hole*.72+.03,bite)*.6+.4;
    // Lead and glass grow over the stone.
    float grow=bloomed.x*1.5-.5*(1.-clamp(d/way.z,0.,1.))-.35*g.r;
    bloom=smoothstep(0.,.12,grow)*(1.-gone);
    if(bloom>0.){
      vec4 a=pane(mod(bay+(wing>0.?0.:2.),${f(TILES)}),vec2(abs(fract(own.x*.2)*2.-1.),abs(fract((way.x-own.z)/BAY*2.)*2.-1.)),log2(length(fwidth(own))*42.));
      vec3 c=through(a,fwidth(a.a)*1.4);
      glow=c*(1.5+1.1*bloomed.y)*bloom;
    }
  }
  if(k==${kinds.pier}){
    // Drums of stone on one another, with a line of old mortar.
    float drum=at.y/.74+.5*hash1(bay+wing),line=smoothstep(0.,.02,(.5-abs(fract(drum)-.5))*.74+.012*(g2.r-.5));
    base*=mix(.35,1.,line)*(.7+.5*hash1(floor(drum)+bay*7.));h+=.2*line;
  }
  n=rough(n,own,h,.12*detail*(1.-petal));
  base*=mix(1.,.3,petal);
  base*=1.-.35*smoothstep(3.,0.,tall)*g.g;
  // The copies have only the light of the window. Their own candles are far too many.
  vec3 c=twin>.5?base*ao*(airs[0]*.8+roseTint*(.35+.8*sat(-n.z))+airs[2]*.05):lit(own,n,v,base,28.,ao)+base*beams(own,n,ao);
  // Nothing is in the hoods.
  if(k==${kinds.saint})c*=smoothstep(.5,.95,ao);
  // Edges take the light of the window behind them.
  float rim=pow(1.-sat(dot(n,v)),4.);
  c+=roseTint*rim*(.13+.5*petal)*ao*ao+ray_*torn*.12;
  c=mix(c,glow+c*.25,bloom);
  gl_FragColor=vec4(haze(c,far,tall),1.);
}
`;

export const ironVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
attribute vec4 mark;
uniform float bays;
${varyings}
void main(){
  int i=gl_InstanceID,m=int(bays);
  float n=float(i%m),k=petalOf(i/m);
  bay=n+floor(way.y+.5);
  vec3 p=position;
  float z=way.x-(n+.5)*BAY,low=hoopLow(bay),big=hoopBig(bay);
  float swing=.05*sin(clock*.7+bay*2.)*(1.+2.*mass.x);
  p*=big;
  p.y=min(p.y,16.6-low);
  p.x+=swing*(p.y-(16.6-low))*.5;
  p.y+=low;p.z+=z;
  own=p;face=normal;kind=6.;wing=1.;twin=0.;stone=mark.xyz;
  vec3 q=bend(p,k,face,eyeward);
  far=length(q-cameraPosition);tall=p.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(hoopOn(bay)<.5)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const standVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${floorGLSL}
attribute vec4 mark;
uniform float bays;
${varyings}
void main(){
  float n=float(gl_InstanceID/2);
  wing=(gl_InstanceID&1)==0?1.:-1.;
  bay=n+floor(way.y+.5);
  vec3 foot=vec3(wing*STAND.x,0.,way.x-(n+.5)*BAY),p=position;
  Slab s=slab(slabOf(foot.xz));
  vec4 j=jolt(foot,s.key);
  // It rides its slab. It is heavy: a swell under it only rocks it.
  p.xz+=j.yz*.07*p.y;
  own=ride(s,p+foot);
  face=carried(s,normal);kind=6.;twin=0.;stone=mark.xyz;tall=own.y;
  vec3 q=bend(own,0.,face,eyeward);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(standOn(bay,wing)<.5)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const ironFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
${varyings}
void main(){
  if(-own.z>way.z)discard;
  vec3 n=normalize(face),v=normalize(eyeward);
  vec4 g=texture2D(grit,stone.xy*1.3);
  // The chains are worn bright, and take the candles under them.
  float chain=step(1.5,stone.z);
  vec3 c=lit(own,n,v,mix(vec3(.045,.04,.04),vec3(.2,.14,.09),chain)+vec3(.05,.022,.01)*g.b,mix(18.,6.,chain),1.);
  c+=chain*airs[2]*(.035+.22*pow(1.-sat(abs(dot(n,v))),2.));
  gl_FragColor=vec4(haze(c,far,tall),1.);
}
`;

// Where candle number i of a bay stands, how tall and how thick. The first twelve ride on the hoop.
const candleGLSL = /* glsl */ `
${floorGLSL}
uniform float bays;
uniform vec4 flight;   // the flames leave their candles: on, how far, turn, how near
const int RING=${RING},HUNG=${RING + CROWN},HEAP=${HEAP},FLOOR=${RING + CROWN + 2 * HEAP},ARMS=${ARMS},EACH=${CANDLES};
float candleOn_(float b,float s){return step(.16,hash1(b*1.7+s*31.7));}
// p, size: the candle before it is moved; foot: what it stands on, if anything.
bool candle(int id,out vec3 p,out vec2 size,out float key,out float k,out vec3 foot){
  int m=int(bays),j=id%EACH,i=(id/EACH)%m;
  float n=float(i),b=n+floor(way.y+.5);
  key=hash1(float(j)*7.31+b*3.77);
  k=petalOf(id/(EACH*m));
  float z=way.x-n*BAY,s=1.;
  foot=vec3(0.,-1.,0.);  // hung
  // The copies have only what hangs from their vaults.
  bool gone=abs(k)>.5;
  if(j<HUNG){
    bool crown=j>=RING;
    float a=crown?float(j-RING)/${f(CROWN)}*tau:(float(j)+.5)/${f(RING)}*tau,r=(crown?${f(HOOP * 0.52)}:${f(HOOP + 0.025)})*hoopBig(b);
    float low=hoopLow(b),swing=.05*sin(clock*.7+b*2.)*(1.+2.*mass.x);
    p=vec3(r*cos(a)+swing*(low-16.6)*.5,low+(crown?.86:.18)*hoopBig(b),z-.5*BAY+r*sin(a));
    size=vec2(.036,.12+.14*key);
    return hoopOn(b)>.5;
  }
  if(j<FLOOR){
    int q=(j-HUNG)%HEAP;
    s=j<HUNG+HEAP?1.:-1.;
    float a=float(q)*2.399+b*1.7,r=.12+.2*sqrt(float(q));
    p=vec3(s*(3.98-.42*r*cos(a)-.12),0.,z+.1+1.05*r*sin(a));
    foot=p;
    size=vec2(.045+.04*hash1(key*91.),.1+.42*key*key*(1.3-r));
    return candleOn_(b,s)>.5&&!gone;
  }
  int q=(j-FLOOR)%(ARMS+1);
  s=j<FLOOR+ARMS+1?1.:-1.;
  float a=(float(q)+.5)/${f(ARMS)}*tau,r=q==ARMS?0.:${f(STAND)};
  p=vec3(s*STAND.x+r*cos(a),q==ARMS?2.69:2.25,z-.5*BAY+r*sin(a));
  foot=vec3(s*STAND.x,0.,z-.5*BAY);
  size=vec2(.038,.16+.16*key);
  return standOn(b,s)>.5&&!gone;
}
`;
export const waxVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${candleGLSL}
varying vec3 own,face,eyeward;varying float far,up;
void main(){
  vec3 p,foot;vec2 size;float key,k;
  bool on=candle(gl_InstanceID,p,size,key,k,foot);
  up=position.y;
  face=vec3(normal.x,normal.y,normal.z);
  float lump=1.+.2*sin(position.y*9.+key*40.+atan(position.x,position.z)*3.);
  p+=vec3(position.x*size.x*lump,position.y*size.y,position.z*size.x*lump);
  if(foot.y>-.5){
    Slab s=slab(slabOf(foot.xz));
    vec4 j=jolt(foot,s.key);
    // On a stand they go with the stand; on the floor each hops and rocks for itself.
    bool heap=abs(foot.x)>3.5;
    p.xz+=j.yz*(heap?2.4:.07)*(p.y-foot.y);
    p.y+=heap?j.x*.8:0.;
    p=ride(s,p);
    face=carried(s,face);
  }
  own=p;
  vec3 q=bend(p,k,face,eyeward);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(!on||-p.z>way.z)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const waxFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
varying vec3 own,face,eyeward;varying float far,up;
void main(){
  vec3 n=normalize(face),v=normalize(eyeward);
  vec3 c=lit(own,n,v,vec3(.42,.36,.27),30.,1.);
  // The flame shines down into the wax.
  c+=airs[2]*vec3(1.,.55,.3)*(.05+.9*up*up*up);
  gl_FragColor=vec4(haze(c,far,own.y),1.);
}
`;
export const flameVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${candleGLSL}
varying vec2 st;varying float far,key_,near;varying vec3 tint;
uniform vec3 airs[4];
void main(){
  vec3 p,foot,eye,n=vec3(0.),axis=vec3(0.,.15,0.);vec2 size;float key,k,burn=1.,gutter=0.;
  bool on=candle(gl_InstanceID,p,size,key,k,foot);
  st=position.xy;key_=key;
  p.y+=size.y+.05;
  if(foot.y>-.5){
    Slab s=slab(slabOf(foot.xz));
    vec4 j=jolt(foot,s.key);
    bool heap=abs(foot.x)>3.5;
    vec2 lean=j.yz*(heap?2.4:.07);
    p.xz+=lean*(p.y-.05-foot.y);
    p.y+=heap?j.x*.8:0.;
    p=ride(s,p);
    // In the draught of a swell the flame lies over, wavers and nearly goes out. Falling, it streams
    // upward; near the fire it flares and is gone.
    gutter=sat(j.w*1.1);
    float blow=gutter*sign(foot.x)*(.14+.03*sin(clock*19.+key*40.));
    axis=vec3(blow-lean.x*.2,.15,-lean.y*.2)+vec3(0.,.12*sat(s.open*3.),0.);
    float high=p.y-DEEP;
    burn=smoothstep(.5,2.2,high)*(1.+1.2*exp(-sq((high-2.4)*.9))*sat(s.open*4.))*(1.-.15*gutter);
  }
  vec3 q=bend(p,k,n,eye),n1=n,tip=bend(p+axis,k,n1,eye)-q;
  far=length(q-cameraPosition);
  float d=-p.z;
  float go=flight.x*smoothstep(0.,1.,flight.y*1.4-.4*key-.2*d/60.);
  // On its own it joins a wheel before the window, which comes to us and turns around us.
  float a=key*tau*3.+flight.z*(1.2-.5*fract(key*17.)),r=2.2+4.2*fract(key*17.);
  vec3 wheel=vec3(r*cos(a),r*sin(a)+AXIS,-min(way.z-3.,34.)-2.*sin(a*2.+key*9.));
  // Near us it is drawn out into five strands that wind around our way.
  float along=fract(key*53.);
  a=floor(key*5.)/5.*tau+along*4.2+flight.z*.9+.16*sin(key*70.);r=2.5+.5*sin(key*41.)+1.1*along;
  wheel=mix(wheel,vec3(cameraPosition.x*(1.-along)+r*cos(a),r*sin(a)+mix(cameraPosition.y+.5,AXIS-2.,along),-2.6-19.*along),flight.w);
  float up=go*(1.-go);
  q=mix(q,wheel,go)+vec3(sin(key*40.+clock)*2.,3.,0.)*up;
  tint=airs[2];
  vec4 e=viewMatrix*vec4(q,1.);
  near=smoothstep(.5,2.,-e.z);
  float grow=.34*(1.+.6*go)*(size.x>.05?1.15:1.)*mix(burn,1.,go);
  vec2 up_=mix((viewMatrix*vec4(tip,0.)).xy,vec2(0.,.15),go);
  up_=length(up_)>.01?normalize(up_):vec2(0.,1.);
  // The drop's round end lies a tenth below the middle of its card: that end stays on the wick.
  float draw=1.+.3*gutter*(1.-go);
  e.xy+=(vec2(up_.y,-up_.x)*st.x*(1.-.2*gutter)+up_*st.y*draw+(up_*draw-vec2(0.,1.))*.1*(draw>1.?1.:0.))*grow;
  gl_Position=projectionMatrix*e;
  if(!on||d>way.z||d<-1.)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const flameFragment = /* glsl */ `
${stageGLSL}
varying vec2 st;varying float far,key_,near;varying vec3 tint;
void main(){
  float t=clock*(2.1+key_)+key_*50.;
  vec2 q=st*vec2(5.6,3.9);
  q.x+=.16*(q.y+.5)*sin(t*1.7)+.05*sin(t*4.+q.y*3.);
  float y=q.y+.42;
  // A drop: round below, drawn to a point.
  float wide=.36*sqrt(sat(y*2.2+.1))*pow(sat(1.05-y/(1.02+.1*sin(t))),.8);
  float body=smoothstep(.16,-.1,abs(q.x)-wide)*step(-.05,y);
  body*=smoothstep(1.06,.8,y);
  float core=body*(1.-.55*smoothstep(.35,0.,y));
  float r=length(st);
  vec3 c=mix(vec3(1.,.42,.09),vec3(1.,.86,.55),core)*core*3.2+vec3(.1,.16,.5)*body*smoothstep(.22,0.,y);
  c+=tint*(.16*exp(-r*r*14.)+.075*exp(-r*r*3.5))*smoothstep(1.,.7,r);
  gl_FragColor=vec4(c*near*exp(-far*.017),1.);
}
`;

// The floor: slabs that the bass lifts, and that part over the fire below.
export const slabVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${floorGLSL}
uniform float bays;
varying vec3 own,face,eyeward;varying float far;varying vec3 loc;
flat varying float key;
void main(){
  int i=gl_InstanceID;
  Slab s=slab(vec2(float(i%${COLUMNS}),float(i/${COLUMNS})));
  key=s.key;
  loc=position*vec3(SX-.035,.5,SZ-.035);
  vec3 p=carried(s,loc)+s.to;
  own=p;face=carried(s,normal);
  vec3 q=bend(p,0.,face,eyeward);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
`;
export const slabFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
${castGLSL}
varying vec3 own,face,eyeward;varying float far;varying vec3 loc;
flat varying float key;
void main(){
  float d=-own.z;
  if(d>way.z)discard;
  vec3 n=normalize(face),v=normalize(eyeward);
  vec2 at=loc.xz*(key<.5?1.:-1.)+key*17.;
  vec4 g=texture2D(grit,at*.22),g2=texture2D(grit,at*.9);
  float detail=1.-smoothstep(9.,34.,far);
  float h=.55*g.r+.45*g2.r;
  vec3 base=mix(vec3(.085,.08,.085),vec3(.2,.175,.155),g.b)*(.5+.8*h)*(.75+.5*key)*(n.y>.6?1.:mix(.25,1.5,g2.g*g2.r*2.));
  vec3 m=rough(n,own,h,.03*detail);
  // The title is cut into it: a dark floor to the groove and one thin lit lip of
  // stone, the same from the first letter to the last. The stones about it lie
  // in calmer light while it is read.
  float lip,calm_=hushed(vec2(own.x,-own.z));
  float cutIn=carved(vec2(own.x,-own.z),step(.6,n.y)*step(.2,loc.y),lip);
  vec3 c=lit(own,m,v,base,70.,1.)+(base*2.+.1)*beams(own,m,1.);
  if(calm_>0.){
    float l=dot(c,vec3(.3,.6,.1));
    c=mix(c,mix(c,vec3(l),.5)*clamp(.125/max(l,.001),.35,3.4),.9*calm_);
  }
  c=mix(c,vec3(.0022,.0016,.003),cutIn);
  c=mix(c,vec3(.62,.5,.46),lip);
  // It is damp: the window and the candles lie in it as long streaks.
  if(n.y>.6){
    float wet=smoothstep(.62,.3,g.r+.25*(g2.g-.5))*(1.-.9*cutIn)*(1.-.7*calm_);
    vec3 r=reflect(-v,normalize(mix(vec3(0.,1.,0.),m,.35+.3*(1.-wet))));
    float fres=.05+.95*pow(1.-sat(dot(v,n)),5.);
    float t=(way.z-d)/max(.02,-r.z);
    vec2 hit=own.xy+r.xy*t;
    vec2 q=(hit-vec2(0.,AXIS))/vec2(7.5,9.);
    c+=roseTint*exp(-dot(q,q)*1.3)*fres*mix(.5,1.7,wet)*(1.-.8*calm_)*(1.-cutIn);
    // The windows of the aisles, upside down.
    float side=r.x<0.?-1.:1.,hole;
    t=(side*10.4-own.x)/(abs(r.x)<.02?side*.02:r.x);
    vec2 h=own.zy+r.zy*t;
    if(h.y<9.&&abs(own.x)<5.){
      float u=(way.x-h.x)/BAY;
      c+=lowWindow(vec2(3.-6.*fract(u),h.y),floor(u)+way.y,side,.12,1.5,hole)*(ray_*.4+.25)
        *archway(own.zy+r.zy*t*(side*5.3-own.x)/(side*10.4-own.x))*(fres+.1)*wet*(side<0.?1.6:.8);
    }
    // Fires of the hoops.
    float bay=floor((way.x-own.z)/BAY+.6);
    for(int i=0;i<2;i++){
      float b=bay+float(i);
      vec3 s=vec3(0.,hoopLow(b+way.y),hoopZ(b+way.y))-own;
      float w=max(0.,dot(normalize(s),r));
      c+=airs[2]*hoopOn(b+way.y)*(pow(w,90.)*2.4+pow(w,12.)*.12)*mix(.12,1.,wet)*(.25+fres*2.);
    }
  }
  // Red hot from below.
  float edge=max(abs(loc.x)/.61,abs(loc.z)/.585);
  float hot=bow.w*(n.y>.6&&loc.y>.2?.4*smoothstep(.95,1.,edge):(.03+.3*pow(g2.r,4.))*sq(smoothstep(.2,-.27,loc.y)))*(1.-.7*smoothstep(0.,-6.,own.y));
  c+=airs[3]*hot;
  // It goes into the fire: the heat climbs over it from below.
  float near=sq(sat(1.-(own.y-DEEP)/4.5));
  c+=(airs[3]*(1.3+2.5*pow(g2.r,3.))+vec3(.35,.1,0.))*near*bow.w;
  // Its edges catch first, and it goes in ringed with fire.
  c+=vec3(2.4,1.1,.25)*near*smoothstep(.72,.98,edge)*bow.w;
  gl_FragColor=vec4(haze(c,far,own.y),1.);
}
`;

// A river of fire runs below the church, toward the window.
export const lavaVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
varying vec3 own;varying float far;
void main(){
  float d=uv.y*uv.y*(way.z+1.);
  own=vec3((uv.x-.5)*23.,DEEP,2.-d);
  vec3 q=own+vec3(bow.xy*d*d,0.);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
`;
export const lavaFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
uniform float trekked;
${splashGLSL}
varying vec3 own;varying float far;
void main(){
  // It drifts slower than we walk, and quicker in the middle.
  vec2 p=vec2(own.x,own.z-trekked-clock*(.5-.02*abs(own.x)))/vec2(23.,26.);
  vec4 a=texture2D(grit,p*.9),b=texture2D(grit,p*2.3+(a.rg-.5)*.22+vec2(0.,.01*clock));
  vec4 e=texture2D(grit,p*6.1+(b.rg-.5)*.16);
  // Plates of crust, with fire where they part.
  float v=.6*b.r+.4*e.r,vein=1.-abs(2.*v-1.);
  float crack=pow(vein,14.),thin=pow(1.-abs(2.*e.g-1.),16.)*smoothstep(.35,.7,a.g);
  float pool=smoothstep(.56,.74,.7*a.r+.3*b.g);
  float hot=clamp(crack*1.1+thin*.5+pool*(.55+.5*e.r),0.,1.6)*(.8+.6*beat_.x);
  vec3 fire=airs[3];
  vec3 c=fire*.035*(.4+e.b)+fire*hot*.95+vec3(1.,.5,.12)*hot*hot*hot*.8;
  // Slabs go in: the cracks under each one quicken; a few strike hard, with a burst and a ring.
  vec4 hit=splashes(own);
  c*=1.+.5*hit.w;
  // The ring is the fire's own stuff: a dark red swell behind a lip of crust, torn where it is cold.
  c=mix(c,vec3(.07,.004,.001),.85*hit.z);
  c+=vec3(1.,.6,.22)*min(hit.x,1.)*1.8+vec3(1.,.42,.05)*hit.y*(.35+sat(2.6*b.r*e.r+crack))*1.7;
  c*=bow.w;
  gl_FragColor=vec4(mix(c,(airs[0]*.5+fire*.12)*bow.w,1.-exp(-far*.014)),1.);
}
`;

// The wheel of glass. Rings are born in its middle and grow outward without end.
export const roseGLSL = /* glsl */ `
uniform vec4 wheel;    // zoom, turn, swell, glow
const float GROW=.62,CELLS=12.;
float ogive(vec2 p,vec2 b){
  // Two arcs that meet in a point at the top, a round foot.
  p.x=abs(p.x);
  float r=b.x*2.6,y=p.y;
  float arc=length(vec2(p.x+r-b.x,max(y,0.)))-r;
  return y>0.?arc:max(length(vec2(p.x,y))-b.x,-1.);
}
// x: distance to glass, y: which pane, zw: place in it
vec4 cell(vec2 q,out float ring,out float ln){
  float r=max(length(q),1e-4);
  ln=log(r)/GROW-wheel.x;
  ring=floor(ln);
  float v=fract(ln),odd=mod(ring,2.);
  float a=atan(q.x,q.y)/tau*CELLS+(odd>.5?-1.:1.)*wheel.y+.5*odd;
  float n=floor(a),u=fract(a)-.5;
  vec2 p=vec2(u*tau/CELLS,(v-.5)*GROW);
  float s;vec2 at;
  if(odd<.5){
    s=ogive(p-vec2(0.,.02),vec2(.205,.3));
    s=max(s,-p.y-.27);
    at=vec2(p.x/.21,(p.y+.28)/.57);
  }else{
    float k=.115;
    vec2 c=abs(p)-vec2(.0);
    float lobes=min(length(vec2(c.x-.1,p.y))-.115,length(vec2(p.x,c.y-.1))-.115);
    s=min(lobes,length(p)-.14);
    at=vec2(atan(p.x,p.y)/pi*2.,length(p)/.22);
    at.x=abs(fract(at.x)*2.-1.);
  }
  // Small eyes between them.
  vec2 e=vec2(.5-abs(u),0.)*tau/CELLS;
  float eye1=length(vec2(e.x,(v-(odd<.5?.86:.5))*GROW))-(odd<.5?.062:.05);
  if(eye1<s){s=eye1;at=vec2(.5+.5*e.x/.06,.5+.5*(v-.5));}
  return vec4(s,mod(ring*2.+(odd<.5?0.:1.)+60.,${f(TILES)}),at);
}
// q runs to 1 at the rim. Returns light; a is 0 where the stone is.
vec3 roseAt(vec2 q,out float relief,out float open){
  float ring,ln;
  vec4 s=cell(q,ring,ln);
  float r=length(q),w=max(fwidth(ln)*GROW*1.2,.002);
  w=min(w,.2);
  open=smoothstep(w,-w,s.x);
  float lod=log2(max(fwidth(ln),1e-4)*GROW*220.);
  vec4 g=pane(s.y,s.zw,lod);
  float soft=clamp(w*9.,.02,.5);
  vec3 c=through(g,soft);
  c*=1.+.5*exp(-r*r*7.);
  relief=smoothstep(.07,.0,s.x);
  return c*open;
}
`;
export const wallVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
varying vec2 st;varying float far;
void main(){
  float d=way.z;
  st=vec2(position.x*24.,position.y*30.-12.);
  vec3 p=vec3(st+vec2(0.,AXIS)+bow.xy*d*d,-d);
  far=length(p-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const wallFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
${roseGLSL}
varying vec2 st;varying float far;
void main(){
  const float SIZE=6.6;
  vec2 q=st/SIZE;
  float r=length(q),y=st.y+AXIS,x=abs(st.x);
  // Outside, the wall ends in a gable between two turrets.
  if(fold.x>.5?r>1.13:y>max(20.5-1.25*x,x>6.&&x<8.2?25.-3.*abs(x-7.1):(x<11.?10.:4.)))discard;
  float relief,open;
  vec3 c=vec3(0.);
  vec4 g=texture2D(grit,st*.12);
  vec3 stone_=mix(vec3(.1,.09,.085),vec3(.2,.18,.16),g.b)*(.5+.7*g.r);
  vec3 dimly=airs[0]*.5+roseTint*.10;
  float glow=.55*sat(1.2-r);
  if(r<1.){
    vec3 l=roseAt(q,relief,open);
    c=l*wheel.w*1.5;
    // Stone bars, lit around their edges by the glass beside them.
    c+=(1.-open)*stone_*(dimly+roseTint*1.1*relief);
    c=mix(c,roseTint*3.,exp(-r*r*160.));
    c*=smoothstep(1.,.985,r)*.96+.04;
  }else{
    float rim=bell((r-1.045)*24.)+.6*bell((r-1.12)*40.);
    c=stone_*(dimly*(.7+1.6*rim));
  }
  if(y<0.&&bow.w>.12){
    // Below the floor a gate stands open. Fire falls through it into the river.
    float up=y+5.4,gate=up>0.?length(vec2(x+4.4,up))-8.4:x-4.;
    float roll=bell((gate-.35)*4.)+.7*bell((gate-.95)*4.)+.5*bell((gate-1.5)*5.);
    vec2 p=vec2(st.x,y*.16+.42*clock+.03*x*x);
    float a=texture2D(grit,p*vec2(.11,.5)).r,b=texture2D(grit,p*vec2(.31,1.1)+vec2(.06*a,.21*clock)).g;
    float thread=.55*a+.45*b,foot=smoothstep(1.8,0.,y-DEEP);
    float hot=.95*smoothstep(.4,.74,thread+.1*smoothstep(4.,0.,x))+.8*foot*(.5+.7*b);
    vec3 fire=airs[3]*(.12+1.2*hot)+vec3(1.,.5,.13)*hot*hot*.9;
    fire*=smoothstep(.05,-.9,gate)*(.85+.4*beat_.x);
    vec3 jamb=stone_*airs[3]*(.8+5.*roll)*smoothstep(4.,0.,gate);
    c=mix(jamb,fire,smoothstep(.05,-.05,gate))*bow.w;
    glow=max(glow,.8*smoothstep(0.,-1.,y));
  }
  vec3 h=haze(c,far,y);
  // Light carries through the air better than stone does.
  gl_FragColor=vec4(mix(h,c,glow),1.);
}
`;
// The window breathes light into the haze before it.
export const haloVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
varying vec2 st;varying float near;
void main(){
  st=position.xy;
  float d=way.z-1.5;
  near=smoothstep(6.,26.,d);
  vec3 p=vec3(st*(15.+.12*d)+vec2(0.,AXIS)+bow.xy*d*d,-d);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const haloFragment = /* glsl */ `
uniform vec3 roseTint;uniform vec4 fold,wheel;
varying vec2 st;varying float near;
void main(){
  float r=length(st);
  gl_FragColor=vec4(roseTint*(.26*exp(-r*r*8.)+.15*exp(-r*r*2.6))*smoothstep(1.,.6,r)*near*(.55+1.2*fold.x)*wheel.w,1.);
}
`;

// The night: a moon too large, clouds before it, and the spires of a town of churches.
export const skyGLSL = /* glsl */ `
${spaceGLSL}
${glassGLSL}
${lightGLSL}
uniform vec3 moonAt;
// How far a point lies outside a spire: its middle, its top, its slope.
float spire(vec2 p,float x,float top,float wide){
  p.x=abs(p.x-x);
  float cone=p.x-(top-p.y)*wide*.42;
  float body=max(p.x-wide*.17,p.y-top+.34);
  float side=abs(p.x-wide*.17)-(top-.22-p.y)*wide*.3;
  return min(min(cone,body),side);
}
vec3 sky(vec3 ray,vec2 xy){
  if(fold.x>.5)return airs[0]*.12+airs[3]*bow.w*.004;
  if(ray.y<0.)return airs[0]*.5*exp(ray.y*9.)+airs[3]*bow.w*.012;
  vec3 moon=airs[1];
  vec3 m=normalize(moonAt);
  float at=distance(ray,m),R=.135;
  vec2 p=ray.xz/max(.2,ray.y+.25);
  vec4 a=texture2D(grit,p*vec2(.12,.2)+.007*clock),b=texture2D(grit,p*vec2(.34,.6)+.1*a.rg+.012*clock);
  float bank=.6*a.r+.4*b.r,cloud=smoothstep(.44,.66,bank),lining=cloud*smoothstep(.74,.5,bank);
  float halo=exp(-max(at-R,0.)*5.);
  // Banks of cloud, black in the middle, silver along the edge.
  vec3 c=moon*(.03+.16*halo)*(1.-.75*cloud)+moon*lining*(.07+.75*halo);
  vec2 grid=ray.xy/(.4-min(ray.z,0.))*70.,star=floor(grid);
  float one=hash21(star);
  c+=moon*step(.965,one)*exp(-dot(fract(grid)-.5,fract(grid)-.5)*190.)*(1.-cloud)*(9.*fract(one*97.));
  // Its seas are the same grit as everything else here.
  vec3 side=normalize(cross(m,vec3(0.,1.,0.)));
  vec2 q=vec2(dot(ray-m,side),dot(ray-m,cross(side,m)))/R;
  float disc=smoothstep(1.,.975,length(q)),limb=sqrt(max(0.,1.-dot(q,q)));
  float seas=texture2D(grit,q*.13/(.6+.4*limb)+.31).r*.72+.28*texture2D(grit,q*.4+.7).b;
  vec3 face=mix(moon,vec3(1.,.93,.82),.72)*(.55+.45*limb)*mix(.3,1.1,smoothstep(.3,.68,seas))*.95;
  c=mix(c,mix(face,c*1.1+face*.05,.93*cloud),disc);
  // Spires stand on both sides of it, the far ones pale.
  vec2 e=vec2(atan(ray.x,-ray.z),ray.y/length(ray.xz));
  float mx=atan(m.x,-m.z);
  // They rise with it as we come nearer.
  float up=m.y/length(m.xz);
  float back=spire(e,mx+.24,up+.1,.2);
  back=min(back,spire(e,mx+.42,up-.02,.17));
  back=min(back,spire(e,mx-.33,up-.04,.18));
  back=min(back,spire(e,mx-.62,.66,.26));
  float cell=floor(e.x/.19);
  back=min(back,spire(e,(cell+.5)*.19,.2+.22*hash1(cell+3.),.13));
  float mist=smoothstep(.0,.7,e.y);
  c=mix(c,moon*mix(.1,.035,mist)+airs[0]*.25*(1.-mist),smoothstep(.003,-.003,back));
  float front=spire(e,mx-.19,up+.04,.17);
  front=min(front,spire(e,mx-.42,up+.12,.24));
  front=min(front,spire(e,mx+.86,.8,.3));
  c=mix(c,moon*.02+airs[0]*.1,smoothstep(.003,-.003,front));
  return c;
}
`;

// Moonlight in the dust: thin sheets that hang in each window's light, one behind another.
// Each keeps the colours of the glass that it leaves, so the shaft is striped along its way.
export const shaftVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
uniform vec2 slant;
varying vec2 st;varying vec3 own;
flat varying float bay,high,across;
void main(){
  int j=gl_InstanceID%${SHEETS};
  float n=float(gl_InstanceID/${SHEETS});
  bay=n+floor(way.y+.5);st=uv;high=j<3?1.:0.;
  across=j<3?(float(j)-1.)*1.02:(float(j)-5.)*.86;
  float k=uv.y*(j<3?12.:15.5);
  vec3 a=j<3?vec3(-HALF-.6,mix(10.2,15.,uv.x),0.):vec3(-10.4,mix(1.2,8.5,uv.x),0.);
  own=a+vec3(k,-k*slant.x,way.x-(n+.5)*BAY+across-k*slant.y);
  vec3 no=vec3(0.),eye;
  gl_Position=projectionMatrix*viewMatrix*vec4(bend(own,0.,no,eye),1.);
}
`;
export const shaftFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
uniform float trekked;
varying vec2 st;varying vec3 own;
flat varying float bay,high,across;
void main(){
  float d=-own.z,hole;
  if(d<.4||d>way.z)discard;
  vec3 c;
  if(high>.5){
    c=highWindow(vec2(across,mix(10.2,15.,st.x)),bay,-1.,.3,2.2,hole);
    c=mix(c,vec3(.1,.12,.16),broken(own.z+st.y*12.*slant.y));
  }else{
    c=lowWindow(vec2(across,mix(1.2,8.5,st.x)),bay,-1.,.3,2.2,hole);
    if(own.x>-5.6)c*=archway(own.zy+(own.x+5.3)*slant.yx);
  }
  // Incense and dust drift through it.
  vec2 q=vec2(own.x+.3*own.y,own.y*.8-.3*(own.z-trekked));
  float dust=texture2D(grit,q*.06+vec2(.011,-.007)*clock).r*texture2D(grit,q*.021-vec2(.006,.004)*clock).g;
  // Half of it is the plain cold light that no glass has caught. Over the fire it pales.
  c=mix(c,dot(c,vec3(.4,.45,.15))*vec3(.75,.9,1.3),.4)*(1.-.45*bow.w);
  c*=(.25+3.*dust)*smoothstep(1.,.45,st.y)*smoothstep(0.,.05,st.y);
  gl_FragColor=vec4(c*ray_*smoothstep(.4,6.,d)*exp(-d*.022)*.05,1.);
}
`;

// Stone lace under every fourth arch, close to the lens as we pass through it.
export const laceVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
varying vec3 own;varying float far;
flat varying float layer;
void main(){
  float n=float(gl_InstanceID/3);
  layer=float(gl_InstanceID%3);
  float bay=n+floor(way.y+.5),z=way.x-n*BAY-.2+.16*layer;
  own=vec3(position.x*5.1,8.6+position.y*4.6,z);
  vec3 no=vec3(0.),eye,q=bend(own,0.,no,eye);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(mod(bay+.5,4.)>1.||broken(z)>.02||-z<.15)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const laceFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${glassGLSL}
${lightGLSL}
varying vec3 own;varying float far;
flat varying float layer;
void main(){
  // Each half is an arc around a point beyond the middle.
  const float FOOT=5.3,OUT=2.6,R=6.7;
  vec2 q=vec2(abs(own.x)+OUT,own.y-FOOT);
  float r=length(q),a=atan(q.y,q.x),end=acos(OUT/R);
  float cell=a/end*7.,c=fract(cell)-.5;
  // Two rolls, a row of foils between them, and cusps that hang into the arch.
  float bars=min(abs(r-R)-.1,abs(r-R-1.15)-.09);
  vec2 p=vec2(c*end/7.*(R+.58),r-R-.57);
  vec2 l=abs(p.x)>abs(p.y)?vec2(abs(p.x)-.2,p.y):vec2(p.x,abs(p.y)-.2);
  bars=min(bars,max(abs(r-R-.57)-.5,.225-length(l)));
  float cusp=max(R-r-.52*exp(-abs(c)*7.),r-R);
  cusp=min(cusp,length(vec2(c*end/7.*R,r-R+.5))-.07);
  bars=min(bars,cusp);
  // Above it, up to the vault, thin shafts.
  float stem=max(abs(fract(own.x/.92)-.5)*.92-.05,R+1.1-r);
  bars=min(bars,stem);
  bars=max(bars,FOOT-.6-own.y);
  bars+=.018*(2.-layer);
  float w=fwidth(bars)+.004,on=smoothstep(w,-w,bars);
  if(on<.01)discard;
  vec4 g=texture2D(grit,own.xy*.3);
  vec3 stone_=mix(vec3(.12,.118,.125),vec3(.27,.25,.23),g.b)*(.4+.8*g.r);
  vec3 n=normalize(vec3(-own.x*.05,-.35,1.));
  vec3 col=lit(own,n,vec3(0.,0.,1.),stone_*(.35+.2*layer),20.,.6);
  col+=(roseTint*.16+ray_*.02)*smoothstep(-.05,0.,bars)*(1.-.4*layer);
  gl_FragColor=vec4(haze(col,far,own.y),on*smoothstep(.2,1.3,-own.z));
}
`;

// Lays the folded picture over the plain one, or the other way round, with a soft
// round edge that has the light of the great window in it.
export const veilVertex = `
varying vec2 st;
void main(){st=position.xy;gl_Position=vec4(position.xy,0.,1.);}
`;
export const veilFragment = /* glsl */ `
uniform sampler2D folded;
uniform vec4 veil;    // middle, radius, softness
uniform vec4 fringe;  // light of the edge, and whether the inside is the folded one
uniform float wide;
varying vec2 st;
void main(){
  vec2 q=(st-veil.xy)*vec2(wide,1.);
  float r=length(q),in_=smoothstep(veil.z+veil.w,veil.z-veil.w,r);
  float a=fringe.w>.5?in_:1.-in_,ring=(r-veil.z)/veil.w;
  gl_FragColor=vec4(texture2D(folded,st*.5+.5).rgb*a+fringe.rgb*exp(-ring*ring*1.6),a);
}
`;
