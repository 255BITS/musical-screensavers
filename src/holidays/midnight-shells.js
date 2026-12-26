import * as T from 'three';
import { Color, Vector4 } from 'three';
import { fieldsGLSL } from '../neural.js';
import { noiseGLSL } from '../shaders.js';
import { color, noCull, shader, uniform } from '../world.js';
import { instances, particleInputs } from './atmosphere.js';

export const shellCount = 30;
const each = 460,
  lamps = 6;

// The brightest shells light the sky, the walls and the smoke.
export const burstsGLSL = /* glsl */ `
uniform vec4 burstAt[${lamps}];
uniform vec3 burstTint[${lamps}];
vec3 burstLight(vec3 p,vec3 n){
  vec3 sum=vec3(0.);
  for(int i=0;i<${lamps};i++){
    if(burstAt[i].w<=.002)continue;
    vec3 d=burstAt[i].xyz-p;
    float r2=dot(d,d);
    sum+=burstTint[i]*(burstAt[i].w*(.25+max(0.,dot(n,d)*inversesqrt(r2)))/(1.+.018*r2));
  }
  return sum;
}
`;

// Stars are drawn as strokes, from where they are to where they just were.
const shellVertex = /* glsl */ `
${particleInputs}
uniform vec4 shell[${shellCount}],make[${shellCount}];
uniform vec3 inks[${2 * shellCount}];
uniform float letGo,aspect;
uniform int cascadeRow, confettiRow;
varying vec2 st;
varying vec3 hue;
float seedOf(float x){return fract(sin(x*12.9898)*43758.5453);}
void main(){
  int i=gl_InstanceID/${each},j=gl_InstanceID%${each};
  vec4 at=shell[i],kind=make[i];
  float age=clock-at.w,life=kind.z;
  // Style 4 hangs in the air until it is let go.
  float held=kind.y>3.5?letGo:0.;
  if(kind.y>3.5)life=letGo>0.?min(life,age-letGo+3.4):life;
  if(age<0.||age>life){gl_Position=vec4(2.,2.,2.,1.);return;}
  ivec2 cell=fieldCell(cascadeRow,(i*197+j)&2047);
  vec4 v=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
  vec4 flake=texelFetch(neuralB,fieldCell(confettiRow,(i*31+j*7)&2047),0);
  float id=float(j),d1=seedOf(id+float(i)*7.1),d2=seedOf(id*1.7+3.3);
  // Even directions first; the net then pulls them into tufts.
  const float outer=${Math.floor(each * 0.74)}.;
  bool inner=id>=outer;
  float y=1.-2.*(inner?(id-outer+.5)/(${each}.-outer):(id+.5)/outer),a=id*2.399963+at.x;
  vec3 dir=vec3(sqrt(1.-y*y)*vec2(cos(a),sin(a)),y).xzy;
  dir=normalize(dir+.16*vec3(v.xy,b.x));
  float reach=kind.x*(.96+.08*v.w),drag=2.3,g=.34,tail=.34;
  float width=.050+.018*b.y;
  if(kind.y<.5){if(inner)reach*=.38+.34*step(.5,d1);}
  else if(kind.y<1.5){ // a ring around a heart
    if(!inner){float q=tau*id/outer;dir=vec3(cos(q),sin(q)*.34,sin(q));dir.xy=rot(.5*sin(at.x*3.))*dir.xy;dir=normalize(dir);reach*=1.12+.03*v.x;}
    else reach*=.42;
  }else if(kind.y<2.5){ // a willow
    dir.y=dir.y*.55+.42;drag=1.25;g=1.02;tail=1.25;width*=.8;reach*=.92;
  }else{ // an hour of the great clock
    if(inner)reach*=.4;drag=3.4;g=.05;tail=.30;width*=1.25;
  }
  // Each ember has its own drag, fall rate, trail length and radiance.
  drag*=1.+.18*flake.x;
  g*=1.+.29*flake.y;
  tail*=1.+.31*flake.z;
  width*=1.+.19*flake.w;
  // Along the stroke, 0 at the head.
  width*=mix(1.,.55,age/life);
  float s=position.y,delay=s*tail*(.75+.5*d1)*min(1.,.25+age);
  float r=max(0.,age-delay);
  float e=exp(-drag*r),far=(1.-e)*reach,sink=g*(r-(1.-e)/drag);
  vec3 p=at.xyz+dir*far-vec3(0.,sink,0.);
  vec3 vel=dir*reach*drag*e-vec3(0.,g*(1.-e)+.0001,0.);
  p.x+=.10*windShift*r*r*.3;
  if(held>0.){
    float h=max(0.,r-(age-held)-.5*d2);
    // Everything comes down as gold.
    p.y-=1.15*h*h+.3*h;p.x+=.5*(d1-.5)*h;
    vel.y-=2.3*h+.3;
    width*=1.+.2*h;
  }
  vec4 eye=viewMatrix*vec4(p,1.);
  vec3 way=mat3(viewMatrix)*vel;
  vec2 line=normalize(way.xy+vec2(.00001,.0001)-eye.xy*way.z/eye.z);
  width*=1.+.022*max(0.,-eye.z-20.);
  eye.xy+=vec2(-line.y,line.x)*position.x*width*(1.-.72*s);
  if(position.y<.001)eye.xy+=line*width*.6;
  gl_Position=projectionMatrix*eye;
  st=position.xy;
  float q=age/life;
  vec3 one=inks[2*i],two=inks[2*i+1];
  hue=mix(one,two,inner?1.:smoothstep(.25,.75,q+.15*b.z));
  // White hot at first, embers at the end of every stroke.
  hue=mix(hue,vec3(1.,.93,.82)*1.3,.85*exp(-age*5.5)+.35*(1.-s)*exp(-age*1.5));
  hue=mix(hue,vec3(1.,.34,.06)*.8,s*.55*step(.3,age));
  float fade=smoothstep(0.,.05,age)*(1.-smoothstep(.55,1.,q+.22*(d1-.5)));
  if(kind.y>1.5&&kind.y<2.5)fade*=.62+.5*step(.5,fract(d2*9.+clock*(3.+4.*d1)));
  // Late stars crackle.
  float crackle=step(.42,fract(d2*17.+clock*(5.+5.*d1)));
  fade*=mix(1.,.25+1.2*crackle,smoothstep(.45,.7,q)*step(kind.y,3.4));
  // All of them start in one point, which would only be a white blot.
  fade*=mix(.16,1.,smoothstep(.02,.5,age));
  if(kind.y>3.5){
    float twinkle=pow(.5+.5*sin(clock*(3.+3.*d1)+d2*40.),3.);
    float calm=smoothstep(.7,1.6,age);
    fade=smoothstep(0.,.05,age)*mix(1.,.75+1.2*twinkle+.8*crest(.5+.05*at.x),calm);
    if(held>0.){float h=max(0.,held-.5*d2);hue=mix(hue,vec3(1.,.58,.17),smoothstep(0.,.5,h));fade*=mix(1.,.12,smoothstep(0.,.7,h))*(1.-smoothstep(1.3,2.9,h));}
  }
  hue*=fade*kind.w*(1.-s)*(1.35+.35*b.w)*shimmer(.4*sound.z+.36*crest(.5+.4*dir.x));
}
`;
const shellFragment = /* glsl */ `
varying vec2 st;
varying vec3 hue;
void main(){
  float x=1.-abs(st.x);
  gl_FragColor=vec4(hue*x*x*(3.-2.*x)*1.7,1.);
}
`;

const palette = [
  [0xff2447, 0xffc35a],
  [0x2ad4ff, 0xe8f6ff],
  [0xffa928, 0xff4a2a],
  [0x36f08a, 0xfff0b0],
  [0xc04bff, 0x57c8ff],
  [0xff4fae, 0xffe0ee],
  [0x4b7dff, 0xffb14a],
  [0xffe2a0, 0xff7a2c],
].map((pair) => pair.map((c) => color(c)));
export const hues = palette.length;

export function shells(w) {
  const at = Array.from({ length: shellCount }, () => new Vector4(0, 0, 0, -99)),
    make = Array.from({ length: shellCount }, () => new Vector4(1, 0, 1, 0)),
    inks = Array.from({ length: 2 * shellCount }, () => new Color());
  const light = Array.from({ length: lamps }, () => new Vector4()),
    tint = Array.from({ length: lamps }, () => new Color());
  const letGo = uniform(0);
  w.uniforms.burstAt = uniform(light);
  w.uniforms.burstTint = uniform(tint);
  const strip = new T.BufferGeometry();
  const points = [],
    faces = [];
  for (let j = 0; j <= 6; j++) {
    points.push(-1, j / 6, 0, 1, j / 6, 0);
    if (j) faces.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j, 2 * j - 1, 2 * j + 1);
  }
  strip.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  strip.setIndex(faces);
  const mesh = noCull(
    instances(strip, shellCount * each),
    shader(
      { ...w.uniforms, shell: uniform(at), make: uniform(make), inks: uniform(inks), letGo },
      shellVertex,
      shellFragment,
      { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide },
    ),
    20,
  );
  w.scene.add(mesh);
  let next = 12;
  const glows = Array.from({ length: shellCount }, () => ({ born: -99, power: 0, slow: 1 }));
  function glowing(t) {
    const order = glows
      .map((g, i) => {
        const age = t - g.born;
        const v = age < 0 || age > 6 ? 0 : g.power * Math.min(1, age * 3.5) * Math.exp(-age * g.slow);
        return [v, i];
      })
      .sort((a, b) => b[0] - a[0]);
    for (let k = 0; k < lamps; k++) {
      const [v, i] = order[k];
      light[k].copy(at[i]).setW(v);
      tint[k].copy(inks[2 * i]).lerp(inks[2 * i + 1], 0.3);
    }
  }
  w.updates.push((t) => glowing(t));
  return {
    letGo,
    // Three shells in one: a wide sphere, a tilted ring in another color, and a
    // small bright heart. Every third is a willow with a ring in its crown.
    grand(t, place, size, ink) {
      const willow = ink % 3 === 2;
      this.fire(t, place, { size, style: willow ? 2 : 0, ink, life: willow ? 4.4 : 3.6, light: 0.42 });
      this.fire(t, place, { size: 0.72 * size, style: 1, ink: ink + 3, life: 3.1, power: 0.9, light: 0.1 });
      this.fire(t, place, { size: 0.34 * size, style: 0, ink: ink + 5, life: 2.4, power: 0.8, light: 0.1 });
    },
    // Clear the shell trails and their light on the smoke and the quay.
    clear() {
      for (let i = 0; i < shellCount; i++) {
        at[i].w = -99;
        glows[i].born = -99;
      }
      letGo.value = 0;
    },
    // Slots 0 to 11 belong to the hours, the rest are used in turn.
    fire(t, place, { size = 3, style = 0, ink = 0, life = 2.6, power = 1, slot, light = 1 }) {
      const i = slot ?? (next = next >= shellCount - 1 ? 12 : next + 1);
      at[i].set(...place, t);
      make[i].set(size, style, life, power);
      // A number from the palette, or a pair of colors.
      const [a, b] = ink.length ? ink : palette[ink % hues];
      inks[2 * i].copy(a);
      inks[2 * i + 1].copy(b);
      Object.assign(glows[i], { born: t, power: light * power * size * 0.3, slow: style === 2 ? 0.7 : 1.1 });
    },
  };
}

// A night sky with thin smoke that takes the colour of the last shell.
export function night(w) {
  const m = shader(
    w.uniforms,
    /* glsl */ `
    varying vec3 ray;
    void main(){
      ray=position;
      vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      gl_Position=p.xyww;
    }`,
    /* glsl */ `
    ${noiseGLSL}
    ${fieldsGLSL}
    ${burstsGLSL}
    uniform int veilRow;
    uniform float clock;
    uniform vec2 drift;
    varying vec3 ray;
    float stars(vec2 p,float cut){
      vec2 k=floor(p);
      float h=hash21(k);
      vec2 a=fract(p)-.5-.6*(vec2(fract(h*12.46),fract(h*43.27))-.5);
      return smoothstep(cut,1.,h)*(.7+.3*sin(clock*(1.+2.*fract(h*91.))+50.*h))*exp(-dot(a,a)*(260.-120.*h));
    }
    void main(){
      vec3 d=normalize(ray);
      float up=abs(d.y);
      vec3 c=mix(vec3(.052,.034,.094),vec3(.012,.018,.062),smoothstep(0.,.20,up));
      c=mix(c,vec3(.0035,.006,.026),smoothstep(.12,.62,up));
      c+=vec3(.13,.052,.045)*exp(-up*17.);
      vec2 p=d.xy/(abs(d.z)+.3);
      vec2 wind=vec2(clock*.021+.02*drift.x,-.012*clock);
      vec4 veil=fieldAt(neuralA,veilRow,8,p*9.+wind*1.5);
      float smoke=fbm(p*2.6+wind+.24*veil.xy)+.09*veil.w;
      smoke=smoothstep(.30,.78,smoke+.13*noise(p*8.+smoke)+.06*noise(p*17.));
      c+=vec3(.75,.85,1.)*(1.5*stars(p*52.,.955)+.6*stars(p*120.,.93))*smoothstep(.05,.3,up)*(1.-.6*smoke);
      c+=vec3(.011,.011,.027)*smoke;
      for(int i=0;i<${lamps};i++){
        if(burstAt[i].w<=.002)continue;
        float near=acos(clamp(dot(d,normalize(burstAt[i].xyz-cameraPosition)),-1.,1.));
        c+=burstTint[i]*burstAt[i].w*(.09*exp(-near*7.)+.017*exp(-near*2.2))*(.22+1.5*smoke);
      }
      gl_FragColor=vec4(c,1.);
    }`,
    { side: T.BackSide, depthWrite: false },
  );
  w.scene.add(noCull(new T.SphereGeometry(1, 32, 16), m, -90));
}
