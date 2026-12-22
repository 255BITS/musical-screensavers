import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { noiseGLSL } from './shaders.js';
import { uniform, shader, noCull } from './world.js';

const { sin, cos } = Math;

// The great fish: a goldfish made of the fire in the hearth. Lengths are in
// bodies, x runs from the nose (0) over the root of the tail (1) to its tip.
const outline = [
  // x, back, belly, half width
  [0, 0.012, 0.01, 0.012],
  [0.025, 0.05, 0.036, 0.042],
  [0.07, 0.094, 0.068, 0.072],
  [0.14, 0.146, 0.115, 0.108],
  [0.24, 0.2, 0.175, 0.142],
  [0.36, 0.235, 0.218, 0.156],
  [0.5, 0.228, 0.212, 0.143],
  [0.64, 0.186, 0.168, 0.11],
  [0.78, 0.124, 0.11, 0.068],
  [0.9, 0.079, 0.068, 0.036],
  [1, 0.062, 0.054, 0.018],
].map((row) => new T.Vector4(...row));

function profile(x) {
  let i = 0;
  while (i < outline.length - 2 && outline[i + 1].x < x) i++;
  const row = (k) => outline[Math.max(0, Math.min(outline.length - 1, k))];
  const a = row(i - 1),
    b = row(i),
    c = row(i + 1),
    d = row(i + 2);
  const u = (x - b.x) / (c.x - b.x);
  const h = c.x - b.x;
  const ease = (k) => {
    const m0 = (h * (c[k] - a[k])) / (c.x - a.x || h),
      m1 = (h * (d[k] - b[k])) / (d.x - b.x || h);
    return (
      (2 * u ** 3 - 3 * u * u + 1) * b[k] +
      (u ** 3 - 2 * u * u + u) * m0 +
      (3 * u * u - 2 * u ** 3) * c[k] +
      (u ** 3 - u * u) * m1
    );
  };
  return [ease('y'), ease('z'), ease('w')];
}

function sheet() {
  return { position: [], detail: [], index: [] };
}
// detail = part, along, across, own phase
function patch(out, part, nu, nv, phase, place) {
  const first = out.position.length / 3;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const u = i / nu,
        v = j / nv;
      out.position.push(...place(u, v));
      out.detail.push(part, u, v, phase);
      if (i && j) {
        const k = first + i * (nv + 1) + j;
        out.index.push(k - nv - 2, k - nv - 1, k, k - nv - 2, k, k - 1);
      }
    }
  }
}
function geometry({ position, detail, index }) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('detail', new T.Float32BufferAttribute(detail, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function body() {
  const out = sheet();
  patch(out, 0, 56, 36, 0, (u, v) => {
    const x = u ** 1.35;
    const [back, belly, wide] = profile(x);
    const a = v * 2 * Math.PI,
      y = cos(a);
    return [x, y * (y > 0 ? back : belly), Math.sign(sin(a)) * Math.abs(sin(a)) ** 0.9 * wide];
  });
  for (const s of [-1, 1])
    patch(out, s < 0 ? 2 : 1, 12, 20, 0, (u, v) => {
      const a = u * Math.PI * 0.56,
        b = v * 2 * Math.PI * s;
      return [0.118 + 0.041 * sin(a) * cos(b), 0.042 + 0.041 * sin(a) * sin(b), s * (0.073 + 0.03 * cos(a))];
    });
  return geometry(out);
}

function fins() {
  const out = sheet();
  // Two veils for a tail, one a little apart from the other.
  for (const s of [-1, 1])
    patch(out, 3, 26, 30, s, (u, v) => {
      const w = 2 * v - 1;
      const length = (0.52 + 0.42 * Math.abs(w) ** 1.4) * (s < 0 ? 0.86 : 1);
      const a = w * (0.98 + 0.12 * s);
      return [0.965 + u * length * cos(a), 0.052 * w + u * length * sin(a) * (1 - 0.12 * u), 0.05 * s * u];
    });
  // The fin on the back, highest in front.
  patch(out, 4, 14, 26, 0, (u, v) => {
    const x = 0.22 + 0.52 * v;
    const high = 0.25 * (sin(Math.PI * Math.min(1, v * 2.4) * 0.5) * (1 - 0.62 * v));
    return [x + u * (0.1 + 0.16 * v), profile(x)[0] - 0.012 + u * high, 0];
  });
  // Arms, belly fins and the one before the tail.
  for (const s of [-1, 1]) {
    const pair = (x, y, z, length, spread, down, out2, phase) =>
      patch(out, 5, 14, 14, phase, (u, v) => {
        const a = (v - 0.5) * spread + down;
        const l = u * length * (0.72 + 0.28 * sin(Math.PI * (0.25 + 0.75 * v)));
        return [x + l * cos(a) + 0.05 * (v - 0.5) * (1 - u), y - l * sin(a), s * (z + out2 * u * length)];
      });
    pair(0.27, -0.075, 0.128, 0.36, 0.95, 0.62, 0.62, s);
    pair(0.54, -0.17, 0.05, 0.25, 0.8, 0.85, 0.28, 2 * s);
  }
  patch(out, 5, 14, 14, 3, (u, v) => {
    const a = (v - 0.5) * 0.9 + 0.72,
      l = u * 0.24;
    return [0.77 + l * cos(a) + 0.1 * (v - 0.5), -0.105 - l * sin(a), 0];
  });
  return geometry(out);
}

// The fish bends along the way it has swum. The spine holds that way in even
// steps, from the nose to the tip of the tail.
export const joints = 18;
export const spineGLSL = /* glsl */ `
uniform vec3 spine[${joints}];
void spineAt(float s,out vec3 at,out vec3 ahead){
  s=clamp(s,0.,1.)*${joints - 2}.;
  int i=int(min(s,${joints - 3}.));
  float f=s-float(i);
  vec3 a=spine[i],b=spine[i+1],c=spine[i+2];
  at=.5*((1.-f)*(1.-f)*a+(1.+2.*f-2.*f*f)*b+f*f*c);
  ahead=normalize((1.-f)*(a-b)+f*(b-c)+vec3(0.,1e-5,0.));
}
mat3 frameAt(vec3 ahead){
  vec3 side=normalize(cross(ahead,vec3(0.,1.,0.)));
  return mat3(ahead,cross(side,ahead),side);
}
`;
const vertex = /* glsl */ `
${spineGLSL}
attribute vec4 detail;
uniform float girth,stroke,veil,clock;
varying vec4 vDetail;
varying vec3 vBody,vNormal2,vWorld;
void main(){
  vDetail=detail;
  vec3 p=position,n=normal;
  float u=detail.y,v=detail.z;
  float x=p.x;
  if(detail.x>2.5){
    if(detail.x<3.5){
      p.x=.965+(p.x-.965)*veil;p.y*=mix(1.,veil,u);
      p.z+=u*u*.11*sin(5.*u-1.25*stroke+2.6*v+.9*detail.w);
      p.y+=.05*u*sin(3.*u-.62*stroke+4.*v);
    }else if(detail.x<4.5)p.z+=.05*u*sin(9.*x-1.1*stroke);
    else{
      float row=sin(.55*stroke-1.4*u+abs(detail.w)*1.3);
      p.y+=.14*u*row;p.z+=sign(p.z)*.05*u*row+.03*u*sin(4.*v-stroke);
    }
  }
  float wag=.085*x*x*sin(2.9*x-stroke)+.012*sin(-stroke);
  vec3 at,ahead;
  spineAt(p.x*.5,at,ahead);
  mat3 f=frameAt(ahead);
  vec3 w=at+girth*(f[1]*p.y+f[2]*(p.z+wag));
  n.x+=n.z*(.085*2.*x*sin(2.9*x-stroke)+.085*x*x*2.9*cos(2.9*x-stroke));
  // In the figure x runs to the tail.
  vNormal2=normalize(f*vec3(-n.x,n.y,n.z));
  vBody=position;
  vWorld=w;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}
`;
const heat = /* glsl */ `
${fieldsGLSL}
${noiseGLSL}
uniform int flameRow;
uniform float clock,stroke,glow,hue;
uniform vec4 strike,chase;
varying vec4 vDetail;
varying vec3 vBody,vNormal2,vWorld;
// The colors of the fire it came from.
vec3 ember(float h){
  vec3 c=vec3(.30,.012,.003)*smoothstep(-.1,.2,h);
  c+=vec3(.95,.13,.008)*smoothstep(.1,.5,h);
  c+=vec3(.75,.42,.03)*smoothstep(.42,.8,h);
  c+=vec3(.7,.75,.38)*smoothstep(.75,1.15,h);
  return mix(c,c.rbg*vec3(1.,.8,.7),hue);
}
`;
const skin = /* glsl */ `
${heat}
void main(){
  vec3 n=normalize(vNormal2),v=normalize(cameraPosition-vWorld);
  if(dot(n,v)<0.)n=-n;
  float face=dot(n,v);
  float part=vDetail.x;
  if(part>.5){
    // The eye: a deep pupil in a ring of gold.
    float r=vDetail.y;
    vec2 q=vec2(vBody.x-.118,vBody.y-.042)/.041;
    vec3 c=mix(vec3(1.7,.85,.16),vec3(.55,.12,.01),smoothstep(.5,.95,r));
    c=mix(c,vec3(.008,.004,.004),1.-smoothstep(.52,.58,length(q)));
    c+=vec3(3.4,3.,2.4)*smoothstep(.2,.1,length(q-vec2(-.2,.3)))+vec3(.5,.3,.1)*smoothstep(.12,.05,length(q-vec2(.2,-.25)));
    gl_FragColor=vec4(c*mix(.6,1.,glow),1.);
    return;
  }
  float x=vBody.x;
  float a=vDetail.z*2.-1.;
  float side=1.-abs(a); // 0 on the back, 1 under the belly
  vec4 flow=fieldAt(neuralA,flameRow,16,vec2(x*7.-1.4*clock+30.,side*5.+3.*step(0.,a)));
  vec4 lick=fieldAt(neuralB,flameRow,16,vec2(x*17.-2.9*clock+50.,side*11.));
  float h=.36+.2*smoothstep(.15,.9,side)+.13*flow.x+.07*lick.y;
  // Every scale is a live coal: dark where it slips under the next, bright at its edge.
  vec2 q=vec2(x*25.,side*9.);
  float row=floor(q.x);
  vec2 f=vec2(q.x-row,fract(q.y+.5*mod(row,2.))-.5);
  float d=length(vec2(f.x*.66,f.y));
  float on=smoothstep(.2,.29,x)*(1.-smoothstep(.93,1.,x));
  float edge=smoothstep(.2,.52,d)*(1.-smoothstep(.55,.62,d));
  h+=on*(.42*edge-.17*smoothstep(.56,.66,d)-.05);
  // A beat runs down the body.
  h+=.6*on*strike.w*exp(-22.*sq(x-1.3*chase.x));
  // Gills, cheek and mouth.
  float gill=x-.215-.045*cos(3.1*(side-.52));
  h-=.32*smoothstep(.013,.004,abs(gill))*smoothstep(.12,.3,side)*(1.-smoothstep(.8,.95,side));
  h+=.13*smoothstep(.0,.05,.2-x)*smoothstep(.35,.7,side);
  h-=.5*smoothstep(.008,.002,abs(vBody.y+.012+.5*sq(x)))*(1.-smoothstep(.045,.06,x));
  h-=.3*smoothstep(.062,.048,length(vec2(vBody.x-.118,vBody.y-.042)))*step(.02,abs(vBody.z));
  vec3 c=ember(h);
  float rim=pow(1.-face,2.6);
  c+=vec3(1.3,.62,.13)*rim;
  c*=.62+.5*face+.3*n.y*(1.-side);
  gl_FragColor=vec4(c*mix(.7,1.22,glow),1.);
}
`;
const veils = /* glsl */ `
${heat}
void main(){
  float u=vDetail.y,v=vDetail.z;
  vec4 a=fieldAt(neuralA,flameRow,16,vec2(u*4.-2.2*clock+20.*vDetail.x,v*9.+7.*vDetail.w+40.));
  vec4 b=fieldAt(neuralB,flameRow,16,vec2(u*9.-4.6*clock,v*23.+31.));
  float lick=u+.16*a.x+.09*b.y;
  float fringe=1.-smoothstep(.82,.98,lick);
  if(fringe<.01)discard;
  float count=vDetail.x<3.5?19.:vDetail.x<4.5?15.:9.;
  float ray=pow(.5+.5*cos(6.2832*count*(v+.012*a.z*u)),5.);
  float sides=smoothstep(0.,.035,v)*smoothstep(0.,.035,1.-v);
  float h=.5-.34*u+.13*a.y+.3*ray*(1.-.55*u)+.38*smoothstep(.62,.93,lick)*(.5+.5*b.x)+.2*(1.-sides);
  float solid=mix(.93,.34,smoothstep(0.,.75,u))+.32*ray+.25*smoothstep(.7,.95,lick);
  vec3 n=normalize(vNormal2),toward=normalize(cameraPosition-vWorld);
  solid=clamp(solid+.3*pow(1.-abs(dot(n,toward)),2.),0.,1.)*fringe;
  gl_FragColor=vec4(ember(h)*solid*mix(.7,1.15,glow),solid*.86);
}
`;

export function greatFish(w) {
  const controls = {
    ...w.uniforms,
    spine: uniform(Array.from({ length: joints }, () => new T.Vector3())),
    girth: uniform(1),
    stroke: uniform(0),
    veil: uniform(1 + 0.16 * w.director[4]),
    hue: uniform(Math.max(0, Math.min(0.3, 0.12 + 0.2 * w.director[9]))),
    glow: uniform(1),
  };
  const flesh = noCull(body(), shader(controls, vertex, skin, { side: T.DoubleSide }));
  const veil = noCull(
    fins(),
    shader(controls, vertex, veils, {
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      forceSinglePass: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    }),
    5,
  );
  const fish = new T.Group();
  fish.name = 'Fire fish';
  fish.add(flesh, veil);
  w.scene.add(fish);
  return { fish, controls };
}
