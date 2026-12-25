import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { batch, sheet } from './stage.js';
import { assemble, cut, egg, join, rod, sculpt } from './sculpt.js';

// The stinging dragon. The small jellies hang themselves on it as its skin; what
// they hold on to is one animal of the same clear tissue: a skull of glass with
// needle teeth and empty sockets, a lit nerve that runs through a body as long as
// the picture, a frill that swims, veils for wings, and threads that sting. It
// hunts a light, and one can see the light go down inside it.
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
  let d = egg(x, y, z, -0.36, 0.13, 0, 0.6, 0.34, 0.35);
  d = join(d, rod(x, y, z, [0.05, 0.1, 0], [1.3, -0.02, 0], 0.27, 0.105), 0.18);
  d = join(d, rod(x, y, z, [0.35, -0.04, 0.2], [-0.5, -0.12, 0.36], 0.1, 0.12), 0.14);
  return join(d, rod(x, y, z, [-0.4, 0.02, 0], [-1.2, -0.02, 0], 0.36, 0.17), 0.2);
};
// Ridges, and the long spines that they run out into behind.
const trim = (x, y, z) => {
  let d = horn(x, y, z, [1.18, 0.05, 0.07], [0.62, 0.22, 0.1], [0.05, 0.37, 0.31], 0.03, 0.06);
  d = join(d, horn(x, y, z, [0.05, 0.37, 0.31], [-0.7, 0.78, 0.5], [-1.75, 0.74, 0.72], 0.06, 0.008), 0.1);
  const e = horn(x, y, z, [0.0, -0.1, 0.34], [-0.7, -0.26, 0.66], [-1.5, -0.02, 0.98], 0.055, 0.008);
  const g = horn(x, y, z, [-0.2, 0.24, 0.3], [-0.9, 0.36, 0.62], [-1.6, 0.3, 1.0], 0.05, 0.008);
  const c = horn(x, y, z, [0.45, 0.24, 0], [-0.5, 0.6, 0], [-1.45, 1.02, 0.06], 0.045, 0.008);
  return min(d, e, g, c);
};
// A bow from a over b to c, tapered, without a joint.
const horn = (x, y, z, a, b, c, r, s) => {
  let d = 9,
    p = a;
  for (let i = 1; i <= 7; i++) {
    const t = i / 7,
      q = a.map((v, m) => (1 - t) * (1 - t) * v + 2 * t * (1 - t) * b[m] + t * t * c[m]);
    d = min(d, rod(x, y, z, p, q, mix(r, s, t - 1 / 7), mix(r, s, t)));
    p = q;
  }
  return d;
};
// Needles: where along the jaw, how long, how far they lean.
const needle = (x, y, z, [at, side, long_, lean], root, down) => {
  const d = horn(x, y, z, [at, root, side], [at + 0.09, root + 0.5 * down * long_, side + 0.07], [at + 0.05 - lean, root + down * long_, side + 0.02], 0.026 + 0.03 * long_, 0.004);
  return d;
};
const above = [
  [1.24, 0.06, 0.24, 0.04],
  [1.08, 0.11, 0.6, 0.12],
  [0.84, 0.17, 0.22, 0.04],
  [0.68, 0.2, 0.4, 0.1],
  [0.46, 0.24, 0.16, 0.04],
];
const below = [
  [1.2, 0.08, 0.5, 0.14],
  [0.96, 0.16, 0.2, 0.04],
  [0.8, 0.19, 0.36, 0.1],
  [0.56, 0.25, 0.18, 0.05],
];
const fangs = (x, y, z) => min(...above.map((t) => needle(x, y, z, t, -0.05 - 0.05 * (1.27 - t[0]), -1)));
const jawTeeth = (x, y, z) => min(...below.map((t) => needle(x, y, z, t, -0.23, 1)));
// The sockets are empty, long, and slant down toward the snout.
const socket = (x, y, z) => egg(x, y + 0.34 * (x - 0.26), z, 0.26, 0.19, 0.34, 0.25, 0.085, 0.2);
const head = (x, y, z) => {
  z = abs(z);
  let d = join(skull(x, y, z), trim(x, y, z), 0.05);
  // The roof of the mouth, the sockets, pits along the snout.
  d = cut(d, egg(x, y, z, 0.66, -0.3, 0, 0.78, 0.25, 0.25), 0.05);
  d = cut(d, socket(x, y, z), 0.05);
  d = cut(d, egg(x, y, z, 1.17, 0.08, 0.09, 0.07, 0.03, 0.04), 0.03);
  d = cut(d, egg(x, y, z, 0.86, 0.1, 0.17, 0.06, 0.028, 0.05), 0.03);
  return min(d, fangs(x, y, z));
};
const lip = (x, y, z) => {
  let d = rod(x, y, z, [-0.05, -0.22, 0.34], [0.55, -0.27, 0.24], 0.075, 0.055);
  d = join(d, rod(x, y, z, [0.55, -0.27, 0.24], [1.2, -0.25, 0.09], 0.055, 0.05), 0.05);
  return join(d, egg(x, y, z, 1.2, -0.28, 0, 0.12, 0.07, 0.11), 0.06);
};
const jaw = (x, y, z) => {
  z = abs(z);
  const d = join(lip(x, y, z), egg(x, y, z, 0.5, -0.33, 0, 0.66, 0.06, 0.24), 0.08);
  return min(d, jawTeeth(x, y, z));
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
  const upper = yield* sculpt(head, [-1.8, -0.7, -1.05], [1.45, 1.1, 1.05], 0.03);
  const lower = yield* sculpt(jaw, [-0.16, -0.46, -0.45], [1.42, 0.36, 0.45], 0.03);
  yield;
  // Ridge, tooth, the inside of the mouth, which part.
  const face = assemble([upper, lower], (x, y, z, a, b, c, part) => {
    const w = abs(z);
    if (part) return [near(lip(x, y, w)), near(jawTeeth(x, y, w)), smooth(0.1, 0.6, b), 1];
    const tooth = near(fangs(x, y, w));
    const roof = smooth(0.2, -0.2, b) * smooth(0.0, 0.15, x) * (1 - tooth) * smooth(0.24, 0.2, w);
    return [near(trim(x, y, w)), tooth, roof, 0];
  });
  yield;
  // Where the jellies sit on the head: spread evenly, off the eyes and mouth.
  const seats = [],
    { position: p, normal: n } = upper;
  for (let i = 0; i < 34; i++) {
    const a = (i / 33 - 0.5) * 4.3,
      row = i % 2;
    seats.push([-0.62 - 0.24 * row, 0.02 + 0.38 * cos(a), 0.4 * sin(a), 0.16, 0.5, cos(a), sin(a), 1]);
  }
  const tried = Array.from({ length: 900 }, (_, i) => 3 * Math.floor(((i * 0.61803) % 1) * (p.length / 3)));
  for (let gap = 0.3; seats.length < headSeats; gap *= 0.86)
    for (const o of tried) {
      const [x, y, z] = [p[o], p[o + 1], p[o + 2]];
      const w = abs(z);
      if (seats.length >= headSeats) break;
      // The face stays bare: glass, with nothing to hide what is in it.
      if (trim(x, y, w) < 0.03 || n[o + 1] < -0.6 || x > -0.3 || x < -1.1) continue;
      if (socket(x, y, w) < 0.06) continue;
      if (seats.some((s) => hypot(s[0] - x, s[1] - y, s[2] - z) < gap)) continue;
      seats.push([x, y, z, min(0.115, 0.42 * gap + 0.03), n[o], n[o + 1], n[o + 2], 0]);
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
        gape: 0.17 + 0.62 * open + chew + (calm ? 0 : 0.06 * sin(1.1 * h)),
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
  b.ahead*=1.24;b.top*=1.24;b.across*=1.24;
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
// The dragon's own tissue. It is dark and nearly clear when one looks straight
// into it, and lights at its edges; what shines is inside.
const tissueGLSL = /* glsl */ `
vec3 coldLight(){return mix(dye[0],vec3(.12,.62,1.),.5);}
// It is there as far as the small ones have taken their places, from the head on.
float arrived(float back){
  float front=pow(sat((hunter.x-.5)/.47),1.8)*(bodyLong+5.)-2.;
  return smoothstep(0.,.8,front-back);
}
`;
const skin = /* glsl */ `
uniform vec4 hunt,hunter,act;
const float bodyLong=${long.toFixed(2)};
${kindledGLSL}
${skinCode}
${tissueGLSL}
vec3 tissue(vec3 n,vec3 v,float along){
  float m=sat(dot(n,v)),f=1.-m;
  // Thin films of it take on colours, as the combs of a comb jelly do.
  vec3 film=.5+.5*cos(tau*(vec3(0.,.3,.62)+.8*f+.09*along-.03*clock));
  vec3 c=mix(dye[1]*vec3(.5,.35,.8),dye[0],.4)*(.012+.03*sat(.5+.5*n.y));
  c+=mix(coldLight(),film,.3)*(.66*pow(f,3.2)+.1*f*sat(.3+.7*n.y));
  c+=vec3(.9,.09,.05)*(.05+.2*pow(f,1.6));
  return c+vec3(.75,.9,1.)*.14*pow(sat(dot(n,normalize(v+normalize(vec3(-.42,.82,.4))))),80.);
}
`;
const clear = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
};
// It hides what swims behind it.
const flesh = { ...clear, depthWrite: true, side: T.FrontSide };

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
        material: flesh,
        order,
        fragment: /* glsl */ `
      // Out of the first bells at the nape, and from there to the snout.
      float there=arrived(.8*abs(local.x+.8));
      if(there<.01)discard;
      vec3 v=normalize(cameraPosition-at),n=normalize(facing_);
      float m=sat(dot(n,v)),beat_=kindled(-2.2),jaw_=made.w;
      vec3 q=vec3(local.xy,abs(local.z));
      vec3 c=tissue(n,v,local.x);
      // What thinks in there: a small dim coal behind the sockets, with nerves
      // that run from it to every tooth.
      float mind=exp(-9.*dot(q-vec3(-.22,.14,.05),q-vec3(-.22,.14,.05)));
      vec3 ember=mix(dye[2],vec3(1.,.2,.05),.55);
      c+=ember*(1.-jaw_)*(.42*mind*mind+.015)*(.1+.9*m*m)*(.6+.3*beat_+.15*mass.x);
      vec2 way=q.xy*vec2(3.2,9.)+vec2(0.,5.*q.z);
      float vein=1.-abs(2.*noise(way+1.7*noise(q.xy*7.))-1.);
      float px=fwidth(way.y);
      vein=mix(pow(vein,9.),.1,smoothstep(.15,.6,px));
      float web=1.-abs(2.*noise(way*vec2(1.6,.8)+7.+1.3*noise(q.xy*5.))-1.);
      vein=.8*vein+.7*mix(pow(web,14.),.07,smoothstep(.15,.6,px));
      c+=vec3(1.,.3,.05)*vein*(.5+.4*beat_)*(.3+.7*m);
      // Ridges and spines carry a line of light out to their tips.
      float ridge=sat(made.x);
      c+=mix(vec3(1.,.42,.1),mix(coldLight(),vec3(.8,.9,1.),.4),smoothstep(.5,-1.2,local.x))*ridge*(.02+.08*pow(m,9.)+.75*pow(1.-m,2.6));
      // Char between the cracks.
      c*=.4+.75*smoothstep(.25,.75,noise(q.xy*4.+vec2(3.*q.z,2.)));
      // The sockets hold nothing but the dark, and far in it one ember.
      vec3 e=q-vec3(.26,.19-.34*(q.x-.26),.34);
      float pit=smoothstep(1.35,.75,length(e/vec3(.25,.095,.21)))*(1.-jaw_);
      c*=1.-.97*pit;
      vec2 g=vec2(e.x-.03,e.y)/vec2(.085,.022);
      c+=ember*pit*(1.1*exp(-1.6*dot(g,g))+.3*exp(-.35*dot(g,g)))*(.75+.5*beat_);
      // The throat is lit from below, by what it has eaten.
      float fire=exp(-3.2*length(local-vec3(.05,-.2,0.)));
      c=mix(c,vec3(.02,.004,.02)+mix(ember,dye[1],.4)*fire*fire*(.35+1.3*hunt.y),sat(made.z)*.9);
      // Needles of glass, bright along the edge and at the tip.
      vec3 tooth=mix(coldLight(),vec3(.85,.95,1.),.6)*(.05+.7*pow(1.-m,2.2)+.3*pow(m,30.));
      float bite=sat(made.y);
      c=mix(c,tooth,bite);
      float cover=mix(.95,.8,bite);
      cover=mix(cover,.96,max(pit,sat(made.z)));
      gl_FragColor=vec4(c,cover)*there;
    `,
      },
    ),
  );
  // The body under the bells: a clear tube, with the nerve and the gut in it.
  add(
    sheet(
      w,
      1,
      24,
      220,
      /* glsl */ `
    float back=.45+(bodyLong-.45)*st.y,a=tau*st.x;
    float g=girthAt(back)*.93;
    Bone b=boneAt(back);
    facing_=b.top*sin(a)+b.across*cos(a);
    p=b.at+facing_*g;
    local=vec3(back,sin(a),cos(a));
    made=vec4(back,sin(a),g,0.);
  `,
      {
        code: `${skinCode}\n${wyrmGLSL}`,
        fragmentCode: skin,
        material: { ...flesh, side: T.DoubleSide },
        order,
        fragment: /* glsl */ `
      // It begins within the skull, without a rim.
      float there=arrived(made.x)*smoothstep(.45,1.05,made.x);
      if(there<.01)discard;
      vec3 v=normalize(cameraPosition-at),n=normalize(facing_);
      if(dot(n,v)<0.)n=-n;
      float m=sat(dot(n,v)),off=sqrt(1.-m*m),back=made.x;
      vec3 c=tissue(n,v,back);
      // Rings of muscle.
      float px=fwidth(back)*2.6;
      float ring=mix(pow(.5+.5*cos(tau*2.6*back+.8*made.y),7.),.21,smoothstep(.12,.45,px));
      c+=vec3(1.,.12,.02)*ring*(.05+.45*off*off);
      // The gut: a dim, warm, folded cord, and the nerve that lies along it.
      vec3 ember=mix(dye[2],vec3(1.,.2,.05),.55);
      float fold=.55+.45*sin(5.2*back+1.1*sin(2.3*back)-1.1*clock);
      float run=bell(1.5*(back-9.*act.w))*kindled(-1.4);
      c+=mix(ember,vec3(.9,.05,.05),.5*fold)*bell(2.6*off)*(.3+.5*fold+.7*run);
      float knots=mix(bell(4.*(fract(1.3*back)-.5)),.44,smoothstep(.2,.6,px));
      c+=vec3(1.,.72,.6)*bell(8.*off)*(.25+.45*knots+.5*run);
      float d=back+hunt.z;
      float swallowed=hunter.y*exp(-2.6*d*d);
      // The light it has eaten, seen through two walls and the folds between.
      c+=mix(coldLight(),dye[1],.35)*swallowed*(.1+.5*m*m)*(.6+.4*fold);
      c+=vec3(.8,.95,1.)*hunter.y*exp(-9.*d*d)*bell(2.6*off)*.75;
      gl_FragColor=vec4(c,.95)*there;
    `,
      },
    ),
  );
  // Veils: one along the back, one below, and two pairs of wings. They are one
  // cell thick. A wave runs down them, and that is how it swims.
  add(
    sheet(
      w,
      6,
      10,
      120,
      /* glsl */ `
    float t=2.1*clock,h=st.x,root,high,side,g;
    vec3 c;Bone b;
    if(id<1.5){
      float under=id;
      float k=mix(.02,1.,st.y),back=.75+(bodyLong+.5)*k;
      root=back;
      g=girthAt(min(back,bodyLong));
      float tall=(under<.5?.72:.5)*smoothstep(0.,.12,k)*(1.-.62*k)*(1.+.16*sin(4.3*back)+.1*sin(9.7*back+1.));
      float wave=sin(2.7*back-1.6*t+2.*under)+.35*sin(6.1*back-2.3*t);
      b=boneAt(back+.55*h*h*tall);
      high=(under<.5?1.:-1.)*(g*.86+tall*h);
      side=.26*wave*h*h*(1.-.4*k);
      c=b.at+b.top*high+b.across*side;
    }else{
      float hind=step(3.5,id),s=mod(id,2.)*2.-1.,k=st.y;
      float reach=mix(2.5,1.6,hind)*pow(sin(pi*pow(k,.42)),1.25)*(.8+.2*pow(.5+.5*cos(tau*7.*k),.6));
      float back=mix(1.35,5.4,hind)+mix(1.9,1.5,hind)*k;
      root=back;
      b=boneAt(back+1.05*h*h*reach*.6);
      g=girthAt(back);
      float beatOf=.62*t-1.05*hind-1.1*h-.9*k;
      float lifted=.95+.4*sin(beatOf);
      // Held up like the fins of a flying gurnard, and beating slowly.
      float up_=lifted*(.35+.65*h);
      c=b.at+b.across*s*(g*.7+reach*h*cos(up_))+b.top*(g*.35+reach*h*sin(up_)+.07*h*sin(9.*k-1.7*t));
    }
    p=c;
    made=vec4(h,st.y,step(1.5,id),root);
    local=vec3(root,h,id);
    facing_=b.top;
  `,
      {
        code: `${skinCode}\n${wyrmGLSL}`,
        fragmentCode: skin,
        order: 2,
        material: clear,
        fragment: /* glsl */ `
      float h=made.x,wing=made.z;
      vec3 v=normalize(cameraPosition-at),n=normalize(cross(dFdx(at),dFdy(at)));
      float f=1.-abs(dot(n,v));
      float ray_=mix(made.w*7.,made.y*7.,wing),px=fwidth(ray_);
      float rays=mix(pow(.5+.5*cos(tau*ray_),12.),.16,smoothstep(.12,.5,px));
      float wide=fwidth(h),w_=max(.014,.8*wide),edge=bell((h-.975)/w_)*min(1.,.02/w_);
      // Along the edge sit the stings, a bead each. The light goes from bead to bead.
      float beads=mix(.35+.65*bell(3.*(fract(ray_*1.)-.5)),.7,smoothstep(.15,.5,px));
      float going=.4+.6*pow(.5+.5*sin(1.3*made.w-2.6*clock+3.*made.y*wing),3.);
      vec3 film=.5+.5*cos(tau*(vec3(0.,.3,.62)+.5*f+.5*h+.13*made.w-.05*clock));
      vec3 c=mix(dye[1],mix(coldLight(),film,.35),.3+.6*h)*(.04+.13*f*f+.2*rays*(1.-.6*h));
      c+=mix(coldLight(),vec3(.85,.95,1.),.35)*edge*beads*(.2+.45*going);
      float run=bell(1.4*(made.w-9.*act.w))*kindled(-1.4);
      c+=dye[1]*run*.25*h;
      float a=(.42+.14*f+.16*rays+.2*edge)*smoothstep(0.,.05,made.y)*(1.-smoothstep(.94,1.,made.y));
      gl_FragColor=vec4(c*smoothstep(0.,.05,made.y)*(1.-smoothstep(.9,1.,made.y)),a)*arrived(made.w+.5*h);
    `,
      },
    ),
  );
  // What stings: long threads from the back of the skull, from the jaw, from
  // under the body and from the end of the tail. Beads of venom travel out.
  add(
    sheet(
      w,
      118,
      2,
      40,
      /* glsl */ `
    float k=st.y,edge=st.x-.5,luck=fract(id*.61803),other=fract(id*.75488);
    float back,high,side,wide_=.016,reach,root;
    float t=2.1*clock;
    if(id<36.){
      // Frilled arms, that stream from behind the head.
      float a=(id/35.-.5)*5.2;
      reach=1.5+1.9*luck;
      root=.5+.3*other;
      back=root+reach*k;
      float open=.36+(.24+.3*other)*sin(pi*pow(k,.55))+.12*k*sin(.8*t-4.*k+9.*luck);
      a+=.4*k*sin(.7*t+7.*luck-3.*k);
      high=open*cos(a);side=open*sin(a);
      wide_=id-3.*floor(id/3.)<.5?.075:.02;
    }else if(id<50.){
      float i=id-36.,s=mod(i,2.)*2.-1.,n=floor(i/2.);
      vec2 at_=turn(-hunt.y)*vec2(1.14-.17*n,-.12);
      reach=(.55+.75*luck);
      root=-at_.x+.05;
      back=root+reach*1.1*k*k;
      high=-.2+at_.y-reach*k*(1.-.25*k)+.07*k*sin(.9*t-5.*k+i);
      side=s*(.09+.03*n)*(1.+1.2*k)+.05*k*sin(t-4.*k+2.*i);
      wide_=.012;
    }else if(id<94.){
      float i=id-50.;
      root=1.+.21*i;
      reach=(1.1+1.5*luck)*(1.-.35*i/44.);
      back=root+reach*(.35*k+.75*k*k);
      high=-girthAt(root)*.8-reach*.72*k*(1.-.35*k)+.1*k*sin(.9*t-5.*k+1.7*i);
      side=(other-.5)*girthAt(root)*1.2+(other-.5)*1.1*k+.12*k*sin(.8*t-4.*k+i);
    }else{
      float i=id-94.,a=tau*i/24.;
      reach=1.6+2.2*luck;
      root=bodyLong-.35;
      back=root+reach*k;
      float open=.02+.26*sin(pi*pow(k,.6))*(.5+luck);
      high=open*sin(a)+.16*k*sin(t-1.05*back+luck);
      side=open*cos(a)+.12*k*sin(.8*t-1.3*back+3.*luck);
      wide_=mod(i,4.)<.5?.06:.017;
    }
    float veil=step(.05,wide_);
    vec3 c=onBody(back,high,side);
    Bone b=boneAt(max(back,.4));
    vec3 across_=normalize(cross(b.ahead+.4*b.top*cos(3.*k+id),cameraPosition-c));
    // Never finer than a pixel: fainter instead.
    float d=distance(c,cameraPosition),want=wide_*(1.-.8*k)*(1.+.3*veil*sin(16.*k+id-1.5*t)),least=max(want,.00085*d);
    p=c+across_*edge*2.*least;
    paint=mix(mix(dye[1],mix(dye[0],vec3(.12,.62,1.),.5),luck),vec3(.8,.9,1.),.12);
    alpha=(1.-smoothstep(.55,1.,k))*smoothstep(0.,.04,k)*(.55+.5*lightBand(idx))*arrived(root<.45?1.-.8*root:root)*want/least;
    made=vec4(veil,luck,reach,0.);
  `,
      {
        code: `varying vec4 made;uniform vec4 shown_;${wyrmGLSL}${tissueGLSL}`,
        fragmentCode: 'varying vec4 made;',
        order: 2,
        material: clear,
        fragment: /* glsl */ `
      float veil=made.x,e=abs(st.x-.5)*2.;
      float rim=mix(1.,.2+.8*smoothstep(.4,.95,e),veil);
      float s=st.y*made.z,px=fwidth(s)*7.;
      float bead=mix(bell(4.5*(fract(7.*s-.35*clock+made.y)-.5)),.39,smoothstep(.2,.6,px));
      float going=pow(.5+.5*sin(2.4*s-2.2*clock+9.*made.y),4.);
      vec3 c=paint*rim*mix(.3+.2*going,.2+.12*going,veil)+mix(paint,vec3(.9,.97,1.),.6)*bead*(1.-veil)*(.16+.6*going);
      gl_FragColor=vec4(c*alpha,alpha*mix(.3,.14+.2*rim,veil));
    `,
      },
    ),
  );
  // What it hunts: a small cold light with no surface. Inside the dragon only
  // what it lights is seen.
  const moon = add(
    sheet(
      w,
      1,
      28,
      10,
      /* glsl */ `
    vec3 c=hunt.z>.4?mix(boneAt(-hunt.z).at,fromBone(skullBone(),vec3(1.,-.16,0.)),smoothstep(1.35,1.,hunt.z)):boneAt(min(-hunt.z,bodyLong+2.)).at;
    float shut=1.-hunter.y;
    float r=.2*hunt.w*(1.+.06*sin(3.*clock))*max(shut,.001);
    // It rises from the deep to meet the head, so that it never crosses the body,
    // and at the end sinks away again.
    c.y+=hunter.w;
    float a=tau*st.x;
    vec3 v=normalize(cameraPosition-c),sideways=normalize(cross(v,vec3(0.,1.,0.)));
    vec2 q=vec2(cos(a),sin(a))*st.y;
    p=c+v*.05+(sideways*q.x+cross(sideways,v)*q.y)*r*9.;
  `,
      {
        code: wyrmGLSL,
        fragmentCode: `uniform vec4 act;${kindledGLSL}`,
        order: 3,
        material: clear,
        fragment: /* glsl */ `
      float r=st.y*9.,a=tau*st.x;
      // Threads of light curl slowly out of it.
      float curl=.5+.5*sin(3.*a+1.6*r-.7*clock)*sin(2.*a-.9*r+.4*clock);
      vec3 cold=mix(vec3(.25,.75,1.),dye[0],.25);
      vec3 c=vec3(.8,.95,1.)*.62*exp(-2.6*r*r)+cold*(.6*exp(-1.3*r)+.06*curl*exp(-.45*r));
      c*=(1.-smoothstep(.6,1.,st.y))*(1.+.5*kindled(-2.));
      gl_FragColor=vec4(c,.4*exp(-2.6*r*r));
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
      for (const mesh of all) mesh.visible = there > (mesh === moon ? 0 : 0.5);
      return now;
    },
  };
}
