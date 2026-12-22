import { gradual } from './gradual.js';
import * as T from 'three';
import { TAU, mix, smooth } from './random.js';
import { shader } from './world.js';
import { common, solidFragment } from './shaders.js';
import { lamp } from './lighting.js';
import { Parts } from './craft.js';

// One reindeer for the whole winter. It faces +X, is about one unit long and
// stands on y = -0.8. The body is a few smooth lofts. Every vertex knows its
// limb and how far down the chain of joints it sits, so the same gallop moves
// a solid animal and one that is made of lights.
//
// rig = (limb, reach). Limbs: 0 trunk, 1 2 fore legs, 3 4 hind legs, 5 head,
// 6 tail, 7 nose. Legs reach from 0 at the hip to 4 at the hoof.
const { sin, cos, abs, sqrt, PI } = Math;

export const strideGLSL = /* glsl */ `
vec2 swing(vec2 p,vec2 joint,float a){
  float c=cos(a),s=sin(a);
  p-=joint;
  return joint+vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}
// beat counts strides, go runs from standing (0) to a full gallop (1).
// poise lifts the head.
void stride(inout vec3 p,inout vec3 n,vec2 rig,float beat,float go,float poise){
  float limb=rig.x,reach=rig.y;
  const float TURN=6.2831853;
  if(limb>.5&&limb<4.5){
    bool fore=limb<2.5;
    float at=beat+(limb<1.5?0.:limb<2.5?.13:limb<3.5?.52:.66);
    float forward=sin(TURN*at);
    // A leg folds while it is brought forward and is straight on the ground.
    float fold=smoothstep(-.35,1.,cos(TURN*at));
    float hip=go*(fore?.66*forward+.16:.62*forward-.1);
    vec4 bend=go*fold*(fore?vec4(0.,.18,-1.45,-.75):vec4(0.,-.72,.92,-.85));
    vec2 a=fore?vec2(.25,-.24):vec2(-.27,-.23);
    vec2 b=fore?vec2(.285,-.47):vec2(-.46,-.45);
    vec2 c=fore?vec2(.27,-.7):vec2(-.41,-.7);
    vec2 root=fore?vec2(.28,-.02):vec2(-.34,.02);
    float w=bend.w*smoothstep(2.72,3.28,reach);
    p.xy=swing(p.xy,c,w);n.xy=swing(n.xy,vec2(0.),w);
    w=bend.z*smoothstep(1.7,2.3,reach);
    p.xy=swing(p.xy,b,w);n.xy=swing(n.xy,vec2(0.),w);
    w=bend.y*smoothstep(.6,1.4,reach);
    p.xy=swing(p.xy,a,w);n.xy=swing(n.xy,vec2(0.),w);
    w=hip*smoothstep(-.1,.8,reach);
    p.xy=swing(p.xy,root,w);n.xy=swing(n.xy,vec2(0.),w);
  }else if(limb>4.5){
    bool tail=limb>5.5&&limb<6.5;
    float w=tail?.35*go*sin(TURN*beat+2.):poise+go*(.1*sin(TURN*beat+.6)-.12);
    w*=smoothstep(0.,1.,reach);
    vec2 joint=tail?vec2(-.47,.1):vec2(.36,.1);
    p.xy=swing(p.xy,joint,w);n.xy=swing(n.xy,vec2(0.),w);
  }
  // The back gathers and stretches, and the whole animal rocks.
  p.y+=go*(.055*cos(TURN*beat+.5)*(1.-3.*p.x*p.x)+.05*sin(TURN*beat-.6));
  float rock=.1*go*sin(TURN*beat+2.5);
  p.xy=swing(p.xy,vec2(0.),rock);n.xy=swing(n.xy,vec2(0.),rock);
}
`;

const fur = [0.42, 0.19, 0.085],
  dark = [0.2, 0.082, 0.045],
  cream = [0.95, 0.79, 0.58],
  hoof = [0.035, 0.022, 0.028],
  horn = [0.83, 0.56, 0.29],
  scarlet = [0.62, 0.02, 0.045],
  gilt = [1, 0.5, 0.075];
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const plain = [0, 1, 0],
  velvet = [6, 1, 0],
  metal = [1, 1, 0];

class Skin {
  constructor() {
    this.position = [];
    this.paint = [];
    this.finish = [];
    this.rig = [];
    this.index = [];
    this.horns = []; // which part of the index is an antler
  }
  // A tube through `path` ([x, y, z, height, width] at each station) whose
  // cross section is an ellipse. paint(u, a) colors it, rig(u) hangs it.
  loft(path, { sides = 14, steps = 24, paint, rig, finish = plain, span = [0, TAU] }) {
    const at = (u) => {
      const k = Math.min(path.length - 1.0001, u * (path.length - 1)),
        i = Math.floor(k),
        f = k - i;
      const [a, b, c, d] = [-1, 0, 1, 2].map((j) => path[Math.max(0, Math.min(path.length - 1, i + j))]);
      return b.map(
        (v, j) =>
          0.5 *
          (2 * v +
            (c[j] - a[j]) * f +
            (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * f * f +
            (3 * v - a[j] - 3 * c[j] + d[j]) * f ** 3)
      );
    };
    const first = this.position.length / 3;
    const tangent = new T.Vector3(),
      out = new T.Vector3(),
      up = new T.Vector3();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const [x, y, z, h, w] = at(u);
      const a = at(Math.max(0, u - 0.01)),
        b = at(Math.min(1, u + 0.01));
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      out.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
      up.crossVectors(out, tangent);
      for (let j = 0; j <= sides; j++) {
        const q = mix(span[0], span[1], j / sides);
        const s = Math.max(0.0005, w) * sin(q),
          c = Math.max(0.0005, h) * cos(q);
        this.position.push(x + out.x * s + up.x * c, y + out.y * s + up.y * c, z + out.z * s + up.z * c);
        this.paint.push(...paint(u, q));
        this.finish.push(...finish);
        this.rig.push(...rig(u));
        if (i && j) {
          const n = first + i * (sides + 1) + j,
            m = n - sides - 1;
          this.index.push(m - 1, n, n - 1, m - 1, m, n);
        }
      }
    }
  }
  ball(x, y, z, r, color, rig, finish = plain, squash = [1, 1, 1], detail = 10) {
    const first = this.position.length / 3;
    const rows = Math.round(detail * 0.7);
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= detail; j++) {
        const a = (PI * i) / rows,
          b = (TAU * j) / detail;
        this.position.push(
          x + r * squash[0] * sin(a) * cos(b),
          y + r * squash[1] * cos(a),
          z + r * squash[2] * sin(a) * sin(b)
        );
        this.paint.push(...color);
        this.finish.push(...finish);
        this.rig.push(...rig);
        if (i && j) {
          const n = first + i * (detail + 1) + j,
            m = n - detail - 1;
          this.index.push(m - 1, n, n - 1, m - 1, m, n);
        }
      }
  }
}

const trunk = [
  [-0.505, 0.055, 0, 0.012, 0.012],
  [-0.485, 0.052, 0, 0.085, 0.078],
  [-0.42, 0.04, 0, 0.158, 0.138],
  [-0.29, 0.025, 0, 0.19, 0.166],
  [-0.12, 0.015, 0, 0.176, 0.157],
  [0.06, 0, 0, 0.184, 0.161],
  [0.22, 0, 0, 0.206, 0.166],
  [0.345, 0.025, 0, 0.196, 0.15],
  [0.43, 0.05, 0, 0.135, 0.11],
  [0.47, 0.06, 0, 0.012, 0.012],
];

function antler(skin, side, tone) {
  const rig = () => [5, 1];
  const paint = (u) => blend(horn, cream, 0.75 * u * u);
  const tube = (points, r) =>
    skin.loft(
      points.map(([x, y, z], i) => {
        const w = r * (1 - 0.72 * (i / (points.length - 1)) ** 1.5);
        return [x, y, z * side, w, w];
      }),
      { sides: 7, steps: points.length * 3, paint, rig, finish: tone }
    );
  tube(
    [
      [0.565, 0.63, 0.045],
      [0.5, 0.75, 0.115],
      [0.41, 0.87, 0.2],
      [0.375, 1, 0.27],
      [0.42, 1.13, 0.305],
      [0.52, 1.23, 0.29],
      [0.62, 1.27, 0.25],
    ],
    0.034
  );
  tube(
    [
      [0.52, 0.71, 0.09],
      [0.63, 0.77, 0.115],
      [0.71, 0.86, 0.11],
      [0.73, 0.95, 0.09],
    ],
    0.025
  );
  tube(
    [
      [0.395, 0.91, 0.222],
      [0.5, 0.98, 0.25],
      [0.575, 1.08, 0.235],
    ],
    0.023
  );
  tube(
    [
      [0.38, 1.02, 0.277],
      [0.3, 1.1, 0.32],
      [0.29, 1.2, 0.33],
    ],
    0.021
  );
  tube(
    [
      [0.455, 1.165, 0.303],
      [0.42, 1.27, 0.33],
      [0.45, 1.35, 0.32],
    ],
    0.02
  );
}

let made;
// The geometry is shared by every reindeer in the show, like the other shapes.
export const reindeer = gradual(function* () {
  if (made) return made;
  const skin = new Skin();
  const still = () => [0, 0];
  // Pale below, darker along the spine.
  skin.loft(trunk, {
    sides: 26,
    steps: 40,
    rig: still,
    paint: (u, a) =>
      blend(
        blend(fur, dark, 0.6 * smooth(0.6, 1, cos(a))),
        cream,
        0.9 * smooth(0.42, 0.9, -cos(a)) * smooth(0.02, 0.2, u)
      ),
  });
  yield;
  // Neck, with the pale ruff that reindeer wear down the front.
  skin.loft(
    [
      [0.25, 0.05, 0, 0.17, 0.12],
      [0.38, 0.17, 0, 0.158, 0.118],
      [0.475, 0.32, 0, 0.128, 0.1],
      [0.545, 0.455, 0, 0.108, 0.088],
      [0.6, 0.55, 0, 0.09, 0.08],
    ],
    {
      sides: 20,
      steps: 20,
      rig: (u) => [5, u * 1.26],
      paint: (u, a) =>
        blend(blend(fur, dark, 0.5 * smooth(0.6, 1, cos(a))), cream, smooth(0.05, 0.75, -cos(a))),
    }
  );
  const face = () => [5, 1];
  skin.loft(
    [
      [0.5, 0.57, 0, 0.012, 0.012],
      [0.52, 0.572, 0, 0.074, 0.076],
      [0.59, 0.575, 0, 0.106, 0.103],
      [0.67, 0.555, 0, 0.1, 0.093],
      [0.755, 0.515, 0, 0.073, 0.066],
      [0.83, 0.48, 0, 0.066, 0.063],
      [0.885, 0.458, 0, 0.052, 0.052],
      [0.905, 0.45, 0, 0.012, 0.012],
    ],
    {
      sides: 18,
      steps: 30,
      rig: face,
      paint: (u, a) =>
        blend(
          blend(fur, dark, 0.35 * smooth(0.4, 1, cos(a))),
          cream,
          Math.max(smooth(0.66, 0.84, u), 0.8 * smooth(0.5, 0.95, -cos(a)))
        ),
    }
  );
  yield;
  skin.ball(0.9, 0.482, 0, 0.042, [0.03, 0.015, 0.02], [7, 1], [6, 1, 0], [0.8, 0.8, 1.1], 12);
  skin.loft(
    [
      [0.35, -0.005, 0, 0.21, 0.158],
      [0.385, 0.035, 0, 0.196, 0.147],
    ],
    { sides: 24, steps: 3, rig: still, finish: velvet, paint: () => scarlet }
  );
  // A cloth over the back with a gilded hem.
  const cloth = [-0.17, -0.09, 0, 0.09].map((x) => [x, 0.018, 0, 0.187, 0.169]);
  skin.loft(cloth, {
    sides: 20,
    steps: 8,
    rig: still,
    finish: velvet,
    paint: () => scarlet,
    span: [-1.75, 1.75],
  });
  for (const x of [-0.17, 0.09])
    skin.loft(
      [-0.014, 0, 0.014].map((d, i) => [x + d, 0.018, 0, i === 1 ? 0.197 : 0.187, i === 1 ? 0.178 : 0.169]),
      { sides: 20, steps: 4, rig: still, finish: metal, paint: () => gilt, span: [-1.75, 1.75] }
    );
  for (const side of [-1, 1]) {
    skin.loft(
      [-0.17, -0.08, 0.01, 0.09].map((x) => [x, -0.018, side * 0.166, 0.012, 0.01]),
      { sides: 6, steps: 6, rig: still, finish: metal, paint: () => gilt }
    );
    for (let i = 0; i < 5; i++) {
      const a = -0.35 - i * 0.42;
      skin.ball(
        0.385 + 0.02 * cos(a),
        0.02 + 0.2 * sin(a),
        side * (0.152 * cos(a)),
        0.024,
        gilt,
        [0, 0],
        metal,
        [1, 1, 1],
        8
      );
    }
    skin.ball(0.672, 0.578, side * 0.083, 0.026, [0.012, 0.007, 0.01], [5, 1], [0, 1, 0], [1, 1.15, 0.6], 10);
    skin.ball(
      0.682,
      0.59,
      side * 0.097,
      0.0075,
      [1, 0.94, 0.8],
      [5, 1],
      [lamp.steady, 1.1, 0],
      [1, 1, 0.6],
      6
    );
    skin.loft(
      [
        [0.555, 0.625, side * 0.07, 0.014, 0.012],
        [0.525, 0.65, side * 0.13, 0.045, 0.016],
        [0.49, 0.665, side * 0.2, 0.04, 0.014],
        [0.455, 0.67, side * 0.262, 0.006, 0.004],
      ],
      {
        sides: 9,
        steps: 9,
        rig: face,
        paint: (u, a) => blend(fur, cream, 0.5 * smooth(0.2, 0.9, abs(sin(a)))),
      }
    );
    const from = skin.index.length;
    antler(skin, side, plain);
    skin.horns.push([from, skin.index.length]);
    const sock = (u) =>
      blend(
        blend(fur, dark, 0.45 * smooth(0.3, 0.6, u)),
        cream,
        smooth(0.62, 0.7, u) * (1 - smooth(0.86, 0.9, u))
      );
    const leg = (u) => (u > 0.885 ? hoof : sock(u));
    const limb = side < 0 ? 1 : 2;
    skin.loft(
      [
        [0.275, 0.03, side * 0.085, 0.11, 0.058],
        [0.25, -0.24, side * 0.1, 0.062, 0.048],
        [0.285, -0.47, side * 0.1, 0.037, 0.034],
        [0.27, -0.7, side * 0.1, 0.026, 0.026],
        [0.285, -0.8, side * 0.1, 0.043, 0.037],
      ],
      { sides: 12, steps: 32, rig: (u) => [limb, 4 * u], paint: leg }
    );
    skin.loft(
      [
        [-0.33, 0.045, side * 0.07, 0.155, 0.078],
        [-0.27, -0.23, side * 0.098, 0.085, 0.056],
        [-0.46, -0.45, side * 0.1, 0.04, 0.035],
        [-0.41, -0.7, side * 0.1, 0.027, 0.026],
        [-0.395, -0.8, side * 0.1, 0.043, 0.037],
      ],
      { sides: 12, steps: 32, rig: (u) => [limb + 2, 4 * u], paint: leg }
    );
    yield;
    // Soles, or the hooves would be open tubes.
    skin.ball(0.285, -0.795, side * 0.1, 0.038, hoof, [limb, 4], plain, [1.1, 0.3, 0.95], 8);
    skin.ball(-0.395, -0.795, side * 0.1, 0.038, hoof, [limb + 2, 4], plain, [1.1, 0.3, 0.95], 8);
  }
  skin.loft(
    [
      [-0.45, 0.13, 0, 0.04, 0.04],
      [-0.53, 0.165, 0, 0.055, 0.05],
      [-0.61, 0.15, 0, 0.045, 0.04],
      [-0.65, 0.11, 0, 0.008, 0.008],
    ],
    {
      sides: 10,
      steps: 10,
      rig: (u) => [6, u],
      paint: (u, a) => blend(cream, dark, 0.7 * smooth(0.2, 0.9, cos(a)) * (1 - u)),
    }
  );
  yield;
  // A slightly larger head reads better from the sofa.
  for (let i = 0; i < skin.rig.length / 2; i++) {
    if (skin.rig[2 * i] < 4.5 || skin.rig[2 * i + 1] !== 1 || skin.rig[2 * i] === 6) continue;
    [0.56, 0.54, 0].forEach((c, k) => (skin.position[3 * i + k] = c + 1.13 * (skin.position[3 * i + k] - c)));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(skin.position, 3));
  g.setAttribute('paint', new T.Float32BufferAttribute(skin.paint, 3));
  g.setAttribute('finish', new T.Float32BufferAttribute(skin.finish, 3));
  g.setAttribute('rig', new T.Float32BufferAttribute(skin.rig, 2));
  g.setIndex(skin.index);
  yield;
  g.computeVertexNormals();
  g.userData.horns = skin.horns;
  yield;
  weld(g);
  return (made = g);
});

// Lofts close on themselves. Share the normal across the seam.
function weld(g) {
  const p = g.attributes.position.array,
    n = g.attributes.normal.array;
  const seen = new Map();
  for (let i = 0; i < p.length; i += 3) {
    const key = [p[i], p[i + 1], p[i + 2]].map((v) => Math.round(v * 20000)).join();
    const j = seen.get(key);
    if (j === undefined) {
      seen.set(key, i);
      continue;
    }
    const sum = [0, 1, 2].map((k) => n[i + k] + n[j + k]);
    const l = sqrt(sum[0] ** 2 + sum[1] ** 2 + sum[2] ** 2);
    if (l > 0.2) for (let k = 0; k < 3; k++) n[i + k] = n[j + k] = sum[k] / l;
  }
}

// Everything a set of parts holds, as one geometry with a paint per vertex. A
// sleigh or a parcel then takes a single draw however many there are.
export const fuse = gradual(function* (w, build) {
  const b = new Parts(w);
  build(b);
  yield;
  const out = { position: [], normal: [], paint: [], finish: [] };
  const index = [];
  const at = new T.Vector3(),
    matrix = new T.Matrix4(),
    turn = new T.Matrix3();
  for (const [shape, { matrices, colors, style }] of b.packs) {
    const { position, normal } = shape.attributes;
    for (let i = 0; i < matrices.length / 16; i++) {
      matrix.fromArray(matrices, 16 * i);
      turn.getNormalMatrix(matrix);
      const first = out.position.length / 3;
      for (let j = 0; j < position.count; j++) {
        out.position.push(...at.fromBufferAttribute(position, j).applyMatrix4(matrix).toArray());
        out.normal.push(...at.fromBufferAttribute(normal, j).applyMatrix3(turn).normalize().toArray());
        out.paint.push(colors[3 * i], colors[3 * i + 1], colors[3 * i + 2]);
        out.finish.push(style[3 * i], style[3 * i + 1], style[3 * i + 2]);
      }
      const order = shape.index?.array ?? Array.from({ length: position.count }, (_, j) => j);
      for (const j of order) index.push(first + j);
    }
    yield;
  }
  const g = new T.BufferGeometry();
  for (const [name, data] of Object.entries(out)) g.setAttribute(name, new T.Float32BufferAttribute(data, 3));
  g.setAttribute('rig', new T.Float32BufferAttribute(new Float32Array((out.position.length / 3) * 2), 2));
  g.setIndex(index);
  return g;
});

// Many copies of one shape in the light of its scene.
//   pose = (strides so far, gallop 0..1, lift of the head, red nose)
//   coat = (color, size)
//   cue  = whatever `place` and `finish` want to know about each one
// `place` may move a vertex: it has `at` in the world. `finish` is the end of
// the fragment shader, where outColor is still open to change.
export function troupe(w, base, count, { place = '', finish = '', start = '', code = '', extra = {} } = {}) {
  const g = new T.InstancedBufferGeometry();
  g.index = base.index;
  for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
  const fields = {};
  for (const name of ['pose', 'coat', 'cue']) {
    fields[name] = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    fields[name].setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, fields[name]);
  }
  fields.coat.array.fill(1);
  const material = shader(
    { ...w.uniforms, ...extra },
    /* glsl */ `
    ${common}
    ${strideGLSL}
    ${code}
    attribute vec3 paint,finish;
    attribute vec2 rig;
    attribute vec4 pose,coat,cue;
    varying vec3 norm,pos,loc,albedo,style,lightFill;
    varying vec4 vCue;
    void main(){
      vec3 body=position,n=normal;
      stride(body,n,rig,pose.x,pose.y,pose.z);
      style=finish;
      albedo=paint;
      if(finish.x<.5&&rig.x<6.5)albedo*=coat.rgb;
      if(rig.x>6.5&&pose.w>0.){
        // The one everybody knows.
        style=vec3(${lamp.steady}.,2.6*pose.w,0.);
        albedo=vec3(1.,.05,.025);
        body+=normal*.014;
      }
      mat4 m=modelMatrix*instanceMatrix;
      vec4 at=m*vec4(body*coat.a,1.);
      norm=normalize(mat3(m)*n);
      loc=position;
      vCue=cue;
      ${place}
      pos=at.xyz;
      vec3 fill=vec3(0.);
      for(int i=2;i<10;i++){
        vec4 lp=localPos[i];
        vec3 d=lp.xyz-pos;
        float r2=dot(d,d);
        float near=max(0.,1.-r2*lp.w);
        fill+=localTint[i].rgb*(near*near*max(0.,dot(d*inversesqrt(.0001+r2),norm)*.72+.28)/(1.+r2*.52));
      }
      lightFill=fill;
      gl_Position=projectionMatrix*viewMatrix*at;
    }`,
    solidFragment
      .replace('void main(){', `varying vec4 vCue;\n${code}\nvoid main(){\n${start}`)
      .replace('outColor+=emissive;', `outColor+=emissive;\n${finish}`)
  );
  const mesh = new T.InstancedMesh(g, material, count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const send = () => {
    mesh.instanceMatrix.needsUpdate = true;
    for (const field of Object.values(fields)) field.needsUpdate = true;
  };
  return Object.assign(mesh, fields, { send });
}
