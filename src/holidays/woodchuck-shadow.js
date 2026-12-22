import * as T from 'three';
import { surface } from '../craft.js';
import { mix, random, smooth } from '../random.js';
import { fieldsGLSL } from '../neural.js';
import { noiseGLSL } from '../shaders.js';
import { noCull, shader, uniform } from '../world.js';

const { sin, cos, exp, abs } = Math;
// The low sun, as near as a lamp, so that a small animal throws a big shadow.
export const lamp = [-3.35, 0.95, 2.9];

// The shadow is drawn where the light would draw it: every point of the snow
// looks back to the sun through the plane of the animal. What it meets there
// is this puppet, which has the measures of the animal and a mind of its own.
const puppet = /* glsl */ `
uniform vec4 shape,limbs,hat,mood;
mat2 rot2(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
float oval(vec2 p,vec2 r){float k=length(p/r),m=length(p/(r*r));return k*(k-1.)/max(m,.0001);}
float stick(vec2 p,vec2 a,vec2 b,float r){
  vec2 v=p-a,d=b-a;
  return length(v-d*clamp(dot(v,d)/dot(d,d),0.,1.))-r;
}
float melt(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
}
float arm(vec2 q,float s,float a,float claws){
  vec2 root=vec2(s*.46,.98);
  float b=a*.94+.12;
  vec2 elbow=root+.36*vec2(s*sin(a),-cos(a)),hand=elbow+.36*vec2(s*sin(b),-cos(b));
  float d=min(stick(q,root,elbow,.15),stick(q,elbow,hand,.12));
  for(int i=-1;i<=1;i++){
    float f=b+float(i)*(.42+.12*claws);
    vec2 v=vec2(s*sin(f),-cos(f));
    d=melt(d,stick(q,hand+.05*v,hand+(.15+.34*claws)*v,.055-.03*claws),.05);
  }
  return d;
}
// body: lean, rise, roll of the head, turn of the head
float figure(vec2 q,vec4 body,vec2 arms,vec4 topper,vec3 face,float legs,float kick){
  q.y-=body.y;
  q.x-=body.x*.34*q.y*q.y*.5;
  float d=oval(q-vec2(0.,.56),vec2(.66,.85));
  if(legs>.01){
    float a=max(0.,kick)*1.5,b=max(0.,-kick)*1.5;
    vec2 u=vec2(.26,-.02),v=vec2(-.26,-.02);
    d=min(d,stick(q,u,u+legs*.62*vec2(sin(a),-cos(a)),.12));
    d=min(d,stick(q,v,v+legs*.62*vec2(-sin(b),-cos(b)),.12));
    d=min(d,stick(q,u+legs*.62*vec2(sin(a),-cos(a)),u+legs*.62*vec2(sin(a),-cos(a))+vec2(.16,.03),.09));
    d=min(d,stick(q,v+legs*.62*vec2(-sin(b),-cos(b)),v+legs*.62*vec2(-sin(b),-cos(b))+vec2(-.16,.03),.09));
  }
  d=melt(d,min(arm(q,1.,arms.y,face.y),arm(q,-1.,arms.x,face.y)),.06);
  vec2 h=rot2(-body.z)*(q-vec2(0.,1.608));
  float head=oval(h,vec2(.75,.60));
  head=melt(head,oval(h-vec2(body.w*.60,-.15),vec2(.28,.22)),.12);
  head=min(head,length((abs(vec2(h.x-body.w*.06,h.y))-vec2(.50,.40)))-.17+step(h.y,0.)*9.);
  for(int i=0;i<3;i++){
    float k=float(i)-1.;
    head=min(head,stick(vec2(abs(h.x),h.y),vec2(.6,-.12-.05*k),vec2(1.02,-.07-.13*k),.010));
  }
  // It only has a face when it is up to something.
  if(face.x>.1){
    vec2 e=vec2(abs(h.x)-.27,h.y-.10);
    e=rot2(-.42)*e;
    float hole=oval(e,vec2(.15,.10*face.x));
    hole=max(hole,e.y-.045);
    float grin=max(abs(h.x)-.46,abs(h.y+.24-.42*h.x*h.x+.03*abs(fract(h.x*7.)-.5)*4.)-.10*face.x);
    head=max(head,-min(hole,grin));
  }
  d=melt(d,head,.05);
  vec2 c=rot2(-topper.z)*(h-vec2(.012,.485)-topper.xy);
  float brim=max(abs(c.x)-.59,abs(c.y-.083)-.04);
  float crown=max(abs(c.x)-.385-.09*(c.y-.09),abs(c.y-.35)-.27);
  return min(d,min(brim,crown));
}
float shadowAt(vec2 q){
  // Fur, and nothing else, softens the edge.
  q+=.010*(vec2(noise(q*31.),noise(q*31.+7.))-.5);
  float many=mood.w;
  if(many<.01){
    vec2 p=(q-vec2(shape.x,0.))/(1.+shape.y);
    return figure(p,vec4(shape.z,shape.w,mood.xy),limbs.xy,hat,vec3(limbs.zw,0.),0.,0.)*(1.+shape.y);
  }
  float d=9.;
  for(int i=0;i<4;i++){
    float k=float(i)-2.;
    float here=clamp(many-abs(k),0.,1.);
    if(here<=0.)continue;
    float scale=mix(1.,.52,min(1.,many*.7));
    vec2 p=(q-vec2(shape.x+.1+k*.98,.86*min(1.,many)+.07*abs(sin(mood.z*3.1416))))/scale;
    float way=mod(float(i),2.)<.5?1.:-1.;
    float beat_=sin(mood.z*3.1416);
    float f=figure(p,vec4(.35*beat_,(1.-here)*-2.6,.22*beat_,.5*way*beat_),vec2(1.55),
      vec4(hat.xy+vec2(0.,.16*abs(beat_)),hat.z,0.),vec3(0.),1.,beat_*1.1);
    d=min(d,f*scale);
  }
  return d;
}
`;

// A drift as high as a house stands behind the burrow like a screen.
export function* drift(w, foot, size) {
  const rng = random(w.seed ^ 0x5de1);
  const bumps = Array.from({ length: 64 }, () => rng() - 0.5);
  const wave = (x) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return mix(bumps[i & 63], bumps[(i + 1) & 63], u);
  };
  const crest = (x) =>
    0.75 +
    (3.75 + 0.5 * exp(-(((x - 0.2) / 1.9) ** 2)) - 0.08 * abs(x - 0.2)) * (1 - smooth(1.75, 3.45, x)) +
    0.42 * wave(x * 0.62 + 20) +
    0.1 * wave(x * 3.1 + 40);
  const cols = 170,
    rows = 84,
    at = [],
    tri = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols - 0.5,
        x = 30 * u * (0.45 + 1.1 * abs(u));
      const h = crest(x),
        near = 0.07 * wave(x * 1.3 + j * 0.21) + 0.05 * wave(x * 2.7 - j * 0.33 + 9);
      let y, z;
      if (j < 30) {
        z = mix(7, -1.25, j / 30);
        y = near * smooth(-1.2, 1, z);
      } else if (j < 66) {
        const a = (1.42 * (j - 30)) / 36;
        y = (h * (1 - cos(a))) / (1 - cos(1.42));
        z = -1.25 - 1.75 * sin(a);
      } else {
        const a = (j - 66) / (rows - 66);
        y = h + 0.1 * sin(Math.min(1, a * 3) * Math.PI) - (h + 0.6) * smooth(0.12, 1, a);
        z = -2.98 - 4.5 * a;
      }
      at.push(x, y, z);
    }
  yield;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * (cols + 1) + i;
      tri.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
    }
  const g = surface(new Float32Array(at), tri);
  yield;
  g.computeVertexNormals();
  const pose = {
    shape: uniform(new T.Vector4()),
    limbs: uniform(new T.Vector4()),
    hat: uniform(new T.Vector4()),
    mood: uniform(new T.Vector4()),
  };
  const m = shader(
    { ...w.uniforms, ...pose, foot: uniform(new T.Vector3(foot[0], foot[1], size)) },
    /* glsl */ `
    varying vec3 pos,n;
    void main(){pos=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    /* glsl */ `
    ${noiseGLSL}
    ${fieldsGLSL}
    uniform int burrowRow;
    uniform vec3 foot,fogColor;
    uniform vec4 strike;
    uniform float clock;
    varying vec3 pos,n;
    ${puppet}
    void main(){
      vec3 N=normalize(n);
      vec2 s=vec2(pos.x,pos.y*1.2-pos.z);
      vec4 a=fieldAt(neuralA,burrowRow,16,s*1.3),b=fieldAt(neuralB,burrowRow,16,s*4.7+a.xy);
      // Wind has combed the drift.
      float comb=noise(vec2(s.x*1.1+.5*a.x,s.y*5.+a.y));
      N=normalize(N+vec3(.05*a.x+.04*b.x,.34*(comb-.5),.03*b.y));
      const vec3 lamp=vec3(${lamp.map((x) => x.toFixed(3)).join(',')});
      vec3 l=lamp-pos;
      float direct=max(0.,dot(N,normalize(l+vec3(0.,1.1,1.5))));
      direct=mix(direct,1.,.32);
      vec3 cold=mix(vec3(.10,.145,.36),vec3(.26,.30,.60),sat(.5+.5*N.y));
      vec3 warm=mix(vec3(1.,.50,.31),vec3(1.05,.74,.54),smoothstep(-.6,.8,a.z+.4*b.z));
      float shade=0.;
      if(pos.z<-.01){
        float k=-pos.z/(lamp.z-pos.z);
        vec2 q=(pos.xy+k*(lamp.xy-pos.xy)-foot.xy)/foot.z;
        if(abs(q.x)<6.&&q.y<7.){
          float d=shadowAt(q);
          float soft=max(1.2*fwidth(d),.004+.010*k);
          shade=1.-smoothstep(-soft,soft,d);
        }
      }
      vec3 c=cold*.92+warm*direct*(1.-shade)*(.60+.22*comb+.10*a.w);
      // Light that has gone through the snow glows along the edge.
      c=mix(c,vec3(.075,.105,.33)*(.8+.5*sat(N.y)+.35*comb),shade*.8);
      float hole=length((pos.xz-foot.xy*vec2(1.,0.))*vec2(1.,1.18))/foot.z+.05*a.x;
      if(pos.z>-1.3&&hole<.98)discard;
      c*=mix(.5,1.,smoothstep(.95,1.55,hole+step(pos.z,-1.3)*9.));
      vec2 grain=floor(s*95.);
      float spark=step(.9965,hash21(grain))*(.5+.5*sin(clock*2.4+90.*hash21(grain+3.)));
      c+=spark*(1.-.8*shade)*vec3(1.,.9,.75)*(.8+.9*strike.y);
      float far=smoothstep(9.,24.,distance(pos,cameraPosition));
      gl_FragColor=vec4(mix(c,fogColor,far*.8),1.);
    }`,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, m));
  return { crest, set: (key, ...v) => pose[key].value.set(...v) };
}
