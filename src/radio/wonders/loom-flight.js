import * as T from 'three';
import { noCull, shader } from '../../world.js';
import { stageGLSL } from '../stage.js';
import { smooth } from '../../random.js';

// The set piece. The cloth comes off the loom and at the camera; while it fills
// the picture the workshop is exchanged for a country, over which it flies.
export const away = { rise: 2.4, hold: 13.4, fall: 2.7 };
const out = 2.45,
  back = 15.7;
export function journey(age) {
  const gone = age > out && age < back;
  return {
    gone,
    lift: age < 0 ? 0 : smooth(0, out - 0.1, age) * (1 - smooth(back + 0.05, back + 2.6, age)),
    soar: gone ? smooth(out, out + 2.9, age) * (1 - smooth(back - 2.2, back, age)) : 0,
  };
}

export const flight = /* glsl */ `
uniform vec4 trip;     // off the loom, soaring, seconds, roll
uniform vec3 carpet;   // where it flies
vec3 flown(float x,float s){
  float t=trip.z;
  vec3 p=onLoom(x,s,0.);
  float u=s+3.5;
  if(trip.y<1.){
    // The free end lifts first, the woven edge leaves last.
    float a=sky_>.5?1.:smoothstep(0.,1.,trip.x*1.55-.55*(s+7.1)/7.2);
    vec3 c=vec3(x*1.02,u*1.02+.12,-3.25+.34*sin(x*.9+2.*t)+.3*sin(u*1.4-3.*t));
    c=cameraPosition+transpose(mat3(viewMatrix))*c;
    p=mix(p,c,a);
    float free=a*(1.-a)*4.;
    p+=vec3(0.,.8*free+.25*free*sin(2.*u+5.*t+x*.5),1.3*free);
    if(sky_<.5)return p;
  }
  // Waves run from the front hem to the back and grow on the way.
  float slack=.55+.1*(3.6-u);
  float h=.46*sin(.95*u+4.1*t)*slack+.24*sin(.75*x+2.3*t+.8*u)-.016*x*x*(1.+.5*sin(1.9*t));
  vec3 q=vec3(x+.18*sin(.9*u+2.*t),h,-u);
  float r=.24*sin(.61*t+.4)+trip.w,e=.5+.12*sin(.8*t);
  q.xy=turn(r)*q.xy;
  q.yz=turn(e)*q.yz;
  return mix(p,carpet+q,trip.y);
}
void fly(float x,float s,inout vec3 at,inout vec3 across,inout vec3 slope,inout vec3 n){
  if(trip.x<=0.)return;
  const float e=.03;
  at=flown(x,s);
  across=normalize(flown(x+e,s)-at);
  slope=normalize(flown(x,s+e)-at);
  n=normalize(cross(across,slope));
}
`;

const landGLSL = /* glsl */ `
uniform vec3 carpet;
uniform vec3 coats[8];
uniform float gone;     // how far the land has gone by
float river(float z){return 5.5*sin(.071*z)+2.7*sin(.163*z+1.);}
float landAt(vec2 p){
  float hills=1.9*noise(p*.13)+.8*noise(p*.31+7.);
  float rim=smoothstep(13.,40.,abs(p.x-river(p.y)));
  float peak=1.-abs(2.*noise(p*.062+3.)-1.);
  hills+=rim*(17.*peak*peak*peak+3.);
  return hills*smoothstep(.8,4.6,abs(p.x-river(p.y)))-.25;
}
`;

export function country(w) {
  const vertex = /* glsl */ `
    ${stageGLSL}
    ${landGLSL}
    varying vec3 at;
    varying vec2 ground;
    varying float high;
    void main(){
      vec2 q=position.xy;
      // Finer near the eye.
      float z=26.-150.*uv.y*mix(.35,1.,uv.y),x=q.x*mix(60.,230.,uv.y);
      ground=vec2(x,z-gone);
      high=landAt(ground);
      at=vec3(x,high-9.5-.0011*z*z*step(z,0.),z);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `;
  const fragment = /* glsl */ `
    ${stageGLSL}
    ${landGLSL}
    uniform vec3 dawn,window_,silk,goldInk;
    varying vec3 at;
    varying vec2 ground;
    varying float high;
    float stripe(float x,float width,float px){return clamp((width-abs(x))/px+.5,0.,1.)*min(1.,width*2./px);}
    void main(){
      vec2 p=ground;
      vec2 e=vec2(.35,0.);
      vec3 n=normalize(vec3(landAt(p-e.xy)-landAt(p+e.xy),.7,landAt(p-e.yx)-landAt(p+e.yx)));
      vec3 v=normalize(cameraPosition-at),l=normalize(window_-at);
      float px=max(length(dFdx(p)),length(dFdy(p)));
      // Fields sewn together, each in another weave.
      vec4 net=fieldAt(neuralA,field1,16,p*.09);
      vec2 g=p*vec2(.17,.14)+.32*net.xy;
      vec2 id=floor(g),f=fract(g);
      float h=hash21(id+floor(salt)),k=fract(h*7.3);
      vec3 one=coats[int(h*4.)],two=coats[4+int(k*3.99)];
      vec2 c=p*9.,q=abs(fract(c/12.)-.5);
      float pattern=k<.25?step(.25,q.x):k<.5?step(.5,fract((c.x+abs(fract(c.y/12.)-.5)*24.)/8.)):k<.75?step(.27,q.x+q.y-.14):step(.5,fract((c.x+c.y)/8.));
      float detail=1.-smoothstep(.12,.5,px);
      vec3 color=mix(one,two,mix(.4,pattern,detail)*.55);
      float seam=min(min(f.x,1.-f.x)/.17,min(f.y,1.-f.y)/.14);
      // Mountains in nested stripes, as on the hem of a robe.
      float band=high*.62+.25*net.z,b=fract(band),w_=fwidth(band);
      int layer=int(mod(floor(band),4.));
      vec3 rock=layer==0?coats[6]:layer==1?coats[3]:layer==2?coats[1]*.7+coats[4]*.3:coats[7]*.55;
      rock=mix(rock,goldInk*.75,(1.-smoothstep(.05,.09+w_,min(b,1.-b)))*sat(1.-w_*1.6));
      float mountain=smoothstep(2.9,3.3,high);
      color=mix(color,rock,mountain);
      float gold=stripe(seam-.02,.055,px)*(1.-mountain);
      float dash=step(.35,fract((p.x+p.y)*1.3));
      color=mix(color,goldInk*.8,gold*mix(.65,dash,detail));
      // The river is a satin ribbon.
      float bank=abs(p.x-river(p.y));
      float water=smoothstep(1.75+px*.5,1.65-px*.5,bank);
      float current=.5+.5*sin(p.y*2.4+3.*sin(bank*2.)+4.*swift);
      color=mix(color,mix(coats[6],coats[5],.35+.45*current),water);
      color=mix(color,goldInk*.85,stripe(bank-1.8,.09,px));
      // Threads: weft on the flat, warp on the pattern.
      float over=mod(floor(c.x*2.)+floor(c.y*2.),2.);
      vec2 t=fract(c*2.)*2.-1.;
      float round_=sqrt(max(0.,1.-sq(over>.5?t.x:t.y)));
      float weave=mix(.84,.52+.55*round_,1.-smoothstep(.012,.035,px));
      vec3 h_=normalize(l+v);
      float sheen=pow(sqrt(max(0.,1.-sq(n.x*h_.y-h_.x*.8))),14.);
      float sun=sat(dot(n,l)*.85+.25);
      float drop=length((at.xz-carpet.xz-vec2(2.5,1.))*vec2(.13,.2));
      sun*=mix(.42,1.,smoothstep(.55,1.15,drop));
      vec3 lit=color*(dawn*1.5*sun+vec3(.13,.17,.27)*(.6+.4*n.y))*weave;
      lit+=(color+.05)*dawn*(.3+.7*water+gold)*pow(sat(dot(n,h_)),mix(9.,40.,water))*sun;
      float far=smoothstep(30.,125.,length(at-cameraPosition));
      lit=mix(lit,dawn*vec3(.62,.5,.5)+coats[6]*.25,far*.82);
      gl_FragColor=vec4(lit,1.);
    }
  `;
  const mesh = noCull(
    new T.PlaneGeometry(1, 1, 130, 170),
    shader(w.uniforms, vertex, fragment, { side: T.DoubleSide }),
    0,
  );
  // Drawn empty until it is needed, so that its shader is linked in time.
  mesh.geometry.setDrawRange(0, 0);
  w.scene.add(mesh);
  return mesh;
}

// The sky over the country is woven as well: shuttle by shuttle, sun and all.
export const heavensGLSL = /* glsl */ `
vec3 heavens(vec3 ray,vec2 xy){
  float px=fwidth(ray.y)*1.2;
  float line=ray.y*260.,rows=floor(line);
  float show=1.-smoothstep(.25,.7,px*260.);
  float y=mix(ray.y,(rows+.5)/260.,show);
  vec3 c=mix(dawn*vec3(1.05,.75,.62),coats[6]*1.35+dawn*.12,smoothstep(-.08,.5,y+.02*sin(rows*2.4)));
  vec3 s=normalize(window_-cameraPosition);
  vec2 d=vec2(atan(ray.x,-ray.z)-atan(s.x,-s.z),y-s.y);
  float r=length(d),a=atan(d.y,d.x);
  float w_=max(px*1.5,.0015);
  float ray_=abs(fract(a*16./tau+.018*swift)-.5)*2.;
  float beam=smoothstep(-.12,.12,ray_-.5);
  c+=dawn*(beam*.2+.06)*smoothstep(.62,.1,r);
  float flames=.15+.05*pow(abs(cos(a*8.+.3*swift)),1.5);
  c=mix(c,goldInk*1.35,smoothstep(w_,-w_,r-flames)*smoothstep(-w_,w_,r-.115)*smoothstep(-.03,.03,y));
  c=mix(c,dawn*2.1+.25,smoothstep(w_,-w_,r-.1)*smoothstep(-.03,.03,y));
  // A bank of cloud in scales above the rim of the world.
  float round_=atan(ray.x,-ray.z)*9.+.06*swift;
  for(int i=0;i<5;i++){
    float x=round_+.5*float(i&1),cell=floor(x);
    float level=.052-.036*float(i)+.075*(noise(vec2(cell*.31,float(i)*.4+3.))-.3);
    vec2 q=vec2(fract(x)-.5,(y-level)*9.);
    float ring=q.y>0.?length(q)-.5:-.5;
    float inside=smoothstep(w_*9.,-w_*9.,ring);
    float curl=smoothstep(.03+w_*9.,.025,abs(abs(ring+.23)-.085))*step(0.,q.y);
    vec3 cloud_=mix(dawn*vec3(.7,.56,.52)+coats[6]*.22,silk*.8,smoothstep(-.5,.42,q.y));
    cloud_=mix(cloud_,mix(coats[3],coats[4],.5+.5*sin(cell*2.)),curl*.7);
    cloud_=mix(cloud_,goldInk,smoothstep(-.06,-.03,ring)*step(0.,q.y));
    // All scales melt into the haze along one line, or their foot shows as blocks.
    c=mix(c,cloud_,inside*smoothstep(-.095,-.03,y));
  }
  float thread=.5+.5*cos((line-rows-.5)*tau*.5);
  c*=mix(1.,.78+.34*thread,show)*(1.+.07*show*(noise(vec2(xy.x*60.,rows))-.5));
  return c;
}
`;
