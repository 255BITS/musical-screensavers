import * as T from 'three';
import { Parts, RIGHT, brass, gold, lit, velvet, wood } from '../craft.js';
import { fir } from '../greens.js';
import { mantel } from '../mantel.js';
import { TAU } from '../random.js';
import { additive, color, noCull, shader, uniform } from '../world.js';
import { glowFragment, glowVertex, solidFragment, solidVertex } from '../shaders.js';

const { sin, cos } = Math;
const ten = () => Array.from({ length: 10 }, () => new T.Vector4(0, 0, 0, 0));

// Another world with the same clock and music and a light of its own: under
// the glass it is a winter night, and out here somebody has lit the fire.
export function indoors(w) {
  const uniforms = {
    ...w.uniforms,
    skyLight: uniform(color(0xffc58e, 0.5)),
    bounce: uniform(color(0x7c3420, 0.6)),
    keyLight: uniform(color(0xffb070, 0.62)),
    keyDir: uniform(new T.Vector3(-0.5, 0.5, 0.7)),
    fogColor: uniform(color(0x2a1610)),
    fogRange: uniform(new T.Vector2(400, 400)),
    localPos: uniform(ten()),
    localTint: uniform(ten()),
  };
  const glow = shader(uniforms, glowVertex, glowFragment, additive);
  return Object.assign(Object.create(w), {
    uniforms,
    material: shader(uniforms, solidVertex, solidFragment),
    glowMesh(data) {
      const mesh = w.glowMesh(data);
      mesh.material = glow;
      return mesh;
    },
    point(i, x, y, z, tint, power, range, flame = 0) {
      const c = color(tint, power);
      uniforms.localTint.value[i].set(c.r, c.g, c.b, flame);
      uniforms.localPos.value[i].set(x, y, z, 1 / (range * range));
    },
  });
}

// The far end of the living room, a good way behind the table.
const floor = -42,
  far = -140,
  scale = 17,
  hearth = -76;

export function* parlor(w, home) {
  const b = new Parts(home, w.seed ^ 0x3a7e);
  const green = 0x2d5140,
    cream = 0xd8c3a0;
  b.box(green, 0, 95, far - 14, 460, 340, 2);
  for (let k = -22; k <= 22; k++) b.box(0x3b6650, k * 10, 95, far - 12.9, 3.2, 340, 0.3);
  b.box(cream, 0, floor + 6, far - 12.4, 460, 12, 1.4);

  // The fireplace of the other evenings, at the size of this room.
  const group = new T.Group();
  group.position.set(hearth, floor, far);
  group.scale.setScalar(scale);
  w.scene.add(group);
  const glow = ten();
  const by = Object.assign(Object.create(home), {
    scene: group,
    uniforms: { ...home.uniforms, localTint: uniform(glow) },
    point(i, x, y, z, tint, power, range, flame) {
      home.point(i, hearth + scale * x, floor + scale * y, far + scale * z, tint, 0, scale * range, flame);
      const c = color(tint, power);
      glow[i].set(c.r, c.g, c.b, flame);
    },
  });
  b.at(hearth, floor, far, null, () => mantel(by, b, 0), scale);
  // What is a step away there is seventeen steps here.
  w.updates.push(() => {
    for (const i of [0, 2, 3, 4, 5]) {
      const { x, y, z, w: flame } = glow[i];
      home.uniforms.localTint.value[i].set(x, y, z, 0).multiplyScalar(95).w = flame;
    }
  });

  yield;
  // A window with the same night in it as under the glass.
  const wx = 62,
    wy = 12;
  b.box(lit(0x14306e, 0.7), wx, wy, far - 11.5, 42, 66, 0.4);
  // Neighbours: hills, snow on the ground, two houses with somebody at home.
  b.ball(lit(0x2a4a86, 0.7), wx - 9, wy - 17, far - 11.4, 24, 13, 0.1, null, 32);
  b.ball(lit(0x35589a, 0.7), wx + 14, wy - 19, far - 11.35, 17, 11, 0.1, null, 32);
  b.box(lit(0x7f9cd6, 0.62), wx, wy - 26, far - 11.2, 42, 14, 0.2);
  for (const [x, y, s] of [
    [-10.5, -30, 0.95],
    [10.5, -30.5, 0.8],
  ]) {
    b.box(lit(0x33203a, 0.9), wx + x, wy + y + 4 * s, far - 11.1, 11 * s, 9 * s, 0.2);
    b.polygon(
      lit(0xb4c8f2, 0.7),
      [
        [wx + x - 7.4 * s, wy + y + 8 * s],
        [wx + x, wy + y + 15 * s],
        [wx + x + 7.4 * s, wy + y + 8 * s],
      ],
      far - 11,
      0.2,
    );
    for (const k of [-1, 1])
      b.box(lit(0xffb55a, 1.5), wx + x + 2.6 * k * s, wy + y + 4.4 * s, far - 10.95, 2.4 * s, 3.4 * s, 0.1);
  }
  for (let k = 0; k < 16; k++) {
    const x = ((k * 13.7) % 38) - 19;
    b.ball(
      lit(0xdfe9ff, 1.2),
      wx + x,
      wy + 8 + ((k * 7.3) % 23),
      far - 11,
      0.22 + 0.1 * (k % 3),
      undefined,
      0.1,
    );
  }
  for (const x of [-21, 0, 21]) b.box(cream, wx + x, wy, far - 10.6, x ? 2.6 : 1.5, 68, 1.6);
  for (const y of [-33, -11, 11, 33]) b.box(cream, wx, wy + y, far - 10.6, 44, y % 33 ? 1.3 : 2.8, 1.6);
  for (const [x, y] of [
    [-10.5, -32],
    [10.5, -32],
    [-10.5, -10.4],
    [10.5, -10.4],
  ])
    b.soft(lit(0xb9d2ff, 0.5), wx + x, wy + y + 1.6, far - 10.9, 18.6, 2.6, 1.2, null, 0.4);
  for (const side of [-1, 1])
    for (let k = 0; k < 6; k++)
      b.cyl(velvet(k % 2 ? 0x8d1426 : 0xa81a30), wx + side * (23 + 2.6 * k), wy, far - 9 + (k % 2), 1.9, 78);
  b.cyl(brass, wx, wy + 38, far - 8, 0.9, 84, [0, 0, RIGHT]);

  yield;
  // The tree, with more lights than branches.
  const x = 118,
    z = far + 10,
    tall = 76;
  fir(b, x, floor - 4, z, tall, { iced: false, festive: true, broad: 0.36 });
  for (let i = 0; i < 150; i++) {
    const u = (i + 0.5) / 150,
      a = i * 2.39996;
    const r = 0.36 * tall * (1.02 - 0.93 * u);
    const tint = [0xffc46a, 0xffd99a, 0xff5136, 0x5fd6a8, 0xffc46a][i % 5];
    const y = floor - 4 + tall * (0.13 + 0.83 * u);
    if (i % 3) b.lamp(x + r * sin(a), y, z + r * cos(a), 0.55, tint, 3, 5, i);
    else b.ball([gold, 0xc3172f, 0xe9b04e][(i / 3) % 3], x + r * sin(a), y, z + r * cos(a), 1.5);
  }
  // Books, in the corner past it.
  for (let row = 0; row < 5; row++) {
    b.box(wood(0x5b2f1e), 160, floor + 16 * row, far - 6, 52, 1.4, 12);
    for (let k = 0; k < 17; k++) {
      const tint = [0x7c2230, 0x24564a, 0xb98a3e, 0x2d4470, 0xc9b189][Math.floor(5 * b.random())];
      b.box(tint, 136 + 2.9 * k, floor + 16 * row + 6, far - 4, 2.4, 10 + 3 * b.random(), 8);
    }
  }
  yield* b.baking();
  home.point(1, x, floor + 34, z + 34, 0xffb867, 900, 90);
  home.point(9, -20, 60, far + 40, 0xffa65c, 1500, 190);
}

// The night the globe has inside, seen against its far wall.
export function winterNight(w, radius, cut) {
  const m = shader(
    w.uniforms,
    /* glsl */ `
varying vec3 dir;
void main(){
  dir=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    /* glsl */ `
uniform float clock;
varying vec3 dir;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.85);}
float ridge(float a,float k){
  return .5*sin(a*3.+k)+.27*sin(a*7.+2.*k)+.13*abs(sin(a*17.+3.*k))+.08*abs(sin(a*39.+k));
}
// The man in the moon, asleep: q goes from -1 to 1 across his face.
vec3 lunar(vec2 q){
  float r=dot(q,q);
  vec3 c=mix(vec3(1.42,1.33,1.12),vec3(.72,.68,.68),smoothstep(.25,1.1,r));
  // Seas, a little to one side as they are.
  vec2 s=q*2.6;
  float sea=.5+.25*sin(s.x*1.7+1.+sin(s.y*2.1))+.25*sin(s.y*2.3-1.3+1.4*sin(s.x*1.9+.6));
  c*=1.-.2*smoothstep(.45,.85,sea);
  float ink=0.;
  for(int i=0;i<2;i++){
    vec2 e=q-vec2(i==0?-.36:.36,.13);
    float lid=abs(e.y+.13-1.9*e.x*e.x);
    ink+=smoothstep(.06,.02,lid)*smoothstep(.26,.2,abs(e.x));
    ink+=.55*smoothstep(.05,.015,abs(e.y-.25+1.3*e.x*e.x))*smoothstep(.24,.16,abs(e.x));
    vec2 cheek=(q-vec2(i==0?-.5:.5,-.3))/vec2(.2,.15);
    c=mix(c,vec3(1.5,1.02,.72),.5*exp(-dot(cheek,cheek)));
  }
  float smile=abs(q.y+.52-.9*q.x*q.x);
  ink+=smoothstep(.055,.02,smile)*smoothstep(.36,.29,abs(q.x));
  float nose=length((q-vec2(.015,-.13))/vec2(.1,.085));
  ink+=.6*smoothstep(.35,.12,abs(nose-1.))*smoothstep(.02,-.05,q.y+.13);
  return mix(c,vec3(.2,.17,.27),.95*min(1.,ink));
}
void main(){
  vec3 d=normalize(dir);
  float a=atan(d.x,-d.z), up=d.y+.385; // from the ground of the village
  vec3 c=mix(vec3(.09,.25,.4),vec3(.012,.03,.12),smoothstep(0.,.75,up));
  c=mix(c,vec3(.004,.01,.05),smoothstep(.6,1.4,up));
  // A green curtain of light, slow as breath.
  float fold=.5+.13*sin(a*2.+.11*clock)+.05*sin(a*6.-.17*clock);
  float veil=smoothstep(fold,fold+.05,up)*exp(-4.5*max(0.,up-fold));
  c+=vec3(.05,.42,.3)*veil*(.5+.3*sin(a*21.+.4*clock+4.*up))*(.4+.6*smoothstep(1.9,.4,abs(a)));
  vec2 g=vec2(a*24.19155,asin(clamp(d.y,-1.,1.))*24.),cell=floor(g);
  float s=hash(cell);
  vec2 q=fract(g)-.5-.6*(vec2(hash(cell+7.),hash(cell+13.))-.5);
  c+=vec3(.85,.92,1.)*step(.72,s)*exp(-dot(q,q)*260.)*(.6+.4*sin(clock*(.8+s)+90.*s))*smoothstep(.2,.45,up);
  vec3 moon=normalize(vec3(-.42,.42,-1.));
  float m=dot(d,moon);
  c+=vec3(1.,.93,.76)*(.16*exp((m-1.)*90.)+.3*exp((m-1.)*700.));
  if(m>.99){
    vec3 right=normalize(cross(vec3(0.,1.,0.),-moon)),top=cross(-moon,right);
    vec2 q=vec2(dot(d,right),dot(d,top))/.093;
    // His head leans a little.
    q=mat2(.985,-.174,.174,.985)*q;
    c=mix(c,lunar(q),smoothstep(1.,.965,length(q)));
  }
  for(int i=0;i<2;i++){
    float f=float(i), h=.33-.1*f+.07*ridge(a,2.+3.7*f);
    float cap=smoothstep(.05+.03*sin(a*31.),.0,h-up);
    vec3 rock=mix(vec3(.05,.1,.21),vec3(.42,.55,.8),cap*(.55+.45*sin(a*23.+up*40.)))*(1.-.25*f);
    c=mix(c,rock,smoothstep(h+.004,h-.004,up));
  }
  // Snow haze where the hills meet the ground.
  c=mix(c,vec3(.17,.22,.4),smoothstep(.16,-.02,up)*.85);
  gl_FragColor=vec4(c,1.);
}`,
    { side: T.BackSide },
  );
  return noCull(new T.SphereGeometry(radius, 64, 40, 0, TAU, 0, cut), m, -2);
}
