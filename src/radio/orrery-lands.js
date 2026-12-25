import * as T from 'three';
import { TAU, mix, random, smooth } from '../random.js';
import { globe } from './orrery-works.js';

// The small worlds that carry the machines: black basalt with fire in its seams, ice
// that holds a fleet, a desert of bones, a drowned gothic city, a garden of thorns,
// and a city of the dead that is all cathedral. Each is a ball 4.6 in radius with its
// middle at y = -4.6. The ground is the same sum of waves here, where things are
// placed, and in the shader below.
export const lands = 6;
const sea = [0.02, -0.02, 1.05, -0.2, 0.14, 0.26];
// How high the land lies, and how much sharp ridges add to it.
const rough = [0.16, 0.1, 0.15, 0.36, 0.2, 0.05];
const crest = [0.42, 0.3, 0.12, 0.1, 0.2, 0.05];
const { sin, cos, abs, max } = Math;

// The rocks that the drowned city has withdrawn to: middle on the ball, and radius.
export function hills(seed) {
  const rng = random(seed ^ 0x3b19),
    turn = TAU * rng();
  return [0.5, 0.12, 0.42, -0.02, 0.36, -0.45].map((y, i) => {
    const a = turn + (TAU * (i + 0.3 * rng())) / 5,
      r = Math.sqrt(1 - y * y);
    return [r * cos(a), y, r * sin(a), 0.36 + 0.13 * rng()];
  });
}
const peak = ([X, Y, Z], o) => {
  // Bent, so that no coast is a circle.
  const x = X + 0.09 * sin(7 * Y + o[0]) + 0.05 * sin(17 * Z + o[1]),
    y = Y + 0.09 * sin(7 * Z + o[1]) + 0.05 * sin(17 * X + o[2]),
    z = Z + 0.09 * sin(7 * X + o[2]) + 0.05 * sin(17 * Y + o[0]);
  let h = 0;
  for (const [a, b, c, r] of o.hills) h = max(h, 1 - Math.hypot(x - a, y - b, z - c) / r);
  return h;
};

function rise(q, land, o) {
  const [x, y, z] = q;
  const h =
    0.55 * sin(3.1 * x + 1.7 * z + o[0]) * cos(2.6 * y - 1.3 * x + o[1]) +
    0.3 * sin(5.3 * z - 2.1 * y + o[2]) * cos(4.7 * x + o[0]) +
    0.15 * sin(9.1 * x + 4.3 * y + 2 * o[1]) * cos(8.3 * z - 5.1 * y + o[2]);
  if (land === 3) return 0.8 * h - 0.5 + 1.6 * peak(q, o) + 1.1 * smooth(0.78, 0.92, y);
  return h + sea[land] + 1.1 * smooth(0.78, 0.92, y);
}
const ridge = ([x, y, z], o) => {
  const a = 1 - abs(sin(4.7 * x + 1.9 * sin(3.1 * z + o[1]) + 2.3 * y + o[0])),
    b = 1 - abs(sin(5.9 * z + 1.7 * sin(4.3 * y + o[2]) - 3.1 * x + o[1]));
  return a * a * (0.35 + 0.65 * b) + 0.35 * b * b;
};
export const landsGLSL = /* glsl */ `
uniform vec4 tides,hills[6];
const float sea[${lands}]=float[${lands}](${sea.map((x) => x.toFixed(3))});
const float rough[${lands}]=float[${lands}](${rough.map((x) => x.toFixed(3))});
const float sharp[${lands}]=float[${lands}](${crest.map((x) => x.toFixed(3))});
float rise(vec3 q,int land){
  float base=sea[land],wave=1.;
  if(land==3){
    float h=0.;
    vec3 bent=q+.09*sin(7.*q.yzx+tides.xyz)+.05*sin(17.*q.zxy+tides.yzx);
    for(int i=0;i<6;i++)h=max(h,1.-distance(bent,hills[i].xyz)/hills[i].w);
    wave=.8;base=-.5+1.6*h;
  }
  return wave*(.55*sin(3.1*q.x+1.7*q.z+tides.x)*cos(2.6*q.y-1.3*q.x+tides.y)
    +.3*sin(5.3*q.z-2.1*q.y+tides.z)*cos(4.7*q.x+tides.x)
    +.15*sin(9.1*q.x+4.3*q.y+2.*tides.y)*cos(8.3*q.z-5.1*q.y+tides.z))
    +base+1.1*smoothstep(.78,.92,q.y);
}
float ridge(vec3 q){
  float a=1.-abs(sin(4.7*q.x+1.9*sin(3.1*q.z+tides.y)+2.3*q.y+tides.x));
  float b=1.-abs(sin(5.9*q.z+1.7*sin(4.3*q.y+tides.z)-3.1*q.x+tides.y));
  return a*a*(.35+.65*b)+.35*b*b;
}
float ground(vec3 q,int land){
  float h=max(0.,rise(q,land));
  return (rough[land]*h+sharp[land]*ridge(q)*smoothstep(0.,.5,h))*(1.-smoothstep(.8,.93,q.y))*(land==2?1.+.3*sin(24.*q.x+9.*sin(4.*q.z)):1.);
}
`;
const ground = (q, land, o) => {
  const dune = land === 2 ? 1 + 0.3 * sin(24 * q[0] + 9 * sin(4 * q[2])) : 1,
    h = max(0, rise(q, land, o));
  return (
    (rough[land] * h + crest[land] * ridge(q, o) * smooth(0, 0.5, h)) * (1 - smooth(0.8, 0.93, q[1])) * dune
  );
};

// What a thing is made of, for the shader.
const ROCK = 0,
  WALL = 1,
  BONE = 2,
  IRON = 3,
  GLOW = 4,
  ICE = 5,
  FLESH = 6;

const drum = (top, sides) => () => new T.CylinderGeometry(top, 1, 1, sides, 1, top < 0.1).translate(0, 0.5, 0).toNonIndexed();
const faceted = (g) => {
  g.computeVertexNormals();
  return g;
};
const shapes = {
  box: () => new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  hex: () => faceted(drum(0.94, 6)()),
  post: () => faceted(drum(0.55, 5)()),
  stack: drum(0.62, 12),
  shard: () => faceted(drum(0.05, 5)()),
  // Four and eight sided roofs, steep as needles once stretched.
  spire: () => {
    const g = new T.CylinderGeometry(0.004, 0.7071, 1, 4, 1, true).rotateY(TAU / 8).translate(0, 0.5, 0);
    return faceted(g.toNonIndexed());
  },
  needle: () => faceted(drum(0.01, 8)()),
  // A gable roof, ridge along z.
  gable() {
    const g = new T.CylinderGeometry(1, 1, 1, 3, 1, true).rotateX(TAU / 4).toNonIndexed();
    const p = g.attributes.position,
      at = [
        [0, 1],
        [-0.5, 0],
        [0.5, 0],
      ];
    for (let i = 0; i < p.count; i++) {
      const k = ((Math.round((Math.atan2(p.getX(i), p.getY(i)) / TAU) * 3) % 3) + 3) % 3;
      p.setXYZ(i, ...at[k], p.getZ(i));
    }
    const ends = [];
    for (const s of [-0.5, 0.5]) for (const k of s < 0 ? [0, 1, 2] : [0, 2, 1]) ends.push(...at[k], s);
    const out = new T.BufferGeometry(),
      n = p.count + 6,
      all = new Float32Array(n * 3);
    all.set(p.array);
    all.set(ends, p.count * 3);
    out.setAttribute('position', new T.BufferAttribute(all, 3));
    out.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
    return faceted(out);
  },
  hull() {
    const g = new T.SphereGeometry(1, 14, 7, 0, TAU, TAU / 4, TAU / 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      // Bow and stern stand up.
      p.setY(i, p.getY(i) + 1 + 0.75 * x * x * x * x * smooth(-1, 0, p.getY(i)));
    }
    g.computeVertexNormals();
    return g;
  },
};

class Village {
  constructor() {
    this.out = { position: [], normal: [], tint: [], trait: [], face: [] };
    this.index = [];
    this.made = {};
    this.frame = new T.Matrix4();
    this.m = new T.Matrix4();
    this.p = new T.Vector3();
    this.color = new T.Color();
  }
  // glow: which band of the music lights it, or -1. is: what it is made of.
  put(name, tint, [x, y, z], [a, b, c], { turn = 0, tip = 0, glow = -1, is = ROCK, tone = 0.5 } = {}) {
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
      n = g.attributes.normal,
      uv = g.attributes.uv;
    this.color.set(tint);
    // Bays of a wall: a whole number to a side, so that windows stand in the middle.
    const bays = (wide) => max(1, Math.round(wide / 0.05));
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      const side = name === 'box' ? bays(abs(n.getX(i)) > 0.5 ? c : a) : bays(TAU * a);
      // Tops and floors have no windows.
      out.face.push(abs(n.getY(i)) > 0.9 ? -9 : uv.getX(i) * side, p.y * b);
      p.applyMatrix4(this.m);
      out.position.push(p.x, p.y, p.z);
      p.fromBufferAttribute(n, i).applyMatrix3(normal).normalize();
      out.normal.push(p.x, p.y, p.z);
      out.tint.push(this.color.r, this.color.g, this.color.b);
      out.trait.push(glow, is, tone);
    }
    if (g.index) for (const i of g.index.array) this.index.push(from + i);
    else for (let i = 0; i < at.count; i++) this.index.push(from + i);
  }
  // A horn, a rib, a branch: a round thing along a line of points that grows thin.
  horn(tint, points, r0, r1, { sides = 5, glow = -1, is = BONE, tone = 0.5 } = {}) {
    const { out, p, frame } = this,
      n = points.length,
      from = out.position.length / 3;
    this.color.set(tint);
    const at = points.map((q) => new T.Vector3(...q).applyMatrix4(frame)),
      scale = frame.getMaxScaleOnAxis(),
      way = new T.Vector3(),
      side = new T.Vector3(),
      over = new T.Vector3();
    for (let i = 0; i < n; i++) {
      way.subVectors(at[Math.min(n - 1, i + 1)], at[max(0, i - 1)]).normalize();
      if (!i) side.set(abs(way.y) > 0.8 ? 1 : 0, abs(way.y) > 0.8 ? 0 : 1, 0.01);
      side.addScaledVector(way, -side.dot(way)).normalize();
      over.crossVectors(way, side);
      const r = mix(r0, r1, i / (n - 1)) * scale;
      for (let k = 0; k <= sides; k++) {
        const a = (TAU * k) / sides;
        p.set(0, 0, 0).addScaledVector(side, cos(a)).addScaledVector(over, sin(a));
        out.normal.push(p.x, p.y, p.z);
        p.multiplyScalar(r).add(at[i]);
        out.position.push(p.x, p.y, p.z);
        out.tint.push(this.color.r, this.color.g, this.color.b);
        out.trait.push(glow, is, tone);
        out.face.push(-9, 0.2 + (0.5 * i) / n);
        if (i && k) {
          const e = from + i * (sides + 1) + k;
          this.index.push(e, e - 1, e - sides - 2, e, e - sides - 2, e - sides - 1);
        }
      }
    }
  }
  // Stand on the ball at q, upright or leaning.
  // turn: a bearing, or a point on the ball that its long side faces.
  stand(q, height, turn, fn, size = 1, lean = 0) {
    const up = new T.Vector3(...q),
      to = turn.length ? new T.Vector3(...turn).sub(up) : new T.Vector3(cos(turn), 0, sin(turn)),
      side = to.cross(up).normalize(),
      front = new T.Vector3().crossVectors(side, up);
    this.frame
      .makeBasis(side, up, front)
      .multiply(this.m.makeRotationZ(lean))
      .setPosition(up.multiplyScalar(globe + height).add(this.p.set(0, -globe, 0)));
    this.frame.scale(this.p.setScalar(size));
    fn();
  }
  build() {
    const g = new T.BufferGeometry();
    for (const key of ['position', 'normal', 'tint', 'trait'])
      g.setAttribute(key, new T.Float32BufferAttribute(this.out[key], 3));
    g.setAttribute('face', new T.Float32BufferAttribute(this.out.face, 2));
    g.setIndex(this.index);
    return g;
  }
}

const pick = (rng, list) => list[Math.floor(list.length * rng())];
const band = (rng) => Math.floor(12 * rng());

// Organ pipes of basalt.
function columns(v, rng, rows = 2) {
  const r = 0.03 + 0.012 * rng(),
    tall = 0.22 + 0.7 * rng() ** 2;
  for (let i = -rows; i <= rows; i++)
    for (let j = -rows; j <= rows; j++) {
      if (abs(i + j) > rows || rng() < 0.1) continue;
      const x = 1.76 * r * (i + 0.5 * j),
        z = 1.76 * r * 0.866 * j,
        d = (x * x + z * z) / (r * r * 9 * rows);
      const h = tall * Math.exp(-1.6 * d) * (0.55 + 0.6 * rng());
      v.put('hex', pick(rng, [0x2b282b, 0x38322f, 0x232228]), [x, -0.2, z], [r, h + 0.2, r], {
        turn: TAU / 12,
        tone: rng(),
      });
    }
}
// Furnaces: halls without a door, and stacks with fire in their throats.
function forge(v, rng) {
  const w = 0.2 + 0.1 * rng(),
    d = 0.3 + 0.2 * rng(),
    h = 0.14 + 0.1 * rng(),
    glow = band(rng);
  v.put('box', 0x342b28, [0, -0.1, 0], [w, h + 0.1, d], { is: WALL, glow, tone: 0.2 });
  v.put('gable', 0x1d1a1c, [0, h, 0], [w * 1.08, 0.13, d * 1.05], { is: IRON });
  for (let k = 0; k < 2 + 2 * rng(); k++) {
    const x = (rng() < 0.5 ? -1 : 1) * (0.5 * w + 0.05),
      z = d * (rng() - 0.5),
      r = 0.026 + 0.016 * rng(),
      tall = 0.4 + 0.55 * rng();
    v.put('stack', 0x3a2d28, [x, -0.1, z], [r, tall + 0.1, r], { is: IRON, tone: rng() });
    v.put('stack', 0x1c1a1c, [x, tall - 0.02, z], [r * 0.86, 0.035, r * 0.86], { is: IRON });
    v.put('stack', 0xff5a14, [x, tall + 0.013, z], [r * 0.5, 0.006, r * 0.5], { is: GLOW, glow });
  }
}
function shards(v, rng) {
  const n = 4 + Math.floor(6 * rng()),
    big = 0.25 + 0.75 * rng() ** 2,
    lean = TAU * rng();
  for (let k = 0; k < n; k++) {
    const h = big * (k ? 0.25 + 0.6 * rng() : 1),
      r = 0.05 * h + 0.018 + 0.02 * rng(),
      far = k ? 0.05 + 0.13 * rng() : 0,
      a = TAU * rng();
    v.put('shard', pick(rng, [0x7fb4d6, 0x4f86b4, 0xa8d4e4]), [far * cos(a), -0.06, far * sin(a)], [r, h, r * 0.8], {
      is: ICE,
      turn: lean + 0.7 * (rng() - 0.5),
      tip: 0.25 + 0.5 * rng(),
      tone: rng(),
    });
  }
}
// A ship of the lost fleet, held fast.
function wreck(v, rng, masts = 3) {
  const s = 0.34 + 0.12 * rng();
  v.put('hull', 0x2a211d, [0, -0.05, 0], [s, 0.11, 0.095], { is: IRON, tone: 0.8 });
  v.put('box', 0x33271f, [-0.74 * s, 0.05, 0], [0.3 * s, 0.09, 0.12], { is: WALL, glow: band(rng), tone: 0.6 });
  v.horn(0x2a211d, [[0.9 * s, 0.09, 0], [1.25 * s, 0.17, 0], [1.6 * s, 0.22, 0]], 0.01, 0.003, { is: IRON });
  for (let k = 0; k < masts; k++) {
    const x = s * (0.55 - 0.55 * k),
      tall = (k === 1 ? 0.62 : 0.48) * (rng() < 0.25 ? 0.5 : 1);
    v.horn(0x2d241f, [[x, 0, 0], [x + 0.01, tall * 0.6, 0], [x + 0.02, tall, 0]], 0.0095, 0.004, { is: IRON, sides: 4 });
    for (const f of [0.45, 0.66, 0.84]) {
      if (f * tall > tall - 0.02 || rng() < 0.2) continue;
      const w = 0.17 * (1.15 - f),
        t = 0.05 * (rng() - 0.5);
      v.horn(0x2d241f, [[x, f * tall - t, -w], [x, f * tall, 0], [x, f * tall + t, w]], 0.004, 0.003, { is: IRON, sides: 4 });
      // Icicles for sails.
      for (let j = 0; j < 5; j++)
        v.put('shard', 0x8fb0bf, [x, f * tall, w * (0.42 * j - 0.84)], [0.006, -0.05 - 0.07 * rng(), 0.006], { is: ICE });
    }
  }
}
// What is left of something very large.
function carcass(v, rng, n = 9, size = 1) {
  const long = (0.75 + 0.35 * rng()) * size,
    bones = pick(rng, [0xd8c8a8, 0xc4b190, 0xe4d8bc]),
    spine = [];
  const arch = (f) => 0.03 + (0.3 * sin(Math.PI * clampf(0.12 + 0.86 * f)) + 0.02) * size;
  for (let k = 0; k <= 14; k++) {
    const f = k / 14;
    spine.push([long * (f - 0.5) * 1.5, k === 14 ? -0.06 : arch(f), 0.04 * sin(5 * f) * size]);
  }
  v.horn(bones, spine, 0.03 * size, 0.01 * size, { sides: 5 });
  for (let k = 0; k <= 14; k++) {
    const [x, y, z] = spine[k];
    v.put('shard', bones, [x, y, z], [0.012 * size, 0.07 * size, 0.018 * size], { is: BONE, tip: 0, tone: rng() });
  }
  for (let k = 0; k < n; k++) {
    const f = 0.12 + (0.7 * k) / n,
      x = long * (f - 0.5) * 1.5,
      y = arch(f),
      w = (0.09 + 0.17 * sin(Math.PI * clampf(f * 1.1))) * size;
    for (const s of [-1, 1]) {
      if (rng() < 0.2) continue;
      const snapped = rng() < 0.35 ? 0.3 + 0.4 * rng() : 1,
        line = [];
      for (let j = 0; j <= 7; j++) {
        const a = ((j / 7) * snapped * 2.75 * TAU) / 4 / 1.75 + 0.05;
        line.push([x + 0.05 * sin(a) * size, y * (0.42 + 0.58 * cos(a)) - 0.02, s * w * 1.15 * sin(a)]);
      }
      v.horn(bones, line, 0.019 * size, 0.006 * size, { sides: 4, tone: rng() });
    }
  }
}
const clampf = (x) => Math.min(1, max(0, x));
function tusks(v, rng) {
  const bones = pick(rng, [0xd8c8a8, 0xc4b190, 0xb09a78]);
  for (let k = 0; k < 1 + 3 * rng(); k++) {
    const h = 0.12 + 0.35 * rng() ** 2,
      a = TAU * rng(),
      x = 0.12 * (rng() - 0.5),
      z = 0.12 * (rng() - 0.5),
      line = [];
    for (let j = 0; j <= 6; j++) {
      const f = j / 6,
        out = 0.75 * h * (1 - cos(1.9 * f));
      line.push([x + out * cos(a), -0.04 + h * sin(2 * f) + 0.02, z + out * sin(a)]);
    }
    v.horn(bones, line, 0.075 * h + 0.009, 0.002, { sides: 5, tone: rng() });
  }
}
function stones(v, rng) {
  const n = 3 + Math.floor(4 * rng());
  for (let k = 0; k < n; k++) {
    const a = (TAU * k) / n + 0.3 * rng(),
      h = 0.14 + 0.26 * rng();
    v.put('post', pick(rng, [0x4a342a, 0x3a2a26]), [0.13 * cos(a), -0.06, 0.13 * sin(a)], [0.028, h, 0.02], {
      turn: -a,
      tip: 0.24 * (rng() - 0.5),
      tone: rng(),
    });
  }
}
// Narrow houses under steep slate, crooked with age.
function house(v, rng) {
  const w = 0.09 + 0.05 * rng(),
    d = 0.13 + 0.09 * rng(),
    h = 0.13 + 0.16 * rng(),
    glow = band(rng);
  v.put('box', pick(rng, [0x5d594d, 0x4a504a, 0x6a604a]), [0, -0.12, 0], [w, h + 0.12, d], { is: WALL, glow, tone: rng() });
  v.put('gable', 0x1b2226, [0, h - 0.004, 0], [w * 1.2, 0.17 + 0.1 * rng(), d * 1.1], { is: IRON, tone: rng() });
  v.put('box', 0x35322e, [0.28 * w, h, 0.25 * d], [0.02, 0.15, 0.024]);
  if (rng() < 0.35) v.put('spire', 0x1b2226, [0, h + 0.1, -0.35 * d], [0.05, 0.26 + 0.1 * rng(), 0.05], { is: IRON });
}
function tower(v, rng, stone, h, w, slate = 0x1b2226) {
  const glow = band(rng),
    tone = rng();
  v.put('box', stone, [0, -0.15, 0], [w, h + 0.15, w], { is: WALL, glow, tone });
  v.put('box', stone, [0, h, 0], [w * 1.14, 0.022, w * 1.14]);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      v.put('box', stone, [0.5 * x * w, -0.15, 0.5 * z * w], [0.24 * w, h + 0.13, 0.24 * w], { tone });
      v.put('spire', slate, [0.52 * x * w, h + 0.02, 0.52 * z * w], [0.22 * w, 1.1 * w, 0.22 * w], { is: IRON });
    }
  v.put('needle', slate, [0, h + 0.02, 0], [0.42 * w, 2.7 * w + 0.12 * h, 0.42 * w], { is: IRON, tone });
}
// The great church: two towers, a nave between buttresses, a crossing and an apse.
function church(v, rng, stone, slate = 0x1a1c22) {
  const glow = band(rng),
    long = 0.62,
    w = 0.17,
    h = 0.3;
  v.put('box', stone, [0, -0.15, 0], [w, h + 0.15, long], { is: WALL, glow, tone: 0.1 });
  v.put('gable', slate, [0, h, 0], [w * 1.1, 0.19, long * 1.02], { is: IRON });
  v.put('box', stone, [0, -0.15, 0], [w * 2.05, 0.28, long * 0.94], { is: WALL, glow: (glow + 3) % 12, tone: 0.3 });
  v.put('box', stone, [0, -0.15, -0.1], [w * 2.9, h + 0.15, w * 0.9], { is: WALL, glow, tone: 0.3 });
  v.put('gable', slate, [0, h, -0.1], [w * 0.99, 0.17, w * 3], { is: IRON, turn: TAU / 4 });
  for (let k = 0; k < 7; k++) {
    const z = 0.075 + 0.055 * (k - 1) * (k < 4 ? 1 : 1) - 0.0;
    for (const s of [-1, 1]) {
      const at = k < 4 ? z : -0.24 + 0.05 * (k - 5);
      v.put('box', stone, [s * w * 1.28, -0.15, at], [0.028, 0.32, 0.016]);
      v.put('spire', slate, [s * w * 1.28, 0.17, at], [0.026, 0.1, 0.02], { is: IRON });
      v.horn(stone, [[s * w * 1.25, 0.16, at], [s * w * 0.86, 0.235, at], [s * w * 0.5, 0.26, at]], 0.008, 0.007, { sides: 4, is: ROCK });
    }
  }
  v.put('stack', stone, [0, -0.15, -0.5 * long], [w * 0.62, h + 0.12, w * 0.62], { is: WALL, glow, tone: 0.4 });
  v.put('needle', slate, [0, h - 0.03, -0.5 * long], [w * 0.64, 0.2, w * 0.64], { is: IRON });
  v.put('needle', slate, [0, h + 0.1, -0.1], [0.05, 0.62, 0.05], { is: IRON });
  for (const s of [-1, 1]) {
    const old = v.frame.clone();
    v.frame.multiply(new T.Matrix4().makeTranslation(s * 0.115, 0, 0.5 * long));
    tower(v, rng, stone, 0.5, 0.115, slate);
    v.frame.copy(old);
  }
  // The rose, and the door under it.
  v.put('hex', 0xff8a34, [0, 0.25, 0.5 * long + 0.002], [0.04, 0.006, 0.04], { is: GLOW, glow, tip: TAU / 4 });
}
function bridge(v, rng, stone) {
  const n = 5,
    gap = 0.15,
    h = 0.13 + 0.05 * rng();
  for (let k = 0; k < n; k++) {
    const x = gap * (k - n / 2);
    v.put('box', stone, [x, -0.2, 0], [0.035, h + 0.2, 0.075], { tone: rng() });
    if (k === 3 || k === n - 1) continue;
    v.horn(stone, [[x, 0.2 * h, 0], [x + 0.18 * gap, 0.8 * h, 0], [x + gap / 2, h, 0], [x + 0.82 * gap, 0.8 * h, 0], [x + gap, 0.2 * h, 0]], 0.016, 0.016, { sides: 4, is: ROCK });
    v.put('box', stone, [x + gap / 2, h, 0], [gap * 1.02, 0.025, 0.07], { tone: rng() });
  }
}
// Black boughs that end in claws, some with a coal in the grip.
function thorn(v, rng) {
  const bark = pick(rng, [0x2a1a20, 0x34181f, 0x211a26]),
    fire = pick(rng, [0xff2a4a, 0xff2a4a, 0xb03aff, 0x28d8c8]);
  const bough = (p, d, long, r, depth) => {
    const line = [p.slice()],
      way = d.slice(),
      bend = [rng() - 0.5, 0.35 * rng() - 0.1, rng() - 0.5];
    const at = p.slice();
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 3; i++) {
        way[i] += 0.42 * bend[i];
        at[i] += (way[i] * long) / 4;
      }
      line.push(at.slice());
    }
    v.horn(bark, line, r, depth ? r * 0.55 : 0.0015, { sides: depth > 1 ? 5 : 4, is: FLESH, tone: rng() });
    if (!depth) {
      if (rng() < 0.3) v.put('spire', fire, [at[0], at[1] - 0.012, at[2]], [0.011, 0.026, 0.011], { is: GLOW, glow: band(rng) });
      return;
    }
    const n = depth > 1 ? 3 : 2 + (rng() < 0.5 ? 1 : 0),
      a = TAU * rng();
    for (let k = 0; k < n; k++) {
      const b = a + (TAU * k) / n,
        from = line[k ? 3 : 4],
        out = 0.75 + 0.35 * rng();
      bough(from, [out * cos(b), 0.55 + 0.35 * rng(), out * sin(b)], long * 0.72, r * 0.52, depth - 1);
    }
  };
  bough([0, -0.05, 0], [0.3 * (rng() - 0.5), 1, 0.3 * (rng() - 0.5)], 0.2 + 0.12 * rng(), 0.021, 2);
}
// A briar as thick as a street, looping out of the ground and in again.
function briar(v, rng, size = 1) {
  const line = [],
    w = (0.3 + 0.25 * rng()) * size,
    h = (0.25 + 0.4 * rng()) * size,
    twist = rng() - 0.5;
  for (let k = 0; k <= 12; k++) {
    const f = k / 12,
      a = Math.PI * f;
    line.push([w * cos(a), h * sin(a) - 0.08, 0.3 * twist * sin(2 * a) * size]);
  }
  v.horn(0x3a1822, line, 0.03 * size, 0.017 * size, { sides: 6, is: FLESH, tone: rng() });
  for (let k = 1; k < 12; k++)
    for (let j = 0; j < 2; j++) {
      const [x, y, z] = line[k],
        a = TAU * rng();
      v.put('shard', 0x5a2a30, [x, y, z], [0.011 * size, 0.09 * size, 0.011 * size], { is: BONE, turn: a, tip: 1.1 * (rng() - 0.3) + (j ? 1.2 : 0) });
    }
}
// Bell heads on long bent necks, slit and lit from inside.
function pods(v, rng) {
  const fire = pick(rng, [0xff3a6a, 0x9a4aff, 0x2ad0c0]);
  for (let k = 0; k < 3 + 3 * rng(); k++) {
    const a = TAU * rng(),
      h = 0.16 + 0.24 * rng(),
      far = 0.06 + 0.07 * rng(),
      c = cos(a),
      s = sin(a);
    v.horn(0x2c1c2c, [[0.02 * c, -0.03, 0.02 * s], [0.03 * c, 0.6 * h, 0.03 * s], [0.5 * far * c, h, 0.5 * far * s], [far * c, 0.96 * h, far * s], [1.15 * far * c, 0.8 * h, 1.15 * far * s]], 0.008, 0.005, { sides: 4, is: FLESH });
    v.horn(0x47203c, [[1.12 * far * c, 0.85 * h, 1.12 * far * s], [1.18 * far * c, 0.74 * h, 1.18 * far * s], [1.2 * far * c, 0.6 * h, 1.2 * far * s], [1.2 * far * c, 0.5 * h, 1.2 * far * s]], 0.012, 0.024, { sides: 6, is: FLESH });
    v.put('shard', fire, [1.2 * far * c, 0.5 * h, 1.2 * far * s], [0.014, -0.03, 0.014], { is: GLOW, glow: band(rng) });
  }
}
// Tenements for the dead: tiers that narrow, ribs up every corner, a needle on top.
function block(v, rng) {
  const n = 1 + Math.floor(3 * rng()),
    stone = pick(rng, [0x26242e, 0x2f2a30, 0x22262c]);
  for (let i = 0; i < n; i++) {
    let w = 0.1 + 0.06 * rng(),
      y = 0;
    const x = (i - (n - 1) / 2) * 0.17,
      z = 0.12 * (rng() - 0.5),
      tall = (0.22 + 0.8 * rng() ** 3) * (i ? 0.75 : 1),
      tone = rng();
    for (let k = 0; k < 3; k++) {
      const h = tall * [0.5, 0.32, 0.18][k];
      v.put('box', stone, [x, y - (k ? 0 : 0.1), z], [w, h + (k ? 0 : 0.1), w], { is: WALL, glow: band(rng), tone });
      for (const s of [-1, 1])
        for (const c of [-1, 1]) {
          v.put('box', stone, [x + 0.5 * s * w, y - (k ? 0 : 0.1), z + 0.5 * c * w], [0.014, h + (k ? 0.015 : 0.115), 0.014]);
          v.put('spire', 0x17161c, [x + 0.5 * s * w, y + h + 0.01, z + 0.5 * c * w], [0.018, 0.055, 0.018], { is: IRON });
        }
      y += h;
      w *= 0.7;
    }
    v.put('needle', 0x17161c, [x, y, z], [0.5 * w, 0.12 + 0.3 * tall, 0.5 * w], { is: IRON });
  }
}

// A creature longer than the horizon lies half round the world, and the sand has not
// covered it: a spine, ribs like a nave, and a skull with its horns.
function colossus(v, rng, bearing, offsets) {
  const pale = 0xf0e2c4,
    n = 34,
    up = new T.Vector3(),
    way = new T.Vector3(),
    side = new T.Vector3(),
    at = new T.Vector3();
  v.frame.identity();
  const course = (f) => {
    // Down across the ball from its head to its tail, in a slow bend.
    const a = bearing + 1.9 * (f - 0.5),
      y = 0.06 - 1.02 * (f - 0.5) + 0.1 * sin(6 * f);
    return up.set(cos(a) * Math.sqrt(1 - y * y), y, sin(a) * Math.sqrt(1 - y * y));
  };
  const lay = (f, high, wide) => {
    way.copy(course(f + 0.01)).sub(course(f - 0.01)).normalize();
    course(f);
    side.crossVectors(up, way).normalize();
    const g = ground(up.toArray(), 2, offsets);
    at.copy(up).multiplyScalar(globe + g + high).addScaledVector(side, wide);
    return [at.x, at.y - globe, at.z];
  };
  v.lain = (f) => course(f).toArray();
  const back = (f) => 0.1 + 0.62 * sin(Math.PI * clampf(f * 0.95)) ** 0.8;
  const spine = [];
  for (let k = 0; k <= n; k++) spine.push(lay(k / n, k === n ? -0.1 : back(k / n) * (k < 2 ? 0.5 : 1), 0));
  v.horn(pale, spine, 0.085, 0.022, { sides: 7, tone: 0.2 });
  for (let k = 2; k < n; k++) {
    // Knuckles, each with its thorn.
    const f = k / n,
      s = 1.1 - 0.8 * f;
    v.horn(pale, [lay(f - 0.007, back(f), 0), lay(f + 0.007, back(f), 0)], 0.12 * s, 0.105 * s, { sides: 6, tone: 0.3 });
    v.horn(pale, [lay(f, back(f) + 0.05 * s, 0), lay(f + 0.012, back(f) + 0.3 * s, 0)], 0.035 * s, 0.004, { sides: 4, tone: 0.3 });
  }
  for (let k = 0; k < 15; k++) {
    const f = 0.13 + 0.047 * k,
      h = back(f),
      w = 0.2 + 0.5 * sin(Math.PI * clampf(0.1 + (0.95 * k) / 15));
    for (const s of [-1, 1]) {
      if (rng() < 0.12) continue;
      const end = rng() < 0.25 ? 0.35 + 0.3 * rng() : 1,
        line = [];
      for (let j = 0; j <= 9; j++) {
        const a = (j / 9) * end * 2.3;
        line.push(lay(f + 0.012 * sin(a), h * (0.38 + 0.62 * cos(a)) + 0.02, s * w * sin(a) * (1 + 0.12 * a)));
      }
      v.horn(pale, line, 0.046, end < 1 ? 0.03 : 0.012, { sides: 5, tone: rng() });
    }
  }
  // The skull, with its jaw open in the sand.
  const long = (h, w) => [0, 1, 2, 3, 4].map((j) => lay(-0.035 * j - 0.005, 0.2 - 0.035 * j + h, w));
  v.horn(pale, long(0.04, 0), 0.24, 0.07, { sides: 8, tone: 0.1 });
  for (const s of [-1, 1]) {
    v.horn(pale, long(-0.16, 0.13 * s), 0.05, 0.02, { sides: 5, tone: 0.4 });
    // Sockets like slits, under a heavy brow.
    v.horn(0x030203, [lay(-0.022, 0.25, 0.165 * s), lay(-0.04, 0.235, 0.158 * s), lay(-0.062, 0.2, 0.13 * s)], 0.055, 0.012, { sides: 6, is: ROCK });
    v.horn(pale, [lay(-0.004, 0.33, 0.14 * s), lay(-0.035, 0.315, 0.165 * s), lay(-0.075, 0.21, 0.13 * s), lay(-0.12, 0.13, 0.07 * s)], 0.055, 0.02, { sides: 5, tone: 0.6 });
    v.horn(pale, [0, 1, 2, 3, 4, 5].map((j) => lay(0.004 + 0.022 * j - 0.0052 * j * j, 0.32 + 0.13 * j, s * (0.14 + 0.13 * j - 0.012 * j * j))), 0.075, 0.006, { sides: 6, tone: 0.5 });
    for (let j = 0; j < 5; j++) {
      const f = -0.05 - 0.02 * j;
      v.horn(pale, [lay(f, 0.12, 0.1 * s), lay(f, -0.02, 0.11 * s)], 0.018, 0.003, { sides: 4, tone: 0.5 });
    }
  }
}

// One thing on every world that is found nowhere else.
function landmark(v, rng, land) {
  if (land === 0) {
    // The furnace: a stepped tower with fire in every joint.
    for (let k = 0; k < 6; k++) {
      const w = 0.42 - 0.062 * k,
        y = 0.115 * k;
      v.put('box', 0x2b2526, [0, y - 0.14, 0], [w, 0.24, w], { is: WALL, glow: 2 * k, tone: 0.15, turn: 0.2 * k });
      v.put('box', 0xff5410, [0, y + 0.1, 0], [w * 0.86, 0.008, w * 0.86], { is: GLOW, glow: 2 * k, turn: 0.2 * k });
    }
    for (let k = 0; k < 4; k++) {
      const a = (TAU * (k + 0.5)) / 4;
      v.horn(0x221f22, [[0.34 * cos(a), -0.1, 0.34 * sin(a)], [0.33 * cos(a), 0.4, 0.33 * sin(a)], [0.2 * cos(a), 0.78, 0.2 * sin(a)], [0.05 * cos(a), 0.98, 0.05 * sin(a)]], 0.032, 0.004, { is: IRON });
    }
  } else if (land === 1) {
    wreck(v, rng);
    for (let k = 0; k < 5; k++)
      v.put('shard', 0x4a6f92, [0.4 * cos(k * 1.3), -0.1, 0.3 * sin(k * 1.3)], [0.05, 0.55 + 0.3 * rng(), 0.045], { is: ICE, turn: -k, tip: 0.35 });
  } else if (land === 4) {
    church(v, rng, 0x3c2a30, 0x1c141c);
    briar(v, rng, 1.5);
  } else church(v, rng, 0x34303a, 0x16151b);
}

export function* village(land, seed, offsets) {
  const rng = random(seed ^ (0x51f7 * (land + 1))),
    v = new Village();
  const taken = [];
  // The six legs of the ring keep their footing.
  for (let i = 0; i < 6; i++) {
    const a = (TAU * (i + 0.25)) / 6;
    for (const y of [0.58, 0.65]) {
      const r = Math.sqrt(1 - y * y);
      taken.push([[r * cos(a), y, r * sin(a)], 0.035]);
    }
  }
  // Even over the ball, and away from the foot of the machine. where: over water, on land, or either.
  const place = (gap, where, hill) => {
    for (let i = 0; i < 60; i++) {
      const y = mix(0.84, -0.72, rng() ** 1.15),
        a = TAU * rng(),
        r = Math.sqrt(1 - y * y);
      let q = [r * cos(a), y, r * sin(a)];
      if (hill) {
        // Huddled round the top.
        const far = 0.85 * hill[3] * rng() ** 0.65,
          near = [0, 1, 2].map((k) => hill[k] + 0.6 * q[k]),
          up = near.reduce((s, x, k) => s + x * hill[k], 0),
          side = near.map((x, k) => x - up * hill[k]),
          long = Math.hypot(...side) || 1;
        q = side.map((x, k) => hill[k] * Math.sqrt(1 - far * far) + (x / long) * far);
        if (q[1] > 0.8) continue;
      }
      const h = rise(q, land, offsets);
      if (where === 'sea' ? h > -0.05 : where === 'land' && h < 0.05) continue;
      if (taken.some(([p, s]) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < (s + gap) ** 2))
        continue;
      taken.push([q, gap]);
      return [q, ground(q, land, offsets)];
    }
    return null;
  };
  function* many(n, gap, where, draw, size = 1, lean = 0, hill) {
    for (let i = 0; i < n; i++) {
      const spot = place(gap, where, hill);
      if (!spot) continue;
      // What stands high up stands tall: every land has its ranges and its plains.
      const inland = where === 'land' ? 0.62 + 0.75 * smooth(0.1, 0.75, rise(spot[0], land, offsets)) : 1;
      v.stand(...spot, hill ?? TAU * rng(), () => draw(v, rng), size * inland * (0.62 + 0.8 * rng() ** 1.6), lean * (rng() - 0.5));
      if (i % 3 === 2) yield;
    }
  }
  // The landmark is high up, where it shows, one on either side.
  for (const a of [0.4, 0.4 + TAU / 2]) {
    if (land === 3) break;
    if (land === 2) {
      colossus(v, rng, a, offsets);
      yield;
      // Nothing else stands where it lies.
      for (let k = 0; k <= 12; k++) {
        const p = v.lain(k / 12);
        taken.push([p, 0.09]);
      }
      continue;
    }
    let y = 0.7,
      q;
    for (; y > 0.2; y -= 0.03) {
      const r = Math.sqrt(1 - y * y);
      q = [r * cos(a), y, r * sin(a)];
      if (land === 1 ? rise(q, land, offsets) < -0.05 : rise(q, land, offsets) > 0.05) break;
    }
    taken.push([q, 0.13]);
    v.stand(q, ground(q, land, offsets), a + TAU / 4, () => landmark(v, rng, land), 1.45, land === 1 ? 0.2 : 0);
    yield;
  }
  if (land === 0) {
    yield* many(13, 0.075, 'land', forge, 1.1);
    yield* many(64, 0.045, 'land', columns);
    yield* many(18, 0.04, 'sea', (v, rng) => columns(v, rng, 1), 0.8);
  } else if (land === 1) {
    yield* many(8, 0.1, 'sea', wreck, 1, 0.7);
    yield* many(64, 0.05, 'land', shards, 1.6);
    yield* many(20, 0.05, 'sea', shards, 1);
    yield* many(7, 0.05, 'land', (v, rng) => tower(v, rng, 0x33383f, 0.3 + 0.2 * rng(), 0.08), 1);
  } else if (land === 2) {
    yield* many(9, 0.1, 'land', carcass, 1.1, 0.25);
    yield* many(60, 0.035, 'land', tusks, 1.5);
    yield* many(18, 0.05, 'land', stones);
    yield* many(9, 0.05, 'land', tusks, 1.7);
  } else if (land === 3) {
    // On every rock a citadel: the great church on top, towers round it, and houses down
    // to the water, gable to gable. Between them there is nothing but the flood, and a few
    // steeples of what lies under it.
    for (const hill of offsets.hills) {
      const q = hill.slice(0, 3);
      taken.push([q, 0.075]);
      v.stand(q, ground(q, land, offsets) - 0.05, TAU * rng(), () => church(v, rng, 0x62665a), 1.9 + 0.5 * rng());
      yield;
      yield* many(8, 0.03, 'land', (v, rng) => tower(v, rng, 0x5a5f55, 0.35 + 0.4 * rng(), 0.08), 1.35, 0, hill);
      yield* many(34, 0.022, 'land', house, 1.45, 0, hill);
    }
    yield* many(3, 0.12, 'sea', (v, rng) => church(v, rng, 0x3b4440), 0.8, 0.5);
    yield* many(9, 0.09, 'sea', (v, rng) => tower(v, rng, 0x3b4440, 0.2 + 0.25 * rng(), 0.08), 1.1, 0.5);
  } else if (land === 4) {
    yield* many(3, 0.1, 'land', (v, rng) => church(v, rng, 0x3c2a30, 0x1c141c), 0.7);
    yield* many(22, 0.08, 'any', briar, 1.2);
    yield* many(74, 0.036, 'land', thorn, 1.7);
    yield* many(44, 0.03, 'land', pods, 1.3);
  } else {
    yield* many(5, 0.1, 'land', (v, rng) => church(v, rng, 0x34303a, 0x16151b), 0.9);
    yield* many(170, 0.032, 'land', block, 1.15);
    yield* many(8, 0.085, 'sea', (v, rng) => bridge(v, rng, 0x2f2c33), 1.1);
  }
  yield;
  return v.build();
}

// The ground itself.
export const soilGLSL = /* glsl */ `
// A bright crack: thin where near, never thinner than a pixel, and then fainter.
float vein(vec3 p,float px,float wide){
  float d=abs(noise3(p)-.5)*2.,w=wide+1.5*px;
  return smoothstep(w,.25*w,d)*wide/w;
}
// The lamps of an old town, along lanes that nobody planned.
float streets(vec3 q,float px){
  float lanes=.7*vein(q*17.,px*17.,.07)+vein(q*47.+5.,px*47.,.14);
  float crowd=.08+1.3*smoothstep(.4,.68,noise3(q*4.3+2.));
  float fine=mix(smoothstep(.56,.8,noise3(q*105.))*4.5,.62,smoothstep(.3,.75,px*105.));
  return min(lanes,1.2)*fine*crowd;
}
vec3 soil(int land,vec3 q,float h,inout vec3 n,out float wet,out vec3 ember){
  float px=length(fwidth(q));
  vec4 g=rugged(q*9.+salt,px*9.),fine=rugged(q*46.,px*46.);
  wet=1.-smoothstep(-.012,.014,h+.02*(g.x-.5));
  ember=vec3(0.);
  vec3 relief=g.yzw*.07+fine.yzw*.05,c;
  float voice=.8+.35*lightBand(land+2);
  if(land==0){
    c=mix(vec3(.018,.016,.02),vec3(.085,.07,.066),smoothstep(.3,.75,.6*g.x+.4*fine.x));
    if(wet<1.){
      float heat=smoothstep(.75,.0,h)*(.35+.65*smoothstep(.35,.6,noise3(q*2.6+salt)));
      float crack=vein(q*8.+.4*g.x,px*8.,.045)+.6*vein(q*17.+g.x,px*17.,.05);
      ember=mix(vec3(1.5,.16,.012),vec3(2.1,.75,.12),sat(crack*heat))*crack*heat*voice;
    }
    if(wet>0.){
      // Plates of crust drift on the fire.
      vec3 flow=q*7.+.11*g.yzw+vec3(0.,.012*clock,0.);
      float plate_=vein(flow,px*7.,.16)+.7*vein(flow*2.7+3.,px*19.,.12);
      ember=mix(ember,mix(vec3(1.3,.12,.01),vec3(2.4,.95,.2),sat(plate_-.4))*(plate_+.05*g.x)*voice*(.6+.7*g.x),wet);
      c=mix(c,vec3(.02,.014,.014)*(.5+fine.x),wet);
    }
  }else if(land==1){
    float steep=smoothstep(.93,.72,dot(n,q));
    float drift=smoothstep(.34,.66,noise3(q*vec3(5.,21.,5.)+salt)+.5*(fine.x-.5));
    c=mix(vec3(.035,.055,.085),vec3(.42,.5,.58),drift*(1.-steep));
    c*=.6+.8*fine.x;
    if(wet>0.){
      float crack=sat(vein(q*6.+.5*g.x,px*6.,.035)+.6*vein(q*15.,px*15.,.05));
      vec3 ice=mix(vec3(.006,.022,.045),vec3(.035,.11,.16),g.x*g.x*1.6);
      ice=mix(ice,vec3(.34,.42,.48),.6*smoothstep(.5,.72,noise3(q*vec3(4.,17.,4.)+3.)));
      ice+=vec3(.3,.42,.48)*crack*.55;
      ember=vec3(.015,.16,.2)*crack*wet*voice;
      c=mix(c,ice,wet);
    }
    relief*=mix(1.,.35,wet);
  }else if(land==2){
    // Ash and rust, blown into ripples, and clay that has cracked where there was water once.
    float dune=.5+.5*sin(90.*q.x+14.*sin(5.*q.z)+22.*g.x);
    dune=mix(dune,.5,max(smoothstep(.25,.6,px*28.),smoothstep(.35,.6,noise3(q*4.+salt))));
    c=mix(vec3(.07,.043,.034),vec3(.43,.3,.195),sat(.2+.3*dune+1.1*(g.x-.3)));
    c=mix(c,vec3(.66,.6,.5),.75*smoothstep(.5,.66,fine.x)*smoothstep(.45,.6,noise3(q*5.)));
    float dry=smoothstep(.52,.68,noise3(q*vec3(2.6,4.,2.6)+salt+.5*g.x));
    c=mix(c,vec3(.5,.43,.33)*(.4+fine.x),dry*.8);
    c*=1.-.85*dry*sat(vein(q*13.,px*13.,.07)+vein(q*29.+2.,px*29.,.08));
    // Long black rifts, where the ground has parted.
    c*=1.-.92*vein(q*vec3(2.1,3.4,2.1)+.35*g.x+salt,px*3.,.05);
    relief*=1.3;
  }else if(land==3){
    c=mix(vec3(.035,.04,.034),vec3(.15,.145,.11),smoothstep(.3,.7,.5*g.x+.5*fine.x));
    c=mix(c,vec3(.04,.075,.035),.7*smoothstep(.5,.65,noise3(q*13.)));
    // Bedded rock, wet and black where the flood reaches it.
    c*=(.6+.7*smoothstep(.3,.7,noise3(vec3(h*26.+2.*g.x,q.x*3.,4.))))*(.35+.65*smoothstep(0.,.2,h));
    vec3 deep=mix(vec3(.012,.055,.05),vec3(.002,.01,.015),smoothstep(-.02,-.42,h+.16*(g.x-.5)));
    c=mix(c,deep,wet);
    // Down there the streets are still lit.
    ember=vec3(.13,.8,.5)*streets(q+3.,px)*wet*smoothstep(-.02,-.12,h)*smoothstep(-.52,-.16,h)*(.7+.6*voice)*(.6+.4*noise3(q*40.+clock*.5));
    ember+=vec3(.004,.035,.026)*wet*smoothstep(-.3,-.05,h)*g.x;
    // A long black swell, laced with foam, white where it breaks on the rocks.
    vec3 run=q*vec3(9.,17.,9.)+1.7*g.x+vec3(.02*clock,0.,-.014*clock);
    float foam=.6*vein(run,px*15.,.06)+.7*vein(run*2.3+4.,px*35.,.08)*smoothstep(.35,.65,g.x);
    c=mix(c,vec3(.2,.27,.25),sat(foam*(.3+.9*smoothstep(-.26,-.02,h)))*wet);
    relief*=mix(1.4,2.2,wet);
  }else if(land==4){
    c=mix(vec3(.012,.006,.01),vec3(.1,.036,.045),smoothstep(.34,.68,.4*g.x+.6*fine.x));
    float web=.8*vein(q*7.+.5*g.x,px*7.,.016)+.8*vein(q*19.+2.*g.x,px*19.,.03)*smoothstep(.35,.6,noise3(q*3.+4.));
    float pulse=.5+.5*sin(9.*noise3(q*2.)-1.1*clock);
    ember=mix(vec3(.9,.05,.22),vec3(.2,.12,1.),smoothstep(.35,.65,noise3(q*1.9+7.)))*web*(.3+.7*pulse)*voice*(1.-wet)*.8;
    c=mix(c,vec3(.022,.001,.004),wet);
    relief*=mix(1.8,.2,wet);
  }else{
    c=mix(vec3(.012,.011,.016),vec3(.05,.043,.05),.5*g.x+.5*fine.x);
    c*=.35+.9*smoothstep(.0,.3,abs(noise3(q*15.)-.5)*2.);
    float quarter=smoothstep(.45,.75,noise3(q*3.+salt));
    ember=mix(vec3(1.,.4,.1),vec3(.75,.16,.3),.7*quarter)*streets(q,px)*(1.-wet)*voice*.75;
    c=mix(c,vec3(.006,.006,.011),wet);
    relief*=1.-.75*wet;
  }
  // Only the part of the slope that lies along the ground turns the normal.
  relief-=q*dot(relief,q);
  n=normalize(n-relief);
  return c;
}
`;
export const mantleGLSL = /* glsl */ `
// The weather, from above: q on the ball, and how thick it is. No two worlds have the same.
vec4 mantle(int land,vec3 q){
  vec3 p=q;
  p.xz=turn(.035*swift*(1.1-.7*q.y*q.y)+1.7*q.y)*p.xz;
  float bend=noise3(p*2.3+salt)-.5;
  vec3 x=p*vec3(3.2,5.,3.2)+2.4*bend*vec3(1.,.7,-1.)+.02*clock;
  float s=.55*noise3(x)+.29*noise3(x.yzx*2.03+.7)+.16*noise3(x.zxy*4.1+1.3+bend);
  const vec4 kind[6]=vec4[6](vec4(.06,.05,.052,.5),vec4(.42,.5,.58,.52),vec4(.5,.36,.22,.58),vec4(.17,.22,.19,.43),vec4(.07,.026,.055,.55),vec4(.05,.035,.045,.53));
  vec4 k=kind[land];
  float body=smoothstep(k.w-.03,k.w+.2,s);
  // Thin over the crown, where the machine stands.
  body*=smoothstep(.88,.5,q.y);
  return vec4(k.rgb*(.55+1.1*smoothstep(k.w,k.w+.3,s)),body*(land==1?.85:.72));
}
`;
