import * as T from 'three';
import { uniform, color, shader, noCull } from '../world.js';
import { mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, backdrop, stageGLSL } from './stage.js';
import { omens } from './dream.js';
import { lay, stride } from './mosaic-lay.js';
import { beasts, stones } from './mosaic-beasts.js';
import { bodies, carapace, coat, front, inner, limbs, pane, shell, sticks, width } from './mosaic-bug.js';
import { Tale, legs } from './mosaic-tale.js';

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
const count = 160,
  cols = 40,
  gap = 0.17,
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

// We look at an animal laid in stone on a floor of night, and it looks back. Then we
// step away, and the floor was a spot on a ladybird.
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
  const omen = omens(w, { rest: 70, first: 34, rise: 1, hold: 12, fall: 1 });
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
  backdrop(
    w,
    /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      // Far below the leaf: a garden at night, out of focus.
      vec3 c=mix(dye[0]*.1,dye[1]*.28,smoothstep(-1.,.6,ray.z))*(.6+.5*noise(3.*ray.xy+salt));
      vec2 p=xy*1.5+.02*swift;
      for(int i=0;i<3;i++){
        vec2 q=p*(1.+.55*float(i))+float(i)*7.3,cell=floor(q);
        vec4 f=texelFetch(neuralA,fieldCell(field1,int(mod(cell.x*37.+cell.y*101.+float(i)*13.,2048.))),0);
        float r=.2+.1*f.z,d=length(fract(q)-.5-.16*f.xy);
        c+=mix(dye[1],dye[2],sat(.5+f.w))*smoothstep(r,r*.86,d)*(.05+.05*smoothstep(r*.6,r,d))*(.5+lightBand(i*4));
      }
      return c;
    }
  `,
  );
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
  const floor = quad();
  floor.instanceCount = 2 * cols * count + 6 * count;
  tiles(
    floor,
    /* glsl */ `
    ${blade}
    uniform vec4 stroll; // way, drift, height of the ladybird, age of the beat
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
      float vein=float(row%20);
      float d=min(vein,20.-vein);
      int block=row/20;
      // Teeth along the edge of the leaf.
      float rim=edgeOf(y)+.5*fract((float(row)+4.)/20.);
      float size=rib?1.:step(x,rim);
      vec4 f=fieldAt(neuralA,field2,8,vec2(x*.5+9.*side,float(row)*.05+float(col)*.04));
      vec3 pale=dye[2];
      paint=mix(dye[1],dye[0],smoothstep(1.,8.,d+2.*f.x))*(.7+.35*f.y+.35*chance(key));
      float mark=rib?1.-.35*abs(float(col)-2.5)/2.5:step(d,.5)*(1.-.09*x);
      mark=max(mark,rib?0.:.45*step(d,1.5));
      if(!rib&&x>rim-.36)mark=.7;
      paint=mix(paint,pale*.62,sat(mark));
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
      stoneAt(p,along,up,tile*size,key);
    }`,
  );
  const ground = new T.PlaneGeometry(2, 26.4, 12, 60);
  mortar(
    ground,
    blade +
      'void main(){vec3 p=position;at=p;p.x*=max(0.,edgeOf(p.y));p.z=-.62-.02*p.x*p.x;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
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
    const s = yield* lay(one.shapes(), 0.044, rng);
    for (let k = 0; k < s.length; k += stride) crowd.push([i, ...s.subarray(k, k + stride)]);
    yield;
  }
  const many = crowd.length,
    looks = new Float32Array(6 * many),
    spot = new T.InstancedBufferAttribute(new Float32Array(4 * many), 4).setUsage(T.DynamicDrawUsage);
  crowd.forEach(([i, , , , l, wide, tone, light], k) =>
    looks.set([i, l * fill, wide * fill, tone, light, (k * 0.0317) % 1], 6 * k),
  );
  const pack = quad(looks, 6, [
    ['tag', 4],
    ['rest', 2],
  ]);
  pack.setAttribute('now', spot);
  tiles(
    pack,
    /* glsl */ `
    attribute vec4 tag,now;
    attribute vec2 rest;
    uniform vec4 frames[28];
    void main(){
      int i=4*int(tag.x+.5);
      vec4 a=frames[i],X=frames[i+1],Y=frames[i+2],n=frames[i+3];
      vec3 p=a.xyz+X.xyz*now.x+Y.xyz*now.y;
      vec3 axes=vec3(${shell.map((x) => x.toFixed(2))});
      vec3 down=p/length(p/axes);
      vec3 up=normalize(mix(n.xyz,normalize(down/(axes*axes)),X.w));
      p=mix(p+n.xyz*a.w,down,X.w)+up*(.022+.012*now.w);
      float grown=length(X.xyz);
      vec3 along=cos(now.z)*X.xyz+sin(now.z)*Y.xyz;
      along=normalize(along-up*dot(along,up));
      dyeIt(tag.w,rest.x,rest.y);
      paint*=1.12;
      gleam.y=.1+.5*Y.w*bell(3.*(now.y+.8-1.6*Y.w));
      mat4 m=bug*part[int(n.w+.5)];
      stoneAt((m*vec4(p,1.)).xyz,mat3(m)*along,mat3(m)*up,tag.yz*grown,rest.y);
    }`,
  );

  let bed = 0,
    waited = 9,
    called = 0,
    last = 0,
    flap = 0;
  w.simulations.push((dt) => {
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
  });
  const p = [0, 0, 0],
    mood = { t: 0, hit: 0, look: 0, go: 0 },
    turn = new T.Matrix4(),
    shift = new T.Matrix4(),
    eye = new T.Vector3(),
    euler = new T.Euler();
  const bear = (id, side, open) => {
    // A wing case swings out and up on its corner.
    euler.set(-0.78 * open, -0.3 * side * open, 0.95 * side * open, 'ZXY');
    const m = u.part.value[id];
    m.makeTranslation(side * 0.4, 2.5, 1.3).multiply(turn.makeRotationFromEuler(euler));
    m.multiply(shift.makeTranslation(-side * 0.4, -2.5, -1.3));
  };
  w.updates.push(() => {
    const t = w.time,
      dt = Math.max(0, Math.min(0.1, t - last)),
      { pose } = w.movement,
      { high, open } = tale;
    last = t;
    const drift = 0.35 * Math.sin(0.23 * tale.t + pose[4]) + 0.3 * high * Math.sin(0.9 * tale.t);
    euler.set(
      0.1 * high + 0.03 * Math.sin(2.1 * tale.t),
      0.03 * Math.sin(2.3 * tale.way) + 0.16 * high * Math.sin(0.8 * tale.t),
      0.09 * Math.sin(0.31 * tale.t + pose[5]),
      'ZXY',
    );
    u.bug.value
      .makeRotationFromEuler(euler)
      .setPosition(drift, 0, 0.05 + 0.04 * Math.sin(4.6 * tale.way) + 5 * high);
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
    flap += dt * 17;
    u.flutter.value = flap;
    u.unfold.value = smooth(0.35, 1, open);
    wings.visible = open > 0.3;
    legs(u.joints.value, tale.way, smooth(0, 0.5, high), tale.t);
    u.stroll.value.set(tale.way, drift, 5 * high, tale.lit);
    tale.waves.forEach((v, i) => u.waves.value[i].fromArray(v));

    const { T: at, D, R, U } = tale.camera(),
      m = u.bug.value;
    const target = eye.fromArray(at).applyMatrix4(m).toArray();
    const dir = eye.fromArray(D).transformDirection(m).toArray();
    w.camera.up.fromArray(U).transformDirection(m);
    w.view(
      target.map((x, i) => x + R * dir[i]),
      target,
      42,
      R < 4 ? 1 : mix(1.2, 1.45, smooth(4, 9, R)),
    );

    // Feet down for whoever is looking.
    for (const b of tale.beasts) {
      const s = tale.stand(b, U, dt),
        f = u.frames.value,
        side = s.spot > 0 && s.spot < 7 ? (s.at[0] < 0 ? 1 : 2) : s.spot === 7 ? 3 : 0;
      f[4 * b.i].set(...s.at, s.lift);
      f[4 * b.i + 1].set(...s.X, s.flat);
      f[4 * b.i + 2].set(...s.Y, b.hit);
      f[4 * b.i + 3].set(...s.n, side);
      u.airborne.value[b.i].set(...s.at, Math.min(1, 2 * s.lift));
      b.stand = s;
    }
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
  w.dispose = () => covered.dispose();
  w.hero = () => {
    const { R, T: at } = tale.camera(),
      m = u.bug.value;
    return R > 8
      ? { at: eye.set(0, 0, 0.6).applyMatrix4(m).toArray(), radius: 3.6, turn: 0 }
      : R < 3.2
        ? { at: eye.fromArray(at).applyMatrix4(m).toArray(), radius: inner, turn: 0 }
        : null;
  };
  return w;
});
