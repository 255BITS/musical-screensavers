import * as T from 'three';
import { batch } from './stage.js';
import { TAU } from '../random.js';

// The workshop round the coils: a shelf, a bench under a line shaft, and jars
// of what he keeps, lit from below by the current in the air. One mesh, lit by the wire alone.
const floor = -2.9;
const oak = [0.34, 0.2, 0.12],
  dark = [0.2, 0.115, 0.075],
  brass = [0.92, 0.62, 0.25],
  copper = [0.95, 0.42, 0.2],
  steel = [0.62, 0.64, 0.7],
  iron = [0.2, 0.21, 0.25];
const books = [
  [0.2, 0.05, 0.045],
  [0.07, 0.085, 0.085],
  [0.19, 0.12, 0.055],
  [0.075, 0.09, 0.06],
  [0.12, 0.06, 0.075],
];
// Kinds of stuff: 0 wood, 1 metal, 2 a lit jar, 3 glass, 4 cloth and leather.
const wood = 0,
  metal = 1,
  vat = 2,
  glass = 3,
  cloth = 4;

class Heap {
  constructor() {
    this.position = [];
    this.normal = [];
    this.tint = [];
    this.stuff = [];
    this.axle = [];
    this.index = [];
    this.wheel = [0, 0, 0];
    this.matrix = new T.Matrix4();
    this.turn = new T.Matrix3();
    this.point = new T.Vector3();
    this.known = new Map();
  }
  put(shape, tint, kind, [x, y, z], [w, h, d] = [1, 1, 1], [a, b, c] = [0, 0, 0], extra = 0) {
    const { matrix, point } = this;
    matrix.compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(a, b, c)),
      new T.Vector3(w, h, d),
    );
    this.turn.getNormalMatrix(matrix);
    const from = this.position.length / 3;
    const p = shape.attributes.position,
      n = shape.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.position.push(point.x, point.y, point.z);
      point.fromBufferAttribute(n, i).applyMatrix3(this.turn).normalize();
      this.normal.push(point.x, point.y, point.z);
      // A jar has to know how high up in it a place is.
      this.tint.push(...(kind === vat ? [p.getY(i), 0, 0] : tint));
      this.stuff.push(kind, extra);
      this.axle.push(...this.wheel);
    }
    for (const i of shape.index.array) this.index.push(from + i);
  }
  shape(key, make) {
    if (!this.known.has(key)) this.known.set(key, make());
    return this.known.get(key);
  }
  box(tint, kind, at, size, turn, extra) {
    this.put(
      this.shape('box', () => new T.BoxGeometry()),
      tint,
      kind,
      at,
      size,
      turn,
      extra,
    );
  }
  rod(tint, kind, at, radius, height, turn, extra) {
    this.put(
      this.shape('rod', () => new T.CylinderGeometry(1, 1, 1, 18)),
      tint,
      kind,
      at,
      [radius, height, radius],
      turn,
      extra,
    );
  }
  ring(tint, at, radius, thin, turn) {
    const key = Math.round((40 * thin) / radius);
    this.put(
      this.shape('ring' + key, () => new T.TorusGeometry(1, key / 40, 8, 40)),
      tint,
      metal,
      at,
      [radius, radius, radius],
      turn,
    );
  }
  lathe(tint, kind, at, profile, turn, extra) {
    const line = profile.map(([r, y]) => new T.Vector2(r, y));
    this.put(new T.LatheGeometry(line, 28), tint, kind, at, [1, 1, 1], turn, extra);
  }
  // A wheel that turns about its own middle, `speed` turns to one of the shaft.
  spin(x, y, speed, build) {
    this.wheel = [x, y, speed];
    build();
    this.wheel = [0, 0, 0];
  }
  finish() {
    const g = new T.BufferGeometry();
    const add = (key, size) => g.setAttribute(key, new T.Float32BufferAttribute(this[key], size));
    add('position', 3);
    add('normal', 3);
    add('tint', 3);
    add('stuff', 2);
    add('axle', 3);
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((this.position.length / 3) * 2), 2));
    g.setIndex(this.index);
    return g;
  }
}

// The outline of a specimen jar, 0.86 high to the shoulder.
const cell = [
  [0.001, 0],
  [0.165, 0],
  [0.18, 0.03],
  [0.18, 0.4],
  [0.18, 0.78],
  [0.165, 0.83],
  [0.13, 0.86],
  [0.13, 0.9],
];
const jar = [
  [0.001, 0],
  [0.2, 0],
  [0.22, 0.04],
  [0.22, 0.42],
  [0.2, 0.5],
  [0.12, 0.56],
  [0.12, 0.62],
];

function* furnish(rng) {
  const h = new Heap();
  const back = -6.25;
  // The tall shelf on the left.
  const left = -9.3,
    right = -5.5,
    middle = (left + right) / 2;
  for (const x of [left, right]) h.box(oak, wood, [x, 0.4, back], [0.14, 6.6, 0.8]);
  h.box(oak, wood, [middle, 3.75, back], [4.1, 0.2, 0.95]);
  let band = 0;
  for (const y of [-2.4, -0.9, 0.65, 2.2]) {
    h.box(oak, wood, [middle, y, back], [3.8, 0.1, 0.8]);
    let x = left + 0.25;
    while (x < right - 0.35) {
      const pick = rng();
      if (pick < 0.42) {
        const n = 3 + Math.floor(4 * rng());
        for (let i = 0; i < n && x < right - 0.25; i++) {
          const w = 0.09 + 0.09 * rng(),
            tall = 0.62 + 0.42 * rng();
          h.box(
            books[Math.floor(books.length * rng())],
            cloth,
            [x + w / 2, y + 0.05 + tall / 2, back + 0.1],
            [w * 0.93, tall, 0.52],
            [0, 0, i === n - 1 ? -0.09 : 0],
          );
          x += w;
        }
        x += 0.16;
      } else if (pick < 0.7) {
        h.lathe([0.5, 0.62, 0.66], glass, [x + 0.22, y + 0.05, back + 0.12], jar);
        h.rod(brass, metal, [x + 0.22, y + 0.78, back + 0.12], 0.02, 0.3);
        h.put(
          h.shape('ball', () => new T.SphereGeometry(1, 16, 12)),
          brass,
          metal,
          [x + 0.22, y + 0.95, back + 0.12],
          [0.06, 0.06, 0.06],
        );
        x += 0.56;
      } else if (pick < 0.88) {
        h.rod(dark, wood, [x + 0.2, y + 0.09, back + 0.16], 0.16, 0.08);
        h.lathe([1, 1, 1], vat, [x + 0.2, y + 0.12, back + 0.16], cell, undefined, 1 + (band++ % 12));
        h.rod(iron, metal, [x + 0.2, y + 1.05, back + 0.16], 0.145, 0.09);
        x += 0.5;
      } else {
        // A reel of copper wire.
        for (const s of [0, 0.4]) h.rod(dark, wood, [x + 0.28, y + 0.09 + s, back + 0.14], 0.26, 0.06);
        h.rod(copper, metal, [x + 0.28, y + 0.29, back + 0.14], 0.19, 0.36);
        x += 0.66;
      }
      if (rng() < 0.2) x += 0.2;
    }
    yield;
  }
  // Under the window, a chest with the best tubes on it.
  h.box(oak, wood, [0, -2.2, back], [3.9, 1.3, 0.9]);
  h.box(dark, wood, [0, -1.52, back + 0.05], [4.2, 0.1, 1.1]);
  for (const x of [-1.25, 0, 1.25]) {
    h.box(dark, wood, [x, -2.15, back + 0.47], [1.1, 0.8, 0.05]);
    h.ring(brass, [x, -2.1, back + 0.55], 0.09, 0.018);
  }
  for (let i = 0; i < 7; i++) {
    const x = -1.62 + 0.54 * i;
    h.rod(dark, wood, [x, -1.42, back + 0.2], 0.15, 0.1);
    h.lathe([1, 1, 1], vat, [x, -1.38, back + 0.2], cell, undefined, 1 + ((i * 5) % 12));
    h.rod(iron, metal, [x, -0.45, back + 0.2], 0.145, 0.09);
  }
  yield;
  // The bench on the right, with a vise, a horn and an egg that stands on end.
  h.box(oak, wood, [7.6, -0.95, -5.7], [5.6, 0.18, 1.8]);
  h.box(dark, wood, [7.6, -1.27, -5.5], [5.2, 0.46, 1.3]);
  for (const x of [5.1, 10.1])
    for (const z of [-6.3, -5.0]) h.box(oak, wood, [x, -1.95, z], [0.24, 1.9, 0.24]);
  for (const x of [6.2, 7.6, 9.0]) {
    h.box(oak, wood, [x, -1.27, -4.84], [1.2, 0.34, 0.05]);
    h.ring(brass, [x, -1.27, -4.77], 0.07, 0.016);
  }
  h.box(dark, wood, [7.6, -2.55, -5.7], [5.0, 0.1, 1.3]);
  h.rod(copper, metal, [6.3, -2.2, -5.5], 0.3, 0.6);
  h.box([0.3, 0.17, 0.09], wood, [8.6, -2.15, -5.6], [1.2, 0.7, 0.8]);
  h.box(iron, metal, [9.4, -0.72, -5.1], [0.5, 0.3, 0.4]);
  h.box(iron, metal, [9.22, -0.45, -5.1], [0.16, 0.34, 0.44]);
  h.box(iron, metal, [9.58, -0.45, -5.1], [0.16, 0.34, 0.44]);
  h.rod(steel, metal, [9.85, -0.55, -5.1], 0.045, 0.7, [0, 0, Math.PI / 2]);
  const horn = [
    [0.04, 0],
    [0.06, 0.3],
    [0.1, 0.6],
    [0.2, 0.85],
    [0.4, 1.05],
    [0.62, 1.16],
    [0.66, 1.16],
  ];
  h.box(dark, wood, [5.75, -0.68, -5.5], [0.8, 0.34, 0.7]);
  h.lathe(brass, metal, [5.95, -0.35, -5.5], horn, [0.65, 0, 0.55]);
  h.ring(copper, [7.4, -0.8, -5.2], 0.42, 0.06, [Math.PI / 2, 0, 0]);
  h.put(
    h.shape('ball', () => new T.SphereGeometry(1, 16, 12)),
    copper,
    metal,
    [7.4, -0.42, -5.2],
    [0.24, 0.35, 0.24],
  );
  yield;
  // Tools on their nails.
  const wall = -6.45;
  for (const [x, tall] of [
    [4.45, 0.9],
    [4.85, 1.15],
    [5.25, 0.75],
  ]) {
    h.box(steel, metal, [x, 2.5 - tall / 2, wall], [0.09, tall, 0.05]);
    h.ring(steel, [x, 2.5, wall], 0.11, 0.045);
    h.ring(steel, [x, 2.5 - tall, wall], 0.09, 0.04);
  }
  h.rod(oak, wood, [5.7, 1.75, wall + 0.05], 0.045, 1.3);
  h.box(steel, metal, [5.7, 2.4, wall + 0.05], [0.56, 0.2, 0.18]);
  for (const s of [-1, 1])
    h.box(steel, metal, [4.75 + 0.1 * s, 0.35, wall], [0.05, 0.9, 0.05], [0, 0, 0.18 * s]);
  h.ring(brass, [5.6, 0.45, wall], 0.32, 0.05);
  h.box(steel, metal, [10.0, 1.6, wall], [0.4, 1.6, 0.03], [0, 0, 0.12]);
  h.box(oak, wood, [10.1, 2.55, wall], [0.36, 0.4, 0.09], [0, 0, 0.12]);
  // A line shaft under the roof turns the big wheel by a belt.
  const shaft = 4.45,
    deep = -6.0;
  h.rod(steel, metal, [0, shaft, deep], 0.055, 22, [0, 0, Math.PI / 2]);
  yield;
  const spoked = (x, y, r, n, speed, z = deep) =>
    h.spin(x, y, speed, () => {
      h.ring(iron, [x, y, z], r, 0.09);
      h.ring(brass, [x, y, z + 0.05], r * 0.93, 0.03);
      h.rod(brass, metal, [x, y, z], 0.15, 0.3, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        h.box(
          iron,
          metal,
          [x + 0.5 * r * Math.cos(a), y + 0.5 * r * Math.sin(a), z],
          [r, 0.08, 0.06],
          [0, 0, a],
        );
      }
    });
  spoked(7.9, 1.55, 1.3, 6, 0.4);
  spoked(7.9, shaft, 0.52, 4, 1);
  spoked(-4.2, shaft, 0.5, 5, -1);
  spoked(-4.2, 2.55, 0.8, 6, -0.62);
  for (const [x, low, wide, narrow] of [
    [7.9, 1.55, 1.36, 0.58],
    [-4.2, 2.55, 0.86, 0.56],
  ])
    for (const s of [-1, 1]) {
      const tall = shaft - low,
        lean = Math.atan2(wide - narrow, tall);
      h.box(
        [0.16, 0.085, 0.05],
        cloth,
        [x + (s * (wide + narrow)) / 2, (shaft + low) / 2, deep + 0.02],
        [0.05, tall / Math.cos(lean), 0.16],
        [0, 0, s * lean],
      );
    }
  yield;
  for (const shape of h.known.values()) shape.dispose();
  return h.finish();
}

// hall: the lamps and their light, shared with the walls.
export function* workshop(w, hall, lamps, rng) {
  const g = yield* furnish(rng);
  yield;
  batch(
    w,
    g,
    1,
    /* glsl */ `
    float a=axle.z*.9*travel,ca=cos(a),sa=sin(a);
    vec2 r=position.xy-axle.xy;
    vec3 n=normal;
    if(axle.z!=0.){p.xy=axle.xy+vec2(ca*r.x-sa*r.y,sa*r.x+ca*r.y);n.xy=vec2(ca*n.x-sa*n.y,sa*n.x+ca*n.y);}
    facing=n;
    paint=tint;
    st=stuff;
  `,
    {
      code: 'attribute vec3 tint,axle;attribute vec2 stuff;varying vec3 facing;',
      fragmentCode: hall + 'uniform vec3 ember;varying vec3 facing;',
      order: -20,
      fragment: /* glsl */ `
    int kind=int(st.x+.5);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 base=paint;
    float shine=24.,gloss=.12;
    if(kind==0){
      float grain=noise(abs(n.y)>.5?vec2(at.x*1.3,at.z*24.):vec2(at.x*1.1+2.*n.x*at.z,at.y*26.));
      base*=.75+.5*grain;
    }
    if(kind==1){shine=60.;gloss=1.;base*=.85+.3*noise(at.xy*9.);}
    if(kind==3){shine=90.;gloss=.8;}
    if(kind==4)base*=.7+.6*noise(at.yy*vec2(9.,31.));
    vec3 c=base*lit(at,n)*(kind==1?.55:kind==3?.35:1.35);
    vec3 r=reflect(-v,n);
    for(int i=0;i<${lamps};i++){
      vec3 l=lamp[i].xyz-at;float q=dot(l,l);l*=inversesqrt(q);
      float hit=sat(dot(l,r));
      c+=lampColor[i]*mix(vec3(1.),base,kind==1?1.:0.)*lamp[i].w*gloss*(1.5*pow(hit,shine)+.4*pow(hit,5.))*4./(4.+q);
    }
    float rim=pow(1.-sat(dot(n,v)),2.);
    if(kind==2){
      // Something is kept in each jar, in cloudy spirit over a lamp. The lamp
      // answers one note, slowly, and the thing hangs dark against it.
      int tone=int(st.y+.5)-1;
      float k=float(tone),high_=paint.x;
      vec3 own=mix(ember*vec3(.8,.5,.3),mix(dye[0]*.7+dye[1]*.25,vec3(.24,.5,.12),step(.5,fract(k*.37))),step(.5,fract(k*.618)));
      float on=.12+.34*beat(tone);
      vec2 q=vec2(dot(n,normalize(cross(vec3(0.,1.,0.),v)))*.18,high_-.42-.02*sin(.5*clock+k*2.));
      // Curled up: a heavy head, a bent back that runs out in a tail.
      q.x*=mod(k,2.)*2.-1.;
      vec2 e=q*vec2(1.,.72);
      float bend=atan(e.y,e.x),curl=abs(length(e)-.082)-.034*smoothstep(-2.9,1.4,bend);
      float thing=min(curl,length(q-vec2(.035,.125))-.072);
      thing=min(thing,length((q-vec2(-.01,.0))*vec2(1.,3.))-.055);
      float cloud=.7+.5*noise(vec2(q.x*14.+k*3.,high_*9.-.12*clock));
      float fill=smoothstep(.76,.745,high_);
      vec3 spirit=own*on*stage_.z*(.1+1.3*exp(-4.2*high_))*cloud*(1.-.55*rim);
      spirit*=mix(.07,1.,smoothstep(-.004,.022,thing));
      c=c*.05+spirit*fill+own*.25*on*stage_.z*bell((high_-.75)*70.);
      c+=.55*rim*rim*lit(at,n);
    }
    if(kind==3)c+=base*lit(at,n)*rim*1.6;
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
