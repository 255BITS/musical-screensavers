import * as T from 'three';
import { uniform, color, shader, noCull } from '../world.js';
import { TAU, clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, backdrop, stageGLSL } from './stage.js';
import { omens } from './dream.js';
import { lay, stride } from './mosaic-lay.js';
import { beasts, stones } from './mosaic-beasts.js';
import { bodies, carapace, front, inner, limbs, pane, shell, spots, sticks, width } from './mosaic-bug.js';
import { Tale, legs } from './mosaic-tale.js';
import { bloom, flowerGLSL, flowers, heavens, nightGLSL, plant, turnedGLSL } from './mosaic-garden.js';
import { horizon } from './foresight.js';
import { keepsake } from './mosaic-keepsake.js';

// What the coat is laid in: three stones and the hem of the spots.
const coats = [
  [0xb8101c, 0xd8241c, 0x8e0a1c, 0xff6a2a],
  [0xe86a10, 0xf58a1c, 0xc04a0c, 0xffc040],
  [0xc01640, 0xe02c50, 0x90103a, 0xff7a5a],
  [0xf0a412, 0xffbe2c, 0xd07c0a, 0xffe07a],
];
const leaves = [
  [0x07382c, 0x0c5a3c, 0xa8d46a],
  [0x083640, 0x0b5a62, 0x8fe0c0],
  [0x123a1c, 0x2a6426, 0xe0d870],
];
const nights = [0x0b1a4c, 0x10246a, 0x081238];
const count = 104,
  cols = 26,
  gap = 0.26,
  cells = 64,
  fill = 0.7;

const tileGLSL = /* glsl */ `
uniform vec3 stone[19];
uniform vec4 waves[4];
uniform mat4 bug,part[4];
uniform vec4 airborne[7];
varying vec2 st;
varying vec3 paint,at,flatly,upward;
varying vec4 cut;   // corners of the stone, and how large it is
varying vec2 gleam; // how metallic, and light of its own
float chance(float x){return fract(sin(x*91.17)*4375.85);}
${turnedGLSL}
// How far the stone at p shows its back.
float backAt(vec3 p,float key){
  if(turned.x<=0.)return 0.;
  vec4 c=projectionMatrix*viewMatrix*vec4(p,1.);
  return darkAt(c.xy/c.w*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.),.12*(chance(key+.9)-.5));
}
void slate(float back,float key){
  if(back<=0.)return;
  paint=mix(paint,vec3(.035,.03,.07)*(.6+.9*chance(key+.29)),smoothstep(.3,.7,back));
  gleam*=1.-back;
  if(turned.z<=0.)return;
  // Before the hit the light under the slate breaks through, stone by stone from
  // the heart outward, and the hot stones work loose.
  vec4 c=projectionMatrix*viewMatrix*vec4(at,1.);
  float r=length(c.xy/c.w*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.));
  float hot=back*smoothstep(.2,-.2,r-1.7*turned.z+.8*(chance(key+.53)-.5))
    *step(1.-.36*turned.z,chance(key+.81));
  paint=mix(paint,mix(vec3(.55,.07,.02),vec3(1.,.45,.07),chance(key+.19)),hot);
  gleam.y+=hot*(.1+.9*turned.z*turned.z);
  at+=upward*hot*turned.z*turned.z*(.05+.09*chance(key+.61))*(1.+.3*sin(turned.w+40.*key));
}
// Each stone is cut and set by hand: no two alike, none quite level.
void stoneAt(vec3 p,vec3 along,vec3 n,vec2 size,float key){
  vec3 over=cross(n,along);
  float a=chance(key),b=chance(key+.37),c=chance(key+.71);
  vec2 q=position.xy;
  st=q;
  cut=vec4(a,b,size);
  q*=1.+.1*vec2(a-.5,b-.5);
  q.x+=.12*(c-.5)*q.y;
  at=p+along*q.x*size.x*.5+over*q.y*size.y*.5;
  upward=n;
  flatly=normalize(n+.2*(a-.5)*along+.2*(b-.5)*over);
  float back=backAt(p,key);
  if(back>0.){
    // It tips over on its long edge, standing clear of the mortar on the way.
    float turn_=3.14159*back;
    p+=n*sin(turn_)*size.y*.6;
    over=over*cos(turn_)+n*sin(turn_);
    slate(back,key);
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
void dyeIt(float tone,float light,float key){
  int i=int(tone+.5);
  paint=stone[i]*light*(.8+.4*chance(key+.13));
  gleam=vec2(i==2?1.:i==3||i==15?.4:i==0?-.8:i>15?-.45:0.,0.);
}
`;
const looksGLSL = /* glsl */ `
varying vec2 st;
varying vec3 paint,at,flatly,upward;
varying vec4 cut;
varying vec2 gleam;
vec3 lamp(){return normalize(vec3(-.55+.35*sin(.23*swift),.35+.3*cos(.19*swift),.95));}
vec3 heaven(vec3 r){
  vec3 l=lamp();
  float glow=pow(sat(dot(r,l)),14.);
  return mix(vec3(.02,.05,.09),vec3(.24,.34,.44),smoothstep(-.1,.9,r.z))+vec3(1.,.82,.56)*glow*1.5
    +vec3(.3,.5,.8)*pow(sat(dot(r,normalize(vec3(.8,-.5,.35)))),9.)*.8;
}
vec3 stoneLight(){
  vec3 eye=normalize(cameraPosition-at),l=lamp();
  vec2 e=1.-abs(st);
  // A bevel round every stone, and mortar between.
  vec2 wide=.5*cut.zw,px=vec2(length(vec2(dFdx(st.x),dFdy(st.x))),length(vec2(dFdx(st.y),dFdy(st.y))));
  float rim=min(e.x*wide.x,e.y*wide.y),pix=max(px.x*wide.x,px.y*wide.y);
  float joint=.055*min(cut.z,cut.w);
  float body=smoothstep(joint-pix*.8,joint+pix*.8,rim);
  vec3 dx=normalize(dFdx(at)+1e-6),n=normalize(flatly);
  float bevel=1.-smoothstep(joint,joint*4.5,rim);
  vec3 acr=normalize(cross(vec3(0.,1.,.01),n)),alo=cross(n,acr);
  n=normalize(n+.55*bevel*(1.-smoothstep(.0,.3,pix/min(wide.x,wide.y)))*(e.x*wide.x<e.y*wide.y?sign(st.x)*acr:sign(st.y)*alo));
  vec3 r=reflect(-eye,n);
  float day=sat(dot(n,l)),soft=.5+.5*n.z;
  float grain=.9+.2*hash21(floor(st*9.+cut.xy*80.));
  vec3 c=paint*grain*(.16+.3*soft+.95*day);
  vec3 env=heaven(r);
  float edge=pow(1.-sat(dot(n,eye)),4.);
  float dull=1.+min(0.,gleam.x);
  c+=env*mix(vec3(.12+.6*edge)*dull,paint*2.2,max(0.,gleam.x));
  c+=vec3(1.,.93,.8)*pow(sat(dot(r,l)),160.)*(1.4+2.6*glintHit.z)*dull;
  // The glaze of the whole, over all the stones.
  vec3 whole=reflect(-eye,normalize(upward));
  c+=.1*dull*dull*vec3(1.,.94,.84)*pow(sat(dot(whole,l)),30.);
  c+=paint*gleam.y;
  return mix(vec3(.012,.009,.012),c,body);
}
`;
const quad = (rows, size, names) => {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  if (rows) {
    const buffer = new T.InstancedInterleavedBuffer(rows, size);
    let at = 0;
    for (const [name, n] of names) {
      g.setAttribute(name, new T.InterleavedBufferAttribute(buffer, n, at));
      at += n;
    }
    g.instanceCount = rows.length / size;
  }
  return g;
};

// The same stones, but with sides and a back.
const block = (rows, size, names) => {
  const g = quad(rows, size, names),
    box = new T.BoxGeometry(2, 2, 2);
  g.setAttribute('position', box.attributes.position);
  g.setAttribute('normal', box.attributes.normal);
  g.index = box.index;
  return g;
};
// How far an animal swells between its outlines: height and slope for each stone.
function* swell(s) {
  const n = 44,
    solid = new Uint8Array(n * n),
    deep = new Float32Array(n * n),
    cell = (v) => Math.round(((v + 1.1) / 2.2) * (n - 1));
  for (let k = 0; k < s.length; k += stride)
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++)
        solid[cell(s[k + 1] + 0.4 * j * s[k + 4]) * n + cell(s[k] + 0.4 * i * s[k + 3])] = 1;
  yield;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!solid[y * n + x]) continue;
      let best = 6;
      for (let j = -6; j < 7; j++)
        for (let i = -6; i < 7; i++) {
          const d = Math.hypot(i, j);
          if (d < best && !solid[(y + j) * n + x + i]) best = d;
        }
      deep[y * n + x] = 0.32 * Math.sqrt(1 - (1 - Math.min(1, best / 6)) ** 2);
    }
  yield;
  const at = (x, y) => {
    const u = ((x + 1.1) / 2.2) * (n - 1),
      v = ((y + 1.1) / 2.2) * (n - 1),
      i = Math.floor(u),
      j = Math.floor(v),
      get = (a, b) => deep[(j + b) * n + i + a] || 0.03;
    return mix(mix(get(0, 0), get(1, 0), u - i), mix(get(0, 1), get(1, 1), u - i), v - j);
  };
  const out = [];
  for (let k = 0; k < s.length; k += stride) {
    const x = s[k],
      y = s[k + 1];
    out.push([
      at(x, y),
      (at(x + 0.05, y) - at(x - 0.05, y)) / 0.1,
      (at(x, y + 0.05) - at(x, y - 0.05)) / 0.1,
    ]);
  }
  return out;
}

// We look at an animal laid in stone on a floor of night, and it looks back. Then we
// step away, and the floor was a spot on a ladybird. It flies off into a night of stone,
// and that night with the ladybird in it is a spot on a ladybird.
export const mosaic = gradual(function* (models, seed) {
  const w = studio(models, seed, 'mosaic', { bloom: 0.1, exposure: 1 });
  const u = w.uniforms,
    { rng, design } = w,
    pick = (list, k) => list[Math.floor(3 * list.length * Math.abs(0.35 * design[k] + rng())) % list.length];
  const wear = pick(coats, 10),
    leaf = pick(leaves, 7);
  w.palette([leaf[0], leaf[1], leaf[2]]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tale = new Tale(rng, design, still);
  const omen = omens(w, { rest: 90, first: 46, rise: 1, hold: 18, fall: 1 });
  u.stone = uniform([...stones, ...wear, ...nights].map((c) => color(c)));
  u.waves = uniform(tale.waves.map(() => new T.Vector4(0, 0, 0, 9)));
  u.bug = uniform(new T.Matrix4());
  u.part = uniform(Array.from({ length: 4 }, () => new T.Matrix4()));
  u.airborne = uniform(tale.beasts.map(() => new T.Vector4()));
  u.stroll = uniform(new T.Vector4());
  u.joints = uniform(Array.from({ length: 4 * limbs }, () => new T.Vector4()));
  u.frames = uniform(Array.from({ length: 28 }, () => new T.Vector4()));
  const cover = new Uint8Array(cells * cells * 7),
    covered = new T.DataTexture(cover, cells, cells * 7, T.RedFormat, T.UnsignedByteType);
  covered.minFilter = covered.magFilter = T.LinearFilter;
  covered.needsUpdate = true;
  u.covered = uniform(covered);
  const moonAt = -0.25 * tale.hand,
    stars = heavens(rng, moonAt);
  u.heavens = uniform(stars.map((s) => new T.Vector4(...s, 0.5)));
  u.garden = uniform(new T.Vector4());
  u.turned = uniform(new T.Vector4(0, -1, 0, 0));
  backdrop(w, nightGLSL);
  const tiles = (
    geometry,
    vertex,
    order = 0,
    more = {},
    fragment = 'gl_FragColor=vec4(stoneLight(),1.);',
  ) => {
    const mesh = noCull(
      geometry,
      shader(u, `${stageGLSL}${tileGLSL}${vertex}`, `${stageGLSL}${looksGLSL}void main(){${fragment}}`, {
        side: T.DoubleSide,
        forceSinglePass: true,
        ...more,
      }),
      order,
    );
    w.scene.add(mesh);
    return mesh;
  };
  const fixed = /* glsl */ `
    attribute vec3 place,along,face,spot;
    attribute vec4 looks;
    attribute vec4 kind;
    uniform sampler2D covered;
    void main(){
      float key=kind.y,wide=looks.x,tall=looks.y;
      vec3 p=place;
      dyeIt(looks.z,looks.w,key);
      vec4 f=fieldAt(neuralA,field1,16,place.xy*1.9+salt);
      paint*=1.+.3*f.x;
      // A stone jumps as the ring of a landing passes under it.
      float rise=0.;
      for(int i=0;i<4;i++){
        float x=length(p-waves[i].xyz)-3.4*waves[i].w-.5;
        rise+=exp(-22.*x*x)*exp(-1.5*waves[i].w);
      }
      gleam.y=.9*rise+.35*lightLevel.z*step(.96,chance(key+.51));
      p+=face*.09*rise;
      vec3 n=normalize(face+.35*rise*(chance(key+.9)-.5)*along);
      // The ground makes room for an animal and closes behind it.
      if(spot.x>-.5){
        vec2 q=spot.yz/${(2 * inner).toFixed(3)}+.5;
        float taken=texture2D(covered,vec2(q.x,(spot.x+q.y)/7.)).r;
        float left=1.-smoothstep(.18,.62,taken);
        wide*=left;tall*=left;
        p-=face*.05*(1.-left);
      }
      float shade=1.;
      for(int i=0;i<7;i++)shade*=1.-.6*airborne[i].w*exp(-5.*dot(p-airborne[i].xyz,p-airborne[i].xyz));
      paint*=shade*(.42+.58*smoothstep(-.3,1.5,place.z));
      mat4 m=bug*part[int(kind.x+.5)];
      stoneAt((m*vec4(p,1.)).xyz,mat3(m)*along,mat3(m)*n,vec2(wide,tall),key);
      upward=normalize(mat3(m)*face);
    }
  `;
  const names = [
    ['place', 3],
    ['along', 3],
    ['face', 3],
    ['looks', 4],
    ['part_', 1],
    ['spot', 3],
    ['kind', 1],
  ];
  // Part and key share a slot in the shader.
  const settled = (data) => {
    const g = quad(data, width, names);
    const many = data.length / width,
      pair = new Float32Array(4 * many);
    for (let i = 0; i < many; i++) {
      pair[4 * i] = data[i * width + 13];
      pair[4 * i + 1] = data[i * width + 17];
    }
    g.deleteAttribute('part_');
    g.setAttribute('kind', new T.InstancedBufferAttribute(pair, 4));
    return g;
  };
  tiles(settled(yield* carapace(rng)), fixed);
  yield;
  tiles(settled(yield* front()), fixed);
  yield;

  // Mortar under the stones.
  const mortar = (geometry, vertex, more) =>
    tiles(geometry, vertex, 1, more, 'gl_FragColor=vec4(vec3(.012,.009,.012),1.);');
  const ball = new T.SphereGeometry(1, 40, 28),
    halves = [-1, 1].map((side) => {
      const g = new T.SphereGeometry(
        1,
        28,
        20,
        side < 0 ? -Math.PI / 2 : Math.PI / 2,
        Math.PI,
        0,
        Math.PI / 2,
      );
      g.rotateX(Math.PI / 2);
      return g;
    });
  const egg = (g, at, axes, id) =>
    mortar(
      g,
      `void main(){at=vec3(0.);
        vec3 p=position*vec3(${axes.map((x) => (x * 0.985).toFixed(4))})+vec3(${at.map((x) => x.toFixed(4))});
        gl_Position=projectionMatrix*viewMatrix*bug*part[${id}]*vec4(p,1.);}`,
    );
  for (const b of bodies) egg(ball, b.at, b.axes, b.part);
  halves.forEach((g, i) => egg(g, [0, 0, 0], shell, 1 + i));
  yield;

  // Legs and feelers: stones round a bent line.
  const bent = /* glsl */ `
    uniform vec4 joints[${4 * limbs}];
    vec3 bow(int i,float s,out vec3 way){
      vec3 a=joints[4*i].xyz,b=joints[4*i+1].xyz,c=joints[4*i+2].xyz,d=joints[4*i+3].xyz;
      float r=1.-s;
      way=normalize(r*r*(b-a)+2.*r*s*(c-b)+s*s*(d-c));
      return r*r*r*a+3.*r*r*s*b+3.*r*s*s*c+s*s*s*d;
    }
    float thick(int i,float s){return i>5?.05+.1*smoothstep(.84,.9,s)*smoothstep(1.06,.94,s):.25-.13*s-.03*bell((s-.64)*9.);}
  `;
  const poles = sticks();
  tiles(
    quad(poles, 6, [
      ['rod', 4],
      ['span', 2],
    ]),
    `${bent}
    attribute vec4 rod;
    attribute vec2 span;
    void main(){
      vec3 way;
      int i=int(rod.x+.5);
      vec3 p=bow(i,rod.y,way),side=normalize(cross(way,vec3(.13,.21,1.))),up=cross(side,way);
      float r=thick(i,rod.y);
      vec3 n=cos(rod.z)*side+sin(rod.z)*up;
      float key=fract(rod.x*.37+rod.y*7.1+rod.z*.53);
      dyeIt(rod.w,1.,key);
      mat3 m=mat3(bug);
      stoneAt((bug*vec4(p+n*r,1.)).xyz,m*way,m*n,vec2(span.x*(i>5?3.2:4.6),tau*r*span.y*1.06),key);
    }`,
  );
  const rod = new T.InstancedBufferGeometry(),
    tube = new T.CylinderGeometry(1, 1, 1, 8, 20, true);
  rod.index = tube.index;
  rod.setAttribute('position', tube.attributes.position);
  rod.instanceCount = limbs;
  mortar(
    rod,
    `${bent}void main(){vec3 way;at=vec3(0.);float s=position.y+.5;
      vec3 p=bow(gl_InstanceID,s,way),side=normalize(cross(way,vec3(.13,.21,1.))),up=cross(side,way);
      p+=(position.x*side+position.z*up)*thick(gl_InstanceID,s)*.93;
      gl_Position=projectionMatrix*viewMatrix*bug*vec4(p,1.);}`,
  );
  yield;

  // The leaf it walks on. Rows of stones follow the veins.
  const blade = 'float edgeOf(float y){return 6.7*pow(max(0.,1.-pow(abs(y)/13.3,2.4)),.62)-.35;}';
  u.shed = uniform(new T.Matrix4());
  const floor = quad();
  floor.instanceCount = 2 * cols * count + 6 * count;
  tiles(
    floor,
    /* glsl */ `
    ${blade}
    uniform vec4 stroll; // way, drift, height of the ladybird, age of the beat
    uniform mat4 shed; // the leaf falls away when it flies
    void main(){
      int id=gl_InstanceID,n=${2 * cols * count};
      bool rib=id>=n;
      int row=rib?(id-n)/6:id/${2 * cols},col=rib?(id-n)%6:(id%${2 * cols})/2;
      float side=(id&1)==0?1.:-1.,key=fract(float(id)*.61803);
      float half_=${((gap * count) / 2).toFixed(3)};
      float x,slope=0.,y=float(row)*${gap};
      if(rib)x=(float(col)-2.5)*.115;
      else{x=(float(col)+.5)*${gap}+.35;slope=.78-.05*x;y+=.78*x-.025*x*x;}
      float home=float(row)*${gap}-stroll.x;
      y+=mod(home+half_,2.*half_)-half_-float(row)*${gap};
      float vein=float(row%13);
      float d=min(vein,13.-vein);
      // Teeth along the edge of the leaf.
      float rim=edgeOf(y)+.5*fract((float(row)+3.)/13.);
      float size=rib?1.:step(x,rim);
      vec4 f=fieldAt(neuralA,field2,8,vec2(x*.5+9.*side,float(row)*.05+float(col)*.04));
      vec3 pale=dye[2];
      paint=mix(dye[1],dye[0],smoothstep(1.,5.,d+1.5*f.x))*(.62+.2*f.y+.16*chance(key));
      float mark=rib?1.-.35*abs(float(col)-2.5)/2.5:step(d,.5)*(1.-.09*x);
      mark=max(mark,rib?0.:.2*step(d,1.5));
      if(!rib&&x>rim-.36)mark=.7;
      paint=mix(paint,pale*.36,sat(mark));
      // Each beat sends light out along the veins.
      float run=x-9.*stroll.w;
      gleam=vec2(-.72+.6*mark,1.6*mark*exp(-1.4*run*run)*exp(-2.*stroll.w));
      vec3 p=vec3(rib?x:side*x,y,-.02*x*x-.55);
      p.z+=rib?.1-.03*sq(float(col)-2.5):.05*step(d,.5);
      vec2 s=(p.xy-vec2(stroll.y,.3))/(vec2(3.9,4.6)*(1.+.12*stroll.z));
      float under=smoothstep(1.25,.45,length(s))/(1.+.35*stroll.z);
      paint*=1.-.86*under;
      vec3 along=normalize(rib?vec3(0.,1.,0.):vec3(side,slope,-.04*x));
      vec3 up=normalize(vec3(.04*p.x,0.,1.));
      up=normalize(up-along*dot(up,along));
      float l=sqrt(1.+slope*slope);
      vec2 tile=rib?vec2(${gap},.113):vec2(${gap}*l,${gap}/l);
      p.z+=.03*(chance(key+.3)-.5);
      stoneAt((shed*vec4(p,1.)).xyz,mat3(shed)*along,mat3(shed)*up,tile*size,key);
    }`,
  );
  const ground = new T.PlaneGeometry(2, 26.4, 12, 60);
  const leafy = [
    w.scene.children.at(-1),
    mortar(
      ground,
      blade +
        'uniform mat4 shed;void main(){vec3 p=position;at=p;p.x*=max(0.,edgeOf(p.y));p.z=-.62-.02*p.x*p.x;gl_Position=projectionMatrix*viewMatrix*shed*vec4(p,1.);}',
    ),
  ];
  yield;

  // Flowers of stone stand round it.
  const beds = plant(rng, (i) => w.sample(1 + (i % 2))),
    head = bloom(),
    whole = new Float32Array((head.length / 8) * flowers * 9);
  for (let i = 0, at = 0; i < flowers; i++)
    for (let k = 0; k < head.length; k += 8, at += 9) {
      whole.set(head.subarray(k, k + 8), at);
      whole[at + 8] = i;
    }
  u.beds = uniform(beds.map((b) => new T.Vector4(...b.at)));
  u.tempers = uniform(beds.map((b) => new T.Vector4(b.hue, b.lean, 0.6, 0.4)));
  tiles(
    quad(whole, 9, [
      ['petal', 4],
      ['cutting', 4],
      ['who', 1],
    ]),
    flowerGLSL,
  );
  yield;

  // Hind wings of glass, folded away until it flies.
  const glass = yield* pane(rng),
    wings = tiles(
      quad(Float32Array.of(...glass, ...glass), 6, [
        ['leaf_', 3],
        ['look', 3],
      ]),
      /* glsl */ `
      attribute vec3 leaf_,look;
      uniform vec4 stroll,omen;
      uniform float unfold,flutter;
      void main(){
        float side=gl_InstanceID<${glass.length / 6}?-1.:1.,key=fract(float(gl_InstanceID)*.61803);
        dyeIt(look.z,1.,key);
        float r=leaf_.x/6.;
        float beat_=sin(flutter-1.1*r)*(.16+.3*r)*unfold+.3;
        float a=mix(-1.45,.24,unfold);
        vec2 q=turn(a)*(leaf_.xy*vec2(1.45,mix(.5,1.45,unfold)));
        float t=leaf_.z+a;
        vec3 p=vec3(side*(.35+q.x*cos(beat_)),1.5+q.y,1.75+q.x*sin(beat_)*.8);
        vec3 along=normalize(vec3(side*cos(t)*cos(beat_),sin(t),cos(t)*sin(beat_)));
        vec3 n=normalize(vec3(-side*sin(beat_),0.,cos(beat_)));
        n=normalize(n-along*dot(n,along));
        gleam.y=.25+.5*lightLevel.y;
        mat3 m=mat3(bug);
        stoneAt((bug*vec4(p,1.)).xyz,m*along,m*n,look.xy*1.45,key);
      }`,
      6,
      { transparent: true, depthWrite: false },
      `vec3 c=stoneLight();float line_=step(.5,gleam.x);
       gl_FragColor=vec4(c*1.25+paint*.12,mix(.5,.95,line_));`,
    );
  u.unfold = uniform(0);
  u.flutter = uniform(0);
  Object.assign(wings.material.uniforms, { unfold: u.unfold, flutter: u.flutter });
  yield;

  // The seven animals. Their stones are moved here, so that each can have its own ways.
  const spare = Math.floor(7 * rng()),
    cast = Object.values(beasts).filter((_, i) => i !== spare),
    crowd = [];
  for (const [i, one] of cast.entries()) {
    const s = yield* lay(one.shapes(), 0.044, rng),
      body = yield* swell(s);
    for (let k = 0; k < s.length; k += stride)
      crowd.push([i, ...s.subarray(k, k + stride), ...body[k / stride]]);
    yield;
  }
  const many = crowd.length,
    looks = new Float32Array(9 * many),
    spot = new T.InstancedBufferAttribute(new Float32Array(4 * many), 4).setUsage(T.DynamicDrawUsage);
  crowd.forEach(([i, , , , l, wide, tone, light, , , ...body], k) =>
    looks.set([i, l * fill, wide * fill, tone, light, (k * 0.0317) % 1, ...body], 9 * k),
  );
  const pack = block(looks, 9, [
    ['tag', 4],
    ['rest', 2],
    ['body', 3],
  ]);
  pack.setAttribute('now', spot);
  tiles(
    pack,
    /* glsl */ `
    attribute vec4 tag,now;
    attribute vec2 rest;
    attribute vec3 body;
    uniform vec4 frames[28];
    void main(){
      int i=4*int(tag.x+.5);
      vec4 a=frames[i],X=frames[i+1],Y=frames[i+2],n=frames[i+3];
      float grown=length(X.xyz),free=1.-X.w;
      vec3 p=a.xyz+X.xyz*now.x+Y.xyz*now.y;
      vec3 axes=vec3(${shell.map((x) => x.toFixed(2))});
      vec3 down=p/length(p/axes);
      vec3 up=normalize(mix(n.xyz,normalize(down/(axes*axes)),X.w));
      p=mix(p,down,X.w)+up*(.022+.012*now.w);
      // Out of its spot it is a full body with a back of its own.
      float thick=body.x*free*grown*${fill.toFixed(2)},back=sign(position.z);
      if(free<.01&&normal.z<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 along=cos(now.z)*X.xyz+sin(now.z)*Y.xyz;
      along=normalize(along-up*dot(along,up));
      vec3 over=cross(up,along);
      vec3 round_=normalize(up*back-free*1.1*(body.y*normalize(X.xyz)+body.z*normalize(Y.xyz)));
      if(back<0.)round_=normalize(round_);
      dyeIt(tag.w,rest.x,rest.y);
      paint*=1.12;
      gleam.y=.1+.5*Y.w*bell(3.*(now.y+.8-1.6*Y.w))+.12*free;
      mat4 m=bug*part[int(n.w+.5)];
      vec2 wide=tag.yz*grown;
      vec3 q=p+along*position.x*wide.x*.5+over*position.y*wide.y*.5+up*back*(thick+free*.008*now.w);
      at=(m*vec4(q,1.)).xyz;
      st=abs(normal.z)>.5?position.xy:abs(normal.x)>.5?position.yz:position.xz;
      cut=vec4(chance(rest.y),chance(rest.y+.37),abs(normal.z)>.5?wide:vec2(wide.x,max(.01,2.*thick)));
      vec3 face_=abs(normal.z)>.5?round_:normal.x*along+normal.y*over;
      if(abs(normal.z)<.5)paint*=.55;
      flatly=normalize(mat3(m)*(face_+.1*(chance(rest.y)-.5)*along));
      upward=normalize(mat3(m)*face_);
      slate(backAt(at,rest.y),rest.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
  );
  const picture = keepsake(w, tiles, quad);

  let bed = 0,
    waited = 9,
    called = 0,
    last = 0,
    flap = 0,
    wheel = 0;
  const opened = Array.from({ length: flowers }, () => 0.6);
  // Stone by stone from the edge in, the picture turns to its dark backs. On the
  // hit they come back from the middle, and the ladybird wears another coat:
  // the same one for the same passage. A passage that returns, or a grand one,
  // sends everybody on to the next picture.
  const dressed = coats.map((c) => c.map((x) => color(x))),
    first = coats.indexOf(wear);
  let turned = 0,
    spark = 0,
    back = -1,
    strain = 0,
    shake = 0,
    struck = 0,
    planned = false,
    coat = 0,
    on = false;
  const overturn = (dt) => {
    const f = w.foresight,
      calm = f.calm ? 0.3 : 1,
      coming = f.until < horizon;
    // Before the plan is renewed: the next moment may already be on the list.
    const hit = f.struck !== struck;
    struck = f.struck;
    if (hit && planned && turned > 0.25 * calm && back < 0) {
      back = 0;
      turned += spark;
      spark = 0;
      for (let i = 0; i < 4; i++) u.stone.value[stones.length + i].copy(dressed[coat][i]);
      for (let i = 0; i < 4; i++) tale.wave(spots[i].at);
      if (on && !still) tale.round();
    }
    if (coming) {
      coat = (first + 1 + f.pick('mosaic', 3)) % 4;
      on = f.times > 0 || f.grand;
    }
    planned = coming;
    // In a silence the edge turns too, and everything waits.
    let want = 0.55 * Math.max(f.pause[0], f.pause[1]);
    if (coming) want = Math.max(want, smooth(0, 0.94, 1 - f.until / horizon) * Math.min(1, f.force));
    if (back >= 0) {
      back += dt * 3.6;
      if (back > 2.8) {
        back = -1;
        turned = 0;
      }
    } else {
      turned += clamp(want * calm - turned, -1.2 * dt, 0.55 * dt);
      // Just before the hit the last bright stones in the middle go out too.
      const last = coming && !f.calm ? 0.27 * smooth(0.55, 0.15, f.until) : 0;
      spark += (last - spark) * Math.min(1, dt * 14);
    }
    // The last two seconds, strongest on the final frame.
    const near = coming && back < 0 ? clamp(1 - f.until / 2, 0, 1) ** 1.4 * Math.min(1, f.force) : 0;
    if (back >= 0) strain = Math.max(0, strain - 2.5 * dt);
    else strain += clamp(near * calm - strain, -1.5 * dt, 3 * dt);
    if (!f.calm) shake += dt * (6 + 20 * strain);
    u.turned.value.set(turned + spark, back, strain, f.calm ? 0 : shake);
  };
  w.simulations.push((dt) => {
    overturn(dt);
    const { punch } = w.meter.response,
      hit = Math.max(0, punch[0] - bed);
    bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
    waited += dt;
    const beat = hit > 0.12 && waited > (still ? 1.4 : 0.34);
    if (beat) waited = 0;
    const { y, z } = omen.value,
      rare = y >= 0 && z !== called;
    if (rare) called = z;
    tale.step(dt, { hit, beat, rare });
    const { spectrum } = u;
    opened.forEach((k, i) => {
      const want = 0.45 + 0.75 * spectrum.value[i % 12];
      opened[i] += (want - k) * Math.min(1, dt * (want > k ? 7 : 1.6));
    });
  });
  const p = [0, 0, 0],
    mood = { t: 0, hit: 0, look: 0, go: 0 },
    turn = new T.Matrix4(),
    shift = new T.Matrix4(),
    eye = new T.Vector3(),
    aside = new T.Vector3(),
    euler = new T.Euler();
  const unit = (v) => eye.fromArray(v).normalize().toArray();
  const turnTo = (v, matrix, place) => {
    eye.fromArray(v);
    if (place) eye.applyMatrix4(matrix);
    else eye.transformDirection(matrix);
    eye.toArray(v);
  };
  const bear = (id, side, open) => {
    // A wing case swings out and up on its corner, clear of head and back.
    euler.set(-0.62 * open, -0.42 * side * open, 1.2 * side * open, 'ZXY');
    const m = u.part.value[id];
    m.makeTranslation(side * (0.4 + 1.1 * open), 2.5 - 1.3 * open, 1.3 + 0.2 * open).multiply(
      turn.makeRotationFromEuler(euler),
    );
    m.multiply(shift.makeTranslation(-side * 0.4, -2.5, -1.3));
  };
  w.updates.push(() => {
    const t = w.time,
      dt = Math.max(0, Math.min(0.1, t - last)),
      { pose } = w.movement,
      { high, open } = tale;
    last = t;
    const drift = 0.35 * Math.sin(0.23 * tale.t + pose[4]) * (1 - high) + 0.5 * high * Math.sin(0.9 * tale.t);
    // In the air it leans back, so that we see its face and its coat at once.
    euler.set(
      -0.42 * high + 0.03 * Math.sin(2.1 * tale.t),
      0.03 * Math.sin(2.3 * tale.way) + 0.13 * high * Math.sin(0.8 * tale.t),
      0.09 * Math.sin(0.31 * tale.t + pose[5]),
      'ZXY',
    );
    const home = tale.act.name === 'home' ? smooth(3, 7, tale.age) : 1;
    u.bug.value
      .makeRotationFromEuler(euler)
      .setPosition(
        drift * home,
        0,
        0.05 + 0.04 * Math.sin(4.6 * tale.way) + 5 * high + 0.3 * high * Math.sin(1.7 * tale.t),
      );
    const gone = Math.max(0, tale.act.name === 'fly' ? tale.age - 2 : 0);
    euler.set(
      0.42 * Math.sin(1.1 * gone) * smooth(0, 1, gone),
      0.5 * Math.sin(0.9 * gone),
      0.3 * gone,
      'ZXY',
    );
    u.shed.value.makeRotationFromEuler(euler).setPosition(0, -1.2 * gone ** 1.7, -1.1 * gone ** 2);
    for (const one of leafy) one.visible = gone < 7;
    u.garden.value.set(tale.flown, high, 0, tale.beat);
    u.heavens.value.forEach((s, i) => {
      s.w = u.spectrum.value[i % 12];
      // The moon rises behind the wheel of animals.
      if (!i) {
        const k = tale.act.grand ? smooth(6, 9.5, tale.age) : 0;
        s.set(moonAt, mix(stars[0][1], 0.06, Math.max(k, high)), mix(stars[0][2], 0.21, k), s.w);
      }
    });
    u.tempers.value.forEach((v, i) => {
      v.z = opened[i];
      v.w = 0.35 + 0.9 * u.spectrum.value[i % 12];
    });
    // The head turns to look about.
    euler.set(
      0.05 * Math.sin(0.7 * tale.t),
      0.1 * Math.sin(0.5 * tale.t + 1),
      0.13 * Math.sin(0.43 * tale.t),
      'ZXY',
    );
    u.part.value[3]
      .makeTranslation(0, 3, 0.4)
      .multiply(turn.makeRotationFromEuler(euler))
      .multiply(shift.makeTranslation(0, -3, -0.4));
    bear(1, -1, open);
    bear(2, 1, open);
    // A slow, heavy beat: the bright wings pass each spot twice in one beat,
    // and more than three passes a second would flicker.
    flap += dt * 6.5;
    u.flutter.value = flap;
    u.unfold.value = smooth(0.35, 1, open);
    wings.visible = open > 0.3;
    legs(u.joints.value, tale.way, smooth(0, 0.5, high), tale.t);
    u.stroll.value.set(tale.way, drift, 5 * high, tale.lit);
    tale.waves.forEach((v, i) => u.waves.value[i].fromArray(v));

    tale.close = picture.near(w.camera.aspect);
    const { T: at, D, R, U, W } = tale.camera(),
      m = u.bug.value;
    const target = eye.fromArray(at).applyMatrix4(m).toArray();
    const seen = (v) =>
        eye
          .fromArray(v)
          .transformDirection(m)
          .toArray()
          .map((x, i) => mix(v[i], x, W)),
      dir = seen(D),
      above = seen(U);
    w.camera.up.fromArray(above).normalize();
    w.view(
      target.map((x, i) => x + R * dir[i]),
      target,
      42,
      R < 4 ? 1 : mix(1.2, 1.45, smooth(4, 9, R)),
    );

    // Feet down for whoever is looking.
    shift.copy(m).invert();
    const facing = eye.fromArray(dir).transformDirection(shift).toArray(),
      upright = eye.fromArray(above).transformDirection(shift).toArray(),
      right = eye.fromArray(upright).cross(aside.fromArray(facing)).normalize().toArray();
    // The wheel lies down round it for a while, so that they pass before us one by one.
    const lying = tale.act.grand ? smooth(11, 12.6, tale.age) * smooth(17.4, 15.8, tale.age) : 0;
    wheel += dt * (0.24 + 0.5 * lying);
    for (const b of tale.beasts) {
      const s = tale.stand(b, upright, dt, facing),
        f = u.frames.value;
      let side = s.spot > 0 && s.spot < 7 ? (s.at[0] < 0 ? 1 : 2) : s.spot === 7 ? 3 : 0;
      // The grand way: all seven come out and ride round the ladybird in a wheel.
      const k = tale.act.grand ? smooth(6 + 0.32 * b.i, 8.6 + 0.32 * b.i, tale.age) : 0;
      if (k) {
        const a = wheel + (b.i / 7) * TAU,
          x = 8.4 * Math.cos(a),
          round = Math.sin(a),
          y = mix(5 * round, 2.1 * round + 0.2, lying),
          before = 2 - 6.5 * round * lying,
          joint = u.part.value[side],
          grow = Math.hypot(...s.X);
        turnTo(s.at, joint, true);
        for (const v of [s.X, s.Y]) turnTo(v, joint, false);
        const size = mix(grow, 2.35, k),
          [X, Y] = tale.facing(
            unit(s.X),
            unit(s.Y),
            upright,
            facing,
            smooth(0, 0.4, k),
            0.7 * Math.sin(1.1 * tale.t + b.i),
          );
        s.at = s.at.map(
          (v, i) =>
            mix(v, 1.4 * (i === 2) + x * right[i] + y * upright[i] + before * facing[i], k) +
            3 * Math.sin(Math.PI * k) * facing[i],
        );
        s.X = X.map((v) => v * size);
        s.Y = Y.map((v) => v * size);
        s.n = eye.fromArray(X).cross(aside.fromArray(Y)).toArray();
        s.flat *= 1 - smooth(0, 0.12, k);
        s.go = Math.max(s.go, k);
        s.spot = -1;
        s.lift = 1;
        side = 0;
      }
      f[4 * b.i].set(...s.at, s.lift);
      // The small ladybird waits under the picture of the big one.
      if (b.i === tale.pet && tale.act.name === 'home')
        s.X = s.X.map((v) => v * smooth(0.5, 0, tale.stone) + 1e-5);
      f[4 * b.i + 1].set(...s.X, s.flat);
      f[4 * b.i + 2].set(...s.Y, b.hit);
      f[4 * b.i + 3].set(...s.n, side);
      u.airborne.value[b.i].set(...s.over, k ? 0 : Math.min(1, 2 * s.lift));
      b.stand = s;
    }
    picture.update(tale);
    tale.fresh = false;
    cover.fill(0);
    const now = spot.array;
    for (let k = 0; k < many; k++) {
      const [i, x, y, a, , , , , joint, up] = crowd[k],
        b = tale.beasts[i],
        s = b.stand;
      p[0] = x;
      p[1] = y;
      p[2] = a;
      mood.t = tale.t + b.phase;
      mood.hit = b.hit;
      mood.look = b.look;
      mood.go = Math.max(s.go, b.to === 7 ? 0.75 * high : 0);
      cast[i].pose(p, joint, mood);
      const j = 4 * k,
        px = p[0] * fill,
        py = p[1] * fill;
      now[j] = px;
      now[j + 1] = py;
      now[j + 2] = p[2];
      now[j + 3] = up;
      if (s.spot < 0 || s.spot > 6) continue;
      // Tell the ground where this stone lies.
      const c = Math.cos(b.spin),
        d = Math.sin(b.spin),
        cx = ((c * px - d * py) / (2 * inner) + 0.5) * cells - 0.5,
        cy = ((d * px + c * py) / (2 * inner) + 0.5) * cells - 0.5,
        x0 = Math.round(cx),
        y0 = Math.round(cy);
      for (let v = Math.max(0, y0 - 1); v <= Math.min(cells - 1, y0 + 1); v++)
        for (let h = Math.max(0, x0 - 1); h <= Math.min(cells - 1, x0 + 1); h++)
          cover[(s.spot * cells + v) * cells + h] = 255;
    }
    covered.needsUpdate = true;
    spot.needsUpdate = true;
  });
  const { dispose } = w;
  w.dispose = () => {
    covered.dispose();
    dispose?.call(w);
  };
  w.hero = () => {
    const { R, T: at } = tale.camera(),
      m = u.bug.value;
    return R > 8 && R < 16
      ? { at: eye.set(0, 0, 0.6).applyMatrix4(m).toArray(), radius: 3.6, turn: 0 }
      : R < 3.2
        ? { at: eye.fromArray(at).applyMatrix4(m).toArray(), radius: inner, turn: 0 }
        : null;
  };
  return w;
});
