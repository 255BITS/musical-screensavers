import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { batch, sheet } from './stage.js';
import { assemble, ball, cut, egg, join, rod, sculpt } from './sculpt.js';

// The lantern dragon. Its scales, its mane and its whiskers are jellyfish. What
// they hold on to is modeled here: a head with a jaw that opens, a body that
// follows the head along one long loop, and four legs. It hunts a pearl, and
// one can see the pearl go down inside it.
const { max, min, abs, hypot, sin, cos } = Math;
const samples = 256;
export const headSeats = 104;
// What a beat lights. act.w is the time since it fell: the light swells for a
// third of a second, then fades at this rate.
export const kindledGLSL = /* glsl */ `
float kindled(float rate){return smoothstep(0.,.35,act.w)*exp(rate*act.w);}
`;
export const long = 11.4;
// Seconds since the call: the snap, and when the pearl is out at the tail.
export const caught = 13,
  out = 18;

// x ahead, y up, z to a side. Both sides are alike.
const skull = (x, y, z) => {
  let d = egg(x, y, z, -0.18, 0.1, 0, 0.52, 0.4, 0.4);
  d = join(d, egg(x, y, z, 0.02, -0.03, 0.27, 0.34, 0.24, 0.18), 0.16);
  d = join(d, rod(x, y, z, [0.2, 0.06, 0], [1.02, 0.02, 0], 0.27, 0.17), 0.16);
  d = join(d, egg(x, y, z, 1.08, 0.08, 0, 0.19, 0.17, 0.2), 0.08);
  d = join(d, rod(x, y, z, [-0.3, 0.02, 0], [-1.15, -0.02, 0], 0.37, 0.38), 0.2);
  return d;
};
const trim = (x, y, z) => {
  // Brow, ridge on the nose, nostrils, lip.
  let d = rod(x, y, z, [0.5, 0.25, 0.17], [0.16, 0.38, 0.35], 0.06, 0.1);
  d = join(d, rod(x, y, z, [0.16, 0.38, 0.35], [-0.3, 0.54, 0.5], 0.1, 0.02), 0.06);
  d = join(d, rod(x, y, z, [1.02, 0.2, 0], [0.4, 0.3, 0], 0.05, 0.06), 0.06);
  d = join(d, egg(x, y, z, 1.14, 0.15, 0.135, 0.105, 0.09, 0.09), 0.06);
  d = join(d, rod(x, y, z, [1.2, -0.05, 0.08], [0.95, -0.09, 0.19], 0.05, 0.05), 0.04);
  d = join(d, rod(x, y, z, [0.95, -0.09, 0.19], [0.5, -0.05, 0.27], 0.05, 0.055), 0.05);
  d = join(d, rod(x, y, z, [0.5, -0.05, 0.27], [0.12, -0.17, 0.38], 0.055, 0.045), 0.05);
  d = join(d, rod(x, y, z, [0.12, -0.17, 0.38], [-0.12, -0.02, 0.47], 0.045, 0.02), 0.05);
  // Antlers with two tines each, and ears behind them.
  let a = rod(x, y, z, [-0.1, 0.42, 0.17], [-0.42, 0.78, 0.31], 0.085, 0.066);
  a = join(a, rod(x, y, z, [-0.42, 0.78, 0.31], [-0.92, 1.02, 0.46], 0.066, 0.046), 0.05);
  a = join(a, rod(x, y, z, [-0.92, 1.02, 0.46], [-1.22, 1.4, 0.52], 0.046, 0.022), 0.05);
  a = join(a, rod(x, y, z, [-0.4, 0.76, 0.3], [-0.3, 1.2, 0.46], 0.052, 0.022), 0.05);
  a = join(a, rod(x, y, z, [-0.9, 1.01, 0.45], [-1.42, 1.04, 0.72], 0.042, 0.02), 0.05);
  const ear = rod(x, y - 0.35 * (z - 0.4), z * 1, [-0.28, 0.24, 0.36], [-0.72, 0.36, 0.72], 0.1, 0.02);
  return min(d, a, ear);
};
const cone = (x, y, z, at, tip, r) => rod(x, y, z, at, tip, r, 0.004);
const fangs = (x, y, z) =>
  min(
    cone(x, y, z, [1.1, -0.09, 0.13], [1.13, -0.36, 0.14], 0.048),
    cone(x, y, z, [0.94, -0.1, 0.18], [0.94, -0.24, 0.18], 0.034),
    cone(x, y, z, [0.8, -0.09, 0.21], [0.79, -0.21, 0.21], 0.032),
    cone(x, y, z, [0.66, -0.08, 0.235], [0.64, -0.2, 0.235], 0.032),
    cone(x, y, z, [0.52, -0.08, 0.26], [0.49, -0.2, 0.26], 0.032),
    cone(x, y, z, [1.2, -0.08, 0.045], [1.22, -0.19, 0.045], 0.026),
  );
const head = (x, y, z) => {
  z = abs(z);
  let d = skull(x, y, z);
  // The roof of the mouth, the eye sockets and the nostrils.
  d = cut(d, egg(x, y, z, 0.62, -0.32, 0, 0.72, 0.27, 0.27), 0.05);
  d = cut(d, egg(x, y, z, 0.3, 0.2, 0.36, 0.17, 0.12, 0.14), 0.05);
  let t = trim(x, y, z);
  t = cut(t, egg(x, y, z, 1.23, 0.17, 0.155, 0.07, 0.042, 0.045), 0.03);
  return min(join(d, t, 0.04), fangs(x, y, z));
};
const jawTeeth = (x, y, z) =>
  min(
    cone(x, y, z, [1.02, -0.2, 0.09], [1.07, 0.0, 0.11], 0.04),
    cone(x, y, z, [0.86, -0.2, 0.13], [0.87, -0.09, 0.14], 0.028),
    cone(x, y, z, [0.72, -0.2, 0.16], [0.72, -0.1, 0.17], 0.028),
    cone(x, y, z, [0.58, -0.21, 0.19], [0.57, -0.11, 0.2], 0.028),
  );
const tongue = (x, y, z) =>
  join(
    rod(x, 1.5 * (y + 0.2) - 0.2, z, [0.1, -0.2, 0], [0.7, -0.2, 0], 0.1, 0.085),
    rod(x, 1.5 * (y + 0.2) - 0.2, z, [0.7, -0.2, 0], [1.0, -0.06, 0], 0.085, 0.02),
    0.05,
  );
const lip = (x, y, z) => {
  let d = rod(x, y, z, [0.0, -0.24, 0.33], [0.55, -0.26, 0.21], 0.085, 0.07);
  d = join(d, rod(x, y, z, [0.55, -0.26, 0.21], [1.02, -0.25, 0.09], 0.07, 0.065), 0.05);
  return join(d, egg(x, y, z, 1.05, -0.28, 0, 0.13, 0.08, 0.13), 0.06);
};
const jaw = (x, y, z) => {
  z = abs(z);
  const d = join(lip(x, y, z), egg(x, y, z, 0.45, -0.33, 0, 0.56, 0.085, 0.24), 0.08);
  return min(d, tongue(x, y, z), jawTeeth(x, y, z));
};
const claws = (x, y, z) =>
  min(
    cone(x, y, z, [0.43, -0.9, 0.1], [0.62, -1.06, 0.1], 0.042),
    cone(x, y, z, [0.37, -0.9, 0.29], [0.52, -1.06, 0.36], 0.04),
    cone(x, y, z, [0.37, -0.9, -0.09], [0.52, -1.06, -0.16], 0.04),
    cone(x, y, z, [-0.07, -0.92, 0.1], [-0.22, -1.04, 0.1], 0.038),
  );
const leg = (x, y, z) => {
  let d = rod(x, y, z, [0.02, 0.02, 0], [-0.16, -0.42, 0.13], 0.2, 0.12);
  d = join(d, rod(x, y, z, [-0.16, -0.42, 0.13], [0.1, -0.8, 0.1], 0.1, 0.07), 0.07);
  for (const [a, b] of [
    [0.43, 0.1],
    [0.37, 0.29],
    [0.37, -0.09],
    [-0.07, 0.1],
  ])
    d = join(d, rod(x, y, z, [0.12, -0.84, 0.1], [a, -0.9, b], 0.075, 0.05), 0.05);
  return min(d, claws(x, y, z));
};
const near = (d) => 1 - smooth(0.004, 0.03, d);

// The way of the head, and with that of all the rest. The camera is at +z.
const way = [
  [10, -3.4, -5.5],
  [7.4, -2.6, -4.8],
  [4.9, -0.4, -3.8],
  [2.2, 1.7, -2.8],
  [-0.8, 1.7, -1.7],
  [-3.2, 0.1, -0.7],
  [-4.9, -1.5, 0.5],
  [-4.7, -2.3, 2.2],
  [-2.7, -1.9, 3.3],
  [-0.1, -0.9, 3.3],
  [2.7, 0.1, 2.5],
  [4.7, 1.3, 1.2],
  [4.3, 2.7, 0],
  [2.2, 3.0, -0.6],
  [-0.4, 2.0, -0.2],
  [-2.8, 0.7, 0.8],
  [-4.6, -0.7, 1.6],
  [-4.2, -1.8, 2.3],
  [-1.8, -2.0, 2.5],
  [1.2, -1.4, 1.9],
  [3.6, -0.5, 1.2],
  [5.6, 0.2, 0.2],
];

export function* wyrm(hand) {
  const fine = [];
  for (let i = 0; i < way.length - 1; i++)
    for (let j = 0; j < 24; j++) {
      const u = j / 24,
        [a, b, c, d] = [-1, 0, 1, 2].map((k) => way[min(way.length - 1, max(0, i + k))]);
      fine.push(
        b.map(
          (x, m) =>
            x +
            0.5 *
              u *
              (c[m] - a[m] + u * (2 * a[m] - 5 * x + 4 * c[m] - d[m] + u * (3 * (x - c[m]) + d[m] - a[m]))),
        ),
      );
    }
  for (const p of fine) p[0] *= hand;
  const far = [0];
  for (let i = 1; i < fine.length; i++)
    far.push(far[i - 1] + hypot(...fine[i].map((x, m) => x - fine[i - 1][m])));
  const length = far.at(-1),
    points = [];
  for (let i = 0, j = 0; i < samples; i++) {
    const s = (length * i) / (samples - 1);
    while (j < fine.length - 2 && far[j + 1] < s) j++;
    const u = (s - far[j]) / (far[j + 1] - far[j]);
    points.push(fine[j].map((x, m) => mix(x, fine[j + 1][m], u)));
  }
  yield;
  const upper = yield* sculpt(head, [-1.2, -0.45, -0.85], [1.35, 1.5, 0.85], 0.034);
  const lower = yield* sculpt(jaw, [-0.12, -0.46, -0.45], [1.25, 0.08, 0.45], 0.034);
  yield;
  const eyes = [1, -1].map((side) => ball([0.29, 0.21, 0.275 * side], 0.12));
  const face = assemble([upper, lower, ...eyes], (x, y, z, a, b, c, part) => {
    const w = abs(z);
    if (part > 1) return [0, 0, 0, part === 2 ? 2 : -2];
    if (part)
      return [near(lip(x, y, w)), near(jawTeeth(x, y, w)), near(tongue(x, y, w)) + smooth(0.1, 0.6, b), 1];
    const roof =
      smooth(0.2, -0.2, b) * smooth(0.05, 0.2, x) * (1 - near(fangs(x, y, w))) * smooth(0.24, 0.2, w);
    return [near(trim(x, y, w)), near(fangs(x, y, w)), roof, 0];
  });
  yield;
  const paw = assemble([yield* sculpt(leg, [-0.32, -1.16, -0.32], [0.72, 0.28, 0.52], 0.036)], (x, y, z) => [
    smooth(-0.35, -0.75, y),
    near(claws(x, y, z)),
    0,
    0,
  ]);
  yield;
  // Where the jellies sit on the head: spread evenly, off the eyes and mouth.
  const seats = [],
    { position: p, normal: n } = upper;
  for (let i = 0; i < 34; i++) {
    const a = (i / 33 - 0.5) * 4.3,
      row = i % 2;
    seats.push([-0.5 - 0.22 * row, 0.02 + 0.42 * cos(a), 0.44 * sin(a), 0.2, 0.5, cos(a), sin(a), 1]);
  }
  const tried = Array.from({ length: 900 }, (_, i) => 3 * Math.floor(((i * 0.61803) % 1) * (p.length / 3)));
  for (let gap = 0.3; seats.length < headSeats; gap *= 0.86)
    for (const o of tried) {
      const [x, y, z] = [p[o], p[o + 1], p[o + 2]];
      const w = abs(z);
      if (seats.length >= headSeats) break;
      if (trim(x, y, w) < 0.05 || n[o + 1] < -0.35 || x > 1.02 || x < -0.55) continue;
      if (hypot(x - 0.3, y - 0.2, w - 0.3) < 0.24) continue;
      if (seats.some((s) => hypot(s[0] - x, s[1] - y, s[2] - z) < gap)) continue;
      seats.push([x, y, z, min(0.135, 0.42 * gap + 0.035), n[o], n[o + 1], n[o + 2], 0]);
    }
  const data = new Float32Array(samples * 4 * 4);
  let up = [0, 1, 0];
  points.forEach((q, i) => {
    const a = points[max(0, i - 1)],
      b = points[min(samples - 1, i + 1)];
    let t = b.map((x, m) => x - a[m]);
    const l = hypot(...t);
    t = t.map((x) => x / l);
    // Carried along without a twist, and always leaning back toward upright.
    up = up.map((x, m) => x + (m === 1 ? 0.035 : 0));
    const k = up.reduce((sum, x, m) => sum + x * t[m], 0);
    up = up.map((x, m) => x - k * t[m]);
    const h = hypot(...up);
    up = up.map((x) => x / h);
    data.set([...q, 0], 4 * i);
    data.set([...up, 0], 4 * (samples + i));
  });
  seats.forEach((s, i) => {
    data.set(s.slice(0, 4), 4 * (2 * samples + i));
    data.set(s.slice(4), 4 * (3 * samples + i));
  });
  const map = new T.DataTexture(data, samples, 4, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  const first = 14.6;
  return {
    face,
    paw,
    map,
    length,
    // What it does so many seconds after it was called.
    at(h, calm) {
      const s = first + (length - first - 3.2) * min(1, h / 24);
      const open = smooth(caught - 2.4, caught - 0.5, h) * (1 - smooth(caught - 0.1, caught + 0.12, h));
      const chew = h > caught ? 0.12 * max(0, sin(9 * (h - caught))) * (1 - smooth(1, 1.6, h - caught)) : 0;
      const sunk = max(0, h - out - 0.3);
      const lead = mix(2.5, 1.02, smooth(caught - 3, caught - 0.05, h)),
        fallen = ((h - caught) / (out - caught)) * (long + 0.9);
      const pearl = h < caught ? lead : 0.75 - fallen;
      const inside = h < caught ? 0 : 1 - smooth(long, long + 0.6, fallen);
      return {
        s,
        gape: 0.1 + 0.62 * open + chew + (calm ? 0 : 0.05 * sin(1.7 * h)),
        pearl: max(-long - 2, pearl),
        size: mix(1, 0.72, inside),
        drop: -10 * (1 - smooth(0.2, 4.2, h)) - 1.1 * sunk * sunk - 0.8 * sunk,
        inside,
        middle: spot(points, s, length),
      };
    },
  };
}
const spot = (points, s, length) => points[Math.round(max(0, min(1, s / length)) * (samples - 1))];

export const wyrmGLSL = /* glsl */ `
uniform highp sampler2D wyrm;
uniform vec4 hunt; // how far the head is, jaw, pearl ahead of the head, its size
uniform vec4 hunter; // presence, pearl inside, length of the way, gather
const float bodyLong=${long.toFixed(2)};
vec4 wyrmRow(int row,float s){
  float x=clamp(s/hunter.z,0.,1.)*${samples - 1}.;
  int i=min(int(x),${samples - 2});
  return mix(texelFetch(wyrm,ivec2(i,row),0),texelFetch(wyrm,ivec2(i+1,row),0),x-float(i));
}
vec3 wyrmLine(float back){
  vec3 c=wyrmRow(0,hunt.x-back).xyz;
  // The swimming runs down the body and grows toward the tail.
  float free=smoothstep(.4,6.,back);
  float w=2.1*clock-1.05*back;
  c.y+=free*(.24*sin(w)+.1*sin(1.7*w+1.));
  c.z+=free*.2*cos(w+.6);
  return c;
}
struct Bone{vec3 at,ahead,top,across;};
Bone boneAt(float back){
  Bone b;
  b.at=wyrmLine(back);
  b.ahead=normalize(wyrmLine(back-.09)-wyrmLine(back+.09));
  vec3 up=wyrmRow(1,hunt.x-back).xyz;
  b.across=normalize(cross(b.ahead,up));
  b.top=cross(b.across,b.ahead);
  return b;
}
Bone skullBone(){
  Bone b=boneAt(.1);
  b.ahead=normalize(wyrmLine(-.9)-wyrmLine(.9));
  // It nods as it swims.
  b.ahead=normalize(b.ahead+b.top*.11*sin(2.1*clock+1.));
  b.across=normalize(cross(b.ahead,wyrmRow(1,hunt.x).xyz));
  b.top=cross(b.across,b.ahead);
  // A dragon is mostly head.
  b.at-=b.ahead*.2;
  b.ahead*=1.16;b.top*=1.16;b.across*=1.16;
  return b;
}
vec3 fromBone(Bone b,vec3 q){return b.at+b.ahead*q.x+b.top*q.y+b.across*q.z;}
// Anything that hangs on the body: how far back, how high, how far aside.
vec3 onBody(float back,float high,float side){
  vec3 body=fromBone(boneAt(back),vec3(0.,high,side));
  if(back>1.1)return body;
  return mix(fromBone(skullBone(),vec3(-back,high,side)),body,smoothstep(.4,1.1,back));
}
float girthAt(float back){
  float k=sat(back/bodyLong);
  float g=(.34+.12*smoothstep(.02,.22,k))*pow(1.-k,.72)+.016;
  // The pearl goes down like a ball in a stocking.
  float d=back+hunt.z;
  return g+hunter.y*.17*exp(-3.2*d*d)*smoothstep(0.,.06,1.-k);
}
`;

const skinCode = /* glsl */ `
varying vec3 facing_;
varying vec4 made;
varying vec3 local;
`;
// Lantern skin: a light within, a wet rim, and small lamps of its own.
const skin = /* glsl */ `
uniform vec4 hunt,hunter,act;
${kindledGLSL}
${skinCode}
vec3 wetSkin(vec3 c,vec3 n,vec3 v,float within,float wet){
  float f=1.-sat(dot(n,v));
  float day=sat(.5+.5*dot(n,normalize(vec3(-.42,.82,.4))));
  vec3 lit=c*(.1+.42*day*day);
  lit+=c*within*(.2+.6*pow(1.-f,1.5));
  lit+=mix(c,vec3(1.,.8,.45),.55)*.42*pow(f,3.);
  lit+=vec3(.2,.75,.85)*.22*pow(f,2.)*smoothstep(.2,1.,n.y);
  vec3 h=normalize(v+normalize(vec3(-.42,.82,.4)));
  return lit+vec3(1.,.92,.8)*wet*pow(sat(dot(n,h)),60.);
}
void arrive(float salt_){
  // It comes to light in spots, where the jellies have sat down.
  float there=smoothstep(.45,.98,hunter.x)*1.15-.08;
  if(noise(vec2(23.*local.x+salt_,23.*local.y+17.*local.z))>there)discard;
}
`;

export function dragon(w, beast, order = 0) {
  Object.assign(w.uniforms, {
    wyrm: uniform(beast.map),
    hunt: uniform(new T.Vector4(12, 0.2, 2.4, 1)),
    hunter: uniform(new T.Vector4(0, 0, beast.length, 0)),
  });
  const { dispose } = w;
  w.dispose = () => {
    beast.map.dispose();
    dispose?.call(w);
  };
  const code = `attribute vec4 coat;\n${skinCode}\n${wyrmGLSL}`;
  const all = [];
  const add = (mesh) => (all.push(mesh), mesh);
  add(
    batch(
      w,
      beast.face,
      1,
      /* glsl */ `
    vec3 q=position,n=normal;
    made=coat;
    if(coat.w==1.){
      // The jaw turns about its hinge.
      mat2 r=turn(-hunt.y);
      vec2 hinge=vec2(-.02,-.2);
      q.xy=r*(q.xy-hinge)+hinge;
      n.xy=r*n.xy;
    }
    local=position;
    Bone b=skullBone();
    p=fromBone(b,q);
    facing_=b.ahead*n.x+b.top*n.y+b.across*n.z;
  `,
      {
        code,
        fragmentCode: skin,
        order,
        fragment: /* glsl */ `
      arrive(3.);
      vec3 v=normalize(cameraPosition-at),n=normalize(facing_);
      if(dot(n,v)<0.)n=-n;
      vec3 red=vec3(.78,.035,.03),gold=vec3(1.,.5,.1);
      float beat_=kindled(-2.2);
      if(abs(made.w)>1.5){
        // A golden eye with a slit, turned a little forward.
        vec3 e=normalize(local-vec3(.29,.21,sign(made.w)*.275));
        vec3 axis=normalize(vec3(.5,.06,sign(made.w)));
        vec3 side=normalize(cross(vec3(0.,1.,0.),axis)),up=cross(axis,side);
        vec2 u=vec2(dot(e,side),dot(e,up));
        float r=length(u)*step(0.,dot(e,axis))+2.*step(dot(e,axis),0.);
        float fiber=.6+.4*noise(vec2(9.*atan(u.y,u.x),3.*r));
        vec3 c=mix(vec3(1.,.72,.12),vec3(.9,.16,.02),smoothstep(.2,.75,r))*fiber*1.5;
        c=mix(vec3(.05,.01,.01),c,smoothstep(.08,.12,length(u*vec2(1.,.24))));
        c=mix(c,vec3(.1,.02,.02),smoothstep(.72,.84,r));
        c+=2.*bell(9.*length(u-vec2(-.18,.24)));
        c+=vec3(1.,.6,.1)*.35*beat_;
        gl_FragColor=vec4(c,1.);
        return;
      }
      vec3 c=mix(red,gold,sat(made.x));
      // Fine scales on the skin between the jellies.
      vec2 s=local.xy*vec2(17.,21.)+vec2(0.,8.*abs(local.z));
      s.x+=.5*mod(floor(s.y),2.);
      vec2 f=fract(s)-.5;
      float scale_=smoothstep(.52,.28,length(f+vec2(-.1,0.)));
      c*=mix(1.,.62+.6*scale_,(1.-sat(made.x))*(1.-sat(made.z)));
      c*=mix(.12,1.,smoothstep(.125,.2,length(vec3(local.xy,abs(local.z))-vec3(.29,.21,.275))));
      c=mix(c,vec3(.6,.02,.05),sat(made.z));
      c=mix(c,vec3(1.,.9,.72),sat(made.y));
      float fire=exp(-3.*length(local-vec3(.35,-.15,0.)));
      vec3 o=wetSkin(c,n,v,.3+.35*beat_+.2*mass.x,.55);
      o+=vec3(1.,.36,.06)*fire*(.5+1.6*hunt.y)*sat(made.z);
      gl_FragColor=vec4(o,1.);
    `,
      },
    ),
  );
  add(
    batch(
      w,
      beast.paw,
      4,
      /* glsl */ `
    float hind=step(1.5,id),sideOf=mod(id,2.)*2.-1.;
    float back=mix(2.2,6.1,hind);
    float scale_=mix(1.02,.86,hind);
    vec3 q=position*scale_,n=normal;
    q.z*=sideOf;n.z*=sideOf;
    mat2 r=turn(.5+.34*sin(2.1*clock-1.05*back+1.5*sideOf)-.5*hind);
    q.xy=r*q.xy;n.xy=r*n.xy;
    mat2 o=turn(-.5*sideOf);
    q.yz=o*q.yz;n.yz=o*n.yz;
    made=coat;
    local=position+3.*id;
    Bone b=boneAt(back);
    float g=girthAt(back);
    p=fromBone(b,q+vec3(0.,-.45*g,.72*g*sideOf));
    facing_=b.ahead*n.x+b.top*n.y+b.across*n.z;
  `,
      {
        code,
        fragmentCode: skin,
        order,
        fragment: /* glsl */ `
      arrive(9.);
      vec3 v=normalize(cameraPosition-at),n=normalize(facing_);
      if(dot(n,v)<0.)n=-n;
      vec3 c=mix(vec3(.78,.035,.03),vec3(1.,.5,.1),sat(made.x));
      c*=.75+.35*sin(30.*local.y);
      c=mix(c,vec3(1.,.9,.72),sat(made.y));
      gl_FragColor=vec4(wetSkin(c,n,v,.3,.4),1.);
    `,
      },
    ),
  );
  // The body under the scales. It is thin enough to see a light through it.
  add(
    sheet(
      w,
      1,
      20,
      220,
      /* glsl */ `
    float back=.25+(bodyLong-.25)*st.y,a=tau*st.x;
    float g=girthAt(back)*.93;
    Bone b=boneAt(back);
    facing_=b.top*sin(a)+b.across*cos(a);
    p=b.at+facing_*g;
    local=vec3(back,sin(a),cos(a));
    made=vec4(back,sin(a),0.,0.);
  `,
      {
        code: `${skinCode}\n${wyrmGLSL}`,
        fragmentCode: skin,
        order,
        fragment: /* glsl */ `
      arrive(1.);
      vec3 v=normalize(cameraPosition-at),n=normalize(facing_);
      float belly=smoothstep(-.25,-.6,made.y);
      float plates=smoothstep(.0,.18,abs(fract(made.x*5.)-.5));
      vec3 c=mix(vec3(.62,.02,.03),vec3(1.,.48,.1)*(.45+.55*plates),belly);
      float d=made.x+hunt.z;
      float swallowed=hunter.y*exp(-2.6*d*d);
      float run=bell(2.2*(made.x-9.*act.w))*kindled(-1.4);
      vec3 o=min(wetSkin(c,n,v,.22+.5*run,0.),vec3(1.,.55,.4));
      o+=vec3(1.,.74,.42)*swallowed*(.45+1.3*pow(sat(dot(n,v)),2.));
      gl_FragColor=vec4(o,1.);
    `,
      },
    ),
  );
  // Mane, beard, whiskers, tufts and the plume of the tail: long tentacles.
  add(
    sheet(
      w,
      118,
      2,
      34,
      /* glsl */ `
    float k=st.y,edge=st.x-.5,luck=fract(id*.61803);
    float back,high,side,wide_=.05,reach;
    float t=2.1*clock;
    paint=vec3(1.,.5,.12);
    alpha=.8;
    if(id<52.){
      float a=(id/51.-.5)*4.5;
      reach=.7+1.1*luck;
      // Flames that lick out from behind the head.
      back=.3+.3*luck+reach*k;
      float open=.4+(.2+.22*fract(id*.381))*sin(pi*pow(k,.6))+.24*k*k;
      open+=.14*k*sin(1.3*t-5.*k+9.*luck);
      a+=.35*k*sin(t+7.*luck-3.*k);
      high=open*cos(a);side=open*sin(a)*1.05;
      wide_=.07;
      paint=mix(vec3(1.,.5,.12),vec3(1.,.09,.04),k*1.1);
    }else if(id<54.){
      float h=id*2.-105.;
      back=-1.12-.62*sin(pi*k)+2.9*k*k*k;
      side=h*(.17+.5*k+.62*sin(2.4*k)+.16*k*sin(1.3*t-6.*k));
      high=.1-.75*sin(2.5*k)+.5*k*k+.2*k*sin(t-6.*k+h);
      wide_=.05;
      paint=vec3(1.,.72,.3);
    }else if(id<62.){
      // The beard hangs from the jaw and swings with it.
      float i=id-54.;
      vec2 at_=turn(-hunt.y)*vec2(.62-.05*abs(i-3.5)+.3,-.12);
      reach=.55+.4*luck;
      back=-at_.x+.1+reach*k*k*1.1;
      high=-.2+at_.y-reach*.8*k+.06*sin(t-5.*k+i);
      side=(i-3.5)*.045*(1.+2.*k);
      wide_=.05;
    }else if(id<78.){
      // Tufts at the elbows.
      float i=id-62.,legNo=floor(i/4.),hind=step(1.5,legNo),h=mod(legNo,2.)*2.-1.;
      back=mix(2.2,6.1,hind)+.12+.85*k*(.7+.6*luck);
      float g=girthAt(back);
      high=-.6*g-.22*sin(pi*k)-.1*(mod(i,4.)-1.5)*k+.1*k*sin(t-4.*k+i);
      side=h*(g+.22*sin(2.2*k));
      paint=mix(vec3(1.,.6,.18),vec3(1.,.2,.06),k);
    }else if(id<92.){
      float i=id-78.,a=tau*i/14.;
      reach=1.3+.9*luck;
      back=bodyLong-.12+reach*k;
      float open=.05+.34*sin(pi*pow(k,.7))*(.7+.6*luck);
      high=open*sin(a)+.2*k*sin(t-1.05*back);
      side=open*cos(a);
      wide_=.08;
      paint=mix(vec3(1.,.55,.15),vec3(1.,.1,.05),k);
    }else{
      // Flames along the spine.
      float i=id-92.,root=1.3+i*.37;
      reach=.62*(1.-.045*i)+.2;
      back=root+reach*k;
      high=girthAt(root)*.95+.34*(1.-.03*i)*sin(pi*pow(k,.6))-.05*k;
      side=.06*k*sin(t-3.*k+i);
      wide_=.13*(1.-.025*i);
      paint=mix(vec3(1.,.62,.18),vec3(1.,.22,.06),k);
    }
    vec3 c=onBody(back,high,side);
    // Turned to us, tapering, with a frill.
    vec3 c1=c+vec3(0.,.001,0.);
    Bone b=boneAt(max(back,.4));
    vec3 across_=normalize(cross(b.ahead+.4*b.top*cos(3.*k+id),cameraPosition-c1));
    p=c+across_*edge*2.*wide_*(1.-.85*k)*smoothstep(-.12,.08,k)*(1.+.25*sin(20.*k+id-3.*clock));
    alpha*=(1.-smoothstep(.72,1.,k))*(.7+.5*lightBand(idx));
    alpha*=smoothstep(.5,1.,hunter.x);
  `,
      {
        code: wyrmGLSL,
        order: 2,
        material: {
          transparent: true,
          depthWrite: false,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        },
        fragment: /* glsl */ `
      float e=abs(st.x-.5)*2.;
      float rim=smoothstep(.45,.92,e)*(1.-smoothstep(.94,1.,e)*.5);
      float fold=.5+.5*sin(50.*st.y+4.*st.x);
      vec3 c=paint*(.3+.22*fold+.9*rim)+vec3(1.,.8,.5)*.2*rim;
      gl_FragColor=vec4(c*alpha*.62,alpha*(.34+.3*rim));
    `,
      },
    ),
  );
  // The pearl: a small moon with a halo. Inside the dragon only its light is seen.
  const moon = add(
    sheet(
      w,
      2,
      28,
      18,
      /* glsl */ `
    float halo=float(idx);
    vec3 c=hunt.z>.4?mix(boneAt(-hunt.z).at,fromBone(skullBone(),vec3(1.,-.16,0.)),smoothstep(1.35,1.,hunt.z)):boneAt(min(-hunt.z,bodyLong+2.)).at;
    float shut=1.-hunter.y;
    float r=.23*hunt.w*(1.+.06*sin(3.*clock))*max(shut,.001);
    // It rises from the deep to meet the head, so that it never crosses the body,
    // and at the end sinks away again.
    c.y+=hunter.w;
    float a=tau*st.x,b=pi*st.y;
    vec3 n=vec3(sin(b)*cos(a),cos(b),sin(b)*sin(a));
    made=vec4(halo,0.,0.,0.);
    facing_=n;local=n;
    if(halo<.5)p=c+n*r;
    else{
      vec3 v=normalize(cameraPosition-c),sideways=normalize(cross(v,vec3(0.,1.,0.)));
      vec2 q=vec2(cos(a),sin(a))*st.y;
      p=c+v*.05+(sideways*q.x+cross(sideways,v)*q.y)*r*6.5;
      made.y=st.y;
    }
  `,
      {
        code: `${skinCode}\n${wyrmGLSL}`,
        fragmentCode: skin,
        order: 3,
        material: {
          transparent: true,
          depthWrite: false,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        },
        fragment: /* glsl */ `
      vec3 v=normalize(cameraPosition-at),n=normalize(facing_);
      if(made.x>.5){
        float r=made.y;
        gl_FragColor=vec4(vec3(1.,.9,.7)*(.42*exp(-5.*r)+.012*bell(9.*(r-.52)))*(1.-r)*(1.+.8*kindled(-2.)),0.);
        return;
      }
      if(dot(n,v)<0.)discard;
      float f=1.-dot(n,v);
      vec3 sheen=.6+.4*cos(tau*(f*1.1+.3*n.y+.05*clock+vec3(0.,.33,.67)));
      vec3 c=mix(vec3(1.,.95,.86),sheen,.4)*(.75+.5*n.y)+.9*pow(f,3.);
      c+=1.4*pow(sat(dot(n,normalize(v+vec3(-.5,1.,.4)))),40.);
      gl_FragColor=vec4(c*1.15,1.);
    `,
      },
    ),
  );
  return {
    // h: seconds since the call. there: 0 to 1, how much of it has gathered.
    pose(h, there, calm) {
      const now = beast.at(h, calm);
      w.uniforms.hunt.value.set(now.s, now.gape, now.pearl, now.size);
      w.uniforms.hunter.value.set(there, now.inside, beast.length, now.drop);
      for (const mesh of all) mesh.visible = there > (mesh === moon ? 0 : 0.4);
      return now;
    },
  };
}
