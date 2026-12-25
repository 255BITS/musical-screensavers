import * as T from 'three';
import { clamp, mix } from '../../random.js';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { additive, stageGLSL } from '../stage.js';
import { valleyGLSL } from './lampyris-swarm.js';
import { beast, handwriting, rigGLSL } from './lampyris-beasts.js';
import { plumage, vaneGLSL, vaneVertex } from './lampyris-plumage.js';

const head = `
${stageGLSL}
${valleyGLSL}
uniform float mirror,shown,wet,foot,flesh,tall;
uniform vec4 gleam;
${rigGLSL}
`;
const stand = `
  vec3 p=position,m=normal;
  pose(p,m,bone);
  p=stand(p,foot);
  m.xz=turn(place.z)*m.xz;
`;

const furVertex = `
${head}
attribute vec4 bone,tint;
varying vec3 at,n,loc;
varying vec4 coat;
void main(){
  ${stand}
  at=p;n=m;loc=position;coat=tint;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const furFragment = /* glsl */ `
${head}
uniform vec4 stir;
uniform float stare;
varying vec3 at,n,loc;
varying vec4 coat;
void main(){
  if(mirror>.5&&at.y<0.)discard;
  vec3 nn=normalize(n),v=normalize(cameraPosition-at);
  // Short hair lies along the body and breaks the light a little.
  float k=gleam.w;
  float hair=noise(vec2(loc.x*24.+loc.y*30.,loc.y*95.-loc.x*40.+loc.z*50.)*k)*(1.-coat.a);
  float lock=noise(loc.xy*vec2(26.,31.)*k)*(1.-coat.a);
  nn=normalize(nn+vec3(.2,.5,.2)*(hair-.5)*.42);
  vec3 l=glowFrom(at),q,s=heraldAt(at,q);
  float nl=dot(nn,l),nv=sat(dot(nn,v));
  vec3 base=coat.rgb*(.68+.45*hair+.25*lock);
  // By night, and under a green lamp, little is left of a red coat.
  if(flesh<.5&&stare>.5)base=mix(base,dot(base,vec3(.35,.5,.15))*vec3(.88,1.,.86),.55);
  // The bigger the animal, the more light it takes from the swarm around it.
  // A warm light on a warm coat: keep some of its own color.
  vec3 glow=glowAt(at)*gleam.y;
  glow=mix(glow,vec3(1.,.93,.78)*dot(glow,vec3(.5)),.3);
  vec3 light=glow*(.3+1.1*sq(sat(.35+.65*nl)))+s*1.5*sat(.2+.8*dot(nn,q));
  vec3 c=base*(light+airs[1]*(.045+.05*nn.y));
  // Light from behind catches the outer hair.
  float rim=pow(1.-nv,2.6);
  // On the bank they are dark shapes with a dark coat. The lanterns light only
  // the side that is turned to them; the belly and the far side stay black.
  if(flesh<.5&&stare<.5){
    base=coat.rgb*(.3+1.*hair+.35*lock);
    base/=1.+2.2*dot(base,vec3(.35,.5,.15));
    float key=sat(dot(nn,normalize(l*vec3(1.,1.,.45)))),over=smoothstep(-.7,.6,nn.y);
    vec3 near_=mix(glow,vec3(1.,.9,.74)*dot(glow,vec3(.4)),.5);
    c=base*(near_*(.05+.8*key*key)*(.35+.65*over)+s*sq(sat(.1+.9*dot(nn,q)))+airs[1]*(.05+.05*nn.y));
    c+=(base*.8+.2*vec3(.7,.85,.6))*rim*(near_*.4+s*.6)*(.25+1.3*hair)*(.3+.7*over);
  }
  // Under the stag of light: as if by day.
  if(flesh>.5){
    c=base*(vec3(1.,.90,.72)*(.55+1.5*sat(.45+.6*nn.y+.3*nn.z))+airs[2]*.3)+coat.rgb*rim*.6;
    // The antlers catch it first: they are what comes up first.
    c*=(.45+.55*smoothstep(0.,.3,loc.y))*(1.+1.8*coat.a);
    gl_FragColor=vec4(c,1.);
    return;
  }
  if(stare>.5)c+=(base*.5+.5*vec3(.7,.85,.6))*rim*(glow*.8+s*.9)*(.6+.8*hair);
  c+=airs[2]*rim*.055*sat(.3+nn.y);
  c*=.45+.55*smoothstep(0.,.3*gleam.w,loc.y+.25*float(foot<-90.));
  // Whoever has been found keeps some of the light: it settles on the outer hair
  // like pollen. The same on the bank and in the water, since it is there.
  if(flesh<.5&&wet>0.){
    float pen=wet*1.3-.15-loc.y/tall+.14*(noise(loc.xy*9.+gleam.z)-.5);
    float dust=smoothstep(.74,.9,noise((stare>.5?vec2(loc.z-.3*loc.x,loc.y):vec2(loc.x+.5*loc.z,loc.y))*58.*k));
    float run=.5+.5*sin(loc.x*2.6+loc.y*2.-.7*clock+tau*gleam.z);
    vec3 ink=mix(dye[0],dye[1],.65);
    c+=ink*(.085*pow(1.-nv,3.)*(.2+.8*hair)+(stare>.5?.15:.05)*dust*run)*smoothstep(0.,.12,pen)*(1.-.5*stir.w);
  }
  gl_FragColor=vec4(haze(c,at),1.);
}
`;
const eyeVertex = `
${head}
attribute vec4 bone;
varying vec2 st;
varying float open;
void main(){
  ${stand}
  vec3 v=normalize(cameraPosition-p);
  open=smoothstep(-.25,.55,dot(normalize(m),v));
  st=uv*2.-1.;
  vec4 e=viewMatrix*vec4(p+v*.02,1.);
  e.xy+=st*max(gleam.x*.8,-.0021*e.z)*4.2;
  gl_Position=projectionMatrix*e;
}
`;
// A mirror behind the retina sends the light back, green or amber.
const eyeFragment = /* glsl */ `
${head}
varying vec2 st;
varying float open;
void main(){
  float r=length(st)*4.2;
  float blink=step(.035,fract(clock*.21+gleam.z));
  float k=exp(-r*r*1.7)*1.9+.16*exp(-r*1.5)*smoothstep(4.2,2.5,r);
  // The owl's are open wide: a hole with a rim of light.
  if(stare>.5)k=1.15*bell((r-1.02)*3.2)+.05*exp(-r*r*2.)+.05*exp(-r*1.5)*smoothstep(4.2,2.5,r);
  vec3 c=mix(vec3(.75,1.25,.6),vec3(1.5,.95,.35),fract(gleam.z*7.3));
  if(stare>.5)c=vec3(1.5,.62,.13);
  float lid=smoothstep(-.035,.035,.3*min(1.,2.*gl_eye())-abs(st.y));
  gl_FragColor=vec4(c*k*open*blink*shown*lid*gl_eye(),1.);
}
`;

// One animal in the meadow. It keeps still while there is light.
export class Guest {
  constructor(w, kind, { size = 1, glow = 1.5, own = {}, twin = false } = {}) {
    const model = beast(kind);
    this.kind = kind;
    this.model = model;
    this.size = size;
    this.top = model.position.reduce((most, y, i) => (i % 3 === 1 ? Math.max(most, y) : most), 0);
    const n = model.neck,
      g = model.legs;
    this.own = {
      neckA: uniform(new T.Vector3(n[0], n[1], n[2])),
      neckB: uniform(new T.Vector3(n[3], n[4], n[5])),
      legsAt: uniform(new T.Vector4(g[0], g[1], g[2], g[3])),
      nod: uniform(new T.Vector4(0, 0, 0, 0)),
      gait: uniform(new T.Vector4(0, 0, 0, 0)),
      fold: uniform(new T.Vector4(0, 0, 0, 0)),
      place: uniform(new T.Vector4(0, -20, 0, size)),
      foot: uniform(0),
      rear: uniform(0),
      flesh: uniform(twin ? 1 : 0),
      tall: uniform(this.top),
      shown: uniform(0),
      wet: uniform(0),
      eyes: uniform(0),
      stare: uniform(+(kind === 'owl')),
      gleam: uniform(
        new T.Vector4(
          model.eye[3] * size,
          glow,
          (w.rng() * 97) % 1,
          kind === 'stag' || kind === 'doe' ? 1 : 2.2,
        ),
      ),
      ...own,
    };
    const uniforms = { ...w.uniforms, ...this.own };
    const make = (attributes) => {
      const b = new T.BufferGeometry();
      for (const [key, [data, by]] of Object.entries(attributes))
        b.setAttribute(key, new T.BufferAttribute(data, by));
      return b;
    };
    const body = make({
      position: [model.position, 3],
      normal: [model.normal, 3],
      bone: [model.bone, 4],
      tint: [model.tint, 4],
    });
    body.setIndex(new T.BufferAttribute(model.index, 1));
    this.body = noCull(body, shader(uniforms, furVertex, furFragment), -9);
    const [x, y, z] = model.eye;
    const quad = { position: [], normal: [], bone: [], uv: [] };
    for (const side of [1, -1])
      for (const [a, b] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        quad.position.push(x, y, side * z);
        quad.normal.push(...(kind === 'owl' ? [1, 0, 0] : [0.55, 0, 0.83 * side]));
        quad.bone.push(1, 0, 0, 0);
        quad.uv.push(a, b);
      }
    const eyes = make({
      position: [Float32Array.from(quad.position), 3],
      normal: [Float32Array.from(quad.normal), 3],
      bone: [Float32Array.from(quad.bone), 4],
      uv: [Float32Array.from(quad.uv), 2],
    });
    const seen = eyeFragment
      .replaceAll('gl_eye()', 'eyes')
      .replace('uniform float mirror', 'uniform float eyes,stare,mirror');
    this.eyes = noCull(eyes, shader(uniforms, eyeVertex, seen, { ...additive, side: T.DoubleSide }), 9);
    this.parts = [this.body, this.eyes];
    if (kind === 'owl') {
      const f = plumage(model);
      const cards = billboards(f.trait.length / 4, {
        seat: [f.seat, 3],
        way: [f.way, 3],
        face: [f.face, 3],
        joint: [f.joint, 4],
        dye_: [f.dye_, 4],
        trait: [f.trait, 4],
      });
      const strip = [],
        order = [];
      for (let k = 0; k <= 4; k++) for (const s of [-1, 0, 1]) strip.push(s, k / 4, 0);
      for (let k = 0; k < 4; k++)
        for (const s of [0, 1]) {
          const v = 3 * k + s;
          order.push(v, v + 1, v + 3, v + 1, v + 4, v + 3);
        }
      cards.setAttribute('position', new T.Float32BufferAttribute(strip, 3));
      cards.setIndex(order);
      const cut = furFragment
        .replace('void main(){', `${vaneGLSL}void main(){cutVane();`)
        .replace('vec3 base=coat.rgb*(', 'vec3 base=coat.rgb*ink_*(');
      this.coat = noCull(cards, shader(uniforms, head + vaneVertex, cut, { side: T.DoubleSide }), -8.9);
      this.parts.push(this.coat);
    }
    for (const m of this.parts) {
      if (twin) m.layers.set(1);
      else m.layers.enable(1);
      m.visible = false;
      w.scene.add(m);
    }
  }
  put(x, z, heading, foot) {
    this.own.place.value.set(x, z, heading, this.size);
    this.own.foot.value = foot;
  }
  show(body, eyes, wet = 0) {
    this.own.shown.value = body;
    this.own.wet.value = wet;
    this.own.eyes.value = eyes;
    this.body.visible = body > 0.004;
    if (this.coat) this.coat.visible = this.body.visible;
    this.eyes.visible = body * eyes > 0.004;
  }
}

// The creature that nobody could tame: a stag twice the size of life, written
// by the lanterns themselves. In the water under it walks one of flesh and hair. Strokes follow the lines of the drawing with
// lights running along them, and a dust of sparks lies on the skin.
export class Herald {
  constructor(w) {
    const model = beast('stag');
    const n = model.neck,
      g = model.legs;
    this.size = 1.95;
    this.own = {
      neckA: uniform(new T.Vector3(n[0], n[1], n[2])),
      neckB: uniform(new T.Vector3(n[3], n[4], n[5])),
      legsAt: uniform(new T.Vector4(g[0], g[1], g[2], g[3])),
      nod: uniform(new T.Vector4(0, 0, 0, 0)),
      gait: uniform(new T.Vector4(0, 0, 0, 0)),
      fold: uniform(new T.Vector4(0, 0, 0, 0)),
      place: uniform(new T.Vector4(0, -20, 0, this.size)),
      foot: uniform(0),
      rear: uniform(0),
      // How far it has faded.
      gone: uniform(0),
      omen: w.uniforms.omen,
    };
    const uniforms = { ...w.uniforms, ...this.own };
    const gather = /* glsl */ `
      uniform vec4 omen;
      uniform float gone;
      varying vec3 paint;
      varying vec2 st;
      // Out of the grass and into the drawing.
      vec3 gathered(vec3 p,float r,float s,out float k){
        float in_=smoothstep(.0,1.,omen.y*.62-1.2*r);
        vec3 from=vec3(place.x+(s-.45)*17.,foot+.4+1.5*fract(r*17.),place.y+(fract(s*9.)-.5)*7.);
        vec3 v=mix(from,p,in_*in_*(3.-2.*in_));
        v+=(1.-in_)*in_*2.*vec3(sin(9.*s+2.*clock),1.2+sin(7.*r),cos(8.*s));
        k=smoothstep(0.,.15,in_)*(1.-gone);
        return v;
      }
    `;
    const dust = new T.BufferGeometry();
    dust.setAttribute('position', new T.BufferAttribute(model.position, 3));
    dust.setAttribute('normal', new T.BufferAttribute(model.normal, 3));
    dust.setAttribute('bone', new T.BufferAttribute(model.bone, 4));
    this.dust = new T.Points(
      dust,
      shader(
        { ...uniforms, tallness: uniform(720) },
        /* glsl */ `
        ${head}
        ${gather}
        uniform float tallness;
        attribute vec4 bone;
        void main(){
          ${stand}
          float r=hash21(vec2(float(gl_VertexID),1.7)),s=hash21(vec2(float(gl_VertexID),8.3)),k;
          vec3 v=normalize(cameraPosition-p);
          float rim=pow(1.-abs(dot(normalize(m),v)),2.4);
          float big=place.w/1.95;
          p+=.02*big*vec3(sin(5.*clock+40.*r),cos(4.*clock+50.*s),0.);
          p=gathered(p,r,s,k);
          float glint=flash(r*3.+clock*(.45+.4*s));
          paint=mix(mix(dye[0],dye[1],s),dye[2],glint)*(.04+.24*rim+1.1*glint*(.16+.7*rim))*k*(1.+.7*glintHit.x);
          vec4 e=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*e;
          gl_PointSize=max(1.,big*(.024+.036*glint)*projectionMatrix[1][1]*tallness/-e.z);
        }
      `,
        /* glsl */ `
        varying vec3 paint;
        void main(){vec2 q=gl_PointCoord*2.-1.;gl_FragColor=vec4(paint*exp(-dot(q,q)*3.2),1.);}
      `,
        additive,
      ),
    );
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 13;
    this.dust.onBeforeRender = (renderer, _, camera, geometry, material) => {
      material.uniforms.tallness.value = (renderer.getRenderTarget() || renderer.domElement).height;
    };
    const a = [],
      b = [],
      ja = [],
      jb = [],
      run = [];
    handwriting().forEach((line, k) => {
      for (let i = 0; i < line.length - 1; i++) {
        const p = line[i],
          q = line[i + 1];
        a.push(p[0], p[1], p[2]);
        b.push(q[0], q[1], q[2]);
        ja.push(...p.slice(3));
        jb.push(...q.slice(3));
        run.push(k, i / 7, line.length / 7, (i + 1) / 7);
      }
    });
    const strokes = billboards(run.length / 4, {
      a: [a, 3],
      b: [b, 3],
      ja: [ja, 4],
      jb: [jb, 4],
      run: [run, 4],
    });
    this.strokes = noCull(
      strokes,
      shader(
        uniforms,
        /* glsl */ `
        ${head}
        uniform vec4 omen;
        uniform float gone;
        varying vec3 paint;
        attribute vec3 a,b;
        attribute vec4 ja,jb,run;
        varying float side;
        vec3 seat(vec3 p,vec4 j,float t){
          vec3 n=vec3(0.,1.,0.);
          pose(p,n,j);
          p=stand(p,foot);
          // A hand is never quite steady.
          p+=.024*place.w*vec3(noise(vec2(t*1.3+run.x*9.,.9*clock))-.5,noise(vec2(t*1.3+run.x*5.+40.,.9*clock))-.5,0.);
          return p;
        }
        void main(){
          float own=fract(run.x*.618);
          vec3 p=seat(a,ja,run.y),q=seat(b,jb,run.w);
          vec4 e=viewMatrix*vec4(p,1.),f=viewMatrix*vec4(q,1.);
          vec2 way=normalize(f.xy-e.xy+vec2(1e-5));
          float t=position.x*.5+.5,at=mix(run.y,run.w,t);
          // Each line is written in one go, and at the end lifted off again.
          float pen=(omen.y-.9-1.3*own)*5.;
          float k=smoothstep(0.,.4,pen-at)*(1.-gone);
          float nib=bell(2.2*(pen-at))*step(pen,run.z+.5);
          float light=flash(at*.33-.62*clock+run.x*.37)+.6*flash(at*.21-.41*clock+run.x*.71);
          vec4 v=mix(e,f,t);
          v.xy+=place.w/1.95*(way*position.x*.012+vec2(-way.y,way.x)*position.y*(.026+.045*light));
          side=position.y;
          float ends=smoothstep(0.,.5,at)*smoothstep(run.z-.1,run.z-.6,at);
          paint=mix(mix(dye[0],dye[1],.6),dye[2],sat(light))*((.1+1.1*light)*k*(.25+.75*ends)+3.*nib)*(1.+.5*punch.x);
          gl_Position=projectionMatrix*v;
        }
      `,
        /* glsl */ `
        varying vec3 paint;
        varying float side;
        void main(){gl_FragColor=vec4(paint*(exp(-side*side*14.)+.12*exp(-side*side*3.)-.006),1.);}
      `,
        { ...additive, side: T.DoubleSide },
      ),
      14,
    );
    for (const m of [this.dust, this.strokes]) {
      m.visible = false;
      w.scene.add(m);
    }
    const { nod, gait, fold, place, rear } = this.own;
    this.twin = new Guest(w, 'stag', { glow: 2.4, own: { nod, gait, fold, place, rear }, twin: true });
  }
  // How far under its own footing the one in the water still is.
  surface(under) {
    this.twin.own.foot.value = this.own.foot.value - under;
  }
  // limbs: what its legs do (lampyris-stride.js). beat: the walk's cycles, for
  // the nod. stride: 0 stands, 1 walks, 2 runs. bow: 0..1, the mouth is at the
  // water.
  pose(limbs, beat, stride, bow, [x, y, z], heading, size, rear) {
    const { own } = this;
    own.gait.value.fromArray(limbs.gait);
    own.fold.value.fromArray(limbs.fold);
    const run = clamp(stride - 1),
      nod = 4 * Math.PI * beat;
    own.nod.value.set(
      mix(0.05 * Math.sin(nod) * clamp(stride), -1.3, bow) - 0.2 * run - 0.5 * limbs.pitch * (1 - bow),
      mix(0.05 * Math.sin(nod + 1) * clamp(stride), -0.72, bow),
      mix(0.06, 0.2, bow),
      mix(0.2, 0, Math.max(bow, run)),
    );
    own.place.value.set(x, z, heading, size);
    own.foot.value = y + limbs.rise * size;
    own.rear.value = rear + limbs.pitch;
  }
  show(on, gone, wet) {
    this.dust.visible = this.strokes.visible = on && gone < 1;
    this.own.gone.value = gone;
    this.twin.show(on ? wet : 0, on ? 0.8 * wet : 0);
  }
}
