import * as T from 'three';
import { uniform, color, shader, noCull } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, backdrop, stageGLSL } from './stage.js';
import { stones } from './mosaic-beasts.js';
import { bodies, carapace, front, limbs, shell, spots, sticks, width } from './mosaic-bug.js';
import { legs } from './mosaic-tale.js';
import { bloom, flowerGLSL, flowers, heavens, nightGLSL, plant, turnedGLSL } from './mosaic-garden.js';
import { horizon } from './foresight.js';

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
  gap = 0.26;

const tileGLSL = /* glsl */ `
uniform vec3 stone[19];
uniform vec4 waves[4];
uniform mat4 bug,part[4];
uniform vec2 inlay; // open area of the rosette and its angle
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
    vec3 edge=over*cos(turn_)+n*sin(turn_);
    at=p+along*q.x*size.x*.5+edge*q.y*size.y*.5;
    flatly=normalize(cross(along,edge));
    if(back>.5)flatly=-flatly;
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

// A single glazed ladybird crosses a leaf. Its seven dark spots are
// windows onto one rosette that widens across both wing cases on a swell.
export const mosaic = gradual(function* (models, seed) {
  const w = studio(models, seed, 'mosaic', { bloom: 0.1, exposure: 1 });
  const u = w.uniforms,
    { rng, design } = w,
    pick = (list, k) => list[Math.floor(3 * list.length * Math.abs(0.35 * design[k] + rng())) % list.length];
  const wear = pick(coats, 10),
    leaf = pick(leaves, 7);
  w.palette([leaf[0], leaf[1], leaf[2]]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  u.stone = uniform([...stones, ...wear, ...nights].map((c) => color(c)));
  u.waves = uniform(Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 9)));
  u.bug = uniform(new T.Matrix4());
  u.part = uniform(Array.from({ length: 4 }, () => new T.Matrix4()));
  u.inlay = uniform(new T.Vector2());
  u.stroll = uniform(new T.Vector4());
  u.joints = uniform(Array.from({ length: 4 * limbs }, () => new T.Vector4()));
  const moonAt = design[4] > 0 ? -0.25 : 0.25,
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
    void main(){
      float key=kind.y,wide=looks.x,tall=looks.y;
      vec3 p=place;
      dyeIt(looks.z,looks.w,key);
      vec4 f=fieldAt(neuralA,field1,16,place.xy*1.9+salt);
      paint*=1.+.3*f.x;
      // Strike a spot and the ring passes into its neighbours.
      float rise=0.;
      for(int i=0;i<4;i++){
        float x=length(p-waves[i].xyz)-3.4*waves[i].w-.5;
        rise+=exp(-22.*x*x)*exp(-1.5*waves[i].w);
      }
      gleam.y=.9*rise+.35*lightLevel.z*step(.96,chance(key+.51));
      p+=face*.09*rise;
      vec3 n=normalize(face+.35*rise*(chance(key+.9)-.5)*along);
      // All seven windows sample the same design in shell coordinates.
      // A larger aperture exposes the intervening stones on a crescendo.
      if(kind.x>.5&&kind.x<2.5){
        vec2 q=p.xy*vec2(.31,.28);
        float r=length(q),theta=atan(q.y,q.x)+inlay.y;
        float lobe=.5+.5*cos(7.*theta-3.*r+.25*f.y);
        float band=.5+.5*cos(26.*r-5.*lobe+.45*f.z);
        vec3 enamel=mix(vec3(.014,.018,.15),vec3(.38,.025,.51),lobe);
        enamel=mix(enamel,vec3(.03,.69,.82),band*band);
        enamel=mix(enamel,vec3(1.,.62,.11),smoothstep(.94,1.,band)*.7);
        float aperture=spot.x>-.5?1.:smoothstep(.5,.97,inlay.x)*(.28+.58*lobe);
        paint=mix(paint,enamel*(.72+.34*f.x+.26*rise),aperture);
        gleam.y+=aperture*(.12+.27*band+.43*lightLevel.y);
      }
      paint*=.42+.58*smoothstep(-.3,1.5,place.z);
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

  let bed = 0,
    spot = 0,
    waited = 9,
    t = 0,
    travel = 0,
    reveal = 0;
  function wave(at) {
    const ring = u.waves.value.pop();
    ring.set(...at, 0);
    u.waves.value.unshift(ring);
  }
  const opened = Array.from({ length: flowers }, () => 0.6);
  // Strong passages turn the glazed stones over, exposing a new coat.
  const dressed = coats.map((c) => c.map((x) => color(x))),
    first = coats.indexOf(wear);
  let turned = 0,
    spark = 0,
    back = -1,
    strain = 0,
    shake = 0,
    struck = 0,
    planned = false,
    coat = 0;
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
      for (let i = 0; i < 4; i++) wave(spots[(spot + 2 * i) % spots.length].at);
    }
    if (coming) {
      coat = (first + 1 + f.pick('mosaic', 3)) % 4;
    }
    planned = coming;
    // In a silence the edge turns too, and everything waits.
    let want = 0.1 * Math.max(f.pause[0], f.pause[1]);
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
    const active = w.musicActivity ?? 1,
      { punch } = w.meter.response,
      hit = active * Math.max(0, punch[0] - bed),
      step = dt * (still ? 0.36 : 1) * (0.14 + 0.86 * active);
    bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
    t += step;
    travel += step * (0.48 + 0.65 * w.meter.drive);
    waited += dt;
    for (const ring of u.waves.value) ring.w += dt;
    if (hit > 0.13 && waited > (still ? 1.4 : 0.46)) {
      waited = 0;
      wave(spots[spot].at);
      spot = (spot + 3) % spots.length;
    }
    const want = active * clamp(1.27 * w.meter.drive + hit + w.foresight.signal[1]);
    reveal += (want - reveal) * -Math.expm1(-dt * (want > reveal ? 2.2 : 0.78));
    const { spectrum } = u;
    opened.forEach((k, i) => {
      const want = 0.45 + 0.75 * spectrum.value[i % 12];
      opened[i] += (want - k) * Math.min(1, dt * (want > k ? 7 : 1.6));
    });
  });
  const eye = new T.Vector3(),
    turn = new T.Matrix4(),
    shift = new T.Matrix4(),
    euler = new T.Euler();
  w.updates.push(() => {
    const drift = 0.22 * Math.sin(0.27 * t + design[4]),
      heave = 0.03 * Math.sin(4.6 * travel);
    u.bug.value.makeTranslation(drift, 0, 0.05 + heave);
    u.inlay.value.set(reveal, 0.065 * t + 0.1 * w.movement.pose[6]);
    u.garden.value.set(travel, 0, reveal, waited);
    u.heavens.value.forEach((s, i) => (s.w = u.spectrum.value[i % 12]));
    u.tempers.value.forEach((v, i) => {
      v.z = opened[i];
      v.w = 0.35 + 0.9 * u.spectrum.value[i % 12];
    });
    euler.set(0.025 * Math.sin(0.7 * t), 0, 0.08 * Math.sin(0.43 * t), 'ZXY');
    u.part.value[3]
      .makeTranslation(0, 3, 0.4)
      .multiply(turn.makeRotationFromEuler(euler))
      .multiply(shift.makeTranslation(0, -3, -0.4));
    legs(u.joints.value, travel, 0, t);
    // Feet land on the curved surface of the leaf as the body sways.
    for (let i = 0; i < 6; i++) {
      const knee = u.joints.value[4 * i + 2],
        foot = u.joints.value[4 * i + 3];
      knee.x -= 0.67 * drift;
      foot.x -= drift;
      foot.z -= 0.02 * (foot.x + drift) ** 2 + heave + 0.05;
    }
    u.stroll.value.set(travel, drift, 0, waited);
    w.view([2.4, 5.2, 16.6], [0, 0.62, 0.65], 40, 1.2);
  });
  w.hero = () => ({ at: eye.set(0, 0, 0.6).applyMatrix4(u.bug.value).toArray(), radius: 3.6, turn: 0 });
  return w;
});
