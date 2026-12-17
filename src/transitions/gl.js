// Both sources have already been tone mapped. Work in image coordinates,
// with aspect-correct distances for lenses, hexagons and the dust stream.
import * as T from 'three';
import { screenVertex, noiseGLSL } from '../shaders.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { lanes } from './direction.js';

const field = /* glsl */ `
${noiseGLSL}
uniform sampler2D oldImage,newImage;
uniform vec2 aspect;
uniform vec4 pathA,pathB,pulse;
uniform float turn,hand,salt,height;
uniform int style;
const float tau=6.28318530718;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float hub(){return pathA.x;}
vec2 center(){return vec2(.27,.32)*pathA.yz;}
float bend(){return pathB.y;}
float focus(){return pathA.w;}
vec2 frame(vec2 p){return .5+.5*p;}
float gauss(float v){return exp(-v*v);}
float flow(float value){return .5+.5*sin(value);}
vec2 hex(vec2 p){
  const vec2 cell=vec2(1.7320508,1.);
  vec2 a=mod(p,cell)-.5*cell, b=mod(p+.5*cell,cell)-.5*cell;
  return dot(a,a)<dot(b,b)?a:b;
}
float bevel(vec2 p){
  p=abs(p);return max(p.y,dot(p,vec2(.8660254,.5)));
}
float sizeHex(){return 5.74-.89*sin(salt);}
float slant(){return .324*turn+.17*focus();}
float axis(vec2 q,float a){return (rot(a)*q).x/(abs(cos(a))+abs(sin(a)));}

// Signed travel relative to the local front. Both shaders use this field,
// so a particle can take its color from one world and land in the next.
float gate(vec2 uv,out vec4 aux){
  float p=hub(), k=bend();
  vec2 h=uv*2.-1., z=h*aspect, v=(h-center())*aspect;
  vec2 a=vec2(hand*h.x,h.y);
  float f;
  aux=vec4(0.);
  if(style==0){
    // A deep-water crest with finer ripples riding the swell.
    vec2 q=rot(slant())*vec2(hand*z.x,z.y);
    float ridge=sin(3.8*q.y+turn-3.1*p+.61*k);
    float spume=fbm(vec2(4.25*q.x,7.*q.y)+salt+vec2(-2.4,1.7)*p);
    f=.5+.342*axis(a,slant())+.074*ridge+.028*sin(8.41*q.y+1.7*k+7.*p)+.081*(spume-.5);
    aux=vec4(q,ridge,spume);
  }else if(style==1 || style==4){
    float rad=length(v);
    float r=rad/length((1.+abs(center()))*aspect);
    float angle=atan(v.y,v.x+1.e-6);
    float spiral=angle+hand*(.89*rad-1.19*p+.26*focus());
    float feather=sin(7.*spiral+turn);
    if(style==1){
      // A seven-blade aperture. The outer edge of each leaf curls first.
      f=.042+.85*pow(r,1.29)+(.067+.031*k)*feather*smoothstep(0.,.32,r)
        +.023*cos(14.*spiral+turn*2.);
    } else {
      f=.046+.902*pow(r,1.35)+.017*sin(3.*angle+turn+3.1*p)*k;
    }
    aux=vec4(angle,rad,spiral,feather);
  }else if(style==2){
    vec2 q=rot(.15*turn)*z*sizeHex();
    vec2 tile=hex(q);
    vec2 id=q-tile;
    float flick=hash21(floor(id*3.)+salt);
    f=.5+.281*axis(a,slant())-.089*h.y+.13*(flick-.5)+.054*sin(.69*id.y+turn+.39*id.x);
    aux=vec4(tile,bevel(tile),flick);
  }else if(style==3){
    // Smaller and larger flocks encounter a diagonal stream at different times.
    vec2 q=rot(.19*turn)*z;
    vec2 stream=q+.15*vec2(sin(q.y*4.+salt+p),cos(q.x*3.-turn-2.1*p));
    float n=fbm(2.21*stream+salt);
    float mote=hash21(floor(z*87.));
    f=.5+.29*axis(a,.54+slant())+.287*(n-.5)+.14*(mote-.5);
    aux=vec4(stream,n,mote);
  }else if(style==5){
    // Interleaving silk bands, with a thin woven edge.
    vec2 q=rot(.24*turn)*z;
    float row=(q.y+.114*sin(2.6*q.x+turn+1.32*p)+.056*sin(4.3*q.x+q.y*3.+k))*4.7;
    float stripe=floor(row),g=fract(row);
    float direction=-sin(3.141593*row)/max(.125,abs(sin(3.141593*row)));
    float speed=.119*sin(1.97*row+turn+.28*k);
    f=.5+.269*direction*axis(a,.24*turn)+speed+.034*sin(tau*g);
    aux=vec4(q.x,g,stripe,direction);
  }else if(style==6){
    // The outline of a drop is carried along by a second flow field.
    vec2 q=rot(.42*turn)*v;
    vec2 u=q*1.92+salt;
    vec2 vel=vec2(fbm(u+.37*p),fbm(u.yx+vec2(-.33*p,17.)));
    vec2 dye=u+(1.54+.35*k)*(vel-.5);
    float ink=fbm(dye+.25*sin(dye.yx*2.+p));
    float r=length(v)/length((1.+abs(center()))*aspect);
    f=.187+.54*r+.49*(ink-.5)+.138*(vel.x-.5);
    aux=vec4(vel,ink,r);
  }else{
    // Fold alternating faces over a moving spine.
    vec2 q=rot(.21*turn)*vec2(hand*z.x,z.y);
    float row=q.x*3.16;
    float page=floor(row);
    float local=fract(row);
    float signX=mod(page,2.)*2.-1.;
    f=.5+.266*axis(a,.21*turn)+.058*h.y+.105*sin(page*1.76+turn)+.057*(local-.5)*signX;
    aux=vec4(local,signX,page,q.y);
  }
  float span=style==3?.224:style==2?.144:style==7?.162:.094;
  return p*(1.+2.*span)-span-clamp(f,.018,.982);
}
vec3 tint(float x) {
  return .55+.39*cos(tau*(vec3(.0,.71,.39)+.51+.25*pathB.w+.104*x));
}
`;
export const fragment = /* glsl */ `
${field}
varying vec2 st;
void main(){
  vec4 a;
  float p=hub(),d=gate(st,a);
  float grade=sin(3.14159265*p);
  float width=.077+.018*pathB.x;
  float f=smoothstep(-width,width,d);
  float rim=gauss(d*23.);
  float shade=1.;
  float drive=.89+.27*pathB.z+.21*pulse.x;
  float gleam=.58+.12*pathB.z+.11*pulse.z+.21*pulse.w;
  vec2 uv=st*2.-1., metric=(uv-center())*aspect;
  vec2 drift=vec2(0.);
  vec3 trim=vec3(0.);
  if(style==0){
    float swell=sin(29.*d+1.23*a.z);
    vec2 n=rot(-slant())*vec2(hand,.18*a.z);
    drift=n*(.061*swell+.034*sin(53.*d+3.2*a.w))*gauss(9.1*d)*drive;
    float foam=gauss(133.*(d+.023*a.w+.012*a.z))+.62*gauss(97.*(d+.043));
    float thread=gauss(146.*(d-.054+.021*a.z+.037*a.w));
    trim=mix(tint(a.w),vec3(.44,.92,.94),.67)*(.37*foam+.18*thread+.16*rim*(.5+a.w));
  }else if(style==1){
    float arc=gauss(42.*d);
    float leaf=flow(a.z*7.+turn+1.57);
    float seam=gauss(85.*(d-.04));
    drift=(rot(.19*hand*drive*rim)*metric-metric)+.056*metric*arc;
    shade=1.-.26*gauss((d-.018)*25.)*leaf;
    trim=tint(leaf+sin(2.*a.z))*(.32*arc+.21*seam+.25*gauss(d*114.))*(.67+.44*leaf);
  }else if(style==2){
    float q=smoothstep(-.141,.141,d), flip=sin(3.141593*q);
    vec2 dir=rot(.55*sin(12.*a.w+turn))*a.xy;
    // Back and front of one cell meet on a beveled glass edge.
    float face=abs(cos(3.141593*q));
    float side=abs(dir.x)*2.;
    float hinge=smoothstep(face-.08,face+.08,side);
    float bevelLight=gauss((a.z-.48)*43.);
    float shine=gauss((dir.x-(q-.5)*1.41)*18.);
    shade=1.-(.31+.17*hinge)*flip;
    f=smoothstep(.26,.74,q+.18*dir.x);
    drift=rot(-.15*turn)*vec2(dir.x*.84,dir.y*.27)*flip/sizeHex();
    trim=(.37*bevelLight+.19*shine+.13*hinge)*tint(a.w)*flip;
  }else if(style==3){
    f=smoothstep(-.18,.18,d);
    float haze=gauss(9.*d);
    vec2 vel=vec2(hand*(a.z+.61),sin(3.21*a.x+turn+2.*a.y));
    drift=vel*haze*(.049+.012*pathB.x)*drive;
    trim=tint(a.z)*(.042+.074*pow(a.w,3.))*haze;
    shade=1.-.19*haze;
  }else if(style==4){
    float wave=sin(58.*d-2.1*p);
    float lens=gauss(d*9.4);
    float glow=gauss(65.*d);
    vec2 norm=metric/(a.y+.09);
    drift=norm*lens*(.112*drive+.067*wave)+(rot(.11*hand*lens)*metric-metric);
    float ring=gauss(128.*(d-.052))+.39*gauss(102.*(d+.074));
    float rays=pow(flow(a.x*41.+5.*sin(9.*a.x)+5.3*p),5.);
    shade=1.-.26*lens;
    trim=mix(tint(1.4*wave),vec3(1.,.78,.4),.31)*(.55*glow+.21*ring+.14*rim+.15*rays*lens);
  }else if(style==5){
    float edge=gauss(34.*min(a.y,1.-a.y)), arch=sin(a.y*3.14159);
    drift=rot(-.24*turn)*vec2(a.w*.114*hand,.017*cos(a.z))*gauss(9.*d)*drive;
    float thread=.46+.54*flow(91.*a.y-4.*a.x+11.*p);
    trim=tint(a.z+.45*a.x)*(.36*edge*gauss(5.4*d)+rim*(.146+.074*thread));
    shade=1.-.35*gauss(8.*d)*(1.-arch);
  }else if(style==6){
    drift=gauss(12.*d)*.125*(a.xy-.5)*drive;
    shade=1.-.41*gauss((d-.011)*31.);
    float vein=gauss(158.*d)+.36*gauss(138.*(d+.029))+.24*gauss(172.*(d-.036));
    trim=(.36*vein+.064*gauss(d*17.))*mix(tint(a.z),vec3(1.,.67,.24),.56);
    f=smoothstep(-.037,.037,d);
  }else{
    float q=smoothstep(-.16,.16,d);
    float lift=sin(q*3.141593);
    float angle=a.y*(a.x-.5);
    float ridges=gauss(36.*(angle-.43));
    vec2 lead=rot(-.21*turn)*vec2(.31*(a.x-.5),.13*angle);
    drift=vec2(hand,1.)*lead*drive*lift;
    shade=1.-lift*(.39-.29*a.y+.34*angle);
    float burn=gauss(54.*(angle+q-.5));
    f=smoothstep(.29,.71,q-.32*angle);
    trim=tint(a.z*.73)*lift*(.46*ridges+.34*burn+.037);
  }
  vec2 shift=.5*drift*grade/aspect;
  vec2 src=clamp(st-f*shift,0.,1.);
  vec2 dst=clamp(st+(1.-f)*shift,0.,1.);
  vec3 old=texture2D(oldImage,src).rgb,newColor=texture2D(newImage,dst).rgb;
  vec3 color=mix(old,newColor,f)*(1.+grade*(shade-1.));
  // A local glint can borrow color from either side of the moving front.
  vec3 light=trim*gleam*grade*(.76+.54*max(old,newColor));
  gl_FragColor=vec4(color+(1.-.73*color)*light,1.);
}`;

const flights = /* glsl */ `
${field}
uniform highp sampler2D profiles;
varying vec4 paint;
varying vec2 xy;
void main(){
  int i=gl_InstanceID;
  float id=float(i);
  int lane=i%${lanes};
  vec4 a=mix(texelFetch(profiles,ivec2(0,lane),0),texelFetch(profiles,ivec2(2,lane),0),hub());
  vec4 b=mix(texelFetch(profiles,ivec2(1,lane),0),texelFetch(profiles,ivec2(3,lane),0),hub());
  vec2 jitter=vec2(hash21(vec2(id,salt)),hash21(vec2(salt,id+.15)));
  vec2 root=jitter*1.08-.04;
  vec4 v;
  float d=gate(root,v);
  float span=(style==3?.245:.109)*(.93+.27*b.x);
  float age=d/max(.048,span);
  float life=gauss(1.82*age)*sin(hub()*3.141593);
  vec2 dir=rot(turn+a.w+1.4*b.y+.74*age)*vec2(hand,.21);
  float speed=(.86+.27*a.x+.29*pulse.x)*(style==3?.23:.081);
  vec2 delta=speed*(dir*age+vec2(a.y,a.z)*.63*age*age);
  vec2 uv=root+.5*delta/aspect;
  float size=hash21(vec2(id+.01,salt));
  float r=(.74+1.68*size*size)*(style==3?2.4:1.)*(.83+.29*b.z+.14*pulse.z);
  xy=position.xy;
  float brightness=(.42+.32*size+.24*pulse.w+.15*pulse.z)*life;
  vec2 blob=rot(-turn-a.w)*xy*vec2(1.35+.79*abs(age),1.)*r;
  vec2 where=uv*2.-1.+blob*2./(aspect*height);
  gl_Position=life>.005?vec4(where,0.,1.):vec4(2.,2.,0.,1.);
  vec3 old=texture2D(oldImage,root).rgb;
  vec3 target=texture2D(newImage,uv).rgb;
  vec3 color=mix(old,target,smoothstep(-.48,.48,age));
  paint=vec4(.158+color*.74+tint(b.w+.47*a.y)*.37,brightness);
}
`;
const glow = /* glsl */ `
varying vec4 paint;
varying vec2 xy;
void main(){
 float d=dot(xy,xy);
 gl_FragColor=vec4(paint.rgb,paint.a*(exp(-6.7*d)+.105*exp(-2.71*d)));
}`;

// One program for all fields, one instanced draw for all the lit trails.
// The tiny lane texture is uploaded just once per change of scene.
export class Projection {
  constructor() {
    this.scene = new T.Scene();
    const map = new T.DataTexture(new Float32Array(lanes * 16), 4, lanes, T.RGBAFormat, T.FloatType);
    map.needsUpdate = true;
    this.map = map;
    this.u = {
      oldImage: uniform(null),
      newImage: uniform(null),
      aspect: uniform(new T.Vector2()),
      pathA: uniform(new T.Vector4()),
      pathB: uniform(new T.Vector4()),
      pulse: uniform(new T.Vector4()),
      turn: uniform(0),
      hand: uniform(1),
      height: uniform(1),
      salt: uniform(0),
      style: uniform(0),
      profiles: uniform(map),
    };
    const surface = shader(this.u, screenVertex, fragment, { depthTest: false, depthWrite: false });
    const dust = shader(this.u, flights, glow, { ...additive, depthTest: false });
    this.scene.add(noCull(new T.PlaneGeometry(2, 2), surface));
    this.sparks = noCull(billboards(lanes * 96, {}), dust, 1);
    this.scene.add(this.sparks);
  }
  paint(renderer, camera, prev, next, pass, target) {
    const u = this.u;
    if (this.map.image.data !== pass.strands) {
      this.map.image.data = pass.strands;
      this.map.needsUpdate = true;
    }
    u.oldImage.value = prev.texture;
    u.newImage.value = next.texture;
    const short = Math.min(next.width, next.height);
    u.aspect.value.set(next.width / short, next.height / short);
    u.height.value = short;
    u.pathA.value.fromArray(pass.controls);
    u.pathB.value.fromArray(pass.controls, 4);
    u.pulse.value.fromArray(pass.sound);
    u.style.value = pass.choice;
    u.turn.value = pass.turn;
    u.hand.value = pass.hand;
    u.salt.value = pass.salt;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, camera);
  }
}
