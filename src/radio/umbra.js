import * as T from 'three';
import { studio, stageGLSL } from './stage.js';
import { omens } from './dream.js';
import { uniform, color, shader, noCull } from '../world.js';
import { mix, wrap } from '../random.js';
import { shadowPlay, WINGED } from './umbra-play.js';
import { CORNER } from './umbra-tales.js';
import { BEATS_GLSL, beatRows } from './fliers-gl.js';
import { HIGH } from './umbra-shards.js';
import { rideGLSL } from './umbra-ride.js';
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
    riding: uniform(0),
    loosened: uniform(0),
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
    u.riding.value = play.riding;
    u.loosened.value = play.loosened;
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
  g.setAttribute('role', play.role);
  g.setAttribute('skin', play.skin);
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
${rideGLSL}
uniform vec2 turned;
attribute vec3 wing;
attribute vec4 place,reach,make,tilt;
attribute vec4 role,skin;
// How much a piece is a scale of a figure in the round, and of its eyes.
// And whether it is the skin of a wing.
flat varying vec3 scaled;
varying vec3 rounded;
float winged,thorny;
uniform float riding;
// Where on a shard, seen as a bird: the body stays dark while the wings fold into stone.
varying vec2 core;
// Its place on the path of the beast, how far it has settled there, and which wall.
varying vec4 sheet;
float grown(){return role.w>1.5?role.w-2.:role.w;}
vec3 homeward(vec3 p){return vec3(p.x*turned.x-p.z*turned.y,p.y,p.x*turned.y+p.z*turned.x);}
vec3 outward(vec3 p){return vec3(p.x*turned.x+p.z*turned.y,p.y,p.z*turned.x-p.x*turned.y);}
vec3 rolled(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 hung(){
  core=wing.xz;
  float loose=min(1.,place.w),wound=max(0.,place.w-1.),moving=smoothstep(.05,.45,loose);
  scaled=vec3(min(skin.w,1.),max(0.,skin.w-1.),step(1.5,role.w)*step(place.w,.5));
  rounded=normalize(skin.xyz+1e-4);
  vec3 stone=rolled(tilt,position);
  // The slightest swing keeps the light moving over the facets.
  float a=.2*sin(clock*(.5+.5*make.y)+make.w*40.);
  stone.xz=turn(a)*stone.xz;
  vec3 p=outward(stone*reach.xyz);
  // On a figure in the round a piece lies flat along the body, like a scale, each
  // a little raised at one side.
  if(scaled.x>0.){
    vec3 n=normalize(rounded+mix(.2,.07,scaled.z)*(make.xyz-.5)),e=normalize(cross(n,abs(rounded.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    // At rest a scale is broad; on the way it is a splinter.
    vec2 q=turn(reach.w)*(position.xz*mix(reach.xy,mix(vec2(1.9,.36),vec2(1.),wound),moving));
    float wide_=mix(1.,mix(.085+.03*make.y,.055,wound)*(1.-.5*role.z),moving);
    p=mix(p,(e*q.x+cross(n,e)*q.y+n*position.y*.2*mix(reach.y,1.,moving))*wide_,smoothstep(.6,1.,scaled.x));
  }
  // Thorns stand out all along the strands.
  thorny=step(fract(make.w*11.),.09)*wound;
  if(thorny>0.){
    vec3 n=normalize(rounded+.5*(make.xyz-.5)),e=normalize(cross(n,vec3(.3,1.,.2)));
    p=mix(p,(e*position.x+cross(n,e)*position.z)*.026+n*(position.y+.6)*.17,thorny);
  }
  winged=step(fract(make.w*7.),${WINGED.toFixed(3)});
  if(loose>0.&&winged>.5){
    // A raven. Smaller where the lamp would make a giant of it, and none may fill
    // the view on its way past the audience.
    float size=(.15+.06*make.y)*clamp(1.-max(place.x,place.z)/FAR,.24,1.)*smoothstep(1.,5.2,distance(place.xyz,vec3(5.4,.8,5.4)));
    vec3 b=wing;
    // the stroke of a recorded small bird, at a third of its pace
    vec3 beat_=beatOf(0,clock*(1.5+.2*make.y)+make.w*2.6);
    float a_=mix(beat_.x,beat_.y,abs(b.x))*.75;
    b.y+=abs(b.x)*sin(a_)+.12*beat_.z;
    b.x*=cos(a_);
    b.yz=turn(.3*sin(make.w*5.+.7*clock))*b.yz;
    // +z, its nose, goes to (sin w, cos w)
    b.xz=turn(-reach.w)*b.xz;
    p=mix(p,b*size,moving);
  }
  p*=grown();
  sheet=vec4(ridden(role.xy,p),role.z,step(0.,role.x));
  return p;
}
`;

// The heap is sawn along the outlines of both pictures. That is what makes it
// fit: a shard ends where the light of either lamp would show too much of it.
const sawing = /* glsl */ `
uniform sampler2D card;
uniform float riding;
// Ink and stain of a picture.
vec2 inked(int i,vec2 q){
  vec2 st=vec2(q.x/wide,q.y/HIGH)*.5+.5;
  float beside=smoothstep(wide+.02,wide+.1,abs(q.x));
  if(any(greaterThan(abs(st-.5),vec2(.499))))return vec2(beside,0.);
  return textureLod(card,vec2((st.x+float(i))*.5,st.y),0.).rg;
}
varying vec4 sheet;
// The one wall on which a piece of the beast is seen.
vec2 inkedOf(){
  int i=sheet.w>.5?0:1;
  return inked(i,sheet.xy+vec2(i==0?-${CORNER.toFixed(3)}:${CORNER.toFixed(3)},0.));
}
// A piece is sawn along the outlines until it is a bird by size, and after it is one.
float freed(float loose){return smoothstep(.4,.75,loose);}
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
            vec3 p=hung();
            // A scale of a figure in the round darkens all of the limb it lies on. The
            // saw takes what is too much.
            float round_=smoothstep(.6,1.,scaled.x)*(1.-winged*step(1e-3,place.w))*(1.-thorny),moving=smoothstep(.05,.45,place.w);
            if(round_>0.){
              vec3 l=normalize(lampAt(${i})-place.xyz),e=normalize(cross(vec3(0.,1.,0.),l));
              float wide_=mix(max(.05,1.5*sqrt(reach.x*reach.y)),mix(.08+.02*make.y,.06,max(0.,place.w-1.))*(1.-.5*role.z),moving);
              vec2 q=turn(make.w*40.)*(position.xz*mix(vec2(1.),vec2(1.9,.36),moving*(2.-max(1.,place.w))));
              p=mix(p,(e*q.x+cross(l,e)*q.y)*wide_*grown(),round_);
            }
            p+=place.xyz;
            vec3 b=beamAt(${i},p);
            // The lamp throws the small beast large, each half on its own wall.
            // A wider reach than the pieces have leaves no chink; the saw takes the rest.
            sheet.xy=role.xy+(sheet.xy-role.xy)*(1.+1.2*role.z*(1.-moving));
            vec2 far_=sheet.w>.5==${i === 0}?sheet.xy+vec2(${i ? '' : '-'}${CORNER.toFixed(3)},0.):beamAt(${i},place.xyz).xy;
            b.xy=mix(b.xy,far_,role.z);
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
          flat varying vec3 scaled;
          void main(){
            vec2 mine=inked(${i},beamAt(${i},at.xyz).xy),other=inked(${1 - i},beamAt(${1 - i},at.xyz).xy);
            if(riding>.5){mine=inkedOf();other=vec2(1.);}
            // Gauze lets light through its broad side and none edge on.
            float ink=mine.x*mix(smoothstep(.18,.3,other.x),1.,step(.99,scaled.x)),free=freed(at.w);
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
      at=hung()+place.xyz;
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
    flat varying vec3 scaled;
    varying vec3 rounded;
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
      float free=freed(home.w);
      if(riding>.5)a=b=inkedOf();
      if(min(a.x,b.x)<.35&&(free<=0.||length(core)>1.25*free))discard;
      vec3 v=normalize(cameraPosition-at),n=normalize(cross(dFdx(at),dFdy(at)));
      if(dot(n,v)<0.)n=-n;
      vec3 round_=normalize(rounded);
      // A wing has two sides.
      if(scaled.z>.5&&dot(round_,v)<0.)round_=-round_;
      // In the air, or too small to see, a piece does not glint for itself.
      float calm=max(max(free,.45*sheet.z),smoothstep(.25,.8,length(fwidth(core))));
      // A scale shows the roundness of the body under it.
      float body=scaled.x;
      n=normalize(mix(n,v,.55*calm*(1.-body)));
      n=normalize(mix(n,round_,mix(.72,.95,scaled.z)*body));
      vec3 r=reflect(-v,n);
      float stain=mix(max(a.y,b.y),0.,body)*(1.-free);
      stain=max(stain,scaled.y*(1.-free));
      float grain=noise(home.xy*34.+made.y*50.),fine=noise(home.yz*90.+made.w*30.);
      // Gold leaf, some of it pale, some of it worn down to the red clay.
      // A creature is all of gold. Only the heaps are set with stones.
      float plain=max(scaled.x,sheet.z);
      vec3 base=mix(vec3(1.,.55,.17),vec3(1.,.74,.38),made.y*made.y*(1.-.6*plain));
      float metal=1.,gloss=70.;
      float worn=smoothstep(.62,.8,.55*grain+.3*fine+.3*made.z);
      base=mix(base,vec3(.42,.1,.045),worn*.8);
      metal-=.75*worn;
      gloss*=1.-.6*worn;
      if(made.x>.76&&made.x<.86-.2*plain){
        // Mother of pearl.
        float hue=dot(n,vec3(2.,3.,1.5))+2.*grain+made.y*6.;
        base=.72+.22*cos(vec3(0.,2.1,4.2)+hue);
        metal=.25;
        gloss=160.;
      }else if(made.x>=.86+.2*plain){
        // Clear stones in the colors of the lamps.
        base=mix(dye[0],dye[2],step(.5,made.y))*.8;
        metal=.12;
        gloss=220.;
      }
      // The skin of a wing is old leather, dark, with a gleam where it is stretched.
      base=mix(base,vec3(.3,.085,.04)*(.7+.5*grain),scaled.z);
      metal=mix(metal,.35,scaled.z);
      base=mix(base,vec3(.95,.05,.03),stain);
      base=mix(base,vec3(.62,.36,.13),.7*calm*(1.-.75*body)*(1.-stain));
      // The beast is a rounded thing: its lower side and its far pieces lie in the dark.
      float belly=mix(1.,(.3+.7*smoothstep(-.5,.75,n.y+.8*(made.w-.5)))*smoothstep(-.35,.6,made.w),sheet.z);
      vec3 c=vec3(0.);
      for(int i=0;i<2;i++){
        vec3 q=beamAt(i,at),l=lampAt(i)-at;
        float d2=dot(l,l);
        l*=inversesqrt(d2);
        // The same picture that throws the shadow tells what stands in front.
        float front=veil(i,q.xy,1.5).a*2.*FAR;
        float open=max(max(.4*broad,sheet.z),smoothstep(.2,.0,q.z-front))*min(1.,pool(q.xy));
        // Each lamp has its own half of the beast before it.
        open*=belly*mix(1.,(sheet.w>.5?i==0:i==1)?.85:.12,sheet.z);
        vec3 light=glow[i]*(power[i]*92./d2);
        float nl=dot(n,l);
        float spec=pow(max(0.,dot(n,normalize(l+v))),gloss);
        c+=light*open*(base*max(nl,0.)*mix(.85,.42,metal)+mix(vec3(.3),base,metal)*spec*(.32+.008*gloss)*mix(1.,.1,calm*(1.-.6*body)));
        c+=light*base*(.12*max(0.,-nl)*(1.-metal)*open);
      }
      float fresnel=pow(1.-max(0.,dot(n,v)),5.);
      vec3 shine=mix(vec3(.12),base,metal);
      shine+=(1.-shine)*fresnel;
      c+=shine*mirrored(at,r,mix(3.,5.,max(worn,calm)))*mix(1.25,.5,calm)*belly*(1.-.45*body);
      c+=base*bounced(at,n)*.85;
      if(made.x>=.86)c+=base*mirrored(at,-v,3.)*.42;
      // The limb turns away into the dark at its sides.
      // What lies behind has less light than what leans out toward the room.
      c*=mix(1.,(.12+.95*pow(max(0.,dot(round_,v)),1.5))*(.4+.75*smoothstep(-.55,.4,.707*(at.x+at.z))),body);
      // On the way from one figure to the next the pieces are dull blades.
      c*=1.-.45*free*clamp(2.-home.w,0.,1.);
      c+=stain*base*mix(.3,1.6,scaled.y);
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
