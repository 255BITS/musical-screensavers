import * as T from 'three';
import { Parts, RIGHT, brass, gold, lit, parcel, snow, star, velvet, wood } from '../craft.js';
import { TAU } from '../random.js';
import { contacts } from '../shadows.js';
import { additive, shader, uniform } from '../world.js';

const { sin, cos } = Math;
const lacquer = wood(0xa3142a),
  holly = wood(0x126055),
  pine = 0x1d5b45,
  painted = wood(0xf0e2cc);
export const glass = { y: 3.7, radius: 9.6 };
const sill = -5.6;

const vertex = /* glsl */ `
varying vec3 pos,out3;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  pos=p.xyz;
  out3=normalize(position);
  gl_Position=projectionMatrix*viewMatrix*p;
}
`;
const fragment = /* glsl */ `
uniform vec4 rings[8]; // where a reindeer went through, and when
uniform float clock,present,inner;
varying vec3 pos,out3;
void main(){
  vec3 v=normalize(cameraPosition-pos);
  float facing=abs(dot(v,out3));
  float rim=pow(1.-facing,3.2);
  vec3 r=reflect(-v,out3);
  // The lamps of the room behind us, and its tall window.
  float pane=smoothstep(.1,.02,abs(r.x+.52)-.13)*smoothstep(.1,.02,abs(r.y-.42)-.24)*step(0.,r.z);
  pane*=1.-.7*smoothstep(.02,.008,abs(r.x+.52))-.7*smoothstep(.02,.008,abs(r.y-.42))*step(.02,abs(r.x+.52));
  float lamp=smoothstep(.992,.999,dot(r,normalize(vec3(.62,.3,.7))));
  vec3 c=vec3(.42,.62,.95)*rim*.62+vec3(1.,.72,.42)*(pane*.08+lamp*.55)*(1.-inner);
  c+=vec3(1.,.6,.28)*rim*smoothstep(.1,-.5,out3.y)*.6;
  for(int i=0;i<8;i++){
    float age=clock-rings[i].w;
    float d=acos(clamp(dot(out3,rings[i].xyz),-1.,1.));
    float ripple=exp(-pow((d-.28*age)*34.,2.))+.5*exp(-pow((d-.19*age)*40.,2.));
    c+=vec3(1.,.82,.52)*ripple*smoothstep(0.,.08,age)*exp(-1.3*age)*.55;
  }
  gl_FragColor=vec4(c*present,1.);
}
`;

// A bow of brass to wind the works with.
function key(b) {
  b.at(cos(0.5) * 10.05, -3.1, sin(0.5) * 10.05, [0, -0.5, 0], () => {
    b.cyl(gold, 0.1, 0, 0, 0.62, 0.3, [0, 0, RIGHT], 24);
  });
}

// The room around the snow globe: what it stands on, and the window behind.
export function room(w) {
  const b = new Parts(w, w.seed ^ 0x610be);
  b.lathe(
    lacquer,
    0,
    0,
    0,
    [
      [0, sill],
      [10.9, sill],
      [11.1, sill + 0.35],
      [10.7, sill + 0.8],
      [10.1, sill + 1.05],
      [9.75, -1.15],
      [10.05, -0.75],
      [9.85, -0.2],
      [9.05, 0.02],
      [8.7, -0.35],
    ],
    96
  );
  for (const [r, y, s] of [
    [11.05, sill + 0.36, 0.13],
    [10.2, sill + 1.06, 0.1],
    [9.86, -1.2, 0.1],
    [10.02, -0.74, 0.12],
    [9.12, 0.02, 0.15],
  ])
    b.ring(gold, 0, y, 0, r, s, [RIGHT], 128);
  for (let i = 0; i < 24; i++) {
    b.at(0, 0, 0, [0, (i * TAU) / 24, 0], () => {
      b.ball(gold, 0, -2.86, 9.86, 1.02, 0.86, 0.1, null, 20);
      b.ball(i % 2 ? holly : lacquer, 0, -2.86, 9.9, 0.92, 0.76, 0.1, null, 20);
      star(b, 0, -2.86, 10.06, 0.36, gold, false);
      b.lamp(1.29, -2.86, 9.86, 0.1, 0xffc46a, 2.2, 4, i);
    });
  }
  key(b);
  // The sill, and what December leaves on it.
  b.box(wood(0x6b3a26), 0, sill - 0.5, 6, 130, 1, 54);
  b.box(painted, 0, sill + 0.5, -21.4, 130, 1.2, 1.4);
  const shadows = [[0, sill + 0.03, 0, 14.5, 13.6, 0.92]];
  for (const side of [-1, 1]) {
    b.box(painted, side * 28, 10, -21, 2.2, 42, 1.4);
    b.box(wood(0x4b2430), side * 47, 10, -21.8, 36, 44, 1);
    // Curtains, drawn aside.
    for (let k = 0; k < 9; k++) {
      const x = side * (29.6 + 1.35 * k);
      b.cyl(velvet(k % 2 ? 0x8d1426 : 0xa81a30), x, 9, -19.6 + 0.5 * (k % 2), 0.98, 40, null, 14);
    }
    const tall = side < 0 ? 5.2 : 3.6;
    for (const [x, z, h, r] of [
      [19.2, 2.4, tall, 0.92],
      [22.4, 0.4, 8.6 - tall, 0.92],
    ]) {
      b.cyl(brass, side * x, sill + 0.14, z, r * 1.75, 0.28, null, 32);
      b.cyl(0xf4e4c8, side * x, sill + 0.2 + h / 2, z, r, h, null, 28);
      b.cyl(lit(0xffbd74, 0.8), side * x, sill + 0.2 + h - 0.25, z, r * 1.01, 0.5, null, 28);
      b.ball(lit(0xffd48a, 5), side * x, sill + h + 0.75, z, 0.17, 0.5, 0.17);
      b.glow(side * x, sill + h + 0.8, z, 3.2, 0xffa24a, 0.55, x);
      shadows.push([side * x, sill + 0.03, z, r * 2.6, r * 2.3, 0.8]);
    }
    parcel(b, side * 16.6, sill, 9.4, 3.2, 2.1, 2.6, side < 0 ? 0x145477 : 0x0a6655, gold, 0.4 * side);
    shadows.push([side * 16.6, sill + 0.03, 9.4, 3, 2.6, 0.75]);
    for (let k = 0; k < 4; k++) {
      const x = side * (13.6 + 2.1 * k),
        z = 13.4 - 0.9 * k + 0.8 * (k % 2);
      b.ball([0xc3172f, 0xe9b04e, 0x176a5b, 0xd9e6f2][k], x, sill + 0.78, z, 0.78, 0.78, 0.78, null, 24);
      b.cyl(gold, x + 0.16, sill + 1.58, z, 0.18, 0.2);
      shadows.push([x, sill + 0.03, z, 1.1, 1, 0.7]);
    }
  }
  // Fir and lights along the foot of the window.
  const rng = b.random;
  for (let i = 0; i < 260; i++) {
    const x = -27 + (54 * i) / 259;
    const a = rng() * TAU,
      tip = 1 + 0.7 * rng();
    b.rod(
      i % 4 ? pine : 0x2f7d5c,
      [x, sill + 1.7, -20],
      [x + 1.2 * (rng() - 0.5), sill + 1.75 + tip * 0.75 * sin(a), -20 + tip * Math.abs(cos(a))],
      0.24,
      5,
      0.1
    );
    if (i % 5 === 0)
      b.lamp(x, sill + 1.8 + 0.6 * sin(a), -18.9, 0.13, [0xffc46a, 0xff5a3c, 0x7fe0c0][i % 3], 2.4, 5, i);
  }
  b.box(snow, 0, sill + 0.6, -23.4, 62, 1.4, 2.6);
  const mesh = b.bake();
  contacts(w, shadows);

  const crank = new T.Group();
  crank.position.set(cos(0.5) * 10.3, -3.1, sin(0.5) * 10.3);
  crank.rotation.y = -0.5;
  const bow = new T.Group();
  crank.add(bow);
  b.cyl(gold, 1.1, 0, 0, 0.24, 2.2, [0, 0, RIGHT], 18);
  for (const s of [-1, 1]) b.ring(gold, 2.5, 0.86 * s, 0, 0.8, 0.24, [0, RIGHT, 0], 40);
  b.ball(gold, 2.4, 0, 0, 0.36);
  b.bake(bow);
  w.scene.add(crank);

  const rings = Array.from({ length: 8 }, () => new T.Vector4(0, 1, 0, -99));
  const present = uniform(1);
  const shape = new T.SphereGeometry(glass.radius, 96, 64, 0, TAU, 0, Math.acos(-glass.y / glass.radius));
  for (const inner of [1, 0]) {
    const shell = new T.Mesh(
      shape,
      shader(
        {
          clock: w.uniforms.clock,
          rings: uniform(rings),
          present: inner ? uniform(0.7) : present,
          inner: uniform(inner),
        },
        vertex,
        fragment,
        { ...additive, side: inner ? T.BackSide : T.FrontSide }
      )
    );
    shell.position.y = glass.y;
    shell.renderOrder = inner ? 3 : 13;
    shell.frustumCulled = false;
    w.scene.add(shell);
  }
  return { mesh, bow, rings, present };
}
