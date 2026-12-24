// What the floor of the nave does to the things on it, and what the fire below does to the floor.
//
// From recordings (src/radio/contact.js, the knock network): the time course of a candle's hop and
// rocking when a wave has thrown it, and of the flare where a slab strikes the fire.
// Staging: riding the slab (the slab's own motion), when a slab reaches the fire, the rings, the
// sparks and the flames going out.
import * as T from 'three';
import { Contact, steps } from './contact.js';
import { stillGLSL } from './nave-words.js';

const ROWS = 3,
  LEVELS = 25,
  STEP = 0.05;

// Which slab lies under a place, and how it moves. Needs way, bow, fold, clock, gives(), hash1(), turn().
export const floorGLSL = /* glsl */ `
${stillGLSL}
uniform vec4 shake[4];  // swells that run away from us: distance, strength, speed
uniform highp sampler2D jolts;
const float SX=1.25,SZ=1.2;
struct Slab{vec3 mid,to;float a,c,open,key;};
vec2 slabOf(vec2 xz){return vec2(floor(xz.x/SX+9.),floor((way.x-xz.y)/SZ));}
float slabKey(vec2 cell){return hash1((cell.y+floor(way.y+.5)*5.)*8.3+cell.x*1.37);}
Slab slab(vec2 cell){
  Slab s;
  float x=(cell.x-8.5)*SX,z=way.x-(cell.y+.5)*SZ,key=slabKey(cell);
  float d=max(-z,0.),k2=hash1(key*77.),k3=hash1(key*131.);
  // How far this one has given way. The middle goes first.
  float open=gives(abs(x),key),wave=0.;
  for(int j=0;j<4;j++){float w=(d-shake[j].x)*.34;wave+=shake[j].y*exp(-w*w);}
  float lift=wave*(.16+.3*key*key)*resting(x,d),sink=open*open*(9.+16.*k2),hang=sin(clock*.5+key*30.)*.3*open;
  s.a=(lift*.5+open*2.4)*((k2-.5)*1.6);s.c=(lift*.5+open*2.4)*((k3-.5)*1.6);
  s.mid=vec3(x,-.25,z);
  s.to=vec3(x+sign(x)*open*1.6*k3,-.25+lift-sink+hang+.035*(key-.5),z);
  s.open=open;s.key=key;
  return s;
}
vec3 carried(Slab s,vec3 v){v.yz=turn(s.a)*v.yz;v.xy=turn(s.c)*v.xy;return v;}
// A thing that stands on a slab: where a point of it is now.
vec3 ride(Slab s,vec3 p){return carried(s,p-s.mid)+s.to;}
vec4 joltAt(int row,float k){
  float x=clamp(k,0.,1.)*${steps - 1}.;
  int i=int(min(floor(x),${steps - 2}.));
  return mix(texelFetch(jolts,ivec2(i,row),0),texelFetch(jolts,ivec2(i+1,row),0),x-float(i));
}
// The crest of a swell throws what stands there: x the hop in sizes of the thing, yz how it rocks,
// w the draught on its flame.
vec4 jolt(vec3 foot,float key){
  float d=max(-foot.z,0.);
  vec4 sum=vec4(0.);
  for(int j=0;j<4;j++){
    // It lets go as the crest passes, a moment after the slab has risen.
    float age=(shake[j].x-d)/max(shake[j].z,1.)-.05;
    if(age<=0.||age>=1.5) continue;
    int row=int(mod(floor(key*91.),${ROWS}.));
    float force=shake[j].y*shake[j].w;  // a third for reduced motion
    sum.xyz+=joltAt(row,age/1.5).xyz*force;
    sum.w+=smoothstep(0.,.12,age)*smoothstep(1.3,.3,age)*force;
  }
  return sum*smoothstep(24.,14.,d)*smoothstep(-.5,.5,d);
}
`;

// When each slab last went into the fire, and came out of it.
const crossingGLSL = /* glsl */ `
uniform vec2 crossed[${LEVELS}];  // when the floor's opening last rose past a level, and fell below it
// xy: where the slab meets the fire, zw: seconds since it went in and since it came out.
vec4 landing(vec2 cell){
  float x=(cell.x-8.5)*SX,z=way.x-(cell.y+.5)*SZ,key=slabKey(cell);
  float open=sqrt((-.25-DEEP)/(9.+16.*hash1(key*77.)));
  float at=(open+abs(x)*.12+.5*key)/2.1/${STEP};
  vec2 ago=vec2(1e3);
  if(at<${LEVELS - 1}.&&fold.x<.5){
    int i=int(floor(at));
    vec2 a=crossed[i],b=crossed[i+1];
    for(int c=0;c<2;c++){
      float t=b[c]<-50.?-99.:a[c]<-50.?b[c]:mix(a[c],b[c],at-float(i));
      if(t>-50.) ago[c]=clock-t;
    }
  }
  return vec4(x+sign(x)*open*1.6*hash1(key*131.),z,ago);
}
`;

// Here and there, in a patch of four by four, a slab strikes hard enough to be seen across the river.
const strikerGLSL = /* glsl */ `
float rowsGone(){return floor(way.y+.5)*5.;}
// The striker of a patch, as a cell of the floor now.
vec2 strikerIn(vec2 patch_){
  float h=hash1(patch_.x*7.13+patch_.y*3.71);
  if(hash1(h*41.+.7)<.25) return vec2(-1.);
  return patch_*4.+floor(vec2(h,hash1(h*97.+.3))*4.)-vec2(0.,rowsGone());
}
`;

// For lavaFragment: the fire where slabs strike it. x the burst, y the ring running out, z the dark
// trough behind it, w the melt under any other slab going in.
export const splashGLSL = /* glsl */ `
${crossingGLSL}
${strikerGLSL}
vec4 splashes(vec3 p){
  vec4 sum=vec4(0.);
  // Slabs drift outward as they fall.
  vec2 at=vec2((p.x-.8*clamp(p.x/1.5,-1.,1.))/SX+9.,(way.x-p.z)/SZ);
  vec2 first=floor((at+vec2(0.,rowsGone()))/4.-.5);
  for(int j=0;j<2;j++) for(int i=0;i<2;i++){
    vec2 cell=strikerIn(first+vec2(float(i),float(j)));
    if(cell.x<0.||cell.x>17.||cell.y<0.) continue;
    vec4 l=landing(cell);
    float age=min(l.z,l.w);
    if(age<=0.||age>=2.) continue;
    vec2 v=p.xz-l.xy;
    float turned=atan(v.y,v.x),lot=hash1(cell.x*13.+(cell.y+rowsGone())*7.);
    float r=length(v)*(1.+.22*sin(turned*3.+lot*40.)+.12*sin(turned*7.+lot*90.));
    float glow=joltAt(int(mod(cell.x+cell.y,${ROWS}.)),age/2.).w,fade=smoothstep(0.,.1,age)*smoothstep(1.7,.8,age);
    float hard=(l.z<l.w?1.:.55)*(.6+.8*lot),out_=.5+(1.2+1.3*lot)*sqrt(age);
    sum.x=max(sum.x,hard*(.5*glow+1.1*exp(-age*2.4))*fade*exp(-r*r*.8));
    sum.y=max(sum.y,hard*fade*exp(-age*.9)*1.3*exp(-sq((r-out_)*4.)));
    sum.z=max(sum.z,hard*fade*exp(-sq((r-out_+.55)*2.6)));
  }
  vec4 own_=landing(floor(at));
  sum.w=smoothstep(0.,.12,own_.z)*exp(-own_.z*2.5);
  return sum;
}
`;

// The burst thrown up where a striker goes in: a gout of fire that leaps and falls back, and lumps
// of the crust.
export const SPARKS = 9,
  PATCHES = 6 * 20;
export const sparkVertex = (stage, space) => /* glsl */ `
${stage}
${space}
${floorGLSL}
${crossingGLSL}
${strikerGLSL}
varying vec2 st;varying float far,heat,tumble,gout;
void main(){
  int i=gl_InstanceID/${SPARKS},each=gl_InstanceID-i*${SPARKS};
  vec2 cell=strikerIn(vec2(float(i-6*(i/6)),float(i/6)+floor(rowsGone()/4.)));
  st=position.xy;
  gl_Position=vec4(2.,2.,2.,1.);
  if(cell.x<0.||cell.x>17.||cell.y<0.||cell.y>=55.) return;
  vec4 l=landing(cell);
  float s=hash1(float(i)*3.1+float(each)*17.7),s2=hash1(s*91.),s3=hash1(s*57.);
  float age=l.z-s3*.08,life=.8+.9*s2;
  if(each==0){
    // It rises out of the fire where the slab went under, and sinks into it again.
    float lived=l.z/1.3;
    if(l.w<l.z||lived<=0.||lived>=1.) return;
    float lot=hash1(float(i)*5.3+cell.x+cell.y*.7),high=(2.6+2.6*lot)*sin(3.1416*pow(lived,.6));
    vec3 n=vec3(0.),eye,foot=bend(vec3(l.x,DEEP,l.y),0.,n,eye),top=bend(vec3(l.x,DEEP+high,l.y),0.,n,eye);
    if(-l.y>way.z) return;
    far=length(foot-cameraPosition);
    gout=1.;heat=1.-lived*lived;tumble=lot*6.3+l.z*9.;
    vec4 e=viewMatrix*vec4(mix(foot,top,st.y*.5+.5),1.);
    e.x+=st.x*(.8+.7*lot)*(.5+.5*heat);
    gl_Position=projectionMatrix*e;
    return;
  }
  gout=0.;
  if(l.w<l.z||age<=0.||age>=life) return;
  // Lumps of the crust, thrown wide and unevenly, falling back.
  float up_=4.+10.*s2*s2;
  vec3 v=vec3((s-.5)*8.,up_-13.*age,(s3-.5)*6.);
  vec3 p=vec3(l.x+(s2-.5)*.4,DEEP+.1,l.y+(s-.5)*.4)+vec3(v.x,up_-6.5*age,v.z)*age;
  if(p.y<DEEP||-p.z>way.z) return;
  vec3 n=vec3(0.),eye,q=bend(p,0.,n,eye),ahead=bend(p+v*.035,0.,n,eye);
  far=length(q-cameraPosition);
  heat=(1.-age/life)*smoothstep(0.,.06,age);
  vec4 e=viewMatrix*vec4(q,1.),f=viewMatrix*vec4(ahead,1.);
  // Drawn out along its flight.
  vec2 along=f.xy-e.xy;
  float run=length(along);
  along=run>1e-4?along/run:vec2(0.,1.);
  float thick=.07+.2*s3*s3;
  e.xy+=along*st.y*(thick+.4*run)+vec2(along.y,-along.x)*st.x*thick;
  tumble=s*6.3+age*(9.*s2-4.5);
  gl_Position=projectionMatrix*e;
}
`;
export const sparkFragment = /* glsl */ `
uniform vec3 airs[4];
varying vec2 st;varying float far,heat,tumble,gout;
void main(){
  if(gout>.5){
    // Tongues that lick upward, ragged at the edge, hottest at the root.
    float y=st.y*.5+.5,x=st.x+.28*y*sin(7.*y-tumble)+.12*sin(17.*y-1.7*tumble);
    float wide=(1.-y)*(.75+.25*sin(11.*y-2.*tumble))*smoothstep(0.,.12,y);
    float fork=abs(x-.45*y*sin(tumble*.5))-.45*wide*step(.25,y);
    float body=smoothstep(.1,-.08,min(abs(x)-wide,fork));
    float core=smoothstep(.0,-.4,abs(x)-wide)*(1.-y);
    vec3 fire_=mix(airs[3]*1.5,vec3(2.1,.75,.08),1.-y)+vec3(.6,.8,.35)*core*core;
    gl_FragColor=vec4(fire_*body*heat*1.3*exp(-far*.012),1.);
    return;
  }
  // A broken lump, not a dot: uneven, hard-edged, its crust dark on one side.
  float co=cos(tumble),si=sin(tumble);
  vec2 q=mat2(co,si,-si,co)*st;
  float lump=smoothstep(.06,-.06,max(max(abs(q.x)*1.25,abs(q.y)*1.7),abs(.8*q.x+q.y))-.8);
  vec3 c=mix(airs[3]*1.4,vec3(1.7,.8,.2),heat*heat)*(.7+.3*q.y);
  gl_FragColor=vec4(c*lump*sqrt(heat)*1.5*exp(-far*.015),1.);
}
`;

export class Floor {
  constructor(models, seed) {
    const touch = new Contact(models, seed),
      data = new Float32Array(steps * ROWS * 4),
      o = new Float64Array(6);
    let e;
    for (let row = 0, id = 0; row < ROWS; row++) {
      // A thing that is thrown and comes down on its foot again.
      for (let tries = 0; tries < 8; tries++) {
        e = touch.knock('candle' + id++, { vn: 0.9, vt: 0.5, tilt: 0.3, spin: 0.5 }, e);
        if (e.at(e.duration, o)[5] > 0.7) break;
      }
      for (let s = 0; s < steps; s++) {
        e.at((s / (steps - 1)) * e.duration, o);
        data.set([o[2], o[3], o[4], e.course[4 * s + 1]], 4 * (row * steps + s));
      }
    }
    this.jolts = new T.DataTexture(data, steps, ROWS, T.RGBAFormat, T.FloatType);
    this.jolts.minFilter = this.jolts.magFilter = T.NearestFilter;
    this.jolts.needsUpdate = true;
    this.crossed = Array.from({ length: LEVELS }, () => new T.Vector2(-99, -99));
    this.under = new Array(LEVELS).fill(true);
    this.open = 0;
  }
  // `open` is how far the floor is given way now, at time t.
  step(open, t) {
    // A change made behind the fold: nothing went through the fire that anyone saw.
    const jumped = Math.abs(open - this.open) > 0.3;
    this.open = open;
    for (let i = 0; i < LEVELS; i++) {
      const level = i * STEP,
        was = this.crossed[i];
      if (jumped) {
        was.set(-99, -99);
        this.under[i] = open < level;
      } else if (this.under[i] && open > level) {
        this.under[i] = false;
        was.x = t;
      } else if (!this.under[i] && open < level - 0.12) {
        this.under[i] = true;
        was.y = t;
      }
    }
  }
  dispose() {
    this.jolts.dispose();
  }
}
