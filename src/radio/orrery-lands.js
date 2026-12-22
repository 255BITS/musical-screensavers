import * as T from 'three';
import { TAU, mix, random, smooth } from '../random.js';
import { globe } from './orrery-works.js';

// The small worlds that carry the machines: meadows, snow, sand, islands, cherry
// trees in blossom, and a city at night. Each
// is a ball 4.6 in radius with its middle at y = -4.6. The ground is the same
// sum of waves here, where houses are placed, and in the shader below.
export const lands = 6;
const sea = [0.2, 0.22, 0.3, -0.34, 0.12, 0.26];
const rough = [0.2, 0.3, 0.16, 0.24, 0.3, 0.06];
const { sin, cos } = Math;

function rise([x, y, z], land, o) {
  const h =
    0.55 * sin(3.1 * x + 1.7 * z + o[0]) * cos(2.6 * y - 1.3 * x + o[1]) +
    0.3 * sin(5.3 * z - 2.1 * y + o[2]) * cos(4.7 * x + o[0]) +
    0.15 * sin(9.1 * x + 4.3 * y + 2 * o[1]) * cos(8.3 * z - 5.1 * y + o[2]);
  return h + sea[land] + 1.1 * smooth(0.78, 0.92, y);
}
export const landsGLSL = /* glsl */ `
uniform vec4 tides;
const float sea[${lands}]=float[${lands}](${sea});
const float rough[${lands}]=float[${lands}](${rough});
float rise(vec3 q,int land){
  float base=sea[land];
  return .55*sin(3.1*q.x+1.7*q.z+tides.x)*cos(2.6*q.y-1.3*q.x+tides.y)
    +.3*sin(5.3*q.z-2.1*q.y+tides.z)*cos(4.7*q.x+tides.x)
    +.15*sin(9.1*q.x+4.3*q.y+2.*tides.y)*cos(8.3*q.z-5.1*q.y+tides.z)
    +base+1.1*smoothstep(.78,.92,q.y);
}
float ground(vec3 q,int land){
  return rough[land]*max(0.,rise(q,land))*(1.-smoothstep(.86,.95,q.y))*(land==2?1.+.3*sin(24.*q.x+9.*sin(4.*q.z)):1.);
}
`;
const ground = (q, land, o) => {
  const dune = land === 2 ? 1 + 0.3 * sin(24 * q[0] + 9 * sin(4 * q[2])) : 1;
  return rough[land] * Math.max(0, rise(q, land, o)) * (1 - smooth(0.86, 0.95, q[1])) * dune;
};

const shapes = {
  ball: () => new T.IcosahedronGeometry(1, 2),
  cone: () => new T.ConeGeometry(1, 1, 9, 1).translate(0, 0.5, 0),
  post: () => new T.CylinderGeometry(0.7, 1, 1, 7).translate(0, 0.5, 0),
  tower: () => new T.CylinderGeometry(0.72, 1, 1, 16).translate(0, 0.5, 0),
  box: () => new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  roof() {
    const g = new T.CylinderGeometry(0.001, 0.7071, 1, 4, 1).rotateY(TAU / 8).translate(0, 0.5, 0);
    return g.toNonIndexed();
  },
  dome: () => new T.SphereGeometry(1, 16, 8, 0, TAU, 0, TAU / 4),
  leaf() {
    // A frond that hangs over.
    const g = new T.PlaneGeometry(1, 0.26, 7, 2).translate(0.5, 0, 0).rotateX(-TAU / 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i) * (1 - 0.7 * x) * smooth(-0.05, 0.25, x);
      p.setXYZ(i, x, 0.42 * x - 0.95 * x * x - 1.6 * Math.abs(z), z);
    }
    g.computeVertexNormals();
    return g;
  },
};

class Village {
  constructor() {
    this.out = { position: [], normal: [], tint: [], trait: [] };
    this.index = [];
    this.made = {};
    this.frame = new T.Matrix4();
    this.m = new T.Matrix4();
    this.p = new T.Vector3();
    this.color = new T.Color();
  }
  // glow: which band of the music lights it, or -1.
  put(name, tint, [x, y, z], [a, b, c], { turn = 0, tip = 0, glow = -1, sway = 0 } = {}) {
    const g = (this.made[name] ??= shapes[name]());
    const { out, p } = this;
    this.m
      .makeRotationFromEuler(new T.Euler(tip, turn, 0, 'YXZ'))
      .scale(p.set(a, b, c))
      .setPosition(x, y, z)
      .premultiply(this.frame);
    const normal = new T.Matrix3().getNormalMatrix(this.m);
    const from = out.position.length / 3,
      at = g.attributes.position,
      n = g.attributes.normal;
    this.color.set(tint);
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      const lift = p.y * b + y;
      p.applyMatrix4(this.m);
      out.position.push(p.x, p.y, p.z);
      p.fromBufferAttribute(n, i).applyMatrix3(normal).normalize();
      out.normal.push(p.x, p.y, p.z);
      out.tint.push(this.color.r, this.color.g, this.color.b);
      out.trait.push(sway * lift, glow);
    }
    if (g.index) for (const i of g.index.array) this.index.push(from + i);
    else for (let i = 0; i < at.count; i++) this.index.push(from + i);
  }
  // Stand upright on the ball at q.
  stand(q, height, turn, fn, size = 1) {
    const up = new T.Vector3(...q),
      side = new T.Vector3(cos(turn), 0, sin(turn)).cross(up).normalize(),
      front = new T.Vector3().crossVectors(side, up);
    this.frame
      .makeBasis(side, up, front)
      .setPosition(up.multiplyScalar(globe + height).add(this.p.set(0, -globe, 0)));
    this.frame.scale(this.p.setScalar(size));
    fn();
  }
  build() {
    const g = new T.BufferGeometry();
    for (const key of ['position', 'normal', 'tint'])
      g.setAttribute(key, new T.Float32BufferAttribute(this.out[key], 3));
    g.setAttribute('trait', new T.Float32BufferAttribute(this.out.trait, 2));
    g.setIndex(this.index);
    return g;
  }
}

function house(v, rng, land) {
  const w = 0.25 + 0.08 * rng(),
    d = w * (0.8 + 0.4 * rng()),
    h = 0.2 + 0.09 * rng();
  const walls = [0xf6e3c0, 0x8a5230, 0xdba066, 0xfbf6ea, 0xf4e8d8][land],
    roofs = [
      [0xb8402a, 0x9c5a2c, 0x46607a],
      [0xeef4ff, 0xe6efff, 0xf6f9ff],
      [0xe9b377, 0xc98548, 0xf0c48c],
      [0x2e6bd0, 0x2e6bd0, 0xf3ede0],
      [0x4d6c9c, 0x5f80ad, 0xb8493f],
    ][land];
  const band = Math.floor(rng() * 12);
  v.put('box', walls, [0, -0.05, 0], [w, h + 0.05, d]);
  const roof = roofs[Math.floor(rng() * 3)];
  if (land === 2 || land === 3) v.put('dome', roof, [0, h, 0], [0.42 * w, 0.42 * w, 0.42 * w]);
  else {
    v.put('roof', roof, [0, h - 0.004, 0], [w * 1.22, 0.2 + 0.05 * rng(), d * 1.22]);
    v.put('box', land === 1 ? 0x6d4128 : 0x9a4a35, [0.25 * w, h + 0.05, 0.1 * d], [0.04, 0.16, 0.04]);
  }
  for (const s of [-1, 1]) {
    for (const k of [-0.24, 0.24]) {
      v.put('box', 0xffc26a, [k * w, 0.36 * h, (s * d) / 2], [0.055, 0.072, 0.012], { glow: band });
      v.put('box', 0xffc26a, [(s * w) / 2, 0.36 * h, k * d], [0.012, 0.072, 0.055], { glow: band });
    }
  }
  v.put('box', 0x4a2413, [0, 0, d / 2], [0.06, 0.12, 0.014]);
}
// A block of the city: towers of glass, each lit by a voice of its own.
function block(v, rng) {
  const n = 1 + Math.floor(3 * rng());
  for (let i = 0; i < n; i++) {
    const w = 0.13 + 0.07 * rng(),
      h = (0.28 + 0.75 * rng() ** 2) * (i ? 0.7 : 1),
      x = (i - (n - 1) / 2) * 0.19,
      z = 0.1 * (rng() - 0.5),
      tint = [0x27325c, 0x3a2f63, 0x1f4560][Math.floor(3 * rng())];
    v.put('box', tint, [x, -0.04, z], [w, h, w]);
    v.put('box', 0x55629c, [x, h - 0.045, z], [w * 0.7, 0.03, w * 0.7]);
    const light = [0xffc26a, 0x6ad8ff, 0xff7ab8][Math.floor(3 * rng() ** 2)],
      floors = Math.floor(h / 0.075);
    for (let k = 1; k < floors; k++) {
      const band = Math.floor(12 * rng());
      if (rng() < 0.25) continue;
      v.put('box', light, [x, k * 0.075 - 0.03, z], [w * 1.03, 0.026, w * 0.72], { glow: band });
      v.put('box', light, [x, k * 0.075 - 0.03, z], [w * 0.72, 0.026, w * 1.03], { glow: band });
    }
    if (h > 0.6) {
      v.put('post', 0x9fb0e0, [x, h - 0.03, z], [0.007, 0.16, 0.007]);
      v.put('ball', 0xff4030, [x, h + 0.13, z], [0.014, 0.014, 0.014], { glow: 0 });
    }
  }
}
function tree(v, rng, land, size) {
  const s = size * (0.75 + 0.6 * rng());
  if (land === 0 || land > 3) {
    const green = {
      0: [0x4f9a34, 0x3b7f2d, 0x78b23c, 0xe08fa8],
      4: [0xffa9c6, 0xff86ae, 0xffd0de, 0xd95f8c],
      5: [0x1f6a5c, 0x2a7f7a, 0x184f55, 0x2f8f6a],
    }[land][Math.floor(rng() * 3.4)];
    v.put('post', 0x6a4426, [0, -0.03, 0], [0.02 * s, 0.16 * s, 0.02 * s]);
    v.put('ball', green, [0, 0.21 * s, 0], [0.1 * s, 0.1 * s, 0.1 * s], { sway: 0.2 });
    v.put('ball', green, [0.05 * s, 0.17 * s, 0.03 * s], [0.07 * s, 0.065 * s, 0.07 * s], { sway: 0.2 });
    v.put('ball', green, [-0.05 * s, 0.18 * s, -0.02 * s], [0.07 * s, 0.07 * s, 0.07 * s], { sway: 0.2 });
  } else if (land === 1) {
    v.put('post', 0x503320, [0, -0.03, 0], [0.018 * s, 0.1 * s, 0.018 * s]);
    for (let k = 0; k < 4; k++) {
      const r = (0.105 - 0.022 * k) * s,
        y = (0.06 + 0.07 * k) * s;
      v.put('cone', 0x2a6e58, [0, y, 0], [r, 0.12 * s, r], { sway: 0.12, turn: k });
      v.put('cone', 0xf4f8ff, [0, y + 0.032 * s, 0], [r * 0.66, 0.095 * s, r * 0.66], {
        sway: 0.12,
        turn: k,
      });
    }
  } else if (land === 2 && rng() < 0.45) {
    const green = 0x4d8a4a;
    v.put('post', green, [0, -0.02, 0], [0.026 * s, 0.24 * s, 0.026 * s]);
    v.put('ball', green, [0, 0.22 * s, 0], [0.019 * s, 0.02 * s, 0.019 * s]);
    for (const k of [-1, 1]) {
      const y = (0.1 + 0.03 * k) * s;
      v.put('ball', green, [0.035 * k * s, y, 0], [0.035 * s, 0.014 * s, 0.014 * s]);
      v.put('post', green, [0.062 * k * s, y, 0], [0.016 * s, 0.09 * s, 0.016 * s]);
      v.put('ball', green, [0.062 * k * s, y + 0.09 * s, 0], [0.012 * s, 0.013 * s, 0.012 * s]);
    }
  } else {
    let x = 0;
    for (let k = 0; k < 5; k++) {
      v.put('post', 0x9a6a3c, [x, (0.055 * k - 0.02) * s, 0], [0.015 * s, 0.062 * s, 0.015 * s], {
        sway: 0.1,
      });
      x += 0.0035 * k * s;
    }
    for (let k = 0; k < 8; k++)
      v.put('leaf', k % 2 ? 0x3f9a48 : 0x5bb04a, [x, 0.25 * s, 0], [0.15 * s, 0.13 * s, 0.17 * s], {
        turn: (TAU * k) / 8,
        sway: 0.25,
      });
  }
}
function boat(v, rng) {
  v.put('ball', 0x8a3b22, [0, 0.012, 0], [0.075, 0.022, 0.028]);
  v.put('post', 0xd8b98a, [0, 0.01, 0], [0.005, 0.17, 0.005]);
  const sail = [0xfff3dc, 0xff7a4a, 0xffc94a][Math.floor(3 * rng())];
  v.put('cone', sail, [0.026, 0.045, 0], [0.036, 0.12, 0.007]);
  v.put('cone', 0xfff3dc, [-0.02, 0.045, 0], [0.024, 0.095, 0.006]);
}
// One thing on every world that is found nowhere else.
function landmark(v, land) {
  if (land === 0) {
    v.put('tower', 0xf3e6cd, [0, -0.05, 0], [0.11, 0.42, 0.11]);
    v.put('cone', 0xa83c28, [0, 0.36, 0], [0.105, 0.12, 0.105]);
    for (let k = 0; k < 4; k++)
      v.put('box', 0xfff6e2, [0, 0.35, 0.115], [0.035, 0.3, 0.006], { glow: -2 - k });
  } else if (land === 1) {
    v.put('ball', 0xf8fbff, [0, 0.08, 0], [0.1, 0.095, 0.1]);
    v.put('ball', 0xf8fbff, [0, 0.215, 0], [0.074, 0.07, 0.074]);
    v.put('ball', 0xf8fbff, [0, 0.32, 0], [0.053, 0.053, 0.053]);
    v.put('cone', 0xff7a24, [0, 0.318, 0.05], [0.011, 0.06, 0.011], { tip: TAU / 4 });
    v.put('post', 0x1b1c26, [0, 0.36, 0], [0.056, 0.008, 0.056]);
    v.put('post', 0x1b1c26, [0, 0.366, 0], [0.036, 0.06, 0.036]);
    v.put('ball', 0xc8322c, [0, 0.275, 0], [0.05, 0.014, 0.05]);
    for (const s of [-1, 1]) v.put('ball', 0x11131c, [0.019 * s, 0.334, 0.048], [0.0065, 0.0065, 0.0065]);
  } else if (land === 2) {
    for (const [x, z, s] of [
      [0, 0, 0.62],
      [0.52, 0.2, 0.4],
      [-0.42, 0.3, 0.28],
    ])
      v.put('roof', 0xe4a960, [x, -0.08, z], [s, 0.66 * s, s]);
  } else if (land === 4) {
    // A pagoda of four roofs.
    for (let k = 0; k < 4; k++) {
      const w = 0.2 - 0.034 * k,
        y = 0.13 * k;
      v.put('box', 0xc43a34, [0, y - 0.03, 0], [w * 0.72, 0.13, w * 0.72]);
      for (const s of [-1, 1])
        v.put('box', 0xffc26a, [0, y + 0.012, s * w * 0.36], [w * 0.3, 0.045, 0.008], { glow: k });
      v.put('roof', 0x3c5a8c, [0, y + 0.075, 0], [w * 1.7, 0.075, w * 1.7]);
    }
    v.put('post', 0xffcf6a, [0, 0.5, 0], [0.009, 0.15, 0.009]);
  } else if (land === 5) {
    // A tower on four legs, with lights up to the top.
    for (const [x, z] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      for (let k = 0; k < 9; k++) {
        const f = 0.13 * (1 - k / 9) ** 1.9 + 0.006;
        v.put('box', 0xffb04a, [x * f, 0.085 * k - 0.03, z * f], [0.02, 0.09, 0.02], { glow: k });
      }
    for (const [y, w] of [
      [0.17, 0.2],
      [0.36, 0.11],
    ])
      v.put('box', 0xffd890, [0, y, 0], [w, 0.022, w], { glow: 2 });
    v.put('post', 0xffd890, [0, 0.7, 0], [0.007, 0.2, 0.007], { glow: 0 });
  } else {
    for (let k = 0; k < 5; k++)
      v.put(
        'tower',
        k % 2 ? 0xd2362c : 0xfdf8ee,
        [0, 0.1 * k - 0.05, 0],
        [0.095 - 0.013 * k, 0.102, 0.095 - 0.013 * k],
      );
    v.put('post', 0x3a3f52, [0, 0.44, 0], [0.055, 0.012, 0.055]);
    v.put('post', 0xffd98a, [0, 0.45, 0], [0.026, 0.05, 0.026], { glow: 0 });
    v.put('cone', 0xd2362c, [0, 0.5, 0], [0.04, 0.05, 0.04]);
  }
}

export function* village(land, seed, offsets) {
  const rng = random(seed ^ (0x51f7 * (land + 1))),
    v = new Village();
  const taken = [];
  // Even over the ball, and away from the foot of the machine and its legs.
  const place = (gap, wet = false) => {
    for (let i = 0; i < 60; i++) {
      const y = mix(0.86, -0.72, rng() ** 1.15),
        a = TAU * rng(),
        r = Math.sqrt(1 - y * y);
      const q = [r * cos(a), y, r * sin(a)],
        h = rise(q, land, offsets);
      if (wet ? h > -0.12 : h < 0.07) continue;
      if (
        taken.some(([p, s]) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < (s + gap) ** 2)
      )
        continue;
      taken.push([q, gap]);
      return [q, wet ? 0 : ground(q, land, offsets)];
    }
    return null;
  };
  function* many(n, gap, wet, draw, size) {
    for (let i = 0; i < n; i++) {
      const spot = place(gap, wet);
      if (spot) v.stand(...spot, TAU * rng(), draw, size);
      if (i % 5 === 4) yield;
    }
  }
  // The landmark is high up, where it shows, one on either side.
  for (const a of [0.4, 0.4 + TAU / 2]) {
    let y = 0.74,
      q;
    for (; y > 0.2; y -= 0.03) {
      const r = Math.sqrt(1 - y * y);
      q = [r * cos(a), y, r * sin(a)];
      if (rise(q, land, offsets) > 0.1) break;
    }
    taken.push([q, 0.13]);
    v.stand(q, ground(q, land, offsets), a + TAU / 4, () => landmark(v, land), 2);
  }
  yield* many(
    [52, 40, 40, 40, 34, 64][land],
    0.055,
    false,
    () => (land === 5 ? block(v, rng) : house(v, rng, land)),
    land === 5 ? 1.6 : 1,
  );
  // Woods: trees keep company.
  for (let i = 0; i < [44, 50, 30, 20, 58, 14][land]; i++) {
    if (i % 2) yield;
    const spot = place(0.05);
    if (!spot) continue;
    v.stand(...spot, TAU * rng(), () => tree(v, rng, land, land === 1 ? 1.65 : 2.1));
    for (let k = 0; k < 6; k++) {
      const d = 0.045 + 0.07 * rng(),
        a = TAU * rng(),
        q = new T.Vector3(...spot[0])
          .add(new T.Vector3(d * cos(a), d * (rng() - 0.5), d * sin(a)))
          .normalize()
          .toArray();
      if (
        rise(q, land, offsets) < 0.05 ||
        q[1] > 0.88 ||
        taken.some(
          ([p, s]) => s < 0.09 && s !== 0.05 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < s,
        )
      )
        continue;
      v.stand(q, ground(q, land, offsets), TAU * rng(), () => tree(v, rng, land, land === 1 ? 1.35 : 1.7));
    }
  }
  if (land !== 1 && land !== 2) yield* many(land === 3 ? 26 : 9, 0.06, true, () => boat(v, rng), 2);
  yield;
  return v.build();
}

// The ground itself.
export const soilGLSL = /* glsl */ `
vec3 soil(int land,vec3 q,float h,vec3 v,vec3 n,out float wet){
  float g=fbm3(q*9.+salt),fine=fbm3(q*46.);
  wet=1.-smoothstep(-.01,.015,h);
  vec3 c,shore,deep,shoal;
  if(land==0){
    c=mix(vec3(.13,.36,.07),vec3(.42,.55,.12),smoothstep(.32,.66,g));
    // Fields, ploughed each in its own direction.
    vec3 f=floor(q*7.+.6*fbm3(q*3.));
    float field=hash31(f);
    c=mix(c,mix(vec3(.75,.58,.16),vec3(.24,.45,.08),fract(field*7.))*(.86+.2*sin(150.*dot(q,normalize(vec3(field-.5,fract(field*9.)-.5,fract(field*31.)-.5))))),step(.62,field)*.8);
    shore=vec3(.8,.66,.4);deep=vec3(.01,.11,.27);shoal=vec3(.05,.42,.46);
  }else if(land==1){
    c=mix(vec3(.62,.75,.95),vec3(.98,.99,1.),smoothstep(.3,.6,g));
    c=mix(c,vec3(.28,.31,.4),smoothstep(.72,.55,dot(n,q)));
    shore=vec3(.85,.93,1.);deep=vec3(.1,.27,.42);shoal=vec3(.45,.72,.86);
  }else if(land==2){
    float dune=.5+.5*sin(70.*q.x+18.*sin(5.*q.z)+8.*g);
    c=mix(vec3(.8,.33,.1),vec3(1.05,.66,.27),.3+.45*dune);
    shore=vec3(.3,.42,.12);deep=vec3(.0,.2,.27);shoal=vec3(.08,.5,.45);
  }else if(land==4){
    // Petals have come down between the trees.
    c=mix(vec3(.2,.4,.13),vec3(.5,.58,.24),g);
    c=mix(c,vec3(1.,.55,.68),smoothstep(.5,.66,g+.25*(fine-.45))*.8);
    shore=vec3(.86,.78,.6);deep=vec3(.02,.13,.3);shoal=vec3(.12,.5,.55);
  }else if(land==5){
    // Streets with their lamps on.
    c=mix(vec3(.025,.03,.1),vec3(.06,.045,.14),g);
    vec2 e=vec2(atan(q.z,q.x)*11.,q.y*15.);
    vec2 w=fwidth(e)+.035,s=smoothstep(w,vec2(0.),abs(fract(e)-.5));
    // Seen from afar the lamps run together.
    vec2 lamp=mix(vec2(.45),.15+.85*smoothstep(.3,.1,abs(fract(e.yx*5.)-.5)),smoothstep(.5,.15,5.*w.yx));
    c+=vec3(1.,.55,.2)*max(s.x*lamp.x,s.y*lamp.y)*.8*min(1.,.035/max(w.x,w.y));
    shore=vec3(.9,.5,.25);deep=vec3(.005,.02,.09);shoal=vec3(.02,.1,.24);
  }else{
    c=mix(vec3(.16,.42,.13),vec3(.5,.62,.2),g);
    shore=vec3(.98,.86,.62);deep=vec3(.0,.12,.32);shoal=vec3(.04,.58,.62);
  }
  c=mix(shore,c,smoothstep(.015,.09,h+.05*(g-.45)));
  c*=.72+.56*fine;
  if(land==1){
    // Ice: cracks, and the marks of skates.
    float crack=abs(fbm3(q*13.+3.)-.46);
    vec3 ice=mix(shoal,deep,smoothstep(0.,-.35,h));
    ice+=vec3(.5,.6,.7)*bell(crack*60.);
    return mix(c,ice,wet);
  }
  float ripple=noise3(q*70.+vec3(0.,.8*clock,.3*clock));
  vec3 water=mix(shoal,deep,smoothstep(-.02,-.3,h))*(.85+.3*ripple);
  float foam=bell((h+.028+.012*sin(1.6*clock+30.*g))*90.)+.6*bell((h+.075+.014*sin(1.6*clock+2.+26.*g))*110.);
  water+=vec3(.75,.85,.9)*foam*(.4+ripple);
  return mix(c,water,wet);
}
`;
