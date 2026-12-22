import * as T from 'three';
import { carve, horse } from './wonders/carving.js';

// The carved horse of the zoetrope with joints: it can gallop. The body is
// carved once, in one phase of its stride. Each point then hangs on the few
// rods nearest to it, and the rods of all other phases lie in a texture.
export const phases = 16;
export const rest = 0.3;
const hold = 4;

export function* steed(cell = 0.032, draw = horse) {
  const rods = draw(rest);
  const { points, index } = yield* carve(rods, cell);
  yield;
  const position = [],
    normal = [],
    coat = [],
    bones = [],
    grip = [];
  for (const [x, y, z, a, b, c, open, tint] of points) {
    if (position.length % 900 === 0) yield;
    position.push(x, y, z);
    normal.push(a, b, c);
    coat.push(open, tint);
    const near = rods.map(([p, q, r, s], i) => {
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / l));
      const gap = Math.hypot(x - p[0] - t * d[0], y - p[1] - t * d[1], z - p[2] - t * d[2]) - r - (s - r) * t;
      return [Math.exp(-55 * Math.max(gap, -0.02)), i];
    });
    near.sort((p, q) => q[0] - p[0]);
    // Less what the next one would hold, or the skin tears where they change.
    const least = near[0][0] > 1.02 * near[hold][0] ? near[hold][0] : 0;
    const sum = near.slice(0, hold).reduce((n, [k]) => n + k - least, 0);
    for (let i = 0; i < hold; i++) {
      bones.push(near[i][1]);
      grip.push((near[i][0] - least) / sum);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('coat', new T.Float32BufferAttribute(coat, 2));
  g.setAttribute('bones', new T.Float32BufferAttribute(bones, 4));
  g.setAttribute('grip', new T.Float32BufferAttribute(grip, 4));
  g.setIndex(index);
  yield;
  // For every rod and phase: how it turned, and where that takes the origin.
  const wide = rods.length * 2;
  const data = new Float32Array(wide * phases * 4);
  const from = new T.Vector3(),
    to = new T.Vector3(),
    root = new T.Vector3(),
    q = new T.Quaternion();
  for (let k = 0; k < phases; k++)
    draw(k / phases).forEach(([a, b], i) => {
      const [p, r] = rods[i];
      from.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]).normalize();
      to.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      q.setFromUnitVectors(from, to);
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      root.set(...p).applyQuaternion(q);
      data.set([q.x, q.y, q.z, q.w, a[0] - root.x, a[1] - root.y, a[2] - root.z, 0], (k * wide + 2 * i) * 4);
    });
  const joints = new T.DataTexture(data, wide, phases, T.RGBAFormat, T.FloatType);
  joints.needsUpdate = true;
  return { geometry: g, joints };
}

// x runs to the nose, y up from the hooves, z to a flank. The horse is about
// one unit long. t counts strides.
export const steedGLSL = /* glsl */ `
  uniform highp sampler2D joints;
  attribute vec2 coat;
  attribute vec4 bones,grip;
  vec3 spinBy(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
  void stride(float t,inout vec3 p,inout vec3 n){
    float f=fract(t)*${phases}.;
    int a=int(f)%${phases},b=(a+1)%${phases};
    f=fract(f);
    vec3 at_=vec3(0.),to=vec3(0.);
    for(int i=0;i<${hold};i++){
      int j=int(bones[i]+.5)*2;
      vec4 q=normalize(mix(texelFetch(joints,ivec2(j,a),0),texelFetch(joints,ivec2(j,b),0),f));
      vec3 root=mix(texelFetch(joints,ivec2(j+1,a),0).xyz,texelFetch(joints,ivec2(j+1,b),0).xyz,f);
      at_+=grip[i]*(spinBy(q,p)+root);
      to+=grip[i]*spinBy(q,n);
    }
    p=at_;n=normalize(to);
  }
`;
