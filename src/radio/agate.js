import * as T from 'three';
import { shader, noCull, uniform, color } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { screenVertex } from '../shaders.js';
import { studio, stageGLSL } from './stage.js';
import { omens } from './dream.js';
import { marble } from './encounters.js';
import { Marbler, most, paper, pond } from './ebru.js';
import { grounds, sets } from './ebru-inks.js';
import { roomGLSL, workshop } from './ebru-room.js';
import { Troupe, line, lineGLSL, spare } from './ebru-troupe.js';
import { marbled, marbledGLSL } from './agate-words.js';
import { hands } from './ebru-hands.js';
import { crowns } from './ebru-splash.js';
import { cords } from './ebru-cords.js';
import { TrayWalk } from './ebru-tread.js';

const f = (x) => x.toFixed(4);

// Follow a point back to the drop it came from. Exact for drops, combs and
// whirls, which neither make nor lose any ink.
const traceGLSL = /* glsl */ `
uniform highp sampler2D ops,settled;
uniform sampler2D mild;
// How many dots of the settled picture one look covers, as a power of two. From
// afar its thin lines are read from a smaller, softer copy, or they flicker.
float grain=0.;
uniform ivec2 range;
uniform vec3 pigments[30];
// The fourth number tells an animal from the ground.
vec4 pigment(vec2 q,float size,vec4 what){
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
  }else{
    int o=5+5*int(what.w+.5);
    float x=(1.-u)*what.z;
    if(what.x<8.5)
      c=x<.55?pigments[o]:x<.95?pigments[o+1]:x<2.3?pigments[o+2]:x<2.75?pigments[o+3]:x<3.9?pigments[o+4]
        :x<4.3?pigments[o+3]:x<5.5?pigments[o+2]:x<5.85?pigments[o+1]:x<6.9?pigments[o+3]:pigments[o+4];
    else c=x<1.?pigments[o+1]:x<3.2?pigments[o]:pigments[o+3];
    // Every ring is itself many thin ones, and the gold has grain.
    float fine=abs(fract(3.*x+.5*noise(q*5.))-.5);
    c*=1.-.2*smoothstep(.2,.02,fine)*smoothstep(size*.9,size*.3,length(q)+.12*noise(q*9.));
    c*=.78+.44*noise(q*6.+what.y)*(.7+.6*noise(q*23.));
  }
  // Pigment crowds at the rim of a drop.
  return vec4(c*(1.-.3*exp(-edge*150.)),step(7.5,what.x));
}
// The bath itself, with a breath of colour left in it.
vec3 clear_(vec2 p){
  float n=noise(p*1.7+salt)+.5*noise(p*4.1);
  vec3 c=mix(pigments[4],pigments[1],.3*smoothstep(.5,1.2,n));
  return mix(c,pigments[0],.35*bell(9.*(fract(n*2.6)-.5)));
}
vec4 trace(vec2 p){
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
  if(range.x==0)return vec4(clear_(p),0.);
  // The root keeps dark inks smooth in eight bits.
  vec2 uv=.5+.5*p/vec2(${f(pond.x * spare)},${f(pond.y * spare)});
  vec4 c=textureLod(settled,uv,0.);
  if(grain>0.)c=mix(c,textureLod(mild,uv,max(0.,grain-1.)),min(1.,grain));
  return vec4(c.rgb*c.rgb,c.a);
}
`;

// Keep the whole sheet as a picture. A finished stroke is worked into a second
// copy, a strip at a time, from the exact list and never from the last picture.
class Sheet {
  constructor(w, marbler, troupe) {
    this.w = w;
    this.marbler = marbler;
    this.troupe = troupe;
    this.ops = new T.DataTexture(marbler.data, most, 2, T.RGBAFormat, T.FloatType);
    this.copies = Array.from(
      { length: 3 },
      () =>
        new T.WebGLRenderTarget(16, 9, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false }),
    );
    const small = () =>
      new T.WebGLRenderTarget(1280, 720, {
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        anisotropy: 4,
      });
    this.prints = [small(), small(), small()];
    const u = w.uniforms;
    this.mild = new T.WebGLRenderTarget(16, 9, {
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    u.mild = uniform(this.mild.texture);
    u.ops = uniform(this.ops);
    u.settled = uniform(this.copies[0].texture);
    u.range = uniform([0, 0]);
    this.camera = new T.Camera();
    this.range = [0, 0];
    this.uniforms = {
      ...u,
      range: uniform(this.range),
      corner: uniform(new T.Vector2()),
      looks: uniform(4),
      pigments: uniform(inks(marbler.ink)),
    };
    this.uniforms.settled = uniform(null);
    this.mesh = this.screen(
      this.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${traceGLSL}
      uniform vec2 corner;
      uniform int looks;
      void main(){
        vec4 c=vec4(0.);
        for(int i=0;i<4;i++){
          if(i>=looks)break;
          vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5);
          o=.5*(o+.5*vec2(-o.y,o.x));
          vec2 p=((gl_FragCoord.xy+o)*corner-1.)*vec2(${f(pond.x * spare)},${f(pond.y * spare)});
          c+=trace(p);
        }
        c/=float(looks);
        gl_FragColor=vec4(sqrt(c.rgb),c.a);
      }
    `,
    );
    this.copy = this.screen(
      { src: uniform(null) },
      'varying vec2 st;uniform sampler2D src;void main(){gl_FragColor=texture2D(src,st);}',
    );
    this.copy.material.blending = this.mesh.material.blending = T.NoBlending;
    this.settled = 0;
    this.goal = 0;
    this.strip = -1;
    this.version = -1;
    this.early = 0;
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
  // A print from this morning. All three are there in the first frame, and get
  // their smooth edges in the frames after it.
  old(renderer, i, strip) {
    const { data, count, ink } = this.marbler.past[i],
      { uniforms: u, ops } = this,
      { data: now } = ops.image,
      today = u.pigments.value;
    ops.image.data = data;
    ops.needsUpdate = true;
    u.pigments.value = inks(ink);
    u.looks.value = strip < 0 ? 1 : 4;
    this.bake(renderer, count, strip, this.prints[i]);
    ops.image.data = now;
    ops.needsUpdate = true;
    u.pigments.value = today;
    u.looks.value = 4;
  }
  swap(n) {
    const [a, b] = this.copies;
    this.copies[0] = b;
    this.copies[1] = a;
    this.settled = n;
    this.strip = -1;
    this.fresh = true;
  }
  // A small picture of the sheet, soft where it is asked for softly.
  keep(renderer, from, to) {
    this.copy.material.uniforms.src.value = from.texture;
    to.scissorTest = false;
    renderer.setRenderTarget(to);
    renderer.render(this.copy, this.camera);
  }
  prepare(renderer, height) {
    const { marbler, copies } = this,
      size = height > 1300 ? 2560 : 1920;
    if (copies[0].width !== size) {
      for (const c of copies) c.setSize(size, (size * 9) / 16);
      this.mild.setSize(size / 2, (size * 9) / 32);
      this.version = -1;
    }
    if (this.version !== marbler.version) {
      // The old picture is on the paper now.
      if (this.version >= 0) {
        copies.push(copies.shift());
        this.early = Math.max(this.early, strips * 3);
        this.keep(renderer, copies[2], this.prints[this.troupe.printed]);
      }
      this.version = marbler.version;
      this.uniforms.pigments.value = this.w.uniforms.pigments.value = inks(marbler.ink);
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
    if (!this.begun) {
      this.begun = true;
      for (let i = 0; i < 3; i++) this.old(renderer, i, -1);
    } else if (this.early < 3 * strips) {
      this.old(renderer, Math.floor(this.early / strips), this.early % strips);
      this.early++;
    }
    if (this.fresh) this.keep(renderer, copies[0], this.mild);
    this.fresh = false;
    const u = this.w.uniforms;
    u.settled.value = copies[0].texture;
    u.print.value = copies[2].texture;
    u.range.value = [this.settled, count];
    this.walk.prepare(renderer, this);
    u.aged.value = this.prints[this.troupe.printed].texture;
    for (const a of this.troupe.line) a.uniforms.print.value = a.uniforms.soft.value = this.prints[a.slot].texture;
    // The great one is still in the tray, or on the sheet that comes off it.
    const { great } = this.troupe;
    if (great.state === 'rise' && !this.raised) this.keep(renderer, copies[0], this.prints[1]);
    this.raised = great.state === 'rise';
    great.uniforms.soft.value = this.prints[1].texture;
    great.uniforms.print.value = (marbler.grand && !marbler.lifted ? copies[0] : this.prints[1]).texture;
  }
  dispose() {
    for (const c of [...this.copies, ...this.prints, this.mild]) c.dispose();
    this.ops.dispose();
    for (const m of [this.mesh, this.copy]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
const strips = 6;
const dyes = sets.flat();
const inks = (i) => [...grounds[i].inks, grounds[i].bath, ...dyes].map((c) => color(c));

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
      ${marbledGLSL}
      uniform vec4 ripples[6],tools[2],alive;
      uniform vec2 leans[2];
      uniform float cover,hole,walked;
      uniform sampler2D bare,figure;
      varying vec3 at;
      varying vec2 st;
      // The sheet at x. While the elephant walks, the water it left is bare and
      // the elephant lies where it has got to.
      vec4 laid(vec2 x){
        vec4 here=trace(x);
        if(walked<=0.)return here;
        vec2 uv=.5+.5*x/vec2(${f(pond.x * spare)},${f(pond.y * spare)});
        vec3 under=texture2D(bare,uv).rgb;
        here=mix(here,vec4(under*under,0.),here.a);
        vec4 top=texture2D(figure,uv);
        vec3 ink=top.rgb/max(top.a,.001);
        return mix(here,vec4(ink*ink,1.),top.a);
      }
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
        // A foot that is down stays down: no breathing while it walks.
        seen-=near*(1.-walked)*vec2(.03*sin(2.1*q.y-1.7*clock)+.02*q.y*sin(1.1*clock),.026*sin(2.4*q.x-2.2*clock)+alive.w*.05*(1.-.4*q.x*q.x));
        vec2 here=seen;
        seen=written(seen);
        // Four looks for every dot, and what they differ by is the edge of the ink.
        vec2 dx=dFdx(seen)*.25,dy=dFdy(seen)*.25;
        grain=max(0.,log2(1e-4+max(length(dx),length(dy))*2.*float(textureSize(settled,0).x)/${f(2 * pond.x * spare)}));
        vec4 a=laid(seen+dx+.5*dy),b=laid(seen-dx-.5*dy),d=laid(seen-.5*dx+dy),e=laid(seen+.5*dx-dy);
        vec4 ink=.25*(a+b+d+e);
        // Clear water, where the animal stood up and left.
        vec3 c=mix(ink.rgb,pigments[4]*(1.2+.8*noise(p*6.+swift)),hole*ink.a);
        c=inscribed(c,here,seen);
        const vec3 grey=vec3(.3,.6,.1);
        vec2 lip=vec2(dot((a-b).rgb,grey),dot((d-e).rgb,grey))*(1.-hole*ink.a);
        vec3 n=normalize(vec3(-.16*slope-.1*clamp(lip,-.6,.6),1.));
        vec3 v=normalize(at-cameraPosition),r=reflect(v,n);
        float nv=sat(-dot(v,n)),shine=.03+.6*pow(1.-nv,4.);
        float lamp=.8+.34*exp(-.5*dot(p-vec2(-.5,.35),p-vec2(-.5,.35)))+.1*lightLevel.x;
        lamp*=1.+.5*dot(n.xy,vec2(-.5,.8));
        // The tools stand over the ink and keep the light off it.
        float shade=0.;
        for(int i=0;i<2;i++){
          vec4 k=tools[i];
          vec2 way=leans[i],t=p-k.xy-vec2(.49,-.35)*k.z;
          float far=dot(t,way);
          shade=max(shade,.5*k.w*exp(-pow(length(vec2(dot(t,vec2(way.y,-way.x)),max(0.,-far)))/(.014+.1*k.z),2.))*exp(-1.6*max(0.,far)));
        }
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
${lineGLSL}
uniform vec4 page,held;
uniform float hang;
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
        // It comes in from outside of the picture.
        down.xz+=vec2(-3.4,1.2)*pow(1.-page.x,3.);down.z+=.012;
        vec3 off=rolled(p,mix(1.9,-1.85,page.y),.34,3.14159);
        off.z+=.012;
        vec3 c=page.y>0.?off:down;
        // Turned over, its left is on the right.
        vec3 near=vec3(-p.x,p.y,.09*sin(1.3*p.x+1.1*clock)*(1.-.5*page.w))*held.w;
        near.yz=turn(held.z)*near.yz;
        near+=vec3(held.xy,1.5);
        c=mix(c,near,page.z);
        return mix(c,hung(p,hang),page.w);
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
      uniform sampler2D settled,print,aged;
      uniform vec4 page;
      uniform float soak,blank,taken;
      ${lineGLSL}
      varying vec3 at,nor;
      varying vec2 st;
      void main(){
        vec3 n=normalize(nor),v=normalize(at-cameraPosition);
        // The front of the mesh is the dry side.
        bool dry=dot(n,v)<0.;
        vec2 uv=.5+(st-.5)*${f(0.985 / spare)};
        float fibre=fbm(st*vec2(240.,160.));
        vec3 white=vec3(.33,.265,.19)*(.7+.24*fibre+.36*fbm(st*vec2(8.,5.)));
        // From the moment the bath under it is made new, the sheet has its own print.
        vec4 kept=taken>.5?texture2D(print,uv):texture2D(settled,uv);
        vec3 ink=kept.rgb*kept.rgb;
        vec2 on=(st*2.-1.)*half_;
        vec3 c;
        if(page.y<=0.&&!dry){
          // It has not touched the ink yet.
          n=-n;
          c=white;
        }else if(dry){
          // Damp shows through in spots that grow together.
          float damp=smoothstep(.0,.35,soak*1.5-fbm(st*vec2(9.,5.)+3.)-.12);
          c=white*mix(vec3(1.),.35+.65*ink/(.35+dot(ink,vec3(.33))),.62*damp)*mix(1.,.8,damp);
        }else{
          n=-n;
          c=mix(dried(ink,on),bare(on,ink,texture2D(aged,uv,4.).a),blank*smoothstep(.3,.62,kept.a));
        }
        float key=.42+.66*sat(dot(n,normalize(vec3(-.35,-.15,.9))));
        c*=mix(key,1.,page.w);
        if(!dry){
          // It is wet, and the window runs over it.
          vec4 drift=fieldAt(neuralB,field2,8,st*vec2(5.,3.)+.1*swift);
          vec3 r=reflect(v,normalize(n+.03*drift.xyz));
          float wet=1.-page.w;
          c+=room(vec3(r.x,abs(r.y),r.z+.35))*.05*wet;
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

// The prints on the line, bare where an animal was: it lies on top while it is there.
function washing(w, bath) {
  return bath.prints.map((target, i) => {
    const mesh = noCull(
      new T.PlaneGeometry(2, 2, 48, 4),
      shader(
        { ...w.uniforms, print: uniform(target.texture) },
        /* glsl */ `
        ${stageGLSL}
        ${lineGLSL}
        varying vec2 on;
        void main(){
          on=position.xy*half_;
          gl_Position=projectionMatrix*viewMatrix*vec4(hung(on,${f((i - 1) * line.gap)}),1.);
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${lineGLSL}
        uniform sampler2D print;
        varying vec2 on;
        void main(){
          vec2 uv=.5+.5*on/vec2(${f(pond.x * spare)},${f(pond.y * spare)});
          vec4 k=texture2D(print,uv);
          vec3 ink=k.rgb*k.rgb,c=mix(dried(ink,on),bare(on,ink,texture2D(print,uv,4.).a),smoothstep(.3,.62,k.a));
          vec2 e=1.-abs(on)/half_;
          if(min(e.x*1.78,e.y)<.02*fbm(on*45.))discard;
          gl_FragColor=vec4(c,1.);
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
      2,
    );
    w.scene.add(mesh);
    return mesh;
  });
}

// Ebru, the marbler's art. Drops push one another aside, a comb shears them, a
// needle pulls a ring of drops into an animal. Nothing is ever drawn on top: the
// horse is the rings, and every hoof is a stroke that anyone can watch. Then the
// print goes up to dry, and the horse runs off its own paper, back into the tray,
// where it is rings again.
export function agate(models, seed) {
  const w = studio(models, seed, 'agate', {
    bloom: 0.09,
    exposure: 0.98,
    dir: [-0.42, 0.3, 0.86],
    sky: 0x4a5f92,
    fill: 0x1d120d,
    light: 0xd8b48c,
    fog: 0x050508,
    fade: [30, 60],
  });
  // Here z is up.
  w.camera.up.set(0, 0, 1);
  w.palette([0xffc27a, 0x9c4a2a, 0xffe6b0]);
  const u = w.uniforms;
  u.pigments = uniform(inks(0));
  u.daylight = uniform(color(0x8fb4e6));
  // The candles on both sides of the bench.
  w.point(0, -2.62, 1.4, 0.7, 0xff8a3a, 2.6, 4.5, 1);
  w.point(1, 2.76, 1.4, 0.7, 0xff8a3a, 2.6, 4.5, 5);
  u.print = uniform(null);
  u.aged = uniform(null);
  u.page = uniform(new T.Vector4());
  u.held = uniform(new T.Vector4());
  u.tools = uniform([new T.Vector4(), new T.Vector4()]);
  u.leans = uniform([new T.Vector2(1, 0), new T.Vector2(1, 0)]);
  u.alive = uniform(new T.Vector4());
  u.ripples = uniform(Array.from({ length: 6 }, () => new T.Vector4()));
  u.soak = uniform(0);
  u.cover = uniform(0);
  u.hang = uniform(0);
  u.hole = uniform(0);
  u.blank = uniform(0);
  u.taken = uniform(0);
  const omen = omens(w, { rest: 44, first: 34, rise: 1.2, hold: 12, fall: 2 });
  const plan = marble(w.design);
  const marbler = new Marbler(
    plan,
    Array.from({ length: 48 }, (_, i) => w.sample(i % 3, 0.4)),
    w.rng,
    seed,
  );
  u.pigments.value = inks(marbler.ink);
  const troupe = new Troupe(w, marbler),
    bath = new Sheet(w, marbler, troupe),
    walk = (bath.walk = new TrayWalk(w.gaits, seed, marbler, strips, { glsl: stageGLSL + traceGLSL, uniforms: u }));
  Object.assign(u, walk.uniforms);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  water(w);
  const page = sheet(w),
    hung = washing(w, bath),
    { needle, comb, board, pins, pegs, spray, brushes } = workshop(w),
    hand = hands(w, marbler, { needle, comb, board, pins, brushes });
  const loft = cords(w, troupe);
  const crown = crowns(w);
  marbled(w, marbler, models.nets['growth-agate'], needle);
  // The pen of the title is a copy of the awl, and one of the two takes its place.
  const stylus = w.scene.children.findLast((o) => o.isGroup && !o.visible && o.children.length === needle.children.length);
  const { dispose } = w;
  w.dispose = () => {
    bath.dispose();
    walk.dispose();
    dispose?.call(w);
  };
  let far = 1,
    open = 0,
    aim = 0;
  w.simulations.push((dt) => {
    const calm = still.matches;
    marbler.step(dt, { attacks: w.meter.attacks, punch: w.meter.response.punch, calm });
    walk.step(dt, calm);
    troupe.step(dt, { rare: omen.value.y, kick: marbler.kick, beat: marbler.beat, calm, far });
    const away = Number(troupe.away);
    far += (away - far) * -Math.expm1(-dt * (calm ? 0.6 : 0.8));
    if (Math.abs(away - far) < 0.004) far = away;
    // The eye goes a little way along with whoever runs.
    const { at, state } = troupe.line.find((a) => a.state === 'run') ?? troupe.great;
    aim += ((away && at && state !== 'none' ? at[0] : 0) - aim) * -Math.expm1(-dt * 1.1);
    open += (Number(marbler.stage === 'alive' || marbler.stage === 'open') - open) * -Math.expm1(-dt * 2.6);
  });
  w.updates.push((_, fraction) => {
    const { stage } = marbler,
      late = 1 - fraction,
      since = marbler.since - late / 30;
    marbler.write(late);
    bath.ops.needsUpdate = true;
    marbler.ripples.forEach((r, i) => u.ripples.value[i].set(...r));
    hand(fraction, u.tools.value, u.leans.value, stylus);
    u.alive.value.set(marbler.well[0], marbler.well[1], open, marbler.kick);
    const { great } = troupe;
    u.hole.value = marbler.grand && !marbler.lifted && great.state !== 'none' ? 1 : 0;
    u.blank.value = Number(great.state !== 'none');
    u.taken.value = Number(!!marbler.lifted);
    // The paper.
    const on = stage === 'lift';
    page.visible = on && since > paper.start;
    if (on) {
      const down = smooth(paper.start, paper.down, since),
        off = smooth(paper.soak + 0.3, paper.peel + 0.2, since),
        near = smooth(paper.peel - 1.6, paper.peel + 0.8, since),
        up = smooth(paper.show - 0.1, paper.hung - 0.05, since);
      u.page.value.set(down, off, near, up);
      u.soak.value = smooth(paper.down - 0.5, paper.soak + 0.2, since);
      u.cover.value = 0.55 * down * (1 - smooth(paper.soak + 0.4, paper.peel, since));
      const t = marbler.time;
      u.held.value.set(0.05 * Math.sin(0.9 * t), 0.1, 0.95 + 0.05 * Math.sin(1.2 * t), 0.66);
    } else u.cover.value = 0;
    if (on) u.hang.value = (troupe.printed - 1) * line.gap;
    loft(page.visible, marbler.time - late / 30);
    hung.forEach((mesh, i) => (mesh.visible = troupe.line[i].state !== 'none'));
    pegs.forEach((peg, i) => {
      peg.position.z = -troupe.dip((i - 1) * line.gap);
    });
    spray(troupe.drops);
    crown(troupe.crown, troupe.time - late / 30);
    const v = w.movement.pose,
      t = w.time,
      sway = still.matches ? 0.25 : 1,
      close = smooth(0, 1, far);
    // Near the ink while it is worked, and back to see the line.
    const x = sway * (0.1 * Math.sin(0.17 * t) + 0.07 * v[4]);
    w.view(
      [
        mix(x, 1.6 * x + 0.24 * aim, close),
        mix(-1.56 + 0.05 * sway * v[5], -4.95, close),
        mix(3.72, 2.9, close),
      ],
      [mix(0.7 * x, 0.18 * aim, close), mix(-0.05, 1.1, close), mix(0, 1.11, close)],
      mix(37.4, 41.5, close),
      1.72,
    );
    w.aperture = 0;
  });
  w.prepass = (renderer, _, height) => bath.prepare(renderer, height);
  w.hero = () => {
    const [x, y, r] = marbler.well;
    return { at: [x, y, 0.02], radius: Math.max(0.45, r), turn: 0.1 * Math.sin(0.314 * w.time) };
  };
  return w;
}
