import * as T from 'three';
import { Parts, metal, stone, velvet, wood, RIGHT } from '../craft.js';
import { color, noCull, shader } from '../world.js';
import { stageGLSL } from './stage.js';
import { pond } from './ebru.js';
import { grounds, sets } from './ebru-inks.js';
import { line, lineGLSL } from './ebru-troupe.js';
import { beads } from './ebru-splash.js';

const f = (x) => x.toFixed(4);
const wall = 3;

// Tallow candles stand on the bench: where, how high, how thick.
const candles = [
  [-2.62, 1.5, 0.52, 0.062],
  [-2.8, 1.32, 0.3, 0.075],
  [-2.45, 1.28, 0.2, 0.066],
  [2.66, 1.46, 0.4, 0.07],
  [2.86, 1.3, 0.62, 0.058],
  [4.12, 2.76, 1.34, 0.045],
];
const pools = [
  [-2.62, 1.36],
  [2.74, 1.36],
];

// The workshop around the tray at night, as the wet surface sees it. y leads away
// from the viewer, z up.
export const roomGLSL = /* glsl */ `
uniform vec3 daylight;
// A pair of pointed lights under a round one. Below 0 is inside.
float lancet(vec2 p,float w,float h){
  float arch=max(length(p-vec2(-w,h)),length(p-vec2(w,h)))-2.*w;
  return max(p.y>h?arch:abs(p.x)-w,-p.y);
}
float tracery(vec2 p){
  float d=min(lancet(vec2(abs(p.x)-.36,p.y),.29,1.1),length(p-vec2(0.,1.83))-.2);
  return d;
}
vec3 room(vec3 r){
  vec3 c=mix(vec3(.022,.013,.01),vec3(.012,.018,.034),smoothstep(-.1,.9,r.z));
  // The moon stands in a tall window behind the tray.
  vec2 q=vec2(r.x+.34,r.z-.4)/max(.12,r.y+.35);
  float pane=smoothstep(.05,-.05,tracery((q+vec2(.05,.3))*1.25))*step(-.3,r.y);
  c+=daylight*pane*1.1;
  // Candles on both sides.
  vec3 a=r-vec3(.66,.52,.5),b=r-vec3(-.7,.52,.44);
  c+=vec3(1.,.47,.13)*1.7*(exp(-90.*dot(a,a))+exp(-90.*dot(b,b)));
  return c;
}
// Moonlight that has come through a leaded window. q: units of the window.
float moonlit(vec2 q,float soft){
  vec2 lead=abs(fract(vec2(q.x+.62*q.y,q.x-.62*q.y)*3.2)-.5);
  return smoothstep(soft,-soft,tracery(q))*(1.-.7*smoothstep(.07+soft,.07-soft,min(lead.x,lead.y)));
}
float candle(float n){return 1.+.05*sin(7.3*clock+n)+.035*sin(12.7*clock+2.3*n);}
`;

const place = /* glsl */ `
  varying vec3 at;
  void main(){
    vec4 v=modelMatrix*vec4(position,1.);
    at=v.xyz;
    gl_Position=projectionMatrix*viewMatrix*v;
  }
`;

function bench(w) {
  w.scene.add(
    noCull(
      new T.PlaneGeometry(16, 11).translate(0, wall - 5.5, -0.1),
      shader(
        w.uniforms,
        place,
        /* glsl */ `
        ${stageGLSL}
        ${roomGLSL}
        varying vec3 at;
        void main(){
          float board=at.y*2.1,n=floor(board);
          vec4 g=fieldAt(neuralB,field2,8,vec2(at.x*.5+n*3.7,at.y*4.));
          float vein=.5+.5*sin(9.*g.x+26.*fract(board)+5.*g.y+3.*noise(vec2(at.x*2.+n,at.y*60.)));
          vec3 c=mix(vec3(.026,.017,.013),vec3(.085,.052,.034),.3+.45*vein+.2*hash21(vec2(n,1.)));
          c*=.25+.75*smoothstep(.0,.03,.5-abs(fract(board)-.5));
          // Old drops of ink.
          vec2 cell=floor(at.xy*2.3),spot=fract(at.xy*2.3)-.5;
          float h=hash21(cell),r=length(spot-.5*vec2(h-.5,fract(h*7.)-.5));
          c=mix(c,mix(vec3(.02,.03,.05),vec3(.07,.008,.012),fract(h*13.)),.7*step(.72,h)*smoothstep(.09,.07,r*(1.+1.4*fract(h*31.))));
          vec2 o=abs(at.xy)-vec2(${f(pond.x + 0.14)},${f(pond.y + 0.14)});
          c*=mix(.25,1.,smoothstep(0.,.5,length(max(o,0.))));
          c*=mix(1.,.35,smoothstep(.8,0.,${f(wall)}-at.y));
          // The moon lies across it, and round the candles it is warm.
          vec2 q=vec2(at.x+2.5-.42*at.y,at.y+1.9)*vec2(.7,.62);
          vec3 lit=vec3(.42,.5,.72)+vec3(1.3,2.3,4.4)*moonlit(q,.03);
          lit+=vec3(5.6,2.9,1.15)*(${pools.map(([u, v], i) => `candle(${f(4 * i)})/(1.+3.2*dot(at.xy-vec2(${f(u)},${f(v)}),at.xy-vec2(${f(u)},${f(v)})))`).join('+')});
          c*=lit;
          vec3 v=normalize(at-cameraPosition);
          c+=room(reflect(v,normalize(vec3(.03*g.xy,1.))))*.04;
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
      -5,
    ),
  );
  w.scene.add(
    noCull(
      new T.PlaneGeometry(18, 8).rotateX(RIGHT).translate(0, wall, 3.9),
      shader(
        w.uniforms,
        place,
        /* glsl */ `
        ${stageGLSL}
        ${roomGLSL}
        varying vec3 at;
        // The night behind the panes: a moon over a black town of spires.
        vec3 night(vec2 p){
          vec3 c=mix(vec3(.05,.11,.17),vec3(.012,.018,.06),smoothstep(-.4,1.,p.y));
          float cloud=fbm(p*vec2(2.2,6.)+vec2(.02*clock,0.));
          float d=length(p-vec2(.12,.42));
          c+=vec3(.5,.62,.8)*(.34*exp(-3.6*d)+.1*cloud*exp(-1.6*d));
          c=mix(c,vec3(1.35,1.4,1.32)*(.72+.35*noise(p*11.)),smoothstep(.17,.16,d)*(1.-.55*smoothstep(.45,.7,cloud)));
          for(int i=0;i<2;i++){
            float k=float(i),x=p.x*(2.6-.9*k)+3.1*k+7.,n=floor(x),h=hash21(vec2(n,k+3.)),s=abs(fract(x)-.5);
            float top=-.62+.2*k*-1.+.3*h,roof=top+max(0.,(.3+.75*h*h)*(1.-s/(.1+.32*h)));
            c=mix(c,mix(vec3(.018,.032,.06),vec3(.006,.009,.018),k),smoothstep(.012,-.012,p.y-roof));
          }
          return c;
        }
        void main(){
          vec2 p=at.xz;
          vec4 g=fieldAt(neuralA,field1,16,p*.7);
          float grain=fbm(p*vec2(5.,6.))+.35*noise(p*31.);
          // Rough blocks, black with the smoke of many winters.
          float row=floor(p.y*2.3),x=p.x*1.15+.5*mod(row,2.)+.21*sin(row*4.7),n=floor(x);
          vec2 block=abs(vec2(fract(x),fract(p.y*2.3))-.5)-.5;
          float rough=.03*noise(p*13.)+.02*g.y,joint=max(block.x/1.15,block.y/2.3)+rough;
          float tone=hash21(vec2(n,row));
          vec3 c=mix(vec3(.034,.034,.042),vec3(.06,.052,.05),tone)*(.45+.8*grain+.1*g.x);
          c*=1.-.72*smoothstep(-.028,-.004,joint);
          c*=1.+.35*smoothstep(-.075,-.04,joint)*smoothstep(-.5,.5,block.y+.5);
          c*=mix(1.,.5,smoothstep(3.,4.6,p.y));
          // Along the foot of it a row of carved arches.
          vec2 a=vec2((fract(p.x*1.35)-.5)/1.35,p.y+.06);
          float low=smoothstep(.72,.71,p.y),arch=lancet(a,.27,.22),edge=fwidth(p.x)+.004;
          vec3 oak=vec3(.032,.021,.016)*(.65+.6*noise(p*vec2(34.,2.)));
          oak*=mix(1.,.3,smoothstep(edge,-edge,arch))+1.1*smoothstep(.03,.0,abs(arch-.018))*step(0.,a.x);
          c=mix(c,oak*(1.+.9*bell((p.y-.69)*50.)),low);
          // The moon, seen through its own window, with the prints in the way of it.
          vec2 q=vec2(p.x-.9-.38*(p.y-2.2),p.y-1.1)*vec2(.5,.72);
          float moon=moonlit(q,.03);
          for(int i=0;i<3;i++){
            vec2 e=abs(p-vec2(${f(line.gap)}*float(i-1)+.54,${f(line.z - 0.46 - 0.59)}))-vec2(1.05,.59);
            moon*=1.-.75*smoothstep(.07,-.07,max(e.x,e.y));
          }
          c*=.8+vec3(1.5,2.7,5.)*moon*(.9+.2*lightLevel.x);
          // Candle light from below, and from the shelves.
          vec2 l=p-vec2(-2.7,.3),m=p-vec2(2.8,.35),o=p-vec2(4.12,1.5);
          c*=1.+vec3(3.4,1.75,.7)*(candle(0.)*exp(-.75*dot(l,l))+candle(4.)*exp(-.75*dot(m,m))+1.1*candle(7.)*exp(-1.5*dot(o,o)));
          // The window at the back.
          vec2 e=p-vec2(-4.5,2.2),v=vec2(e.x,e.y+1.04);
          float hole=lancet(v,.54,1.24);
          c+=vec3(.05,.09,.17)*exp(-2.6*max(0.,hole));
          vec3 sill=vec3(.05,.052,.062)*(.5+.8*fbm(e*vec2(9.,11.)))*(1.+1.4*smoothstep(.04,.0,abs(hole-.03)));
          c=mix(c,sill,smoothstep(.15,.14,hole));
          vec2 lead=abs(fract(vec2(e.x+.62*e.y,e.x-.62*e.y)*3.6)-.5);
          float pane=smoothstep(.0,-.012,hole)*smoothstep(.03,.055,min(min(lead.x,lead.y),2.5*abs(e.x)));
          vec2 bent=e+.012*(vec2(hash21(floor(vec2(e.x+.62*e.y,e.x-.62*e.y)*3.6)),hash21(floor(vec2(e.x-.62*e.y,e.x+.62*e.y)*3.6)))-.5);
          c=mix(c,night(bent)*(.95+.12*lightLevel.y),pane);
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
      -4,
    ),
  );
}

// Thin leaf runs round the inside of the rim. It is narrower than a dot of the
// picture where it is far: every dot takes the share of it that it covers.
function gilding(w) {
  const mid = 0.034,
    half = 0.0105,
    out = 0.05,
    { x, y } = pond;
  const g = new T.BufferGeometry(),
    ring = (d) => [
      [-x - d, -y - d],
      [x + d, -y - d],
      [x + d, y + d],
      [-x - d, y + d],
    ];
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([...ring(mid - out), ...ring(mid + out)].flatMap(([u, v]) => [u, v, 0.1325]), 3),
  );
  g.setIndex([0, 1, 2, 3].flatMap((i) => [i, i + 4, ((i + 1) % 4) + 4, i, ((i + 1) % 4) + 4, (i + 1) % 4]));
  w.scene.add(
    noCull(
      g,
      shader(
        w.uniforms,
        place,
        /* glsl */ `
        ${stageGLSL}
        ${roomGLSL}
        varying vec3 at;
        void main(){
          vec2 q=abs(at.xy)-vec2(${f(x + mid)},${f(y + mid)});
          // Smooth across the line, so that its slope can be asked for.
          float d=max(q.x,q.y),w_=max(length(vec2(dFdx(d),dFdy(d))),.0008);
          float a=max(0.,min(d+.5*w_,${f(half)})-max(d-.5*w_,-${f(half)}))/w_;
          float worn=noise(at.xy*vec2(9.,9.))*.6+.4*noise(at.xy*31.);
          a*=.45+.55*smoothstep(.2,.5,worn);
          vec3 c=vec3(.3,.17,.05)*(.6+.6*worn);
          float la=dot(at.xy-vec2(-2.62,1.36),at.xy-vec2(-2.62,1.36)),lb=dot(at.xy-vec2(2.74,1.36),at.xy-vec2(2.74,1.36));
          c*=vec3(.5,.55,.7)+vec3(3.2,2.2,1.2)*(candle(0.)/(1.+1.1*la)+candle(4.)/(1.+1.1*lb));
          if(a<.004)discard;
          gl_FragColor=vec4(c,a);
        }
      `,
        { transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 },
      ),
      3,
    ),
  );
}

// The flames of the candles.
function flames(w) {
  const at = new Float32Array(candles.flatMap(([u, v, tall]) => [u, v, tall]));
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  g.instanceCount = candles.length;
  g.setAttribute('foot', new T.InstancedBufferAttribute(at, 3));
  w.scene.add(
    noCull(
      g,
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        attribute vec3 foot;
        varying vec2 q;
        varying float own;
        void main(){
          q=vec2(position.x,position.y+.5);
          own=foot.x*7.+foot.z*3.;
          q*=vec2(5.,5.);q.y-=1.6;
          vec4 v=viewMatrix*vec4(foot+vec3(0.,0.,.02+.19*q.y),1.);
          v.x+=.13*q.x+step(0.,q.y)*.012*min(1.2,q.y*q.y)*(sin(3.1*clock+own)+.6*sin(7.7*clock+2.*own));
          gl_Position=projectionMatrix*v;
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${roomGLSL}
        varying vec2 q;
        varying float own;
        void main(){
          float y=q.y,wide=.34*pow(max(0.,y),.42)*pow(max(0.,1.-y),.85)*1.6;
          float d=abs(q.x)/max(wide,.001),a=smoothstep(1.,.55,d)*smoothstep(0.,.05,y)*smoothstep(1.,.95,y);
          vec3 c=mix(vec3(1.5,.42,.06),vec3(1.9,1.25,.55),smoothstep(.95,.2,d)*smoothstep(1.,.35,y));
          c=mix(vec3(.12,.2,.7),c,smoothstep(.02,.24,y));
          // The air round it, that takes a little of its light.
          vec2 h=vec2(q.x*.13,(y-.45)*.19)/.3;
          float air=max(0.,1.-dot(h,h));
          c=c*a+vec3(1.,.36,.09)*(.3*exp(-22.*dot(h,h))+.13*exp(-5.*dot(h,h)))*air*air*candle(own);
          gl_FragColor=vec4(c,1.);
        }
      `,
        { transparent: true, blending: T.AdditiveBlending, depthWrite: false },
      ),
      5,
    ),
  );
}

// The tray, the line, the shelves, the needle and the comb.
export function workshop(w) {
  bench(w);
  const b = new Parts(w, 3),
    board = wood(0x2b170d),
    dark = wood(0x1b0f0a),
    iron = metal(0x4a4c52, 0.55),
    bronze = metal(0x35493f, 0.22),
    leaf = metal(0xa87a34, 0.5),
    bone = stone(0xd6c8a2),
    { x, y } = pond;
  for (const s of [-1, 1]) {
    b.soft(board, 0, s * (y + 0.07), 0.02, 2 * x + 0.28, 0.14, 0.22);
    b.soft(board, s * (x + 0.07), 0, 0.02, 0.14, 2 * y + 0.02, 0.22);
    for (const t of [-1, 1]) {
      // Corners of green bronze, with a long tongue along each side.
      b.soft(bronze, s * (x + 0.07), t * (y + 0.07), 0.125, 0.165, 0.165, 0.02);
      b.soft(bronze, s * (x - 0.1), t * (y + 0.07), 0.127, 0.24, 0.045, 0.014);
      b.soft(bronze, s * (x + 0.07), t * (y - 0.1), 0.127, 0.045, 0.24, 0.014);
      for (const [u, v] of [
        [0.07, 0.07],
        [-0.19, 0.07],
        [0.07, -0.19],
      ])
        b.ball(iron, s * (x + u), t * (y + v), 0.136, 0.016, 0.016, 0.01);
    }
    // The posts are forged, and stand on three claws.
    b.cyl(iron, s * line.end, line.y, 1.09, 0.028, 2.38, [RIGHT], 8);
    for (const z of [0.24, 1.1, 2.12]) b.ball(iron, s * line.end, line.y, z, 0.052, 0.052, 0.03);
    b.cyl(iron, s * line.end, line.y, 2.37, 0.03, 0.26, [RIGHT], 8, 0.02);
    b.curve(
      iron,
      [
        [s * line.end, line.y, 2.2],
        [s * (line.end + 0.12), line.y, 2.3],
        [s * (line.end + 0.17), line.y, 2.2],
        [s * (line.end + 0.1), line.y, 2.14],
      ],
      0.013,
    );
    for (let k = 0; k < 3; k++) {
      const a = 0.5 + (k * Math.PI * 2) / 3,
        c = Math.cos(a),
        d = Math.sin(a);
      b.curve(
        iron,
        [
          [s * line.end, line.y, 0.26],
          [s * line.end + 0.12 * c, line.y + 0.12 * d, 0.16],
          [s * line.end + 0.24 * c, line.y + 0.24 * d, -0.04],
          [s * line.end + 0.32 * c, line.y + 0.32 * d, -0.08],
        ],
        0.02,
      );
    }
  }
  // Vessels of dark clay, black glass and horn. One sees what is in them only
  // where it wets the rim.
  const clay = [stone(0x37302c), stone(0x4a372b), stone(0x2b2d31)],
    shapes = [
      // a squat pot, a crucible, a flask with a neck, a jar with shoulders
      [[0.06, 0], [0.11, 0.05], [0.125, 0.12], [0.1, 0.19], [0.082, 0.21], [0.092, 0.235], [0.072, 0.235], [0.066, 0.2]],
      [[0.05, 0], [0.062, 0.02], [0.088, 0.14], [0.105, 0.26], [0.108, 0.28], [0.09, 0.28], [0.082, 0.24]],
      [[0.08, 0], [0.115, 0.03], [0.12, 0.09], [0.08, 0.17], [0.036, 0.22], [0.032, 0.33], [0.046, 0.345], [0.03, 0.345], [0.024, 0.3]],
      [[0.07, 0], [0.078, 0.02], [0.084, 0.2], [0.07, 0.25], [0.056, 0.265], [0.068, 0.29], [0.05, 0.29], [0.046, 0.25]],
    ],
    mouths = [
      [0.2, 0.068],
      [0.245, 0.083],
      [0.3, 0.025],
      [0.262, 0.047],
    ];
  const vessel = (kind, tint, u, v, z, body, size = 1) =>
    b.at(
      u,
      v,
      z,
      [RIGHT],
      () => {
        const [level, wide] = mouths[kind];
        b.lathe(body, 0, 0, 0, shapes[kind], 20);
        b.cyl(metal(tint, 0.35), 0, level, 0, wide, 0.008, null, 16);
        // It has run down the side.
        if (kind !== 2)
          for (const [a, long] of [
            [2.1, 0.09],
            [2.6, 0.045],
            [4.4, 0.06],
          ]) {
            const top = shapes[kind].at(-3),
              r = top[0] + 0.001;
            b.ball(velvet(tint), r * Math.sin(a), top[1] - long * 0.5, r * Math.cos(a), 0.012, long * 0.55, 0.012);
          }
      },
      size,
    );
  // Vessels of ink with their brushes on the bench behind the tray. The brushes
  // are their own meshes: ink is flicked from them (ebru-hands.js).
  const brushes = [],
    hair = new Parts(w, 4);
  const inks = [...sets.flatMap((s) => s.slice(1)), ...grounds.map((g) => g.inks[1])];
  // They stand as they were put down after use: some together, some on a pile of
  // books or on a block, one left by itself. kind, size, where, how high, a brush.
  const bottle = [metal(0x26343a, 0.5), metal(0x3a1a1c, 0.5), metal(0x263a2c, 0.45)];
  [
    [1, 1.35, -1.93, 2.02, -0.1, true],
    [2, 1.7, -1.62, 2.3, -0.1],
    [0, 0.8, -1.63, 1.86, -0.1, true],
    [3, 1.05, -1.16, 2.14, 0.06, true],
    [2, 0.72, -1.36, 2.06, 0.06],
    [0, 1.5, 0.72, 2.2, -0.1, true],
    [3, 0.85, 1.05, 2.02, -0.1],
    [2, 1.25, 1.52, 2.24, 0.0],
    [1, 0.8, 1.72, 2.02, 0.0, true],
    [2, 0.85, 2.03, 1.9, -0.1],
    [0, 0.62, 1.3, 1.82, -0.1],
  ].forEach(([kind, size, u, v, foot, dips], i) => {
    const ink = inks[(i * 7) % inks.length];
    vessel(kind, ink, u, v, foot, kind === 2 ? bottle[i % 3] : clay[i % 3], size);
    if (!dips) return;
    const group = new T.Group(),
      tip = new T.Vector3(0.11, 0.05, 0.36);
    group.position.set(u, v, foot + size * mouths[kind][0] - 0.04);
    hair.rod(wood(0x4a2f1c), [0, 0, 0], tip.toArray(), 0.008, 8);
    hair.cyl(iron, tip.x * 0.94, tip.y * 0.94, tip.z * 0.94, 0.012, 0.04, [RIGHT], 8);
    hair.ball(0x120c09, tip.x, tip.y, tip.z + 0.03, 0.017, 0.017, 0.06);
    hair.bake(group);
    w.scene.add(group);
    brushes.push({ group, tip, ink: new T.Color(ink) });
  });
  // The pile: two recipe books, and the block.
  b.at(-1.24, 2.1, -0.1, [0, 0, 0.16], () => {
    b.soft(velvet(0x2a1a10), 0, 0, 0.045, 0.62, 0.42, 0.085, null, 0.1);
    b.soft(0x8a7a58, 0.012, -0.012, 0.045, 0.61, 0.41, 0.062);
  });
  b.at(-1.22, 2.11, -0.01, [0, 0, -0.12], () => {
    b.soft(velvet(0x3a0d12), 0, 0, 0.035, 0.5, 0.36, 0.066, null, 0.1);
    b.soft(0x8a7a58, 0.012, -0.012, 0.035, 0.49, 0.352, 0.045);
  });
  b.at(1.62, 2.14, -0.05, [0, 0, 0.09], () => b.soft(dark, 0, 0, 0, 0.62, 0.42, 0.1));
  // A mortar, with its pestle in it.
  b.lathe(stone(0x4d4a48), -0.62, 2.02, -0.1, [[0.07, 0], [0.085, 0.02], [0.06, 0.05], [0.1, 0.1], [0.125, 0.19], [0.13, 0.2], [0.11, 0.2], [0.08, 0.12]], 24, [RIGHT]);
  b.rod(stone(0x5a5652), [-0.65, 2.02, 0.03], [-0.5, 1.96, 0.24], 0.02, 10, 1.3);
  // Tallow candles in iron dishes, run down over themselves.
  const wax = new Parts(w, 5);
  candles.forEach(([u, v, tall, wide], i) => {
    const foot = i < 5 ? -0.1 : 1.03,
      // The shader wants to know how high the flame stands.
      tallow = { color: 0xffffff, type: 0, amount: tall };
    b.cyl(iron, u, v, foot + 0.012, wide * 1.9, 0.02, [RIGHT], 20);
    wax.cyl(tallow, u, v, (foot + tall) / 2, wide, tall - foot, [RIGHT], 14, 0.86);
    wax.ball(tallow, u, v, foot + 0.03, wide * 1.45, wide * 1.35, 0.035);
    for (let k = 0; k < 5; k++) {
      const a = 1.7 * k + i,
        long = (tall - foot) * (0.18 + 0.12 * ((k * 7 + i) % 4));
      wax.ball(
        tallow,
        u + 0.87 * wide * Math.cos(a),
        v + 0.87 * wide * Math.sin(a),
        tall - long * 0.62,
        wide * 0.2,
        wide * 0.2,
        long * 0.6,
      );
    }
    b.cyl(0x0a0807, u, v, tall + 0.015, 0.006, 0.05, [RIGHT], 6);
  });
  const lit = shader(
    w.uniforms,
    /* glsl */ `
    attribute vec3 finish;
    varying vec3 at,nor;
    varying float top;
    void main(){
      mat4 m=modelMatrix*instanceMatrix;
      vec4 v=m*vec4(position,1.);
      at=v.xyz;top=finish.y;
      nor=normalize(mat3(m)*(normal/vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz))));
      gl_Position=projectionMatrix*viewMatrix*v;
    }
  `,
    /* glsl */ `
    ${stageGLSL}
    ${roomGLSL}
    varying vec3 at,nor;
    varying float top;
    void main(){
      // The flame shines down through the tallow, less and less.
      vec3 v=normalize(cameraPosition-at),n=normalize(nor);
      float down=top-at.z,through=exp(-7.*down)*1.1+.2*exp(-1.8*down),nv=sat(dot(n,v));
      vec3 c=vec3(.36,.24,.13)*(.75+.4*noise(at.xz*vec2(31.,9.)+at.y*17.));
      c*=vec3(.16,.17,.24)*(.4+.6*sat(n.z+.4))+vec3(.5,.22,.07)*sat(.4+.6*n.z)
        +vec3(2.5,1.05,.33)*through*(.5+.5*nv)*candle(top*9.);
      c+=vec3(.12,.07,.035)*pow(sat(dot(reflect(-v,n),normalize(vec3(.2,-.3,.9)))),12.);
      gl_FragColor=vec4(c,1.);
    }
  `,
  );
  wax.bake().traverse((o) => {
    if (o.isMesh) o.material = lit;
  });
  // Shelves of old books, flasks, and the skull of a ram.
  const covers = [0x3a0d12, 0x171a22, 0x2a1a10, 0x12261f, 0x44130f, 0x211319];
  for (let i = 0; i < 3; i++) {
    const z = 1.0 + 0.72 * i;
    b.soft(dark, 4.5, wall - 0.17, z, 1.2, 0.34, 0.06);
    for (const s of [-0.45, 0.45]) b.soft(dark, 4.5 + s, wall - 0.12, z - 0.1, 0.03, 0.2, 0.16);
    if (i === 1) {
      vessel(2, 0x3a0d12, 4.08, wall - 0.18, z + 0.03, metal(0x263a34, 0.5), 1.15);
      vessel(3, 0x5a4a20, 4.32, wall - 0.2, z + 0.03, clay[2], 1.2);
      vessel(2, 0x3a0d12, 4.55, wall - 0.16, z + 0.03, metal(0x3a1a1c, 0.5), 0.9);
      vessel(0, 0x3a0d12, 4.8, wall - 0.18, z + 0.03, clay[1], 0.95);
      continue;
    }
    let u = i ? 3.98 : 4.24;
    for (let k = 0; u < 4.98; k++) {
      const wide = 0.055 + 0.022 * ((k * 5 + i) % 4),
        tall = 0.33 + 0.045 * ((k * 3 + i) % 4),
        tilt = k % 5 === 4 ? 0.12 : 0;
      b.at(u + wide / 2, wall - 0.19, z + 0.03, [0, tilt, 0], () => {
        b.soft(velvet(covers[(k + 2 * i) % 6]), 0, 0, tall / 2, wide, 0.24, tall, null, 0.2);
        for (const h of [0.2, 0.5, 0.8]) b.box(leaf, 0, -0.121, tall * h, wide * 0.92, 0.004, 0.008);
      });
      u += wide + 0.008 + tilt * 0.3;
    }
  }
  b.bake();
  const pegs = [0, 1, 2].map((i) => {
    const group = new T.Group();
    for (const s of [-1, 1]) {
      const u = (i - 1) * line.gap + 0.88 * s;
      b.soft(iron, u, line.y - 0.012, line.z - 0.01, 0.026, 0.045, 0.17);
      b.ring(iron, u, line.y - 0.012, line.z + 0.02, 0.03, 0.008, [RIGHT]);
    }
    b.bake(group);
    w.scene.add(group);
    return group;
  });
  w.scene.add(
    noCull(
      new T.CylinderGeometry(0.011, 0.011, 2 * line.end, 7, 90, true).rotateZ(RIGHT),
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        ${lineGLSL}
        varying vec3 at,nor;
        void main(){
          at=position+vec3(0.,${f(line.y)},${f(line.z)}-dip(position.x));
          nor=normal;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        varying vec3 at,nor;
        void main(){
          float ply=.5+.5*sin(130.*at.x+4.*atan(nor.z,nor.y));
          gl_FragColor=vec4(vec3(.2,.155,.11)*(.35+.4*ply)*(.55+.5*max(0.,dot(nor,vec3(-.4,-.5,.75)))),1.);
        }
      `,
      ),
      2,
    ),
  );
  const needle = new T.Group(),
    comb = new T.Group(),
    wood_ = new T.Group();
  w.scene.add(needle, comb);
  comb.add(wood_);
  // An awl: an iron point, set with wire into a long bone.
  b.at(
    0,
    0,
    0,
    new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(0.42, -0.3, 0.86).normalize(),
    ),
    () => {
      b.cyl(metal(0xa9adb4, 0.9), 0, 0.17, 0, 0.0035, 0.36, null, 10, 3);
      for (let i = 0; i < 4; i++) b.ring(leaf, 0, 0.345 + 0.014 * i, 0, 0.0165, 0.007, [RIGHT], 16);
      b.lathe(
        bone,
        0,
        0.335,
        0,
        [
          [0.01, 0],
          [0.0175, 0.012],
          [0.0165, 0.06],
          [0.0155, 0.1],
          [0.0165, 0.2],
          [0.0195, 0.29],
          [0.0215, 0.36],
          [0.019, 0.39],
          [0, 0.392],
        ],
        20,
      );
      // An iron cap that ends in a claw, and the dark cracks along the bone.
      b.cyl(iron, 0, 0.7, 0, 0.0235, 0.03, null, 8);
      b.ring(iron, 0, 0.62, 0, 0.0205, 0.005, [RIGHT], 16);
      b.curve(
        iron,
        [
          [0, 0.7, 0],
          [0.004, 0.76, 0],
          [0.03, 0.8, 0.004],
          [0.058, 0.79, 0.006],
        ],
        0.009,
      );
      for (const [a, at, long] of [
        [0.4, 0.5, 0.05],
        [2.6, 0.56, 0.07],
        [4.5, 0.47, 0.04],
      ])
        b.ball(0x2a1c10, 0.0135 * Math.sin(a), at, 0.0135 * Math.cos(a), 0.0035, long, 0.0035);
    },
  );
  b.bake(needle);
  b.soft(dark, 0, 0, 0.3, 0.1, 1, 0.07);
  b.soft(iron, 0, 0, 0.262, 0.05, 0.995, 0.022);
  b.soft(leaf, 0, 0, 0.337, 0.012, 0.96, 0.004);
  b.bake(wood_);
  const many = (geometry, count, kind = 1) => {
    const mesh = new T.InstancedMesh(geometry, w.material, count);
    const finish = new Float32Array(3 * count).map((_, i) => [kind, 1, 0][i % 3]);
    geometry.setAttribute('finish', new T.InstancedBufferAttribute(finish, 3));
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * count).fill(0.8), 3);
    mesh.frustumCulled = false;
    return mesh;
  };
  const pins = many(new T.CylinderGeometry(0.008, 0.004, 0.27, 6).rotateX(RIGHT), 40);
  comb.add(pins);
  // Ink that is thrown up when somebody jumps in.
  const drops = beads(w, 90),
    dyes = sets.map((s) => s.map((c) => color(c))),
    m = new T.Matrix4();
  // A drop is drawn out along its way.
  const up = new T.Vector3(0, 1, 0),
    way = new T.Vector3(),
    at = new T.Vector3(),
    big = new T.Vector3(),
    q = new T.Quaternion();
  const spray = (list) => {
    drops.count = list.length;
    list.forEach(({ p, v, set, tint, size, round }, i) => {
      way.set(...v);
      const long = 1 + (round ? 0.4 : 0.75) * way.length();
      q.setFromUnitVectors(up, way.normalize());
      drops.setMatrixAt(i, m.compose(at.set(...p), q, big.set(size, size * long, size)));
      drops.setColorAt(i, dyes[set][tint]);
    });
    drops.instanceMatrix.needsUpdate = drops.instanceColor.needsUpdate = true;
  };
  gilding(w);
  flames(w);
  return { needle, comb, board: wood_, pins, pegs, spray, brushes };
}
