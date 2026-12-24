import { AXIS, BAY, HALF, kinds, RISE, SPRING } from '../nave-stone.js';
import { stageGLSL } from '../stage.js';

// The church as the nave drew it before its windows became the subject: plain walls, one ring of
// candles in a hoop. It is the better backdrop. nave-glsl.js has gone its own way since.
const f = (x) => x.toFixed(3);
export const TILES = 6,
  COLUMNS = 18;

// The space of the church. A place is given as in the plain nave: x across, y up,
// z toward us. bend() folds it into one petal of a wheel of naves, from far away
// toward us, and winds the whole like a rope. Light is worked out in the plain
// nave, so each petal is lit by its own candles.
export const spaceGLSL = /* glsl */ `
const float BAY=${f(BAY)},HALF=${f(HALF)},AXIS=${f(AXIS)},SPRING=${f(SPRING)},RISE=${f(RISE)};
const float DEEP=-8.5;  // the fire below
float hash1(float n){return fract(sin(n*12.9898+4.137)*43758.5453);}
uniform vec4 fold;      // how far it has come, petals, squeeze, twist per meter
uniform vec4 way;       // place within a bay, number of the first bay, distance to the wall, to the next
uniform vec4 bow;       // sag of the way ahead in x and y, open floor, heat below
// At the wall it always opens to a plain nave, for that is what lies beyond.
float foldAt(float d){return d>way.z?0.:smoothstep(0.,1.,fold.x*3.6-2.6*(1.-clamp(d/way.z,0.,1.)))*smoothstep(.3,11.,way.z-d);}
// How far the floor has given way. The middle goes first, and all of it before the fold.
float gives(float d,float x,float key){
  if(d>way.z)return 0.;
  return max(sat(bow.z*2.1-x*.12-.5*key),smoothstep(0.,.5,foldAt(d))*1.2);
}
// The first is the nave itself, the others open to both sides of it.
float petalOf(int i){float k=float(i);return k>fold.y*.5?k-fold.y:k;}
vec3 bend(vec3 p,float k,inout vec3 n,out vec3 eye){
  float d=max(-p.z,0.),f=foldAt(d);
  vec2 q=vec2(p.x,p.y-AXIS);
  float r=max(length(q),1e-4),a=atan(q.x,q.y),s=mix(1.,fold.z,f);
  float b=a*s+k*tau/fold.y*smoothstep(.05,1.,f)+fold.w*min(d,way.z);
  vec2 e=vec2(sin(b),cos(b)),e0=q/r;
  vec3 at=vec3(e*r+vec2(0.,AXIS)+bow.xy*d*d,p.z);
  // The eye as this stone sees it, turned back into the plain nave.
  vec3 v=cameraPosition-at;
  float vr=dot(v.xy,e),vt=dot(v.xy,vec2(e.y,-e.x));
  eye=vec3(e0*vr+vec2(e0.y,-e0.x)*vt,v.z);
  return at;
}
uniform vec4 hoist;     // how high the hoops still hang, here
uniform vec4 gust;      // the last two storms of grains: how long ago, how hard (the sign: which way it whirled)
// The storm blows through the church from where the figure stands, 13 m in. x: how hard it bends the
// flames now; y: how far it has set a hung thing swinging; zw: the way both are pushed, along the floor.
vec4 blown(vec3 p){
  vec2 from=vec2(p.x,p.z+13.);
  float far=length(from),flame=0.,swing=0.,turned=1.;
  for(int i=0;i<2;i++){
    vec2 g=i==0?gust.xy:gust.zw;
    float age=g.x-far/14.;
    if(age<=0.||g.y==0.) continue;
    float hard=abs(g.y)/(1.+far*.025);
    turned=sign(g.y);
    // It holds while the grains stream past, and lets go as they settle.
    flame+=hard*smoothstep(0.,.35,age)*smoothstep(5.,1.8,age);
    // A hoop on its long chain goes out, comes back and settles.
    swing+=hard*sin(age*1.7)*exp(-age*.3)*smoothstep(0.,.5,age);
  }
  vec2 out_=from/max(far,1.);
  return vec4(flame,swing,normalize(out_*.6+turned*vec2(-out_.y,out_.x)+vec2(1e-4,0.)));
}
// The candles' light sinks as the draught lays them down.
float draught(vec3 p){return 1.-.55*sat(blown(p).x*2.2);}
// A hoop swung sideways on its chain from 16.6 m up, outward first: the angle of the chain.
float swingOf(float swing){return clamp(swing*.28,-.2,.2);}
// The hoops hang to one side and the other, clear of what floats in the middle.
float hoopX(float bay){return mod(bay,2.)<1.?3.1:-3.1;}
float hoopOn(float bay){return step(.3,hash1(bay*3.1+9.));}
float hoopLow(float bay,float d){
  return mix(6.6+1.7*hash1(bay*5.3+2.),13.,d>way.z?1.:max(hoist.x,foldAt(d)));
}
float heatAt(float d){return d>way.z?.1:bow.w;}
// Where a point of that hoop goes: the chain swings, and the ring below tips as much again.
vec3 swung(vec3 p,float x,float low,float a){
  vec2 knot=vec2(x,low+1.9),top=vec2(x,16.6);
  float c=cos(a),s=sin(a);
  mat2 r=mat2(c,s,-s,c);
  if(p.y<knot.y+.05)p.xy=knot+r*(p.xy-knot);
  p.xy=top+r*(p.xy-top);
  return p;
}
`;

// Light and air.
export const lightGLSL = /* glsl */ `
uniform vec3 airs[8];   // haze, moon, flame, fire below; then those of the next nave
uniform vec3 roseTint[2];
uniform sampler2D grit,glass;
uniform vec4 beat_;     // slow swells of bass, body, detail, all
vec3 air(int k,float d){return d>way.z?airs[k+4]:airs[k];}
// Haze takes over with distance; the red lies on the floor, the window glows through it.
vec3 haze(vec3 c,float d,float y){
  float far=d>way.z?d-.35*way.z:d;
  float t=1.-exp(-far*.021-far*far*.00016);
  vec3 h=air(0,d)*(.55+.45*smoothstep(-2.,16.,y))+air(3,d)*heatAt(d)*.085*exp(-max(y,0.)*.42);
  h+=roseTint[d>way.z?1:0]*.075*smoothstep(8.,60.,far);
  c=mix(c,h,t);
  // Below the floor everything drowns in the light of the fire.
  float deep=1.-exp(min(0.,y+.3)*.9);
  // Smoke stands there: near stones are black before it, far ones are lost in it.
  vec3 smoke=air(3,d)*vec3(.2,.13,.1)*heatAt(d)*(.7+.6*beat_.x)*mix(1.1,.22,smoothstep(DEEP,0.,y));
  return mix(c*(1.-.5*deep),smoke,deep*(1.-exp(-far*.03)));
}
float candleOn(float bay,float s){return step(.16,hash1(bay*1.7+s*31.7));}
// All the light on a stone in the plain nave.
vec3 lit(vec3 p,vec3 n,vec3 v,vec3 base,float gloss,float ao){
  float d=-p.z,u=(way.x-p.z)/BAY,bay=floor(u);
  vec3 flame=air(2,d),sum=(air(0,d)*(.5+.3*n.y)+air(1,d)*.05*sat(.4+n.y-.4*n.x))*ao;
  float shine=0.;
  // The hoops of candles overhead.
  for(int i=0;i<2;i++){
    float b=bay+(i==0?0.:(fract(u)<.5?-1.:1.));
    float on=hoopOn(b+way.y);
    vec3 hung=vec3(hoopX(b+way.y),hoopLow(b+way.y,d),way.x-(b+.5)*BAY);
    // Its light goes where it swings.
    vec4 g=blown(hung);
    on*=1.-.55*sat(g.x*2.2);
    vec3 l=swung(hung,hung.x,hung.y,sign(hung.x)*swingOf(g.y))-p;
    float r2=dot(l,l),w=dot(l/sqrt(r2),n);
    // A ring of lights is a soft one.
    sum+=flame*on*(8./(2.+r2*(1.+.03*r2)))*sat(.1+.9*w)*ao;
    shine+=on*pow(sat(dot(normalize(l/sqrt(r2)+v),n)),gloss)*18./(3.+r2);
  }
  // The heaps of candles at the foot of the nearest pier.
  float b=floor(u+.5),side=p.x<0.?-1.:1.,on=candleOn(b+way.y,side);
  vec3 heap=vec3(side*3.95,.75,way.x-b*BAY+.2),l=heap-p;
  on*=draught(heap);
  float r2=dot(l,l);
  float flick=.88+.12*sin(clock*7.3+b*5.+side)*sin(clock*3.1+b*2.);
  sum+=flame*on*flick*(3.6/(.35+r2*(1.+.05*r2)))*sat(.3+.7*dot(l/sqrt(r2),n))*mix(ao,1.,.3);
  shine+=on*pow(sat(dot(normalize(l/sqrt(r2)+v),n)),gloss)*3./(.5+r2);
  // What burns below the floor.
  sum+=air(3,d)*heatAt(d)*(.12+sat(.45-.55*n.y))*(exp(-max(p.y,0.)*.42)*.75+2.4*exp(-max(p.y-DEEP,0.)*.5))*mix(1.,ao,.6);
  // The great window ahead, and the moon through the high windows on the left.
  vec3 rose=normalize(vec3(-p.x*.6,9.-p.y,-24.));
  float near=d>way.z?0.:exp(-(way.z-d)*.045);
  sum+=roseTint[0]*(.16+2.6*near)*sat(dot(n,rose)+.12)*ao;
  vec3 m=normalize(vec3(-.78,.92,.2));
  float t=(p.x+HALF)/.78*1.;
  vec3 h=p+m/ .78*(p.x+HALF)*1.;
  float zz=(fract((way.x-h.z)/BAY)-.5)*BAY;
  float hole=smoothstep(1.7,1.3,abs(zz))*smoothstep(10.2,10.8,h.y)*smoothstep(15.,14.,h.y+abs(zz));
  float mull=smoothstep(.04,.13,abs(abs(zz)-.6));
  sum+=air(1,d)*3.6*hole*mull*sat(dot(n,m));
  return base*sum+flame*shine*.05*ao;
}
`;
// For fragment shaders alone: it needs the pixel's neighbors.
export const roughGLSL = /* glsl */ `
// Bumps without a tangent: the light moves as the height does.
vec3 rough(vec3 n,vec3 p,float h,float k){
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 r1=cross(dy,n),r2=cross(n,dx);
  float det=dot(dx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
  return normalize(abs(det)*n-k*g+1e-9*n);
}
`;

// The painted glass. Each tile is half a cell; the other half is its mirror image.
export const glassGLSL = /* glsl */ `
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
`;

const varyings = /* glsl */ `
varying vec3 own,face,eyeward,stone;
varying float far,tall;
varying float petal;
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
  float f=foldAt(max(n*BAY-way.x-p.z,0.));
  if(mark.w>4.5&&mark.w<5.5)p.x=min(p.x,mix(10.4,6.1,f));
  if(p.y<0.)p.y*=1.-smoothstep(0.,.05,f);
  petal=f;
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
${lightGLSL}
${roughGLSL}
${glassGLSL}
${varyings}
uniform vec4 bloomed;  // how far the glass has grown over the vault
void main(){
  float d=-own.z;
  if(d>way.w+.2)discard;
  int k=int(kind+.5);
  vec3 n=normalize(face),v=normalize(eyeward);
  vec2 at=stone.xy;
  float ao=stone.z,wear=hash1(bay*2.3+wing*.7),detail=1.-smoothstep(14.,46.,far);
  vec4 g=texture2D(grit,at*.13+wear),g2=texture2D(grit,at*.53+.37);
  if(twin>.5&&petal*1.5-.3<g.r)discard;
  if(petal>.02&&at.y<-.62)discard;
  float h=.6*g.r+.4*g2.r*detail;
  // Grey stone, black with soot in its hollows and high up, pale where it is worn.
  vec3 base=mix(vec3(.12,.118,.125),vec3(.31,.285,.255),smoothstep(.25,.8,g.b))*(.3+1.1*h);
  base*=mix(1.,.42,smoothstep(.42,.75,g.g)*smoothstep(1.,.3,ao+.2*g.r));
  if(k==${kinds.glass}){
    // Tracery of two lights and a wheel, before panes of the network.
    vec2 q=vec2(at.x,at.y-10.);
    float one=abs(q.x)-.9;
    float lights=max(abs(one)-.72,-(q.y-.3));
    float top=q.y-2.5;
    lights=max(lights,length(vec2(abs(one)+.8,max(top,0.)))-1.52);
    float wheel=length(q-vec2(0.,3.95))-.72;
    float hole=min(lights,wheel);
    float w=fwidth(hole)+.01;
    float open=smoothstep(w,-w,hole);
    float tile=mod(bay+(wing>0.?3.:0.),${f(TILES)});
    float lod=log2(length(fwidth(q))*56.);
    vec4 a=wheel<lights?pane(tile,vec2(fract(atan(q.x,q.y-3.95)/tau*6.)*2.-1.,length(q-vec2(0.,3.95))/.75),lod):pane(tile,vec2(one/.75,q.y/3.2-floor(q.y/3.2)),lod);
    vec3 c=through(a,fwidth(a.a)*1.4);
    float lum=wing<0.?1.:.4;
    vec3 col=c*(air(1,d)*1.2+.25)*lum*1.5;
    vec3 rim=base*air(0,d)*1.2+air(1,d)*.05*smoothstep(.1,0.,hole)*lum;
    gl_FragColor=vec4(haze(mix(rim,col,open),far,tall),1.);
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
  if((k==${kinds.wall}||k==${kinds.aisle})&&petal>.01){
    // In the fold the walls are windows too.
    bloom=smoothstep(0.,.1,petal*1.4-.4-.35*g.r)*step(d,way.z);
    vec2 q=vec2(abs(fract(at.x/3.)*2.-1.),at.y*.34);
    vec4 a=pane(mod(bay+(wing>0.?1.:4.),${f(TILES)}),vec2(q.x,abs(fract(q.y*.5)*2.-1.)),log2(length(fwidth(at))*40.));
    glow=through(a,fwidth(a.a)*1.4)*(1.1+.9*bloomed.y)*bloom;
  }
  if(k==${kinds.web}){
    float line=smoothstep(0.,.05,abs(fract(at.y*1.6)-.5));
    // Some of the shells have come down. The edge follows the grit.
    float ruin=hash1(bay*4.1+wing*2.7);
    float gone=smoothstep(.62,.9,ruin)*(1.-bloomed.x*step(d,way.z));
    float bite=texture2D(grit,own.xz*.045+vec2(0.,(bay*BAY+way.x)*.045)).r*.75+.25*g2.r;
    if(bite<gone*.72)discard;
    base*=mix(.7,1.,line);h+=.3*line;
    base*=smoothstep(gone*.72,gone*.72+.03,bite)*.6+.4;
    // Lead and glass grow over the stone.
    float grow=bloomed.x*1.5-.5*(1.-clamp(d/way.z,0.,1.))-.35*g.r;
    bloom=smoothstep(0.,.12,grow)*step(d,way.z);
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
  vec3 c=twin>.5?base*ao*(air(0,d)*.8+roseTint[0]*(.35+.8*sat(-n.z))+air(2,d)*.05):lit(own,n,v,base,28.,ao);
  // Nothing is in the hoods.
  if(k==${kinds.saint})c*=smoothstep(.5,.95,ao);
  // Edges take the light of the window behind them.
  float rim=pow(1.-sat(dot(n,v)),4.);
  c+=roseTint[d>way.z?1:0]*rim*(.13+.5*petal)*ao*ao;
  c=mix(c,glow+c*.25,bloom);
  gl_FragColor=vec4(haze(c,far,tall),1.);
}
`;

export const hoopVertex = /* glsl */ `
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
  float z=way.x-(n+.5)*BAY,f=foldAt(max(-z,0.));
  float swing=.05*sin(clock*.7+bay*2.)*(1.+2.*mass.x),low=hoopLow(bay,max(-z,0.));
  p.y=min(p.y,16.6-low);
  p.x+=swing*(p.y-(16.6-low))*.5+hoopX(bay);
  p.y+=low;p.z+=z;
  vec4 b=blown(vec3(hoopX(bay),low,z));
  p=swung(p,hoopX(bay),low,sign(hoopX(bay))*swingOf(b.y));
  petal=f;own=p;face=normal;kind=6.;wing=1.;twin=0.;stone=mark.xyz;
  vec3 q=bend(p,k,face,eyeward);
  far=length(q-cameraPosition);tall=p.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(hoopOn(bay)<.5||(abs(k)>.5&&f<.6))gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const hoopFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${lightGLSL}
${varyings}
void main(){
  float d=-own.z;
  if(d>way.w)discard;
  vec3 n=normalize(face),v=normalize(eyeward);
  vec4 g=texture2D(grit,stone.xy*1.3);
  vec3 c=lit(own,n,v,vec3(.045,.04,.04)+vec3(.05,.022,.01)*g.b,18.,1.);
  gl_FragColor=vec4(haze(c,far,tall),1.);
}
`;

// Where candle number i of a bay stands, how tall and how thick. The first twelve ride on the hoop.
const candleGLSL = /* glsl */ `
uniform float bays;
uniform vec4 flight;   // the flames leave their candles
const int EACH=40;
float candleOn_(float b,float s){return step(.16,hash1(b*1.7+s*31.7));}
bool candle(int id,out vec3 p,out vec2 size,out float key,out float k){
  int m=int(bays),j=id%EACH,c=id/(EACH*m),i=(id/EACH)%m;
  float n=float(i),b=n+floor(way.y+.5);
  key=hash1(float(j)*7.31+b*3.77);
  k=petalOf(c);
  float z=way.x-n*BAY;
  bool gone=abs(k)>.5&&foldAt(max(-z,0.))<.6;
  if(j<12){
    float a=(float(j)+.5)/12.*tau;
    float zz=z-.5*BAY,low=hoopLow(b,max(-zz,0.));
    float swing=.05*sin(clock*.7+b*2.)*(1.+2.*mass.x);
    p=vec3(hoopX(b)+${f(1.275)}*cos(a)+swing*(low-16.6)*.5,low+.15,zz+${f(1.275)}*sin(a));
    vec4 g=blown(vec3(hoopX(b),low,zz));
    p=swung(p,hoopX(b),low,sign(hoopX(b))*swingOf(g.y));
    size=vec2(.036,.1+.12*key);
    return hoopOn(b)>.5&&!gone;
  }
  float s=j<26?1.:-1.;
  int q=(j-12)%14;
  float a=float(q)*2.399+b*1.7,r=.12+.2*sqrt(float(q));
  p=vec3(s*(3.98-.42*r*cos(a)-.12),0.,z+.1+1.05*r*sin(a));
  float open=gives(max(-p.z,0.),4.4,.5);
  p.y-=open*open*17.;
  size=vec2(.045+.04*hash1(key*91.),.1+.42*key*key*(1.3-r));
  return candleOn_(b,s)>.5&&!gone;
}
`;
export const waxVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${candleGLSL}
varying vec3 own,face,eyeward;varying float far,up;
void main(){
  vec3 p;vec2 size;float key,k;
  bool on=candle(gl_InstanceID,p,size,key,k);
  up=position.y;
  face=vec3(normal.x,normal.y,normal.z);
  float lump=1.+.2*sin(position.y*9.+key*40.+atan(position.x,position.z)*3.);
  p+=vec3(position.x*size.x*lump,position.y*size.y,position.z*size.x*lump);
  own=p;
  vec3 q=bend(p,k,face,eyeward);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(!on||-p.z>way.w)gl_Position=vec4(2.,2.,2.,1.);
}
`;
export const waxFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${lightGLSL}
varying vec3 own,face,eyeward;varying float far,up;
void main(){
  vec3 n=normalize(face),v=normalize(eyeward);
  float d=-own.z;
  vec3 c=lit(own,n,v,vec3(.42,.36,.27),30.,1.);
  // The flame shines down into the wax.
  c+=air(2,d)*vec3(1.,.55,.3)*(.05+.9*up*up*up);
  gl_FragColor=vec4(haze(c,far,own.y),1.);
}
`;
export const flameVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${candleGLSL}
varying vec2 st;varying float far,key_,near;varying vec3 tint;
uniform vec3 airs[8];
void main(){
  vec3 p,eye,n=vec3(0.);vec2 size;float key,k;
  bool on=candle(gl_InstanceID,p,size,key,k);
  st=position.xy;key_=key;
  p.y+=size.y+.05;
  vec4 b=blown(p);
  // Leant over away from the middle, fluttering, its foot still on the wick.
  float bent=sat(b.x*2.2),aside=sign(p.x+.01)*(.16+.02*sin(clock*17.+key*40.));
  vec3 lean=vec3(aside*bent,.15,b.w*.04*bent);
  vec3 q=bend(p,k,n,eye),n1=n,tip=bend(p+lean,k,n1,eye)-q;
  far=length(q-cameraPosition);
  float d=-p.z;
  float go=flight.x*smoothstep(0.,1.,flight.y*1.4-.4*key-.2*d/60.);
  // On its own it joins a wheel before the window.
  float a=key*tau*3.+flight.z*(1.2-.5*fract(key*17.)),r=2.2+4.2*fract(key*17.);
  vec3 wheel=vec3(r*cos(a),r*sin(a)+AXIS,-min(way.z-3.,34.)-2.*sin(a*2.+key*9.));
  float up=go*(1.-go);
  q=mix(q,wheel,go)+vec3(sin(key*40.+clock)*2.,3.,0.)*up;
  tint=(d>way.z?airs[6]:airs[2])*(1.-.2*bent*(1.-go));
  vec4 e=viewMatrix*vec4(q,1.);
  near=smoothstep(.5,2.,-e.z);
  float grow=.34*(1.+.6*go)*(size.x>.05?1.15:1.),draw=1.+.45*bent*(1.-go);
  vec2 up_=mix((viewMatrix*vec4(tip,0.)).xy,vec2(0.,.15),go);
  up_=length(up_)>.01?normalize(up_):vec2(0.,1.);
  // The drop's round end lies a tenth below the middle of its card: that end stays put.
  e.xy+=(vec2(up_.y,-up_.x)*st.x*(2.-draw)+up_*st.y*draw+(up_*draw-vec2(0.,1.))*.1*(1.-go))*grow;
  gl_Position=projectionMatrix*e;
  if(!on||d>way.w||d<-1.)gl_Position=vec4(2.,2.,2.,1.);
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
uniform float bays;
uniform vec4 shake[4];  // swells that run away from us: distance, strength
varying vec3 own,face,eyeward;varying float far;varying vec3 loc;
flat varying float key;
const float SX=1.25,SZ=1.2;
void main(){
  int i=gl_InstanceID,cx=i%${COLUMNS},cz=i/${COLUMNS};
  float x=(float(cx)-${COLUMNS / 2 - 0.5})*SX,row=float(cz);
  float z=way.x-(row+.5)*SZ,b=row+floor(way.y+.5)*5.;
  key=hash1(b*8.3+float(cx)*1.37);
  float d=max(-z,0.),k2=hash1(key*77.),k3=hash1(key*131.);
  loc=position*vec3(SX-.035,.5,SZ-.035);
  vec3 l=loc*(1.-smoothstep(0.,.3,foldAt(d)));
  // How far this one has given way. The middle goes first.
  float open=gives(d,abs(x),key);
  float wave=0.;
  for(int j=0;j<4;j++){float w=(d-shake[j].x)*.34;wave+=shake[j].y*exp(-w*w);}
  float lift=wave*(.16+.3*key*key);
  float sink=open*open*(9.+16.*k2);
  vec3 tip=vec3(k2-.5,0.,k3-.5);
  float a=(lift*.5+open*2.4)*(tip.x*1.6),c=(lift*.5+open*2.4)*(tip.z*1.6);
  l.yz=turn(a)*l.yz;l.xy=turn(c)*l.xy;
  vec3 m=normal;m.yz=turn(a)*m.yz;m.xy=turn(c)*m.xy;
  float hang=sin(clock*.5+key*30.)*.3*open;
  vec3 p=l+vec3(x+sign(x)*open*1.6*k3,-.25+lift-sink+hang,z);
  p.y+=.035*(key-.5);
  own=p;face=m;
  vec3 q=bend(p,0.,face,eyeward);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
`;
export const slabFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${lightGLSL}
${roughGLSL}
${glassGLSL}
varying vec3 own,face,eyeward;varying float far;varying vec3 loc;
flat varying float key;
void main(){
  float d=-own.z;
  if(d>way.w)discard;
  vec3 n=normalize(face),v=normalize(eyeward);
  vec2 at=loc.xz*(key<.5?1.:-1.)+key*17.;
  vec4 g=texture2D(grit,at*.22),g2=texture2D(grit,at*.9);
  float detail=1.-smoothstep(9.,34.,far);
  float h=.55*g.r+.45*g2.r;
  vec3 base=mix(vec3(.085,.08,.085),vec3(.2,.175,.155),g.b)*(.5+.8*h)*(.75+.5*key)*(n.y>.6?1.:mix(.25,1.5,g2.g*g2.r*2.));
  vec3 m=rough(n,own,h,.03*detail);
  vec3 c=lit(own,m,v,base,70.,1.);
  // It is damp: the window and the candles lie in it as long streaks.
  if(n.y>.6){
    float wet=smoothstep(.62,.3,g.r+.25*(g2.g-.5));
    vec3 r=reflect(-v,normalize(mix(vec3(0.,1.,0.),m,.35+.3*(1.-wet))));
    float fres=.05+.95*pow(1.-sat(dot(v,n)),5.);
    float t=(way.z-d)/max(.02,-r.z);
    vec2 hit=own.xy+r.xy*t;
    vec2 q=(hit-vec2(0.,AXIS))/vec2(7.5,9.);
    c+=roseTint[0]*exp(-dot(q,q)*1.3)*fres*mix(.5,1.7,wet)*step(d,way.z);
    // Fires of the hoops.
    float bay=floor((way.x-own.z)/BAY+.6);
    for(int i=0;i<2;i++){
      float b=bay+float(i);
      vec3 s=vec3(hoopX(b+way.y),hoopLow(b+way.y,d),way.x-(b+.5)*BAY)-own;
      float w=max(0.,dot(normalize(s),r));
      c+=air(2,d)*hoopOn(b+way.y)*(pow(w,90.)*2.4+pow(w,12.)*.12)*mix(.12,1.,wet)*(.25+fres*2.);
    }
  }
  // Red hot from below.
  float edge=max(abs(loc.x)/.61,abs(loc.z)/.585);
  float hot=heatAt(d)*(n.y>.6&&loc.y>.2?.4*smoothstep(.95,1.,edge):(.03+.3*pow(g2.r,4.))*sq(smoothstep(.2,-.27,loc.y)))*(1.-.7*smoothstep(0.,-6.,own.y));
  c+=air(3,d)*hot;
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
  // It falls away as the church leaves the ground.
  float f=sat(fold.x*2.2);
  vec3 q=own+vec3(bow.xy*d*d,0.)-vec3(0.,60.*f*f,0.);
  far=length(q-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
`;
export const lavaFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${lightGLSL}
uniform float trekked;
varying vec3 own;varying float far;
void main(){
  float d=-own.z;
  // It drifts slower than we walk, and quicker in the middle.
  vec2 p=vec2(own.x,own.z-trekked-clock*(.5-.02*abs(own.x)))/vec2(23.,26.);
  vec4 a=texture2D(grit,p*.9),b=texture2D(grit,p*2.3+(a.rg-.5)*.22+vec2(0.,.01*clock));
  vec4 e=texture2D(grit,p*6.1+(b.rg-.5)*.16);
  // Plates of crust, with fire where they part.
  float v=.6*b.r+.4*e.r,vein=1.-abs(2.*v-1.);
  float crack=pow(vein,14.),thin=pow(1.-abs(2.*e.g-1.),16.)*smoothstep(.35,.7,a.g);
  float pool=smoothstep(.56,.74,.7*a.r+.3*b.g);
  float hot=clamp(crack*1.1+thin*.5+pool*(.55+.5*e.r),0.,1.6)*(.8+.6*beat_.x);
  vec3 fire=air(3,d);
  vec3 c=fire*.035*(.4+e.b)+fire*hot*.95+vec3(1.,.5,.12)*hot*hot*hot*.8;
  c*=heatAt(d);
  gl_FragColor=vec4(mix(c,(air(0,d)*.5+fire*.12)*heatAt(d),1.-exp(-far*.014)),1.);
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
varying vec2 st;varying float far;flat varying float who;
void main(){
  who=float(gl_InstanceID);
  float d=who<.5?way.z:way.w;
  st=vec2(position.x*24.,position.y*30.-12.);
  float t=fold.w*d;
  vec3 p=vec3(turn(-t*0.)*st+vec2(0.,AXIS)+bow.xy*d*d,-d);
  far=length(p-cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const wallFragment = /* glsl */ `
${stageGLSL}
${spaceGLSL}
${lightGLSL}
${roughGLSL}
${glassGLSL}
${roseGLSL}
uniform vec2 oculus;   // how far the middle has opened
varying vec2 st;varying float far;flat varying float who;
void main(){
  const float SIZE=6.6;
  vec2 q=st/SIZE;
  float r=length(q);
  if(who<.5&&r<oculus.x)discard;
  int o=who<.5?0:4;
  float relief,open;
  vec3 c=vec3(0.);
  vec4 g=texture2D(grit,st*.12);
  if(who<.5&&r>1.13&&g.r*.75<1.1*smoothstep(.0,.14,fold.x))discard;
  vec3 stone_=mix(vec3(.1,.09,.085),vec3(.2,.18,.16),g.b)*(.5+.7*g.r);
  vec3 dimly=airs[o]*.5+roseTint[o/4]*.10;
  if(r<1.){
    vec3 l=roseAt(q,relief,open);
    c=l*wheel.w*1.5;
    // Stone bars, lit around their edges by the glass beside them.
    c+=(1.-open)*stone_*(dimly+roseTint[o/4]*1.1*relief);
    float core=exp(-r*r*160.);
    c=mix(c,roseTint[o/4]*3.,core);
    c*=smoothstep(1.,.985,r)*.96+.04;
  }else{
    float rim=bell((r-1.045)*24.)+.6*bell((r-1.12)*40.);
    c=stone_*(dimly*(.7+1.6*rim));
    // Five tall lights below it.
    vec2 p=vec2(st.x,st.y+15.);
    float x=p.x/2.5,n=clamp(floor(x+.5),-2.,2.);
    vec2 l=vec2((x-n)*2.5,p.y);
    float top=7.4-.55*abs(n);
    float s=max(abs(l.x)-.92,length(vec2(abs(l.x)+1.5,max(l.y-top+2.2,0.)))-2.5);
    float w=fwidth(s)+.01,in_=smoothstep(w,-w,s);
    vec4 a=pane(mod(abs(n)+1.,${f(TILES)}),vec2(l.x/.95,fract(p.y/4.)),log2(length(fwidth(st))*40.));
    c=mix(c+roseTint[o/4]*stone_*smoothstep(.35,0.,s),through(a,fwidth(a.a)*1.4)*wheel.w*1.1,in_);
  }
  if(who<.5&&oculus.x>0.)c+=roseTint[0]*3.4*exp(-(r-oculus.x)*17.)*smoothstep(0.,.1,oculus.x)*smoothstep(-2.,9.,way.z);
  vec3 h=haze(c,far,st.y+AXIS);
  // Light carries through the air better than stone does.
  gl_FragColor=vec4(mix(h,c,.55*sat(1.2-r)),1.);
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
uniform vec3 roseTint[2];uniform vec4 bloomed,wheel;
varying vec2 st;varying float near;
void main(){
  float r=length(st);
  gl_FragColor=vec4(roseTint[0]*(.26*exp(-r*r*8.)+.15*exp(-r*r*2.6))*smoothstep(1.,.6,r)*near*(.55+1.2*bloomed.z)*wheel.w,1.);
}
`;
export const shaftVertex = /* glsl */ `
${stageGLSL}
${spaceGLSL}
uniform float bays;
uniform vec3 airs[8];
varying vec2 st;varying vec3 tint;varying float tile;
void main(){
  float n=float(gl_InstanceID/3),j=float(gl_InstanceID%3)-1.;
  st=uv;
  float z=way.x-(n+.5)*BAY,b=n+floor(way.y+.5);
  // From the window on the left down to the floor on the right.
  vec3 a=vec3(-HALF,mix(10.6,14.6,uv.x),z+j*1.05),dir=normalize(vec3(.78,-.92,-.2));
  vec3 p=a+dir*uv.y*15.5+vec3(0.,0.,(uv.x-.5)*.5);
  vec3 no=vec3(0.),eye;
  float d=max(-p.z,0.);
  vec3 q=bend(p,0.,no,eye);
  tint=(d>way.z?airs[5]:airs[1])*(1.-foldAt(d))*exp(-d*.03)*smoothstep(1.5,7.,d)*(d>way.w?0.:1.);
  tint*=.35+.65*step(.35,hash1(b*6.1+3.));
  tile=mod(b,${f(TILES)});
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
`;
export const shaftFragment = /* glsl */ `
${stageGLSL}
${glassGLSL.replace('vec4 pane', 'uniform sampler2D glass,grit;\nvec4 pane')}
varying vec2 st;varying vec3 tint;varying float tile;
void main(){
  vec4 a=pane(tile,vec2(.5,st.x),2.);
  float dust=.6+.8*texture2D(grit,vec2(st.x*.3+.01*clock,st.y*.5-.02*clock)).r;
  float edge=smoothstep(0.,.2,st.x)*smoothstep(1.,.8,st.x)*smoothstep(1.,.35,st.y)*smoothstep(0.,.04,st.y);
  gl_FragColor=vec4(tint*mix(vec3(.5),a.rgb*a.rgb,.6)*edge*dust*.3,1.);
}
`;
