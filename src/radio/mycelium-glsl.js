import { screenVertex } from '../shaders.js';
import { side } from './mycelium-bones.js';
import { stageGLSL } from './stage.js';

// All lengths here are shares of the distance to the middle: the ground is the
// same at every scale. A place is (logarithm of the radius, angle), its height
// a share of the radius, so the picture can be pulled away from for ever.
export const bonesMost = 9,
  agentsWide = 256,
  ringsMost = 8;
export const thick = 280; // Veins are added up as exp(thick * height), which melts them together.
export { screenVertex };

const tile = /* glsl */ `
uniform vec4 tile; // length, wedge, far away, slope of the bowl
uniform highp sampler2D relief,light;
vec2 onTile(vec2 q){return q/tile.xy;}
`;

// The ribbons of mycelium-grow.js, three copies of each along the tile.
export const veinVertex = /* glsl */ `
uniform vec4 tile,surge;
uniform float flow;
attribute vec2 way;
attribute vec4 self; // side, radius, delay, kin
varying vec4 own;
void main(){
  float r=self.y;
  // The animal pumps: a slow swelling runs along every vein.
  float along=position.x+self.z;
  r*=1.+.16*surge.x*smoothstep(.0,.006,r)+.16*sin(6.2831853*(along/tile.x*3.)-flow*1.7+self.w)*smoothstep(.0,.006,r);
  own=vec4(self.x*1.75,r,self.z,self.w);
  vec2 p=position.xy+way*self.x*1.75*r;
  p.x+=(float(gl_InstanceID)-1.)*tile.x;
  gl_Position=vec4(p/tile.xy*2.-1.,0.,1.);
}
`;
export const veinFragment = /* glsl */ `
varying vec4 own;
void main(){
  float t=abs(own.x);
  float h=own.y*(sqrt(max(0.,1.-t*t))+.2*(1.-smoothstep(.75,1.75,t)));
  float e=exp(${thick}.*h)-1.;
  gl_FragColor=e*vec4(1.,own.z,own.w,own.y*50.);
}
`;

// The dead ground: courses of old masonry round the middle, worn and split.
export const groundFragment = /* glsl */ `
precision highp float;
${stageGLSL}
varying vec2 st;
uniform vec4 tile,make,bonesAt[${bonesMost}],bonesOf[${bonesMost}];
uniform sampler2D bones;
// Bicubic, so the scan shows no steps where it is enlarged.
vec2 scan(vec2 p,float kind){
  vec2 cell=vec2(mod(kind,4.),floor(kind/4.)),s=clamp(p*.5+.5,.01,.99)*${side}.-.5,f=fract(s),i=floor(s);
  vec2 a=f*f,b=a*f;
  vec4 wx=vec4((1.-3.*f.x+3.*a.x-b.x),(4.-6.*a.x+3.*b.x),(1.+3.*f.x+3.*a.x-3.*b.x),b.x)/6.;
  vec4 wy=vec4((1.-3.*f.y+3.*a.y-b.y),(4.-6.*a.y+3.*b.y),(1.+3.*f.y+3.*a.y-3.*b.y),b.y)/6.;
  vec2 sum=vec2(0.);
  for(int y=0;y<4;y++)for(int x=0;x<4;x++){
    float v=floor(255.*texelFetch(bones,ivec2(cell)*${side}+ivec2(clamp(i+vec2(x-1,y-1),0.,${side - 1}.)),0).r+.5);
    sum+=wx[x]*wy[y]*vec2(floor(v*.5)/127.,1.-mod(v,2.));
  }
  return sum;
}
float loops(vec2 p,float n){
  // Noise that closes along the tile.
  vec2 a=vec2(p.x*n,p.y*n*tile.y/tile.x);
  float k=p.x;
  return mix(noise(a+7.),noise(a-vec2(n,0.)+7.),smoothstep(.8,1.,k));
}
// Pebbles and crumbs, half sunk; closes along the tile.
float rubble(vec2 q,float n,float share){
  vec2 p=q*n/tile.x,i=floor(p),f=p-i;
  float h=0.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
    vec2 c=vec2(x,y),id=vec2(mod(i.x+c.x,n),i.y+c.y);
    vec3 dice=vec3(hash21(id+n),hash21(id.yx+3.*n),hash21(id*1.7+n+9.));
    if(dice.z>share)continue;
    vec2 d=(c+.2+.6*dice.xy-f)*turn(6.28*dice.x)*vec2(1.,1.+.8*dice.y);
    float size=.22+.4*dice.z/share;
    h=max(h,sqrt(max(0.,size*size-pow(dot(d*d,d*d),.5)))-.3*size);
  }
  return h*tile.x/n;
}
void main(){
  vec2 p=st,q=st*tile.xy;
  float warp=loops(p,9.)-.5,fine=loops(p,46.),grit=loops(p,190.);
  float h=0.,bone=0.;
  // Three courses, each of its own height and number of stones.
  float u=p.x*3.,course=floor(u);
  float jitter=hash21(vec2(course,make.x*7.));
  float n=1.+floor(2.*jitter+.8);
  float v=p.y*n+.5*mod(course,2.);
  vec2 stone=vec2(course,floor(v));
  vec2 f=vec2(fract(u),fract(v))-.5;
  vec2 size=vec2(tile.x/3.,tile.y/n);
  vec2 edge=(.5-abs(f+vec2(.02,.03)*warp))*size;
  float gap=min(edge.x,edge.y)-.004*fine-.004;
  float lift=hash21(stone+make.y*31.);
  float face=smoothstep(-.002,.012,gap);
  h=mix(-.012,.016*lift+.006*warp+.004*fine,face);
  h-=.02*smoothstep(.62,.8,loops(p,5.))*fine;
  h+=.0012*grit;
  float crumbs=max(rubble(q,58.,.22),.8*rubble(q,150.,.45)),heap=max(rubble(q,74.,.8),rubble(q,160.,.7)),near=0.;
  // What lay down here long ago, half sunk between the stones.
  for(int i=0;i<${bonesMost};i++){
    vec4 at=bonesAt[i],of=bonesOf[i];
    if(at.w<=0.)continue;
    vec2 d=q-at.xy;
    d.x-=floor(d.x/tile.x+.5)*tile.x;
    // The other half of a bone that lies across the mirror.
    d=turn(-of.x)*d/at.w;
    if(max(abs(d.x),abs(d.y))>.99)continue;
    vec2 both=scan(d,at.z);
    near=max(near,1.-smoothstep(.45,.95,length(d)));
    float s=both.x,earth=smoothstep(.3,.7,1.-both.y);
    float top=s*of.y*at.w+of.z*smoothstep(0.,.12,s)-.004*fine*smoothstep(.0,.2,1.-s)+earth*(.02*(fine-.5)+.012*(loops(p,19.)-.5)+.002*grit+.85*heap*smoothstep(.0,.2,s));
    float k=smoothstep(-.0015,.0015,top-h)*smoothstep(.01,.03,s);
    h=mix(h,top+.0006*(grit-.5),k);
    bone=mix(bone,1.-2.*earth,k); // -1 is earth
  }
  // Debris has gathered round the bones, and in some of the cracks.
  h+=crumbs*(1.-abs(bone))*max(.6*near,.5*(1.-face));
  gl_FragColor=vec4(h,bone,0.,1.);
}
`;

// How far every place lies from the bone next to it, along the radius. The mandala twists
// and foreshortens the ground; with this the bones keep their shape, and only the
// ground between them gives way.
export const shiftFragment = /* glsl */ `
precision highp float;
varying vec2 st;
uniform vec4 tile,bonesAt[${bonesMost}];
void main(){
  vec2 q=st*tile.xy;
  float sum=0.,all=0.;
  for(int i=0;i<${bonesMost};i++){
    vec4 at=bonesAt[i];
    if(at.w<=0.||at.z>5.5)continue;
    vec2 d=q-at.xy;
    d.x-=floor(d.x/tile.x+.5)*tile.x;
    float w=1.-smoothstep(.95,2.1,length(d)/at.w);
    sum-=w*d.x;all+=w;
  }
  gl_FragColor=vec4(.7*sum/max(1.,all),0.,0.,1.);
}
`;

const living = /* glsl */ `
${stageGLSL}
varying vec2 st;
uniform highp sampler2D strands,strands2;
uniform sampler2D ground,lace;
uniform vec4 tile,surge,old;
uniform vec3 inks[3];
uniform float flow;
float tall(vec4 s){return log(1.+max(0.,s.x))/${thick}.;}
// The light of a cord: a is how far along it, heft how old and thick it is.
vec3 shine(vec3 ink,float heft,float a,float kin,float there){
  // Light runs along the veins, outwards, a whole number of beats to a tile.
  float run=pow(.5+.5*cos(tau*(a*2.-flow*.23+.37*kin)),6.);
  float slow=.5+.5*cos(tau*(a-flow*.11+.21*kin));
  int lane=int(mod(floor(kin+.5),12.));
  float beat_=surge.x*(.35+.9*lightBand(lane))*run;
  // The old cords carry the light. The young threads only smoulder.
  return ink*there*(mix(.07,.22,heft)+mix(.2,.36,heft)*slow*slow+mix(.3,1.25,heft)*beat_);
}
// The light of a network, and to which trunk each vein belongs.
vec4 shining(vec4 s,float web){
  float e=max(s.x,1e-4),delay=s.y/e,kin=s.z/e,size=s.w/e;
  float there=smoothstep(.0,.0016,tall(s));
  float along=st.x*tile.x+delay;
  float a=along/tile.x;
  float heft=smoothstep(.1,.42,size);
  float run=pow(.5+.5*cos(tau*(a*2.-flow*.23+.37*kin)),6.);
  float slow=.5+.5*cos(tau*(a-flow*.11+.21*kin));
  int lane=int(mod(floor(kin+.5),12.));
  float beat_=surge.x*(.35+.9*lightBand(lane))*run;
  vec3 ink=mix(mix(inks[1],inks[2],.7*smoothstep(.25,.8,delay)),inks[0],heft);
  vec3 glow=shine(ink,heft,a,kin,there);
  glow+=inks[1]*web*(.015+.05*slow+.16*beat_);
  return vec4(glow,floor(kin+.5));
}
// Between them a lace of single threads, still looking.
float threads(vec4 s){return smoothstep(.3,1.3,min(1.4,texture2D(lace,st).x)*(1.-smoothstep(.0,.0016,tall(s))));}
`;
// Heights and light with mips: the ground, the network and its delay, and the network before it.
export const mixFragment = /* glsl */ `
layout(location=0) out highp vec4 heights;
layout(location=1) out highp vec4 glows;
${living}
void main(){
  vec4 s=texture2D(strands,st);
  float web=threads(s),last=0.;
  if(old.y>0.){vec4 o=texture2D(strands2,st);last=tall(o)+.0013*threads(o);}
  heights=vec4(texture2D(ground,st).x,tall(s)+.0013*web,s.x>.01?s.y/s.x:0.,last);
  glows=shining(s,web);
}
`;
export const lastFragment = /* glsl */ `
${living}
void main(){vec4 s=texture2D(strands2,st);gl_FragColor=shining(s,threads(s));}
`;

// Tens of thousands of blind agents, each a thread's tip. They smell what others left
// and what the veins sweat out, turn towards it and leave a trail of their own.
// The strands of the title (mycelium-words.js), drawn from above like the veins,
// in their own frame: x-heights of the writing. own: side, radius, birth, heft.
const writtenGLSL = /* glsl */ `
uniform vec4 mineRect,spore;
uniform vec2 mineMiddle;
uniform float spread;
// How far out on the ground a place of the writing lies.
float outward(vec2 p){
  vec2 v=(p-mineMiddle)*spore.w*vec2(1.,spread);
  return spore.x+v.x*sin(spore.z)+v.y*cos(spore.z);
}
`;
export const titleVertex = /* glsl */ `
${writtenGLSL}
uniform vec4 tile,surge;
uniform vec3 mineAt,mineCord;
uniform float flow;
attribute vec2 way;
attribute vec4 self; // side, half width, birth, heft
attribute float letter;
varying vec4 own;
varying float mine;
void main(){
  float born=self.z,g=mineAt.x;
  float grown=smoothstep(born-.005,born+.05,g);
  // The tip which is growing just now is swollen.
  float bulb=grown*(1.-smoothstep(born+.01,born+.07,g));
  float dead=smoothstep(born*.8,born*.8+.3,mineAt.y*1.1);
  float along=outward(position.xy)+mineCord.y;
  // It pumps as the cords round it do.
  float pump=1.+.16*surge.x+.16*sin(6.2831853*(along/tile.x*3.)-flow*1.7+mineCord.z);
  float r=self.y*grown*(1.-dead)*(1.+.7*bulb)*pump;
  own=vec4(self.x*1.75,r*spore.w,born,self.w);
  mine=letter;
  vec2 p=position.xy+way*self.x*1.75*r;
  gl_Position=vec4((p-mineRect.xy)/mineRect.zw*2.-1.,0.,1.);
}
`;
export const titleFragment = /* glsl */ `
varying vec4 own;
varying float mine;
void main(){
  float t=abs(own.x);
  float h=own.y*(sqrt(max(0.,1.-t*t))+.2*(1.-smoothstep(.75,1.75,t)));
  float e=exp(${thick}.*h)-1.;
  gl_FragColor=e*vec4(1.,own.z,own.w,mine);
}
`;
export const titleMixFragment = /* glsl */ `
layout(location=0) out highp vec4 heights;
layout(location=1) out highp vec4 glows;
${living}
${writtenGLSL}
uniform highp sampler2D mineRaw;
uniform vec3 mineCord; // weight, delay and family of the cords round the word
void main(){
  vec4 s=texture2D(mineRaw,st);
  float e=max(s.x,1e-4),born=s.y/e,hue=s.z/e,letter=s.w/e,h=tall(s);
  float kin=mineCord.z,delay=mineCord.y;
  // Color and light by the very rule of the veins.
  vec3 ink=mix(mix(inks[1],inks[2],.7*smoothstep(.25,.8,delay)),inks[0],hue);
  float a=(outward(mineRect.xy+st*mineRect.zw)+delay)/tile.x;
  float there=smoothstep(.0,.05,h/spore.w);
  heights=vec4(h,born,kin,1.);
  // The word glows between two beats as well, or it would be lost in the dark.
  vec3 glow=shine(ink,mineCord.x,a,kin,there);
  if(letter>.5)glow=max(glow,ink*there*.8);
  glows=vec4(glow,there*step(.5,letter));
}
`;

export const walkFragment = /* glsl */ `
precision highp float;
${stageGLSL}
${tile}
varying vec2 st;
uniform highp sampler2D agents;
uniform sampler2D lace,ground;
uniform float round_;
float smell(vec2 q){
  vec2 uv=onTile(q);
  float core=textureLod(relief,uv,1.).y,near=textureLod(relief,uv,5.).y;
  return min(1.5,textureLod(lace,uv,0.).x)+min(.5,near*110.)-min(1.6,core*900.)-1.2*max(0.,textureLod(ground,uv,0.).y);
}
void main(){
  vec4 a=texture2D(agents,st);
  float dice=hash21(st*713.+fract(round_*.61803)*vec2(37.,91.));
  float ahead=.011,spread=.6;
  vec2 q=a.xy;
  float m=smell(q+ahead*vec2(cos(a.z),sin(a.z)));
  float l=smell(q+ahead*vec2(cos(a.z+spread),sin(a.z+spread)));
  float r=smell(q+ahead*vec2(cos(a.z-spread),sin(a.z-spread)));
  if(m<l||m<r)a.z+=(l>r?1.:-1.)*.42*(.5+dice);
  a.z+=.16*(dice-.5);
  q+=.0013*vec2(cos(a.z),sin(a.z));
  q.x=mod(q.x,tile.x);
  if(q.y<0.||q.y>tile.y){q.y=clamp(q.y,0.,tile.y);a.z=-a.z;}
  // An agent now and then gives up and starts again elsewhere.
  if(dice>.9985){q=vec2(hash21(st+round_),hash21(st.yx+round_+3.))*tile.xy;a.z=tau*hash21(st*3.+round_);}
  gl_FragColor=vec4(q,mod(a.z,tau),1.);
}
`;
export const sowFragment = /* glsl */ `
${stageGLSL}
uniform vec4 tile;
varying vec2 st;
void main(){gl_FragColor=vec4(vec2(hash21(st*911.),hash21(st.yx*577.+3.))*tile.xy,tau*hash21(st*331.+7.),1.);}
`;
export const dropVertex = /* glsl */ `
uniform highp sampler2D agents;
uniform vec4 tile;
void main(){
  vec4 a=texelFetch(agents,ivec2(gl_VertexID&${agentsWide - 1},gl_VertexID/${agentsWide}),0);
  gl_Position=vec4(a.xy/tile.xy*2.-1.,0.,1.);
  gl_PointSize=1.;
}
`;
export const dropFragment = `void main(){gl_FragColor=vec4(.24);}`;
export const fadeFragment = /* glsl */ `
varying vec2 st;
uniform sampler2D lace;
void main(){
  vec2 e=1./vec2(textureSize(lace,0));
  float c=texture2D(lace,st).x;
  float n=texture2D(lace,st+vec2(e.x,0.)).x+texture2D(lace,st-vec2(e.x,0.)).x
    +texture2D(lace,st+vec2(0.,e.y)).x+texture2D(lace,st-vec2(0.,e.y)).x;
  gl_FragColor=vec4(mix(c,.25*n,.12)*.93);
}
`;

export const landVertex = /* glsl */ `
varying vec3 ray;
void main(){
  vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
  ray=transpose(mat3(viewMatrix))*v.xyz;
  gl_Position=vec4(position.xy,1.,1.);
}
`;
export const landFragment = /* glsl */ `
${stageGLSL}
${tile}
varying vec3 ray;
uniform mat4 projectionMatrix;
uniform vec3 inks[3],moon,moonAt;
uniform vec4 surge;
uniform vec2 rings[${ringsMost}];
uniform vec4 front; // reach of the living, of the dead, of the wave, its strength
uniform float unit,pixel,flow,fog;
uniform vec2 bend; // twist, and how much shorter the bones have to be
// The network before this one, which lives on until the new one arrives.
uniform highp sampler2D light2,strands2,shift;
uniform sampler2D ground;
uniform vec4 old; // how far it is dead, whether it is there, its light
// The title, in a frame of its own on the ground: see mycelium-words.js.
uniform highp sampler2D mine,mineLight;
uniform vec4 spore,mineRect;
uniform vec2 mineMiddle;
uniform vec3 mineAt,mineCord;
uniform float spread;
vec2 writing(vec2 q){
  vec2 v=vec2(mod(q.y-spore.y+pi,tau)-pi,q.x-spore.x);
  float c=cos(spore.z),s=sin(spore.z);
  return mineMiddle+vec2(dot(v,vec2(c,s)),dot(v,vec2(-s,c))/spread)/spore.w;
}
vec2 writingAt(vec2 q){return (writing(q)-mineRect.xy)/mineRect.zw;}
// How coarse a level of its pictures suits a step of this much ground.
float writingLod(float step_){return log2(max(1.,step_/(mineRect.z*spore.w/2048.)));}
vec4 cubic(sampler2D map,vec2 uv,vec2 size){
  vec2 p=uv*size-.5,f=fract(p),i=p-f;
  vec2 a=f*f,b=a*f;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*a+3.*b)/6.,w3=b/6.,w2=1.-w0-w1-w3;
  vec2 g0=w0+w1,g1=w2+w3;
  vec2 h0=(i-.5+w1/g0)/size,h1=(i+1.5+w3/g1)/size;
  return (textureLod(map,h0,0.)*g0.x+textureLod(map,vec2(h1.x,h0.y),0.)*g1.x)*g0.y
    +(textureLod(map,vec2(h0.x,h1.y),0.)*g0.x+textureLod(map,h1,0.)*g1.x)*g1.y;
}
// How grown and how withered the network is at a place: 0..1 each.
vec2 life(float a,vec2 front){
  return vec2(smoothstep(0.,.3,front.x-a),smoothstep(0.,.45,front.y-a));
}
float grown(vec4 c,float u){return c.y*life(u+c.z,front.xy).x;}
// The dead first shrivel, then sink into the stone.
float left(vec4 c,float u){return c.w*(1.-.8*smoothstep(0.,.45,old.x-u)-.2*smoothstep(.5,1.5,old.x-u));}
float raised(vec4 c,float u){return c.x+max(grown(c,u),left(c,u));}
// Other cords keep a margin round the letters: there they thin and go dark. The
// stone stays as it is.
float hushed(vec2 q){
  if(mineAt.z<=0.)return 0.;
  vec2 uv=writingAt(q);
  if(any(greaterThan(abs(uv-.5),vec2(.5))))return 0.;
  // The letters' own cover, seen blurred by about an x-height.
  float wide=log2(1.*2048./mineRect.z);
  float cover=textureLod(mineLight,uv,wide).a+textureLod(mineLight,uv,wide+1.).a;
  return mineAt.z*smoothstep(.006,.05,cover)*smoothstep(0.,.3,mineAt.x)*(1.-smoothstep(.6,1.,mineAt.y));
}
// A bone which lies right under the word sinks into the earth there, and only
// there, or no letter could be told from it.
// The stones, which are lower, stay as they are.
float settled(float h,float hush){return h>.018?mix(h,.018+.22*(h-.018),hush):h;}
float spent=0.;
float lowered(vec4 c,float u){
  float cord=max(grown(c,u),left(c,u));
  return c.x+cord*(1.-.88*spent);
}
// The word's cords bridge cracks and hollows, and are not bent into them.
float bed(vec2 q,float own){
  float near=textureLod(relief,onTile(q),4.5).x,wide=textureLod(relief,onTile(q),6.).x;
  return max(own,settled(max(near,wide),spent));
}
float wfoot_=0.; // the ground under one pixel, where the ray is now
float written(vec2 q){
  return mineAt.z>0.?textureLod(mine,writingAt(q),writingLod(wfoot_)).x:0.;
}
vec2 place(vec3 p){
  float u=log(length(p.xz));
  vec2 q=vec2(u+tile.z,atan(p.z,p.x)+bend.x*u);
  return q+vec2(-bend.y,bend.x)*textureLod(shift,onTile(q),0.).x;
}
float height(vec2 q,float lod){
  vec4 c=textureLod(relief,onTile(q),lod);
  spent=max(c.y,c.w)>.0004||c.x>.018?hushed(q):0.;
  c.x=settled(c.x,spent);
  float m=written(q);
  return m>.0001?max(lowered(c,q.x),bed(q,c.x)+m):lowered(c,q.x);
}
float solid(vec2 q,vec2 size){
  vec4 c=cubic(relief,onTile(q),size);
  spent=hushed(q);
  c.x=settled(c.x,spent);
  float m=mineAt.z>0.?cubic(mine,writingAt(q),vec2(textureSize(mine,0))).x:0.;
  return m>.0001?max(lowered(c,q.x),bed(q,c.x)+m):lowered(c,q.x);
}
float glare(vec2 q,float lod){
  float g=dot(textureLod(light,onTile(q),lod).rgb,vec3(.5));
  if(old.y>0.)g=mix(g,dot(textureLod(light2,onTile(q),lod).rgb,vec3(.5)),smoothstep(-.4,.2,q.x-front.x));
  if(mineAt.z>0.)g+=dot(textureLod(mineLight,writingAt(q),writingLod(exp2(lod)*tile.x/2048.)).rgb,vec3(.5));
  return g;
}
void main(){
  vec3 ro=cameraPosition/unit,rd=normalize(ray);
  float slope=tile.w,top=slope+.155;
  // Down to the cone that holds everything. As it turns inside out it passes through a
  // plane, where the root below has no digits left: a slightly higher cone holds it too.
  if(abs(top)<.04)top=.04;
  float flat2=dot(rd.xz,rd.xz),a=rd.y*rd.y-top*top*flat2,b=ro.y*rd.y-top*top*dot(ro.xz,rd.xz),
    c=ro.y*ro.y-top*top*dot(ro.xz,ro.xz);
  float disc=b*b-a*c,t=0.;
  bool hit=false;
  if(disc>0.){
    float root=sqrt(disc),t0=(-b-root)/a,t1=(-b+root)/a,up=sign(top);
    if(t0>t1){float x=t0;t0=t1;t1=x;}
    t=t0>0. && (ro.y+rd.y*t0)*up>=0.?t0:t1>0. && (ro.y+rd.y*t1)*up>=0.?t1:-1.;
    hit=t>0.;
  }
  // Already in among the bones.
  if(ro.y<top*length(ro.xz)){t=0.;hit=true;}
  vec3 haze=mix(inks[1],inks[0],.3)*.007*exp(-max(0.,rd.y)*7.);
  vec3 col=haze;
  float far=120.;
  if(hit && t<40.){
    float run=length(rd.xz),grade=1./(abs(rd.y)+(abs(slope)+1.4)*run);
    vec2 size=vec2(textureSize(relief,0));
    float texel=tile.x/size.x;
    vec3 p;
    vec2 q;
    float gap=0.,before=t;
    for(int i=0;i<56;i++){
      p=ro+rd*t;
      float r=length(p.xz);
      q=place(p);
      float lod=clamp(log2(pixel*t/(r*texel)),0.,7.);
      wfoot_=pixel*t/r;
      gap=p.y/r-slope-height(q,lod);
      if(gap<.0004)break;
      before=t;
      t+=max(gap*r*grade,.0012*t);
      if(t>40.)break;
    }
    if(gap<0.){
      float lo=before,hi=t;
      for(int i=0;i<4;i++){
        t=.5*(lo+hi);p=ro+rd*t;q=place(p);
        if(p.y/length(p.xz)-slope-height(q,0.)<0.)hi=t;else lo=t;
      }
    }
    p=ro+rd*t;q=place(p);
    float r=length(p.xz),foot=pixel*t/r,lod=clamp(log2(foot/texel),0.,7.);
    vec2 d=vec2(max(texel*1.1,foot),0.);
    float h=solid(q,size),hx=solid(q+d.xy,size)-solid(q-d.xy,size),hy=solid(q+d.yx,size)-solid(q-d.yx,size);
    vec2 g=vec2(hx,hy)/(2.*d.x);
    float steep=length(g);
    vec4 c0=cubic(relief,onTile(q),size);
    float made=textureLod(ground,onTile(q),lod).y; // 1 bone, -1 earth
    vec2 l=life(q.x+c0.z,front.xy);
    float tall=grown(c0,q.x),other=left(c0,q.x),dim=1.;
    bool before_=other>tall;
    if(before_){
      vec4 s=textureLod(strands2,onTile(q),0.);
      tall=other;dim=old.z;c0.z=s.y/max(s.x,1e-4)*step(.01,s.x);l=vec2(1.,smoothstep(0.,.45,old.x-q.x));
    }
    float alive=l.x*(1.-l.y)*dim;
    // A cord of the title, where it stands higher than what grew here before.
    bool word=false;
    float hush=0.,wfoot=writingLod(foot),along_=q.x+c0.z;
    vec2 wuv=writingAt(q);
    if(mineAt.z>0.){
      // What feeds the word goes dim round it, and gives up its bulk.
      hush=hushed(q);
      tall*=1.-.88*hush;
      vec4 m=cubic(mine,wuv,vec2(textureSize(mine,0)));
      if(m.x>max(tall,.015*spore.w)){
        word=true;tall=m.x;alive=1.;l=vec2(1.,0.);
        along_=q.x+mineCord.y;
      }
    }
    float vein=word?smoothstep(.004,.03,tall/spore.w):smoothstep(.0004,.0016,tall);
    vec2 cell=onTile(q);
    ivec2 texel_=ivec2(vec2(fract(cell.x),1.-abs(mod(cell.y,2.)-1.))*(size-1.)+.5);
    float kin=floor((before_?texelFetch(light2,texel_,0).a:texelFetch(light,texel_,0).a)+.5);
    // Fine grain of the stone, at whatever scale is seen.
    float fold=abs(q.y);
    vec2 gp=vec2(q.x,fold)*90.;
    float lifted=surge.z,fade=(1.-smoothstep(.002,.012,foot))*(1.-.25*lifted);
    vec2 bump=vec2(noise(gp+vec2(.6,0.))-noise(gp-vec2(.6,0.)),noise(gp+vec2(0.,.6))-noise(gp-vec2(0.,.6)));
    vec2 fineBump=vec2(noise(gp*5.+vec2(.6,0.))-noise(gp*5.-vec2(.6,0.)),noise(gp*5.+vec2(0.,.6))-noise(gp*5.-vec2(0.,.6)));
    g+=(1.-vein)*fade*(.35*bump+.3*fineBump*(1.-smoothstep(.0003,.003,foot)));
    // How a step in (radius, angle) moves on the twisted ground.
    vec2 w=vec2(.004,0.);
    float du=(textureLod(shift,onTile(q+w.xy),0.).x-textureLod(shift,onTile(q-w.xy),0.).x)/(2.*w.x),
      da=(textureLod(shift,onTile(q+w.yx),0.).x-textureLod(shift,onTile(q-w.yx),0.).x)/(2.*w.x);
    du+=bend.x*da;
    mat2 way=mat2(1.-bend.y*du,bend.x*(1.+du),-bend.y*da,1.+bend.x*da);
    // From high above, the bones need more modeling to stay solid.
    g=g*way*(1.+.9*lifted*smoothstep(.2,.8,made));
    g.x+=slope+h;
    // Radial, up, tangential.
    vec2 out_=p.xz/r;
    vec3 er=vec3(out_.x,0.,out_.y),et=vec3(-out_.y,0.,out_.x);
    vec3 n=normalize(vec3(0.,1.,0.)-g.x*er-g.y*et);
    vec3 view=-rd;
    float nv=max(0.,dot(n,view));
    // Shadow of the low light along the ground, and hollows.
    vec2 toward=vec2(dot(moonAt,er),dot(moonAt,et))/max(.05,length(moonAt.xz));
    float climb=moonAt.y/length(moonAt.xz),shade=1.;
    for(int i=1;i<8;i++){
      float k=.004*float(i*i)*.6+.003;
      float over=height(q+way*toward*k,lod+1.)-(h+k*climb+.001);
      shade=min(shade,1.-smoothstep(0.,.35*k+.001,over));
    }
    float open=exp(-16.*max(0.,height(q,lod+3.5)-h)-9.*max(0.,height(q,lod+5.5)-h));
    float a_=along_;
    if(word)kin=floor(mineCord.z+.5);
    // A stroke sends one ring of light outwards. When the pit turns, they never stop.
    float wave=front.w*bell((a_-front.z)*3.)+surge.y*1.6*pow(.5+.5*cos(tau*(a_*1.3-flow*.2)),9.);
    for(int i=0;i<${ringsMost};i++)wave+=rings[i].y*bell((a_-rings[i].x)*(a_>rings[i].x?9.:3.4));
    // What the veins throw on everything near them.
    vec2 uv=onTile(q);
    float seen=smoothstep(-.1,.5,front.x-q.x-.1)*(1.-smoothstep(-.1,.6,front.y-q.x-.1));
    vec2 e=vec2(.02,0.);
    vec3 cast_=(textureLod(light,uv,lod+3.).rgb*.9+textureLod(light,uv,lod+5.).rgb*1.3)*seen;
    if(old.y>0.){
      float then=(1.-smoothstep(-.1,.6,old.x-q.x-.1))*old.z;
      cast_=max(cast_,(textureLod(light2,uv,lod+3.).rgb*.9+textureLod(light2,uv,lod+5.).rgb*1.3)*then);
    }
    cast_*=1.-.3*hush;
    if(mineAt.z>0.)cast_+=(textureLod(mineLight,wuv,wfoot+4.).rgb*.3+textureLod(mineLight,wuv,wfoot+6.).rgb*.45)*(1.-mineAt.y);
    vec2 to=vec2(glare(q+e.xy,lod+4.)-glare(q-e.xy,lod+4.),glare(q+e.yx,lod+4.)-glare(q-e.yx,lod+4.))*way;
    vec3 from=normalize(er*to.x+et*to.y+vec3(0.,.02,0.));
    vec3 thrown=cast_*(1.+1.6*wave)*(.25+.75*max(0.,dot(n,from)))*1.5;
    float lit=max(0.,dot(n,moonAt))*shade;
    vec3 half_=normalize(moonAt+view);
    float wet=.6+.4*noise(gp*.21);
    float shine=pow(max(0.,dot(n,half_)),mix(30.,160.,wet)*(1.-.7*lifted))*shade*(.4+1.8*wet)*(1.-.8*lifted);
    float rim=pow(1.-nv,5.);
    float bone=smoothstep(.2,.8,made)*(1.-.9*hush);
    vec3 stone=mix(vec3(.026,.028,.034),vec3(.17,.145,.1)*open*open*mix(1.,smoothstep(-.1,.9,nv),.6*lifted)*(.25+.75*smoothstep(.25,.6,noise(gp*.13+3.)+.3*noise(gp*.6))),bone)*(.55+.9*noise(gp*.5));
    vec3 ground=stone*(moon*lit*2.2+vec3(.02,.018,.03)*open)+moon*shine*mix(.2,.07,bone)*(1.-.85*smoothstep(-.2,-.8,made))+stone*thrown*6.
      +thrown*pow(max(0.,dot(n,normalize(from+view))),24.)*.5+rim*haze*3.;
    // A height map has nothing to show on its steepest sides: let them be dark.
    ground*=mix(.35,1.,open)*mix(1.,.2,smoothstep(.9,3.,steep));
    // Quiet the wet highlights around the first branches. Skull ridges
    // remain visible when a vein travels over them.
    ground*=mix(.69,1.,max(lifted,bone));
    // Wet living jelly with light inside.
    vec3 ink=word?textureLod(mineLight,wuv,wfoot).rgb:(before_?textureLod(light2,uv,lod).rgb:textureLod(light,uv,lod).rgb)*(1.-.8*hush);
    float level=max(ink.r,max(ink.g,ink.b));
    int which=int(mod(kin,12.));
    // Grains stream inside, faster in the middle; the skin over them stays dark.
    float grains=noise(vec2(a_*210.-flow*11.,kin*7.+fold*300.)),clots=noise(vec2(a_*46.-flow*2.4,kin*3.+fold*70.));
    vec3 tint=ink/max(level,1e-3),hot=mix(tint,vec3(1.,.93,.8),.45);
    // The word's cords are thin, and nearly all flank: they keep the light of a heart.
    float core=word?.5+.5*nv*nv:nv*nv,heart=core*core*(.25+1.5*grains*clots);
    vec3 jelly=tint*tint*(.015+.06*lit)*open
      +(tint*level*(.1+.5*core*(.4+clots))+hot*level*1.5*heart+tint*wave*smoothstep(.0012,.0045,tall)*(.12+1.7*core))*alive;
    float sharp=pow(max(0.,dot(n,half_)),220.)*shade;
    // The word is a long run of one cord: broken up by its clots, and not as
    // glassy as a single short vein may be.
    if(word)jelly*=.9+.7*clots;
    // Follow the actual growing edge, including the delay down each fork.
    // Only the new cord carries this pearl of light. Never light a dead tip.
    if(!word&&!before_){
      float lag=front.x-a_;
      float bud=bell(10.*(lag-.22))*alive*(1.-hush);
      vec3 pearl=mix(tint,vec3(.92,1.,.83),.58);
      jelly+=pearl*bud*(1.05+2.1*core);
      // A softer trail picks out the shape of the fork in the overhead view.
      // Light a thin branch all the way across, leave a dark skin on thick ones.
      float thread=mix(1.,.35+.65*core,smoothstep(.001,.004,tall));
      jelly+=tint*(.13+.22*lifted)*thread*alive*(1.-hush)*min(1.,5.*level);
      ground+=pearl*.09*bud*bone*open*vein;
    }
    jelly+=moon*(sharp*(word?.3:1.6)+rim*.2);
    vec3 husk=vec3(.03,.026,.024)*(moon*lit*2.+.02)+moon*shine*.05;
    jelly=mix(jelly,husk,l.y);
    col=mix(ground,jelly,vein);
    col=mix(haze,col,exp(-fog*t*t));
    far=t;
  }
  gl_FragColor=vec4(max(col,0.),1.);
  vec4 clip=projectionMatrix*viewMatrix*vec4((ro+rd*min(far,20.))*unit,1.);
  gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);
}
`;
