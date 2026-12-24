import { stageGLSL } from './stage.js';
import { pieceGLSL } from './hide.js';
import { long } from './pulsar-dragon.js';
import { inner, pitch } from './pulsar-way.js';

export const stations = 144;
export const poleGLSL = /* glsl */ `
uniform float slope;
vec3 pole(){return vec3(-sin(slope),cos(slope),0.);}
`;
// The gas and the dragon are one thing. Here is how much gas there is at r: it is
// drawn off from the rim inwards, and spreads again from the ring it left.
export const leftGLSL = /* glsl */ `
uniform vec4 rest;   // outer edge, radius and half width of the new light, how bright its front
float left(float r){
  float d=abs(r-rest.y)-rest.z;
  return max(smoothstep(.55,-.55,r-rest.x),smoothstep(.6,-.6,d)*(1.+rest.w*bell(1.3*d)));
}
`;
// The streams close up into the coils of a serpent, with scales in rows like roof
// tiles. Gives how light it is here, how far it is gilded, and how solid.
export const coilGLSL = /* glsl */ `
uniform vec4 coil;   // how much, how far it has slid, the middle one, how many
vec3 coils(vec2 q,float r){
  float a=atan(q.y,q.x)/tau,w=(r-${inner})/${pitch}-a,n=floor(w),y=fract(w)*2.-1.;
  // Along the middle of a coil, so that every row lies straight across it.
  float l=tau*(a+n)*(${inner}+.5*${pitch}*(a+n+.5))-coil.y;
  float c=asin(.99*y)*1.75,x=l*2.5,row=floor(x),f=fract(x);
  float u=fract(c+.5*mod(row,2.))-.5,e=1.5*u*u,h=f-e;
  if(h<0.){u=fract(c+.5*mod(row-1.,2.))-.5;h=f+1.-1.5*u*u;}
  float round=sqrt(max(0.,1.-y*y));
  // The hole lights the inner side of every coil.
  float light=(.12+.85*round*round+.6*sat(-y)*round)*mix(.16,1.1,smoothstep(-.05,.8,h));
  float gilt=exp(-7.*h)*round;
  float tooth=abs(fract(l*.95)-.5)*2.,crest=smoothstep(.0,.12,y-1.+.62*tooth)*smoothstep(1.,.86,y);
  light=mix(light*smoothstep(1.,.86,abs(y)),1.15*tooth,crest);
  light*=1.+.9*pow(.5+.5*sin(l*.55),6.)*(.35+mass.x);
  return vec3(light,max(gilt,crest*.8),coil.x*smoothstep(.5,-.5,abs(r-coil.z)-coil.w));
}
`;
export const bentGLSL = /* glsl */ `
// What the hole does to the light on its way to us. The orbits are the same as those
// of the gas in the backdrop: b is how far from the middle a point appears.
vec3 bent(vec3 P,float twin,out float seen){
  float D=length(cameraPosition),r=length(P);
  vec3 z=cameraPosition/D;
  float c=dot(P,z)/r;
  vec3 side=P/r-z*c;
  float s=length(side);
  vec3 e=side/max(s,1.e-5);
  if(twin>.5){e=-e;s=-s;}
  float pull=2.84*(1.-c)/r,q=s,b=.5*r*(q+sqrt(q*q+pull));
  for(int i=0;i<2;i++){
    float d=asin(min(.99,b/D));
    q=s*cos(d)+c*sin(d);
    b=.5*r*(q+sqrt(q*q+pull));
  }
  float a=asin(min(.99,b/D));
  // Behind the shadow, or on the seam where the two images meet.
  seen=c>.12?1.:smoothstep(1.36,1.44,b)*smoothstep(.02,.05,abs(s));
  if(twin>.5)seen*=smoothstep(1.4,1.62,b)*step(c,0.)*smoothstep(.85,.6,-s);
  return cameraPosition+(e*sin(a)-z*cos(a))*distance(P,cameraPosition);
}
`;
const common = /* glsl */ `
${stageGLSL}
uniform vec3 inks[4],ember;
uniform vec4 fire,gulp;
uniform float lamp;
varying float gas;   // 0 is flesh, 1 is light
varying vec3 at,vN,inner;
varying vec4 tint;   // skin: shade, gold, light, matter
varying vec4 spot;   // station, part, how much is seen, seed
const vec3 key=normalize(vec3(-.5,.75,.62));
// The light that was swallowed: how far down it has come, and each gulp of it.
float within(){
  float f=-spot.x/${long}.;
  float full=fire.y*smoothstep(fire.x+.02,fire.x-.05,f);
  for(int i=0;i<4;i++)full+=1.5*bell((f-gulp[i])*26.)*step(0.,gulp[i])*(1.-gulp[i]);
  return full;
}
// The light of the disc at this place, drawn out in threads.
vec3 thread(float across,float down){
  float k=noise(vec2(across,down));
  vec3 c=mix(mix(dye[0],dye[1],.55),mix(dye[1],dye[2],.5),smoothstep(-3.4,.5,at.x));
  c=mix(c,mix(dye[2],vec3(1.,.95,.88),.3),smoothstep(-.4,3.2,at.x));
  return c*(.35+1.9*k*k);
}
vec3 lit(vec3 n,vec3 v,vec3 base,float gloss,float open){
  vec3 hub=normalize(-at);
  float far=1.+.05*dot(at,at);
  vec3 warm=mix(mix(dye[1],dye[2],smoothstep(-2.,3.,at.x)),vec3(1.,.9,.75),.35);
  float kd=dot(n,key);
  vec3 c=base*(vec3(1.12,1.05,1.)*sat(.85*kd+.15)*1.25+warm*lamp*2.6*sat(dot(n,hub)*.8+.2)/far+vec3(.05,.06,.12)*(1.+n.y))*mix(.16,1.,open);
  float edge=pow(1.-sat(dot(n,v)),3.);
  c+=mix(base,warm,.6)*edge*(.35+1.1*lamp*sat(dot(n,hub)+.4))*open;
  float a=sat(dot(normalize(key+v),n)),b=sat(dot(normalize(hub+v),n));
  c+=gloss*open*(vec3(1.,.97,.9)*(.55*pow(a,60.)+.09*pow(a,9.))+warm*lamp*.8*pow(b,30.)/far);
  return c;
}
`;
const posed = /* glsl */ `
${common}
uniform highp sampler2D spine;
uniform vec4 bearing,crown;  // where the skull points, how wide the jaw; its up, roll of the legs
uniform float size,second,tuck;   // tuck: the tail is held, and its end folded away
float vertebra(float x,out vec3 c,out mat3 m){
  float k=clamp(-x/${long}.,0.,1.)*${stations - 1}.;
  int i=min(int(k),${stations - 2});
  float f=k-float(i),g=1.-f;
  vec3 q[4];
  for(int j=0;j<4;j++)q[j]=texelFetch(spine,ivec2(clamp(i+j-1,0,${stations - 1}),0),0).xyz;
  // A cubic spline, so that the back has no corners.
  c=(q[0]*g*g*g+q[1]*(3.*f*f*f-6.*f*f+4.)+q[2]*(3.*g*g*g-6.*g*g+4.)+q[3]*f*f*f)/6.;
  vec3 t=normalize(q[0]*g*g+q[1]*(4.*f-3.*f*f)+q[2]*(4.*g-3.*g*g)*-1.-q[3]*f*f);
  vec3 u=mix(texelFetch(spine,ivec2(i,1),0).xyz,texelFetch(spine,ivec2(i+1,1),0).xyz,f);
  u=normalize(u-t*dot(u,t));
  m=mat3(t,u,cross(t,u));
  return mix(texelFetch(spine,ivec2(i,0),0).w,texelFetch(spine,ivec2(i+1,0),0).w,f);
}
// joint: station, part, sway, seed. The offset from the bone is bent with the part.
float hang(vec4 joint,vec3 local,vec3 n,out vec3 p,out vec3 N){
  int part=int(joint.y+.5);
  vec3 o=local-vec3(joint.x,0.,0.);
  if(part==2){
    vec2 hinge=vec2(.55,-.5);
    mat2 r=turn(-bearing.w*(1.-.25*joint.z));
    o.xy=r*(o.xy-hinge)+hinge;n.xy=r*n.xy;
  }else if(part==3){
    // Legs are held back along the body, as in swimming.
    float a=.22*sin(1.7*clock+joint.x*.5+joint.w*1.3)-1.4;
    mat2 r=turn(a);
    vec2 hinge=vec2(.3,-.2);
    o.xy=r*(o.xy-hinge)+hinge;n.xy=r*n.xy;
  }
  vec3 c;mat3 m;
  float light=vertebra(joint.x,c,m);
  if(part==1||part==2||part==4){
    vec3 t=normalize(bearing.xyz),u=normalize(crown.xyz-t*dot(crown.xyz,t));
    m=mat3(t,u,cross(t,u));
  }else if(joint.x>-3.){
    vec3 t=normalize(bearing.xyz),u=normalize(crown.xyz-t*dot(crown.xyz,t));
    float k=smoothstep(-3.,.0,joint.x);
    t=normalize(mix(m[0],t,k));u=mix(m[1],u,k);u=normalize(u-t*dot(u,t));
    m=mat3(t,u,cross(t,u));
  }
  float f=-joint.x/${long}.,swell=0.;
  if(part==0)for(int i=0;i<4;i++)swell+=.24*bell((f-gulp[i])*30.)*step(0.,gulp[i]);
  o.yz*=1.+swell+.03*mass.x;
  if(joint.x<${(0.7 - long).toFixed(2)})o*=1.-.85*tuck;
  p=c+m*o*size;
  N=m*n;
  return light;
}
${bentGLSL}
`;
export const skinVertex = /* glsl */ `
${posed}
attribute vec4 joint,paint;
void main(){
  vec3 q=position;
  if(joint.y>3.5){
    // Whiskers wave, more towards the tip.
    q.y+=joint.z*.75*sin(1.9*clock-2.4*sqrt(joint.z)+joint.w);
    q.z+=joint.z*.5*cos(1.5*clock-2.*sqrt(joint.z)+joint.w);
  }
  vec3 p,n;
  gas=hang(joint,q,normal,p,n);
  spot=vec4(joint.xy,1.,joint.w);
  at=bent(p,second,spot.z);
  vN=n;
  inner=paint.w>2.5?paint.xyz:position;
  tint=paint;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const skinFragment = /* glsl */ `
${common}
uniform float wink;
void main(){
  if(spot.z<.5)discard;
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  int matter=int(tint.w+.5);
  float heat=within();
  // It comes apart in long shreds that glow at their edges.
  float shred=noise(vec2(inner.x*.45+3.*spot.w,7.*inner.y+9.*inner.z))*.75+.12;
  if(matter!=3&&shred<1.15*gas-.02)discard;
  if(matter==3&&gas>.4)discard;
  vec3 c;
  if(matter==3){
    // The eye: a slit in a disc of gold, under a lid.
    vec3 e=normalize(inner);
    vec3 look=normalize(vec3(.42,.08,sign(e.z)));
    vec3 a=normalize(cross(vec3(0.,1.,0.),look)),b=cross(look,a);
    vec2 q=vec2(dot(e,a),dot(e,b));
    float r=length(q);
    float slit=length(q/vec2(.13+.1*mass.x,.5))-1.;
    float ray=.75+.25*sin(24.*atan(q.y,q.x)+5.*r);
    c=mix(vec3(1.9,1.25,.24),vec3(1.5,.3,.04),smoothstep(.2,.68,r))*ray;
    c=mix(vec3(.01,.004,.004),c,smoothstep(0.,.22,slit));
    c*=smoothstep(.8,.64,r)*(1.1+.8*fire.y);
    c+=vec3(1.3)*pow(sat(dot(normalize(key+v),n)),90.);
    float lid=e.y-mix(.62,-.9,wink)+.25*q.x;
    c=mix(c,lit(n,v,inks[0],.6,1.),smoothstep(-.02,.02,lid));
  }else if(matter==2){
    c=lit(n,v,vec3(.42,.035,.045)*tint.z,.7,.9);
    c+=ember*(.12+.9*heat+.5*fire.z)*smoothstep(3.4,.6,inner.x);
  }else if(matter==1){
    vec3 b=mix(inks[3]*.55,inks[3],smoothstep(0.,.55,tint.x));
    b*=.86+.14*sin(tint.x*60.);
    c=lit(n,v,b*tint.z,.8,1.);
  }else{
    vec3 b=mix(mix(inks[0],inks[1],smoothstep(.7,-.6,tint.x)),inks[2],tint.y)*tint.z;
    float open=1.;
    if(spot.y<.5){
      // The plates of the belly, and dark skin between the scales.
      float belly=smoothstep(-.52,-.64,tint.x),k=fract(-inner.x*1.35);
      b=mix(b*.25,mix(inks[2],inks[3],.45)*(.5+.65*k),belly);
      open=mix(.4,smoothstep(0.,.16,k)*(1.-.5*smoothstep(.93,1.,k)),belly);
      heat*=mix(1.7,1.5-1.2*k,belly);
    }
    c=lit(n,v,b,.6*open,open);
  }
  if(matter<2)c=c*(1.-.6*sat(heat))+ember*heat*(matter==1?.1*(1.-tint.x):.7);
  if(gas>.004)c+=thread(7.*inner.y+9.*inner.z,inner.x)*(smoothstep(.2,.0,shred-1.15*gas)+gas);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
export const coatVertex = /* glsl */ `
${posed}
${pieceGLSL}
varying vec2 leaf;
varying vec2 gloss;
varying float loose;
void main(){
  vec3 d=way.xyz,n=normalize(face.xyz-d*dot(face.xyz,d));
  float sway=hinge.z;
  if(sway>0.){
    float t=2.3*clock+.55*foot.x+hinge.w*1.7;
    d=normalize(d+sway*(n*.3*sin(t)+cross(n,d)*.34*sin(.8*t+1.)));
    n=normalize(n-d*dot(n,d));
  }else{
    // A strong note lifts the scales along the back like wind.
    vec4 A1=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
    float lift=.16*max(0.,chordAt(sat(-hinge.x/${long}.),.3).x)+.05*A1.x;
    vec3 e=d;d=e*cos(lift)+n*sin(lift);n=n*cos(lift)-e*sin(lift);
  }
  vec3 p,N,q,M;
  piece(d,n,p,N);
  gas=hang(hinge,p,N,q,M);
  spot=vec4(hinge.xy,1.,fract(float(gl_InstanceID)*.618));
  // Scale by scale it lets go and is drawn out along the way it came.
  loose=smoothstep(.62*spot.w,.62*spot.w+.38,gas);
  if(loose>.001){
    float back=position.y*loose*(3.5+6.*spot.w*spot.w),x=min(hinge.x,0.)+min(foot.x-hinge.x,.5)-back;
    vec3 around=vec3(0.,normalize(foot.yz+vec2(1.e-3))*min(length(foot.yz),1.3)*(1.+.5*loose*spot.w));
    vec3 across=vec3(0.,normalize(vec2(-foot.z,foot.y)+vec2(1.e-3)))*position.x*.11*sqrt(1.02-position.y);
    vec3 far,other;
    hang(vec4(x,0.,0.,0.),vec3(x,0.,0.)+around+across,around,far,other);
    q=mix(q,far,loose);M=mix(M,other,loose);
  }
  at=bent(q,second,spot.z);
  vN=M;
  tint=coat;
  inner=p;
  leaf=position.xy;
  gloss=form.wz;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const coatFragment = /* glsl */ `
${common}
varying vec2 leaf;
varying vec2 gloss;
varying float loose;
void main(){
  if(spot.z<.5)discard;
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float s=leaf.x,k=leaf.y,hair=tint.w;
  vec4 mottle=fieldAt(neuralB,field2,8,vec2(31.*spot.w,-.7*spot.x));
  vec3 base=mix(inks[0],inks[1],sat(tint.x+.25*mottle.x));
  base=mix(base,inks[2],sat(tint.y+.12*mottle.y))*tint.z;
  // A gilded edge on every scale, a dark root, a keel.
  float rim=smoothstep(.62,.98,max(k,abs(s)*.9+.12*k));
  float open=smoothstep(-.12,.5,k);
  if(hair<.5){
    base=mix(base,inks[2]*1.15,.55*rim);
    base*=1.+.25*bell(s*7.);
  }else{
    float strand=.5+.5*sin(s*19.+3.*k);
    base*=mix(1.,.7+.45*strand,sat(1.2-fwidth(s*19.)*.5));
    base=mix(base,inks[3],.45*smoothstep(.55,1.,k));
    open=mix(.5,1.,open);
  }
  vec3 c=lit(n,v,base,gloss.x*(1.-.4*hair),open);
  float heat=within();
  // Full of light, the scales are dark tiles over a fire.
  float leak=hair<.5?smoothstep(.5,.0,k)+.3*smoothstep(.75,1.,abs(s)):.42*(1.-k)*(1.-k);
  c=c*(1.-.5*sat(heat)*(1.-.6*rim))+ember*heat*(1.05*leak+.035);
  vec3 note=chordAt(sat(-spot.x/${long}.),.3);
  c+=base*sat(note.x+.5*note.y)*.8*open;
  if(loose>.001){
    float hold=noise(vec2(2.5*s+40.*spot.w,1.7*k+9.*spot.w));
    if(hold<2.2*gas-1.3)discard;
    c=mix(c,thread(2.*s+50.*spot.w,3.*k)*(1.3-.7*k),smoothstep(0.,.45,loose));
  }
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
