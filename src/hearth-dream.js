import { gradual } from './gradual.js';
import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { noiseGLSL } from './shaders.js';
import { additive, billboards, noCull, shader, uniform } from './world.js';
import { omens } from './radio/dream.js';
import { clamp, mix, random, smooth, TAU } from './random.js';
import { greatFish, joints } from './hearth-fish.js';
import { dreamCue } from './drowse.js';
import { candleFlame } from './mantel.js';

// What the cat dreams. The fire pulls itself together into a great fish and
// leaves the hearth, and the room fills with water. The fish swims round it,
// and is the only lamp there is. Then the room itself wakes: each window holds
// one eye of an enormous cat, and both follow the fish. It comes too close to
// the sleeping paw, bolts back into the hearth, and he opens his eyes.
const { sin, cos, max, min, exp, abs } = Math;
const vec = (p) => new T.Vector3(...p);
const centre = vec([0, 2.6, 0]),
  paws = vec([-0.6, 1, 2.3]);
const steps = 24,
  gap = 0.2; // seconds between two places on the wake of the fish

const door = [
  [-1, 0.62, -0.95],
  [-1.02, 0.86, -0.42],
  [-0.98, 1.1, 0.35],
  [-0.62, 1.42, 1.5],
];
const circles = [
  // Over the tree first, then along the chimney and through the steam.
  [
    [0.7, 2.05, 2.5],
    [2.5, 2.1, 2.6],
    [4.1, 2.45, 1.75],
    [4.6, 3.1, 0.3],
    [3.2, 3.95, -0.9],
    [1.2, 4.05, 0.4],
    [-1.0, 3.45, 1.15],
    [-3.2, 3.6, 0.75],
    [-4.35, 2.55, 1.1],
    [-3.1, 1.75, 2.5],
    [-1.2, 1.75, 3.0],
  ],
  // The other way round.
  [
    [-2.2, 1.9, 2.6],
    [-3.9, 2.5, 1.7],
    [-4.1, 3.65, 0.5],
    [-2.2, 4.15, 0.75],
    [-0.1, 3.3, 1.5],
    [1.3, 1.95, 2.6],
    [3.2, 2.05, 2.4],
    [4.5, 3.1, 0.9],
    [3.4, 4, -0.8],
    [1.3, 4.1, 0.45],
    [-0.9, 3.2, 1.3],
    [-2.2, 2.35, 2.2],
  ],
];
const visit = [
  [-3.35, 1.85, 2.2],
  [-2.95, 1.3, 2.55],
  [-2.1, 1.04, 2.55],
  [-1.16, 1.0, 2.5],
];
const flight = [
  [-0.62, 1.14, 2.02],
  [-0.62, 1.16, 1.35],
  [-0.95, 1.02, 0.5],
  [-1.02, 0.8, -0.35],
  [-1, 0.66, -0.95],
];

// The whole way of one dream, and where on it the fish is at any second.
function voyage(rng, turn, from, wake) {
  const nudge = (p) => p.map((v, i) => v + (rng() - 0.5) * [0.4, 0.3, 0.3][i]);
  const circle = circles[turn % 2].map(nudge);
  const arrive = wake - 2.7;
  let course, reach, meet;
  for (let laps = 1; ; laps++) {
    const way = [...door];
    for (let k = 0; k < laps; k++) way.push(...circle);
    if (turn % 2) way.push([-3.3, 1.95, 2.3]);
    way.push(...visit);
    const meeting = way.length - 1;
    way.push(...flight);
    const next = new T.CatmullRomCurve3(way.map(vec), false, 'centripetal');
    next.arcLengthDivisions = (way.length - 1) * 24;
    const lengths = next.getLengths();
    const there = lengths[meeting * 24];
    // Whole rounds only, at the pace of a fish that has all night.
    if (course && abs(there / (arrive - from) - 2.1) > abs(meet / (arrive - from) - 2.1)) break;
    course = next;
    reach = lengths.at(-1);
    meet = there;
  }
  const setOff = 0.75,
    bolt = wake - 0.3,
    bolting = 0.85;
  const pace = (meet - setOff) / (arrive - from);
  const drift = 0.55 * pace;
  const swum = (t) => {
    if (t < arrive) {
      const v = max(0, (t - from) / (arrive - from));
      return setOff + (meet - setOff) * mix(v, smooth(0, 1, v), 0.45);
    }
    // It hangs before his nose, closer and closer.
    return meet + 0.16 * (1 - exp((-(t - arrive) * drift) / 0.16));
  };
  const rest = swum(bolt);
  const start = course.getPointAt(0),
    out = course.getTangentAt(0);
  return {
    from,
    wake,
    end: bolt + bolting,
    along(t) {
      if (t < bolt) return swum(t);
      const q = clamp((t - bolt) / bolting);
      return mix(rest, reach, q * q);
    },
    at(s, into) {
      if (s < 0) return into.copy(start).addScaledVector(out, s);
      return course.getPointAt(min(1, s / reach), into);
    },
    size: (t) =>
      mix(0.42, 1, smooth(from, from + 2.8, t)) *
      mix(1, 0.36, smooth(wake - 6.2, wake - 3, t)) *
      mix(1, 0.6, smooth(bolt + 0.35, bolt + bolting, t)),
  };
}

const tideGLSL = /* glsl */ `
uniform vec4 tide; // height of the water, how much of it is there, light in it, beat
float drowned(vec3 p){
  return tide.y*(1.-smoothstep(-.09,.09,p.y-tide.x-.05*sin(2.1*p.x+2.*clock)-.04*sin(3.7*p.z-1.6*clock)));
}
// Under water the tree bends like weed.
vec3 adrift(vec3 p){
  float wet=drowned(p);
  if(wet<=0.)return vec3(0.);
  float h=max(0.,p.y);
  float reach=1.62*(1.-h/4.9)+.2;
  float tree=1.-smoothstep(reach,reach+.4,length(p.xz-vec2(2.772,-.066)));
  float bend=.017*h*h*tree;
  return wet*vec3(bend*sin(.95*clock-.5*h)+.011*sin(2.3*p.y+1.7*clock),0.,.7*bend*cos(.7*clock-.6*h));
}
`;
const lightGLSL = /* glsl */ `
// Light through a moving surface: bright seams between slow cells.
float caustic(vec2 p){
  vec2 a=p;
  float t=.8*clock;
  a+=.55*vec2(sin(1.9*a.y+t),cos(1.7*a.x-1.1*t));
  a+=.35*vec2(sin(3.1*a.y-1.3*t+1.),cos(2.9*a.x+.9*t));
  float v=1.-.5*abs(sin(2.1*a.x)+cos(2.3*a.y));
  a=1.7*p.yx+.6*vec2(cos(1.5*p.x-t),sin(1.4*p.y+.8*t));
  float w=1.-.5*abs(cos(2.*a.x)+sin(1.9*a.y+.4));
  return pow(v,9.)+.6*pow(w,11.);
}
`;

// Everything solid in the room, and every light bulb, can stand under water.
function flood(w) {
  const { material } = w;
  const { material: glow } = w.glowMesh(new Array(10).fill(0));
  const put = (shade, stage, pairs) => {
    for (const [old, text] of pairs) {
      if (!shade[stage].includes(old)) throw Error('Nothing to flood: ' + old);
      shade[stage] = shade[stage].replace(old, text);
    }
  };
  put(material, 'vertexShader', [
    ['void main(){', tideGLSL + 'void main(){'],
    ['vec4 w=m*vec4(position,1.);', 'vec4 w=m*vec4(position,1.);\n  w.xyz+=adrift(w.xyz);'],
  ]);
  put(material, 'fragmentShader', [
    ['void main(){', tideGLSL + lightGLSL + 'void main(){\n  float wet=drowned(pos);'],
    ['int kind=int(style.x+.5);', `int kind=int(style.x+.5);
  if(kind==${candleFlame} && wet>.33)discard;`],
    ['base*=.32;', 'base*=.32;\n    emissive*=1.-.72*wet;'],
    [
      'vec3 diffuse=ambient+lightFill+',
      `if(wet>0.){
    vec3 deep=mix(vec3(.034,.045,.085),vec3(.085,.135,.215),hemi)*(.74+.1*pos.y);
    float net=caustic(.62*(pos.xz+pos.y*vec2(.45,.7)));
    deep+=mix(vec3(.34,.36,.40),vec3(.10,.42,.50),smoothstep(.8,2.2,pos.y))*net*tide.z*(.32+.68*max(0.,n.y))*(.45+.55*smoothstep(-.6,3.,pos.z+pos.y*.5));
    ambient=mix(ambient,deep,wet);
  }
  vec3 diffuse=ambient+lightFill*(1.-.72*wet)+`,
    ],
    ['+keyLight*max(dot(n,sun)*.84+.16,0.)', '+keyLight*(1.-.9*wet)*max(dot(n,sun)*.84+.16,0.)'],
    ['float metal=kind==1?style.y:0.;', 'float metal=kind==1?style.y*(1.-.75*wet):0.;'],
    [
      'gl_FragColor=vec4(mix(outColor,fogColor',
      `float skin=tide.y*exp(-abs(pos.y-tide.x-.05*sin(2.1*pos.x+2.*clock)-.04*sin(3.7*pos.z-1.6*clock))*34.);
  outColor+=vec3(.25,.75,.85)*skin*.55;
  gl_FragColor=vec4(mix(outColor,fogColor`,
    ],
  ]);
  put(glow, 'vertexShader', [
    ['void main(){', tideGLSL + 'void main(){'],
    [
      'vec4 w=modelViewMatrix*vec4(positionWorld,1.);',
      'vec4 there=modelMatrix*vec4(positionWorld,1.);\n  float wet=drowned(there.xyz);\n  there.xyz+=adrift(there.xyz);\n  vec4 w=viewMatrix*there;',
    ],
    [
      'vColor=vec4(light*',
      `if(int(config.w+.5)==${candleFlame})light*=1.-smoothstep(.0,.36,wet);
  vColor=vec4(light*mix(vec3(1.),vec3(.34,.42,.46),wet)*`,
    ],
  ]);
}

const paneVertex = /* glsl */ `
varying vec2 q;
varying float side;
attribute vec4 pane;
void main(){
  side=pane.w;
  q=position.xy*vec2(1.44,1.98);
  gl_Position=projectionMatrix*viewMatrix*vec4(pane.xyz+vec3(q,0.),1.);
  q.x*=side;
}
`;
const paneFragment = /* glsl */ `
${fieldsGLSL}
${noiseGLSL}
uniform int frostRow;
uniform float clock;
uniform vec4 lids; // how far the head has come, how open, pupil, hue
uniform vec4 gaze; // towards the fish, from the left window and the right
uniform vec3 lure; // the light of the fish on the fur
varying vec2 q;
varying float side; // q.x grows away from the chimney
void main(){
  vec2 p=q;
  p.y+=3.9*(1.-lids.x);
  if(p.y>2.1-.25*sin(1.4*p.x+.6))discard;
  p=mat2(.978,-.208,.208,.978)*p;
  // The lids: a wide almond, its outer corner high.
  float w=1.-sq(p.x/1.4);
  float open=lids.y;
  float upper=mix(-.36,1.02,open)*w,lower=-mix(.44,.86,open)*w;
  float inside=min(upper-p.y,p.y-lower);
  float iris0=smoothstep(-.012,.02,inside)*step(0.,w)*step(.02,open);
  // Fur lies away from the eye.
  float around=atan(p.y,p.x*.8),far=length(p*vec2(.72,1.));
  vec4 lay=fieldAt(neuralA,frostRow,48,vec2(around*5.+30.,far*3.));
  float hair=noise(vec2(around*46.+7.*lay.x,far*5.-1.7*lay.y+9.*side));
  float fine=noise(vec2(around*120.+9.*lay.z,far*11.+3.*side));
  vec3 fur=mix(vec3(.42,.105,.016),vec3(.95,.36,.075),.55*hair+.45*fine);
  float bar=sin(p.x*4.6+1.8*p.y*side*0.+2.2*p.y+.8*lay.w);
  fur=mix(fur,vec3(.20,.036,.012)*(.6+.7*fine),smoothstep(.25,.6,bar)*smoothstep(.75,1.25,p.y+.15*abs(p.x)));
  // Pale round the eye, dark on its very edge.
  float edge=-inside;
  fur=mix(fur,vec3(1.,.72,.42)*(.55+.5*fine),.7*exp(-sq((edge-.24)*6.)));
  fur=mix(fur,vec3(.03,.008,.01),smoothstep(.13,.03,edge)*step(-.3,w));
  vec3 c=fur*(vec3(.05,.10,.14)+lure*(.75+.25*hair));
  if(iris0>0.){
    vec2 look=side<0.?gaze.xy:gaze.zw;
    look.x*=side;
    vec2 e=p-vec2(.08,.06)-look;
    float r=length(e);
    float a=atan(e.y,e.x);
    float fibre=noise(vec2(a*21.,r*3.2))*.6+noise(vec2(a*57.+3.,r*6.))*.4;
    vec3 gold=mix(vec3(1.05,.72,.10),vec3(.36,.72,.16),smoothstep(.3,1.1,r+.25*fibre));
    gold=mix(gold,vec3(.10,.62,.44),lids.w*smoothstep(.4,1.,r));
    gold*=.42+.85*fibre;
    gold*=1.-.75*smoothstep(.98,1.18,r);
    gold+=vec3(.7,.42,.05)*exp(-sq((r-.36)*5.));
    vec3 white=vec3(.10,.075,.02);
    vec3 ball=mix(gold,white,smoothstep(1.16,1.24,r));
    float slit=lids.z*max(0.,1.-sq(e.y/.84));
    ball=mix(ball,vec3(.004,.006,.010),smoothstep(slit+.018,slit-.018,abs(e.x))*step(abs(e.y),.84));
    // A window in the eye, and the fish itself, small and bright.
    vec2 g=(p-vec2(-.34*side,.46))/vec2(.17,.22);
    ball+=vec3(.75,.9,1.)*smoothstep(1.,.75,max(abs(g.x),abs(g.y)));
    ball+=vec3(2.2,.75,.12)*exp(-sq(length((p-vec2(.0,.06)-look*2.1-vec2(.16*side,-.1))*vec2(4.5,8.))));
    ball*=.55+.45*smoothstep(0.,.34,upper-p.y);
    ball*=smoothstep(-.012,.05,inside);
    c=mix(c,ball*1.25,iris0);
  }
  gl_FragColor=vec4(c,1.);
}
`;

// Two windows, and behind them one cat.
function giant(w) {
  const controls = {
    ...w.uniforms,
    lids: uniform(new T.Vector4(0, 0, 0.2, clamp(0.5 + 0.5 * w.director[7]))),
    gaze: uniform(new T.Vector4()),
    lure: uniform(new T.Vector3()),
  };
  const panes = billboards(2, { pane: [[-4.69, 2.968, -2.02, -1, 4.69, 2.968, -2.02, 1], 4] });
  const mesh = noCull(panes, shader(controls, paneVertex, paneFragment), 9);
  mesh.name = 'Eyes in the windows';
  w.scene.add(mesh);
  const look = new T.Vector4();
  return (come, open, wide, fish, bright) => {
    mesh.visible = come > 0;
    if (!mesh.visible) return;
    const { lids, gaze, lure } = controls;
    lids.value.set(come, open, wide, lids.value.w);
    const toward = (x) => {
      const dx = fish.x - x,
        dy = fish.y - 2.97,
        far = Math.hypot(dx, dy, fish.z + 2.1);
      return [(0.3 * dx) / far, (0.3 * dy) / far];
    };
    look.set(...toward(-4.69), ...toward(4.69));
    gaze.value.copy(look);
    lure.value.set(1, 0.6, 0.3).multiplyScalar(bright);
  };
}

const wakeGLSL = /* glsl */ `
uniform vec3 wake[${steps}];
vec3 wakeAt(float s){
  s=clamp(s,0.,1.)*${steps - 1}.;
  int i=int(min(s,${steps - 2}.));
  return mix(wake[i],wake[i+1],s-float(i));
}
float ramp(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
`;

// Sparks fall behind the fish, as they would from a burning log.
function sparks(w, wake, power) {
  const height = uniform(720);
  const material = shader(
    { ...w.uniforms, wake, power, targetHeight: height },
    /* glsl */ `
    ${wakeGLSL}
    ${fieldsGLSL}
    uniform int kindleRow;
    uniform float clock,power,targetHeight;
    uniform vec4 strike;
    varying vec3 hot;
    void main(){
      float id=float(gl_VertexID);
      float born=fract(id*.61803);
      float life=fract(clock*.29+born);
      vec4 a=texelFetch(neuralA,fieldCell(kindleRow,gl_VertexID%512),0);
      vec4 b=texelFetch(neuralB,fieldCell(kindleRow,gl_VertexID%512),0);
      vec3 p=wakeAt(.06+life*.94);
      float r=.12+.38*life;
      p+=r*vec3(sin(id*2.4)+.7*a.x,.6*cos(id*1.7)+.7*a.y+1.3*life,sin(id*3.1)+.6*b.x);
      p.x+=.1*life*sin(3.*clock+id);
      float v=power*ramp(0.,.05,life)*pow(1.-life,1.6)*(.55+.45*sin(id+9.*clock))*(1.+1.2*strike.y);
      hot=mix(vec3(1.4,.16,.01),vec3(1.9,.95,.2),fract(id*.377))*v;
      vec4 eye=viewMatrix*vec4(p,1.);
      gl_Position=v>.004?projectionMatrix*eye:vec4(9.,9.,9.,1.);
      float px=(.022+.03*pow(fract(id*.713),4.))*projectionMatrix[1][1]*targetHeight/max(.2,-eye.z);
      hot*=min(1.,px*px*.3);
      gl_PointSize=clamp(px,1.5,60.);
    }`,
    /* glsl */ `
    varying vec3 hot;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      float r=dot(q,q);
      if(r>1.)discard;
      gl_FragColor=vec4(hot*(1.6*exp(-r*9.)+.12*(1.-r)),1.);
    }`,
    additive,
  );
  const g = new T.BufferGeometry();
  g.setDrawRange(0, 900);
  const cloud = new T.Points(g, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = 6;
  cloud.onBeforeRender = (renderer) => {
    height.value = (renderer.getRenderTarget() || renderer.domElement).height;
  };
  w.scene.add(cloud);
  return cloud;
}

// Rare: the balls of the tree let go of their twigs. Each one is a small fish.
function shoal(w, wake, control) {
  const count = 230,
    rng = random(w.seed ^ 0x51f3),
    home = [],
    seat = [],
    dye = [];
  const dyes = [0xd8152a, 0xffb431, 0x18a596, 0xff6a2a, 0xf4e3c0].map((c) => new T.Color(c));
  for (let i = 0; i < count; i++) {
    const h = 0.5 + 3.7 * (1 - Math.sqrt(1 - ((i + 0.5) / count) * 0.96)),
      a = i * 2.39996;
    const r = 1.42 * (1 - h / 4.85) + 0.1;
    home.push(2.772 + r * sin(a), h, -0.066 + r * cos(a), rng());
    const s = w.models.nets.flight.sample(rng, 0.5);
    seat.push(0.16 + 0.84 * ((i + 0.5) / count) ** 0.8, TAU * rng(), 0.3 + 0.55 * rng() + 0.12 * s[0], rng());
    dyes[Math.floor(rng() * dyes.length)].toArray(dye, dye.length);
  }
  const positions = [],
    index = [];
  // A plump spindle and a forked tail.
  const rings = [
    [-0.5, 0.02],
    [-0.36, 0.13],
    [-0.12, 0.2],
    [0.14, 0.17],
    [0.38, 0.07],
    [0.48, 0.035],
  ];
  for (const [x, r] of rings)
    for (let j = 0; j < 8; j++) positions.push(x, r * cos((j * TAU) / 8), 0.62 * r * sin((j * TAU) / 8));
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < 8; j++) {
      const a = 8 * i + j,
        b = 8 * i + ((j + 1) % 8);
      index.push(a, b, a + 8, b, b + 8, a + 8);
    }
  const t = positions.length / 3;
  positions.push(
    0.44,
    0,
    0,
    0.86,
    0.25,
    0,
    0.7,
    0,
    0,
    0.86,
    -0.25,
    0,
    -0.14,
    0.17,
    0,
    0.18,
    0.31,
    0,
    0.2,
    0.14,
    0,
  );
  index.push(t, t + 1, t + 2, t, t + 2, t + 3, t + 4, t + 5, t + 6);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  for (const [key, data, size] of [
    ['home', home, 4],
    ['seat', seat, 4],
    ['dye', dye, 3],
  ])
    g.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(data), size));
  g.setIndex(index);
  g.instanceCount = count;
  const material = shader(
    { ...w.uniforms, wake, school: control },
    /* glsl */ `
    ${wakeGLSL}
    attribute vec4 home,seat;
    attribute vec3 dye;
    uniform float clock,school;
    uniform vec4 strike;
    varying vec3 tint,world,body;
    vec3 place(float s,float go){
      vec3 c=wakeAt(s),d=normalize(wakeAt(max(0.,s-.05))-wakeAt(s+.05)+vec3(1e-4));
      vec3 side=normalize(cross(d,vec3(0.,1.,0.)));
      float a=seat.y+.5*clock+4.*s;
      vec3 there=c+seat.z*(.5+.6*s)*(side*cos(a)+cross(side,d)*sin(a)*.8);
      vec3 way=mix(home.xyz,there,go);
      way.y+=.5*sin(3.1416*go);
      return way;
    }
    void main(){
      float go=ramp(.55*home.w,.55*home.w+.45,school);
      vec3 at=place(seat.x,go);
      vec3 ahead=mix(vec3(0.,1.,0.),place(max(0.,seat.x-.04),go)-place(seat.x+.03,go),min(1.,go*8.));
      ahead=normalize(ahead+vec3(1e-4,0.,0.));
      vec3 side=normalize(cross(ahead,vec3(.02,1.,.01)));
      vec3 up=cross(side,ahead);
      vec3 p=position;
      p.z+=.13*(p.x+.3)*sin(5.*p.x-13.*clock-40.*seat.w);
      float size=(.17+.11*seat.w)*ramp(0.,.12,go);
      world=at+size*(-ahead*p.x+up*p.y+side*p.z);
      body=vec3(p.xy,position.z);
      tint=dye*(1.+.7*strike.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    /* glsl */ `
    varying vec3 tint,world,body;
    void main(){
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      vec3 v=normalize(cameraPosition-world);
      if(dot(n,v)<0.)n=-n;
      float shine=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.2,1.,.5)))),12.);
      vec3 c=tint*(.38+.5*max(0.,n.y)+.35*max(0.,dot(n,v)))+vec3(.8,.95,1.)*.6*shine;
      c*=.75+.35*sin(34.*body.x+9.*abs(body.y));
      float eye=length((body.xy-vec2(-.33,.035))*vec2(1.,1.));
      c=mix(c,vec3(1.2),smoothstep(.05,.04,eye));
      c=mix(c,vec3(.01),smoothstep(.03,.022,eye));
      gl_FragColor=vec4(c,1.);
    }`,
    { side: T.DoubleSide },
  );
  const mesh = noCull(g, material);
  mesh.name = 'Shoal';
  w.scene.add(mesh);
  return mesh;
}

// Bubbles from the nose of the sleeper and from his cocoa, and long shafts of
// light from the surface far above.
function water(w) {
  const rng = random(w.seed ^ 0x6b1),
    rise = [];
  for (let i = 0; i < 96; i++) {
    const p = w.models.nets.draft.sample(rng, 0.4);
    rise.push(i % 3, rng(), 0.5 + 0.5 * rng() + 0.2 * p[1], rng() ** 2);
  }
  const bubbles = noCull(
    billboards(96, { rise: [rise, 4] }),
    shader(
      w.uniforms,
      /* glsl */ `
      ${fieldsGLSL}
      uniform int draftRow;
      attribute vec4 rise;
      uniform float clock;
      uniform vec4 tide,strike;
      varying vec2 p;
      varying float show;
      void main(){
        float life=fract(clock*.115*(.8+.4*rise.z)+rise.y);
        vec4 a=texelFetch(neuralA,fieldCell(draftRow,gl_InstanceID),0);
        vec3 from=rise.x<.5?vec3(-.42,.62,2.62):rise.x<1.5?vec3(-3.1,1.2,1.86):vec3(6.*(rise.y-.5),.05,.8+2.*a.w);
        if(rise.x>1.5)from.x+=2.4*sin(40.*rise.z);
        float wide=.08+.5*life;
        vec3 at=from+vec3(wide*(.5*a.x+.35*sin(5.*life+30.*rise.y+clock)),5.6*life,wide*a.z);
        float r=(.018+.062*rise.w+.02*strike.x*rise.w)*(.55+.9*life)*smoothstep(0.,.03,life);
        show=tide.y*smoothstep(0.,.25,tide.x-at.y)*(1.-smoothstep(.8,.95,life));
        vec4 eye=viewMatrix*vec4(at,1.);
        eye.xy+=position.xy*r*vec2(1.+.12*sin(9.*clock+rise.y*50.),1.);
        p=position.xy;
        gl_Position=show>.01?projectionMatrix*eye:vec4(9.,9.,9.,1.);
      }`,
      /* glsl */ `
      varying vec2 p;
      varying float show;
      void main(){
        float r=length(p);
        if(r>1.)discard;
        float rim=smoothstep(.55,.93,r)*(1.-smoothstep(.93,1.,r));
        vec3 c=vec3(.45,.95,1.05)*(rim*(.55+.45*p.y)+.05)+vec3(1.3)*smoothstep(.2,.08,length(p-vec2(-.38,.42)))
          +vec3(1.1,.42,.08)*.5*smoothstep(.5,.95,r)*(1.-smoothstep(.93,1.,r))*max(0.,-p.y);
        gl_FragColor=vec4(c*show,1.);
      }`,
      additive,
    ),
    7,
  );
  const beams = [];
  for (let i = 0; i < 9; i++) {
    const p = w.models.nets.veil.sample(rng, 0.4);
    beams.push(-5.6 + 1.4 * i + 0.5 * p[0], 0.55 + 0.5 * rng(), -0.9 + 2.6 * rng(), rng());
  }
  const shafts = noCull(
    billboards(9, { beam: [beams, 4] }),
    shader(
      w.uniforms,
      /* glsl */ `
      attribute vec4 beam;
      uniform float clock;
      varying vec3 q;
      void main(){
        float down=.5-.5*position.y;
        q=vec3(position.x,down,beam.w);
        float x=beam.x+position.x*beam.y*(.35+.8*down)+1.5*down+.25*sin(.23*clock+9.*beam.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(x,5.7-5.6*down,beam.z,1.);
      }`,
      /* glsl */ `
      ${noiseGLSL}
      uniform float clock;
      uniform vec4 tide;
      varying vec3 q;
      void main(){
        float strands=noise(vec2(q.x*3.+20.*q.z,.3*clock+9.*q.z))*.7+noise(vec2(q.x*8.,.5*clock+q.z*31.))*.3;
        float v=sq(1.-sq(q.x))*pow(1.-q.y,1.3)*smoothstep(0.,.1,q.y)*strands*(.5+.5*sin(.31*clock+17.*q.z));
        gl_FragColor=vec4(vec3(.07,.30,.36)*v*tide.y*smoothstep(3.6,5.4,tide.x)*(.75+.5*tide.w),1.);
      }`,
      { ...additive, side: T.DoubleSide },
    ),
    4,
  );
  const surface = new T.Mesh(
    new T.PlaneGeometry(26, 9.4).rotateX(-Math.PI / 2),
    shader(
      w.uniforms,
      /* glsl */ `
      varying vec3 at;
      uniform vec4 tide;
      uniform float clock;
      void main(){
        at=position+vec3(0.,tide.x,2.95);
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
      /* glsl */ `
      ${lightGLSL.replace('float caustic', 'uniform float clock;\nfloat caustic')}
      uniform vec4 tide;
      varying vec3 at;
      void main(){
        vec3 v=normalize(cameraPosition-at);
        float net=caustic(.9*at.xz);
        float graze=pow(1.-abs(v.y),4.);
        vec3 c=vec3(.02,.13,.18)+vec3(.16,.5,.55)*net+vec3(.7,.28,.07)*graze*exp(-.2*dot(at.xz-vec2(-1.,.4),at.xz-vec2(-1.,.4)));
        float near=smoothstep(.2,1.6,distance(cameraPosition,at));
        gl_FragColor=vec4(c,near*tide.y*(.34+.4*graze)*(1.-smoothstep(4.6,5.3,tide.x)));
      }`,
      { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true },
    ),
  );
  surface.frustumCulled = false;
  surface.renderOrder = 3;
  const all = [bubbles, shafts, surface];
  for (const mesh of all) w.scene.add(mesh);
  return (on) => {
    for (const mesh of all) mesh.visible = on;
  };
}

export const catDream = gradual(function* (w, flames) {
  const rng = random(w.seed ^ 0x3f11a);
  const tide = (w.uniforms.tide = uniform(new T.Vector4(-1, 0, 1, 0)));
  flood(w);
  const { fish, controls } = greatFish(w);
  yield;
  const wake = uniform(Array.from({ length: steps }, () => new T.Vector3()));
  const power = uniform(0),
    school = uniform(0);
  const trail = sparks(w, wake, power);
  const small = shoal(w, wake, school);
  yield;
  const eyes = giant(w);
  const wet = water(w);
  const omen = omens(
    { uniforms: w.uniforms, simulations: w.simulations, meter: { response: { punch: ears(w) } } },
    { rest: 48, first: 30, hold: 1 },
  );
  const night = { color: w.uniforms.fogColor.value.clone(), range: w.uniforms.fogRange.value.clone() };
  const abyss = new T.Color(0.006, 0.05, 0.075);
  const lamps = w.uniforms.localPos.value,
    tints = w.uniforms.localTint.value;
  const hearth = lamps[0].clone(),
    front = tints[1].clone();
  const middle = new T.Vector3(),
    lead = new T.Vector3();
  const state = (w.dreamState = { depth: 0, eyes: 0, fish: middle, lead, out: 0 });
  let trip = null,
    leap = 0,
    turn = 0,
    asked = 0,
    party = false;

  let cue;
  state.begin = (from, wakes, over) => {
    trip = null;
    leap = 0;
    party = false;
    cue = dreamCue(from, wakes, (start) => {
      trip = voyage(rng, turn++, start, wakes);
      leap = wakes + 10.6 < over ? wakes + 9.4 : 0;
    });
  };
  w.simulations.push((dt, air, t) => cue?.(t, air));

  function swim(t, girth) {
    const s = trip.along(t);
    const { spine } = controls;
    for (let k = 0; k < joints; k++) trip.at(s - (2 * girth * k) / (joints - 2), spine.value[k]);
    for (let k = 0; k < steps; k++) trip.at(trip.along(max(trip.from - 0.6, t - k * gap)), wake.value[k]);
    controls.girth.value = girth;
    controls.stroke.value = 3.1 * s + 2.4 * t;
  }
  // Later a small one jumps in the flames, as if to say that it was real.
  function jump(t) {
    const q = clamp((t - leap) / 1.25);
    const { spine } = controls;
    for (let k = 0; k < joints; k++) {
      const u = 1.2 * q - 0.052 * k;
      spine.value[k].set(
        hearth.x - 0.85 + 1.7 * u,
        0.45 + 5.8 * u * (1 - u),
        0.4 + 2.5 * max(0, u * (1 - u)),
      );
    }
    controls.girth.value = 0.6;
    controls.stroke.value = 17 * t;
  }

  // The cat asks for it each frame, before he takes up his pose.
  w.dreaming = (p, t) => {
    const over = p.wake ?? p.start;
    const late = trip ? over - trip.wake : 0;
    const now = trip ? t - late : t; // A loud beat can wake him early.
    const on = trip && now > trip.from && now < trip.end;
    const since = trip ? now - trip.from : -1,
      left = trip ? trip.wake - now : -1;
    const hop = leap && t > leap && t < leap + 1.25;
    fish.visible = !!on || !!hop;
    let blaze = 1;
    if (trip && since > 0) {
      blaze = mix(1, 0.05, smooth(0, 2.1, since));
      if (left < -0.45) blaze = 1 + 0.38 * exp((left + 0.45) / 0.8) - 0.95 * (1 - smooth(0.45, 0.7, -left));
    }
    if (hop) blaze = 1 - 0.6 * smooth(0, 0.3, t - leap) * smooth(1.25, 0.9, t - leap);
    const level = trip ? mix(-0.3, 6.2, smooth(1.3, 5, since)) : -1;
    const drained = trip ? smooth(-0.25, 1.15, -left) : 1;
    const depth = trip && since > 1 && drained < 1 ? smooth(1, 1.7, since) : 0;
    const height = mix(level, -0.35, drained);
    state.depth = depth * smooth(0.4, 5, height);
    state.out = on ? smooth(0.2, 3, since) * smooth(0.2, 1.6, left) : 0;
    tide.value.set(height, depth, 0.85 + 0.6 * w.air.phrase.energy, w.air.accent.body);

    if (on) {
      swim(now, 1.62 * trip.size(now));
      const s = trip.along(now);
      trip.at(s - 0.7, middle);
      trip.at(s + 0.9, lead);
    } else if (hop) jump(t);
    controls.glow.value = on ? 0.86 + 0.24 * w.air.accent.body : 1;

    // The lamp of the room swims with it.
    const away = on ? smooth(0, 1.6, since) : 0;
    const flare = flames.level * blaze * (1 - away) + away * 6.4 * (0.9 + 0.22 * w.air.pulse);
    const lamp = lamps[0];
    lamp.copy(hearth);
    if (on) {
      lamp.x = mix(hearth.x, middle.x, away);
      lamp.y = mix(hearth.y, middle.y - 0.1, away);
      lamp.z = mix(hearth.z, middle.z + 0.5, away);
      lamp.w = mix(hearth.w, 1 / 5.2 ** 2, away);
    }
    tints[0].set(flare, flare * mix(0.227, 0.36, away), flare * mix(0.041, 0.1, away), 1.47);
    tints[1].copy(front).multiplyScalar(1 - 0.85 * state.depth);
    flames.blaze.value = blaze;
    w.uniforms.fogColor.value.copy(night.color).lerp(abyss, state.depth);
    w.uniforms.fogRange.value.set(mix(night.range.x, 6.2, state.depth), mix(night.range.y, 11, state.depth));
    w.afloat = state.depth;

    // A second peak can bring the reflected eyes and the shoal into the dream.
    if (on && since > 1 && left > 6 && omen.value.z > asked) party = true;
    if (!on) asked = omen.value.z;
    const opens = trip ? trip.from + max(5, 0.42 * (trip.wake - trip.from)) : 0;
    const come = on && party ? smooth(opens, opens + 1.5, now) * (1 - smooth(2.2, 1.2, left)) : 0;
    const wink =
      1 - smooth(0.12, 0, abs(((now - opens + 1.4) % 4.7) - 0.2) - 0.05) * (now > opens + 3 ? 1 : 0);
    const open = smooth(opens + 1.2, opens + 2.3, now) * smooth(1.8, 2.7, left) * wink;
    const near = exp(-middle.distanceToSquared(centre) / 14);
    eyes(come, open, 0.21 + 0.24 * near + 0.09 * w.air.accent.body, middle, on ? 0.35 + 0.65 * near : 0);
    state.eyes = come;

    wet(depth > 0);
    power.value = on
      ? smooth(0, 0.8, since) * smooth(0, 0.2, trip.end - now) * mix(0.05, 1, smooth(1.8, 4, left))
      : 0;
    trail.visible = power.value > 0;
    const joins = trip ? trip.from + 3.6 : 0;
    school.value = party && on ? smooth(joins, joins + 4.5, now) * smooth(2.4, 5, left) : 0;
    small.visible = school.value > 0;

    // Asleep, he hunts it: running paws, an ear, the tip of the tail.
    if (!on) return;
    const hunt = smooth(0.5, 3, since) * smooth(0.2, 0.8, left);
    const close = exp(-middle.distanceToSquared(paws) / 3.2);
    const fit = smooth(0.1, 0.5, sin(1.25 * now) + 0.5 * close + 0.5 * w.air.accent.body);
    p.paw += hunt * fit * (0.5 + 0.5 * sin(15 * now)) * (0.55 + 0.6 * close);
    p.reach = max(p.reach, hunt * fit * (0.12 + 0.3 * close) * (0.5 + 0.5 * sin(11 * now)));
    p.ear += 0.5 * hunt * max(0, sin(2.3 * now)) * (0.5 + 0.5 * sin(19 * now));
    p.tail += 0.09 * hunt * sin(3.1 * now);
    p.turn += hunt * clamp((middle.x + 0.4) / 3, -1, 1) * 0.55;
    p.nod += 0.3 * hunt * sin(4.2 * now) * fit;
    // One true blow at the end.
    p.reach = max(p.reach, 1.7 * smooth(0.46, 0.2, left) * smooth(-0.35, 0.02, left));
  };
  return state;
});

function ears(w) {
  const punch = [0, 0, 0, 0];
  w.simulations.push((dt, air) => {
    punch[0] = air.accent.body;
    punch[1] = air.accent.glint;
    punch[3] = air.pulse;
  });
  return punch;
}
