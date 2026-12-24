import * as T from 'three';
import { Parts, brass, wood, metal, RIGHT } from '../craft.js';
import { color, noCull, shader } from '../world.js';
import { stageGLSL } from './stage.js';
import { pond } from './ebru.js';
import { grounds, sets } from './ebru-inks.js';
import { line, lineGLSL } from './ebru-troupe.js';

const f = (x) => x.toFixed(4);
const wall = 3;

// The workshop around the tray, as the wet surface sees it. y leads away from the
// viewer, z up.
export const roomGLSL = /* glsl */ `
uniform vec3 daylight;
vec3 room(vec3 r){
  vec3 c=mix(vec3(.05,.03,.02),vec3(.07,.075,.085),smoothstep(-.1,.9,r.z));
  // A tall window with six panes behind the tray.
  vec2 q=vec2(r.x+.34,r.z-.62)/max(.12,r.y+.35);
  vec2 e=abs(q-vec2(-.05,.25))-vec2(.62,.85);
  float pane=smoothstep(.12,-.12,max(e.x,e.y))*step(-.3,r.y);
  vec2 bar=abs(fract((q-vec2(-.05,.25))/vec2(.4133,.85)+.5)-.5)*vec2(.4133,.85);
  pane*=smoothstep(.0,.06,min(.207-bar.x,.425-bar.y));
  c+=daylight*pane*1.5;
  // A lamp with a warm shade.
  c+=vec3(1.,.55,.2)*(1.6*exp(-60.*dot(r-vec3(.66,.42,.62),r-vec3(.66,.42,.62))));
  return c;
}
// The late sun comes through another window beside the viewer. q: units of its panes.
float sunny(vec2 q,float soft){
  vec2 e=abs(q)-vec2(1.5,1.);
  vec2 bar=abs(fract(q+vec2(.5,0.))-.5);
  return smoothstep(soft,-soft,max(e.x,e.y))*(1.-.85*smoothstep(.035+soft,.035-soft,min(.5-bar.x,bar.y)));
}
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
          vec3 c=mix(vec3(.05,.022,.012),vec3(.16,.075,.035),.3+.45*vein+.2*hash21(vec2(n,1.)));
          c*=.25+.75*smoothstep(.0,.03,.5-abs(fract(board)-.5));
          // Old drops of ink.
          vec2 cell=floor(at.xy*2.3),spot=fract(at.xy*2.3)-.5;
          float h=hash21(cell),r=length(spot-.5*vec2(h-.5,fract(h*7.)-.5));
          c=mix(c,mix(dye[0],dye[1],fract(h*13.))*.16,.6*step(.72,h)*smoothstep(.09,.07,r*(1.+1.4*fract(h*31.))));
          vec2 o=abs(at.xy)-vec2(${f(pond.x + 0.14)},${f(pond.y + 0.14)});
          c*=mix(.25,1.,smoothstep(0.,.5,length(max(o,0.))));
          c*=mix(1.,.35,smoothstep(.8,0.,${f(wall)}-at.y));
          vec2 q=vec2(at.x+1.1-.5*at.y,at.y+.35)*vec2(.62,.7);
          c*=.6+vec3(3.4,2.5,1.55)*sunny(q,.06);
          vec3 v=normalize(at-cameraPosition);
          c+=room(reflect(v,normalize(vec3(.03*g.xy,1.))))*.05;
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
        vec3 garden(vec2 p){
          vec3 c=mix(vec3(1.,.66,.36),vec3(.34,.52,.86),smoothstep(-.35,1.1,p.y));
          c=mix(c,vec3(1.,.8,.55),.5*bell((p.y-.18-.12*noise(p*vec2(2.,7.)))*5.));
          c+=vec3(1.,.7,.35)*.8*exp(-9.*dot(p-vec2(.25,-.05),p-vec2(.25,-.05)));
          // Two rows of firs in the snow.
          for(int i=0;i<2;i++){
            float k=float(i),x=p.x*(3.4-1.3*k)+.37*k+7.,n=floor(x),h=hash21(vec2(n,k));
            float up=(p.y+.52+.22*k)*(1.6-.35*k),fir=up/(.75+.4*h),step_=fract(fir*4.);
            float side=abs(fract(x)-.5);
            float in_=smoothstep(.05,-.05,side-.46*(1.-fir)*(.72+.42*(1.-step_)))*step(0.,up);
            c=mix(c,mix(vec3(.2,.27,.42),vec3(.05,.09,.13),k)+.3*smoothstep(.4,.0,step_)*vec3(.5,.55,.7),in_);
          }
          float snow=smoothstep(.02,-.03,p.y+.62-.07*sin(3.*p.x+1.));
          return mix(c,mix(vec3(.42,.5,.72),vec3(.95,.74,.6),smoothstep(-1.1,-.6,p.y)),snow);
        }
        void main(){
          vec2 p=at.xz;
          vec4 g=fieldAt(neuralA,field1,16,p*.7);
          float grain=fbm(p*vec2(9.,7.))+.5*noise(p*40.);
          vec3 c=vec3(.03,.052,.078)*(.8+.35*grain+.08*g.x);
          // Boards along the foot of it.
          float low=smoothstep(.63,.62,p.y);
          float gap=abs(fract(p.x*1.6)-.5);
          c=mix(c,vec3(.062,.036,.026)*(.8+.4*noise(p*vec2(30.,2.)))*(1.-.6*smoothstep(.47,.49,gap)),low);
          c*=1.-.6*bell((p.y-.6)*22.);
          // The sun, seen through its own window, with the prints in the way of it.
          vec2 q=vec2(p.x-.75-.42*(p.y-2.2),p.y-2.2)*vec2(.45,.72);
          float sun=sunny(q,.035);
          for(int i=0;i<3;i++){
            vec2 e=abs(p-vec2(${f(line.gap)}*float(i-1)+.54,${f(line.z - 0.46 - 0.59)}))-vec2(1.05,.59);
            sun*=1.-.75*smoothstep(.07,-.07,max(e.x,e.y));
          }
          c=c*.8+vec3(.1,.118,.088)*sun*(.8+.35*grain)*(.9+.2*lightLevel.x);
          c*=.55+.6*exp(-.05*dot(p-vec2(.3,2.),p-vec2(.3,2.)));
          // The window at the back.
          vec2 e=p-vec2(-4.52,2.2),box=abs(e)-vec2(.54,1.04);
          float hole=max(box.x,box.y);
          vec2 bar=abs(fract(e/vec2(.54,.6933)+vec2(0.,.5))-.5)*vec2(.54,.6933);
          c+=vec3(.5,.3,.16)*.22*exp(-1.6*max(0.,hole));
          float frame=smoothstep(.13,.12,hole);
          vec3 oak=vec3(.2,.095,.045)*(.7+.5*noise(e*vec2(8.,40.)))*(1.+.7*smoothstep(.04,.0,abs(hole-.05)));
          c=mix(c,oak,frame);
          float pane=smoothstep(.0,-.01,hole)*smoothstep(.022,.03,min(bar.x,bar.y));
          c=mix(c,garden(e)*(.95+.12*lightLevel.y),pane);
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
      -4,
    ),
  );
}

// The tray, the line, the shelves, the needle and the comb.
export function workshop(w) {
  bench(w);
  const b = new Parts(w, 3),
    board = wood(0x6a3719),
    dark = wood(0x3a1d0f),
    { x, y } = pond;
  for (const s of [-1, 1]) {
    b.soft(board, 0, s * (y + 0.07), 0.02, 2 * x + 0.28, 0.14, 0.22);
    b.soft(board, s * (x + 0.07), 0, 0.02, 0.14, 2 * y + 0.02, 0.22);
    for (const t of [-1, 1]) {
      b.soft(brass, s * (x + 0.07), t * (y + 0.07), 0.125, 0.16, 0.16, 0.02);
      b.cyl(metal(0xf2c878, 0.8), s * (x + 0.07), t * (y + 0.07), 0.14, 0.022, 0.02, [RIGHT], 16);
    }
    // The posts stand in heavy feet.
    b.cyl(dark, s * line.end, line.y, 1.09, 0.045, 2.38, [RIGHT], 16);
    b.soft(dark, s * line.end, line.y, -0.03, 0.36, 0.36, 0.14);
    b.ball(brass, s * line.end, line.y, 2.3, 0.065);
  }
  const jar = (tint, u, v, z, wide, tall) => {
    b.cyl(tint, u, v, z + tall / 2, wide, tall, [RIGHT], 24);
    b.cyl(metal(0xd8d4cc, 0.5), u, v, z + tall + 0.012, wide * 1.06, 0.03, [RIGHT], 24);
  };
  // Jars of ink with their brushes on the bench behind the tray. The brushes
  // are their own meshes: ink is flicked from them (ebru-hands.js).
  const brushes = [],
    hair = new Parts(w, 4);
  const inks = [...sets.flatMap((s) => s.slice(1)), ...grounds.map((g) => g.inks[1])];
  for (let i = 0; i < 9; i++) {
    const u = -2.24 + 0.56 * i + 0.07 * Math.sin(i * 5),
      tall = 0.2 + 0.05 * (i % 3);
    jar(inks[(i * 7) % inks.length], u, 1.95, -0.1, 0.105, tall);
    if (i % 2) continue;
    const group = new T.Group(),
      tip = new T.Vector3(0.11, 0.05, 0.32);
    group.position.set(u, 1.95, tall - 0.12);
    hair.rod(wood(0xb98a56), [0, 0, 0], tip.toArray(), 0.012, 8);
    hair.ball(0x2a1a10, tip.x, tip.y, tip.z + 0.03, 0.022, 0.022, 0.055);
    hair.bake(group);
    w.scene.add(group);
    brushes.push({ group, tip, ink: new T.Color(inks[(i * 7) % inks.length]) });
  }
  // Shelves with more of them, and paper in rolls.
  for (let i = 0; i < 3; i++) {
    const z = 1.0 + 0.72 * i;
    b.soft(board, 4.5, wall - 0.17, z, 1.2, 0.34, 0.06);
    for (const s of [-0.45, 0.45]) b.soft(dark, 4.5 + s, wall - 0.12, z - 0.1, 0.06, 0.2, 0.16);
    if (i === 1)
      for (let k = 0; k < 5; k++) {
        const u = 4.05 + 0.2 * (k % 3) + (k > 2 ? 0.1 : 0);
        b.cyl(
          k % 2 ? 0xe9dcc0 : 0xd6c49e,
          u,
          wall - 0.18,
          z + 0.13 + (k > 2 ? 0.17 : 0),
          0.095,
          0.3,
          null,
          20,
        );
      }
    for (let k = 0; k < (i === 1 ? 2 : 4); k++) {
      const u = (i === 1 ? 4.68 : 4.1) + 0.265 * k;
      jar(inks[(k * 5 + i * 3) % inks.length], u, wall - 0.18, z + 0.03, 0.09, 0.24 + 0.07 * ((k * 5) % 3));
    }
  }
  b.bake();
  const pegs = [0, 1, 2].map((i) => {
    const group = new T.Group();
    for (const s of [-1, 1]) {
      const u = (i - 1) * line.gap + 0.88 * s;
      b.soft(wood(0xd39a58), u, line.y - 0.012, line.z - 0.01, 0.05, 0.05, 0.17);
      b.ring(metal(0xcfd3d8, 0.8), u, line.y - 0.012, line.z, 0.034, 0.009, [RIGHT]);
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
          gl_FragColor=vec4(vec3(.72,.55,.34)*(.35+.4*ply)*(.55+.5*max(0.,dot(nor,vec3(-.4,-.5,.75)))),1.);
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
  // An awl: a steel point, a brass collar and a turned handle.
  b.at(
    0,
    0,
    0,
    new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(0.42, -0.3, 0.86).normalize(),
    ),
    () => {
      b.cyl(metal(0xf0eee8, 1), 0, 0.17, 0, 0.004, 0.36, null, 12, 3);
      b.lathe(
        metal(0xf0b858, 0.9),
        0,
        0.33,
        0,
        [
          [0.012, 0],
          [0.03, 0.01],
          [0.026, 0.05],
          [0.034, 0.06],
          [0.034, 0.1],
          [0.02, 0.11],
        ],
        24,
      );
      b.lathe(
        wood(0xa03a20),
        0,
        0.43,
        0,
        [
          [0.026, 0],
          [0.04, 0.03],
          [0.034, 0.08],
          [0.056, 0.2],
          [0.06, 0.28],
          [0.046, 0.38],
          [0.028, 0.42],
          [0, 0.43],
        ],
        28,
      );
    },
  );
  b.bake(needle);
  b.soft(wood(0xb06d35), 0, 0, 0.3, 0.13, 1, 0.07);
  b.soft(brass, 0, 0, 0.262, 0.06, 0.995, 0.02);
  b.bake(wood_);
  const many = (geometry, count) => {
    const mesh = new T.InstancedMesh(geometry, w.material, count);
    const finish = new Float32Array(3 * count).map((_, i) => (i % 3 === 2 ? 0 : 1));
    geometry.setAttribute('finish', new T.InstancedBufferAttribute(finish, 3));
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * count).fill(0.8), 3);
    mesh.frustumCulled = false;
    return mesh;
  };
  const pins = many(new T.CylinderGeometry(0.008, 0.004, 0.27, 6).rotateX(RIGHT), 40);
  comb.add(pins);
  // Ink that is thrown up when somebody jumps in.
  const drops = many(new T.SphereGeometry(1, 12, 8), 60),
    dyes = sets.map((s) => s.map((c) => color(c))),
    m = new T.Matrix4();
  drops.count = 0;
  w.scene.add(drops);
  const spray = (list) => {
    drops.count = list.length;
    list.forEach(({ p, set, tint, size }, i) => {
      drops.setMatrixAt(i, m.makeScale(size, size, size).setPosition(...p));
      drops.setColorAt(i, dyes[set][tint]);
    });
    drops.instanceMatrix.needsUpdate = drops.instanceColor.needsUpdate = true;
  };
  return { needle, comb, board: wood_, pins, pegs, spray, brushes };
}
