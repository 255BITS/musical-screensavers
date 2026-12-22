import * as T from 'three';
import { shader, noCull, uniform, color } from '../world.js';
import { Parts, brass, wood, metal, RIGHT } from '../craft.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { screenVertex } from '../shaders.js';
import { studio, stageGLSL, backdrop } from './stage.js';
import { omens } from './dream.js';
import { marble } from './encounters.js';
import { Marbler, most, paper, pond } from './ebru.js';

// The picture is a little larger than the tray, so that a needle can bring ink
// in from outside the frame.
const spare = 1.12;
const f = (x) => x.toFixed(4);

// Four boxes of colours. Four for the ground, five for the rings of a figure
// from the outside in, three for leaves.
const boxes = [
  {
    dye: [0x2f8f9c, 0x18306e, 0xf08a62],
    bath: 0x070f2a,
    ground: [0x12265c, 0x1f6673, 0x0b1638, 0x7fa6a8],
    figure: [0x120d24, 0xe2a63c, 0xd8452f, 0xfbeccf, 0xf08f7a],
    leaf: [0x0d2b22, 0x2f9a5f, 0xcfe08a],
  },
  {
    dye: [0x2fb8ac, 0x5a1738, 0xf2bb58],
    bath: 0x1a0718,
    ground: [0x4d1030, 0x7c2f4c, 0x230a22, 0xc98a72],
    figure: [0x08162c, 0xf0bf5c, 0x149c98, 0xf6efd8, 0x2c57b8],
    leaf: [0x0a2a30, 0x4c9c66, 0xe6d58c],
  },
  {
    dye: [0x3f9b6e, 0x123f3a, 0xf2a03e],
    bath: 0x051a1a,
    ground: [0x0c3a38, 0x2c6f55, 0x07201f, 0xa9b27a],
    figure: [0x1d0a12, 0xf0ba4a, 0xc2264a, 0xfff0d8, 0xf39a4c],
    leaf: [0x10220c, 0x86ab3a, 0xf0e6a0],
  },
  {
    dye: [0x2a4f9e, 0x7e1f33, 0xc8892f],
    bath: 0xe6d6b4,
    ground: [0xe9d9b8, 0x9dbabf, 0xcfa06c, 0xf8efdc],
    figure: [0x14122e, 0xc98a2c, 0x20468f, 0xf3dfb4, 0xb02a35],
    leaf: [0x14301f, 0x3f7d50, 0xd9c777],
  },
];

// Follow a point back to the drop it came from. Exact for drops, combs and
// whirls, which neither make nor lose any ink.
const traceGLSL = /* glsl */ `
uniform highp sampler2D ops,settled;
uniform ivec2 range;
uniform vec3 pigments[13];
vec3 pigment(vec2 q,float size,vec4 what){
  float u=sat(dot(q,q)/max(1e-6,size*size)),edge=(1.-sqrt(u))*size;
  vec3 c;
  if(what.x<7.5){
    float band=(1.-u)*what.z,k=floor(band);
    int own=int(what.x+.5),n=(own+int(k)*3)&3;
    c=pigments[n];
    float e=min(fract(band),1.-fract(band));
    if(what.z>1.5)c=mix(pigments[3],c,smoothstep(.0,.16,e+step(band,.5)));
    c*=.82+.36*noise(q*5.+what.y);
    c*=.93+.14*noise(q*47.+what.y*7.);
  }else if(what.x<8.5){
    float x=(1.-u)*what.z;
    c=x<.55?pigments[4]:x<.95?pigments[5]:x<2.3?pigments[6]:x<2.75?pigments[7]:x<3.9?pigments[8]
      :x<4.3?pigments[7]:x<5.5?pigments[6]:x<5.85?pigments[5]:x<6.9?pigments[7]:pigments[8];
    c*=.9+.2*noise(q*7.+what.y);
  }else if(what.x<9.5){
    float x=(1.-u)*what.z;
    c=x<.35?pigments[9]:x<1.6?pigments[10]:x<2.?pigments[11]:x<3.2?pigments[10]*.62:pigments[11];
    c*=.88+.24*noise(q*9.+what.y);
  }else{
    float x=(1.-u)*what.z;
    c=x<.9?pigments[5]:x<2.?pigments[4]:x<3.?pigments[6]:pigments[7];
  }
  // Pigment crowds at the rim of a drop.
  return c*(1.-.3*exp(-edge*150.));
}
// The bath itself, with a breath of colour left in it.
vec3 clear_(vec2 p){
  float n=noise(p*1.7+salt)+.5*noise(p*4.1);
  vec3 c=mix(pigments[12],pigments[1],.3*smoothstep(.5,1.2,n));
  return mix(c,pigments[0],.35*bell(9.*(fract(n*2.6)-.5)));
}
vec3 trace(vec2 p){
  for(int i=0;i<${most};i++){
    int k=range.y-1-i;
    if(k<range.x)break;
    vec4 a=texelFetch(ops,ivec2(k,0),0),b=texelFetch(ops,ivec2(k,1),0);
    if(a.x<.5){
      vec2 r=p-a.yz;
      float d=dot(r,r),s=a.w*a.w;
      if(d<s)return pigment(r,a.w,b);
      p=a.yz+r*sqrt(1.-s/d);
    }else if(a.x<1.5){
      float n=a.z*p.x-a.y*p.y,along=dot(p,a.yz);
      float tooth=pow(.5+.5*cos(b.x*n+b.y),b.z);
      p-=a.yz*a.w*tooth*(1.-smoothstep(b.w-.03,b.w+.16,along));
    }else if(a.x<2.5){
      float far=length(b.xy);
      if(far<1e-4)continue;
      vec2 way=b.xy/far,r=p-a.yz;
      float along=dot(r,way),across=(r.x*way.y-r.y*way.x)/a.w,ahead=max(0.,along)/a.w;
      p-=b.xy*exp(-across*across-ahead*ahead)*(1.-smoothstep(0.,2.2*far+a.w,-along));
    }else{
      vec2 r=p-a.yz;
      p=a.yz+turn(-b.x*exp(-3.*dot(r,r)/(a.w*a.w)))*r;
    }
  }
  if(range.x==0)return clear_(p);
  // The root keeps dark inks smooth in eight bits.
  vec3 c=texture2D(settled,.5+.5*p/vec2(${f(pond.x * spare)},${f(pond.y * spare)})).rgb;
  return c*c;
}
`;

// The workshop around the tray, as the wet surface sees it. y leads away from the
// viewer, z up.
const roomGLSL = /* glsl */ `
uniform vec3 daylight;
vec3 room(vec3 r){
  vec3 c=mix(vec3(.05,.028,.018),vec3(.09,.07,.075),smoothstep(-.1,.9,r.z));
  // A tall window with six panes behind the tray.
  vec2 q=vec2(r.x+.34,r.z-.62)/max(.12,r.y+.35);
  vec2 e=abs(q-vec2(-.05,.25))-vec2(.62,.85);
  float pane=smoothstep(.12,-.12,max(e.x,e.y))*step(-.3,r.y);
  vec2 bar=abs(fract((q-vec2(-.05,.25))/vec2(.4133,.85)+.5)-.5)*vec2(.4133,.85);
  pane*=smoothstep(.0,.06,min(.207-abs(bar.x-.0)+.0,.425-bar.y));
  c+=daylight*pane*1.5;
  // Two lamps with warm shades.
  c+=vec3(1.,.55,.2)*(1.6*exp(-60.*dot(r-vec3(.66,.42,.62),r-vec3(.66,.42,.62))));
  return c;
}
`;

// Keep the whole sheet as a picture. A finished stroke is worked into a second
// copy, a strip at a time, from the exact list and never from the last picture.
class Sheet {
  constructor(w, marbler) {
    this.w = w;
    this.marbler = marbler;
    this.ops = new T.DataTexture(marbler.data, most, 2, T.RGBAFormat, T.FloatType);
    this.copies = Array.from(
      { length: 3 },
      () =>
        new T.WebGLRenderTarget(16, 9, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false }),
    );
    const small = () =>
      new T.WebGLRenderTarget(768, 432, {
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        anisotropy: 4,
      });
    this.prints = [small(), small(), small()];
    const u = w.uniforms;
    u.ops = uniform(this.ops);
    u.settled = uniform(this.copies[0].texture);
    u.range = uniform([0, 0]);
    this.camera = new T.Camera();
    this.range = [0, 0];
    this.uniforms = { ...u, range: uniform(this.range), corner: uniform(new T.Vector2()) };
    this.uniforms.settled = uniform(null);
    this.mesh = this.screen(
      this.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${traceGLSL}
      uniform vec2 corner;
      void main(){
        vec3 c=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5);
          o=.5*(o+.5*vec2(-o.y,o.x));
          vec2 p=((gl_FragCoord.xy+o)*corner-1.)*vec2(${f(pond.x * spare)},${f(pond.y * spare)});
          c+=trace(p);
        }
        gl_FragColor=vec4(sqrt(c*.25),1.);
      }
    `,
    );
    this.copy = this.screen(
      { src: uniform(null) },
      'varying vec2 st;uniform sampler2D src;void main(){gl_FragColor=texture2D(src,st);}',
    );
    this.settled = 0;
    this.goal = 0;
    this.strip = -1;
    this.version = -1;
    this.hung = 0;
  }
  screen(uniforms, fragment) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: screenVertex,
        fragmentShader: fragment,
        depthTest: false,
        depthWrite: false,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
  // Work the first n operations into the spare copy, all of it or one strip.
  bake(renderer, n, strip = -1, to = this.copies[1]) {
    const { width, height } = to;
    this.range[1] = n;
    this.uniforms.corner.value.set(2 / width, 2 / height);
    to.scissorTest = strip >= 0;
    const wide = Math.ceil(width / strips);
    if (strip >= 0) to.scissor.set(strip * wide, 0, wide, height);
    renderer.setRenderTarget(to);
    renderer.render(this.mesh, this.camera);
  }
  swap(n) {
    const [a, b] = this.copies;
    this.copies[0] = b;
    this.copies[1] = a;
    this.settled = n;
    this.strip = -1;
  }
  prepare(renderer, height) {
    const { marbler, copies } = this,
      size = height > 1300 ? 2560 : 1920;
    if (copies[0].width !== size) {
      for (const c of copies) c.setSize(size, (size * 9) / 16);
      this.version = -1;
    }
    if (this.version !== marbler.version) {
      // The old picture is on the paper now.
      if (this.version >= 0) {
        copies.unshift(copies.pop());
        [copies[0], copies[1]] = [copies[1], copies[0]];
        this.keep(renderer, copies[2]);
      }
      this.version = marbler.version;
      this.settled = 0;
      this.strip = -1;
    }
    const { done, ops, stage } = marbler,
      count = ops.length,
      wells = marbler.wells.length ? ops.indexOf(marbler.wells[0]) : -1;
    // Going backwards it has to know the sheet as it was some strokes ago.
    const back = stage === 'unmix';
    const want = back ? Math.max(wells < 0 ? 0 : wells - marbler.wells.length + 1, done - 9) : done;
    const late = this.settled > done || count - this.settled > 15;
    if (late) {
      this.bake(renderer, want);
      this.swap(want);
    } else if (
      this.strip < 0 &&
      (back ? this.settled > done - 5 : want > this.settled) &&
      want !== this.settled
    ) {
      this.strip = 0;
      this.goal = want;
    }
    if (this.strip >= 0) {
      this.bake(renderer, this.goal, this.strip++);
      if (this.strip === strips) this.swap(this.goal);
    }
    while (this.hung < marbler.past.length) {
      const { data, count: all } = marbler.past[this.hung],
        now = this.ops.image.data;
      this.ops.image.data = data;
      this.ops.needsUpdate = true;
      this.bake(renderer, all, -1, this.prints[this.hung++]);
      this.ops.image.data = now;
      this.ops.needsUpdate = true;
    }
    const u = this.w.uniforms;
    u.settled.value = copies[0].texture;
    u.print.value = copies[2].texture;
    u.range.value = [this.settled, count];
  }
  keep(renderer, from) {
    const to = this.prints[this.hung++ % this.prints.length];
    this.copy.material.uniforms.src.value = from.texture;
    renderer.setRenderTarget(to);
    renderer.render(this.copy, this.camera);
  }
  dispose() {
    for (const c of [...this.copies, ...this.prints]) c.dispose();
    this.ops.dispose();
    for (const m of [this.mesh, this.copy]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
const strips = 6;

const place = /* glsl */ `
  varying vec3 at;
  varying vec2 st;
  void main(){
    vec4 v=modelMatrix*vec4(position,1.);
    at=v.xyz;st=uv;
    gl_Position=projectionMatrix*viewMatrix*v;
  }
`;

// Colour lying on water: it shines like the water and moves with it.
function water(w) {
  const mesh = noCull(
    new T.PlaneGeometry(2 * pond.x, 2 * pond.y),
    shader(
      w.uniforms,
      place,
      /* glsl */ `
      ${stageGLSL}
      ${traceGLSL}
      ${roomGLSL}
      uniform vec4 ripples[6],tool,alive;
      uniform float cover;
      varying vec3 at;
      varying vec2 st;
      void main(){
        vec2 p=at.xy,slope=vec2(0.);
        for(int i=0;i<6;i++){
          vec2 d=p-ripples[i].xy;
          float r=length(d)+1e-4,x=r-.82*ripples[i].z;
          slope+=d/r*ripples[i].w*cos(44.*x)*exp(-90.*x*x-1.7*ripples[i].z)*smoothstep(0.,.05,ripples[i].z);
        }
        vec4 slow=fieldAt(neuralA,field1,16,p*1.3+.13*swift);
        vec4 fast=fieldAt(neuralB,field2,8,p*3.1-.21*swift);
        slope+=.05*slow.xy+.022*fast.xy;
        // The finished animal breathes, and leans into the beat.
        vec2 q=p-alive.xy;
        float near=exp(-1.1*dot(q,q))*alive.z;
        vec2 seen=p+.012*slope;
        seen-=near*vec2(.03*sin(2.1*q.y-1.7*clock)+.02*q.y*sin(1.1*clock),.026*sin(2.4*q.x-2.2*clock)+alive.w*.05*(1.-.4*q.x*q.x));
        // Four looks for every dot, and what they differ by is the edge of the ink.
        vec2 dx=dFdx(seen)*.25,dy=dFdy(seen)*.25;
        vec3 a=trace(seen+dx+.5*dy),b=trace(seen-dx-.5*dy),d=trace(seen-.5*dx+dy),e=trace(seen+.5*dx-dy);
        vec3 c=.25*(a+b+d+e);
        const vec3 grey=vec3(.3,.6,.1);
        vec2 lip=vec2(dot(a-b,grey),dot(d-e,grey));
        vec3 n=normalize(vec3(-.16*slope-.1*clamp(lip,-.6,.6),1.));
        vec3 v=normalize(at-cameraPosition),r=reflect(v,n);
        float nv=sat(-dot(v,n)),shine=.03+.6*pow(1.-nv,4.);
        float lamp=.8+.34*exp(-.5*dot(p-vec2(-.5,.35),p-vec2(-.5,.35)))+.1*lightLevel.x;
        lamp*=1.+.5*dot(n.xy,vec2(-.5,.8));
        // The tool stands over the ink and keeps the light off it.
        vec2 t=p-tool.xy-vec2(.02,-.03)-vec2(.3,-.36)*tool.z;
        float shade=tool.w<.5?0.:tool.w<1.5?
          .5*exp(-pow(length(vec2(dot(t,vec2(.64,-.77)),max(0.,-dot(t,vec2(.77,.64)))))/(.022+.1*tool.z),2.))*exp(-.5*length(t))
          :0.;
        // Under the rim of the tray it is darker.
        vec2 wall=vec2(${f(pond.x)},${f(pond.y)})-abs(p);
        shade=max(shade,.5*exp(-9.*min(wall.x,wall.y)));
        shade=max(shade,cover);
        c*=lamp*(1.-shade);
        c+=room(r)*shine*(1.-.6*shade)*(1.+.6*glintHit.z);
        gl_FragColor=vec4(c,1.);
      }
    `,
    ),
  );
  w.scene.add(mesh);
}

// One sheet of paper. It rolls down onto the bath, drinks, is rolled off and
// turned over, and goes up to dry with the ones before it.
const sheetGLSL = /* glsl */ `
uniform vec4 page,held;
uniform float hang;
const vec2 half_=vec2(${f(pond.x * 0.985)},${f(pond.y * 0.985)});
// Flat up to the line x=front, then round a roll.
vec3 rolled(vec2 p,float front,float r,float most){
  float x=p.x-front;
  if(x<=0.)return vec3(p,0.);
  float a=min(most,x/r);
  return vec3(front+r*sin(a)+(x-a*r)*cos(a),p.y,r*(1.-cos(a))+(x-a*r)*sin(a));
}
`;
function sheet(w) {
  const geometry = new T.PlaneGeometry(2, 2, 96, 6);
  const mesh = noCull(
    geometry,
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${sheetGLSL}
      varying vec3 at,nor;
      varying vec2 st;
      vec3 place(vec2 q){
        vec2 p=q*half_;
        // page: how far it is down, how far it is off, how far it has come to
        // the eye, how far it is up on the line.
        vec3 down=rolled(p,mix(-1.9,1.95,page.x),mix(1.3,.7,page.x),1.25);
        down.z+=.012+.7*sq(1.-page.x);
        vec3 off=rolled(p,mix(1.9,-1.85,page.y),.34,3.14159);
        off.z+=.012;
        vec3 c=page.y>0.?off:down;
        // Turned over, its left is on the right.
        vec3 near=vec3(-p.x,p.y,.09*sin(1.3*p.x+1.1*clock)*(1.-.5*page.w))*held.w;
        near.yz=turn(held.z)*near.yz;
        near+=vec3(held.xy,1.25);
        vec3 line=vec3(-p.x*.37+hang,1.62+.02*sin(2.*p.x+1.3*clock),1.42+(p.y-half_.y)*.37);
        line.y-=.05*(1.-q.y)*(.5+.5*sin(1.7*clock+hang));
        c=mix(c,near,page.z);
        return mix(c,line,page.w);
      }
      void main(){
        vec2 q=position.xy;
        st=uv;
        at=place(q);
        vec3 a=place(q+vec2(.02,0.))-at,b=place(q+vec2(0.,.02))-at;
        nor=normalize(cross(a,b));
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      uniform sampler2D settled,print;
      uniform vec4 page;
      uniform float soak;
      varying vec3 at,nor;
      varying vec2 st;
      void main(){
        vec3 n=normalize(nor),v=normalize(at-cameraPosition);
        // The front of the mesh is the dry side.
        bool dry=dot(n,v)<0.;
        vec2 uv=.5+(st-.5)*${f(0.985 / spare)};
        float fibre=fbm(st*vec2(240.,160.));
        vec3 white=vec3(.9,.84,.72)*(.93+.12*fibre);
        vec3 ink=page.y>0.?texture2D(print,uv).rgb:texture2D(settled,uv).rgb;
        ink*=ink;
        vec3 c;
        if(dry){
          // Damp shows through in spots that grow together.
          float damp=smoothstep(.0,.35,soak*1.5-fbm(st*vec2(9.,5.)+3.)-.12);
          c=white*mix(vec3(1.),.35+.65*ink/(.35+dot(ink,vec3(.33))),.62*damp)*mix(1.,.8,damp);
        }else{
          n=-n;
          c=mix(ink,ink*white*1.12,.35);
        }
        float key=.42+.66*sat(dot(n,normalize(vec3(-.35,-.15,.9))));
        c*=mix(key,.92,page.w*.7);
        if(!dry){
          // It is wet, and the window runs over it.
          vec4 drift=fieldAt(neuralB,field2,8,st*vec2(5.,3.)+.1*swift);
          vec3 r=reflect(v,normalize(n+.03*drift.xyz));
          float wet=1.-.8*page.w;
          c+=room(vec3(r.x,abs(r.y),r.z+.35))*.13*wet;
          float sweep=bell((st.x+.35*st.y-1.5*page.z+.1)*4.);
          c+=vec3(1.,.95,.85)*.1*sweep*wet;
        }
        // Deckle edges.
        vec2 e=min(st,1.-st)*vec2(${f(pond.x)},1.)*2.;
        if(min(e.x,e.y)<.012*fbm(st*90.))discard;
        gl_FragColor=vec4(c,1.);
      }
    `,
      { side: T.DoubleSide, forceSinglePass: true },
    ),
    3,
  );
  w.scene.add(mesh);
  return mesh;
}

// The prints that hang on the line already.
function washing(w, bath) {
  const hung = bath.prints.map((target, i) => {
    const mesh = noCull(
      new T.PlaneGeometry(2, 2, 24, 2),
      shader(
        { ...w.uniforms, print: uniform(target.texture), slot: uniform(i) },
        /* glsl */ `
        ${stageGLSL}
        ${sheetGLSL}
        uniform float slot;
        varying vec2 st;
        void main(){
          vec2 q=position.xy,p=q*half_;
          st=vec2(1.-uv.x,uv.y);
          float x=(slot-1.)*1.42;
          vec3 at=vec3(p.x*.37+x,1.62+.02*sin(-2.*p.x+1.3*clock),1.42+(p.y-half_.y)*.37);
          at.y-=.05*(1.-q.y)*(.5+.5*sin(1.7*clock+x));
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        uniform sampler2D print;
        varying vec2 st;
        void main(){
          vec3 c=texture2D(print,.5+(st-.5)*${f(0.985 / spare)}).rgb;
          c*=c;
          gl_FragColor=vec4(mix(c,c*vec3(.98,.92,.8)*1.12,.4)*(.72+.2*st.y),1.);
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
      2,
    );
    w.scene.add(mesh);
    return mesh;
  });
  return hung;
}

// The tray, the line, the needle and the comb.
function workshop(w) {
  const b = new Parts(w, 3),
    board = wood(0x5a2f18),
    dark = wood(0x32180d);
  for (const s of [-1, 1]) {
    b.soft(board, 0, s * (pond.y + 0.07), 0.02, 2 * pond.x + 0.28, 0.14, 0.22);
    b.soft(board, s * (pond.x + 0.07), 0, 0.02, 0.14, 2 * pond.y + 0.02, 0.22);
    for (const t of [-1, 1])
      b.cyl(brass, s * (pond.x + 0.07), t * (pond.y + 0.07), 0.13, 0.022, 0.02, [RIGHT], 16);
  }
  // The line, two posts and the pegs.
  b.rod(metal(0xcbb489, 0.4), [-2.7, 1.62, 1.43], [2.7, 1.62, 1.43], 0.008, 6);
  for (const s of [-1, 1]) b.cyl(dark, s * 2.62, 1.62, 0.65, 0.035, 1.7, [RIGHT], 14);
  for (const x of [-1.42, 0, 1.42])
    for (const s of [-1, 1]) b.soft(wood(0xc08a4c), x + s * 0.5, 1.61, 1.43, 0.03, 0.04, 0.1);
  // Jars of ink on the bench behind.
  const inks = w.uniforms.pigments.value;
  for (let i = 0; i < 9; i++) {
    const x = -2.1 + 0.52 * i + 0.07 * Math.sin(i * 5),
      jar = { color: inks[(i * 5) % 12], type: 0 };
    b.cyl(jar, x, 1.36, 0.02, 0.1, 0.22, [RIGHT], 24);
    b.cyl(metal(0xd8d4cc, 0.5), x, 1.36, 0.135, 0.105, 0.02, [RIGHT], 24);
    b.rod(wood(0xb98a56), [x, 1.36, 0.12], [x + 0.09, 1.41, 0.52], 0.012, 8);
    b.soft(0x2a1a10, x + 0.095, 1.412, 0.55, 0.03, 0.03, 0.12, [0, 0.2, 0]);
  }
  b.bake();
  const needle = new T.Group(),
    comb = new T.Group();
  w.scene.add(needle, comb);
  b.rod(metal(0xe8e6e0, 1), [0, 0, -0.01], [0.12, -0.17, 0.34], 0.007, 10);
  b.rod(brass, [0.12, -0.17, 0.34], [0.145, -0.205, 0.41], 0.019, 14);
  b.rod(wood(0x7a2d18), [0.145, -0.205, 0.41], [0.36, -0.44, 0.86], 0.027, 14, 0.6);
  b.bake(needle);
  b.soft(wood(0x8a552c), 0, 0, 0.3, 0.1, 4.6, 0.06);
  b.soft(brass, 0, 0, 0.262, 0.05, 4.6, 0.02);
  b.bake(comb);
  const pins = new T.InstancedMesh(
    new T.CylinderGeometry(0.007, 0.004, 0.27, 6).rotateX(RIGHT),
    w.material,
    40,
  );
  pins.geometry.setAttribute(
    'finish',
    new T.InstancedBufferAttribute(
      new Float32Array(120).map((_, i) => (i % 3 === 2 ? 0 : 1)),
      3,
    ),
  );
  pins.instanceColor = new T.InstancedBufferAttribute(new Float32Array(120).fill(0.8), 3);
  pins.frustumCulled = false;
  comb.add(pins);
  return { needle, comb, pins };
}

function bench(w) {
  w.scene.add(
    noCull(
      new T.PlaneGeometry(16, 10).translate(0, 1, -0.1),
      shader(
        w.uniforms,
        place,
        /* glsl */ `
        ${stageGLSL}
        ${roomGLSL}
        varying vec3 at;
        varying vec2 st;
        void main(){
          float board=at.y*2.1,n=floor(board);
          vec4 g=fieldAt(neuralB,field2,8,vec2(at.x*.5+n*3.7,at.y*4.));
          float vein=.5+.5*sin(9.*g.x+26.*fract(board)+5.*g.y+3.*noise(vec2(at.x*2.+n,at.y*60.)));
          vec3 c=mix(vec3(.028,.012,.007),vec3(.105,.045,.02),.3+.45*vein+.2*hash21(vec2(n,1.)));
          c*=.25+.75*smoothstep(.0,.03,.5-abs(fract(board)-.5));
          vec2 o=abs(at.xy)-vec2(${f(pond.x + 0.14)},${f(pond.y + 0.14)});
          c*=mix(.25,1.,smoothstep(0.,.5,length(max(o,0.))));
          c*=.35+1.2*exp(-.12*dot(at.xy-vec2(-.8,.6),at.xy-vec2(-.8,.6)));
          vec3 v=normalize(at-cameraPosition);
          c+=room(reflect(v,normalize(vec3(.03*g.xy,1.))))*.05;
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
      -5,
    ),
  );
}

// Ebru, the marbler's art. Drops push one another aside, a comb shears them, a
// needle pulls a ring of drops into an animal. Nothing is ever drawn on top: the
// horse is the rings, and every hoof is a stroke that anyone can watch.
export function agate(models, seed) {
  const w = studio(models, seed, 'agate', {
    bloom: 0.09,
    exposure: 0.98,
    dir: [-0.42, 0.3, 0.86],
    sky: 0xb9c6d8,
    fill: 0x3a2a22,
    light: 0xffe2bd,
    fog: 0x120b08,
    fade: [30, 60],
  });
  const box = boxes[Math.floor(w.rng() * boxes.length)];
  w.palette(box.dye);
  const u = w.uniforms;
  const tone = w.sample(0);
  u.pigments = uniform(
    [...box.ground, ...box.figure, ...box.leaf, box.bath].map((c, i) =>
      color(c).offsetHSL(0.012 * clamp(tone[i % 8], -1.5, 1.5), 0.03, 0),
    ),
  );
  u.daylight = uniform(color(0xdfeaff));
  u.print = uniform(null);
  u.page = uniform(new T.Vector4());
  u.held = uniform(new T.Vector4());
  u.tool = uniform(new T.Vector4());
  u.alive = uniform(new T.Vector4());
  u.ripples = uniform(Array.from({ length: 6 }, () => new T.Vector4()));
  u.soak = uniform(0);
  u.cover = uniform(0);
  u.hang = uniform(0);
  const omen = omens(w, { rest: 44, first: 34, rise: 1.2, hold: 12, fall: 2 });
  const plan = marble(w.design);
  const marbler = new Marbler(
    plan,
    Array.from({ length: 48 }, (_, i) => w.sample(i % 3, 0.4)),
    w.rng,
    seed,
  );
  const bath = new Sheet(w, marbler);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  backdrop(
    w,
    /* glsl */ `
    ${roomGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=vec3(.03,.018,.014)+vec3(.05,.03,.02)*smoothstep(.1,.7,ray.z+.6);
      vec4 g=fieldAt(neuralB,field2,8,ray.xz*6.);
      c*=.85+.12*g.x;
      // Lamps at the far end of the shop.
      for(int i=0;i<7;i++){
        float k=float(i);
        vec2 d=vec2(ray.x-.21*(k-3.)-.05*sin(k*7.),ray.z+.02-.05*sin(k*4.));
        float l=length(d),r=.03+.012*sin(k*3.);
        c+=mix(vec3(1.,.5,.18),dye[0],.25*fract(k*.37))*smoothstep(r,r-.006,l)*(.16+.16*lightBand(i));
      }
      return c;
    }
  `,
  );
  bench(w);
  water(w);
  const page = sheet(w),
    hung = washing(w, bath),
    { needle, comb, pins } = workshop(w);
  const { dispose } = w;
  w.dispose = () => {
    bath.dispose();
    dispose?.call(w);
  };
  let far = still.matches ? 0 : 1.1,
    open = 0;
  w.simulations.push((dt) => {
    marbler.step(dt, {
      attacks: w.meter.attacks,
      punch: w.meter.response.punch,
      rare: omen.value.y,
      calm: still.matches,
    });
    const { stage, since } = marbler;
    const away = stage === 'lift' && since < paper.show + 0.2;
    far += (Number(away) - far) * -Math.expm1(-dt * (still.matches ? 0.5 : away ? 1.5 : 1));
    open += (Number(stage === 'alive' || stage === 'open') - open) * -Math.expm1(-dt * 2.6);
  });
  let pitch = 0,
    gap = -1;
  w.updates.push((_, fraction) => {
    const { tool, stage } = marbler,
      late = 1 - fraction,
      since = marbler.since - late / 30;
    marbler.write(late);
    bath.ops.needsUpdate = true;
    marbler.ripples.forEach((r, i) => u.ripples.value[i].set(...r));
    const kind = { none: 0, needle: 1, comb: 2 }[tool.kind];
    u.tool.value.set(tool.x, tool.y, tool.high, kind);
    const middle = marbler.wells[0];
    u.alive.value.set(middle.x, middle.y, open, marbler.kick);
    needle.visible = kind === 1;
    needle.position.set(tool.x, tool.y, tool.high);
    comb.visible = kind === 2;
    if (comb.visible) {
      const c = Math.cos(tool.angle),
        s = Math.sin(tool.angle);
      comb.position.set(tool.x * c, tool.x * s, tool.high);
      comb.rotation.z = tool.angle;
      if (pitch !== tool.pitch + tool.phase) {
        pitch = tool.pitch + tool.phase;
        const m = new T.Matrix4();
        for (let i = 0; i < 40; i++) {
          // A tooth stands where the ink is pulled furthest: across = -phase.
          const y = tool.pitch * (i - 20) + tool.phase;
          pins.setMatrixAt(i, m.makeTranslation(0, Math.abs(y) < 2.3 ? y : 99, 0.13));
        }
        pins.instanceMatrix.needsUpdate = true;
      }
    }
    // The paper.
    const on = stage === 'lift';
    page.visible = on && since > paper.start;
    if (on) {
      const down = smooth(paper.start, paper.down, since),
        off = smooth(paper.soak + 0.3, paper.peel + 0.2, since),
        near = smooth(paper.peel - 1.2, paper.peel + 0.5, since),
        up = smooth(paper.show - 0.2, paper.show + 0.9, since);
      u.page.value.set(down, off, near, up);
      u.soak.value = smooth(paper.down - 0.5, paper.soak + 0.2, since);
      u.cover.value = 0.55 * down * (1 - smooth(paper.soak + 0.4, paper.peel, since));
      const t = marbler.time;
      u.held.value.set(0.05 * Math.sin(0.9 * t), 0.36, 0.55 + 0.05 * Math.sin(1.2 * t), 0.68);
    } else u.cover.value = 0;
    // One place on the line is cleared while nobody looks, for the next sheet.
    if (stage === 'alive') gap = bath.hung % 3;
    else if (!on) gap = -1;
    if (gap >= 0) u.hang.value = (gap - 1) * 1.42;
    hung.forEach((mesh, i) => (mesh.visible = i !== gap && far > 0.02));
    const v = w.movement.pose,
      t = w.time,
      sway = still.matches ? 0.25 : 1,
      close = smooth(0, 1, far),
      lean = stage === 'draw' || open > 0.1 ? 1 : 0;
    // Near the ink while it is worked, and back to see the sheet hang.
    const x = sway * (0.16 * Math.sin(0.17 * t) + 0.08 * v[4]);
    w.view(
      [mix(x, 0.9 * x, close), mix(-1.12 + 0.1 * sway * v[5], -2.8, close), mix(2.72, 3.72, close)],
      [0.25 * x + 0.02 * lean, mix(-0.03, 0.42, close), mix(0, 0.46, close)],
      mix(36.5, 40, close),
      1.62,
    );
    w.aperture = 0;
  });
  w.prepass = (renderer, _, height) => bath.prepare(renderer, height);
  w.hero = () => {
    const { x, y, r } = marbler.wells[0];
    return { at: [x, y, 0.02], radius: Math.max(0.45, r), turn: 0.1 * Math.sin(TAU * 0.05 * w.time) };
  };
  return w;
}
