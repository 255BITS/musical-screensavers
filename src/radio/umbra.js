import * as T from 'three';
import { studio, stageGLSL } from './stage.js';
import { omens } from './dream.js';
import { uniform, color, shader, noCull } from '../world.js';
import { mix, wrap } from '../random.js';
import { shadowPlay } from './umbra-play.js';
import { BEATS_GLSL, beatRows } from './fliers-gl.js';
import { HIGH } from './umbra-shards.js';
import { FAR, optics, lighting, room, haze, dust } from './umbra-room.js';
import { card } from './umbra-words.js';

// The colors of the two lamps, of the painted wall and of the curtain. The
// lamps are nearly white: one leans to candlelight, the other to dusk.
const lights = [
  [0xffcf98, 0xb4c8ff, 0x7c3b2c, 0x6a1022],
  [0xffd6a0, 0xaccbe6, 0x86492a, 0x0f4a52],
  [0xffc6a6, 0xbcc4ff, 0x74323a, 0x33206a],
  [0xffd394, 0xc4baff, 0x80502a, 0x561650],
  [0xffcaa6, 0xb0cfdc, 0x7a3a26, 0x5e1a1c],
];

export function umbra(models, seed) {
  const w = studio(models, seed, 'umbra', { bloom: 0.17, exposure: 1.04 });
  const [, , , , , , , , , , a, b] = w.design;
  const pick = Math.floor(wrap(1.7 * a + 2.3 * b + w.rng(), 1) * lights.length);
  const [warm, cool, paper, cloth] = lights[pick];
  w.palette([warm, 0xe2402c, cool]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const u = w.uniforms;
  const omen = omens(w, { rest: 78, first: 17, rise: 1, hold: 17, fall: 2 });
  const play = shadowPlay(w, FAR, omen, still);
  const swap = w.rng() < 0.5;
  Object.assign(u, {
    glow: uniform([color(swap ? warm : cool), color(swap ? cool : warm)]),
    power: uniform(new T.Vector2(1, 1)),
    paper: uniform(color(paper)),
    cloth: uniform(color(cloth)),
    wide: uniform(play.wide),
    broad: uniform(0),
    turned: uniform(new T.Vector2(1, 0)),
    shadowA: uniform(null),
    shadowB: uniform(null),
    card: uniform(null),
    split: uniform(0),
  });

  const heap = shardGeometry(w, play);
  room(w);
  dust(w);
  const passes = [cards(w, play), casting(w, heap), sculpture(w, heap), haze(w)];
  // Their shaders are linked and their triangles sent ahead of the first frame.
  w.offstage = passes.flatMap((pass) => pass.scenes ?? []);
  w.prepass = (renderer, width, height) => {
    const alpha = renderer.getClearAlpha(),
      old = renderer.getClearColor(new T.Color());
    for (const pass of passes) pass.draw(renderer, width, height);
    renderer.setClearColor(old, alpha);
  };
  w.dispose = () => {
    for (const pass of passes) pass.dispose();
    heap.dispose();
  };
  card(w);
  beatRows(w, ['songbird'], seed);

  w.updates.push((t) => {
    play.read(t);
    u.wide.value = play.wide;
    u.broad.value = play.broad;
    u.split.value = play.split;
    u.turned.value.set(Math.cos(play.angle), Math.sin(play.angle));
    const { punch, reverb } = w.movement.response;
    u.power.value.setScalar(0.97 + 0.1 * reverb[0] + 0.07 * punch[0]);
    const v = w.movement.pose,
      s = still ? 0.3 : 1;
    const angle = Math.PI / 4 + s * (0.022 * v[4] + 0.03 * Math.sin(0.13 * w.time));
    const r = 7.6 + s * 0.16 * v[6];
    w.view(
      [r * Math.sin(angle), 0.78 + s * (0.16 * v[5] + 0.1 * Math.sin(0.17 * w.time)), r * Math.cos(angle)],
      [-0.5, 0.0, -0.5],
      mix(30, 31, play.broad),
      1.72,
    );
  });
  w.hero = () => ({ at: [0, 0, 0], radius: play.radius(), turn: play.angle });
  return w;
}

// Every shard is a cut stone while it hangs in its place, and has wings when
// it leaves it. Both shapes share their corners.
function shardGeometry(w, play) {
  const wings = [
    [1, -0.34],
    [0.52, 0.16],
    [0.13, 0.42],
    [-0.13, 0.42],
    [-0.52, 0.16],
    [-1, -0.34],
    [-0.36, -0.08],
    [0, -0.5],
    [0.36, -0.08],
  ];
  const n = wings.length;
  const stone = [],
    wing = [],
    faces = [];
  wings.forEach(([x, z], i) => {
    const a = (2 * Math.PI * (i + 0.5)) / n,
      r = 1 - 0.12 * (i % 2);
    stone.push(r * Math.cos(a), 0.16 * Math.sin(5.1 * i), r * Math.sin(a));
    wing.push(x, 0, z);
    faces.push(i, (i + 1) % n, n, (i + 1) % n, i, n + 1);
  });
  stone.push(0.1, 0.95, -0.12, -0.08, -0.95, 0.1);
  wing.push(0, 0.16, 0, 0, -0.16, 0);
  const g = new T.InstancedBufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position', new T.Float32BufferAttribute(stone, 3));
  g.setAttribute('wing', new T.Float32BufferAttribute(wing, 3));
  g.setAttribute('place', play.place);
  g.setAttribute('reach', play.reach);
  const make = [],
    tilt = [];
  for (const { style, rank } of play.shards) {
    make.push(w.rng(), w.rng(), 0.5 + 0.3 * style[3], rank);
    const q = new T.Quaternion(
      w.rng() - 0.5 + 0.1 * style[2],
      w.rng() - 0.5,
      w.rng() - 0.5,
      w.rng() - 0.5,
    ).normalize();
    tilt.push(q.x, q.y, q.z, q.w);
  }
  g.setAttribute('make', new T.InstancedBufferAttribute(new Float32Array(make), 4));
  g.setAttribute('tilt', new T.InstancedBufferAttribute(new Float32Array(tilt), 4));
  g.instanceCount = play.shards.length;
  return g;
}

const hanging = /* glsl */ `
${BEATS_GLSL}
uniform vec2 turned;
attribute vec3 wing;
attribute vec4 place,reach,make,tilt;
// Where on a shard, seen as a bird: the body stays dark while the wings fold into stone.
varying vec2 core;
vec3 homeward(vec3 p){return vec3(p.x*turned.x-p.z*turned.y,p.y,p.x*turned.y+p.z*turned.x);}
vec3 outward(vec3 p){return vec3(p.x*turned.x+p.z*turned.y,p.y,p.z*turned.x-p.x*turned.y);}
vec3 rolled(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 hung(){
  core=wing.xz;
  vec3 p=rolled(tilt,position);
  // The slightest swing keeps the light moving over the facets.
  float a=.2*sin(clock*(.5+.5*make.y)+make.w*40.);
  p.xz=turn(a)*p.xz;
  p=outward(p*reach.xyz);
  float loose=place.w;
  if(loose>0.){
    // Smaller where the lamp would make a giant of it.
    float size=(.055+.05*make.y)*clamp(1.-max(place.x,place.z)/FAR,.24,1.);
    vec3 b=wing;
    // the stroke of a recorded small bird, at about half its pace
    vec3 beat_=beatOf(0,clock*(2.6+1.2*make.y)+make.w*7.);
    float a_=mix(beat_.x,beat_.y,abs(b.x))*.75;
    b.y+=abs(b.x)*sin(a_)+.12*beat_.z;
    b.x*=cos(a_);
    b.yz=turn(.35*sin(make.w*31.+clock))*b.yz;
    // +z, its nose, goes to (sin w, cos w)
    b.xz=turn(-reach.w)*b.xz;
    p=mix(p,b*size,smoothstep(0.,.45,loose));
  }
  return p+place.xyz;
}
`;

// The heap is sawn along the outlines of both pictures. That is what makes it
// fit: a shard ends where the light of either lamp would show too much of it.
const sawing = /* glsl */ `
uniform sampler2D card;
// Ink and stain of a picture.
vec2 inked(int i,vec2 q){
  vec2 st=vec2(q.x/wide,q.y/HIGH)*.5+.5;
  float beside=smoothstep(wide+.02,wide+.1,abs(q.x));
  if(any(greaterThan(abs(st-.5),vec2(.499))))return vec2(beside,0.);
  return textureLod(card,vec2((st.x+float(i))*.5,st.y),0.).rg;
}
`;

// Both pictures, side by side, drawn from the triangles of the pen.
function cards(w, play) {
  const target = new T.WebGLRenderTarget(3072, 1536, {
    format: T.RGFormat,
    depthBuffer: false,
    samples: 4,
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('corner', new T.InterleavedBufferAttribute(play.card, 4, 0));
  const scene = new T.Scene(),
    eye = new T.Camera();
  scene.add(
    noCull(
      geometry,
      shader(
        w.uniforms,
        /* glsl */ `
        attribute vec4 corner;
        uniform float wide;
        uniform int split;
        varying vec3 ink;
        void main(){
          float side=gl_VertexID<split?0.:1.,x=corner.x/wide;
          ink=vec3(corner.zw,x);
          gl_Position=vec4(x*.5+side-.5,corner.y/${HIGH.toFixed(3)},0.,1.);
        }
      `,
        /* glsl */ `
        varying vec3 ink;
        void main(){
          if(abs(ink.z)>1.)discard;
          gl_FragColor=vec4(ink.xy,0.,1.);
        }
      `,
        { side: T.DoubleSide, depthTest: false, depthWrite: false },
      ),
    ),
  );
  w.uniforms.card.value = target.texture;
  return {
    scenes: [scene],
    draw(renderer) {
      geometry.setDrawRange(0, play.size);
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, eye);
    },
    dispose() {
      target.dispose();
      geometry.dispose();
    },
  };
}

// Each lamp takes a picture of the shards. Color is the light that gets past
// all of them, alpha the distance to the first one.
function casting(w, geometry) {
  const maps = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(1536, 1536, {
        type: T.HalfFloatType,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
      }),
  );
  const scenes = maps.map((_, i) => {
    const scene = new T.Scene();
    scene.add(
      noCull(
        geometry,
        shader(
          w.uniforms,
          /* glsl */ `
          ${stageGLSL}
          ${optics}
          ${hanging}
          varying vec4 at;
          varying float deep;
          void main(){
            vec3 p=hung(),b=beamAt(${i},p);
            at=vec4(homeward(p),place.w);
            // A piece close to the lamp darkens the wall, but may not put the heap
            // itself in the dark.
            deep=b.z<3.6?1.:b.z/(2.*FAR);
            gl_Position=vec4(b.x/wide,b.y/HIGH,0.,1.);
          }
        `,
          /* glsl */ `
          ${stageGLSL}
          ${optics}
          ${sawing}
          varying vec4 at;
          varying float deep;
          varying vec2 core;
          void main(){
            vec2 mine=inked(${i},beamAt(${i},at.xyz).xy),other=inked(${1 - i},beamAt(${1 - i},at.xyz).xy);
            // Gauze lets light through its broad side and none edge on.
            float ink=mine.x*smoothstep(.18,.3,other.x),free=smoothstep(.04,.45,at.w);
            // From a bird to a cut stone by what it covers, never by how dark it is.
            float r=length(core);
            if(free>0.)ink=max(ink,smoothstep(.04,-.04,r-1.25*free));
            if(ink<.02)discard;
            vec3 past=mix(vec3(0.),vec3(1.,.13,.05),mine.y*(1.-free));
            gl_FragColor=vec4(mix(vec3(1.),past,ink),deep);
          }
        `,
          {
            side: T.DoubleSide,
            forceSinglePass: true,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: T.CustomBlending,
            blendEquation: T.MinEquation,
            blendSrc: T.OneFactor,
            blendDst: T.OneFactor,
          },
        ),
      ),
    );
    return scene;
  });
  w.uniforms.shadowA.value = maps[0].texture;
  w.uniforms.shadowB.value = maps[1].texture;
  const eye = new T.Camera();
  return {
    scenes,
    draw(renderer) {
      renderer.setClearColor(0xffffff, 1);
      maps.forEach((map, i) => {
        renderer.setRenderTarget(map);
        renderer.clear();
        renderer.render(scenes[i], eye);
      });
    },
    dispose: () => maps.forEach((map) => map.dispose()),
  };
}

// The heap itself is drawn with smooth edges into a picture of its own.
function sculpture(w, geometry) {
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
  const material = shader(
    w.uniforms,
    /* glsl */ `
    ${stageGLSL}
    ${optics}
    ${hanging}
    varying vec3 at;
    varying vec4 home,made;
    void main(){
      at=hung();
      home=vec4(homeward(at),place.w);
      made=make;
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `,
    /* glsl */ `
    ${stageGLSL}
    ${optics}
    ${lighting}
    ${sawing}
    varying vec3 at;
    varying vec4 home,made;
    varying vec2 core;
    // The bright niches as a polished face shows them.
    vec3 mirrored(vec3 p,vec3 r,float lod){
      float tx=r.x<0.?(-WALL-p.x)/r.x:99.,tz=r.z<0.?(-WALL-p.z)/r.z:99.;
      if(min(tx,tz)>90.)return vec3(0.);
      int i=tx<tz?1:0;
      vec3 b=beamAt(i,p+r*min(tx,tz));
      return glow[i]*(power[i]*pool(b.xy)*.95)*veil(i,b.xy,lod).rgb;
    }
    void main(){
      vec2 a=inked(0,beamAt(0,home.xyz).xy),b=inked(1,beamAt(1,home.xyz).xy);
      float free=smoothstep(.04,.45,home.w);
      if(min(a.x,b.x)<.35&&(free<=0.||length(core)>1.25*free))discard;
      vec3 v=normalize(cameraPosition-at),n=normalize(cross(dFdx(at),dFdy(at)));
      if(dot(n,v)<0.)n=-n;
      vec3 r=reflect(-v,n);
      float stain=max(a.y,b.y)*(1.-free);
      float grain=noise(home.xy*34.+made.y*50.),fine=noise(home.yz*90.+made.w*30.);
      // Gold leaf, some of it pale, some of it worn down to the red clay.
      vec3 base=mix(vec3(1.,.55,.17),vec3(1.,.74,.38),made.y*made.y);
      float metal=1.,gloss=70.;
      float worn=smoothstep(.62,.8,.55*grain+.3*fine+.3*made.z);
      base=mix(base,vec3(.42,.1,.045),worn*.8);
      metal-=.75*worn;
      gloss*=1.-.6*worn;
      if(made.x>.76&&made.x<.86){
        // Mother of pearl.
        float hue=dot(n,vec3(2.,3.,1.5))+2.*grain+made.y*6.;
        base=.72+.22*cos(vec3(0.,2.1,4.2)+hue);
        metal=.25;
        gloss=160.;
      }else if(made.x>=.86){
        // Clear stones in the colors of the lamps.
        base=mix(dye[0],dye[2],step(.5,made.y))*.8;
        metal=.12;
        gloss=220.;
      }
      base=mix(base,vec3(.95,.05,.03),stain);
      vec3 c=vec3(0.);
      for(int i=0;i<2;i++){
        vec3 q=beamAt(i,at),l=lampAt(i)-at;
        float d2=dot(l,l);
        l*=inversesqrt(d2);
        // The same picture that throws the shadow tells what stands in front.
        float front=veil(i,q.xy,0.).a*2.*FAR;
        float open=max(.4*broad,smoothstep(.12,.02,q.z-front))*min(1.,pool(q.xy));
        vec3 light=glow[i]*(power[i]*92./d2);
        float nl=dot(n,l);
        float spec=pow(max(0.,dot(n,normalize(l+v))),gloss);
        c+=light*open*(base*max(nl,0.)*mix(.85,.42,metal)+mix(vec3(.3),base,metal)*spec*(.32+.008*gloss)*mix(1.,.35,free));
        c+=light*base*(.12*max(0.,-nl)*(1.-metal)*open);
      }
      float fresnel=pow(1.-max(0.,dot(n,v)),5.);
      vec3 shine=mix(vec3(.12),base,metal);
      shine+=(1.-shine)*fresnel;
      c+=shine*mirrored(at,r,mix(3.,5.,worn))*1.25;
      c+=base*bounced(at,n)*.85;
      if(made.x>=.86)c+=base*mirrored(at,-v,3.)*.42;
      c+=stain*base*.3;
      // A single shard answers a note.
      c*=1.+1.5*pluck[int(made.y*11.99)]*smoothstep(.72,1.,made.w);
      gl_FragColor=vec4(c,1.);
    }
  `,
    { side: T.DoubleSide, forceSinglePass: true },
  );
  const scene = new T.Scene();
  scene.add(noCull(geometry, material));
  w.uniforms.heap = uniform(target.texture);
  w.scene.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        w.uniforms,
        `varying vec2 st;void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
        `uniform sampler2D heap;varying vec2 st;void main(){gl_FragColor=texture2D(heap,st);}`,
        {
          transparent: true,
          premultipliedAlpha: true,
          depthTest: false,
          depthWrite: false,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        },
      ),
      2,
    ),
  );
  return {
    scenes: [scene],
    draw(renderer, width, height) {
      const finer = Math.min(1, 1500 / height);
      target.setSize(Math.ceil(width * finer), Math.ceil(height * finer));
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, w.camera);
    },
    dispose: () => target.dispose(),
  };
}
