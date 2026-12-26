import * as T from 'three';
import { Parts, RIGHT, brass, gold, parcel, star, velvet, wood } from '../craft.js';
import { TAU } from '../random.js';
import { fieldsGLSL } from '../neural.js';
import { contacts } from '../shadows.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { indoors, parlor, winterNight } from './parlor.js';

const { sin, cos } = Math;
const walnut = wood(0x4b261a),
  inlay = wood(0x7a4527),
  holly = wood(0x1d4a40);
export const glass = { y: 3.7, radius: 9.6 };
export const top = -5.6; // of the table

// Once round the globe over everything that stands on the table: angle, how far
// out, how high above the table, and how high the leap to the next one goes.
const places = [
  [-0.55, 15, 0, 0],
  [0.62, 15, 0, 4.2],
  [1.02, 15.8, 2.7, 4.6],
  [1.62, 16, 1.5, 2.6],
  [1.95, 14, 0, 0],
  [4.02, 14, 0, 6],
  [4.62, 15.6, 4.2, 6],
  [5.15, 15, 0, 3.6],
];
export const candles = [
  [1.355, 16, 1.7],
  [4.29, 15.2, 3.4],
  [5.42, 15.6, 1.9],
];
const steps = 128;
const on = ([a, r]) => [r * sin(a), r * cos(a)];

// The way round as a table of radius and height, for them and for their trail.
export const course = Array.from({ length: steps }, (_, k) => {
  const lap = (k * TAU) / steps,
    a = lap < places[0][0] + TAU ? lap : lap - TAU;
  const i = places.findLastIndex((p) => p[0] <= a);
  const from = places[i],
    to = places[i + 1] ?? [places[0][0] + TAU, ...places[0].slice(1)];
  const u = (a - from[0]) / (to[0] - from[0]);
  const height = from[2] + (to[2] - from[2]) * u;
  // The leap is a parabola through both ends and its own top.
  const rise = from[3] ? from[3] - (from[2] + to[2]) / 2 : 0;
  return new T.Vector2(from[1] + (to[1] - from[1]) * u, top + height + 4 * rise * u * (1 - u));
});
export function along(angle) {
  const v = ((((angle / TAU) % 1) + 1) % 1) * steps,
    k = Math.floor(v) % steps,
    u = v - Math.floor(v);
  const a = course[k],
    b = course[(k + 1) % steps];
  return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u];
}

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
${fieldsGLSL}
uniform int frostRow;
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
  // Fine frost catches the room light near the edge. The front stays
  // transparent over the village. Facets are fixed to the curved glass.
  if(inner<.5 && facing<.85){
    vec2 tile=vec2(atan(out3.x,out3.z)*20.37183,out3.y*28.);
    ivec2 id=ivec2(floor(tile)) & ivec2(127,31);
    vec4 facet=texelFetch(neuralA,ivec2(id.x,frostRow+id.y),0);
    vec2 grain=fract(tile)-.5-.23*facet.xy;
    float ice=exp(-18.*dot(grain,grain))*(.5+.42*facet.z);
    float glint=pow(max(.0,dot(r,normalize(vec3(.43,.22,.7)+.38*facet.xyw))),12.);
    c+=vec3(.61,.83,1.)*(1.-smoothstep(.08,.85,facing))*ice*(.32+.88*glint);
  }
  for(int i=0;i<8;i++){
    float age=clock-rings[i].w;
    float d=acos(clamp(dot(out3,rings[i].xyz),-1.,1.));
    vec2 ringsAt=(d-vec2(.28,.19)*age)*vec2(34.,40.);
    float ripple=dot(exp(-ringsAt*ringsAt),vec2(1.,.5));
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

const flame = /* glsl */ `
uniform vec3 wicks[3];
uniform vec2 gust[3]; // how high it burns, and which way it leans
uniform float clock;
varying vec2 st;
varying float power;
void main(){
  vec4 eye=viewMatrix*vec4(wicks[gl_InstanceID],1.);
  vec2 g=gust[gl_InstanceID];
  power=g.x;
  st=position.xy*vec2(3.4,3.4)+vec2(0.,.4);
  float up=max(0.,st.y);
  eye.xy+=st;
  st.x-=up*up*(.35*g.y+.03*sin(clock*7.+float(gl_InstanceID)*2.));
  gl_Position=projectionMatrix*eye;
}
`;
const burning = /* glsl */ `
varying vec2 st;
varying float power;
void main(){
  float tall=1.75*max(.08,power),y=st.y/tall;
  float body=.34*sqrt(max(0.,y+.08))*(1.-y)*1.9*min(1.,.5+.5*power);
  float edge=smoothstep(body+.03,body-.06,abs(st.x))*step(-.08,y)*step(y,1.);
  vec3 c=mix(vec3(1.9,.62,.1),vec3(2.1,1.5,.72),smoothstep(body,0.,abs(st.x)*1.5+.12*y))*edge;
  c*=mix(.55,1.,smoothstep(0.,.28,y));
  vec2 q=st-vec2(0.,.5*tall);
  float far=max(0.,1.-dot(st,st)/9.);
  c+=vec3(1.,.42,.1)*(.34*exp(-1.1*dot(q,q))*far)*power;
  gl_FragColor=vec4(c,1.);
}
`;

// What the globe stands on, and the room it stands in.
export function* room(w) {
  const home = indoors(w);
  yield* parlor(w, home);
  yield;
  const b = new Parts(home, w.seed ^ 0x610be);
  b.lathe(
    walnut,
    0,
    0,
    0,
    [
      [0, top],
      [10.9, top],
      [11.1, top + 0.35],
      [10.7, top + 0.8],
      [10.1, top + 1.05],
      [9.75, -1.15],
      [10.05, -0.75],
      [9.85, -0.2],
      [9.05, 0.02],
      [8.7, -0.35],
    ],
    96
  );
  for (const [r, y, s] of [
    [11.05, top + 0.36, 0.13],
    [10.2, top + 1.06, 0.1],
    [9.86, -1.2, 0.1],
    [10.02, -0.74, 0.12],
    [9.12, 0.02, 0.15],
  ])
    b.ring(gold, 0, y, 0, r, s, [RIGHT], 128);
  for (let i = 0; i < 24; i++) {
    b.at(0, 0, 0, [0, (i * TAU) / 24, 0], () => {
      b.ball(gold, 0, -2.86, 9.86, 1.02, 0.86, 0.1, null, 20);
      b.ball(i % 2 ? holly : inlay, 0, -2.86, 9.9, 0.92, 0.76, 0.1, null, 20);
      star(b, 0, -2.86, 10.06, 0.36, gold, false);
      b.lamp(1.29, -2.86, 9.86, 0.1, 0xffc46a, 2.2, 4, i);
    });
  }
  yield;
  key(b);
  // The table, laid for the evening.
  for (let k = 0; k < 13; k++)
    b.box(wood([0x6e3a20, 0x794226, 0x64331c][(k * 5) % 3]), 0, top - 0.6, -13.4 + 5 * k, 90, 1, 4.94);
  b.cyl(velvet(0x6d1a24), 0, top - 0.06, 0, 19.6, 0.1, null, 96);
  b.cyl(velvet(0x1f4438), 0, top - 0.04, 0, 18.7, 0.1, null, 96);
  b.ring(gold, 0, top, 0, 17.9, 0.07, [RIGHT], 128);
  const shadows = [[0, top + 0.05, 0, 14.5, 13.6, 0.85]];
  const gift = (k, width, base, height, tint, ribbon) => {
    const [x, z] = on(places[k]);
    parcel(b, x, top + base, z, width, height, width * 0.86, tint, ribbon, places[k][0] + 0.2);
    if (!base) shadows.push([x, top + 0.05, z, width * 0.95, width * 0.8, 0.75]);
  };
  gift(2, 4, 0, 2.35, 0x8f2230, gold);
  gift(6, 4.8, 0, 2.3, 0x2d5a6b, gold);
  gift(6, 3.4, 2.3, 1.6, 0xd9c49a, wood(0x8f2230));
  // Somebody was reading.
  const [bx, bz] = on(places[3]);
  for (const [k, tint] of [0x24564a, 0x7c2230, 0x2d4470].entries()) {
    b.box(tint, bx, top + 0.25 + 0.5 * k, bz, 4.6 - 0.4 * k, 0.5, 3.6 - 0.3 * k, [0, 0.3 * k + 0.1, 0]);
    b.box(0xf3e6c8, bx + 0.05, top + 0.25 + 0.5 * k, bz, 4.5 - 0.4 * k, 0.36, 3.66 - 0.3 * k, [
      0,
      0.3 * k + 0.1,
      0,
    ]);
  }
  shadows.push([bx, top + 0.05, bz, 4, 3, 0.7]);
  const wicks = candles.map(([a, r, h], i) => {
    const [x, z] = on([a, r]);
    b.cyl(brass, x, top + 0.12, z, 1.3, 0.24, null, 32);
    b.ring(brass, x, top + 0.26, z, 1.25, 0.1, [RIGHT], 40);
    b.cyl(0xf6e6c8, x, top + 0.2 + h / 2, z, 0.62, h, null, 28);
    b.cyl(0x281620, x, top + h + 0.3, z, 0.05, 0.3);
    shadows.push([x, top + 0.05, z, 2.2, 2, 0.75]);
    home.point(6 + i, x, top + h + 1.4, z + 0.6, 0xff9d4c, 15, 17);
    return new T.Vector3(x, top + h + 0.38, z);
  });
  b.bake();
  contacts(w, shadows);

  const gust = wicks.map(() => new T.Vector2(1, 0));
  w.scene.add(
    noCull(
      billboards(wicks.length, {}),
      shader(
        { clock: w.uniforms.clock, wicks: uniform(wicks), gust: uniform(gust) },
        flame,
        burning,
        additive
      ),
      8
    )
  );
  // The night in the globe hides the room until the lens is outside.
  const cut = Math.acos(-glass.y / glass.radius);
  const night = winterNight(w, glass.radius - 0.06, cut);
  night.position.y = glass.y;
  w.scene.add(night);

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
  const present = uniform(1),
    deep = uniform(0.7);
  const shape = new T.SphereGeometry(glass.radius, 96, 64, 0, TAU, 0, cut);
  for (const inner of [1, 0]) {
    const shell = new T.Mesh(
      shape,
      shader(
        {
          ...w.uniforms,
          rings: uniform(rings),
          present: inner ? deep : present,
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
  return { bow, rings, present, deep, wicks, gust, night, uniforms: home.uniforms };
}
