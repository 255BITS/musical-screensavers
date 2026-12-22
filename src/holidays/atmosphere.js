import { strikesGLSL } from '../radio/conduction.js';
import * as T from 'three';
import { random } from '../random.js';
import { fieldsGLSL } from '../neural.js';
import { noiseGLSL, accents } from '../shaders.js';
import { vec } from '../craft.js';
import { shader, color, uniform, noCull, billboards, additive } from '../world.js';

// A distant dome that follows both the main and the reflected cameras.
// Veil drives the shape, depth and wind of the clouds. The sun and moon
// have a fixed angular size, even during a dolly.
const domeVertex = /* glsl */ `
varying vec3 ray;
void main(){
  ray=position;
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
  gl_Position=p.xyww;
}
`;
const domeFragment = /* glsl */ `
${noiseGLSL}
${fieldsGLSL}
uniform int veilRow;
uniform vec3 upperSky, middleSky, horizon, orb, disc;
uniform vec4 skyParams,action;
uniform float clock, bow;
uniform vec2 drift;
varying vec3 ray;
float stars(vec2 p) {
  vec2 k=floor(p);
  float h=hash21(k);
  vec2 a=fract(p)-.5-.67*(vec2(fract(h*12.46),fract(h*43.27))-.5);
  float v=(.019+.049*h);
  return smoothstep(.91,.989,h)*(.58+.19*cos(.77*clock+126.3*h))*exp(-dot(a,a)/(v*v));
}
void main(){
  vec3 d=normalize(ray);
  float alt=d.y;
  vec2 p=vec2(d.x,d.y) / (abs(d.z)+.35);
  float radius=skyParams.x;
  float dist=length(d-orb);
  float light=sat(1.-dist*1.6);
  vec3 c=mix(horizon,middleSky,smoothstep(-.086,.198,alt));
  c=mix(c,upperSky,smoothstep(.061,.52,alt));
  c*=vec3(1.+.064*action.z,1.,1.-.071*action.z);
  if(skyParams.y>0.){
    float s=stars(p*131.)*.56+stars(p*68.)*1.49;
    c+=vec3(.87,.89,1.)*s*skyParams.y*smoothstep(.014,.14,alt);
  }
  c+=disc*(.038*pow(light,2.)+.19*exp(-dist*9.7)+.36*exp(-dist/radius*1.66));
  float mask=1.-smoothstep(radius-.00055,radius+.0006,dist);
  c=mix(c,disc*(1.38-.33*pow(sat(dist/radius),2.)),mask);
  vec2 u=d.xz/(max(.04,d.y+.218))*.68;
  u=mat2(.78,.635,-.635,.78)*u;
  u+=vec2(clock*.009+drift.x*.031,.014*drift.x);
  vec4 g=fieldAt(neuralA,veilRow,8,u*1.66+8.);
  vec4 h=fieldAt(neuralB,veilRow,8,u*3.74+g.xy*.41);
  vec2 q=u*vec2(1.297,2.04)+.35*g.xy+.147*h.zw;
  float value=fbm(q)+.081*g.z+.078*h.x;
  float opacity=smoothstep(.443,.687,value)*skyParams.z*smoothstep(-.023,.08,alt);
  vec3 vapor=mix(middleSky*.78,horizon,.52+.37*g.w);
  vapor+=disc*(.038+.055*light+.072*light*light+(.13+.07*light)*(1.-smoothstep(.46,.581,value)));
  c=mix(c,vapor,opacity);
  if(bow>0.){
    float k=(length(d.xy-vec2(-.045,-.109))-.409)*24.;
    vec3 tint=.54+.46*cos(vec3(0.,2.1,4.2)+k*3.3-2.1);
    c+=tint*bow*(1.-smoothstep(.43,.99,abs(k)))*smoothstep(.0,.116,alt);
  }
  gl_FragColor=vec4(c+skyParams.w,1.);
}
`;

export function atmosphere(
  w,
  {
    top,
    mid,
    edge,
    disc = 0xffdda2,
    intensity = 2,
    sun = [-0.36, 0.21, -1],
    radius = 0.049,
    stars = 0,
    clouds = 0.73,
  }
) {
  const bow = uniform(0);
  const m = shader(
    {
      ...w.uniforms,
      upperSky: uniform(color(top)),
      middleSky: uniform(color(mid)),
      horizon: uniform(color(edge)),
      orb: uniform(vec(...sun).normalize()),
      disc: uniform(color(disc, intensity)),
      skyParams: uniform(new T.Vector4(radius, stars, clouds, 0)),
      bow,
    },
    domeVertex,
    domeFragment,
    { side: T.BackSide, depthWrite: false }
  );
  w.scene.add(noCull(new T.SphereGeometry(1, 40, 20), m, 19));
  return bow;
}

// Stable per-particle anchors determine flight time. Dynamic GAN samples
// change the turn, drag, color and arc without wrapping a particle midair.
export const particleInputs = /* glsl */ `
${strikesGLSL}
${fieldsGLSL}
${accents}
uniform float clock, tempo, celebrate, windShift, lift;
uniform vec2 drift;
uniform vec4 sound, action;
uniform float bands[12];
const float tau=6.283185307;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
`;

const fallVertex = (name) => /* glsl */ `
${particleInputs}
uniform int ${name}Row;
uniform vec4 extent;
uniform vec3 center, dye[3];
uniform float size,rate;
attribute vec4 origin, spin;
varying vec3 ink;
varying vec2 st;
varying float opacity;
void main(){
  ivec2 uv=fieldCell(${name}Row,gl_InstanceID & 2047);
  vec4 a=texelFetch(neuralA,uv,0), b=texelFetch(neuralB,uv,0);
  float id=origin.w;
  float u=fract(origin.y+rate*(drift.y+.152*tempo)*(.063+.021*spin.y));
  float t=id+tempo*(1.12+.52*spin.w);
  vec3 p=(origin.xyz-.5)*extent.xyz+center;
  p.y=center.y+(.5-u)*extent.y;
  p.x+=extent.w*(.618*sin(1.6*t+a.z)+windShift*.77+.41*b.y+.3*action.x);
  p.z+=extent.w*(cos(.873*t)*.71+.38*a.w);
  vec3 hop=chordAt(u,origin.x+.16*origin.z);
  p.y+=.15*cos(t+3.4*b.z)+.28*hop.x;
  p.x+=.39*hop.y*cos(t);
  vec4 view=modelViewMatrix*vec4(p,1.);
  float f=cos(t*1.27+2.1*b.w);
  float d=size*(.81+.34*a.x+.18*spin.z)*(.98+.16*sound.x+.15*lift);
  st=position.xy;
  vec2 point=st;
  #ifdef FOIL
    point.x*=.26+.17*f;
    point.x+=.116*sin(3.5*st.y+t*2.);
    point.y*=1.13+.32*a.y;
  #elif defined PETAL
    point.x*=.74+.28*f;
    point.y*=.79+.25*cos(1.6*t);
  #endif
  float turn=t*(1.16+spin.x)+1.56*a.z+.373*lift+1.12*hop.z;
  view.xy+=rot(turn)*point*d;
  gl_Position=projectionMatrix*view;
  ink=mix(dye[0],dye[1],smoothstep(-.64,.53,spin.x+.25*b.x));
  ink=mix(ink,dye[2],smoothstep(.17,.62,spin.z+.27*b.z));
  ink*= (.87+.32*f+.1*a.w)*shimmer(.224*sound.z+.55*crest(origin.x)+.137*strike.y);
  opacity=smoothstep(0.,.07,u)*(1.-smoothstep(.906,1.,u))*smoothstep(2.,6.,-view.z);
}
`;
const fallFragment = /* glsl */ `
varying vec2 st;
varying vec3 ink;
varying float opacity;
void main(){
  vec3 c=ink;
  float a=opacity;
  #ifdef FOIL
    c*=.69+.59*pow(max(0.,.5+.5*cos(st.y*5.17+st.x)),3.);
    a*=.9;
  #elif defined PETAL
    vec2 p=st;
    p.y+=.15*exp(-abs(st.x)*10.);
    p.x*=1.-.23*p.y;
    a*=1.-smoothstep(.72,.92,dot(p,p));
    c*=1.+.42*st.y-.39*exp(-abs(st.x)*5.);
  #else
    a*=exp(-4.55*dot(st,st));
  #endif
  gl_FragColor=vec4(c,a);
}
`;

export function flutter(
  w,
  name,
  {
    kind = 'down',
    count = 820,
    extent = [25, 13, 13, 1.1],
    center = [0, 4, -2],
    palette = [0xffc04d, 0xef385a, 0x96ffe4],
    size = 0.061,
    rate = 1,
    light = 1,
  }
) {
  const rng = random(w.seed ^ 0xe41);
  const origin = [],
    spin = [];
  for (let i = 0; i < count; i++) {
    const c = w.models.nets[name].sample(rng, 0.16);
    origin.push(rng(), rng(), rng(), rng() * 19.265);
    spin.push(c[2], c[1], c[4], c[7]);
  }
  const mat = shader(
    {
      ...w.uniforms,
      center: uniform(vec(...center)),
      extent: uniform(new T.Vector4(...extent)),
      dye: uniform(palette.map((p) => color(p, light))),
      size: uniform(size),
      rate: uniform(rate),
    },
    fallVertex(name),
    fallFragment,
    {
      transparent: true,
      depthWrite: false,
      defines: { [kind.toUpperCase()]: 1 },
    }
  );
  w.scene.add(noCull(billboards(count, { origin: [origin, 4], spin: [spin, 4] }), mat, 12));
}
// World-space constellations use all 2,048 points from the local PGN1
// and the two live textures of an independent PGN2 field.
export function constellation(w, name, { a = 0xffb84b, b = 0xfff7cb, scale = 1, radius = 0.026 } = {}) {
  const g = billboards(w.emblem.length / 2, { mark: [w.emblem, 2] });
  const mat = shader(
    {
      ...w.uniforms,
      warm: uniform(color(a)),
      cool: uniform(color(b)),
      visibility: uniform(1),
      pointSize: uniform(radius),
    },
    /* glsl */ `
      ${particleInputs}
      uniform int ${name}Row;
      uniform float visibility,pointSize;
      uniform vec3 warm,cool;
      attribute vec2 mark;
      varying vec2 st;
      varying vec3 hue;
      void main(){
        ivec2 cell=fieldCell(${name}Row,gl_InstanceID);
        vec4 v=texelFetch(neuralA,cell,0), r=texelFetch(neuralB,cell,0);
        float id=float(gl_InstanceID);
        float twinkle=.5+.5*sin(tempo*3.19+id*71.23+r.w);
        float q=smoothstep(.03,.79,visibility-.16*mark.y+.09*v.y);
        vec3 p=vec3(mark,0.)+vec3(.009,.01,.036)*v.xyz;
        p+=vec3(r.xy*.44,r.z)*pow(1.-q,1.37);
        ${
          name === 'monarch'
            ? `
        float flap=.53+.54*sin(tempo*8.7);
        p.z+=abs(p.x)*sin(flap);
        p.x*=cos(flap);`
            : ''
        }
        p.y+=(1.-q)*(.31+.14*sin(id+clock*1.79));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        st=position.xy;
        eye.xy+=pointSize*st*(.75+.62*twinkle+.23*v.w)*shimmerSize(strike.y);
        gl_Position=projectionMatrix*eye;
        hue=mix(warm,cool,.49+.43*r.x)*visibility*(.15+.85*q)*(.32+1.25*twinkle)*shimmer(crest(mark.x*.49+.5));
      }
    `,
    /* glsl */ `
    varying vec2 st;
    varying vec3 hue;
    void main(){
      float d=dot(st,st);
      gl_FragColor=vec4(hue*(exp(-19.*d)+.132*exp(-4.*d)),1.);
    }`,
    additive
  );
  const m = noCull(g, mat, 16);
  m.scale.setScalar(scale);
  w.scene.add(m);
  return m;
}

export function instances(base, n, fields = {}) {
  const g = new T.InstancedBufferGeometry();
  g.index = base.index;
  for (const [key, v] of Object.entries(base.attributes)) g.setAttribute(key, v);
  for (const [key, [data, size]] of Object.entries(fields)) {
    g.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(data), size));
  }
  g.instanceCount = n;
  return g;
}
