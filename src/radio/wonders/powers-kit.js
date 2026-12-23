import * as T from 'three';
import { shader, uniform, noCull } from '../../world.js';
import { stageGLSL } from '../stage.js';

// Shared by all worlds of the endless zoom. Every world is a function
//   vec4 level(vec2 p, vec2 v, float f, float s)
// p: place in this world, whose subject has radius 1. v: from the vanishing
// point. f: width of a pixel. s: half the height of the screen. The result is
// premultiplied, in linear light.
export const kitGLSL = /* glsl */ `
const float PHI=1.61803398875;
uniform vec4 plan,child,at;
uniform vec2 aim;
// The notes of the last seconds, as rings that spread from the vanishing point.
vec3 note;
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// Distance to the nearest and second point, and the name of the cell.
vec4 cells(vec2 p){
  vec2 i=floor(p),f=p-i,id=vec2(0.);
  float a=9.,b=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
    vec2 o=vec2(x,y),d=o+hash22(i+o)*.8+.1-f;
    float l=dot(d,d);
    if(l<a){b=a;a=l;id=i+o;}else b=min(b,l);
  }
  return vec4(sqrt(a),sqrt(b),id);
}
// A line of half width w and a filled shape, both antialiased. A line thinner
// than a pixel gets fainter instead of breaking up.
float cover(float d,float w,float f){return sat((w-abs(d))/f+.5)*min(1.,2.*w/f);}
float inside(float d,float f){return sat(.5-d/f);}
// Detail for a zoom that never ends: octaves keep the same size on the screen.
float endless(vec2 v,float s){
  float k=log2(s),n=floor(k),sum=0.;
  for(int j=0;j<4;j++){
    float a=float(j)-(k-n);
    float w=sat(a+1.)*sat(3.-a)*exp2(.6*a-1.7);
    sum+=w*(noise(v*exp2(2.3-n-float(j))+17.3*(n+float(j)))-.5);
  }
  return sum;
}
// Stars that fall past the eye, always equally many on the screen.
vec3 falling(vec2 v,float s,float amount){
  float k=log2(s),n=floor(k);
  vec3 c=vec3(0.);
  for(int j=0;j<4;j++){
    float e=n+float(j),a=float(j)-(k-n),g=exp2(e-1.9);
    vec2 q=turn(1.7*e)*v/g+7.7*e,i=floor(q);
    vec2 r=hash22(i+31.*e);
    vec2 d=q-i-.22-.56*r;
    float m=hash21(i+3.1*e+9.);
    float size=(.0022+.0045*m*m*m*m)*s*(.7+.3*a)/g;
    float x=dot(d,d)/(size*size);
    float light=exp(-x)+.035/(1.+.3*x)*step(.8,m);
    float w=sat(a+1.)*sat(3.-a)*step(1.-amount,r.y*.5+.5*m);
    vec3 tint=mix(vec3(1.,.62,.36),vec3(.5,.7,1.),sat(1.7*r.x-.3));
    c+=w*light*(.25+2.6*m*m*m)*(.75+.25*sin(3.*clock+40.*m))*mix(vec3(1.),tint,.75);
  }
  return c;
}
// A cloud of fine points, for dust and for electrons.
float grains(vec2 v,float s){
  float k=log2(s),n=floor(k),sum=0.;
  for(int j=0;j<3;j++){
    float e=n+float(j),a=float(j)-(k-n),g=exp2(e-5.3);
    vec2 q=turn(2.4*e)*v/g+3.7*e,i=floor(q),r=hash22(i+17.*e),d=q-i-.08-.84*r;
    float size=.0013*s/g*(.8+.7*r.x);
    sum+=sat(a+1.)*sat(2.-a)*exp(-dot(d,d)/(size*size))*(.3+1.7*r.y*r.y);
  }
  return sum;
}
// The nearest seed in a sunflower of n seeds. xy: from the seed, z: its number.
vec3 seedAt(vec2 p,float n){
  float r2=max(dot(p,p),1e-6),u=r2*n;
  float k=max(1.,floor(log(28.1*max(u,.3))/(2.*log(PHI))));
  float fk=pow(PHI,k)/sqrt(5.);
  vec2 F=vec2(floor(fk+.5),floor(fk*PHI+.5));
  vec2 D=F*PHI-floor(F*PHI+.5);
  vec2 at=vec2(u-.5,atan(p.y,p.x)/tau);
  float det=F.x*D.y-F.y*D.x;
  vec2 q=floor(vec2(at.x*D.y-F.y*at.y,F.x*at.y-D.x*at.x)/det);
  vec3 best=vec3(9.,9.,0.);
  float near=99.;
  for(int j=0;j<4;j++){
    float i=dot(F,q+vec2(j&1,j>>1));
    if(i<0.||i>n)continue;
    float a=tau*fract(i*PHI);
    vec2 d=p-sqrt((i+.5)/n)*vec2(cos(a),sin(a));
    float l=dot(d,d);
    if(l<near){near=l;best=vec3(d,i);}
  }
  return best;
}
vec3 globe(vec2 d,float r){vec2 n=d/r;return vec3(n,sqrt(max(0.,1.-dot(n,n))));}
const vec3 sun=vec3(-.46,.56,.69);
`;

const vertex = /* glsl */ `
  uniform vec4 frame;
  uniform vec2 wide;
  varying vec2 xy;
  void main(){
    vec2 q=mix(frame.xy,frame.zw,position.xy*.5+.5);
    xy=q*wide;
    gl_Position=vec4(q,0.,1.);
  }
`;

// Where this pixel lies in the world. Straight ahead it is a plain zoom. In the
// set piece a pair of whirls is born at one point and parted, a at the vanishing
// point and b far away. The way round a is then one full tour of all the
// worlds, z^(1+c). The power is chosen so that the tour ends where it began.
const fragment = (stage, body) => /* glsl */ `
  ${stage}
  uniform vec4 whirl;
  uniform vec3 hole;
  uniform vec2 whole,coil,slide,rim;
  uniform vec2 marble;   // radius of the glass marble on the screen, how much of a marble it is
  uniform float pixel,whirling;
  varying vec2 xy;
  ${kitGLSL}
  ${body}
  void main(){
    vec2 z=xy-aim;
    float r=max(length(z),1e-6),th=atan(z.y,z.x),grow=1.,u=0.,round_=1.;
    // Before a moment the whole world is gathered into a ball of glass in the
    // dark: the middle swells and the rest crowds to the edge.
    if(marble.y>0.){
      u=r/marble.x;
      round_=sat((marble.x-r)/(1.5*pixel)+.5);
      if(round_<=0.)discard;
      float u4=u*u*u*u,m=1.6/marble.x;
      grow=mix(1.,m*(.6+2.*u4),marble.y);
      r*=mix(1.,m*(.6+.4*u4),marble.y);
    }
    float far=log(r)+at.z;
    note=chordAt(min(1.,.42*length(z)),th/tau);
    if(whirling>.5){
      vec2 a=z-whirl.xy,b=z-whirl.zw;
      float a2=max(dot(a,a),1e-9),b2=max(dot(b,b),1e-9);
      vec2 l=vec2(.5*log(a2/b2),atan(b.x*a.y-b.y*a.x,dot(a,b)));
      far+=coil.x*l.x-coil.y*l.y+slide.x;
      th+=coil.x*l.y+coil.y*l.x+slide.y;
      vec2 g=vec2(a.x/a2-b.x/b2,b.y/b2-a.y/a2);
      grow*=r*length(vec2(z.x,-z.y)/(r*r)+vec2(coil.x*g.x-coil.y*g.y,coil.x*g.y+coil.y*g.x));
      float n=floor((far+1.4)/whole.x+.5);
      far-=n*whole.x;
      th-=n*whole.y;
    }
    float ray=exp(far),f=pixel*grow*ray/r;
    if(f>.6)discard;
    vec2 v=ray*vec2(cos(th+at.w),sin(th+at.w)),p=at.xy+v;
    if(length(p)>rim.x||length(p-hole.xy)<hole.z-2.*f)discard;
    if(rim.y>0.?ray>rim.y:ray<-rim.y)discard;
    vec4 c=level(p,v,f,f/pixel);
    if(marble.y>0.){
      // Dark towards the edge, a thin bright skin and a window in the glass.
      float u2=u*u;
      vec2 w_=z/marble.x-vec2(-.42,.46);
      float skin_=exp(-90.*(1.-u)*(1.-u))*(.55+.45*dot(z,vec2(-.6,.8))/max(length(z),1e-4));
      vec3 glint=vec3(.34,.46,.8)*skin_+vec3(.5,.55,.65)*exp(-60.*dot(w_,w_));
      c.rgb=(c.rgb*(1.-.6*marble.y*u2*u2*u2)+glint*marble.y*c.a)*round_;
      c.a*=round_;
    }
    gl_FragColor=vec4(max(c.rgb,vec3(0.)),sat(c.a));
  }
`;

export function pane(w, body, shared) {
  const own = {
    at: uniform(new T.Vector4()),
    hole: uniform(new T.Vector3()),
    rim: uniform(new T.Vector2(2, 0)),
    frame: uniform(new T.Vector4(-1, -1, 1, 1)),
    child: uniform(new T.Vector4()),
    plan: uniform(new T.Vector4()),
  };
  const material = shader({ ...w.uniforms, ...shared, ...own }, vertex, fragment(stageGLSL, body), {
    depthWrite: false,
    depthTest: false,
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  });
  const mesh = noCull(new T.PlaneGeometry(2, 2), material);
  w.scene.add(mesh);
  return { mesh, own };
}
