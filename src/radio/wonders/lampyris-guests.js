import * as T from 'three';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { additive, stageGLSL } from '../stage.js';
import { valleyGLSL } from './lampyris-swarm.js';
import { beast, handwriting, rigGLSL } from './lampyris-beasts.js';

const head = `
${stageGLSL}
${valleyGLSL}
uniform float mirror,shown,foot;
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
varying vec3 at,n,loc;
varying vec4 coat;
void main(){
  if(mirror>.5&&at.y<0.)discard;
  if(shown<.995&&hash21(gl_FragCoord.xy)>shown)discard;
  vec3 nn=normalize(n),v=normalize(cameraPosition-at);
  // Short hair lies along the body and breaks the light a little.
  float k=gleam.w;
  float hair=noise(vec2(loc.x*24.+loc.y*30.,loc.y*95.-loc.x*40.+loc.z*50.)*k)*(1.-coat.a);
  float lock=noise(loc.xy*vec2(26.,31.)*k)*(1.-coat.a);
  nn=normalize(nn+vec3(.2,.5,.2)*(hair-.5)*.42);
  vec3 l=glowFrom(at),q,s=heraldAt(at,q);
  float nl=dot(nn,l),nv=sat(dot(nn,v));
  vec3 base=coat.rgb*(.68+.45*hair+.25*lock);
  // The bigger the animal, the more light it takes from the swarm around it.
  // A warm light on a warm coat: keep some of its own color.
  vec3 glow=glowAt(at)*gleam.y;
  glow=mix(glow,vec3(1.,.93,.78)*dot(glow,vec3(.5)),.6);
  vec3 light=glow*(.3+1.1*sq(sat(.35+.65*nl)))+s*1.5*sat(.2+.8*dot(nn,q));
  vec3 c=base*(light+airs[1]*(.045+.05*nn.y));
  // Light from behind catches the outer hair.
  float rim=pow(1.-nv,2.6);
  c+=(coat.rgb*.5+.5*vec3(.8,.9,.6))*rim*(glow*.8+s*.9)*(.6+.8*hair);
  c+=airs[2]*rim*.055*sat(.3+nn.y);
  c*=.45+.55*smoothstep(0.,.3*gleam.w,loc.y+.25*float(foot<-90.));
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
  vec3 c=mix(vec3(.75,1.25,.6),vec3(1.5,.95,.35),fract(gleam.z*7.3));
  gl_FragColor=vec4(c*k*open*blink*shown*gl_eye(),1.);
}
`;

// One animal in the meadow. It keeps still while there is light.
export class Guest {
  constructor(w, kind, { size = 1, glow = 1.5 } = {}) {
    const model = beast(kind);
    this.kind = kind;
    this.model = model;
    this.size = size;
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
      shown: uniform(0),
      eyes: uniform(0),
      gleam: uniform(
        new T.Vector4(
          model.eye[3] * size,
          glow,
          (w.rng() * 97) % 1,
          kind === 'stag' || kind === 'doe' ? 1 : 2.2,
        ),
      ),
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
      .replace('gl_eye()', 'eyes')
      .replace('uniform float mirror', 'uniform float eyes,mirror');
    this.eyes = noCull(eyes, shader(uniforms, eyeVertex, seen, { ...additive, side: T.DoubleSide }), 9);
    for (const m of [this.body, this.eyes]) {
      m.layers.enable(1);
      m.visible = false;
      w.scene.add(m);
    }
  }
  put(x, z, heading, foot) {
    this.own.place.value.set(x, z, heading, this.size);
    this.own.foot.value = foot;
  }
  show(body, eyes) {
    this.own.shown.value = body;
    this.own.eyes.value = eyes;
    this.body.visible = body > 0.004;
    this.eyes.visible = body * eyes > 0.004;
  }
}

// The creature that nobody could tame: a stag twice the size of life, written
// by the lanterns themselves. Strokes follow the lines of the drawing with
// lights running along them, and a dust of sparks lies on the skin.
export class Herald {
  constructor(w) {
    const model = beast('stag');
    const n = model.neck,
      g = model.legs;
    this.size = 1.85;
    this.own = {
      neckA: uniform(new T.Vector3(n[0], n[1], n[2])),
      neckB: uniform(new T.Vector3(n[3], n[4], n[5])),
      legsAt: uniform(new T.Vector4(g[0], g[1], g[2], g[3])),
      nod: uniform(new T.Vector4(0, 0, 0, 0)),
      gait: uniform(new T.Vector4(0, 0, 0, 0)),
      fold: uniform(new T.Vector4(0, 0, 0, 0)),
      place: uniform(new T.Vector4(0, -20, 0, this.size)),
      foot: uniform(0),
      shown: uniform(0),
      gleam: uniform(new T.Vector4(0, 0, 0, 0)),
      omen: w.uniforms.omen,
    };
    const uniforms = { ...w.uniforms, ...this.own };
    const gather = /* glsl */ `
      uniform vec4 omen;
      varying vec3 paint;
      varying vec2 st;
      // Out of the grass and into the drawing; at the end up to the stars.
      vec3 gathered(vec3 p,float r,float s,out float k){
        float in_=smoothstep(.0,1.,omen.y*.55-1.2*r),out_=smoothstep(0.,1.,(omen.y-12.6-1.3*s)*.42);
        vec3 from=vec3(place.x+(s-.45)*17.,foot+.4+1.5*fract(r*17.),place.y+(fract(s*9.)-.5)*7.);
        vec3 v=mix(from,p,in_*in_*(3.-2.*in_));
        v+=(1.-in_)*in_*2.*vec3(sin(9.*s+2.*clock),1.2+sin(7.*r),cos(8.*s));
        v+=out_*vec3(1.6*sin(20.*r+clock),2.5+13.*out_*s+3.*r,-3.*s);
        k=smoothstep(0.,.15,in_)*(1.-out_);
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
          p+=.02*vec3(sin(5.*clock+40.*r),cos(4.*clock+50.*s),0.);
          p=gathered(p,r,s,k);
          float glint=flash(r*3.+clock*(.45+.4*s));
          paint=mix(mix(dye[0],dye[1],s),dye[2],glint)*(.04+.24*rim+1.1*glint*(.16+.7*rim))*k*(1.+.7*glintHit.x);
          vec4 e=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*e;
          gl_PointSize=max(1.,(.02+.034*glint)*projectionMatrix[1][1]*tallness/-e.z);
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
        varying vec3 paint;
        attribute vec3 a,b;
        attribute vec4 ja,jb,run;
        varying float side;
        vec3 seat(vec3 p,vec4 j,float t){
          vec3 n=vec3(0.,1.,0.);
          pose(p,n,j);
          p=stand(p,foot);
          // A hand is never quite steady.
          p+=.045*vec3(noise(vec2(t*1.3+run.x*9.,.9*clock))-.5,noise(vec2(t*1.3+run.x*5.+40.,.9*clock))-.5,0.);
          return p;
        }
        void main(){
          float own=fract(run.x*.618);
          vec3 p=seat(a,ja,run.y),q=seat(b,jb,run.w);
          vec4 e=viewMatrix*vec4(p,1.),f=viewMatrix*vec4(q,1.);
          vec2 way=normalize(f.xy-e.xy+vec2(1e-5));
          float t=position.x*.5+.5,at=mix(run.y,run.w,t);
          // Each line is written in one go, and at the end lifted off again.
          float pen=(omen.y-1.3-1.6*own)*4.5;
          float k=smoothstep(0.,.4,pen-at)*(1.-smoothstep(0.,1.6,omen.y-12.4-1.4*own-.12*at));
          float nib=bell(2.2*(pen-at))*step(pen,run.z+.5);
          float light=flash(at*.33-.62*clock+run.x*.37)+.6*flash(at*.21-.41*clock+run.x*.71);
          vec4 v=mix(e,f,t);
          v.xy+=way*position.x*.012+vec2(-way.y,way.x)*position.y*(.018+.04*light);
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
      m.layers.enable(1);
      m.visible = false;
      w.scene.add(m);
    }
  }
  walk(t, x, z, heading, foot) {
    const { gait, fold, nod, place } = this.own;
    const legs = [0, 0.5, 0.78, 0.28].map((o) => (t + o) * Math.PI * 2);
    gait.value.fromArray(legs.map((a) => 0.4 * Math.sin(a)));
    fold.value.fromArray(legs.map((a) => 0.85 * Math.max(0, Math.cos(a)) ** 1.5));
    nod.value.set(0.05 * Math.sin(4 * Math.PI * t), 0.05 * Math.sin(4 * Math.PI * t + 1), 0.06, 0.2);
    place.value.set(x, z, heading, this.size);
    this.own.foot.value = foot + 0.05 * Math.sin(4 * Math.PI * t);
  }
  show(on) {
    this.dust.visible = this.strokes.visible = on;
  }
}
