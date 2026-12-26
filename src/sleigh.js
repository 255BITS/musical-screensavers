import * as T from 'three';
import { gold, brass, lit, velvet, snow, star, parcel, CANDLE, RIGHT } from './craft.js';
import { clamp, mix, smooth, random, TAU } from './random.js';
import { additive, billboards, noCull, shader, uniform } from './world.js';
import { fieldsGLSL } from './neural.js';
import { accents } from './shaders.js';
import { fuse, reindeer, troupe } from './reindeer.js';

const { sin, cos, exp, floor, hypot, atan2 } = Math;
const size = 1.42; // of a reindeer
const animals = 4; // Rudolph and three more in single file, so that no antlers cross
const gap = 2.08;
const hitch = 7.95; // from Rudolph back to the sleigh
const steps = 512; // of the flight, held in one row of a texture
const early = 6; // seconds of the path before a flight begins

// Father Christmas, seen from the lake: a hat, a beard, a waving mitten.
function driver(b) {
  const red = velvet(0xc4122a),
    fur = snow,
    skin = 0xf0a878;
  b.ball(red, 0, 0.2, 0, 0.3, 0.36, 0.3, [0, 0, -0.12], 18);
  b.ball(fur, 0.02, -0.03, 0, 0.32, 0.075, 0.31, null, 16);
  b.ring(0x2a1720, 0, 0.12, 0, 0.292, 0.035, [RIGHT, 0, 0], 24);
  b.ball(gold, 0.29, 0.12, 0, 0.045, 0.055, 0.055);
  b.ball(skin, 0.06, 0.64, 0, 0.155, 0.165, 0.155, null, 16);
  b.ball(0xe06a52, 0.215, 0.64, 0, 0.036);
  for (const side of [-1, 1]) {
    b.ball(0x1a1014, 0.187, 0.695, side * 0.055, 0.017);
    b.ball(fur, 0.19, 0.6, side * 0.052, 0.06, 0.034, 0.062, [0, 0, 0.2]);
    b.ball(red, 0.05, 0.36, side * 0.22, 0.12, 0.13, 0.11);
  }
  b.ball(fur, 0.13, 0.53, 0, 0.125, 0.15, 0.145, null, 14);
  b.ball(fur, 0.175, 0.42, 0, 0.085, 0.12, 0.1, null, 12);
  b.ball(fur, 0.02, 0.76, 0, 0.172, 0.05, 0.172, null, 16);
  b.cyl(red, -0.03, 0.88, 0, 0.15, 0.25, [0, 0, 0.3], 16, 0.55);
  b.cyl(red, -0.12, 1.01, 0, 0.085, 0.2, [0, 0, 0.95], 14, 0.3);
  b.ball(fur, -0.23, 1.04, 0, 0.06);
  // One hand holds the reins, the other greets the village.
  b.rod(red, [0.05, 0.36, 0.24], [0.36, 0.22, 0.15], 0.085, 10, 0.8);
  b.ball(fur, 0.36, 0.22, 0.15, 0.072);
  b.ball(0x173a2c, 0.42, 0.21, 0.13, 0.068);
  b.rod(red, [0.05, 0.4, -0.24], [0.14, 0.72, -0.42], 0.085, 10, 0.8);
  b.ball(fur, 0.14, 0.72, -0.42, 0.072);
  b.ball(0x173a2c, 0.155, 0.81, -0.45, 0.075);
}

function carriage(b) {
  const paint = velvet(0xa80f22);
  const curve = (points, n = 40) =>
    new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0)))
      .getPoints(n)
      .map((p) => [p.x, p.y]);
  const rim = curve([
    [-1.02, 0.46],
    [-0.93, 0.52],
    [-0.78, 0.4],
    [-0.62, 0.13],
    [-0.2, 0.02],
    [0.25, -0.02],
    [0.58, 0.1],
    [0.8, 0.33],
    [1, 0.4],
    [1.08, 0.25],
  ]);
  const hull = curve(
    [
      [1.02, 0.2],
      [0.94, -0.14],
      [0.7, -0.36],
      [0.2, -0.43],
      [-0.4, -0.42],
      [-0.78, -0.24],
      [-0.96, 0.1],
    ],
    24
  );
  for (const side of [-1, 1]) {
    b.polygon(paint, [...rim, ...hull], side * 0.4, 0.05, 0.012);
    const edge = rim.map(([x, y]) => [x, y, side * 0.4]);
    b.curve(gold, edge, 0.032, false, 60, 7);
    b.curve(
      gold,
      hull.map(([x, y]) => [x * 0.94, y * 0.86, side * 0.437]),
      0.014,
      false,
      40,
      5
    );
    for (let k = 0; k < 3; k++) star(b, -0.45 + 0.42 * k, -0.18, side * 0.44, 0.085, gold, false);
    b.curve(
      gold,
      [
        [-1.05, -0.76, 0],
        [-0.6, -0.79, 0],
        [0.4, -0.79, 0],
        [0.95, -0.74, 0],
        [1.27, -0.5, 0],
        [1.24, -0.26, 0],
        [1.08, -0.25, 0],
        [1.1, -0.38, 0],
      ].map(([x, y]) => [x, y, side * 0.36]),
      0.036,
      false,
      56,
      7
    );
    for (const x of [-0.55, 0.42]) {
      b.rod(brass, [x, -0.77, side * 0.36], [x - 0.1, -0.4, side * 0.33], 0.026, 7);
      b.rod(brass, [x, -0.77, side * 0.36], [x + 0.12, -0.4, side * 0.33], 0.026, 7);
    }
    for (let k = 0; k <= 12; k++) {
      const [x, y] = rim[floor(3 + 2.6 * k)];
      b.ball(lit(k % 2 ? 0xffc35c : 0xffe3a0, 3.4), x, y + 0.035, side * 0.42, 0.024, 0.024, 0.024, null, 6);
    }
  }
  // The floor and the ends close the two sides into a box.
  for (let i = 1; i < hull.length; i++) {
    const [a, c] = hull[i - 1],
      [x, y] = hull[i];
    b.box(paint, (a + x) / 2, (c + y) / 2, 0, hypot(a - x, c - y) * 1.15, 0.04, 0.8, [
      0,
      0,
      atan2(c - y, a - x),
    ]);
  }
  for (const [x, y, w, a] of [
    [1.02, 0.3, 0.26, 1.4],
    [-0.95, 0.28, 0.42, 1.95],
  ])
    b.box(paint, x, y, 0, w, 0.045, 0.8, [0, 0, a]);
  b.soft(velvet(0x6d0b1a), 0.12, -0.02, 0, 0.42, 0.16, 0.74);
  b.at(0.12, 0.13, 0, null, driver);
  // The sack is behind him, open and far too full.
  const sack = 0x8a5a34;
  b.ball(sack, -0.5, 0.13, 0, 0.34, 0.42, 0.36, null, 18);
  b.ring(gold, -0.5, 0.42, 0, 0.22, 0.03, [RIGHT, 0, 0], 20);
  b.ball(sack, -0.5, 0.5, 0, 0.27, 0.1, 0.27, null, 14);
  const wraps = [0xd31a34, 0x147a5c, 0x1f4da0, 0xf3dfb0, 0x8e2a86];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4,
      r = k ? 0.17 : 0;
    parcel(
      b,
      -0.5 + r * cos(a),
      0.49 + 0.05 * (k % 3),
      r * sin(a),
      0.2,
      0.2,
      0.18,
      wraps[k % 5],
      k % 2 ? gold : snow,
      a
    );
  }
  b.rod(brass, [1.0, 0.36, 0], [1.08, 0.62, 0], 0.02, 6);
  b.ball(lit(CANDLE, 5), 1.08, 0.66, 0, 0.07, 0.085, 0.07);
}

// A parcel that floats down under a paper lantern.
function drop(b) {
  parcel(b, 0, 0, 0, 0.44, 0.36, 0.44, 0xffffff, gold, 0.3);
  for (const [x, z] of [
    [-0.13, -0.13],
    [0.13, -0.13],
    [0.13, 0.13],
    [-0.13, 0.13],
  ])
    b.rod(gold, [x, 0.38, z], [x * 1.35, 0.74, z * 1.35], 0.008, 4);
  b.ball(lit(0xffa94e, 1.9), 0, 0.98, 0, 0.27, 0.32, 0.27, null, 16);
  b.cyl(lit(0xffd48a, 3), 0, 0.74, 0, 0.17, 0.06, null, 14);
}

const wakeVertex = /* glsl */ `
${fieldsGLSL}
${accents}
uniform sampler2D flight;
uniform int veilRow;
uniform vec4 lap;
uniform float clock,dive;
uniform vec4 sound;
varying vec4 sheet;
varying vec2 fade;
void main(){
  float u=position.x*${steps - 2}.;
  int i=int(u);
  vec4 a=texelFetch(flight,ivec2(i,0),0),b=texelFetch(flight,ivec2(i+1,0),0);
  vec4 q=mix(a,b,u-float(i));
  float age=lap.x-u*lap.y;
  float far=distance(q.xyz,cameraPosition);
  vec4 whim=texelFetch(neuralA,fieldCell(veilRow,7),0);
  float w=q.w*.34;
  vec4 fold=vec4(sin(w+.31*clock+whim.x*3.),sin(1.7*w-.23*clock+whim.y*3.),cos(.8*w+.19*clock+whim.z*3.),sin(2.3*w+.27*clock+whim.w*3.))*.62;
  float open=1.-exp(-max(0.,age)*.62);
  float v=position.y;
  float tall=(.9+.15*far)*open*(1.+.34*fold.x+.12*sound.x);
  vec3 p=q.xyz;
  // It opens behind the runners and then hangs, folds and drifts.
  p.y+=.1+v*tall+.6*open*fold.y;
  p.x+=(.36*fold.w+.4*sin(q.w*.8+.4*clock))*open*(1.-.4*v)*min(3.,far*.06);
  p.z+=(.6*fold.z+.5*cos(q.w*.6-.3*clock))*open*min(3.,far*.06);
  // No longer than its flight, and gone from the near water first.
  fade.x=smoothstep(.02,.5,age)*exp(-max(0.,age-7.)*.12)*lap.w*smoothstep(4.,13.,far);
  fade.x*=smoothstep(lap.z,lap.z+2.5,q.w)*(1.-smoothstep(dive-3.,dive-.4,q.w));
  fade.y=age;
  sheet=vec4(q.w,v,fold.x,far);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const wakeFragment = /* glsl */ `
${fieldsGLSL}
${accents}
uniform int veilRow;
uniform float clock;
uniform vec4 sound;
varying vec4 sheet;
varying vec2 fade;
void main(){
  if(fade.x<.003)discard;
  float s=sheet.x,v=sheet.y;
  float fine=clamp(20./sheet.w,.25,1.6);
  vec4 ray=fieldAt(neuralB,veilRow,8,vec2(s*2.7*fine-.35*clock,2.+.1*clock));
  vec4 slow=fieldAt(neuralA,veilRow,8,vec2(s*.6+.12*clock,4.));
  float column=clamp(.5+.36*ray.x+.3*ray.w,0.,1.);
  float reach=.5+.42*column+.16*slow.z;
  // A broad, uneven lower edge keeps the moving curtain translucent.
  float body=exp(-v*v*3.1/(reach*reach));
  float band=(v-.105-.035*slow.x-.017*sheet.z)*10.;
  float hem=exp(-band*band);
  float fringe=smoothstep(0.,.12+.042*slow.y,v)*(1.-smoothstep(.55+.12*slow.w,1.,v));
  vec3 green=vec3(.05,.95,.5),teal=vec3(.03,.5,.78),violet=vec3(.42,.12,.86);
  vec3 c=mix(green,teal,smoothstep(.12,.5,v+.12*slow.x));
  c=mix(c,violet,smoothstep(.38,.85,v+.14*slow.y));
  c*=body*(.3+.9*column);
  c+=vec3(.55,1.,.72)*hem*(.19+.46*column);
  // Gold where the runners have just been.
  c+=vec3(1.,.62,.2)*exp(-fade.y*1.7)*exp(-v*5.)*1.7;
  c*=.72+.4*crest(fract(s*.05));
  gl_FragColor=vec4(c*fade.x*fringe,1.);
}
`;

// Sparks that the runners strike off the cold air. They fall for a few seconds.
const glitterVertex = /* glsl */ `
${fieldsGLSL}
${accents}
uniform sampler2D flight;
uniform int kindleRow;
uniform vec4 lap;
uniform float clock,dive;
varying vec2 st;
varying vec3 light;
void main(){
  float id=float(gl_InstanceID);
  vec4 mote=texelFetch(neuralA,fieldCell(kindleRow,gl_InstanceID%2048),0);
  vec4 warm=texelFetch(neuralB,fieldCell(kindleRow,gl_InstanceID%2048),0);
  // Each belongs to one stretch of the flight.
  float u=fract(id*.618034+.01*mote.w)*${steps - 2}.;
  float age=lap.x-u*lap.y-.35;
  float life=2.6+1.3*mote.x;
  int i=int(u);
  vec4 q=mix(texelFetch(flight,ivec2(i,0),0),texelFetch(flight,ivec2(i+1,0),0),u-float(i));
  float far=distance(q.xyz,cameraPosition);
  vec3 p=q.xyz+(vec3(mote.y,.4*mote.z-.4,mote.w)*(.35+.4*age)-vec3(0.,.22*age*age,0.))*min(1.+far*.02,2.);
  float shine=step(0.,age)*smoothstep(life,life*.3,age)*step(lap.z,q.w)*step(q.w,dive)*lap.w*step(.03,p.y);
  shine*=.35+.65*pow(.5+.5*sin(clock*(5.+3.*warm.x)+id),3.)+.8*strike.y;
  st=position.xy;
  light=mix(vec3(1.,.6,.2),vec3(.75,1.,.9),smoothstep(-.4,.6,warm.y))*shine*1.5;
  vec4 eye=viewMatrix*vec4(p,1.);
  eye.xy+=position.xy*(.05+.0021*far)*step(.001,shine);
  gl_Position=projectionMatrix*eye;
}
`;

// Soft lights that move: lanterns, a red nose, drops of the lake.
const haloVertex = /* glsl */ `
attribute vec4 spot,tint;
varying vec2 st;
varying vec3 light;
void main(){
  st=position.xy;
  light=tint.rgb;
  vec4 eye=viewMatrix*vec4(spot.xyz,1.);
  // The mirror only shows what the water has, never a light on its own.
  bool below=cameraPosition.y<0.;
  if(tint.w>0.&&!below)light*=0.;
  eye.xy+=position.xy*spot.w;
  gl_Position=projectionMatrix*eye;
}
`;
const haloFragment = /* glsl */ `
varying vec2 st;
varying vec3 light;
void main(){
  float d=dot(st,st);
  if(d>1.)discard;
  gl_FragColor=vec4(light*(exp(-d*22.)+.2*exp(-d*5.))*(1.-d),1.);
}
`;

// Where hoofs nobody can see strike the lake.
const ringVertex = /* glsl */ `
attribute vec4 spot,tint;
varying vec2 st;
varying vec3 light;
void main(){
  st=position.xy;
  light=cameraPosition.y<0.?vec3(0.):tint.rgb;
  gl_Position=projectionMatrix*viewMatrix*vec4(spot.xyz+vec3(position.x,0.,position.y)*spot.w,1.);
}
`;
const ringFragment = /* glsl */ `
varying vec2 st;
varying vec3 light;
void main(){
  float r=length(st);
  if(r>1.||light.b<.002)discard;
  float a=(r-.84)*11.,b=(r-.55)*9.;
  gl_FragColor=vec4(light*(exp(-a*a)+.4*exp(-b*b)),1.);
}
`;

// The lake thrown up at the two places where the team goes through it.
// gate = (x, z, first and last second), course = the way they are heading.
const fountainVertex = /* glsl */ `
uniform vec4 gate[2];
uniform vec2 course[2];
uniform float now;
varying vec2 st;
varying vec3 light;
float hash(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){
  float id=float(gl_InstanceID);
  int g=gl_InstanceID%2;
  vec4 a=gate[g];
  vec4 h=vec4(hash(id+.3),hash(id+7.1),hash(id+19.7),hash(id+31.9));
  bool crown=h.x<.3,mist=h.w<.14;
  float born=a.z+(crown?.25*h.y:(a.w-a.z)*h.y);
  float age=now-born,life=mist?1.7:1.5;
  float lift=(crown?3.6:2.)+3.2*h.z*h.z,wide=(crown?1.5:.75)*sqrt(h.w);
  float turn=6.2831853*h.x*(crown?3.3333:1.);
  vec3 v=vec3(cos(turn)*wide+course[g].x*1.3,lift,sin(turn)*wide+course[g].y*1.3);
  if(mist)v*=vec3(1.,.45,1.);
  vec3 p=vec3(a.x+.5*cos(turn)*h.y,.02,a.y+.5*sin(turn)*h.y)+v*age-vec3(0.,(mist?1.:3.7)*age*age,0.);
  vec3 speed=mat3(viewMatrix)*(v-vec3(0.,7.4*age,0.));
  float on=step(0.,age)*step(age,life)*step(0.,p.y);
  float dim=on*smoothstep(0.,.06,age)*smoothstep(life,life*.5,age);
  st=position.xy;
  vec2 along=normalize(speed.xy+vec2(0.,.001)),across=vec2(along.y,-along.x);
  float thin=.065+.06*h.z;
  vec2 size=mist?vec2(.8+.9*age):vec2(thin,thin+.05*length(speed.xy));
  vec4 eye=viewMatrix*vec4(p,1.);
  eye.xy+=(across*position.x*size.x+along*position.y*size.y)*on;
  light=mist?vec3(.045,.075,.1)*dim:mix(vec3(.2,.36,.5),vec3(.62,.5,.36),step(.8,h.y))*dim*(1.+h.z);
  gl_Position=projectionMatrix*eye;
}
`;

// The sleigh of one visit. For the first seconds it exists only in the lake:
// the water shows a team galloping over it, rings spread under their hoofs, and
// nobody is there. Then the mirror picture swims up to the surface and one after
// another they come through it, real. What they leave behind in the sky is the
// northern lights. At the end they dive back into their own reflection.
class Sleigh {
  // `sled` and `gift` are single shapes, fused beforehand.
  constructor(w, sled, gift) {
    this.w = w;
    this.rng = random(w.seed ^ 0x51e16);
    const row = new Float32Array(steps * 4);
    this.path = row;
    this.map = new T.DataTexture(row, steps, 1, T.RGBAFormat, T.FloatType);
    const { dispose } = w;
    w.dispose = () => {
      this.map.dispose();
      dispose?.call(w);
    };
    // (now, seconds a texel, arc length where it left the lake, light)
    this.lap = uniform(new T.Vector4(0, 0.1, 1e6, 0));
    const shared = { flight: uniform(this.map), lap: this.lap };
    this.dive = shared.dive = uniform(1e6);
    this.now = uniform(0);
    this.gates = uniform([new T.Vector4(0, 0, 1e6, 1e6), new T.Vector4(0, 0, 1e6, 1e6)]);
    this.courses = uniform([new T.Vector2(1, 0), new T.Vector2(1, 0)]);
    const emerge = {
      // cue = (0 in the mirror only, 1 real; its light in there)
      code: 'float edgeLight(vec3 v,vec3 n){float r=1.-max(0.,dot(v,n));return r*r*r;}',
      start: 'bool below=cameraPosition.y<0.;if(pos.y<0.||!below&&vCue.x<.5)discard;',
      finish: `
        // Lantern light of their own, or they would be black against the snow.
        outColor+=albedo*vec3(1.25,.86,.56)*(.3+.9*max(0.,dot(n,vec3(.18,.62,.76))));
        if(below)outColor*=vCue.y;
        // A rim of the sky keeps them clear of the dark forest.
        outColor+=vec3(.2,.5,.62)*edgeLight(v,n)*.55;`,
    };
    // v and n only exist in the fragment stage of the solid material.
    this.team = troupe(w, reindeer(), animals, emerge);
    this.sled = troupe(w, sled, 1, emerge);
    this.gifts = troupe(w, gift, 12);
    for (const mesh of [this.team, this.sled, this.gifts]) w.scene.add(mesh);
    const strip = new T.PlaneGeometry(1, 1, steps - 2, 7).translate(0.5, 0.5, 0);
    this.wake = noCull(
      strip,
      shader({ ...w.uniforms, ...shared }, wakeVertex, wakeFragment, { ...additive, side: T.DoubleSide }),
      3
    );
    w.scene.add(this.wake);
    this.glitter = noCull(
      billboards(1600, {}),
      shader({ ...w.uniforms, ...shared }, glitterVertex, haloFragment, additive),
      6
    );
    w.scene.add(this.glitter);
    const count = 96;
    const g = billboards(count, {
      spot: [new Float32Array(count * 4), 4],
      tint: [new Float32Array(count * 4), 4],
    });
    this.halo = noCull(g, shader({}, haloVertex, haloFragment, additive), 6);
    w.scene.add(this.halo);
    const marks = 40;
    this.rings = noCull(
      billboards(marks, {
        spot: [new Float32Array(marks * 4), 4],
        tint: [new Float32Array(marks * 4), 4],
      }),
      shader({}, ringVertex, ringFragment, { ...additive, side: T.DoubleSide }),
      4
    );
    this.steps = Array.from({ length: marks }, () => ({ born: -99, x: 0, z: 0, wide: 1 }));
    this.nextStep = 0;
    this.fountain = noCull(
      billboards(1500, {}),
      shader(
        { gate: this.gates, course: this.courses, now: this.now },
        fountainVertex,
        haloFragment,
        additive
      ),
      7
    );
    w.scene.add(this.rings, this.fountain);
    this.reins(w, shared);
    this.beat = 0;
    this.parcels = Array.from({ length: 12 }, () => ({ born: -99, at: new T.Vector3(), fall: 0 }));
    this.nextGift = 0;
    this.strides = Array.from({ length: animals }, () => 0);
    this.traits = Array.from({ length: animals }, () => w.models.nets.bough.sample(this.rng, 0.3));
  }

  reins(w, shared) {
    this.rope = uniform(new T.Vector4());
    const g = new T.PlaneGeometry(1, 1, 160, 1).translate(0.5, 0, 0);
    this.line = noCull(
      g,
      shader(
        { ...w.uniforms, ...shared, rope: this.rope },
        /* glsl */ `
        uniform sampler2D flight;
        uniform vec4 rope,lap;
        uniform float dive;
        varying float glow;
        void main(){
          // rope = (first and last texel, width)
          float u=mix(rope.x,rope.y,position.x);
          int i=int(u);
          vec4 q=mix(texelFetch(flight,ivec2(i,0),0),texelFetch(flight,ivec2(i+1,0),0),fract(u));
          vec3 p=q.xyz+vec3(0.,-.06-.05*sin(position.x*56.),0.);
          glow=step(lap.z,q.w)*step(q.w,dive)*step(0.,cameraPosition.y);
          vec4 eye=viewMatrix*vec4(p,1.);
          eye.y+=position.y*(rope.z+.0007*-eye.z);
          gl_Position=projectionMatrix*eye;
        }`,
        /* glsl */ `
        varying float glow;
        void main(){if(glow<.5)discard;gl_FragColor=vec4(vec3(1.,.62,.2)*.9,1.);}`,
        { side: T.DoubleSide }
      ),
      2
    );
    w.scene.add(this.line);
    // The line that takes the moon in tow.
    this.ends = [uniform(new T.Vector3()), uniform(new T.Vector3())];
    this.tether = noCull(
      g,
      shader(
        { from: this.ends[0], to: this.ends[1] },
        /* glsl */ `
        uniform vec3 from,to;
        void main(){
          float u=position.x;
          vec4 eye=viewMatrix*vec4(mix(from,to,u),1.);
          eye.y+=.055*eye.z*u*(1.-u)*.6;
          eye.y-=position.y*.0022*eye.z;
          gl_Position=projectionMatrix*eye;
        }`,
        'void main(){gl_FragColor=vec4(1.5,1.,.45,1.);}',
        { side: T.DoubleSide }
      ),
      9
    );
    this.tether.visible = false;
    w.scene.add(this.tether);
  }

  // The knots of a flight: seconds, then x (towards the far side), height, depth.
  plan(open, close, side) {
    this.whim = this.w.models.nets.flight.sample(this.rng, 0.3);
    this.side = side;
    this.basket = this.towed = null;
    this.touch = 7.7;
    this.moonTime = Math.max(17.4, open + 4.6);
    this.home = Math.max(close, this.moonTime + 6.6);
    this.dip = this.home + 6.9;
    this.route(false);
  }
  route(tow) {
    const { side, whim: n, moonTime: m, home: c } = this;
    this.tow = tow;
    const high = 0.7 * n[1],
      wide = 0.9 * n[3];
    // The side he comes home from.
    const back = tow ? 1 : -1;
    this.knots = [
      [-early, -15, 0, -3.4],
      [-3, -8.4, 0, -2.2],
      [0, -2.2, 0, -1.3],
      [3.4, -0.3, 0, -1.1],
      [6.4, 0.8, 0, -1.1],
      [7.7, 2.7, -2.15, -1.1],
      [8.9, 5, 0.1, -1.6],
      [10.3, 8.2 + 0.4 * wide, 3.7, -4.6],
      [12.2, 12.6 + wide, 8.2 + high, -12],
      [m - 2.2, 6, 21 + 2 * high, -47],
      [m, 0, 0, 0, 'moon'],
      ...(tow
        ? [
            [m + 2.4, 1, 22.4, -37],
            [m + 4.8, 19, 17.5, -36],
            [m + 6, 25, 10.5, -32],
          ]
        : [
            [m + 2.6, -29, 15, -56],
            [m + 4.6, -31, 6.5, -44],
          ]),
      ...[
        [c, 15 * back, 6 + high, -19],
        [c + 1.8, 9.2 * back, 4.3, -7],
        [c + 3.2, 5 * back, 2.9, -2.4],
        [c + 5, 0.4 * back, 2.2, -1.2],
        [c + 5.9, -1.6 * back, 0.5, -1.1],
        [c + 6.9, -3.7 * back, -2.15, -1.1],
        [c + 8.1, -6.2 * back, 0, -1.4],
        [c + 10, -10.5 * back, 0, -2.6],
        [c + 13, -18 * back, 0, -5],
      ],
    ].map(([t, x, y, z, kind]) => ({ t, x: x * side, y, z, kind }));
    this.length = this.knots.at(-1).t;
    this.dt = (this.length + early) / (steps - 1);
  }

  // Lay out the whole flight for this camera, so that the team always meets
  // the disc of the moon.
  chart(moon, eye) {
    const { knots, path } = this;
    const at = knots.map(({ t, x, y, z, kind }) => {
      if (kind === 'moon') return [t, eye.x + moon.x * 58, eye.y + moon.y * 58 - 0.3, eye.z + moon.z * 58];
      return [t, x, y, z];
    });
    let k = 0,
      arc = 0;
    for (let i = 0; i < steps; i++) {
      const t = i * this.dt - early;
      while (k < at.length - 2 && t > at[k + 1][0]) k++;
      const [a, b, c, d] = [at[Math.max(0, k - 1)], at[k], at[k + 1], at[Math.min(at.length - 1, k + 2)]];
      const h = c[0] - b[0],
        f = clamp((t - b[0]) / h);
      const j = 4 * i;
      for (let n = 1; n < 4; n++) {
        const va = ((c[n] - a[n]) / Math.max(0.1, c[0] - a[0])) * h,
          vb = ((d[n] - b[n]) / Math.max(0.1, d[0] - b[0])) * h;
        path[j + n - 1] =
          (2 * f ** 3 - 3 * f * f + 1) * b[n] +
          (f ** 3 - 2 * f * f + f) * va +
          (3 * f * f - 2 * f ** 3) * c[n] +
          (f ** 3 - f * f) * vb;
      }
      path[j + 1] += 0.8 * size;
      if (i) arc += hypot(path[j] - path[j - 4], path[j + 1] - path[j - 3], path[j + 2] - path[j - 2]);
      path[j + 3] = arc;
    }
    this.map.needsUpdate = true;
    // Both gates, with the seconds from the first nose to the last runner.
    [this.touch, this.dip].forEach((time, k) => {
      const [x, , z, from] = this.at(time),
        [nx, , nz] = this.at(time + 0.2);
      const l = hypot(nx - x, nz - z);
      const last = this.find(from + hitch + 1.4) * this.dt - early;
      this.gates.value[k].set(x + ((nx - x) / l) * (k ? -1.4 : 0.9), z, time - (k ? 0.5 : 0.1), last);
      this.courses.value[k].set((nx - x) / l, (nz - z) / l);
    });
    this.dive.value = this.at(this.dip)[3];
  }
  // Texel of an arc length. Before the start the first segment goes on.
  find(arc) {
    const { path } = this;
    let a = 0,
      b = steps - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (path[4 * m + 3] <= arc) a = m;
      else b = m;
    }
    const l = path[4 * b + 3] - path[4 * a + 3];
    return a + (arc - path[4 * a + 3]) / Math.max(1e-5, l);
  }
  sample(u, out) {
    const { path } = this;
    const i = Math.max(0, Math.min(steps - 2, floor(u))),
      f = u - i;
    for (let k = 0; k < 4; k++) out[k] = mix(path[4 * i + k], path[4 * i + 4 + k], f);
    return out;
  }
  at(time) {
    return this.sample((time + early) / this.dt, [0, 0, 0, 0]);
  }

  step(dt, air) {
    this.beat += dt * (1.18 + 0.5 * air.level + 0.35 * air.pulse);
  }

  // now is the time of this flight. light dims the wake between two laps.
  show(t, now, light) {
    const { w, team, sled, side } = this;
    const lead = this.sample((now + early) / this.dt, [0, 0, 0, 0])[3];
    const touch = this.at(this.touch)[3];
    this.lap.value.set(now + early, this.dt, touch, light);
    const flying = now < this.length;
    team.visible = sled.visible = this.line.visible = flying;
    this.tug(lead);
    const spot = this.halo.geometry.attributes.spot.array,
      tint = this.halo.geometry.attributes.tint.array;
    let halos = 0;
    const glow = (p, r, red, green, blue, below = 0) => {
      if (halos === 96) return;
      spot.set([p.x, p.y, p.z, r], 4 * halos);
      tint.set([red, green, blue, below], 4 * halos);
      halos++;
    };
    this.now.value = now;
    const matrix = new T.Matrix4(),
      turn = new T.Quaternion(),
      euler = new T.Euler(0, 0, 0, 'YZX'),
      p = new T.Vector3(),
      s = new T.Vector3().setScalar(size),
      q = [0, 0, 0, 0],
      e = [0, 0, 0, 0],
      f = [0, 0, 0, 0];
    const place = (mesh, i, arc, across, bob, reach) => {
      const u = this.find(arc);
      this.sample(u, q);
      const span =
        reach /
        Math.max(
          0.02,
          this.path[4 * Math.min(steps - 1, floor(Math.max(0, u)) + 1) + 3] -
            this.path[4 * floor(clamp(u, 0, steps - 2)) + 3]
        );
      this.sample(Math.min(steps - 1, u + Math.min(9, span)), e);
      this.sample(u - Math.min(9, span), f);
      const x = e[0] - f[0],
        y = e[1] - f[1],
        z = e[2] - f[2];
      const flat = hypot(x, z);
      const yaw = atan2(-z, x);
      // Lean into the turn.
      const before = atan2(-(q[2] - f[2]), q[0] - f[0]),
        after = atan2(-(e[2] - q[2]), e[0] - q[0]);
      const bend = atan2(sin(after - before), cos(after - before));
      euler.set(clamp(-0.9 * bend, -0.5, 0.5), yaw, 0.85 * atan2(y, flat));
      turn.setFromEuler(euler);
      p.set(0, bob, across)
        .applyQuaternion(turn)
        .add(new T.Vector3(q[0], q[1], q[2]));
      mesh.setMatrixAt(i, matrix.compose(p, turn, s));
      // They change sides while they are under the surface.
      const out = arc - touch,
        into = this.dive.value - arc;
      const cue = mesh.cue.array;
      cue[4 * i] = Math.min(out, into) < 0 ? 0 : 1;
      cue[4 * i + 1] = mix(1.7, 1, smooth(1, 6, Math.min(out, into)));
      return Math.min(out, into);
    };
    if (flying) {
      const heavy = w.air.accent.body;
      for (let i = 0; i < animals; i++) {
        const c = this.traits[i];
        const arc = lead - i * gap - 0.1 * c[1];
        const beat = this.beat * (1 + 0.012 * c[0]) + 0.27 * i;
        const grown = place(
          team,
          i,
          arc,
          0.05 * c[3],
          0.06 * sin(TAU * beat) * smooth(0, 3, arc - touch),
          0.8
        );
        team.pose.array.set([beat, 1, 0.1 * c[2] - 0.05 * heavy, i ? 0 : 1], 4 * i);
        if (grown < 0) this.trot(t, i, beat, matrix);
        const warm = 0.92 + 0.3 * c[4];
        team.coat.array.set([warm, warm * (0.96 + 0.08 * c[5]), warm * 0.95, 1], 4 * i);
        if (!i) {
          p.set(1, 0.5, 0).applyMatrix4(matrix);
          const far = Math.max(1, p.distanceTo(w.camera.position) / 30);
          glow(p, 1.15 * far, 1.5, 0.1, 0.05, grown < -0.9 ? 1 : 0);
        }
      }
      const arc = lead - hitch;
      const grown = place(sled, 0, arc, 0, 0.03 * sin(2.1 * t), 1.1);
      p.set(1.08, 0.66, 0).applyMatrix4(matrix);
      glow(p, 1.7, 1.6, 0.85, 0.3, grown < 0 ? 1 : 0);
      this.basket = new T.Vector3(-0.5, 0.2, 0).applyMatrix4(matrix);
      if (this.tether.visible) {
        const [from, to] = this.ends;
        from.value.copy(this.basket);
        to.value.fromArray(this.towed?.toArray() ?? this.at(this.moonTime));
        // Tied to the near edge of the disc.
        to.value.addScaledVector(p.subVectors(from.value, to.value).normalize(), 1.8);
      }
      this.rope.value.set(this.find(arc + 0.75 * size), this.find(lead - 0.1), 0.011, 0);
      team.send();
      sled.send();
    }
    this.ripples(t);
    this.wake.visible = this.glitter.visible = light > 0.001;
    this.scatter(t, now, glow);
    this.halo.geometry.instanceCount = halos;
    this.halo.geometry.attributes.spot.needsUpdate = this.halo.geometry.attributes.tint.needsUpdate = true;
    return side;
  }

  // The moon stays where it is until the line is taut. Then it follows on the
  // track of the runners, and is let go on the other side of the valley.
  tug(lead) {
    this.tether.visible = false;
    if (!this.tow) return;
    const hook = this.at(this.moonTime)[3],
      loose = this.at(this.moonTime + 5.4)[3];
    const back = lead - hitch - 8.8;
    this.tether.visible = back + 8 > hook && back < loose - 2;
    if (back < hook) return;
    // Slow down over the last stretch instead of stopping dead.
    const rest = loose - 14;
    const arc = back < rest ? back : loose - 14 * exp((rest - back) / 14);
    this.towed ??= new T.Vector3();
    this.towed.fromArray(this.sample(this.find(arc), [0, 0, 0, 0]));
  }

  // A ring for each beat of the hoofs, fore and hind.
  trot(t, i, beat, matrix) {
    const half = floor(2 * beat);
    if (half === this.strides[i]) return;
    this.strides[i] = half;
    const at = new T.Vector3(half % 2 ? 0.3 : -0.42, -0.8, 0).applyMatrix4(matrix);
    if (at.y > 0.35 || at.y < -0.5) return;
    this.steps[this.nextStep++ % this.steps.length] = { born: t, x: at.x, z: at.z, wide: 0.85 };
  }
  ripples(t) {
    const { spot, tint } = this.rings.geometry.attributes;
    this.steps.forEach(({ born, x, z, wide }, i) => {
      const age = t - born,
        life = clamp(1 - age / 1.5);
      const shine = 0.75 * life * life * smooth(0, 0.08, age);
      spot.array.set([x, 0.012, z, 0.08 + wide * (1 - exp(-1.6 * age))], 4 * i);
      tint.array.set([0.55 * shine, 0.85 * shine, shine], 4 * i);
    });
    spot.needsUpdate = tint.needsUpdate = true;
  }

  // The driver lets one go on a beat, over the water or the roofs.
  give(t) {
    const p = this.parcels.reduce((a, b) => (a.born < b.born ? a : b));
    p.born = t;
    p.at.copy(this.basket);
    p.drift = (this.rng() - 0.5) * 0.5;
    p.hue = floor(this.rng() * 5);
    p.turn = this.rng() * TAU;
  }

  scatter(t, now, glow) {
    const { w, gifts } = this;
    const { accent } = w.air;
    const over = this.basket;
    const near = now > this.home + 3.4 && now < this.home + 7.4;
    if (over && near && t > this.nextGift && (accent.age < 0.08 || t > this.nextGift + 0.6)) {
      this.give(t);
      this.nextGift = t + 0.34;
    }
    const inks = [
      [0.72, 0.015, 0.04],
      [0.02, 0.3, 0.18],
      [0.03, 0.12, 0.5],
      [0.85, 0.62, 0.32],
      [0.36, 0.03, 0.34],
    ];
    const matrix = new T.Matrix4(),
      turn = new T.Quaternion(),
      euler = new T.Euler(),
      s = new T.Vector3(),
      p = new T.Vector3();
    this.parcels.forEach((gift, i) => {
      const age = t - gift.born;
      const life = smooth(0, 0.5, age) * (1 - smooth(17, 20, age));
      if (life <= 0 || age > 20) {
        gifts.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        return;
      }
      // They fall a little, then the lantern catches the air.
      const drop = 0.62 * age + 0.7 * (1 - exp(-2.2 * age));
      const height = gift.at.y - 0.55 - drop;
      const afloat = smooth(0.12, -0.12, height);
      const y = Math.max(height, 0) + afloat * 0.03 * sin(1.7 * t + i);
      p.set(
        gift.at.x + gift.drift * age + 0.16 * sin(0.8 * t + i),
        y,
        Math.min(gift.at.z, 9.6) + 0.12 * cos(0.6 * t + 2 * i)
      );
      euler.set(0.13 * sin(1.3 * t + i) * (1 - 0.5 * afloat), gift.turn + 0.2 * t, 0.13 * cos(1.1 * t + i));
      matrix.compose(p, turn.setFromEuler(euler), s.setScalar(0.92 * life));
      gifts.setMatrixAt(i, matrix);
      gifts.coat.array.set([...inks[gift.hue], 1], 4 * i);
      p.y += 0.9;
      glow(p, 1.25 * life, 0.95, 0.42, 0.13);
    });
    gifts.send();
  }
}

export function* sleigh(w) {
  yield* reindeer.steps();
  const sled = yield* fuse.steps(w, carriage);
  const gift = yield* fuse.steps(w, drop);
  return new Sleigh(w, sled, gift);
}
