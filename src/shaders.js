import { lamp, lightingGLSL } from './lighting.js';

export const noiseGLSL = /* glsl */ `
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash21(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
    mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
}
float fbm(vec2 p) {
  mat2 m=mat2(.82,.572,-.572,.82);
  float f=.53*noise(p);
  p=m*p*2.03; f+=.26*noise(p);
  p=m*p*2.04; f+=.135*noise(p);
  p=m*p*2.08; f+=.075*noise(p);
  return f;
}
`;
// The same phase is evaluated in world space for the lake reflection.
export const accents = /* glsl */ `
${lightingGLSL}
uniform vec4 strike,chase;
uniform vec2 grade;
float crest(float u){
  float p=mix(u,1.-u,step(chase.w,0.));
  float d=abs(p-chase.y)-chase.x;
  return strike.w*(1.-smoothstep(.0,chase.z,abs(d)));
}
vec3 glintColor(){
  return mix(vec3(1.,.36,.074),vec3(.124,.78,1.),smoothstep(-.62,.61,strike.z));
}
`;
export const common = /* glsl */ `
${accents}
uniform float clock;
uniform vec4 sound;
uniform float bands[12];
uniform float windShift;
uniform vec3 fogColor;
uniform vec2 fogRange;
uniform vec3 skyLight;
uniform vec3 bounce;
uniform vec3 keyLight;
uniform vec3 keyDir;
uniform vec4 localPos[10];
uniform vec4 localTint[10];
uniform float room,viaduct;
uniform highp sampler2D neuralB;
uniform int villageRow,expressRow;
float mist(float dist) {
  float t=max(0.,dist-fogRange.x) / fogRange.y;
  return 1.-exp(-t*(.6+t));
}
float flicker(float t){
  return .88+.09*sin(t*6.56)+.075*sin(13.52*t)+.068*sin(t*2.21)*sin(t*15.89);
}
${typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA ? 'uniform int muteLamp;' : ''}
// Phase selects a network cell and a note, never the lighting role.
// Candle flicker and slow fairy-light twinkles continue in silence.
float twinkle(float p,int kind){
  if(p==0.)return 1.;
  int first=kind==${lamp.coach}?expressRow:villageRow;
  ivec2 cell=ivec2(int(abs(p)*49.) & 127,first+(int(abs(p)*5.) & 1));
  vec4 lantern=texelFetch(neuralB,cell,0);
  if(p<0.)return flicker(clock-.02*p+.5*lantern.x)*(1.+.12*lantern.z);
  return .77+.136*sin(clock*1.52+p+lantern.y)+.112*lantern.z+.057*lantern.w;
}
float accentAt(vec3 at,float p,int kind){
  ${typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA ? 'if(kind==muteLamp)return 0.;' : ''}
  if(kind!=${lamp.house} && kind!=${lamp.coach})return 0.;
  float note=bands[int(mod(floor(abs(p)*2.17),12.))];
  float wave=crest(.5+.051*at.x+.033*at.y);
  return clamp(.86*wave+note*(.42+.24*strike.y),0.,1.);
}
vec3 lampLight(vec3 tint,vec3 at,float p,int kind){
  float cue=accentAt(at,p,kind);
  vec3 color=mix(tint,glintColor()*length(tint),.26*cue);
  return color*mix(twinkle(p,kind),2.03,cue);
}
`;
export const solidVertex = /* glsl */ `
${common}
attribute vec3 finish;
varying vec3 norm, pos, loc, albedo;
varying vec3 style;
varying vec3 lightFill;
void main(){
  style=finish;
  albedo=instanceColor;
  mat4 m=modelMatrix*instanceMatrix;
  vec4 w=m*vec4(position,1.);
  vec3 len2=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
  vec3 n=normalize(mat3(m)*(normal/max(len2,vec3(.0000001))));
  norm=n;
  pos=w.xyz;
  loc=position*sqrt(len2);
  vec3 fill=vec3(0.);
  for(int i=2;i<10;i++){
    vec4 lp=localPos[i];
    vec3 d=lp.xyz-w.xyz;
    float r2=dot(d,d);
    float wgt=max(0.,1.-r2*lp.w);
    vec3 l=d*inversesqrt(.0001+r2);
    fill+=localTint[i].rgb*(wgt*wgt*max(0.,dot(l,n)*.72+.28)/(1.+r2*.52));
  }
  lightFill=fill;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const solidFragment = /* glsl */ `
${common}
${noiseGLSL}
varying vec3 norm,pos,loc,albedo,style,lightFill;
float highlight(vec3 v,vec3 l,vec3 n,float gloss){
  float nh=max(dot(normalize(l+v),n),.0);
  return pow(nh,gloss);
}
void main(){
  float distanceToEye=distance(pos,cameraPosition);
  vec3 v=normalize(cameraPosition-pos), n=normalize(norm);
  float nv=sat(dot(n,v)), edge=pow(1.-nv,3.);
  float hemi=n.y*.5+.5;
  int kind=int(style.x+.5);
  float metal=kind==1?style.y:0.;
  vec3 base=albedo;
  float rough=.64;
  vec3 emissive=vec3(0.);
  if(kind==1) {
    rough=mix(.56,.18,metal);
  }else if(kind==2){
    vec2 board=vec2(loc.x+loc.z*.88,loc.y+.75*loc.z);
    float warp=noise(board*vec2(1.4,8.)+float(gl_FrontFacing)*2.);
    float ring=sin(board.y*130.+warp*10.+sin(21.*board.x)*.37);
    float grain=noise(board*vec2(11.,84.)+warp);
    base*=.72+.4*grain+.14*ring+.095*warp;
    rough=.39;
  }else if(kind==3){
    float grit=hash21(floor(pos.xz*210.));
    float ripple=noise(pos.xz*2.5+pos.y);
    base*=.88+.18*ripple;
    base+=vec3(.48,.6,.83)*smoothstep(.994,1.,grit)*max(n.y,0.);
    rough=.82;
  }else if(kind==4){
    vec2 p=loc.xy*vec2(37.,29.)+loc.z*12.;
    float stitch=abs(fract(p.y+abs(fract(p.x)-.5)*.72)-.5);
    base*=.69+.36*smoothstep(.025,.24,stitch);
    rough=.93;
  }else if(kind==5){
    float stone=noise((pos.xy+pos.z*.78)*4.);
    base*=.68+.48*stone+.085*noise(pos.xz*44.+pos.y*24.);
    rough=.85;
  }else if(kind==6) {
    rough=.89;
    base*=.78+.48*edge+.14*noise(loc.xy*160.);
  }else if(kind>=${lamp.steady}){
    emissive=lampLight(albedo,pos,style.z,kind)*style.y*(.68+.32*nv);
    base*=.32;
  }
  vec3 sun=normalize(keyDir);
  vec3 ambient=mix(bounce,skyLight,hemi);
  vec3 diffuse=ambient+lightFill+keyLight*max(dot(n,sun)*.84+.16,0.);
  float specPower=mix(215.,9.,rough);
  float fresnel=.035+.28*edge;
  float shine=(1.-rough)*(1.-rough);
  vec3 spec=keyLight*highlight(v,sun,n,specPower)*shine;
  vec3 refl=reflect(-v,n);
  for(int i=0;i<2;i++){
    vec3 d=localPos[i].xyz-pos;
    float r2=dot(d,d);
    float wgt=sq(max(0.,1.-r2*localPos[i].w));
    vec3 l=d*inversesqrt(.0001+r2);
    vec3 lamp=localTint[i].rgb*(wgt/(1.+r2*.39));
    if(localTint[i].a>0.) lamp*=flicker(clock+localTint[i].a);
    diffuse+=lamp*max(0.,dot(l,n)*.8+.2);
    spec+=lamp*highlight(v,l,n,specPower*.67)*shine*1.38;
  }
  vec3 outColor=base*diffuse;
  if(metal>0.) {
    vec3 env=mix(bounce,skyLight,sat(refl.y*.75+.4));
    env+=vec3(1.,.71,.33)*(.74*exp(-abs(refl.y-.34)*10.)+.16);
    env+=vec3(.83,.87,1.)*1.75*smoothstep(.5,.83,refl.y);
    env+=vec3(1.,.55,.145)*2.45*smoothstep(.915,.998,cos(14.*refl.x+3.*refl.y))*(1.-smoothstep(.08,.5,abs(refl.y-.15)));
    outColor=mix(outColor,base*(diffuse*.51+env),metal);
  }
  if(viaduct>.5){
    float shade=(1.-smoothstep(.4,3.34,pos.y))*(1.-smoothstep(-2.,.75,pos.z));
    outColor*=mix(vec3(1.),vec3(.076,.156,.39),shade);
    outColor*=1.-.36*(1.-smoothstep(.03,.32,abs(pos.z)))*(1.-smoothstep(1.,3.,pos.y));
  }
  outColor+=spec*mix(vec3(.23),base*1.6,metal);
  outColor+=fresnel*ambient*mix(.38,1.68,metal);
  if(kind==4||kind==6)outColor+=edge*base*.33;
  outColor+=emissive;
  gl_FragColor=vec4(mix(outColor,fogColor,mist(distanceToEye)),1.);
}
`;
export const glowVertex = /* glsl */ `
${common}
attribute vec3 positionWorld, tint;
attribute vec4 config;
varying vec2 vUv;
varying vec4 vColor;
void main(){
  vec4 w=modelViewMatrix*vec4(positionWorld,1.);
  float radius=config.x*length(modelMatrix[0].xyz);
  vec3 at=(modelMatrix*vec4(positionWorld,1.)).xyz;
  vec3 light=lampLight(tint,at,config.y,int(config.w+.5));
  vColor=vec4(light*(.77*(1.-mist(-w.z))),config.z);
  vUv=position.xy;
  w.xy+=position.xy*radius;
  w.z+=radius*.132;
  gl_Position=projectionMatrix*w;
}
`;
export const glowFragment = /* glsl */ `
varying vec2 vUv;
varying vec4 vColor;
void main(){
  vec2 u=abs(vUv);
  float d=length(u);
  if(d>1.) discard;
  float halo=.32*exp(-d*4.55)+.44*exp(-15.*d);
  if(vColor.a>0.) {
    float a=min(u.x,u.y)*57.+d*3.1;
    halo+=vColor.a*exp(-a)*1.36;
    halo+=vColor.a*exp(-abs(u.x-u.y)*40.-d*5.)*.64;
  }
  gl_FragColor=vec4(vColor.rgb*(halo*(1.-d*d)),1.);
}
`;
export const screenVertex = /* glsl */ `
varying vec2 st;
void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`;
