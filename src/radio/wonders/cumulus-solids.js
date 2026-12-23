import * as T from 'three';
import { shader } from '../../world.js';
import { noiseGLSL } from '../../shaders.js';

// Faces, legs and a dog: whatever of the animals is not wool. A form is a
// distance in space; its skin is found by walking out from the middle.
const { hypot, max, min, sqrt, abs } = Math;
const blend = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const ball = (p, c, r) => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
const egg = (p, c, r) => {
  const q = p.map((x, i) => (x - c[i]) / r[i]);
  return (hypot(...q) - 1) * min(...r);
};
const rod = (p, a, b, r, s) => {
  const d = b.map((x, i) => x - a[i]),
    v = p.map((x, i) => x - a[i]);
  const k = max(0, min(1, (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return hypot(...v.map((x, i) => x - k * d[i])) - (r + (s - r) * k);
};

function* skin(form, from, wide, high, paint) {
  const g = new T.SphereGeometry(1, wide, high),
    at = g.attributes.position,
    tint = new Float32Array(4 * at.count);
  for (let i = 0; i < at.count; i++) {
    if (i % 400 === 399) yield;
    const d = [at.getX(i), at.getY(i), at.getZ(i)];
    let r = 0;
    for (let k = 0; k < 26; k++) r += 0.8 * max(0.0004, -form(d.map((x, j) => from[j] + r * x)));
    const p = d.map((x, j) => from[j] + r * x);
    at.setXYZ(i, ...p);
    tint.set(paint(p), 4 * i);
  }
  g.computeVertexNormals();
  g.setAttribute('coat', new T.BufferAttribute(tint, 4));
  return g;
}
function join(list) {
  const out = new T.BufferGeometry(),
    index = [];
  let base = 0;
  for (const g of list) {
    for (const i of g.index.array) index.push(i + base);
    base += g.attributes.position.count;
  }
  for (const [key, size] of [
    ['position', 3],
    ['normal', 3],
    ['coat', 4],
  ]) {
    const data = new Float32Array(base * size);
    let to = 0;
    for (const g of list) {
      data.set(g.attributes[key].array, to);
      to += g.attributes[key].array.length;
    }
    out.setAttribute(key, new T.BufferAttribute(data, size));
  }
  out.setIndex(index);
  for (const g of list) g.dispose();
  return out;
}
// A leaf of an ear, from the root to the tip, hollow in front.
function ear(root, tip, width, color, hollow) {
  const g = new T.SphereGeometry(1, 14, 12),
    at = g.attributes.position;
  const a = new T.Vector3(...root),
    way = new T.Vector3(...tip).sub(a),
    long = way.length(),
    up = way.clone().normalize(),
    front = new T.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(),
    side = new T.Vector3().crossVectors(up, front);
  const tint = new Float32Array(4 * at.count),
    p = new T.Vector3();
  for (let i = 0; i < at.count; i++) {
    const s = 0.5 + 0.5 * at.getY(i),
      x = at.getX(i) * width * (1.15 - 0.55 * s),
      f = at.getZ(i) * 0.18 * width;
    const inner = at.getZ(i) > 0.25 ? 1 : 0;
    p.copy(a)
      .addScaledVector(up, long * s)
      .addScaledVector(side, x)
      .addScaledVector(front, f + (x * x) / width - 0.35 * width * s);
    at.setXYZ(i, p.x, p.y, p.z);
    tint.set([...(inner && abs(x) < 0.6 * width ? hollow : color), 0.1], 4 * i);
  }
  g.computeVertexNormals();
  g.setAttribute('coat', new T.BufferAttribute(tint, 4));
  return g;
}
// An eye that shines. The last number of a coat says how glossy it is.
const bead = (at, r, color) => {
  const g = new T.SphereGeometry(r, 14, 10).translate(...at),
    n = g.attributes.position.count,
    tint = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) tint.set([...color, 2], 4 * i);
  g.setAttribute('coat', new T.BufferAttribute(tint, 4));
  return g;
};
export const faceForm = (p) => {
  const q = [p[0], p[1], abs(p[2])];
  let d = egg(q, [0, 0, 0], [0.115, 0.105, 0.088]);
  d = blend(d, rod(q, [0.05, -0.015, 0], [0.2, -0.085, 0], 0.076, 0.053), 0.05);
  d = blend(d, ball(q, [0.03, -0.05, 0.045], 0.05), 0.04);
  d = blend(d, ball(q, [0.052, 0.045, 0.066], 0.024), 0.03);
  return max(d, 0.021 - hypot(q[0] - 0.078, q[1] - 0.032, q[2] - 0.095));
};
const night = [0.028, 0.024, 0.03];
function* sheepHead() {
  const face = yield* skin(faceForm, [0.05, -0.02, 0], 44, 34, ([x, y, z]) => {
    const nose = hypot(x - 0.248, y + 0.085, abs(z) - 0.024) < 0.013;
    const mouth = x > 0.15 && abs(y + 0.118 - 0.12 * (0.25 - x)) < 0.007;
    const c = nose || mouth ? [0.002, 0.002, 0.003] : night.map((k) => k * (1 + 1.6 * max(0, x - 0.1) * 5));
    return [...c, x > 0.215 ? 0.5 : 0.12];
  });
  // A tuft of wool between the ears.
  const lumps = Array.from({ length: 15 }, (_, i) => {
    const a = 2.4 * i,
      r = 0.052 * sqrt(i / 15);
    return [-0.035 + 1.1 * r * Math.cos(a), 0.088 - 5 * r * r, 1.15 * r * Math.sin(a), 0.031];
  });
  const wool = yield* skin(
    (p) => lumps.reduce((d, [x, y, z, r]) => blend(d, ball(p, [x, y, z], r), 0.012), 9),
    [-0.035, 0.07, 0],
    34,
    26,
    () => [0.86, 0.84, 0.8, 0],
  );
  return join([
    face,
    wool,
    ...[-1, 1].flatMap((s) => [
      ear([-0.02, 0.045, 0.075 * s], [-0.055, 0.0, 0.225 * s], 0.042, night, [0.16, 0.08, 0.085]),
      bead([0.068, 0.034, 0.078 * s], 0.0195, [0.01, 0.006, 0.004]),
    ]),
  ]);
}
// The horns of a ram: around the ear and forward again, ringed and thinner to the end.
function horns() {
  const count = 44;
  const one = (side) => {
    const at = (k) => {
      const a = 0.2 + 5.3 * k,
        r = 0.082 - 0.03 * k;
      return new T.Vector3(
        -0.035 - r * Math.sin(a),
        0.015 + r * Math.cos(a),
        side * (0.05 + 0.085 * k ** 0.8),
      );
    };
    const curve = new T.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => at(i / 15)));
    const g = new T.TubeGeometry(curve, count, 0.029, 9),
      spots = g.attributes.position,
      tint = new Float32Array(4 * spots.count),
      p = new T.Vector3(),
      middle = new T.Vector3();
    for (let i = 0; i < spots.count; i++) {
      const k = Math.floor(i / 10) / count,
        ring = Math.floor(i / 10) % 3 ? 1.04 : 0.88;
      curve.getPointAt(k, middle);
      p.fromBufferAttribute(spots, i)
        .sub(middle)
        .multiplyScalar((1.02 - 0.9 * k ** 1.6) * ring)
        .add(middle);
      spots.setXYZ(i, p.x, p.y, p.z);
      tint.set([...[0.34, 0.25, 0.15].map((c) => c * (ring > 1 ? 1 : 0.55)), 0.03], 4 * i);
    }
    g.computeVertexNormals();
    g.setAttribute('coat', new T.BufferAttribute(tint, 4));
    return g;
  };
  return join([one(-1), one(1)]);
}
function* dogBody() {
  const form = (p) => {
    let d = egg(p, [0.13, -0.01, 0], [0.16, 0.13, 0.1]);
    d = blend(d, egg(p, [-0.05, 0.02, 0], [0.18, 0.085, 0.08]), 0.08);
    d = blend(d, egg(p, [-0.22, 0.01, 0], [0.1, 0.1, 0.085]), 0.07);
    return blend(d, rod(p, [0.16, 0.05, 0], [0.31, 0.15, 0], 0.095, 0.07), 0.06);
  };
  return yield* skin(form, [0.02, 0.01, 0], 40, 26, ([x, y]) => [
    ...(x > 0.15 && x + 0.5 * y < 0.36 && x + 0.9 * y > 0.12 ? [0.8, 0.78, 0.74] : night),
    0.15,
  ]);
}
function* dogHead() {
  const form = (p) => {
    const q = [p[0], p[1], abs(p[2])];
    let d = egg(q, [0, 0, 0], [0.088, 0.078, 0.074]);
    d = blend(d, rod(q, [0.04, -0.02, 0], [0.165, -0.04, 0], 0.045, 0.028), 0.05);
    return d;
  };
  const head = yield* skin(form, [0.03, -0.01, 0], 34, 24, ([x, y, z]) => {
    const nose = x > 0.178,
      blaze = !nose && (abs(z) < 0.018 || x > 0.11 || y < -0.045);
    return [...(blaze ? [0.8, 0.78, 0.74] : night.map((k) => k * (nose ? 0.3 : 1))), nose ? 1 : 0.15];
  });
  return join([
    head,
    ...[-1, 1].flatMap((s) => [
      ear([-0.03, 0.05, 0.045 * s], [-0.045, 0.145, 0.065 * s], 0.034, night, [0.2, 0.1, 0.1]),
      bead([0.062, 0.022, 0.046 * s], 0.013, [0.03, 0.012, 0.004]),
    ]),
  ]);
}
function limb() {
  // Round at both ends, so that two of them make a knee.
  const side = [
    [0, -0.11],
    [0.62, -0.08],
    [0.92, -0.035],
    [1, 0.02],
    [0.86, 0.5],
    [0.74, 0.98],
    [0.66, 1.04],
    [0.4, 1.08],
    [0, 1.1],
  ];
  const g = new T.LatheGeometry(
      side.map(([x, y]) => new T.Vector2(x, y)),
      10,
    ),
    n = g.attributes.position.count,
    tint = new Float32Array(4 * n).fill(0);
  for (let i = 0; i < n; i++) tint.set([1, 1, 1, 0.1], 4 * i);
  g.setAttribute('coat', new T.BufferAttribute(tint, 4));
  return g;
}

const vertex = /* glsl */ `
  in vec4 coat;
  in float mist;      // how much of it has turned to cloud
  out vec3 at,face,hue;
  out float gloss,steam;
  void main(){
    mat4 m=instanceMatrix;
    vec4 p=m*vec4(position,1.);
    at=p.xyz;
    vec3 size=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
    face=mat3(m)*(normal/max(size,vec3(1e-7)));
    // Wool and eyes keep their own color, skin takes that of the animal.
    hue=coat.a>.05&&coat.a<1.5?min(coat.rgb*instanceColor,vec3(.52,.4,.35)):coat.rgb;
    steam=mist;
    gloss=coat.a;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;
const fragment = (inside) => /* glsl */ `
  ${noiseGLSL}
  uniform sampler2D facing,bulk;
  uniform vec2 pixel;
  uniform vec3 sunTint,skyTint,groundTint,hazeTint,toSun;
  in vec3 at,face,hue;
  in float gloss,steam;
  void main(){
    float show=1.;
    ${
      inside
        ? `// Behind wool there is no face to see, and no leg inside it.
    vec2 uv=gl_FragCoord.xy*pixel;
    vec4 n0=texture(facing,uv),m0=texture(bulk,uv);
    float front=m0.z/max(1e-5,n0.w)-8.;
    show=1.-smoothstep(.3,.7,m0.x)*smoothstep(${inside});
    if(show<.02)discard;`
        : ''
    }
    vec3 n=normalize(face),eye=normalize(cameraPosition-at);
    float shine=smoothstep(1.5,2.,gloss),rim=pow(1.-sat(dot(n,eye)),2.6);
    float nap=.8+.4*noise(at.xy*170.+at.z*90.);
    float back=.35+.65*sat(dot(-eye,toSun));
    vec3 c=hue*nap*(sunTint*(.2+.95*sat(dot(n,normalize(toSun+vec3(0.,.55,.9)))))+mix(groundTint,skyTint,.5+.5*n.y)*1.1);
    // Short hair against the light.
    c+=(sunTint*.55*back+skyTint*.22)*rim*(.35+.65*sat(.6+n.y))*(1.-shine)*nap;
    vec3 half_=normalize(eye+normalize(vec3(toSun.x*.6,.75,.5)));
    c+=(sunTint+skyTint)*.09*gloss*pow(sat(dot(n,half_)),22.);
    c+=shine*(sunTint*.9+skyTint)*(pow(sat(dot(n,normalize(eye+vec3(.25,.5,0.)))),90.)*1.5+.12*rim);
    c=mix(c,hazeTint,.22*smoothstep(6.,14.,-at.z));
    if(steam>0.){
      // It pales, frays along its edge and is vapor.
      vec3 cloud=sunTint*(.5+.25*n.y+.5*rim*back)+skyTint*(.75+.3*n.y);
      c=mix(c,cloud,smoothstep(0.,.45,steam));
      float thick=dot(n,eye)+.7*(noise(at.xy*17.+at.z*9.)-.5);
      show*=mix(1.,smoothstep(.1,.95,thick),smoothstep(.1,.5,steam))*smoothstep(1.,.55,steam);
    }
    gl_FragColor=vec4(c,show);
  }
`;

// heads and limbs: how many there are at most.
export function* solids(w, heads, limbs) {
  const u = w.uniforms;
  const make = (geometry, count, order, inside) => {
    const mesh = new T.InstancedMesh(
      geometry,
      shader(u, vertex, fragment(inside), { transparent: true, depthWrite: true }),
      count,
    );
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * count).fill(1), 3);
    mesh.geometry.setAttribute('mist', new T.InstancedBufferAttribute(new Float32Array(count), 1));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    w.scene.add(mesh);
    return mesh;
  };
  const set = {
    heads: make(yield* sheepHead(), heads, 0, '.28,.4,front-at.z'),
    horns: make(horns(), heads, 0, '.28,.4,front-at.z'),
    legs: make(limb(), limbs, -20, '.02,.09,front-at.z+.4*steam'),
    body: make(yield* dogBody(), 1, 1),
    muzzle: make(yield* dogHead(), 1, 1),
    // Those of the dog are not hidden by any wool.
    paws: make(limb(), 11, 1),
  };
  const a = new T.Vector3(),
    b = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    size = new T.Vector3(),
    turn = new T.Quaternion(),
    m = new T.Matrix4();
  // A limb from here to there.
  set.reach = (mesh, i, from, to, thick) => {
    a.fromArray(from);
    b.fromArray(to).sub(a);
    const long = max(1e-4, b.length());
    turn.setFromUnitVectors(up, b.divideScalar(long));
    mesh.setMatrixAt(i, m.compose(a, turn, size.set(thick, long, thick)));
  };
  set.hide = (mesh, i) => mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
  return set;
}
